---
title: "推論エンジン"
description: "rigortype/rigor docs/internal-spec/inference-engine.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/inference-engine.md"
sourcePath: "docs/internal-spec/inference-engine.md"
sourceSha: "aad4df97ed1344325b81459d95d061a24cf560e7886451b901f52d468d58f757"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-31T07:19:10Z"
translationStatus: "translated"
sidebar:
  order: 3050
---

Rigorの型推論エンジンの規範的契約（contract）を規定します: `Rigor::Scope#type_of(node)`、不変`Scope`<ruby>規律<rp>（</rp><rt>discipline</rt><rp>）</rp></ruby>、フェイルソフト`Dynamic[top]`、ディスパッチ、ナローイング（narrowing）、および環境ロード境界。[`docs/type-specification/`](../../type-specification/)および[`internal-type-api.md`](../internal-type-api/)のエンジン側の対になる仕様です。観測可能なRubyの挙動について[`docs/adr/4-type-inference-engine.md`](../../adr/4-type-inference-engine/)がこのドキュメントと矛盾する場合は、このドキュメントが拘束します。

## スコープ

このドキュメントが拘束するもの:

- `Rigor::Scope#type_of(node)`のシェイプ（shape）、純粋性、安定性。
- 不変`Scope`規律および`DiscoveryIndex`契約。
- 未認識のASTノードおよび仮想ノードに対するフェイルソフトポリシー。
- 環境ロード境界（どのサーフェス（surface）が利用可能でなければならず（MUST）、何が変更されてよいか（MAY））。
- 楽観的読み取りマーク（`OptimisticOrigin`）およびそれを保持する形式、束縛、ストア。

このドキュメントが拘束**しない**もの:

- `Rigor::Scope`の内部データ構造（公開サーフェスと観測可能な不変性が維持される限り）。
- `Rigor::Inference::ExpressionTyper`内部のビジターやパターンマッチ戦略。
- 認識されるPrismノードの完全なカタログ（情報提供として[ADR-4](../../adr/4-type-inference-engine/)で追跡。ただし`OptimisticOrigin`の全域リゾルバを除く）。

## `Scope#type_of(node)`の契約

`Rigor::Scope#type_of(node)`は純粋なクエリでなければなりません（MUST）:

- レシーバースコープのどのフロー状態フィールド（`locals`、`ivars`、`cvars`、`globals`、`fact_store`、`self_type`、ナローイングマップ）も、それらを通じて到達可能などのオブジェクトも変更してはならず（MUST NOT）、解析器の他の場所で永続的な状態変更を引き起こしてはなりません（MUST NOT）。
- 同じ`(scope, node)`ペアは、同じ環境入力の下で1回の実行内の呼び出しにわたって構造的に等しい`Rigor::Type`結果を生成しなければなりません（MUST）（特に注記がない限りスレッドごと）:
  - ユーザーメソッド再帰ガード、その[ADR-55](../../adr/55-recursive-return-precision/)不動点サマリー、アンロール燃料、および一時イベントログ。
  - インストールされた`return`、暫定return、`next`、`break`、`break`値、および`retry`シンク。
  - 呼び出しサイトのyield値および転送引数フレーム。
  - スレッド化されたブロック本体フラグおよびリフレクティブivar反復深度。
  - アクティブなキー存在ガードウォーク。
  - `optimistic_origins`（`Scope`経由で到達し、型に読み戻される）。
  - タイパー自身のスレッド化された`@operand_types`テーブル（インスタンス状態）。
- タイパーの`tracer:`は入力では**ありません**: イベントを記録し、結果を変更してはならない（MUST NOT）（§ [フォールバックトレーサー](#フォールバックトレーサー)）ため、計算をスキップするキャッシュはトレーサーが接続されている間はオフのままにしなければなりません（MUST）。
- スコープ同一性とノードでキー付けされたキャッシュは、すべての環境入力を考慮しなければなりません（MUST）。`LoopValueRecord`とinjectアキュムレータレコードはADR-55サマリー生成でキー付けされます（[#2767](https://github.com/rigortype/rigor/issues/2767)）が、インストールされたフレームではキー付けされません（[#2842](https://github.com/rigortype/rigor/issues/2842)）。
- クエリは[`internal-type-api.md`](../internal-type-api/)に従って`Rigor::Type`を返さなければなりません（MUST）— 決して`nil`を返さず、未サポートノードで例外を送出せず、Prismオブジェクトを露出しません。
- レシーバーは`Rigor::Scope`インスタンスでなければなりません（MUST）（生のHash/Arrayは不可）。`node`は`Prism::Node`または`Rigor::AST::Node`（§ [仮想ノード](#仮想ノード)）でなければならず（MUST）、未認識の具象クラスはフェイルソフトポリシーに従わなければなりません（MUST）。

### `TypingState`スロットとメモ監査（[ADR-129](../../adr/129-type-of-result-memo/)）

ADR-129 WD1は環境入力を4種類のいずれかの`Rigor::TypingState`スロットとして宣言します:

| 種類 | セマンティクス | 例と注記 |
| --- | --- | --- |
| **Frame** | `State#with`経由で動的エクステントに対してインストールされ、終了時に復元され、インストール中はフリーズされる。 | コンテナがその場で変更されるとき（ジャンプシンク、リトライフレーム、キー存在ウォーク。各変更はResourceタッチ）は`contents: :resource`を、コンテナがバインドされたTableストアのとき（self呼び出しレコーダー）は`contents: :table`を宣言。外延的`memos:`を保持してもよい（タッチなし）。 |
| **Table** | キャプチャが開いている間に読み取りと書き込みがジャーナルされるキー付きストア。`bound`テーブルは`equal?`で比較される`[store, key]`でキー付けされる。 | 5つの`Scope`サイドテーブル（読み書きは`Scope`経由のみ。新しい本体スコープにストアを渡すことはエントリー読み取りではない）、`effects_calls`、`self_call_misses`、`dependency_reads`、`LoopValueRecord`（`WeakKeyMapEntries`）、戻り値メモ（`computed:`）。 |
| **Resource** | 消費、その場での書き換え、または差分としての読み取りが行われる。1つでもタッチすると開いているすべてのキャプチャを拒否する。 | エフェクトのファイルごとルート、`dependency_reads`サスペンドカウント、キャプチャスタック（ID決定Resource）、`Plugin::IoBoundary.attribute` / `Analysis::RunDisclosureCredit.attribute`（[#2814](https://github.com/rigortype/rigor/issues/2814): 呼び出し側とインストール側の両ファイバーにタッチ）。 |
| **Memo** | 外延的キャッシュ。各スロットが`MemoAudit.check`ラベル（`audit:`）を宣言する。 | `spec/rigor/typing_state_memo_audit_spec.rb`でピン留め。ミスは`State#memo_miss` / `MemoAudit.key_audit`を通過。 |

追加の`TypingState`契約:

- **G1′ Frame宣言（ADR-129 WD5）:**すべてのFrameは`witness:`（`spec/fixtures/typing_state_witnesses/`配下のフィクスチャ）、`typing_unreachable: true`、`typing_never_reads: true`、`memo_shut_while_installed: true`のうちちょうど1つを宣言しなければなりません（MUST）。`RIGOR_MEMO_AUDIT`オン時、`ExpressionTyper#type_of`は後ろ3つを`TypingState::FrameAudit`上で`MemoAudit::Mismatch`としてアサートします（オフ時: `type_of`ごとに`MemoAudit.enabled?`呼び出し1回）。
- **キャプチャとリプレイ:**各Tableはエントリープロトコル（`entries:`、デフォルト`TypingState::StoreEntries`）を宣言します。`State#slices`はレコードを読み取りスライス（slice）（計算の書き込み前の読み取り。スルー読み取り`ABSENT`は書かれた値を運ぶ）と書き込みスライスに分割します。`State#stale_read`はそのテーブルが同一性により観測したものを保持しなくなった最初の読み取りを見つけます。`State#open_priors`は各エントリーの最初の置換値を記録し、`State#replay`は書き込みをジャーナルします。`Scope#with_isolated_side_tables`はログなしで5つのストアすべてをコピーします（キャプチャ外のMemo背後で`KeyPresenceGuard`のみが使用）。
- **ミスとキャリー監査:** `State#memo_miss`はミスがいずれかのTableエントリーを書いた場合、開いているすべてのキャプチャを拒否します（`LoopValueRecord.miss`は自身のテーブルを埋めて別のテーブルを書いた場合にのみ拒否）。`MemoAudit.key_audit`の下で、ミス中に読まれたFrameがそのキー（`State#key_frame` / `#key_state_id`）に運ばれず、自己インストールされず、入口で強制されず、既知のギャップとして名指しされていない場合は`MemoAudit::KeyMismatch`を記録します。ADR-46記録の下で、再計算がヒット時に省略された依存関係読み取りをファイリングした場合、`MemoAudit.check`は`MemoAudit::CarryMismatch`を記録します（[`cache.md`](../cache/) §「キャリングキャッシュ」）。
- **State ID:**すべてのインストールは終了時に復元されるスレッドごとの新しいstate IDを取得します（ID決定Resourceが書き換えられない限り）。`TypingState::ElideId#elide_id`（`RIGOR_TYPE_OF_SHADOW_ELIDE=1`で有効）は`equal?`な値を再インストールするときIDを不変に保ちます。
- **閉包、シャドウ、障害、到達可能性ゲート:**
  - `spec/rigor/typing_state_closure_spec.rb`（G3）: 非`TypingState`のスレッドごと／モジュール／弱マップ状態に対するデフォルト拒否（`TypingState`、プロセスカウンタ／スイッチ、純粋なプロセスワイドメモ、および宣言されたResource出力シンクを許可リスト化）。
  - `Rigor::TypeOfMemo`: `RIGOR_TYPE_OF_SHADOW=1`は非リーフ`ExpressionTyper#type_of`（`@tracer`および`@operand_types`なし）をシャドウ実行し、本番出力、ライブテーブル、Resourceタッチを比較します。`TypeOfMemo.enable!(serve: true)`はスペック／監査でヒットを提供し（CLIでは決して提供しない）、`spec/rigor/type_of_memo_faults_spec.rb`（G1′）でピン留めされています。
  - `spec/rigor/typing_state_reachability_spec.rb`（G4）: `ExpressionTyper#type_of`中に`Scope`、`Environment`、またはスロット値から到達可能な未フリーズのオブジェクトは、`TypingState.store_field` Tableコンテナ、Memo/Resource保持（`TypingState.memo_field`または`memos:`）、または縮小中のラチェット内に存在しなければなりません（MUST）。

### サイドテーブルと原因付きコンストラクタ

- **助言的サイドテーブル**（[ADR-75](../../adr/75-dynamic-provenance/)/[ADR-82](../../adr/82-dynamic-provenance-wiring/)の`dynamic_origins`、[ADR-100](../../adr/100-static-diagnostic-family-and-void-origins/)の`void_origins`、[#653](https://github.com/rigortype/rigor/issues/653)の`plugin_typed_calls`、[#4145](https://github.com/rigortype/rigor/issues/4145)の`sequence_doubts`）: ASTノード上で同一性キー付けされ、`ExpressionTyper`と`MethodDispatcher`、および`sequence_doubts`の`&&`エントリー（[#4165](https://github.com/rigortype/rigor/issues/4165)）については`StatementEvaluator`によってその場で書き込まれ（`dynamic_origins`/`void_origins`とそれらの`&&`エントリーは後勝ち、`plugin_typed_calls`と`sequence_doubts`の文リストエントリーはセットのみ）、`Scope#==`と`Scope#hash`から除外され、型に読み戻されることは決してありません（`dynamic_origins`は`inherit_receiver_origin` / `rhs_origin`経由で派生ノードにコピーされ、`Effects::Collector.record_call`によって型を決めずに読み取られます）。`def`/クラス/呼び出し先本体スコープに渡されるのは`dynamic_origins`のみで、`ScopeIndexer::CensusScope.census_body_scope`は5つのテーブルすべてを共有します。
- **`optimistic_origins`**（`OptimisticOrigin`マーク）: 本体内で同一にスレッド化されますが、助言的では**ありません** — `ExpressionTyper#widen_optimistic_predicate_constant`、`OptimisticOrigin.resolve` / `.miss_answer`、分岐省略、`&&`/`||`、および`DefReturnTyper`によって読み戻されます。
- **原因付きコンストラクタ**（[#3553](https://github.com/rigortype/rigor/issues/3553)）: `Dynamic`を構築する新しいエンジンコードは`DynamicOrigin.untyped(cause, scope:, node:)`または`.dynamic(facet, cause, scope:, node:)`を使用しなければなりません（MUST）（`DynamicOrigin::CAUSES`外の原因では`ArgumentError`を送出）。`spec/rigor/inference/uncaused_dynamic_constructors_spec.rb`は残りの直接コンビネータ呼び出しを縮小中の`spec/fixtures/uncaused_dynamic_constructors.yml`にピン留めしています。`withheld_mutation_floor`（`withheld`扱いやすさ）、`untracked_loop_exit`（`engine_gap`、`break`スコープが名前の保持するものを示さないループの後の下限）、および`rigor coverage --protection`の`unattributed`フィールドは実験的なままです。

## 不変スコープ規律

`Rigor::Scope`インスタンスは不変でなければなりません（MUST）（構築時に`freeze`）。状態変更は明示的な遷移経由で新しいスコープを返さなければなりません（MUST）:

- `Rigor::Scope.empty(environment:)` — `Rigor::Environment`に紐づいた空のローカルと`FactStore`。
- `Rigor::Scope#with_local(name, type)` — `name`を再束縛し、`name`を対象とするファクト（fact）を無効化。
- `Rigor::Scope#local(name)` — 束縛された`Rigor::Type`または`nil`を返す。
- `Rigor::Scope#fact_store` — 不変の`Rigor::Analysis::FactStore`を返す。
- `Rigor::Scope#local_facts(name, bucket: nil)` / `#facts_for(target:, bucket: nil)` — バケットストレージを露出せずファクトをクエリ。
- `Rigor::Scope#with_fact(fact)` — `fact`が追加された新しいスコープを返す。
- `Rigor::Scope#join(other)` — 同一`Environment`が必要。**両方**のスコープに束縛された名前を`Type::Combinator.union(self.local(name), other.local(name))`で保持し、片側束縛の名前をドロップし（nil注入は`StatementEvaluator`の仕事）、`FactStore`ファクトを交差させる。
- `Rigor::Scope#environment` — 同じ`Rigor::Environment`インスタンスを返す。

### `FactStore`

`Rigor::Analysis::FactStore`は各`Scope`が運ぶ不変のファクトバンドルです:

- `FactStore.empty`は空のフリーズ済みストアを返し、`FactStore::Target.local(name)`はローカルターゲットを識別します。
- `FactStore::Fact`は`bucket`、`target`、`predicate`、`payload`、`polarity`、`stability`を運びます。認識されるバケット: `local_binding`、`captured_local`、`object_content`、`global_storage`、`dynamic_origin`、`relational`。
- `FactStore#with_fact(fact)`は構造的に等しいファクトを重複排除し、`#invalidate_target(target, buckets: nil)`は`target`に言及するファクトを削除し（任意で`buckets:`にスコープ）、`#join(other)`は双方に存在する構造的に等しいファクトを保持します。

### `DiscoveryIndex`（ADR-53トラックA）

すべての`Scope`はシード時に投入される単一の不変`Rigor::Scope::DiscoveryIndex`（フリーズ済み`Data`）を運びます。フィールドが`DiscoveryIndex`に属するのは、**どのフロー遷移もシードからそれを変更しないときに限ります**（[ADR-53](../../adr/53-scope-discovery-index-separation/)）。

- **不変性と伝播:** `DiscoveryIndex#with`経由で派生され、すべてのフロー遷移（`with_local`、`with_fact`、`join`、...）が参照で運び、`Scope#==`からは除外されます。`Scope`はADR-46依存関係計装を運ぶテーブルごとのリーダー（`user_def_for`、`superclass_of`、`includes_of`、`discovered_method?`、`data_member_layout`、`class_ivars_for`、...）を公開し、それが唯一の読み取りパスであり続けなければなりません（MUST）。`Scope#with_discovery(index)`が唯一のシード遷移であり、ネストされた本体スコープは親のインデックスを丸ごと継承します。
- **シードパス**（[#1614](https://github.com/rigortype/rigor/issues/1614)）: `Runner#project_scope_seed_tables`が参照シードです。`Protection::DiscoverySeed`と`ParameterInferenceCollector`は`Inference::ProjectSeedTables`を通じて構築しなければなりません（MUST）。ランナー専用テーブル（`run_generation`、`constant_sources`、`param_inferred_types`）は理由付きで`ProjectSeedTables::NOT_SEEDED`に列挙されなければなりません（MUST）。`spec/rigor/inference/project_seed_tables_spec.rb`がパリティを固定しています。`rigor sig-gen`（[#2300](https://github.com/rigortype/rigor/issues/2300)）は`ProjectSeedTables`上で全ファイルをインデックス化し（`SigGen::Generator#project_tables`）、`data_member_layouts`と`struct_member_layouts`をファイルごとに保持します（`Generator::PER_FILE_TABLES`）。
- **戻り値メモ世代とフレーム**（[ADR-84](../../adr/84-cross-file-return-memo-scoping/) WD2、[#720](https://github.com/rigortype/rigor/issues/720)、[#1125](https://github.com/rigortype/rigor/issues/1125)、[#2773](https://github.com/rigortype/rigor/pull/2773)）:
  - 複数ファイル実行（`Runner#run_analysis`、`SigGen::Generator#run`）は実行ごとに1つの`run_generation`トークンを発行し、すべてのファイルのベーススコープにシードし、実行終了時にバケットを解放します。
  - `SigGen::Generator`は`signed_returns`も設定します（[#4247](https://github.com/rigortype/rigor/issues/4247)）。実行が署名する呼び出し先の呼び出しは、その呼び出し自身の引数のフォールドがその戻り値を受理しないとき、すべてのパラメータを未知として呼び出し先の戻り値として型付けされます: `rigor check`はそこに書かれた宣言を読み取ります。シグネチャを得ない呼び出し先（トップレベル、デフォルトでprivate、`untyped`）は引き続きフォールドし、オーバーライド可能メソッドゲートが辞退するためにプロジェクトクラスがオーバーライドする呼び出し先も同様です。他のどの実行もこれを設定しません。
  - ユーザーメソッド戻り値メモはレシーバー、引数型、`:self`フォールド許可、yield型（またはADR-84 WD3ストアゲート）でキー付けされます。`ExpressionTyper.with_call_site_frame`はyield値と転送引数（`nil`のときも）をインストールし、リフレクティブivar反復深度を0にリセットし、終了時に3つすべてを復元します。例外: ブロック本体スレッド化抑制はキー付けもリセットもされず（[#2782](https://github.com/rigortype/rigor/issues/2782)）、フォールドが指数関数的再ウォークなしに1レベル下で止まるようにします。
- **実行スコープスレッドスロット**（[#2412](https://github.com/rigortype/rigor/issues/2412)、[#2399](https://github.com/rigortype/rigor/issues/2399)）: 実行スコープオブジェクトを保持するスレッドごとのメモは`run_scoped: true`が宣言された`TypingState`スロットでなければならず（MUST）、`Runner#run`、`Runner#evaluate_return_types`、および`SigGen::Generator#run`の`ensure`で`RunScopedSlots.release`によって解放されなければなりません。`spec/rigor/run_scoped_slots_spec.rb`はすべての非`TypingState`スレッドごとキーを固定しています。`ObjectSpace::WeakKeyMap`を代替として使用してはなりません（MUST NOT）（値を強参照で保持するため）。

#### コア`DiscoveryIndex`テーブル

| テーブル | 目的と主な注記 |
| --- | --- |
| `declared_types` | 宣言位置オーバーライド用の同一性キー付き`Hash[Prism::Node, Type]`。 |
| `class_ivars`、`class_cvars` | クラス全体のivar/cvarシード（スライス7フェーズ2および6）。 |
| `program_globals`、`program_global_seeds` | ファイル全体のグローバル書き込みおよび組み込み結合シード（[#1362](https://github.com/rigortype/rigor/issues/1362)）。 |
| `discovered_classes`、`discovered_class_sources` | 発見されたクラス／モジュールとその宣言ファイル（毎回の実行でシード）。 |
| `in_source_constants`、`constant_sources`、`published_constant_names`、`local_constant_names` | ファイル横断定数値、`#644`帰属（ADR-46記録実行のみ）、およびtruthiness保留集合。 |
| `discovered_methods`、`discovered_def_nodes`、`discovered_singleton_def_nodes`、`discovered_def_sources`、`discovered_singleton_def_sources`、`discovered_def_nestings` | インスタンス／シングルトンメソッド存在、AST defノード、ソース位置、および記録された`Module.nesting`チェーン。 |
| `discovered_method_visibilities`、`discovered_deferred_ranges` | インスタンスおよび`[:singleton, name]`可視性、遅延範囲行。 |
| `discovered_parameter_envelopes` | 位置アリティエンベロープおよびサーフェスマーク（[#992](https://github.com/rigortype/rigor/issues/992)）。 |
| `discovered_superclasses`、`discovered_includes`、`discovered_prepends`、`discovered_extends`、`unpositioned_mixins` | 祖先エッジ（検索順の`includes_of` [#1173](https://github.com/rigortype/rigor/issues/1173)、`prepends` [#1123](https://github.com/rigortype/rigor/issues/1123)、`extends` [#898](https://github.com/rigortype/rigor/issues/898)/[#915](https://github.com/rigortype/rigor/issues/915)）および未位置付けミックスインフラグ（ADR-119 WD7）。 |
| `discovered_global_write_census` | `Inference::GlobalWriteCensus`（[#1367](https://github.com/rigortype/rigor/issues/1367)）: `alias`グローバル、`write`/`to_str`/`to_int`/`method_missing`/`respond_to_missing?`/`respond_to?`/計算定義（`refine`内は別）、トップレベルミックスイン。読み取り不能ノードでフェイルクローズ。 |
| `discovered_surface_writes` | ADR-137 S1 `{file => [Scope::SurfaceWrite]}`行。 |
| `data_member_layouts`、`struct_member_layouts` | `Data.define` / `Struct.new`メンバーレイアウト。 |
| `param_inferred_types`、`run_generation`、`signed_returns` | ADR-67パラメータ推論テーブル、ADR-84実行トークン、`sig-gen`実行がどの呼び出し先に署名するか。 |

#### 兄弟メンバーと確実性（ADR-119 WD1、WD3、[#1562](https://github.com/rigortype/rigor/pull/1562)）

- 6つの兄弟メンバー（`possible_discovered_methods`、`possible_discovered_deferred_ranges`、`contested_discovered_def_nodes`、`contested_discovered_singleton_def_nodes`、`contested_discovered_method_visibilities`、`contested_discovered_parameter_envelopes`）が`DiscoveryIndex::SIBLINGS`内で基底メンバーとペアになります。
- `DiscoveryIndex#with`はペアを一緒の場合にのみ受け付けなければなりません（MUST）（そうでなければ`ArgumentError`）。`DiscoveryIndex.compact_pairs`は両半分が空のときにのみペアをドロップします。`spec/rigor/scope/discovery_sibling_pairing_spec.rb`がすべてのコピーパスを固定しています。
- フォールド規則: `possible_discovered_methods`は名前／側ごとに`P' = (P − C_f) ∪ (P_f − C)`（`C = member − P`）としてフォールドし、defノード、シングルトンdefノード、および可視性の係争は勝ったファイルに従い、エンベロープと遅延範囲はユニオンします。
- **`ScopeIndexer::Certainty.possible_nodes`**:
  - *Certain:*トップレベル文、確実な`class`/`module`/`class << self`の本体、確実なmeta-new定数書き込み／ファクトリー呼び出し、`rescue`なしの`begin`（本体 + `ensure`）、確実な呼び出しのレシーバー／引数（`private def x`）。
  - *Possible:* `if`/`unless`/`case`分岐／修飾子、ループ、`&&`/`||`の右辺、他のブロック／ラムダ、`BEGIN`/`END`、rescue修飾子、`rescue`付き`begin`全体。
  - 後の非`def`定義者（`attr_*`、リテラル`define_method`、`alias_method`、`alias`、またはシングルトン`remove_method`/`undef_method`/`class_eval`/`send`/`define_singleton_method`）は`def`を保持しつつスロットを係争します（`contested_discovered_def_nodes` / `contested_discovered_singleton_def_nodes`、[#1989](https://github.com/rigortype/rigor/issues/1989)、[#1936](https://github.com/rigortype/rigor/issues/1936)、[#2006](https://github.com/rigortype/rigor/issues/2006)）。
  - 可視性スロットはpossibleライター、`define_method`/`alias`置換（`[:replaced, x]`マークが後続ファイルでのクリアを防止、[#2013](https://github.com/rigortype/rigor/issues/2013)）、または不確実な素のトグル（`begin private end`、`(private)`、条件／ブロックトグル）で係争します。
  - 設定された`paths:`外で`require_relative`経由でのみ到達されたファイル（[#2021](https://github.com/rigortype/rigor/issues/2021)）は`Certainty.every_contribution`を使用し、最後にフォールドして既書き込みスロットをスキップします（`without_written_slots`）。

#### `unpositioned_mixins`（ADR-119 WD7）

`{class_or_module => {include: [names], extend: [names], bound: [segments]}}`はテーブルが順序を保証できないミックスインエッジにフラグを立てます:

- **リストされる条件:**直接宣言内のクラス本体または`class << self`本体の直接の文として以外で書かれたミックスイン（`def`内、ブロック、条件文、レシーバー形式`Base.include(M)` / `Base.prepend(M)` / `Base.send(:include, M)` [#1722](https://github.com/rigortype/rigor/issues/1722)、または名指し不能な引数と並んだもの）。`self.include`/`prepend`/`extend`および`:include`/`:prepend`/`:extend`付きのレシーバーなし/`self.` `send`/`public_send`/`__send__`は素の呼び出しにマップされます（[#2995](https://github.com/rigortype/rigor/issues/2995)）。
- **ワイルドカード`"*"`（未知順序）と`"?"`（未知モジュール）:**
  - 記録不能な呼び出し（`include helper`、`include(*MODS)`、`singleton_class.include M`、フックパラメータ`base.extend M` / `base.include M`、ミックスイン呼び出しを伴う`*_eval`/`*_exec`ブロック）は再形成された側に`"*"`をリストし、非定数引数とフックパラメータインスタンスミックスインは`"*"`の横に`"?"`をリストします（[#2991](https://github.com/rigortype/rigor/issues/2991)、[#2994](https://github.com/rigortype/rigor/issues/2994)）。
  - `class`/`module`/`class << self`/`def self.`本体内で1つ以上の追加引数を持つ計算された`send`/`public_send`/`__send__`は、到達可能な側に`"*"`と`"?"`をリストします（スコープローカルまたは単一代入リテラルArray `[:before_save].each` / `KINDS = ...` [#3006](https://github.com/rigortype/rigor/issues/3006), [#3024](https://github.com/rigortype/rigor/issues/3024)や非ミックスイン式展開がミックスイン名を除外しない限り）。
  - 定数バインドされた`include HELPER` / `include(*MODS)`（[#3582](https://github.com/rigortype/rigor/issues/3582)、[#3583](https://github.com/rigortype/rigor/issues/3583)）は本体内単一書き込みの非ルート定数束縛を解決し、`:bound`上に最初のセグメントを記録します。プロジェクトフォールドはトップレベル未満で宣言された任意の`:bound`セグメントを`:include`上の`"*"` + `"?"`に昇格させます。
- **コンシューマー義務:**
  - 順序依存リーダーは、所有者または辿られた祖先が読み取り側に何かをリストしている場合に辞退します。リストされた`ActiveSupport::Concern`はインクルーダーを推移的に汚染します。
  - `ResolutionChain::Builder`は、extendされたプロジェクトモジュールが`:include`上に`"*"`をリストし、かつ`self.extended`/`extend_object`またはインスタンス`included`/`append_features`/`prepended`/`prepend_features`/`inherited`を定義しているとき、インスタンスチェーン上に`:extend_hook`（`"*"`、モジュールの`:include`に`"?"`があれば`"?"`も）を追加します（[#1730](https://github.com/rigortype/rigor/issues/1730)）。`:extend_hook`はマスター順序にフォールバックすることなく`settle(unknown_for:)`に`:unknown`を返させ、`wildcard_mixin?`をtrueにします。シングルトンフックエッジは非汚染のままです（[#1592](https://github.com/rigortype/rigor/issues/1592)）。
  - extendsウォークは`self`ごとに1回であることが証明可能なリテラルイテレータブロック（リテラル上の`tap`/`then`、非空リテラルArray/Hash/Rangeイテレータ、正整数`times`/`upto`/`downto`）にのみ降ります。
  - 意図的にリスト外: 計算された`send(m, B)`、他オブジェクト上の呼び出し（`obj.extend`）、およびトップレベル`include Foo`（コンシューマーは`Object`の先で順序を信頼してはなりません（MUST NOT））。

#### `attr_*`、`Forwardable`、可視性、および`module_function`

- **`attr_*`（`ScopeIndexer#attr_macro`、[#2097](https://github.com/rigortype/rigor/issues/2097)）:**リテラルSymbol/String名を持つレシーバーなし、`self.`、または`send`/`public_send`/`__send__`は`discovered_methods`、`discovered_method_visibilities`、defノード置換、および（ライターでは）`class_ivars`（[#541](https://github.com/rigortype/rigor/issues/541)）にメンバーを記録します。
- **`Forwardable`（`Source::ForwardableDelegators`、[#2793](https://github.com/rigortype/rigor/issues/2793)）:** `def_instance_delegator(s)`、`instance_delegate`、`def_single_*`、`single_delegate`、および`def_delegator(s)` / `delegate`（`to:`なしの単一ハッシュ形式。`extend Forwardable`なしで`extend SingleForwardable`が先行する場合、または`class << self`内の場合はシングルトン）は`OPAQUE`エンベロープを記録します。アクセサを隠す計算名やsplatは`ENVELOPE_OPEN_NAMES_MARK`を記録します。インスタンス側のリテラル名は先行する`def`を置き換えます。
- **メソッド可視性（`discovered_method_visibilities`、[#1911](https://github.com/rigortype/rigor/issues/1911)、[#1819](https://github.com/rigortype/rigor/issues/1819)、[#1633](https://github.com/rigortype/rigor/issues/1633)、[#1984](https://github.com/rigortype/rigor/issues/1984)）:**
  - ファイルごとクラス本体ごとに`public`で開始。素の`private`/`protected`/`public`/`module_function`（レシーバーなし、`self.`、またはリテラル`send`/`__send__`）が現在のデフォルトを設定。インライン`private def x` / `private attr_accessor :x`とリテラルシンボル／配列形式は名指しされたスロットのみを設定。splatは先行スロットを係争しデフォルトを不確実にします。
  - シングルトン側（`[:singleton, name]`）: `def self.x`と（`K`内の）`def K.x`は常に`public`。`class << self`と`singleton_class.*_eval`/`*_exec`はインスタンス本体と同様に辿る。`private_class_method` / `public_class_method`はデフォルトを設定しない。`K.public_class_method(:x)`は`constant_receiver_candidates`に記録。非リテラル引数または`K.singleton_class`呼び出しは`[:singleton, :*]`を係争。シングルトンスロットはファイル横断の不一致で係争し、ファイルをまたいでクリアされることはありません（`fold_visibility_contests`）。
  - `DefinerResolution` `:visibility`はシングルトン呼び出しでシングルトンスロットを読み取ります（`module_function`遅延行が存在しないかインスタンススロットが係争されていない限り、`extend self`コピーのインスタンス可視性にフォールバック、[#2209](https://github.com/rigortype/rigor/issues/2209)）。`def.override-visibility-reduced`は`Scope#module_function_def?`をスキップし、`SourceArity`はインスタンス呼び出しでのみインスタンス可視性を読み取り、シングルトン`Known(:private)`では辞退します（[#1569](https://github.com/rigortype/rigor/issues/1569)、[#2059](https://github.com/rigortype/rigor/issues/2059)）。
- **`module_function`（`ModuleFunctionState`、[#1550](https://github.com/rigortype/rigor/issues/1550)、[#1968](https://github.com/rigortype/rigor/issues/1968)）:**
  - 名前付き`module_function :x`は、ネスト／非リテラル再束縛や`alias`/`undef`が介在しない限り、直前の直接`def x`を`discovered_singleton_def_nodes`にコピーします。
  - 素の`module_function`は素の`public`/`private`/`protected`がリセットするまでモードを有効化します（条件内／ブロック内／`rescue`/`else`内では不確実: シングルトンスロットは`possible:`と書かれ、`sig-gen`は`sig.skipped.uncertain-module-function`を出力）。自己extendエッジはリセットされません（[#526](https://github.com/rigortype/rigor/issues/526)）。
  - `sig-gen`は`ScopeIndexer.def_side`（[#2950](https://github.com/rigortype/rigor/issues/2950)）を使用し、`module M`内の`class << M`を`class << self`として読み取り（[#3155](https://github.com/rigortype/rigor/issues/3155)）、非字句selfレシーバー`def`と置換済みシングルトン`def`（`ReplacedSingletonDefs`）をスキップします。

#### `discovered_parameter_envelopes`（[#992](https://github.com/rigortype/rigor/issues/992)）

- `{class => {[kind, method] => Source::ParameterEnvelope | OPAQUE}}`をマップします。非`def`メソッド定義者（`alias`、`attr_*`、`define_method`、`Struct`/`Data`メンバー）は`OPAQUE`を記録します。`Source::ParameterEnvelope.merge`経由でマージします（`OPAQUE`が吸収）。
- **マーク:** `ENVELOPE_MODULE_MARK`、`ENVELOPE_DYNAMIC_MARK`（計算された定義者、`class_eval`、`send`、非定数ミックスイン）、`ENVELOPE_REFINED_MARK`（`refine Const`。`DiscoveryIndex.rewritten_surface?`が読み取り、`SourceArity`は無視[#1797](https://github.com/rigortype/rigor/issues/1797)）、`ENVELOPE_OBJECT_EXTENDED_MARK`（メソッド内`extend`、非`self` `singleton_class.prepend` [#1820](https://github.com/rigortype/rigor/pull/1820)、非定数レシーバーミックスイン[#3567](https://github.com/rigortype/rigor/issues/3567)）、`ENVELOPE_CLASS_MIXED_MARK` / `class_mixed_on_mark` / `ENVELOPE_CLASS_MIXED_VIA_KIND`（[#3581](https://github.com/rigortype/rigor/issues/3581)）、`ENVELOPE_CLASS_REACHED_MARK` / `hook_mixes_mark` / `hook_extends_mark` / `escaped_mark`（`ScopeIndexer::HookParameters`および`HookEscapes`、[#3761](https://github.com/rigortype/rigor/issues/3761)）。フレッシュなローカル（`Class.new(Page)`ではない`Module.new` / `Class.new` / `const_set` / リテラルArray/Hash）は何もマークしません。
- **プロジェクト全体ガード:** `ScopeIndexer#finalize_def_index`が`ENVELOPE_PROJECT_WIDE`を追加します。コンシューマーはそれなしにエンベロープを読み取ってはなりません（MUST NOT）。`Scope#parameter_envelopes_of`はクラスエッジ + `mark:<last segment>`を記録し、`SourceArity`は両側で`DefinerResolution`（`question: :arity`）に問い合わせます（[#1570](https://github.com/rigortype/rigor/issues/1570)、[#1607](https://github.com/rigortype/rigor/issues/1607)）。

#### `discovered_surface_writes`（[ADR-137](../../adr/137-surface-writes/) S1、[#3774](https://github.com/rigortype/rigor/issues/3774)）

- `{file_path => [[start_offset, line, verb, side, kind, target, payload]]}`（`Scope::SurfaceWrite`）、`ScopeIndexer::SurfaceWrites.rows`によってファイルごとに1回収集。
- フェイルクローズ（WD2）: 未認識レシーバー → `[:top]`、未認識名前／モジュール → `[:every]`、例外 → `Scope::SurfaceWrite::UNCLASSIFIED`。
- `Source::ReflectiveCall`をアンラップし、`binding`/`eval`/`local_variable_set`がないときは素の代入ローカルとフックパラメータを追跡し、字句クラス本体`def`/`alias`/`undef`、素の可視性、`refine`/`using`、`eval`、`private_constant`、非モジュールミックスインを省略します（WD6）。シードバンドルに乗り（`Cache::Descriptor::SCHEMA_VERSION` 23、`IncrementalSnapshot::SCHEMA` 58）、`rigor doctor`が`[:top] × [:every]`行を報告します。

#### 宣言ファクトゲート（[#1507](https://github.com/rigortype/rigor/issues/1507)）

`spec/rigor/declaration_facts/`配下の4つのスペック（および`spec/support/declaration_witness.rb`）が`DiscoveryIndex`を保護します:

1. **メンバークラス**（`spec/rigor/declaration_facts/member_classes_spec.rb`）: すべての`DiscoveryIndex`メンバーは`DiscoveryIndex::MEMBER_CLASSES`（`:set_valued`、`:single_valued`、`:typed`、`:syntactic`、`:run_state`、`:sibling`）に分類されなければなりません（MUST）。
2. **プロデューサー**（`producers_spec.rb`）: `lib/`および`plugins/*/lib/`配下の宣言ノード／キーワード／テーブルライターを`producers.yml`に固定（`RIGOR_REGENERATE_GATES=1`で`TODO`を追加）。
3. **受け入れセンサス**（`admission_census_spec.rb`）: テーブル所有者外の生のテーブル読み取り／コピーを`admission_census.yml`に固定。
4. **ウィットネス**（`spec/support/declaration_witness.rb`）: Ruby下で`spec/integration/fixtures/declaration_witness/`を実行し、`certain ⊆ runtime ⊆ certain ∪ possible`と`Module.nesting` / 可視性 / cvarの一致をアサート。

## フェイルソフトポリシー

`Scope#type_of(node)`が未認識の`Prism::Node`または`Rigor::AST::Node`に遭遇したとき、例外を送出してはならず（MUST NOT）、[`value-lattice.md`](../../type-specification/value-lattice/)の動的起源代数を保持しつつ`Type::Combinator.dynamic(Type::Combinator.top)`（`Dynamic[top]`）を返さなければならず（MUST）、`tracer:`が非`nil`のときは`FallbackTracer`イベントを出力しなければなりません（MUST）。スライスがノード種別のサポートを追加したとき、そのフェイルソフトフォールバックは除去されなければなりません（MUST）。

### フォールバックトレーサー

- `Scope#type_of(node, tracer: nil)`は任意の`tracer:`を受け取ります。`nil`のときはイベントは記録されず、戻り値型と`dynamic_origins`以外の追加アロケーションも発生しません。
- 非`nil`のとき、すべてのフォールバックは`Rigor::Inference::Fallback`値オブジェクト（`node_class`、`location`、`family` `:prism` | `:virtual`、`inner_type`、`origin`）付きで`tracer.record_fallback(event)`を呼び出します。
- `Rigor::Inference::FallbackTracer`は`Enumerable`を`include`し、`record_fallback(event)`、`events`（フリーズ済み順序付きスナップショット）、`empty?`、`size`、`each`を公開しなければなりません（MUST）。
- トレーサーは`type_of`の戻り値を変更してはならず（MUST NOT）、`Scope`上で公開されてはなりません（MUST NOT）。

## 仮想ノード

合成ASTノードは`Rigor::AST::Node`を`include`し、構築時に`freeze`され、構造的`==` / `eql?` / `hash`を実装し、`Prism::Node`の子と合成可能であり、解析器状態を運んではなりません（MUST）。

### `Rigor::AST::TypeNode`

- 単一の非`nil` `Rigor::Type`から構築可能。
- `Scope#type_of(Rigor::AST::TypeNode.new(t))`は変更、正規化、`Dynamic`ラップなしに`t`と構造的に等しい`Rigor::Type`を返さなければなりません（MUST）。

## メソッドディスパッチ境界

メソッドディスパッチは`Rigor::Type`インスタンス上に存在してはなりません（MUST NOT）。`Rigor::Inference::MethodDispatcher`が独立したディスパッチサーフェスです:

```ruby
Rigor::Inference::MethodDispatcher.dispatch(
  receiver_type:, method_name:, arg_types:,
  block_type: nil, environment: nil, call_node: nil, scope: nil
) #=> Rigor::Type or nil
```

- `dispatch_site(context)`が`CallContext`を受け取るエントリーポイントです（`dispatch`は`dispatch_site(CallContext.build(...))`に委譲）。双方は同一の結果と記録（`void_origins`、`rigor trace`）を生成しなければなりません（MUST）。
- `lib/rigor/inference/method_dispatcher/`外の呼び出し元は`CallContext#self_type_override`（`nil`）と`CallContext#public_only`（`false`）をデフォルトのままにしなければなりません（MUST）。
- `nil`の返却は「どのルールも一致しなかった」ことを意味し、呼び出し元（`ExpressionTyper`）がフェイルソフトフォールバックと`FallbackTracer`イベントを所有します。
- **ティア優先順位（最初の非`nil`が勝つ）:**
  1. `Type::BoundMethod`後方フォールド（`MethodFolding.try_backward`）
  2. 精密ティア: 定数フォールド、シェイプ認識（`ShapeDispatch`）、ファイルフォールド、カーネルフォールド、ブロックフォールド（`BlockFolding`、`HashTransformKeysFolding`）、`MetaIntrospection.meta_new`
  3. プラグイン戻り値型（return type）寄与（[ADR-2](../../adr/2-extension-api/)）
  4. HKT組み込み戻り値（[ADR-20](../../adr/20-lightweight-hkt/)）およびRigor静的リファインメントティア（例: ゼロ開始スライス[#3326](https://github.com/rigortype/rigor/issues/3326)）
  5. RBSバックエンドディスパッチ（`RbsDispatch`、継承解決アーム（a）–（c）を含む）
  6. [ADR-16](../../adr/16-macro-expansion/)合成メソッドティア（ティアB/C出力テーブル）
  7. [ADR-17](../../adr/17-monkey-patch-pre-evaluation/)プロジェクトパッチ済みメソッドティア（レシーバー自身のクラス、次にエイリアス再入）
  8. [ADR-10](../../adr/10-dependency-source-inference/)依存関係ソース推論ティア（`Dynamic[top]` + 動的起源マーク）
  9. 発見済みメソッドティア（[ADR-24](../../adr/24-self-method-call-resolution/)、[ADR-57](../../adr/57-self-call-return-adoption/): 本体のない発見済みメソッドに対して`Dynamic[top]`を返す。`user_def_for` / `singleton_def_for`が再型付け可能な本体を持つときは`CallLadder::UserMethod`が走るよう`nil`で辞退）
  10. プロジェクトパッチ済みメソッド祖先ウォーク（[#1708](https://github.com/rigortype/rigor/issues/1708)。`through_ancestors: true`、`scope:`必須、プロジェクトソースがメソッドを定義している所有者／ミックスインの手前で停止）
  11. [ADR-5](../../adr/5-robustness-principle/)合成スタブ型ティア（`Dynamic[top]`）
  12. ユーザークラス祖先フォールバック（`Object` / `Class`再試行。`Object`手前のコア／stdlib祖先上で宣言されたインスタンス名は辞退しなければならず（MUST）[#2196](https://github.com/rigortype/rigor/issues/2196)、係争／フックされていない限りプロジェクト`def`をシングルトンチェーンに持つ`Singleton`レシーバーでも辞退しなければならない（MUST）[#2284](https://github.com/rigortype/rigor/issues/2284), [#3373](https://github.com/rigortype/rigor/issues/3373), [#3450](https://github.com/rigortype/rigor/issues/3450), [#3451](https://github.com/rigortype/rigor/issues/3451)）
  13. 合成レシーバー射影再試行（`Union` / `Difference[base, nil]`、[#1101](https://github.com/rigortype/rigor/issues/1101)）

### 呼び出しラダー

`ExpressionTyper`は`Rigor::Inference::CallLadder::RUNGS`（`lib/rigor/inference/call_ladder.rb`、[ADR-116](../../adr/116-hot-file-restructuring/) WD12）で宣言された順序付きラングに問い合わせて呼び出しを型付けします。`CallLadder::ENTRIES`がエントリーメソッド（`call`、`index_read`、`send_target`）を名指しします。

- **ラダーの手前:**エントリーは`ahead`からのみ応答してかまいません（`call`にはインデックス／チェーンナローイング、`send_target`にはレシーバー自身の`send`）。
- **逸脱（`CallLadder::EXCEPTIONS`）:** *ドリフト*行はissueを名指さなければならず（MUST）、*設計*行（`overriding_own_def?`をチェックするsplatインデックス下の`index_read`）にはissueがありません。
- **ラングモジュール**（`lib/rigor/inference/call_ladder/`: `Refined`、`LiteralSend`、`TopLevelDef`、`OverridingDef`、`UserMethod`、`ProjectSingleton`）:
  - エントリーは`try_call(site, typer)`。`site`からメソッド名／レシーバー／`block_type`を、`typer.scope`からスコープを読み取らなければなりません（MUST）。
  - `typer`上では`CallLadder::PORT`（`scope`、`CallLadder::PUBLIC_CALLBACKS`、`CallLadder::REENTRY` — ラングごとに最大4再入）の名前のみを呼び出さなければなりません（MUST）。
  - `ExpressionTyper`や`StatementEvaluator`を名指ししたり、`Scope`型付けエントリーを呼び出したり、`const_get`を呼び出したりしてはなりません（MUST NOT）。
  - 不変条件: `site.scope`は`typer.scope`と等しくなければならず（MUST）、`TypingState`フレームを`site`に捕捉したりラングモジュールで保持したりしてはなりません（MUST NOT）。
  - 第2エントリー（`CallLadder::SECOND_ENTRIES`: `UserMethod.infer`、`UserMethod.user_inference_receiver?`、`OverridingDef.overriding_own_def?`）および`CallLadder::DISPATCHER_INTERIOR`（`resolve`、`resolve_site`）は`spec/rigor/inference/call_ladder_spec.rb`、`port_spec.rb`、`reentry_spec.rb`で固定されています。
  - `TopLevelDef`はまた、レシーバーが`::Object`の手前でどこでも応答しないことが証明可能な明示的レシーバー`send` / `__send__`ターゲットも処理します（[#3970](https://github.com/rigortype/rigor/issues/3970)）。

### ディスパッチティア契約

すべてのティアは[`sig/rigor/inference.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/inference.rbs)の`interface _DispatchTier`に準拠します:

```ruby
try_dispatch(context) #=> Rigor::Type or nil to defer
```

- `context`は不変かつフリーズされた`MethodDispatcher::CallContext`（`receiver`、`method_name`、`args`、`block_type`、`environment`、`call_node`、`scope`、`self_type_override`、`public_only`）です。
- `MethodDispatcher.resolve_site(context, plugin_typed_sink:, skip_project_patched:)`がnilレシーバーガード、任意個数分割（[#1393](https://github.com/rigortype/rigor/issues/1393)）、およびティア順序を所有します。`MethodDispatcher.resolve`は`dispatch_site`サイドテーブルを記録せずに`resolve_site`に委譲します。
- 純粋ティアは`receiver`、`method_name`、`args`のみを読み取らなければなりません（MUST）。変更されたコンテキストを必要とするティアは`CallContext#with`を使用するか新しいものを構築しなければなりません（MUST）。`ProjectPatched.try_dispatch(context, through_ancestors: true)`が唯一許可された追加キーワードです。

### RBSバックエンドティア、型変換、シェイプディスパッチ

- **ディスクリプタマッピング:** `Constant[v]` → `(v.class.name, :instance)`、`Nominal[name]` → `(name, :instance)`、`Singleton[name]` → `(name, :singleton)`、`FloatRange` → `("Float", :instance)`、`IntegerRange` → `("Integer", :instance)`、`Dynamic[T]` → `T`上で再帰、`Top`/`Bot` → `nil`、`Refined`/`Difference` → 基底のディスクリプタ（[#533](https://github.com/rigortype/rigor/issues/533)）、`Union` → 各メンバーをディスパッチ（すべて解決必須。キー固定の`[]`/`fetch`/`dig`/`first`/`last`は先に`ShapeDispatch`を提供[#3320](https://github.com/rigortype/rigor/issues/3320)）。
- **リテラル`send`（[#533](https://github.com/rigortype/rigor/issues/533)、[#3080](https://github.com/rigortype/rigor/issues/3080)）:**リテラルSymbolセレクタを持ち、ブロックもsplatもない`recv.send(:m, *args)` / `__send__` / `public_send`は`recv.m(*args)`として型付けされます（`send`では`Inference::GenuineSend`が`Kernel`/`BasicObject`の`send`を確認した場合のみ）。
- **ゼロ開始スライス（[#3326](https://github.com/rigortype/rigor/issues/3326)）:**開始が`0`/`nil`（または`(0, non_neg_int)`）の`Array#[]`/`slice`および`String#[]`/`slice`は、生／リファイン／サブクラス／`pre_eval:`パッチ済みでないとき戻り値から`nil`を剥がします。
- **`Singleton[X]`上の`.new`（`MetaIntrospection.meta_new`、[#2884](https://github.com/rigortype/rigor/issues/2884)）:**明示的な非コア／非stdlibのシングルトン`new`宣言（`X`のRBSまたはシングルトン`ResolutionChain`に沿ったもの）を参照し、`instance`を`Nominal[X]`（または`RbsLoader#answers_instance_for_subclass?`がfalseのときは宣言クラス）に置換します。アリティ不一致、`%a{rigor:v1:inferred-return}`、または`Dynamic`/`top`/`bot`戻り値では`Nominal[X]`にフォールバックします。
- **合成レシーバー（[#1101](https://github.com/rigortype/rigor/issues/1101)）:**射影されたメンバーごとの最終手段再試行（上限8メンバー、深さ1レベル）: `Union`は全メンバーの解決を要求し、`Difference[base, nil]`は`base`から`nil`を剥がし、その他の`Difference`は辞退します。`plugin_typed_calls`はバッファリングされヒット時にのみコミットされます。
- **継承RBS解決（[ADR-43](../../adr/43-rbs-complete-ancestor-resolution/)、[ADR-114](../../adr/114-core-stdlib-ancestor-dispatch/)）:** RBSに未知のRubyソースクラス（`scope:`存在時）に対して:
  - *（a）許可リスト済みRBS完全祖先*（`ALLOWED_RBS_COMPLETE_ANCESTORS`、プラグイン`rbs_complete_ancestors:`）: `ResolutionChain`上のより近いプロジェクト／RBS既知の外部エントリーがその名前を定義していない限り、かつチェーンが未確定でない限り、祖先のRBSに対して解決します（[#1572](https://github.com/rigortype/rigor/issues/1572)）。否定呼び出しルールは引き続きサブクラスレシーバー上で辞退します（[#3246](https://github.com/rigortype/rigor/issues/3246)）。
  - *（b）コア／stdlib祖先（ADR-114）:* `core/`/`stdlib/`クラス（`Object`/`Kernel`/`BasicObject`ではない）に到達する`:instance`スーパークラスチェーン。戻り値型が辿られた所有者またはそのRBS祖先をどこかに名指ししている場合、オープンレシーバー / `ENVELOPE_DYNAMIC_MARK` / `pre_eval:`パッチ / より近いソース定義者が存在する場合は辞退。
  - *（c）インクルード済みモジュール祖先（[#1173](https://github.com/rigortype/rigor/issues/1173)）:* RBS既知モジュールに到達する`:instance` `include`/`prepend`（`mixins: true`付きの`ExternalAncestorResolution.resolve`、Rubyの再include no-opと（b）と同じシャドウガードを尊重）。
  - *(d) `Object`ミックスイン（`ObjectMixins`、[#1697](https://github.com/rigortype/rigor/issues/1697)）:*トップレベル`include M`は`ObjectMixins::TOPLEVEL_INCLUDE_KEY`配下に記録されます（`call.unresolved-toplevel` / `call.undefined-method`を沈黙させ、呼び出しを決して型付けしません[#1715](https://github.com/rigortype/rigor/issues/1715)）。
- **`OverloadSelector`（`RbsDispatch::Reach`経由）:**
  - 注記: [ADR-140](../../adr/140-overload-selection-by-reach/)（#3790）がこの選択を置き換えつつあり、`spec/integration/overload_reach_pins_spec.rb`が現在の挙動を固定しています。
  - 位置アリティでフィルタし（`SplatArity` [#1801](https://github.com/rigortype/rigor/issues/1801)経由の`*splats`、リテラル`Tuple` splat [#1813](https://github.com/rigortype/rigor/issues/1813)、`Prism::KeywordHashNode` [#1727](https://github.com/rigortype/rigor/issues/1727)/[#1800](https://github.com/rigortype/rigor/issues/1800)、末尾`**` splat [#3651](https://github.com/rigortype/rigor/issues/3651)を処理）、次に`param_type.accepts(arg_type, mode: :gradual)`をチェックします（`RBS_ONLY_ANCESTORS` [#3321](https://github.com/rigortype/rigor/issues/3321)と`StructClass`/`DataClass`を尊重）。
  - `ReceiverAffinity.reorder`で並び替え、4つのパスを実行します: (0) **証明済み**（[#1344](https://github.com/rigortype/rigor/issues/1344)）、（1）**厳格**、（2）**エイリアス解決済み**、（3）**漸進的（gradual）**（証明可能なオーバーロード上の1–2個のシール済みメンバーに対する`FacetDistribution` [#1350](https://github.com/rigortype/rigor/issues/1350)、不精密な実引数[#1675](https://github.com/rigortype/rigor/issues/1675)はすべての一致を結合）。
  - 一致しない呼び出しはブロックを要求しない最初のオーバーロード（またはブロック呼び出しではブロックアリティ一致オーバーロード[#2429](https://github.com/rigortype/rigor/issues/2429)。ただしその型がRBSでクラスとして宣言されていないものを名指さない限り、`nil`を拒否する型を持つ引数を受け取る裸の`nil`位置引数のものを除く[#4112](https://github.com/rigortype/rigor/issues/4112)。ブロックパラメータプローブはフォールバックを決して使わない[#3531](https://github.com/rigortype/rigor/issues/3531)）にフォールバックします。精密な`Union`引数と係争された`Nominal`引数は組み合わせごとに分割されます（`contested_matches`、[#2379](https://github.com/rigortype/rigor/issues/2379)、[#3749](https://github.com/rigortype/rigor/issues/3749)）。
- **`RbsTypeTranslator.translate(rbs_type, self_type:, instance_type:, type_vars:)`:**
  - `Bases::Self` → `self_type:`（`SelfSubstitute`は非変更メソッドの`Nominal`型引数を保持／拡張[#1092](https://github.com/rigortype/rigor/issues/1092), [#1130](https://github.com/rigortype/rigor/issues/1130)）、`Bases::Instance` → `instance_type:`、`Variable` → `type_vars:`（未束縛は`Dynamic[top]`に劣化）、`ClassInstance` / `Tuple` / `Record`は再帰。
  - クラスレベルの`type_vars`は`class_type_param_names`と`type_args`をzipします（部分適用許容[#1121](https://github.com/rigortype/rigor/issues/1121)、余剰`type_args`は`{}`）。
  - メソッドレベルの`type_params`はクラスレベルの`type_vars`をシャドウし（[#4027](https://github.com/rigortype/rigor/issues/4027)、[#4080](https://github.com/rigortype/rigor/issues/4080)、`Environment::AncestorCapture`が継承をまたぐ変数捕捉を防止[#4081](https://github.com/rigortype/rigor/issues/4081)）、以下から束縛されます:
    1. **ブロック戻り値**（`block_type:`、`filter_map`形状の戻り値ではfalseyアームを除去[#2322](https://github.com/rigortype/rigor/issues/2322)。引数ありのパラメータにもあるとき、5条件すべてが成り立てば共有値クラスに束縛、そうでなければ`Dynamic[top]`）。
    2. **引数位置**（`SlotLanding.fixed(..., strict: true)`経由[#3532](https://github.com/rigortype/rigor/issues/3532)。上界付き変数を拡張[#1347](https://github.com/rigortype/rigor/issues/1347)。`Enumerable#sum`はクラスレベルで昇格、`Range[A]` [#834](https://github.com/rigortype/rigor/issues/834)/[#862](https://github.com/rigortype/rigor/issues/862)と`singleton(T)` [#2828](https://github.com/rigortype/rigor/issues/2828)を許容、`scope` + `call_node` + シャドウするユーザー`def`なしでゲート）。
    3. **ネスト位置**（`RbsDispatch::NestedTypeVars`、[#1795](https://github.com/rigortype/rigor/issues/1795)）: 位置引数の型の中にネストされた変数（`[T] (Array[T])`、`[U] (array[U])`）は、そこに着地する実引数に対してその型を構造的にマッチさせることで読み取られます。その変数を名指すいずれかのパラメータが未読のまま残す変数（rest、keyword、または辞退されたネスト位置）は未束縛のままにしなければなりません（MUST）。
       - *一致:*クラス/モジュール適用（実引数が別クラスの場合はRBS祖先経由）、同じサイズのタプル、オプショナル、エイリアス、および変数を名指す非インターフェースアームをちょうど1つ持つユニオン（そのアームがそのユニオンのすべての変数を名指す場合）へ下降します。実引数は適用済み`Nominal`、非空`Tuple`、非空かつ閉じた`HashShape`、またはそれらの上のリファインメント/差分として型引数を指定します。untyped/`bot`/`top`要素、空リテラル、開いたシェイプ、インターフェース、proc、レコード、または反変位置は辞退します。不変位置は1つの型のみを受理します。
       - *単一クラス:*読み取り結果は結合され、`widen_value_pinned`で拡張されます。結果が単一のクラス（ユニオン、`nil`、`false`ではない）であり、かつ戻り値型がそれを綴るすべてのユニオンがその同じクラスに束縛された変数で構成されていない限り、その変数は未束縛のままにしなければなりません（MUST）。それを名指す戻り値型エイリアスはこれに失敗します。シグネチャ自体が書くオプショナル（`T?`）はそのようなユニオンではないため、その`nil`は束縛されたクラスの横に回答として残ります。ルールは各ユニオンメンバーを読むため、`strs + [maybe_nil]`は`compact!`後に`nil`の可能性を報告し、`defaults.reverse_merge(size: 1)[:name]`は引数不一致を報告します。
       - *ストア:*束縛は`Dynamic[top]`アームを保持しなければなりません（MUST）。ただし束縛型が型引数なしの`Nominal`であり、かつ戻り値型がその変数を戻り値そのもの、または返される`Array`/`Set`の要素（ユニオン、オプショナル、またはタプルスロット経由）としてのみ名指す場合を除きます（ストアが再成長させるコンテナはこれらのみです、#2361、[#4159](https://github.com/rigortype/rigor/issues/4159)）。
       - *ブロック:*呼び出しがブロックを渡すとき、ブロックがより大きな型（パラメータ、戻り値、または`self`）の中で名指す変数は、引数位置においても実引数から束縛してはなりません（MUST NOT）。
  - 特別な戻り値規則: `HashTransformKeysFolding`（マッピング引数について`RbsDispatch`より手前）、非`Kernel`/`Object`/`BasicObject`上に継承された`Kernel#<=>` → `Integer?`（[#661](https://github.com/rigortype/rigor/issues/661)）、`Enumerator::Lazy`上の`LazyEnumeratorResult`（[#3800](https://github.com/rigortype/rigor/issues/3800)）。
- **`Acceptance`とシェイプディスパッチ（スライス5）:**
  - `Nominal` vs `Constant[v]`は値クラスをチェックします（`type_args`は無視、ただし`Range`は単一`T`に対して端点をチェック[#833](https://github.com/rigortype/rigor/issues/833)）。`Constant[true|false|nil]`は`TrueClass|FalseClass|NilClass`を受理。`Singleton[X]`は`Class`/`Module`名前的型を拒否（`call.argument-type-mismatch`がそれらを除去[#2855](https://github.com/rigortype/rigor/issues/2855)）。
  - `Tuple`と`HashShape`は`RbsDispatch::ReceiverProjection`内で`Array[...]` / `Hash[...]`に射影。`Constant[Range]`は生の`Range`に射影（[#1712](https://github.com/rigortype/rigor/issues/1712)）。
  - `Tuple` `Acceptance`: 等アリティ共変、`Array`名前的型は要素が互いに素でない限り`maybe`を応答（[#2428](https://github.com/rigortype/rigor/issues/2428)、厳格／1.5オーバーロードパスは無視）。
  - `HashShape` `Acceptance`: 必須／任意キーが深さ共変、閉じたものは余剰キーを拒否、開いた／漸進的`Hash`はキー／値が互いに素でない限り`maybe`を応答（オーバーロード厳格パスは無視）。
  - `ExpressionTyper`は非空のsplatなし配列を`Tuple`に、スカラーキーのsplatなしハッシュを`HashShape`（`**splat`ハッシュは`Hash[... | Dynamic[top], ... | Dynamic[top]]`に射影）に、整数端点範囲を`Constant[Range]`にアップグレードします。
  - `ShapeDispatch`（定数フォールドとRBSの間）: `Tuple`（`first`、`last`、`size`/`length`/`count`、`[]`、`fetch`、`dig`）と`HashShape`（`size`/`length`閉+必須、`[]`、`fetch`、`dig`、`values_at`、開シェイプの欠落キー → `untyped`、閉シェイプの計算キー → `values | nil`、空シェイプの計算キー → 延期）を処理。純粋であり、RBSやトレーサーに触れません。

### RBS定義構築

RigorはすべてのRBS定義を`Environment::GuardedDefinitionBuilder`（[#4148](https://github.com/rigortype/rigor/issues/4148)）を通じて構築します。これは、モジュールが`singleton(…)`自己型を宣言する環境において（他の構築は自分自身を要求できず、記録のプッシュは開いている`type_of`キャプチャを拒否します）、どの`(side, class name)`の構築が進行中かをファイバーごとにエイリアス正規化名の下で記録します。同じ`(side, name)`が進行中に要求された構築は停止できないため（rbsはその構築が完了したときにのみ定義をキャッシュします）、チェーンを名指す`RBS::DefinitionError`である`Environment::RecursiveDefinitionError`を送出します。モジュール自身に戻るモジュールの`singleton(…)`自己型がこれを引き起こします。このエラーは他の定義構築失敗と同様の扱いになります: Rigorが問い合わせたクラスは`Dynamic[top]`を読み取り、1つの`rbs.coverage.definition-build-failed`行がそれを列挙し、すべてのコマンドと言語サーバーは続行します。その助言は、ガードなしで構築する`rbs validate`へユーザーを誘導してはなりません（MUST NOT）。`singleton(T)`へのリンクについては、メッセージは構築が読み取るものの中からその自己型を持つ各モジュールも名指します。このエラーはソースを名指さないため、再度解析するインクリメンタル再チェックはリプレイする代わりにそのような失敗を再度構築します。保存された結果全体から回答される実行はその行を保持します。`SystemStackError`はrescueされません: 他の原因によるオーバーフローは致命的なままとなり、メモ化されません。

### 楽観的nilなしルックアップと`OptimisticOrigin`

コアRBSは`Hash#[]` / `Array#[]`を`?`なしで綴ります（`%a{implicitly-returns-nil}`）。`RbsDispatch`は`Hash.new(0)` / `default_proc`上の`call.possible-nil-receiver`偽陽性を避けるためにそのアノテーションを無視し、代わりに結果に`OptimisticOrigin`をマークします（プラグインには`PLUGIN_NIL_FREE` [#3322](https://github.com/rigortype/rigor/issues/3322)）。`ShapeDispatch`は1つの呼び出し`Range#size`（[#4315](https://github.com/rigortype/rigor/issues/4315)）に、`nil`以外のすべての要素メンバーが`Integer`、`Float`、`Rational`、`Complex`、または`Numeric`自身でない限り`OptimisticOrigin::REPORT_ONLY`をマークします。`Numeric`のサブクラスと生の`Range`がマークされます。マーク読み取り（`Scope#optimistic_origin` / `#optimistic_local` / `#optimistic_ivar`）は、リーダーが`DERIVED`を読む`report: true`を渡さない限りその原因に対して何も答えないため、型も生存アームもそれに依存しません。`rigor sig-gen`（`DefReturnTyper.call(..., keep_lookup_nil: true)`）はルックアップマークの`nil`を復元します（プラグイン／派生原因より優先順位付け[#2197](https://github.com/rigortype/rigor/issues/2197)）。

すべての確実性リーダー（全域`case`、`Narrowing.exhausted_when_case?` [#3445](https://github.com/rigortype/rigor/issues/3445)を除く）は`declines_on:`付きで`Rigor::Inference::CertaintyGate`（`truthiness`、`doubtful?`、`old_value_proven?`）を参照しなければなりません（MUST）:

- **報告リーダー**（`flow.always-truthy-condition`、`flow.unreachable-clause`）: `declines_on: :report`を渡す（精密、コピー、または派生の疑い、およびノードに到達する`REPORT_ONLY`マーク（マーク付き呼び出し、それを保持するローカルまたはインスタンス変数、それらの書き込み、括弧、それに対するnil判定、または`&&` / `||`のオペランド）、ならびにノードの計算元に対する後述の`ReportDoubt`マークで辞退）。報告リーダーのみがこれを問い合わせることができます。
- **型付けリーダー**（`if`/`unless`分岐省略[ADR-101](../../adr/101-optimistic-carrier-branch-elision/)、`Narrowing` `settled_edges`、値位置`case`/`when`、`widen_optimistic_predicate_constant`、`InferredParamGuard`）: `declines_on: :carrier`を渡す（精密または`COPIED`原因でのみ辞退、`DERIVED`では型判定を保持）。例外: `StatementEvaluator#dead_operand_side`は任意の疑い、素の非`Constant`読み取り、非証明運びチェーンで辞退（[#3856](https://github.com/rigortype/rigor/issues/3856)）。
- **`ReportDoubt`マーク（`Scope#report_doubts`）:**解析器が追わないコードが値を変更した可能性があるために型が古くなりうる束縛（[#4152](https://github.com/rigortype/rigor/issues/4152)、[#4144](https://github.com/rigortype/rigor/issues/4144)）。参照はローカル、インスタンス、クラス、グローバル変数については`[kind, name]`、スロットについては`[kind, name, key]`、変数上で呼ばれたリーダーについては`[:chain, kind, name, reader]`、および`[:constant, name]`です。変数のもの以外は、それが語るナローイングの横でのみ読み取られます。マークは何も型付けしません: `:report`を渡してよいのは報告するリーダーのみであり、プログラムを型付けするリーダーは渡してはなりません（MUST NOT）。保持される型が閉じるアームを開いてしまうためです。したがって、マークは報告を保留することしかできず、設定する側は過剰近似してもよく、raiseエッジを含むjoinはどちらかの側のマークを保持します。マークは2つのマークが出会うところで和集合となる理由の集合を運びます。すべてのマークは`:report`リーダーを停止します。`ReportDoubt::DECLINING_RULES`は理由ごとにそれで辞退する他のルールを列挙しており、各ルールは自身が報告するノードについて`ReportDoubt.declines?`を問い合わせなければなりません（MUST）。`ReportDoubt`は疑わしい値から書かれた各変数にマークし、素の値で書かれた変数のマークを外します。6つの規則がマークを設定します: スロットに対する`SlotNarrowingEscape::DoubtTrigger`、どのパスも追わない書き込みに対する`BlockRedoDoubt`（[#4139](https://github.com/rigortype/rigor/issues/4139)、[#4362](https://github.com/rigortype/rigor/issues/4362)）、`ensure`節が移動した状態を見つけうるものに対する`EnsureEntryDoubt`（§ `BeginNode`、[#3106](https://github.com/rigortype/rigor/issues/3106)）、`while` / `until`の再束縛が楽観的読み取りマークをドロップする変数に対する`LoopReportDoubt`（[#4032](https://github.com/rigortype/rigor/issues/4032)）、クラス変数とグローバル変数に対する`:retry`付きのretryエッジ（後述`BeginNode`。その行は`call.undefined-method`と`call.argument-type-mismatch`を列挙）、およびマッチが追われない箇所の束縛されたマッチグローバル（`$`の`~`、`$`の`1`、`$`の`&`、すなわち`$~`、`$1`、`$&`）に対する`:match`付きの`Scope#doubt_match_globals`。`call.possible-nil-receiver`は`:retry`で辞退してはなりません（MUST NOT）: それが報告する`nil`は型がすでに保持しているものです。マッチグローバルのマークはそのグローバルが束縛されている間のみ読み取られ、`Scope#forget_match_globals`が束縛とともにドロップするため、新たに束縛するマッチはそれをクリアします。`ReportDoubt.joined`は`break`スコープのマークをループの先に運び、`RetrySlotWidening.carry_doubts`は`retry`時のマークを再進入された本体に運びます。マークのみが要求する再評価はいかなる型も拡張しません。`flow.always-truthy-condition`は`ReportDoubt.doubtful_within?`も問い合わせます。これは条件が進入されたスコープで型付けされる間に、インデックスがそのオペランド用に記録したスコープで各オペランドのマークを読み取ります。`$~[...]`と`Regexp.last_match`は`$~`から回答するため、そのマークを読み取ります（[#4149](https://github.com/rigortype/rigor/issues/4149)）。
- **`SequenceDoubt`（[#4145](https://github.com/rigortype/rigor/issues/4145)）:** `ExpressionTyper`は式として書かれた文リスト（`(c = 5; c)`、`else`付きの`begin`本体）を、式が進入されたスコープから最後の文単独として型付けします。そのため、その文が前の文の書いた可能性のあるもの（書き込むローカルまたは定数、通じて書き込むローカル（インデックスまたは属性書き込み、変更呼び出し）、あるいは書き込みや呼び出し、`yield`または`super`を保持する場合の他の変数やマッチ参照）を読み取るとき、型は古くなります。型はそのまま維持されなければなりません（MUST）。`ExpressionTyper`がそのようなリストを`nil`、`nil`とのユニオン、または`false`として型付けするとき、そのリストのノードを`sequence_doubts`サイドテーブルに記録しなければなりません（MUST）（`Scope#record_sequence_doubt`）。未知の型は何も記録しません。1回のそのような型付けは、別のスコープがそれに何を与えるかにかかわらず、そのノードを確定的にマークします。値が疑わしいかどうかの問いはそのテーブルを読み取り、何も型付けしてはならない（MUST NOT）ため、エンジンが決して型付けしないリスト（死んだアーム、`defined?`オペランド）には疑いがありません。したがってルールは自身が報告する値を型付けした後に問い合わせなければなりません（MUST）。理由は`:sequence`であり、スコープ内のマークは不要です: `:report`リーダーとその`DECLINING_RULES`行のルールは、そのリストから構築されたすべての値（`[(c = 5; c)].last + 1`）で辞退し（他の理由についてルールが問い合わせるのは報告ノード自体が読み取る変数またはスロットのみ）、そのような値の書き込みはその変数にマークします。リスト自体の素の書き込み（`d = (c = 5; c)`）は評価器がその値を実行しそのような型付けが起きないためマークを取りません。ラムダ本体、`ensure`節、またはネストされた`def`が保持するものは問われません。対象外: 別クラスの古い型（`c = 1; (c = 'a'; c).upcase`）、式が呼ぶラムダの値であるリスト（`-> { (c = 5; c) }.()`）、`def.return-type-mismatch`、および別オブジェクト、渡された呼び出し、クロージャ、または`eval`を通じて変更されたローカル。
- **falseyエッジ記録（[#4165](https://github.com/rigortype/rigor/issues/4165)）:** `Data` / `Struct`インスタンスは決してfalseyではありませんが、`a && b`のfalseyフラグメントはそれを保持するため、`x: K | nil`上の`x && y`は`K | nil | y`として型付けされます。型は維持されます。左フラグメントが`y`の型にはないインスタンスを保持するとき、`FalseyEdge.record`は`&&`ノードのそれらのメンバーを`SequenceDoubt`サイドテーブルに書き込みます（`Scope#falsey_edge_members`）。これはマークではありません: スコープは異ならず、そのために疑わしくなる読み取りもありません。その唯一のリーダーは`def.return-type-mismatch`です: 本体の最後の式がその`&&`（括弧付きか否かを問わず）であり、それらのメンバーを除いた型が受理されるとき、ルールは辞退します。この記録は値をローカル、`||`、`if`または三項アーム、自身が右オペランドである外側の`&&`、`begin`ブロック、または呼び出し元の推論戻り値へは追いません。
- **マーク付き主語上の値位置`case`/`when`:**ミス回答（`nil`または述語ミス）を求めて節を辿り、非リテラル／非コア／プロジェクト`===`テストで未決定停止。
- **`OptimisticOrigin.resolve`は全域:**疑わしい部分式上で評価された未リスト形式は`OptimisticOrigin::DERIVED`を返し、制御フローコピー（`if`/`unless`/`else`/シーケンス/`rescue`/`else`/`ensure`なしの`begin`、ナローイングされたエッジ上で解決）は`COPIED`を返します。
- **ロンダリング表（疑いを落とす唯一の形式）:**

| 行 | 形式 | 落とされる疑い | 注記 |
| --- | --- | --- | --- |
| L1 | `NilClass` + 祖先（`Object`/`Kernel`/`BasicObject`、ソース、パッチ、`ObjectMixins`、有効リファインメント）が応答しないメソッドに対する、ミス回答が`nil`のレシーバー上の通常呼び出し（`&.`でない） | レシーバーのもの | ミス時に`NoMethodError`を送出。 |
| L2 | 条件述語（`if`、`unless`、三項、`case`） | 述語のもの | `case`/`when`は精密／コピーであり、`else`を持ち、ミスアームが決定済みのときのみ。 |
| L3 | シーケンス（文、括弧、`begin`） | 最後以外のすべて | 下記のバインダーガードに従う。 |
| L4 | `def`と`-> { ... }`リテラル | 本体のもの | 呼び出しブロックではない。`class`/`module`/`class << self`ではない（アームKは最後の文が`def`/`self`/空でない限りフェイルクローズ）。 |
| L5 | `a`が`nil`/`false`にミスする`a \|\| b` | `a`のもの | インデックス／属性`\|\|=`は規則O1経由、`a \|\| b`は#3773 S8待ち。 |

- **バインダーガード:** L2/L3のドロップ部分が素のローカル／ivar書き込みである場合、その疑いは保持部分の解決のためにその名前に移ります。他の疑わしいバインダーはフェイルクローズ（`DERIVED`）します。
- **規則O1:** `h[k] ||= v` / `o.x ||= v`（および`nil`が`op`に応答しないときの`op=`）は部分として使われるときレシーバー、引数、右辺を読み取ります。
- **精密規則:** `nil?`、`!`、`==`/`!=`/`eql?`/`equal?`/`=== nil`（[#1094](https://github.com/rigortype/rigor/issues/1094)）、`present?`/`blank?`（`NilClass`がそれらを宣言するとき[#3322](https://github.com/rigortype/rigor/issues/3322)）、`&&`/`||`、括弧、`v&.m`、値位置書き込み（`=`、`&&=`、旧値がfalseyになりうるときの`||=` [#2617](https://github.com/rigortype/rigor/issues/2617), [#3054](https://github.com/rigortype/rigor/issues/3054)）、および多重代入スロットは精密原因を保持します。
- **ナローイングと述語フォールド拡張:** `OptimisticOrigin.keep_narrowed_marks`は記録されたミス回答（`nil`/`true`/`false`）が述語を通過するナローイングエッジ上のマークを保持します（`case`/`===`には`Narrowing::CaseMissVerdict`）。`ExpressionTyper`は`OptimisticOrigin.miss_answer`が逆のブール値を答えるか未知のとき、派生疑いフォールド済みブール値を`bool`に拡張します（[#1172](https://github.com/rigortype/rigor/issues/1172)、[#1302](https://github.com/rigortype/rigor/issues/1302)）。

## ローカル変数と文レベル評価

- `LocalVariableReadNode`は`Scope#local`を検索し、`Dynamic[top]`へフェイルソフトします。`LocalVariableWriteNode`はその右辺値として型付けし、`Scope`への束縛は`StatementEvaluator`の責務です。
- `Rigor::Scope#evaluate(node, tracer: nil) #=> [Rigor::Type, Rigor::Scope]`は純粋でスコープをスレッド化する対になるメソッドです。レシーバースコープを変更してはならず（MUST NOT）、`tracer:`をスレッド化し、未認識ノードでは`[type_of(node, tracer:), self]`にフォールバックします。

### StatementEvaluatorカタログ

- **`ProgramNode` / `StatementsNode`:**逐次スレッド化。空本体 → `[Constant[nil], scope]`。
- **`LocalVariableWriteNode`:**右辺値を評価し、`Scope#with_local`経由で束縛。
- **`MultiWriteNode`:**右辺を1回評価し、`MultiTargetBinder`経由でローカル／ivar／cvar／グローバルを束縛し、束縛後に`IndexWriteWidening.widen` + `IndexedNarrowing.invalidate_indexed_write`経由で`IndexTargetNode`を拡張（[#560](https://github.com/rigortype/rigor/issues/560)、[#1110](https://github.com/rigortype/rigor/issues/1110)、[#3122](https://github.com/rigortype/rigor/issues/3122)）。
- **`IfNode` / `UnlessNode`:**述語を評価し、`Narrowing.predicate_scopes`下で分岐をフォークし、分岐型をユニオン（union）し、nil注入付きjoinでマージ。終了分岐（`branch_terminates?`）と`else`/`elsif`の横の確実脱出`then`分岐（`branch_certainly_exits?`、[#1230](https://github.com/rigortype/rigor/issues/1230)）はjoinせず、脱出分岐でのみ束縛されたローカルは直線コード（`ReentrantBranches.straight?`、[#3118](https://github.com/rigortype/rigor/issues/3118)）では`Constant[nil]`（確実脱出でない場合は`T | nil`）に束縛。値位置条件式は`StatementEvaluator#evaluate`に委譲（[#1003](https://github.com/rigortype/rigor/issues/1003)）。
- **`ElseNode` / `WhenNode` / `InNode`:**文を評価。空 → `[Constant[nil], scope]`。
- **`CaseNode` / `CaseMatchNode`:**述語を評価し、節を独立に評価し（述語なし時は条件エッジを連鎖[#1495](https://github.com/rigortype/rigor/issues/1495)）、nil注入付きでマージ（終了節はスキップ）。`else`のない`CaseMatchNode`はフォールスルー`nil`アームを省略。値位置では`ExpressionTyper`が囲むスコープ下でそのアームを型付けし、`CaseInArms.nil_free?`が成り立つときにのみその`nil`を省略します: すなわちどの節もガードを持たず、各本体が空または1つの素の式（リテラル、そこで束縛されないローカルの読み取り、レシーバー付きでブロックなしの呼び出し、配列、ハッシュ、範囲、式展開、`&&`および`||`。すべての部分、レシーバー、引数が素であること）である場合です（[#4376](https://github.com/rigortype/rigor/issues/4376)）。
- **`BeginNode`:**本体次に任意の`else`（値を置換、本体エフェクト保持）。各`RescueNode`は本体が設定しうる場合に`$_`を忘れた状態で（[#1359](https://github.com/rigortype/rigor/issues/1359)）`ClauseContentFloor.enter`後の`Scope#at_raise_edge`（[ADR-139](../../adr/139-control-flow-edges-from-source-scopes/) R2）から入り、`widen_clauses: true`（チェックパス）が本体で書かれた束縛を拡張して外へ流します（[#1839](https://github.com/rigortype/rigor/issues/1839)）。rescue節が`retry`する`begin`は、本体とretryする節が再束縛するもので拡張されたローカルとインスタンス変数を持って本体に再進入します（`eval_retried_begin`）。クラス変数やグローバル変数は拡張されません（[#1283](https://github.com/rigortype/rigor/issues/1283)）: 入口がそれを束縛しており`retry`スコープが入口の受理しない値を保持するとき、入口の型を保ち`:retry` `ReportDoubt`マークを取ります。raise点のスコープはマークしてはなりません（MUST NOT）: 本体は節が残すもので再度実行されます。retryされた入口の下でのすべてのパスは、最初のパスと同様に`rescue_entry_scope`からrescueチェーンに入らなければなりません（MUST）。`EnsureNode`は`ClauseWidening`経由で拡張し（[#1231](https://github.com/rigortype/rigor/issues/1231)）、それ以外の場合は`begin`がraiseまたはジャンプしたために別の値を保持しうるものに`ReportDoubt`マークを付けて（`EnsureEntryDoubt`、[#3106](https://github.com/rigortype/rigor/issues/3106)）`begin`の出口で各束縛が持つ型を保持します: すなわち構文上本体、rescue節、または`else`が書き込む（あるいは通じて書き込む）各変数（ネストされた`ensure`節を含み、`def`本体は含まない）、出口スコープが`begin`に進入したスコープとは別のオブジェクトとして保持する各変数および各リーダーまたは定数ナローイング（スロットはそのレシーバーのマークでカバーされる）、そしてそれらの部分が何かを呼び出す場合に出口の型がクラスまたはプログラムシードと異なる各インスタンス、クラス、グローバル変数です。チェックパスが記録するパスと節からのジャンプのみがマークを運び、`begin`の先のスコープは運びません。オペランド位置では、他の節は`begin`の周囲のスコープから型付けされるため（[#4037](https://github.com/rigortype/rigor/issues/4037)）、`ClauseWidening`が名前を下限化したときにのみ節の入口が記録されます: マークのみでそのスコープを置き換えてはなりません（MUST NOT）。ループやブロックは名前ごとに型を返しマークを返さないため、`ensure`節が`break`、`next`、または`redo`を持つものを保持する文は、その`begin`が構文上書き込むものを自身の前後両方でマークします。そのような文のテーブルはファイルごとに1回構築されます。
- **`WhileNode` / `UntilNode`:**述語を評価し（それまたは本体が読む述語書き込み変数を拡張）、`LoopJumps` `redo`エッジ（[#4089](https://github.com/rigortype/rigor/issues/4089)）、`loop_content_mutations`（[#1412](https://github.com/rigortype/rigor/issues/1412)）、設定時の`$_`忘却を伴ってループ入口エッジ（`begin ... end while`は述語前スコープをjoin [#1497](https://github.com/rigortype/rigor/issues/1497)）から本体に入ります。再束縛ローカルとivar上で上限付き`BodyFixpoint`（上限3、最終拡張、`Dynamic[top]`下限、[#1930](https://github.com/rigortype/rigor/issues/1930)）を実行し、反復ごとに`next`パスを、出口で`break`パスをjoinします（[#2031](https://github.com/rigortype/rigor/issues/2031)。無限述語は継続を`break`アームで置換し、すべての`break`アームが`ensure`外で非`nil`を束縛するとき`Inference::EndlessLoopExit.apply`が本体先行ローカルから`nil`をドロップ[#1458](https://github.com/rigortype/rigor/issues/1458), [#4090](https://github.com/rigortype/rigor/issues/4090)。ループの`break`が`ensure`（ネストされた`while` / `until`述語や`for`コレクション内のものを含む[#4158](https://github.com/rigortype/rigor/issues/4158)）に位置するとき、またはスコープを記録しないとき（死んだと畳み込まれた、評価なしで型付けされた、あるいは`for`コレクションや`class <<`オペランド内にある[#4163](https://github.com/rigortype/rigor/issues/4163)）、ループが書き込むすべてのローカル、インスタンス、クラス、グローバル変数はその先で`Dynamic[top]`を読み取ります。ブロック、ラムダ、またはネストされたループの本体配下の`break`はその構文自身のものでありどちらにも数えられませんが、ネストされた`while` / `until`述語のものはエンジンが追わないため両方に数えられます（[#4287](https://github.com/rigortype/rigor/issues/4287)）。クラス変数またはグローバル変数のみを書き込むループも、単一パスのスコープから同様に下限化されます）。値位置は`evaluate`（`LoopValueRecord`）に委譲。
- **`ForNode`:**コレクションを評価し、`ForYieldSlots` / `MultiTargetBinder`経由でインデックスを束縛し（[#3205](https://github.com/rigortype/rigor/issues/3205)、[#3265](https://github.com/rigortype/rigor/issues/3265)、[#3485](https://github.com/rigortype/rigor/issues/3485)）、本体を1回評価し（`loop_content_mutations`と`$_`忘却）、nil注入 + `next`/`break`でjoinし、コレクションの`each`型（本体が要素を変更する場合は`DeepErasure.widen`付き）と`break`値のjoinを返します（[#1216](https://github.com/rigortype/rigor/issues/1216)）。
- **`AndNode` / `OrNode`:**左辺を評価し、ナローイングされた左辺エッジ（`&&`では`truthy`、`||`では`falsey`）下で右辺を評価し、後スコープをjoinします（右辺が終了しない限り）。右辺が`OperandEffects`を持つとき、オペランド終了スコープ（`ran_edge`）から述語エッジを構築します。値位置は`evaluate`に委譲（[#1016](https://github.com/rigortype/rigor/issues/1016)）。
- **`ParenthesesNode`:**内部式を通じてスコープをスレッド化。
- **`CallNode`オペランド（[#1223](https://github.com/rigortype/rigor/issues/1223)）:** `OperandEffects`（深さ到達書き込み、ジャンプ、存続変更）を保持するレシーバー、引数、ブロックパスをRuby順にスレッド化（`safe_navigation_scope`が`&.`上で非nilにナローイング[#1468](https://github.com/rigortype/rigor/issues/1468)）。`OperandChainEffects.after`は上書きされた属性チェーンファクトを無効化（[#3799](https://github.com/rigortype/rigor/issues/3799)）。`OperandWalk`は後続オペランドスコープと型を記録（[#1256](https://github.com/rigortype/rigor/issues/1256)）。スレッド化オペランド呼び出し（`in_operand`）は事後戻り値ナローイング、ivarリセット、自身の正規表現リセットをスキップ。書き込みレシーバー`(x = e).nil?`は`Narrowing.write_receiver_as_read`経由でナローイングし、`(buf ||= []) << x`は`ReceiverAlias.candidates`経由で拡張。
- **`IndexOrWriteNode` / `IndexAndWriteNode` / `IndexOperatorWriteNode`オペランド（[#1272](https://github.com/rigortype/rigor/issues/1272)）:**右辺値評価とレシーバー拡張の前にレシーバー次いでインデックス引数をスレッド化。
- **コンテナリテラルと`RescueModifierNode`:**書き込み／ジャンプを保持するとき子をスレッド化（正規表現式展開は除く）。`RescueModifierNode`は`$!` / `$@`束縛付きで`expr`の送出ソース（ADR-139 R2）からフォールバックに入る。
- **`$!`、`$@`、`$?`（[#1360](https://github.com/rigortype/rigor/issues/1360)）:** `ErrorInfo.rescue_entry`が`$!`（非`Exception`メンバー → `Dynamic[top]`）と`$@`（`Array[String]?`）を束縛して`$?`を忘れ、`begin`/`rescue`修飾子後に復元。
- **`ClassNode` / `ModuleNode` / `SingletonClassNode` / `LambdaNode` / `DefNode`:** class/module/def本体は新しいスコープで評価（`def`には`Constant[:name]`を返し、3つすべてで外側スコープは不変）。`LambdaNode`と`lambda`/`define_method`/`define_singleton_method`ブロックは囲む`return`シンクを中断し、エスケープクロージャエフェクトを外側スコープに適用（[#878](https://github.com/rigortype/rigor/issues/878)）。

### 制御フローエッジ（[ADR-139](../../adr/139-control-flow-edges-from-source-scopes/)、[ADR-138](../../adr/138-run-points-and-deferred-entry/)）

- **`Scope::FieldPolicy::ROWS`:**すべての`Scope`フィールドをそのフォールバックポリシーと`run_point` / `deferred_entry`カラムで分類（`spec/rigor/scope/field_policy_spec.rb`と`FieldPolicy.check!`で固定）。
- **`Inference::ControlFlowEdges`:**すべてのPrismノードクラスをエッジ所有権と`RUN_POINTS`種別（`inert`、`composite`、`call`、`implicit_call`、`definition`、`foreign`。`spec/rigor/inference/control_flow_edges_spec.rb`で固定）で分類。
- **`Inference::RunPoint.level(node, scope)` / `.scan`:** `:none`、`:core`、または`:foreign`を返す（`GuardRebinding.may_rebind?`が使用）。
- **`Inference::RaiseSources`:** `begin`本体と`rescue`修飾子内の送出ポイントでソーススコープを収集。
- **エッジマトリクス:** `spec/integration/edge_matrix_spec.rb`（`spec/fixtures/oracle_rows/edge_matrix.yml`）がCRubyに対して`(edge, storage spelling)`ペアを固定。

### `self`型付けと無名クラス

- `Scope#self_type`はトップレベルで`nil`、`ClassNode`/`ModuleNode`/`class << self`およびシングルトン`DefNode`で`Singleton[<name>]`、インスタンス`DefNode`で`Nominal[<name>]`。`Scope#==`と`Scope#hash`に含まれ、`Scope#join`は不一致時に`nil`にリセット。
- **クラス作成メタ呼び出し**（ブロック付き`Class.new`、`Module.new`、`Struct.new`、`Data.define`）: `Singleton[<name>]`でブロックに入る（外側ローカル保持）。定数書き込み位置（`Const = ...`、`Holder::Const = ...`、`||=`、またはアンラップされた`.freeze` / `Const = Const || ...`、[#590](https://github.com/rigortype/rigor/issues/590)、[#703](https://github.com/rigortype/rigor/issues/703)、[#963](https://github.com/rigortype/rigor/issues/963)）では定数の修飾名を使用し、他では`AnonymousMetaClass.name_for`（`#<Label:path:line:col>`または`Struct::Named` [#2968](https://github.com/rigortype/rigor/issues/2968)）を使用。`K = Struct.new("Named", ...)`は`ENVELOPE_SAME_CLASS_KIND`経由で両方の名前をリンク（[#2979](https://github.com/rigortype/rigor/issues/2979)）。
- `Prism::SelfNode`は`scope.self_type || Dynamic[top]`として型付け（フォールバックイベントなし）。暗黙的self `CallNode`は`scope.self_type`を採用。

### インスタンス・クラス・グローバル変数束縛

- `Scope`はフリーズされた`ivars`、`cvars`、`globals`（`Hash[Symbol, Type]`）を運び、`Scope#==`と`Scope#hash`に含まれ、`Scope#join`で交差されます。未束縛読み取りはフォールバックイベントなしで`Dynamic[top]`を返します。
- **クラスivarプリパス（`class_ivars`）:**インスタンス`def`書き込みを収集（インスタンスメソッド入口でシード、シングルトン`def`では決してしない）。
  - *空シード（[#2499](https://github.com/rigortype/rigor/issues/2499)）:*空の`""`/`[]`/`{}`リテラルは`String`/`Array[untyped]`/`Hash[untyped, untyped]`をシード（`EmptySeed`）。（`OutBufferMutation`が`read`/`readpartial`/`sysread`/`read_nonblock`/`StringIO.new`文字列バッファを同様に拡張。）
  - *定数書き込み（[#2291](https://github.com/rigortype/rigor/issues/2291)）:* `@x = LIT`はファイルの定数テーブル下で型付け（`ConstantIvarValue`）。
  - *宣言済みパラメータ書き込み（[#1154](https://github.com/rigortype/rigor/issues/1154)、[#2321](https://github.com/rigortype/rigor/issues/2321)）:* `@x = expr(param)`は、式が非`untyped`パラメータのみを読み取り、所有者がプロジェクト宣言済み単一オーバーロード非ジェネリッククラスメソッドであり、本体がパラメータを再束縛したり`binding`/`eval`を呼んだりせず、かつ`UnseenIvarWriters` / `IvarWriterCensus`が未見ライターを見つけないとき、パラメータの宣言型をクレジットします。
  - *`attr_writer` / `attr_accessor`（[#541](https://github.com/rigortype/rigor/issues/541)、[#2488](https://github.com/rigortype/rigor/issues/2488)）、`define_method`ブロックとリテラル呼び出し可能引数（[#1768](https://github.com/rigortype/rigor/issues/1768)、[#2169](https://github.com/rigortype/rigor/issues/2169)）、`block_as_methods:` `:receiver_instance`ブロック、`MultiWriteNode` ivarターゲット（`soften_slots: false`、[#1110](https://github.com/rigortype/rigor/issues/1110)）、および`self` `instance_variable_set`（[#1931](https://github.com/rigortype/rigor/issues/1931)）:*すべて`class_ivars`に寄与。
  - *要素ストア（[#2426](https://github.com/rigortype/rigor/issues/2426)）:*型付き`Array[E]` / `Set[E]`シード（`@a = ARGV.dup`）は、クラスのメソッドが要素を格納しうる呼び出しをそのivarに対して行うとき（`ElementStoreFloor`）、そのようなすべての呼び出しが`E`の許容するスカラーリテラル（`@a << "b"`）を格納する場合を除き、`Array[Dynamic[top]]` / `Set[Dynamic[top]]`として読み取らなければなりません（MUST）。削除や並べ替えのみを行う呼び出しは`E`を保持します。値を列挙するかクラスをリファインする`E`（`:add | :sub`、`true | false`、`non-empty-string`、タプル、またはそれを保持するネストした配列）は保持されます: その要素をキーとするルックアップが非nilであることを証明でき、untypedなキーに対してはその`nil`が報告されるためです（[#4218](https://github.com/rigortype/rigor/issues/4218)）。フロアされた`non-empty-array[E]`は、観測されたミューテータがいずれもそれを空にし得ない場合にのみそのウィットネスを保持します。型付き`Hash`シードはフロアされません（[#4159](https://github.com/rigortype/rigor/issues/4159)）。
  - *宣言済みivar型（[#1406](https://github.com/rigortype/rigor/issues/1406)）:* RBS `@x: T` / `attr_* x: T`はチェック中にセンサスjoinをオーバーライド（`rigor sig-gen`ではしない）。
  - *ファイル横断・祖先join（`IvarContributions`、[#2079](https://github.com/rigortype/rigor/issues/2079)、[#2170](https://github.com/rigortype/rigor/issues/2170)、[#2983](https://github.com/rigortype/rigor/issues/2983)）:*再オープンと`ResolutionChain`祖先からの書き込みをjoin（`CensusForeignBlock`が証明可能な外部レシーバーを除外[#2490](https://github.com/rigortype/rigor/issues/2490)）。
- **書き込み前読み取りnilゲート（[ADR-38](../../adr/38-additional-initializers/)）:** `initialize`（`CtorCallCredit`同一クラスヘルパー呼び出しを含む[#4011](https://github.com/rigortype/rigor/issues/4011)）や`additional_initializers:`プラグインメソッドで確実に代入されない限り、または開始時`@x = nil`がすべての非リターンパス上で上書きされない限り（`dead_transient_nil_writes`、[#3419](https://github.com/rigortype/rigor/issues/3419)）、書き込み前に読まれるivarに`Constant[nil]`を追加。`extend self` / `module_function`を持つモジュール本体はその本体書き込みをjoin（[#3635](https://github.com/rigortype/rigor/issues/3635)）。
- **クラスcvarとプログラムグローバルプリパス:** `class_cvars`はインスタンスとシングルトン両方の`def`をシード（クラス本体書き込み[#3204](https://github.com/rigortype/rigor/issues/3204)とファイル内スーパークラスツリー[#3219](https://github.com/rigortype/rigor/issues/3219)をjoin）。`program_globals` / `program_global_seeds`は`$_`、`$~`、`$!`、`$@`、`$?`を除外し、非`nil`コア／stdlib RBSグローバルとファイル書き込みをjoin（[#1362](https://github.com/rigortype/rigor/issues/1362)。セパレータ`$/`、`$,`、`$;`、`$\`、`$-0`、`$-F`、`$-i`は未joinのまま）。
- **複合書き込み（`||=`、`&&=`、`op=`）:**右辺値を評価し（`&&=`はターゲットをtruthyにナローイング[#2214](https://github.com/rigortype/rigor/issues/2214)）、`union(narrow_truthy(curr), rhs)` / `union(narrow_falsey(curr), rhs)` / `curr.send(op, rhs)`経由で結合し（マークなしの証明済み`Constant`ローカル／ivarまたは未書き込み定数上でのみ短絡[#3856](https://github.com/rigortype/rigor/issues/3856)）、再束縛します。

#### 宣言由来来歴マーク（ADR-58）

[ADR-58](../../adr/58-ivar-field-typing/)はフロー生存`nil`を宣言由来`nil`（真の型情報だが、単独では決して診断の燃料にしない）から分離します。

- **キャリア:** `Scope`は`(kind, name)` / `[:global_copy, local, global]`参照のフリーズされた`Set`（`Scope#declaration_sourced?`）を保持し、`Scope#==`（`#hash`ではない）に含まれ、ADR-75/ADR-82に従います（保留のみ、決して発火しない）。
- **6つの確立遷移:**
  1. `:ivar` — `class_ivars`からシードされたivar上のメソッド入口でスタンプ（`with_ivar`でドロップ、`join`で交差）。
  2. `:local` — `@x`が`:ivar`マーク付きのとき`l = @x`（素の読み取り、括弧、またはマーク付きivarの`c ? @x : @y`）でスタンプ（`with_local`でドロップ、`join`で交差）。
  3. `:global` / `:global_copy` — `program_global_seeds`（[#1362](https://github.com/rigortype/rigor/issues/1362)）およびそれらの素／条件コピーにスタンプ。
  4. `:popped_element`（[#3517](https://github.com/rigortype/rigor/issues/3517)）— `v = xs.pop`でスタンプされ、さらに（[#4207](https://github.com/rigortype/rigor/issues/4207)、`UnmatchedCase`）最後の節を過ぎたところで主題のuntypedな部分だけが残る場合に`else`のない`case`/`when`が返す`nil`のみを唯一の`nil`として持つローカル変数（`case`の値が書き込まれる素または括弧付きのローカル変数、および継続するすべての節がnilを含まないままにするローカル変数）にもスタンプされます。また（[#4151](https://github.com/rigortype/rigor/issues/4151)、`IndexedNarrowing::SlotWrite`）`h`への書き込みがスロットナローイングをドロップしたがスロットを空にしたことが証明されていない`x = h[:k]`上、および（[#4356](https://github.com/rigortype/rigor/issues/4356)）型に`nil`を持たない値のスロットへの格納後（埋められたエントリー、[`control-flow-analysis.md`](../../type-specification/control-flow-analysis/)）にもスタンプされます。この種のマークを持ち束縛を名指ししない2つの疑似ローカルがあります: 直前に評価された`case`の値に対する`:"case value"`（次の`case`または`if`でドロップ）、および先行するすべての述語がその変数をテストする`elsif`に対する`:"elsif chain"`です。すべての述語が1つの変数の値またはクラスをテストする`else`なしの`if`/`elsif`チェーンはそのような`case`として読み取られますが、単独の`if`はそうではありません（`with_local`、`retry`、書き込みブロックでドロップ、`join`で交差）。また（[#4367](https://github.com/rigortype/rigor/issues/4367)、`UnknownLengthSlice`）`recv[0, n]`または`recv.slice(0, n)`（素、または`pop`が読み通されるアーム経由）から書かれたローカル変数上にもスタンプされます（`recv`がコアの`Array`、Tuple、またはString（リテラルおよびリファイン済みを含む）であり、`n`が`Dynamic`または`Dynamic`と非負Integerのユニオンであり、`pre_eval:`やメソッドのプロジェクト定義者が見られない場合）。0からのスライスは負の長さのときにのみ`nil`になります。値はその`nil`を保持するため、診断のみが保留されます。
  5. `:gradual_narrowing`（[#2656](https://github.com/rigortype/rigor/issues/2656)）— `Dynamic`からクラスガードでナローイングされたローカルにスタンプ（`call.argument-type-mismatch`で値固定パラメータメンバーを拡張し、ガードが`Object`または`BasicObject`である場合は呼び出しルールの報告を保留[#4373](https://github.com/rigortype/rigor/issues/4373)）。後の述語は両方のエッジ上でそれを保持します。`Object`または`BasicObject`に対する厳密なテスト（`instance_of?`）はその横に`:exact_surface`を記録し（`Scope#with_exact_surface`）、これによりテストが成り立った箇所で呼び出しルールが再びレシーバーを判定するようになります。後の述語は両方を保持し、joinは両側が運ばない限りその記録をドロップします。
  6. `:range_narrowing`（[#4375](https://github.com/rigortype/rigor/issues/4375)）— 数値Range上の`when`または`===`が`Dynamic`または`top`部分から`Numeric`として読み取ったローカルにスタンプ（`Narrowing::CaseLiterals.mark_range_numeric`）。新しい型を残さない述語または節エッジを越えて保持され（`keep_range_marks`）、`with_local`でドロップ、`join`で交差されます。3つの呼び出しルールがこれを読み取ります（下の表）。
- **共有Set（逆のポリシー）:** [ADR-67](../../adr/67-parameter-type-inference/) `:inferred_param`は同じ`Set`（`Scope#inferred_param?`）に共存し、`join`で**ユニオン**し、`with_local`をまたいで**粘着**します（`without_inferred_param_mark`でのみクリア）。`InferredParamGuard.rooted?`はローカル／ivar読み取り、レシーバー、`Array(x)`、リテラル、条件式、`rescue`/`&&`/`||`を追跡します。
- **コンシューマー（`CheckRules::DeclarationSourcedGuard`）:** `DeclarationSourcedGuard`を通じてクエリしなければなりません（MUST）（`Scope#declaration_sourced?`を直接は不可、[#324](https://github.com/rigortype/rigor/issues/324)）:

| ルール | ゲート | 基準 |
| --- | --- | --- |
| `call.undefined-method` | `UndefinedMethod.finding_for` / `union_undefined_method_diagnostic`（`open_guard_narrowed?`） | `Object` / `BasicObject`と型付けされたマーク付きローカルで辞退。そのようなユニオンアームはメソッドを欠くものとして数えません。 |
| `call.wrong-arity` | `WrongArity.diagnostic`（`receiver_class_unproven?` → `open_guard_narrowed?`） | `Object` / `BasicObject`と型付けされたマーク付きレシーバーで辞退。 |
| `call.argument-type-mismatch` | `ArgumentType.diagnostic`（`receiver_class_unproven?` → `open_guard_narrowed?`） | `Object` / `BasicObject`と型付けされたマーク付きレシーバーで辞退。 |
| `call.possible-nil-receiver` | `NilReceiver.diagnostic`（`withholds_nil?`） | マークされた`:local` / `:popped_element`で辞退（`:global_copy`ではそのグローバルへのファイル書き込みが`nil`を含まないときのみ）。 |
| `call.argument-type-mismatch` | `single_argument_mismatch` / `nil_arg_overload_mismatch` | 型が`nil`であるマーク付き引数で辞退。 |
| `call.argument-type-mismatch` | `declaration_sourced_nil_only_mismatch?` | マークされており**かつ**拒否が`nil`のみに起因するとき辞退（[#2863](https://github.com/rigortype/rigor/issues/2863)）。 |
| `call.argument-type-mismatch` | `single_argument_mismatch` / `overload_argument_mismatch`（`written_type`） | グローバルシード／コピーはそれらのグローバルへのファイル書き込みのユニオンで判定。 |
| `call.argument-type-mismatch` | `single_argument_mismatch`（`declared_only_rejection?`） | 拒否されたすべてのメンバーが結合されたグローバルの宣言のみメンバーであるとき保留。 |
| `call.undefined-method` | `diagnostic`（`range_numeric?`、`number_may_answer?`） | 裸または括弧付きの`:range_narrowing`レシーバー上で、`Integer`、`Float`、`Rational`、または`Complex`が応答しうるメソッドに対して辞退（[#4375](https://github.com/rigortype/rigor/issues/4375)）。 |
| `call.wrong-arity` | `diagnostic`（`receiver_class_unproven?` → `range_numeric?`） | `:range_narrowing`レシーバー上で辞退。 |
| `call.argument-type-mismatch` | `diagnostic`（`receiver_class_unproven?` → `range_numeric?`） | レシーバーが`:range_narrowing`である呼び出しで辞退。 |
| `def.return-type-mismatch` | `return_type_mismatch_diagnostic` | グローバルシード／コピーはファイル書き込みで判定、そうでなければ`declared_only_rejection?`で保留。 |

### 定数ルックアップとファイル横断値定数

- **字句的定数ルックアップ（`ExpressionTyper#type_of_constant_read` / `#type_of_constant_path`）:**
  0. 先頭`::`（`Source::ConstantPath.rooted?`）: ステップ1–3をスキップし、トップレベルの素の名前のみ試行（同じマーカーが`Narrowing`を支配[#614](https://github.com/rigortype/rigor/issues/614), [#655](https://github.com/rigortype/rigor/issues/655)）。
  1–2. `Reflection.lexical_nesting_chain`からの`Module.nesting`（宣言入口で記録された`Scope#lexical_nesting` — コンパクト対ネスト[#652](https://github.com/rigortype/rigor/issues/652)、ルート指定ヘッダーリセット[#708](https://github.com/rigortype/rigor/issues/708)。`def`/`class <<`/`Class.new`は継承。呼び出し先本体用の`discovered_def_nestings` + `DefHandle`再水和[#681](https://github.com/rigortype/rigor/issues/681), [#707](https://github.com/rigortype/rigor/issues/707)。空`[]`のトップレベル`def`は呼び出し元ラング前にトップレベルを試行[#716](https://github.com/rigortype/rigor/issues/716)。未記録スコープは`self_type`剥離にフォールバック）。センサススコープは同じチェーンをスレッド化し、`ConstantPathWriteNode`は解決済み先頭セグメント配下に、`self::`は再束縛された`self`配下にキー付け（素の`Object`、動的`self`は辞退[#705](https://github.com/rigortype/rigor/issues/705), [#690](https://github.com/rigortype/rigor/issues/690), [#703](https://github.com/rigortype/rigor/issues/703)）。
  3. 最内冠スコープの祖先（`ResolutionChain` `:constants`順[#1571](https://github.com/rigortype/rigor/issues/1571)。外部`include`/`prepend`モジュールは自身の定数を代表[#1698](https://github.com/rigortype/rigor/issues/1698)。RBS祖先が名前を所有する場合は停止）。
  4–6. 素の`<name>`、`Environment#singleton_for_name`次いで`Environment#constant_for_name`、次いで`fallback_for`を参照。
- **ファイル横断値定数（[#644](https://github.com/rigortype/rigor/issues/644)）:**
  - *公開センサス:*ファイルごと（展開パス[#1556](https://github.com/rigortype/rigor/issues/1556), [#1576](https://github.com/rigortype/rigor/issues/1576)）にすべての代入をリテラル、*メモ*（`||=`のみ）、または*公開不能*（[#3407](https://github.com/rigortype/rigor/issues/3407)）として記録。動的基底書き込みはセグメントワイルドカード配下にファイリング（[#668](https://github.com/rigortype/rigor/issues/668)）。1ファイルでフリーズ済みスカラー（Symbol、Integer、Float、`true`、`false`）として書かれた場合に限り`Type::Constant[v]`を公開。リテラル上では`pre_eval:`をオーバーライドし、非リストファイルがその名前を書いた場合`pre_eval:`は撤回（[#663](https://github.com/rigortype/rigor/issues/663)）。
  - *書かれた候補がラダーを止める（[#1290](https://github.com/rigortype/rigor/issues/1290)）:* `Scope#shadowing_constant_names`（非`||=`書き込み）に存在する任意の候補（最後の素のラングを除く）はウォークを止め、下位ラングが答えたはずなら`Dynamic[top]`（そうでなければ`nil`）を返す。
  - *Truthiness保留（`PublishedConstantGuard.rooted?`）:*プロジェクトが最後のセグメントを公開しており、ファイルが参照の解決先となる名前を代入しないとき`Scope#published_constant?`がtrue（[#3437](https://github.com/rigortype/rigor/issues/3437)）。ガードは呼び出し先のネスト／所有者下で1手続き間ホップを辿る。コピー来歴（`Scope#published_constant_sourced`、`join`でユニオン、[#667](https://github.com/rigortype/rigor/issues/667), [#3443](https://github.com/rigortype/rigor/issues/3443), [#3456](https://github.com/rigortype/rigor/issues/3456)）および同一ファイルエイリアス（`published_constant_alias_names`）が`flow.always-truthy-condition`を保留。
  - *ADR-46エッジ:*ラダー実行前に`constant:<last segment>`を記録、`in_source_constants`ヒット時にファイルエッジ、`Incremental.changed_constant_publications`は`eql?`でディスクリプタを比較。
- **`Environment#constant_for_name`と`PredefinedConstantRefinements`:**閉じたソース列挙テーブル（ユーザー綴り名上の`const_get`なし[#680](https://github.com/rigortype/rigor/issues/680)。`Acceptance#resolve_class`は`autoload?`をチェックし`StandardError`/`ScriptError`/`SystemExit`をrescue）。
- **複数セグメントナローイング（`Narrowing#resolve_class_name_lexically`）:**パス付きクラスガードにも`Module.nesting`ラダーを適用（[#635](https://github.com/rigortype/rigor/issues/635)）。

### 到達可能性レポートティア（[ADR-102](../../adr/102-unused-code-reachability-report/)）

`rigor unused`（`Analysis::Reachability::Scan`および`Graph`）はプロジェクト所有宣言を以下に分類します: (1) `candidates`（到達不能。マーク＆スイープ）、（2）`undecidable`（リテラル先頭／アンカー付きレシーバー境界を持つ動的`const_get` / `constantize` [#1734](https://github.com/rigortype/rigor/issues/1734), [#1761](https://github.com/rigortype/rigor/issues/1761), [#4067](https://github.com/rigortype/rigor/issues/4067)）、（3）`test_only`（`:test`ファイルからのみ到達可能）、（4）`namespaces`（到達可能宣言の未到達親）。定数解決は`Reflection.resolve_constant_type` + 末尾セグメント剥離を反映（[#625](https://github.com/rigortype/rigor/issues/625)、[#4075](https://github.com/rigortype/rigor/issues/4075)）。

### 宣言位置オーバーライド、join、およびスコープインデックス

- **宣言オーバーライド（`declared_types`）:** `ExpressionTyper#type_of`はまず`scope.declared_types[node]`を確認。`ScopeIndexer.index`は最外`ClassNode`/`ModuleNode#constant_path`を`Singleton[<qualified-path>]`にマップ。プロジェクトソースがネストされたものではなくトップレベルルートを宣言しているとき、名前空間内のコンパクトヘッダーは`DiscoveryIndex#header_anchors`経由で再アンカー（[#3538](https://github.com/rigortype/rigor/issues/3538)、[#986](https://github.com/rigortype/rigor/issues/986)）。
- **nil注入付きjoin:** `StatementEvaluator`は`Scope#join`前に片側束縛名に`Constant[nil]`を注入。`Inference::UntypedRejoin`（[#1840](https://github.com/rigortype/rigor/issues/1840)）はjoinされた型が依然`Dynamic`を保持するユニオンであるとき、`if`/`case`/`&&`/`||`/ループマージ後に未書き込みの`Dynamic[top]`ローカルを復元。
- **ノードごとスコープインデックス（`ScopeIndexer.index`）:** `Hash#default`としてシード済み`default_scope`を持つ同一性キー付き`Hash{Prism::Node => Scope}`を返す。未進入の`&&`/`||`/`if`/`unless`/`while`/`until`/`case`/`&&=`および値位置呼び出しブロックは評価され（`NodePropagation`）、未進入クロージャ／本体はシャドウされたローカルと捕捉された書き込みローカルを`Dynamic[top]`に再束縛（[#1246](https://github.com/rigortype/rigor/issues/1246)、[#1696](https://github.com/rigortype/rigor/issues/1696)）。`StatementEvaluator`は`tracer: nil`で実行。`skipped_defs:`（`DefNode`の同一性集合、デフォルト`nil`）は評価がそれらの`def`に入るのを防ぎます: ファイルのテーブルは引き続きそれらから構築され、他のすべてのノードは完全なインデックスが与えるスコープを保持しなければなりません（MUST）が、再帰サイクル内で推論されるメソッド戻り値は、戻り値メモがサイクルのどのメソッドを先に問い合わせたかに依存するため、一方では`Dynamic[top]`を、他方では型を読み取る場合があります（[ADR-84](../../adr/84-cross-file-return-memo-scoping/) WD6）。インデックスが除外したノードは`nil`を返します（`Hash#default`が`nil`）。参照台帳のみがこれを渡します。
- **キー存在再ウォーク（`KeyPresenceGuard`、[#1703](https://github.com/rigortype/rigor/issues/1703)）:** `call.possible-nil-receiver`はガード保持ファイルごとに高々1回の分離された再ウォークをトリガーし、再ウォークが`nil`を剥がしたときにのみ保留。

### ファイル横断メソッドディスカバリー（ADR-24）

- **`Scope`クエリ:** `user_def_for`、`user_def_site_for`、`top_level_def_for`（抑制サーフェス）、`bindable_top_level_def_for`（ファイル横断`opaque_block_self?`ブロックでのみ辞退。`CallLadder::TopLevelDef`は辞退時に`Dynamic[top]`を回答[#2861](https://github.com/rigortype/rigor/issues/2861)）、`superclass_of`、`ancestor_name_candidates`（`discovered_header_nestings`由来[#682](https://github.com/rigortype/rigor/issues/682), [#728](https://github.com/rigortype/rigor/issues/728)）、`includes_of`（検索順[#1173](https://github.com/rigortype/rigor/issues/1173)）、`discovered_method_visibility`。
- **`Scope::ResolutionChain.for(scope, class_name, side, flavor)`:** CRuby線形化（クラス前に`prepend`、後に`include`、`:singleton`上に`extend` + concern `ClassMethods` / フック拡張モジュール、[#1567](https://github.com/rigortype/rigor/issues/1567)、[#1592](https://github.com/rigortype/rigor/issues/1592)、[#2992](https://github.com/rigortype/rigor/issues/2992)、[#2998](https://github.com/rigortype/rigor/issues/2998)、[#3020](https://github.com/rigortype/rigor/issues/3020)）。`settle(unknown_for:)`は`Relevance.discharged?`（ADR-119 WD2）経由でマークを免責。`spec/rigor/scope/ancestry_walker_detection_spec.rb`がすべてのウォーカーを固定。
- **`Inference::DefinerResolution`:** `resolve(scope, class_name, method_name, side, question:, from: 0)`は`Known`、`UNKNOWN`、または`ABSENT`を返す（呼び出しサイトは3アームの`case/in`でなければならず（MUST）、`definer_resolution_case_in_spec.rb`で固定）。`OverrideVisibility`/`OverrideSupport`、`VisibilityMismatch`、`SourceArity`、`CallLadder::UserMethod`（インスタンス`:definer`）、および`SingletonHookDecline`（シングルトン）が消費。`DefinerResolution.candidate_set`は定義リスティング／編集を提供（[ADR-119](../../adr/119-discovery-fact-certainty/) A1–A6、[#3560](https://github.com/rigortype/rigor/issues/3560)）。
- **トップレベル`def`拒否権:** `self_type`がプロジェクト祖先、`Struct`/`Data`メンバー、`::Object`前のRBSメソッド、オープン名／無名ミックスインチェーン（[#2968](https://github.com/rigortype/rigor/issues/2968)、[#2994](https://github.com/rigortype/rigor/issues/2994)）、またはプラグイン`dynamic_return` / ADR-16合成メンバー（[#963](https://github.com/rigortype/rigor/issues/963)）経由で名前に答えるとき、`ExpressionTyper`はトップレベル`def`の束縛を辞退。
- **`class << Const`とブロック`self`マーク:** `class << Const`（または`class << Const = expr`）は`Const`配下に`:singleton` defを登録。`opaque_block_self?`（`SelfPreservingBlock`ではスキップ[#2861](https://github.com/rigortype/rigor/issues/2861), [#2909](https://github.com/rigortype/rigor/issues/2909)）と`block_self_unknown?`（[#1717](https://github.com/rigortype/rigor/issues/1717)）は型を変えずに`self.m` `call.undefined-method`を抑制。`self`上の`define_method`は、リテラルブロックおよびリテラル呼び出し可能引数（[#2169](https://github.com/rigortype/rigor/issues/2169)）について、本体`self`を`Nominal[X]`にナローイングし（`singleton_class_body?`が成り立たない限り）継承ivarをドロップ（[#1695](https://github.com/rigortype/rigor/issues/1695)）。`Scope#toplevel?`が`call.unresolved-toplevel`をゲート（`RebindingBlockCallees`では辞退[#1817](https://github.com/rigortype/rigor/issues/1817), [#2186](https://github.com/rigortype/rigor/issues/2186)）。

### Rubyリファインメント（`Module#refine` / `using`）とローカルシングルトンDef（[ADR-121](../../adr/121-ruby-refinement-typing/)、[#1120](https://github.com/rigortype/rigor/issues/1120)）

- **記録（`Scope::DiscoveryIndex#discovered_refinements`）:** `{refined_class => {method => [modules]}}`（`class_body_refine?`をスキップ[#1689](https://github.com/rigortype/rigor/issues/1689)）に加え、未読本体（`RefineCensus`）、非定数ターゲット、および`:refine`リテラル（`RefineSelf`、[#1796](https://github.com/rigortype/rigor/issues/1796)、[#2203](https://github.com/rigortype/rigor/issues/2203)）用の`REFINEMENT_WILDCARD`（`"*"`）行を記録。
- **有効追跡（`Inference::InEffectRefinements`）:**字句的`using`（`ResolutionChain`経由で展開[#1671](https://github.com/rigortype/rigor/issues/1671)）、`refine`ブロック、`Proc#refined`リテラル（[#1666](https://github.com/rigortype/rigor/issues/1666)）、およびプラグイン`block_as_methods:` `refinements:`（[#1667](https://github.com/rigortype/rigor/issues/1667)）を順序付け。`UNKNOWN`は解決不能な有効化をマーク。
- **診断と型付け:**
  - 可視性ルールは有効モジュールがそのメソッドを定義しているか`opaque_module?`（非コア／非stdlib未宣言モジュールまたはターゲットワイルドカード）のとき辞退。`call.wrong-arity` / `call.argument-type-mismatch`は、証明済み定義者（`DefinerResolution` `Known`または`CRubyDefiners` [#1663](https://github.com/rigortype/rigor/issues/1663)）がリファインメントの手前で答えない限り`refined_redefinition_in_effect?`経由で辞退。
  - `CallLadder::Refined`（`RefinedDispatch.winner`）はレシーバーレベルを辿り、勝ったプロジェクトrefine本体を再型付けし（refine def上の`def.return-type-mismatch`を辞退）、`UNKNOWN`/不透明/ワイルドカード/`Singleton`ヒットでは`Dynamic[top]`を答え、`refinement:<name>` + `refinement:*`を記録。
  - `sig-gen`は`refine`本体をスキップ（[#1763](https://github.com/rigortype/rigor/issues/1763)）。
- **ローカルシングルトン`def`（`def o.m`）:** `def o.m`が同じローカルスコープにあるとき`call.undefined-method`は`o.m`を辞退。

### `StatementEvaluator#initialize(on_enter:)`

`on_enter:`（デフォルト`nil`）は各`evaluate(node)`呼び出しの開始時に`(node, scope)`付きで1回呼び出され、すべての再帰的`sub_eval`を通じてスレッド化されます。

## パラメータ、ターゲット、パターン、ブロックバインダー

- **`MethodParameterBinder.new(environment:, class_path:, singleton:, source_path: nil, scope: nil)`:**
  - 順序付き`Hash{Symbol => Type}`を返す（無名`*`/`**`はスキップ、欠落RBS → `Dynamic[top]`）。
  - パラメータシェイプが揃う一致オーバーロードをユニオン（`SlotLanding`、[#2681](https://github.com/rigortype/rigor/issues/2681)）。任意の`(?)`オーバーロードは`Dynamic[top]`を強制（[#1430](https://github.com/rigortype/rigor/issues/1430)）。`*rest` → `Array[T]`、`**kw_rest` → `Hash[Symbol, V]`。
  - 許可リスト済みRBS完全祖先上のオーバーライドはADR-43 WD8経由で束縛（`initialize`と`BasicObject`..`Class`を除く）。
  - パススコープの`Plugin::ProtocolContract`（ADR-28）は契約された位置スロットを遅延オーバーライド。
- **呼び出しサイト引数シェイプ（`#call_arg_types` / `#bind_params_from_call_types`、[#1125](https://github.com/rigortype/rigor/issues/1125)）:**
  - 閉じたSymbolキー付き`HashShape`を持つ`f(**h)`はキーワード束縛のためにそのシェイプを渡す（リテラル`**{}`はドロップ[#3099](https://github.com/rigortype/rigor/issues/3099)、開／混合／動的`**`は位置対応なしで束縛[#3191](https://github.com/rigortype/rigor/issues/3191)）。`**rest`は残りの閉シェイプペアを束縛。
  - 位置splatは、すべてのsplatが非`Hash`要素配列リテラル（`*[1, 2]`、[#3157](https://github.com/rigortype/rigor/issues/3157)）でない限り位置対応なしで束縛（[#1237](https://github.com/rigortype/rigor/issues/1237)）。
  - `def m(...)`は呼び出しをまたいで呼び出し元の`arg_types`（名前付きパラメータを除く）を転送。
- **`MultiTargetBinder`:** `Tuple`を要素ごとに分解、`Array[T]`を`T` + `Array[T]`残りに分解（`soften_slots: false`でない限り固定スロットを楽観的としてマーク）、非`to_ary`値を`[rhs]`として扱い（[#1094](https://github.com/rigortype/rigor/issues/1094)）、メンバーごとにユニオンし（非nilアームに対して素の`nil`を軟化）、`MultiTargetNode`に再帰。`ivars`、`index_targets`、`non_locals`（`@@c`/`$g`は非軟化[#3122](https://github.com/rigortype/rigor/issues/3122)）を報告。
- **パターン束縛（`case/in`、`expr in pat`、`expr => pat`、[#1122](https://github.com/rigortype/rigor/issues/1122)）:** `PatternBindings.apply_in_pattern_bindings`は`MultiTargetBinder.decompose_slots`経由で分解し（`[rhs]`ラップなし、楽観的マークなし）、`DataInstance`/実体化済み`StructInstance`/RBS/ユーザーdef上の`deconstruct`/`deconstruct_keys`を読み取り、不透明主語をクラス制約にナローイングし、ユニオンを分配し（証明可能に不一致なメンバーを省略）、`CaseMatchNode`が`else`を欠くとき`nil`フォールスルーを省略。
- **`BlockParameterBinder`と`MethodDispatcher.expected_block_param_types`:**
  - `expected_block_param_types`はブロックオーバーロード（`block_required: true`）を選択し、`VaryingBlockSupply`（`SlotLanding.range`、キーワードハッシュ末尾[#3485](https://github.com/rigortype/rigor/issues/3485)）を処理し、拡張せずに`self`型引数を保持し（`SelfSubstitute` [#1130](https://github.com/rigortype/rigor/issues/1130)）、`Union`の一致を要求（ミス時は`[]`を返す）。
  - `BlockParameterBinder`は`SlotLanding.fixed(..., strict: false)`経由で束縛し、単一値auto-splatを`BlockAutoSplat`（[#1093](https://github.com/rigortype/rigor/issues/1093)、[#1116](https://github.com/rigortype/rigor/issues/1116)）に委譲し、`NumberedParametersNode`（`_1`、`_2`、...、`_2+`はauto-splat [#1108](https://github.com/rigortype/rigor/issues/1108)）と`ItParametersNode`（`it`）をサポート。
  - `StatementEvaluator`は呼び出し後スコープからブロックエフェクトを隔離し、`ExpressionTyper#call_type_for`は`MethodDispatcher`に`block_type:`を渡すためにブロック本体を型付け。

## ナローイング

`Rigor::Inference::Narrowing`は`StatementEvaluator`が消費する純粋なモジュールです:

- **型レベルプリミティブ:** `narrow_truthy`、`narrow_falsey`（`Bot`となる対象: `nil` / `false`以外の`Constant`、`NilClass` / `FalseClass`以外の`Nominal`、`Singleton`、`Tuple`、`HashShape`、`non-negative-int`以外の整数範囲、浮動小数点範囲、および`Data` / `Struct`クラスオブジェクト、そのような基底上の`Difference`または`Refined`、そのようなメンバーのみの`Union`、およびそれを証明するメンバーを持つインターセクション（`Dynamic` / `Top`はなく、`Object`、`Kernel`、`BasicObject`は何も証明しない[#4165](https://github.com/rigortype/rigor/issues/4165)）。`Data` / `Struct`インスタンスはそのリストに含まれません。なぜならプロジェクトが`.new`を再定義していても`.new`がそれを返すためであり（[#2350](https://github.com/rigortype/rigor/issues/2350)）、したがって`a && b`のfalseyフラグメントはそれを保持します（§「楽観的nilなしルックアップと`OptimisticOrigin`」、falseyエッジ記録）。バインドされたメソッドも同様に含まれません（[#4263](https://github.com/rigortype/rigor/issues/4263)）。`non-negative-int`も含まれません。なぜならすべてのsize呼び出しがそのように型付けされ、`Range#size`は数えられない範囲に対して`nil`を返すためです（[#4315](https://github.com/rigortype/rigor/issues/4315)）。このリストは依然として与えられた型を信頼するため、`Data`メンバー読み取りが`initialize`の書き換える`.new`引数を返す場合（[#4316](https://github.com/rigortype/rigor/issues/4316)）、あるいは`rand`やIntegerフォールド、または推論戻り値が再定義やサブクラスオーバーライドを無視する場合（[#4317](https://github.com/rigortype/rigor/issues/4317)）には、正しいコード上で条件が報告されることがあります。`OptimisticOrigin.always_truthy_type?`がこれをミラーリングします。安全ナビゲーション述語のfalseyエッジ上では、`nil&.pred`が`nil`であるため`nil`レシーバーが`nil`のまま残り、別変数との相関のみが除外する`nil`を報告することがあります）、`narrow_nil`（`Dynamic`/`Top` → `Constant[nil]`）、`narrow_non_nil`、`narrow_equal` / `narrow_not_equal`（信頼されたリテラルのみ、Floatは不可）、`narrow_class` / `narrow_not_class`（`:unknown` → `Dynamic[top]`、`Singleton` `extend`祖先[#898](https://github.com/rigortype/rigor/issues/898)、`UnreachableClauseCollector`用の`disjoint_nominal_guard?` [#1429](https://github.com/rigortype/rigor/issues/1429)を処理）。
- **述語レベル`Narrowing.predicate_scopes(node, scope)` → `[truthy_scope, falsey_scope]`:**
  - `ParenthesesNode`、`StatementsNode`（最後の文）、`LocalVariableReadNode`、`GlobalVariableReadNode`、`ConstantReadNode`、`ConstantPathNode`（グローバル／定数用に`guard_records`を記録）。
  - `CallNode`（ブロックなし、非nilレシーバー）:
    - `recv.nil?` / `recv&.m.nil?`、`!recv`（エッジ入れ替え）。
    - `is_a?` / `kind_of?` / `instance_of?`（ローカル、ivar、グローバル、定数）。
    - `local == literal` / `!=`（`local_binding`または`relational`ファクトを添付）。
    - `Array`ローカル上の`empty?` / `any?` / `none?` → `non-empty-array[T]`（`ShapeDispatch` `pop`が`T`を返す[#3338](https://github.com/rigortype/rigor/issues/3338)）。
    - 数値`<`/`<=`/`>`/`>=`/`between?`/`positive?`/`negative?`/`zero?`/`nonzero?`および`nan?`/`finite?`（ADR-109 WD5）。
    - `respond_to?(:sym)`（truthyは`NilClass`が`:sym`を定義しない限り`nil`を剥がし、`lacks_method?`メンバーをドロップ）。
    - `=~` / `!~`（`RegexGroups.analyze` [#3735](https://github.com/rigortype/rigor/issues/3735)、`gated_regex_match_edges` [#1494](https://github.com/rigortype/rigor/issues/1494)、`MatchRebinding`フレームスロット追跡[#1358](https://github.com/rigortype/rigor/issues/1358)/[#1364](https://github.com/rigortype/rigor/issues/1364)/[#1365](https://github.com/rigortype/rigor/issues/1365)、`MatchDataFolding`スライス／グループ[#1381](https://github.com/rigortype/rigor/issues/1381)/[#4102](https://github.com/rigortype/rigor/issues/4102)）。
    - `gets` / `readline`（`LastLine.predicate_scopes` / `ImplicitSelf.reader?` [#1359](https://github.com/rigortype/rigor/issues/1359), [#1415](https://github.com/rigortype/rigor/issues/1415)）。
    - `RBS::Extended` `%a{rigor:v1:predicate-if-true|false <target> is <Class>}`（パラメータローカルと`self`レシーバー）。
    - `recv === target`（Class/Module、Range、Regexpリテラル[#1955](https://github.com/rigortype/rigor/issues/1955)）。
  - `AndNode`、`OrNode`、`IfNode`/`UnlessNode`（`CONDITIONAL_GUARD_DEPTH = 2`で上限、[#1017](https://github.com/rigortype/rigor/issues/1017)）。
- **`StatementEvaluator`統合:** `VersionGuard.verdict(predicate)`が`Narrowing.predicate_certainty`およびADR-101に優先（`DeadVersionGuardArms`および`RubyDeprecations` [#1692](https://github.com/rigortype/rigor/issues/1692)）。

### クロージャ、キャプチャ、変更拡張、ナローイングストア

- **`ClosureEscapeAnalyzer.classify`:** `:non_escaping`、`:escaping`、または`:unknown`を返す（オブジェクトエフェクトテーブル + プロジェクト`Enumerable`祖先から射影[#1234](https://github.com/rigortype/rigor/issues/1234)）。`:escaping`/`:unknown`は`:closure_escape`ファクトを添付して再束縛・捕捉されたローカル／ivar／cvarを`Dynamic[top]`に落とし、`:non_escaping`（およびブロック内の`Kernel#loop` [#2925](https://github.com/rigortype/rigor/issues/2925)）は上限付き`BodyFixpoint`書き戻しを実行（[ADR-56](../../adr/56-block-captured-local-mutation/)。ローカル対ivar/cvarで別々に収束し、結合している場合は共同で再実行）。
- **`BlockCallTiming`:** `EXACTLY_ONCE_IMMEDIATE`（`Kernel`上の`tap`/`then`/`yield_self` [#1095](https://github.com/rigortype/rigor/issues/1095)）は本体が`bot`で`never_completes_normally?`のとき通常戻り値をドロップし、`loop_may_complete?`は`Kernel#loop` `bot`を`Dynamic[top]`に拡張（[#1107](https://github.com/rigortype/rigor/issues/1107)）。
- **反復ブロックとフォールド（[#587](https://github.com/rigortype/rigor/issues/587)、[#617](https://github.com/rigortype/rigor/issues/617)、[#1412](https://github.com/rigortype/rigor/issues/1412)、[#2123](https://github.com/rigortype/rigor/issues/2123)、[#1889](https://github.com/rigortype/rigor/issues/1889)）:**
  - `threaded_block_body_type`はその場変更（`SHAPE_MUTATORS`、`CONTENT_WRITE_NODE_CLASSES`）をカウント。
  - 要素ごと`Tuple`フォールド、ペアごと`HashShape`フォールド（`ReceiverBlindBlock`、`transform_keys!` CRuby順）、`inject`/`reduce`フォールド、および汎用反復ブロックパス（`BlockRepetition.may_repeat?`、`BlockRunCount` [#2301](https://github.com/rigortype/rigor/issues/2301)）が`BodyFixpoint` + `UnknownStoreWidening` + `UnthreadedRebinds`下限を敷く（`OptimisticOrigin`マークを保持、`JumpTargets`が`next`をjoin）。
  - 反復ブロック上の文パスは変更されたキャプチャ上で`UnknownStoreWidening`とともに進入し、`nil`/`false`センチネル再束縛上に`Dynamic[top]`をjoinし、`collect_repeated_block_returns`が後続反復の`return`を収集。
  - `each_with_object_value`（[#2411](https://github.com/rigortype/rigor/issues/2411)）は`memo_escapes_scan?`がfalseのとき値位置でメモストアをjoin。
- **インスタンス変数および内容変更の拡張:**
  - `ReflectiveIvarWrite`（[#1889](https://github.com/rigortype/rigor/issues/1889)）、`SelfCallIvarWrites`（[#1596](https://github.com/rigortype/rigor/issues/1596)）、`InterveningIvarReset`（[#1963](https://github.com/rigortype/rigor/issues/1963)、[#1402](https://github.com/rigortype/rigor/issues/1402)）、および`DirectIvarWrites`（[#2039](https://github.com/rigortype/rigor/issues/2039)、[#2482](https://github.com/rigortype/rigor/issues/2482)）が呼び出しや条件をまたぐivar無効化とADR-58マーク保持を支配。
  - `MutationWidening` / `ContentJoin` / `RewriteMutation` / `SetMutation` / `StringMutation` / `HashLookupMutation`: メンバーごとのユニオン拡張（[#645](https://github.com/rigortype/rigor/issues/645)）、`:mixed` `Array | Hash`分割（[#631](https://github.com/rigortype/rigor/issues/631)）、空証人`Difference`保持（[#936](https://github.com/rigortype/rigor/issues/936)）、スプライス`[]=`（[#1140](https://github.com/rigortype/rigor/issues/1140)）、`ElementReadWidening`（[#643](https://github.com/rigortype/rigor/issues/643)、[#2363](https://github.com/rigortype/rigor/issues/2363)）、漸進的／精密`Array`/`Set`再成長（[#580](https://github.com/rigortype/rigor/issues/580)、[#2361](https://github.com/rigortype/rigor/issues/2361)）、型付き対称書き換え`map!`/`collect!`/`flatten!`（[#2427](https://github.com/rigortype/rigor/issues/2427)）、変更ブロック後の`DeepErasure.widen`（[#2262](https://github.com/rigortype/rigor/issues/2262)、[#2287](https://github.com/rigortype/rigor/issues/2287)）、`#540`定数／cvar変更センサス（`MutatedElementCensus` [#3243](https://github.com/rigortype/rigor/issues/3243)）、および`LoopStoreSites`（[#3337](https://github.com/rigortype/rigor/issues/3337)）。
  - **呼び出し先、エイリアス、構築下限:** `CalleeWriteCensus` + `CalleeMutationChain`（64ノード上限、[#2104](https://github.com/rigortype/rigor/issues/2104)、[#2336](https://github.com/rigortype/rigor/issues/2336)、[#2595](https://github.com/rigortype/rigor/issues/2595)）、`AliasMutationFloor`（[#2335](https://github.com/rigortype/rigor/issues/2335)、[#3534](https://github.com/rigortype/rigor/issues/3534)一意借用下限）、`OpaqueMutation` + `DeferredMutation`（[#3340](https://github.com/rigortype/rigor/issues/3340)）、`:synthesised`/`:grown`構築ファクト（[#2555](https://github.com/rigortype/rigor/issues/2555)）、および`RemoverNarrowing`（[#2608](https://github.com/rigortype/rigor/issues/2608)）。
  - **複合式とインデックス`||=`規則:** `ExpressionTyper`は変数およびインデックスの複合書き込み（`h[k] op= v`）を`StatementEvaluator`と同一に型付けし、`bot`/falsey右辺値、束縛定数、反復ブロックサイト（`RepeatedOrWrites.sites`）、および直線既充填サイト（[#1885](https://github.com/rigortype/rigor/issues/1885)）に対する未束縛`||=`メモ楽観主義を保留。
- **スコープが運ぶナローイングストア:**
  - `indexed_narrowing`（`Hash`/`Array`上の単一リテラルキーに対する`h[k] ||= default`。`IndexedNarrowing.invalidate_indexed_write`によりキーごとまたはレシーバー全体で無効化[#1218](https://github.com/rigortype/rigor/issues/1218)）。
  - `method_chain_narrowing`（単一ホップ引数なしチェーン。`ChainReadStability.stable_read?`呼び出しをまたいで保持[#3807](https://github.com/rigortype/rigor/issues/3807)、書き込み／非反復可能呼び出しで無効化[#2693](https://github.com/rigortype/rigor/issues/2693)）。
  - `constant_narrowing`、`guard_records`、および`bot_guard_classes`（[#1429](https://github.com/rigortype/rigor/issues/1429)、[#1446](https://github.com/rigortype/rigor/issues/1446)）: `GuardRebinding.may_rebind?`が成り立つ箇所ではどこでも`Scope#forget_guard_narrowings`によって元に戻される。

## 特殊変数

[`global-variables.md`](../../type-specification/global-variables/)が観測可能な契約を拘束します。すべての特殊変数は`Scope#globals`のキーです:

| 変数 | スロット | シード | 束縛元 | 忘却元 |
| --- | --- | --- | --- | --- |
| `$~`、`$&`、`` $` ``、`$'`, `$+`、`$1..$N` | メソッドフレーム（`MatchRebinding::Frame`） | なし（`$N`/後方参照は`String \| nil`を読む） | `Narrowing::RegexMatch`（`=~`、`!~`、`when /re/`、`MatchWriteNode`）、`$~`書き込み | `Scope#forget_match_globals`（一致前、`MatchRebinding.block_entry`、文／オペランド再束縛） |
| `$_` | メソッドフレーム（`Frame`） | なし | `LastLine.predicate_scopes`（`gets`/`readline`）、`$_`書き込み | `Scope#forget_last_line`（`LastLine.may_set?` / `block_entry`）、不一致時の`Scope#join` |
| `$!`、`$@` | Rescueフレーム | なし | `ErrorInfo.rescue_entry` / `.modifier_entry`（`ErrorInfo.guarded?`でない限り） | `ErrorInfo.restore`、`EnsureNode`、定義者／ルート／クロージャ入口 |
| `$?` | スレッド | なし（`Process.last_status`は`process.rbs`にフォールバック） | `LastStatus.after`（`clears_last_status`でない限り） | `ErrorInfo.rescue_entry`、リトライ本体、`EnsureNode`復元、未束縛との`Scope#join`、スレッド／Ractorルートおよびクロージャ入口（ファイバールートでは保持） |
| コア／stdlib宣言済みグローバル（非セパレータ） | プロセス | `program_global_seeds`（非`nil` RBS + ファイル書き込み、ADR-58 `:global`マーク） | 書き込み（`Scope#with_global`）、ガード（`with_guarded_global`） | `Scope#forget_guard_narrowings`（ガードのみ元に戻す、`$stdout`/`$>`は相互無効化） |
| セパレータ（`$/`、`$,`、`$;`、`$\`、`$-0`、`$-F`、`$-i`）およびプロジェクト／ユーザーグローバル | プロセス | ファイル書き込みのみ（マークなし） | 書き込み、ガード | `Scope#forget_guard_narrowings` |

すべてのブロック入口は`MatchRebinding.block_entry`（`GuardRebinding.block_entry` → `FreshFrameBlocks.entry`または`closure_entry` + `LastLine.block_entry` + マッチグローバル規則）を実行します。`CheckRules::SpecialGlobalWrite`は`SpecialGlobalSetters`と`GlobalWriteCensus`を使用して書き込みをチェックします。

## 環境サーフェス

`Rigor::Environment`は`class_registry`、`rbs_loader`、`project_patched_methods`、`dependency_source_index`、`synthetic_method_index`、`plugin_registry`、および`hkt_registry`を公開します:

- **`ClassRegistry`:** `Integer`、`Float`、`String`、`Symbol`、`NilClass`、`TrueClass`、`FalseClass`、`Object`、`BasicObject`を常に登録しなければなりません（MUST）。
- **`RbsLoader`:** `class_known?`、`class_ordering`（`:equal`、`:subclass`、`:superclass`、`:disjoint`、`:unknown`）、`instance_method`、`singleton_method`、`libraries`、`signature_paths`を公開します。未知のライブラリと欠落パスはフェイルソフトします。
  - *ローダー衛生とオーバーレイ:*シャドウライブラリ省略（`bigdecimal-math`）、`UNSOUND_CORE_SHIMS`アンロード（`rbs` `enumerable.rbs` [#1109](https://github.com/rigortype/rigor/issues/1109)）、`LIBRARY_SUPPLEMENT_*`ゲート、`RBS_LINE_CORE_OVERLAYS`（`hash_rbs3.rbs`、`enumerable_minmax_by.rbs`、rbs 4.4.0自身が宣言するRuby 4.1追加分は4.4未満のみ[#4177](https://github.com/rigortype/rigor/issues/4177)、`json_fragment.rbs`は4.3以降のみ`JSON::Fragment`が宣言されている場合[#4347](https://github.com/rigortype/rigor/issues/4347)）、`CoreContinuationOverlays`（`range_percent.rbs`、`io_buffer_rbs44.rbs`、`io_buffer_offsets.rbs`、`proc_rbs44.rbs`、`ruby_vm_to_binary.rbs`、`ruby_vm_runtime_stats.rbs`、`ractor_port_timeout.rbs`、`enumerator_lazy_tap_each.rbs` / `enumerator_lazy_tap_each_rbs35.rbs`: これら`| ...`継続またはパラメータデフォルト一致オーバーレイのみが、`core_root:`を含むロード中のコアが継続元のすべてのメソッドを宣言しているか、その`Enumerator::Lazy`パラメータデフォルトに一致する場合に限ってロードされる[#4189](https://github.com/rigortype/rigor/issues/4189), [#4198](https://github.com/rigortype/rigor/issues/4198), [#4200](https://github.com/rigortype/rigor/issues/4200), [#4399](https://github.com/rigortype/rigor/issues/4399)）、`PRISM_LINE_VENDORED_DIRS`（`prism/`）、`RequiredFeatures::VENDORED_DIRS`（`prime` + `GatedSignaturePlan` [#1700](https://github.com/rigortype/rigor/issues/1700), [#1713](https://github.com/rigortype/rigor/issues/1713)）、`AnalyzerGemLines`不一致オープン（[#4110](https://github.com/rigortype/rigor/issues/4110)）、`RbsCollectionDiscovery`（`DEFAULT_LIBRARIES`、非ゲートベンダリングディレクトリ、`ProjectPathGems` [#2441](https://github.com/rigortype/rigor/issues/2441)、`_`プレフィックスディレクトリ[#3030](https://github.com/rigortype/rigor/issues/3030)、`signature_paths:`コピーをスキップ、`stdlib`エントリーをロード[#2946](https://github.com/rigortype/rigor/issues/2946)、従属`BundleSigDiscovery`コピー[#2978](https://github.com/rigortype/rigor/issues/2978)）、`VendoredSignaturePlan`（[#2470](https://github.com/rigortype/rigor/issues/2470)）、`gem_overlay`遅延スタンドダウン（[#2974](https://github.com/rigortype/rigor/issues/2974)、`addressable` [#2857](https://github.com/rigortype/rigor/issues/2857)）、`InlineGenericParams`（[#3812](https://github.com/rigortype/rigor/issues/3812)）、および`enumerable.rbs` / `proc.rbs`コアオーバーレイ。
- **クエリとファクトリー:** `nominal_for_name`、`singleton_for_name`、`class_known?`、`Environment.default`（RBSコア）、`Environment.new`（RBS盲目）、`Environment.for_project`（`DEFAULT_LIBRARIES`をマージ、呼び出しごとに新規）。
- **`ProjectPatchedMethods`（[ADR-17](../../adr/17-monkey-patch-pre-evaluation/)）:** `pre_eval:` def、エイリアス（[#1702](https://github.com/rigortype/rigor/issues/1702)）、可視性、`module_function`コピー（[#3056](https://github.com/rigortype/rigor/issues/3056)、[#2108](https://github.com/rigortype/rigor/issues/2108)）、および`include`/`prepend`ミックスイン（[#1708](https://github.com/rigortype/rigor/issues/1708)）を追跡し、`#callable?`可視性を強制します。
- **`Plugin::Registry`とオープンレシーバー:** `GEM_OVERLAY_OPEN_RECEIVERS`（`activesupport`オーバーレイでゲート[#632](https://github.com/rigortype/rigor/issues/632)）、`CORE_OVERLAY_OPEN_RECEIVERS`（`OpenStruct` [#1456](https://github.com/rigortype/rigor/issues/1456)）、`ruby_library_reopen?`（[#2174](https://github.com/rigortype/rigor/issues/2174)）、および`data/builtins/skeleton_classes.yml`のクラスとRBSスーパークラスチェーンにそれを持つクラスに対する`skeleton_receiver?` / `skeleton_ancestor?`（[#4310](https://github.com/rigortype/rigor/issues/4310)。RBS戻り値とブロックパラメータのルックアップの両方が`Environment::SkeletonClasses.unreachable_inherited?`に問い合わせ、そのようなクラスが継承するだけのprivateメソッドを拒否し、暗黙的または`self`レシーバー上の`bot`オーバーロードを持つ`Kernel`シグネチャを保持します。[`rbs-compatible-types.md`](../../type-specification/rbs-compatible-types/) §「スケルトン宣言」を参照）。
- **`Environment#hkt_registry`（[ADR-20](../../adr/20-lightweight-hkt/)）:** `HktBuiltins` < プラグインオーバーレイ < ユーザー`.rbs`オーバーレイ + 再帰`type`エイリアススキャンをマージします。オーバーレイ／スキャン失敗をrescueし（`hkt_scan_failure`）、ワーカー間でドレインします（`rbs.coverage.hkt-scan-failed`、[#784](https://github.com/rigortype/rigor/issues/784)、[#791](https://github.com/rigortype/rigor/issues/791)、[#798](https://github.com/rigortype/rigor/issues/798)）。すべての実行がプロジェクトの全ファイルリスト上でこれを要求します。
- **プラグイン入力:** `source_rbs_synthesizer:`（ADR-32、内容SHA + `PluginEntry`でメモ化、空の`use Foo::*`をドロップ[#2542](https://github.com/rigortype/rigor/issues/2542)）および`block_as_methods:`（ADR-16ティアA `self_type`ナローイング）。

## 決定論とキャッシング

- `Scope#type_of`は同じ環境入力の下で`(scope, node)`に対して決定論的でなければなりません（MUST）。
- キャッシュはスコープ**同一性**（`equal?`）+ 環境入力でキー付けしなければならず（MUST）、`Scope#==`（`source_path`、`discovery_index`、`lexical_nesting`、ブロックself／シングルトン本体マーク、`match_frame`、`declared_refinements`、`construction_facts`、楽観的マークを無視）では決してキー付けしてはなりません（NEVER）。

## 安定性とバージョニング

**メジャーバージョン内で安定:** `Scope#type_of`シェイプ、`Scope.empty(environment:)`、`Scope#join`セマンティクス、フェイルソフト`Dynamic[top]`、`FallbackTracer` / `Fallback`プロトコル、最小`ClassRegistry`クラス、`Rigor::AST::Node` / `TypeNode`、およびメソッドディスパッチ境界。

**安定性契約外:**正確なPrismノードカタログ、内部`Scope`レイアウト／キャッシング、`FactStore` / `RbsLoader`キャッシュスキーマ、およびADR-3待ちのケイパビリティ（capability）／射影サーフェス。

## 関連ドキュメント

- [`docs/internal-spec/internal-type-api.md`](../internal-type-api/) — 型オブジェクト公開契約。
- [`docs/internal-spec/implementation-expectations.md`](../implementation-expectations/) — エンジンサーフェス契約。
- [`docs/adr/4-type-inference-engine.md`](../../adr/4-type-inference-engine/) — 設計根拠とスライスロードマップ。
- [`docs/adr/3-type-representation.md`](../../adr/3-type-representation/) — 型オブジェクト表現。
- [`docs/adr/43-rbs-complete-ancestor-resolution.md`](../../adr/43-rbs-complete-ancestor-resolution/) — 許可リスト済み継承メソッド解決。
- [`docs/type-specification/relations-and-certainty.md`](../../type-specification/relations-and-certainty/) — サブタイピング（subtyping）、一貫性、三値セマンティクス。
- [`docs/type-specification/value-lattice.md`](../../type-specification/value-lattice/) — `Dynamic[T]`代数。
- [`docs/type-specification/control-flow-analysis.md`](../../type-specification/control-flow-analysis/) — ナローイング仕様。
