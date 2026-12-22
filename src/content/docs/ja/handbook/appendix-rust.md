---
title: "付録: Rustから来た場合"
description: "rigortype/rigor docs/handbook/appendix-rust.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-rust.md"
sourcePath: "docs/handbook/appendix-rust.md"
sourceSha: "e2cac7bd45561deeb50ca9d261b843ed6a91f6905460a06be87f8f007bba662b"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "Rustから来た場合"
---

「型」のメンタルモデルがRustで形作られているなら、この付録はRigorの語彙を既知の概念にマッピングする。RustとRigorは1本の軸の両端に位置する: Rustは事前コンパイル型で健全であり、安全だと証明できないものは一切コンパイルを拒む。Rigorはすでに動いているRubyを解析し、*誤り*だと証明できないものについては沈黙を守る。借用チェッカーも所有権も「コンパイルが通らない」もなく — Rigorはすでに動いているプログラムに対する助言者だ。

## 5秒ピッチ

| 問い | Rust | Rigor |
| --- | --- | --- |
| チェッカーはいつ動くか？ | コンパイル時。通過するまで何も動かない | 事後的に、すでに動いているコードに対して |
| 健全性のスタンス | 健全 — 型エラーはハードストップ | 偽陽性なし — エラーを証明できない限り沈黙 |
| アノテーションはどこに書くか？ | ソース内。ローカルは推論、シグネチャは明示 | `.rbs`ファイル内。ボディ全体は推論 |
| 「分からない」型 | （なし — Rustにエスケープハッチはない） | `Dynamic[top]` — 境界で沈黙 |
| Null | 存在しない（代わりに`Option<T>`） | `nil`は存在する。Rustが`Option`をナローイングするのと同様に除去される |
| 型の同一性 | 名前的（nominal）、トレイトコヒーレンスを伴う | 名前的 + 構造的ファセット |

「コンパイラは常に正しく、私はそれに従う」が反射になっているなら、再訓練すべきなのはRigorがゲートではなく助言者であるという点だ。

## 型語彙マッピング

| Rust | Rigor | 備考 |
| --- | --- | --- |
| `i8` / `i32` / `i64` / `u32` / `usize` | `Integer` | 任意精度。型に幅や符号の有無はない。 |
| `f32` / `f64` | `Float` | `Numeric`が共通のスーパータイプ。 |
| `bool` | `bool`（`Constant<true> \| Constant<false>`） | 構造的には2つの定数のユニオン型（union type）。 |
| `char` / `&str` / `String` | `String` | Rubyの文字列型は1つ。借用の区別はない。 |
| `()`（unit） | `nil` / `void` | 呼び出し側が結果を無視すべきとき`void`。値としては`nil`。 |
| `!`（never） | `Bot` | 空の型 — 到達不能な分岐、`raise`のみのボディ。 |
| `Option<T>` | `T?`（`T \| nil`） | [OptionとResult](#optionとresult)を参照。 |
| `Result<T, E>` | （Rubyはraiseする） | [OptionとResult](#optionとresult)を参照。 |
| `Vec<T>` / `&[T]` | `Array[T]` | |
| `HashMap<K, V>` | `Hash[K, V]` | |
| `HashSet<T>` | `Set[T]` | |
| `(i32, String)`（タプル） | `Tuple[Integer, String]` | 同じ位置ごとのモデル。 |
| `struct Point { x: i32, y: i32 }` | `Point = Data.define(:x, :y)` | [構造体 ↔ `Data.define`](#構造体--datadefine)を参照。 |
| `enum E { A, B(i32) }`（直和型） | バリアントのユニオン | [直和型と網羅性](#直和型と網羅性)を参照。 |
| `trait T { … }` | RBSの`interface`（構造的） | Rustでは名前的、Rigorでは構造的 — 下記参照。 |
| `<T: Trait>` / `where T: Trait` | RBSの`[T < Bound]` | |
| `dyn Trait` | 構造的インターフェース型 | メソッドセットに対する動的ディスパッチ。 |
| `Box<dyn Any>` | `Dynamic[top]` | 動的境界でチェッカーを黙らせる。 |
| （リテラル型なし） | `Constant<42>` / `Constant<"hi">` | 通常の値と純粋な呼び出しから推論される。 |

## OptionとResult

Rustの有名な2つのenumはRubyではきれいに分かれる:

**`Option<T>` ↔ `T?`**。 `Option<T>`は`T | nil`にマッピングされ、ナローイング（narrowing）は`match` / `if let`を映し出す:

```rust
fn length(s: Option<String>) -> usize {
    match s {
        Some(v) => v.len(),
        None => 0,
    }
}
```

```ruby
def length(s)            # s : String?  (RBS-declared)
  return 0 if s.nil?
  s.length               # s : String — nil stripped by the guard
end
```

`.unwrap()`の反射を捨てること: Rigorにはチェッカーに嘘をつくソース内アサーションがない。`nil?`ガード（アサートではなくチェックされる）か、`rigor-sorbet`経由の`T.must`を使う（[第10章](../10-sorbet/)）。

**`Result<T, E>` ↔ 例外**。 Rubyはタグ付きの値を返すのではなく*raise*することで失敗を伝える。`Result<T, E>`を返すRust関数は、`T`を返しエラー時にraiseするRubyメソッドになる。Rigorは例外型を追跡せず、`?`演算子も持たない。値返却のエラーが欲しければ`[:ok, value]` / `[:error, reason]`を返して`case`/`in`でマッチ*できる* — Rigorは`Tuple`のユニオンを精密に型付けするが、慣用的なRubyではraiseが使われる。

## ナローイング — `match` / `if let`

| Rust | Rigor |
| --- | --- |
| `match x { … }` | `case x; in …` |
| `if let Some(v) = x` | `if x`（`nil`を除去）、または`case x; in val` |
| `if let Pat = x { … }` | `case x; in Pat => v` |
| `x as i64` | `x.to_i` / `Integer(x)` — キャストではなく実際の変換 |
| `x.unwrap()` | `nil?`ガード、または`rigor-sorbet`経由の`T.must` |
| `matches!(x, Pat)` | `case x; in Pat then true; else false; end`、または`is_a?` |
| `Pat if cond =>` | `in Pat if cond` |

## 直和型と網羅性

データを持つバリアントを伴うRustの`enum`は、バリアントごとに1つの`Data.define`とユニオンになり、`case`/`in`でディスパッチされる。決定的な違いは*方向*だ: Rustはすべてのバリアントがカバーされることを**要求**し、網羅的でない`match`を拒否する。Rigorはその双対を行う — `flow.unreachable-clause`は決して実行しえない節（対象が先行する節によってすでに`Bot`にナローイングされているもの）を報告し、バリアントを省略してもエラーにはならない:

```ruby
case shape
in Circle    then shape.radius
in Rectangle then shape.width * shape.height
in Circle    then "…"   # flow.unreachable-clause — Circle already covered
end
```

省略された分岐は意図的かもしれないため（そのバリアントはこの地点に到達できない）、Rigorは沈黙する。`_ => unreachable!()`の対応物が欲しければ、末尾に`else raise`を足す。

## 構造体 ↔ `Data.define`

Rustの`struct`はRubyの`Data.define` — イミュータブル、値等価、メンバー形状 — にマッピングされる:

```rust
struct Point { x: i32, y: i32 }
let p = Point { x: 1, y: 2 };
let q = Point { x: 9, ..p };       // functional update
```

```ruby
Point = Data.define(:x, :y)
p = Point.new(1, 2)
assert_type("1", p.x)    # member value is folded, not just Integer
q = p.with(x: 9)                   # Data#with ↔ Rust's ..p update
```

Rustを超える点が2つある: **メンバー値がfoldされる**こと（`p.x`は単なる`Integer`ではなく`1`）と、**`Data#with`**がオーバーライドされたメンバーを結果にfoldし込むことだ。Rubyのミュータブルな`Struct`もfold安全な場合はメンバー読み取りをfoldする（[第6章](../06-classes/)）。

## トレイト ↔ RBSインターフェース

Rustのトレイトは**コヒーレンスを伴う名前的**だ: 孤児ルールに支配される明示的な`impl Trait for Type`があるときのみ型はそのトレイトを持つ。RigorのRBSの`interface`は**構造的**だ: 正しいメソッドを持つあらゆるオブジェクトが`impl`宣言なしでそれを満たす:

```ruby
interface _Drawable
  def draw: () -> String
end
```

Rigorは宣言されたインターフェースが一切なくても、無名オブジェクトのシェイプ（shape）とケイパビリティ（capability）ロールを推論する（[構造的型付けの付録](../appendix-protocols-and-structural-typing/)を参照）。

## ジェネリクス

RBSのジェネリクスはRustのものより保守的であり、クラスレベルおよびメソッドレベルのバウンド付き型パラメータをサポートし、トレイトバウンドのディスパッチ解決、関連型、HRTB、const genericsは持たない:

| Rust | Rigor（RBS経由） |
| --- | --- |
| `fn id<T>(x: T) -> T` | `def id: [T] (T) -> T` |
| `Vec<T>` / `HashMap<K, V>` | `Array[T]` / `Hash[K, V]` |
| `fn f<T: Ord>(x: T)` | `def f: [T < Comparable[T]] (T) -> void` |
| `impl Trait`戻り値 | 構造的インターフェースの戻り値型（return type） |

## 深刻度と抑制

| Rust | Rigor |
| --- | --- |
| `#![deny(warnings)]` / lintレベル | `severity_profile: lenient` / `balanced` / `strict` |
| `#[allow(lint_name)]` | `# rigor:disable <rule>` |
| `#![allow(…)]`（クレートレベル） | `# rigor:disable-file all` |
| `cargo check`（ゲート） | `rigor check lib`（助言者） |

## 何が異なるか — そして何を手放すか

- **所有権と借用**: Rubyはガベージコレクションされ自由にエイリアスを作るため、ライフタイム、ムーブ、`&mut`の排他性にRigorの対応物はない。
- **nullなしの保証と`Result`**: `nil`は依然として存在する（ただしナローイングで除去される）し、Rubyは`Result`を`?`で伝播する代わりにraiseする。
- **強制された網羅性とトレイトコヒーレンス**: Rigorは欠けた`case`節ではなく死んだ`case`節をフラグし、RBSジェネリクスは関連型、高階トレイトバウンド、const genericsを省く。
- **得るもの**: リテラル型と純粋メソッドの定数folding（`"foo".upcase` → `Constant<"FOO">`）、newtypeラッパーなしのリファインメント（refinement、篩型とも）キャリア（`non-empty-string`、`positive-int`、`Integer[1..9]`）、`impl`なしの構造的ファセット、そしてアノテーション税なし。

## マイグレーションvignette

`match`を持つRustの`enum`と`Option`を返すルックアップを移植する:

```rust
enum Shape { Circle { radius: f64 }, Rectangle { w: f64, h: f64 } }

fn area(s: &Shape) -> f64 {
    match s {
        Shape::Circle { radius } => PI * radius * radius,
        Shape::Rectangle { w, h } => w * h,
    }
}

fn first_circle(shapes: &[Shape]) -> Option<&Shape> {
    shapes.iter().find(|s| matches!(s, Shape::Circle { .. }))
}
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

def first_circle(shapes)
  shapes.find { |s| s.is_a?(Circle) }   # returns Circle? (Circle | nil)
end
```

`Data.define`が`enum`バリアントを置き換え、`case`/`in`が各腕をナローイングし、`Array#find`は自然に`Circle?`を返す。

## 次のステップ

- [第3章: ナローイング](../03-narrowing/) — `match` / `if let`に対応するフロールール。
- [第6章: クラス](../06-classes/) — `Data.define`と値folding。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — `predicate-if-true`と境界ディレクティブ。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
