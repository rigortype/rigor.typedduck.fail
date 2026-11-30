---
title: "フロー寄与バンドル — `Rigor::FlowContribution`"
description: "rigortype/rigor docs/internal-spec/flow-contribution.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/flow-contribution.md"
sourcePath: "docs/internal-spec/flow-contribution.md"
sourceSha: "a71ef89e544600c4fd0950b49102cfe3fe4c73a88edaf96ab90c36c0602506a1"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
sourceDate: "2026-09-26T06:06:29+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **公開リード形（v0.0.9グループB）**。このドキュメントは、内部のフローコントリビューションプロデューサー（組み込みナローイング（narrowing）ルールおよび`RBS::Extended`アノテーション）が単一の呼び出しエッジで運ぶバンドル形を固定します。これらのバンドルを消費するマージポリシーは[ADR-2 § "Plugin Contribution Merging"](../../adr/2-extension-api/)が所有します。v0.0.9ではバンドル構造体のみを出荷しました;マージャーはv0.1.0でプラグインAPIとともに着地し、[flow-contribution-merger.md](../flow-contribution-merger/)で規定されています。

**プラグインはこのバンドルをもう構築しません**。ADR-37はプラグイン作者向けのバンドルフックを、狭い`dynamic_return`（素の`Type`を返す）と`narrowing_facts`（ファクト（fact）を返す）のDSLに置き換え、ADR-52 WD3は基底の`flow_contribution_for`フックを完全に削除しました。プラグインの`dynamic_return`の結果は、マージャーに到達する前に**エンジン**（`MethodDispatcher::PluginContribution.collect_gated_contributions`）が`FlowContribution`にラップします。したがってこのバンドルは、プラグイン作者向けのサーフェス（surface）ではなく、マージティア用のアナライザー内部キャリア（carrier）です。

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

キーワード引数はすべて省略可能です。スロットを未設定のままにすることは「このコントリビューションはその次元では何も主張しない」ことを意味し、マージポリシーはそれを存在しないものとして扱います。バンドルは構築時にフリーズされます。コレクションスロットはdup後にフリーズされるため、呼び出し元は構築後に変更できません。

## スロット定義

9つのコンテンツスロットは[ADR-2 § "Flow Contribution Bundle"](../../adr/2-extension-api/)に対応します。

| スロット | 型 | 意味 |
| --- | --- | --- |
| `return_type` | 型キャリアまたは`nil` | 通常エッジの戻り値型。プラグインの`dynamic_return`の回答は、ナローイングするか矛盾するかを問わず、診断なしでRBSの戻り値を置き換えます（[ADR-2](../../adr/2-extension-api/) §「2026-09-26修正条項」、[plugin.md](../plugin/)）; RBSの戻り値はマージ入力ではありません。同一の呼び出しに対する2つのプラグインの回答は、マージポリシーに従ってマージされます。 |
| `truthy_facts` | `Array`または`nil` | truthyな制御フローエッジでのみ成立するファクト。エッジローカル：truthyエッジのファクトは、コントリビューションが明示的に提供しない限り、falseyエッジの補集合をMUST NOT意味しません。 |
| `falsey_facts` | `Array`または`nil` | `truthy_facts`の双対。 |
| `post_return_facts` | `Array`または`nil` | 呼び出しがすべてのエッジで正常に戻った後に成立するファクト。アサーションスタイルのコントリビューション（`%a{rigor:v1:assert ...}`）のキャリアです。 |
| `mutations` | `Array`または`nil` | レシーバーおよび引数の変更エフェクト。`pure`スタイルの宣言との矛盾は診断になります。 |
| `invalidations` | `Array`または`nil` | `mutations`がすでに示す範囲を超えた、特定ファクトの無効化。 |
| `exceptional` | エフェクトタグまたは`nil` | 返らない・例外を投げる・到達不能エフェクト。 |
| `role_conformance` | `Array`または`nil` | コントリビューションが提供するケイパビリティ（capability）ロール適合ファクト。 |
| `effects` | `Rigor::Effects::LabelSet`または`nil` | 呼び出しの呼び出し先に上界として帰属されるエフェクトラベル（[ADR-103](../../adr/103-effect-labels/) WD5）。`return_type`と同様にスカラーの形: `nil`だけが「何も主張しない」を意味し、**空の**ラベル集合は呼び出しがエフェクトを行わないという肯定的な主張——`%a{pure}`の読み——なので、`#empty?`はそれを未設定として扱いません。**和**でマージされ、無条件に、あらゆる権威ティアをまたいで: フットプリントの一部をそれぞれ名指す2つのソースは合わせてより多くを名指すので、一方が他方を打ち消す読みはなく、報告すべき競合もありません。 |

コレクションスロット内の値のシェイプ（shape）は、v0.0.9では意図的に固定されませんでした。v0.1.0のマージャーが、値が展開されるタグ付き要素フォームを定義します（`#to_element_list`、§ *要素リストへの展開*）;スロット値そのものは依然として、組み込みルールを動かすアナライザー内部のナローイング表現です。

## 来歴（Provenance）

```ruby
Rigor::FlowContribution::Provenance = Data.define(
  :source_family,  # Symbol or String — :builtin / :rbs_extended / "plugin.<id>" / ...
  :plugin_id,      # String or nil
  :node,           # AST node or nil — the Prism node carrying the annotation
  :descriptor      # Rigor::Cache::Descriptor or nil — cache slice this contribution attaches to
)

Rigor::FlowContribution::Provenance.builtin
# => #<data Provenance source_family=:builtin, plugin_id=nil, node=nil, descriptor=nil>
```

`source_family`は`Rigor::Analysis::Diagnostic#source_family`と対応しており、帰属がきれいに構成されます。つまりプラグインコントリビューションから生成された診断は、コントリビューションが宣言したのと同じ`source_family`文字列を持ちます。キャッシュ無効化は`descriptor`を通じて[ADR-2 § "Registration, Configuration, and Caching"](../../adr/2-extension-api/)および[`Rigor::Cache::Descriptor`](../cache/)スキーマに従い処理されます。

## 等値性・ハッシュ・空判定

- `==`はバンドルを構造的に比較します（すべてのコンテンツスロットと来歴）。`hash`は`==`と整合しています。
- `to_h`はすべてのスロット名と`:provenance`（値はProvenanceのData `to_h`）をキーとするHashを返します。
- `empty?`はすべてのコンテンツスロットが`nil`または空コレクションのときtrueです。来歴は空判定にMUST NOT影響しません。空のバンドルも来歴による帰属情報を持ちます。

## バンドルを通じて公開されるプロデューサー

内部プロデューサーは型付きデータキャリアと並行してコントリビューションを`FlowContribution`として公開MAYできます。型付きキャリア（`PredicateEffect`・`AssertEffect`など）はアナライザー内部のナローイング/ディスパッチ機構で引き続き使われます。バンドルはv0.1.0のコントリビューションマージャー向け、および複数プロデューサーにわたって単一シェイプを求める診断/ドキュメントサーフェス向けの公開パッケージングです。

### `Rigor::RbsExtended.read_flow_contribution(method_def) -> FlowContribution | nil`

単一のRBSメソッド定義上で認識されたすべての`RBS::Extended`ディレクティブを1つのバンドルにまとめます。

| ディレクティブ | バンドルスロット |
| --- | --- |
| `rigor:v1:predicate-if-true ...`  | `truthy_facts`（各エントリーは`RbsExtended::PredicateEffect`） |
| `rigor:v1:predicate-if-false ...` | `falsey_facts`（`PredicateEffect`の配列） |
| `rigor:v1:assert ...`             | `post_return_facts`（各エントリーは`AssertEffect`） |
| `rigor:v1:assert-if-true ...`     | `post_return_facts`（`condition: :if_truthy_return`付き`AssertEffect`） |
| `rigor:v1:assert-if-false ...`    | `post_return_facts`（`condition: :if_falsey_return`付き`AssertEffect`） |
| `rigor:v1:return: ...`            | `return_type`（`Rigor::Type`） |

コントリビューションのないスロットは空コレクションではなく`nil`のままになるため、バンドルの`#empty?`ルールがきれいに適用されます。

`provenance`は共有定数`Rigor::RbsExtended::RBS_EXTENDED_PROVENANCE`です。

```ruby
Rigor::FlowContribution::Provenance.new(
  source_family: :rbs_extended,
  plugin_id: nil,
  node: nil,
  descriptor: nil
)
```

`source_family: :rbs_extended`はv0.0.8スライス（slice）5で導入された診断来歴プレフィックスと一致するため、`RBS::Extended`ディレクティブに由来する診断は同一の帰属文字列を持てます。

`param: <name>`ディレクティブは意図的にバンドルに含まれません。これらはフローファクトではなく呼び出しのシグネチャ契約を絞り込むものであり、ADR-2 § "Flow Contribution Bundle"スロットのセマンティクスに合いません。パラメータ契約を扱う呼び出し元は引き続き`RbsExtended.read_param_type_overrides` / `RbsExtended.param_type_override_map`を使用してください。

## 要素リストへの展開

ADR-2では、各バンドルを`(target, flow edge, effect kind)`をキーとするタグ付き要素リストに展開するアナライザー内部処理について言及しています。その表現はマージポリシーが消費する実装サーフェスです。それは`FlowContribution#to_element_list`として**v0.1.0で出荷されました**（マージャーとともに。[flow-contribution-merger.md](../flow-contribution-merger/)を参照）。要素リストフォームはアナライザー内部のサーフェスです — プラグイン作者は依然として`FlowContribution`バンドルを構築すべきであり、要素リストの形状に直接依存すべきではありません。

## 安定性

コンストラクタサーフェスとスロット名は、v0.0.xの公開リード形として安定しています。新しいスロットを追加することは、ADR-2の修正とこのドキュメントへのスキーマバージョン注記を伴う公開API拡張です。スロットのリネームや削除はメジャーバージョンバンプが必要な破壊的変更です。

### スロットの追加

- **`effects`**——[ADR-103](../../adr/103-effect-labels/) WD5（[#383](https://github.com/rigortype/rigor/issues/383)）のために追加。これはアノテーションまたはプラグインが呼び出しエッジでエフェクトラベルを帰属させる際のキャリアです。スロット、その和マージ、その要素リストのタグ（`kind: :effects`）は存在し上で仕様化されています;その**プロデューサーは存在しません**——設定された`effects.attribution:`表（[#385](https://github.com/rigortype/rigor/issues/385)）とプラグインが寄与する帰属（[#387](https://github.com/rigortype/rigor/issues/387)）がそれを埋めるスライスであり、どちらかがそうするまでエンジンの何もそこから値を読みません。エンベロープ自体はこのスロットに乗りません: エンベロープは呼び出しエッジではなく*宣言*を束縛し、`RbsExtended::EnvelopeScanner`によって読まれます（[effect-summaries.md](../effect-summaries/) §エンベロープ）。
