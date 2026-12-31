---
title: "RBS::Extendedアノテーション"
description: "rigortype/rigor docs/type-specification/rbs-extended.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/type-specification/rbs-extended.md"
sourcePath: "docs/type-specification/rbs-extended.md"
sourceSha: "5b688cbf40d96015d9a9dff563a5710e6deaf65af0d6f804e096ce0937dded37"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-26T00:15:08+09:00"
translationStatus: "translated"
sidebar:
  order: 2050
---

Rigorは仮称`RBS::Extended`の下で`*.rbs`ファイルのRBSアノテーションからRigor固有のメタデータを読み取る場合があります（MAY）。

RBSはすでに宣言、メンバー、メソッドオーバーロードに対して`%a{...}`アノテーションをサポートしています。`RBS::Extended`は予約済みキー名前空間の下でそれらのアノテーションにRigorメタデータを添付する慣習のRigorの名称です;最初のバージョンは`rigor:v1:<directive>`ペイロードを予約します。関係のないキーを使う同じノード上のアノテーションは他のツールに属し、Rigorによって消費されません。Rigorは解析と消去中にそれらを変更せずに保存しなければなりません（MUST）。

これらのアノテーションにより、ユーザーとプラグイン著者はRubyアプリケーションコードを変更せず、通常のRBSパーサを壊すことなく標準RBSを超える型を記述できます。標準RBSツールはこれらのアノテーションを保存または無視できなければなりません（MUST）。これはPythonの`Annotated[T, metadata]`と同じ互換性原則に従います: 基本型はメタデータを理解しないツールにとっても意味があり続けます。

## 実際の例

```ruby
%a{rigor:v1:return: non-empty-string}
def read_name: () -> String

%a{rigor:v1:param: value is non-empty-string}
def normalize: (String value) -> String

%a{rigor:v1:assert value is non-empty-string}
def assert_present!: (String value) -> void

%a{rigor:v1:assert-if-true value is "foo"}
%a{rigor:v1:assert-if-false value is ~"foo"}
def check: (untyped value) -> bool
```

`return:`、`param:`、`assert*`、`predicate-if-*`の右辺は、RBSスタイルのクラス名（`String`、`::Foo::Bar`）またはインポート済み組み込みカタログ（[`imported-built-in-types.md`](../imported-built-in-types/)）のkebab-caseリファインメント（refinement、篩型とも）ペイロードのいずれかを受け付けます。リファインメントペイロードは`Builtins::ImportedRefinements::Parser`を通じてパラメータ化形式`non-empty-array[Integer]`、`non-empty-hash[Symbol, Integer]`、および数値範囲形式`Integer[1..10]`と`Float[0.0...1.0]`（Rubyの範囲リテラル: `1...10`、`1..`、`..10`、`nil..nil`が受け入れられ、Floatの終端は符号付きの`Float::INFINITY` / `Float::MAX`でもよく、空の範囲は拒絶される）をサポートします; PHPStanスタイルの`int<min, max>`は1つの非推奨ウィンドウの間、非推奨のエイリアスとして受け入れられ（[ADR-109](../../adr/109-ruby-native-range-notation/) WD3）、決して表示されません。型引数位置はSymbolおよびStringリテラルトークン（`:name` / `"name"`）と、それらの`|`によるユニオン（union、合併型とも）（`:a | :b | "c"`）も受け付けます;パーサは各リテラルを`Constant<value>`に持ち上げ、ユニオンを`Type::Combinator.union`を介して畳み込むため、`pick_of[T, :a | :b]`やプラグイン提供の`Pick[T, "name" | "email"]`のようなシェイプ（shape）射影ヘッドが合成ASTのワークアラウンドなしに端から端まで通ります。クラス名ディレクティブは`~T`否定を使う場合があります（MAY）;リファインメント形式のディレクティブは現在使ってはなりません（MUST NOT）（差分対リファインメントの代数は将来のスライス（slice）のために予約されています）。

ペイロード内のクラス名（クラス名右辺、`non-empty-array[Inner]`のようなリファインメント内のクラス名、`App[…]`引数）は、アノテーションされたメンバーが宣言されている場所で、隣のRBSがシグネチャを解決するのと同様に解決されなければなりません（MUST、[#3795](https://github.com/rigortype/rigor/issues/3795)）。まず宣言ファイルの`use`節が適用されます。次に、名前の先頭セグメントがメンバーを保持する宣言（`alias`の場合はそのエイリアスメンバー）のレキシカルコンテキストを通じて、最も内側から順に、最後にトップレベルへと検索され、修飾名の残りはRubyと同様に最初に見つかったセグメントの下に存在しなければなりません（MUST）。`module Outer; class User`の内部では、`Inner`は`Outer::User::Inner`、次に`Outer::Inner`、次に`::Inner`を指します。コンパクトな`class Outer::User`の内部では、`Outer::User::Inner`、次に`::Inner`を指します。先頭の`::`はトップレベルを指します。候補が成立するのは、RBS宣言がそれを宣言しているか、プロジェクトのRubyソースがクラスまたはモジュールとしてそれを宣言している場合であり、成立する最も近い候補が勝ちます。どの候補も成立しない名前、およびメンバーまたは宣言の型パラメータの1つである裸の名前は、どのクラスにも解決されてはなりません（MUST NOT）: ディレクティブはドロップされ、`dynamic.rbs-extended.unresolved`として報告されます。到達できるスコープがなくプロジェクトのソースクラスが不明な場合、どのシグネチャも宣言しない名前はその綴りを保持します。これはオーバーロード選択が`param:`オーバーライドを読み取るとき、`rigor lens`内、およびRBS環境やメンバー宣言のないパーサ単体で発生します。

## 著作ルール

- 通常のRBSシグネチャは互換性契約（contract）のままです。
- `RBS::Extended`アノテーションはRigorのためにその契約を絞り込むか説明します。
- アノテーションキーはバージョン管理された`rigor:v1:`名前空間を使います（例: `rigor:v1:return`または`rigor:v1:predicate-if-true`）。
- アノテーションキーが最初に来ます;残りのテキストはRigor固有のペイロードです。
- Rigor生成アノテーションは明示的な`rigor:v1:`プレフィックスを使わなければなりません（MUST）。バージョン管理されていない`rigor:`ディレクティブは発行してはなりません（MUST NOT）し、互換性移行の必要がない限り無効として扱うべきです（SHOULD）。
- バージョンプレフィックスはディレクティブIDの一部です。Rigor v1は`rigor:v1:`ディレクティブのみを読み取ります;サポートされていない`rigor:vN:`ディレクティブはRBSツールによって保存されますが、Rigorが解析するノードにある場合はサポートされていないメタデータとして報告されます。
- 同じRBSノード上の複数のアノテーションはソース順序に依存せず決定論的に独立して解釈されなければなりません（MUST）。
- 正確に重複するアノテーションは冪等です。
- 互換性のあるアノテーションはディレクティブの種類、ターゲット、フローエッジによって合成されます。例えば、同じパラメータの真エッジと偽エッジの述語ファクト（fact）は異なる効果スロットです。
- 競合するアノテーションは診断です。Rigorは最初優先または最後優先の挙動を使ってはなりません（MUST NOT）。競合は、ペイロード構文の非互換性、同じノードでのバージョンの非互換性、同じ効果スロットに対する2つの非同一シングルトンディレクティブ、積集合が`bot`である矛盾するリファインメント、通常のRBS契約を超えるリファインメントを含みます。
- 著者は明示的なユーザー著作差分型には`T - U`を優先し、負のファクトとコンパクトな診断表示には主に`~T`を使うべきです（SHOULD）（[type-operators.md](../type-operators/)参照）。
- アノテーションがRBSシグネチャと競合する場合、Rigorは診断を報告しなければなりません（MUST）。メンバーレベルの`rigor:v1:return:`または`rigor:v1:param:`リファインメントは、そのリファインメントが適用されるすべてのオーバーロードにおいて、自身のメンバーがその位置で宣言している型と素（disjoint）であると証明された場合（`def label: () -> ::String`に対する`%a{rigor:v1:return: positive-int}`）、通常のRBS契約を超えています。Rigorはこれを`sig/`宣言とインライン宣言を比較照合するチェックからエラーである`rbs.contradicting-signature`として報告します。「素であると証明」が意味する内容はそこでの意味と同じです ── 絶対指定で書かれたコアまたは標準添付ライブラリのクラスのみがそれを証明します（[overview.md](../overview/)、[ADR-112](../../adr/112-extrbs-comment-channel/) WD5）。宣言された`untyped`、`void`、または`top`はあらゆるリファインメントを保持し、Rigorが忠実に比較できない宣言型（型エイリアス、インターフェース、型変数）は何も証明しません。1つのオーバーロード上に書かれたアノテーション（`def m: %a{…} (Integer) -> void | …`）は`RBS::Definition::Method#annotations`によって運ばれないため、呼び出しサイトはそれを尊重せず、チェックもそれを読み取りません。
- エクスポートされたプレーンRBSは、ユーザーが保存を要求しない限りRigorのみのアノテーションを削除または消去しなければなりません（MUST）。
- アノテーション文法はバージョン管理されており、実装経験がそれを証明するまで小さくあるべきです（SHOULD）。非互換な文法変更は`rigor:v1:`のセマンティクスを変更するのではなく新しいバージョンプレフィックスを必要とします。

> **執筆時点で部分的に実装されています**。この超過チェックは、rbs-inlineソースが宣言するすべてのメンバーと、インライン宣言も宣言している各`sig/`メンバーに対して実行されます（[#1075](https://github.com/rigortype/rigor/issues/1075)）。`sig/`のみが宣言するメンバー上のリファインメントは、まだその宣言型と比較されません。

> **採択済み、未実装 ── [ADR-112](../../adr/112-extrbs-comment-channel/)**。上記のペイロード文法は、`%a`閉じ記号のための`\u{…}`エスケープを伴うRBS型文法のスーパーセットとなります（[#1074](https://github.com/rigortype/rigor/issues/1074)）; `# @extrbs`コメントも同じ文法を担います（下記の§「インライン`@extrbs`コメント」）。「エクスポートされたプレーンRBS」ルールはプレーンRBSのエクスポートへと絞り込まれます: `rigor sig-gen`は宣言されたリファインメントをアノテーションとして保持します（[#1076](https://github.com/rigortype/rigor/issues/1076)）。各変更はそれが着地した際にこのドキュメントを更新します。

## 型述語とアサーション

RigorはPythonの`TypeGuard`/`TypeIs`スタイルの述語、TypeScriptスタイルの型ガード、PHPStanスタイルのアサーションをRBSメソッドシグネチャに添付された**フロー効果**としてモデル化します。

### 述語の例

```ruby
%a{rigor:v1:predicate-if-true value is String}
%a{rigor:v1:predicate-if-false value is ~String}
def string?: (untyped value) -> bool

%a{rigor:v1:predicate-if-true self is LoggedInUser}
def logged_in?: () -> bool
```

### アサーションの例

```ruby
%a{rigor:v1:assert value is String}
def assert_string!: (untyped value) -> void

%a{rigor:v1:assert-if-true value is String}
def valid_string?: (untyped value) -> bool
```

### ディレクティブの意味

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:return: T` | すべての呼び出しサイトでRBS宣言の戻り値型を`T`でオーバーライドします。 |
| `rigor:v1:param: name [is] T` | パラメータ`name`のRBS宣言型を`T`に絞り込みます。オーバーロード選択/引数型チェックと推論中のメソッド本体内の両方に適用されます。`is`グルーワードはオプションです。 |
| `rigor:v1:predicate-if-true target is T` | 条件として使われる呼び出しの**真**ブランチで`target`を`T`に絞り込みます。 |
| `rigor:v1:predicate-if-false target is T` | **偽**ブランチで`target`を`T`に絞り込みます。 |
| `rigor:v1:assert target is T` | メソッドが正常にリターンした後に`target`を絞り込みます。 |
| `rigor:v1:assert-if-true target is T` | メソッドが真値を返したときに`target`を絞り込みます。 |
| `rigor:v1:assert-if-false target is T` | メソッドが`false`または`nil`を返したときに`target`を絞り込みます。 |
| `rigor:v1:effect <label-list>` | **エフェクトエンベロープ**——メソッドのコードが行ってよいエフェクトラベルの上界——を宣言します。`class` / `module`宣言上でも有効で、そこでは分配されます（§「エフェクトエンベロープ」）。 |
| `rigor:v1:inferred-return` | 宣言はメンバーの存在とそのパラメータを述べるのみで、何を返すかについては**何も**述べません; Rigorは実装から戻り値型を推論します（§「戻り値型を述べない宣言」）。 |
| `rigor:v1:inferred-signature` | 宣言はその名前と形状を持つメンバーが存在することのみを述べます;その上の**すべての**型 —— すべてのパラメータおよび戻り値の双方がプレースホルダーであり、その契約について何も主張されませんでした（§「作者の型が一切存在しない宣言」）。 |
| `rigor:v1:opaque` | `class` / `module`宣言上: 宣言はその名前（および型パラメータ）が存在することのみを述べ、スーパークラスやメンバーは述べません。Rigorはその名前を合成スタブと同様に読み取ります: その値の型に対する呼び出しは型なし（untyped）となり、その名前はオーバーロード重複テストに参加しません。組み込みのインラインRBSリーダーは、正確に記述できない名前に対してこれを書き出します（ADR-141、WD3ガード5）。 |
| `rigor:v1:annotation-not-read` | メンバー上、または`class` / `module`宣言上（したがってその中のすべてのメンバー上）: インラインリーダーが、著者がそこに書いたアノテーションを通知付きでドロップしました。`rigor sig-gen`はそれに対してシグネチャを書き出しません（`sig.skipped.inline-not-read`）。 |

真ブランチのみの述語はPythonの`TypeGuard`的な挙動に十分です。両ブランチを記述する述語ペアはPythonの`TypeIs`的な挙動に十分です。偽ブランチはより明確な場合は明示的な負の型として書く場合があります（MAY）:

```ruby
%a{rigor:v1:predicate-if-true value is String}
%a{rigor:v1:predicate-if-false value is ~String}
def string?: (untyped value) -> bool
```

### ターゲット文法

初期ターゲット文法は意図的に小さくなっています:

```text
target ::= parameter-name | self
```

`parameter-name`は任意のRuby Symbolではなく、RBSメソッドパラメータ名を指します。RBSパラメータ名は`_var-name_ ::= /[a-z]\w*/`に従うため、述語ターゲットは既存の識別子スタイルに従います。`predicate-if-true`のようなディレクティブのハイフン付き単語はアノテーションペイロード内にあり、Ruby Symbolとしてではなくリgorによって解析されます。

述語が引数を参照する必要がある場合、RBSメソッド型はその引数に名前を付けなければなりません（MUST）:

```ruby
# 良い例: `value`を参照できます。
%a{rigor:v1:predicate-if-true value is String}
def string?: (untyped value) -> bool

# 述語ターゲットに対して情報が不十分です。
def string?: (untyped) -> bool
```

将来のバージョンはターゲットをインスタンス変数、レコードキー、シェイプパス、ブロックパラメータに拡張する場合がありますが（MAY）、それらはアノテーションディレクティブ名をオーバーロードするのではなく明示的なパス構文を使うべきです（SHOULD）。

## インライン`@extrbs`コメント

`.rb`ファイル内の`# @extrbs`コメントは、その下のメソッドに対する`RBS::Extended`ファクトを運びます（[ADR-112](../../adr/112-extrbs-comment-channel/) WD1–WD2）。Rigorはこれをrbs-inline取り込みを通じて読み取ります;ファイルに`# rbs_inline:`マジックコメントは不要であり、唯一のアノテーションが`@extrbs`行であるファイルもアノテーション付きファイルとして取り込まれます。

```ruby
class Reader
  # @extrbs return: non-empty-string
  def read_name = "x"

  # @extrbs (non-empty-string id, ?Integer[1..10]) -> positive-int
  def lookup(id, depth = 1) = 1
end
```

（`handbook_snippets_spec.rb`による`# @extrbs`スニペットの実行可能チェックは[#3927](https://github.com/rigortype/rigor/issues/3927)で追跡されています。）

- **形式**。`@extrbs`行は`@rbs`行の形式を取ります: `name: T`、`return: T`、メソッド型`(T) -> U`、および`%a{…}`です。rbs-inlineリーダーが、継続行を含め、タグ名が変更された`@rbs`行と同様に項目の開始と終了を決定します（[ADR-32](../../adr/32-rbs-inline-comment-ingestion/) WD3）。型位置は上記のペイロード文法で読み取られ、これがRigorがインライン文法自体を読み取る唯一の場所です。
- **意味**。各行は合成されたメンバー上の対応するアノテーションが意味するものと同じことを意味し、エンジンは他に何も変更せず`RBS::Definition::Method#annotations`を通じてそれを読み取ります: `return: T`は`%a{rigor:v1:return: T}`、`name: T`は`%a{rigor:v1:param: name is T}`、`%a{…}`はそのアノテーションです。メソッド型はスロットごとに読み取られます: 位置パラメータは`def`の必須およびオプショナルな位置パラメータと位置でペアリングされ、キーワードパラメータは`def`のキーワードと名前でペアリングされ、戻り値は`return:`スロットになります。
- **プレーン型**。どの`@rbs` / `#:`行もスロットを述べていない場合、Rigorはそのスロットをペイロードの消去（`non-empty-string`なら`String`）で宣言するため、メンバーはアノテーションがリファインする宣言を持ちます。いずれかが述べている場合、その宣言がバインドし、アノテーションがそれを絞り込みます;それと素であることが証明されたリファインメントは上記のルールにより`rbs.contradicting-signature`となります。
- **プレーンRBS**。プレーンRBSであるペイロードのうち、すべての小文字エイリアスと`_Interface`名がメンバーの宣言箇所（RBSコア、メンバーのレキシカルネストを通じたファイル自身の宣言、および囲む型パラメータ;大文字始まりのクラス名はチェックされず、RBSが`@rbs`行と同様に宣言名前空間で解決します）で解決され、かつリファインメント文法が読み取らないか、同じRBS型として読み取るもの（`:asc | :desc`、`Array[String]`）は、それが綴る`@rbs`行として宣言され、診断を引き起こしません。同じスロットの`@rbs` / `#:`宣言の隣では、どちらのルートでも適用してはなりません（MUST NOT）: 隣がバインドし、Rigorはその行を`:info`の`source-rbs-annotation-not-honoured`として報告します。[overview.md](../overview/)の整合性ルールはまだこの2つを比較しません（[#1075](https://github.com/rigortype/rigor/issues/1075)）。合成時に解決されないエイリアスまたはインターフェース（`sig/`で宣言されたもの）を伴うプレーンRBSペイロードは、次のルールに従いアノテーションとしてのみ添付されます;そのクラス名はあらゆるペイロードと同様にメンバーが宣言されている場所で解決されます。リファインメントの消去は、クラス名を含むその中のすべての名前が合成時に解決された場合にのみ宣言されます。
- **解決順序**。リファインメント文法が読み取るペイロードは、形状上RBSエイリアスでもある場合（`int_mask[1, 2]`）でもリファインメントになります。リファインメント内のクラス名は上記と同様にメンバーが宣言されている場所で解決されます。どちらの文法も読み取らないペイロードはアノテーションのみとなり、エンジンがプラグインリゾルバやプロジェクトの名前を通じて解決するか`dynamic.rbs-extended.unresolved`を報告します;RBS型になることはありません。
- **配置**。`@extrbs`行はコメントブロックの最初に書き、`# @extrbs`とスペース1つで綴るべきです（SHOULD）。それ以外の綴りの行は読み取られません。Rigorはそれとともに、適用しない他のすべての`@extrbs`行を報告しなければなりません（MUST）（`def`の上にないもの、メソッドが持たないスロット、スプラット・ブロック・型パラメータリスト・オーバーロードを伴うメソッド型、型付けしないパラメータ（post-required、`*rest`、`**rest`、ブロック）、proc型、メソッド型内の`(?)`または`(...)`、同じスロットの`@rbs` / `#:`の隣にあるプレーンRBSペイロード、1つのスロットに対する2行目、上記4つ以外の形式、`@rbs skip`ブロック内またはトップレベル`def`の上にある行）。ファイルが`@extrbs`を通じた合成にオプトインするのは、`# @extrbs`行の1つが上記4つの形式のいずれかとして読み取られた場合のみであり、`:info`の`source-rbs-annotation-not-honoured`として報告されます（[ADR-32](../../adr/32-rbs-inline-comment-ingestion/) WD12）。`# @rbs return: T`の下にある`#  @extrbs`行がその好例です: rbs-inlineはそれをそのアノテーションの継続として読み取ります。

## 戻り値型を述べない宣言

宣言は通常、メソッドの両方の側面を契約します: 何を受け入れるかと何を返すかです。`rigor:v1:inferred-return`はそれらを分離します。メンバーが存在し、そのパラメータが宣言どおりであり、シグネチャ内の戻り値型は契約ではなくプレースホルダーであることを述べます ── そのためRigorは、シグネチャが宣言されていないメソッドとまったく同様に、メソッドの実装から呼び出しを型付けします。

```rbs
%a{rigor:v1:inferred-return}
def sibling: () -> untyped
```

宣言が述べる他のすべては引き続き有効です。メンバーはクラスのメソッドサーフェスとしてカウントされるため、それへの呼び出しは`call.undefined-method`にはなりません;そのパラメータリストは引き続きアリティ（arity）と引数型のチェックを司ります;そしてクラスを参照する他のシグネチャに対してもその名前は解決されます。戻り値型のみが差し控えられます。（1つのルールは「パラメータは宣言どおりである」よりも狭い事実を読み取ります: `call.wrong-arity`は、メンバー上に`rigor:v1:inferred-signature`も存在する場合（下記参照）に追加で報告を見送ります。その場合パラメータリストもまた「宣言どおり」ではなくデフォルト設定されたものだからです。）

このディレクティブが存在するのは、戻り値型を一切述べていないソースからシグネチャが生成されうるためです。Rigorのrbs-inline取り込みは、リーダーがアノテーションから読み取ったのではなくデフォルト値を設定したすべての型スロットにこれを書き込みます（[ADR-93](../../adr/93-default-rbs-inline-ingestion/) WD6）: 1つのアノテーションを持つファイル内では、リーダーはその中の未アノテーションのすべての`def`に対しても完全なシグネチャを発行するため、これがなければ1つのメソッドへのアノテーションがそのすべての兄弟メソッドを`untyped`へと再型付けしてしまいます。著者は手書きの`.rbs`において同じ効果 ── 引数を制約し戻り値を後回しにする部分シグネチャ ── のためにこのディレクティブを書いてもかまいません（MAY）。

このディレクティブはペイロードを取らず、メソッドメンバーおよび`attr_*`メンバー上で読み取られます。このディレクティブはシグネチャが持ついかなる戻り値型よりも勝つため、その隣に書く価値のある唯一の戻り値型は`untyped`です;そこに書かれた実際の型はRigorが報告する競合ではなく死んだテキストとなります。これは`class` / `module`宣言上では読み取られず、エフェクトエンベロープのように宣言のメンバーへと分配されることもありません。

## 作者の型が一切存在しない宣言

`rigor:v1:inferred-return`単体では、作者が実際にパラメータを書いたメンバーと、シンセサイザがシグネチャ全体を捏造したメンバーとを区別できません: シンセシスを生き延びて「これは作者が書いたもので、戻り値だけがそうではない」と伝える戻り値スロットに相当するパラメータごとの同等物が存在しないため、どちらも戻り値をデフォルト設定します。`rigor:v1:inferred-signature`はその欠落した事実を運びます: それは戻り値**および**すべてのパラメータの双方がデフォルト設定された場合（つまりメンバーについて何も主張されなかったことを意味する）にのみ存在します。

```rbs
%a{rigor:v1:inferred-return}
%a{rigor:v1:inferred-signature}
def bare: (untyped num) -> untyped

%a{rigor:v1:inferred-return}
def annotated_param: (Float num) -> untyped
```

最初のメンバーは両方のディレクティブを持ちます: どこにもアノテーションが一切ない完全に裸の`def`です。2番目は`inferred-return`のみを持ちます: その作者は`# @rbs num: Float`（パラメータリストに関するアサーション）を書き、戻り値のみがシンセサイザに委ねられました。この2つは`inferred-return?`単体では区別できません;それらを区別するのが`inferred-signature?`です。

`call.wrong-arity`がこのディレクティブの存在する理由です（Issue #991）。このルールは、信頼できるシグネチャを解決するプロジェクトの`def`を、`call.argument-type-mismatch`と同じ条件でアリティに関して権威あるものとして扱います —— ただし`rigor:v1:inferred-signature`が存在する場合を除き、その場合は報告を見送ります: シンセサイズされたスケルトンのアリティは構造上忠実ですが（近傍に何がアノテーションされたかに関係なく、アップストリームは`def`の実際のパラメータリストを描画します）、沈黙する理由はアリティが間違っている可能性があるからではなく、誰もそのメンバーについて何も主張しなかったからです —— その時点では`define_method`、`method_missing`、エイリアス、再オープンされたクラス、`prepend`、ADR-17の`pre_eval:`パッチ、またはプラグインが提供するサーフェスと区別がつかず、これは[Issue #992](https://github.com/rigortype/rigor/issues/992)のエンベロープであり、このディレクティブのものではありません。デフォルト設定された戻り値を持つ著者のパラメータはそのような曖昧さを運ばないため、`inferred-signature`は存在せず、ルールは通常どおり証言します。

`rigor:v1:inferred-return`と同様に、このディレクティブはペイロードを取らず、メソッドメンバーおよび`attr_*`メンバー（属性は正確に1つの型スロットを持つため、ここでは`inferred-return`と冗長です）上で読み取られ、`class` / `module`宣言上では決して読み取られず、`rigor:v1:inferred-return`を伴わずに現れることも決してありません —— 戻り値がその1つでなければ、メンバーのすべてのスロットがデフォルト設定されることはあり得ないからです。

## 明示的な適合ディレクティブ

暗黙の構造的適合がデフォルトです。通常の代入、パラメータ渡し、メソッド呼び出しは、著者が見えるオプトインを必要とせずに関連するインターフェースまたはケイパビリティ（capability）ロールに対する構造的互換性チェックをトリガーします（[structural-interfaces-and-object-shapes.md](../structural-interfaces-and-object-shapes/)参照）。

さらに、明示的な適合ディレクティブにより、クラスがその公開契約の一部として構造的インターフェースを満たすことを宣言できます:

```ruby
%a{rigor:v1:conforms-to _RewindableStream}
class MyBuffer
end
```

ディレクティブはRigorに対して、現在の呼び出しサイトがその要件を実行するかどうかに関係なく適合を検証するよう指示します。これは構造的契約を使用から生まれるプロパティではなくチェックされた設計アサーションにしたいライブラリに有用です。同じクラス上の複数の`conforms-to`ディレクティブは許可され、インターフェースの積集合のように結合します。宣言された`conforms-to`インターフェースが満たされない場合、Rigorは診断を報告しなければなりません（MUST）;満たされたディレクティブはサイレントです。また、名指しされたインターフェースが環境内にまったく存在しない場合も、Rigorは診断を報告しなければなりません（MUST）——何にも解決されないディレクティブは何のアサーションも行わないため、`:warning`レベルでの`dynamic.rbs-extended.unresolved`（[diagnostic-policy.md](../diagnostic-policy/)）です。このディレクティブが最もよく書かれる相手となるケイパビリティロールはRigorと共に出荷されており、設定は不要です（[structural-interfaces-and-object-shapes.md](../structural-interfaces-and-object-shapes/)）。

ディレクティブは純粋に追加的です。暗黙の構造的互換性は引き続き適用され、すでにインターフェースを満たすクラスはアノテーションなしで型チェックを続けます。

## エフェクトエンベロープ

**エフェクトエンベロープ**は、メソッドが何を返すかではなく何を*してよいか*を束縛します。2つの綴りがそれを運び、上のあらゆる他のディレクティブと違って、そのうち1つはRigorのものではありません:

```rbs
class UserRepository
  %a{rigor:v1:effect io.db}
  def find: (Integer) -> User

  %a{pure}
  def slug: (String) -> String
end
```

`%a{pure}`はエコシステムの既存の純粋性アノテーションです——rbs coreがそれを運び、Steepがそれを読む——のでRigorは同義語を発明するのではなくそれを読みます;それは空のエンベロープを意味し、`writes-this.memo`を許容します（[effect-labels.md](../effect-labels/) § エフェクトエンベロープ）。`rigor:v1:pure`は一度仕様化されましたが実装されることはなく、言語の一部ではありません（[ADR-103](../../adr/103-effect-labels/) WD14）。1つの宣言上の2つの綴りは矛盾します: `pure`が勝ち、その矛盾は`RBS::Extended`の競合チャネルを通じて報告されます。

ペイロードは`assert` / `conforms-to`の形に従います——スペース区切りのヘッド、続いて素のラベルトークンのカンマ区切りリスト。パーレンで囲んだコメント形式はありません。RBSには本物のコメントがあるからです。そして空のリストは不正です。不正なペイロード、またはエフェクトレジストリが認識しないラベルを名指すものは、パースできた部分ではなく、タグ全体を*無制限*として読ませます: フェイルオープンの方向なので、タイポは発見を捏造するのではなく抑制します。

`class`または`module`宣言に書かれると、エンベロープはそのRubyクラス自身のメソッド——再オープン、他ファイルの定義、合成された`attr_*`メンバーを含む——に分配され、サブクラスへは決して分配されず、メソッドレベルのエンベロープが分配されたものに勝ちます。

ラベル文法、包摂関係、境界が何に対してチェックされるか、そして`effect.envelope-exceeded`診断は[effect-labels.md](../effect-labels/)で規範的です。ここにあるものは、`.rigor.yml`に`effects:`ブロックを持たないプロジェクトには何の影響も及ぼしません。

## 高階型ディレクティブ（ADR-20）

2つの宣言レベルディレクティブが、軽量HKT（higher-kinded type、高階型）機構（[ADR-20](../../adr/20-lightweight-hkt/)）のために脱関数化された型コンストラクタを登録・定義します。結果として得られる`App[<uri>, <args...>]`キャリアは[rigor-extensions.md](../rigor-extensions/)に記載されています。上記のメソッドごとのディレクティブと異なり、これらは`class` / `module`宣言に付与し、**スペース区切りの`key=value`ペア**を取ります（RBSの`%a{...}`文法はネストした区切り文字を受け付けないため、値は裸のトークンです）:

| ディレクティブ | 効果 |
| --- | --- |
| `rigor:v1:hkt_register: uri=<uri> arity=<int> variance=<v1>,<v2>,... bound=<class_or_untyped>` | 型コンストラクタURIを、そのアリティ（arity）、位置ごとの分散（variance）、消去`bound`（`untyped`→`Dynamic[top]`、ADR-20 WD2のデフォルト）とともに登録します。 |
| `rigor:v1:hkt_define: uri=<uri> params=<P1>,<P2>,... body=<body_text>` | URIを型関数ボディに束縛します。`body=`はペイロードの残りをすべて取り込み、ユニオンツリーへとパースされます。 |

```ruby
%a{rigor:v1:hkt_register: uri=json::value arity=1 variance=out bound=untyped}
%a{rigor:v1:hkt_define: uri=json::value params=K
   body=nil | true | false | Integer | Float | String |
        Array[App[json::value, K]] | Hash[K, App[json::value, K]]}
module JsonOverlay
end
```

バンドルされた`json::value`の登録は`JSON.parse` / `YAML.safe_load`の戻り値判別を支えています。著作の実践的なウォークスルーはハンドブック第12章を参照してください。

**バンドルされたCSVの戻り値**。クラス`CSV`自身に対して呼び出された`CSV.read`、`CSV.readlines`、`CSV.parse`、`CSV.parse_line`は、バンドルされたオーバーライドによって応答されます。呼び出しが**off**であるのは、その引数リストに`*` splatも`...`転送も書かれておらず、かつ引数がちょうど1つか、またはちょうど2つであって第2引数がオプショナルキーを持たずすべてのキーがSymbolである閉じたハッシュシェイプ（shape）として型付けされ、`headers`キーを持たないか`headers`の値がリテラル`false`または`nil`である場合です。

| メソッド | off | その他のすべての呼び出し |
| --- | --- | --- |
| `read`, `readlines`, `parse` | `Array[Array[String?]]` | `Dynamic[top]` |
| `parse_line` | `Array[String?]` | `Dynamic[top]` |

offでない呼び出しはheadersをオンにする可能性があり、その場合Rubyは`CSV::Table`または`CSV::Row`を返します。オーバーライドはそれらを名指ししません: 固定されたシグネチャは行のフィールドを`String`と型付けしますが、`converters:`や`header_converters:`がそれを変えるため、具体的な応答はRubyが実行するプログラム上で報告を出してしまいます。

パーサが拒絶したディレクティブ ── 名前空間のない`uri=`、正でない`arity=`、アリティと一致しない`variance=`リスト、欠落した`params=`や`body=`、パース不能なボディ、認識されない`bound=` ── は、スキャンを中断（abort）することは決してなく、実行を失敗させることも決してありません。コンストラクタは未登録のままとなり、ファイル内の他のすべてのディレクティブは引き続き適用され、欠落したコンストラクタを名指す`App[<uri>, ...]`はそのバウンド（bound）を読み取ります。そうした機能低下はディレクティブを一切持たないシグネチャとそれ以外では区別がつかないため、拒絶は報告されなければなりません（MUST）: アノテーションの行においてちょうど1つの`dynamic.rbs-extended.hkt-directive-invalid` `:info`診断が報告され、これは[diagnostic-policy.md](../diagnostic-policy/) § `rbs_extended.*`で規範的です。

## フロー効果と拡張の貢献

このセクションはフロー効果バンドルの正規のセマンティクススキーマです。拡張APIドキュメント（ADR-2以降）はプラグインが貢献をパッケージ化して返す方法を説明するときにこのスキーマを参照しなければなりません（MUST）。

型仕様はスコープの直接ミューテーションではなく、ファクトを公開する拡張APIに依存します。プラグインまたは`RBS::Extended`アノテーションは以下を持つフロー効果バンドルを貢献する場合があります（MAY）:

- 正常戻り値型;
- 真値エッジファクト;
- 偽値エッジファクト;
- リターン後アサーションファクト;
- 例外または非リターン効果;
- ブロック呼び出しタイミング効果;
- レシーバー、引数、ブロック、キャプチャされたローカルのエスケープ効果;
- レシーバーと引数のミューテーション効果;
- ファクト無効化効果;
- 呼び出しによって導入される動的リフレクションメンバー;
- 貢献されたファクトと効果のprovenanceと確実性。

解析器はこれらの貢献を組み込みガードに使うのと同じ制御フロー機構を通じて適用します（[control-flow-analysis.md](../control-flow-analysis/)参照）。これにより短絡式が精密なままになります。例えば、`&&`の左辺で使われるプラグイン定義述語は右辺の解析に使われるスコープを絞り込まなければならず（MUST）、その負のファクトは`||`の右辺に流れなければなりません（MUST）。

### 貢献のマージ

貢献のマージは決定論的で解析器が所有します:

- 貢献は**provenance**を持ちます: コアRubyセマンティクス、受け付けられたシグネチャまたは`RBS::Extended`アノテーション、生成されたメタデータ、プラグインのどこから来たかを含みます。
- コアRubyセマンティクスと受け付けられたシグネチャ契約は権威があります。`RBS::Extended`、生成されたメタデータ、プラグインは互換性のあるファクトを絞り込む場合がありますが（MAY）、通常のRuby/RBS契約を弱体化または矛盾させてはなりません（MUST NOT）。下記のプラグインの動的リターンがその例外です。
- 同じターゲット、フローエッジ、効果の種類の互換性のあるファクトは合成されます。正の型ファクトは積集合を取り、負のファクトと関係的ファクトは通常のバジェットの下で蓄積され、ミューテーション、エスケープ、無効化効果は保守的に結合されます。
- 矛盾する貢献は診断です。最初優先または最後優先の挙動ではありません。Rigorは最も近い非競合権威ファクトを保持し、そのターゲットとエッジの競合する貢献を無視または弱体化すべきです（SHOULD）。
- 真値エッジと偽値エッジのファクトはエッジローカルのままです。プラグインは片側のファクトを貢献する場合がありますが（MAY）、貢献が明示的に提供するか、コア解析器が互換性のあるファクトから導出できない限り、Rigorは反対のエッジを推論してはなりません（MUST NOT）。
- プラグインの動的リターン貢献は、それが宣言されたリターンを絞り込むか矛盾するかにかかわらず、その呼び出しサイトにおける選択されたシグネチャの戻り値型を置き換えます。Rigorはその差異を競合として報告しません。プラグインはプロジェクトがロードするランタイムをモデル化しており、RBSがそれを記述していない場合があるためです。オーバーライドが意図されたものであることのチェックはプラグイン自身のテストスイートに属しており、これは計画中（[#1413](https://github.com/rigortype/rigor/issues/1413)）でまだ構築されていません（[ADR-2](../../adr/2-extension-api/) §「Amendment 2026-09-26」）。この例外は戻り値型のみを対象としています: メソッドの定義は依然として選択されたシグネチャに対してチェックされます。
- `maybe`の証拠が繰り返されても、単に数によって`yes`になることはありません。確実性は、貢献がより強い証明を提供するか、コア解析器が互換性のあるファクトからそれを導出できる場合にのみ変わります。

### 将来のターゲット

将来のターゲット文法は明確な安定性ルールによってのみ成長すべきです（SHOULD）。妥当なターゲットには以下が含まれます:

- `self`;
- 名前付きパラメータ;
- 呼び出しサイトで可視のローカル変数;
- `self.name`のようなレシーバーメンバー;
- `@name`のようなインスタンス変数;
- `config[:mode]`のようなハッシュまたはレコードキー;
- リテラルインデックスを持つタプルまたは配列要素;
- メソッドが純粋または安定していることが既知の場合、同じレシーバーのメソッド結果パス。

解析器の背後でミューテートされる可能性のあるターゲットは、アノテーションで拒否されるか、`maybe`として扱われるか、または明示的な安定性メタデータとペアにされるべきです（SHOULD）。
