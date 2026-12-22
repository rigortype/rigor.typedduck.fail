---
title: "ナローイング"
description: "rigortype/rigor docs/handbook/03-narrowing.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/03-narrowing.md"
sourcePath: "docs/handbook/03-narrowing.md"
sourceSha: "ed810c2e01dc16a18d7349866245782afc53ea9f725cc7234b409f253bfd050b"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1003
---

キャリア（carrier）はあるプログラム地点における値を記述します。**ナローイング**（narrowing）は、制御フローが述語を通過するときにキャリアがどう変化するかを記述します。この章では、Rigorが現在認識しているナローイングのあらゆる形式を解説します。

メンタルモデル: 各述語は2つのスコープを生成します。真値のエッジと偽値のエッジです。各エッジの内側では、変数のキャリアが述語が証明したものに鋭利化されます。述語が認識されなければ、両エッジはエントリースコープをそのまま共有します。

## 真偽性ナローイング

最も単純な形式です。`if x`は「xが真値」と「xが`false`または`nil`」を分離します:

```ruby
def shout(name)
  if name
    # name: String（真値エッジで `false | nil` が除去される）
    name.upcase
  else
    # name: Constant<false> | Constant<nil>
    "(no name)"
  end
end
```

これこそ、ありふれた`if value`イディオムが解析時に有用になる理由です: `if`本体の内側で、Rigorは`value`が非nilであることを知ります。

## `nil?`とその逆

```ruby
def length(s)
  return 0 if s.nil?
  # s: Nominal[String] (String?のnil成分が消えた)
  s.length
end
```

`s.nil?`は真値エッジを`Constant<nil>`にナローイングし、偽値エッジを「それ以外すべて」（通常は`nil`が除去された元の型）にナローイングします。

## `is_a?`、`kind_of?`、`instance_of?`

これら3つはすべてクラス階層に基づいてナローイングします:

```ruby
def kind(x)
  if x.is_a?(Integer)
    # x: Integer
    x + 1
  elsif x.is_a?(String)
    # x: String
    x.length
  end
end
```

サブクラスの関係が考慮されます: `is_a?(Numeric)`は`Integer`と`Float`を受け入れ、それに応じてナローイングします。`instance_of?`はより厳密で（完全に一致するクラスのみ）、Rigorもそれに応じてナローイングします。

偽値エッジでは一致したクラスが除外されます:

```ruby
x = some_call_that_returns_integer_or_string
unless x.is_a?(Integer)
  # x: String（Integerが除外される）
  x.upcase
end
```

ガードは変数の推論された型や宣言された型がなり得ないと述べるクラスを指定することもできます。そのようなブランチ内では変数は`bot`として読み取られるため、その変数に対する呼び出しは静かなままです: たとえば`$stdout`は`IO`と型付けされていますが、テストではしばしば`StringIO`（`IO`のサブクラスではない）で置き換えられます。`$stdout`、`STDOUT`、またはその他のグローバル変数や定数に対するガードも同様にナローイングします:

```ruby
require "stringio"

def captured_output
  out = STDOUT
  if out.is_a?(StringIO)
    assert_type("bot", out)
    out.string
  end
end
```

ブランチの残りの部分は通常通りチェックされ、その`bot`変数は後続のコードには決して到達しません。`case`はそのようなブランチを結果型から脱落させます（後述）。

## リテラル値との等値比較

Rigorは信頼できるリテラル値に対して`==`と`!=`をナローイングします:

```ruby
state = some_call_returning_a_symbol
if state == :ready
  # state: Constant<:ready>
  send_request
elsif state == :pending
  # state: Constant<:pending>
  retry_in(5)
end
```

これは`state`自体が定数のユニオン（union、合併型とも）（`Constant<:ready> | Constant<:pending> | Constant<:failed>`）のときに最も有用です。各ブランチが1つのメンバーを剥がし、Rigorは最後の`else`が残りの定数のいずれかであると証明できます。「任意のSymbol」ではありません。

## `case` / `when`

`case x; when …`は、各`when`ブランチを一致したメンバーにナローイングし、ブランチごとの結果をユニオンします:

```ruby
case n
when 0      then :zero        # Constant<0>
when 1..9   then :small       # Integer[1..9]
when 10     then :ten         # Constant<10>
else             :large       # それ以外すべて
end
```

入力が有限リテラルユニオンのとき、すべてのメンバーが一致するとRigorは`else`ブランチが到達不能であることを証明します。

逆に、先行する節がすでに対象をカバーしているとき、または`when <Class>`節がリテラル対象の型と素であるとき、その節は死んでおり、Rigorは既定プロファイルのもと`:info`で[`flow.unreachable-clause`](../08-understanding-errors/)を出力します。

素な`when <Class>`の報告は、対象の型がどこから来たかに依存します:

- **リテラル対象**（`1`、`"s"`、`:a`、配列/ハッシュリテラル、クラスオブジェクト、`nil` / `true` / `false`）: 素な`when`節は報告されます。
- **推論またはシグネチャ型付けされた対象**: `when`は実行時にその値がそのクラスを保持し得る証拠として扱われるため沈黙を保ちます;ブランチは依然として`bot`として読み取られ、`case`の結果から脱落します。

```ruby
require "stringio"

io = STDOUT
assert_type(":io", (case io when StringIO then :string_io else :io end))

count = 3
assert_type(":number", (case count when String then :text else :number end))

case io
when StringIO then puts io.string # 報告されない
end

case count
when String then puts count # flow.unreachable-clause
end
```

どちらの`case`式も不可能な`when`ブランチを値から脱落させます。その後の2つの`case`文のうち、2番目のみが`flow.unreachable-clause`を報告します（注: `assert_type`行のようにメソッド引数として直接渡された`case`式は到達不能節のチェック対象外です）。

`case x; in pattern`（パターンマッチング）も、クラスチェック、リテラル等値、配列/ハッシュ構造パターンに対して同じようにナローイングします。素なクラスの`in`パターン（`in String`、`in MyClass => x`）も同じ到達可能性チェックを共有します。

## `respond_to?`

リテラルシンボルを伴う真の`respond_to?(:name)`は、レシーバーから`nil`（`nil`自体が`name`に応答しない限り）と、Rigorが`name`を欠いていると把握しているクラスのメンバーを取り除きます。

どのメンバーも応答し得ない場合、ブランチの振る舞いはレシーバーの型の出自に依存します:

- **推論またはシグネチャ型付け**: `Dynamic[top]`へナローイングされるため、ガードされた呼び出しはエラーになりません。
- **リテラル、配列/ハッシュリテラル、`nil` / `true` / `false`**: `bot`へナローイングされる（リテラルがメソッドを獲得することはない）ため、ブランチはチェックされません。
- **クラスオブジェクト**: シグネチャを持たないgemからメソッドを獲得する可能性がある（ActiveSupport配下の`Time.respond_to?(:zone)`など）ため、そのブランチもチェックされません。

```ruby
require "stringio"

value = [1, "one"].sample
assert_type('"one"', value) if value.respond_to?(:upcase)

io = STDOUT
assert_type("Dynamic[top]", io) if io.respond_to?(:string)

count = 3
assert_type("bot", count) if count.respond_to?(:upcase)
```

## 論理演算

```ruby
def safe_size(s)
  if s && !s.empty?
    # s: non-empty-string
    s.size
  end
end
```

`&&`は左から右へのナローイングを連鎖します（右オペランドは左の真値エッジを見ます）。`||`は偽値エッジを連鎖し、`!`は2つのエッジを入れ替えます。

これは他のすべてと組み合わせられます:

```ruby
if x.is_a?(Integer) && x > 0
  # x: positive-int
end
```

ここで`is_a?`が`x`を`Integer`にナローイングし、比較がさらに`Integer[1..]`にナローイングしました。

## 整数比較

`<`、`<=`、`>`、`>=`、`Comparable#between?`、および`Integer#zero?` / `#positive?` / `#negative?` / `#nonzero?`はすべて整数範囲をナローイングします:

```ruby
def safe_index(arr, n)
  return :empty if arr.empty?
  return :out_of_range if n < 0 || n >= arr.size
  # n: Integer[0..arr.size - 1]  (実際には: Integer[0..]
  # が `n >= arr.size` に対して締め付けられる)
  arr.fetch(n)
end
```

範囲比較はリテラルと組み合わせられます:

```ruby
n = some_input
if n.between?(1, 9)
  # n: Integer[1..9]
end
```

## Float比較

`Float`は**真値**エッジ上でのみナローイングします。`x > 0.0`は`NaN`に対して偽となるため、通過する値は範囲`Float[0.0..]`になりますが、失敗する値はそれ以外すべてに加えて`NaN`であり、これはどんな範囲でも表現できないため、elseブランチは`Float`のままになります:

```ruby
x = Float(input)
if x > 0.0
  # x: Float[0.0..]
else
  # x: Float
end
if x < 1.0
  # x: Float[...1.0]   (Rubyの排他的終端)
end
if x.between?(0.0, 1.0)
  # x: Float[0.0..1.0]
end
```

`x.nan?`はその**偽値**エッジを`non-nan-float`へとナローイングし、`x.finite?`はその**真値**エッジを`finite-float`へとナローイングします。範囲はRubyの`Range#cover?`が受け入れるものと同じであるため、`Float[0.0..]`には`Float::INFINITY`が含まれ、`Float::NAN`は決して含まれません。

いくつかの呼び出しは単独で有界なFloatを生成します: `rand(0.0...1.0)`および`Random.rand(1.0..2.0)`はそれらが指定する範囲となり、`non-negative-int`の`Math.sqrt(n)`は`Float[0.0..]`となり、有界な`x`に対する`x.clamp(0.0, 1.0)`または`x.clamp(0.0..1.0)`はブラケットとなります。有界なFloatは自身が`NaN`ではないことを知っているため、`u.nan?`は`false`へ、`u.round`は整数範囲へとフォールドします。

## リファインメントに対する述語メソッド

Rigorは、真値・偽値エッジがレシーバーをナローイングするいくつかの`bool`戻り値の述語メソッドを認識します:

| メソッド | レシーバーをナローイングする先 |
| --- | --- |
| `String#empty?` | `Constant<"">`（真値） / `non-empty-string`（偽値） |
| `Array#empty?` | `Constant<[]>`（真値） / `non-empty-array[T]`（偽値） |
| `Hash#empty?` | `Constant<{}>`（真値） / `non-empty-hash[K,V]`（偽値） |
| `Integer#zero?` | `Constant<0>`（真値） / `non-zero-int`（偽値） |
| `Integer#positive?` | `positive-int`（真値） / `non-positive-int`（偽値） |
| `Integer#negative?` | `negative-int`（真値） / `non-negative-int`（偽値） |

```ruby
def first_word(s)
  return "" if s.empty?
  # s: non-empty-string
  s.split.first    # 常にStringを返し、決してnilにならない
end
```

## ハッシュキー存在ナローイング

`h.key?(:foo)`（または`has_key?`）でガードし、`h`が`:foo`を*オプショナル*なキーとして持つ`HashShape`であるとき、真値エッジはそのキーを*必須*に昇格するため、読み出しに`nil`が含まれなくなります:

```ruby
def port_of(config)
  # config: HashShape{ host: String, ?port: Integer }  (port optional)
  if config.key?(:port)
    # config[:port]: Integer  — the optional key is now required
    config[:port] + 1
  else
    80
  end
end
```

これは具体的な`HashShape`キャリア（`Dynamic[T]`ハッシュではない）のみをナローイングし、真値エッジのみが対象です。

## 配列の非空ナローイング

素の`arr.empty?` / `arr.any?` / `arr.none?`ガード（ブロックなし、引数なし）は、要素が少なくとも1つあることを証明するエッジで`Array[T]`を`non-empty-array[T]`にリファインします:

```ruby
def first_or_default(arr)
  # arr: Array[String]
  if arr.any?
    # arr: non-empty-array[String]
    arr.size      # positive-int — proven at least 1
    arr.first     # String — never nil
  else
    "(empty)"
  end
end
```

`empty?`は*偽値*エッジをナローイングし、`any?`と`none?`はそれに応じてナローイングします。これは具体的な`Array`キャリアにのみ適用され、`Dynamic[T]`や文字列・範囲の`empty?` / `any?`には適用されません。

## 名前付きキャプチャ正規表現ナローイング

名前付きキャプチャを持つ正規表現が`if` / `unless`の述語位置でマッチすると、キャプチャされたローカル変数はマッチ後に`String | nil`にバインドされ、真値ブランチでは`String`にナローイングされます:

```ruby
def parse_date(s)
  if /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/ =~ s
    # year, month, day: String  (String | nilからナローイングされた)
    "#{year}/#{month}/#{day}"
  else
    "no match"
  end
end
```

## 否定と`unless`

どちらも否定されていない形式の機械的な鏡です: `unless x`は`if !x`であり、`x != y`は`!(x == y)`です。Rigorは2つのエッジを入れ替えます。

## ローカル変数の再バインドはナローイングを反転させる

ナローイングの事実は**スコープローカル**です。変数を再代入するとナローイングされた型はリセットされます:

```ruby
def example(s)
  return if s.nil?
  # s: String

  s = some_other_call    # sが再バインド（ナローイングが除去される）
  s.upcase               # s: 呼び出しの戻り値型によっては再びString?になる
end
```

再バインドは追跡されますが、メソッド呼び出しを通じた変異は追跡されません（Rigorは変異を追いません）。

## まだナローイングされないもの

ナローイングが認識されないとき、両エッジはエントリースコープをそのまま共有します:

- `respond_to?(:method_name)`は互換性のないユニオンメンバーを取り除きますが、ディスパッチに使える構造的なケイパビリティ（capability）ファクト（fact）は公開しません。
- `frozen?`などの変異ガードはミュータビリティをナローイング事実として追跡しません。
- カスタム`===`（`case_eq`） ── `Class`、`Module`、`Range`、`Regexp`のみが認識されます。
- `self`ターゲットディレクティブ内のメソッドチェーンレシーバー（`get_user.admin?`） ── ナローイングするスコープバインディングがありません（ローカル変数、インスタンス変数、明示的`self`、暗黙的selfのレシーバーはサポートされています）。

## ナローイングトレースを読む

特定の地点でRigorが何をナローイングしたかを確認するには:

```ruby
def foo(x)
  if x.is_a?(Integer)
    dump_type(x)     # この行にinfo診断を出力する
  end
end
```

`dump_type(...)`はランタイムではno-opであり、推論された型を名前付きの`dump.type` info診断として出力します。より厳密な兄弟である`assert_type("expected-string", value)`は、推論された型が文字列に一致しないときに診断を出力します。

## 次に読むもの

第4章は構造的キャリア（`Tuple`と`HashShape`）を扱います。これらは`Array`と`Hash`の要素ごとのナローイングによく似ています。
