---
title: "キャッシュレイヤー — `Rigor::Cache`"
description: "rigortype/rigor docs/internal-spec/cache.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/cache.md"
sourcePath: "docs/internal-spec/cache.md"
sourceSha: "add419a700c76023c56a8b56985235c7ccdd1dc6cece369e78e26f620c8d931b"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。Rigorのキャッシュディスクリプタ、永続ストア（[ADR-6](../../adr/6-cache-persistence-backend/)）、実行結果キャッシュ（[ADR-45](../../adr/45-unchanged-project-fast-path/)）、インクリメンタルスナップショット（[ADR-46](../../adr/46-incremental-dependency-graph/)）、バンドル済みRBSプロデューサー、およびCLIの可観測性を定義します。

## `Rigor::Cache::Descriptor`

6つの型付き配列スロットを持つフリーズされた値オブジェクト（キーワード引数で構築され、構築時に検証されます）:

```
FileEntry       :: { path: String, comparator: :digest|:stat|:mtime|:kind|:exists, value: String }
GemEntry        :: { name: String, requirement: String, locked: String? }
PluginEntry     :: { id: String, version: String, config_hash: String? }
ConfigEntry     :: { key: String, value_hash: String }
DependencyEntry :: { gem_name: String, gem_version: String, mode: :disabled|:when_missing|:full }
GlobEntry       :: { root: String, pattern: String, value: String, mode: :stat|:names|:kinds }
```

- **`FileEntry`比較器（comparator）:** `:digest`（SHA-256）、`:stat`（検証専用。[ADR-87](../../adr/87-null-build-floor/)に従いSHA-256 + statタプル + 記録タイムスタンプをパックし、移動または競合時にdigestへフォールバック。`cache.validation` / `RIGOR_STRICT_VALIDATION` / `RIGOR_CI_DETECT`で制御）、`:mtime`、`:kind`（`directory`/`file`/`other`/`absent`）、`:exists`（`present`/`absent`）。
- **`GlobEntry`モード:** `:stat`（デフォルト。ソート済みstatタプル、内容バイト0）、`:names`（ソート済み一致パス）、`:kinds`（`list_directory_kinds`経由の`lstat`種別）。
- **`Descriptor.compose(*descriptors)`:**スロットごとのキー単位ユニオン（`files`は`:stat > :digest > :mtime > :kind > :exists`を優先）。同じ厳格さまたはキーの不一致は`Descriptor::Conflict`を送出します（呼び出し元はスライス（slice）を破棄）。
- **`cache_key_for(producer_id:, params: {})`:** `Descriptor::SCHEMA_VERSION`、`producer_id`、再帰的に正規化された`params`、およびソート済み正規JSON（`to_canonical_bytes`）に対する正規SHA-256。スロット種別または比較器の追加には`SCHEMA_VERSION`のバンプが必要です。

## `Rigor::Cache::Store`

ファイルシステムをバックエンドとするストア（`Store.new(root:, read_only: false, max_bytes: nil)`）:

- `read_only: true`はすべての書き込みとディスク修復を抑制します。`max_bytes:`はLRUコンパクションを有効化します（CLIデフォルト: 256 MB、[ADR-54](../../adr/54-cache-slimming/)）。利用不能なディスクはno-op永続化に縮退します（`fetch_or_compute`はプロセス内メモ化を引き続き行い、`fetch_or_validate`と`peek_validated`はプロセス内で決してメモ化しません）。
- **エントリーポイント:**
  - `fetch_or_compute(producer_id:, params:, descriptor:, generation_cap:, serialize: nil, deserialize: nil) { ... }` — `producer_id`は`/\A[a-z][a-z0-9._-]*\z/`に一致。`generation_cap`（`Integer`または`:unbounded`）が必須。デフォルトは`Marshal`。
  - `fetch_or_validate(producer_id:, key_descriptor:, generation_cap:, params: {}, serialize: nil, deserialize: nil, on_hit: nil) { ... }` — ブロックは`[value, dependency_descriptor]`を返す。`Descriptor#fresh?`経由で鮮度を検証（`gems`/`plugins`/`configs`/`dependencies`が非空なら常に`false`）。フレッシュヒット時に保存された`dependency_descriptor`付きで`on_hit:`を呼び出す。FS書き込みエラーは握りつぶされ、契約（contract）違反（Marshal不能／非`String`）は例外を送出。
  - `peek_validated(...) -> Object?` — 読み取り専用のヒット確認（ミス／古いときは`nil`、`--cache-stats`または`--no-cache`では不適格）。
  - `store_validated(...)`、`peek_unvalidated(...)`、`discard(...)`。

### キー付け不変条件

すべての計算値キャッシュスロット（`analysis.run-diagnostics`、`analysis.incremental-run-diagnostics`、`analysis.run-effects*`、`protection.mutation-file-result`、`plugin.*`、`rbs.*`、および`IncrementalSnapshot`）は以下でキー付けされなければなりません（MUST）:
1. **エンジンの同一性（`EngineSource`）:**バージョンピン留めされたgemインストールでは`nil`、可変チェックアウトではエンジンソース／データ／プラグインツリーに対するSHA-256。読み取り不能（`EngineSource::Unavailable`）な場合、その実行のキャッシングは無効化されなければなりません（MUST）。
2. **パーサとランタイムの同一性:** `Prism::VERSION`、`target_ruby`、`rbs` / `prism` gemバージョン、および実行中のRubyエンジン／バージョン。
3. **ロックファイルとオプトインgem:**解決済み`Gemfile.lock`、`rbs_collection.lock.yaml`、および非disabledの`dependencies.source_inference`エントリー。

### 永続化形式、原子性、障害耐性、およびコンパクション

- **スキーママーカー:** `<root>/schema_version.txt`は`"<Rigor::VERSION>.<Descriptor::SCHEMA_VERSION>.<Store::FORMAT_VERSION>"`を格納します。不一致時、書き込み可能ストアは`<root>`をパージして再作成し、読み取り専用ストアはディスクアクセスを無効化します。
- **レイアウトとバイナリ形式:** `<root>/<producer-id>/<2-hex>/<62-hex>.entry`に`"RIGOR\x00\x05"` + varint + 正規JSONディスクリプタ + varint + zlib圧縮値 + 末尾32バイトSHA-256を格納。
- **書き込み原子性:**宛先上で`flock(LOCK_EX)` → 兄弟`*.tmp.*`へ書き込み → `fsync` → `rename` → ベストエフォートのディレクトリ`fsync`。リーダーはロックフリー。
- **読み取り障害耐性:**欠落／切り詰められたファイル、マジック／チェックサム不一致、またはデシリアライズ中の`StandardError`はサイレントにキャッシュミスへ縮退します。
- **`#evict!`（書き込み可能のみ）:** (1) 1時間より古い`*.tmp.*`をunlink、（2）確認されたプロデューサーごとに最新の`generation_cap`エントリーを保持、（3）合計サイズが`<= max_bytes`になるまで最も古い`.entry`ファイルをLRUでunlink。

## `Rigor::Cache::IncrementalSnapshot`（[ADR-46](../../adr/46-incremental-dependency-graph/)）

`rigor check --incremental`を支える永続圧縮`Marshal`スナップショット。欠落、スキーマ不一致、フィンガープリント不一致、または破損したスナップショットはいずれも`nil`としてロードされ、コールドフル実行をトリガーします。

1. **2段階ゲート:**
   - *グローバルフィンガープリント:*エンジン／スキーマ／Prism／Rubyバージョン、`configuration.to_h`（`effects:`と`test_paths:`を除く）、解析ルート、ロックファイル、`source_inference` gem、プロジェクト／コレクション／`core_root:`の`.rbs`内容、`pre_eval:`内容、および実行モードフラグ（モードごとに分離）をハッシュ。
   - *ファイルごとのダイジェストと依存関係閉包:* `ΔF ∪ dependents[ΔF]`と古い`plugin_reads`を持つファイルを再解析し、未変更ファイルのdiagnosticを厳密なフル実行順で提供（`--verify-incremental`はマルチセット + 順序パリティをアサート）。
2. **エディタモード（`--tmp-file` / `--instead-of`）:**バッファダイジェストを照合し（statタプルは決して使わない）、再利用可能なスナップショットが存在しない場合は辞退し、スナップショットを上書きしてはなりません（MUST NOT）。
3. **キャリングキャッシュと読み取り台帳（[ADR-134](../../adr/134-read-ledger/)）:**ミスがADR-46依存関係エッジをファイリングするすべてのメモは、絞り込み再チェックが同一の閉包を記録するようヒット時にそのエッジを保持しなければなりません（MUST）（`CarryingCache` / `DependencyRecorder.carry`、不変条件I6）。記録ウィンドウ外で格納されたエントリーは、記録がアクティブなときにミスします。
4. **セマンティック伝播と健全性ゲート:**
   - *宣言シェイプ（shape）と観測キー戻り値サマリー（[ADR-89](../../adr/89-semantic-propagation-gates/)）:*変更のない宣言シェイプと観測済み`(receiver, args) -> return`ダイジェストを持つファイルは依存者の再解析をスキップします（スキップされた依存者にプローブエッジ／読み取りをクレジット。defごとに上限があり、`disclose_once`/`emit_once`保持者またはプールモードでは無効）。
   - *ソースRBS、`pre_eval:`、合成サーフェス（surface）、およびヘッダーアンカーゲート:*プリパス後のダイジェスト不一致はフル実行または閉包再実行を強制します。
   - *プラグインファクトの健全性（[ADR-88](../../adr/88-incremental-plugin-fact-soundness/)）:* `ValueDigest`はADR-9ファクト（fact）、`.producer`値、および`#incremental_state_fingerprint`をフィンガープリントします。これらなしに型を寄与するプラグインはスナップショット再利用を無効化します。
5. **実行レベルdiagnostic:** `rbs.coverage.definition-build-failed`と`rbs.coverage.hkt-scan-failed`のみが絞り込み実行をまたいでリプレイされます。他のすべての実行レベル行は非キャッシュのままです。
6. **`analysis.incremental-run-diagnostics`:** `WriteGuard`（50 msのティック境界チェック）でガードされた`:stat`行からヌルの`--incremental`実行を提供します。エディタバッファ、プール実行、`--explain`、エンベロープ有効エフェクト、不透明プラグイン、または競合書き込みに対しては決して書き込まれず、`--no-cache`、`--verify-incremental`、`--explain`、プール、`--coverage`、`--cache-stats`、または`RIGOR_*_TRACE`の下では決して提供されません。

## バンドル済みRBSプロデューサーと可観測性

- **プロデューサー（`RbsCacheProducer`）:** `rbs.constant_type_table`、`rbs.known_class_names`、`rbs.class_ancestor_table`、`rbs.class_type_param_names`、および`rbs.environment`（デフォルト`generation_cap: 2`）。`rbs.environment`は`RBS::Location`（バッファ名を保持し、位置をドロップ）、`RBS::AST::Annotation`、および`RBS::AST::Comment`上の`Marshal`にパッチを当てます。
- **CLI:** `--clear-cache`は実行前に`.rigor/cache`をパージし、`--cache-stats`は`Store.disk_inventory(root:)`と`Store#stats`（`hits`、`misses`、`writes`、`by_producer`）を出力します。
