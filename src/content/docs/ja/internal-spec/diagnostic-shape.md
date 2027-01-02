---
title: "`Rigor::Analysis::Diagnostic`のシェイプ"
description: "rigortype/rigor docs/internal-spec/diagnostic-shape.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/diagnostic-shape.md"
sourcePath: "docs/internal-spec/diagnostic-shape.md"
sourceSha: "5372b97b4a1d54fb8a6230dfb9e368df1e678601391539d03e8c3c420dffd057"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **記述的、v1.0に向けて安定化中**（[ADR-50](../../adr/50-release-engineering-and-stability-strategy/)）。ルールごとのIDと構造化フィールドは`v1.0.0`でフリーズされるため、`Diagnostic`は[`public-api.md`](../public-api/)のドリフト仕様の外にとどまります。分類体系、深刻度解決、および抑制のセマンティクスは[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)にあります。

## フィールド

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `path`、`line`、`column` | `String`、`Integer`、`Integer` | 解析対象パス、1始まりの行、**1始まり**のカラム（`start_column + 1`）。 |
| `message`、`severity` | `String`、`Symbol` | プロファイル解決前のテキストおよび作成時の深刻度（`:error` / `:warning` / `:info`）。 |
| `rule` | `String?` | Kebab-caseのルールID（`call.undefined-method`）。抑制不能なパース／パス／内部エラーでは`nil`。 |
| `source_family` | `Symbol \| String` | プロデューサー: `:builtin`（デフォルト）、`"plugin.<id>"`、`:rbs_extended`、`:generated`、`:contribution_merge`、`:plugin_loader`。 |
| `receiver_type`、`method_name` | `String?` | call/defルールのディスパッチ対象メタデータ。それ以外は`nil`。 |
| `project_definition_site` | `String?` | プロジェクトが別の場所でメソッドを定義しているときに`call.undefined-method`が設定する`"path:line"`ヒント。 |

## JSONエンリッチメントと構築

- `rigor check --format json`と`rigor explain`は、非`nil`の`rule`を持つ`:builtin`行を`evidence_tier`（`"high"` / `"medium"` / `"low"`、情報ルールでは省略）と`documentation_url`（`https://rigor.typedduck.fail/manual/04-diagnostics/#rule-<id-with-dots-as-dashes>`、git refなし。[ADR-65](../../adr/65-diagnostic-evidence-tier-and-doc-url/)）でエンリッチします。
- トップレベルJSONドキュメント出力（`type-of`、`explain`、`trace`を除く）は整数キーとして`schema_version`を運びます（[ADR-126](../../adr/126-cli-grammar-and-catalogue/)）。
- `Diagnostic.from_node`は1始まりカラムを使用して`Diagnostic.from_location(node.location, ...)`に委譲します。プラグインは`source_family`を設定せずに`Plugin::Base#diagnostic`を使用しなければなりません（MUST）。

## `qualified_rule`と由来

- `rule`が`nil`のときは`nil`、`source_family == :builtin`のときは`rule`そのまま、それ以外のときは`"<source_family>.<rule>"`。
- `disable:` / `# rigor:disable`は`plugin.<id>`行に対して`qualified_rule`または`source_family`に一致し（素の`rule`には決して一致しない）、`:builtin`行に対しては素の`rule`に一致します。
- `#to_s`（`path:line:column: severity: message`）は非デフォルトの`source_family`に対してのみ`[<qualified_rule>]`を末尾に付けます。
