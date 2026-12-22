---
title: "付録: Goから来た場合"
description: "rigortype/rigor docs/handbook/appendix-go.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-go.md"
sourcePath: "docs/handbook/appendix-go.md"
sourceSha: "0fa0fb5bd78463742dc3b2f38aa6024a005f6c9720c53735b4a82b6d30fd48c3"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "Goから来た場合"
---

「型」についてのメンタルモデルがGoで形作られたなら、この付録はRigorの語彙をあなたがすでに知っている概念にマッピングする。Goの*暗黙的に満たされる*インターフェースは、まさにRigorの構造的型付け（structural typing）の動き方そのものだ。Rigorで最も誤解される機能（「このクラスがインターフェースを実装すると、どこで宣言するのか？」）は、Goプログラマーが反射的にすでに理解しているものである。

Goは小さく、コンパイルされ、意図的に切り詰められている。直和型（sum type）なし、継承なし、値としてのエラー、いたるところにゼロ値。RigorはGoが省いたもの（ユニオン型（union type）、リファインメント（refinement、篩型とも）、リテラル型、nilナローイング（narrowing））を加え、コンパイルゲートそのものを落とす。

## 5秒ピッチ

| 問い | Go | Rigor |
| --- | --- | --- |
| インターフェースのメンバーシップ | 暗黙的: メソッドを持てばインターフェースを満たす | 暗黙的: 同じ構造的ルール |
| チェッカーはいつ走るか？ | コンパイル時。通過するまで何も走らない | 事後的に、すでに走っているコードに対して |
| 「分からない」型 | `interface{}` / `any` | `Dynamic[top]` — 直接の対応物 |
| アノテーションはどこに置くか？ | ソース内。`:=`がローカルを推論する | `.rbs`ファイル内。ボディ全体が推論される |
| 直和型 | なし（Goにはユニオン型がない） | ファーストクラスの`T \| U`ユニオン型 |
| エラー | 値として返す（`(T, error)`） | raiseする。シグネチャでは追跡しない |

## 型語彙マッピング

| Go | Rigor | 備考 |
| --- | --- | --- |
| `int` / `int64` / `uint` | `Integer` | Rubyの整数は任意精度。幅も符号もない。 |
| `float64` / `float32` | `Float` | `Numeric`が共通のスーパータイプ。 |
| `bool` | `bool`（`Constant<true> \| Constant<false>`） | 構造的には2つの定数のユニオン型。 |
| `string` | `String` | |
| `byte` / `rune` | `Integer` | Rubyには独立したbyte/rune型がない。 |
| `nil` | `nil`（`Constant<nil>`） | `nil`は1つだけ。Goのtyped-nilの機微はRubyに対応物がない。 |
| `interface{}` / `any` | `Dynamic[top]` | 「ここは黙っていて」キャリア（carrier）— 直接の一致。 |
| `error` | （型なし — Rubyはraiseする） | [値としてのエラーvs raise](#値としてのエラー-vs-raise)を参照。 |
| `[]T`（スライス） | `Array[T]` | |
| `[N]T`（配列） | `Tuple[…]`または`Array[T]` | 固定長リテラルは`Tuple`。それ以外は`Array[T]`。 |
| `map[K]V` | `Hash[K, V]` | |
| `struct{ X int; Y int }` | `Point = Data.define(:x, :y)` | [構造体 ↔ `Data.define`](#構造体--datadefine)を参照。 |
| `interface{ Draw() string }` | RBSの`interface`（構造的） | 直接の対応物 — 下記参照。 |
| `*T`（ポインタ、nil可能） | `T?`（`T \| nil`） | nil可能ポインタは`T?`のようにナローイングされる。 |
| `iota`定数グループ | `Constant<…>`ユニオン型 | Goのenumイディオム。Rigorは定数またはシンボルのユニオン型を使う。 |
| `[T any]`（ジェネリクス） | RBSの`[T]`型パラメータ | |
| （直和型なし） | `T \| U` | Goにはユニオン型がまったくない。Rigorの追加。 |
| （リテラル型なし） | `Constant<42>` / `Constant<"hi">` | 通常の値と純粋な呼び出しから推論される。 |

## 構造的インターフェース — すでに知っている部分

Goでは、型は*そのメソッドを持つ*ことでインターフェースを満たす。`implements`キーワードも、意図の宣言もない:

```go
type Drawable interface { Draw() string }

type Button struct{ /* … */ }
func (b Button) Draw() string { return "[button]" }
// Button satisfies Drawable. You never said so.
```

RigorのRBSの`interface`はまったく同じように動く:

```ruby
interface _Drawable
  def draw: () -> String
end
```

`draw`に応答して`String`を返す任意のRubyオブジェクトは`_Drawable`を満たす。RigorはGoよりさらに一歩進み、インターフェースが宣言されていないときでさえ無名オブジェクトの*シェイプ*（shape）とケイパビリティ（capability）ロールを推論する（[構造的型付けの付録](../appendix-protocols-and-structural-typing/)）。

## ナローイング — type switch / アサーション

| Go | Rigor |
| --- | --- |
| `if x != nil` | `if x`（`nil`を除去）、または`unless x.nil?` |
| `v, ok := x.(string)`（comma-ok） | `if`内での`x.is_a?(String)`ナローイング |
| `switch v := x.(type) { case string: … }` | `case x; in String => v` |
| `x.(T)`（panicするアサーション） | `is_a?`ガード、または`rigor-sorbet`経由の`T.cast`（[第10章](../10-sorbet/)） |
| `bool`を返すユーザー関数 | `%a{rigor:v1:predicate-if-true x is Foo}`ディレクティブ |

Goのtype switchもRigorの`case`も網羅的ではないが、Rigorは*決して*マッチしえない節を`flow.unreachable-clause`で指摘する。

## 値としてのエラーvs raise

Goの`(T, error)`イディオムには直接のRigor対応物がない。Rubyは失敗を返却ではなく*raise*で通知するためだ:

```go
func parse(s string) (int, error) { return strconv.Atoi(s) }
```

```ruby
def parse(s)             # returns Integer, raises ArgumentError on bad input
  Integer(s)
end
```

Rigorは例外をシグネチャで追跡しない。Goの値返却スタイルを維持したいなら、`Tuple`（`[:ok, value]` / `[:error, reason]`）を返して`case`/`in`でマッチできる — Rigorは`Tuple`のユニオン型を精密に型付けするが、慣用的なRubyではraiseが使われる。

## nil、ゼロ値、不在

Goにはゼロ値（`0`、`""`、ポインタには`nil`）がある。Rubyにはゼロ値のルールがない: 未設定のインスタンス変数は`nil`を読み出すが、未設定の*ローカル*は`NameError`をraiseする。Goのnil可能な`*T`はRigorの`T?`にマッピングされ、`if p != nil`とまったく同じように`unless x.nil?`でナローイングされる。

## 構造体 ↔ `Data.define`

イミュータブルな値として使われるGoの`struct`は、Rubyの`Data.define`にマッピングされる — 値で等価、メンバーでシェイプされ、frozenだ:

```go
type Point struct{ X, Y int }
p := Point{X: 1, Y: 2}
```

```ruby
Point = Data.define(:x, :y)
p = Point.new(1, 2)
assert_type("1", p.x)   # member value is folded, not just Integer
q = p.with(x: 9)                  # immutable update — returns a new Point
```

Goと異なり、Rigorはメンバー値をfoldし（`p.x`は単なる`Integer`ではなく`1`）、`Data.define`は`Data#with`で更新されるfrozenな値を生成する。Goのミュータブルな構造体が必要なら、Rubyの`Struct`がfold安全な場合にメンバー読み取りをfoldし、エイリアシングを越えるとwideningする（[第6章](../06-classes/)）。

## Goにない直和型

Goには**ユニオン型がない**ため、マーカーインターフェースや`interface{}` + `default: panic`を強いられる。Rigorにはファーストクラスの`T | U`ユニオン型があり、バリアントの閉じた集合は`case`/`in`でディスパッチされる`Data.define`型のユニオン型になる:

```ruby
Circle    = Data.define(:radius)
Rectangle = Data.define(:w, :h)

def area(s)             # s : Circle | Rectangle
  case s
  in Circle    then Math::PI * s.radius * s.radius
  in Rectangle then s.w * s.h
  end
end
```

## リファインメントとジェネリクス

Goの`type Celsius float64`は名前的に別の型を作るが、Rigorはそれを`Float`に平坦化する。その代わり、RigorはGoがランタイムで強制しなければならない値レベルのリファインメントキャリア（`unless s.empty?`からの`non-empty-string`、`n > 0`からの`positive-int`、範囲チェックからの`Integer[1..9]`、`numeric-string`、`non-empty-array[T]`）を加える。

RBSのジェネリクスは一般的なコンテナやメソッドのケースでGo 1.18+と一致する（`func Id[T any](x T) T` ↔ `def id: [T] (T) -> T`、`[T constraints.Ordered]` ↔ `[T < Comparable[T]]`）。

## 深刻度と抑制

| Go | Rigor |
| --- | --- |
| `go vet` / リンターの深刻度 | `severity_profile: lenient` / `balanced` / `strict` |
| `//nolint:rule`（golangci-lint） | `# rigor:disable <rule>` |
| ファイルレベルのリント無効化 | `# rigor:disable-file all` |
| `go build`（ゲート） | `rigor check lib`（助言者） |

## 何が異なるか — そしてマイグレーションvignette

- **Goにあるもの**: コンパイルゲート、名前的定義型（`type Celsius float64`、Rigorでは`Float`に平坦化）、goroutine/チャネル型、ゼロ値。
- **Rigorにあるもの**: ファーストクラスのユニオン型、リテラル型と純粋メソッドの定数folding、ランタイムチェックなしでの値レベルのリファインメント（`non-empty-string`、`positive-int`、`Integer[1..9]`）、推論されたオブジェクトシェイプ、`:=`を超えるアノテーション税なし。

Goの`Shape`インターフェースと`strconv.ParseFloat`ラッパーを移植する:

```go
type Shape interface{ Area() float64 }

type Circle struct{ Radius float64 }
func (c Circle) Area() float64 { return math.Pi * c.Radius * c.Radius }

func parseRadius(s string) (float64, error) { return strconv.ParseFloat(s, 64) }
```

```ruby
# lib/shape.rb
Circle = Data.define(:radius) do
  def area = Math::PI * radius * radius
end

def parse_radius(s) = Float(s)   # returns Float, raises on bad input
```

`Shape`にRubyの宣言は不要で（`area`を持つ任意のオブジェクトが`_Shape`を満たす）、`Circle`はイミュータブルな`Data.define`になり、`(float64, error)`はraiseする`Float`の戻り値になる。

## 次のステップ

- [プロトコルと構造的型付け](../appendix-protocols-and-structural-typing/) — RBSインターフェースvs Goの暗黙的インターフェース。
- [第3章: ナローイング](../03-narrowing/) — type switchとアサーションに対応するフロールール。
- [第6章: クラス](../06-classes/) — `Data.define`、`Struct`、および値folding。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Elixir](../appendix-elixir/)。
