---
title: "`rigor unused`でデッドコードを取り除く"
description: "rigortype/rigor docs/manual/18-removing-dead-code.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/18-removing-dead-code.md"
sourcePath: "docs/manual/18-removing-dead-code.md"
sourceSha: "cfe5db025d9f8655fb3f40e04cde805ea6fc93a7a86060945b7a71b9e6b1a17f"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T16:41:06+09:00"
translationStatus: "translated"
sidebar:
  order: 9018
---

`rigor unused`は「これらのクラスのうちどれが死んでいるか？」を有限のレビューキューへと変えます。フラグと出力の詳細は[CLIリファレンス](../02-cli-reference/#rigor-unused)を、AIエージェント向けには同梱の[`rigor-unused-adjudicate`](../08-skills/)スキルがこのワークフローを一歩ずつガイドします。

**前提条件:** `paths:`とフレームワークプラグインが有効化された、動作する`rigor check`のセットアップ（[設定](../03-configuration/)、[プラグインの利用](../07-plugins/)）。フレームワークプラグインは不可欠です —— たとえば`rigor-rails-routes`がなければ、ほとんどのコントローラーが死んでいるように見えます。

## 何が分かり、何が分からないか

`rigor unused`は1つの問いに答えます: **到達可能なコードが1つも名指ししていないプロジェクトのクラスとモジュールはどれか？** 生きたコードは動的に（ルート（route）、ビュー、命名規約を通じて）到達されることが多いため、ほとんどの候補は依然として生きています。出力は削除リストではなく**レビューキュー**です（[ADR-102][adr-102]）。

心に留めておくべき3つの限界:

- **名指しは呼び出しではない**。すべてのメソッドが死んでいても1回名指しされたクラスは到達可能として数えられます;未使用の*メソッド*は報告されません。
- **過少報告する**。過剰に主張するルートのソースはデッドコードを黙って隠します（[キャンペーンとして走らせる](#キャンペーンとして走らせる)を参照）。
- **値定数と再オープンされたコア／gemクラスは省略される**。`TIMEOUT = 30`はファイルをまたいで解決されず、`String`の再オープンはプロジェクト所有の宣言ではありません。

## 最初の実行

```sh
rigor unused
```

毎回プロジェクト全体を解析します（部分的な到達可能性は健全でないため、インクリメンタルモードはありません）。フルの`rigor check`とおおよそ同じ時間を見込んでください。

```
Reachability
  declared (project-owned): 1497
  roots:                    428 (312 from plugins, 3 matched no declaration)
  reachable:                1417
  candidates:               45
  reachable only from tests: 164
  cannot decide:            25
  namespace-only (excluded): 10
```

`reachable`、`candidates`、`cannot decide`、`namespace-only`は`declared`を分割します（合計1497）。**`reachable only from tests`は`reachable`の部分集合**であり、5番目のバケットではありません。

まず`roots`を読んでください。ルートとは、コードの外側から到達される宣言（エントリーポイント、ルート（route）、フレームワークの規約）です。フレームワークアプリで`(… from plugins, …)`が欠落している場合、プラグインがルートを供給しておらず、その下のすべてが膨らんでいます。

## 数を減らす

### ルートがレバーである

- **フレームワークプラグイン**がほとんどのルートを供給します（`rigor-rails-routes`は`config/routes.rb`と`draw(:admin)`ファイルを読み、`rigor-pundit`は認可されたポリシーを公開します）。マウントされたエンジンとDevise/Doorkeeperのコントローラー再マッピングはカバーされず、依然として候補として現れます。
- **明示的なエントリーポイント**はプラグインが見逃すものをすべてカバーします:

  ```sh
  rigor unused --entry-point='lib/cli.rb' --entry-point='lib/workers/**/*.rb'
  ```

  繰り返し指定可能; globはプロジェクトルートおよび作業ディレクトリからの相対宣言パスにマッチします。
- `paths:`外の**ファイルレベルの参照**（イニシャライザ、`.rake`タスク、`Rakefile`、`config.ru`、シバンスクリプト）は、宣言が`paths:`からのみ来るのに対し参照はプロジェクト全体から収穫されるため、名指ししたものを自動的にルートにします。

### `paths:`を広げることはレバーではない

参照はすでにプロジェクト全体から収穫されているため、`paths:`に`config/`のようなディレクトリを追加しても、参照を増やさずに説明すべき宣言を増やすだけで、候補数はほとんど動きません。型チェックしたいなら`config/`を解析するのであって、このリストを縮めるためではありません。

## リストを処理する

4つのセクションをこの順序で処理してください:

| セクション | 意味 | すべきこと |
| --- | --- | --- |
| **Reachable only from test code** | 生きたテストがあり、見える本番の呼び出し元がない | 最初に処理する |
| **Candidates** | 到達可能なものが何もそれを名指ししない | 裁定する —— ほとんどはまだ生きている |
| **Cannot decide** | 実行時に何かがそれを名指しできる | 理由を読む;削除しない |
| **Namespace-only** | 本番が到達するコードを包むモジュール | 除外;数だけ |

### テストのみの行から

通るspecがあって本番の呼び出し元がないクラスは、死んでいるか、書き留める価値のある機構によって到達されているかのどちらかであり、specファイルがその決着をつけます。

「テストコード」は`.rigor.yml`ディレクトリ（または作業ディレクトリ）からの相対パスで決まります: `spec/`、`test/`、`*_spec.rb`、`*_test.rb`、およびルートの`qa/`、`e2e/`、`features/`。ツーリングディレクトリ（`rubocop/`、`keeps/`、`tooling/`、`scripts/`）は本番として数えられるため、それらが使うクラスはルート化されたままになります。

### 候補: そのクラスがどれだけ規約的かでソートする

```
Candidates — nothing reachable references these (45)
    1  Api::V1::Timelines::TopicController   app/controllers/api/v1/timelines/topic_controller.rb:3
```

サブクラスは基底クラスを到達可能に保つため（`class Sub < Base`）、基底クラスとその未使用サブクラスは一緒に現れます;サブクラスが**Cannot decide**へ移動すると、その基底クラスも移動します。`paths:`外からの参照（`config/application.rb`、イニシャライザ、`spec/support`）や再オープンされたgemクラスは名指しされたターゲットを生かしたまま保ちますが、ローカルスタブ（マイグレーションの`class LegacyThing < ActiveRecord::Base`など）は自分自身しか名指ししません。

ほとんどの候補の偽陽性は6つの繰り返し現れる形に分かれます:

- **フレームワークの命名規約** — コントローラーヘルパー（`include_all_helpers`はデフォルトでtrueで、すべての`app/helpers/*Helper`を生かします）、`ActiveSupport::Concern`の`ClassMethods`、デコレータ（`app/decorators`）、結合モデル、カスタムバリデーター（`DateValidator`）、またはRailsジェネレータ。
- **設定内の文字列名** — 定期ジョブのスケジュール（`config/recurring.yml`、`config/schedule.yml`、`sidekiq.yml`）やYAML設定。スケジュールファイルが実際にロードされているか（例: `Procfile`経由で）確認してください。
- **ビューから呼ばれている** — `app/views/**/*.erb`は定数参照について解析されません;ヘルパーの行を信じる前にビューをgrepしてください。
- **自己登録するクラス** — 本体で登録DSL（`register :thing`）を呼ぶクラス。
- **公開された拡張ポイント** — リポジトリの外側でサブクラス化される基底クラス。
- **未使用のスキャフォールド** — その機能が未使用のときの`ApplicationCable::Channel`のような`rails new`ファイル。機能自体について判断してください。

### Cannot decide: 理由を読み、削除しない

ここの行は、実行時ディスパッチやデータファイルがそれらを名指しできるため、`candidates`または`reachable only from test code`から降格されたものです:

```
  1  Handlers::Alpha                     lib/handlers.rb:2
       constantize on an interpolated string (lib/dispatch.rb:14)
```

テスト専用から降格された行（たとえばspecで参照され、`config/recurring.yml`で名指しされたクラス）は、設定が本番でそれらを駆動している可能性があるためここに留まります。

Rigorが動的定数ルックアップを解決する方法:

- **リテラル名**（`"Foo".constantize`、`const_get("Handler")`）は通常の参照として数えられます。
- **プレフィックス付きまたは名前空間付きの補間**（`"Foo::#{key}".constantize`、`"V#{version}"`、ローカル変数経由を含む）は、そのプレフィックス／名前空間配下の一致する名前を降格させます。`const_get`はレシーバー、そのスーパークラス／mixin、および（`false`が渡されない限り）トップレベルを検索します。
- メソッドやクラス本体ブロック内の**暗黙／`self`レシーバー**は、既知のサブクラスやinclude/extend/prepend先（`class D < Base`、`K = Class.new(Base)`、`include` / `prepend` / `extend`、`K.class_eval`など）も検索し、`Other.instance_eval` / `class_eval` / `module_eval`ブロックも同様です。命名できないレシーバー（`k.class_eval`、`[Foo].each { |k| k.include(...) }`）は、モジュール検索を広げずに宣言されている任意の場所で名前を保持することにフォールバックします。
- **プレフィックスなしの計算された`const_get`**（`Exporters.const_get(name)`、または`send` / `public_send` / `__send__`経由）は、レシーバーとその祖先／子孫の配下のすべてを降格させますが、トップレベルクラスは**除外**します（また`Object`上や計算された`constantize`では何も降格させません）。定数エイリアス（`E = Exporters`）は追跡されます; `.method(:const_get).call`は追跡されません。
- クラスを文字列として名指しする**データ／テンプレートファイル**（`.yml`、`.json`、テンプレート）も同様に降格させます — 使用の証明でも削除の根拠でもありません。

## 削除する前に

候補について各ステップを確認してください:

1. **マッチしない綴りを検索する** — snake_caseされたautoloadパス（`admin/reports_controller`）、demodulizeされた末尾、補間された断片、およびビューをgrepします（すでに欠落しているFQNではなく）。
2. **規約を除外する**（上記の6つの形）。
3. **外部の呼び出し元を確認する**（gem、ライブラリ、または公開APIの場合）。
4. **本物のgit履歴を確認する** — 新しく追加されたクラスは未配線の作業かもしれません;浅いクローンやボットによる依存関係バンプの日付は無視してください。
5. **そのテストも一緒に削除する**。

削除を提案する際は、**空の**モジュール（たとえばメソッドなしでいたるところにincludeされるジェネレータの残骸）とデッドコードを区別してください。

### 他の人に主張を通す

候補の行と宣言位置、マッチしない綴りの検索結果、そして最後の実質的なコミット日を含めてください。レポートが主に偽陽性を表面化し、過少報告もすることを率直に述べてください。

## キャンペーンとして走らせる

**削除した後ではなく、設定した後に再実行する**。ルートのソースを追加するほうが、クラスを削除するよりもリストをはるかに大きく動かします。

**`matched no declaration`を監視する:**

```
  roots:  428 (312 from plugins, 3 matched no declaration)
```

数件（`Rails::HealthController`など）は正常です。傾向を監視してください: **過剰に主張するルートのソースはデッドコードを黙って隠します**が、供給不足はレビュー行を増やすだけです。

**一方向のドリフトを予期する**。新しいデッドコードがないのに数か月にわたって候補が増える場合は、プラグインがロードされなくなったことを疑ってください。`--format json`またはサマリー行を保存して傾向を追跡してください（ベースラインファイルはありません）。

### プロジェクトが生成されたRBSを出荷している場合

`sig/`ファイルは宣言も参照も行います;参照だけが数えられます（`class Talk < ApplicationRecord`は`ApplicationRecord`を参照し、`Talk`は参照しません）。`sig/`が宣言を自己ルート化していた古いリリースでは、`signature_paths:`を空にすることで隠れていた行が現れました。

## 自動化する

**`rigor unused`でビルドをゲートしないでください**。カウントの急増は通常プラグインがロードされなくなったことを意味するため、何を見つけても`0`で終了します（非ゼロになるのは`--incremental`のような使用法エラー、またはサポートされていない`target_ruby`のような無効な設定のときのみです）。スケジュールされた**レポーティング**ジョブとして実行し、JSONの傾向をレビューしてください。

[adr-102]: ../../adr/102-unused-code-reachability-report/
