---
title: "RBS::Extendedアノテーション"
description: "rigortype/rigor docs/manual/16-rbs-extended-annotations.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/16-rbs-extended-annotations.md"
sourcePath: "docs/manual/16-rbs-extended-annotations.md"
sourceSha: "7c8b23b922d7f2ed97f8fae147f7f9c9ec1ea5bb01f27e57029be4eadd908bed"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T02:04:38+09:00"
translationStatus: "translated"
sidebar:
  order: 9016
---

素のRBSはメソッドが`String`を返すと言えますが、*空でない*文字列を返すとも、`true`のときに引数をナローイングするとも、構造的インターフェースを満たすとも言えません。Rigorはその追加情報を**`RBS::Extended`アノテーション（annotation）**（予約された`rigor:v1:`キー配下の通常のRBS `%a{...}`アノテーション）から、それらを保持または無視する他のRBSツールを壊すことなく読み取ります。

`*.rbs`ファイルでは、メソッドまたはクラスの宣言の上に置きます:

```ruby
%a{rigor:v1:return: non-empty-string}
def read_name: () -> String
```

インラインRBSコメントとして**`.rb`ファイル内に**書くこともできます。Rigorは3つの表記を読み取ります（最初のものは`reader: rbs-inline`の下でのみ）:

```rb
class Reader
  # 単独行（`reader: rbs-inline`のみ）:
  # @rbs %a{rigor:v1:return: non-empty-string}
  # @rbs return: String
  def read_name = "x"

  # 同一行、`@rbs`メソッド型:
  # @rbs %a{rigor:v1:return: non-empty-string} () -> String
  def title = "x"

  # 同一行、`#:`メソッド型:
  #: %a{rigor:v1:return: non-empty-string} () -> String
  def label = "x"
end
```

メソッド型の前に複数のアノテーションを置くこともできます（`#: %a{pure} %a{rigor:v1:return: non-empty-string} () -> String`）。同一行表記を使ってください: Rigorのデフォルトの組み込みリーダーは同一行アノテーションを読み取り、単独行のものは[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#設定)通知とともに破棄します。一方、`rbs-inline` gemの`--output`は同一行メソッド型を落とします（[ADR-111](../../adr/111-inline-refinement-carrier/)）。同一行アノテーションの後のメソッド型がパースできない場合、メソッドは型付けされないままとなり、[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#アノテーションの失敗パターン)を報告します。

Rigorはデフォルトで（`rbs` 4.1以降の組み込みパーサ、または古い`rbs`上では`rbs-inline` gemを使用して）インラインアノテーションを取り込みます（[ADR-93](../../adr/93-default-rbs-inline-ingestion/)、[ADR-141](../../adr/141-builtin-inline-rbs-reader-default/)）。`# rigor:`コメントは引き続き抑制専用です。

### `@extrbs`コメント: RBSで表現できないものを1度だけ書く

型を2回書く（素のRBSと`%a{}`）のを避けるには、`# @extrbs`コメントを使います（[ADR-112](../../adr/112-extrbs-comment-channel/)）:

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

`@extrbs`はリファインメント語彙（`non-empty-string`、`Integer[1..10]`、`positive-int`、…）を用いた`name: T`、`return: T`、`(T) -> U`、および`%a{…}`を受け付けます。`# @extrbs return: T`は`%a{rigor:v1:return: T}`に、`# @extrbs name: T`は`%a{rigor:v1:param: name is T}`にマップされます。メソッド型は位置パラメータは位置で、キーワードパラメータは名前で`def`のパラメータに対応します。

- **マジックコメント不要**。Rigorは`# rbs_inline: enabled`なしで`@extrbs`を読み取ります;他のツールはそれを通常のコメントとして扱います。
- **単独でも、`@rbs` / `#:`の隣でも**。単独の場合、Rigorは素のRBS型（`non-empty-string`なら`String`）を導出します。`@rbs` / `#:`の隣では、その行がバインドし、`@extrbs`がそれを絞り込みます（互いに素なリファインメントは`rbs.contradicting-signature`を報告します）。同じスロットの`@rbs` / `#:`の隣にある素のRBSの`@extrbs`は無視され報告されます。
- **配置**。`# @extrbs`はコメントブロックの最初に書き、`#`の後にスペース1つを置きます（`# @rbs`の下の余分な先頭スペースは継続行として扱われます）。
- **素のRBSは`@rbs` / `#:`に属する**。SteepとSorbetはそれらのみを読み取り、`@extrbs`は読み取りません。
- **スコープとエラー**。クラス名はメソッドが宣言されている場所で解決されます（未解決の名前は`dynamic.rbs-extended.unresolved`を報告します）。読み取れない行（配置誤り、未知のパラメータ、メソッド型内のスプラット・ブロック・オーバーロード、重複スロット、または`def`の上にない行）は無視され、[`plugin.rbs-inline.source-rbs-annotation-not-honoured`](../plugins/rigor-rbs-inline/#extrbs行)を`:info`で報告します。

規範的なルール（衝突、マージ、由来）については[`docs/type-specification/rbs-extended.md`](../../type-specification/rbs-extended/)を、ウォークスルーについては[ハンドブック第7章](../../handbook/07-rbs-and-extended/)を参照してください。

## メソッド単位のディレクティブ

各`%a{rigor:v1:<directive> …}`アノテーションは`def`のすぐ上に置きます。複数のディレクティブは順序に依存せず合成されます。

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:return: T` | RBS宣言された戻り値型を、すべての呼び出しサイトで`T`に上書きする。 |
| `rigor:v1:param: name [is] T` | 呼び出しサイトとメソッド本体の内側でパラメータ`name`を`T`に引き締める（`is`は任意）。 |
| `rigor:v1:predicate-if-true target is T` | 条件として使われたとき、**真**分岐で`target`を`T`に絞り込む。 |
| `rigor:v1:predicate-if-false target is T` | **偽**分岐で`target`を`T`に絞り込む。 |
| `rigor:v1:assert target is T` | メソッドが正常にリターンした後で`target`を絞り込む。 |
| `rigor:v1:assert-if-true target is T` | メソッドが真値を返したとき`target`を絞り込む。 |
| `rigor:v1:assert-if-false target is T` | メソッドが`false`または`nil`を返したとき`target`を絞り込む。 |

`target`は名前付きRBSパラメータ（`(untyped)`ではなく`(untyped value)`）または`self`です。

### 述語 — ガードを通したナローイング

述語はTypeScriptの型ガードやPythonの`TypeGuard` / `TypeIs`をモデル化します:

```ruby
%a{rigor:v1:predicate-if-true value is String}
%a{rigor:v1:predicate-if-false value is ~String}
def string?: (untyped value) -> bool

%a{rigor:v1:predicate-if-true self is LoggedInUser}
def logged_in?: () -> bool
```

`if string?(x)`の後、`x`は`then`では`String`になり、`else`では`String`が取り除かれます。

### アサーション — 呼び出し後のナローイング

ファクトが成り立たない限り例外を投げるメソッドには`assert`を、戻り値の真偽値がファクトを運ぶメソッドには`assert-if-true` / `assert-if-false`を使います:

```ruby
%a{rigor:v1:assert value is String}
def assert_string!: (untyped value) -> void

%a{rigor:v1:assert-if-true value is String}
def valid_string?: (untyped value) -> bool
```

`assert_string!(x)`がリターンした後、`x`は残りのスコープで`String`になります。

## ペイロード型の文法

`return:`、`param:`、`assert*`、`predicate-if-*`の右辺は次を受け付けます:

- **RBSクラス名**（`String`、`::Foo::Bar`）;または
- [`imported-built-in-types.md`](../../type-specification/imported-built-in-types/)からの**リファインメントペイロード**（`non-empty-string`や`positive-int`など）。

サポートされるパラメータ化および有界形式には、`non-empty-array[Integer]`、`non-empty-hash[Symbol, Integer]`、`Integer[1..10]`、`Float[0.0...1.0]`（Rubyの範囲リテラル;`int<1, 10>`は非推奨で`dynamic.rbs-extended.deprecated-form`を報告）、`non-nan-float`、`finite-float`が含まれます。型引数にはSymbol/Stringのリテラルトークンとユニオン（`pick_of[T, :name | :email]`、`Pick[T, "name" | "email"]`）も受け付けます。

`~T`による否定は**クラス名**ペイロードで許可されます（述語の偽分岐で典型）が、リファインメントペイロードでは不可です。明示的な差型には`T - U`を推奨します（[type-operators.md](../../type-specification/type-operators/)）。

## `conforms-to` — チェック付きの構造的契約

`conforms-to`は、どの呼び出しサイトもそれを行使していないときでも、クラス上の明示的で常にチェックされる契約として構造的互換性を表現します:

```ruby
%a{rigor:v1:conforms-to _RewindableStream}
class MyBuffer
end
```

不足しているメソッドは[`rbs_extended.unsatisfied-conformance`](../04-diagnostics/#rule-rbs_extended-unsatisfied-conformance)を発火します。複数の`conforms-to`ディレクティブはインターセクションとして結合します。

## エフェクトエンベロープ — メソッドが*何をするか*を制限する

`%a{pure}`（エフェクトなし）と`%a{rigor:v1:effect <labels>}`（カンマ区切りの[エフェクトラベル](../19-effect-labels/)）は、メソッドまたは`class` / `module`に付きます（自身のメソッドへ分配され、最も近いものが勝つ）。どちらもメソッドローカルな確保の変更は許容します:

```ruby
class UserRepository
  %a{rigor:v1:effect io.db, nondeterministic.time}
  def find: (Integer) -> User

  %a{pure}
  def slug: (String) -> String
end
```

`.rb`ファイル内の同一行インラインRBSコメントとしても機能します（`.rbs`でシグネチャ全体を再宣言せずに境界だけを付けたい場合に推奨）:

```rb
class UserRepository
  #: %a{rigor:v1:effect io.db} (Integer id) -> User
  def find(id) = User.find(id)

  #: %a{pure} (String s) -> String
  def slug(s) = s.strip.downcase
end
```

クラス／モジュール行の`# @rbs %a{pure}`には`reader: rbs-inline`が必要です。

エフェクト収集が有効なとき（v0.5.0以降はデフォルト; `.rigor.yml`の`effects: false`で無効化）:

- 境界を逸脱する証明されたエフェクトは、`def`で[`effect.envelope-exceeded`](../04-diagnostics/#rule-effect-envelope-exceeded)を発火します。
- 認識されないラベルは**アノテーション全体**を無制限にし（誤った指摘を作ることは決してない）、宣言位置で[`effect.unknown-label`](../04-diagnostics/#rule-effect-unknown-label)を発火します。

エンベロープは**証明された**レーンのみをチェックします;宣言された（`≤`）ラベルは`%a{pure}`を沈黙のまま通過します。[エフェクトラベル](../19-effect-labels/)を参照してください。

## 高カインド型ディレクティブ

宣言レベルのディレクティブは、軽量HKT（[ADR-20](../../adr/20-lightweight-hkt/)）のために脱関数化された型コンストラクタを登録・定義し、`class` / `module`上で**空白区切りの`key=value`ペア**を取ります:

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:hkt_register: uri=<uri> arity=<int> variance=<v1>,… bound=<class\|untyped>` | 型コンストラクタURI、アリティ、分散、消去境界を登録する。 |
| `rigor:v1:hkt_define: uri=<uri> params=<P1>,… body=<body-text>` | URIをユニオンツリー型関数の本体に束縛する（`body=`が残りを消費する）。 |

```ruby
%a{rigor:v1:hkt_register: uri=json::value arity=1 variance=out bound=untyped}
%a{rigor:v1:hkt_define: uri=json::value params=K
   body=nil | true | false | Integer | Float | String |
        Array[App[json::value, K]] | Hash[K, App[json::value, K]]}
module JsonOverlay
end
```

ウォークスルーについては[ハンドブック第12章](../../handbook/12-lightweight-hkt/)を参照してください。

## オーサリングのルール

- 素のRBSシグネチャが互換性のための契約です;アノテーションはそれを精緻化するだけです。
- 常にバージョン付きの`rigor:v1:`プレフィックスを使ってください（バージョンなしの`rigor:`は無効です）。
- 1つのノード上の複数のアノテーションは順序に依存しません;重複は冪等です。
- 衝突するディレクティブは診断を報告します;Rigorが黙って勝者を選ぶことはありません。
- 無関係なアノテーションキーは保持されます;素のRBSエクスポート（[RBS消去](../../type-specification/rbs-erasure/)）は、保持するよう求められない限りRigor専用のアノテーションを落とします。

## 関連項目

- [`docs/type-specification/rbs-extended.md`](../../type-specification/rbs-extended/)
- [`imported-built-in-types.md`](../../type-specification/imported-built-in-types/)
- [ハンドブック第7章](../../handbook/07-rbs-and-extended/)
- [推論型の確認](../05-inspecting-types/)（`assert_type` / `dump_type`）
