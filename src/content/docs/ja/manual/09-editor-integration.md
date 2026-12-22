---
title: "Rigor LSP: エディタ統合"
description: "rigortype/rigor docs/manual/09-editor-integration.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/09-editor-integration.md"
sourcePath: "docs/manual/09-editor-integration.md"
sourceSha: "80e23e5d3b62a02db6b60cc9186323cb6d556551bd7d42c6387dddfcc649ba64"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 9009
---

`rigor lsp`は`rigortype`にバンドルされたインプロセス言語サーバーです。stdio上で[Language Server Protocol](https://microsoft.github.io/language-server-protocol/)を話し、ライブ診断、ホバー型表示、補完、ナビゲーション、インレイヒント、リネーム、コードアクションを提供します。

設計とパッケージングの詳細は[`docs/design/20260517-language-server.md`](../../design/20260517-language-server/)（v1）、[`docs/design/20260517-lsp-hover-completion.md`](../../design/20260517-lsp-hover-completion/)（v2）、および[`docs/adr/19-language-server-packaging.md`](../../adr/19-language-server-packaging/)にあります。

## 機能一覧

| LSPメソッド | 動作 |
|---|---|
| `textDocument/didOpen` / `didChange` / `didClose` | インクリメンタル同期（`utf-16`位置）;全文の`didChange`もサポート。 |
| `textDocument/publishDiagnostics` | `didChange`のたびにプッシュ（200msデバウンス）。正規ルールIDを使用（プラグインは`plugin.<id>.<rule>`）。 |
| `textDocument/hover` | Markdownホバー: 呼び出しはレシーバー型+RBSシグネチャ、定数はFQN+シングルトン／定義パス、ローカルはナローイング（narrowing）された型、リファインメント（refinement、篩型とも）は正規名を表示。 |
| `textDocument/completion` | `.`の後のメソッド補完と`::`の後の定数パス補完。編集中の`obj.` / `Foo::`バッファに対するパースリカバリー付き。 |
| `textDocument/definition` | ローカル、パラメーター、クラス／モジュール、および型付きメソッド呼び出しの[定義へ移動](#go-to-definition)。 |
| `textDocument/references` | プロジェクト内のすべてのRubyファイルにわたるメソッドの[参照の検索](#find-references)。 |
| `textDocument/rename` / `prepareRename` | 開いているファイル内のローカル、パラメーター、ブロックパラメーターの[リネーム](#rename)。 |
| `textDocument/documentSymbol` | アウトラインツリー（ネストを含む`class` / `module` / `def`）。 |
| `textDocument/inlayHint` | [インラインの型とパラメーター名ヒント](#inlay-hints)。 |
| `textDocument/codeAction` | 診断を抑制したり、ルールドキュメントを開いたり、推論されたシグネチャを`sig/`に書き込んだりする[クイックフィックス](#code-actions)。 |
| `workspace/executeCommand` | クイックフィックス用の`rigor.server.openRuleDocumentation`を実行。 |
| `workspace/didChangeWatchedFiles` | セッションごとのキャッシュを無効化し、保存済みファイルが再伝播するようにする。 |
| `workspace/didChangeConfiguration` | [エディター設定](#editor-settings)を更新し、キャッシュを破棄して、開いているファイルを再発行（`.rigor.yml`は保存時に再読み込み）。 |
| `window/showMessage` | `initialized`時および保存で変化があったときに[設定警告](../03-configuration/)を表示。 |
| `workspace/inlayHint/refresh` | `lsp.inlay_hints`またはエディター設定が変更されたときにインレイヒントを更新。 |

ホバー、インレイヒント、補完、シグネチャヘルプはディスク上のプロジェクト（新規追加ファイル、編集された`sig/`、または`db/schema.rb`のようなプラグイン読み込みファイルを含む）を読み取ります。ディスク変更に気づいた最初のリクエストでプロジェクト状態を再構築します。

すべてのLSP位置はUTF-16コード単位を使用しますが、`rigor check`はバイト列を出力します。VS Code拡張機能の`rigor: check`タスクは完了時に列を変換します。素の問題マッチャー（`tasks.json`の`$rigor`など）は非ASCII文字の後の検出結果を右にずらしすぎて配置します。

## 前提条件

唯一の前提条件は**`PATH`上の`rigor`**です（[Rigorのインストール](../01-installation/)を参照。GUIエディタが見つけられるよう`mise` shimsを推奨します）。[VS Code拡張機能](https://github.com/rigortype/rigor/blob/master/editors/vscode/README.md)は`mise`/`asdf` shimsもチェックし、`rigortype`のピンが存在しない場合の最後の手段としてRuby 4.0を使ったマネージドコピーのインストールを提案します。

`rigortype`をプロジェクトの`Gemfile`に追加**しないでください**。`rigor lsp`は`rigor check`と同じ`rigor`バイナリから実行されます。

## CLI

```sh
rigor lsp [--transport=stdio] [--log=PATH] [--config=PATH]
```

- `--transport=stdio` — デフォルトでありv1で唯一のトランスポート（TCP / Unixソケットはキュー待ち）。
- `--log=PATH` — ワイヤーメッセージとサーバーデバッグ出力を`PATH`に追記（デフォルト: stderr、ワイヤーログなし）。
- `--config=PATH` — `rigor check --config=PATH`のミラー（デフォルト: プロジェクトルートから`Configuration.discover`）。

## エディタへの組み込み

以下のスニペットはすべて`rigor lsp`を直接呼び出します。`Gemfile`に`rigortype`があるレガシーインストールでは、`rigor lsp`を`bundle exec rigor lsp`に置き換えてください。

### Neovim: nvim-lspconfig

`init.lua`（または`lua/plugins/`）に追加し、Rigor設定済みプロジェクトのRubyファイルを開きます:

```lua
local configs = require('lspconfig.configs')
local lspconfig = require('lspconfig')

if not configs.rigor then
  configs.rigor = {
    default_config = {
      cmd = { 'rigor', 'lsp' },
      filetypes = { 'ruby' },
      root_dir = lspconfig.util.root_pattern('.rigor.yml', '.rigor.dist.yml', 'Gemfile', '.git'),
      single_file_support = false,
    },
  }
end

lspconfig.rigor.setup({})
```

### VS Code: 汎用LSPクライアント

[VS Code拡張機能](https://github.com/rigortype/rigor/blob/master/editors/vscode/README.md)、汎用LSPクライアントラッパー、または最小限の`vscode-languageclient`拡張機能を使用します:

```ts
const serverOptions: ServerOptions = {
  command: 'rigor',
  args: ['lsp'],
  transport: TransportKind.stdio,
};
client = new LanguageClient(
  'rigor',
  'Rigor Language Server',
  serverOptions,
  { documentSelector: [{ scheme: 'file', language: 'ruby' }] }
);
client.start();
```

### Helix

`~/.config/helix/languages.toml`に追加します（併用する場合は`rigor`と並べて`solargraph` / `ruby-lsp`を列挙）:

```toml
[language-server.rigor]
command = "rigor"
args = ["lsp"]

[[language]]
name = "ruby"
language-servers = ["rigor"]
```

### Emacs: Eglot

```elisp
(require 'eglot)
(add-to-list 'eglot-server-programs '(ruby-mode . ("rigor" "lsp")))
;; または ruby-ts-mode（Emacs 30+）の場合:
(add-to-list 'eglot-server-programs '(ruby-ts-mode . ("rigor" "lsp")))
```

### Emacs: lsp-mode

```elisp
(with-eval-after-load 'lsp-mode
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("rigor" "lsp"))
    :activation-fn (lsp-activate-on "ruby")
    :server-id 'rigor)))
```

## <a id="editor-settings"></a>エディター設定

個人の表示設定は`.rigor.yml`ではなく、エディター（`rigor`配下の`initializationOptions`と`workspace/didChangeConfiguration`）から渡されます。設定できるのは表示のみであり、診断はエディター間で同一のままです。

| キー | 値 | 効果 |
|---|---|---|
| `diagnostics.minimumSeverity` | `"error"`, `"warning"`, `"info"`, `"hint"`（デフォルト） | このエディターに表示される最小深刻度。 |
| `inlayHints` | [種類](#inlay-hints)から`true` / `false`へのマップ | 各ヒントの種類を切り替え（デフォルトでオン; `.rigor.yml`で無効化された種類は上書き不可）。 |

無効なキーや型は無視されてSTDERRにログ出力され、現在の値が維持されます。`workspace/didChangeConfiguration`を送信するクライアントは、`initializationOptions`だけでなくそこにも`rigor`セクションを含めなければなりません（そうしないとデフォルトに戻ります）:

```lua
lspconfig.rigor.setup({
  init_options = { rigor = { diagnostics = { minimumSeverity = "warning" } } },
  settings = { rigor = { diagnostics = { minimumSeverity = "warning" } } },
})
```

VS Codeはワークスペースフォルダごとに`rigor.diagnostics.minimumSeverity`と`rigor.inlayHints.*`を送信します。

## <a id="inlay-hints"></a>インレイヒント

4種類のヒントがデフォルトで有効になっており、スクロール／オープンリクエスト間でファイルごとのキャッシュされた型を再利用します:

| 種類 | 例 |
|---|---|
| `variableTypes` | `home = ENV["HOME"]` → `home: String?` |
| `blockParameterTypes` | `"ruby".then { \|name\| … }` → `name: String` |
| `returnTypes` | `def label = ENV.fetch("L")` → `def label -> String` |
| `parameterNames` | `"abc".center(10, "*")` → `width: 10, pad_string: "*"` |

Rigorは型を証明できない箇所（`untyped`、未解決の呼び出し）、自明なリテラルや`X.new`代入、すでにRBSまたはインライン`#:` / `# @rbs`で宣言されたメソッド、および単一またはすでに一致するパラメーター名についてはヒントを省略します。ループやブロックの内部では、値レベルの型（リテラル／範囲）は省略されます。[言語サーバー仕様](../../internal-spec/language-server/#inlay-hints)を参照してください。

`.rigor.yml`でプロジェクト全体の種類を無効化します:

```yaml
lsp:
  inlay_hints:
    parameter_names: false
```

Neovimでは`vim.lsp.inlay_hint.enable(true)`でヒントを有効化し、`settings = { rigor = { inlayHints = { parameterNames = false } } }`で種類を切り替えます。VS Codeではヒントは自動的に表示されます。`rigor.inlayHints.<kind>`を設定するか、セッション向けに`Rigor: Toggle Inlay Hints`を実行してください。

## <a id="go-to-definition"></a>定義へ移動

- **ローカルとパラメーター**（開いているファイル内）: パラメーター、ブロックパラメーター、または最初の代入へジャンプします（`it`と`_1`は省略）。
- **クラスとモジュール**: Rubyの定数ルックアップを使って、プロジェクト全体のすべての`class`、`module`、および定数代入宣言をリストします。
- **メソッド呼び出し**: 一致する`def`宣言（プロジェクトサブクラスのオーバーライドや`Foo.new`上の`initialize` / `new`を含む）へジャンプします。レシーバーなしの`def`内では囲むクラスから解決し、レシーバー付きでは推論されたレシーバー型を使います。

Rigorはすべての候補に責任を持てない場合、推測するのではなく何も返しません——たとえば`untyped`や呼び出しが返すレシーバー、メタプログラミングされたメソッド（`attr_reader`、`define_method`、`delegate`）、RBS/stdlibのみのターゲット、`method_missing` / リファインメント、DSLブロック内の未知の`self`、`extend self`のないモジュール、または未保存のターゲットファイルなどです。[言語サーバー仕様](../../internal-spec/language-server/#definition)を参照してください。

## <a id="find-references"></a>参照の検索

`def`またはメソッド呼び出し上で、プロジェクトルート配下のすべてのRubyファイルにわたるそのメソッドへの証明可能なすべての呼び出し（`super`、オーバーライドされたスーパークラス／ミックスイン、オーバーライドするサブクラスを含む）をリストします。

信頼性高く型付けできない呼び出し（未知のレシーバー、動的`self`ブロック、`method_missing`、private/protectedのクロスオブジェクト呼び出し、解決不能な祖先）と呼び出し以外の言及（シンボル、文字列、コメント）は除外されます。何かが省略された場合、サマリーメッセージが件数と不完全／未保存のステータスを報告します。検索はコールドスタート後約2秒で他ファイルの型付けを打ち切ります。[言語サーバー仕様](../../internal-spec/language-server/#references)を参照してください。

## <a id="rename"></a>リネーム

`textDocument/prepareRename`と`textDocument/rename`は開いているファイル内のローカル変数、パラメーター、ブロックパラメーターをサポートします（`{x:}`省略記法キーを`{x: new_name}`として保持;文字列、コメント、シンボルは変更しません）。メソッドと定数のリネームはまだサポートされていません。

セマンティクスが変わり得る場合——たとえば`binding`、`eval`、`local_variables`、`TracePoint`、`ERB`が関与する場合、キーワードパラメーター、正規表現キャプチャ、`it` / `_1`、名前衝突、または未使用変数の先頭`_`を変更する場合——は理由付きで拒否されます。エディタ側で`workspace.workspaceEdit.documentChanges`のサポートが必要です。[言語サーバー仕様](../../internal-spec/language-server/#rename)を参照してください。

## <a id="code-actions"></a>コードアクション

Rigorの診断に対して、クイックフィックスは次を提供します:

- **この行で`<rule>`を抑制する**（`# rigor:disable <rule>`。ヒアドキュメント、`__END__`の後、すでにコメントがある行などコメントを置けない箇所では省略）。
- **このファイルで`<rule>`を抑制する**（shebang／マジックコメントの下に`# rigor:disable-file <rule>`）。
- **`<rule>`のドキュメントを開く**（[診断カタログ](../04-diagnostics/)内）。

未宣言の`def`では、**Refactor**…メニュー（VS Code: Ctrl+Shift+R）が**`<Class>#<method>`の推論されたシグネチャを`sig/<path>.rbs`に書き込む**を提供し、`rigor sig-gen --print`が生成するものをプレビューします。privateメソッド、`initialize`、`untyped`戻り値、未保存／構文エラーのあるファイル、パース不能な`sig/`、または`effects:`ブロックを持つプロジェクトでは省略されます。[言語サーバー仕様](../../internal-spec/language-server/#code-actions)を参照してください。

## トラブルシューティング

**サーバーは起動するが診断が表示されない**。
プロジェクトルートから`.rigor.yml`または`.rigor.dist.yml`が探索可能か確認し、`--log=/tmp/rigor-lsp.log`でプラグイン／RBSエラーを確認し、同じルートから`rigor check <path>`が動作することを検証してください。

**`.rigor.yml`でオフにしているにもかかわらずルールが発火する**。
起動時の`rigor:`警告通知（または`rigor check`のSTDERR）でスペルミスのあるキーや不明な`disable:`ルールIDを確認してください。

**補完ポップアップが空**。
補完には既知のレシーバー型が必要です（`rigor type-of <file>:<line>:<col>`）。編集中のリカバリーは`obj.`と`Foo::`を処理しますが、その他の構文エラーは補完を返しません。

**ホバーが`untyped`ばかり表示される**。
`.rigor.yml`の`signature_paths:`と`libraries:`を確認し、LSPログでRBSロードエラーを確認してください。

**複数のLSPセッションが競合する**。
LSPは読み取り専用の`Cache::Store`を使うため、複数セッションが`.rigor/cache`で競合することはありません。破損が見られる場合は`--log`を添えてバグを報告してください。

## パフォーマンス指標

ウォームな5Kファイルプロジェクトでのターゲット: コールドスタート < 3秒（ウォームされた`.rigor/cache`で1.5秒未満）、`publishDiagnostics` p95 < 500ms、`hover` / `inlayHint` p95 < 100ms（編集間でファイルごとにキャッシュ）、`documentSymbol` p95 < 50ms、定常状態メモリ < 600 MB。
