---
title: "付録: Java / C#から来た場合"
description: "rigortype/rigor docs/handbook/appendix-java-csharp.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-java-csharp.md"
sourcePath: "docs/handbook/appendix-java-csharp.md"
sourceSha: "232d29465dfae72ca2d99de472db3c5564320dc948ead92cf47c02373aba42e1"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "Java / C#から来た場合"
---

静的型のメンタルモデルが**Java 21**（レコード、シールド型、パターンマッチングする`switch`）や.NET 8上の**モダンなC#**（ヌル許容参照型、レコード、`switch`式、宣言サイトの分散（variance））で形作られたなら、この付録はRigorの語彙をあなたがすでに知っている概念にマッピングする。

両言語はRubyにほぼ同じ反射（名前的（nominal）優先、すべてにアノテーション、ジェネリクス、レコード、シールド階層）を持ち込むため、1ページで両方を扱い、JavaとC#が分かれる箇所はインラインで指摘する。最大の転換は方向だ: あなたは先にアノテーションを書き、コンパイラはローカルに推論する。Rigorは先に推論し、境界でのみアノテーションを求める。

## 5秒ピッチ

| 問い | Java / C# | Rigor |
| --- | --- | --- |
| アノテーションはどこに書くか？ | ソース内、すべての宣言に | `.rb`の隣の`.rbs`ファイル |
| 誰が書くか？ | 作者（常に） | 作者OR推論 |
| アノテートされていない値のデフォルト | アノテートされていない値なし（`var`ローカルを除く） | 精密に推論、または`Dynamic[top]` |
| 型の同一性 | 名前的（`implements` / `: IFace`） | 名前的 + 構造的ファセット |
| 推論スコープ | ローカルのみ（`var`） | メソッドボディ全体、`def`境界を越えて |
| 診断はいつ発火するか？ | 型がチェックを通らないたびに | Rigorが不健全性を**証明**できるときだけ |

JavaとC#は*事前コンパイル型・健全性優先*である: すべての宣言が型チェックを通るまで何も動かない。Rigorはすでに動いているRubyを解析し、誤りだと証明できないものについては沈黙する。再訓練すべき反射は「型チェッカーはプログラムが通過しなければならないゲートだ」というものだ: Rigorではプログラムはすでに動いており、アナライザーは確信があるときだけ口を開く助言者だ。

## 型語彙マッピング

| Java | C# | Rigor | 備考 |
| --- | --- | --- | --- |
| `String` | `string` | `String` | 表示は`Nominal[]`を省く。 |
| `int` / `long` | `int` / `long` | `Integer` | Rubyの整数は任意精度。幅の分割はない。 |
| `double` / `float` | `double` / `float` | `Float` | `Numeric`が共通のスーパータイプ。 |
| `boolean` | `bool` | `bool`（`Constant<true> \| Constant<false>`） | 構造的には2つの定数のユニオン型（union type）。 |
| `null` | `null` | `nil`（`Constant<nil>`） | Rubyには「値なし」が1つ。C#の`null`と`default`は`nil`に潰れる。 |
| `Object` | `object` | `Object` / `Top` | 「何でも」を意味するときの普遍的なスーパータイプが`Top`。 |
| `void` | `void` | `void` | 同じ考え方 — 呼び出し側は値を消費してはならない。 |
| （なし） | （なし） | `Bot` | 空の型 — 到達不能な分岐、`raise`のみのボディ。 |
| `Object`（型なし境界） | `dynamic` | `Dynamic[top]` | C#の`dynamic`が最も近い類似物 — 「ここは黙っていて」キャリア（carrier）。 |
| `T[]` / `List<T>` | `T[]` / `List<T>` / `IEnumerable<T>` | `Array[T]` | |
| `Map<K, V>` | `Dictionary<K, V>` | `Hash[K, V]` | |
| `Set<T>` | `HashSet<T>` | `Set[T]` | |
| `record Point(int x, int y)` | `record Point(int X, int Y)` | `Point = Data.define(:x, :y)` | [レコード ↔ `Data.define`](#レコード--datadefine)を参照。 |
| `Optional<T>` | `T?`（ヌル許容参照型） | `T?`（`T \| nil`） | Javaはコンテナとして、C#は修飾子としてモデル化。[ヌル許容性](#ヌル許容性)を参照。 |
| `enum Color { RED, GREEN }` | `enum Color { Red, Green }` | `Constant<:red> \| Constant<:green>` | シンボルユニオン。[`rigor-mangrove`](https://github.com/rigortype/rigor/tree/master/plugins/)がenum DSLに型を付ける。 |
| `sealed interface … permits …` | `abstract` + シールド階層 | 部分型（subtype）のユニオン型 | [シールド型と網羅性](#シールド型と網羅性)を参照。 |
| `<T>`（ジェネリック） | `<T>`（ジェネリック） | RBSの`[T]`型パラメータ | |
| `? extends T`（使用サイト） | `out T`（宣言サイト） | 共変（covariant）`[out T]`パラメータ | |
| `? super T`（使用サイト） | `in T`（宣言サイト） | 反変（contravariant）`[in T]`パラメータ | |
| `var x = …` | `var x = …` | （自動推論） | Rigorは*すべて*のローカルとメソッドボディを推論する。 |
| （リテラル型なし） | （リテラル型なし） | `Constant<42>` / `Constant<"hi">` | どちらの言語もリテラル型を持たない。値と純粋な呼び出しから推論される。 |

## 名前的型優先vs推論優先

JavaとC#では、値の型はその宣言が言うとおりのものだ。`var`は*ローカル*推論であり、メソッド境界を越えることはないため、パラメータ型と戻り値型（return type）は常に作者が書く。

Rigorはこれを逆転させる。メソッドボディ全体、そしてソース内の`def`境界を*通り抜けて*推論する。`.rbs`を持たないメソッドでも、そのボディから推論された戻り値型に呼び出し側を縛る:

```ruby
def classify(n)
  return :zero     if n.zero?
  return :positive if n.positive?
  :negative
end

result = classify(7)   # Constant<:positive> | Constant<:negative>
```

C#の対応物はパラメータと戻り値のアノテーションを要求し、それでも3分岐のリテラルユニオン型ではなく`string`を返す:

```csharp
string Classify(int n) =>
    n == 0 ? "zero"
  : n > 0  ? "positive"
  :          "negative";
```

本当にシグネチャが必要なとき（パブリック境界で、あるいはパラメータのシェイプ（shape）を*強制*するために）は、`.rb`ではなく`sig/<file>.rbs`に入る。

## ナローイング — `instanceof`、`is`、パターン`switch`

両言語ともフローセンシティブ（flow-sensitive）なナローイング（narrowing）とパターンバインディング（`instanceof String s`、`is string s`）を持つ。Rigorには直接の対応物がある:

| Java | C# | Rigor |
| --- | --- | --- |
| `if (x != null)` | `if (x is not null)` | `if x`（`false` / `nil`を除去）または`unless x.nil?` |
| `x instanceof String` | `x is string` | `x.is_a?(String)` |
| `x instanceof String s` | `x is string s` | `case x; in String => s` |
| `switch (x) { case Foo f -> … }` | `switch (x) { case Foo f => … }` | `case x; in Foo => f` |
| `(Foo) x`（キャスト） | `(Foo)x`（キャスト） | ソース内キャストなし — `is_a?`ガード、または`rigor-sorbet`経由の`T.cast` |
| `Objects.requireNonNull(x)` | `x!`（null-forgiving） | ソース内アサーションなし — `unless x.nil?`、または`rigor-sorbet`経由の`T.must` |
| `boolean`述語メソッド | `bool`述語メソッド | `%a{rigor:v1:predicate-if-true x is Foo}` |

捨てるべき反射は**キャスト**（`(Foo) x`や`x!`）だ。Rigorでは、チェックされるガードを足す（`unless x.nil?; x.upcase; end`）、`.rbs`を絞る、あるいは`rigor-sorbet`を使う（[第10章](../10-sorbet/)）。

## レコード ↔ `Data.define`

Javaの`record`やC#の位置指定`record`は、Rubyの`Data.define`（イミュータブルで、値等価で、メンバー形状の集約体）にほぼ正確にマッピングされる:

```csharp
// modern C#
record Point(int X, int Y);
var p = new Point(1, 2);
var q = p with { X = 9 };  // non-destructive update
```

```ruby
Point = Data.define(:x, :y)
p = Point.new(1, 2)
assert_type("1", p.x)   # member value is folded, not just Integer
q = p.with(x: 9)                  # Data#with ↔ C#'s `with` expression
```

どちらの言語よりも踏み込んでいる点が2つある:

- **メンバー値がfoldされる**。`Point.new(1, 2).x`は単なる`Integer`ではなく`1`だ。JavaとC#は構築時にリテラルを消去するが、Rigorは（folding予算の範囲内で）それを保持する。
- **`with`がファーストクラス**。Rubyの`Data#with`はC#の`with`式の直接対応物であり、Rigorはオーバーライドされたメンバーをfold込んで結果に型を付ける。

Rubyのミュータブルな`Struct`も、fold安全な場合はメンバー読み取りをfoldし、エイリアシングや直線的でないミューテーションを超えるとwideningする（[第6章](../06-classes/)）。

## ヌル許容性

ここがJavaとC#が重要なほど分かれる唯一の軸だ:

- **C#**（ヌル許容参照型）: `string?`はフローセンシティブに追跡される*型修飾子*だ。これはほぼ正確にRigorの`T?`（`T | nil`）である:

```ruby
def length(s)            # s : String?  (RBS-declared)
  return 0 if s.nil?
  s.length               # s : String — nil stripped by .nil?
end
```

- **Java**: ヌル許容型は存在せず、`Optional<T>`（`.map` / `.orElse`を通すコンテナ）や強制されない`@Nullable`に手を伸ばす。Javaの`Optional<T>`を返すコードを移植するとき、慣用的なRubyは素の`T?`戻り値と呼び出し側での`nil?`ガードを使う。

C#と異なり、Rigorのヌル許容性は**常にオン**であり、**決して強制しない**: 有効化すべきヌル許容コンテキストも、`!`演算子もなく、`possible-nil`はRigorがある呼び出しに`nil`が到達すると証明できるときにのみ発火する。

## ジェネリクスと分散

RBSのジェネリクスはJavaやC#より保守的であり、クラスレベルとメソッドレベルのバウンド付き型パラメータをサポートし、積極的な呼び出しサイトのターゲット型付けは行わない:

| Java | C# | Rigor（RBS経由） |
| --- | --- | --- |
| `<T> T id(T x)` | `T Id<T>(T x)` | `def id: [T] (T) -> T` |
| `List<? extends Animal>`（使用サイト） | `IEnumerable<out Animal>`（宣言サイト） | 共変`[out T]`パラメータ |
| `Consumer<? super Cat>`（使用サイト） | `IComparer<in Cat>`（宣言サイト） | 反変`[in T]`パラメータ |
| `<T extends Comparable<T>>` | `where T : IComparable<T>` | `[T < Comparable[T]]`バウンド |

RBSはC#のように宣言サイトの分散を使うがサーフェス（surface）はより狭く、RigorはJavaでワイルドカードを使うような場面では構造的ファセットとリファインメント（refinement、篩型とも）に頼る。

## シールド型と網羅性

Javaの`sealed interface … permits`やC#のシールド階層は、網羅的でない`switch`をコンパイルエラーにする。Rigorは部分型のクローズドな集合をユニオン型としてモデル化し、**双対**側からアプローチする: `flow.unreachable-clause`は、`case`/`when`や`case`/`in`の節が証明可能に死んでいるとき（その対象が先行する節によってすでに`Bot`にナローイングされているとき）に発火する:

```ruby
case shape
in Circle    then shape.radius
in Rectangle then shape.width * shape.height
in Circle    then "…"   # flow.unreachable-clause — Circle already covered
end
```

網羅的でない`case`はRigorではエラーではない — 省略されたバリアントはここでは到達不能かもしれず、Rigorは動いているコードをそれで脅かさない。腕の欠落に対する安全性が欲しければ、末尾に`else raise`を足す。

## JavaとC#が異なる箇所 — そして何を手放すか

- **分散**: C#はRBS（`[in T]` / `[out T]`）と同様の宣言サイト（`in` / `out`）、Javaは使用サイト（`? extends` / `? super`）。RBSのジェネリクスサーフェスはどちらよりも狭く、多くのワイルドカードのユースケースで構造的ファセットに頼る。
- **`dynamic`**: C#には本物の`dynamic`型（`Dynamic[top]`の直接対応物）がある。Javaの`Object` + リフレクションには「チェッカーを黙らせる」意味論がない。
- **値型と検査例外**: C#の`struct` / `record struct`の値意味論とJavaの`throws`句にはRigorの対応物がない。
- **手放すもの**: 強制される`switch`の網羅性、コンパイラが強制するヌル許容性の警告、そして数十年にわたるJetBrains / Visual StudioのIDEの深み（`rigor lsp`はより若い）。
- **得るもの**: リテラル型と純粋メソッドの定数folding（`"foo".upcase` → `Constant<"FOO">`）、値オブジェクトのラッパーなしのファーストクラスのリファインメントキャリア（`non-empty-string`、`positive-int`、`Integer[1..9]`、`numeric-string`）、`implements`なしの構造的`interface`ファセット、そしてアノテーション税なし。

## マイグレーションvignette

`switch`式を持つC#のシールドされた`Shape`階層を移植する:

```csharp
abstract record Shape;
record Circle(double Radius)         : Shape;
record Rectangle(double W, double H) : Shape;

double Area(Shape s) => s switch {
    Circle c    => Math.PI * c.Radius * c.Radius,
    Rectangle r => r.W * r.H,
    _           => throw new ArgumentException(),
};
```

```ruby
# lib/shape.rb
Circle    = Data.define(:radius)
Rectangle = Data.define(:w, :h)

def area(s)
  case s
  in Circle    then Math::PI * s.radius * s.radius
  in Rectangle then s.w * s.h
  end
end
```

`Data.define`が`record`を置き換え（メンバー読み取りのfold付き）、`case`/`in`が各バリアントをナローイングし、末尾の`else raise`をオプトインしない限り`_ => throw`の腕は消える。

## 次のステップ

- [第3章: ナローイング](../03-narrowing/) — `instanceof` / `is`のナローイングに対応するフロールール。
- [第6章: クラス](../06-classes/) — `Data.define`、`Struct`、および値folding。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — `predicate-if-true`と境界ディレクティブ。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
