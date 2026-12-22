---
title: "プラグイン側キャッシュプロデューサー"
description: "rigortype/rigor docs/internal-spec/plugin-cache-producers.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin-cache-producers.md"
sourcePath: "docs/internal-spec/plugin-cache-producers.md"
sourceSha: "05af2de190f6e9d5ae82b7deada5f1c01fd45e32976bae867a69821ddf7d1315"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **規範的**。キャッシュ済みプロデューサーを宣言するためのプラグイン作者向けサーフェス（`Plugin::Base.producer`、`Plugin::Base#cache_for`、自動的な`PluginEntry`の付与、および`plugin.<manifest.id>.`キャッシュIDサンドボックス）を固定します。設計上の決定は[ADR-7 §「スライス6」](../../adr/7-v0.1.0-slice-decisions/)にあります;本ドキュメントがADRと矛盾する場合、ADRが優先されます。

## アーキテクチャ概要

Rigorの永続キャッシュ（ADR-6）は、`(producer_id, params, descriptor)`でキー付けされたバイナリエントリーのシャードディレクトリです:

- **DSL + ヘルパーのハイブリッド:** `Plugin::Base.producer`がIDとシリアライザのペアを宣言し、`Plugin::Base#cache_for`が手動での`Cache::Descriptor`構築なしにラウンドトリップを実行します。
- **自動付与される`PluginEntry`:** `cache_for`はプラグインID、バージョン、および設定の分離を強制するため、プラグインごとの`PluginEntry`テンプレート`(id, version, config_hash)`を付与します。
- **名前空間サンドボックス:**プラグインが宣言したプロデューサーIDには`plugin.<manifest.id>.`が自動プレフィックスされ、組み込み（`rbs.*`）および兄弟プラグインのプロデューサーから分離されます。

## パブリックサーフェス（ドリフト固定済み）

### `Rigor::Plugin::Base.producer(id, watch: nil, serialize: nil, deserialize: nil, generation_cap: :unbounded, &block)`

プロデューサーを登録するクラスレベルDSL:

- **実行:**ブロックはプラグインインスタンス（`io_boundary`、`services`、`manifest`、`config`がスコープ内）上で`instance_exec`経由で実行され、呼び出し箇所の`params` Hashを受け取り、`Cache::Descriptor#cache_key_for`経由でキャッシュキーに混合されます。
- **純粋な戻り値:**ブロックは生成するすべてのものを戻り値として返さなければなりません（MUST）。キャッシュヒットはブロックとすべての副作用（インスタンス変数、開示情報）をスキップします;ウォーム実行で必要なもの（開示するパースエラーなど）は戻り値で運ぶ必要があります（`#1954`）。
- **`watch:`（ADR-60 WD3）:**ディレクトリの追加/削除に対するglobカバレッジを宣言します。`[roots, pattern, ...]`タプルの静的`Array`（`roots`は`String`または`Array<String>`）、または`cache_for`時にプラグインインスタンス上で`instance_exec`評価される`Proc`を受け付けます。各`(root, pattern)`は`:stat`の`Cache::Descriptor::GlobEntry`になるため（`:names`にはならない、[`cache.md`](../cache/) §「Slot entries」参照）、追加、削除、および内容変更のすべてが無効化を引き起こします。
- **`generation_cap:`:** `Cache::Store#evict!`コンパクションを生き延びるエントリー世代数を制御します（[`cache.md`](../cache/) §「Compaction」参照）。デフォルトは`Cache::Store::UNBOUNDED_GENERATIONS`（サイズベースのLRUのみ）。プロジェクト全体で内容キー付けされるプロデューサーは小さな正の`Integer`を宣言すべきです。その他の値はクラス定義時に`ArgumentError`を送出します。
- **`serialize:` / `deserialize:`:**プロデューサーの戻り値（格納される`[value, dependency_descriptor]`ペアをラップ）に適用されます。デフォルトは`Marshal.dump` / `Marshal.load`; Marshalクリーンでない戻り値（`RBS::Location`、`IO`など）はカスタムの呼び出し可能オブジェクトを提供しなければなりません（MUST）。
- **`Plugin::Base.producers`:**凍結された`{ id => entry }`スナップショットを返します。スーパークラスから継承されたプロデューサーは表面化されません。

### `Rigor::Plugin::Base#io_boundary`

プラグインごとにメモ化された`Rigor::Plugin::IoBoundary`（[`plugin-trust.md`](../plugin-trust/)参照）。ADR-60 WD3のrecord-and-validateの下では、境界スナップショットはプロデューサーブロックの実行**後に**キャプチャされ、計算中に発見されたすべての読み込みを捕捉します:

- `#read_file(path)` → `:stat` `FileEntry`（または`ENOENT`/`ENOTDIR`時は`FileEntry.absent`）。
- `#file?(path)` / `#directory?(path)` → `:exists` `FileEntry`（`present` / `absent`、種別不一致時は何もなし）。
- `#list_directory(path)` → `path/*`上の`:stat` `GlobEntry`。
- `#list_directory_kinds(path)` → `path/*`上の`:kinds` `GlobEntry`。
- `#glob(root, pattern)` → `(root, pattern)`上の`:names` `GlobEntry`（メンバーシップのみ）。
- `#open_url(url)` → SHA-256ボディハッシュ付きの`"url:#{url}"`でキー付けされた`ConfigEntry`;エントリーを常に非新鮮にし、URLフェッチプロデューサーが毎回再計算するようにします。

`Plugin::Base#glob_descriptor(roots, *patterns)`は**プライベート**です（ADR-60 WD3）;代わりに`watch:`を使用してください。

### `Rigor::Plugin::Base#cache_for(producer_id, params: {}, descriptor: nil)`

`Cache::Store#fetch_or_validate`（ADR-45）を通じてキャッシュラウンドトリップを実行する呼び出し可能オブジェクトを返します:

- **ヒット/ミスとリプレイ（`#1558`）:**ヒット時はキャッシュ値を返し、格納された依存関係行を`IoBoundary#replay`（`on_hit:`）経由で`io_boundary`にリプレイします。ミス時はプロデューサーブロックを実行し、新鮮なエントリーを記録し、評価された`watch:`行を`io_boundary`にリプレイします。`io_boundary`は実行中ずっと蓄積されるため、すべての依存関係行はADR-45実行結果ディスクリプタ（[`cache.md`](../cache/) §「The run-descriptor row inventory」）と、同じインスタンス上で計算される下流プロデューサーの両方に到達します。リプレイされた行はキャッシュキーを変更せずに`IoBoundary`の優先順位でマージされます。
- **`--no-cache`:** `services.cache_store`が`nil`のとき、呼び出し可能オブジェクトはキャッシュをバイパスして毎回プロデューサーブロックを実行します。
- **ストレージレイアウト:**プロデューサーIDは`plugin.<manifest.id>.`が自動プレフィックスされます ── 例: `manifest.id = "rails"`上の`:schema_table`は`<root>/plugin.rails.schema_table/<2-prefix>/<62-suffix>.entry`に格納されます。
- **`descriptor:`キーワード引数:**キャッシュ*キー*に属する**識別子**入力用の追加の`Cache::Descriptor`行を提供します（例: `GemEntry`ピン、外部状態用の`ConfigEntry`）。自動構築された`PluginEntry`テンプレートと`Cache::Descriptor.compose`経由で合成されます;スロット競合は`Cache::Descriptor::Conflict`を送出します。`IoBoundary`の読み込み履歴はキーには入りません。

## キャッシュディスクリプタ合成

`Plugin::Base#cache_for`は識別子入力を読み込み依存関係から分離します:

| ディスクリプタ | 内容 |
| --- | --- |
| **キーディスクリプタ** | `PluginEntry`テンプレート`(id, version, config_hash)`（正規化された設定のSHA-256: ソート済みキー、再帰的なSymbol → String） + `engine-source`行（[`cache.md`](../cache/)） + `project-parse`行（Prismバージョンと`target_ruby`、`#4123`） + 任意の`descriptor:`追加分 + `params:`ハッシュ（`Descriptor#cache_key_for`経由）。 |
| **依存ディスクリプタ** | 計算後に記録; `Descriptor#fresh?`経由で再検証。その時点までにインスタンス上に蓄積された`IoBoundary`行（先のプロデューサーを含む、`#1558`） + 評価された`watch:` `GlobEntry`行を含みます。 |

## 無効化契約

```ruby
class MyRailsPlugin < Rigor::Plugin::Base
  manifest(id: "rails", version: "0.1.0")

  # 単一の名前付きファイル: ブロック内の読み込みが捕捉されるためwatch:は不要。
  producer :schema_table do |params|
    schema = io_boundary.read_file(params.fetch(:schema_path))
    parse_schema(schema, params.fetch(:table))
  end

  # ディレクトリglob: watch:が追加/削除をカバー。Procはcache_for時に
  # instance_execされるため、#initで導出されたルートがスコープ内にある。
  producer :model_index, watch: -> { [[@model_search_paths, "**/*.rb"]] } do |_params|
    ModelDiscoverer.new(io_boundary: io_boundary, search_paths: @model_search_paths).discover
  end

  def schema_for(table)
    producer_value(:schema_table, params: { schema_path: "db/schema.rb", table: table })
  end
end
```

- **利便性ヘルパー:** `producer_value(id, params:)`（ADR-60 WD4）はnil許容メモと`StandardError`レスキュー付きで`cache_for`を実行します（`producer_error(id)`がエラーを公開）。カスタムの`rescue`処理が必要な場合は`cache_for(id).call`を直接使用してください。
- **必須の境界読み込み:**プラグインが読み取り、一覧表示し、またはプローブするすべてのプロジェクトファイル（`#prepare`またはプロデューサーブロック内）は、`IoBoundary`または`watch:` glob経由で行に到達しなければなりません（MUST）。素の`File.read`、`Dir.glob`、または`Prism.parse_file`は何も記録せず、陳腐化したキャッシュヒットを引き起こします。
  - メンバーシップのみの`#glob`行は、結果に影響する各一致に対して`#read_file`が必要です（`rigor-dry-schema`、`rigor-dry-validation`、`rigor-graphql`、`rigor-actionpack`、`rigor-activejob`、`#1803`）。
  - `rigor-ffi`の`:ffi_catalog`は`#list_directory_kinds`（`vendor/`とシンボリックリンクをスキップ）と`#glob("**/*.rb")`（`#1959`）経由でルートを走査し、通常ファイルのみを読み取ります（`#2113`）。*既知のギャップ:*非通常エントリー（FIFO、ソケット、`*.rb`という名前のディレクトリ）は`#file?`行を記録せず、ネストされたエントリーは`:names`でのみカバーされるため、ネストされた非通常ファイルが通常ファイルになる（またはトップレベルシンボリックリンクのターゲット種別が変わる）と、走査は新鮮なままになります。
  - `spec/docs/plugin_io_boundary_spec.rb`は一般的な生のI/O呼び出し（`File.read`、`Dir.glob`、`Pathname(...).read`、`open(`、`YAML.load_file`、…）について`plugins/*/lib`の字句チェックを行います。
- **同一プラグインvsプラグイン横断の合成:**
  - **同じ**プラグイン上の別のプロデューサーを消費する場合、追加の宣言は不要です;その行は`io_boundary`にとどまります（`#1558`）。
  - 別のプラグインのファクト（`read_fact`）を消費する場合は、`descriptor:`経由でそのファクトのダイジェストをキーに**しなければなりません（MUST）**。なぜなら`services.fact_store`は公開側の境界からの依存関係行を運ばないためです:

```ruby
table = read_fact(plugin_id: "schema-source", name: :schema_table)
fact_row = Rigor::Cache::Descriptor::ConfigEntry.new(
  key: "fact:schema-source:schema_table",
  value_hash: Digest::SHA256.hexdigest(Marshal.dump(table))
)
cache_for(:model_index, descriptor: Rigor::Cache::Descriptor.new(configs: [fact_row])).call
```

### `Rigor::Plugin::Base#incremental_state_fingerprint` ── `--incremental`のファクトサーフェス（[ADR-88](../../adr/88-incremental-plugin-fact-soundness/)）

`--incremental`スナップショットの`plugin_fact_digest`（[`cache.md` § IncrementalSnapshot](../cache/#plugin_fact_digest--プラグインファクトの健全性adr-88)）は、3つのチャネルを通じてキャッシュ済み診断が依存しうるすべてのクロスファイル値をカバーします: ADR-9ファクトストア公開（自動）、`producer`値（自動）、および最初の2つでカバーされない内部カタログ用のこの**オプションの**フック:

```ruby
class MyPlugin < Rigor::Plugin::Base
  # Return a stable, Marshal-clean value that CHANGES when this plugin's
  # cross-file contribution surface changes, and is STABLE when it does not.
  def incremental_state_fingerprint
    catalog_digest
  end
end
```

契約:

- **オプション:** `respond_to?`経由で参照; `Plugin::Base`上にデフォルトなし。
- **ファイル単体プラグイン:**貢献が各解析対象ファイル自身の内容のみから導出されるプラグインは、**安定したセンチネル文字列**（例: `"per-file-lets"`）を返すこのフックを定義して、インクリメンタル対応のまま保つべきです（`rigor-rspec`、`rigor-minitest`、`rigor-mangrove`、`rigor-railties`、`rigor-activesupport-core-ext`と同様）。`rigor-ffi`は代わりに検出された`:ffx` / `:ffi`ターゲットを返します。
- **境界読み込みが必要:**実行結果キャッシュはプラグインをロードしたりこのフックを呼び出したりせずに変更のない実行に応答します;フックが依存するすべてのプロジェクトファイルは`IoBoundary`を通じて読み取られなければなりません（MUST）（`#glob`だけでなく内容には`#read_file`、`#1652`）。
- **不透明フォールバック:** 3つのチャネルのいずれも持たずに`dynamic_return` / `narrowing_facts`を登録するプラグインは、スナップショットを再利用不能にし、`--incremental`をフル解析へ格下げします。
- **値ダイジェスト（`Cache::ValueDigest`、`#1574`）:** 3つのチャネルはすべて値によってダイジェストされます。読み取り不能な値（Proc、IO、デフォルトproc付きHash、無名クラスインスタンス、循環構造）や例外を送出するフックはプラグインを不透明とマークし、`--incremental`出力で名指しされます。状態は単純な値、`Data`、`Struct`、例外、または通常のivarに保持してください ── `String`/`Array`/`Hash`上のivarや`extend`されたモジュールには置かないでください。
- **`--verify-incremental`:**陳腐化したフックをバイト不一致として表面化させます。

## キャッシュIDサンドボックス

`Plugin::Base#cache_for`は`id`を`Cache::Store::VALID_PRODUCER_ID = /\A[a-z][a-z0-9._-]*\z/`の範囲内で`plugin.<manifest.id>.<id>`に書き換えます。エントリーは`rigor check --cache-stats`内でプラグインごとに帰属されます。

## 境界と退去

- **単一マシン:** ADR-6に従い、キャッシュは単一マシン専用です。
- **LRU退去（ADR-54 WD3）:**プラグイン側プロデューサーエントリーは共有`Cache::Store`（`cache.max_bytes`デフォルト: 256 MB;無制限なら`null`）に存在し、`rbs.*`エントリーと並んで`#evict!`経由でmtimeにより刈り取られます。`--clear-cache`はすべてのエントリーを消去します。
