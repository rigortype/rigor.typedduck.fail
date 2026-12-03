---
title: "Rigor LSP: エディタ統合"
description: "rigortype/rigor docs/manual/09-editor-integration.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/09-editor-integration.md"
sourcePath: "docs/manual/09-editor-integration.md"
sourceSha: "40f92806273183dac5c429de7e017cbb8ac1605229aff29f1f0c186b418756e0"
sourceCommit: "362d9cd493f2da6b2bf99c162570ac4340c36004"
sourceDate: "2026-11-04T06:59:57+09:00"
translationStatus: "translated"
sidebar:
  order: 9009
---

`rigor lsp`は`rigortype` gemにバンドルされたインプロセス言語サーバーです。stdioで[Language Server Protocol](https://microsoft.github.io/language-server-protocol/)を話し、Rigorのアナライザーをライブエディタ体験として公開します: キーストロークごとの診断、ホバーで型表示、アウトラインビュー、型認識補完。

このページはエディタに組み込むためのエントリーポイントです。設計と機能マトリックスは[`docs/design/20260517-language-server.md`](../../design/20260517-language-server/)（v1）と[`docs/design/20260517-lsp-hover-completion.md`](../../design/20260517-lsp-hover-completion/)（v2）にあります。パッケージング根拠は[`docs/adr/19-language-server-packaging.md`](../../adr/19-language-server-packaging/)にあります。

## 機能一覧

| LSPメソッド | 動作 |
|---|---|
| `textDocument/didOpen` / `didChange` / `didClose` | インクリメンタル同期（`TextDocumentSyncKind::Incremental`）: `didChange`は範囲編集を運び、キーストロークごとに文書全体を再送・再パースする代わりに、サーバーがすでに保持しているバッファへスプライスされる。位置はUTF-16コードユニットオフセットとして読まれる（`positionEncoding: "utf-16"`）ので、絵文字などの非BMP文字は2つとして数えられる。全文変更の形式も引き続きサポートされる。 |
| `textDocument/publishDiagnostics` | `didChange`のたびにプッシュ、200msデバウンス。重要度 / ルール / ソースはRigorの診断分類に直接対応;ルールは修飾IDであり、プラグインの診断では`rigor check`が出力するのと同じく`plugin.<id>.<rule>`となる。 |
| `textDocument/hover` | 型認識Markdown。ノードクラスごとのディスパッチで、メソッド呼び出しはレシーバー型+RBSシグネチャ、定数はFQN+シングルトン型+定義パス、ローカルはナローイング（narrowing）された型+バインド位置、`Refined` / `Difference`キャリア（carrier）には正規リファインメント（refinement、篩型とも）名（`non-empty-string`、…）を表示。 |
| `textDocument/completion` | `.`の後のメソッド補完（推論レシーバー型で動作）、`::`の後の定数パス補完。複合レシーバー（Union → メソッドの積集合、Tuple / HashShape → 祖先名前的、Refined → 基底名前的）を処理。パースリカバリーセンチネルにより、編集中の`obj.` / `Foo::バッファが動作する。 |
| `textDocument/definition` | ローカル変数、パラメーター、またはブロックパラメーターの[定義へ移動](#go-to-definition): それが宣言されている場所。メソッドと定数はまだ応答されません。 |
| `textDocument/documentSymbol` | Prism ASTからのアウトラインツリー: ネストを含む`class` / `module` / `def`。 |
| `textDocument/inlayHint` | [推測された型とパラメーター名](#inlay-hints)をインライン表示: ローカルが最初に代入される位置の型、ブロックパラメーターの型、シグネチャのない`def`の戻り値型、および位置引数の前のパラメーター名。 |
| `textDocument/codeAction` | Rigorの診断に対する[クイックフィックス](#code-actions): その行またはファイル内で抑制するか、そのルールのドキュメントを開く。何も宣言していないメソッドに対しては、推測されたシグネチャを`sig/`へ書き込むリファクタリング。 |
| `workspace/executeCommand` | クイックフィックスが使用する唯一のコマンド`rigor.server.openRuleDocumentation`を実行。 |
| `workspace/didChangeWatchedFiles` | セッションごとの`Environment` + `Cache::Store`キャッシュを無効化し、保存済みファイルが再伝播するようにする。 |
| `workspace/didChangeConfiguration` | 同様に`.rigor.yml` / `Gemfile.lock`等を再読み込みし、[エディター設定](#editor-settings)を置き換えてから、開いているファイルをそれらの設定で再発行する。 |
| `window/showMessage` | [設定警告](../03-configuration/)ごとに1つの警告 ── 効力のないキーやどのルールも名指ししない`disable:`トークンなど、`rigor check`がSTDERRに出力する行。`initialized`時に送信され、保存後は`.rigor.yml`の再読み込みで警告セットが変化した場合にのみ再送される。 |

サーバーが送信するすべての位置 —— 診断、ホバー範囲、シンボル、選択範囲、インレイヒント、編集 —— はUTF-16コード単位を数えており、サーバーが読み取るすべての位置も同様です。`rigor check`は列をバイト数として出力するため、`x = "あ😀".foo`はあちらでは`foo`を15列目、サーバーからはUTF-16文字で10（0始まり）として報告します。VS Code拡張機能の`rigor: check`タスクは、実行終了時にディスク上のファイルに対して各列を変換します。問題マッチャーは変換できないため、`$rigor`マッチャーで実行される`tasks.json`エントリーや、`rigor check`テキストを読むその他のマッチャーは、行内の非ASCIIテキストに続く所見を右にずらしすぎて配置してしまいます。

## 前提条件

前提条件は**`rigor`が`PATH`上にある**ことだけです。`rigor check`と`rigor type-of`がすでに使っている同じ実行ファイルです。[Rigorのインストール](../01-installation/)のインストールチャンネルのいずれでも提供されます。`mise`が推奨です。そのshimがシェル環境を継承しないGUI起動エディタに`rigor`を利用可能にするからです。

[VS Code拡張機能](https://github.com/rigortype/rigor/blob/master/editors/vscode/README.md)は、`rigor`が`PATH`上にない場合でもmiseやasdfのshimを検出します。`rigor`がまったく見つからない場合、マシン上にすでに存在するRuby 4.0を使って自身のストレージ内に**マネージドRigor（managed Rigor）**をインストールすることを提案し、それを最後の手段として使用します; `Gemfile.lock`、`mise.toml`、または`.tool-versions`で`rigortype`をピン留めしているプロジェクトに対しては決してそれが提供されることはありません。拡張機能のREADMEの*Server discovery*を参照してください。

`rigortype`をプロジェクトの`Gemfile`に追加**しないでください**。Rigorはツールであり、ライブラリではありません。スタンドアロンでインストールすることでRubyバージョンと依存関係がアプリケーションの解決から切り離されます。[Rigorのインストール § 推奨: ランタイムバージョンマネージャ](../01-installation/#推奨-ランタイムバージョンマネージャー)を参照してください。

LSPサーバーは`rigor lsp`として実行されます。別途gemは不要、アドオン登録も不要。`rigor check` / `rigor type-of`と同じバイナリです。

## CLI

```sh
rigor lsp [--transport=stdio] [--log=PATH] [--config=PATH]
```

- `--transport=stdio`: デフォルト。v1で受け付ける唯一の値。TCP / Unixソケットトランスポートはキュー待ち。
- `--log=PATH`: ワイヤーログ（送受信された各メッセージ、1メッセージ1行）とループ開始以降のサーバーのデバッグ出力をファイルに追記する。ループ開始前の出力は引き続きstderrに出力される。指定しない場合、ワイヤーログは書き出されず、サーバー側のログはstderrに出力される。
- `--config=PATH`: `rigor check --config=PATH`のミラー。指定しない場合、`Configuration.discover`がプロジェクトルートから`.rigor.yml` / `.rigor.dist.yml`を探索する。

## エディタへの組み込み

以下のスニペットはすべて`rigor lsp`を直接呼び出します。`rigor`がエディタの`PATH`上にある（`mise` shimパス、`asdf` shim、またはインストールチャンネルが設定したもの。[Rigorのインストール](../01-installation/)を参照）と同時に機能します。

プロジェクトの`Gemfile`に`rigortype`を追加した古いプロジェクトローカルインストールを使用している場合は、`rigor lsp`を`bundle exec rigor lsp`に置き換えてください（エディタが必要とする`cwd` / `BUNDLE_GEMFILE`も追加します）。これはレガシーフォールバックです。新しいインストールでは必要ありません。

### Neovim: nvim-lspconfig

カスタムサーバーエントリを追加します。`nvim-lspconfig`にはまだRigor用の組み込みプリセットがないため、手動で登録します:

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

これを`init.lua`（または`lua/plugins/`配下）に記述します。Neovimを再起動してRigor設定済みプロジェクト内のRubyファイルを開くと、保存時に診断が表示され、`K`でホバーが機能するはずです。プロジェクトの`Gemfile`に`rigortype`を追加した古いインストールを使用している場合は、`cmd = { 'bundle', 'exec', 'rigor', 'lsp' }`に設定します。

### VS Code: 汎用LSPクライアント

まだ公式のVS Code拡張機能はありません。汎用LSPクライアントラッパー拡張機能を使用するか、サーバーを登録する最小限の拡張機能を作成します:

```ts
// extension.ts (minimal example)
import { workspace, ExtensionContext } from 'vscode';
import { LanguageClient, ServerOptions, TransportKind } from 'vscode-languageclient/node';

let client: LanguageClient;

export function activate(context: ExtensionContext) {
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
}

export function deactivate() { return client?.stop(); }
```

プロジェクトの`Gemfile`に`rigortype`を追加した古いインストールを使用している場合は、`command: 'bundle', args: ['exec', 'rigor', 'lsp']`に設定します。

プライベート拡張機能として公開するか、`--extensionDevelopmentPath`で実行します。コミュニティが維持するマーケットプレイス拡張機能が後で登場するかもしれません。コントリビューション歓迎です。

### Helix

`~/.config/helix/languages.toml`に追加します:

```toml
[language-server.rigor]
command = "rigor"
args = ["lsp"]

[[language]]
name = "ruby"
language-servers = ["rigor"]
```

Helixはプロジェクトルート走査を通じて`.rigor.yml`を自動検出します。Solargraph / ruby-lspも使用している場合は、`rigor`と並べて列挙します。Helixは言語ごとに複数のサーバーを実行します。プロジェクトの`Gemfile`に`rigortype`を追加した古いインストールを使用している場合は、`command = "bundle"`と`args = ["exec", "rigor", "lsp"]`を使用します。

### Emacs: Eglot

```elisp
(require 'eglot)
(add-to-list 'eglot-server-programs
             '(ruby-mode . ("rigor" "lsp")))
;; ruby-ts-mode（Emacs 30+）の場合:
(add-to-list 'eglot-server-programs
             '(ruby-ts-mode . ("rigor" "lsp")))
```

Rubyバッファでアタッチするには`M-x eglot`を実行します。プロジェクトの`Gemfile`に`rigortype`を追加した古いインストールを使用している場合は、`("rigor" "lsp")`を`("bundle" "exec" "rigor" "lsp")`に置き換えます。

### Emacs: lsp-mode

```elisp
(with-eval-after-load 'lsp-mode
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("rigor" "lsp"))
    :activation-fn (lsp-activate-on "ruby")
    :server-id 'rigor)))
```

プロジェクトの`Gemfile`に`rigortype`を追加した古いインストールを使用している場合は、接続リストを`'("bundle" "exec" "rigor" "lsp")`に変更します。

## <a id="editor-settings"></a>エディター設定

個人の表示設定はチーム全体で共有される`.rigor.yml`ではなく、エディターからサーバーへ渡されます。サーバーはそれらを`initialize`の`initializationOptions`とすべての`workspace/didChangeConfiguration`内の`rigor`セクションから読み取り、再起動なしに開いているファイルへ適用します。

ここで設定できるのは表示のみであり、Rigorが何を解析するかは決して変わりません: 同じファイルはどのエディターでも同じ診断を得られ、`rigor check`が真実であり続けます。

| キー | 値 | 効果 |
|---|---|---|
| `diagnostics.minimumSeverity` | `"error"`、`"warning"`、`"info"`、`"hint"`（デフォルト） | エディターに送信される最も低い重要度の診断。残りはそのエディター内でのみ非表示になります。 |
| `inlayHints` | [種類](#inlay-hints)から`true` / `false`へのオブジェクト | 各インレイヒントの種類を切り替えます;省略された種類はオンです。プロジェクトの設定が種類をオフにしている場合、エディター側でオンに戻すことはできません。 |

この表にないキーや誤った型の値は無視され、サーバーの出力（エディターのLSPログに表示されるSTDERR）の1行に名前が記録され、すでに有効な値が維持されます;他のキーは引き続き適用されます。ホバーの詳細度設定はまだありません: ホバーの形式は1つだけです。

このセクションは`{ "rigor": { ... } }`としても単独でも送信できます。`workspace/didChangeConfiguration`を送信するクライアントは、`initializationOptions`だけでなくそこにもこのセクションを含めなければなりません: それを含まないプッシュは設定をデフォルトにリセットします（一例としてEglotは接続時に`{}`を送信します）。nvim-lspconfigでの例:

```lua
lspconfig.rigor.setup({
  init_options = { rigor = { diagnostics = { minimumSeverity = "warning" } } },
  settings = { rigor = { diagnostics = { minimumSeverity = "warning" } } },
})
```

VS Code拡張機能は自身の`rigor.diagnostics.minimumSeverity`および`rigor.inlayHints.*`設定を、フォルダごとにそれぞれの値で送信します。

## <a id="inlay-hints"></a>インレイヒント

サーバーは`textDocument/inlayHint`に対して4種類のヒントを返します。各種類はオンにされるまでオフです: サーバーはリクエストごとに一度に1つずつファイル全体を型付けするため、大きなファイルではエディターが独自に送信するリクエスト（開いたとき、編集後、スクロール時）によってホバーや補完が数秒間待たされることがあります。

| 種類 | 例 |
|---|---|
| `variableTypes` | `home = ENV["HOME"]` → `home: String?` |
| `blockParameterTypes` | `"ruby".then { \|name\| … }` → `name: String` |
| `returnTypes` | `def label = ENV.fetch("L")` → `def label -> String` |
| `parameterNames` | `"abc".center(10, "*")` → `width: 10, pad_string: "*"` |

ヒントはRigorが証明したことを述べるため、分からない箇所には何も表示しません: `untyped`値や`untyped`部分を含む値への型ヒントはなく、リテラルや`X.new`が代入されたローカルへのヒントもなく、RBSやインラインの`#:` / `# @rbs`アノテーションがすでに宣言している`def`へのヒントもなく、単一の引数、すでにパラメーターと同じ名前の引数、インデックス呼び出し（`h[k] = v`）、またはRigorが解決できない呼び出しへのパラメーター名もありません。ループやブロックの内部では、値を名指しする型（`1 | 2`、リテラル、整数範囲）は表示されません（Rigorはそこでは最初の反復の値しか知らない可能性があるためです）; `String`のようなクラス型は表示されます。同じことが`for`ループの後のメソッドの残りにも当てはまり、`loop do … end`ブロックの内部では型ヒントは一切表示されません。型ヒントはホバーが示す型を示し、戻り値型ヒントは`rigor sig-gen`が書く内容を示します。正確な規則は[言語サーバー仕様](../../internal-spec/language-server/#inlay-hints)にあります。

プロジェクトは`.rigor.yml`で全員に対して種類をオフにできます;エディター設定でそれをオンに戻すことはできません:

```yaml
lsp:
  inlay_hints:
    parameter_names: false
```

Neovimでは`settings = { rigor = { inlayHints = { variableTypes = true } } }`で種類をオンにし、`vim.lsp.inlay_hint.enable(true)`で表示します。VS Codeでは`rigor.inlayHints.<kind>`を設定するか、`Rigor: Toggle Inlay Hints`を実行します（これはすべての拡張機能のヒントを隠してしまう`editor.inlayHints.enabled`には触れず、セッション中のすべての種類をオン（またはオフ）に切り替えます）。

## <a id="go-to-definition"></a>定義へ移動

ローカル変数、パラメーター、またはブロックパラメーター上で定義へ移動を実行すると、それが宣言されている場所へジャンプします: パラメーター、ブロックパラメーター、またはRubyのパーサーがそれを作成するものとして読み取る最初の代入（通常の代入または演算子代入、多重代入、`for x in`、`rescue => e`、パターンキャプチャ、または`=~`の左辺にあるリテラル正規表現の名前付きキャプチャ）。ブロック内から囲むスコープのローカル変数への書き込みは囲む宣言へジャンプし、ローカル変数をシャドウするブロックパラメーターはそのブロックパラメーターへジャンプします。引数としてそのまま渡される`...`は`...`パラメーターへジャンプします。

暗黙のブロックパラメーター`it`や番号付きパラメーター（`_1`）、メソッド呼び出しや定数（後のリリースでこれらを追加します）、ファイルに構文エラーがある間、またはサーバーが保持するファイルのコピーがエディタのものと食い違っている間は何も応答されません。各ケースはサーバーの出力にその理由とともに記録されます（`definition: null (implicit_local) for …`）。開いているファイルのみを読み取るため、プロジェクトサイズにかかわらず即座に応答します。正確な規則は[言語サーバー仕様](../../internal-spec/language-server/#locals)にあります。

## <a id="code-actions"></a>コードアクション

Rigorの診断に対して、エディターのクイックフィックスメニューは次を提供します:

- **Suppress `<rule>` on this line** — 行末に`  # rigor:disable <rule>`を追記するか、その行の既存の`# rigor:disable`コメントにルールを追加します。
- **Suppress `<rule>` in this file** — shebangとマジックコメントの下に`# rigor:disable-file <rule>`を追加するか、ファイルの既存の`# rigor:disable-file`コメントにルールを追加します。
- **Open the documentation for `<rule>`** — [診断カタログ](../04-diagnostics/)内のそのルールのエントリーをブラウザーで開きます。

コメントを置けない場所では行修正は提供されません: ヒアドキュメントや複数行にまたがる文字列の内部、`__END__`の後、またはすでに別のコメントで終わっている行（`foo # note`）の上です（マーカーはそのコメント内の最初のものとしてのみカウントされるためです）。ファイル修正は引き続き提供されます。Rigorが編集をまだチェックしている間や、コメントで黙らせることのできない診断（`.rigor.yml`で報告されるもの）に対しては、どちらも提供されません。正確な規則は[言語サーバー仕様](../../internal-spec/language-server/#code-actions)にあります。

### メソッドのシグネチャを書き込む

どのRBSファイルもインラインアノテーションも宣言していない`def`に対して、エディターのRefactorメニュー（VS Code: **Refactor**…、Ctrl+Shift+R）は**Write the inferred signature of `<Class>#<method>` to `sig/<path>.rbs`**を提供します。書き込む行は`rigor sig-gen --print <file>`がそのメソッドに対して出力するものと同じであり、`rigor sig-gen --write`が書き込む先のファイル（新しいファイル、または既存ファイル内のそのメソッドのクラス）に入ります。エディターはまず変更をプレビューとして表示し、承認するまで何も書き込まれません。

このアクションはRefactorメニューにのみ現れ、クイックフィックスメニュー（Ctrl+.）やエディターが自動で表示する電球アイコンには現れません: 各リクエストはファイル全体を型付けするため大きなファイルでは数秒かかることがあり、その間Rigorは他の何にも応答しないためです。`rigor sig-gen`が書かないメソッド（privateメソッド、`initialize`、戻り値が`untyped`と型付けされるもの）に対しては、未保存の変更や構文エラーがある間、既存の`sig/`ファイルがパースできないとき、または`effects:`オプトインのあるプロジェクトでは提供されません。

## トラブルシューティング

**サーバーは起動するが診断が表示されない**。

- プロジェクトに`.rigor.yml`または`.rigor.dist.yml`があること（またはLSPルート走査がそれを見つけること）を確認します。LSPは`Configuration.discover`を使います。`rigor check`と同じロジックです。
- LSPログ（`--log=/tmp/rigor-lsp.log`）でプラグイン読み込みエラーまたはRBS環境ビルドの失敗を確認します。
- 同じプロジェクトルートから`rigor check <path>`を実行します。そこで機能すれば、LSPも機能するはずです。`rigor check`が失敗する場合は、まずそちらを修正してください。

**.rigor.ymlでオフにしているにもかかわらずルールが発火する**。

- サーバーの起動時（または`.rigor.yml`を変更した保存後）に表示された`rigor:`警告を確認してください: トップレベルでの`undefined-method: "off"`のようなスペルミスのあるキーや、どのルールも名指ししない`disable:`トークンには効果がなく、サーバーはそれを一度伝えます。同じ警告は`rigor check`のSTDERRにも表示されます。

**補完ポップアップが空**。

- 補完は型がわかっているノードでのみ発火します。型が`Dynamic[top]`に折りたたまれるレシーバーでは補完が生成されません。`rigor type-of <file>:<line>:<col>`でアナライザーがレシーバーに何の型を割り当てているかを確認します。
- 編集中のバッファサポートはベストエフォートです。パースが失敗し、かつカーソルが`.` / `::`の直後にない場合、v1 LSPは補完を返しません。より深いリカバリーはキュー待ちです（オープンな[`area:editor`のissue](https://github.com/rigortype/rigor/issues?q=is%3Aissue+is%3Aopen+label%3Aarea%3Aeditor)を参照）。

**ホバーが`untyped`ばかり表示される**。

- アナライザーがプロジェクトのRBSを読み込んでいません。`.rigor.yml`に正しい`signature_paths:`と`libraries:`があることを確認します。LSPログで`RBS::DuplicatedDeclarationError`などを確認します。

**複数のLSPセッションが競合する**。

- そうなるべきではありません。LSPは読み取り専用の`Cache::Store`を使用しており、同じプロジェクトに対する複数のプロセスがオンディスクキャッシュで競合しません。破損が見られる場合は、ログを添えてバグを報告してください。

## パフォーマンス指標

LSP v1の設計ターゲット（ウォームセッション、5Kファイルプロジェクト、現行ラップトップ）:

- コールドスタート（`initialize` → 最初のプッシュ）: 3秒未満。
- `didChange` → `publishDiagnostics`: p50 < 250ms、p95 < 500ms。
- `hover`: p95 < 100ms。
- `documentSymbol`: p95 < 50ms。
- `inlayHint`（デフォルトでオフ）: `hover`と同じクラス。どちらもリクエストごとにファイル全体を型付けするため、どちらもファイルのサイズに応じて増大します: 513行のファイルでのウォーム計測で約0.1秒、2,351行のファイルで約2秒。
- メモリ定常状態: 600 MB未満。

コールドスタートはRBS環境ビルドが支配的です。ウォームスタート（`rigor check`でウォームされた`.rigor/cache`）は1.5秒未満です。

## ステータス + ロードマップ

LSP v1 + v2はv0.1.6で着地し、`0.1.x`ラインで出荷されています。キュー待ちのフォローアップ（`textDocument/signatureHelp`、ハッシュキー補完、メソッドと定数に対する`textDocument/definition`、Ractorプールディスパッチ、rename / semanticTokens）は需要駆動です。現在のキューはオープンな[`area:editor`のissue](https://github.com/rigortype/rigor/issues?q=is%3Aissue+is%3Aopen+label%3Aarea%3Aeditor)です。

キュー待ちの機能をリクエストするかLSPの問題を報告するには、次の情報を添えてGitHub issueを開いてください: エディタ + バージョン、Rigorバージョン（`rigor version`）、LSPログ（`--log=PATH`）、最小限の再現手順。
