---
title: "プラグイン契約"
description: "rigortype/rigor docs/internal-spec/plugin.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin.md"
sourcePath: "docs/internal-spec/plugin.md"
sourceSha: "3c9e0f0a7c3ac4a346403be5cc6eb31ab941051132939273bce8ffc6cb6e18da"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **規範的**。登録、ライフサイクルフック、`Manifest`、`Services`、`Registry`、トラスト/I/O（`TrustPolicy`、`IoBoundary`）、およびキャッシュプロデューサーに関するプラグイン作者とホストの契約を固定します（[ADR-2](../../adr/2-extension-api/);矛盾時はADR-2が拘束します）。ドリフト固定されたネームスペースは[`public-api.md`](../public-api/)にあります。

## 登録 ── `Rigor::Plugin`

- `register(plugin_class)` ── `Rigor::Plugin::Base`サブクラスを登録するためgemロード時に呼び出されます。プロセスグローバルかつmutexガードされており、同じクラスの再登録はno-opである一方、同じ`id`で異なるクラスを登録すると`Rigor::Plugin::LoadError`を送出します。
- `registered_for(id)` / `registered` ── マニフェストIDによるルックアップ / 凍結された`{ id => class }`スナップショット。
- `unregister!(id = nil)` ── テスト専用リセット（`require`はプロセスごとに1回だけ実行されるため、ローダーはプロセスグローバルなgem→idメモを保持します）。

## `Rigor::Plugin::Base`

### ライフサイクルとファイル全体フック

- クラスレベルの`manifest(**fields)`は凍結されたマニフェストを1回宣言します。`#manifest`はクラスに委譲します。
- `#initialize(services:, config: {})`はservicesと`manifest.config_defaults.merge(user_config)`（凍結済み）を格納します。
- `#init(services)` ── 任意のセットアップフック（デフォルトはno-op）。
- `#prepare(services)` ── ファイルごとの解析前に、トポロジカルな`consumes:`順でプラグインインスタンスごとに1回呼び出されるプロジェクト全体の事前パス（デフォルトはno-op）。
- `#diagnostics_for_file(path:, scope:, root:)` ── ファイル全体のフォールバックフック（デフォルト`[]`;ノードスコープのチェックには`node_rule`を優先してください）。返された診断には`source_family: "plugin.<manifest.id>"`がスタンプされます。
- `#parse_source(source, path: nil)` ── `configuration.target_ruby`向けにRubyソースをパースし、`Prism::ProgramNode`を返します（`target_ruby`で拒否された場合は`nil`）。マジックコメントのエンコーディングまたはUTF-8を使用し、ファイルを読み取りません。プラグインは`Prism.parse`の代わりにこれを使用すべきです（SHOULD）。
- `#template_units_for_file(path:, source:)` / `#template_units_pass_started` ── ティアDテンプレート変換; [`macro-substrate.md`](../macro-substrate/#テンプレート単位--templateunit)で規定。

### ノードスコープのルール（`node_rule` / `node_file_context`）

- `node_rule(node_type) { |node, scope, path, file_context, context| ... }` ── `Prism::Node`サブクラスに対するチェックを登録します。エンジンは各ファイルを1回歩き（`Prism::DefinedNode`オペランドをスキップ）、宣言順にディスパッチします（`#node_rule_diagnostics`が単一プラグインテストのエントリー）。
- `node_file_context { |root, scope| ... }` ── `file_context`（第4ブロック引数）を返す任意のファイルごとの事前パス。ファイル横断の状態は`#prepare` + `services.fact_store`に置きます。
- `context`（`Rigor::Plugin::NodeContext`）は`#ancestors`（最外側が先頭、nodeを除外）、`#enclosing_def`、`#enclosing_module`、`#enclosing_block(name)`を公開します。末尾のブロックパラメータは任意です。

### 実行スコープおよび有位置の開示

- `#disclose_once(key, message:, severity: :info, rule: "load-error")` ── ロードされた設定ファイルの`1:1`に1つの実行スコープ通知を出力し、ワーカー間で`(plugin_id, key)`によって重複排除し、`(registry_position, key)`でソートします。常に`nil`を返します。
- `#emit_once(key, diagnostics)` ── 凍結されMarshalクリーンな`Diagnostic`の有位置バッチを実行ごとに1回出力します（先登録勝ち; `#disclose_once`と`#emit_once`間で`key`を共有すると`ArgumentError`を送出）。ファイル数ゼロの`--incremental`再チェックでは再生されません。

### 作者向けヘルパー

| メソッド | 目的 |
| --- | --- |
| `#diagnostic(node, path:, message:, severity: :error, rule: nil, location: nil)` | 1始まり`line` / `column`（デフォルトは`node.location`）を持つ`Diagnostic`を構築。プラグインは`source_family`を設定してはなりません（MUST NOT）。 |
| `#diagnostics_for(violations, path:, node: nil)` | `#message`（および任意の`#node`、`#location`、`#severity`、`#rule`）に応答するオブジェクトを`#diagnostic`経由でマップ。 |
| `Base.suggest(name, candidates)` | `DidYouMean::SpellChecker`による最近接候補の提案、または`nil`。 |
| `#read_fact(plugin_id:, name:)` | nil包含のインスタンスごとのメモ付きで`services.fact_store`から読み取り。 |
| `Base.ffi_binding_recognizer(name, &block)` / `.ffi_binding_recognizers` | `rigor-ffi`認識器（recognizer）用のクラスレベルDSLフック（[ADR-30](../../adr/30-rigor-ffi-plugin-shape/)）。 |

### 戻り値型およびナローイングフック

- **`dynamic_return(receivers: nil, methods: nil, file_methods: nil) { |call_node, scope| Type | nil }`** ── 少なくとも1つのゲートが必要（配列または`#prepare`後に解決される`-> { ... }`呼び出し可能オブジェクト; `receivers:`はインスタンスキャリアに`"Widget"`、シングルトンに`"singleton(Widget)"`をサポート）。静的`methods:`のないルールは名前のないノード（`&:sym`、複合代入）も受け取ります。最初の非`nil`回答が勝ち、RBS戻り値を黙って置き換え（`overrides_rbs:`が意図的なオーバーライドを文書化）、そのサイトでの`call.undefined-method`を抑制します（`call.wrong-arity` / `call.argument-type-mismatch`は引き続きRBSに対して検証されます）。
  - `optimistic_nil_free(type)`（`Plugin::OptimisticReturn`）を返すと、`Prism::CallNode`サイトに`OptimisticOrigin::PLUGIN_NIL_FREE`をマークします（`rigor sig-gen`に`| nil`を追加させない点を除き`%a{implicitly-returns-nil}`と同様）。
  - `#dynamic_return_admits?`はエンジンゲートであり、プラグインはオーバーライドしてはなりません（MUST NOT）。
- **`narrowing_facts(methods:) { |call_node, scope| facts | nil }`** ── `call_node.name`でゲートされた戻り後ナローイングファクトを供給します（[ADR-80](../../adr/80-narrowing-facts-rename/)）。

### 到達可能性とメンバー列挙

- **`:reachability_roots`**（[ADR-102](../../adr/102-unused-code-reachability-report/)）: 解析対象コード外から呼び出されるフレームワークエントリーポイントの修飾定数名の`Array<String>`として`#prepare`で公開されます。動的ターゲットを推測するより控えめに供給してください。
- **`:reachability_references`**: 非定数クラス参照の`Array<{ name: String, role: :production | :test | :task | :config }>`として`#prepare`で公開されます。
- **`#declared_members`**: `rigor lens`によって呼び出される（`check`では呼ばれない）任意のフックで、`Array<{ name: String, kind: Symbol, type: Rigor::Type | nil }>`を返します（意図的に動的なメンバーには`Type::Combinator.untyped`、回答なしには`nil`）。

### 引数リテラル ── `Rigor::Source::Literals`

`#unescaped`経由でリテラルSymbol/Stringノードを抽出するパブリックヘルパー（`module_function`群;非リテラルや不正なエンコーディングでは`nil`）:

- `.symbol(node)` / `.symbol_name(node)` ── `:sym`のみ → `Symbol` / `String`。
- `.symbol_or_string(node)` / `.symbol_or_string_name(node)` ── `:sym`または`"str"` → `Symbol` / `String`。
- `.symbol_named?(node, name)`、`.symbol_arguments(call_node)`、`.symbol_arg(call_node, index)`。

### ターゲットライブラリ呼び出し（[ADR-39](../../adr/39-plugin-target-library-invocation/)）

- `Rigor::Plugin::Inflector`: `underscore`、`camelize`、`singularize`、`pluralize`、`classify`、`tableize`を`ActiveSupport::Inflector`に委譲します（到達不能時は例外を送出）。
- `Rigor::Plugin::Isolation.call(feature:, receiver:, method:, args:)`: 純粋なターゲットライブラリメソッドを`process`（デフォルトの永続forkワーカー）、`none`（インプロセス）、または実験的`ruby_box`（Ruby #22260に対する`BoxProbe`でゲート）経由で実行します。`RIGOR_PLUGIN_ISOLATION`（優先）または`.rigor.yml`の`plugins_io` / `plugins_isolation:`で設定します。

### ケイパビリティカタログ（`rigor plugins --capabilities --format json`）

`schema_version: 1`、`mode: "capabilities"`、`configuration`、およびロード済みプラグインごとの宣言的ゲート（`id`、`gem`、`version`、`node_rule_types`、`dynamic_return_receivers`、`narrowing_facts_methods`、`produces`、`consumes`）を出力します。

## `Rigor::Plugin::Manifest`

`manifest(...)`経由で宣言される、凍結され深く`Ractor.shareable?`な値オブジェクト。`#validate_config(config)`はエラー文字列を返します（非空 → `LoadError`）。

**コアフィールド:** `id`（`/\A[a-z][a-z0-9._-]*\z/`）、`version`（空でない`String`）、`description`（`String?`）、`config_schema`（`:string`、`:boolean`、`:integer`、`:array`、`:hash`、`:any`をサポートする`{ String => Symbol | { kind:, default: } }`; `Manifest#config_defaults`は構築時に`kind:`に対してデフォルト値を検証）。

**拡張フィールド:**

| フィールド | 目的 |
| --- | --- |
| `target_gems` | モデル化する`Gemfile.lock` gem名（ADR-96;空配列 = gemをモデル化しない）。 |
| `produces`、`consumes` | トポロジカルロード順を駆動するプラグイン横断`FactStore`名 / `{ plugin_id:, name:, optional: }`（ADR-9）。 |
| `signature_paths` | 環境にマージされるgem相対RBSディレクトリ（ADR-25）。 |
| `owns_receivers` | ディスパッチルーティングのために所有するクラス階層（ADR-10依存関係ソース推論を拒否）。 |
| `rbs_complete_ancestors`、`rbs_complete_extends` | サブクラスをRBS既知としてマークすることなくサブクラス/extend呼び出しを橋渡しする完全RBS宣言付きクラス/モジュール（ADR-43;より近いソース`def`でシャドウされる）。 |
| `open_receivers` | `call.undefined-method`（および継承されたアリティ/引数不一致）から免除される非有界レシーバークラス。 |
| `type_node_resolvers` | `#resolve(node, scope) -> Type::Base \| nil`をオーバーライドする`Plugin::TypeNodeResolver`インスタンス（ADR-13）。 |
| `protocol_contracts` | パススコープの振る舞い契約（`path_glob`、`method_name`、`singleton`、パラメータ/戻り値型、`severity`; ADR-28）。 |
| `source_rbs_synthesizer` | 環境構築時にRBSを合成する純粋な`#call(path) -> String?`（未注釈の戻り値は`%a{rigor:v1:inferred-return}`を使用しなければならない（MUST）、ADR-93）。 |
| `block_as_methods`、`heredoc_templates`、`trait_registries`、`nested_class_templates` | ADR-16 / ADR-36マクロ基板キャリア（[`macro-substrate.md`](../macro-substrate/)）。 |
| `template_globs` | `#template_units_for_file`用のプロジェクト相対glob（絶対パス/`..`は拒否）。 |
| `hkt_registrations`、`hkt_definitions` | 軽量HKT登録（ADR-20）。 |
| `additional_initializers` | 書き込み前nilチェック用にivarをシードする`{ receiver_constraint:, methods:, block_methods: }`（ADR-38）。 |
| `per_invocation_classes`、`per_invocation_non_action_macros` | アクションスコープのivar書き込み許容（[ADR-125](../../adr/125-per-invocation-classes/)）; `per_invocation_non_action_macros`には空でない`per_invocation_classes`が必要。 |
| `effect_root`、`effect_labels`、`effect_attributions`、`effect_edges`、`effect_entry_points`、`effect_ancestry` | エフェクトシステム貢献（[ADR-103](../../adr/103-effect-labels/); [`effect-summaries.md`](../effect-summaries/)）。`effect_root`、`discharge: true`、および`effect_ancestry`はバンドルされたファーストパーティプラグイン（`FirstParty.bundled?`）に制限; `EffectAttribution`は空でない`why:`を要求; `EffectEdge`の`target:`は`:activerecord_callbacks`、`:perform_now`、または`:mailer_body`。 |

## `Rigor::Plugin::Services`、`Registry`、および`LoadError`

- **`Services`**（凍結DIコンテナ）: `reflection`（`Rigor::Reflection`）、`type`（`Rigor::Type::Combinator`）、`configuration`、`cache_store`（`Cache::Store?`）、`trust_policy`（`TrustPolicy`）、`fact_store`（`Plugin::FactStore`）、さらに`#io_boundary_for(plugin_id)`。
- **`Registry`**（`Loader.load`からの読み取り専用スナップショット、`Runner#plugin_registry`として公開）: `#plugins`、`#ids`、`#find(id)`、`#load_errors`、`#empty?`、`#any_load_errors?`。
- **`LoadError`**: `plugin_ref`、`cause_class`、`resolved_path`を運ぶパブリック例外。

## トラストおよびI/Oポリシー（`TrustPolicy` & `IoBoundary`）

プラグインはユーザーが設定した信頼済みgemであり、生の`File.read` / `Net::HTTP`による敵対的バイパスはスコープ外です（`spec/docs/plugin_io_boundary_spec.rb`が`plugins/*/lib`内の生I/Oをフラグ付けします）。`IoBoundary`を使用することでポリシーが強制され、キャッシュ無効化に供給されます。

### `Rigor::Plugin::TrustPolicy`

`TrustPolicy.for_configuration`経由で実行ごとに1回導出される凍結値オブジェクト:

- `trusted_gems`: `.rigor.yml`の`plugins:`からのソート済みgem名。
- `allowed_read_roots`: プロジェクトルート（CWD）、`signature_paths`、ロード可能な信頼済みgemの`full_gem_path`、および`plugins_io.allowed_paths`（すべて`File.expand_path`で正規化、`realpath`なし）。
- `network_policy`: `:disabled`（デフォルト）または`:allowlist`。
- `allowed_url_hosts`: `:allowlist`時に有効なソート済み小文字ホスト名。
- 述語: `#allow_read?(path)`、`#network_allowed?`、`#allow_url?(url)`（HTTPS + 許可リストホスト）、`#gem_trusted?(name)`、`#to_h`。

### `Rigor::Plugin::IoBoundary`と`AccessDeniedError`

プラグインが読み取り、一覧表示、またはプローブするすべてのプロジェクトファイルは`#io_boundary`（または`watch:`）を通らなければなりません（MUST）:

| メソッド | 挙動と記録されるキャッシュエントリー（[`cache.md`](../cache/)） |
| --- | --- |
| `#read_file(path)` | パスを検証（拒否時は`AccessDeniedError :read_outside_scope`）、バイト列を読み取り、`:stat` `FileEntry`（`ENOENT`/`ENOTDIR`時は`FileEntry.absent`;他のエラーは未記録のまま伝播）を記録。 |
| `#file?(path)` / `#directory?(path)` | 例外を送出せず真偽値を返す;ポリシー許可時は`:exists` `FileEntry`（`present`、`absent`、または種類不一致時は何も記録せず）を記録。 |
| `#list_directory(path)` / `#list_directory_kinds(path)` | エントリー（または`{ path => lstat_kind }`）を返す;許可時は`path/*`上の`:stat` / `:kinds` `GlobEntry`を記録。 |
| `#glob(root, pattern)` | `root`内のメタ文字をエスケープ; `..`、波括弧、またはバックスラッシュを拒否（`:read_outside_scope`）; `(root, pattern)`上の`:names` `GlobEntry`を記録。ファイル内容に依存する呼び出し元は各一致に対して`#read_file`も呼ばなければならない（MUST）。 |
| `#open_url(url)` | `AccessDeniedError`（`:network_disabled`、`:invalid_url_scheme`、`:host_not_allowed`、`:http_error`、`:request_timeout` 10秒、`:body_too_large` 10 MB）を送出するか、HTTPS GETを実行して決してフレッシュでない`ConfigEntry`を記録。 |
| `#cache_descriptor` / `#replay(descriptor)` | 蓄積された行をスナップショット;ディスクI/Oなしで保存済み行を再生（内容行は存在行に優先;既存の内容/glob行を上書きしない）。 |

`IoBoundary`経由のインクリメンタル/キャプチャ読み取り（`#open_url`を除く）はアクティブな解析対象ファイル（`plugin_reads`）に帰属します。

## キャッシュプロデューサー（`.producer` / `#cache_for`）

- **`Base.producer(id, watch: nil, serialize: nil, deserialize: nil, generation_cap: :unbounded, &block)`**: 保存IDが自動的に`plugin.<manifest.id>.<id>`とプレフィックス付けされる（`Cache::Store::VALID_PRODUCER_ID`に一致）キャッシュ済みプロデューサーを登録します。
  - キャッシュミス時にのみ`instance_exec(params)`経由で実行されます;すべての出力をその戻り値で返さなければなりません（MUST）（ヒット時は副作用をスキップ）。
  - `watch:`は静的な`[[roots, pattern, ...]]`または`Proc`（`cache_for`時に`instance_exec`される）を受け取り、`:stat` `GlobEntry`行を出力します。
  - `generation_cap:`のデフォルトは`Cache::Store::UNBOUNDED_GENERATIONS`です;プロジェクト全体のプロデューサーは小さな正の整数を選ぶべきです（SHOULD）。
  - `serialize:` / `deserialize:`のデフォルトは`Marshal.dump` / `Marshal.load`です。
- **`#cache_for(producer_id, params: {}, descriptor: nil)`**: `Cache::Store#fetch_or_validate`に裏付けられた呼び出し可能オブジェクトを返します（`services.cache_store`が`nil`のときはバイパス）。
  - **キーディスクリプタ:** `PluginEntry(id, version, config_hash)` + `engine-source` + `project-parse` + 任意の`descriptor:`追加要素 + `params:`（プラグイン横断`read_fact`のコンシューマーは消費したファクトのダイジェストを`descriptor:`に畳み込まなければなりません（MUST））。
  - **依存関係ディスクリプタ:**計算後に`#io_boundary` + `watch:` globからキャプチャされ、ヒット時に`on_hit:`経由で`#io_boundary`へ再生されます。
- **`#producer_value(id, params: {})` / `#producer_error(id)`**: `StandardError`を`#producer_error`にレスキューする便利メモ（nil包含）。
- **`#incremental_state_fingerprint`**（[ADR-88](../../adr/88-incremental-plugin-fact-soundness/)）: `fact_store`または`.producer`でカバーされないファイル横断プラグイン状態を表すMarshalクリーンな値ダイジェストを返す任意のフック（ファイル単位のプラグインは安定したセンチネル文字列を返します）。3つすべてを省略すると、`--incremental`はそのプラグインを不透明として扱います。

## 設定、解決、分離、および共有可能性

- **`.rigor.yml`:** `plugins:`は素のgem名または`{ gem:, id:, enabled: true, config: {} }`を受け付けます。`plugins_io:`は`{ network: disabled|allowlist, allowed_url_hosts: [], allowed_paths: [] }`を設定します。
- **バンドル解決（[ADR-93](../../adr/93-default-rbs-inline-ingestion/)）:** `<engine root>/plugins/<gem>/lib/<gem>.rb`が存在するとき、ローダーは絶対パスでそれをrequireし、`<engine root>/plugins/*/lib`を`$LOAD_PATH`の先頭に追加します（トリミングされたシングルバイナリビルドはgem `require`にフォールバック）。
- **失敗の分離:**各プラグインの`require` / `#manifest` / `#prepare` / ルール実行は、失敗を`:plugin_loader` `runtime-error` / `load-error`診断（ロードされた設定ファイル上の`1:1`）として隔離し、実行を継続します。
- **ワーカー共有可能性（[ADR-15](../../adr/15-ractor-concurrency/)）:** `Manifest`とすべてのネストされたキャリアは深く凍結され`Ractor.shareable?`でなければなりません（MUST）。ワーカーは`Plugin::Blueprint`（`class_path`、ディープコピーされた共有可能`config`）から新しいプラグインインスタンスを具体化し、ワーカーごとに`#init` / `#prepare`を実行します。（`Environment::Reflection`は凍結されていますが`Ractor.shareable?`ではないため、ワーカーは`Cache::Store`から再構築します。）
