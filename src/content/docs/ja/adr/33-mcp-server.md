---
title: "ADR-33 — MCPサーバーのパッケージング"
description: "rigortype/rigor docs/adr/33-mcp-server.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/adr/33-mcp-server.md"
sourcePath: "docs/adr/33-mcp-server.md"
sourceSha: "a1a96aedcbda70d893719a08ed71f63b04ad9b3bb580968cbb93436a49b08ab3"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 4033
---

ステータス: **Accepted、2026-05-29**。

## サマリー

サーバーが何を話し何を提供するかは[`docs/internal-spec/mcp.md`](../../internal-spec/mcp/)で仕様化されており、そちらが拘束する;本ADRは理由を保持する。

## コンテキスト

Rigorはすでに言語サーバー（`rigor lsp`、ADR-19）を同梱しており、LSPプロトコルを使ってstdio経由でエディタに解析エンジンを公開している。**Model Context Protocol（MCP）**向けの並列アダプタにより、AIコーディングアシスタント（Claude Code、Cursor、Clineなど）がRigorのツールを直接呼び出せるようになる——リファクタ提案前の`rigor_check`、ホバーツールチップの根拠となる`rigor_type_of`、プロジェクト全体のクリーンアップを計画するための`rigor_triage`。LSPとMCPは異なる消費者（エディタ対AIエージェント）にサービスを提供し、重複しない。

MCPはJSON-RPC 2.0を改行区切りのJSON stdioストリーム上で使用する。プロトコルサーフェス（surface）はLSPよりも大幅にシンプルである: ファイルごとのバッファテーブルなし、非同期プッシュ通知なし。MCPサーバーは本質的に関数ディスパッチャーである: `tools/list` → 利用可能なツールの一覧; `tools/call` → ツールを1つ呼び出す。唯一のネゴシエーションステップはバージョンとケイパビリティの交換である ── レガシーの`initialize`ハンドシェイク、または2026-07-28リビジョンからは各リクエストが運ぶ`_meta`フィールドと`server/discover`呼び出し（WD9）。

## 決定

stdioを通じた長期稼働MCPサーバーを起動する`rigor mcp`サブコマンドを出荷する。

## 作業上の決定

### WD1 — Pure-Ruby実装;MCP gemへの依存なし

ADR-0のゼロランタイム依存スタンスが拘束力を持つ。MCP stdioトランスポートは改行区切りのJSON-RPC——直接実装するには十分シンプル。gemspecに新しいランタイム依存は追加しない。

### WD2 — v1ではstdioのみ;HTTPトランスポートは先送り

`rigor lsp` v1と整合性が取れている。唯一のトランスポートは`--transport stdio`。HTTPトランスポート（リモートCIなど）は需要に先送り。後でHTTPを追加してもCLIサーフェスが変わらないよう、フラグは受け付けて検証する。

### WD3 — 長期稼働プロセス、呼び出しごとのサブプロセスではない

`rigor mcp`は一度起動して多くの`tools/call`リクエストを順番に処理し、Rubyの`require`キャッシュを呼び出し全体で共有する。最初の呼び出しがフルコールドブートコストを払い、以降の呼び出しはロード済みエンジンコードを再利用する。これは`rigor lsp`をミラーする。

### WD4 — CLI内部経由のインプロセスディスパッチ（StringIOキャプチャ）

各ツール呼び出しは合成`argv`を構築し、`StringIO`でstdoutをキャプチャしながら`CLI.new(argv, out:, err:).run`を呼び出す。ツールの結果はキャプチャされた文字列である。

根拠: 既存のCLIコマンドはすでに出力を`--format json`でJSON形式にフォーマットする方法を知っている。それらを再利用することでツールはCLIと自動的に同期を保てる——`rigor check --format json`へのあらゆる改善は即座に`rigor_check`経由で見える。ツールレイヤーの別のJSONシリアライズが不要になる。

> **2026-12-24改訂（[§「改訂2026-12-24」](#改訂2026-12-24--ナビゲーションツールは1つのプロジェクトワールドを保持する)）**。`rigor_definition`、`rigor_references`、および`rigor_symbols`は、サーバーが呼び出し間で保持するプロジェクトワールドも受け取る; argvディスパッチと出力は変わらない。

### WD5 — 7つの読み取り専用ツール

ツールとそれぞれが実行するargvは[`mcp.md` § Tools](../../internal-spec/mcp/#tools)に列挙されている; `rigor_lens`はこのWDの後に追加された8つ目である。

**除外:**

- `init`、`baseline`、`diff` — 書き込み側または副作用を持つコマンド。MCPツールは助言的であり、AIエージェントが開始するツール呼び出しでプロジェクトファイルツリーを変更することは適切ではない。
- `lsp` — 別のプロトコルであり、ツールではない。

> **ステータス（2026-09-10）: この分類は2026-05-27時点のCLIに基づき閉じられている**。
> その後、`lib/rigor/cli.rb`の`HANDLERS`にはいくつかの読み取り専用動詞——`type-scan`、`effects`、`unused`（[ADR-102](../102-unused-code-reachability-report/)）、`describe`、`docs`、`doctor`——が追加されたが、いずれもMCPツールを持たず、上記の「除外」リスト（このWDが把握していた4つの書き込み側コマンドのみを依然として挙げている）にも記載されていない。これを完全なものとして扱う前に、現在のCLI動詞サーフェスに照らして7つのツールセットを再判定する必要がある。

### WD6 — `isError`はEXIT_USAGE（64）にマッピング、「解析が問題を見つけた」ではない

診断を見つけた`rigor check`の実行は1で終了する——これは正常な解析出力であり、エラーではない。`isError: true`はCLIがEXIT_USAGE（64）で終了したとき、つまり不正な引数またはランタイム失敗のみ設定される。AIクライアントは`isError: false`のJSON診断配列を通常通り読み取れる。

実装されているルールはより広い: 終了コード70（内部エラー）、およびstdoutに何も出力されない非ゼロ終了も、ドキュメントが返ってこなかったためエラーとなる。正確なルールは[`mcp.md` § Tool results](../../internal-spec/mcp/#tool-results)である。

### WD7 — セッションレベルの`--config`デフォルト

`rigor mcp --config=PATH`は個々のツール呼び出しが独自の`config`引数を提供しないときに使用されるセッションレベルのデフォルト設定パスを設定する。`rigor lsp --config`をミラーする。

### WD8 — `rigor mcp`サブコマンド（`HANDLERS["mcp"]`）

`CLI::HANDLERS`の`HANDLERS["lsp"]`と並列。エントリーポイントは`lib/rigor/cli/mcp_command.rb`;サーバーロジックは`lib/rigor/mcp/`以下。

### WD9 — 二重時代プロトコル: リクエストごとに2026-07-28、レガシークライアントには`initialize`

> 2026-11-26追加（[#3402](https://github.com/rigortype/rigor/issues/3402)、スライス1）。

リビジョン[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)は`initialize`ハンドシェイクを廃止している: すべてのリクエストが`params._meta["io.modelcontextprotocol/protocolVersion"]`と`["io.modelcontextprotocol/clientCapabilities"]`を運び、サーバーは`server/discover`に答えねばならず、すべての結果が`resultType`を運ぶ。MCP Skills拡張機能（#3402の後のスライス）はこのリビジョン上にのみ存在し、Claude Codeはデフォルトでstdioサーバーにこのリビジョンを要求する（[code.claude.com/docs/en/mcp](https://code.claude.com/docs/en/mcp)）。レガシークライアントは依然として`initialize`で開始する。

`rigor mcp`は両方の時代を提供し、**リクエストごとにそのリクエストのみから**1つを選択する:

- `server/discover`、または`_meta`がプロトコルバージョンを名指ししている`initialize`以外の任意のリクエストは2026-07-28ルールを取り、その結果はリビジョンがすべての結果に要求する`resultType`とサーバー情報を運ぶ: バージョン検査、エラーコード、結果エンベロープ、およびキャッシュヒントは[`mcp.md` § Protocol eras](../../internal-spec/mcp/#protocol-eras-per-request)にある。
- それ以外のすべて（`initialize`を含む）はレガシープロトコルであり、以前とバイト単位で同一である。

根拠:

- **時代（era）状態を持たない**。仕様は、二重時代サーバーの`initialize`は「stdioプロセスにスコープされた」レガシーセマンティクスを選択すると述べており、その後のモダンリクエストを失敗させることは要求していない。各リクエストから時代を読み取ることで、サーバーはWD7が残したのと同様にステートレスに保たれ（セッション`--config`デフォルトが依然として唯一のプロセス状態である）、先行するリクエストのせいでリクエストを誤ルーティングすることがない。`_meta`に`io.modelcontextprotocol/protocolVersion`を設定するレガシーリビジョンはないため、バージョンフィールドは推測なしに時代を分離する。
- **レガシー応答は`2024-11-05`にとどめる**。2025-11-25が最新のレガシーリビジョンであり、クライアントはそれを要求してレガシーパスに到達できる（遅い起動で`server/discover`プローブがタイムアウトしたときにClaude Codeがこれを行う）。Rigorが提供するものの中に新しいレガシーリビジョンを必要とするものはない: どのツールも`title`、`outputSchema`、`structuredContent`、またはアノテーションを使用しない。応答を引き上げると、得られるケイパビリティがないまま、すべてのレガシークライアントが見るものを変えてしまう。
- **2026-07-28の下でも`ping`には依然として応答する**（同リビジョンでは廃止されたが、ADR-5により、依然としてpingを打つクライアントが接続を維持できるようにする）。
- **必須のクライアントケイパビリティはない**。すべてのツールが読み取り専用であるため（WD5）、elicitationもsamplingも必要とせず、`-32021`は決して送信されない。
- **`capabilities.extensions`が#3402のための継ぎ目である**。`server/discover`はWD10が`io.modelcontextprotocol/skills`を追加するまでこのキーを省略していた。Tasksとelicitationは対象外のままにする（#3402 §「Decided against, for now」）。

### WD10 — Skills拡張機能を通じてgem自身の`skills/`を提供する

> 2026-11-27追加（[#3402](https://github.com/rigortype/rigor/issues/3402)、スライス2〜4）。メンテナーは2026-11-27に推奨どおり（a）〜（f）を承認した。

`skills/`（ADR-73）は独自のインストールパス（`npx skills`、`.claude/skills/`内のコピー）を通じてエージェントに届くため、プロジェクトがあるgemバージョンの`rigor`を実行している間にエージェントが別のバージョンのスキルを読むことが起こり得る。`rigor-upgrade`、`rigor-next-steps`、および各スキルの「バージョンに一致するコピーを読み込む」ステップ（`rigor skill --full`）はそのドリフトを覆い隠すために存在する。[Skills拡張機能](https://modelcontextprotocol.io/extensions/skills/overview)（`io.modelcontextprotocol/skills`、ベータ）はMCPサーバー自身がスキルを提供できるようにする。Claude Code（v2.1.331+）はサーバーのスキルを`<server>:<skill>`として提示するため、`rigor mcp`に接続したクライアントは既に実行中のバイナリから`rigor:rigor-next-steps`を読み込むことになり、他にインストールするものもドリフトするものもなくなる。

`skills/`は単一のソースにとどまる。非ClaudeエージェントはAgent Skills形式で直接それを読み取り、MCPサーフェスはそれのビューであって、決して2つ目のコピーではない。

**サーフェス**。[`mcp.md` § Skills](../../internal-spec/mcp/#skills)で完全に仕様化されている。2026-07-28の下でのみ提供される（WD9）。レガシーの`initialize`ケイパビリティは`{"tools": {"listChanged": false}}`のままとなり、以下のメソッドに対するレガシーリクエストは`-32601`を得る。

- `server/discover`は`capabilities.resources: {}`と`capabilities.extensions["io.modelcontextprotocol/skills"]: {}`を宣言する。この拡張機能は`resources`ケイパビリティを要求する。`directoryRead`は宣言されない: すべてのエントリーが完全なマニフェストを運ぶため、クライアントがディレクトリを一覧表示する必要はない。
- `skills/list`はスキルごとに1エントリーを返す: `uri`（`skill://<name>/SKILL.md`）、`frontmatter`（SKILL.mdのYAMLフロントマターをパースして変更せずそのまま渡したもの）、および`resources`（提供されるすべてのファイルの`{uri, digest: "sha256:<hex>", size}`としての完全なマニフェスト）。結果は`resultType`、`ttlMs`、および`cacheScope: "public"`を運ぶ。18個のスキルは1ページに収まるため`nextCursor`は決して送信されず、サーバーが発行していない`cursor`は`-32602`を得る。
- `skills/get`は`{uri}`を取り、提供されるすべてのスキルに対して`{skill: <entry>}`を答え、他のURIに対しては`-32602`を答える。
- `resources/read`は各マニフェストファイルを`mimeType: "text/markdown"`の1つの`text`コンテンツとして提供する。未知のURIは空の`contents`ではなく`data.uri`付きの`-32602`を得る。
- `resources/list`は`resources`が宣言されると必須になる。（f）が何を列挙するかを述べている。

ダイジェストとサイズはプロセスが提供するバイト列から計算され、サイズはUTF-8バイト長である。クライアントは各ファイルをマニフェストに対して検証し、フロントマターを読み取ったSKILL.mdに対して検証するため、ファイルのある読み取りから構築されたマニフェストと後の読み取りから提供されたコンテンツは、インプレース編集の後に検証に失敗する。したがってサーバーはプロセスあたり1回、最初のskillsまたはresourcesリクエスト時に提供セットを読み取り、以降すべてのリクエストにその凍結スナップショットから提供する。discoverとツール呼び出しは決してそれを読まない。2026-11-27時点で提供セットは39ファイル、約310 KBであった。

**ゲート**。3つの新しいスペック:

- すべてのマニフェストエントリーのダイジェストとサイズが、それに対して`resources/read`が返すバイト列と一致し、すべてのエントリーの`frontmatter`がそのSKILL.mdのフロントマターと等しいこと。
- 実際の`skills/`ツリーに対してClaude Codeのクライアント制限が成り立つこと: サーバーあたり最大100スキル、ファイルあたり100,000バイト、スキルあたり400,000バイト。これらは仕様の512ファイル / 16 MiBより厳しい。Claude Codeのページはスキャンするスキルのサイズ制限を述べており、警告するかどうかは述べていない。スキルをスキャンしない`rigor mcp`に対してこれらをピン留めすること、およびKBを1,000バイトとして読むことの双方がより厳格な解釈である。現在最大のスキルである`rigor-project-init`は7ファイルで74,792バイト、最大のファイルは21,646バイトである。
- すべてのディレクトリ名がそのフロントマターの`name`と等しく、すべてのフロントマターのキーとスカラーが文字列であり（そのためPsychが読み取りYAML 1.2ホストが読み取らないYAML 1.1の真偽値、整数、日付がエントリーに到達できない）、提供されるファイル内のすべての相対リンクが同じスキルの別の提供ファイルに解決すること。

Claude Codeの制限はクライアントのものであり変更され得る。ゲートはそれらを由来元ページとともに名前付き定数としてピン留めするため、それらへの変更は1行の編集で済む。

**（a）スキルがどこから提供されるか: gemのインストールディレクトリ**。サーバーは`rigor skill`がすでにそうしているのとまったく同様に`__dir__`から特定した`<gem root>/skills/`を読み取り（`CLI::SkillCommand::SKILLS_ROOT`）、gemspecの2つのglobである`skills/*/SKILL.md`と`skills/*/references/*.md`を提供する。これにより提供セットはバイナリと歩調を合わせ続け、それが#3402の目的である。サーバーはディレクトリを提供するのではなく自身でglobを適用するため、ソースチェックアウトもgemが出荷するものとまったく同じものを提供する。オーサリングのために一部のスキルが持つ`evals/`および`scripts/`ディレクトリは外にとどまり、提供されるどのファイルもそれらにリンクしない。両方の読み取りパスが1つの定数を共有するため食い違うことはない。ビルド時スナップショットは却下された（後述）。

**（b）デフォルトでオン; `rigor mcp --no-skills`でオフにする**。スキルの提供はケイパビリティを追加する。ツールもレガシー応答も一切変更せず、この拡張機能を実装していないクライアントはそれを無視する。フラグの背後に置くと、最も恩恵を受けるユーザー（ローカルにスキルをインストールしたことがないユーザー）は決してそれらを目にしないことになる。サーバーをツール専用にしたいユーザーには`--no-skills`があり、これは`capabilities.resources`もドロップする。Claude Codeユーザーはクライアント側で`Skill(mcp__rigor__*)`を拒否することもできる。それでもこれはユーザーが変化を目にするデフォルトであるため、決定されるのではなく尋ねられた。

**（c）スキル外へのリンクはGitHub URLになり、ゲートが新しいものを止める**。`skills/rigor-plugin-review/SKILL.md`は3つの拘束仕様を`../../docs/internal-spec/*.md`としてリンクしている。gemは`docs/internal-spec/`を出荷しないため、インストールされたgem内ではリンクはすでにどこにも繋がっておらず、MCP経由では`skill://`に対して何にも解決しない。`rigor docs`はマニュアルとハンドブックのみを提供する（ADR-74）ため、代わりにはなれない。リンクは`https://github.com/rigortype/rigor/blob/master/docs/internal-spec/<file>.md`（スキルがWebフォールバックですでに使っている形式）になる。上記の相対リンクゲートが4つ目の着地を止める。`master`リンクはインストールされたgemより新しい契約を記述し得るが、プラグイン契約はページ自体の中でバージョニングされており、それが読み手のチェックとなる。

**（d）遅い起動: サーバー変更なし; `rigor`を直接実行するよう文書化する**。 #3404のスモークテストで見られたフォールバックは、2026-11-27にこのマシンで計測された:

- `rigor mcp`のコールドなRuby起動は約0.14秒で`server/discover`に答える（エンジンが最初の`tools/call`でロードされるため、WD4）。`exe/rigor`は起動時に`rigor/cli`をロードし、これには0.04秒かかり、エンジンコードは一切ロードしない;
- 新鮮なworktreeでの初回評価時に`nix develop --command true`は53秒かかり、ウォーム時は0.76秒であった。

遅延はFlakeの評価であり、これを支払うのはコントリビュータのチェックアウトのみである。discoverはすでにエンジンがロードされる前に答えているため、サーバー側で高速化すべきものはない。残る作業はその状態を維持することと、何が関わっているかをユーザーに伝えることである:

- `server/discover`、`skills/list`、`skills/get`、および`resources/read`が`rigor/cli`もエンジンもロードしないことをスペックがピン留めする;
- マニュアルと`rigor-mcp-setup`は、`bundle exec`、`nix develop`、または`npx`経由ではなく、インストールされた`rigor`（miseのshimまたはgemのbinスタブ）を起動するよう述べる。Claude Codeのトラブルシューティング助言は、下回るべき起動時間として3秒を挙げている。そのドキュメントは、`MCP_PROTOCOL_NEGOTIATION`が未設定の場合「stdioサーバーへの問い合わせを7日間スキップし得る」（例えばサーバーが問い合わせ後に終了した後）と述べている。レガシー接続には決してスキルが提示されないため、ドキュメントは確認方法（`/mcp`ページのProtocol行）と再プローブ方法（`MCP_PROTOCOL_NEGOTIATION=auto`、その後Reconnect）も述べる。

**（e）重複: 検出せず、文書化する**。`skills/`をローカルにインストールし、かつ`rigor mcp`にも接続しているユーザーは、Claude Code上で各スキルを`rigor-next-steps`と`rigor:rigor-next-steps`として2回見ることになる。Claude Codeのドキュメントは両者間の優先順位について何も述べていない。サーバーはクライアントのローカルスキルを見ることができず、それらを提供しないようにすることはそれらが意図されているユーザーを罰することになる。ドキュメントは次のように述べる:

- Claude CodeがMCPスキルを提供する場所（ターミナル、JetBrains、およびローカルのDesktopセッション）ではMCPコピーを保持し、そこのローカルコピーを削除する;
- その他のすべてのエージェント、およびMCPスキルを提供しないClaude Codeサーフェス（クラウドセッション、`claude -p`、`claude remote-control`サーバーモード、GitHub Actions、およびAgent SDK）ではローカルインストールを保持する。

各スキルの「バージョンに一致するコピーを読み込む」ステップは残る。MCPで提供されるコピーにとってはno-opであり、ローカルのものには依然として必要であり、1つのソースが双方に提供する。

**(f) `resources/list`は提供されるファイルを列挙する**。`resources`を宣言すると`resources/list`が必須になり、2026-07-28仕様は答えが現在利用可能なリソースであると述べている。空リストも許容するが、スキルファイルは利用可能であり、それらの`resources/list`メタデータ（`mimeType: text/markdown`、フロントマターからの`name`と`description`）に関するSkills仕様のガイダンスはそれらがそこに現れることを前提としている。コストとして、Claude Codeの`@`メニューのようにリソースを表示するクライアントが`rigor`の下に約40個のMarkdownファイルを表示する。空リストにすれば仕様の文言を満たしつつそのノイズを避けられるが、このWDは正直なリストを取る。

## 却下された代替案

**呼び出しごとのサブプロセスラッパーシェルスクリプト** — すべての`tools/call`でエンジンをコールドブートし、数百ミリ秒のレイテンシを追加する。却下。

**LSPと並んで単一プロセスでMCPを公開する** — プロトコルが異なりすぎて、1つのエントリーポイントに混在させると最小限のゲインで複雑さが増す。別々の`rigor lsp`と`rigor mcp`プロセスの方がクリーン。

**MCP Rubygemの使用** — プロトコルはシンプルであり、ランタイム依存の追加はADR-0に違反する。却下。

**最初のテストリクエスト時にプロセス単位で時代をロックする**（WD9） — `initialize`を見たプロセスが2026-07-28リクエストを拒否する（またはその逆）。仕様はそれを要求しておらず、サーバーに最初のプロトコル状態を追加してしまい、リクエストごとのルールがすでにすべてのクライアントに正しく答えている。却下。

**`skills/`のビルド時スナップショット**（WD10 a） — リリースがビルドする、スキルまたはそのマニフェストを保持する生成ファイル。リリースステップと`skills/`からドリフトし得る2つ目のコピーを追加することになり、gemディレクトリがすでに与える以上のものを何ももたらさない: インストールされたgemのファイルは実行中のプロセスの下で変化しない。却下。

**オプトインフラグの背後でスキルを提供する**（WD10 b） — ローカルインストールを持たないユーザー（この拡張機能が最も助けるユーザー）が決してオンにしない。オプトアウトのために却下。

**ローカルインストールを検出して重複をスキップする**（WD10 e） — サーバーはクライアントのスキルディレクトリを見ることができず、作業ディレクトリからの推測は、バージョン固定されたコピーが存在するまさにそのユーザーからそれを隠してしまうことになる。却下。

**Rubyがロードされる前に別のランチャーからdiscoverに応答する**（WD10 d） — discoverはすでに約0.14秒で応答している;遅い起動は`nix develop`から来ており、gem内のどのランチャーもそれをスキップできない。却下。

## 実装スライス

- **スライス（slice）1（このADR）:** 7ツールすべてを持つ`rigor mcp --transport stdio`。Pure-Ruby JSON-RPCループ + インプロセスCLIディスパッチ。`MCP::Server` + `MCP::Loop`。
- **スライス2（需要駆動）:** HTTPトランスポート（Rackベース）。
- **スライス3（需要駆動）:**コール間の環境キャッシュ（ウォームな`Environment`をコール間サーバー内に保持し、`mtime`ベースのチェックで無効化）。

## 関連ドキュメント

- [ADR-19](../19-language-server-packaging/) — LSPパッケージング（同じ形状、並列チャネル）。
- [ADR-0](../0-concept/) — ゼロランタイム依存スタンス。

## 改訂2026-12-24 — ナビゲーションツールは1つのプロジェクトワールドを保持する

WD4のステートレスなディスパッチ（`tools/call`ごとに1つのワールド）は、`rigor_definition`、`rigor_references`、および`rigor_symbols`にはもはや当てはまらない。これらは[ADR-142](../142-agent-navigation-commands/) WD6の決定どおり、呼び出しごとにディスクの状態へ最新化される1つの保持ワールドを共有する（[#4183](https://github.com/rigortype/rigor/issues/4183)）。各コマンドは引き続き同じargv上でインプロセス実行され、他のすべてのツールはWD4のままである。何が保持されるか、そのキー、および各呼び出しが何を比較するかは[`mcp.md` §「The held world」](../../internal-spec/mcp/#navigation-tools-and-held-world)にある。
