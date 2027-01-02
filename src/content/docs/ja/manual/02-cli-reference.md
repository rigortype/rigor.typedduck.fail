---
title: "CLIコマンドリファレンス"
description: "rigortype/rigor docs/manual/02-cli-reference.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/02-cli-reference.md"
sourcePath: "docs/manual/02-cli-reference.md"
sourceSha: "c221a583ed6aae793e3a37891379615857c965cee419ab2c5e3a7b586a24c2ea"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T16:41:06+09:00"
translationStatus: "translated"
sidebar:
  order: 9002
---

Rigorのすべてのコマンドは`rigor`のサブコマンドです:

```sh
rigor <command> [options] [arguments]
```

`rigor help`はコマンド一覧を、`rigor version`はインストール済みバージョンを表示します。不明なコマンドや不正なオプションは`64`で終了します。設定を読み込むすべてのコマンドは、自動探索を上書きする`--config=PATH`を受け付けます。

## `rigor check`

Rubyソースの型エラーを解析し、診断を報告します。

```sh
rigor check [paths...]
```

`paths`を省略すると、Rigorは`.rigor.yml`の`paths:`をチェックします。明示的なパスを指定するとそれらのファイルのみが報告されますが、設定された`paths:`内の宣言（およびリテラルな`require_relative`ターゲット）も定数／メソッド解決のために引き続き読み込まれます。

| オプション | 効果 |
| --- | --- |
| `--config=PATH` | 特定の設定ファイルを使用（存在しないパスは`64`で終了）。 |
| `--format=FORMAT` | `text`（デフォルト）、`json`、またはCIネイティブの`sarif`、`github`、`gitlab`、`checkstyle`、`junit`、`teamcity`（[CI](../11-ci/)）。 |
| `--no-ci-detect` | CI自動検出を無効化（`RIGOR_CI_DETECT=0`も同様）。 |
| `--explain` | fail-softフォールバックイベントを`info`診断として表面化。 |
| `--no-cache` | 永続キャッシュとインクリメンタルスナップショットの読み書きをスキップ。 |
| `--incremental` | 変更されたファイルとその依存先のみを再解析し、残りはスナップショットから返す（[キャッシング](../12-caching/)）。 |
| `--clear-cache` | 実行前にキャッシュディレクトリを削除。 |
| `--cache-stats` | 実行終了時にキャッシュのインベントリを表示（`text`以外のフォーマットではstderrへ）。 |
| `--[no-]stats` | 実行サマリー（ファイル数、クラス数、メモリ、経過時間）をstderrに表示。デフォルトはオン。 |
| `--coverage` | 型精度カバレッジブロックを追加（2度目のパス;デフォルトではオフ）。 |
| `--workers=N` | ファイルごとの解析を`N`個の並列ワーカープロセスで実行（デフォルト`0`）。 |
| `--baseline=PATH` | 設定を上書きしてベースライン（baseline）ファイルを読み込む。 |
| `--no-baseline` | 設定されたベースラインを無視。 |
| `--baseline-strict` | ベースラインのドリフトがあれば失敗。 |
| `--fail-on=SEVERITY` | `error`（デフォルト）、`warning`、または`info`以上の診断がベースラインフィルタを通過したときに`1`で終了。 |
| `--treat-all-as-inline-rbs` | `# rbs_inline: enabled`なしでも`rigor-rbs-inline`に`# @rbs` / `#:`を読み取らせる。 |
| `--bleeding-edge[=ids]` | 次期メジャーでキューに積まれた機能を採用（すべて、またはカンマ区切りの`ids`; [`rigor show-bleedingedge`](#rigor-show-bleedingedge)を参照）。 |
| `--no-bleeding-edge` | この実行では設定された`bleeding_edge:`を無視。 |
| `--no-tolerated-effects` | `effects.tolerated:`が空であるかのようにエフェクトエンベロープを判定。 |
| `--tmp-file=PATH --instead-of=PATH` | エディタモード: `--tmp-file`内のバッファを使って`PATH`を解析（1回の実行につき1度のみ;重複または片側のみの場合は`64`で終了）。 |

`--fail-on`（デフォルト`error`）を満たす診断がなければ`0`、あれば`1`、使用法エラーは`64`で終了します。

### エディタモードのスコープ

`--tmp-file` / `--instead-of`単独では、そのバッファのファイル（`paths:`外であっても）の診断のみを報告します。`--incremental`を追加すると、既存のスナップショットに対するプロジェクト全体の再チェックにバッファを差し替える（スナップショットへの書き込みは行わない）ため、呼び出し元は未保存の戻り値型の変更を確認できます。新規／未保存ファイルもサポートされます。スナップショットがない場合、Rigorはstderrにその旨を記してバッファのみを解析します。

## `rigor init`

スターター用の`.rigor.dist.yml`を書き出します。

```sh
rigor init [--path=PATH] [--force] [--no-plugins]
```

`--path=PATH`は別のターゲットを選択し、`--force`は既存ファイルを上書きします（なければ`1`で終了）。書き込み不可／親ディレクトリ欠落のターゲットはディレクトリを作成せず`64`で終了します。`Gemfile.lock`が存在する場合（`--no-plugins`がなければ）、一致するバンドル済みプラグインが`plugins: []`の下にコメントアウトされて提案されます。Railsアプリ（`config/application.rb`）では、`app`と`lib`がコメント付き`paths:`として提案されます。

## `rigor annotate`

評価された各行に末尾`#=> <type>`コメントを（`def`ヘッダーには戻り値型を）付けて`FILE`を再出力します。[推論型の検査](../05-inspecting-types/)を参照してください。

```sh
rigor annotate [options] FILE
```

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`{ "schema_version": 1, "annotations": { "<line>": "<type>" } }`）。 |
| `--[no-]color` | ANSIカラーを強制または無効化（`NO_COLOR`を尊重）。 |
| `--[no-]bat` | `bat`によるシンタックスハイライトを強制または無効化（カラー有効かつ`PATH`に`bat`があるときデフォルトでオン）。 |

再実行すると既存の`#=>`（およびレガシーな`#=> dump_type:`）コメントがその場で置き換えられます。成功時は`0`、ファイル欠落・構文エラー・未サポートの`target_ruby`時は`1`、使用法エラー時は`64`で終了します。

## JSONドキュメント

すべての`--format=json`オブジェクトドキュメントは`"schema_version": 1`（コマンドに複数モードがある場合はさらに`"mode"`）で始まります。ただし`rigor lens`（`schema` / `revision`）、`rigor baseline dump`（`version`）、CIフォーマット（`sarif`、`gitlab`、…）、および`rigor type-of`、`rigor explain`、`rigor trace`のレガシー形状（stderrに非推奨通知を出力）を除きます。

## `rigor type-of`

1つ以上のソース位置で推論された型を表示します。

```sh
rigor type-of [options] FILE:LINE[:COL] [FILE:LINE[:COL] ...]
rigor type-of [options] FILE LINE COL
```

繰り返し可能なコロン形式では`COL`を省略するとその行の最大40個の式を一覧表示します（最も外側の式が先）。`--format=text|json`、`--trace`（fail-softフォールバックを追記）、`--config=PATH`、および`--tmp-file` / `--instead-of`を受け付けます。

- **クロスファイルコンテキスト:**プロジェクトファイルが変更されていない場合、既存の`rigor check --incremental`スナップショットから宣言（および`parameter_inference`コールサイト型）を読み取り専用で読み込みます。そうでなければファイルを単独で型付けします（外部定数は`Dynamic[top]`）。
- **テンプレート:**列が一意に逐語コンパイル済みRubyにマッピングされる場合、テンプレートの`LINE:COL`でプラグインがコンパイルしたテンプレート（例: `rigor-actionpack`下のERB）をプローブします。そうでなければ`1`で終了します（`no expression found at …`）。
- **終了コード:**設定内の未サポートの`target_ruby`も`1`で終了します。
- **環境:**プローブコマンド（`type-of`、`type-scan`、`trace`、`annotate`）は永続キャッシュを使わずに環境を新規構築します（`rigor check --no-cache`に相当）。

## `rigor lens`

型と由来を伴うファイル宣言マップを出力します（実験段階）。[推論型の検査](../05-inspecting-types/)を参照してください。

```sh
rigor lens [options] FILE...
```

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`lens/v0`ドキュメント）。 |
| `--workers=N` | コールド実行用のワーカープロセス数。 |
| `--claims=REQUEST` | 作成された契約に対してドキュメントの型主張をチェック（`--format=json`のみ;無効／古いリクエストは`64`で終了）。 |

`rigor check --incremental`と`.rigor/cache`インクリメンタルキャッシュを共有します。テキスト出力は`LINE:HASH`アンカー、`[provenance]`タグ、複数定義メソッド用の`[contested]`マーカー、未モデル化構造用の`omitted`行を出力します。少なくとも1つのファイルが`status: "ok"`なら`0`、そうでなければ`1`、使用法エラーは`64`で終了します。

## `rigor definition`

シンボルまたは指定位置の名前を定義している箇所を表示します（実験段階）。[Finding definitions and references](../20-navigating-code/)を参照してください。

```sh
rigor definition [options] TARGET
rigor definition 'Order#total'
rigor definition app/models/order.rb:12:8
```

`TARGET`は`Foo`、`Foo#bar`、`Foo.baz`、または`FILE:LINE:COL`（1始まり、列は`type-of`と同様にバイト単位で数えます）です。名前は`paths:`内のファイルが宣言または代入するクラス、モジュール、定数です。1つ以上のプロジェクト名の末尾にのみ一致する名前を指定すると、それらを一覧表示して`2`で終了します。

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`navigation/v0`ドキュメント）。 |
| `--overrides` | メソッド名に対して、プロジェクト内の子孫における定義を追加。これには`paths:`内のファイルのみが読み込まれるため、テストのサブクラスは一覧に含まれず、存在しうる場合は回答にその旨が示されます。 |

各箇所はソース行とキャレット付きで`path:line:col`として出力されます。回答が得られた場合は`0`、拒否された場合は`1`（理由はstderrに出力されます;`attr_reader`など`def`で定義されていないメソッドはその一例です）、曖昧な名前の場合は`2`、使用法エラーの場合は`64`で終了します。

## `rigor references`

プロジェクト内でメソッド名が綴られているすべての箇所を、Rigorがそれについて言える内容ごとにグループ化して表示します（実験段階）。[Finding definitions and references](../20-navigating-code/)を参照してください。

```sh
rigor references [options] TARGET
rigor references 'Order#total'
rigor references app/models/order.rb:12:8
```

`TARGET`は`Foo#bar`、`Foo.baz`、または`def`名や呼び出し上の`FILE:LINE:COL`です。`bound`行はこのメソッドの呼び出しおよび定義です。その他の行はすべて、理由コード付きの`unresolved`（例: `site.untyped-receiver`: レシーバーの型が不明、`mention.symbol`: シンボルがその名前を綴っている）になるか、別の何かであると判定されます（`foreign`、`inert`、`other_name`）。カウントなしに除外されるものはありません。

回答はメソッドが未使用であることを決して証明しません: 実行時に組み立てられた名前（`public_send("export_#{kind}")`）、プロジェクトのファイル外の呼び出し元（gem、フレームワーク）、git-ignoredなファイル、または名前を綴らない呼び出し（`initialize`に対する`Foo.new`、`x.()`、式展開、`for`、`&x`、パターンマッチ）は見えず、その旨を毎回示します。各行はファイルパスの下に`line:col source`として出力されます。

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`navigation/v0`ドキュメント）。 |
| `--limit=N` | 最大`N`行を出力（デフォルト200）。ヘッダーには合計数が保持されます。 |
| `--offset=N` | 最初の`N`件の一覧行をスキップ。 |
| `--mentions` | 各グループの先頭5件だけでなく、すべての`mention.*`行を一覧表示。 |
| `--verdict=NAME` | `foreign`、`inert`、または`other_name`の行も一覧表示。 |
| `--deadline=SECONDS` | `SECONDS`秒後にファイルの型付けを停止;残された行は`world.incomplete`になります。 |

回答が得られた場合は`0`（`bound`行がなくても`0`）、拒否された場合は`1`（理由はstderrに出力されます）、曖昧な名前の場合は`2`、使用法エラーの場合は`64`で終了します。

## `rigor symbols`

名前にクエリを含むプロジェクトの宣言を一覧表示します（実験段階）。[Finding definitions and references](../20-navigating-code/)を参照してください。

```sh
rigor symbols [options] QUERY
rigor symbols invoice
rigor symbols 'Order#tot'
```

`QUERY`は表示される完全名（`Foo::Bar`、`Foo#bar`、`Foo.baz`）に対して大文字・小文字を区別せずに照合され、`#`、`.`、`::`は文字通り扱われます。そのため先頭の`::`もテキストとして照合され、別の名前の下にネストされた名前のみが見つかり、トップレベルの名前は決して見つかりません。
各行は`path:line`付きのクラス、モジュール、メソッド、または定数であり、その名前を`rigor definition`や`rigor references`にそのまま渡せます。ファイル内に`def`で書かれていないメソッド（`attr_reader`、`define_method`、`alias`）は行番号なしで一覧表示され、その旨が示されます。一致がないことは名前が存在しない証明にはなりません。すべての回答の末尾には一覧に含まれないものが示されます: とりわけ、レシーバー名の下の継承・ミックスインされたメソッド、`class << self`内に書かれたクラスと定数、`delegate`や`attr`が作る名前、および`paths:`外のファイルです。

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`navigation/v0`ドキュメント）。 |
| `--limit=N` | 最大`N`行を出力（デフォルト200）。合計数は引き続き出力されます。 |
| `--offset=N` | 最初の`N`行をスキップ。 |

一致するかどうかに関わらず`0`、未サポートの`target_ruby`は`1`、使用法エラーは`64`で終了します。

## `rigor trace`

`FILE`の型推論をステップバイステップでリプレイします。[推論型の検査](../05-inspecting-types/)を参照してください。

```sh
rigor trace [options] FILE
```

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--delay=SECONDS` | 自動再生間隔（デフォルト: キー押下でステップ送り; `q`で終了）。 |
| `--line=N` | 行`N`から始まるイベントのみをリプレイ。 |
| `--verbose` | すべての`enter`および`result`フレームを含める（デフォルト: `bind`、`union`、`dispatch`のマイルストーン）。 |
| `--format=FORMAT` | `text`（デフォルト、TTYアニメーション）または`json`（生のイベント配列）。 |

成功時は`0`、ファイル欠落・構文エラー・未サポートの`target_ruby`時は`1`、使用法エラー時は`64`で終了します。

## `rigor type-scan`

`PATH...`全体の`Scope#type_of` ASTカバレッジを報告します（エンジンの`Dynamic[top]`へのフォールバックに対する診断）。

```sh
rigor type-scan [options] PATH...
```

| フラグ | 用途 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=FORMAT` | `text`（デフォルト）または`json`（`schema_version: 1`）。 |
| `--limit=N` | テキストモードでの未認識例の最大数（デフォルト`10`）。 |
| `--show-recognized` | 未認識ビジットが0のノードクラスを含める。 |
| `--threshold=RATIO` | `unrecognized / visited`が`RATIO`を超えたら`1`で終了。 |

しきい値以内でパースエラーがなければ`0`、しきい値超過・パースエラー・未サポートの`target_ruby`時は`1`、欠落／無効なパスやフラグ時は`64`で終了します。

## `rigor effects`

推移的なメソッドエフェクトラベル（`proven`および`≤ [declared]`レーン）を報告し、コミットされた`.rigor-effects.yml`スナップショットを管理します。ワークフローとボキャブラリーについては[エフェクトラベル](../19-effect-labels/)を参照してください。

```sh
rigor effects [PATH...]                       # report (analyses configured paths:; PATH filters output)
rigor effects {update,check,diff,explain}     # snapshot management
```

| オプション | 対象 | 効果 |
| --- | --- | --- |
| `--config=PATH` | すべて | 設定探索を上書き。 |
| `--format=text\|json` | すべて | 出力フォーマット（`json`は起点ごとの直接サマリーを追加）。 |
| `--full` | すべて | デフォルトで省略される純粋／空のメソッドを含める。 |
| `--label=LABEL` | report | `LABEL`または子ラベルを持つメソッドに絞り込む。 |
| `--limit=N` | report | 表示行数を制限。 |
| `--why` | report | 未解決理由とプラグイン由来行を展開。 |
| `--pure` | report | `%a{pure}`に適した純粋な網羅的メソッドを一覧表示。 |
| `--list-labels` | report | アクティブなラベルボキャブラリーを表示して終了。 |
| `--baseline=PATH` | `check`, `diff`, `explain` | 別のスナップショットファイルと比較。 |
| `--strict-tolerated` | `check`, `diff`, `explain` | `effects.tolerated:`内に限定されたドリフトでも失敗とする。 |
| `--no-tolerated-effects` | すべて | `effects.tolerated:`が空であるかのように判定（reportは常に未免除）。 |
| `--symbol=KEY` | `explain` | 変更されたエントリーではなく特定の1シンボルを説明。 |

`rigor effects update`は`effects.snapshot.path:`に書き込みます（書き込み不可なら`64`で終了）。`rigor effects check`は最新なら`0`、ドリフト時は`effects.snapshot.gate:`（`symmetric`または`additions`）に従って`1`で終了します。その他のモードはすべて成功時`0`で終了します。`--list-labels`以外のすべてのモードは、未サポートの`target_ruby`時に`1`で終了します。

## `rigor explain`

ルール、ファミリー、または`sig-gen`スキップ理由のカタログエントリーを表示します（引数なしで呼び出すと全ルールを一覧表示）。

```sh
rigor explain [--format=text|json] [<rule>|<family>|<skip-reason>]
```

- **引数なし:**すべてのルールと`sig.skipped.*`理由を一覧表示（`json`はルール配列のみを出力）。
- **`<rule>` / `<family>`:**完全なエントリーを表示（プロファイル別重要度、エビデンスティア、発火規則、抑制構文、ドキュメントリンク）; `--format=json`はJSON配列を出力。
- **`<skip-reason>`:** `rigor sig-gen`のスキップトークン（例: `sig.skipped.untyped-return`）を説明; `--format=json`は単一オブジェクトを出力。

成功時は`0`、不明なルール／オプションは`64`で終了します。

## `rigor diff`

現在の診断を保存済みの`rigor check --format=json`スナップショットと比較します（`+ NEW`リグレッション、`- FIXED`進捗）。

```sh
rigor diff [--current=PATH] [--config=PATH] [--format=text|json] <rigor-check.json> [paths...]
```

同一性は`(path, line, column, rule, source_family, message)`です（重要度の変更は記録されません）。`--current=PATH`は`rigor check`を実行する代わりに保存済みJSONファイルを比較します（`[paths...]`は無視）。`--format=json`は`{ "schema_version": 1, "baseline", "baseline_count", "current_count", "new", "fixed" }`を出力します。

`new`が空なら`0`、新しい診断があれば`1`、JSONの欠落／無効または使用法エラーは`64`で終了します。

## `rigor sig-gen`

Rubyソースから推論されたRBSシグネチャを出力します。分類、インラインRBSの扱い、`--params`の詳細については[ハンドブック第11章](../../handbook/11-sig-gen/)を参照してください。

```sh
rigor sig-gen [options] [paths...]
```

| オプション | 効果 |
| --- | --- |
| `--print` | RBSを標準出力へ書き出す（デフォルト; `--diff`、`--write`、`--check`と排他）。 |
| `--diff` | 既存のRBSに対するunified diffを出力。 |
| `--write` | `sig/<path>.rbs`にRBSを書き込む（裸のジェネリックヘッダーを修復;ユーザー作成メンバーはスキップ）。 |
| `--check` | `--write`のドライラン;変更または拒否されるものがあれば`1`で終了（CIゲート）。 |
| `--overwrite` | より狭い戻り値や食い違うインライン宣言による既存`sig/`の上書きを許可。 |
| `--include-private` | privateおよびprotectedメソッドも出力。 |
| `--params=untyped\|observed\|observed-strict` | パラメーター型付けポリシー（デフォルト`untyped`）。 |
| `--observe=PATH` | コールサイト観測パス（繰り返し可能;デフォルトは`test_paths:`）。 |
| `--new-files` / `--new-methods` / `--tighter-returns` | 出力される提案を分類で絞り込む。 |
| `--effect-envelopes` | エフェクトを持つメソッドに`%a{rigor:v1:effect …}`を出力（`.rigor.yml`に明示的な`effects:`ブロックが必要）。 |
| `--no-cache` | エフェクト収集キャッシュをスキップ。 |
| `--format=text\|json` | 出力フォーマット（`json`は`skip_reason` / `refused`付きの`candidates`を含む）。 |

`--write`と`--check`は書き込み前にRBSパーサで生成されたRBSを検証し、パース不能なファイルを拒否します（終了コード`1`）。成功時は`0`、読み取り可能なパスがない・`--check`がドリフトを検出・インライン／パース拒否が発生した・`target_ruby`が未サポートの場合は`1`、無効な`--config`や書き込み不可の出力パスは`64`で終了します。

## `rigor lsp`

stdio上で言語サーバーを実行します。[エディタ統合](../09-editor-integration/)を参照してください。

```sh
rigor lsp [--transport=stdio] [--log=PATH] [--config=PATH]
```

`stdio`が唯一のトランスポートです。`--log=PATH`はJSON-RPCワイヤーメッセージ（`<-` / `->`）とサーバーデバッグ出力を追記します（`PATH`が書き込み不可なら`64`で終了）。`--log`なしではデバッグ出力はstderrへ向かいます。

## `rigor baseline`

診断ベースラインを管理します。[ベースライン](../06-baseline/)を参照してください。

```sh
rigor baseline <generate|regenerate|dump|drift|prune> [options]
```

| サブコマンド | 用途 |
| --- | --- |
| `generate` | 新しいベースラインを書き出す（上書きするには`--force`）。 |
| `regenerate` | ベースラインを無条件に書き直す。 |
| `dump` | ベースラインの内容を表示（`--rule`、`--file`、`--format=text\|json`）。 |
| `drift` | バケットのドリフトを監査（`--only=within\|over\|cleared\|reducible`）。 |
| `prune` | 解消されたバケットを削除（`--dry-run`でプレビュー）。 |

`generate` / `regenerate`は`--output=PATH`と`--match-mode=rule|message`を、`dump` / `drift` / `prune`は`--baseline=PATH`を受け付けます。位置パス引数や書き込み不可のターゲットは`64`で終了します。`dump`以外のすべてのサブコマンドは、未サポートの`target_ruby`時に何も書き込まず`1`で終了します。

## `rigor triage`

ルール分布、集約されたクラス／メソッド`selectors`、ファイルごとのホットスポット、ヒューリスティックヒントによって診断を要約します。[ベースライン](../06-baseline/)を参照してください。

```sh
rigor triage [--top=N] [--hints-only|--selectors-only|--no-hints] [--include-info] [--format=text|json] [paths]
```

デフォルトでは`error` + `warning`をカウントします（`--include-info`で`info`も含める）。`--format=json`は`{receiver, method, count, files, rules}`（リテラルはクラスに畳み込み）を持つ`selectors`を出力します。助言コマンドであり、完了時は`0`、使用法エラー時は`64`で終了します。

## `rigor unused`

到達不能なプロジェクトクラスおよびモジュールをデッドコードレビューキューとして報告します。ルートソース、プラグイン統合、`cannot decide`の扱いについては[デッドコードの削除](../18-removing-dead-code/)を参照してください。

```sh
rigor unused [--entry-point=GLOB...] [--limit=N] [--format=text|json] [--config=PATH] [paths]
```

| オプション | 効果 |
| --- | --- |
| `--entry-point=GLOB` | 繰り返し可能なルートファイルのglob（ファイルレベル参照およびプラグインルートと並ぶ）。 |
| `--limit=N` | テキストモードで出力リストを切り詰める。 |
| `--format=text\|json` | 出力フォーマット（`json`はreachable、test-only、undecidable、unusedバケットを持つ`schema_version: 1`を出力）。 |
| `--config=PATH` | 設定探索を上書き。 |

到達可能性にはプロジェクト全体の走査が必要なため`--incremental`を拒否します（非ゼロ終了）。完了時は`0`、未サポートの`target_ruby`時は`1`、使用法エラー時は`64`で終了します。

## `rigor coverage`

型精度、型保護、ミューテーション有効性カバレッジを報告します。ティアの詳細とワークフローについては[型保護カバレッジ](../15-type-protection-coverage/)を参照してください。

```sh
rigor coverage [options] [paths]
```

| オプション | 効果 |
| --- | --- |
| `--config=PATH` | 設定探索を上書き。 |
| `--format=text\|json` | 出力フォーマット（`json`は`mode`を`precision`、`protection`、`mutation`、または`protection-fused`に設定）。 |
| `--threshold=RATIO` | アクティブな比率が`RATIO`（`0.0`–`1.0`）を下回った場合`1`で終了。 |
| `--protection` | レシーバー保護比率と「ここに型を追加」ターゲットを報告。 |
| `--mutation` | （`--protection`と併用）実際のキルレートを測定するためにディスパッチ箇所を変異（デフォルトはgit変更された`.rb`ファイル）。 |
| `--with-tests` | （`--protection --mutation`と併用）型生存者に対してテストを実行（`type-protected` / `test-protected` / `unprotected`）。 |
| `--test-command=CMD` | `--with-tests`用のテストランナーコマンド（デフォルト`bundle exec rake`;シェルなしで実行）。 |
| `--include-dynamic` | `--with-tests`下で`Dynamic`レシーバー箇所を含める。 |
| `--limit=N` / `--seed=N` | ファイルごとに`N`個のミューテーションを決定的にサンプリング（`--seed`のデフォルト`1`）。 |
| `--workers=N` | `--protection` / `--mutation`を並列化（`--with-tests`下では無視）。 |
| `--no-cache` | ファイルごとのミューテーション測定キャッシュを無視。 |

`--threshold`以内（または未設定）なら`0`、しきい値失敗・`--with-tests`下でのクリーンスイート失敗・未サポートの`target_ruby`は`1`、使用法エラーは`64`で終了します。

## `rigor mcp`

stdio上でピュアRubyのJSON-RPC 2.0 MCPサーバーを実行し、`rigor_check`、`rigor_type_of`、`rigor_triage`、`rigor_lens`、`rigor_definition`、`rigor_references`、`rigor_symbols`、`rigor_annotate`、`rigor_sig_gen`、`rigor_explain`、`rigor_coverage`を公開します。[MCPサーバー](../10-mcp-server/)を参照してください。

```sh
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

## `rigor lsp` vs `rigor mcp`

`lsp`はエディタ向けにLSPを話し、`mcp`はAIアシスタント向けにMCPを話します。どちらもstdio上で動作し、同じエンジンをラップします。

## `rigor plugins`

設定されたプラグインの有効化ステータスと解決されたロードパスを報告します。[プラグイン](../07-plugins/)を参照してください。

```sh
rigor plugins [--format=text|json] [--strict] [--capabilities] [--config=PATH]
```

`--strict`はいずれかのプラグインのロードに失敗すると`1`で終了します（そうでなければ`0`）。`--capabilities`は拡張プロトコルマップ（`node_rule`、`dynamic_return`、`narrowing_facts`、`produces`/`consumes`、`per_invocation_classes`、`per_invocation_non_action_macros`）を出力します。

## `rigor plugin`

gem内に同梱されたバンドル済みプラグインとサンプルソースを閲覧します。

```sh
rigor plugin [<name>] [--path <name>] [--list] [--root]
```

デフォルト / `--list`はテーブルを表示し、`<name>`はプラグインのメインソースをインライン表示し、`--path <name>`はそのディレクトリを表示し、`--root`はgemルートを表示します。（レガシー動詞`list`、`path`、`print`、`root`はv0.5.0で削除されました。）

## `rigor playground`

ローカルのブラウザプレイグラウンドを起動します（`rigor-playground` gemが必要）。

```sh
rigor playground [--port=PORT] [--no-open]
```

デフォルトポートは`9393`。クリーンシャットダウンで`0`、サーバーバインド失敗で`1`、`rigor-playground`欠落または使用法エラーで`64`で終了します。

## `rigor skill`

`rigortype` gemに同梱されたバンドル済みエージェントスキルを一覧表示または出力します。[提供スキル](../08-skills/)を参照してください。

```sh
rigor skill [<name>] [--full <name>] [--path <name>] [--list] [--describe]
rigor skill describe [--deep]
```

- `(none)` / `--list`: バンドル済みスキルのテーブル。
- `<name>` / `--full <name>` / `--path <name>`: `SKILL.md`（`--full`では`references/*.md`をインライン化）、またはそのパスを表示。
- `--describe` / `describe`: 次のスキルを推奨する存在確認のみのプロジェクトプローブ（[`rigor describe`](#rigor-describe)も参照）。
- `describe --deep`: まず`rigor check`を実行し、`rigor-doctor`（壊れたRBS / 設定エラー）、`rigor-monkeypatch-resolve`（1/3以上のプロジェクト定義エラー）、または`rigor-baseline-reduce`（残りのエラー）へルーティングします。

## `rigor describe`

[`rigor skill describe`](#rigor-skill)のトップレベルエイリアスです。

```sh
rigor describe [--deep]
```

デフォルトは読み取り専用かつ存在確認のみです。`--deep`はまず`rigor check`を実行して解析の健全性に基づいてルーティングします。完了時は`0`、無効なオプション時は`64`で終了します。

## `rigor docs`

`rigortype` gem内に同梱されたドキュメントをオフラインで出力します。

```sh
rigor docs [<name>] [--path <name>] [--list [<category>]]
```

引数なしは`llms.txt`を出力し、`<name>`はページ（例: `02-cli-reference`、`handbook/03-narrowing`、`install`、`upgrade`）を出力し、`--path`はそのパスを出力し、`--list [manual|handbook]`はバンドル済みページを一覧表示します。

## `rigor show-bleedingedge`

次期メジャーでキューに積まれた機能（および卒業した機能）を表示し、`.rigor.yml`の`bleeding_edge:`がどれを採用しているかを示します。

```sh
rigor show-bleedingedge [--config PATH] [--format text|json]
```

キューに積まれた機能: `reject-unparseable-signatures`、`use-of-void-value`、`plugin-api-surface`、`discovery-seeded-mutation-sites`、`dependent-closure-kill-oracle`。卒業済み: `effects-on-by-default`（v0.5.0）。[`docs/compatibility.md`](../../compatibility/)を参照してください。

## `rigor doctor`

プロジェクトのセットアップを監査し、問題とクリーンな実行を分類してルーティングされた次のアクションを提示します。

```sh
rigor doctor [--config PATH] [--format text|json]
```

チェック項目:
- **設定監査** — 未解決の`signature_paths:`、不明な`libraries:`、無効な`disable:` / `severity_overrides:`トークン。
- **RBS環境の健全性** — RBSクラスユニバースが構築されているか確認（クラス数が非ゼロ）し、隔離されたシグネチャやドロップされたインラインRBSソースについて警告します。
- **プラグインロードエラー**＆**プラグインインストールスキュー** — 設定されたプラグインがエンジンと同じ`rigortype`インストールからロードされたかチェック（スキューは警告）。
- **ベースラインドリフト** — 現在の診断を保存済みベースラインと比較。
- **プラグインギャップ** — `Gemfile.lock`の`DEPENDENCIES`を`plugins:`と比較（欠落しているバンドル済みプラグインごとに警告; gemモデル化プラグインが1つもリストされていない場合は失敗; `.rigor.yml` / `.rigor.dist.yml`がない場合はスキップ）。
- **Gemfileインストール** — `Gemfile.lock`で`rigortype`が`GEM`リモートから解決されている場合に警告／失敗（`PATH` / `GIT`は許可）。
- **バンドルレイアウト** — `Gemfile.lock`のバンドルが`bundler.bundle_path:`、`.bundle/config`、`vendor/bundle`、またはグローバルBundler設定経由で見つからない場合に警告。
- **サーフェス書き込み** — 非境界の動的な`define_method` / `include` / `class_eval`箇所に対する情報用`[PASS]`行（`unbounded_surface_write`、および`test_paths:`向けの`unbounded_surface_write_in_tests`サマリー）。

テキスト出力はヒント付きで`[PASS]`、`[FAIL]`、`[WARN]`を表示し、JSONは`{ "status": ..., "checks": [{ "id", "status", "message", "hint" }] }`を出力します。いずれかのチェックが失敗すると`1`、すべてパスすると`0`で終了します。

## `rigor upgrade`

将来のメジャーバージョンにおける破壊的変更向けのプレースホルダー移行コマンドです。現在のバージョンを表示して`0`で終了します。

## `rigor help`

```sh
rigor help                  # command list
rigor help <command>        # same as `rigor <command> --help`
rigor help --format=json    # machine-readable CLI surface (`schema_version: 1`)
```

上記のすべてのコマンドに加えて`help`と`version`を含みます。不明なコマンドや余分な語は`64`で終了します。

## 環境変数

| 変数 | 効果 |
| --- | --- |
| `NO_COLOR` | カラー出力を無効化（`rigor annotate`）。 |
| `RIGOR_CI_DETECT=0` | CI自動検出を無効化（`--no-ci-detect`と同じ）。 |
| `RIGOR_RACTOR_WORKERS=N` | ワーカー数（`--workers=N` > `RIGOR_RACTOR_WORKERS` > `parallel.workers:` > `0`）。 |
| `RIGOR_POOL_BACKEND=ractor` | forkの代わりにRactorプールにオプトイン（`effects: false`かつ非`--incremental`でのみ適用）。 |
| `RIGOR_LSP_POOL_MIN_BATCH=N` | ワーカーへディスパッチする前の`rigor lsp`最小バッチサイズ（デフォルト`16`）。 |
| `RIGOR_PLUGIN_ISOLATION=none\|process\|ruby_box` | `plugins_isolation:`を上書き（`RIGOR_BOX`は`ruby_box`のレガシーエイリアス）。 |
| `RIGOR_STRICT_VALIDATION=1` | 1回の実行で`cache.validation: digest`を強制。 |
| `RIGOR_DISABLE_YJIT=1` | 遅延YJIT有効化を無効化。 |
| `RIGOR_YJIT_DEADLINE=<seconds>` | 遅延YJITが有効化されるまでのしきい値（デフォルト`5.0`）。 |
| `RIGOR_YJIT_MEM_SIZE=<MiB>` | Rigorが有効化する際のYJITのメモリ上限（`1`から`2048`;それ以外の値は無視）。未設定時: `rigor lsp`と`rigor mcp`では`512`、その他のコマンドではRubyのデフォルト。YJITがすでに有効（`--yjit`、`--yjit-mem-size`、`RUBY_YJIT_ENABLE=1`）な場合は効果なし。 |

開発者向けの診断変数（`RIGOR_BUDGET_TRACE`、`RIGOR_HEAP_PROFILE`、`RIGOR_HEAP_TRACE`）は[トラブルシューティング](../13-troubleshooting/#advanced-diagnostics)に文書化されています。

## 終了コード

| コード | 意味 |
| --- | --- |
| `0` | 成功（`--fail-on`以上の診断なし、または助言コマンドが完了）。 |
| `1` | しきい値以上の診断あり、またはコマンド失敗（パースエラー、ファイル欠落、未サポートの`target_ruby`、`diff`リグレッション、`effects check`ドリフト、`doctor`失敗）。 |
| `64` | 使用法エラー（不明なコマンド、不正なフラグ、無効な`.rigor.yml`、書き込み不可の出力パス）。 |
| `70` | 内部致命的エラー（`SystemStackError`または`NoMemoryError`）。 |
