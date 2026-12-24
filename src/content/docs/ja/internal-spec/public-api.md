---
title: "公開APIの安定性境界"
description: "rigortype/rigor docs/internal-spec/public-api.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/public-api.md"
sourcePath: "docs/internal-spec/public-api.md"
sourceSha: "cefc3cd89e4c00348da450d3367eeca61dac9c73b7b15d057f3e450700e940ba"
sourceCommit: "ddc8d375a3db70284858b7a5e58b502ae542842e"
sourceDate: "2026-12-23T19:06:29+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **アクティブ ── `v0.2.0`評価試行下**（[`docs/compatibility.md`](../../compatibility/): `v0.2.0`から試行、`v1.0.0`で拘束的）。シグネチャ変更が意図的でレビュー可能になるよう、[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)を通じてプラグイン作者のネームスペースをピン留めします。プロジェクト全体の互換性コミットメント（CLI、`.rigor.yml`、診断、キャッシュ/ベースライン、`RBS::Extended`）については[`docs/compatibility.md`](../../compatibility/)と[ADR-50](../../adr/50-release-engineering-and-stability-strategy/)を参照してください。

## 基準とサーフェス

[ADR-128](../../adr/128-plugin-hook-surface-interfaces/)に従い、あるメソッドが**パブリックなプラグインAPIであるのは**、`Rigor::Plugin::Base`、[`sig/rigor/plugin/interfaces.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/plugin/interfaces.rbs)のプラグイン向けインターフェース、または以下でパブリックとして列挙されたネームスペースで宣言されている場合**のみ**です。実行時の到達可能性や内部ドリフトピンによってメソッドがパブリックになることはありません。裏側のエンジンクラス（`Rigor::Scope`、`Rigor::Environment`、`Rigor::Plugin::Services`、`Rigor::Plugin::FactStore`、`Rigor::Configuration`）は内部実装です;メソッドがインターフェースに入るのは、プラグインがそれを必要とし、かつその契約が内部型や隠れた不確実性の方向を要求しない場合に限られます（そうでなければ、Rigorは`Rigor::Reflection`のようなパブリックなネームスペースにファサードを公開します）。

プラグイン向けインターフェース（`PLUGIN_INTERFACE_MEMBERS`）:

- `_Scope`: `type_of`、`self_type`、`local`、`source_path`、`with_local`、非nilの`environment`。
- `_Environment`: `nominal_for_name`、`rbs_module?`。
- `_Services`: `fact_store`、`configuration`、`reflection`（`Rigor::Reflection`）、`type`（`Rigor::Type::Combinator`）。
- `_FactStore`: `publish`、`read`。
- `_Configuration`: `paths`。

`Plugin::Base`のすべてのフック位置は、これら、`Prism`ノード、`Rigor::Type::t`、およびコア型に対して型付けされています;スコープを取るフックは常に非nilの`Scope`を受け取ります。

## ドリフト固定されたネームスペース

これらのネームスペースに対するシグネチャ変更は、同じコミットで[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)の`PublicApiDriftSnapshots::*`を更新しなければなりません（MUST）。

| ネームスペース | 役割とピン留めされたサーフェス | ステータス |
| --- | --- | --- |
| `PLUGIN_INTERFACE_MEMBERS` | `_Scope`、`_Environment`、`_Services`、`_FactStore`、`_Configuration`のメンバー集合（RBSから読み取り）。 | パブリックプラグインAPI |
| `Rigor::Scope`、`Rigor::Environment` | インスタンスメソッド + `Scope.empty(environment:)`、`Environment.default`、`Environment.for_project(root:, libraries:, signature_paths:, cache_store:)`。 | **内部変更検知器**（プラグインAPIではない） |
| `Rigor::Type::Combinator` | 正規化された型ファクトリー（`top`、`bot`、`untyped`、`nominal_of`、`singleton_of`、`constant_of`、`integer_range`、`positive_int`、`non_empty_string`、`lowercase_string`、`literal_string`、`union`、`intersection`、`difference`、`refined`、`key_of`、`value_of`、`indexed_access`、…）。 | パブリックプラグインAPI |
| `Rigor::Reflection` | 読み取り側ファサード（[`reflection.md`](../reflection/)）: `class_declarations_in`、`class_known?`、`class_ordering`、`class_type_param_names`、`constant_type_for`、`ancestry_reaches`、`discovered_class?`、`discovered_method?`、`rbs_method_defined`、`instance_definition`、`instance_method_definition`、`nominal_for_name`、`project_method_defined`、`rbs_class_known?`、`singleton_definition`、`singleton_for_name`、`singleton_method_definition`。`method_definers`（[#3560](https://github.com/rigortype/rigor/issues/3560)）も**エンジン向け変更検知器**としてピン留め（プラグインAPIではない）。 | パブリックプラグインAPI（`method_definers`を除く） |
| `Rigor::Trinary` | 3値論理: `yes?`、`no?`、`maybe?`、`and`、`or`、`negate`、`value`、`==`、`Trinary.yes`/`.no`/`.maybe`/`.from_symbol`。 | パブリックプラグインAPI |
| `Rigor::Plugin` | `register`、`registered`、`registered_for`、`unregister!`（テストヘルパー）。 | パブリックプラグインAPI |
| `Rigor::Plugin::Base` | クラスDSL: `manifest`、`producer`、`node_rule`、`node_file_context`、`ffi_binding_recognizer`、`ffi_binding_recognizers`。インスタンスリーダー/フック: `services`、`config`、`manifest`、`#init`、`#prepare`、`#diagnostics_for_file`、`#template_units_for_file`、`#template_units_pass_started`。ヘルパー: `#node_rule_diagnostics`、`#diagnostic`、`#disclose_once`、`#run_disclosure_records`、`#emit_once`、`#parse_source`、`#optimistic_nil_free`、`#dynamic_return_answer`、`#dynamic_return_type`（[`plugin.md`](../plugin/)）、`#dynamic_return_admits?`（エンジンゲート、オーバーライドしてはならない（MUST NOT））。 | パブリックプラグインAPI |
| `Rigor::Plugin::OptimisticReturn` | `type`、`OptimisticReturn.unwrap(answer)`（`dynamic_return`からのみ返される）。 | パブリックプラグインAPI |
| `Rigor::Plugin::Manifest` | `id`、`version`、`description`、`protocol_contracts`、`config_schema`、`validate_config(config)`、`template_globs`。 | パブリックプラグインAPI |
| `Rigor::Plugin::TemplateUnit` | `logical_name`、`path`、`ruby_source`、`line_map`、`self_type`、`locals`、`ivar_seeds`、`transform_id`、`suppressed_rules`、`unit_key`、`digest`、`template_line`、`==`/`eql?`/`hash`/`to_h`（[`macro-substrate.md`](../macro-substrate/)）。 | パブリックプラグインAPI |
| `Rigor::Plugin::Services` | `reflection`、`type`、`configuration`、`fact_store`、`cache_store`、`trust_policy`、`io_boundary_for`。`_Services`のメンバー（`fact_store`、`configuration`、`reflection`、`type`）のみがプラグインAPI;残りは変更検知器。 | 混在 |
| `Rigor::Plugin::Registry` | `plugins`、`ids`、`find(id)`、`load_errors`、`empty?`、`any_load_errors?`。 | パブリックプラグインAPI |
| `Rigor::Plugin::TrustPolicy` | `trusted_gems`、`allowed_read_roots`、`network_policy`、`allow_read?`、`network_allowed?`、`gem_trusted?`、`to_h`。 | パブリックプラグインAPI |
| `Rigor::Plugin::IoBoundary` | `policy`、`plugin_id`、`read_file`、`open_url`、`cache_descriptor`。 | パブリックプラグインAPI |
| `Rigor::Source::Literals` | `symbol`、`symbol_name`、`symbol_or_string`、`symbol_or_string_name`、`symbol_arguments`、`symbol_arg`（`Rigor::Source::*`の唯一のパブリックメンバー）。 | パブリックプラグインAPI |
| `Rigor::FlowContribution`（+ `Element`、`MergeResult`、`Conflict`、`Merger`） | バンドルおよびマージャーサーフェス（[`flow-contribution.md`](../flow-contribution/)、[`flow-contribution-merger.md`](../flow-contribution-merger/)）。 | パブリック読み取り/規範的マージサーフェス |

**境界ゲート:** `spec/support/plugin_boundary.rb`（ADR-128 WD4）は`make test-integration-plugins`中に`TracePoint`レコーダーを実行し、`plugins/`または`examples/`配下のフレームがインターフェースのバッキングクラスまたは`Rigor::Inference`配下の非インターフェースメソッドを呼び出した場合に失敗します（`Object`/`Kernel`/`BasicObject`およびその許可リストは除外; forkされたワーカー呼び出しは記録されません）。

## 意図的にロックされていないサーフェス

- **スロットごとのフロー/エフェクト値キャリア**（`PredicateEffect`、`AssertEffect`、`ParamOverride`）: 未固定;プラグインは`to_h`またはパブリックリーダー経由で`FlowContribution` / `RbsExtended`リーダーメソッド（`read_predicate_effects`、`read_assert_effects`、`read_return_type_override`、`read_param_type_overrides`、`read_flow_contribution`）を使用します。
- **`Rigor::Analysis::Diagnostic`**: `source_family`および`qualified_rule`は[`diagnostic-shape.md`](../diagnostic-shape/)で文書化されています;ルールごとのIDは`v1.0.0`でフリーズするため（ADR-50）、ドリフトスペックから除外されています。
- **`Rigor::Cache::*`**: `Store#fetch_or_compute(producer_id:, params:, descriptor:, serialize:, deserialize:)`がプロデューサーAPIです（[`plugin-cache-producers.md`](../plugin-cache-producers/)）;新しいディスクリプタスロット種類ではなく`PluginEntry`行を追加してください。

## 内部サーフェス（パブリックではない）

プラグイン作者は以下に依存してはなりません（MUST NOT）:

- `Rigor::Inference::*`（`ScopeIndexer`、`ExpressionTyper`、`StatementEvaluator`、`MethodDispatcher`、`MethodParameterBinder`、`ClosureEscapeAnalyzer`、`CoverageScanner`、`DeclarationWalk` ── 代わりに`Reflection.class_declarations_in`を使用）。
- インターフェース外の`Rigor::Scope`、`Rigor::Environment`、`Rigor::Plugin::Services`、`Rigor::Plugin::FactStore`、`Rigor::Configuration`の任意のメソッド、または`Rigor::Plugin::TypeNodeResolver`の`NameScope`。
- `Rigor::Analysis::FactStore`、`Analysis::Result`、`Analysis::CheckRules`、`Analysis::Runner`（`Plugin::Base#diagnostic`経由で診断を発行）。
- `Rigor::AST::*`仮想ノード。
- `Rigor::Source::*`（`Rigor::Source::Literals`を除く）、`Rigor::CLI::*`、`Rigor::Configuration`ヘルパー。

## 昇格パス

内部サーフェスをパブリックへ昇格させるには:

1. 関連するADRを修正します（拡張APIはADR-2、型/推論はADR-3/4）。
2. [`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)にクラス/モジュールをスナップショットします。
3. 本ファイルに文書化します。

## プラグイン作者向けの読み順

1. [`docs/adr/2-extension-api.md`](../../adr/2-extension-api/) ── プラグイン契約。
2. [`docs/internal-spec/internal-type-api.md`](../internal-type-api/) ── `Rigor::Type::*`キャリア契約。
3. [`docs/internal-spec/inference-engine.md`](../inference-engine/) ── `Scope#type_of`の純粋性、ファクトストア、環境ロード。
4. [`docs/internal-spec/reflection.md`](../reflection/) ── `Rigor::Reflection`ファサード。
5. [`docs/internal-spec/flow-contribution.md`](../flow-contribution/) ── `Rigor::FlowContribution`バンドル。
6. [`docs/internal-spec/cache.md`](../cache/) ── キャッシュ読み取り形状とプロデューサーAPI。
