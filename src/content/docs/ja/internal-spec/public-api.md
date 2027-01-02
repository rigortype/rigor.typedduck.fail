---
title: "公開APIの安定性境界"
description: "rigortype/rigor docs/internal-spec/public-api.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/public-api.md"
sourcePath: "docs/internal-spec/public-api.md"
sourceSha: "c39f5c4f15d84bd312c992ced1b6b6e95b898b1f5561ee9e8bec7db4fc9b0c75"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **アクティブ ── `v0.2.0+`評価試行**（[`docs/compatibility.md`](../../compatibility/)、`v1.0.0`で拘束的; [ADR-50](../../adr/50-release-engineering-and-stability-strategy/)）。

## 基準とプラグインインターフェース（[ADR-128](../../adr/128-plugin-hook-surface-interfaces/)）

あるメソッドが**パブリックなプラグインAPIであるのは**、`Rigor::Plugin::Base`、[`sig/rigor/plugin/interfaces.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/plugin/interfaces.rbs)のプラグイン向けインターフェース、または以下で列挙されたパブリックネームスペースで宣言されている場合**のみ**です。裏側のエンジンクラス（`Scope`、`Environment`、`Services`、`FactStore`、`Configuration`）は内部実装です;メソッドがインターフェースに入るのは、プラグインが内部型や不確実性の方向を漏洩させずにそれを必要とする場合のみです。

`PLUGIN_INTERFACE_MEMBERS`:

- `_Scope`: `type_of`、`self_type`、`local`、`source_path`、`with_local`、非nilの`environment`。
- `_Environment`: `nominal_for_name`、`rbs_module?`。
- `_Services`: `fact_store`、`configuration`、`reflection`（`Rigor::Reflection`）、`type`（`Rigor::Type::Combinator`）。
- `_FactStore`: `publish`、`read`。
- `_Configuration`: `paths`。

スコープを取るプラグインフックは常に非nilの`Scope`を受け取ります。

## ドリフト固定されたサーフェス

これらのネームスペースに対するシグネチャ変更は、同じコミットで[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)の`PublicApiDriftSnapshots::*`を更新しなければなりません（MUST）:

| サーフェス | 契約ドキュメント | 分類 |
| --- | --- | --- |
| `PLUGIN_INTERFACE_MEMBERS` | [`sig/rigor/plugin/interfaces.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/plugin/interfaces.rbs) | パブリックプラグインAPI |
| `Rigor::Type::Combinator`、`Rigor::Trinary` | [`internal-type-api.md`](../internal-type-api/) | パブリックプラグインAPI |
| `Rigor::Reflection`（`method_definers`を除く） | [`reflection.md`](../reflection/) | パブリックプラグインAPI（`method_definers`は内部変更検知器） |
| `Rigor::Plugin`、`Base`（エンジンゲート`#dynamic_return_admits?`を除く）、`OptimisticReturn`、`Manifest`、`Registry`、`TrustPolicy`、`IoBoundary` | [`plugin.md`](../plugin/) | パブリックプラグインAPI |
| `Rigor::Plugin::Macro::*`、`Rigor::Plugin::TemplateUnit` | [`macro-substrate.md`](../macro-substrate/) | パブリックプラグインAPI |
| `Rigor::Source::Literals` | [`plugin.md`](../plugin/) | パブリックプラグインAPI（`Source::*`の唯一のパブリックメンバー） |
| `Rigor::FlowContribution`（+ `Element`、`MergeResult`、`Conflict`、`Merger`） | [`flow-contribution.md`](../flow-contribution/) | パブリック読み取り / マージ契約 |
| `Rigor::Plugin::Services`（非`_Services`メンバー）、`Rigor::Scope`、`Rigor::Environment` | [`inference-engine.md`](../inference-engine/) | **内部変更検知器**（プラグインAPIではない） |

**境界ゲート:** `make test-integration-plugins`は`spec/support/plugin_boundary.rb`（ADR-128 WD4）を実行し、`plugins/`または`examples/`配下のコードがインターフェースのバッキングクラスまたは`Rigor::Inference`配下の非インターフェースメソッドを呼び出した場合に失敗します。

## 意図的にロックされていないサーフェス

- **スロットごとのフロー/エフェクト値キャリア**（`PredicateEffect`、`AssertEffect`、`ParamOverride`）: 未固定;プラグインは`RbsExtended`リーダーまたは`FlowContribution`を使用します。
- **`Rigor::Analysis::Diagnostic`**: [`diagnostic-shape.md`](../diagnostic-shape/)で文書化;ルールごとのIDは`v1.0.0`でフリーズします（ADR-50）。
- **`Rigor::Cache::*`**: [`plugin.md`](../plugin/) §「キャッシュプロデューサー」経由での`Store#fetch_or_compute` / `fetch_or_validate`（新しいディスクリプタスロット種類ではなく`PluginEntry`行を追加）。

## 内部サーフェス（パブリックではない）

プラグイン作者は以下に依存してはなりません（MUST NOT）:

- `Rigor::Inference::*`（`ScopeIndexer`、`ExpressionTyper`、`StatementEvaluator`、`MethodDispatcher`、`DeclarationWalk`、…）
- `PLUGIN_INTERFACE_MEMBERS`外の`Scope`、`Environment`、`Services`、`FactStore`、`Configuration`のメソッド、または`TypeNodeResolver::NameScope`
- `Rigor::Analysis::FactStore`、`Result`、`CheckRules`、`Runner`
- `Rigor::AST::*`、`Rigor::Source::*`（`Literals`を除く）、`Rigor::CLI::*`

## 昇格パス

1. 関連するADRを修正します（プラグインはADR-2、型/推論はADR-3/4）。
2. [`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)にサーフェスをスナップショットします。
3. 関連する`docs/internal-spec/`ファイルおよび本表に文書化します。
