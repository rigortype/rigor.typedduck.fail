---
title: "Rigor MCPサーバー: AIエージェント統合"
description: "rigortype/rigor docs/manual/10-mcp-server.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/10-mcp-server.md"
sourcePath: "docs/manual/10-mcp-server.md"
sourceSha: "ff2d1b8e44e61e4c925a6a8f3cc371506959ec863916e5e138ef46a31b85b79f"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-24T19:52:55+09:00"
translationStatus: "translated"
sidebar:
  order: 9010
---

`rigor mcp`は`rigortype`に同梱されているModel Context Protocol（MCP）サーバーです。Rigorの解析ツールを改行区切りstdio上のJSON-RPC 2.0ツール呼び出しとして公開するため、AIコーディングアシスタント（Claude Code、Cursor、Cline、VS Code Copilot Chatなど）がRigorを直接呼び出せます。

## MCP対LSP: 適切な統合の選択

`rigor lsp`と`rigor mcp`は同じ基盤エンジンを公開します。違いは消費者です。

| | `rigor lsp` | `rigor mcp` |
|---|---|---|
| プロトコル | Language Server Protocol | Model Context Protocol |
| 消費者 | エディタ | AIコーディングエージェント |
| インタラクション | 継続的（編集／保存時の診断） | オンデマンド（エージェントがツールを呼び出す） |
| トランスポート | stdio（TCPキュー） | stdio（HTTPキュー） |
| 使用場面 | エディタ統合 | AI支援開発 |

両方を同時に実行しても競合はありません。

## ツール一覧

すべてのツールは読み取り専用です。書き込み側の操作（`rigor init`、`rigor baseline generate`、`rigor sig-gen --write`）は除外されています。引数とCLIの対応については[ツールリファレンス](#ツールリファレンス)を参照してください。

## 前提条件

唯一の前提条件は**`PATH`上の`rigor`**です（[Rigorのインストール](../01-installation/)を参照。シェル環境を継承しないエージェントが`rigor`を見つけられるよう`mise` shimsを推奨します）。`rigortype`をプロジェクトの`Gemfile`に追加**しないでください**。

## CLI

```sh
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

- `--transport=stdio` — デフォルトでありv1で唯一のトランスポート（HTTPはv2に予定）。
- `--config=PATH` — セッションレベルのデフォルト設定パス（呼び出しごとの`config`が優先されます。存在しないパスは`isError: true`を返します）。どちらもない場合、`Configuration.discover`がワーキングディレクトリから`.rigor.yml` / `.rigor.dist.yml`を探索します。
- `--no-skills` — [MCP経由でのバンドルされたスキル](#mcp経由でのバンドルされたスキル)なしでツールのみを提供します。

終了コード: `0`（stdin EOFでのクリーンシャットダウン）、`64`（不明な`--transport`）。

## クライアント設定

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json`（macOS）または`%APPDATA%\Claude\claude_desktop_config.json`（Windows）に追加し、Claude Desktopを再起動します（設定を固定するには`args`に`"--config=/path/to/project/.rigor.yml"`を追加します）:

```json
{
  "mcpServers": {
    "rigor": {
      "command": "rigor",
      "args": ["mcp"]
    }
  }
}
```

### Claude Code CLI

ユーザースコープで登録するか、上記のJSONブロックを使ってプロジェクトルートに`.mcp.json`をコミットします:

```sh
claude mcp add --scope user rigor -- rigor mcp
```

Claude CodeはサーバーからRigorのバンドルされたスキルも読み込みます。[MCP経由でのバンドルされたスキル](#mcp経由でのバンドルされたスキル)を参照してください。

### Cursor

同じ`mcpServers.rigor`のJSONブロックを`.cursor/mcp.json`（プロジェクト）または`~/.cursor/mcp.json`（ユーザー）に追加します。

### Cline（VS Code拡張）

Cline → MCPサーバー → サーバーを追加 → カスタムから、名前`rigor`、コマンド`rigor`、引数`["mcp"]`を追加するか、`mcpServers.rigor`のJSONブロックを`cline_mcp_settings.json`に追加します。

### 汎用 / カスタムMCPクライアント

`rigor mcp`は[MCP stdioトランスポート](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)を使います: 1行あたり1つのJSON-RPC 2.0メッセージ、`\n`終端、`Content-Length`フレームなしです。ステートレスな`2026-07-28`リビジョン（`server/discover`および`_meta["io.modelcontextprotocol/protocolVersion"]`）と、レガシーな`2024-11-05`の`initialize`ハンドシェイクの両方をサポートします。通知（notification）は`id`を持たず、レスポンスを返しません。ワイヤ契約については[`docs/internal-spec/mcp.md`](../../internal-spec/mcp/)を参照してください。

## MCP経由でのバンドルされたスキル

`rigor mcp`はRigorのバンドルされたエージェントスキル（`rigor skill`）をMCP Skills拡張（`io.modelcontextprotocol/skills`）経由で提供するため、スキルは常にインストールされた`rigor`バイナリと一致します。

Claude Code（v2.1.331以降）では、Claude Codeの[MCPスキル利用要件](https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers)に従い、ターミナル、JetBrains、ローカルデスクトップセッションでスキルが`rigor:<skill>`として表示されます（例: `/rigor:rigor-next-steps`）。クラウドセッション、`claude -p`、リモートコントロールサーバーモード、GitHub Actions、Agent SDKでは提供されません。

- **`rigor`を直接起動する**。遅いラッパー（`bundle exec`、`nix develop`、`npx`）を使うとClaude Codeがレガシープロトコルにフォールバックしてスキルをスキップすることがあります。`/mcp`で**Protocol**行を確認し、必要に応じて`MCP_PROTOCOL_NEGOTIATION=auto`で再接続してください。
- **スキルをオフにする:** `--no-skills`を渡すか、Claude Codeで`Skill(mcp__rigor__*)`を拒否します。
- **重複を避ける:**ローカルにもスキルをインストールしている場合（`npx skills`など）、`rigor:`スキルが有効な場所ではローカルのコピーを削除してください。

## ツールリファレンス

フラグの詳細なセマンティクスと出力スキーマについては、[CLIリファレンス](../02-cli-reference/)および[`docs/internal-spec/mcp.md`](../../internal-spec/mcp/)を参照してください。

| ツール | 必須引数 | 任意引数 | 対応するCLI | 備考 |
|---|---|---|---|---|
| `rigor_check` | — | `paths`, `config` | `rigor check --format json` | JSON診断レポート |
| `rigor_type_of` | `file`, `line`, `col` | `config` | `rigor type-of --format json` | 1ベースの`line`と`col` |
| `rigor_triage` | — | `paths`, `top` (`10`), `config` | `rigor triage --format json` | ルール分布、`selectors`、`hotspots`、`hints` |
| `rigor_lens` | `files` | `config` | `rigor lens --format json` | 実験段階の`lens/v0`宣言マップ |
| `rigor_definition` | `target` | `overrides`, `config` | `rigor definition --format json` | 実験段階の`navigation/v0`定義箇所 |
| `rigor_references` | `target` | `limit`, `offset`, `mentions`, `verdict`, `deadline`, `config` | `rigor references --format json` | 実験段階の`navigation/v0`名前台帳 |
| `rigor_symbols` | `query` | `limit`, `offset`, `config` | `rigor symbols --format json` | 実験段階の`navigation/v0`宣言検索 |
| `rigor_annotate` | `file` | `config` | `rigor annotate --no-color` | `#=>`コメント付きプレーンテキストRubyソース |
| `rigor_sig_gen` | — | `paths`, `params` (`"untyped"` \| `"observed"`), `config` | `rigor sig-gen --print --format json` | RBSスケルトン候補 |
| `rigor_explain` | — | `rule` | `rigor explain --format json` | ルールID、エイリアス、ファミリープレフィックス、または省略でフルカタログ |
| `rigor_coverage` | — | `paths`, `config` | `rigor coverage --format json` | 精度ティア内訳 |

- **ナビゲーション**（[Finding definitions and references](../20-navigating-code/)）: `target`はシンボル（`Foo#bar`、`Foo.baz`、`rigor_definition`は`Foo`も可）または`FILE:LINE:COL`です。拒否された回答や曖昧な回答も通常の結果（`isError: false`）であり、ドキュメントに`reason`または`candidates`が含まれます。`rigor_references`の回答では、未解決の行は非呼び出し元であると証明されたわけではなく、行がないこともメソッドが未使用である証拠にはなりません。`not_seen`に検索対象外となったものが列挙されます。`rigor_symbols`は名前の一部（`query`）で宣言を検索し、出力された名前はそのまま他の2つのツールの`target`として使えますが（`rigor_references`はメソッドのみ対象）、どちらも拒否する場合があります（`rigor_definition`は値定数や`attr_*`・`define_method`名を、`rigor_references`はクラス・定数・演算子を拒否します）。行がないことは名前が存在しない証拠にはならず、`not_seen`に一覧に含まれないものが列挙されます。これら3つのツールの初回呼び出しではプロジェクトワールドが構築され、大規模プロジェクトでは数十秒かかることがありますが、サーバーは1つのワールドをメモリに保持するため、同じ`config`での以降の呼び出しではそのコストが省略されます。各呼び出しはディスク上の設定、lockfile、シグネチャ、`pre_eval:`ファイル、プラグイン入力、ソースを確認し、変更されたものを再構築または再読み込みするため、編集は次の呼び出しに反映されます。別の`config`での呼び出しでは再構築が行われ、ソースからメソッドを宣言するプラグイン（`rigor-devise`や`rigor-dry-struct`など）配下のソース編集でも再構築されます。`dependencies.source_inference`の下では毎回再構築されます。`rigor_references`は呼び出しごとにその名前を綴るファイルを型付けします。
- **1回に1呼び出し:**サーバーはリクエストを到着順に処理し、ツール呼び出しの実行中は他の処理を行いません。呼び出しに時間制限はなく、`notifications/cancelled`でも停止しません。`rigor_references`の`deadline`は他のファイルの型付けのみを制限し、呼び出し全体は制限しません。
- **`config_warnings`:** `rigor_check`は自身のJSONペイロード内に設定警告を含めます。`config`を受け取るその他のすべてのツールは、警告がある場合に2つ目の`text`コンテンツブロック`{"config_warnings": [...]}`を追加します。
- **スキーマ通知:** `rigor_type_of`と`rigor_explain`は、今後の`{ "schema_version": 1, ... }`ラッパーに関するCLI非推奨通知を含む末尾の`text`ブロックを追加します。
- **`isError`:**正常完了時は（診断が見つかった場合や`rigor_check`が存在しないパスを受け取った場合でも）`false`、使用法／ランタイムの失敗（読み取り不能な`config`や、測定対象Rubyファイルがない`rigor_coverage`など）では`true`です。

## トラブルシューティング

**MCPサーバーは起動するがクライアントにツールが表示されない**。
ハンドシェイクを直接テストします:

```sh
echo '{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"0"}}}' | rigor mcp
```

失敗する場合は`rigor`が`PATH`上にありません（[Rigorのインストール](../01-installation/)を参照）。

**Claude Codeに`rigor_*`ツールは表示されるが`rigor:`スキルが表示されない**。
`claude --version`が2.1.331以降でセッションがMCPスキルをサポートしていることを確認し、`/mcp`で**Protocol**行を確認し（遅い`bundle exec` / `nix develop`ラッパーを避け`MCP_PROTOCOL_NEGOTIATION=auto`で再接続）、`--no-skills`が渡されていないことを確認してください。

**`rigor_check` / `rigor_triage`が空の診断を返す、または`rigor_lens`が`outside_project`を報告する**。
`Configuration.discover`はサーバーのワーキングディレクトリから実行されます。`args`に`--config=/path/to/project/.rigor.yml`を渡すか、ツール呼び出しに絶対`paths`を渡してください。

**`rigor_type_of`が`isError: true`を報告する**。
ディスク上で読み取り可能な正確なパスを渡してください（AIエージェントからは絶対パスを推奨）。

**最初の呼び出しは遅く、その後は速い**。
最初の呼び出しでRubyの`require`キャッシュとRBS環境がコールドブートされます（`rigor check`でウォームされた`.rigor/cache`により高速化されます）:

| ツール | コールド（最初の呼び出し） | ウォーム（以降の呼び出し） |
|---|---|---|
| `rigor_explain` | < 200 ms | < 5 ms |
| `rigor_type_of` | ~1.5秒 | ~200 ms |
| `rigor_check`（小プロジェクト） | ~2秒 | ~500 ms |
| `rigor_triage`（小プロジェクト） | ~2秒 | ~700 ms |
