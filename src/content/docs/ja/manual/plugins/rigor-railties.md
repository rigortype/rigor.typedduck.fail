---
title: "rigor-railties"
description: "rigortype/rigor docs/manual/plugins/rigor-railties.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-railties.md"
sourcePath: "docs/manual/plugins/rigor-railties.md"
sourceSha: "b77bec8a0ea741f8b8289686492d5a3f174b73012c0a6335fbf7a1871c82e2eb"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

Railsフレームワークコアプラグインのユーザー向けリファレンスです。`rigor-railties`は独自の診断を出力せず、`rigortype`にバンドルされて提供されるため、別途のインストールは不要です。単一のコンポーネントgemに属さないRailsの部分——`Rails.logger`、`Rails.cache`、`Rails.configuration`、`Rails.application`、`Rails.env`、`Rails.root`、およびcredentials——をカバーします。

このプラグインは次の2つのことを行います:

1. 4つの`Rails.`シングルトンリーダー（`Rails.logger`、`Rails.cache`、`Rails.configuration`、`Rails.application`）を型付けします。
2. Railsコアのエフェクトボキャブラリーと、`effects.snapshot.reach:`で採用される`rails`エントリーポイントプリセットを宣言します。

`rigor-railties`は[`rigor-rails`](../rigor-rails/)とは別物である点に注意してください——`rigor-rails`は`plugins:`で有効化されない歴史的な便宜上のグループ名であるのに対し、`rigor-railties`は`plugins:`の下に列挙する実際のプラグインです。

## 有効化

```yaml
plugins:
  - rigor-railties
  - rigor-activerecord
  - rigor-activejob
  - rigor-actionmailer
  - rigor-actionpack

effects: {}
```

`rigor-railties`を列挙すると、`Gemfile.lock`のゲートなしで有効化されます。`Rails.`リーダーの型付けには追加の設定は不要です。エフェクトの貢献は`effects:`が有効なときは常にアクティブです（プロジェクトで`effects: false`が設定されている場合のみ不活性になります）。エフェクトモデルについては[ADR-103](../../../adr/103-effect-labels/)を、マニフェストサーフェス（surface）については[plugin.md](../../../internal-spec/plugin/) § `Rigor::Plugin::Manifest`を参照してください。

## `Rails.`シングルトンリーダー

`Rails.logger`、`Rails.cache`、`Rails.configuration`、および`Rails.application`は、それぞれ**寛容な名前的型（lenient nominal）**——RigorがRBSを同梱していない実際のRailsクラス名——に型付けされます:

| リーダー | 型 |
| --- | --- |
| `Rails.logger` | `ActiveSupport::BroadcastLogger` |
| `Rails.cache` | `ActiveSupport::Cache::Store` |
| `Rails.configuration` | `Rails::Application::Configuration` |
| `Rails.application` | `Rails::Application` |

これらを名前的型にすることで、`Rails.cache.fetch(...)`や`Rails.application.config...`のような箇所が`Dynamic[top]`ではなく具体的なレシーバー（`rigor coverage --protection`でカウントされる）になります。

Rigorはこれら4つのクラスのRBSを同梱していないため、`undefined-method`やアリティ（arity）チェックはこれらに対して静かなままです——そのため、`Rails.logger.tagged { }`、`Rails.cache.delete_matched(/x/)`、およびカスタムの`Rails.configuration.x.your_own_key`エントリーは偽陽性を出しません。同じ理由から、`Rails.logger`は意図的にstdlibの`::Logger`としては型付けされていません（`::Logger`のRBSでは`tagged`、`silence`、`broadcast_to`、`local_level=`がフラグ立てされてしまうためです）。

ゲートはリテラルな`Rails`定数（裸の`Rails`または`::Rails`）に一致し、引数なし・ブロックなしの場合に適用されます:

- ネストされた`Foo::Rails.logger`、プロジェクト独自の`logger`メソッド、および`Rails.logger("extra")`はそのままにされます。
- プロジェクトがその特定のリーダー（例: 呼び出しが解決する先の`Rails`定数上の`def self.logger`）を定義している場合、そのリーダーについてはプロジェクト側の定義の型が優先されます。リーダーを定義せずに`module Rails`を再オープンしたり、`class Rails::HealthController`を定義したりしても、フレームワークの型付けは無効になりません。

## エフェクト

`Rails.cache`や`Rails.logger`はアプリが設定した任意のものを返し、単一の固定クラスを持たないため、以下の各行は記述されたレシーバー式をキーとしています:

| 呼び出し | トランスポート | 意味 |
| --- | --- | --- |
| `Rails.cache.read` / `fetch` / `exist?` / `read_multi` | `io` | `cache.read` |
| `Rails.cache.write` / `delete` / `increment` / `clear` / … | `io` | `cache.write` |
| `Rails.logger.*`、Railsクラス内のレシーバーなし`logger` | `io` | `telemetry` |
| `Rails.error.report` / `handle` / `record` | `io` | `telemetry` |
| `Rails.env`、`Rails.root`、`Rails.configuration.*`、`Rails.application.config.*` | `reads-global` | `rails.config.read` |
| `Rails.application.credentials.*`、`secrets` | `io.files.read` + `reads-global` | `rails.credentials.read` |
| `Rails.application.reload_routes!`、`Rails.autoloaders.main.reload`、`establish_connection` | `writes-global` | — |

`Rails.env`が`reads-global`とラベル付けされているのは、実際のコードでは`Rails.env = "test"`のようにミューテーションされることがあり、起動完了前にメモ化してしまうのが実際のバグになるためです。記録を正確に保ったまま判定を静かにしたいプロジェクトでは、意味ラベルを許容（tolerate）できます:

```yaml
effects:
  tolerated: [telemetry, rails.config.read]
```

`Rails.cache.fetch`に渡されたブロックは、包含によって囲みメソッドのエフェクトサマリーに合流するため（[ADR-103](../../../adr/103-effect-labels/) WD4）、キャッシュミス経路内のエフェクトは呼び出し元に報告されます。

## `rails`エントリーポイントプリセット

```yaml
effects:
  snapshot:
    reach: [rails]
```

`rails`は以下に展開されます:

- `app/controllers/**/*.rb`
- `app/jobs/**/*.rb`
- `app/mailers/**/*.rb`
- `app/channels/**/*.rb`

4つすべてではなく単一レイヤーのフットプリントだけが欲しい場合は、各コンポーネントプラグインが独自のスライス（slice）（`rails-controllers`、`rails-jobs`、`rails-mailers`、`rails-channels`）も提供しています。

例示的な（非デフォルトの）レイヤー規約`effects.envelopes:`スタンザについては、プラグインのツリー内[README.md](https://github.com/rigortype/rigor/blob/master/plugins/rigor-railties/README.md#illustrative-layer-conventions--documentation-never-enforced)を参照してください。

## 制限事項

- **診断なし**。`rigor-railties`自体は検出結果を出力しません。`effect.envelope-exceeded`は、プロジェクトが`effects.envelopes:`の下に記述した境界に基づいてエンジンから出力されます。
- **ActiveSupportの純粋性やクロックは含まない**。`blank?` / `present?` / `try`および残りの`core_ext`に対する`%a{pure}`アノテーション、ならびにクロック、通知バス、`ActiveSupport::CurrentAttributes`は[`rigor-activesupport-core-ext`](../rigor-activesupport-core-ext/)に属します。
- **ビューテンプレートは対象外**。テンプレートがエフェクト単位になるまで、`render`は`template-not-analysed`テイントを保持します。
