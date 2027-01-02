---
title: "ナビゲーションコマンド: `navigation/v0`"
description: "rigortype/rigor docs/internal-spec/navigation.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/navigation.md"
sourcePath: "docs/internal-spec/navigation.md"
sourceSha: "82076dc22f71a1ad83fe01975c6924006dd21e736ab6628f0cf7990000764573"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実験的**。エージェントナビゲーションCLIコマンドの拘束力のある仕様（[ADR-142](../../adr/142-agent-navigation-commands/)）。`navigation/v0`は凍結されていません: 破壊的変更は`revision`をバンプし、コマンドとフラグは互換性保証の対象外に留まります（[`docs/compatibility.md`](../../compatibility/)）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。

## 計算とターゲット

ナビゲーションコマンドは、`rigor lsp`のワールド計算に一致する単一リクエストスコープ内でディスク上のファイルを評価します（[`language-server.md`](../language-server/)）。同一のディスク状態と位置に対して、CLIとエディタは一致しなければなりません（MUST）。

`TARGET`はシンボルまたは`FILE:LINE:COL`です（1始まり`LINE`、1始まりバイト`COL`;範囲外の行/列は使用法エラー）:

- `Foo`、`Foo::Bar`、`::Foo` → クラス、モジュール、または定数
- `Foo#bar`（+ `?`/`!`/`=`/演算子） → インスタンスメソッド; `Foo.baz` → 特異メソッド; `Foo::bar` → `Foo.bar`を示唆する使用法エラー
- **シンボル解決:**プロジェクトが宣言するクラス、モジュール、および代入される定数に一致します（完全な修飾一致が優先;そうでなければ末尾`::`セグメント一致が候補を列挙して終了コード`2`;先頭`::`は完全一致のみ;一致ゼロ → `unknown_symbol`; RBS/gemのみの名前および未宣言の`Object`は決してプロジェクト候補を上回りません）。値/エイリアス定数は`site_unrecoverable`（メソッドに対しては`opaque_receiver`）で拒否します。

## コマンド

### `rigor definition [--format=text|json] [--overrides] [--config=PATH] TARGET`

- **位置:**バイト列を保持したまま、`textDocument/definition`と同一のサイトおよび閉じた拒否理由（[`language-server.md`](../language-server/#定義)）。
- **シンボル:**正確なクラスルックアップ（`for_method`は呼び出しサイトの可視性/プラグイン/refinementチェックなしで祖先を辿り、`for_declaration`はヘッダーとクラスを作成する定数書き込みを返します）。拒否は全か無か（all-or-nothing）です（閉じたリスト + `unknown_symbol`; `attr_*`/`define_method`/`alias` → `site_unrecoverable`）。
- **`--overrides`:**設定されたファイル内の記録済みプロジェクト子孫にわたってメソッドシンボルを拡張し（`overrides_scope: "configured_files"`）、（モジュールのインスタンスメソッドに対する）`includers_open`および`outside_definers_possible`も報告します（どちらも`false`は保守的であり、証明ではありません）。

### `rigor references [--format=text|json] [--limit=N] [--offset=N] [--mentions] [--verdict=NAME] [--deadline=SECONDS] [--config=PATH] TARGET`

ディスク上のファイルに対してティア2名前台帳（[`language-server.md`](../language-server/#参照)）を実行します（`TARGET`はメソッドシンボルまたは位置;クラス/定数 → 使用法エラー;演算子 → `no_target`）:

- **デフォルト:** `--deadline SECONDS`が指定されない限り型付けデッドラインなし（打ち切りファイルは`world.incomplete`）;開いているバッファなし（`world.unsaved`は不在）; `--limit 200`、`--offset 0`。
- **グループとページング:** `bound`（定義、呼び出し） → `unresolved`非`mention.*` → `mention.*`（`--mentions`指定時または`bound`/未解決の呼び出し/`super`行がゼロでない限り先頭5行） → `foreign` / `inert` / `other_name`（`--verdict NAME`指定時に列挙）、さらに未分類/読み取り不能/バイナリファイルリストを出力します。ソース行は160文字で切り詰められます。
- **必須開示（`not_seen`）:**すべての`ok`回答は台帳が見られないもの（実行時名、外部/vendored/gitignore対象呼び出し元、`.new`→`initialize`・`x.()`・文字列補間・`for`・`&x`・パターンマッチなどの暗黙的呼び出し）を明示し、常に`bound`カウントと`unresolved`カウントを対にして出力しなければなりません（MUST）。

### `rigor symbols [--format=text|json] [--limit=N] [--offset=N] [--config=PATH] QUERY`

設定されたファイルのディスカバリフォールド宣言を、リテラル部分文字列`QUERY`で大文字・小文字を区別せず検索します（型環境は構築しない; `--limit 200`、`--offset 0`）:

- **行と名前:** `class`、`module`、`method`、および`constant`行を出力します（`Class.new`/`Module.new`/`Struct.new`は`class`/`module`を出力; `module_function`は両側を出力;非`def`定義は注記付きで`line: null`を出力）。`TARGET`文法で往復可能なUTF-8名のみを出力します。大文字・小文字を区別しない完全一致が最初にソートされ、次いで`(name, kind, path, line)`でソートされます。
- **必須開示（`not_seen`）:**すべての回答（空を含む）は省略対象（RBS/gemのみ、実行時生成、`delegate`/`attr`/`autoload`/`Struct`ライター、除外/`paths:`外/読み取り不能ファイル、トップレベル/`def`内ネスト/`refine`/非プロジェクトメソッド、継承/インクルード/拡張ビュー、`class << self`内部、非UTF-8/綴れない名前）と、空の結果が不在の証明ではないことを明示しなければなりません（MUST）。

## `navigation/v0` JSONドキュメントと終了ステータス

`--format=json`は`64`と`70`を除くすべての終了コードで1つのドキュメントを書き出します（すべてのフィールドが存在;非該当時は`null`または`[]`）:

- **共有エンベロープ:** `schema`（`"navigation/v0"`）、`revision`（`1`）、`command`、`target`（`{argument, kind, path, line, column, class, method, scope}`）、`status`（`ok` | `refused` | `ambiguous`）、`reason`、`candidates`。
- **`definition`フィールド:** `overrides`、`overrides_scope`、`includers_open`、`outside_definers_possible`、`sites`（`[{path, line, column, mechanism, source, source_truncated}]`、`mechanism`は`def` | `block_def` | `unattributed_def` | `header` | `superclass_header` | `constant_write` | `local`）。
- **`references`フィールド:** `name`、`family`、`deadline`、`counts`（`{bound_definitions, bound_calls, unresolved, foreign, inert, other_name, total}`）、`groups`（`[{verdict, kind, reason, total, rows}]`）、`rows`（`[{path, line, column, shape, source, source_truncated}]`）、`files`（`{unclassified, unreadable, binary}`）、`page`（`{limit, offset, listed, printed}`）、`not_seen`。
- **`symbols`フィールド:** `symbols`（`[{kind, name, side, path, line, note}]`）、`page`、`not_seen`（`status`は常に`ok`）。

**終了コード:** `0`回答済み（`bound`/シンボル行が0でも）; `1`拒否（またはJSONなしの未サポート`target_ruby`）; `2`曖昧なシンボル; `64`使用法/設定エラー（JSONなし）; `70`致命的クラッシュ（JSONなし）。
