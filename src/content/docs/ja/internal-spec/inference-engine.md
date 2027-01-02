---
title: "推論エンジン"
description: "rigortype/rigor docs/internal-spec/inference-engine.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/inference-engine.md"
sourcePath: "docs/internal-spec/inference-engine.md"
sourceSha: "42912c62bd389efa318b6e5285f843149e56ef1f93fafbfc27047706079be9d3"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T19:32:57+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

Rigorの型推論エンジンの規範的契約（contract）（[ADR-4](../../adr/4-type-inference-engine/)）です: `Rigor::Scope#type_of`と`#evaluate`、`TypingState`、不変な`Scope` / `DiscoveryIndex`、仮想ASTノード、`MethodDispatcher` / `CallLadder`、`OptimisticOrigin` / `CertaintyGate`、および`Environment`。型言語のセマンティクスは[`docs/type-specification/`](../../type-specification/)にあり、このドキュメントはRubyエンジンサーフェス（surface）を拘束します。

## スコープ

拘束するもの: `Scope#type_of`と`Scope#evaluate`の純粋性／決定論、`TypingState`スロット規則、不変な`Scope` / `FactStore` / `DiscoveryIndex`契約、フェイルソフト`Dynamic[top]`と`FallbackTracer`、`Rigor::AST::Node`、ディスパッチ／呼び出しラダー境界、`OptimisticOrigin` / `CertaintyGate`のアーキテクチャ分割、および`Environment`境界。

拘束**しない**もの: 内部の`Scope`または`DiscoveryIndex`表現、`ExpressionTyper` / `StatementEvaluator`のビジター戦略、内部ASTヒューリスティック、またはPrismノードカタログ。

## `Scope#type_of`と`Scope#evaluate`

- `Rigor::Scope#type_of(node, tracer: nil) -> Rigor::Type`は純粋なクエリでなければなりません（MUST）:
  - レシーバースコープのどのフロー状態フィールドも、それらを通じて到達可能などのオブジェクトも変更してはならず（MUST NOT）、永続的な副作用を引き起こしてはなりません（MUST NOT）。
  - 同じ`(scope, node)`ペアは、同一の`TypingState`環境入力の下で構造的に等しい`Rigor::Type`を返さなければなりません（MUST）。
  - [`internal-type-api.md`](../internal-type-api/)に従って`Rigor::Type`を返さなければなりません（MUST）— 決して`nil`を返さず、未サポートノードで例外を送出せず、Prismオブジェクトを露出しません。
  - レシーバーは`Rigor::Scope`でなければならず（MUST）、`node`は`Prism::Node`または`Rigor::AST::Node`でなければなりません（MUST）。
- `Rigor::Scope#evaluate(node, tracer: nil) -> [Rigor::Type, Rigor::Scope]`は純粋でスコープを引き継ぐ対になるメソッドです。レシーバースコープを変更してはならず（MUST NOT）、未認識のノードでは`[type_of(node, tracer:), self]`にフォールバックします。

### フェイルソフトと`FallbackTracer`

- 未認識の`Prism::Node`または`Rigor::AST::Node`値は、[`value-lattice.md`](../../type-specification/value-lattice/)の代数を保持しつつ`Type::Combinator.dynamic(Type::Combinator.top)`（`Dynamic[top]`）を返さなければならず（MUST）、`tracer:`が非`nil`であれば`FallbackTracer`イベントを出力しなければなりません（MUST）。
- `tracer:`は`type_of`または`evaluate`の戻り値を変更してはならず（MUST NOT）、`Scope`上で公開されてはなりません（MUST NOT）。`tracer:`が非`nil`のとき、すべての結果メモはオフのままにしなければなりません（MUST）。
- `Rigor::Inference::FallbackTracer`は`Enumerable`を`include`し、`record_fallback(event)`、`events`（フリーズ済みスナップショット）、`empty?`、`size`、および`each`を`Rigor::Inference::Fallback`（`node_class`、`location`、`family` `:prism` | `:virtual`、`inner_type`、`origin`）とともに公開します。

### `TypingState`環境スロット（[ADR-129](../../adr/129-type-of-result-memo/)）

`type_of`中に読み取りまたは変更されるすべての環境入力は、4種類のいずれかの`Rigor::TypingState`スロットとして宣言されなければなりません（MUST）:

| 種類 | 契約 |
| --- | --- |
| **Frame** | `State#with`経由で動的エクステントに対してインストールされ、終了時に復元され、インストール中はフリーズされる。コンテナがその場で変更されるときは`contents: :resource`または`:table`を宣言し、`witness:`、`typing_unreachable: true`、`typing_never_reads: true`、または`memo_shut_while_installed: true`のうちちょうど1つを宣言する。 |
| **Table** | キャプチャが開いている間に読み取りと書き込みがジャーナルされるキー付きストア（`bound`テーブルは`[store, key]`上で`equal?`によりキー付けされる）。 |
| **Resource** | 消費、その場での書き換え、または差分としての読み取りが行われる。1つでもタッチすると開いているすべてのキャプチャを拒否する。 |
| **Memo** | 外延的キャッシュ。ミスは`State#memo_miss` / `MemoAudit.key_audit`を通過し、いずれかの`Table`エントリーを書いた場合は開いているキャプチャを拒否する。 |

- 実行スコープオブジェクトを保持するスレッドごとのスロットは`run_scoped: true`と宣言され、`Runner` / `SigGen`の`ensure`ブロックで`RunScopedSlots.release`によって解放されなければなりません（MUST）（`ObjectSpace::WeakKeyMap`を代替として使用してはなりません（MUST NOT））。

### 助言的サイドテーブルと原因付きコンストラクタ

- 助言的サイドテーブル（`dynamic_origins`、`void_origins`、`plugin_typed_calls`、`sequence_doubts`）はASTノード上で同一性キー付けされ、`Scope#==`および`#hash`から除外され、推論される型を変更してはなりません（MUST NOT）。
- `optimistic_origins`は非助言的です（`OptimisticOrigin` / `CertaintyGate` / `DefReturnTyper`によって読み戻されます）。
- `Dynamic`を構築するエンジンコードは`DynamicOrigin.untyped(cause, scope:, node:)`または`.dynamic(facet, cause, scope:, node:)`を使用しなければなりません（MUST）（`DynamicOrigin::CAUSES`外の原因では`ArgumentError`を送出）。

## 不変な`Scope`、`FactStore`、および`DiscoveryIndex`

`Rigor::Scope`インスタンスは構築時に`freeze`されなければなりません（MUST）。状態変更は新しいスコープを返します:

- `Scope.empty(environment:)`、`#with_local(name, type)`（`name`を対象とするファクト（fact）を無効化）、`#local(name)`（`Type | nil`）、`#fact_store`、`#local_facts(name, bucket: nil)`、`#facts_for(target:, bucket: nil)`、`#with_fact(fact)`、`#environment`。
- `Scope#join(other)`: 同一の`Environment`が必要です。**両方**のスコープに束縛されたローカルを`Type::Combinator.union`経由で保持し、片側束縛のローカルをドロップし（`Constant[nil]`注入は`StatementEvaluator`に属します）、`FactStore`ファクトを交差させます。
- `Rigor::Analysis::FactStore`: 不変なフリーズ済みバンドル（`FactStore.empty`、構造的に等しいファクトを重複排除する`#with_fact`、`#invalidate_target(target, buckets: nil)`、`#join(other)`）。`Fact`は`bucket`（`local_binding`、`captured_local`、`object_content`、`global_storage`、`dynamic_origin`、`relational`）、`target`、`predicate`、`payload`、`polarity`、`stability`を運びます。

### `DiscoveryIndex`（[ADR-53](../../adr/53-scope-discovery-index-separation/)、[ADR-119](../../adr/119-discovery-fact-certainty/)、[ADR-137](../../adr/137-surface-writes/)）

- すべての`Scope`は`Scope#with_discovery(index)`経由でシード時に投入されるフリーズ済み`Rigor::Scope::DiscoveryIndex`を運びます。フィールドが`DiscoveryIndex`に属するのは、**どのフロー遷移もシードからそれを変更しないときに限ります**。`Scope#==`からは除外され、ネストされた本体スコープに丸ごと継承されます。
- `Scope`上のテーブルごとのリーダー（`user_def_for`、`superclass_of`、`includes_of`、`discovered_method?`、`class_ivars_for`、`parameter_envelopes_of`、…）はADR-46依存関係計装を運び、唯一の読み取りパスであり続けなければなりません（MUST）。
- 兄弟確実性ペア（`DiscoveryIndex::SIBLINGS`）は`DiscoveryIndex#with`経由で一緒に更新されなければなりません（MUST）（そうでなければ`ArgumentError`）。
- 順序依存の祖先リーダーは、所有者または辿られたチェーンが`unpositioned_mixins`エントリー（`"*"` / `"?"` / `:extend_hook`）を運ぶときに辞退しなければならず（MUST）、エンベロープリーダーは`ENVELOPE_PROJECT_WIDE`を要求しなければなりません（MUST）。
- `discovered_surface_writes`はフェイルクローズします（`[:top]`レシーバー、`[:every]`名前／モジュール、例外時は`UNCLASSIFIED`）。

## 仮想ノード（`Rigor::AST`）

合成ASTノードは`Rigor::AST::Node`を`include`し、構築時に`freeze`され、構造的`==` / `eql?` / `hash`を実装し、`Prism::Node`の子と合成し、解析器状態を運んではなりません（MUST NOT）。

- `Rigor::AST::TypeNode.new(type)`は非`nil`の`Rigor::Type`を受け取り、`Scope#type_of(TypeNode.new(t))`は変更、正規化、または`Dynamic`ラップなしに`t`と構造的に等しい`Rigor::Type`を返さなければなりません（MUST）。

## メソッドディスパッチと呼び出しラダー

メソッドディスパッチは`Rigor::Type`インスタンス上に存在してはなりません（MUST NOT）。`Rigor::Inference::MethodDispatcher`がディスパッチ境界です:

```ruby
Rigor::Inference::MethodDispatcher.dispatch(
  receiver_type:, method_name:, arg_types:,
  block_type: nil, environment: nil, call_node: nil, scope: nil
) #=> Rigor::Type or nil
```

- `dispatch_site(context)`と`dispatch`は同一の戻り値型（return type）とサイドテーブル記録を生成しなければなりません（MUST）。外部呼び出し元は`CallContext#self_type_override`（`nil`）と`CallContext#public_only`（`false`）をデフォルトのままにしなければなりません（MUST）。
- すべてのディスパッチティアは`_DispatchTier`（[`sig/rigor/inference.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/inference.rbs)の`try_dispatch(context) -> Rigor::Type | nil`）に適合し、ここで`context`は不変な`CallContext`です。純粋なティアは`receiver`、`method_name`、および`args`のみを読み取ります。`nil`の返却は次のティアに委譲し、呼び出し元（`ExpressionTyper`）が最終のフェイルソフトフォールバックを所有します。
- **ティア優先順位（最初の非`nil`が勝つ）:**
  1. `Type::BoundMethod`後方フォールド
  2. 精密ティア（定数フォールド、`Tuple`/`HashShape`上の`ShapeDispatch`、ファイル／カーネル／ブロックフォールド、`MetaIntrospection.meta_new`）
  3. プラグイン`dynamic_return`寄与（[ADR-2](../../adr/2-extension-api/)）
  4. 組み込みHKT（[ADR-20](../../adr/20-lightweight-hkt/)）および静的リファインメントティア
  5. RBSバックエンドディスパッチ（`RbsDispatch`。継承された許可リスト済み[ADR-43](../../adr/43-rbs-complete-ancestor-resolution/)、コア／stdlib [ADR-114](../../adr/114-core-stdlib-ancestor-dispatch/)、およびincludeされたモジュール祖先を含む。トップレベル`include`は呼び出しを型付けせずに診断を沈黙させる）
  6. 合成メソッドティア（[ADR-16](../../adr/16-macro-expansion/)ティアB/C）
  7. プロジェクトパッチ済み（`pre_eval:`）ティア（[ADR-17](../../adr/17-monkey-patch-pre-evaluation/)）
  8. 依存関係ソース推論ティア（[ADR-10](../../adr/10-dependency-source-inference/)）
  9. 発見済みメソッドティア（[ADR-24](../../adr/24-self-method-call-resolution/)、[ADR-57](../../adr/57-self-call-return-adoption/)）
  10. プロジェクトパッチ済み祖先ウォーク（`through_ancestors: true`、プロジェクト定義オーバーライドの手前で停止）
  11. 合成スタブ型ティア（[ADR-5](../../adr/5-robustness-principle/)）
  12. ユーザークラス祖先フォールバック（`Object` / `Class`再試行、コア／stdlibオーバーライドと非係争シングルトンプロジェクトdefを辞退）
  13. 合成レシーバー射影再試行（`Union`は全メンバーを要求、`Difference[base, nil]`は`nil`を除去）

### `CallLadder`境界（[ADR-116](../../adr/116-hot-file-restructuring/)）

- ラングモジュール（`CallLadder::RUNGS`）は`try_call(site, typer)`を公開し、`site`から呼び出し入力を、`typer.scope`からスコープを読み取り（不変条件: `site.scope == typer.scope`）、`ExpressionTyper`や`StatementEvaluator`を名指ししてはならず（MUST NOT）、`TypingState`フレームを捕捉してはならず（MUST NOT）、`CallLadder::PORT`を通じてのみ`typer`を呼び出してよい（MAY）。
- `DefinerResolution.resolve`は`Known`、`UNKNOWN`、または`ABSENT`を返します（呼び出し元は3つすべてを処理しなければなりません（MUST））。`MethodParameterBinder`は順序付き`Hash{Symbol => Type}`（欠落RBSでは`Dynamic[top]`）を返し、`BlockParameterBinder`は呼び出し後スコープからブロックエフェクトを分離します。

## `OptimisticOrigin`、`CertaintyGate`、および疑念マーク

コアRBSは`Hash#[]` / `Array#[]`を`%a{implicitly-returns-nil}`（`OptimisticOrigin`）でマークし、プラグインは`optimistic_nil_free(type)`を返してよいです。チェックルールはこれらの呼び出しで`nil`を報告しない一方、`rigor sig-gen`はルックアップマークに対して`nil`を復元します。

すべての確実性リーダー（全網羅`case`を除く）は`declines_on:`付きで`Rigor::Inference::CertaintyGate`を参照しなければなりません（MUST）:

- **報告リーダー**（`flow.always-truthy-condition`、`flow.unreachable-clause`）: `declines_on: :report`を渡します（精密、コピー済み、`DERIVED`、`REPORT_ONLY`、または`ReportDoubt`マークで辞退）。
- **型付けリーダー**（`if`/`unless`省略[ADR-101](../../adr/101-optimistic-carrier-branch-elision/)、`Narrowing`、値`case`/`when`、`InferredParamGuard`）: `declines_on: :carrier`を渡します（精密または`COPIED`原因でのみ辞退し、`DERIVED`では型判定を保持）。
- **保留専用マーク（`ReportDoubt`、`SequenceDoubt`、`DeclarationSourced`、`FalseyEdge`）:**これらのマークは古い／楽観的な値を追跡し（[ADR-58](../../adr/58-ivar-field-typing/)、`ReportDoubt`、`SequenceDoubt`、`GuardDoubt`、`TypedOperandDoubt`）、`CertaintyGate` / `ReportDoubt.declines?` / `DeclarationSourcedGuard`を通じてdiagnosticを保留すること**のみ**を行わなければなりません（MUST）。推論される型を変更してはなりません（MUST NOT）（`:inferred_param`は[ADR-67](../../adr/67-parameter-type-inference/)向けの共有粘着集合です）。型レベルのナローイング（narrowing）および疑念規則は[`control-flow-analysis.md`](../../type-specification/control-flow-analysis/)および[`global-variables.md`](../../type-specification/global-variables/)で規範的です。

### ロンダリングテーブル（`OptimisticOrigin.resolve`）

リスト外の部分式は`DERIVED`を伝播し、制御フローコピーは`COPIED`を伝播します。以下の5つの形式のみが疑念をドロップします:

| 行 | 形式 | ドロップされる疑念 | 注記 |
| --- | --- | --- | --- |
| L1 | `NilClass` + 祖先が答えない`nil`ミスレシーバー上の素の呼び出し（`&.`ではない） | レシーバーの疑念 | ミス時に`NoMethodError`を送出。 |
| L2 | 条件述語（`if`、`unless`、三項演算子、`case`） | 述語の疑念 | `case`は精密／コピー済み、`else`、および決定済みミスアームを要求。 |
| L3 | シーケンス（文、括弧、`begin`） | 最後以外のすべて | バインダーガードに従う。 |
| L4 | `def`と`-> { ... }`リテラル | 本体の疑念 | 呼び出しブロックや`class`/`module`本体ではない。 |
| L5 | `a`が`nil`/`false`にミスする`a \|\| b` | `a`の疑念 | 規則O1経由のインデックス／属性`\|\|=`（`h[k] \|\|= v`、`o.x \|\|= v`）。 |

L2/L3でドロップされる部分が素のローカル／ivar書き込みである場合、その疑念は保持される部分の解決のためにその名前に転送されます。他の疑わしいバインダーはフェイルクローズ（`DERIVED`）します。

## 制御フロー、特殊変数、および`StatementEvaluator`不変条件

- **制御フローエッジ（[ADR-139](../../adr/139-control-flow-edges-from-source-scopes/)、[ADR-138](../../adr/138-run-points-and-deferred-entry/)）:** `Scope::FieldPolicy::ROWS`がフィールドごとのフォールバック／実行ポイントポリシーを定義し、`Inference::ControlFlowEdges`がすべてのPrismノード種別を分類し、`Inference::RaiseSources`が`rescue`節と`rescue`修飾子に`at_raise_edge`スコープを供給します。
- **スコープと分離:** `class`、`module`、および`def`本体は外側のローカルを変更せずに新しいスコープで評価されます（`LambdaNode` / `lambda` / `define_method`は`return`シンクを中断し、エスケープクロージャエフェクトを適用します）。終了する分岐は結合せず、片側束縛のローカルは`Constant[nil]`を受け取ります。ループは未追従の`break`上の`Dynamic[top]`下限付きで本体不動点を上限付きにします（`BodyFixpoint`、上限3）。
- **特殊変数:** `$~` / `$_`（メソッドフレーム）、`$!` / `$@`（rescueフレーム）、`$?`（スレッド）、およびコア／プロジェクトグローバルは[`global-variables.md`](../../type-specification/global-variables/)で規定されたリセット／忘却規則とともに`Scope#globals`に置かれます。
- **クラス本体をまたぐグローバル（[#4508](https://github.com/rigortype/rigor/issues/4508)）:**クラス様本体の新しいスコープは外側のグローバルを一切束縛しません。`ClassBodyGlobals.past`は本体が代入する各グローバル（本体の束縛、ガード記録、および`ReportDoubt`マーク）またはそれ以外の方法で変更しうる各グローバル（`Dynamic[top]`、`WITHHELD_MUTATION_FLOOR`）について外側のスコープを再束縛します。他のすべてのグローバルはその束縛、記録、およびマークを保持しなければなりません（MUST）。
- **`StatementEvaluator#initialize(on_enter:)`:**すべての`evaluate`入口で`on_enter.(node, scope)`を呼び出します（再帰的な`sub_eval`をまたいでスレッド化されます）。

## `Environment`境界

`Rigor::Environment`は`class_registry`、`rbs_loader`、`project_patched_methods`、`dependency_source_index`、`synthetic_method_index`、`plugin_registry`、および`hkt_registry`を公開します:

- **`ClassRegistry`:** `Integer`、`Float`、`String`、`Symbol`、`NilClass`、`TrueClass`、`FalseClass`、`Object`、`BasicObject`を登録しなければなりません（MUST）。
- **`RbsLoader`:** `class_known?`、`class_ordering`（`:equal`、`:subclass`、`:superclass`、`:disjoint`、`:unknown`）、`instance_method`、`singleton_method`、`libraries`、`signature_paths`を公開します。未知のライブラリと欠落パスはフェイルソフトします。
- **ガード付きRBS定義構築（`GuardedDefinitionBuilder`）:**ファイバーごとにアクティブな`(side, alias-normalised class)`構築を追跡します。循環する`singleton(...)` self型（self type）チェーンは`RecursiveDefinitionError`（`RBS::DefinitionError`）を送出し、クラスを`Dynamic[top]`に縮退させ、`rbs.coverage.definition-build-failed`を出力し（決して`rbs validate`を助言しない）、続行します。非循環の`SystemStackError`は致命的なままです。
- **`ProjectPatchedMethods`（[ADR-17](../../adr/17-monkey-patch-pre-evaluation/)）:** `pre_eval:`のdef、エイリアス、可視性、`module_function`コピー、およびミックスインを追跡し、`#callable?`可視性を強制します。
- **`HktRegistry`（[ADR-20](../../adr/20-lightweight-hkt/)）:**組み込み、プラグイン、およびユーザー`.rbs`のHKTオーバーレイをマージし、ワーカーをまたいでスキャン失敗を`rbs.coverage.hkt-scan-failed`としてドレインします。

## 決定論、キャッシング、および安定性

- キャッシュは`Scope`の**同一性**（`equal?`）+ `TypingState`環境入力でキー付けしなければならず（MUST）、決して`Scope#==`（`source_path`、`discovery_index`、`lexical_nesting`、ブロックself/シングルトンマーク、`match_frame`、`declared_refinements`、`construction_facts`、および楽観的マークを除外）でキー付けしてはなりません（MUST NOT）。
- **メジャーバージョン内で安定:** `Scope#type_of` / `#evaluate`シグネチャと純粋性、`Scope.empty` / `Scope#join`セマンティクス、フェイルソフト`Dynamic[top]`、`FallbackTracer` / `Fallback`プロトコル、最小`ClassRegistry`、`Rigor::AST::Node` / `TypeNode`、および`MethodDispatcher`境界。
- **安定性契約の対象外:**正確なPrismノードカバレッジ、内部の`Scope` / `DiscoveryIndex` / `FactStore`レイアウト、内部ディスパッチヘルパー、および`TypingState`スロット内部。
