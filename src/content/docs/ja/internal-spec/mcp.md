---
title: "`rigor mcp`: MCPサーバー"
description: "rigortype/rigor docs/internal-spec/mcp.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/mcp.md"
sourcePath: "docs/internal-spec/mcp.md"
sourceSha: "59b2a42e2e5ac8f32e63b22c836a6ec4eb49fdcb290ffd4780c24c77bae9d099"
sourceCommit: "6b7e150f81a6c5522247d3e508691f04cc042122"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実装に対して拘束力あり**。このページは`rigor mcp`が話し、提供するものを定めます。[ADR-33](../../adr/33-mcp-server/)はその理由を記録しています;ユーザー向けガイドは[マニュアル第10章](../../manual/10-mcp-server/)です。このページとそれらのいずれかが食い違うときは、このページが拘束力を持ち、他方が改訂されます。以下の挙動を変更する場合は、同じプルリクエストでこのページを更新します。

[`docs/compatibility.md`](../../compatibility/)はCLI行配下に`rigor mcp`とそのフラグを列挙しています;ツールカタログ（§ ツール）はそこでは列挙された行ではなく、このページもそれを列挙行にはしません。ツールが返すのはそのCLIコマンドの出力であるため、コマンド自身の契約がツールの運ぶドキュメントをカバーします（`lens/v0`は実験段階のまま、[`lens.md`](../lens/)）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)のとおりに使用されます。「サーバー」は`rigor mcp`プロセスです。**実装**: と記されたテキストは現在のコードを記述しており、このページを変更せずに変更されることがあります。

## 契約ではないもの

クライアントは以下に依存してはなりません（MUST NOT）:

- 任意のJSON-RPCエラーの`message`テキスト、またはサーバー自身が書くツール結果のテキスト（`Internal error: …`、`Command exited …`）;
- `tools/list`内のツールおよびプロパティの`description`文字列;
- `ttlMs`の値（ミリ秒の正の整数であることのみ）;
- 任意のJSONオブジェクト内のメンバーの順序、またはツールが実行するargv内のオプションの順序;
- サーバー情報内のバージョン文字列（実行中の`Rigor::VERSION`であること以外）;
- クライアントに対するこのページのMUSTに違反するリクエストへの応答方法（セクションが明記している場合を除く）。

## プロセスと起動

```text
rigor mcp [--transport=stdio] [--config=PATH] [--no-skills]
```

- `--transport`はデフォルトである`stdio`のみを受け付けます。その他の値は入力を読む前にstderrへエラーを書き込み、終了コード64で終了します。このフラグは別のトランスポートがCLIを変更しないようにするために存在します（[ADR-33](../../adr/33-mcp-server/) WD2）;他に指定されているものはありません。
- `--config=PATH`はセッションのデフォルト設定を設定します（§ 設定）。ファイルを指さないパスは起動時に拒否されます: 入力を読む前にエラーがstderrに出力され、プロセスは終了コード64で終了します。ファイルがロードできるかどうかは、ツール呼び出しがそれを読み取るまでチェックされません。
- `--no-skills`は§ スキルをオフにします: サーバーはその場合`resources`も拡張も宣言せず、スキルメソッドには`-32601`を返します。
- プロセスは入力がEOFに達するまで実行され、その後終了コード0で終了します。
- 1つのプロセスが多数のリクエストを提供します（[ADR-33](../../adr/33-mcp-server/) WD3）。セッションの`--config`が唯一のセッション単位の設定です。プロセスがロードしたRubyコード（Rigor、プラグインgem、バンドル）は呼び出し間で保持され、リロードされません（§ ツール）。**実装**: 起動時にYJITが有効化されます。

## トランスポート

トランスポートはMCPのstdioトランスポートです: プロセスのstdinおよびstdout上の改行区切りJSON-RPC 2.0であり、`Content-Length`フレーミングはありません。

- **入力**。各行が1つのJSON-RPCメッセージです。空行はスキップされます。有効なJSONではない行にはエラー`-32700`と`"id": null`でMUST応答しなければならず、サーバーは読み取りを続けなければなりません（MUST）。パーサのメッセージは書き込まれる前に有効なUTF-8へスクラブされなければならず（MUST）、行から不正なバイトをそのままエコーすることは決してありません（#3426）。不正なUTF-8バイトを含むがパースはできる行（JSON文字列内の不正なバイト）はここでは拒否されません。
- **出力**。サーバーはJSON-RPCレスポンス以外をstdoutに何も書き込んではなりません（MUST NOT）。各レスポンスは1行の1つのJSONオブジェクトで、`\n`が続き、フラッシュされます。これはツールの実行中も成り立ちます: コマンドが自身のキャプチャされたストリームを越えて書き込む出力（オプションパーサの`--help`、迷子の`puts`）はstdoutに到達してはなりません（MUST NOT）。
- **Stderr**はサーバーのログです。**実装**: ツール呼び出し中の内部エラー（§ ツール結果）、および§ 失敗に記載された任意の失敗はここにログ出力されます;ツール自身のstderrはキャプチャされ、転送されません。
- **リクエストごとに1つのレスポンス**。すべてのリクエスト（非nullの`id`を持つメッセージ）は、その`id`を運ぶちょうど1つのレスポンスをMUST受け取らなければなりません。**実装**: リクエストは到着順に一度に1つずつ処理され、次の行が読まれる前に各レスポンスが書き込まれます。クライアントは`id`でレスポンスを照合します。
- **通知**。`id`を持たない、またはnullの`id`を持つリクエストオブジェクトは応答されてはならず（MUST NOT）、後続の任意のリクエストの応答方法を変えてはなりません（MUST NOT）。**実装**: その`method`を読むことなく破棄されるため、`notifications/initialized`、`notifications/cancelled`などは何の効果も持ちません。
- **不正な形式のメッセージ**。パースはできるがリクエストオブジェクトではない行（JSON-RPCバッチなどのJSON配列、数値、文字列、`true`、`false`、`null`）、および`params`がオブジェクトではない`tools/call`は、サーバーを停止させてはなりません（MUST NOT）。サーバーは最初のケースには`"id": null`を伴う`-32600`（バッチは1つのメッセージとして）、2番目のケースにはリクエストの`id`を伴う`-32602`をMUST応答しなければなりません（[#3411](https://github.com/rigortype/rigor/issues/3411)）。`params`を持たない`tools/call`は空の`params`を持つものとして読まれます。他のメソッドは、`_meta`の他にそのセクションが名指す`params`メンバーのみを読み取ります。`jsonrpc`メンバーはチェックされません;クライアントは`"jsonrpc": "2.0"`をMUST送信しなければなりません。
- **不正なid**。`id`が文字列・整数・有限数値のいずれでもないリクエスト、または有効なUTF-8ではない文字列であるリクエストは、`"id": null`を伴う`-32600`でMUST応答されなければなりません: そのようなidはJSONでエコーバックできないためであり、サーバーは読み取りを続けなければなりません（MUST）（#3426）。
- **失敗**。`id`を持つリクエストの処理中に発生した例外、またはJSONがエンコードできないレスポンス（非有限数値、有効なUTF-8ではない文字列）は、サーバーを停止させてはなりません（MUST NOT）。サーバーはそのリクエストに対してその`id`（そのidが不正な場合（上記）は`"id": null`）を伴う`-32603`で応答し、失敗をstderrにログ出力し、読み取りを続けなければなりません（MUST）（#3435）。処理が失敗した通知はログ出力され、レスポンスは返されません。`SystemExit`および`Interrupt`は捕捉されません。

## プロトコルエラ

サーバーは2つのMCPエラ（era）を話し、**各リクエストについて、そのリクエストのみから**1つをMUST選択しなければなりません（[ADR-33](../../adr/33-mcp-server/) WD9）。どのリクエストも後続のリクエストの応答方法を変えません: ハンドシェイク状態は存在せず、レガシーリクエストはその前に`initialize`を必要とせず、`initialize`の後の2026-07-28リクエストも依然として2026-07-28規則によって応答されます。

リクエストが**2026-07-28リクエスト**であるのは、その`method`が`initialize`ではなく、かつ以下のいずれかを満たすときです:

- その`method`が`server/discover`である、または
- `params`がオブジェクトであり、その`_meta`が値にかかわらず`io.modelcontextprotocol/protocolVersion`キーを保持するオブジェクトである。

その他のすべてのリクエスト（`initialize`は常に含まれる）は**レガシーリクエスト**です。どのレガシーリビジョンもそのキーを`_meta`に置かないため、レガシークライアントが2026-07-28クライアントとして読まれることは決してありません; `progressToken`のみを保持するレガシー`_meta`はレガシーのままとなります。

### 2026-07-28リクエスト

メソッドがルックアップされる前に、2026-07-28リクエストは以下のチェックをこの順序でMUST通過しなければなりません:

1. `_meta["io.modelcontextprotocol/protocolVersion"]`が文字列であること、そうでなければ応答は`-32602`;
2. その文字列が`SUPPORTED_VERSIONS`（現在は`["2026-07-28"]`）の1つであること、そうでなければ応答は`data: {"supported": SUPPORTED_VERSIONS, "requested": <その文字列>}`を伴う`-32022`;
3. `_meta["io.modelcontextprotocol/clientCapabilities"]`がオブジェクトであること、そうでなければ応答は`-32602`。

したがって`_meta`なしの`server/discover`は`-32602`を得て、サポートされていないバージョン下の未知のメソッドは`-32601`ではなく`-32022`を得ます。サーバーはクライアントケイパビリティを一切要求しません: すべてのツールは読み取り専用であるため（[ADR-33](../../adr/33-mcp-server/) WD5）、`-32021`（必須クライアントケイパビリティの欠如）は決して送信されません。クライアントケイパビリティを必要とするツールまたは拡張はこの文を変更します。

成功したすべての2026-07-28結果はオブジェクトであり、以下をMUST運ばなければなりません:

- `resultType: "complete"`。サーバーは部分的または遅延した結果で応答することは決してありません。
- `_meta["io.modelcontextprotocol/serverInfo"]`: `{"name": "rigor", "version": <Rigor::VERSION>}`。結果がすでに`_meta`を持つ場合、そのキーはこのキーの隣に保持され、両方が名指すキーは結果の値を保持します。

エラーレスポンスはどちらも運びません: エンベロープは結果のためのものです。サーバー情報キーはサーバーのものです: サーバーが構築するどの結果もその下に別の値を置いてはなりません（MAY NOT）。

### レガシーリクエスト

`initialize`は、クライアントが要求した`protocolVersion`が何であれ、以下でMUST応答されなければなりません:

```json
{"protocolVersion": "2024-11-05",
 "capabilities": {"tools": {"listChanged": false}},
 "serverInfo": {"name": "rigor", "version": "<Rigor::VERSION>"}}
```

応答されるリビジョンは`2024-11-05`に固定されています（[ADR-33](../../adr/33-mcp-server/) WD9がその理由を述べています）。レガシー結果は`resultType`もサーバー情報`_meta`も運びません。

## メソッド

| メソッド | レガシー | 2026-07-28 | 結果 |
| --- | --- | --- | --- |
| `initialize` | はい | ── （常にレガシー） | § レガシーリクエスト |
| `server/discover` | ── （常に2026-07-28） | はい | § `server/discover` |
| `ping` | はい | はい | `{}`、2026-07-28下ではさらにエンベロープ |
| `tools/list` | はい | はい | `{"tools": [...]}`、2026-07-28下ではさらにエンベロープと§ キャッシュ |
| `tools/call` | はい | はい | § ツール呼び出し、2026-07-28下ではさらにエンベロープ |
| `skills/list`、`skills/get` | ── | はい（`--no-skills`でない限り） | § スキル |
| `resources/list`、`resources/read` | ── | はい（`--no-skills`でない限り） | § スキル |

リビジョン2026-07-28は`ping`を廃止しましたが、サーバーは依然としてそれに応答します（ADR-5: pingを送り続けるクライアントは接続を維持します）。その他の任意のメソッドは、どちらのエラでも`-32601`をMUST受け取らなければなりません。**実装**: `method`を持たないリクエストオブジェクトも`-32601`を受け取ります; JSON-RPCの`-32600`も同様に当てはまり、クライアントはどちらであるかに依存してはなりません（MUST NOT）。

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

`supportedVersions`は、§ 2026-07-28リクエストが照合するリストである`SUPPORTED_VERSIONS`とMUST等しくなければなりません。

`capabilities.resources`および`capabilities.extensions`は、サーバーが`--no-skills`で実行されない限り示されたとおりであり、`--no-skills`の場合は両方のキーを省略します。`capabilities.tools.listChanged`は両方のエラで`false`です: プロセスの実行中にツールリストが変更されてはならず（MUST NOT）、サーバーは`notifications/tools/list_changed`を送信しません。

### キャッシュ

`server/discover`、2026-07-28の`tools/list`、およびすべての§ スキル結果は`ttlMs`と`cacheScope: "public"`をMUST運ばなければなりません。プロセス内またはユーザー間で変化するものはないため、キャッシュが見うる唯一の陳腐化は実行中のクライアント下での`rigor`アップグレードであり、`ttlMs`がそれを境界づけます。`tools/call`結果はどちらも運びません。

### 拡張

`capabilities.extensions`はMCP拡張のための継ぎ目です。サーバーは1つ、すなわちSkills拡張（§ スキル）を提供し、何も提供しないとき（`--no-skills`）は空オブジェクトを送るのではなくキーをMUST省略しなければなりません。拡張は2026-07-28リクエストにのみ広告・提供されます;レガシーの`initialize`ケイパビリティは`{"tools": {"listChanged": false}}`のままであり、§ スキルメソッドに対するレガシーリクエストは`-32601`を得ます。

### スキル

サーバーは[Skills拡張](https://modelcontextprotocol.io/extensions/skills/overview)`io.modelcontextprotocol/skills`を通じてgem自身の`skills/`ツリーを提供します（[ADR-33](../../adr/33-mcp-server/) WD10）。その設定オブジェクトは`{}`です: `directoryRead`は提供されず、`resources/directory/read`は`-32601`です。

**提供されるセット**。スキルは`SKILL.md`を保持する`<gem root>/skills/`のディレクトリ群です。それぞれがgemspecが同梱する2つのglobである`SKILL.md`と`references/*.md`のみを提供し、他の何も提供しません。スキルが提供されるのは、そのファイルが有効なUTF-8であり、かつその`SKILL.md`が文字列の`description`とディレクトリ名に等しい`name`を持つYAMLフロントマターで始まる場合に限られます。**実装**: これに失敗したスキルはstderrに1行を出力して除外され、他のスキルは引き続き提供されます。サーバーは最初の§ スキルリクエスト時にセットを読み取り、`server/discover`やツール呼び出し時には決して読み取らず、プロセスの寿命を通じてそのスナップショットを提供します: その後ディスク上で編集されたファイルはサーバーが再起動するまで見えません。

**URI**。スキルのURIは`skill://<name>/SKILL.md`、リファレンスファイルのURIは`skill://<name>/references/<file>.md`です。

**`skills/list`**。結果はエンベロープと§ キャッシュを伴う`{"skills": [<entry>, ...]}`です。各エントリーは以下のとおりです:

```json
{"uri": "skill://rigor-mcp-setup/SKILL.md",
 "frontmatter": {"name": "rigor-mcp-setup", "description": "...", "license": "MPL-2.0", "metadata": {...}},
 "resources": [{"uri": "skill://rigor-mcp-setup/SKILL.md", "digest": "sha256:<64 hex>", "size": 5116}]}
```

- `frontmatter`はYAMLとしてパースされた`SKILL.md`のフロントマターとMUST等しくなければならず、すべてのフィールドがそのまま渡されます。バンドルされたスキルのフロントマター内のすべてのキーとスカラーは文字列であるため、YAML 1.1のboolean・整数・日付がエントリーに到達することはありません。
- `resources`はスキルの提供されるすべてのファイルをちょうど1回ずつ、`SKILL.md`を先頭としてMUST列挙しなければなりません。各`digest`はそのURIに対して`resources/read`が返すバイト列の小文字16進SHA-256であり、`size`はそのバイト数です。
- すべてのスキルは1ページに収まります: 結果は`nextCursor`をMUST NOT運んではなりません。カーソルが発行されたことは一度もないため、非nullの`cursor`を持つリクエストは`-32602`を得ます。

**`skills/get`**。`{"uri": <スキルのSKILL.md URI>}`には、`skills/list`が運ぶのと同じエントリーである`{"skill": <entry>}`がエンベロープと§ キャッシュを伴って応答されます。その他の任意の`uri`（欠落しているものを含む）は`data.uri`を伴う`-32602`を得ます。

**`resources/read`**。`{"uri": <提供されるファイルのURI>}`には、`{"contents": [{"uri": ..., "mimeType": "text/markdown", "text": ...}]}`がエンベロープと§ キャッシュを伴って応答されます。`text`はUTF-8としてのファイルのバイト列です。その他の任意の`uri`は空の`contents`ではなく、`data.uri`を伴う`-32602`を得ます。

**`resources/list`**。結果はエンベロープと§ キャッシュを伴う`{"resources": [...]}`です: 提供されるファイルごとに1つのエントリー`{uri, name, mimeType: "text/markdown", size}`です。`SKILL.md`エントリーはそのスキルのフロントマター`name`で名付けられ、その`description`を運びます。リファレンスファイルは`skills/`配下のそのパスで名付けられます。非nullの`cursor`は`skills/list`と同様に`-32602`を得ます。

## エラー

| コード | 送信される状況 |
| --- | --- |
| `-32700` | 有効なJSONではない行（`"id": null`）。 |
| `-32600` | パースはできるがリクエストオブジェクトではない行（JSON-RPCバッチを含む、`"id": null`）。 |
| `-32601` | どちらのエラも提供していないメソッド;レガシーリクエストとして、または`--no-skills`下で送信された§ スキルメソッド。 |
| `-32602` | プロトコルバージョンが欠落または文字列でない、あるいは`clientCapabilities`がない2026-07-28リクエスト; `params`または`arguments`がオブジェクトでない`tools/call`;このサーバーが持たないツールを名指す、または§ 引数がチェックすると述べる引数を欠く`tools/call`;サーバーが提供しないURIに対する`skills/get`または`resources/read`（`data.uri`付き）; `cursor`付きの`skills/list`または`resources/list`。 |
| `-32022` | `SUPPORTED_VERSIONS`にないバージョンを名指す2026-07-28リクエスト（`data.supported`および`data.requested`付き）。 |
| `-32021` | 決して送信されない（§ 2026-07-28リクエスト）。 |

ツールが実行する解析の失敗はJSON-RPCエラーではありません: それは`isError: true`を伴うツール結果です（§ ツール結果）。JSON-RPCエラーはリクエスト自体が提供できなかったことを意味します。

## ツール

`tools/list`は両方のエラで同じツールをMUST列挙しなければならず、それぞれが`name`、`description`、および`"type": "object"`の`inputSchema`を持ちます。どのツールも`title`、`outputSchema`、アノテーションを宣言せず、どの結果も`structuredContent`を運びません。

ツールはサーバープロセス内で実行されるそのCLIコマンドです（[ADR-33](../../adr/33-mcp-server/) WD4）: サーバーは引数からコマンドのargvを構築し、stdoutとstderrをキャプチャして実行します。**ツール呼び出しは、その時点でサーバーのワーキングディレクトリからそのargvで実行されたコマンドが出力するであろう内容を、プロセスにすでにロードされているRubyコードを与件として、MUST応答しなければなりません**。プロジェクトのソース、シグネチャ、および設定は、呼び出しの実行時にディスク上にあるとおりに読み取られます: サーバーが呼び出し間で保持するキャッシュ（ADR-33の延期された環境キャッシュを含む）は、その回答が読み取った任意のファイルへの変更によってMUST無効化されなければなりません。Rubyコードは例外です: 実行中のサーバー下で変更されたプラグインgemまたはバンドルは、サーバーが再起動したときに有効になります。

各ツールはちょうど1つのコマンドを、固定のプレフィックス、引数が設定するオプション、次いで`--`とオペランドを伴って実行します。オペランドがあるときは常に`--`が書き込まれなければならず（MUST）、フラグのような形状のオペランド（`--version`、`-`、`--`）もパス・位置・ルールとして読まれます; `rule`のない`rigor_explain`はそのどちらも持ちません。

| ツール | コマンドプレフィックス | オプションプロパティ | オペランドプロパティ | `required` |
| --- | --- | --- | --- | --- |
| `rigor_check` | `check --format=json --no-stats` | `config` | `paths`（各要素） | ── |
| `rigor_type_of` | `type-of --format=json` | `config` | 1つの`FILE:LINE:COL`としての`file`・`line`・`col` | `file`、`line`、`col` |
| `rigor_triage` | `triage --format=json` | `config`、`top` → `--top=N` | `paths`（各要素） | ── |
| `rigor_lens` | `lens --format=json` | `config` | `files`（各要素） | `files` |
| `rigor_annotate` | `annotate --no-color` | `config` | `file` | `file` |
| `rigor_sig_gen` | `sig-gen --print --format=json` | `config`、`params` → `--params=V` | `paths`（各要素） | ── |
| `rigor_explain` | `explain --format=json` | ── | `rule`（指定時） | ── |
| `rigor_coverage` | `coverage --format=json` | `config` | `paths`（各要素） | ── |

`config`は§ 設定によって`--config=PATH`になります。`rigor_explain`は設定を読み取らず、`config`を取りません。省略されたオペランドプロパティはオペランドを追加せず、その場合コマンドはオペランドなしで行うことを行います: `rigor_check`、`rigor_triage`、`rigor_sig_gen`、および`rigor_coverage`は設定された`paths:`を読み取り、`rigor_explain`はすべてのルールを一覧表示します。

すべての書き込み側または副作用のあるコマンドは除外されます（[ADR-33](../../adr/33-mcp-server/) WD5）。ツールはプロジェクトツリーに書き込んではなりません（MUST NOT）;コマンド自身が設定されたキャッシュディレクトリへ書き込むことはプロジェクト書き込みではありません。

### 引数

- すべての入力プロパティは、マップされたコマンドが受け付けるフラグ（フラグが引数を取るときにのみ引数を伴う）、またはオペランドのいずれかにMUSTならなければなりません。`spec/rigor/cli/catalogue_spec.rb`はコマンドカタログに対してこれをゲートし（[#2511](https://github.com/rigortype/rigor/issues/2511)）、新しいものが意図的な追加となるようオペランドプロパティを列挙します。`enum`プロパティ（`rigor_sig_gen`の`params`）はフラグが受け付ける値のみをMUST広告しなければなりません;それはまだゲートされていません（[#2553](https://github.com/rigortype/rigor/issues/2553)）。
- ツールの`inputSchema.required`は、それなしではサーバーが呼び出しを拒否する引数を正確にMUST列挙しなければなりません（[#3412](https://github.com/rigortype/rigor/issues/3412)）。サーバーは、`file`・`line`・`col`のすべてを欠く`rigor_type_of`呼び出し、`files`が非空の文字列配列ではない`rigor_lens`呼び出し、および`file`を欠く`rigor_annotate`呼び出しに対して`-32602`をMUST応答しなければなりません。その他の引数は必須ではありません: `paths`を省略した呼び出しは設定された`paths:`全体に対してコマンドを実行します。
- 存在し、`null`ではなく、かつオブジェクトでもない`arguments`には`-32602`がMUST応答されなければなりません;欠落または`null`の場合、`{}`として読まれます。
- クライアントはスキーマが許可する引数をMUST送信しなければなりません。スキーマ外の値がどのように応答されるかは、`config`（§ 設定）を除き未規定です。

### 設定

ツール呼び出しが読み取る設定は、最初のマッチが勝ちます（[ADR-33](../../adr/33-mcp-server/) WD7）:

1. 呼び出しの`config`引数（空白ではない文字列であるとき）;
2. セッションデフォルト`rigor mcp --config=PATH`;
3. どちらでもない場合: `--config`は渡されず、コマンドはCLIと同様にサーバーのワーキングディレクトリから`.rigor.yml` / `.rigor.dist.yml`を探索します。

空白の`config`（空または空白文字のみ）はファイルを指さないため、セッションデフォルトが適用されます; `--config=`としてCLIに到達してはなりません（MUST NOT）。コマンドが拒否する`config`（ファイルを指さないもの、ディレクトリ、読み取り不能なファイル）はコマンドの使用法エラーであるため、呼び出しは`content[0]`としてコマンドのエラーを伴う`isError: true`でMUSTなければなりません。`null`または`false`である`config`は空白のものと同様にファイルを指しません;文字列ではないその他の任意の値はその文字列表現（`5`は`--config=5`）としてコマンドに到達し、同じ方法で応答されます（[#3413](https://github.com/rigortype/rigor/issues/3413)）。`config`とオペランドの双方における相対パスは、サーバーのワーキングディレクトリに対して解決されます。

ツール呼び出しが読み取るすべての設定ファイル ── `config`引数、セッションデフォルト、検出された`.rigor.yml`、およびその`includes:`が引き込むすべてのファイル ── は通常ファイルでMUSTなければなりません。サーバーのstdinはJSON-RPCチャネルであるため、`/dev/stdin`、FIFO、またはその他のデバイスはプロトコルストリームを読み取ったりサーバーをブロックしたりしてしまいます;そのようなファイルは`isError: true`を伴うコマンドの使用法エラー（`config path is not a regular file: …`）となります。設定が名指し、呼び出しが読み取る他のファイル —— `baseline:`ファイルおよび`signature_paths:`ファイル —— についても同じ規則が成り立ち、同様に拒否されます（`baseline path is not a regular file: …`、`signature path is not a regular file: …`）（[#3472](https://github.com/rigortype/rigor/issues/3472)）。check経路では、ソース探索にそのような拒否は不要です: 通常ファイルのみを読み取り、required-featuresスキャンも同様に通常でないソースをスキップするため、FIFOソースはスキップされ、決して開かれません。`rigor mcp`以外のCLIは引き続きパイプやデバイスを読み取ります（[#3432](https://github.com/rigortype/rigor/issues/3432)）。

## ツール結果

ツールを名指し§ 引数を通過した`tools/call`には、`{"content": [<text block>, ...], "isError": <boolean>}`の形式の結果（決してJSON-RPCエラーではない）でMUST応答されなければなりません。

- `content[0]`は、stdoutが空でないときはコマンドのstdout全体をバイト単位で保持し、そうでなければコマンドのstderr全体を保持する`text`ブロックです。
- `isError`が`true`になるのは、コマンドが`64`（使用法）または`70`（内部エラー）で終了したとき、あるいはstdoutに何もなく非ゼロで終了したときに限られます。それ以外の場合は`false`です。したがって診断を見つけた`rigor check`（終了コード1、stdoutにドキュメント）は`false`であり、すべてのターゲットが失敗した`lens`実行（終了コード1、ドキュメント付き）も同様です。これは終了コード64のみを名指していたADR-33 WD6を広げます; WD6はその線を説明し、この規則がそれを引きます。
- コマンドがステータスを返す代わりにraiseしたとき、サーバーは起動したまま留まり、その旨を述べる1つのテキストブロックを伴う`isError: true`でMUST応答しなければなりません。`SystemExit`はそのステータスとともに報告されます;その他の任意の`StandardError`はバックトレースとともにサーバーのstderrへログ出力されます。

### 追加のコンテンツブロック

`content[0]`の後、結果は0個以上のさらなる`text`ブロックを運び、各ブロックはその条件下でのみ、以下の順序で存在します:

1. **設定の警告**（#2231）。`config`を取るすべてのツールについて、§ 設定が選択する設定がロードされ、[設定監査の警告](../config/#the-three-validation-tiers)を持つとき: テキストがJSONオブジェクト`{"config_warnings": [...]}`であるブロックであり、各エントリーは`rigor check --format=json`がその`config_warnings`エントリーに与える形状を持ちます。`content[0]`がすでに`config_warnings`キーを持つJSONオブジェクトであるとき（`rigor_check`のドキュメント）、警告がないとき、および設定のロードに失敗したとき（コマンドがそれを報告します）は省略されます。`isError`には依存しません。
2. **形状の注意書き**（[ADR-126](../../adr/126-cli-grammar-and-catalogue/) WD4）。`rigor_type_of`および`rigor_explain`について、stdoutが空でなく、かつコマンドのstderrがそのJSONのトップレベルの形状が次のマイナーリリースで変わるという1行の注意書きを保持するとき: その行を保持するブロック。これは過渡的なものであり、形状が変わるとなくなります。
3. **カバレッジstderr**（[#2206](https://github.com/rigortype/rigor/issues/2206)）。`rigor_coverage`について、stdoutが空でなく、かつstderrが空白でないとき: コマンドのstderr全体をフィルタリングせずに保持するブロックであり、測定されたパスの隣でスキップされたパスがクライアントに届くようにします。

すべてのブロックは`content[0]`をコマンドが書いたとおりに残します。クライアントは`content[0]`の後に自身が認識しない`text`ブロックをMUST許容しなければなりません: 後続の変更が新しい条件下でブロックを追加することがあり、固定されているのは`content[0]`の位置のみです。

## ゲート

`spec/rigor/mcp/server_spec.rb`および`spec/rigor/mcp/loop_spec.rb`はこのページの挙動を固定します: `rigor_check`、`rigor_type_of`、`rigor_triage`、`rigor_sig_gen`の正確なargv、およびすべてのツールのオペランドの前の`--`です。`spec/rigor/cli/catalogue_spec.rb`はすべてのツールをカタログ化されたコマンドに結び付け（ADR-126 WD3）、すべての入力プロパティをそのコマンドのフラグに結び付けます（#2511）。`spec/rigor/mcp/skill_catalog_spec.rb`は実際の`skills/`ツリーに対して§ スキルをチェックします。以下をチェックします:

- 提供されるバイト列に対するすべてのマニフェストダイジェストとサイズ;
- すべてのキーとスカラーが文字列でそのまま渡されるフロントマター;
- gemspecに対する提供セット;
- すべての相対リンクが自身のスキル内に留まること;
- 1サーバーあたり100スキル、1ファイルあたり100,000バイト、1スキルあたり400,000バイトというClaude Codeのクライアント制限。

`server_spec.rb`は、`server/discover`および§ スキルメソッドが`rigor/cli`のいかなる部分もロードしないことを固定します。
