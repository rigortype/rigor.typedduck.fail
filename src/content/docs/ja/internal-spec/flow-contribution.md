---
title: "フロー寄与バンドル — `Rigor::FlowContribution`"
description: "rigortype/rigor docs/internal-spec/flow-contribution.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/flow-contribution.md"
sourcePath: "docs/internal-spec/flow-contribution.md"
sourceSha: "7b5955029b92ec3e62785f9d304d9289b1801cbd82aea0452884677a73028a00"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **公開リード形**。内部のフロー寄与プロデューサー（組み込みナローイング（narrowing）ルール、`RBS::Extended`アノテーション、およびエンジンがラップしたプラグイン結果）が単一の呼び出しエッジで運ぶバンドル形を定義します。マージポリシーは[flow-contribution-merger.md](../flow-contribution-merger/)および[ADR-2 § "Plugin Contribution Merging"](../../adr/2-extension-api/)で規定されています。

**プラグインはこのバンドルを構築しません**。プラグインは`dynamic_return`（`Type`を返す）と`narrowing_facts`（ファクト（`Fact`）を返す）を使用します。エンジン（`MethodDispatcher::PluginContribution.collect_gated_contributions`）がマージ前にそれらを`FlowContribution`にラップします。

## 公開サーフェス

```ruby
contribution = Rigor::FlowContribution.new(
  return_type: Rigor::Type::Combinator.constant_of(42),
  truthy_facts: [...],
  falsey_facts: [...],
  post_return_facts: [...],
  mutations: [...],
  invalidations: [...],
  exceptional: nil,
  role_conformance: [...],
  effects: Rigor::Effects::LabelSet.new(["io.db"]),
  provenance: Rigor::FlowContribution::Provenance.new(
    source_family: "plugin.my-gem",
    plugin_id: "my-gem",
    node: ast_node,
    descriptor: cache_descriptor
  )
)
```

キーワード引数はすべて省略可能です（未設定＝その次元では何も主張しない）。バンドルは構築時にフリーズされ、コレクションスロットはdup後にフリーズされます。

## スロット定義

| スロット | 型 | 意味 |
| --- | --- | --- |
| `return_type` | 型キャリア（carrier）または`nil` | 通常エッジの戻り値型。プラグインの`dynamic_return`の回答は診断なしでRBSの戻り値を置き換えます（[ADR-2](../../adr/2-extension-api/) § "Amendment 2026-09-26"、[plugin.md](../plugin/)）。複数のプラグインの回答はマージポリシーに従ってマージされます。 |
| `truthy_facts` | `Array`または`nil` | truthyエッジで成立するエッジローカルなファクト（falseyエッジの補集合をMUST NOT意味しません）。 |
| `falsey_facts` | `Array`または`nil` | `truthy_facts`の双対。 |
| `post_return_facts` | `Array`または`nil` | すべてのエッジで正常に戻った後に成立するファクト（`%a{rigor:v1:assert ...}`）。 |
| `mutations` | `Array`または`nil` | レシーバー／引数の変更エフェクト（`pure`との矛盾は診断になります）。 |
| `invalidations` | `Array`または`nil` | `mutations`を超えた特定ファクトの無効化。 |
| `exceptional` | エフェクトタグまたは`nil` | 返らない・例外を投げる・到達不能エフェクト。 |
| `role_conformance` | `Array`または`nil` | ケイパビリティ（capability）ロール適合ファクト。 |
| `effects` | `Rigor::Effects::LabelSet`または`nil` | 呼び出し先のエフェクトラベル上界（[ADR-103](../../adr/103-effect-labels/) WD5）。`nil`＝何も主張しない。空の`LabelSet`＝エフェクトなしの肯定的主張（`%a{pure}`）のため、`#empty?`は非空として扱います。すべてのティアをまたいで無条件に**和**でマージされます（競合なし）。エンベロープはこのスロットを使用しません（`RbsExtended::EnvelopeScanner`経由で宣言に束縛されます。[effect-summaries.md](../effect-summaries/) § Envelopes）。 |

## 来歴（Provenance）

```ruby
Rigor::FlowContribution::Provenance = Data.define(
  :source_family,  # Symbol or String — :builtin / :rbs_extended / "plugin.<id>" / ...
  :plugin_id,      # String or nil
  :node,           # AST node or nil — Prism node carrying the annotation
  :descriptor      # Rigor::Cache::Descriptor or nil — cache slice
)

Rigor::FlowContribution::Provenance.builtin
# => #<data Provenance source_family=:builtin, plugin_id=nil, node=nil, descriptor=nil>
```

`source_family`は`Rigor::Analysis::Diagnostic#source_family`と対応し、`descriptor`はキャッシュ無効化を駆動します（[`cache.md`](../cache/)）。

## 等値性・ハッシュ・空判定

- `==`と`hash`はすべてのコンテンツスロットと`provenance`を構造的に比較します。
- `to_h`はすべてのスロットと`:provenance`（`Provenance#to_h`として）のHashを返します。
- `empty?`はすべてのコンテンツスロットが`nil`または空コレクションのときに限り`true`です（非`nil`の`effects`は—空の`LabelSet`であっても—空ではありません。`provenance`は空判定にカウントされません）。

## `Rigor::RbsExtended.read_flow_contribution(method_def) -> FlowContribution | nil`

RBSメソッド定義上の認識された`RBS::Extended`ディレクティブを（空スロットは`nil`のままにして）`provenance: Rigor::RbsExtended::RBS_EXTENDED_PROVENANCE`（`source_family: :rbs_extended`）付きでまとめます。

| ディレクティブ | バンドルスロット |
| --- | --- |
| `rigor:v1:predicate-if-true ...` | `truthy_facts`（`RbsExtended::PredicateEffect`） |
| `rigor:v1:predicate-if-false ...` | `falsey_facts`（`PredicateEffect`） |
| `rigor:v1:assert ...` | `post_return_facts`（`AssertEffect`） |
| `rigor:v1:assert-if-true ...` | `post_return_facts`（`AssertEffect`、`condition: :if_truthy_return`） |
| `rigor:v1:assert-if-false ...` | `post_return_facts`（`AssertEffect`、`condition: :if_falsey_return`） |
| `rigor:v1:return: ...` | `return_type`（`Rigor::Type`） |

`param: <name>`ディレクティブは意図的に除外されます（`RbsExtended.read_param_type_overrides` / `param_type_override_map`を使用してください）。

## 要素リストへの展開

`FlowContribution#to_element_list`はバンドルを`FlowContribution::Merger`向けの`(target, edge, kind)`要素に展開します（[flow-contribution-merger.md](../flow-contribution-merger/)）。プラグイン作者は要素リストを直接消費しません。

## 安定性

コンストラクタサーフェス（surface）とスロット名は安定した公開リード形です。スロットの追加にはADR-2の修正とここへの注記が必要であり、スロットのリネームや削除にはメジャーバージョンバンプが必要です。
