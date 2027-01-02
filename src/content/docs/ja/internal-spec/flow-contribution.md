---
title: "フロー寄与バンドルとマージポリシー"
description: "rigortype/rigor docs/internal-spec/flow-contribution.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/flow-contribution.md"
sourcePath: "docs/internal-spec/flow-contribution.md"
sourceSha: "1b515a319fe59daa8e1e12e895ebb60657de59107959a3fb840ab45a09c3b7b0"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **公開リード／規範的マージサーフェス（surface）**。`Rigor::FlowContribution`（呼び出しエッジのフローファクト（fact）とエフェクトを運ぶバンドル）および`Rigor::FlowContribution::Merger`（決定論的な畳み込みと競合診断。[ADR-2](../../adr/2-extension-api/)）を定義します。

**プラグインは`FlowContribution`を直接構築しません**。プラグインは`dynamic_return`と`narrowing_facts`から型／ファクトを返し、エンジンがマージ前にそれらをラップします。

## `Rigor::FlowContribution`

不変かつフリーズされたバンドル（`FlowContribution.new(...)`、キーワード引数はすべて省略可能）:

| スロット | 型 | 意味 |
| --- | --- | --- |
| `return_type` | `Rigor::Type?` | 通常エッジの戻り値型（return type）（プラグインの`dynamic_return`は診断なしでRBSの戻り値を置き換え、複数のプラグイン回答はマージされます）。 |
| `truthy_facts`、`falsey_facts` | `Array?` | エッジローカルなファクト（一方のエッジは他方の補集合をMUST NOT意味しません）。 |
| `post_return_facts` | `Array?` | 正常に戻った後に成立するファクト（`%a{rigor:v1:assert ...}`）。 |
| `mutations`、`invalidations` | `Array?` | レシーバー／引数の変更および対象指定の無効化。 |
| `exceptional` | タグまたは`nil` | 返らない／例外を投げる／到達不能エフェクト。 |
| `role_conformance` | `Array?` | ケイパビリティ（capability）ロール適合ファクト。 |
| `effects` | `Rigor::Effects::LabelSet?` | 呼び出し先エフェクトラベル上界（`nil` = 何も主張しない、空`LabelSet` = `%a{pure}`、`#empty?`では非空）。ユニオン（union）により無条件にマージされます（決して競合しない。エンベロープはこのスロットを使用しません）。 |
| `provenance` | `Provenance` | `Data.define(:source_family, :plugin_id, :node, :descriptor)`（`Provenance.builtin`は`source_family: :builtin`を持つ）。 |

- **`==` / `hash` / `to_h`:**すべてのコンテンツスロットと`provenance`を比較／エクスポートします。
- **`#empty?`:**すべてのコンテンツスロットが`nil`または空のときに限り`true`（非`nil`の`effects`は非空、`provenance`は無視）。
- **`RbsExtended.read_flow_contribution(method_def)`:** RBSメソッド上の`predicate-if-true`/`false`、`assert*`、および`return:`ディレクティブを`source_family: :rbs_extended`付きの`FlowContribution`にまとめます（`param:`ディレクティブは除外）。

## マージモデル（`FlowContribution::Merger`）

- **`#to_element_list`:**非空スロットを`[target, edge, kind]`でキー付けされたフリーズ済み`Element(target:, edge:, kind:, payload:, provenance:)`オブジェクトに可逆的に展開します。
- **`Fact(target_kind:, target_name:, type:, negative:)`:** `truthy_facts`、`falsey_facts`、および`post_return_facts`の正規ペイロード（`#target`は`:self`または`[:parameter, name]`を返す）。
- **`Merger.merge(contributions) -> MergeResult`:**マージ済み8スロット、順序付き`provenances`、および`conflicts`（`Array<Conflict>`）、さらに`#conflict?`、`#empty?`、`#to_h`を運ぶフリーズ済み`MergeResult`を生成します。
- **`Conflict(target:, edge:, kind:, reason:, provenances:, message:)`:** `reason`は`:return_type_collapse`、`:exceptional_disagreement`、または`:lower_tier_contradiction`です。`#to_diagnostic(path:, line:, column:, severity: :error)`は`source_family: :contribution_merge`付きの`Diagnostic`を構築します。

### 権限ティアとマージ規則

`Merger.tier_for(provenance)`の順位は`0`（`:builtin`）> `1`（`:rbs_extended`、`:generated`）> `2`（`:plugin`、`"plugin.<id>"`）> `3`（その他）です。同一ティア内では、寄与は`plugin_id`（`nil`が先）、次に入力順でソートされます。

- **`:return_type`:** `Type::Combinator.intersection`経由で交差します。`a.accepts(b).no? && b.accepts(a).no?`は`:return_type_collapse`（同一ティア）または`:lower_tier_contradiction`（下位ティア、上位ティアを保持）を出力します。
- **ファクト／変更／無効化／ロールスロット:**等価性によりユニオンして重複排除します（ファクトはエッジローカルにとどまります）。
- **`:exception`:**単一値。等しくない非`nil`タグは`:exceptional_disagreement`または`:lower_tier_contradiction`を出力します。
- **ラウンドトリップ不変条件:**単一の`[contribution]`をマージすると、空の`conflicts`とともにすべてのスロットと来歴が保持されます。

## 安定性

コンストラクタのキーワード引数とスロット名は安定した公開リードシェイプ（shape）です。スロットの追加にはADR-2の修正が必要であり、リネーム／削除にはメジャーバージョンバンプが必要です。
