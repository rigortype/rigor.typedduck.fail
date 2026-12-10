---
title: "RBS::Extendedアノテーション"
description: "rigortype/rigor docs/manual/16-rbs-extended-annotations.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/16-rbs-extended-annotations.md"
sourcePath: "docs/manual/16-rbs-extended-annotations.md"
sourceSha: "beef53918ef861f1d05c5491cd67f18a5fab0ad9358b067da61ee9a09e86aaba"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-12-07T11:44:40+09:00"
translationStatus: "translated"
sidebar:
  order: 9016
---

素のRBSは、メソッドが`String`を返すと言えます。しかし、*空でない*文字列を返すとは言えませんし、述語が真分岐で引数をナローイングするとも、クラスが構造的インターフェースをチェック付きの契約として満たすことを意図しているとも言えません。Rigorはその追加情報を**`RBS::Extended`アノテーション（annotation）**（予約された`rigor:v1:`キー配下の通常のRBS `%a{...}`アノテーション）から読み取ります。そのため、RBSを離れることなく、また（アノテーションを保持または無視する）他のどのRBSツールも壊すことなく、シグネチャを先鋭化できます。

これらは`*.rbs`ファイルの中で、それらが精緻化するメソッドまたはクラスの宣言の上に書きます:

```ruby
%a{rigor:v1:return: non-empty-string}
def read_name: () -> String
```

素の`() -> String`は互換性のための契約のままです;アノテーションは、戻り値が空でない文字列だとRigorに伝えます。

これらはどれも、インラインRBSコメントとして**`.rb`ファイル内に**書くこともできます —— `%a{}`はRBS自身の注釈文法であり、アノテーションは生成されるシグネチャと同じ経路でRigorに届きます。Rigorは3つの表記を読み取りますが、最初のものは`rbs-inline` gemのリーダー（`reader: rbs-inline`;後述）でのみ読み取ります:

```rb
class Reader
  # 単独行: アノテーション、続いて専用タグ上の型。
  # @rbs %a{rigor:v1:return: non-empty-string}
  # @rbs return: String
  def read_name = "x"

  # 同一行、`@rbs`メソッド型。
  # @rbs %a{rigor:v1:return: non-empty-string} () -> String
  def title = "x"

  # 同一行、`#:`メソッド型。
  #: %a{rigor:v1:return: non-empty-string} () -> String
  def label = "x"
end
```

メソッド型の前に複数のアノテーションを置くこともできます（`#: %a{pure} %a{rigor:v1:return: non-empty-string} () -> String`）。他のインラインRBSリーダーは、これら3つすべてを受け付けるわけではありません:

| 表記 | RBS組み込みのインラインパーサ、`inline: true`のSteep | `rbs-inline` gem自身の`--output` |
| --- | --- | --- |
| 単独行 | 構文エラー（`expected a token pARROW`）、アノテーション喪失 | アノテーション保持 |
| 同一行 | アノテーションおよびメソッド型を保持 | アノテーション保持、メソッド型は**脱落** |

Rigorのデフォルトリーダーは組み込みパーサであるため、同一行表記を読み取り、単独行表記は[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#設定)通知とともに破棄します;`reader: rbs-inline`の下では、Rigorはすべての行の両方の半分を保持します。同一行表記を使用してください。測定結果は[ADR-111](../../adr/111-inline-refinement-carrier/)にあります。同一行アノテーションの後のメソッド型がパースできない場合、メソッドは型付けされないままとなり、Rigorはそれを[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#同一行アノテーション)として報告します。

Rigorはデフォルトで、`rbs` 4.1以降に組み込まれているパーサ、または古い`rbs`上で`rbs-inline` gemがインストールされている場合はそのgemを用いて、インラインアノテーションを取り込みます（[ADR-93](../../adr/93-default-rbs-inline-ingestion/)、[ADR-141](../../adr/141-builtin-inline-rbs-reader-default/)）。`# rigor:`コメントは引き続き抑制専用です。

### `@extrbs`コメント: RBSで表現できないものを1度だけ書く

`%a{}`形式では、型を2回書く必要があります: まずプレーンなRBS型、次にアノテーション内のリファインメントです。`# @extrbs`コメントはそれを1度だけ書きます（[ADR-112](../../adr/112-extrbs-comment-channel/)）:

```rb
class Reader
  # @extrbs return: non-empty-string
  def read_name = "x"

  # @extrbs limit: Integer[1..100]
  # @rbs return: Array[String]
  def first(limit) = []

  # @extrbs (non-empty-string id, ?Integer[1..10]) -> positive-int
  def lookup(id, depth = 1) = 1

  # @extrbs %a{pure}
  def size = 0
end
```

`@extrbs`行は`@rbs`行と同じ形式を取ります: `name: T`、`return: T`、メソッド型`(T) -> U`、および`%a{…}`です。その中の型には`%a{rigor:v1:…}`ペイロードのリファインメント語彙（`non-empty-string`、`Integer[1..10]`、`positive-int`、…）を使用できます。各行は、メンバー上の対応するアノテーションとまったく同じ意味を持ちます: `# @extrbs return: T`は`%a{rigor:v1:return: T}`であり、`# @extrbs name: T`は`%a{rigor:v1:param: name is T}`です。メソッド型は`def`自身のパラメータに対してスロットごとに読み取られます: 位置パラメータは位置で、キーワードパラメータは名前で対応します。

- **マジックコメント不要**。Rigorは`# rbs_inline: enabled`なしで`@extrbs`を読み取ります。`@extrbs`行のみがアノテーションであるファイルも読み取られます。他のツールには通常のコメントに見えます。
- **単独でも、`@rbs` / `#:`の隣でも**。そのメソッドに他に何もない場合、Rigorはプレーン型（`non-empty-string`なら`String`）を導出します。隣に`@rbs`または`#:`行がある場合、その行が引き続きバインドし、`@extrbs`型がそれを絞り込みます。[#1075](https://github.com/rigortype/rigor/issues/1075)の整合性チェックが着地するまでは、`@extrbs`リファインメントが使用されます。隣と素であることが証明されたリファインメントは引き続き`rbs.contradicting-signature`として報告されます。同じスロットの`@rbs` / `#:`行の隣にあるプレーンRBSの`@extrbs`型は読み取られません: 隣がバインドし、Rigorはその行を報告します。
- **配置**。`@extrbs`行はコメントブロックの最初に書き、`# @extrbs`とスペース1つで綴ります。`# @rbs`行の下でさらにインデントされた行（`#  @extrbs`）は、rbs-inlineによってそのアノテーションの継続として読み取られるため、Rigorはそれを読み取らず報告します。
- **プレーンRBSは`@rbs` / `#:`に属する**。SteepとSorbetはそれらを読み取り、`@extrbs`は読み取りません。プレーンRBSを保持する`@extrbs`（`# @extrbs order: :asc | :desc`）も動作し診断を引き起こしませんが、それを見るのはRigorだけです。
- **クラス名はメソッドが宣言されている場所で解決される**。`module Outer; class User`の内部では、`non-empty-array[Inner]`は、それが存在すれば`Outer::Inner`を意味します（`@rbs`行上の`Array[Inner]`と同様です）。どのクラスにも解決されない名前は`dynamic.rbs-extended.unresolved`として報告され、アノテーションは適用されません。

Rigorが読み取れない行は決して型にはなりません。[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#extrbs行)として`:info`で報告されます: 配置やスペースが誤っている行、メソッドのパラメータではない名前、スプラット・ブロック・オーバーロードを伴うメソッド型、同じスロットに対する2行目、`def`の上にない`@extrbs`行です。未知のリファインメントを名指す型はアノテーションとしてエンジンに届き、綴りを間違えた`%a{rigor:v1:…}`と同様にそこで`dynamic.rbs-extended.unresolved`として報告されます。プレーンRBS型は`@rbs`行が宣言するように宣言されるため、クラスがどこで宣言されていても、そのクラス名はメソッドが定義されている場所で解決されます。ファイルを読み取っている間にRigorが見ることのできない小文字のエイリアスまたは`_Interface`（たとえば`sig/`で宣言されたもの）のみが、代わりに型をアノテーションとしてエンジンへ送り、エンジンは依然としてメソッドが宣言されている場所でそのクラス名を読み取ります。`Array[non-empty-string]`のようなジェネリック形式はすでに読み取れます; `non-empty-string?`およびリファインメントを混在させたユニオン（union、合併型とも）はペイロード文法の拡張（[#1074](https://github.com/rigortype/rigor/issues/1074)）を待ちます。

このページは*運用上*のリファレンス（書けるディレクティブとその構文）です。規範的なルール（衝突の扱い、マージ、由来）については[`docs/type-specification/rbs-extended.md`](../../type-specification/rbs-extended/)を、型モデルのウォークスルーについては[ハンドブック第7章](../../handbook/07-rbs-and-extended/)を参照してください。

## メソッド単位のディレクティブ

各ディレクティブは、適用先の`def`のすぐ上に書く1つの`%a{rigor:v1:<directive> …}`アノテーションです。1つのメソッドに複数のディレクティブを積み重ねられます;それらは順序に依存せず合成されます。

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:return: T` | RBS宣言された戻り値型を、すべての呼び出しサイトで`T`に上書きする。 |
| `rigor:v1:param: name [is] T` | パラメータ`name`を`T`に絞り込む（オーバーロード選択／引数チェックの時点*と*、推論中のメソッド本体の内側の両方で）。`is`というつなぎ語は任意。 |
| `rigor:v1:predicate-if-true target is T` | 呼び出しが条件として使われるとき、**真**分岐で`target`を`T`に絞り込む。 |
| `rigor:v1:predicate-if-false target is T` | **偽**分岐で`target`を`T`に絞り込む。 |
| `rigor:v1:assert target is T` | メソッドが正常にリターンした後で`target`を絞り込む。 |
| `rigor:v1:assert-if-true target is T` | メソッドが真値を返したとき`target`を絞り込む。 |
| `rigor:v1:assert-if-false target is T` | メソッドが`false`または`nil`を返したとき`target`を絞り込む。 |

`target`は、メソッド自身のシグネチャにあるRBSの*パラメータ名*、またはリテラルの`self`です。引数を参照するには、RBSメソッド型がそれに名前を付けていなければなりません（`(untyped)`ではなく`(untyped value)`）。

### 述語: ガードを通したナローイング

述語は、ある変数をテストするメソッドの分岐をまたいでその変数をナローイングするよう、Rigorに教えます。TypeScriptの型ガードやPythonの`TypeGuard` / `TypeIs`に相当します。真分岐のファクトだけで`TypeGuard`スタイルのナローイングには十分です;両方の分岐を与えると`TypeIs`スタイルのナローイングになります。

```ruby
%a{rigor:v1:predicate-if-true value is String}
%a{rigor:v1:predicate-if-false value is ~String}
def string?: (untyped value) -> bool

%a{rigor:v1:predicate-if-true self is LoggedInUser}
def logged_in?: () -> bool
```

`if string?(x)`の後、Rigorは`then`分岐で`x`を`String`として型付けします;`else`分岐では、`~String`という否定のファクトが、その型から`String`を取り除きます。

### アサーション: 呼び出し後のナローイング

アサーションは、PHPStanが`assert`スタイルのヘルパーをモデル化するのと同じように、呼び出しがリターンした*後で*変数をナローイングします。ファクトが成り立たない限り例外を投げるメソッドには`assert`を、戻り値がそのファクトを運ぶメソッドには`assert-if-true` / `assert-if-false`を使います。

```ruby
%a{rigor:v1:assert value is String}
def assert_string!: (untyped value) -> void

%a{rigor:v1:assert-if-true value is String}
def valid_string?: (untyped value) -> bool
```

`assert_string!(x)`がリターンした後、`x`は残りのスコープで`String`になります。

## ペイロード型の文法

`return:`、`param:`、`assert*`、`predicate-if-*`の右辺は、次のいずれかを受け付けます:

- **RBSクラス名**: `String`、`::Foo::Bar`;または
- **リファインメントペイロード**: インポート組み込みカタログ（[`imported-built-in-types.md`](../../type-specification/imported-built-in-types/)）からのケバブケース名。たとえば`non-empty-string`や`positive-int`。

リファインメントペイロードは、パラメータ化された形`non-empty-array[Integer]`、`non-empty-hash[Symbol, Integer]`、およびRubyのRangeリテラルで記述される有界数値の形`Integer[1..10]`と`Float[0.0...1.0]`（`1...10`、`1..`、`..10`; PHPStanスタイルの`int<1, 10>`も依然としてパースされますが非推奨であり、記述すべき表記とともに`dynamic.rbs-extended.deprecated-form`を報告します）、加えてFloat名`non-nan-float`と`finite-float`をサポートします。型引数の位置は、Symbol / Stringのリテラルトークンとそれらのユニオンも受け付けます（`pick_of[T, :name | :email]`、`Pick[T, "name" | "email"]`）。それぞれ`Constant<value>`へとリフトされます。

`~T`による否定は**クラス名**ペイロードで許可されます（述語の偽分岐は通常こう書きます）;リファインメント形のペイロードではまだ受け付け**られません**。明示的にユーザーがオーサリングする差型には、`T - U`を推奨します（[type-operators.md](../../type-specification/type-operators/)を参照）。

## `conforms-to`: チェック付きの構造的契約

Rigorは、値がインターフェースを必要とする位置へ流れ込むあらゆる箇所で、構造的な互換性を暗黙にチェックします。`conforms-to`ディレクティブは、その契約をクラス上で*明示的かつ常にチェックされる*ものにします。現在いずれかの呼び出しサイトがそれを行使しているかどうかに関係なく、ライブラリが自身の構造的契約を設計上の表明にしたいときに有用です:

```ruby
%a{rigor:v1:conforms-to _RewindableStream}
class MyBuffer
end
```

クラスがインターフェースの要求するメソッドを欠いている場合、Rigorは[`rbs_extended.unsatisfied-conformance`](../04-diagnostics/#rule-rbs_extended-unsatisfied-conformance)を発火します;満たされたディレクティブは沈黙します。1つのクラスに複数の`conforms-to`ディレクティブがあると、インターフェースのインターセクションのように組み合わさります。このディレクティブは純粋に加算的です。すでにインターフェースを満たすクラスは、それがあってもなくても型チェックを通ります。

## エフェクトエンベロープ —— メソッドが*何をするか*を制限する

上のディレクティブはどれも、メソッドが何を返すかを記述します。メソッドが*何をするか*を記述するものが2つあります: `%a{pure}` —— rbs自身の純粋性アノテーションで、「何もしない」と読む —— と、`%a{rigor:v1:effect <labels>}` —— メソッドが超えてはならない、素の[エフェクトラベル](../19-effect-labels/)のカンマ区切りリスト —— です。どちらもメソッドまたは`class` / `module`に付けられ、後者の場合はそのクラス自身のメソッドへ分配されます（最も近いものが勝つ）。また、どちらも、メソッド自身が確保して決して外に出さないオブジェクトの変更は許容します:

```rbs
class UserRepository
  %a{rigor:v1:effect io.db, nondeterministic.time}
  def find: (Integer) -> User

  %a{pure}
  def slug: (String) -> String
end
```

同じ2つは、`.rb`ファイル内のインラインRBSコメントとしても、上に示した表記で機能します —— ここではデフォルトリーダーが読み取る同一行のものです:

```rb
class UserRepository
  #: %a{rigor:v1:effect io.db} (Integer id) -> User
  def find(id) = User.find(id)

  #: %a{pure} (String s) -> String
  def slug(s) = s.strip.downcase
end
```

`class`または`module`行自体へのアノテーション（`class UserRepository`の上の`# @rbs %a{pure}`）はgemの表記であり、`reader: rbs-inline`の下でのみ読み取られます。

エフェクト収集がオンの間（v0.5.0以降はデフォルトでオンです。`.rigor.yml`に`effects: false`と書くと両方オフになり、アノテーションはドキュメントとしてのみ残ります）、次の2つのことが導かれます:

- 証明されたエフェクトが境界を逸脱するメソッドは、Rubyの`def`に位置付けて[`effect.envelope-exceeded`](../04-diagnostics/#rule-effect-envelope-exceeded)を発火します。
- レジストリが認識しないラベルは**アノテーション全体**を無制限として読ませ —— タイポが指摘をでっち上げることは決してない ——、その綴りが明らかにラベルのつもりである場合には、宣言位置で[`effect.unknown-label`](../04-diagnostics/#rule-effect-unknown-label)としてそのことを伝えます。

実用上の注意が2つあります。`.rbs`ファイルで1つのメソッドにアノテーションを付けると、そのシグネチャ全体を宣言することを強いられます —— RBSには宣言していないメソッドにアノテーションを付ける方法がありません —— が、上記のrbs-inline形式ならそうはならないので、境界だけが欲しいときはインラインのレーンを選んでください。そしてエンベロープは**証明された**レーンに対してのみチェックされます: ラベルがすべて宣言（`≤`）レーンにあるメソッドは、`%a{pure}`を沈黙のままパスします。[エフェクトラベル](../19-effect-labels/)が、これらのアノテーションが引くボキャブラリーとともに両方をカバーしています。

## 高カインド型ディレクティブ

2つの宣言レベルのディレクティブが、Rigorの軽量HKT機構（[ADR-20](../../adr/20-lightweight-hkt/)）の背後にある脱関数化された型コンストラクタを登録・定義します。メソッド単位のディレクティブと違い、これらは`class` / `module`に付き、**空白区切りの`key=value`ペア**を取ります（RBSのアノテーション文法は入れ子の区切り記号を受け付けないため）:

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:hkt_register: uri=<uri> arity=<int> variance=<v1>,… bound=<class\|untyped>` | 型コンストラクタのURIを、そのアリティ、位置ごとの分散、消去境界とともに登録する。 |
| `rigor:v1:hkt_define: uri=<uri> params=<P1>,… body=<body-text>` | URIを型関数の本体に束縛する;`body=`はペイロードの残りを消費し、ユニオンツリーへとパースされる。 |

```ruby
%a{rigor:v1:hkt_register: uri=json::value arity=1 variance=out bound=untyped}
%a{rigor:v1:hkt_define: uri=json::value params=K
   body=nil | true | false | Integer | Float | String |
        Array[App[json::value, K]] | Hash[K, App[json::value, K]]}
module JsonOverlay
end
```

これは高度なオーサリングのサーフェスです;実践的なウォークスルーは[ハンドブック第12章](../../handbook/12-lightweight-hkt/)です。

## オーサリングのルール

- 素のRBSシグネチャは常に互換性のための契約です;アノテーションはそれを精緻化または説明するだけです。
- 常に明示的でバージョン付きの`rigor:v1:`プレフィックスを使ってください。バージョンなしの`rigor:`ディレクティブは無効です。
- 1つのノードに複数のアノテーションがある場合、ソースの順序に依存せず解釈されます;完全な重複は冪等です。
- RBSシグネチャと**衝突する**ディレクティブ、あるいは同じターゲットとフローエッジ上の2つの矛盾するディレクティブは、診断として報告されます。Rigorは決して黙って勝者を選びません。
- 無関係なキー配下のアノテーションは他のツールに属します;Rigorはそれらを手を付けずに保持します。逆に、エクスポートされた素のRBS（[RBS消去](../../type-specification/rbs-erasure/)）は、保持するよう求めない限りRigor専用のアノテーションを落とします。

## 関連項目

- [`docs/type-specification/rbs-extended.md`](../../type-specification/rbs-extended/): 規範的な文法とマージのルール。
- [`imported-built-in-types.md`](../../type-specification/imported-built-in-types/): 予約されたリファインメント名のカタログ。
- [ハンドブック第7章](../../handbook/07-rbs-and-extended/): 型モデルのウォークスルー。
- [推論型の確認](../05-inspecting-types/): `assert_type` / `dump_type`ソースヘルパー。これらのRBS側のアノテーションに対するRuby側の対応物。
