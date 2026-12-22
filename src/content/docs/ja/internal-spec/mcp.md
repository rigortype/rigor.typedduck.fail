---
title: "`rigor mcp`: MCPサーバー"
description: "rigortype/rigor docs/internal-spec/mcp.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/mcp.md"
sourcePath: "docs/internal-spec/mcp.md"
sourceSha: "d139506faeba15c87a70de47fc75f4518fed434bd80cf8867f74cd1c11e038c3"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実装に対して拘束力あり**。`rigor mcp`の権威ある仕様（[ADR-33](../../adr/33-mcp-server/)、ユーザーガイド: [マニュアル第10章](../../manual/10-mcp-server/)）。本ページがADRやマニュアルと食い違う場合、本ページが拘束力を持ちます。挙動の変更は同じPR内で本ページを更新します。

[`docs/compatibility.md`](../../compatibility/)はCLI行配下に`rigor mcp`とそのフラグを含みます;ツールカタログ（§ ツール）はそこでは列挙された行ではありません。ツールペイロードは基盤となるCLIコマンド契約に従います（`lens/v0`は実験段階のまま、[`lens.md`](../lens/)）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と同様に解釈されます。*実装*と記されたテキストは現在のコードを記述しており、本ページを更新せずに変更されることがあります。

## 契約ではないもの

クライアントは以下に依存してはなりません（MUST NOT）:

- JSON-RPCエラーの`message`テキスト、またはサーバーが書くツール結果テキスト（`Internal error: …`、`Command exited …`）;
- `tools/list`内のツールおよびプロパティの`description`文字列;
- 正確な`ttlMs`値（ミリ秒の正の整数であることのみ）;
- JSONオブジェクトのキー順序またはツールargvのオプション順序;
- 実行中の`Rigor::VERSION`であること以外のサーバー情報`version`;
- 明記された場合を除き、クライアントMUSTに違反するリクエストへの応答。

## プロセスと起動

```text
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

- `--transport`: `stdio`のみ（デフォルト）。その他の値は入力を読む前にstderrへ出力し終了コード`64`で終了します。
- `--config=PATH`: セッションのデフォルト設定を設定します（§ 設定）。欠落ファイルは起動時に拒否されます（stderr + 終了コード`64`）;ロード/妥当性はツール呼び出し時にチェックされます。
- `--no-skills`: § スキルを無効化します（`resources`と`extensions`をディスカバリーから省略;スキルメソッドは`-32601`を返します）。
- stdinのEOFまで実行し、その後終了コード`0`で終了します。
- 1つのプロセスが多数のリクエストを処理します（[ADR-33](../../adr/33-mcp-server/) WD3）;ロードされたRubyコード（Rigor、プラグインgem、バンドル）は呼び出し間で保持され、リロードされません。*実装:*起動時にYJITが有効化されます。

## トランスポート

MCP stdioトランスポート: stdin/stdout上の改行区切りJSON-RPC 2.0、`Content-Length`フレーミングなし。

- **入力**。 1行につき1つのJSON-RPCメッセージ;空行はスキップ。無効なJSONは`"id": null`で`-32700`を返し（パースエラーメッセージは有効なUTF-8にスクラブされなければなりません（MUST）、`#3426`）、読み取りを継続しなければなりません（MUST）。JSON文字列内に不正なUTF-8バイトがあってもパースできる行はここでは拒否されません。
- **出力**。 stdoutにはJSON-RPCレスポンスのみを含めなければならず（MUST）、1行に1つのJSONオブジェクトを`\n`終端かつフラッシュして出力します ── ツール実行中であっても同様です（迷子の`puts`やオプションパーサの`--help`がstdoutに到達してはなりません（MUST NOT））。
- **Stderr**はサーバーログです。*実装:*内部エラーと失敗はここに出力されます;ツールのstderrはキャプチャされ、転送されません。
- **リクエストごとに1つのレスポンス**。非nullの`id`を持つすべてのリクエストはその`id`を持つ1つのレスポンスを受け取らなければなりません（MUST）。*実装:*リクエストは到着順に逐次実行されます。
- **通知**。 `id`がない、または`"id": null`のメッセージに応答したり、後続のリクエストを変更したりしてはなりません（MUST NOT）。*実装:* `method`を読まずに破棄されます。
- **不正な形式のメッセージ**。パースされた非オブジェクト（配列/バッチ、プリミティブ、`null`）は`-32600`（`"id": null`）を返さなければなりません（MUST）。非オブジェクト`params`を持つ`tools/call`はリクエストの`id`で`-32602`を返さなければなりません（MUST）（[#3411](https://github.com/rigortype/rigor/issues/3411)）;欠落した`params`は`{}`を意味します。`jsonrpc`はチェックされません;クライアントは`"jsonrpc": "2.0"`を送信しなければなりません（MUST）。
- **不正なid**。文字列・整数・有限数値でない`id`、または無効なUTF-8文字列である`id`は、`"id": null`で`-32600`を返さなければなりません（MUST）（`#3426`）。
- **失敗**。リクエスト処理中の例外やJSONエンコード失敗（非有限数値、無効なUTF-8）でサーバーを停止させてはなりません（MUST NOT）: `-32603`（`id`付き、または`id`が不正なら`null`）を返し、stderrにログ出力して継続します（`#3435`）。通知の失敗はレスポンスなしでログ出力します。`SystemExit`と`Interrupt`は捕捉されません。

## プロトコルエラ

サーバーは2つのエラ（era）を話し、ハンドシェイク状態なしで**リクエストごとに、そのリクエストのみから**1つを選択しなければなりません（MUST）（[ADR-33](../../adr/33-mcp-server/) WD9）。

`method != "initialize"`であり、かつ次のいずれかを満たすとき、リクエストは**2026-07-28リクエスト**です:

- `method == "server/discover"`、または
- `params._meta`が`"io.modelcontextprotocol/protocolVersion"`を含むオブジェクト。

その他のすべてのリクエスト（`initialize`および`progressToken`のみを持つレガシー`_meta`を含む）は**レガシーリクエスト**です。

### 2026-07-28リクエスト

メソッドルックアップの前に、2026-07-28リクエストは以下の順で通過しなければなりません（MUST）:

1. `_meta["io.modelcontextprotocol/protocolVersion"]`が文字列である（そうでなければ`-32602`）。
2. `SUPPORTED_VERSIONS`（`["2026-07-28"]`）に含まれる（そうでなければ`data: {"supported": SUPPORTED_VERSIONS, "requested": <string>}`で`-32022`）。
3. `_meta["io.modelcontextprotocol/clientCapabilities"]`がオブジェクトである（そうでなければ`-32602`）。

すべてのツールは読み取り専用であるため（[ADR-33](../../adr/33-mcp-server/) WD5）、`-32021`は決して送信されません。成功したすべての2026-07-28結果は以下を含まなければなりません（MUST）:

- `resultType: "complete"`
- `_meta["io.modelcontextprotocol/serverInfo"]`: `{"name": "rigor", "version": <Rigor::VERSION>}`（他の`_meta`キーは保持し、衝突時は`serverInfo`を除き結果自身のキーが勝つ）。

エラーレスポンスはどちらのエンベロープフィールドも運びません。

### レガシーリクエスト

`initialize`は（要求された`protocolVersion`に関わらず）以下を返さなければなりません（MUST）:

```json
{"protocolVersion": "2024-11-05",
 "capabilities": {"tools": {"listChanged": false}},
 "serverInfo": {"name": "rigor", "version": "<Rigor::VERSION>"}}
```

レガシー結果は`resultType`やサーバー情報`_meta`を運びません。

## メソッド

| メソッド | レガシー | 2026-07-28 | 結果 |
| --- | --- | --- | --- |
| `initialize` | はい | ──（常にレガシー） | § レガシーリクエスト |
| `server/discover` | ──（常に2026-07-28） | はい | § `server/discover` |
| `ping` | はい | はい | `{}` + 2026-07-28エンベロープ |
| `tools/list` | はい | はい | `{"tools": [...]}` + 2026-07-28エンベロープと§ キャッシュ |
| `tools/call` | はい | はい | § ツール呼び出し + 2026-07-28エンベロープ |
| `skills/list`、`skills/get` | ── | はい（`--no-skills`でない限り） | § スキル |
| `resources/list`、`resources/read` | ── | はい（`--no-skills`でない限り） | § スキル |

その他のメソッドは`-32601`を返さなければなりません（MUST）（*実装:* `method`の欠落も`-32601`を返します）。

### `server/discover`

```json
{"resultType": "complete",
 "supportedVersions": ["2026-07-28"],
 "capabilities": {"tools": {"listChanged": false},
                  "resources": {},
                  "extensions": {"io.modelcontextprotocol/skills": {}}},
 "ttlMs": 3600000, "cacheScope": "public",
 "_meta": {"io.modelcontextprotocol/serverInfo": {"name": "rigor", "version": "<Rigor::VERSION>"}}}
```

`supportedVersions`は`SUPPORTED_VERSIONS`と等しくなければなりません（MUST）。`--no-skills`は`capabilities.resources`と`capabilities.extensions`を省略します。`capabilities.tools.listChanged`は両エラで`false`です;プロセス中にツールリストが変化してはならず（MUST NOT）、`notifications/tools/list_changed`は決して送信されません。

### キャッシュ

`server/discover`、2026-07-28 `tools/list`、およびすべての§ スキル結果は`ttlMs`と`cacheScope: "public"`を運ばなければなりません（MUST）。`tools/call`結果はどちらも運びません。

### 拡張

`capabilities.extensions`は2026-07-28リクエストにのみ`io.modelcontextprotocol/skills`（§ スキル）を広告し、`--no-skills`下では省略しなければなりません（MUST）。レガシーの`initialize`ケイパビリティは`{"tools": {"listChanged": false}}`のままです。

### スキル

`io.modelcontextprotocol/skills`上で`<gem root>/skills/`を提供し（[ADR-33](../../adr/33-mcp-server/) WD10）、設定は`{}`です（`directoryRead`は未提供;`resources/directory/read`は`-32601`）。

- **提供セット:** `SKILL.md`を含む`<gem root>/skills/`内のディレクトリであり、`SKILL.md`と`references/*.md`のみを提供します。ファイルは有効なUTF-8でなければならず、`SKILL.md`は文字列の`description`と`name == <dir>`を持つYAMLフロントマターを持たなければなりません。*実装:*無効なスキルはstderrログを出してスキップされます;セットはプロセスの寿命の間、最初の§ スキルリクエスト時にスナップショットされます。
- **URI:** `skill://<name>/SKILL.md`および`skill://<name>/references/<file>.md`。
- **`skills/list`:** `{"skills": [<entry>, ...]}`（エンベロープと§ キャッシュ付き）、`nextCursor`なし（非nullの`cursor` → `-32602`）。各エントリーは`uri`、`frontmatter`（全フィールドを含むYAMLパース済み;バンドルスキルのスカラーはすべて文字列）、および`resources`（`SKILL.md`が先頭、各々に`uri`、小文字16進`sha256:<64 hex>`の`digest`、およびバイト`size`）を持ちます。
- **`skills/get`:** `{"uri": <SKILL.md URI>}` → `{"skill": <entry>}`（エンベロープと§ キャッシュ付き）;その他の/欠落した`uri` → `data.uri`付きで`-32602`。
- **`resources/read`:** `{"uri": <served URI>}` → `{"contents": [{"uri", "mimeType": "text/markdown", "text"}]}`（エンベロープと§ キャッシュ付き）;その他の`uri` → `data.uri`付きで`-32602`。
- **`resources/list`:** `{"resources": [{uri, name, mimeType: "text/markdown", size}, ...]}`（`SKILL.md`はフロントマター`name`と`description`で名付けられ、リファレンスファイルは`skills/`配下のパスで名付けられます）。非nullの`cursor` → `-32602`。

## エラー

| コード | 送信される状況 |
| --- | --- |
| `-32700` | 無効なJSON行（`"id": null`）。 |
| `-32600` | パースされた非リクエストオブジェクト/バッチ、または不正な`id`（`"id": null`）。 |
| `-32601` | 未知のメソッド、またはレガシーエラ/`--no-skills`下での§ スキルメソッド。 |
| `-32602` | 2026-07-28で`protocolVersion`が欠落/非文字列または`clientCapabilities`が非オブジェクト;非オブジェクトの`tools/call` `params`または`arguments`;未知のツールまたは必須引数の欠落;未提供の`uri`（`data.uri`）;`skills/list` / `resources/list`上の`cursor`。 |
| `-32022` | サポートされない`protocolVersion`（`data.supported`、`data.requested`）。 |
| `-32021` | 決して送信されない。 |

解析失敗は`isError: true`を伴うツール結果であり、決してJSON-RPCエラーではありません。

## ツール

`tools/list`は両エラで同一でなければなりません（MUST）: 各ツールは`name`、`description`、および`inputSchema`（`"type": "object"`）を持ち、`title`、`outputSchema`、アノテーション、または`structuredContent`を持ちません。

各ツールはstdout/stderrをキャプチャしてプロセス内でそのCLIコマンドを実行します（[ADR-33](../../adr/33-mcp-server/) WD4）: **出力は、すでにロードされているRubyコードを与件として、サーバーのワーキングディレクトリからそのargvでそのコマンドを実行したときと一致しなければなりません（MUST）**。ディスク上のソース、シグネチャ、および設定は呼び出しごとに新しく読み取られます（呼び出し横断キャッシュはファイル変更時に無効化されなければなりません（MUST））; Ruby/gemコードの変更にはサーバーの再起動が必要です。

コマンドは`<prefix> [options] -- [operands]`として実行されます（`--`はオペランドの前に置かなければなりません（MUST）;`rule`なしの`rigor_explain`はどちらも持ちません）。

| ツール | コマンドプレフィックス | オプションプロパティ | オペランドプロパティ | `required` |
| --- | --- | --- | --- | --- |
| `rigor_check` | `check --format=json --no-stats` | `config` | `paths`（各要素） | ── |
| `rigor_type_of` | `type-of --format=json` | `config` | `FILE:LINE:COL`としての`file`、`line`、`col` | `file`、`line`、`col` |
| `rigor_triage` | `triage --format=json` | `config`、`top` → `--top=N` | `paths`（各要素） | ── |
| `rigor_lens` | `lens --format=json` | `config` | `files`（各要素） | `files` |
| `rigor_annotate` | `annotate --no-color` | `config` | `file` | `file` |
| `rigor_sig_gen` | `sig-gen --print --format=json` | `config`、`params` → `--params=V` | `paths`（各要素） | ── |
| `rigor_explain` | `explain --format=json` | ── | `rule`（指定時） | ── |
| `rigor_coverage` | `coverage --format=json` | `config` | `paths`（各要素） | ── |

任意のオペランドを省略するとCLIのデフォルトがトリガーされます（`check`/`triage`/`sig_gen`/`coverage`は`paths:`、`explain`は全ルール）。書き込み側コマンドは除外されます（[ADR-33](../../adr/33-mcp-server/) WD5）;ツールはプロジェクトツリーに書き込んではなりません（MUST NOT）（設定されたキャッシュディレクトリへの書き込みは許可）。

### 引数

- すべてのプロパティは受け付けられるフラグまたはオペランドにマップされなければなりません（MUST）（`spec/rigor/cli/catalogue_spec.rb`、[#2511](https://github.com/rigortype/rigor/issues/2511)）;`enum`値（`rigor_sig_gen.params`）は受け付けられるフラグ値と一致しなければなりません（MUST）（[#2553](https://github.com/rigortype/rigor/issues/2553)）。
- `inputSchema.required`はサーバーが強制する要件と一致しなければなりません（MUST）（[#3412](https://github.com/rigortype/rigor/issues/3412)）: `file`/`line`/`col`を欠く`rigor_type_of`、非空の文字列配列`files`を持たない`rigor_lens`、または`file`を欠く`rigor_annotate`では`-32602`。
- 非nullの非オブジェクト`arguments` → `-32602`;欠落/`null` → `{}`。

### 設定

最初のマッチで選択されます（[ADR-33](../../adr/33-mcp-server/) WD7）:

1. 呼び出しの`config`引数（空白でない文字列;空白/`null`/falseは素通り;その他の非文字列は`--config=<to_s>`として渡されCLI使用法エラーとして失敗、[#3413](https://github.com/rigortype/rigor/issues/3413)）。
2. セッションデフォルト`rigor mcp --config=PATH`。
3. 自動検出（サーバーcwdからの`.rigor.yml` / `.rigor.dist.yml`）。

相対パスはサーバーcwdに対して解決されます。`rigor mcp`配下では、すべての設定ファイル（明示的、デフォルト、自動検出、`includes:`）、`baseline:`、および`signature_paths:`ファイルは通常ファイルでなければなりません（MUST）（`/dev/stdin`やFIFOがJSON-RPCストリームをブロックしたり読み取ったりしないようにするため）。そうでなければ`isError: true`となり、`config path is not a regular file: …` / `baseline path is not a regular file: …` / `signature path is not a regular file: …`となります（[#3472](https://github.com/rigortype/rigor/issues/3472)）。ソース発見とrequired-featuresスキャンは通常でないファイルをスキップします;`rigor mcp`以外のCLIは引き続きパイプやデバイスを読み取ります（[#3432](https://github.com/rigortype/rigor/issues/3432)）。

## ツール結果

有効な`tools/call`リクエストは`{"content": [<text block>, ...], "isError": <boolean>}`を返さなければなりません（MUST）（決してJSON-RPCエラーではありません）:

- `content[0]`: stdoutが空でなければコマンドのstdout全体、そうでなければstderr全体。
- `isError`: 終了ステータスが`64`、`70`、またはstdoutが空で非ゼロのときに限り`true`（例: stdoutにJSONを持つ終了コード`1`の`rigor check`は`false`）。
- 捕捉されない例外はサーバーを維持したまま`isError: true`を返します（`SystemExit`はステータスを報告;`StandardError`はバックトレースをstderrにログ出力）。

### 追加のコンテンツブロック

`content[0]`の後に、順に0個以上の条件付き`text`ブロック:

1. **設定の警告**（`#2231`）: `config`を取るツールで[設定監査警告](../config/#the-three-validation-tiers)が存在する場合に`{"config_warnings": [...]}`（ただし`content[0]`がすでに`config_warnings`を持つ`rigor_check`や設定ロード失敗時は除く）。
2. **形状の注意書き**（[ADR-126](../../adr/126-cli-grammar-and-catalogue/) WD4）: `rigor_type_of` / `rigor_explain`でstdoutが空でなく、かつstderrが過渡的なトップレベルJSON形状変更の注意書きを運ぶ場合。
3. **カバレッジstderr**（[#2206](https://github.com/rigortype/rigor/issues/2206)）: `rigor_coverage`でstdoutが空でなく、かつstderrが空白でない場合（スキップされたパスを表面化）。

クライアントは認識できない末尾の`text`ブロックを許容しなければなりません（MUST）;位置が固定されているのは`content[0]`のみです。

## ゲート

- `spec/rigor/mcp/server_spec.rb`、`spec/rigor/mcp/loop_spec.rb`: argvのピン留め（`rigor_check`、`rigor_type_of`、`rigor_triage`、`rigor_sig_gen`）、オペランド前の`--`、および`server/discover` / § スキルが`rigor/cli`をロードしないこと。
- `spec/rigor/cli/catalogue_spec.rb`: ツールとプロパティをコマンドカタログに結び付ける（ADR-126 WD3、`#2511`）。
- `spec/rigor/mcp/skill_catalog_spec.rb`: `skills/`のダイジェスト/サイズ、文字列化されたフロントマター、gemspecとの整合、内部相対リンク、およびクライアント制限（100スキル/サーバー、100,000バイト/ファイル、400,000バイト/スキル）を検証。
