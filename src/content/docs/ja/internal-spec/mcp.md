---
title: "`rigor mcp`: MCPサーバー"
description: "rigortype/rigor docs/internal-spec/mcp.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/mcp.md"
sourcePath: "docs/internal-spec/mcp.md"
sourceSha: "c1d8101f32a2714a5946f88a6602d7aa56d372e530090f06fce726d8bc610ba5"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実装に対して拘束力あり**。`rigor mcp`の権威ある仕様（[ADR-33](../../adr/33-mcp-server/)、ユーザーガイド: [マニュアル第10章](../../manual/10-mcp-server/)）。この挙動を変更する場合は、同じPR内で本ページを更新しなければなりません（MUST）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。

## 非契約サーフェス

クライアントは以下に依存してはなりません（MUST NOT）: JSON-RPCエラーの`message`テキスト、ツールの`description`文言、正確な`ttlMs`整数値、JSONキーやargvオプションの順序、`Rigor::VERSION`と一致すること以外の`serverInfo.version`、または明記された場合を除く不正なクライアントリクエストへのレスポンス。

## 呼び出しとトランスポート

```text
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

- `--transport`: `stdio`のみ（その他は終了コード`64`）。`--config=PATH`: 欠落ファイルは起動時に終了コード`64`。`--no-skills`: [§ スキル](#スキル)を無効化します。stdinのEOFまで実行し（`exit 0`）、呼び出し間でロード済みRuby/gemコードをプロセス内に保持します。
- **Stdio JSON-RPC 2.0:** stdin/stdout上の改行区切りJSON（`Content-Length`なし）。stdoutにはJSON-RPCレスポンス行のみを含めなければならず（MUST）、ログはstderrへ出力します。リクエストは逐次実行され、非nullの`id`を持つすべてのリクエストは1つのレスポンスを受け取り、通知（欠落/`null`の`id`）は受け取りません。
- **エラー耐性:**不正なJSON（`-32700`）、非オブジェクト/不正な`id`（`-32600`）、未知のメソッド（`-32601`）、不正なパラメータ（`-32602`）、およびハンドラ/JSONエンコード例外（`-32603`）はエラーを返して読み取りを継続しなければなりません（MUST）（`SystemExit` / `Interrupt`は伝播します）。

## プロトコルエラ（リクエスト単位）

エラは**ハンドシェイク状態なしでリクエストごとに**選択されます:

- **2026-07-28:** `method == "server/discover"`、または（`method != "initialize"`かつ`params._meta["io.modelcontextprotocol/protocolVersion"]`が存在）。文字列`protocolVersion`（`-32602`）、`SUPPORTED_VERSIONS`（`["2026-07-28"]`、そうでなければ`data: {supported, requested}`で`-32022`）への所属、およびオブジェクト`_meta["io.modelcontextprotocol/clientCapabilities"]`（`-32602`）を検証します。成功した結果は`resultType: "complete"`と`_meta["io.modelcontextprotocol/serverInfo"]`（`{"name": "rigor", "version": <Rigor::VERSION>}`）を含みます。
- **レガシー:**その他すべてのリクエスト（`initialize`を含み、`protocolVersion: "2024-11-05"`、`capabilities: {"tools": {"listChanged": false}}`、`serverInfo`を返します）。

## メソッドとスキル拡張

| メソッド | レガシー | 2026-07-28 | 結果 |
| --- | --- | --- | --- |
| `initialize` | yes | — | レガシーケイパビリティと`serverInfo` |
| `server/discover` | — | yes | `supportedVersions`、`capabilities`（`tools.listChanged: false`、`resources`、`extensions["io.modelcontextprotocol/skills"]`）、`ttlMs`、`cacheScope: "public"` |
| `ping` | yes | yes | `{}`（+ 2026-07-28エンベロープ） |
| `tools/list` | yes | yes | `{"tools": [...]}`（+ 2026-07-28エンベロープおよび`ttlMs`/`cacheScope`） |
| `tools/call` | yes | yes | [§ ツール結果](#ツール結果)（+ 2026-07-28エンベロープ） |
| `skills/list`、`skills/get`、`resources/list`、`resources/read` | — | yes（`--no-skills`でない限り） | [§ スキル](#スキル)（`ttlMs` + `cacheScope: "public"`） |

`--no-skills`は`server/discover`から`resources`と`extensions`を省略し、skills/resourcesメソッドに対して`-32601`を返します。

### スキル

`io.modelcontextprotocol/skills`（[ADR-33](../../adr/33-mcp-server/) WD10）を通じて`<gem root>/skills/<name>/{SKILL.md,references/*.md}`を設定`{}`で提供します（`directoryRead`は提供せず、`resources/directory/read`は`-32601`を返します）。ファイルは有効なUTF-8でなければならず、`SKILL.md`は文字列`description`と`name == <dir>`を持つYAMLフロントマターを運ばなければなりません。`skills/list`または`resources/list`上の非nullの`cursor`、および`skills/get`または`resources/read`上の未知の`uri`は`-32602`（`data.uri`）を返します。すべてのレスポンスは2026-07-28エンベロープ、`ttlMs`、および`cacheScope: "public"`を運びます:

- **`skills/list`:** `{"skills": [<entry>, ...]}`（`nextCursor`なし）。各`<entry>`は`uri`（`skill://<name>/SKILL.md`）、`frontmatter`（すべて文字列のパース済みYAMLフィールド）、および`resources`（`SKILL.md`が先頭、各`{uri, digest: "sha256:<64 hex>", size}`）を持ちます。
- **`skills/get`:** `{"uri": <SKILL.md URI>}` → `{"skill": <entry>}`。
- **`resources/list`:** `{"resources": [{uri, name, mimeType: "text/markdown", size}, ...]}`（`SKILL.md`は`name`と`description`で命名;参照ファイルは`skills/`配下のパスで命名）。
- **`resources/read`:** `{"uri": <served URI>}` → `{"contents": [{"uri", "mimeType": "text/markdown", "text"}]}`。

## ツール

`tools/list`はエラ間で同一です（`name`、`description`、`inputSchema`）。すべてのツールは読み取り専用であり（プロジェクトツリーへの書き込みなし;キャッシュディレクトリへの書き込みは許可）、ディスク上のCLI出力に一致する`<prefix> [options] -- [operands]`を実行します:

| ツール | コマンドプレフィックス | オプションプロパティ | オペランドプロパティ（`required`） |
| --- | --- | --- | --- |
| `rigor_check` | `check --format=json --no-stats` | `config` | `paths`（各要素） |
| `rigor_type_of` | `type-of --format=json` | `config` | `FILE:LINE:COL`としての`file`、`line`、`col`（**すべて**） |
| `rigor_triage` | `triage --format=json` | `config`、`top` | `paths`（各要素） |
| `rigor_lens` | `lens --format=json` | `config` | `files`（各要素、**必須**） |
| `rigor_definition` | `definition --format=json` | `config`、`overrides` | `target`（**必須**） |
| `rigor_references` | `references --format=json` | `config`、`limit`、`offset`、`verdict`、`deadline`、`mentions` | `target`（**必須**） |
| `rigor_symbols` | `symbols --format=json` | `config`、`limit`、`offset` | `query`（**必須**） |
| `rigor_annotate` | `annotate --no-color` | `config` | `file`（**必須**） |
| `rigor_sig_gen` | `sig-gen --print --format=json` | `config`、`params` | `paths`（各要素） |
| `rigor_explain` | `explain --format=json` | — | `rule`（指定時） |
| `rigor_coverage` | `coverage --format=json` | `config` | `paths`（各要素） |

非オブジェクト`arguments`または必須引数の欠落は`-32602`を返します。

### ナビゲーションツールと保持ワールド

`rigor_definition`、`rigor_references`、および`rigor_symbols`はそれぞれの`navigation/v0` JSON（[`navigation.md`](../navigation/)）を返します（JSONありの終了コード`0`/`1`/`2` → `isError: false`;終了コード`64`/`70`またはJSONなしの`1` → `isError: true`）。ツールの説明にはADR-142の`not_seen`注意書きを含めなければなりません（MUST）。

- **保持ワールド:**サーバーはこれら3つのツール用に`(cwd, config path)`でキー付けされたインメモリプロジェクトワールドを高々1つ保持します。再利用する前に、呼び出しは設定内容、ワールドキー（ロックファイル、gem/プロジェクトシグネチャ、`pre_eval:`、ゲート機能）、`language-server.md`のファイル/プラグインリスト、および設定済みファイルダイジェストを再検証しなければなりません（MUST）（バイト検証なしでは整秒のmtimeを信頼せず、#1586;プラグインが`heredoc_templates`/`trait_registries`/`nested_class_templates`を宣言しているか`dependencies.source_inference`が空でない場合は設定済みファイルの編集時に常に再構築）。致命的/終了コード70の呼び出しは保持ワールドを破棄し、型付け済みファイルは呼び出し間で保持されません。

### 設定と通常ファイルガード

設定選択: （1）呼び出しの非空白`config`引数、（2）`--config=PATH`、（3）cwdの`.rigor.yml`/`.rigor.dist.yml`。すべての設定、`includes:`、`baseline:`、および`signature_paths:`ファイルは通常ファイルでなければなりません（MUST）（JSON-RPCストリームでのFIFO/stdinハングを防止し、そうでなければ`isError: true`）。

## ツール結果

有効な`tools/call`レスポンスは`{"content": [<text>, ...], "isError": <boolean>}`を返します:

- `content[0]`: 空でなければstdout、そうでなければstderr。
- `isError`: 終了コードが`64`、`70`、またはstdoutが空で非ゼロのときに限り`true`。
- 任意の末尾`text`ブロック（クライアントは未知の末尾ブロックを許容しなければなりません（MUST））: （1）Tier-3警告が存在するときの設定取得ツールに対する`{"config_warnings": [...]}`、（2）`rigor_type_of`/`rigor_explain`のJSON形状通知、（3）`rigor_coverage`のstderr通知。
