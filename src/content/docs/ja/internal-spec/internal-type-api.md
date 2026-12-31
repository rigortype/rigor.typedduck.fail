---
title: "内部型API"
description: "rigortype/rigor docs/internal-spec/internal-type-api.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/internal-type-api.md"
sourcePath: "docs/internal-spec/internal-type-api.md"
sourceSha: "f3c62a00ed181d046729fe684206baea61e6ace9730e7b776805d86b5704f250"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-30T23:07:29+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

すべてのRigorの型オブジェクトが満たさなければならない（MUST）契約を規定します: 不変性、構造的等価性、メソッドサーフェス（surface）、結果値オブジェクト、ラッパー合成、および[`docs/type-specification/`](../../type-specification/)（矛盾する場合はこちらが拘束）へのルーティング。[ADR-3](../../adr/3-type-representation/)を追跡しつつ、その2つの未解決問題（キャリア（carrier）形状と`?`サフィックス規約）を抽象化しています。

> **ステータス — 目標状態vs出荷済み状態（[ADR-92](../../adr/92-normative-status-fidelity/) WD2）:**
> - **実装済み:**同一性・不変性のルール、`describe(verbosity)`、`erase_to_rbs`、`accepts(other, mode:)`（[`Rigor::Type::AcceptanceRouter`](https://github.com/rigortype/rigor/blob/master/lib/rigor/type/acceptance_router.rb)経由）。
> - **現在はエンジン内部（キャリア上ではない）:**サブタイピング（subtyping）／受理ヘルパー（`rbs_subtype?`、`Rigor::Inference::Acceptance`）および`Rigor::Type::Combinator`の互換性述語。
> - **どこにも未実装:** `normalize`、`traverse`、`consistent_with`、`equal_value`、および構造／射影キャリアメソッド（`has_method`、`method`、`members`、`key_type`、`value_type`、`tuple_arity`、`iterable_*`）。

## スコープ

拘束するもの: エンジン／プラグイン／CLI／テスト向けのRubyサーフェス、同一性／等価性／ハッシュ化／不変性、メソッドサーフェスの分類と結果シェイプ（shape）、ラッパー合成、および[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)（`describe`）、[`rbs-erasure.md`](../../type-specification/rbs-erasure/)（`erase_to_rbs`）、[`normalization.md`](../../type-specification/normalization/)（`normalize`）へのルーティング。

具体的な`Rigor::Type::*`クラスや最終的な`?`サフィックスの綴り（ADR-3 OQ1/OQ2）は拘束**しません**。

## 同一性と不変性

- インスタンスは構築時に`freeze`されなければならず（MUST）、構築後の変更は契約（contract）違反です。
- `==`、`eql?`、`hash`は構造的（オブジェクト同一性から独立）でなければならず（MUST）、インスタンスはハッシュキーとして機能します。フライウェイト化は最適化に使用してもかまいません（MAY）が、正確さのために依存してはなりません（MUST NOT）。
- 構造データには判別子を含みます: 例、`Constant[1]`（Integer）！= `Constant[1.0]`（Float）。
- [`sig/rigor/type.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/type.rbs)で`_Type`として成文化されています（構造的インターフェースであり、ADR-28プロトコルではありません）。素のフィールドキャリアは`Rigor::ValueSemantics`の`value_fields`を使用してもかまいません（MAY）。判別付きまたはシングルトンのキャリアは`==` / `eql?` / `hash`を手書きします。

## 三値結果値

`Rigor::Trinary`（[`relations-and-certainty.md`](../../type-specification/relations-and-certainty/)）:
- フライウェイトファクトリー`yes`、`no`、`maybe`（`equal?`、`==`、`eql?`を満たす）。
- `yes?`、`no?`、`maybe?`のみがブール値を返します（`?`規約）。
- コンビネータ`and(other)`、`or(other)`、`negate`は`Rigor::Trinary`を返します（`negate`は`yes↔no`、`maybe→maybe`にマップ）。
- 暗黙にブール値へ強制変換されてはならず（MUST NOT）、`maybe`は繰り返しの証拠によって`yes`に昇格されてはなりません（MUST NOT）。

## 結果値オブジェクト

理由メタデータを運ぶ関係クエリ向けの、不変かつ構造的に比較可能なオブジェクト:
- `subtype_of`: `Rigor::Trinary` + 理由メタデータ（発動したルール、動的起源ファクト（fact）、予算カットオフ）を公開。
- `accepts`: 具体的な`Rigor::Type::AcceptsResult`:
  - `trinary`（`Rigor::Trinary`）、`mode`（`:gradual`、宣言型に対して値を報告するリーダー向けの`:declared`（ここでは`method(:sym)`値が`Method`となる）、`:strict`は予約済み）、`reasons`（凍結された`Array<String>`、人間向けログ以外では不透明）。
  - `yes?`、`no?`、`maybe?`は`trinary`に委譲（唯一の`?`メソッド）。
  - `with_reason(reason)`は`reason`を末尾に追加した新しいインスタンスを返す（`nil`/空文字列では`self`を返すno-op）。
  - `(trinary, mode, reasons)`の構造的等価性。
- `consistent_with`、`equal_value`: 裸の`Rigor::Trinary`を返してもかまいません（MAY）。

## メソッドサーフェス

*（抽象的な目標契約。上記のステータス注記を参照。）*

### ケイパビリティ述語
`Rigor::Trinary`を返します: `string`、`integer`、`float`、`symbol`、`boolean`、`nil_value`、`array`、`hash`、`tuple`、`record`、`proc`、`callable`、`iterable`、`void`、`dynamic`、`class_object`、`module_object`。

### リファインメント射影
`Array<Rigor::Type>`を返します（空＝証明された証人なし）: `constant_strings`、`constant_integers`、`constant_floats`、`constant_symbols`、`constant_booleans`、`constant_arrays`、`arrays`、`tuples`、`records`、`hashes`、`enum_cases`、`finite_values`。
- ユニオン（union、合併型とも）はメンバーの射影を順序どおり連結し、インターセクションはそれらを交差させ、`Dynamic[T]`は動的起源の来歴を保持したまま`T`に転送し、リファインメント（refinement、篩型とも）ラッパーは転送して独自の証人を追加します。

### 関係クエリ
- `subtype_of(other)` → 部分型（subtype）結果オブジェクト、`accepts(other, mode:)` → `AcceptsResult`、`consistent_with(other)` → `Trinary`、`equal_value(other)` → `Trinary`。
- `Dynamic[T]`については[`value-lattice.md`](../../type-specification/value-lattice/)に従います（型付き境界ではサブタイピングではなく<ruby>漸進的一貫性<rp>（</rp><rt>gradual consistency</rt><rp>）</rp></ruby>）。

### 構造クエリ
- `has_method(name)` → `Trinary`、`method(name, scope:)` → リフレクション結果またはセンチネル、`members` → [`structural-interfaces-and-object-shapes.md`](../../type-specification/structural-interfaces-and-object-shapes/)のシェイプ、`key_type`、`value_type`、`tuple_arity`、`iterable_key_type`、`iterable_value_type` → `Rigor::Type`またはセンチネル。

### 操作とコンビネータ
正規化ファクトリー`Rigor::Type::Combinator`（[`normalization.md`](../../type-specification/normalization/)）:
- `union(*types)`、`intersect(*types)`、`difference(left, right)`、`complement_within(domain, type)`、`refine(base, predicate)`（[`rigor-extensions.md`](../../type-specification/rigor-extensions/)）、`dynamic(static_facet)`（`dynamic(top)`＝正規の`untyped`）。
- `untyped?(type)`（[ADR-130](../../adr/130-interface-typed-values-dispatch-under-untyped-parity/) WD2）: `Dynamic[top]`およびADR-130が消去するファセットを持つ`Dynamic`で`true`。緩和チェックは`Top`をテストしたり`untyped`と比較したりするのではなく`untyped?`を呼び出さなければなりません（MUST）（`spec/rigor/type/untyped_parity_spec.rb`が綴りを走査し、`spec/integration/interface_parity_spec.rb`が振る舞いを拘束）。
- 直接コンストラクタは内部のテスト／移行エスケープハッチのみ。インスタンスは変更するコンビネータを公開してはなりません（MUST NOT）。

### ラッパー合成
ラッパー（`Dynamic[T]`、リファインメント、`Union`、`Intersection`、`Difference`、`Complement`、ジェネリック位置キャリア）は、継承ではなく内部の`Rigor::Type`参照を通じて合成しなければならず（MUST）、[`value-lattice.md`](../../type-specification/value-lattice/)、[`type-operators.md`](../../type-specification/type-operators/)、[`rigor-extensions.md`](../../type-specification/rigor-extensions/)に従って来歴を剥がさずに委譲します。

### メタ操作
- `describe(verbosity)` → [`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)、[`type-operators.md`](../../type-specification/type-operators/)、[`structural-interfaces-and-object-shapes.md`](../../type-specification/structural-interfaces-and-object-shapes/)、[`rbs-erasure.md`](../../type-specification/rbs-erasure/)に従った診断文字列（`inspect`は開発専用であり、診断には決して使用しません）。
- `erase_to_rbs` → [`rbs-erasure.md`](../../type-specification/rbs-erasure/)に従った保守的で有効なRBS文字列。
- `normalize` → 冪等。すでに正規化済みの場合は`self`を返します。
- `traverse(&block)` → 内部の`Rigor::Type`参照に対する決定論的なウォーク（リーフではno-op）。
- 構造的`==`、`eql?`、`hash`。

## モジュールレイアウト

- `Rigor::Type`: ダックタイプ契約を名付けるドキュメント専用モジュール（クラスは振る舞いや部分型のためにこれを継承したり`include`したりしてはなりません（MUST NOT））。
- 具体的なクラスは`Rigor::Type::*`以下に置かれます。`Rigor::Trinary`はトップレベル、`Rigor::Type::Combinator`は本番構築のエントリーポイントです。安定化後は`sig/rigor.rbs`を一貫した状態に保たなければなりません（MUST）。

## 安定性とバージョニング

メジャーバージョン内で安定（[`implementation-expectations.md`](../implementation-expectations/)）: ケイパビリティ（capability）／射影／メタのリスト、`subtype_of` / `accepts`の結果シェイプ、ファクトリー正規化ルーティング、およびラッパー合成。ADR-3が解決するまで不安定: スカラー／オブジェクトキャリア形状、`?`命名規約、具体的な`Rigor::Type::*`カタログ。

## 関連ドキュメント

- [`implementation-expectations.md`](../implementation-expectations/) — エンジンサーフェス契約。
- [`relations-and-certainty.md`](../../type-specification/relations-and-certainty/) — サブタイピング、一貫性、三値セマンティクス。
- [`value-lattice.md`](../../type-specification/value-lattice/) — 束恒等式と`Dynamic[T]`。
- [`normalization.md`](../../type-specification/normalization/) — ファクトリー正規化ルール。
- [`rbs-erasure.md`](../../type-specification/rbs-erasure/) — RBS消去。
- [`diagnostic-policy.md`](../../type-specification/diagnostic-policy/) — 診断分類と表示。
- [`type-operators.md`](../../type-specification/type-operators/) — 演算子と否定ファクト表示。
- [`structural-interfaces-and-object-shapes.md`](../../type-specification/structural-interfaces-and-object-shapes/) — インターフェース、シェイプ、ロール。
- [`rigor-extensions.md`](../../type-specification/rigor-extensions/) — リファインメントと合成。
- [`docs/adr/3-type-representation.md`](../../adr/3-type-representation/) — 設計根拠と未解決問題。
