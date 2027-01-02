---
title: "キャッシング"
description: "rigortype/rigor docs/manual/12-caching.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/12-caching.md"
sourcePath: "docs/manual/12-caching.md"
sourceSha: "edc3dfb45c7b2974ea4ce1aa304cc60948dd3276c3d83f7d992e5358caafe7a4"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T16:41:06+09:00"
translationStatus: "translated"
sidebar:
  order: 9012
---

Rigorはパース済みRBS環境とファイルごとの解析成果物をキャッシュするため、変更のない実行は高速です。エントリーはコンテンツをキーとして自動的に無効化されるため、正しさのためにキャッシュをクリアする必要はありません。

## 保存場所

キャッシュはプロジェクトルートからの相対パスで`.rigor/cache`に保存されます。`cache.path`で変更し、ディレクトリを`.gitignore`に追加してください:

```yaml
cache:
  path: tmp/rigor-cache
```

## エントリーを無効化する条件

各エントリーは、その結果が依存するすべてのもののハッシュをキーとしています:

- 入力となったソースファイルと`.rbs`ファイルの**コンテンツ**、
- 使用中の**gem**（名前とロックされたバージョン）、加えてRigor自身の`rbs`および`prism`バージョン、
- アクティブな**プラグイン**（IDとバージョン）、
- Rigorを実行している**Ruby**（Ruby 4.0でキャッシュされた結果がRuby 4.1に提供されないようにするため）、
- 関連する**設定**、および**Rigor自身**（gemバージョン、加えてgitチェックアウトから実行している場合はRigor自身のソースハッシュ）。

破損した、または読み取れないエントリーはミスとして扱われ、上書きされます。スキーマのアップグレード時は最初の書き込み可能な実行で古いキャッシュがパージされます。

## エフェクトサマリー

[エフェクトラベル](../19-effect-labels/)は**固有の**アイデンティティ（ボキャブラリー、組み込みカタログ、およびあなたの`effects:`ブロック）の下にキャッシュされます:

- `effects:`をオンまたはオフにしても診断キャッシュは無効化されず、カタログのアップグレード時は`rigor check`を再実行せずにエフェクトを再読み込みします。
- `rigor effects`は`rigor check`とサマリーを共有します（`effects: false`の場合を除く。この場合、暗黙の空ブロックの下で収集され、共有キャッシュには書き込まれません）。

エフェクトの判定（`effect.envelope-exceeded`）はキャッシュされたサマリーから実行のたびに再計算されるため、エンベロープ、`tolerated:`、または`%a{pure}`を編集するとウォーム実行でも即座に反映されます。いずれかのエンベロープを宣言すると、アナライザーをスキップする高速パスからオプトアウトします（中規模のRailsアプリでは約0.25秒ではなく約1秒になります）。

## ファイルの変更判定の仕組み

デフォルト（`validation: auto`）では、Rigorはローカルで**statメタデータ**（サイズ、ナノ秒単位のmtime/ctime、inode）をチェックし、メタデータが変化したときにのみファイルを再ハッシュします。コンテンツが変化したかどうかの唯一の権威（authority）はコンテンツハッシュのままです（`touch`されたファイルは一度再ハッシュされても引き続きヒットします）。

検出されたCI環境（フレッシュなチェックアウトがタイムスタンプとinodeをリセットする場所）では、`auto`が`digest`（全ファイルをハッシュ）に切り替わるため、リストアされたキャッシュがヒットします。設定または実行ごとにどちらのモードも強制できます:

```yaml
cache:
  validation: digest    # always hash (untrusted timestamps/inodes)
  # validation: stat    # always stat (e.g. self-hosted CI with reused workspace)
```

単一の実行に対しては、`RIGOR_STRICT_VALIDATION=1`が`digest`を強制し、`RIGOR_CI_DETECT=0`がCI検出を無効にします。

## キャッシュの制御

| フラグ | 効果 |
| --- | --- |
| `rigor check --no-cache` | 永続キャッシュ（およびインクリメンタルスナップショット）の読み書きをスキップする。 |
| `rigor check --clear-cache` | キャッシュディレクトリを削除してから実行する。 |
| `rigor check --cache-stats` | 実行終了時にキャッシュのインベントリを表示する（`--format`が`text`以外のときは標準エラー出力へ）。 |
| `rigor check --incremental` | 変更されたファイルとその依存先のみを再解析し、残りはスナップショットから返す。 |

習慣的に永続キャッシュを避けるには、`cache.path`を使い捨てのディレクトリに向けてください。`--incremental --no-cache`とエディタバッファ（`--tmp-file`と`--instead-of`）を組み合わせると、バッファのみが解析されます。

## サイズと退避

アクティブなキャッシュは数メガバイト（Mastodon規模のRailsアプリで約10 MB）です。ディレクトリが`cache.max_bytes`（デフォルト**256 MB**）を超えると、実行の終わりに最も長く使われていない孤立エントリーが退避されます:

```yaml
cache:
  max_bytes: 67108864   # 64 MBに絞る、または無効化するには `null`
```

## インクリメンタル解析

`rigor check --incremental`は**編集されたファイルとそれらに依存するファイルだけ**を再解析し、変更のないファイルは`.rigor/cache`内のスナップショットから返して、フル実行と同一の診断を生成します。

- **精密さ:**編集によってファイルの宣言の形状（メソッドシグネチャ、スーパークラス、include）と推論された戻り値型が変わらない場合、依存先は再チェックされません。
- **安全性:**スナップショットは解析ルート（例: `["lib"]`）、設定、ロックされたgem、`sig/` RBS、Rigorのバージョン／ソース、およびプラグインのクロスファイル貢献をキーにします。ルート配下のファイルの追加・削除はインクリメンタルに更新され、設定、gem、またはプラグイン貢献の変更時はスナップショットを破棄してクリーンなフル実行を行います。
- **並列性:** `--workers=N`、`RIGOR_RACTOR_WORKERS`、および`parallel.workers:`を尊重します。

前回の実行から何も変更されていない場合、`rigor check`（プラグインがビューテンプレートをコンパイルする場合を除く）および`rigor check --incremental`はアナライザーを起動せずに前回の結果を返します（中規模のRailsアプリで約0.25秒）。このショートカットは、`--workers=N`（または`parallel.workers:`）、`--explain`、`--cache-stats`、`--coverage`、エディタバッファ、アクティブなエフェクトエンベロープ、またはクロスファイルシステムのキャッシュパスがある場合は退避し、追跡されない変更や中断された実行の後では次回のフル解析まで無効化されます（`rigor check --incremental --clear-cache`で再度有効になります）。

ウォームな`--incremental`実行は、解析対象セットのうち何ファイルが再解析されたかと、再実行されたビューテンプレートを標準エラー出力に報告します（例: `rigor: --incremental warm — re-analysed 3 of 1295 files (1 changed), reused the rest`）。

## 並行性

キャッシュは安全に共有できます: 並列ワーカー（`--workers=N`）はアトミックなロック書き込みを使用し、エディタのLSPセッションはキャッシュを読み取り専用で開きます。
