---
title: "マクロ／DSL展開基板"
description: "rigortype/rigor docs/internal-spec/macro-substrate.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/macro-substrate.md"
sourcePath: "docs/internal-spec/macro-substrate.md"
sourceSha: "ba3934ce37587273f4da837a771baec6b9dc68405b1f5dc5a56f2e11ad489f50"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

メタプログラミング展開のためのプラグイン作者向け値オブジェクト（`Rigor::Plugin::Macro::*`、ティアA/B/C + `NestedClassTemplate`、[ADR-16](../../adr/16-macro-expansion/)、[ADR-18](../../adr/18-substrate-per-call-site-return-type/)、[ADR-36](../../adr/36-mangrove-enum-nested-class-emission/)）および需要ゲート型テンプレート変換（`Rigor::Plugin::TemplateUnit`、ティアD）を規定します。

## 共通の値オブジェクト契約

すべての`Plugin::Macro::*`クラスと`Plugin::TemplateUnit`は以下を満たさなければなりません（MUST）:

- **構築時にフリーズ:**すべてのフィールドをdup-freezeし、`self`をフリーズし、`Ractor.shareable? == true`を満たす（`TemplateUnit`は`Marshal`クリーンも満たす）。
- **構築時に検証:**マニフェスト/単位構築時に不正なフィールドに対して`ArgumentError`を送出する。
- **値による同一性:**構造的な`==`、`eql?`、`hash`、およびキャッシュキー用に`Manifest#to_h`へ畳み込まれる文字列キーの`#to_h`を実装する。

### `receiver_constraint`と字句的/シングルトン規則

- **インスタンスレシーバー:**呼び出しのレシーバークラスが`receiver_constraint`と等しいかそれを継承するときに一致します（`Environment#class_ordering`）。
- **`Singleton[X]`レシーバー:**シングルトン探索順で`extend`エッジも辿ります（`discovered_extends`、次いでRBSの`extend`を含むスーパークラス）。
- **シングルトンdefのシャドウイング:**クラス自身のシングルトン`def`は、実行された後は`extend`エッジに先行します（先行評価されるクラス本体の呼び出しはより前のオフセットの同名`def`によってシャドウされ、遅延範囲の呼び出しはいずれかの同名`def`が存在すればシャドウされます）。
- **先行評価される本体（`class_eval`、`instance_eval`、`class <<`、`Class.new`）:** `class_eval`は`self`/被定義者をレシーバーに再束縛しながら字句的`Module.nesting`（`cref`）を保持します。`instance_eval`は`self`をレシーバーに、デフォルト被定義者をそのシングルトンに設定します（`define_method`/`attr_*`/`visibility`はインスタンスサーフェスに留まります）。`class << obj`はネストされた素の宣言がどのプロジェクトクラスにも登録されない命名不能なシングルトンを開きます。

## ティアA、B、C、およびNested-Class

| ティア | クラスとマニフェストスロット | 目的と主要フィールド |
| --- | --- | --- |
| **A** | `BlockAsMethod`（`block_as_methods:`） | DSLブロック内の`self`を束縛します（`receiver_constraint`、空でない`method_names`、`self_type`: `:receiver_instance` \| `"Foo::Bar"` \| `"singleton(Foo::Bar)"` \| `:lexical`、`Proc#refined`経由の任意の`refinements: Array<String>`）。`:receiver_instance`ブロックはADR-58 ivarセンサスに加わります。 |
| **C** | `HeredocTemplate`（`heredoc_templates:`） | `symbol_arg_position`（デフォルト`0`）のSymbolから`emit:`（インスタンス）/ `class_level_emit:`（シングルトン）の`Emit(name:, returns:, returns_from_arg:)`オブジェクトへ`"#{name}"`（`NAME_PLACEHOLDER`）を補間するメソッドを発行します。`ReturnsFromArg(position:, plugin_id:, fact:)`はプラグイン横断の`FactStore`チャネル（ADR-18）を読み取ります。nilの`returns`および`returns_from_arg`は`Dynamic[top]`に縮退します。 |
| **B** | `TraitRegistry`（`trait_registries:`） | 位置Symbol引数（`symbol_arg_position: :rest`）に対して`modules_by_symbol[sym]` + `always_included`をインクルードします。`synthetic_method_index`なしで構築された遅延環境から記述済みRBS戻り値を再生し、プロジェクトの`def`/`alias`/`attr_*`/`define_method`/`delegate`/ミックスインによってオーバーライドされたパブリックメソッドをスキップし、未認識のシンボルには`macro.tier_b.unknown-trait`（`:info`）を出力します。 |
| **Nested** | `NestedClassTemplate`（`nested_class_templates:`） | `extend`された`receiver_constraint`配下にネストされたバリアントサブクラスを発行します（`block_method: :variants`、`variant_method: :variant`、`symbol_arg_position: 0`、`inner_arg_position: 1`、`inner_reader: :inner`）。`sealed`親の`is_a?`網羅性は先送りされています。 |

[ADR-16](../../adr/16-macro-expansion/) WD13に従い、基板出力はフェイルソフトの下限（解決不能な戻り値/内部型に対する`Dynamic[top]`）で出荷され、`Environment#nominal_for_name`と`TypeNodeResolver`を通じて精密な型を重ねます。

## テンプレート単位 ── `TemplateUnit`

需要ゲート型のティアDは、[`Manifest#template_globs`](../plugin/#rigorpluginmanifest)（プロジェクト相対glob;絶対パス/`..`は拒否）と[`Base#template_units_for_file(path:, source:)`](../plugin/#lifecycle--whole-file-hooks)を通じてパース前ソース変換を実行します。

- **パスと衝突の契約:**返される単位は`unit.path == path`を満たさなければなりません（MUST）。変換の例外送出、読み取り不能なテンプレート、および誤ったパスの単位は`:plugin_loader` `runtime-error`診断として隔離され、その単位はドロップされます。パスをまたいで`logical_name`を共有する単位は1つの`view:<logical_name>`エフェクト単位配下にユニオンされ、重複する`path`の主張は後のプラグインをドロップします（先勝ち）。

### `Rigor::Plugin::TemplateUnit`

`TemplateUnit.new(logical_name:, path:, ruby_source:, line_map: {}, self_type: nil, locals: {}, ivar_seeds: {}, transform_id: nil, suppressed_rules: [])`

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `logical_name` | 空でない`String` | ハンドラ非依存の名前（`view:<logical_name>`）。 |
| `path` | 空でない`String` | 診断とエフェクト帰属のためのプロジェクト相対テンプレートパス。 |
| `ruby_source` | `String` | ファイルとしてパースされるコンパイル済みRuby。 |
| `line_map` | `Hash<Integer, Integer>` | `{ ruby_source_line => template_line }`（1始まり正整数;空 = 恒等写像）。 |
| `self_type`、`locals`、`ivar_seeds` | `String?`、`Hash<String, String>` | エントリースコープの`self`、レンダーサイトのローカル変数、および`@ivar`シード（解決不能な名前は`Dynamic[top]`に束縛）。 |
| `transform_id` | `String?` | コンパイラ識別子（デフォルトは`<plugin_id>@<version>`）。 |
| `suppressed_rules` | `Array<String>` | 親を離れる前にこの単位に対してドロップされるルールプレフィックス/ID。 |

### リマッピング、プローブ、キャッシング、およびインクリメンタル性

- **診断のリマッピング:** `line_map`はコンパイル済みの行を`path`へマップし直します（列を`1`にリセット;マップされていない行は直前のマップ済み行または`1`にアンカー）。
- **位置プローブ（`rigor type-of`）:**テンプレート行はそれに一致するコンパイル済み行にマップされ、列は一意の最長逐語一致（巻き上げられた先頭文字列リテラルをサポート）によって解決されます。
- **キャッシュとプール:**単位ダイジェストは`ruby_source`バイト列、`transform_id`、および`TemplateUnit::SYNTHESIS_VERSION`を組み合わせます。主張されたテンプレートはADR-45実行キー（`template-units`）、`:stat`ファイル行、および`:names` glob行に入ります。単位はforkワーカー開始前に親上で1回構築されます。
- **インクリメンタルおよびエディタモード:**単位はADR-46依存閉包から除外され、`--incremental`で常に再解析されます。`Base#template_units_pass_started`は収集パスごとに1回発火します（プラグインの主張テンプレートにおけるディスク編集/追加/削除はそのプラグインの主張を再構築します）。単位が`source_rbs_synthesizer`の`source_files:`になることはありません。
