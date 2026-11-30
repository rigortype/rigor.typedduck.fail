---
title: "`rigor-tapioca`？ — TapiocaのDSL-RBIカバレッジ調査"
description: "rigortype/rigor docs/design/20260509-rigor-tapioca-investigation.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/design/20260509-rigor-tapioca-investigation.md"
sourcePath: "docs/design/20260509-rigor-tapioca-investigation.md"
sourceSha: "65a71dfac78cd27c1a07db7b8139f666fb37a57773c775400dbb3dfd0423740f"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
translationStatus: "translated"
sidebar:
  order: 20265509
---

> **履歴メモ**（2026-11-20付記）: その推奨事項（`rigor-tapioca`を作らず、`rigor-sorbet`でギャップを埋める）はADR-11スライス8として着地し、同スライスがその根拠を記録しています。[ADR-11](../../adr/11-sorbet-input-adapter/)により置き換えられました。記録のために残されていますが、デフォルトの`rg`はスキップします（[notes README](../../notes/#historical-notes)を参照）。

ステータス: **investigation, 2026-05-09**。[`20260509-rigor-tapioca-comparison.md`](../20260509-rigor-tapioca-comparison/)の補足。Tapioca生成のDSL RBIを消費するために専用の`rigor-tapioca`プラグインが正当化されるか、それとも既存の`rigor-sorbet`プラグイン内でギャップを閉じる方が良いかを問う。

**推奨（TL;DR）: `rigor-sorbet`内でギャップを閉じる。Tapioca固有の問題が汎用のRBIサーフェスに収まらないものとして浮上するまで`rigor-tapioca`を構築しない**。

## 実際のギャップ

Tapiocaのリルコンパイラは特定の構造パターンを出力する。`body`カラムを持つActiveRecordモデル`Post`の場合、生成された`sorbet/rbi/dsl/post.rbi`は以下のようになる（[`compiler_activerecordcolumns.md`](https://github.com/rigortype/rigor/blob/master/references/tapioca/manual/compiler_activerecordcolumns.md)ドキュメント参照）:

```rbi
# typed: true
class Post
  include GeneratedAttributeMethods

  module GeneratedAttributeMethods
    sig { returns(T.nilable(::String)) }
    def body; end

    sig { params(value: T.nilable(::String)).returns(T.nilable(::String)) }
    def body=; end

    # ...
  end
end
```

sigは`Post#body`ではなく`Post::GeneratedAttributeMethods#body`に付いている。ユーザー向けの呼び出し`post.body`はランタイムで`include`チェーンを通じて`Post#body`に解決される。

`rigor-sorbet`スライス4のカタログウォーカーは`(class_name, method_name, kind) → MethodSignature`をそのまま記録する。ユーザーが`post.body`と書き、レシーバーの型が`Nominal["Post"]`の場合、プラグインのルックアップは`("Post", :body, :instance)` — **MISS**。sigは`("Post::GeneratedAttributeMethods", :body, :instance)`として記録されているから。

`tmp/rigor_tapioca_check.rb`での再現により確認: Tapioca形式のRBIが所定の場所にあっても`rigor check`は`post.body`に`call.undefined-method`を発行する。プラグインはファイルを読み込み、sigをパースするが、解決機構は2つの名前空間を橋渡しするために`include`チェーンを辿らない。

同じパターンがTapiocaのコンパイラファミリー全体に現れる:

| コンパイラ | 生成されるモジュール名 | ミックスイン方向 |
| --- | --- | --- |
| `ActiveRecordColumns` | `GeneratedAttributeMethods` | `include`（インスタンス側） |
| `ActiveRecordAssociations` | `GeneratedAssociationMethods` | `include`（インスタンス側） |
| `ActiveRecordRelations` | `GeneratedRelationMethods` | `include`（インスタンス側） |
| `ActiveRecordScope` | `GeneratedRelationMethods` | `extend`（クラスメソッド側） |
| `UrlHelpers` | （ホストモジュール） | `include`（ヘルパーモジュールにミックスイン） |
| `Protobuf` | （メッセージクラスごと） | 直接`def`（ミックスインなし） |
| `SidekiqWorker` | クラスへの直接`def` | ミックスインなし |
| `ActiveSupportConcern` | `ClassMethods` | `extend` |

**Tapiocaのコンパイラのほとんどがinclude/extendパターンを使用する**。ミックスインチェーン解決なしでは、`rigor-sorbet`はそれらのコンパイラすべての提供を黙って捨てる — まさにプラグインがカバーするはずだった「DSL派生メソッド」の長いテール。

このパターンは`sorbet/rbi/shims/`下の手書きshimや、コミュニティでキュレートされた`rbi-central`アノテーションでも使われる。つまりこれを修正することはTapioca固有の問題ではなく — SorbetのRBI方言のコンシューマーが必要とする一般的なRBSセマンティクスである。

## ふたつの修正方法

### オプションA — `rigor-sorbet`を拡張する（推奨）

カタログウォーカーに**ミックスインチェーン解決**を追加する。2パスウォーク:

1. **パス1（宣言）**: すべてのファイルを辿り、クラスごとに記録する:
   - クラス独自の`def` sig（スライス1の`CatalogWalker`で既に実施）。
   - クラスが行う`include`/`extend`宣言のリスト（`include GeneratedAttributeMethods`、`extend ClassMethods`等）。
2. **パス2（ルックアップ）**: `flow_contribution_for`が`("Post", :body, :instance)`を問い合わせるとき:
   - まず直接ルックアップを試みる。
   - ミスの場合、Postの記録済み`include`チェーンを辿る。
     各`include Module`について`("Post::Module", :body, :instance)`と`Post::Module`内のトランジティブincludeを試みる。
   - シングルトン側ルックアップには`extend`チェーンを対称的に処理する。

実装は既存のカタログの小さな拡張（ADR-11のスライスと同形式）。おそらく「スライス7（スライス1から延期）」エントリーに収まる。新しいカタログフィールド: `Catalog#includes_for(class_name) → [module_name, ...]`。RubyのMRO走査を模倣しカタログの記録済みミックスインのみを対象とする新しい`Catalog#walk_lookup_chain(...)`ヘルパー。

#### 変更内容

- `MethodSignature`は変わらない（宣言クラス/モジュールでキーイングされたまま）。
- `Catalog`に`mixins:`マップ（`{class_name → {include: [...], extend: [...]}}`）を追加。
- `CatalogWalker`がクラス/モジュールボディ内のトップレベルの`include`/`extend` CallNodeを認識し、RHS定数名を記録する。
- `Sorbet#lookup_signature`がミスの場合に記録済みミックスインチェーンを辿る。

#### なぜこれが正しいパスか

1. パターンはTapioca固有ではない。`sorbet/rbi/shims/`の手書きshimでもコミュニティアノテーション`rbi-central`でも使われる。Sorbetはコアやembeddedライブラリ/stdlib RBIで自分自身のために使う。**`rigor-sorbet`を修正することはTapiocaユーザーだけでなく、すべてのRBIコンシューマーに恩恵をもたらす**。
2. プラグイン増殖を避ける。独立した`rigor-tapioca`はファイルウォーカー、カタログ、ルックアップ機構を複製する — 些細な追加機能のために。
3. ディスパッチャー階層をきれいに保つ。同じ階層順序で競合する別のプラグインを追加すると、利益をもたらさないcontributionマージのコンフリクトを招く。

### オプションB — 独立した`rigor-tapioca`プラグイン

Tapiocaの生成済みDSL RBIを特別扱いする並列プラグインを構築する。

`rigor-sorbet`に収まらないTapioca固有のことを独立プラグインができること:

- **陳腐化検出**: `db/schema.rb`のmtimeが`sorbet/rbi/dsl/post.rbi`のmtimeより新しい — `bin/tapioca dsl Post`を提案する`plugin.tapioca.stale-rbi`警告を発行。
- **ドリフト検出**: Tapioca生成のカラムリストと`rigor-activerecord`の同じ`db/schema.rb`の静的パースを比較。不一致を`plugin.tapioca.drift`として浮上させる。
- **生成マーカーの尊重**: TapiocaはRBIに`# DO NOT EDIT THIS FILE BY HAND`と`# This file is autogenerated by tapioca`を前置する。プラグインはマーカーのないRBIの読み込みを拒否する（ユーザーshimとして扱う）か、異なる優先度を付けることができる。
- **既知のGenerated\*モジュール名のファストパス**: includeがTapiocaの`GeneratedAttributeMethods`/`GeneratedAssociationMethods`等として認識された場合、ミックスインチェーンウォークを短絡する。

#### なぜこれは*今*間違ったパスか

1. **コアのギャップに対処しない**。ミックスインチェーン解決が実際の修正。上記のすべてはボーナス機能。
2. **ボーナス機能は小さい**。合わせてもおそらく100-200行のコード。プラグインを正当化しない。
3. **エコシステムコスト**。プラグインにはREADME、デモ、インテグレーションスペック、gemspec — 薄いフィーチャーサーフェスに対してのオーバーヘッド。
4. **クロスプラグイン調整コスト**。`rigor-tapioca`はRBIを読む（`rigor-sorbet`と重複）AND`Plugin::FactStore`（ADR-9）経由で`rigor-activerecord`の出力を参照する必要がある。双方向クロスプラグイン依存関係は契約の最も脆弱な形状。

## `rigor-tapioca`が正当化される時

少なくともふたつが成立するまでプラグインを延期する:

1. `rigor-sorbet`のミックスインチェーン拡張がランディングし、実際のTapioca使用プロジェクトで実証された。
2. 陳腐化/ドリフト検出への具体的なユーザーリクエストが浮上した（つまり、誰かが古いRBIのバグにぶつかり要求した）。
3. Tapiocaが`rigor-sorbet`の汎用RBIサポートでは本当にモデル化できない機能を進化させた — 例えば`# typed:`コメントヘッダー内のTapioca固有のアノテーション、または新しいファイル命名規則。

これらのうちひとつだけが成立する場合、作業は`rigor-sorbet`のスコープにきれいに収まる。

## 実装スケッチ — `rigor-sorbet`スライス7

（参照のために番号付け。実際のスライス番号はADR-11の実装時にADR-11の連番に従う。）

### ステップ1 — ミックスイントラッキングで`Catalog`を拡張

```ruby
class Catalog
  def initialize
    @entries = {}
    @mixins = {}  # class_name → { include: [], extend: [] }
    @frozen_after_build = false
  end

  def record_mixin(class_name:, kind:, module_name:)
    raise "Catalog already finalised" if @frozen_after_build
    @mixins[class_name] ||= { include: [], extend: [] }
    @mixins[class_name][kind] << module_name
  end

  def mixins_for(class_name)
    @mixins[class_name] || { include: [], extend: [] }
  end

  # ...
end
```

### ステップ2 — ウォーカーが`include`/`extend`宣言を記録する

`CatalogWalker.walk_node`のクラスボディハンドラで、引数が`ConstantReadNode`/`ConstantPathNode`の`:include`/`:extend`という名前の`Prism::CallNode`呼び出しを認識する:

```ruby
def record_mixin_declaration(call_node, lexical_path, catalog)
  return if lexical_path.empty?

  target_class = lexical_path.join("::")
  call_node.arguments.arguments.each do |arg|
    name = qualified_name_for(arg) or next
    # `class Bar`内の`include Foo`は
    # `(Bar, include, Foo)`として記録し、レキシカルルックアップに基づいて
    # `Bar::Foo`/`Foo`に解決される。カタログは両候補を記録し、
    # ルックアップは順番に試みる。
    catalog.record_mixin(class_name: target_class, kind: kind_for(call_node.name), module_name: name)
  end
end
```

### ステップ3 — `Sorbet#lookup_signature`がチェーンを辿る

```ruby
def lookup_signature(call_node, scope)
  receiver = call_node.receiver
  method_name = call_node.name
  return nil if method_name.nil?

  if (singleton_target = constant_receiver_name(receiver))
    chain_lookup(singleton_target, method_name, kind: :singleton, mixin_kind: :extend)
  elsif receiver
    instance_lookup_with_chain(receiver, method_name, scope)
  end
end

def chain_lookup(class_name, method_name, kind:, mixin_kind:)
  # まず直接ルックアップを試みる。
  direct = @catalog.lookup(class_name: class_name, method_name: method_name, kind: kind)
  return direct if direct

  # 記録済みミックスインチェーンを辿る。
  visited = Set.new
  queue = @catalog.mixins_for(class_name)[mixin_kind].dup
  until queue.empty?
    candidate = queue.shift
    next unless visited.add?(candidate)

    # ネームスペース付き形式（`Post::GeneratedAttributeMethods`）と
    # ベア形式（`GeneratedAttributeMethods`）の両方を試みる —
    # Tapiocaはネームスペース付き形式を使い、手書きshimはベア形式を多用する。
    namespaced = "#{class_name}::#{candidate}"
    direct = @catalog.lookup(class_name: namespaced, method_name: method_name, kind: :instance) ||
             @catalog.lookup(class_name: candidate, method_name: method_name, kind: :instance)
    return direct if direct

    # 解決済みモジュールのミックスインに再帰する。
    [namespaced, candidate].each do |intermediate|
      queue.concat(@catalog.mixins_for(intermediate)[:include])
    end
  end
  nil
end
```

（`:extend`対`:include`の区別は正確性のために重要: `extend Foo`はシングルトンクラスにメソッドを追加するため、`Post.find`は`extend`されたモジュールを通じて解決されるが、`Post.new.foo`は`include`されたモジュールを通じて解決される。）

### ステップ4 — インテグレーションスペック

`spec/integration/plugins/sorbet_plugin_spec.rb`にTapioca形式のRBIフィクスチャを追加する:

```ruby
let(:tapioca_dsl_rbi) do
  <<~RBI
    # typed: true
    class Post
      include GeneratedAttributeMethods
      module GeneratedAttributeMethods
        extend T::Sig
        sig { returns(T.nilable(::String)) }
        def body; end
      end
    end
  RBI
end

it "resolves Tapioca-style mixin sigs through the include chain" do
  result = run_plugin(
    source: "#{SIG_STUB}post = Post.new; post.body\n",
    files: { "sorbet/rbi/dsl/post.rbi" => tapioca_dsl_rbi }
  )
  expect(result.diagnostics.select { |d| d.rule == "call.undefined-method" }).to be_empty
end
```

### ステップ5 — README + CHANGELOG

`plugins/rigor-sorbet/README.md`に「Tapioca DSL RBI互換性」サブセクションを追加し、プラグインがサポートするようになったTapiocaコンパイラと、まだ作業が必要なもの（あれば）をリストアップする。

### 見積もり工数

- カタログフィールド + ウォーカー認識: 〜50行
- ルックアップチェーン走査: 〜30行
- インテグレーションスペックカバレッジ: 〜80行
- README/CHANGELOG: 〜20行

合計: 〜180行、ひとつの焦点を絞ったコミット。スライス4のRBIウォーカーより小さい。

## `rigor-tapioca`が後で何になりえるか

将来のユーザーリクエストが独立したプラグインを正当化するなら、**正しい最小スコープ**は:

```text
plugins/rigor-tapioca/
├── README.md
├── rigor-tapioca.gemspec
├── lib/
│   ├── rigor-tapioca.rb
│   └── rigor/plugin/tapioca.rb       ← 単一ファイル、〜150行
└── demo/
```

プラグインの機能:

1. `sorbet/rbi/dsl/`と`sorbet/rbi/gems/`ツリーを辿る
   （sigを記録するためではなく — `rigor-sorbet`がそれを処理 —
   TapiocaのメタデータヘッダーをTo読むため）。
2. `db/schema.rb`のmtime（ダイジェストトラッキングのために`IoBoundary#read_file`経由）と対応するRBIのmtimeをクロスリファレンス。スキーマの方が新しければ`plugin.tapioca.stale-rbi`を発行。
3. `rigor-activerecord`の`model_index`ファクト（ADR-9スライス5後に`Plugin::FactStore`経由）を消費し、そのカラムリストをRBIの`GeneratedAttributeMethods`ボディと比較。不一致は`plugin.tapioca.drift`として発行。
4. Tapiocaの`# DO NOT EDIT THIS FILE BY HAND`ヘッダーを尊重 — マーク付きファイルを権威あるものとして扱い、`dsl/`内のマークなしファイルをユーザーshimとして扱う。

いずれも急ぎではない。まず`rigor-sorbet`スライス7を出荷し、実際のユーザーが汎用RBIパスでは浮上できない陳腐化やドリフトの問題にぶつかった場合にのみ再検討する。

## 参照

- [`20260509-rigor-tapioca-comparison.md`](../20260509-rigor-tapioca-comparison/)
  — この調査が基づく戦略的比較。
- [ADR-11 — Sorbet入力アダプタとしてのプラグイン](../../adr/11-sorbet-input-adapter/)
  — `rigor-sorbet`の拘束力のある契約。
- [`tapioca/manual/compiler_activerecordcolumns.md`](https://github.com/rigortype/rigor/blob/master/references/tapioca/manual/compiler_activerecordcolumns.md)
  — この調査がテストしたTapioca生成DSL RBI形式のサンプル。
- `tmp/rigor_tapioca_check.rb` — ギャップを確認した使い捨て再現スクリプト。コミットされていない。このドキュメントの「実際のギャップ」セクションから再作成できる。
