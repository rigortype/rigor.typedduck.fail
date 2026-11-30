---
title: "Rigor MCPサーバー: AIエージェント統合"
description: "rigortype/rigor docs/manual/10-mcp-server.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/10-mcp-server.md"
sourcePath: "docs/manual/10-mcp-server.md"
sourceSha: "3dd5d03adeea03cec125613964397a4ea086ed853ba1a97cd8783d6d43f59c64"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
sourceDate: "2026-11-03T07:18:31+09:00"
translationStatus: "translated"
sidebar:
  order: 9010
---

`rigor mcp`は`rigortype` gemに同梱されているModel Context Protocol（MCP）サーバーです。Rigorの解析ツールを改行区切りstdioストリーム上のJSON-RPC 2.0ツール呼び出しとして公開するため、AIコーディングアシスタント（Claude Code、Cursor、Cline、VS Code Copilot Chat、その他のMCP対応エージェント）がセッション中にRigorを直接呼び出せます。

## MCP対LSP: 適切な統合の選択

`rigor lsp`と`rigor mcp`は同じ基盤エンジンを公開します。違いは消費者です。

| | `rigor lsp` | `rigor mcp` |
|---|---|---|
| プロトコル | Language Server Protocol | Model Context Protocol |
| 消費者 | エディタ | AIコーディングエージェント |
| インタラクション | 継続的（セーブのたびに診断をプッシュ） | オンデマンド（エージェントが判断したときにツールを呼び出す） |
| トランスポート | stdio（TCPキュー） | stdio（HTTPキュー） |
| 使用場面 | エディタ統合 | AI支援開発 |

インラインの診断とNeovim、VS Code、Helix、Emacsでのホバーを得るには`rigor lsp`を使います。AIエージェントがリファクタ提案前に型チェックし、カーソル位置の型を調べ、コードレビューセッションのコンテキストとしてプロジェクトの診断セットをトリアージできるようにするには`rigor mcp`を使います。

両方を同時に実行しても競合はありません。

## ツール一覧

| ツール | 基盤コマンド | 返り値 |
|---|---|---|
| `rigor_check` | `rigor check --format json` | JSON診断レポート |
| `rigor_type_of` | `rigor type-of --format json` | `FILE:LINE:COL`のJSON型 |
| `rigor_triage` | `rigor triage --format json` | JSON分布 + クラス／メソッドセレクタ + ホットスポット + ヒント |
| `rigor_lens` | `rigor lens --format json` | JSON `lens/v0`宣言マップ（実験段階） |
| `rigor_annotate` | `rigor annotate --no-color` | 注釈付きRubyソース |
| `rigor_sig_gen` | `rigor sig-gen --print --format json` | JSON RBSスケルトン候補 |
| `rigor_explain` | `rigor explain --format json` | JSONルールカタログエントリー |
| `rigor_coverage` | `rigor coverage --format json` | JSON精度ティア内訳 |

すべてのツールは読み取り専用です。書き込み側の操作（`rigor init`、`rigor baseline generate`、`rigor sig-gen --write`）は意図的に除外されています。プロジェクトファイルの変更は開発者が行うものであり、エージェントのツール呼び出しではありません。

## 前提条件

唯一の前提条件は**`PATH`上の`rigor`**、`rigor check`と`rigor lsp`が既に使っているのと同じ実行ファイルです。[Rigorのインストール](../01-installation/)のどのインストールチャネルでも提供されます;`mise`が推奨チャネルです。shims経由でシェル環境を継承しないプロセス（AIエージェント）にも`rigor`を利用可能にするためです。

`rigortype`をプロジェクトの`Gemfile`に追加**しないでください**。Rigorはツールであり、ライブラリではありません。[Rigorのインストール §「推奨: ランタイムバージョンマネージャー」](../01-installation/#推奨-ランタイムバージョンマネージャー)を参照してください。

## CLI

```sh
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

- `--transport=stdio`: デフォルト;v1で受け付ける唯一の値。HTTPトランスポートはv2に先送り。
- `--config=PATH`: セッションレベルのデフォルト設定パス。個々のツール呼び出しが独自の`config`引数を提供でき、それが優先されます。ファイルが存在しないパスは、セッションのデフォルトと呼び出しごとの`config`の双方において、デフォルトへの暗黙の切り替えではなくエラーとなります（呼び出しは`isError: true`を返します）。どちらもない場合、`Configuration.discover`がワーキングディレクトリから`.rigor.yml` / `.rigor.dist.yml`を探索します。
- `--no-skills`: バンドルされたスキルを提供しません（[MCP経由でのバンドルされたスキル](#mcp経由でのバンドルされたスキル)を参照）;サーバーはその場合ツールのみを提供します。

終了コード: 0（クリーンシャットダウン、stdin EOF）、64（不明な`--transport`）。

## クライアント設定

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json`（macOS）または`%APPDATA%\Claude\claude_desktop_config.json`（Windows）にエントリーを追加します:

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

Claude Desktopを再起動します。`rigor_check`、`rigor_type_of`などのツールがモデルのツールパレットに表示されます。特定のプロジェクト設定に解析をピン留めするには:

```json
{
  "mcpServers": {
    "rigor": {
      "command": "rigor",
      "args": ["mcp", "--config=/path/to/project/.rigor.yml"]
    }
  }
}
```

### Claude Code CLI

`claude mcp add`でサーバーを登録します。ユーザースコープにすると、すべてのプロジェクトで利用可能になります:

```sh
claude mcp add --scope user rigor -- rigor mcp
```

代わりにチームと共有するには、プロジェクトルートに`.mcp.json`をコミットします:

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

登録すると、Claude Codeはこれから編集しようとするファイルに対して`rigor_check`を呼び出し、提案の裏付けに`rigor_type_of`を使い、クリーンアップ計画を提案する前にプロジェクトの診断の全体像を把握するために`rigor_triage`を実行できるようになります。また、サーバーからRigorのバンドルされたスキルも読み込みます;次のセクションを参照してください。

### Cursor

`.cursor/mcp.json`（プロジェクトルート）または`~/.cursor/mcp.json`（ユーザーレベル）に追加します:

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

CursorのComposerはRigorツールを組み込み機能と並べて提供します。`rigor_check`はComposerリファクタの前に特に有用です。まず実行して現在の診断ベースライン（baseline）を把握し、その後で比較します。

### Cline（VS Code拡張）

Clineパネル → MCPサーバー → サーバーを追加 → カスタムを開き、以下を入力します:

| フィールド | 値 |
|---|---|
| 名前 | `rigor` |
| コマンド | `rigor` |
| 引数 | `["mcp"]` |

またはClineの`cline_mcp_settings.json`に直接追加します:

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

### 汎用 / カスタムMCPクライアント

`rigor mcp`は[MCPstdioトランスポート](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)を使います: 1行1つのJSON-RPC 2.0メッセージ、`\n`終端、`Content-Length`フレームなし。この規約に従うどのクライアントでも動作します。

以下すべての規範的な記述 ── エラ（era）、メソッド、エラーコード、ツールargvおよび結果ブロック ── は[`docs/internal-spec/mcp.md`](../../internal-spec/mcp/)にあります;このセクションはウォークスルーです。

サーバーは2つのプロトコルエラを話し、リクエストのみからリクエストごとに1つを選択します:

- **リビジョン2026-07-28**（ステートレス）。ハンドシェイクはありません。すべてのリクエストは`params._meta["io.modelcontextprotocol/protocolVersion"]`および`params._meta["io.modelcontextprotocol/clientCapabilities"]`を運び、すべての結果は`resultType: "complete"`を運びます。`server/discover`はサポートされているバージョン（`["2026-07-28"]`）、ケイパビリティ、および`_meta["io.modelcontextprotocol/serverInfo"]`配下のサーバー情報を返します。すべての結果もその`_meta`キー配下にサーバー情報を運びます。サーバーが話さないバージョンには`data.supported`および`data.requested`を伴うエラー`-32022`が返されます;バージョンなしの`server/discover`、または`clientCapabilities`なしのバージョン付きリクエストには`-32602`が返されます。Claude Codeはまず`server/discover`でプローブし、時間内に応答が来ない場合はレガシーハンドシェイクにフォールバックします。`nix develop`でラップされたものなど、起動が遅いローンチではレガシープロトコルに着地することがあります;ツールはどちらでも同じように動作します。
- **レガシー**（`initialize`、`2024-11-05`で応答）。`_meta`バージョンフィールドを持たないその他のリクエストは、このリビジョンが存在する前とまったく同じように応答されるため、古いクライアントに変更はありません。

2026-07-28のやり取り:

```
→  {"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
←  {"jsonrpc":"2.0","id":1,"result":{"resultType":"complete","supportedVersions":["2026-07-28"],"capabilities":{"tools":{"listChanged":false}},"ttlMs":3600000,"cacheScope":"public","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"rigor","version":"0.2.1"}}}}
→  {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
←  {"jsonrpc":"2.0","id":2,"result":{"resultType":"complete","tools":[...],"ttlMs":3600000,"cacheScope":"public","_meta":{"io.modelcontextprotocol/serverInfo":{"name":"rigor","version":"0.2.1"}}}}
```

レガシー初期化シーケンス:

```
→  {"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"my-agent","version":"1.0"}}}
←  {"jsonrpc":"2.0","id":0,"result":{"protocolVersion":"2024-11-05","capabilities":{"tools":{"listChanged":false}},"serverInfo":{"name":"rigor","version":"0.2.1"}}}
→  {"jsonrpc":"2.0","method":"notifications/initialized"}
→  {"jsonrpc":"2.0","id":1,"method":"tools/list"}
←  {"jsonrpc":"2.0","id":1,"result":{"tools":[...]}}
```

`notifications/*`以外のすべてのメッセージはレスポンスを必要とします。`notifications/*`は`id`を持たず、静かに消費されます。

## MCP経由でのバンドルされたスキル

Rigorはgem内にAgent Skills、すなわち`rigor skill`が一覧表示する`skills/`を同梱しています。`rigor mcp`はそれらをMCP Skills拡張（`io.modelcontextprotocol/skills`）経由でも提供します。この拡張を実装したクライアントはツールを実行するのと同じ`rigor`バイナリからスキルを読み込むため、スキルがインストールされているものとは異なるRigorバージョンを記述することはなく、追加でインストールまたは更新するものもありません。

Claude Code（v2.1.331以降、MCPスキルが有効な環境）では、スキルは`rigor:<skill>`として表示されます（例: `/rigor:rigor-next-steps`）。これらはターミナルセッション、JetBrains IDE、およびローカルデスクトップセッションで提供されます。クラウドセッション、`claude -p`、`claude remote-control`サーバーモード、GitHub Actions、およびAgent SDKでは提供されません。Claude Codeはプラン、ログイン、モデル、接続によってもこれらを制限します（たとえばTeamおよびEnterprise組織では有効になっており、カスタム`ANTHROPIC_BASE_URL`やクラウドプロバイダでは提供されません）。その[MCPスキル利用要件](https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers)が一次情報です。

要件と制御:

- **インストールされた`rigor`を直接起動する**。Claude Codeがスキルに必要な新しいプロトコルリビジョンをstdioサーバーに問い合わせるのは、サーバーが高速に起動するときだけです; 3秒未満に収めることが推奨されています。`bundle exec`、`nix develop`、`npx`経由でサーバーを起動しないでください。起動が遅い場合、Claude Codeは古いプロトコルで接続し、7日間は再度問い合わせないことがあります。確認するには`/mcp`を開き、`rigor`サーバー上の**Protocol**行を探してください。より早く再度問い合わせるには、`MCP_PROTOCOL_NEGOTIATION=auto`を指定してClaude Codeを起動し、**Reconnect**を選択します。
- **スキルをオフにする**。`rigor mcp --no-skills`はツールのみを提供します。Claude Codeではパーミッションルール`Skill(mcp__rigor__*)`を拒否することもできます。
- **ローカルにもインストールされているスキル**。エージェントのスキルディレクトリにもスキルをインストールしている場合（たとえば`npx skills`などで）、Claude Codeはそれぞれを2回一覧表示します: `rigor-next-steps`と`rigor:rigor-next-steps`です。Claude CodeがMCPスキルを提供している場所では、`rigor:`のコピーを残し、ローカルのものを削除してください。`rigor:`のコピーは常にインストールされたバイナリと一致するためです。他のエージェント向け、およびMCPスキルを提供しない上記のClaude Codeサーフェス向けには、ローカルインストールを保持してください。

サーバーは各スキルの`SKILL.md`および`references/*.md`ファイルのみを提供し、それぞれにクライアントが使用前にチェックするSHA-256ダイジェストとサイズが付与されます。規範的な契約は内部仕様の[`docs/internal-spec/mcp.md`](../../internal-spec/mcp/)です。

## ツールリファレンス

`config`引数を取るすべてのツールは、設定の警告 ── 効力のないキーやどのルールも名指ししない`disable:`トークンなど、`rigor check`がSTDERRに出力するもの ── を報告します。`rigor_check`はそれらを自身のドキュメント内に保持します;その他のすべてのツールは、変更されないツールの独自出力の後に、1つのJSONオブジェクトを保持する2つ目の`text`コンテンツブロックを追加します:

```json
{"config_warnings": [{"kind": "unknown_key", "message": "`undefined-method` is not a recognized configuration key; it has no effect.", "key": "undefined-method", "suggestion": null}]}
```

各エントリーは`rigor check --format json`の`config_warnings`エントリーの形状を持ちます。設定に警告がない場合や、設定のロードに失敗した場合（ツールがそのエラー自体を報告します）には、そのようなブロックは存在しません。

`rigor_type_of`と`rigor_explain`が出力するJSONは、次のマイナーリリースでトップレベルの形状が変わります（`{ "schema_version": 1, "results" | "rules" | "skip_reasons": [...] }`）。それまでは、呼び出しが成功した場合、`config_warnings`ブロックの後に、CLIがSTDERRに出力する1行の注意書きを含む最後の`text`コンテンツブロックが追加されます。ツール自体のドキュメントは変更されません。

### rigor_check

1つ以上のRubyファイルまたはディレクトリを型エラー、未定義メソッド、引数数の不一致、nilレシーバーリスクについて解析します。

**入力:**

| 引数 | 型 | 必須 | デフォルト |
|---|---|---|---|
| `paths` | `string[]` | いいえ | 設定済みパス |
| `config` | `string` | いいえ | セッションデフォルト |

**返り値:** JSON（`rigor check --format json`と同じ構造）。

```json
{
  "diagnostics": [
    {
      "path": "app/models/user.rb",
      "line": 42,
      "column": 5,
      "rule": "call.undefined-method",
      "severity": "error",
      "message": "undefined method `naem` for String"
    }
  ]
}
```

`.rigor.yml`に[設定警告](../03-configuration/)（効力のないキーや`disable:`トークン）がある場合、ドキュメントは`rigor check --format json`と同様に`config_warnings`の下にそれらを保持します。

`isError`は、診断が見つかった場合でも実行が正常完了したときは`false`です。`isError: true`は使用法またはランタイムの失敗（読み取り不能な`config`、あるいは測定対象が残らない`paths`を指定した`rigor_coverage`呼び出しなど）を示します。`rigor_check`に存在しないパスが渡された場合はこれらに該当せず、診断情報として報告され、呼び出しは`isError: false`を返します。

**典型的なエージェントの使い方:**エージェントが編集しようとするファイルに対して`rigor_check`を呼び出してベースラインを記録し、編集を適用し、再度呼び出して2つの診断配列の差分を取ることで変更が問題を導入または解決したかを確認する。

---

### rigor_type_of

特定のソース位置での式の推論型を取得します。

**入力:**

| 引数 | 型 | 必須 |
|---|---|---|
| `file` | `string` | はい |
| `line` | `integer`（1ベース） | はい |
| `col` | `integer`（1ベース） | はい |
| `config` | `string` | いいえ |

**返り値:** JSON（`rigor type-of --format json`と同じ）。

```json
{
  "file": "lib/order.rb",
  "line": 17,
  "column": 10,
  "node": "LocalVariableReadNode",
  "type": "Integer | nil",
  "erased": "Integer?"
}
```

**典型的なエージェントの使い方:**ホバー説明の根拠（「このカーソル位置の`x`の型は何か？」）、またはシグネチャを生成する前の型仮定の検証。

---

### rigor_triage

プロジェクトの診断ストリームを要約します: ルール分布、クラス／メソッドセレクタ、ファイルごとのホットスポット、最も一般的なエラークラスタに対するヒューリスティックヒント。

**入力:**

| 引数 | 型 | 必須 | デフォルト |
|---|---|---|---|
| `paths` | `string[]` | いいえ | 設定済みパス |
| `top` | `integer` | いいえ | `10` |
| `config` | `string` | いいえ | セッションデフォルト |

**返り値:** JSON（`rigor triage --format json`と同じ）。

```json
{
  "summary": { "total": 488, "error": 480, "warning": 8, "info": 0 },
  "distribution": [
    { "rule": "call.possible-nil-receiver", "count": 212 }
  ],
  "selectors": [
    { "receiver": "String", "method": "squish", "count": 31, "files": 12,
      "rules": { "call.undefined-method": 31 } }
  ],
  "hotspots": [
    { "file": "app/models/account.rb", "count": 38,
      "by_rule": { "call.possible-nil-receiver": 30 } }
  ],
  "hints": [
    { "id": "activesupport-core-ext", "confidence": "likely",
      "diagnostic_count": 365, "summary": "...", "action": "..." }
  ],
  "include_info": false
}
```

デフォルトでは`distribution` / `selectors` / `hotspots`配列はactionableな診断（`error` + `warning`）のみをカウントします。`info`（大半はプラグインのrecognition trace）は除外されるため、これらのカウントは`summary.total`に合計されず、`include_info`は`false`になります。`summary.info`は依然として完全なinfoカウントを報告し、hintsは依然としてすべての診断を参照します。

`selectors`配列は（クラス,メソッド）軸です。各行はディスパッチ先で、その`count`、distinct-`files`の広がり、`rule`ごとの内訳を持ち、正規化されたレシーバークラスをキーとします。だからエージェントは「どのメソッドに診断が集中しているか？」を、`message`を解析することなく構造化フィールドから答えられます。

**典型的なエージェントの使い方:**コードレビューまたはクリーンアップセッションの開始時に`rigor_triage`を実行して、どのルールとファイルに注力するかを決める前に診断の全体像を把握する。最もレバレッジの高いクラス／メソッドを得るには`selectors`を`count`でソートし、システム的なクラスタを単発のバグから分離するには`files`でフィルタする。

---

### rigor_lens

指定されたファイルが宣言するクラス、モジュール、メソッド、属性を、`rigor check`がそれぞれに与える型およびその型の由来とともにマップします。ドキュメントは実験段階の`lens/v0`形式です（[内部仕様](../../internal-spec/lens/)）。コマンドについては[推論型の検査](../05-inspecting-types/)を参照してください。

**入力:**

| 引数 | 型 | 必須 |
|---|---|---|
| `files` | `string[]` | はい |
| `config` | `string` | いいえ |

**返り値:** JSON。各ファイルはその`status`、`sites`、`omissions`、`diagnostics`を運び、`members`がシグネチャを保持します。

**典型的なエージェントの使い方:**ファイルを編集したり型を書いたりする前に、そのファイルやクラスが何を提供し、そのメソッドがすでにどのような契約を持っているかを把握する。1回の呼び出しですべてのファイルを渡してください: 各呼び出しは1回の解析を実行し、プロジェクトでの最初の呼び出しはフルの`rigor check`のコストがかかります。パス、サイトキー、キャッシュはサーバーが起動したディレクトリからの相対となるため、プロジェクトルートから起動してください; `--config`はどのファイルがプロジェクトに属するかを修正するものであり、パスの書き方を修正するものではありません。

---

### rigor_annotate

指定されたRubyソースファイルに各行の最後の式の型を`#=>`コメントとして付加して返します。`def`ヘッダー行はメソッドの推論戻り値型を表示します。

**入力:**

| 引数 | 型 | 必須 |
|---|---|---|
| `file` | `string` | はい |
| `config` | `string` | いいえ |

**返り値:**プレーンテキスト（注釈付きRubyソース）。JSONではありません。

```ruby
module Rigor
  VERSION = "0.2.1"  #=> "0.2.1"
end
```

**典型的なエージェントの使い方:** `rigor_type_of`を行ごとに呼び出すことなく、特定のファイルを通じてRigorが型を推論する方法を理解する。

---

### rigor_sig_gen

RubyソースファイルからRBSスケルトンシグネチャを推論して生成します。

**入力:**

| 引数 | 型 | 必須 | デフォルト |
|---|---|---|---|
| `paths` | `string[]` | いいえ | 設定済みパス |
| `params` | `"untyped"` \| `"observed"` | いいえ | `"untyped"` |
| `config` | `string` | いいえ | セッションデフォルト |

`params: "observed"`はプロジェクトのテストルート（設定された`test_paths:`、または`spec/`と`test/`のうち存在する方）から呼び出し箇所の引数型を収集します。

`params: "observed"`の下では、レスポンスはトップレベルの`observation`オブジェクト`{"paths": [...], "missing": [...]}`も運びます: 読み取られたテストルートと、存在しないかコレクターが読み取らなかった（ディレクトリでも`.rb`ファイルでもない）宣言されたテストルートです。両方が空の場合はテストルートが見つからなかったことを意味し、すべてのパラメータは`untyped`のままになります。このキーはデフォルトの`untyped`ポリシーの下では存在しません。

**返り値:** JSON（`rigor sig-gen --print --format json`と同じ）。

```json
{
  "candidates": [
    {
      "class_name": "Order",
      "method_name": "total",
      "kind": "instance",
      "classification": "new-method",
      "rbs": "def total: () -> Integer"
    }
  ]
}
```

分類: `new-file`、`new-method`、`tighter-return`、`equivalent`、`skipped`。

ディレクトリでも`.rb`ファイルでもない`paths`エントリーは、`rigor_check`が使用する形式（`"message": "no such file or directory"`）で、トップレベルの`diagnostics`配列の下に報告されます。読み取られたパスと共にある場合は警告となり、1つも読み取られなかった場合はエラーとなります。`diagnostics`のない空の`candidates`リストは、生成対象が見つからなかったことを意味します。

**典型的なエージェントの使い方:** `rigor_sig_gen`を呼び出してどのメソッドが`sig/`に書く価値のある精確な戻り値を持つかを確認し、候補を生成して挿入する。エージェントはシグネチャを自動的に書く**べきではありません**。候補を人間のレビューのために提示し、確認済みエントリーのみを`rigor sig-gen --write`で適用する。

---

### rigor_explain

1つまたはすべてのRigor診断ルールの説明を調べます。

**入力:**

| 引数 | 型 | 必須 | 備考 |
|---|---|---|---|
| `rule` | `string` | いいえ | 省略するとフルカタログを取得 |

受け付ける値: 正規ルールID（`call.undefined-method`）、レガシーエイリアス（`undefined-method`）、またはファミリープレフィックス（`call`、`flow`、`def`、`assert`、`dump`、`global`、`suppression`、`static`、`effect`）。

**返り値:** JSON（ルールカタログエントリーの配列）。

```json
[
  {
    "id": "call.undefined-method",
    "summary": "Method not found on the inferred receiver type.",
    "severity_authored": "error",
    "since": "0.0.1",
    "fires_when": ["..."],
    "does_not_fire_when": ["..."],
    "suppression": "# rigor:disable call.undefined-method"
  }
]
```

**典型的なエージェントの使い方:**診断をユーザーに説明する、または特定の状況でルールが発火するかどうかを調べて発見が実際のバグかどうかを判断する。

---

### rigor_coverage

型精度カバレッジを報告します: Rigorが`Constant` / `Nominal` / shaped / refined（精確）として型付けする式の割合対`Dynamic[top]`または`top`（不透明）の割合。

**入力:**

| 引数 | 型 | 必須 |
|---|---|---|
| `paths` | `string[]` | いいえ |
| `config` | `string` | いいえ |

**返り値:** JSON（`rigor coverage --format json`と同じ）。

存在しない、またはRubyファイルではない`paths`エントリーは、`rigor coverage`が報告する通りに報告されます。測定されたファイルと並んでスキップされます。その場合、結果にはCLIのstderrがフィルタリングされずに第2のテキストブロックとして含まれます: `missing.rb:1:1: warning: no such file or directory (skipped)`などのパス警告やその他の警告です。Rubyファイルを保持するエントリーが1つもない場合、呼び出しは`isError: true`となり、ブロックにその旨が記載されます。

```json
{
  "summary": {
    "files_processed": 12,
    "expressions_typed": 3841,
    "precision_ratio": 0.447
  },
  "tiers": {
    "constant": 312, "nominal": 903, "shaped": 46,
    "refined": 71, "bot": 381,
    "dynamic_specific": 512, "dynamic_top": 1498, "top": 118
  },
  "files": [
    {
      "path": "lib/order.rb",
      "expressions_typed": 214,
      "precision_ratio": 0.612
    }
  ]
}
```

**典型的なエージェントの使い方:** foldルールやRBSアノテーションを追加した影響を測定する。前後で`rigor_coverage`を呼び出して`precision_ratio`のデルタを比較する。

---

## トラブルシューティング

**MCPサーバーは起動するがクライアントにツールが表示されない**。

ターミナルで`rigor mcp`を手動で実行してハンドシェイクを送信します:

```sh
echo '{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"0"}}}' | rigor mcp
```

JSONレスポンスが返るはずです。何も返らないかシェルエラーが出る場合、`rigor`が`PATH`上にありません。まずインストールパスを修正してください（[Rigorのインストール](../01-installation/)を参照）。

**Claude Codeに`rigor_*`ツールは表示されるが、`rigor:`スキルが表示されない**。

以下の順序で確認してください:

- `claude --version`が2.1.331以降であり、プラン、ログイン、モデル、およびセッションでMCPスキルが有効になっていること。`claude -p`やクラウドセッションでは提供されません;残りの条件はClaude Codeの[MCPスキル利用要件](https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers)に列挙されています。
- `/mcp`に`rigor`の**Protocol**行が表示されていること。表示されていない場合、クライアントは古いプロトコルにフォールバックしており、通常は起動が遅かったことが原因です。インストールされた`rigor`を直接起動し、`MCP_PROTOCOL_NEGOTIATION=auto`で再接続してください（[MCP経由でのバンドルされたスキル](#mcp経由でのバンドルされたスキル)を参照）。
- サーバーが`--no-skills`付きで起動されていないこと。

**`rigor_check` / `rigor_triage`がエラーのあるプロジェクトで空の診断配列を返す、あるいは`rigor_lens`がすべてのファイルを`outside_project`と報告する**。

ツールはMCPサーバーが起動したワーキングディレクトリから`Configuration.discover`を使います。クライアントがホームまたは一時ディレクトリから`rigor mcp`を起動した場合、`.rigor.yml`が見つからず設定済みパスが空のセットにデフォルトします。対処法:

- 起動時に`--config=/path/to/project/.rigor.yml`を渡す:
  `"args": ["mcp", "--config=/path/to/project/.rigor.yml"]`
- またはツール呼び出しに絶対`paths`引数を渡す:
  `{ "name": "rigor_check", "arguments": { "paths": ["/path/to/project/lib"] } }`

**`rigor_type_of`が`isError: true`を報告する**。

ファイルパスはサーバープロセスから読み取り可能なオンディスクの正確なパスでなければなりません。相対パスはサーバーのワーキングディレクトリから解決されます。曖昧さを避けるためAIエージェントからは絶対パスを使ってください。

**最初の呼び出しは遅く、その後は速い**。

セッションの最初の呼び出しでRubyの`require`キャッシュのコールドブートが行われます;以降の呼び出しではロード済みエンジンコードを再利用します。期待されるウォームパスのレイテンシ:

| ツール | コールド（最初の呼び出し） | ウォーム（以降の呼び出し） |
|---|---|---|
| `rigor_explain` | < 200 ms | < 5 ms |
| `rigor_type_of` | ~1.5秒 | ~200 ms |
| `rigor_check`（小プロジェクト） | ~2秒 | ~500 ms |
| `rigor_triage`（小プロジェクト） | ~2秒 | ~700 ms |

コールドスタートはRBS環境構築が支配的です。事前の`rigor check`実行でウォームアップされた`.rigor/cache`で大幅に短縮されます。

## ステータスとロードマップ

`rigor mcp`は7つのツールとstdioトランスポートを伴ってv0.1.10で出荷され、v0.4.4で`rigor_lens`が加わりました。キューされたフォローアップは需要駆動です:

- **HTTPトランスポート**（スライス（slice）2）: CI / リモートエージェント向けの`--transport=http`;最小限のRackエンドポイント。
- **コール間環境キャッシュ**（スライス3）: コール間でウォームな`Environment` + `Cache::Store`をサーバー内に保持し、`mtime`ベースのチェックで無効化;同じプロジェクトへの繰り返し呼び出しのウォームパスレイテンシをほぼゼロに削減。
- **`rigor_check`バッファモード**: ファイルパスの代わりに（または加えて）インメモリのソースバッファを受け付ける;`--tmp-file` / `--instead-of`エディタモードフラグをミラー。AIエージェントがファイルの内容をインメモリで編集して書き込む前にチェックしたいときに有用。
- **`rigor_baseline_generate`（書き込み側、ゲート付き）**: 確認済みの書き込み権限を持つエージェント向けの明示的オプトインの書き込みツール。明確な需要シグナルが出るまで先送り。

キューされた機能のリクエストや問題の報告はGitHub issueを開いてください: MCPクライアント + バージョン、Rigorバージョン（`rigor version`）、問題を引き起こしたJSON-RPC交換を含めてください。
