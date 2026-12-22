---
title: "プラグインの信頼とI/Oポリシー"
description: "rigortype/rigor docs/internal-spec/plugin-trust.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin-trust.md"
sourcePath: "docs/internal-spec/plugin-trust.md"
sourceSha: "c5bd0f6e0b580a84b7dc92fc238cfb23990a4a7740a256f987a6b626c539f13b"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **規範的**。プラグインのトラストモデルとアナライザー側I/Oサーフェスを固定します。拘束力のある設計サーフェスは[ADR-2 §「プラグイントラストとI/Oポリシー」](../../adr/2-extension-api/)です;本ドキュメントがADRと矛盾する場合、ADRが優先されます。

## トラストモデル

- **信頼されたgem:**プラグインはユーザー、その`Gemfile`、または`.rigor.yml`（`plugins:`）によって選択された信頼されたRuby gemです。
- **ネットワークはデフォルトで無効:**明示的に`:allowlist`として設定されない限り、決定論性のため解析中のネットワークアクセスは`:disabled`です。
- **スコープ限定のファイル読み込み:** `Rigor::Plugin::IoBoundary`を通じた読み込みは、プロジェクトルート、`signature_paths`、アクティブな`Gemfile.lock` / 信頼済みgemの`full_gem_path`、および`plugins_io.allowed_paths`にスコープされます。
- **強制的な隔離より文書化:**生の`File.read`や`Net::HTTP`で`IoBoundary`を迂回するプラグインはスコープ外です。`IoBoundary`を使用することで読み込みが検証され、ネットワークポリシーが強制され、`Rigor::Cache::Descriptor`経由でキャッシュ無効化に供給されます。

## パブリックネームスペース（ドリフト固定済み）

[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)によって固定されています。

### `Rigor::Plugin::TrustPolicy`

実行ごとのトラストスコープを記述する凍結値オブジェクト。

| フィールド | 目的 |
| --- | --- |
| `trusted_gems` | 承認されたgem名のソート済み・重複排除リスト（すべての`.rigor.yml` `plugins:`エントリーのgem名部分から導出）。 |
| `allowed_read_roots` | プラグインが`IoBoundary`を通じて読み込めるソート済み絶対パス: プロジェクトルート（CWD）、`signature_paths`、各信頼済みgemの`Gem::Specification#full_gem_path`、および`plugins_io.allowed_paths`。 |
| `network_policy` | `:disabled`（デフォルト）または`:allowlist`。 |
| `allowed_url_hosts` | `network_policy`が`:allowlist`のときに許可されるソート済み・重複排除・小文字化ホスト名（`:disabled`では空かつ無視）。 |

**述語:** `#allow_read?(path)`（任意の許可ルート配下の絶対パス包含）、`#network_allowed?`（`:allowlist`のときのみ`true`）、`#allow_url?(url)`（HTTPS + パース済みホストが`allowed_url_hosts`内）、`#gem_trusted?(name)`、および`#to_h`（診断およびキャッシュディスクリプタ用のシリアライズ可能Hash）。

### `Rigor::Plugin::IoBoundary`

`Rigor::Plugin::Services#io_boundary_for`によって構築されるプラグインごとのヘルパーサービス。凍結された`TrustPolicy`と読み込みエントリーのインスタンスごとのアキュムレータを保持します。

| メソッド | 目的 |
| --- | --- |
| `#read_file(path)` | ポリシーに対して絶対パスを検証し、バイトを読み込み、`:stat`（ADR-87 WD1）`Cache::Descriptor::FileEntry`を記録。拒否された場合は`AccessDeniedError`（`reason: :read_outside_scope`）を送出。`Errno::ENOENT`または`Errno::ENOTDIR`（親要素が通常ファイル）時は`FileEntry.absent`（ADR-45 WD1 / `#577`）を記録して再送出。その他のエラー（`EISDIR`、権限エラー）は何も記録せず伝播。 |
| `#file?(path)` / `#directory?(path)` | 存在プローブ（ADR-45 WD1b / `#613`）。送出せずに任意のパスに対して`File.file?` / `File.directory?`をミラー。`:exists` `FileEntry`を記録: 一致時は`FileEntry.present`、何も存在しないときは`FileEntry.absent`、誤った種別のエントリーが存在する場合は**何も記録しない**。ポリシーは戻り値ではなく**記録**をゲート。素の`File.file?` / `File.directory?`より優先して使用。 |
| `#list_directory(path)` | ディレクトリリスティングフィンガープリント（ADR-45 WD1c / `#629`）。送出せずに`path`直下の絶対パスを返し（ディレクトリでなければ`[]`）、`path/*`上の1つの`GlobEntry`を記録（`path`配下のファイル追加、削除、または内容編集で陳腐化）。ポリシーは戻り値ではなく記録をゲート。再リスティングは行を置換。 |
| `#list_directory_kinds(path)` | 種別認識リスティング（`#1959`）。`path`直下の各絶対パス（ドットを除く;ディレクトリでなければ`{}`）から`File.lstat`種別（`:file`、`:directory`、辿らない`:symlink`、`:other`、または`lstat`前に消失した場合は`:absent`）へのHashを返す。`path/*`上の1つの`:kinds` `GlobEntry`を記録（エントリーの出現、消失、または種別変化で陳腐化;バイト/stat変化とサブディレクトリは無視）。ポリシーは記録をゲート;再リスティングは行を置換。 |
| `#glob(root, pattern)` | globメンバーシップフィンガープリント（`#1652`）。`root`配下のマッチする絶対パス（ファイルとディレクトリ、`**`含む）を返し、`(root, pattern)`上の1つの`:names` `GlobEntry`を記録（新規サブディレクトリを含む一致の出現/消失で陳腐化;バイト/stat変化は無視、`#979`）。ポリシーは記録をゲート;同じ`(root, pattern)`の再globは行を置換。 |
| `#open_url(url)` | `:disabled`では`AccessDeniedError`（`reason: :network_disabled`）を送出。`:allowlist`ではホストが`allowed_url_hosts`にあればHTTPS GETを実行（10秒タイムアウト、10 MBボディ上限）;失敗時は`reason:` `:invalid_url_scheme`、`:host_not_allowed`、`:http_error`、`:request_timeout`、または`:body_too_large`を伴う`AccessDeniedError`を送出。 |
| `#cache_descriptor` | その時点で蓄積された`FileEntry`、`GlobEntry`、および`ConfigEntry`行を持つ新しい凍結された`Cache::Descriptor`を返す。 |
| `#replay(descriptor)` | ファイルを読み込まずポリシーを参照することもなく`descriptor`から`files`、`configs`、`globs`行を記録（`#1558`）。キャッシュヒット時に`Plugin::Base#cache_for`が使用。 |

#### `#glob`のパス安全性

- ポリシーは`root`単独に対してチェックされるため、`pattern`内の`..`セグメント、中括弧、またはバックスラッシュは`AccessDeniedError`（`reason: :read_outside_scope`）を送出します。
- `root`はパターンではなくパスとして扱われます（`#1959`）: `root`内のglobメタ文字（例: `fx[1]`、`{..,zz}`）は`pattern`との結合前にエスケープされます。
- `pattern`内の先頭`/`は`#list_directory`に一致して`root`配下として読まれます（`/lib/*.rb` → `root/lib/*.rb`）。
- 出力が一致したファイルの内容に依存する呼び出し元は、各一致を`#read_file`しなければなりません（MUST）（その`:stat`行を記録するため）。

#### エントリー重複排除と`#replay`の優先順位

- **パスごとの読み込み:**絶対パスで重複排除されます;再読み込みはその場でダイジェストを更新します。コンテンツ行は以前の不在行または存在行を置き換えます;不在行がコンテンツ行を置き換えることはありません。1つのパスに対する2つの存在行の間では、最初に記録されたものが残ります。
- **リスティング:**再リスティング（`#list_directory`、`#list_directory_kinds`）または再glob（`#glob`）はそのスロットの前の行を置き換えます。
- **`#replay(descriptor)`:**リプレイされたコンテンツ行は存在行を置き換えますが、すでに保持されているコンテンツ行を決して置き換えません;リプレイされたglob行は同じ`(root, pattern, mode)`スロットに対して保持されている行を決して置き換えません。ディスクリプタを2回リプレイしても何もしません。

#### プラグインが読み込んでよいもの（[ADR-134](../../adr/134-read-ledger/) WD6）

- プラグインは`Scope`、`Reflection`、ファクトストア、`IoBoundary`、およびプロデューサーの宣言された`watch:` globのみを通じてプロジェクトを読み込みます。その他の読み込み（環境変数を含む）は行を記録せず、再利用検証に対してプラグインを不透明にします;プラグインが保守するインデックスは`IoBoundary`行を通じて再検証しなければなりません。
- ファイル、プローブ、およびリスティングの行（`#read_file`、`#file?`、`#directory?`、`#list_directory`、`#list_directory_kinds`、`#glob`）は、読み込み中にエンジンが計算していた対象に帰属され（`IoBoundary.attributing`）、開いているADR-84キャプチャウィンドウに記録されます（`#3200`; [`cache.md`](../cache/) § `plugin_reads`参照）。`#open_url`行はファイルごとの帰属に到達しません。プラグインインスタンス状態にメモ化された値はこの帰属をバイパスします。

### `Rigor::Plugin::AccessDeniedError`

問題のある`resource`（パスまたはURL）と`reason`を運ぶ境界違反のパブリック例外:

- `:read_outside_scope` ── `allowed_read_roots`外での`#read_file`、または安全でない`pattern`での`#glob`。
- `:network_disabled` ── `network_policy == :disabled`中の`#open_url`。
- `:invalid_url_scheme`、`:host_not_allowed`、`:http_error`、`:request_timeout`、`:body_too_large` ── `:allowlist`下での`#open_url`失敗。

### `Rigor::Plugin::Services`（トラスト + ファクトストアの追加）

| メソッド | 目的 |
| --- | --- |
| `#trust_policy` | 実行の凍結された`TrustPolicy`。 |
| `#io_boundary_for(plugin_id)` | キャッシュパイプラインに供給するディスクリプタを持つ、プラグインごとの新しい`IoBoundary`。 |
| `#fact_store` | 実行ごとのプラグイン横断`Rigor::Plugin::FactStore`（ADR-9）。 |

## `.rigor.yml`の`plugins_io`セクション

```yaml
plugins_io:
  network: disabled              # :disabled (default) or :allowlist
  allowed_url_hosts:             # required hostnames when network: allowlist
    - example.com
  allowed_paths:                 # extra read roots beyond project + sig + trusted gems
    - vendor/generated
    - db/schema.rb
```

`Configuration#plugins_io_network`はSymbolを返します;`Configuration#plugins_io_allowed_paths`は凍結された`Array<String>`（ポリシー構築時に絶対パスに展開）を返します;`Configuration#plugins_io_allowed_url_hosts`は設定されたホストを返します。

## アナライザーの接続

`Rigor::Plugin::TrustPolicy.for_configuration`が、`Analysis::Runner`、プールされた`Analysis::WorkerSession`、および`Analysis::Reachability::PluginRoots`（`#2586`）によって使用される単一の導出元です:

1. `trusted_gems` ← すべての`Configuration#plugins`エントリーのgem名部分。
2. `allowed_read_roots` ← `Dir.pwd`、展開された`Configuration#signature_paths`、ロード可能な各信頼済みgemの`Gem.loaded_specs[gem_name]&.full_gem_path`（不在/プロジェクトローカルならサイレント）、および展開された`Configuration#plugins_io_allowed_paths`。
3. `network_policy` ← `Configuration#plugins_io_allowed_url_hosts`を伴う`Configuration#plugins_io_network`。

## スコープ境界とキャッシュ統合

- **強制的な隔離や`realpath`なし:** `IoBoundary`を迂回する敵対的プラグインはスコープ外です;パス正規化は`File.expand_path`のみを使用します（`realpath`によるシンボリックリンク解決なし）。
- **実行結果キャッシュ:** `Analysis::Runner#run_dependency_descriptor`はすべてのプラグイン境界の`#cache_descriptor`ファイルを実行の依存ディスクリプタに畳み込みます。これには`cache_for`によってリプレイされた提供済みプロデューサーエントリーの背後にあるファイルも含まれます（`#1558`; [`plugin-cache-producers.md`](../plugin-cache-producers/)参照）。
