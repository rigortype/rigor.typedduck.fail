---
title: "`rigor mcp`: MCPサーバー"
description: "rigortype/rigor docs/internal-spec/mcp.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/mcp.md"
sourcePath: "docs/internal-spec/mcp.md"
sourceSha: "7bf078037064b8c56ed0cc287faa479c3b87884dfd5b9639b5e31fc6306b9dc1"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-30T18:38:00+09:00"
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
- 1つのプロセスが多数のリクエストを処理します（[ADR-33](../../adr/33-mcp-server/) WD3）;ロードされたRubyコード（Rigor、プラグインgem、バンドル）は呼び出し間で保持され、リロードされません。*実装:*起動時に512 MiBのメモリ上限付きでYJITが有効化されます（`RIGOR_YJIT_MEM_SIZE`で上書き可能）: Rubyのデフォルトの128 MiBではRailsアプリケーションのコールドな`rigor_check`がそれを埋め尽くし、その後のいくつかの呼び出し（最初のナビゲーション呼び出し、`rigor_lens`、`rigor_coverage`）がJITなしの場合よりはるかに遅くなります（[#4225](https://github.com/rigortype/rigor/issues/4225)）。

## トランスポート

MCP stdioトランスポート: stdin/stdout上の改行区切りJSON-RPC 2.0、`Content-Length`フレーミングなし。

- **入力**。1行につき1つのJSON-RPCメッセージ;空行はスキップ。無効なJSONは`"id": null`で`-32700`を返し（パースエラーメッセージは有効なUTF-8にスクラブされなければなりません（MUST）、`#3426`）、読み取りを継続しなければなりません（MUST）。JSON文字列内に不正なUTF-8バイトがあってもパースできる行はここでは拒否されません。
- **出力**。stdoutにはJSON-RPCレスポンスのみを含めなければならず（MUST）、1行に1つのJSONオブジェクトを`\n`終端かつフラッシュして出力します ── ツール実行中であっても同様です（迷子の`puts`やオプションパーサの`--help`がstdoutに到達してはなりません（MUST NOT））。
- **Stderr**はサーバーログです。*実装:*内部エラーと失敗はここに出力されます;ツールのstderrはキャプチャされ、転送されません。
- **リクエストごとに1つのレスポンス**。非nullの`id`を持つすべてのリクエストはその`id`を持つ1つのレスポンスを受け取らなければなりません（MUST）。*実装:*リクエストは到着順に逐次実行されるため、`tools/call`はそれが戻るまで`ping`を含む後続のすべてのリクエストを遅延させます。サーバーは呼び出しに時間制限を設けず、`notifications/cancelled`に対しても動作しません。`rigor_references`の`deadline`は他ファイルの型付けのみを制限します。
- **通知**。`id`がない、または`"id": null`のメッセージに応答したり、後続のリクエストを変更したりしてはなりません（MUST NOT）。*実装:* `method`を読まずに破棄されます。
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
| `rigor_definition` | `definition --format=json` | `config`、`overrides` → `--overrides` | `target` | `target` |
| `rigor_references` | `references --format=json` | `config`、`limit`、`offset`、`verdict`、`deadline` → `--<name>=V`、`mentions` → `--mentions` | `target` | `target` |
| `rigor_symbols` | `symbols --format=json` | `config`、`limit`、`offset` → `--<name>=V` | `query` | `query` |
| `rigor_annotate` | `annotate --no-color` | `config` | `file` | `file` |
| `rigor_sig_gen` | `sig-gen --print --format=json` | `config`、`params` → `--params=V` | `paths`（各要素） | ── |
| `rigor_explain` | `explain --format=json` | ── | `rule`（指定時） | ── |
| `rigor_coverage` | `coverage --format=json` | `config` | `paths`（各要素） | ── |

任意のオペランドを省略するとCLIのデフォルトがトリガーされます（`check`/`triage`/`sig_gen`/`coverage`は`paths:`、`explain`は全ルール）。書き込み側コマンドは除外されます（[ADR-33](../../adr/33-mcp-server/) WD5）;ツールはプロジェクトツリーに書き込んではなりません（MUST NOT）（設定されたキャッシュディレクトリへの書き込みは許可）。

### ナビゲーションツール

`rigor_definition`、`rigor_references`、および`rigor_symbols`はそれぞれのコマンドの`navigation/v0`ドキュメント（[`navigation.md`](../navigation/)、[ADR-142](../../adr/142-agent-navigation-commands/)）を返し、何も追加しません。`target`はそのコマンドの`TARGET`、`query`はその`QUERY`であり、パスはサーバーのワーキングディレクトリに対して解決されます。空の`query`はそのまま渡され、コマンドの使用法エラーになります。

すべてのオプションプロパティについて、`null`または欠落はフラグを省略し、`overrides`と`mentions`の`false`も同様です。その他の値はすべてコマンドに到達します: CLIが拒否する値、または`overrides`や`mentions`に渡された非ブール値は、無視されることはなくコマンドの使用法エラー（`isError: true`）になります。

コマンドの終了ステータスは§ ツール結果と同様にマップされます: `0`（回答済み）、`1`（拒否）、および`2`（曖昧なシンボル）はドキュメントを運び`isError: false`になります;`64`、`70`、およびドキュメントを伴わない`1`（パーサがサポートしない`target_ruby`）は`isError: true`になります。

`rigor_references`の`description`は、未解決行は非呼び出し元の証明ではないこと、および行が0件の回答はメソッドが未使用である証拠にはならないことを述べなければなりません（MUST）;`rigor_definition`は後者を述べなければなりません（MUST）;`rigor_symbols`は、行が0件であることは名前が存在しないか未使用であることの証拠にはならないことを述べ、`not_seen`を名指さなければなりません（MUST）（[ADR-142](../../adr/142-agent-navigation-commands/)ルール3）。文言自体は契約ではありません。

#### 保持されるワールド

サーバープロセスは、これら3つのツールのみのために高々1つのプロジェクトワールドを保持しなければなりません（MUST）（[ADR-142](../../adr/142-agent-navigation-commands/) WD6、[ADR-33](../../adr/33-mcp-server/) § "Amendment 2026-12-24"）。他のツールはそれを読み取らず、シェルから実行されるCLIコマンドは独自のワールドを構築して破棄します。これはメモリ内に保持され、ディスクには何も書き込まれず、プロセスとともに終了します。

ワールドはサーバーのワーキングディレクトリと呼び出しがロードする設定ファイル（§ 設定）でキー付けされます。別のキーを持つ呼び出しは保持されているワールドを破棄し、独自のワールドを構築して、それが保持されるワールドになります。

すべての呼び出しは、呼び出し時点のディスク状態に対してコマンドが行うのと同じように応答しなければなりません（MUST）。保持されているワールドを読み取る前に、呼び出しは以下を行います:

1. コマンドと同様に構成をロードし、その内容が異なる場合は再構築する;
2. 言語サーバーのワールドキーを比較する: 設定、`Gemfile.lock`および`rbs_collection.lock.yaml`、インストール済みのコレクションおよびバンドルgemのシグネチャ、`signature_paths:`および`core_root:`の内容、`pre_eval:`の内容、ならびにソースが要求するゲート付き機能。変更がある場合、またはキーを計算できない場合は再構築する;
3. 言語サーバーのリクエストごとのチェック（[`language-server.md`](../language-server/)）を実行する: 設定済みファイルのリスト、シグネチャファイル、およびプラグインが`IoBoundary`を通じて読み取りまたはリストしたすべてのファイル。変更があれば再構築する;
4. 設定済み各ファイルを内容ダイジェストでフォールドし、編集されたファイル（サイズと変更時刻を維持する書き換えを含む）が再度走査されるようにする。

ロードされたプラグインのマニフェストが合成メソッド（`heredoc_templates`、`trait_registries`、または`nested_class_templates`）を宣言している場合、設定済みファイルの編集に続く呼び出しでも再構築が発生しなければならず（MUST）、gemソースを何も監視しない空でない`dependencies.source_inference:`の下でのすべての呼び出しでも同様です。

整秒を保持するファイルシステムは1秒間の同サイズ書き換え2回に対して同一のstatタプルを返すため（[#1586](https://github.com/rigortype/rigor/issues/1586)）、保持された呼び出しは変更時刻が整秒であるタプルを信頼してはなりません（MUST NOT）: 設定済みファイル、シグネチャファイル、またはプラグイン読み取りファイルはバイト列で比較され、required-featuresスキャンはそのようなファイルを再読込します。プラグインの`:stat`リスト行はバイト列ではなくタプルを保持するため、それが列挙するファイルに整秒の時刻があり、その時刻とそれを読み取った構築の開始との間に1整秒以上の差がない間はワールドが再構築されます;それより古いものは信頼されます。その開始より後の変更時刻（未来の日付）は決して落ち着かないため、そのようなファイルについてはchange timeのみが判定します。再構築が読み取りうるディスク上のプロデューサーキャッシュは`rigor check`が検証するのと同様に検証されるため、#1586がそこで古く残すものはコマンドにとっても古くなります。

例外を送出する、または終了コード`70`で終わる呼び出しは、ワールドを保持したままにしてはなりません（MUST NOT）。記述どおりにコマンドが拒否するターゲット（そのようなファイルがない、その範囲外の位置）はそれを保持します。

型付け済みファイルは呼び出し間で保持されません: `rigor_references`は呼び出しごとに、台帳のtier 2が読み取る範囲で、その名前のオープンな呼び出しを持つファイルを再度型付けします。*実装:*ワールドの横に保持されるのは一度に1ファイルから読み取られた構文です。各コーパスファイルのmixinスキャン（`LanguageServer::MixinScans`）はファイルの内容とターゲットRubyによって再度見つけられ、すべての呼び出しが内容を読み取ります。定義へ移動がファイルから読み取るもの（`CorpusCache`）はそのパスによって見つけられ、サイズ、時刻、およびinodeが動いていない間は提供されます。ただしタプルが信頼できない場合（整秒の変更時刻、`cache.validation: digest`）を除き、その場合は内容が決定します。

`IoBoundary`なしでプロジェクトファイルを読み取る、または`watch:`や境界リスト行なしでファイルをリストするプラグインは、言語サーバーと同様にこれらのチェックが見る範囲の外にあります。

### 引数

- すべてのプロパティは受け付けられるフラグまたはオペランドにマップされなければなりません（MUST）（`spec/rigor/cli/catalogue_spec.rb`、[#2511](https://github.com/rigortype/rigor/issues/2511)）;`enum`値（`rigor_sig_gen.params`）は受け付けられるフラグ値と一致しなければなりません（MUST）（[#2553](https://github.com/rigortype/rigor/issues/2553)）。
- `inputSchema.required`はサーバーが強制する要件と一致しなければなりません（MUST）（[#3412](https://github.com/rigortype/rigor/issues/3412)）: `file`/`line`/`col`を欠く`rigor_type_of`、非空の文字列配列`files`を持たない`rigor_lens`、文字列`target`を持たない`rigor_definition` / `rigor_references`、文字列`query`を持たない`rigor_symbols`（空文字列は文字列であり、コマンドの使用法エラーになります）、または`file`を欠く`rigor_annotate`では`-32602`。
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
- `spec/rigor/mcp/server_navigation_spec.rb`: 各ナビゲーションツールのドキュメントが同じ引数に対するCLIコマンドのものと一致すること。
- `spec/rigor/mcp/server_held_world_spec.rb`: §「保持されるワールド」: 再利用、各種の編集、キー、失敗、および他のツール。
- `spec/rigor/mcp/skill_catalog_spec.rb`: `skills/`のダイジェスト/サイズ、文字列化されたフロントマター、gemspecとの整合、内部相対リンク、およびクライアント制限（100スキル/サーバー、100,000バイト/ファイル、400,000バイト/スキル）を検証。
