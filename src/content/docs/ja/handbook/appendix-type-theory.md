---
title: "付録: 型理論との接続"
description: "rigortype/rigor docs/handbook/appendix-type-theory.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-type-theory.md"
sourcePath: "docs/handbook/appendix-type-theory.md"
sourceSha: "c5eff46b27d06a5f794731a6ede0a83a0678be764da4ff5ef1edc23c11be8d0c"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "型理論との接続"
---

Rigorの語彙と、教科書や別の型チェッカーで見たことがあるかもしれない形式的な型理論の概念とをつなぐ短い橋渡しである。ハンドブック本編は意識的に理論を抑えめにしているため、この付録で背景にあるアイデアに名前を付け、Rigorのサーフェス（surface）へ対応づけられるようにする。

このページは記述的であり、規範的ではない。ここでの形式的な言い回しが[型仕様](../../type-specification/)と矛盾する場合、仕様が拘束力を持つ。

## 5秒ピッチ

| 問い | 型理論の用語 | Rigorのサーフェス |
| --- | --- | --- |
| 型の宇宙は何で順序付けられているか？ | サブタイピング（subtyping、`<:`）、束を成す半順序 | `Top` / `Bot`、`\|`（join）、`&`（meet）を持つキャリア（carrier）群 |
| マッチするかしないか分からない型はどうか？ | <ruby>漸進的一貫性<rp>（</rp><rt>gradual consistency</rt><rp>）</rp></ruby>（`~`） | `Dynamic[T]`キャリアと3値の確実性`yes / no / maybe` |
| ユーザー型はどう識別されるか？ | 名前的vs構造的 | **名前的優先のハイブリッド** — クラスは名前で、加えて構造的ファセット（`interface`、`HashShape`、ケイパビリティ（capability）ロール） |
| ジェネリクスはどう表現されるか？ | パラメトリック多相（System Fスタイル、述語的） | RBSジェネリクス`class Array[Elem]`、メソッドジェネリクス`def map: [U] () { (Elem) -> U } -> Array[U]` |
| 「xは空でない文字列」はどう表現されるか？ | リファインメント（refinement、篩型とも） / 述語サブタイピング | 第一級のリファインメントキャリア（`non-empty-string`、`Integer[min..max]`、…） |
| `if x.is_a?(String)`は`x`の型をどう変えるか？ | occurrence typing / フローセンシティブ（flow-sensitive）なナローイング（narrowing） | 3値の確実性を持つエッジ対応ナローイング |
| 副作用はどうか？ | エフェクトシステム（effect system） | ナローイングのためのエンジン内部モデル（ミューテーション、例外、エスケープ）と、ユーザーから見える[エフェクトラベル](../../type-specification/effect-labels/)（`%a{pure}`、`rigor effects`） |
| 健全性か完全性か？ | どちらか1つ（あるいは両方なし） | **どちらも完全には目指さない** — Rigorは偽陽性なしを最適化し、ロバストネス原則バイアスを持つ |
| 一部の機能がいたるところでアノテーションを強制するのはなぜか？ | 推論の決定可能性 | **3値の`maybe`** — 推論が決定できないとき、Rigorは推測したりアノテーションを要求したりせず沈黙する |

Rigorの設計はこのカタログから自由に借用しつつ、Rubyの作者が書くと選ばなかったアノテーションを強制するようなものはすべて避けている。

## 型束

Rigorの型はサブタイピング（`<:`）のもとで有界束を成す: `Top`は普遍的なスーパータイプ、`Bot`は空の部分型（subtype、到達不能な分岐や常にraiseするメソッド）、`T | U`（join）は最小上界、`T & U`（meet）は最大下界である。集合論的には`T <: U`は集合の包含として読める（`T | U`は和集合、`T & U`は積集合、`T - U`は差集合であり、これによりoccurrence typingは`else`分岐で「`String`以外のすべて」を`Top - String`として表現できる）。Rigorは完全な意味的サブタイピングの決定手続きを走らせるわけではない — `maybe`の腕が決定不能なケースを吸収し、名前的優先のモデルが同じメソッドを持つ別々のクラスを区別し続ける。

```ruby
# Top — every value inhabits it
x = something_we_know_nothing_about
assert_type("Dynamic[top]", x)  # Top widened with the Dynamic marker

# Bot — no value inhabits it; raised-only methods return Bot
def boom!
  raise "no"
end
assert_type("Dynamic[top]", method(:boom!).call)  # Method indirection; direct boom! call returns Bot

# Join — Union of two non-overlapping types
n = rand < 0.5 ? 1 : "a"
assert_type("\"a\" | 1", n)

# Meet — Intersection (rarely needed at the surface level)
# Mostly arises during refinement combinations
```

## サブタイピングと漸進的一貫性

静的型理論は**サブタイピング（`<:`）**を使う: `Integer <: Numeric`はすべての`Integer`が`Numeric`であることを意味する。<ruby>漸進的型付け<rp>（</rp><rt>gradual typing</rt><rp>）</rp></ruby>は**一貫性（`~`）**を加える: `Dynamic[T] ~ U`は「ランタイムの値が`U`を満たすか静的には分からないが、満たすことは許されている」ことを意味する。一貫性は反射的かつ対称的だが、推移的ではない。

Rigorは両方の関係を**3値の確実性**を通じて公開する:

| 確実性 | 意味 | 使用箇所 |
| --- | --- | --- |
| `yes` | `T <: U`が証明可能に成り立つ | 呼び出しは安全。診断なし。 |
| `no` | `T <: U`が証明可能に失敗する | 診断が発火する。 |
| `maybe` | どちらとも証明できない | 診断なし — Rigorは沈黙する（ロバストネス原則）。 |

```ruby
def add_one(n) = n + 1
add_one(42)                  # certainty: yes
add_one("a")                 # certainty: no — call.argument-type-mismatch fires
add_one(JSON.parse(input))   # certainty: maybe — silent
```

## 名前的型付けvs構造的型付け

Javaは名前的（nominal）であり（同じメンバーを持つ`class Foo`と`class Bar`は別物）、TypeScriptは構造的（同じシェイプ（shape）は交換可能）である。Rigorは**構造的ファセットを持つ名前的優先**だ: クラスはデフォルトで名前的型（nominal type、公称型とも）であり、一方でRBSの`interface _Foo`、`HashShape`、`Tuple`、そしてRigorが推論する**ケイパビリティロール**（`_ReadableStream`、`_RewindableStream`など）が、Rubyコードがダックタイピング（duck typing）に頼る場所で構造的マッチングを提供する。

```ruby
# Nominal — User and Admin are distinct
class User; end
class Admin; end
u = User.new
def takes_user(u) end
takes_user(Admin.new)  # call.argument-type-mismatch

# Structural via HashShape — literals get per-key types
person = {name: "Alice", age: 30}
assert_type("{ name: \"Alice\", age: 30 }", person)

# Structural via interface
def shout(thing)
  thing.upcase
end
# Rigor infers the parameter as "anything with #upcase: () -> String"
```

## 多相性

Cardelli/Wegnerの多相性の分類はRigorに次のように対応する:

| 多相性ファミリー | Rigorのサーフェス | 備考 |
| --- | --- | --- |
| **パラメトリック**（述語的） | RBSジェネリクス`class Foo[T]`、メソッドジェネリクス`def m: [U] (U) -> U` | ユーザーサーフェスに高階ランクや高階種の量化はない。 |
| **部分型** | 束上の`<:` | メソッド呼び出しは推論されたレシーバー型でディスパッチされる。 |
| **アドホック**（オーバーロード） | RBSメソッドオーバーロード（`def m: (Integer) -> Integer \| (String) -> String`） | 解決は呼び出しサイトごとに最も具体的な腕を選ぶ。 |
| **コアージョン** | Rubyのコアージョンモデル（`Integer#coerce`など） | ランタイム意味論から推論され、ユーザーに見える演算子ではない。 |
| **行多相** | ユーザーサーフェスには公開されない | `HashShape`は行変数なしにオープンvsクローズドのキーを内部で追跡する。 |

## F有界多相とself型

`Object#tap`や`Object#dup`のようなメソッドは、祖先の`Object`ではなく「実際のレシーバーのクラスのインスタンス」を返す必要がある。型理論ではこれが**F有界多相**（`T <: Comparable[T]`）または**self型（self type）**である。RigorはRBSの`self`キーワード（`def dup: () -> self`）を尊重し、呼び出しサイトでレシーバーの型を代入する — そのため`[1, 2, 3].dup`は`Object`に広げるのではなく`Array[Integer]`を返し（かつタプルシェイプを保持し）ている。RBSは`[T < Comparable[T]]`のようなF有界制約もパースし、Rigorは可能なときは局所的に解決し、それ以外は保守的に`Dynamic[top]`にフォールバックする。

## オブジェクトシェイプ（`HashShape`と`Tuple`）

シェイプキャリアがなければ、`{user: u, count: 3}`は`Hash[Symbol, User | Integer]`に、`[1, "a"]`は`Array[Integer | String]`に広がり、キーごと・インデックスごとの型が消えてしまう。Rigorはリテラルから`HashShape{...}`と`Tuple[...]`を自動的に推論する。Hackの`shape(...)`やPsalm/PHPStanの`array{...}`と同様、`HashShape`はユーザーサーフェスに行多相変数（`ρ`）を公開せずにオープンvsクローズドのキー集合を内部で追跡する — これにより推論された型を読みやすくファイル単位の推論を高速に保ちつつ、ドメインオブジェクトをモデル化する主な方法として名前的な`class`宣言を残している。

## 分散

Rigorはジェネリックパラメータに対するRBSの分散（variance）アノテーションを尊重する:

- **共変（covariant、`out T`）** — `Sub <: Sup`のとき`Foo[Sub] <: Foo[Sup]`（プロデューサー / 戻り値位置）。
- **反変（contravariant、`in T`）** — `Sub <: Sup`のとき`Foo[Sup] <: Foo[Sub]`（コンシューマー / パラメータ位置）。
- **不変（invariant、デフォルト）** — どちらでもない。ミュータブルなコンテナ（`Array`、`Hash`、`Set`）に使われる。読み取りは共変だが書き込み（`push`、`[]=`）は反変であるためだ。

## リファインメント型と述語サブタイピング

**リファインメント型**は基底型を述語で制約する（例: Liquid Typesの`{x: Int | x > 0}`）。任意の論理式に対してSMTソルバを走らせる代わりに、Rigorは厳選された決定可能なリファインメントキャリアのカタログを公開し、制御フロー解析が述語を証明したときに自動的にそこへナローイングする:

| リファインメント | 述語（非形式的） | 基底型 |
| --- | --- | --- |
| `non-empty-string` | `s.size >= 1` | `String` |
| `numeric-string` | `s =~ /\A[+-]?\d+(\.\d+)?\z/` | `String` |
| `literal-string` | リテラルから構築されたことが証明可能 | `String` |
| `Integer[min..max]` | `min <= n <= max` | `Integer` |
| `non-zero-int` | `n != 0` | `Integer` |
| `positive-int` | `n > 0` | `Integer` |
| `non-empty-array[T]` | `arr.size >= 1` | `Array[T]` |
| `non-empty-hash[K, V]` | `h.size >= 1` | `Hash[K, V]` |

これらはサブタイピングと合成される（`positive-int <: non-zero-int <: Integer <: Numeric`）ため、`return 0 if s.empty?`とガードすると続く行ではアノテーションゼロで`s`が`non-empty-string`にナローイングされる。

## occurrence typingとパターンマッチング

**occurrence typing**（Tobin-Hochstadt & Felleisen, 2008。TypeScriptでは*ナローイング*と呼ばれる）は制御フローのエッジに沿って変数の型を洗練する。Rigorは`is_a?`、`kind_of?`、`instance_of?`、`respond_to?`、`nil?`、`==`、`===`、`empty?`、比較演算、`case/in`パターン、およびカスタムの`RBS::Extended` `predicate-if-true` / `predicate-if-false`ディレクティブでナローイングし、ミューテーション呼び出しの後にはナローイングされたファクト（fact）を落とす（*ファクトの安定性*）。

MLやRustと異なり、Rigorは今日`case/in`の完全な網羅性を強制**しない**（`flow.unreachable-clause`で死んだ腕を指摘する以外に）。Rubyにはオープンなクラス階層、カスタム`===`、および偽陽性を引き起こす慣用的な`nil`フォールスルーがあるためだ。今日網羅性チェックが欲しければ、`else`分岐で`Bot`型のヘルパーを呼ぶ:

```ruby
# RBS: def unreachable: (bot) -> bot
def unreachable(x) = raise("unreachable: #{x.inspect}")

case shape
in :circle then ...
in :square then ...
else unreachable(shape)  # fires call.argument-type-mismatch if any case remains
end
```

## 漸進的型付けと漸進的保証

漸進的型付け（Siek & Taha, 2006）は動的型と一貫性関係（`~`）を組み合わせて静的コードと動的コードを共存させる。Rigorは動的キャリアを`Dynamic[T]`としてパラメータ化し、不確実性マーカーと並んで最良推測`T`を保持しつつ、純粋に静的に動作する — ランタイム契約（contract）を挿入せず、Findler–Felleisen流のランタイム*blame*追跡も実装しない（`rigor-sorbet`が`T.let` / `T.cast` / `T.must`を読むとき、それらを静的ヒントとして扱い、ランタイム強制は`sorbet-runtime`に任せる）。

Rigorの偽陽性なしのスタンスは**<ruby>漸進的保証<rp>（</rp><rt>gradual guarantee</rt><rp>）</rp></ruby>**（Siek et al., 2015）を満たす: 動いているコードにRBSアノテーションを追加しても以前通っていた呼び出しサイトは壊れず、アノテーションを削除しても新しいエラーは導入されない — 新しいアノテーションが観測された振る舞いと矛盾する場合は、診断がアノテーション自体に対して発火する。

## エフェクトシステム

エフェクトシステムは式が何を*返す*かと並んで何を*行う*かを追跡する。Rigorはユーザーから見える[エフェクトラベル](../../type-specification/effect-labels/)（`%a{pure}`、`rigor effects`）と並んで、ナローイングを駆動するエンジン内部のエフェクトモデルを持っている:

| エンジン内部エフェクト | 追跡対象 | ユーザーに見える結果 |
| --- | --- | --- |
| ミューテーション | `arr << x`、`h[k] = v`、ivar書き込み | ミューテーションを伴う読み取りの後にナローイングされた型はファクトの安定性を失う。 |
| 例外 / 非局所脱出 | `raise`、`throw`、`return`、`break` | その分岐はjoinに何も寄与しない。常にraiseするメソッドは`Bot`を返す。 |
| クロージャエスケープ | レキシカルスコープの外に保存またはyieldされるブロック | ブロック内のナローイングは外側のスコープへ輸出されない。 |

## 健全性、完全性、決定可能性

静的型システムは、すべてのランタイム型エラーを捕捉する（「偽陰性なし」）とき**健全（sound）**であり、エラーのないすべてのプログラムを受け入れる（「偽陽性なし」）とき**完全（complete）**である。Riceの定理により両方を完全に得ることはできない。主流の静的言語は健全だが不完全を選ぶが、Rigorはその反対を選ぶ — エラーを**証明**できるときにのみ診断を発火させ、不確かなものには沈黙（`maybe`）を保つ。

この選択はRigorの推論アーキテクチャも形作っている。古典的な**Hindley–Milner（HM）**は大域的単一化によって健全性、決定可能性、および*主要型*を達成するが、それはサブタイピング、インターセクション型（intersection type、交叉型とも）、ランク3以上の多相、多相再帰を排除することによってのみ成り立つ。Rigorの型言語はすでにサブタイピング（`<:`）、インターセクション（`&`）、リファインメントを含んでいるため、大域的HM単一化は不可能である。代わりにRigorは、非形式的に**双方向型検査**（Pierce & Turner, 2000; Dunfield & Krishnaswami, 2013）のように振る舞う**局所的なAST走査**パスを使う: 式の型をボトムアップに*合成*し、RBSおよびプラグイン境界で*検査*する。サブタイピング+インターセクションや動的な値によって制約が局所的に決定不能になるときはいつでも、走査器は推測したりアノテーションを要求したりする代わりに`maybe`を返す。

## 到達範囲、精度、式問題

理論的な決定可能性の外側に2つのRubyの現実がある: **到達範囲**（`define_method`、`attr_accessor`、Railsの`has_many`のようなメタプログラミングはASTに`def`ノードとして現れないメソッドを作る）と**精度**（異種リテラルに対する素朴なjoinは使い物にならないほど広いユニオン型（union type）に潰れてしまう）である。Rigorはプラグイン基盤と`RBS::Extended`ディレクティブを通じて両方に対処する — これらが一体となってツールレベルの**式問題（expression problem）**（Wadler, 1998）を解く: プラグインはRigorのエンジンを変更することなく、既存の名前的クラスに関する新しい型ファクト*と*既存の型に対する新しい解析の両方を追加できる。

## 小さな接点のまとめ

- **型消去vs具象化**: Rubyは実行時に型を具象化する（`obj.class`、`is_a?`、`respond_to?`）ため、`Dynamic[T]`上のoccurrence typingは安全に具象クラスへナローイングして戻せる。
- **単一ディスパッチvs多重ディスパッチ**: Rubyはレシーバーのみでディスパッチするが、RBSのメソッドオーバーロードは呼び出しサイトごとに最も具体的な腕を選ぶことで静的多重ディスパッチをシミュレートする。
- **幽霊型とブランド型**: 名前的サブクラス（`class ValidatedEmail < String`）と組み込みリファインメントが、追加のランタイムコストなしにブランド型の不変条件をカバーする。
- **開世界仮説vs閉世界仮説**: 具象型が付いたレシーバーは閉世界（未知のメソッドは`call.undefined-method`を発火させる）であり、`Dynamic[T]`や明示的に開かれたレシーバー（`ActiveRecord::Relation`など）は開世界である。
- **等再帰型vs同型再帰型**: RBSの型エイリアスは名前的に再帰的（`type tree = [Symbol, tree?]`）であり、構造的展開ではなく名前で比較される。

## Rigorがモデル化しないもの

完全を期すため、Rigorは意図的に以下の機能をユーザーサーフェスに公開**しない**:

- **完全な高階種多相（`F[_]`推論）**: 一般のHKT推論は決定不能である。Rigorは代わりに明示的で脱関数化された軽量HKTレイヤーを提供する（[第12章](../12-lightweight-hkt/)参照）。
- **高階ランク多相（Rank-3以上）**: 推論が呼び出しごとの型ラムダを強制しないよう、すべてのRBSジェネリクスは述語的である。
- **多相再帰**: ジェネリックメソッドのボディは異なる型引数で自分自身を再インスタンス化できない。
- **完全な依存型**: 項レベルの`n`を持つ`Vec[n, T]`はない。`Integer[min..max]`リファインメントが一般的な範囲のケースをカバーする。
- **ユーザー量化可能な行多相**: `HashShape`は行変数`ρ`を公開せずにオープン/クローズドのキーを内部で追跡する。
- **存在型の`pack` / `unpack`**: 構造的なRBSの`interface`が「既知のメソッドを持つ隠蔽型」の一般的なケースをカバーする。
- **GADT、線形/アフィン型、セッション型、機械化された健全性証明**: 現在の設計のスコープ外である。

## 短い読書案内

- Pierce, B.C. *Types and Programming Languages.* MIT Press, 2002.（束、サブタイピング、分散、および型システムのコア語彙。）
- Cardelli, L. & Wegner, P. "On Understanding Types, Data Abstraction, and Polymorphism." *ACM Computing Surveys*, 1985.（多相性の分類。）
- Canning, Cook, Hill, Olthoff & Mitchell. "F-Bounded Polymorphism for Object-Oriented Programming." *FPCA*, 1989.（`self`型の型理論的ルーツ。）
- Wadler, P. "The Expression Problem." 1998.（データと操作の両軸に沿った拡張性 — Rigorのプラグインモデルの動機。）
- Siek, J.G. & Taha, W. "Gradual Typing for Functional Languages." *Scheme Workshop*, 2006; and Siek, Vitousek, Cimini & Boyland, "Refined Criteria for Gradual Typing." *SNAPL*, 2015.（漸進的一貫性`~`と漸進的保証。）
- Tobin-Hochstadt, S. & Felleisen, M. "The Design and Implementation of Typed Scheme." *POPL*, 2008.（occurrence typingの起源。）
- Frisch, A., Castagna, G. & Benzaken, V. "Semantic Subtyping." *JACM*, 2008.（ユニオン型、インターセクション型、否定型の集合論的基礎。）
- Pierce, B.C. & Turner, D.N. "Local Type Inference." *ACM TOPLAS*, 2000; and Dunfield, J. & Krishnaswami, N. "Complete and Easy Bidirectional Typechecking for Higher-Rank Polymorphism." *ICFP*, 2013.（双方向合成/検査。）
- Rondon, P., Kawaguchi, M. & Jhala, R. "Liquid Types." *PLDI*, 2008.（より強力なSMT支援形式でのリファインメント型。）
- Milner, R. "A Theory of Type Polymorphism in Programming." *JCSS*, 1978; and Damas, L. & Milner, R. "Principal Type-Schemes for Functional Programs." *POPL*, 1982.（Hindley–Milner — Rigorがサブタイピングと表現力のために意識的にトレードオフしたもの。）

## 次のステップ

- [第2章: 日常的に出会う型](../02-everyday-types/) — サーフェスレベルでのキャリア群。
- [第3章: ナローイング](../03-narrowing/) — 実践におけるoccurrence typing。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — カスタム述語とディレクティブ。
- [第8章: エラーの読み方](../08-understanding-errors/)と[マニュアル: 診断](../../manual/04-diagnostics/) — 診断サーフェス。
- 兄弟比較: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy / Pyright](../appendix-mypy/)、[Steep](../appendix-steep/)。
