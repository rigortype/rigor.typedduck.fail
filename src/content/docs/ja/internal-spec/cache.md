---
title: "キャッシュレイヤー — `Rigor::Cache`"
description: "rigortype/rigor docs/internal-spec/cache.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/cache.md"
sourcePath: "docs/internal-spec/cache.md"
sourceSha: "3454d78a5ab5365fadff8d2924283aa5b6d49c005c01b117169e889bea047eb9"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-25T18:19:17+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。

スキーマと永続化バックエンドは以下により固定されています:

- **[`docs/design/20260505-cache-slice-taxonomy.md`](../../design/20260505-cache-slice-taxonomy/)** — スロットごとのエントリーシェイプ（shape）、合成ルール、キャッシュキー導出、粒度の指針。
- **[`docs/adr/6-cache-persistence-backend.md`](../../adr/6-cache-persistence-backend/)** — バイナリエントリーのシャードディレクトリ、ファイル形式、原子性、ロック、退避ポリシー。

## `Rigor::Cache::Descriptor`

6つの型付き配列スロットを持つ純粋でフリーズされた値オブジェクト:

```
FileEntry       :: { path: String, comparator: :digest|:stat|:mtime|:kind|:exists, value: String }
GemEntry        :: { name: String, requirement: String, locked: String? }
PluginEntry     :: { id: String, version: String, config_hash: String? }
ConfigEntry     :: { key: String, value_hash: String }
DependencyEntry :: { gem_name: String, gem_version: String, mode: :disabled|:when_missing|:full }
GlobEntry       :: { root: String, pattern: String, value: String, mode: :stat|:names|:kinds }
```

すべてのエントリーはキーワード引数で構築され、即座にフリーズされます。`FileEntry#new`は`comparator`を`FileEntry::VALID_COMPARATORS`（`%i[digest stat mtime kind exists]`）に対して、`DependencyEntry#new`は`mode`を、`GlobEntry#new`は`mode`をそれぞれ検証し、未知の値に対して`ArgumentError`を発生させます。

- **`DependencyEntry`**（[ADR-10](../../adr/10-dependency-source-inference/)）: オプトイン依存関係ソース推論のキャッシュスライス（slice）（[`dependency-source-inference.md`](../dependency-source-inference/)）をキー付けし、ロックファイル更新や`source_inference:`モード変更が影響を受けるgemのみを無効化するようにします。
- **`GlobEntry`**（[ADR-60](../../adr/60-pre-freeze-plugin-contract-consolidation/) WD3）: `GlobEntry.compute`で構築されます。`mode`はダイジェストが何をカバーするかを選択します:
  - `:stat`（デフォルト。`to_h`および正規バイト列からは省略）: ソート済みstatタプル（`"<path>\0<size>\0<mtime_ns>\0<ctime_ns>\0<inode>\n"`）に対するSHA-256。内容バイトは一切読み取りません（[ADR-87](../../adr/87-null-build-floor/) WD2）。
  - `:names`（[#979](https://github.com/rigortype/rigor/issues/979)）: ソート済みの一致パスのみをハッシュ（statなし、内容なし）。メンバーが個別の`:stat` `FileEntry`行を持つ箇所（例: シグネチャルート）で使用され、`git checkout` / `bundle install`が変更されていないツリーを無効化しないようにします。
  - `:kinds`（[#1959](https://github.com/rigortype/rigor/issues/1959)）: 一致する各パスを`GlobEntry.lstat_kind`（`:file`、`:directory`、`:symlink`、`:other`、`:absent`）でハッシュ。`IoBoundary#list_directory_kinds`が`path/*`上で使用し、内容を追跡せずにファイル／ディレクトリ／シンボリックリンクの種別入れ替えを無効化します。
- **`FileEntry`比較器（comparator）**:
  - `:stat`（ADR-87 WD1）: `value`は`"<digest> <size> <mtime_ns> <ctime_ns> <inode> <recording_instant_ns>"`をパックします。`FileDigest.stat_fresh?`はまずstatし、タプルが動いた場合またはmtimeが記録時刻より厳密に古くない場合（競合ウィンドウガード）にのみ`FileDigest.hexdigest`にフォールバックします。SHA-256ダイジェストが唯一の変更権威であり続けます（単なる`touch`は再ハッシュして新鮮のまま）。検証専用ディスクリプタでのみ許可され、キャッシュKEYディスクリプタは`:digest`を使用しなければなりません（MUST）。`cache.validation`によって制御されます（`CiDetector`経由の`auto`デフォルト → CIでは`digest`、他では`stat`。`RIGOR_STRICT_VALIDATION=1`で`digest`を強制、`RIGOR_CI_DETECT=0`でCI検出を無効化、明示的な`stat`/`digest`は`Configuration#cache_validation_strict?`経由で勝つ、[#190](https://github.com/rigortype/rigor/issues/190)）。
  - `:digest`: 決定論的な内容SHA-256。
  - `:mtime`: 更新時刻比較器。
  - `:kind`（[#1962](https://github.com/rigortype/rigor/issues/1962)）: シンボリックリンクを辿る`FileEntry.kind_of`（`"directory"`、`"file"`、`"other"`、`"absent"`）、`FileEntry.kind(path:)`で構築。高々3回のstat呼び出し、ダイジェストなし。解析ルート、`pre_eval:`エントリー、プロジェクトシグネチャルートごとに記録（[#1977](https://github.com/rigortype/rigor/issues/1977)）。
  - `:exists`（[ADR-45](../../adr/45-unchanged-project-fast-path/) WD1 [#577](https://github.com/rigortype/rigor/issues/577)、WD1b [#613](https://github.com/rigortype/rigor/issues/613)）: `FileEntry::PRESENT`（`"true"`） / `FileEntry::ABSENT`（`"false"`）、`FileEntry.present(path:)` / `FileEntry.absent(path:)`（`#absent?`）で構築。欠落ファイル上の`Plugin::IoBoundary#read_file`および存在プローブ上の`#file?` / `#directory?`によって記録されます。最弱のファイル行（インプレース書き換えは新鮮のまま）。

### コンストラクタ、合成、キー付け

- **`Descriptor.new(files: [], gems: [], plugins: [], configs: [], dependencies: [], globs: [])`**: すべてのスロットとディスクリプタ自体をdupしてフリーズします。
- **`Descriptor.compose(*descriptors) -> Descriptor`**: スロットごとのキー単位ユニオン:
  - `files`は`path`でグループ化し、より厳格な比較器を優先（`:stat > :digest > :mtime > :kind > :exists`。`:stat`と`:digest`を分けることで混合ティア入力での`Conflict`を防止）。同じ厳格さのエントリーは`value`が一致しなければならず、そうでなければ`Descriptor::Conflict`が発生します。
  - `gems`は`name`でグループ化（`requirement`、`locked`が一致必須）。
  - `plugins`は`id`でグループ化（`version`、`config_hash`が一致必須）。
  - `configs`は`key`でグループ化（`value_hash`が一致必須）。
  - `dependencies`は`gem_name`でグループ化（`gem_version`、`mode`が一致必須）。
  - `globs`は`slot_key`（`root` + `pattern` + `mode`）でグループ化（`value`が一致必須）。
  - 呼び出し元は`Descriptor::Conflict`を「このスライスを破棄し、再利用しない」として扱います。
- **`descriptor.cache_key_for(producer_id:, params: {}) -> String`**: 以下を組み込んだ正規16進SHA-256:
  1. `Descriptor::SCHEMA_VERSION`（`23`）。
  2. `producer_id`。
  3. 再帰的に正規化された`params`（ハッシュキーは文字列化してソート、シンボルは文字列化、配列は順序保持）。
  4. ディスクリプタの正規ハッシュ形式。
- **`descriptor.to_canonical_bytes -> String`**: UTF-8バイナリ正規JSON。スロットは辞書順（`configs`、`dependencies`、`files`、`gems`、`globs`、`plugins`）、エントリーはキーフィールド順でソート。
- **`Descriptor#==` / `#hash`**: 正規バイト列形式を比較。

スロット種別または比較器の追加には`Descriptor::SCHEMA_VERSION`のバンプが必要です。

## `Rigor::Cache::Store`

ファイルシステムをバックエンドとするキャッシュストア（[ADR-6](../../adr/6-cache-persistence-backend/)）。

### `Store.new(root:, read_only: false, max_bytes: nil)`

- `root`（通常`.rigor/cache`）は初回書き込み時に`schema_version.txt`とともに遅延実体化されます。
- `read_only: true`はすべての書き込みとディスク修復を抑制します。
- `max_bytes:`はLRU `#evict!`パスを有効化します（CLIデフォルト: [ADR-54](../../adr/54-cache-slimming/) WD3により256 MB、`nil`で無制限）。
- ディスクティアの可用性は`Store`の寿命につき1回解決されメモ化されます。利用不能な場合でもプロデューサーブロックは実行されますが（`fetch_or_compute`はプロセス内メモ化も行う）、ディスクI/Oは試行されません。`fetch_or_validate`と`peek_validated`はプロセス内で**決して**メモ化されません。

### エントリーポイント

- **`store.fetch_or_compute(producer_id:, params:, descriptor:, generation_cap:, serialize: nil, deserialize: nil) { ... } -> Object`**:
  - `producer_id`は`/\A[a-z][a-z0-9._-]*\z/`に一致必須。
  - `generation_cap`（`Integer`または`Store::UNBOUNDED_GENERATIONS` = `:unbounded`）は**必須**（省略時は`ArgumentError`）。
  - `serialize` / `deserialize`のデフォルトは`Marshal.dump(v).b` / `Marshal.load`で、ラウンドトリップ必須。`deserialize`内のあらゆる`StandardError`はキャッシュミスとして扱われます。
  - ミス時にのみyieldします。
- **`store.fetch_or_validate(producer_id:, key_descriptor:, generation_cap:, params: {}, serialize: nil, deserialize: nil, on_hit: nil) { ... } -> Object`**（[ADR-45](../../adr/45-unchanged-project-fast-path/)）:
  - `key_descriptor`（事前の安定入力）でキー付けし、値とともに`dependency_descriptor`を保存します。ブロックは`[value, dependency_descriptor]`を返さなければなりません（MUST）。
  - ヒット時、`Descriptor#fresh?`経由で`dependency_descriptor`を検証します（`gems`、`plugins`、`configs`、`dependencies`が空でない場合は`false`を返します）。
  - 書き込み時の`SystemCallError` / `IOError`は握りつぶされます（値を返し、次回実行で再計算）。プロデューサー契約（contract）違反（Marshal不能な値、カスタム`serialize:`からの非`String`）は例外を送出して実行を中断します。
  - `on_hit:`（指定時）はリターン前のフレッシュヒット時に保存された`dependency_descriptor`付きで呼び出されます。`Plugin::Base#cache_for`は`IoBoundary`に行をリプレイするためにこれを使用します（[#1558](https://github.com/rigortype/rigor/issues/1558)）。
- **`store.peek_validated(producer_id:, key_descriptor:, params: {}, deserialize: nil) -> Object?`**（[ADR-87](../../adr/87-null-build-floor/) WD4）:
  - `fetch_or_validate`の読み取り専用版。フレッシュヒット時はキャッシュ値、ミス／古い／利用不能ディスク時は`nil`を返します。ヒットを記録し（`--cache-stats`用）、ミスは決して記録しません。
  - `Analysis::RunCacheProbe`がエンジンなしで診断を提供するために使用します。キャッシュ同一性の外に置かれた診断は、プローブによってエンジンなしで再現されるか、プローブを辞退させなければなりません（[#428](https://github.com/rigortype/rigor/issues/428)）。`--cache-stats`や`--no-cache`では適格になりません。`Runner#stats_for_run`はキャッシュ提供時に`nil`を返します。
- **`store.store_validated` / `store.peek_unvalidated` / `store.discard`**:
  - `store_validated(producer_id:, key_descriptor:, generation_cap:, value:, dependencies:)`: `fetch_or_validate`の無条件書き込み側。
  - `peek_unvalidated(producer_id:, key_descriptor:)`: `dependency_descriptor`を検証せずに値を読み取ります。ヒットもミスも記録しません。
  - `discard(producer_id:, key_descriptor:)`: 1エントリーを削除します（`read_only`時はno-op）。

### 計算値のキー付け不変条件

すべての計算値キャッシュスロット（`analysis.run-diagnostics`、`analysis.incremental-run-diagnostics`、`analysis.run-effects`、`protection.mutation-file-result`、`plugin.source_rbs_synthesizer`、すべての`plugin.<id>.<producer>`、5つすべての`rbs.*`プロデューサー、および`IncrementalSnapshot`）は以下でキー付けされなければなりません（MUST）:

1. **エンジンの同一性**（`Cache::EngineSource`、[#285](https://github.com/rigortype/rigor/issues/285)、[#1009](https://github.com/rigortype/rigor/issues/1009)、[#1014](https://github.com/rigortype/rigor/issues/1014)）:
   - **バージョンピン留め**（`.git`なしの`<gem_home>/gems/rigortype-<VERSION>`）: `EngineSource.identity`は`nil`を返し、`engine-source` `ConfigEntry`は追加されません。
   - **可変**（チェックアウト、`github:`、`path:`）: `EngineSource.key_config_entries`は`lib/`と`plugins/`配下の`.rb`、`data/builtins/`と`data/effects/`配下の`.yml`、`data/`と`plugins/*/sig/`配下の`.rbs`のルート相対パスと内容に対するSHA-256を持つ`engine-source` `ConfigEntry`を出力します。
   - 呼び出し元は`EngineSource.process_identity`を読み取ります（プロセスにつき1回メモ化）。
   - 読み取り不能な場合、`EngineSource::Unavailable`が発生します。呼び出し元はバージョンのみのキーにフォールバックするのではなく、その実行のキャッシングを無効化しなければなりません（MUST）（`rbs.*`には`nil`ディスクリプタ、`IncrementalSnapshot`には`nil`フィンガープリント、`Protection::MutationCache`にはプリロードプローブ）。
   - `RbsDescriptor.build`は`engine-source`を運び、`RbsDescriptor.config_entries`はそれを省略します（`RunCacheKey`が1回追加するように）。
2. **パーサの同一性**（[#4123](https://github.com/rigortype/rigor/issues/4123)）:
   - `PluginKeyEntries.config_entries`はバージョンピン留めされたツリー上でも、`plugin.source_rbs_synthesizer`とプラグインプロデューサー用に`project-parse` `ConfigEntry`（`Source::ProjectParse.cache_identity` = `<Prism::VERSION>:<target_ruby>`のSHA-256）を追加します。`rigor unused`スキャンキャッシュはそのヘッダーに両方を名指しします。
3. **プロジェクト依存関係ロックファイルとオプトインgem**（[#564](https://github.com/rigortype/rigor/issues/564)、[#1814](https://github.com/rigortype/rigor/issues/1814)）:
   - `Analysis::RunCacheKey.descriptor`は`bundler.lockfile`と`rbs_collection.lockfile`設定スロット（内容SHA-256または不在センチネル。`Environment::LockfileResolver.resolve_lockfile_path`と`Environment::RbsCollectionDiscovery.resolve_lockfile_path`で解決）を追加します。
   - `DependencySourceInference::GemResolver.dependency_entries`経由で解決される非disabledの`dependencies.source_inference` gemが`dependencies:`に追加されます。
   - 残余: ロックファイル変更なしにバンドルルート配下にインストール／削除されたgemは、削除時は（`sig/*.rbs`行経由で）無効化されますが、出現時は無効化されません。

### 読み取り障害耐性

以下の場合、読み取りはサイレントにキャッシュミスを返します（次の書き込みで上書き）:
- エントリーファイルの欠落（チェックとオープンの間の`Errno::ENOENT`を含む。他の`SystemCallError`は引き続き例外送出）。
- 最小エンベロープ（ヘッダー + トレーラー）より短いエントリー。
- マジック／フォーマットバージョンヘッダーの不一致、末尾SHA-256の不一致、または不正なvarint長。
- `Marshal.load`またはカスタム`deserialize`が`StandardError`を送出。

末尾のSHA-256は部分書き込み／FS破損に対する保護であり、信頼できない入力に対するものではありません（[ADR-2](../../adr/2-extension-api/)）。

### スキーマバージョンマーカー

`<root>/schema_version.txt`は`Store.schema_marker_value` = `"<PAYLOAD_ABI_VERSION>.<Descriptor::SCHEMA_VERSION>.<Store::FORMAT_VERSION>"`（`PAYLOAD_ABI_VERSION` = `Rigor::VERSION`）を保持します。`Store`インスタンスごとに1回チェックされます:

- **書き込み可能ストア**: 欠落または空 → 現在のマーカーを書き込み、エントリーを保持、ディスク利用可能。一致 → ディスク利用可能。不一致 → すべての子を`FileUtils.rm_rf`し、マーカーを再書き込み、ディスク利用可能。FSエラー → `Store`の寿命中ディスク利用不能。
- **読み取り専用ストア**: 書き込みや削除は決して行わず、マーカーが存在し完全一致する場合にのみディスク利用可能。

### ディスク上レイアウト、原子性、ファイル形式

```
<root>/
  schema_version.txt
  <producer-id>/
    <ab>/
      <ab1234567890…>.entry   # 2文字シャード + 62文字SHA-256 16進サフィックス
```

- **書き込み原子性**: (1) `mkdir -p`、（2）宛先（`O_CREAT|O_RDWR`）上で`flock(LOCK_EX)`、（3）兄弟`<entry>.tmp.<pid>.<rand-hex>`へ書き込み、（4）一時ファイルを`fsync`、（5）宛先へ上書き`rename`、（6）ベストエフォートでディレクトリ`fsync`、（7）fdクローズ。失敗した書き込みは`ensure`で一時ファイルをunlinkします。リーダーはロックしません。`schema_version.txt`はロックなしでステップ3–5を使用します。
- **バイナリエントリー形式**（`Store::FORMAT_VERSION = 5`）:
  ```
  "RIGOR\x00\x05"       7バイト — マジック + セパレータ + フォーマットバージョン
  varint               ディスクリプタペイロードのバイト長
  descriptor payload   正規JSON Descriptor（UTF-8、バイナリエンコード）
  varint               値ペイロードのバイト長
  value payload        zlib圧縮されたシリアライズ済みバイト列（Zlib::BEST_SPEED）
  sha256               32バイト — 先行する全バイト列に対する整合性ハッシュ
  ```

### コンパクション（`#evict!`）

読み取り専用ストアではno-op。それ以外は順に3つのパスを実行します（FSエラーは握りつぶし、すべてのunlinkの後に空のシャードディレクトリ上でベストエフォートの`Dir.rmdir`を実行）:

1. **古い一時ファイルのクリーンアップ**（常に実行）: 1時間より古い`*.tmp.*`兄弟ファイルをunlink。
2. **プロデューサー宣言世代上限**（常に実行）: 確認されたプロデューサーIDごとにmtime順で最新の`generation_cap`個のエントリーを保持（`RbsCacheProducer`: `2`、`Analysis::RunCacheKey::GENERATION_CAP`: `16`、`EFFECTS_GENERATION_CAP`: `16`、`Plugin::Base.producer`: デフォルト`:unbounded`、`plugin.source_rbs_synthesizer`: `:unbounded`）。未確認のプロデューサーIDは手付かずのまま。
3. **サイズベースLRU**（`max_bytes:`設定時のみ実行）: 残りの`.entry`ファイルをmtime昇順にソートし、合計サイズが`<= max_bytes`になるまで最も古いものからunlink。

## `Rigor::Cache::IncrementalSnapshot`（ADR-46）

`rigor check --incremental`を支えるプロジェクトごとの永続ブロブ（`Marshal`、`Store::DEFLATE_LEVEL`でzlib圧縮）。障害耐性あり: 欠落、読み取り不能、スキーマ不一致、フィンガープリント不一致、または破損したスナップショットは`nil`としてロードされ、フル実行を強制します。`Cache::Store`による刈り込み対象外（`--clear-cache`まで存続）。

### 2段階ゲート

1. **グローバルフィンガープリント**（`IncrementalSnapshot.fingerprint(configuration:, roots:, explain:)`）: 以下に対するSHA-256:
   - エンジンバージョン + `SCHEMA`、`prism:`（`Prism::VERSION`、[#3562](https://github.com/rigortype/rigor/issues/3562)）、`configuration.to_h`（`effects:`と`test_paths:`を省略）。
   - 解析`roots`（展開されたファイルではない）。
   - 解決済みロックファイル（`Analysis::RunCacheKey.resolved_lockfile_paths`、[#1532](https://github.com/rigortype/rigor/issues/1532)）および解決済みの非disabledな`dependencies.source_inference` gem（[#1814](https://github.com/rigortype/rigor/issues/1814)）。
   - プロジェクト`.rbs`内容（`signature_paths`または`<root>/sig`）、選択された`core_root:` `.rbs`内容（`core:`部分、[#2517](https://github.com/rigortype/rigor/issues/2517)）、インストール済み`rbs collection` gemディレクトリと`.rbs`内容（`RbsDescriptor.signature_file_digest`経由の`collection-sig:`、[#3468](https://github.com/rigortype/rigor/issues/3468)）。
   - `pre_eval:`ファイル内容（不在ファイルは不在としてダイジェスト）。
   - 実行モード部分（`--explain`下の`explain:true`、[#1533](https://github.com/rigortype/rigor/issues/1533)、ADR-116シャドウハーネス）。
   - モード分離（[#1867](https://github.com/rigortype/rigor/issues/1867)）: 通常実行は`<cache>/incremental/snapshot.bin`に永続化し、モード付き実行は`snapshot-<mode digest>.bin`（`IncrementalSnapshot.file_name`）に永続化。
   - **その他のコンシューマー**:
     - LSP（`LanguageServer::ProjectContext#project_diagnostics`、[#1613](https://github.com/rigortype/rigor/issues/1613)）は保存ラウンドごとにフィンガープリント + `Effects::Identity.digest`を再計算し、不一致または`nil`時に再ベースライン（baseline）。
     - `Protection::MutationCache#load_snapshot`は通常の`snapshot.bin`を読み取り。
     - `rigor type-of`（[#512](https://github.com/rigortype/rigor/issues/512)、[#2282](https://github.com/rigortype/rigor/issues/2282)）は`snapshot.bin`を読み取り専用でロードし、ダイジェストチェック経由で`seed_bundles`をフォールドし、すべての設定済みファイルとバッファがスナップショットダイジェストに一致する場合にのみ`param_table`から`param_inferred_types`をシード。
     - 外部依存関係ファイルを読み取るプラグインは`incremental_state_fingerprint`（スナップショット）と`IoBoundary`（実行結果スロット、[#1652](https://github.com/rigortype/rigor/issues/1652)）を使用しなければなりません。
2. **ファイルごとのダイジェスト**: 変更集合`ΔF`を計算し、`ΔF ∪ dependents[ΔF]`に加えて古い`plugin_reads`を持つファイルを再解析し、残りを`Payload#cache`から提供します。

### 出力順序と検証

- キャッシュされた実行は、同じオプションでのフル実行と厳密に同じ順序で診断を出力しなければなりません（MUST）（[#1524](https://github.com/rigortype/rigor/issues/1524)、[#1541](https://github.com/rigortype/rigor/issues/1541)）。`IncrementalSession`は絞り込まれた`Runner`に`served_per_file_diagnostics:`を渡し、それが解析後ストリームの前に提供された行を解析順序へ挿入します。
- 2つの既知の順序の逸脱: （1）別のプロジェクトファイルに位置付けられたプラグイン行は名指しされたパス配下にキー付け・挿入される、（2）絞り込み展開前に削除された提供パスは他のすべてのファイルの後ろに追加される。
- `--verify-incremental`（[#1542](https://github.com/rigortype/rigor/issues/1542)）は全行をマルチセットとして比較し、次に厳密な順序を比較します。`--verify-incremental-edits=N`（[#1967](https://github.com/rigortype/rigor/issues/1967)、[#2277](https://github.com/rigortype/rigor/issues/2277)）はエディタバッファを使用して`IncrementalSession#replay_edit`経由で`Analysis::EditReplay.edits`（空、宣言スケルトン、および最大`EditReplay::MAX_DROPS = 2`の単一文ドロップ）をリプレイします。

### エディタモード（`--tmp-file` / `--instead-of`）

- `Analysis::BufferBinding`は論理パスを解析対象集合内の一致する実パスへ綴り直します（[#960](https://github.com/rigortype/rigor/issues/960)）。
- 変更検出はディスク上のstatタプルではなく、スナップショットの記録済みダイジェストに対するバッファの内容ダイジェストを使用します。
- バッファを伴うセッションはスナップショットを書き戻してはならず（MUST NOT）、再利用可能なスナップショットが存在しない場合は辞退します。

### `Payload`（`SCHEMA = 60`）

```
Payload :: Data[
  cache, sources, digests, analyzed,          # per-file diagnostics, read-sets, content digests, analyzed set
  symbol_sources, ancestry_sources,           # ADR-46 method-symbol and class-ancestry dependency edges
  symbol_fingerprints,                        # path -> { "Class#method" => sha256 } under parse context (#3537)
  missing, class_decls, constant_decls,        # name-keyed edges + per-file declared-class / constant-publication census
  seed_bundles,                               # ADR-85 per-file pre-pass contribution (plain data + def-node handles)
  plugin_fact_digest,                         # ADR-88 plugin-fact surface fingerprint
  return_summaries,                           # ADR-89 observed-key return summaries
  param_table,                                # ADR-67 WD6c inferred-param seed table
  effect_collections, effects_identity,       # ADR-103 effects sidecar + identity
  run_level_rows,                             # two replayed run-level inputs
  effect_plugin_digest,                       # #1898 plugin effect-fact digest
  plugin_reads,                               # #1553 path -> plugin Boundary reads
  discovery_digests,                          # #1583 discovered-not-analysed path -> packed stat digest
  plugin_disclosures,                         # #2020 path -> run-scoped plugin rows
  synthetic_surface_digest,                   # #2286 ADR-16 synthetic-method index digest
  pre_eval_publication,                       # #3535 qualified constant name -> exact type key
  header_anchors                              # #3538 nesting name -> fold-settled name
]
```

古い`SCHEMA`ブロブは`nil`としてロードされます（マイグレーションなしのクリーンなコールド再構築）。

#### 名前キー付き`missing`エッジ

| キー | 記録元 | プロデューサー / 差分ソース |
| --- | --- | --- |
| `class:<last segment>` | クラス参照（ヒットとミス、[#639](https://github.com/rigortype/rigor/issues/639)）および`rigor:v1:`候補ルックアップ（[#3795](https://github.com/rigortype/rigor/issues/3795)） | 変更・削除ファイル間の`class_decls`の対称差 |
| `defines:<method name>` | `BlockCallTiming.project_defines_anywhere?`（[#1459](https://github.com/rigortype/rigor/issues/1459)）、`ErrorInfo.rescue_entry`（`$@` / `backtrace`、[#1967](https://github.com/rigortype/rigor/issues/1967)）、`RubyDeprecations#project_defines?`（[#2133](https://github.com/rigortype/rigor/issues/2133)）、ヒット時の`Scope#discovered_method?`（[#2121](https://github.com/rigortype/rigor/issues/2121)） | `Incremental.changed_defined_names`（`methods`、`def_nodes`、`singleton_def_nodes`、`deferred_ranges`上の`ScopeIndexer.defined_method_names`、[#2184](https://github.com/rigortype/rigor/issues/2184)） |
| `visibility:<class>#<name>`、`visibility:<entry>#*`、`visibility:*#<name>` | `Scope#discovered_method_visibility`、`DefinerResolution`の係争スロットおよび`module_function_row?`、`VisibilityMismatch.private_singleton_candidate?`（[#2134](https://github.com/rigortype/rigor/issues/2134)、[#2161](https://github.com/rigortype/rigor/issues/2161)） | `Incremental.changed_visibility_slots`（`method_visibilities`、`contested_discovered_method_visibilities`、非`:instance`の`deferred_ranges`上の`ScopeIndexer.visibility_entries`） |
| `global_census:<entry>` | `SpecialGlobalWrite`（`alias:<g>`、`defines:<m>`、`defines_any`、`refines:write`、`refines_any`、`main_mixin`、[#2158](https://github.com/rigortype/rigor/issues/2158)） | `IncrementalSession#global_census_affected`（`Incremental.changed_global_census_keys`）+ `global_write_reporters` |
| `mark:<last segment>`、`mark:*` | `Scope#parameter_envelopes_of`（[#1833](https://github.com/rigortype/rigor/issues/1833)）、`Inference::SelfCallIvarWrites`（[#2137](https://github.com/rigortype/rigor/issues/2137)） | `IncrementalSession#mark_affected`（`Incremental.changed_class_marks`） |
| `refinement:<method>`、`refinement:*` | `SelfCallIvarWrites#refined?`およびすべてのリファインメントテーブルコンシューマー（[#2163](https://github.com/rigortype/rigor/issues/2163)） | `IncrementalSession#refinement_affected` |
| `mixin:<qualified name>` | 外部チェーンエントリー上の`settle`判定（[#1661](https://github.com/rigortype/rigor/issues/1661)、[#3005](https://github.com/rigortype/rigor/issues/3005)） | `IncrementalSession#mark_affected`（`unpositioned_mixins`と`<dynamic>` `ENVELOPE_DYNAMIC_MARK`上の`Incremental.changed_unpositioned_owners`） |

### Defフィンガープリントのパースコンテキスト（[#3537](https://github.com/rigortype/rigor/issues/3537)）

`Inference::ScopeIndexer::ParseContext.of(parse_result)`はPrismのパース結果からファイルごとに1つのダイジェスト（シードバンドル内の`parse_contexts`）を計算します:
- `ParseResult#encoding`。
- BOMで始まる場合は2行目末尾までのソースバイト列。
- 尊重される最後のマジックコメント（任意の場所の`frozen_string_literal`、`shareable_constant_value`、`rbs_inline`、1–2行目の`encoding`/`coding`）の末尾までのプレフィックスバイト列。`warn_indent`は除外されます。

`ParseContext.def_fingerprint(node, context)`とファイルの宣言シグネチャの双方がこのコンテキストを畳み込みます。

### `discovery_digests`（[#1583](https://github.com/rigortype/rigor/issues/1583)、[#2021](https://github.com/rigortype/rigor/issues/2021)）

- パス引数上の実行は、設定された`paths:`（加えて外部解析済みファイル用の`Analysis::RequireRelativeClosure`経由のリテラル`require_relative`閉包。その辿られた寄与はADR-119 WD3により`possible`としてマークされ、設定済みスロットを上書きせず最後にフォールド）へと探索を広げます。
- `discovery_digests`は探索済み未解析ファイル用のパック済みADR-87 statダイジェスト（`Runner#discovery_only_file_set`）を格納します。編集、追加、削除があるとセッションを再ベースラインします（エディタモードオプションBでは辞退）。設定された`paths:`上で実行時は空。

### `plugin_disclosures`（[#2020](https://github.com/rigortype/rigor/issues/2020)）

- **記録**: `Analysis::RunDisclosureCredit`は`Analysis::RunDisclosureLedger#to_h`内で`#disclose_once` / `#emit_once`呼び出しを各解析済みファイルに帰属させます（`#prepare`読み取りを含む`files`と`reads`）。空のバッチは省略されます。
- **リプレイ**: 再チェックと`--verify-incremental`パーティションはキャッシュされたファイルのレコードを`[plugin_id, key]`で重複排除してリプレイします（現在の実行が勝ちます）。
- **鮮度切れ**: いずれかの`[plugin_id, key]`の`reads`が古くなると、1つのライブ登録ファイルがリプレイ保留で閉包に参加し、そのキーをドロップした場合は他のすべてのライブ保持者が再実行されます。
- **境界**: 外部プラグイン読み取りと登録ファイル自身のテキストの双方に依存するキーは、すべての保持者が再実行されるまで不健全です。境界外の状態（`@seen`、直接の`File.read`）は契約誤用です（ADR-2）。forkワーカーは`plugin_reads`とともにレコードをマーシャリングして戻します。

### `plugin_reads`（[#1553](https://github.com/rigortype/rigor/issues/1553)）

- 各解析済みファイルを`Plugin::IoBoundary.attributing`が収集した`FileEntry` / `GlobEntry`行にマップします（シンボリックリンクを解決しない絶対パス。内容行はシンボリックリンク経由でstat）。
- **閉包とリフレッシュ**: 古い行は読み取りファイル単独を閉包に引き込み、更新されたスナップショットが保存されるよう`Recheck#no_change?`をfalseにマークします。
- **プール**: プロセスにつき1回のプラグイン読み取りはワーカーごとの最初のトリガーファイルに帰属されます（保守的な過剰包含）。
- **エンジン再利用**（[ADR-134](../../adr/134-read-ledger/) WD6/I9、[#3200](https://github.com/rigortype/rigor/issues/3200)）: 境界行（`#open_url`を除く）は開いたADR-84ウィンドウ内で捕捉され、キャリングキャッシュによって提供されたファイルの帰属シンクおよび囲むウィンドウへリプレイされます。`#prepare`読み取りはファイルに帰属されません。

### `plugin_fact_digest` — プラグインファクトの健全性（[ADR-88](../../adr/88-incremental-plugin-fact-soundness/)）

`DependencyRecorder`から不可視なプラグインファクト（fact）サーフェス（surface）をフィンガープリントします: (a) ADR-9ファクトストア公開、（b）ADR-60プロデューサー値、（c）`Plugin::Base#incremental_state_fingerprint`。ダイジェストの変更はスナップショットをドロップします。（a）/(b)/（c）なしで型を寄与するプラグインは不透明として名指しされ、スナップショット再利用を無効化します。

値は`Cache::ValueDigest`（[#1574](https://github.com/rigortype/rigor/issues/1574)）でダイジェストされます。これは値等値性の純粋関数です（クラス、Hash/Set挿入順、Hashデフォルト、非ASCII Stringエンコーディング、Data/Structメンバー、例外メッセージ／バックトレース／原因、ivarを保持し、オブジェクト同一性とフリーズ状態を無視し、外部状態、デフォルトproc、無名クラス、256レベル超のネストを不透明として拒否）。

### `synthetic_surface_digest`（[#2286](https://github.com/rigortype/rigor/pull/2286)）

`SyntheticMethodIndex#surface_digest`（戻り値型、ティアB `origin_module`、プラグインID、合成クラス名を持つ先着優先の`(kind, class, method)`行。呼び出しサイトのパス／行は省略。空時は`nil`）を格納します。プリパス後に比較され、いずれかのファイルが提供されたときの不一致は再ベースラインします（コールドとして報告）。

### `pre_eval_publication`（[#3535](https://github.com/rigortype/rigor/issues/3535)）

各`pre_eval:`公開済み修飾定数名を、その公開型の`Cache::ValueDigest.exact_digest`にマップします（キー付け不能なら`nil`、なければ`{}`。[ADR-134](../../adr/134-read-ledger/)スライスF2）。プリパス後に比較され、移動／欠落／`nil`キーは`missing`が`constant:<last segment>`（[#644](https://github.com/rigortype/rigor/issues/644)）を保持するすべての提供ファイルを閉包に引き込み、収束するまで絞り込みパスを再実行します。`nil`ペイロードまたは未型付けランナーは、ファイルが提供された場合に再ベースラインします。

### `header_anchors`（[#3538](https://github.com/rigortype/rigor/issues/3538)）

クロスファイルフォールドによって再アンカーされたコンパクトヘッダーの`{nesting name => fold-settled name}`を格納します（なければ`{}`。[ADR-134](../../adr/134-read-ledger/)スライスF4）。ディスカバリ後に比較され、ファイルが提供されたときの不一致（または`nil`ペイロード）は復元されたシードバンドル上で完全な再ベースラインをトリガーします。

### ワールドの部品と読み取り監査（[ADR-134](../../adr/134-read-ledger/)スライスS2）

- `Rigor::Scope::DiscoveryIndex::WorldRegistry::PARTS`はすべてのワールド部品とそのバリデータ（`fold`、`carried`、`identity`、`external`、`file_derived`、`file_local`、`run_state`）、比較可能（デフォルト`:exact`）、および`by:`ビルダー／バリデータを宣言します。`WorldRegistry.findings`は空でなければなりません。
- `Rigor::ReadAudit`（`RIGOR_READ_AUDIT=1`、`ReadAudit.enable!`、または`ReadAudit.audit { }`でない限りオフ。逐次）: `DiscoveryIndex`リーダーを`Scope::DiscoveryView`（`DiscoveryView::ROW_RULES`、`WorldRegistry::RAW_HANDOFFS`はビューをバイパスしてテーブル全体の読み取りをログ出力）でラップし、`DependencyRecorder.record_for`ウィンドウごとに`(member, key[, inner])`行を記録します。`DiscoveryIndex#with`はビューを剥がします。
- `ReadAudit::Report`と`ReadAudit::Contributors`（`tool/read_audit_census.rb`）はすべてのキー付き行がADR-46エッジに対してパスまたは名前でカバーされていることを検証します。

### キャリングキャッシュ（[ADR-134](../../adr/134-read-ledger/) WD5、[#1654](https://github.com/rigortype/rigor/issues/1654)）

- **不変条件I6**: メモヒットはコンシューマーのアキュムレータおよびすべての開いた捕捉ウィンドウに、ミスがファイリングしたものを保持させます。
- ミスが依存関係読み取りをファイリングするエンジンメモは`Rigor::Analysis::CarryingCache`（`fetch`、`hit?`/`keep`、`forget`、`CarryingCache::READ_SETS`内の読み取り集合）または`DependencyRecorder.carry` / `DependencyRecorder.serve` / `DependencyRecorder.replay`を使用しなければなりません（MUST）。
- `!DependencyRecorder.active?`のときに格納されたエントリーは記録中の呼び出し元の下でミスします。`pre_eval:`は別の実行世代を使用します。
- 循環カット: void末尾ウォークカットは忘れられ（`CarryingCache.forget`）、`Dynamic[top]`再帰循環エントリーは最外フレームのウィンドウが閉じるまで保持されます。
- **キャリングキャッシュ**: 戻り値メモ（ADR-84 WD2）、クラスグラフ定義者メモ（`class graph user def`、`class graph typing def`、`class graph singleton def`、`class graph self pure`）、`project method defines`、`ancestry non-escaping`、`overridable method gate`、`user class fallback defines name`、`RbsDispatch`祖先メモ（`core stdlib ancestor dispatch`、`mixin ancestor dispatch`）、void末尾サマリー（`void tail origin`、`void tail walk`）。手動キャリーメモ: `singleton hook verdict`、`resolution chain relevance`（キャリングキャッシュでもある）、`recorded ancestor constant scopes`、`instance def owners`、`subclassing opacity`。チェーンエッジは`DependencyRecorder.file_chain_once`経由でファイリングされます。
- **メモ監査（`RIGOR_MEMO_AUDIT`）**: `MemoAudit.check`は読み取りを保留してヒットを再計算し、読み取り欠落時に`MemoAudit::CarryMismatch`を記録します。例外: `class-mixed view`（[#3831](https://github.com/rigortype/rigor/issues/3831)）。

### `return_summaries` — セマンティック伝播ゲート（[ADR-89](../../adr/89-semantic-propagation-gates/)）

1. **宣言シェイプ**: defごとのシグネチャシェイプ + スーパークラス／include／レイアウト + `parameter_envelopes`（[#992](https://github.com/rigortype/rigor/issues/992)）から値使用バケットを除いたもの（[#3762](https://github.com/rigortype/rigor/issues/3762)）。宣言安定ファイルは祖先／ファイルレベルの依存者をドロップします。
2. **観測キー戻り値サマリー**: defごとの`(receiver, args) → return`（splat呼び出しは`(receiver, args, true)`としてキー付け、[#1237](https://github.com/rigortype/rigor/issues/1237)）、ADR-56内容変更エフェクト集合、および`guard_constants`（プロジェクトで最後のセグメントが書かれているtruthinessホップ走査が訪問した定数綴り。先頭`::`を保持、[#3186](https://github.com/rigortype/rigor/issues/3186)、[#3437](https://github.com/rigortype/rigor/issues/3437)）。
   - 戻り値型は`Cache::ValueDigest.exact_digest`経由で比較されます（[#3536](https://github.com/rigortype/rigor/issues/3536)、[ADR-134](../../adr/134-read-ledger/) WD8。`nil`は何とも等しくありません）。キャリア（carrier）クラスは`marshal_dump`や`_dump`を定義してはなりません（MUST NOT）。
   - 通過した各ペアについて、再チェックはスキップされたシンボル依存者にプローブの依存関係エッジ（[#3180](https://github.com/rigortype/rigor/issues/3180)、[#3199](https://github.com/rigortype/rigor/issues/3199)）、観測済み呼び出し先キー、および`IoBoundary`プラグイン読み取り（[#3187](https://github.com/rigortype/rigor/issues/3187)）をクレジットしなければなりません（MUST）。
   - プローブまたはシンボル依存者が`disclose_once` / `emit_once`行を保持するペアは通過してはなりません（MUST NOT）（[#3187](https://github.com/rigortype/rigor/issues/3187)）。
   - キーが`RETURN_SUMMARY_KEYS_PER_DEF`（`8`、[#3116](https://github.com/rigortype/rigor/issues/3116)）または`RETURN_SUMMARY_TOTAL_CAP`を超えたとき、ADR-84メモ呼び出しが拒否されたとき、またはプールモードではサマリーはドロップされます（保守的な完全依存者再解析）。
3. **ソースRBSゲート**（[#1536](https://github.com/rigortype/rigor/issues/1536)）: シードバンドルは`source_rbs_digest`（`Environment::SourceRbsSynthesis.digest`、WD6/WD12通知を省略）を運びます。`Analysis::SourceRbsGate`は前後SHA-256が内容ダイジェストに一致するときにのみバンドルをスタンプし、合成RBSの移動／追加／削除はプロジェクト全体の再解析を強制します。`#prepare`後のレジストリに対してシンセサイザー集合を照合し、不一致時はゲートを非信頼化します（`nil`ダイジェスト）。

### `effect_collections` / `effects_identity` / `effect_plugin_digest`（[ADR-103](../../adr/103-effect-labels/) WD13、[#1898](https://github.com/rigortype/rigor/issues/1898)）

- `effect_collections`は各解析済みパスをその直接の`Rigor::Effects::FileCollection`にマップします。
- `effects_identity`（`Rigor::Effects::Identity.digest`）は`configuration.to_h`から独立して収集をゲートし、不一致時は収集のみをドロップしてベースラインを強制します。
- `effect_plugin_digest`（`PluginFacts#digest`）は実行後にチェックされ、収集が提供されたときの不一致は再ベースラインを強制します。[`effect-summaries.md` § キャッシング](../effect-summaries/#キャッシング)を参照してください。

### スナップショットが運ぶ実行レベル行

`Runner::RunLevelFacts` `replay`宣言（[ADR-116](../../adr/116-hot-file-restructuring/) WD3）— 絞り込み実行は2つの入力のみをリプレイします（このリストの変更には`SCHEMA`のバンプが必要）:

1. **`definition_build_failures`**（`rbs.coverage.definition-build-failed`、[#696](https://github.com/rigortype/rigor/issues/696)）: フリーズされた`unresolved_type_name_detail`（[#997](https://github.com/rigortype/rigor/issues/997)）、mixin数、および位置を除いたRBS自身のメッセージ（[#4147](https://github.com/rigortype/rigor/issues/4147)）を含む7要素タプル。閉包内の`virtual:`バッファまたは削除ファイルを名指すエントリーは`PoolCoordinator#redemand_stale_failures` / `RbsLoader#redemand_definition`経由で再要求されます（[#1929](https://github.com/rigortype/rigor/issues/1929)）。
2. **`hkt_scan_failure`**（`rbs.coverage.hkt-scan-failed`、[#784](https://github.com/rigortype/rigor/issues/784)、[#794](https://github.com/rigortype/rigor/issues/794)）。

その他のすべての実行レベル行（`synthesized-namespace`、`quarantined-signature`、`environment-build-failed`、`inline-rbs-dropped`、`signature-standdown`、`conforms-to`、プラグイン`prepare` / プール縮退行）は非キャッシュのままです。次のフル実行までの既知の残余: (1) `sig:`のみの失敗上の消失した需要（[#796](https://github.com/rigortype/rigor/issues/796)）、（2）名指しされた競合バッファまたは`hkt_scan_failure`に触れない仮想RBS編集、（3）編集によって唯一の需要が除去された再導出クラス（[#2060](https://github.com/rigortype/rigor/issues/2060)）。

### 実行結果キールートと`analysis.incremental-run-diagnostics`（[ADR-45](../../adr/45-unchanged-project-fast-path/) WD2）

- 通常の`analysis.run-diagnostics`は`RunCacheKey.with_roots`を使用します（ルート順序と正確な綴りを保持、[#1559](https://github.com/rigortype/rigor/issues/1559)）。
- `--incremental`は`analysis.incremental-run-diagnostics`を書き込み、`Analysis::IncrementalRunSlot.serve`経由でnull実行を提供します:
  - **キー**: `RunCacheKey.descriptor`（`template-units`なし、`explain: false`、`dependencies:`含む）+ `incremental.roots`（絶対パス、`IncrementalRunSlot::Target.normalize_roots`経由でソート）+ エフェクト収集オン時の`incremental.effects`（`.effects_entries`、[#3667](https://github.com/rigortype/rigor/issues/3667)）。
  - **値**: `IncrementalRunSlot::Entry(diagnostics, roots, baseline, pinned, reads, snapshot)`（`roots` `.as_written`が一致必須、`snapshot`は`(size, mtime_ns, ctime_ns, inode)`）。
  - **依存関係ディスクリプタ**: 解析済みファイルごとの`:stat`（`FileDigest.refresh_stat`）、`Runner#incremental_slot_rows`（`observed` + `derived`）、`baseline`、`pinned`、およびファイルごとの`reads`。
  - **キャリー**: 再チェックは`peek_unvalidated`経由で前回の`Entry`を読み取り、`baseline`をキャリーし、再解析されたファイルの`reads`を更新し、削除されたファイルをドロップし、置き換えられたパス集合エントリーを`discard`します。前回エントリーが欠落しているか`snapshot` statが不一致の場合は何も書き込みません。
  - **書き込みガード**: `IncrementalRunSlot::WriteGuard`はファイルシステムクロックのティック境界マーク（`TICK_WAIT_LIMIT = 50 ms`）を取得し、監視中の入力／ロックファイル／gem／ルート種別のいずれかがマーク以降に動いた場合、またはクロック逆行／クロスデバイススタンプ／粗いティック／Windows上では書き込みを拒否します。`:stat`行に`WriteGuard#mark_racy`を設定します。
  - **書き込まれない場合**: エディタバッファ、プール実行、`--explain`、エンベロープ有効なエフェクト実行（`!IncrementalRunSlot.envelope_quiet?`、[#3667](https://github.com/rigortype/rigor/issues/3667)）、不透明プラグイン、未帰属境界行、セッションダイジェスト欠落（`forget_unbound_digests`）、書き込みガード拒否。
  - **提供されない場合**: `--no-cache`、`--verify-incremental`、`--explain`、ワーカープール、`--coverage`、`--cache-stats`、または`RIGOR_*_TRACE`。

## バンドル済みRBSプロデューサーと`Rigor::Cache::RbsDescriptor`

### バンドル済みRBSプロデューサー契約

5つすべてのバンドル済みRBS由来プロデューサーは`Rigor::Cache::RbsCacheProducer`を継承し、[`sig/rigor/cache.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/cache.rbs)の`_CacheProducer`を満たします（`fetch(loader:, store:)`）。基底クラスの挙動: `loader.rbs_cache_descriptor`（`RbsDescriptor.build`）を読み取り、`store.fetch_or_compute(producer_id: self::PRODUCER_ID, params: {}, descriptor:, generation_cap: self.generation_cap)`を呼び出して`self.compute(loader)`にyieldするか、ディスクリプタが`nil`のときは非キャッシュで`compute(loader)`を呼び出します。デフォルトの`generation_cap`は`2`です。

| クラス | `PRODUCER_ID` | 出力型 | コンシューマー / 注記 |
| --- | --- | --- | --- |
| `Rigor::Cache::RbsConstantTable` | `"rbs.constant_type_table"` | `Hash{String => Rigor::Type}` | `Reflection.constant_type_for` / `Environment#constant_for_name`経由の`RbsLoader#constant_type`。`each_constant_decl`を使用し、`Bot`/`RBS::BaseError`をドロップし、内部エラーを伝播。 |
| `Rigor::Cache::RbsKnownClassNames` | `"rbs.known_class_names"` | `Set<String>` | `RbsLoader#class_known?`。`each_known_class_name`を使用し、`::RBS::BaseError`のみをrescue（`NameError`/`NoMethodError`/`LoadError`はしない）。 |
| `Rigor::Cache::RbsClassAncestorTable` | `"rbs.class_ancestor_table"` | `Hash<String, Array<String>>` | `RbsHierarchy#ancestor_names`（トップレベルを剥がしたキー）。 |
| `Rigor::Cache::RbsClassTypeParamNames` | `"rbs.class_type_param_names"` | `Hash<String, Array<Symbol>>` | `RbsLoader#class_type_param_names`（`Array.dup`を返す）。 |
| `Rigor::Cache::RbsEnvironment` | `"rbs.environment"` | `::RBS::Environment` | `RbsLoader.build_env_for(libraries:, signature_paths:, virtual_rbs:)`。変換後キャッシュと合成。 |

#### `RbsEnvironment` Marshalパッチ（`lib/rigor/cache/rbs_environment_marshal_patch.rb`）

- **`RBS::Location`**: 加算的かつ冪等（`_dump`は`buffer&.name.to_s`を出力、`_load`はゼロ範囲センチネル`Buffer.new(name:, content: "")`を構築）。バッファ名を保持し（[#696](https://github.com/rigortype/rigor/issues/696)）、ノードごとの位置をドロップ。
- **`RBS::AST::Annotation`**（[#799](https://github.com/rigortype/rigor/issues/799)）: カスタム`marshal_dump` / `marshal_load`が`Rigor::Cache::AnnotationLocation`経由で`[string, [name, start_line, start_column, end_line, end_column]]`を保持し、`conforms-to`診断がソース位置を維持できるようにします。
- **`RBS::AST::Comment`**（[#4118](https://github.com/rigortype/rigor/issues/4118)）: カスタム`marshal_dump` / `marshal_load`が`[#string, location]`を保持し、`rbs >= 4.3`の遅延コメントがLSPホバー／シグネチャヘルプ用の内容なしバッファを生き残るようにします。

### `Rigor::Cache::RbsDescriptor`

- **`RbsDescriptor.build(loader)`**（`RbsLoader#rbs_cache_descriptor`としてメモ化、[ADR-54](../../adr/54-cache-slimming/) WD4）:
  - `gems`: `rbs`（`::RBS::VERSION`）と`prism`（有効化されたgemスペックバージョン）。
  - `files`: `core_root:`（非デフォルト時、[#2517](https://github.com/rigortype/rigor/issues/2517)）、`signature_paths`、ベンダリング済みgemシグネチャ、およびコアオーバーレイの`:digest`エントリー。
  - `configs`: `rbs.libraries`（ソート済みライブラリ）、`rbs.virtual_rbs`（空時は省略、ADR-32 WD5）、`rbs.core_root`（非デフォルト時）、`engine-source`（バージョンピン留め時は省略、`EngineSource::Unavailable`送出 → `nil`ディスクリプタ）。
- **`RbsDescriptor.build_run(loader) -> RunDescriptor`**:
  - 遅延`files`ダックタイプ（`gems`、`configs`、`files`、`globs`のみ。合成もハッシュ化も決してしない）。
  - `gems` / `configs`は`RbsDescriptor.config_entries`（加えて`RbsDescriptor.engine_gem_entries`と`Environment::BaseLibraries.resolve` [#2946](https://github.com/rigortype/rigor/issues/2946)）に一致し、環境専用行や`engine-source`行を含まない。
  - `files`は初回アクセス時に`:stat`エントリーを計算し、`globs`は`signature_paths`ルートごとに`:names` `**/*.rbs`エントリーを出力して（[#979](https://github.com/rigortype/rigor/issues/979)）`data/`ツリーを省略します。

### 実行ディスクリプタ行インベントリ（`Analysis::Runner#build_run_dependency_descriptor`）

| 行 | ソース | 捕捉対象 |
| --- | --- | --- |
| `:stat`ファイル、解析済みファイルごと | `Runner::DependencyRows.analyzed_file_entries` | 解析済みファイルの編集 |
| `:stat`ファイル、探索済み未解析ファイルごと | `Runner::DependencyRows.discovery_file_entries`（[#684](https://github.com/rigortype/rigor/issues/684)） | 拡張探索ファイルの編集 |
| `:stat`ファイル、`pre_eval:`ファイルごと | `Runner::DependencyRows.pre_eval_file_entries`（[#352](https://github.com/rigortype/rigor/issues/352)） | ADR-17事前評価済みファイルの編集 |
| `:stat`ファイル、読み取られたテンプレートごと（単位または失敗） | `Runner::DependencyRows.template_unit_file_entries`（[#392](https://github.com/rigortype/rigor/issues/392)） | 宣言済み`.erb`/`.rbx`/…テンプレートの編集 |
| `:names`グロブ、設定済みルートごと（拡張実行） | `Runner::DependencyRows.discovery_glob_entries`（[#1583](https://github.com/rigortype/rigor/issues/1583)） | 設定済みルート配下へのファイル出現 |
| `:names`グロブ、宣言済み`template_globs:`ごと | `template_unit_glob_entries`（[#392](https://github.com/rigortype/rigor/issues/392)） | テンプレートの出現／消失 |
| `:stat`ファイル、sigルート + `data/`内の`.rbs`ごと | `RunDescriptor#files` → `RbsDescriptor.file_entries` | シグネチャファイルの編集 |
| `:names`グロブ、シグネチャルートごと（`**/*.rbs`） | `RunDescriptor#globs`（[#979](https://github.com/rigortype/rigor/issues/979)） | `.rbs`の出現／消失 |
| `:kinds`グロブ、`rbs collection`ルート（`*/*`） | `RunDescriptor#globs`（[#3481](https://github.com/rigortype/rigor/issues/3481)） | 空の`<gem>/<version>/`の出現／消失／種別入れ替え |
| `:stat` / `:exists`ファイル、プラグイン`IoBoundary`読み取りごと | `IoBoundary#cache_descriptor`（[#577](https://github.com/rigortype/rigor/issues/577)） | プラグイン読み取り／プローブファイルの編集または出現 |
| グロブ、プラグインリスト済みディレクトリごと | `IoBoundary#cache_descriptor`（[#954](https://github.com/rigortype/rigor/issues/954)） | プラグインリスト済みディレクトリへのファイル出現 |
| 提供済みプロデューサー依存関係行 | `cache_for`経由の`IoBoundary#cache_descriptor`（[#1558](https://github.com/rigortype/rigor/issues/1558)） | 提供済みプロデューサーの入力の編集 |
| グロブ、プロデューサー`watch:`パターンごと | `Plugin::Base#watch_glob_entries`（ADR-60 WD3） | プロデューサー監視下の編集 |
| `:kind`ファイル、解析ルート、`pre_eval:`、sigルートごと | `Runner::DependencyRows.root_presence_entries`（[#1962](https://github.com/rigortype/rigor/issues/1962)、[#1555](https://github.com/rigortype/rigor/issues/1555)） | 欠落ルート／sigの出現またはファイル／ディレクトリ入れ替え |

- **読み取り不能なシグネチャ**（[#3002](https://github.com/rigortype/rigor/issues/3002)、[#3469](https://github.com/rigortype/rigor/issues/3469)）: `Environment::UnreadableSignature::ERRORS`（`ENOENT`、`EISDIR`、`EACCES`、`ELOOP`、`ENOTDIR`、`ENAMETOOLONG`）は`:stat`行、`RbsDescriptor.build`、`IncrementalSnapshot.fingerprint`全体で16進ダイジェストの代わりに`unreadable`を記録します。
- **テンプレート単位**: `RunCacheKey`は宣言されたグロブ、コンパイル済み単位ダイジェスト、および失敗をハッシュする`template-units` `configs:`スロットを追加します（グロブが宣言されていない場合は省略）。キャリーされた`ProjectScan`単位（[#1038](https://github.com/rigortype/rigor/issues/1038)、[#1047](https://github.com/rigortype/rigor/issues/1047)）はすべてのプラグインテンプレートが依然として検証を通るときにのみ再利用します。ブートスリムプローブはテンプレートグロブが宣言されているときは常にミスします。

## CLIの可観測性

### `--clear-cache`

実行前に`.rigor/cache`（cwd相対）を削除します。`Cleared cache: .rigor/cache`または`Cache already empty: .rigor/cache`を出力し、その後`check`を完了まで実行します。

### `--cache-stats`

ディスク上のインベントリ（`Store.disk_inventory(root:)`）と実行時カウンタ（`Store#stats`）を出力します:

```
Cache (root: .rigor/cache)
  schema_version: <PAYLOAD_ABI_VERSION>.<SCHEMA_VERSION>.<FORMAT_VERSION>
  3 entries, 12.4 KiB
    rbs.constant_type_table: 1 entries, 11.0 KiB
    rbs.environment: 2 entries, 1.4 KiB
  this run: 5 hits, 1 miss, 1 write
    rbs.constant_type_table: 5 hits, 1 miss, 1 write
```

- キャッシュディレクトリが不在のとき、`schema_version`は`absent`を出力し、本体は`(empty)`を表示します。`--no-cache`の下では`this run:`は省略されます。
- **`Store#stats`**はフリーズされた`{ hits: Integer, misses: Integer, writes: Integer, by_producer: { producer_id => { hits:, misses:, writes: } } }`を返します。`:writes`は書き込み成功時にのみ増加します。
- **`Store.disk_inventory(root:)`**は`id`でソートされた`{ root: String, schema_version: String | nil, total_entries: Integer, total_bytes: Integer, producers: [{ id: String, entries: Integer, bytes: Integer }] }`を返します（空のサブディレクトリは省略）。

## 診断の来歴

`Rigor::Analysis::Diagnostic`は`source_family:`（デフォルト`Diagnostic::DEFAULT_SOURCE_FAMILY` = `:builtin`）と`qualified_rule`を運びます:

```ruby
diagnostic = Rigor::Analysis::Diagnostic.new(
  path: "lib/foo.rb", line: 12, column: 3,
  message: "...", rule: "no-mutation",
  source_family: "plugin.rigor-immutable"
)
diagnostic.source_family   # => "plugin.rigor-immutable"
diagnostic.rule            # => "no-mutation"
diagnostic.qualified_rule  # => "plugin.rigor-immutable.no-mutation"
diagnostic.to_h            # includes both "source_family" and "rule"
```

ランナーはプラグイン診断の`source_family:`を`plugin.<manifest.id>`で上書きします。`RBS::Extended`は`:rbs_extended`、寄与マージャーは`:contribution_merge`、プラグインローダーは`:plugin_loader`を出力します。`generated.<provider>`は予約されています。
