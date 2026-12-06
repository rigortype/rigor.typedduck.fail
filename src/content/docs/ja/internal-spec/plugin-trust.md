---
title: "プラグインの信頼とI/Oポリシー（スライス2）"
description: "rigortype/rigor docs/internal-spec/plugin-trust.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin-trust.md"
sourcePath: "docs/internal-spec/plugin-trust.md"
sourceSha: "16af72f25159da7719d376290c578f40fd4c24572af6c854180a507ef58f45a9"
sourceCommit: "386dbefb78394afe8be1bc8af033dce7b64106ba"
sourceDate: "2026-11-13T02:47:27+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス：**v0.1.0スライス（slice）2規範的**。トラストモデルとプラグインが使用することが期待されるアナライザー側のI/Oサーフェス（surface）を固定します。拘束力のある設計サーフェスは[ADR-2 §「プラグイントラストとI/Oポリシー」](../../adr/2-extension-api/)です；このドキュメントがADRと矛盾する場合、ADRが優先されます。

## なぜこれが存在するか

ADR-2はスライス2の契約（contract）を3つの点を中心に固定します：

1. プラグインはユーザー・Gemfile・`.rigor.yml`が選択した**信頼されたRuby gem**です。スライス1のローダーはプラグインgemを設定に列挙することを要求することでこのトラスト境界をすでに強制します；スライス2はプラグインが従うことが期待される**宣言的な**ポリシーを追加します。
2. 決定論性のため、解析中は**ネットワークアクセスがデフォルトで無効**です。
3. **ファイル読み込みはスコープが限定**されており、プロジェクト・プロジェクトのRBSシグネチャ・アクティブな`Gemfile.lock`・各信頼済みgemの`Gem::Specification#full_gem_path`のみが対象です。そのスコープ外の読み込みには明示的な設定とキャッシュ依存ディスクリプタが必要です。

ADR-2は**強制的な隔離より文書化**を明示的に選択しています：生の`File.read`や`Net::HTTP`で境界を迂回するプラグインはスライス2のスコープ外です。契約は、プラグインがアナライザー側の{Rigor::Plugin::IoBoundary}を使用する場合、その読み込みが検証され、ネットワーク呼び出しが拒否され、その入力が{Rigor::Cache::Descriptor}パイプラインを通じてキャッシュ無効化に使われることです。

## パブリックネームスペース（ドリフト固定済み）

以下の両クラスは[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)によって固定されています。

### `Rigor::Plugin::TrustPolicy`

実行ごとのトラストスコープを記述する凍結値オブジェクト。

| フィールド | 目的 |
| --- | --- |
| `trusted_gems` | ユーザーが承認したgemの名前のソート済み重複排除リスト。`.rigor.yml`の`plugins:`エントリーのgem名部分から導出される。 |
| `allowed_read_roots` | プラグインが{IoBoundary}を通じて読み込める、ソート済みの絶対パス。デフォルト内容：プロジェクトルート（CWD）・すべての`signature_paths`エントリー・各信頼済みgemの`Gem::Specification#full_gem_path`・ユーザーが`plugins_io.allowed_paths`に列挙した追加パス。 |
| `network_policy` | `:disabled`（デフォルト）または`:allowlist`（v0.1.2）。`Configuration`が受け入れる2つの値。 |
| `allowed_url_hosts` | `network_policy`が`:allowlist`のときにプラグインがフェッチできるホスト名の、ソート済み・重複排除・小文字化されたリスト。`:disabled`では空（かつ無視される）。 |

述語：`#allow_read?(path)`（許可されたルートのいずれかに対する絶対パス包含チェック）・`#network_allowed?`（ポリシーが`:allowlist`のときのみ`true`）・`#allow_url?(url)`（HTTPS + パース済みホストが`allowed_url_hosts`にある）・`#gem_trusted?(name)`。`#to_h`は診断とキャッシュディスクリプタ用のシリアライズ可能なHashを返します。

### `Rigor::Plugin::IoBoundary`

{Rigor::Plugin::Services#io_boundary_for}によって構築されるプラグインごとのヘルパーサビス。凍結された`TrustPolicy`と読み込みエントリーのインスタンスごとのアキュムレータを保持します。

| メソッド | 目的 |
| --- | --- |
| `#read_file(path)` | 絶対パスをポリシーに対して検証し、バイトを読み込み、`:stat`の（ADR-87 WD1）{Cache::Descriptor::FileEntry}を境界の蓄積エントリーに追加します。拒否されたパスに対しては{Rigor::Plugin::AccessDeniedError}（`reason: :read_outside_scope`）を発生させます。パスが存在しないために読み取りが失敗した場合（`Errno::ENOENT`、または親の構成要素が通常ファイルであるときの`Errno::ENOTDIR`）は、再raiseする前に**不在の行**（`FileEntry.absent(path:)`、`:exists`の比較器）を記録します（ADR-45 WD1）。 |
| `#file?(path)` / `#directory?(path)` | **存在プローブ（existence probe）**（ADR-45 WD1b / #613）。スコープ内か外かに関わらず、一切例外を発生させることなく、`File.file?` / `File.directory?`が返すものを正確に返します——そしてその結果を`:exists`の{Cache::Descriptor::FileEntry}として記録します: プローブが求めたものを見つけた場合は`FileEntry.present`、パスに何も存在しない場合は`FileEntry.absent`、そこに何かが存在するが求められたものではない場合は**何も記録しません**（ファイルが欲しかった場所にディレクトリがある場合など。これは`#read_file`が`EISDIR`に対してピン留めする境界と同じです）。ポリシーがゲートするのは回答ではなく記録です: スコープ外の読み取りが何も行を寄与しないのとまったく同様に、スコープ外のパスは何も行を寄与しません。プラグインコードはプロジェクトのパスにおいて`File.file?` / `File.directory?`よりもこれらを優先しなければなりません（MUST）: 素の`File`プローブは何も記録しないため、その不在によって形作られた結果が、ファイルが現れた後も再び提供されてしまいます。 |
| `#list_directory(path)` | **ディレクトリリスティングフィンガープリント**（ADR-45 WD1c / #629）。スコープ内か外かを問わず、決して例外を発生させず、`path`直下の絶対パスを返します（ディレクトリでない場合は`[]`）。そして`path/*`にわたる1つの{Cache::Descriptor::GlobEntry}を記録します ── リスティング全体であるため、ディレクトリに追加・削除された任意のファイル、およびその配下の任意のコンテンツ編集は、古く読み取られます。「これらN個の候補ファイルのうちどれがここに存在するか？」を問う呼び出し元のための行です: rigor-actionpackのテンプレートルックアップは`render`ごとにビュールートあたり9つの拡張子を試すため、パスごとの`#file?`行は（renders × extensions × roots）でスケールしますが、参照された`app/views/<controller>`ディレクトリごとに1つのリスティング行を置くことで、参照されたディレクトリの数に等しいウォームラン検証カウントで厳密により多くの名前をカバーします。`#file?`と同様に、ポリシーがゲートするのは回答ではなく記録（RECORDING）です。ディレクトリの再リスティングはその行を置き換えます（REPLACES）（そのディレクトリに対する最後の読み手のビューこそが、実行を形作ったビューだからです）。これはファイル行が用いる最初のエントリー優先の`\|\|=`とは異なります。 |
| `#list_directory_kinds(path)` | **種別認識リスティング**（[#1959](https://github.com/rigortype/rigor/issues/1959)）。`path`直下の各絶対パス（ドットエントリーは除外、ディレクトリでない場合は`{}`）からその`File.lstat`種別（`:file`、`:directory`、`:symlink`（辿らない）、または`:other`、およびリスティングから`lstat`の間に消失したエントリーに対する`:absent`）へのHashを返し、`path/*`にわたる1つの`:kinds` {Cache::Descriptor::GlobEntry}を記録します: エントリーが現れたり、消えたり、名前を保ったまま種別が変わったりしたときに古く読み取られ、エントリーのバイトやstatタプルが動いたときやサブディレクトリ配下の何かが変更されたときには古く読み取られ**ません**。rigor-ffiのカタログ走査が`vendor/`をスキップしシンボリックリンクされたディレクトリを辿らないように、エントリーごとに降下するかどうかを決定する走査のための行です: 同じ名前のディレクトリで置き換えられたファイルは、名前が変わらないままその走査が読み取るものを変更しますが、`#list_directory`の`:stat`行（ディレクトリを除外する）も`#glob`の`:names`行もこれを検知しません。ポリシーがゲートするのは回答ではなく記録であり、再リスティングはその行を置き換えます。 |
| `#glob(root, pattern)` | **globメンバーシップフィンガープリント**（[#1652](https://github.com/rigortype/rigor/issues/1652)）。スコープ内か外かを問わず、`root`配下の`Dir.glob` `pattern`に一致する絶対パス（ファイルとディレクトリ、`**`を含む）を返し、`root`と`pattern`にわたる1つの`:names` {Cache::Descriptor::GlobEntry}を記録します: 一致が現れたり消えたりしたとき（読み取りの後に作成されたサブディレクトリ内でも同様）、古く読み取られますが、一致のバイトやstatタプルが動いたときは古く読み取られ**ません**。そのため、`touch`、チェックアウト、またはリストアされたCIキャッシュはそれを新鮮なまま残します（#979の論理）。その答えが一致の内容に依存する呼び出し元は、読み取る各一致を`#read_file`しなければなりません（MUST）;その`:stat`行が編集を運びます。`:stat`リスティング行がディレクトリ配下の編集もカバーする`#list_directory`とは異なり、`#glob`行はそれを決してカバーしません。`pattern`内の`..`セグメント、および任意の中括弧やバックスラッシュ（`Dir.glob`で`{..,x}`や`.\./`のように`..`を綴ることができるもの）は、ポリシーが`root`単独に対してチェックされるため、{Rigor::Plugin::AccessDeniedError}（`reason: :read_outside_scope`）を発生させます。`root`はパスでありパターンの一部ではありません（[#1959](https://github.com/rigortype/rigor/issues/1959)）: `pattern`と結合される前にそのglobメタ文字はエスケープされ、行も同じ方法で再globされるため、globメタ文字を含む名前で綴られたroot（`fx[1]`、`{..,zz}`という名前のディレクトリ）は兄弟に一致することも自身の外へ歩き出ることもありません。`pattern`先頭の`/`は`root`配下として読み取られます（`/lib/*.rb`は`root/lib/*.rb`となり、結合が常にそう解釈していた通りです）。`#list_directory`も同じ方法でその`path`をリストします。ポリシーがゲートするのは回答ではなく記録であり、同じ`(root, pattern)`の再globはその行を置き換えます。 |
| `#open_url(url)` | `:disabled`の下では{Rigor::Plugin::AccessDeniedError}（`reason: :network_disabled`）を発生させます。`:allowlist`（v0.1.2）の下では、パース済みホストが`allowed_url_hosts`にあるときHTTPS経由でGETを実行し、リクエストタイムアウト（10秒）とレスポンスボディサイズ上限（10 MB）を強制します;失敗時は`reason:`が`:invalid_url_scheme`・`:host_not_allowed`・`:http_error`・`:request_timeout`・`:body_too_large`のいずれかの`AccessDeniedError`を発生させます。 |
| `#cache_descriptor` | 境界が蓄積した`FileEntry`、`GlobEntry`（`#list_directory`、`#list_directory_kinds`、`#glob`）および`ConfigEntry`（`#open_url`）行を持つ新しい凍結された{Cache::Descriptor}を返します。後続の読み込みは基底レコードテーブルを拡張します；各呼び出しはその時点での読み込み履歴を反映した新しいディスクリプタを返します。 |
| `#replay(descriptor)` | ファイルを読み込まずポリシーを参照することもなく、境界がそれらを観測したかのように`descriptor`の`files`、`configs`、`globs`行を記録します（[#1558](https://github.com/rigortype/rigor/issues/1558)）。`Plugin::Base#cache_for`は、提供されたプロデューサーエントリーの格納された依存ディスクリプタ（新鮮なヒットが検証を終えたばかりのもの）を渡してこれを呼び出し、ブロックが実行されなかったにもかかわらずプロデューサーの入力が実行結果ディスクリプタおよびその周囲で計算された任意のプロデューサーのエントリーに到達するようにします（[`plugin-cache-producers.md`](../plugin-cache-producers/) § `cache_for`を参照）。以下の順序付けに従ってマージされ、再生された行は、存在行に対するコンテンツ行を除き、既に保持されている行を置き換えることはありません。 |

パスごとの読み込みは絶対パスによって重複排除されます；内容が変更されたファイルの再読み込みはエントリーのダイジェストを上書きします。読み取りの成功は、同じパスに対する以前の不在の行を置き換えます（ファイルが現れ、そのバイトが消費された）;不在の行が以前の内容の行を置き換えることは決してありません（1回の実行で1つのパスに2つの結果が出るということは、解析の足下でファイルが動いたということであり、内容と存在の両方を検証がカバーするのは内容の行のほうだからです）。同じ順序付けがプローブ行にも適用されます: コンテンツ行は任意の存在行を置き換え、1つのパスに対する2つの存在行の間では最初に記録されたものが優先されます——それがどちらであれ、以前の決定が形作られた世界を記述しており、世界がそれに一致しなくなった瞬間に古くなるため、実行途中の変更は誤ったヒットではなく再計算のコストを伴うようになります。

`#replay`も同じ順序付けに従いますが、1つの違いがあります: 再生されたコンテンツ行は存在行を置き換えますが、境界がすでに保持しているコンテンツ行を置き換えることは決してなく、再生されたglob行も同じ`(root, pattern, mode)`スロットに対して保持されている行を決して置き換えません。ヒットの行はその直前に現在のファイルシステムに対して検証されているため、両方の行はバイト列において一致しています；保持されている行はより新しいstatタプルを運ぶため、次回のウォームランをADR-87のstat高速パス上に維持します。すべてのテーブルはパス、globスロット、またはURLキーによってキー設定されているため、ディスクリプタを2回再生しても何も追加されません。

### プラグインが読み込んでよいもの（[ADR-134](../../adr/134-read-ledger/) WD6）

プラグインがプロジェクトを読み込むのは、`Scope`、`Reflection`、ファクトストア、IO境界、および自身のプロデューサーが宣言した`watch:` globを通じる場合のみです。環境変数を含め、それ以外の読み込みはすべて不透明（opaque）になります。その読み込みを記録する行が存在しないため、どの再利用判定もプラグインがそこから返した答えを再検証しません。境界はサンドボックスではなく、エンジンはそのような読み込みを検出しません。独自のインデックスを保持するプラグインは、自身で計算したフィンガープリントではなくIO境界の行を通じてそれを再検証します。

ファイル、プローブ、またはリスティングの行（`#read_file`、`#file?` / `#directory?`、`#list_directory`、`#list_directory_kinds`、`#glob`）は、その読み込みが行われた間にエンジンが計算していた対象に帰属されます。`#open_url`行はファイル単位の帰属に到達しないため帰属されません。境界自身のテーブルおよびファイル単位の帰属（`IoBoundary.attributing`）に加えて、このような行はその読み込み時点で開いているすべてのADR-84キャプチャウィンドウにも記録されるため、エンジンのキャッシュ済み回答はその計算時のプラグイン読み込みを保持し、ヒット時にそれをサービス対象ファイルへ引き渡します（[#3200](https://github.com/rigortype/rigor/issues/3200)；[`cache.md`](../cache/) § `plugin_reads`を参照）。プラグインが自身の状態にメモ化した値はこの仕組みの外にあり、読み込みも行もなしに後続のリーダーへ到達します。

### `Rigor::Plugin::AccessDeniedError`

境界違反のパブリック例外。理由：

- `:read_outside_scope` — `read_file`がすべての許可読み込みルートの外のパスで呼び出された。
- `:network_disabled` — `network_policy == :disabled`の間に`open_url`が呼び出された。
- `:invalid_url_scheme` / `:host_not_allowed` / `:http_error` / `:request_timeout` / `:body_too_large` — `:allowlist`ポリシーの下での`open_url`失敗（v0.1.2）。

問題のある`resource`（パスまたはURL）を持ちます。

### `Rigor::Plugin::Services`（トラスト + ファクトストアの追加）

スライス2がトラストサーフェスを追加し;v0.1.1（ADR-9）が`fact_store`を追加しました：

| メソッド | 目的 |
| --- | --- |
| `#trust_policy` | 実行の{TrustPolicy}。プロジェクトの`.rigor.yml`から`Analysis::Runner`によって構築される。 |
| `#io_boundary_for(plugin_id)` | 新しいプラグインごとの{IoBoundary}を返す。貢献マージャー（スライス3）は実行ごとにプラグインごとに1つを構築し、結果のキャッシュディスクリプタを組み込みプロデューサーと同じパイプラインに通す。 |
| `#fact_store` | 実行ごとのクロスプラグイン{Rigor::Plugin::FactStore}（ADR-9 / v0.1.1）。プロデューサーは`#prepare(services)`で公開し、消費者は`#diagnostics_for_file` / `dynamic_return`ブロックで読む。 |

## `.rigor.yml`の`plugins_io`セクション

```yaml
plugins_io:
  network: disabled              # :disabled (default) or :allowlist (v0.1.2)
  allowed_url_hosts:             # required hostnames when network: allowlist
    - example.com
  allowed_paths:                 # extra read roots beyond project + sig + trusted gems
    - vendor/generated
    - db/schema.rb
```

`Configuration#plugins_io_network`は解析されたシンボルを返します；`Configuration#plugins_io_allowed_paths`はユーザーが指定した追加パスの凍結された`Array<String>`を返します（相対パスはポリシー構築時にランナーが絶対パスに展開します）。

## アナライザーの接続

`Rigor::Plugin::TrustPolicy.for_configuration`が実行ごとのポリシーの単一の導出元です。`rigor check`の`Analysis::Runner`、プールされた`Analysis::WorkerSession`、および`rigor unused`の`Analysis::Reachability::PluginRoots`はすべて、これを通じて`Plugin::Services`を構築するため、すべてのプラグインコンテナが同じスコープを強制します（#2586）：

1. `trusted_gems` ← すべての`Configuration#plugins`エントリーのgem名部分。
2. `allowed_read_roots`：
   - `Dir.pwd`（プロジェクトルート）。
   - すべての`Configuration#signature_paths`エントリー（展開済み）。
   - 各信頼済みgemについて：`Gem.loaded_specs[gem_name]&.full_gem_path`（gemがロード可能な場合、失敗はサイレント——gemはインストール済みspecのないプロジェクトローカルである可能性があります）。
   - すべての`Configuration#plugins_io_allowed_paths`エントリー（展開済み）。
3. `network_policy` ← `Configuration#plugins_io_network`（`:disabled`デフォルト、または`Configuration#plugins_io_allowed_url_hosts`付きの`:allowlist`、v0.1.2）。

ポリシーは`Plugin::Services`に渡され、そこからすべてのプラグインの`Services#io_boundary_for`呼び出しに渡されます。境界を使用しないプラグインも文書化のために`services.trust_policy`を通じてポリシーを受け取ります。

## スライス2が意図的に行わないこと

- **強制的な隔離**。ADR-2はトレードオフを明示的に受け入れています：境界を迂回するプラグインはスコープ外です；スライス2の仕事は宣言的なポリシーと文書化されたエッジを提供することです。強力な隔離（Ruby::Box、プロセス境界）は将来のオプションであり、スライス2のコミットメントではありません。
- **`realpath`によるシンボリックリンクの解決**。`File.expand_path`が唯一の正規化ステップです。敵対的なプラグインはスコープ外です。

- **境界のキャッシュディスクリプタを`Cache::Store`に接続すること**。それはスライス6の仕事でした——プラグイン側キャッシュプロデューサーは`PluginEntry`行をディスクリプタスキーマに含む`Store#fetch_or_validate(serialize:, deserialize:)`（ADR-60 WD3のレコードアンドバリデート）を使用します（[plugin-cache-producers.md](../plugin-cache-producers/)）。スライス2はディスクリプタを構築しただけです。

v0.1.2でネットワークゲートが解放されました: `network_policy`は`:allowlist`も受け付けるようになり、`IoBoundary#open_url`を通じて`allowed_url_hosts`内のホストへのHTTPS GETを、リクエストタイムアウトとレスポンスサイズ上限付きで許可します。デフォルトは`:disabled`のままです。

境界が蓄積するディスクリプタはもはや未消費ではありません：`Analysis::Runner#run_dependency_descriptor`がすべてのプラグイン境界の`#cache_descriptor`ファイルを実行の依存ディスクリプタに畳み込むため、プラグインが境界を通じて読み込んだファイルは、解析対象ファイルや`sig`ファイルと同様に実行結果のキャッシュ無効化に関与します。#1558以降、これにはプラグインが自身のキャッシュから提供されたすべてのプロデューサー値の背後にあるファイルが含まれ、それらは`cache_for`によって境界へと再生されます。
