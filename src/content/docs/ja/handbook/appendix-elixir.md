---
title: "付録: Elixirから来た場合"
description: "rigortype/rigor docs/handbook/appendix-elixir.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-elixir.md"
sourcePath: "docs/handbook/appendix-elixir.md"
sourceSha: "b9c285cc01acef8553e7142e6ae1e2c7d5d4c3a9dde3d8665eeb242cccba7684"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "Elixirから来た場合"
---

「型」についてのメンタルモデルがElixir（Dialyzerのサクセスタイピング、`@spec`/`@type`、そして言語に取り込まれつつある集合論的な<ruby>漸進的型<rp>（</rp><rt>gradual types</rt><rp>）</rp></ruby>）で形作られたなら、この付録はRigorの語彙をそこにマッピングする。このシリーズのあらゆるページのなかで、その*哲学*がRigorに最も近いのがElixirだ。両者とも型を漸進的（gradual）に追加する動的言語であり、どちらも狼少年になることを拒む。Rigorの節到達可能性ルール（`flow.unreachable-clause`）は、ありえない`case`節を検出するElixirの取り組みから直接着想を得ている。

## 5秒ピッチ

| 問い | Elixir | Rigor |
| --- | --- | --- |
| 起源 | 動的。型を漸進的に追加 | 動的。型を漸進的に追加 |
| 健全性のスタンス | サクセスタイピング（証明可能な失敗だけを指摘） | 偽陽性なし（エラーを証明できない限り沈黙） |
| アノテーションはどこにあるか？ | ソース内の`@spec`/`@type` | `.rb`の隣の`.rbs`ファイル |
| 「分からない」型 | `dynamic()`/`term()` | `Dynamic[top]`/`Top` |
| ナローイングエンジン | パターンマッチング + ガード | パターンマッチング + ガード + 述語メソッド |
| 型の代数 | 集合論的（ユニオン / インターセクション / 否定） | ユニオン + 型演算子（`~T`、`T - U`） |

## 型語彙マッピング

| Elixir | Rigor | 備考 |
| --- | --- | --- |
| `integer()` | `Integer` | 両者とも任意精度。 |
| `float()` | `Float` | `Numeric`が共通のスーパータイプ。 |
| `boolean()`（`true \| false`） | `bool`（`Constant<true> \| Constant<false>`） | どちらのシステムでも2つの定数のユニオン型（union type）。 |
| `:foo`（アトム） | `Constant<:foo>`（Symbol） | どちらのシステムでもシングルトン型。 |
| `nil` | `nil`（`Constant<nil>`） | どちらもfalsy。 |
| `binary()`/`String.t()` | `String` | |
| `term()`/`any()` | `Top`/`Dynamic[top]` | `Top`は「なんでも」用。`Dynamic[top]`は漸進的ハッチ用。 |
| `none()` | `Bot` | 空の型。住人がいない。 |
| `[t]`（リスト） | `Array[T]` | |
| `{a, b}`（タプル） | `Tuple[A, B]` | 同じ位置ごとのモデル。 |
| `%{optional(k) => v}`（マップ） | `Hash[K, V]` | |
| `%{a: t}`（既知のキーを持つマップ） | `HashShape{a: T}` | 既知のキーを持つクローズドなシェイプ（shape）。 |
| `%User{}`（構造体） | `User = Data.define(...)` | 名前付きでメンバー形状の値。 |
| `[key: t]`（キーワードリスト） | `Hash[Symbol, T]`または`Array[Tuple]` | Rubyのキーワード的なデータは`Hash`。 |
| `t \| u`（集合論的ユニオン） | `T \| U` | 同じ表示。同じ発想。 |
| `dynamic()` | `Dynamic[top]` | 「ここでは黙る」漸進的キャリア（carrier）。 |
| `(integer() -> binary())` | `^(Integer) -> String` | RBSのproc構文。 |

## パターンマッチング＆ガード ↔ ナローイング

RubyはElixirに近い形でパターンマッチングを借用しており（ピン演算子`^`も含めて）、Rigorのナローイング（narrowing）エンジンはそれを軸に作られている:

| Elixir | Rigor |
| --- | --- |
| `case x do {:ok, v} -> … end` | `case x; in [:ok, v] then …` |
| 関数ヘッド`def f(%Circle{} = c)` | `case x; in Circle => c`（Rubyに複数節ヘッドはない） |
| ガード`when is_integer(x)` | `if x.is_a?(Integer)`、または`in Integer` |
| ガード`when x > 0` | `n > 0`は`positive-int`にナローイングする |
| パターン内の`^pinned` | `case`/`in`内の`^pinned`ピン |
| `with {:ok, a} <- step1(), … do` | 連鎖した`case`/`in`、または早期returnを伴うガード節 |

Elixirは複数の関数ヘッドにまたがってディスパッチするが、Rubyではそれらの節を1つのメソッド本体内の1つの`case`/`in`に畳み込む。Rigorの`flow.unreachable-clause`は、先行する腕によって対象がすでに`Bot`にナローイングされた`in`節を指摘する。

## 集合論的型と漸進的な`dynamic()`

両システムとも集合論的な値のユニオンモデル（`T | U`、`Intersection[T, U]`、`~T`、`T - U`）と、チェッカーが推測する代わりに一歩引く漸進的な`dynamic()`/`Dynamic[top]`境界を共有している。Elixirがさらに先を行く点は、インターセクションや否定を普通の`@type`式として*記述*できることだ。Rigorは`~T`と`T - U`を内部およびディレクティブで使い、`.rbs`をよりシンプルに保っている。

## タグ付きタプルとアトム ↔ シンボル

Elixirの`{:ok, value}`/`{:error, reason}`パターンはそのままRubyの配列と`case`/`in`に翻訳でき（ただしRubyはエラーパスで例外をraiseすることも多い）、RubyのシンボルはElixirのアトムと同様に`Constant<:ok>`シングルトン型に畳み込まれる:

```elixir
case Integer.parse(s) do
  {n, ""} -> {:ok, n}
  _       -> {:error, :invalid}
end
```

```ruby
def parse(s)
  n = Integer(s, exception: false)
  n ? [:ok, n] : [:error, :invalid]
end

status = :ok
assert_type(":ok", status)

# a discriminated union over atoms/symbols:
def describe(s)         # s : Constant<:ok> | Constant<:error>
  case s
  in :ok    then "fine"
  in :error then "broken"
  end
end
```

## プロトコル＆ビヘイビア

- **ビヘイビア**（`@callback`/`@behaviour`）と**プロトコル**（`defprotocol`/`defimpl`）はどちらもElixir側で明示的な宣言を必要とする。
- **RigorのRBS`interface`**は**構造的**であり、正しいメソッドに応答するオブジェクトであれば`@behaviour`や`defimpl`の宣言なしにそれを満たす（[構造的型付けの付録](../appendix-protocols-and-structural-typing/)）。

## リファインメント、深刻度、抑制

`when x > 0`のようなElixirのガードは節を制約するが、Rigorは同じガード（`unless n <= 0`、`unless s.empty?`、`x in 1..9`）を、先へ流れていく名前付きのリファインメントキャリア（`positive-int`、`non-empty-string`、`Integer[1..9]`）に変える。

| Elixir | Rigor |
| --- | --- |
| Dialyzerの警告選択 | `severity_profile: lenient` / `balanced` / `strict` |
| `@dialyzer {:nowarn_function, …}` | `# rigor:disable <rule>` |
| モジュールレベルのDialyzerスキップ | `# rigor:disable-file all` |
| `mix dialyzer`（助言的） | `rigor check lib`（助言的） |

## 何が異なるか — そしてマイグレーションvignette

- **Elixirにあるもの**: 記述可能な`@type`のインターセクションと否定、複数節の関数ヘッド、遍在する`=`パターンマッチング、BEAMプロセスの型、デフォルトでのイミュータビリティ。
- **Rigorにあるもの**: 純粋メソッドの定数folding（`"foo".upcase` → `Constant<"FOO">`）、名前付きのリファインメントキャリア（`non-empty-string`、`positive-int`、`Integer[1..9]`）、推論された構造的シェイプ、そしてアノテーション税なし。

複数節の関数ヘッドとタグ付きタプルのパーサを移植する:

```elixir
defmodule Shape do
  def area(%{kind: :circle, radius: r}),    do: :math.pi() * r * r
  def area(%{kind: :rectangle, w: w, h: h}), do: w * h
end
```

```ruby
# lib/shape.rb
def area(shape)
  case shape
  in {kind: :circle, radius:}   then Math::PI * radius * radius
  in {kind: :rectangle, w:, h:} then w * h
  end
end

def parse_radius(s)
  r = Float(s, exception: false)
  r ? [:ok, r] : [:error, :invalid]
end
```

複数の関数ヘッドはハッシュキー束縛（`in {radius:}`）を伴う`case`/`in`に畳み込まれ、アトムキーは`Constant<:circle>`シンボルになり、`flow.unreachable-clause`は重複した腕を指摘する。

## 次のステップ

- [第3章: ナローイング](../03-narrowing/) — ガードやパターンマッチングに対応するフロールール。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — カスタムガードのための`predicate-if-true`。
- [プロトコルと構造的型付け](../appendix-protocols-and-structural-typing/) — ビヘイビアおよびプロトコルvs RBSインターフェース。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)。
