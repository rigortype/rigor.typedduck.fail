---
title: "フロー寄与マージャー"
description: "rigortype/rigor docs/internal-spec/flow-contribution-merger.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/flow-contribution-merger.md"
sourcePath: "docs/internal-spec/flow-contribution-merger.md"
sourceSha: "61629b68fc5874d9b3fc0cebbf408fdb0de5e883796265881384ab6a17fedaf5"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **規範文書**。組み込みナローイング（narrowing）ルール、`RBS::Extended`アノテーション、およびプラグインからの`FlowContribution`バンドルを1つの`MergeResult`へ統合するマージポリシーを固定します（[ADR-2 § "Plugin Contribution Merging"](../../adr/2-extension-api/)）。

寄与は**決定論的にマージ**されなければならず（MUST）（先着優先／後着優先は不可）、**矛盾**は黙って上書きするのではなく**診断**として表面化しなければなりません（MUST）。

## 公開名前空間（ドリフトピン済み）

以下のすべての名前空間は[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)でピン留めされています。

### `Rigor::FlowContribution#to_element_list`

空でないスロットを機械的かつ可逆に`(target, edge, kind)`をキーとする`Element`オブジェクトへ展開します。

| スロット | エッジ | kind | ターゲット |
| --- | --- | --- | --- |
| `return_type` | `normal` | `return_type` | `:return` |
| `truthy_facts` | `truthy` | `truthy_fact` | ファクトごと（`#target`またはペイロード） |
| `falsey_facts` | `falsey` | `falsey_fact` | ファクトごと（`#target`またはペイロード） |
| `post_return_facts` | `post_return` | `post_return_fact` | ファクトごと（`#target`またはペイロード） |
| `mutations` | `normal` | `mutation` | 変更ごと（`#target`またはペイロード） |
| `invalidations` | `normal` | `invalidation` | ファクトごと（`#target`またはペイロード） |
| `exceptional` | `exceptional` | `exception` | `:raise` |
| `role_conformance` | `normal` | `role` | ロールごと（`#target`またはペイロード） |

### `Rigor::FlowContribution::Element`

フリーズされた`Data.define(:target, :edge, :kind, :payload, :provenance)`。`edge`と`kind`を`ELEMENT_VALID_EDGES` / `ELEMENT_VALID_KINDS`に対して検証します。`#merge_key`は`[target, edge, kind]`を返します。

### `Rigor::FlowContribution::Conflict`

フリーズされた`Data.define(:target, :edge, :kind, :reason, :provenances, :message)`。`reason`は次のいずれかです:
- `:return_type_collapse` — インターセクションが空になる同一ティアの戻り値型。
- `:exceptional_disagreement` — 同一ティアで非`nil`の例外エフェクトが一致しない。
- `:lower_tier_contradiction` — 下位ティアの寄与が上位ティアの証明と矛盾する／弱める。

`#to_h`はフォーマッタ向けにレンダリングし、`#to_diagnostic(path:, line:, column:, severity: :error)`は`source_family: :contribution_merge`とケバブケースの`rule`（例: `[contribution_merge.return-type-collapse]`）を持つ`Rigor::Analysis::Diagnostic`を構築します。

### `Rigor::FlowContribution::MergeResult`

8つの`FlowContribution`コンテンツスロット、順序付き`provenances`、`conflicts`（`Array<Conflict>`）、および`#conflict?`、`#empty?`、`#to_h`を保持するフリーズ済み値オブジェクト。

### `Rigor::FlowContribution::Merger`

- `Merger.merge(contributions)` → `MergeResult`。
- `Merger.tier_for(provenance)` → 整数の権限ティア。

### `Rigor::FlowContribution::Fact`

`truthy_facts`、`falsey_facts`、`post_return_facts`の正規ペイロード（[ADR-7 § "Slice 4-A"](../../adr/7-v010-slice-decisions/)）:

| フィールド | 役割 |
| --- | --- |
| `target_kind` | `:parameter`または`:self`（`:local`、`:ivar`、`:result`へ拡張可能）。 |
| `target_name` | 非nilの`Symbol`（パラメータ名または`:self`）。 |
| `type` | ナローイング先の`Rigor::Type::*`（`negative`がtrueのときは除外方向）。 |
| `negative` | `~T`（`predicate-if-true x is ~Integer`）なら`true`、正形式なら`false`。 |

`#target`は`:self`または`[:parameter, name]`を返し、ソースファミリーに関係なく同じターゲットのファクト（fact）をグループ化します。

### 変換境界

- `Rigor::RbsExtended::PredicateEffect#to_fact`: クラス名エフェクトは`Nominal[<class>]`に昇格し、リファインメントは`refinement_type`を渡します。エッジはスロット（`truthy_facts` / `falsey_facts`）で符号化されます。
- `Rigor::RbsExtended::AssertEffect#to_fact`: 同じシェイプ（shape）。`condition`が`read_flow_contribution`でスロットをルーティングします（`:always` → `post_return_facts`、`:if_truthy_return` → `truthy_facts`、`:if_falsey_return` → `falsey_facts`）。
- プラグイン寄与: `narrowing_facts`は`Array<Fact>`を返し（`post_return_facts`にラップ）、`dynamic_return`は`Type`を返します（`return_type`にラップ）。

## 権限ティア

| ティア | ソースファミリー | 備考 |
| --- | --- | --- |
| `0` | `:builtin` | Rubyコアセマンティクス + 受け入れ済みRBS契約（contract）。 |
| `1` | `:rbs_extended`、`:generated` | `RBS::Extended`ディレクティブおよび生成シグネチャ／メタデータ。 |
| `2` | `:plugin`、`plugin.<id>` | プラグイン寄与。 |
| `3` | その他すべて | 不明（最低優先度）。 |

`MethodDispatcher#resolve_site`は`RbsDispatch`の前にプラグインティアを参照します。プラグインの`dynamic_return`が応答したとき、RBSの戻り値はマージ入力になりません（[ADR-2](../../adr/2-extension-api/) § "Amendment 2026-09-26"、[plugin.md](../plugin/)）。同一ティア内では、寄与は`plugin_id`のアルファベット順（`nil`が先頭）、次いで入力順でソートされます。

## 合成ルール

- **`:return_type`:** `Rigor::Type::Combinator.intersection`で交差させます。`a.accepts(b).no? && b.accepts(a).no?`のときコラプスを検出します（同一ティア → `:return_type_collapse`、下位ティア → `:lower_tier_contradiction`で上位ティアを保持）。非名前的コラプスケース（例: Tupleや構造的インターセクション）はこのヒューリスティックではまだ検出されません。
- **`:truthy_fact` / `:falsey_fact` / `:post_return_fact`:**エッジローカル（trueエッジはfalseエッジの補集合を意味しません）。蓄積して等値性で重複排除します。
- **`:mutation` / `:invalidation` / `:role`:**ユニオン（union、合併型とも）し、等値性で重複排除します。
- **`:exception`:**単値。等しくないエフェクトは`:exceptional_disagreement`（同一ティア）または`:lower_tier_contradiction`（下位ティア）を発生させます。

## ラウンドトリップ特性

```ruby
elements = contribution.to_element_list
merged   = Rigor::FlowContribution::Merger.merge([contribution])
# `merged` preserves all slots + provenance with empty `conflicts`.
```
