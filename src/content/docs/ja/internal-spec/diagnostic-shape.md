---
title: "`Rigor::Analysis::Diagnostic`のシェイプ"
description: "rigortype/rigor docs/internal-spec/diagnostic-shape.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/diagnostic-shape.md"
sourcePath: "docs/internal-spec/diagnostic-shape.md"
sourceSha: "7432a85b86a3add13c4f4a86e527a08ffa05b4d39a990e1200de03152e343638"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

## ステータス

**記述的であり、v1.0のフリーズに向けて安定化中です**。トリアージ、ベースライン（baseline）、およびJSONコンシューマー向けの現在のdiagnosticキャリア（carrier）シェイプ（shape）を文書化します。ルールごとのIDと構造化フィールドはv1.0でフリーズされます（[ADR-50](../../adr/50-release-engineering-and-stability-strategy/)）。それまでは加算的なフィールドが追加される可能性があるため、`Rigor::Analysis::Diagnostic`は[`public-api.md`](../public-api/)のドリフト仕様から外されたままです。識別子の分類体系、深刻度解決、抑制のセマンティクスは[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)で規範的に定められています。

## フィールド

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `path` | `String` | 解析対象ファイルパス。 |
| `line` | `Integer` | 1始まりのソース行。 |
| `column` | `Integer` | **1始まり**のカラム（Prismは0始まり + 1）。 |
| `message` | `String` | 人間可読のテキスト。 |
| `severity` | `Symbol` | プロファイルによる再スタンプ前の作成時の深刻度（`:error` / `:warning` / `:info`）（[深刻度解決](../../type-specification/diagnostic-policy/#severity-resolution)）。 |
| `rule` | `String?` | 安定したkebab-caseのルールID（`call.undefined-method`）。非`CheckRules`のdiagnostic（パース／パス／内部エラー）では`nil` — `nil`ルールのdiagnosticは**抑制不能**。 |
| `source_family` | `Symbol` | ルールの生成元: `:builtin`（デフォルト）、`"plugin.<id>"`、`:rbs_extended`、`:generated`。 |
| `receiver_type` | `String?` | ディスパッチ対象を持つcall/defルール（`call.undefined-method`、アリティ／引数、`def.*`）のレンダリング済みレシーバー型。それ以外（`flow.*`、ivarルール）は`nil`。 |
| `method_name` | `String?` | ディスパッチ対象を持つcall/defルールの呼び出し先／定義先メソッド名。それ以外は`nil`。 |
| `project_definition_site` | `String?` | プロジェクトが解析対象集合内の別の場所でそのメソッドを定義しているときに`call.undefined-method`が設定する`"path:line"`（`rigor triage`が`pre_eval:`を推奨するための再オープンされたクラスシグナル、[ADR-17](../../adr/17-monkey-patch-pre-evaluation/)）。それ以外は`nil`。 |

`receiver_type`と`method_name`により、`rigor triage`（[ADR-23](../../adr/23-diagnostic-triage-command/)）およびエージェント統計ワークフロー（[ADR-61](../../adr/61-agent-friendly-diagnostic-statistics/) WD4）はメッセージパースを回避できます（`nil`の場合はメッセージパースにフォールバックします）。

## ルールごとのJSONエンリッチメント（`evidence_tier` / `documentation_url`）

`Diagnostic`には保持されません。`source_family == :builtin`かつ`rule`が非`nil`のときにのみ、`CLI::CheckCommand#enrich_json`によって`rigor check --format json`の行（および`rigor explain`の`Entry#to_h`）に付加されます（[ADR-65](../../adr/65-diagnostic-evidence-tier-and-doc-url/)）。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `evidence_tier` | `String?` | 発火が真陽性であることの確度（`"high"` / `"medium"` / `"low"`）。情報ルールでは**省略**されます。`severity`とは直交し、決してゲートしません。 |
| `documentation_url` | `String` | `https://rigor.typedduck.fail/manual/04-diagnostics/#rule-<id-with-dots-as-dashes>`（git refを含みません）。 |

`type-of`、`explain`、`trace`を除くすべてのトップレベルJSONオブジェクト出力には、`CLI::JsonDocument.stamp`によってスタンプされる`schema_version`（整数、最初のキー）も付与されます（[ADR-126](../../adr/126-cli-grammar-and-catalogue/) WD2）。

## 構築と位置の規約

- `Diagnostic.from_node(node, path:, message:, …)` — `line = node.location.start_line`、`column = node.location.start_column + 1`を設定。
- `Diagnostic.from_location(location, path:, message:, …)` — サブロケーション（例: `message_loc`）向けの同じ規約。`from_node`は`from_location(node.location, …)`に委譲します。

プラグイン作者は`Plugin::Base#diagnostic`を呼び出し、`source_family`を設定してはならない（MUST NOT）（ランナーがプラグインの由来情報をスタンプします）。

## `qualified_rule`の導出と由来

ベースラインバケット、`--format json`、およびプラグイン抑制で使用されます。
- `rule`が`nil`のときは`nil`。
- `source_family == :builtin`のときは`rule`そのまま。
- それ以外のときは`"<source_family>.<rule>"`（`plugin.<id>.<rule>`、`rbs_extended.<rule>`、`generated.<provider>.<rule>`。[ADR-2](../../adr/2-extension-api/) § "Plugin Diagnostic Provenance"）。

`plugin.<id>`行では、`disable:` / `# rigor:disable`は`qualified_rule`または`source_family`に一致し、素の`rule`には決して一致しません（`CheckRules.plugin_row_disabled?`）。組み込み行は`rule`で照合されます。その他の非デフォルトファミリー（`plugin_loader`、`rbs_extended`、`generated.<provider>`）は[diagnostic-policy.md](../../type-specification/diagnostic-policy/) § "Token resolution"に従います。

`#to_s`（`path:line:column: severity: message`）は、`source_family`が非デフォルトのときにのみ`[<qualified_rule>]`を末尾に付けます。
