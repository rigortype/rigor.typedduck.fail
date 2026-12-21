---
title: "インポートされた組み込み型"
description: "rigortype/rigor docs/type-specification/imported-built-in-types.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/type-specification/imported-built-in-types.md"
sourcePath: "docs/type-specification/imported-built-in-types.md"
sourceSha: "3588d30c72d5ab8e3056555b650cd41b2633f3ab6a7d9c3d21774cb63b717dd1"
sourceCommit: "39fb67d80b97d044312c47961a9985a312dd8eba"
sourceDate: "2026-11-12T07:26:48+09:00"
translationStatus: "translated"
sidebar:
  order: 2050
---

RigorはPHPStan、TypeScript、Pythonタイピングから、明確なRubyの意味を持つ場合にのみ型の概念をインポートします。外部の構文はデフォルトで互換性のために保存されることはありません。

この文書はリファインメント（refinement、篩型とも）と型関数のためにRigorが使用する予約済み組み込み**名前**を定義します。これらの名前を裏付ける内部形式は[rigor-extensions.md](../rigor-extensions/)にカタログ化されています。演算子形式（`~T`、`T - U`、`key_of[T]`など）は[type-operators.md](../type-operators/)にあります。

これらの名前はコメント拡張（`%a{rigor:v1:...}`）として`.rbs`に記述され、[`lib/rigor/builtins/imported_refinements.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/builtins/imported_refinements.rb)によって解析されます。文法を拡張することは、そのパーサとここにある行を同じコミットで編集することを意味します。

## 命名規則

- 予約済み組み込み**リファインメント**名は、`non-empty-string`、`positive-int`、`non-empty-array[T]`のように`kebab-case`を使用します。
- リファインメント名は絞り込まれたRubyの値ドメインを記述し、Ruby定数やRBSエイリアスとしてではなくRigor予約型名として解析されます。
- `-`文字は意図的です: Ruby定数やRBSエイリアス名では無効であるため、`non-empty-string`のような名前は視覚的かつ構文的にRigor組み込みとしてマークされます。
- Rigorは`non_empty_string`のようにリファインメント名に`lower_snake`エイリアスを追加してはなりません（MUST NOT）。それらの名前は通常のRBS型エイリアスのために利用可能なまま残されます。
- パラメータ化された**型関数**と型レベルの操作は、`key_of[T]`のように角括弧引数を持つ`lower_snake`名を使用します。
- 型関数は絞り込まれた値ドメインを直接命名するのではなく、別の型やリテラル集合を計算、投影、または変換します。
- 型関数は`-`を避けます。`-`はRigorの型構文における差分演算子でもあるためです; `int_mask[1, 2, 4]`は`int-mask[1, 2, 4]`よりも曖昧さが少なくなります。
- 互換性エイリアスは、具体的な移行または可読性の問題を解決しない限り受け入れてはなりません（MUST NOT）。
- RBS名は、それがすでに概念を表現している場合は正規のまま残ります。`bot`はボトム型です; `never`、`noreturn`、`never-return`、`never-returns`、`no-return`、`Never`、`NoReturn`を初期エイリアスとして追加してはなりません（MUST NOT）。
- 有界な数値範囲は、クラスに続いて角括弧内にRubyの範囲リテラルとして記述され（`Integer[1..10]`）、そのリテラルがカバーする正確な値を示します: `Integer[R]`は`{ x | x.is_a?(Integer) && R.cover?(x) }`です（[ADR-109](../../adr/109-ruby-native-range-notation/)）。リテラルのすべてのRuby表記が受け入れられます（`1..10`、`1...10`、`1..`、`..10`、`nil..nil`）;排他的な終端は閉じた形式に正規化され（`Integer[1...10]`は`Integer[1..9]`として表示される）、非有界な範囲は`Integer`として表示され、空の範囲（`Integer[5..1]`、`Integer[1...1]`）は`bot`に解決されるのではなく解決不能なペイロードとして拒絶されなければなりません（MUST decline）。この形式は`Builtins::ImportedRefinements`を通じて解析され、`IntegerRange`キャリアによって表示されます;これは数値クラスの範囲リファインメントであり、任意の型に適用されたジェネリクス角括弧構文ではありません（`Integer[Foo]`はそのRBSの意味を保持します）。PHPStanスタイルの`int<min, max>`は1つの非推奨ウィンドウの間、非推奨の入力エイリアスとして受け入れられ、決して表示してはなりません（MUST NOT）。

## 初期スカラーリファインメント

| Rigor型 | 意味 | RBS消去 |
| --- | --- | --- |
| `non-empty-string` | `""`を除く`String` | `String` |
| `literal-string` | ソースリテラルとリテラルのみの合成から来ることが既知の文字列。v0.0.9はすべてのオペランド自体がリテラルを持つ`String#+` / `String#*`による文字列補間`"#{...}"`を通じて、また`String#<<` / `String#concat`（その戻り値はレシーバーであるため、リテラルを持つレシーバーとリテラルを持つ引数はliteral-stringのままです）を通じてキャリア（carrier）を追跡します。 | `String` |
| `numeric-string` | 単一の完全なRuby数値リテラルであるString —— まさに、Rubyソースに書くと`Numeric`へ評価される構文。10進 / `0x` / `0o`（または先頭ゼロ） / `0b` / `0d`の整数、アンダースコアの桁区切り（`1_000`）、10進および科学的記数法のfloat（`1.5`、`1E-5`）、そして`r`の有理数 / `i`の虚数サフィックス（`1r`、`2i`）にわたり、先頭の符号は最大1つです。二重の符号（`--1`）、複数ドットのゴミ（`1.2.3`）、空白のパディング、または非ASCIIの「数字」（全角`１`、上付き`²`）は拒否されます —— Rubyのレキサーは数値リテラル内で`[0-9]`のみを受け付けます。この述語は本物のRubyパーサに委譲します。下記の基数Nの整数文字列リファインメントは、その真部分集合です。 | `String` |
| `decimal-int-string` | RigorのRuby 10進整数文字列述語が受け付けるString: オプションの先頭符号と1つ以上の10進数字、プレフィックスなし | `String` |
| `octal-int-string` | RigorのRuby 8進整数文字列述語が受け付けるString。慣習的なプレフィックス —— `0o` / `0O`または裸の先頭`0` —— を要求するため（REQUIRES）、`decimal-int-string`とは互いに素です; `"17"`のようなプレフィックスのない数字の連続はこれではなく`decimal-int-string`です | `String` |
| `hex-int-string` | RigorのRuby 16進整数文字列述語が受け付けるString。慣習的な`0x` / `0X`プレフィックスを要求します（REQUIRES）; `"ff"`のようなプレフィックスのない16進数字の連続はいかなる整数文字列リファインメントも満たしません（せいぜい`non-empty-string`です） | `String` |
| `lowercase-string` | 小文字正規化と等しいString | `String` |
| `non-lowercase-string` | 小文字正規化と等しくないString（つまり少なくとも1つの非小文字文字を含む）。`~T`の下での`lowercase-string`のペア補完 | `String` |
| `uppercase-string` | 大文字正規化と等しいString | `String` |
| `non-uppercase-string` | 大文字正規化と等しくないString。`~T`の下での`uppercase-string`のペア補完 | `String` |
| `non-numeric-string` | RigorのRuby数値文字列述語が受け付けないString。`~T`の下での`numeric-string`のペア補完 | `String` |
| `non-empty-lowercase-string` | `non-empty-string & lowercase-string` | `String` |
| `non-empty-uppercase-string` | `non-empty-string & uppercase-string` | `String` |
| `non-empty-literal-string` | `non-empty-string & literal-string` | `String` |
| `positive-int` | `0`より大きい`Integer` | `Integer` |
| `negative-int` | `0`より小さい`Integer` | `Integer` |
| `non-positive-int` | `0`以下の`Integer` | `Integer` |
| `non-negative-int` | `0`以上の`Integer` | `Integer` |
| `non-zero-int` | `0`を除く`Integer` | `Integer` |
| `Integer[1..10]` | Rubyの範囲リテラルによってカバーされる`Integer`（`positive-int`は`Integer[1..]`、`non-positive-int`は`Integer[..0]`） | `Integer` |
| `Float[0.0..1.0]` | Rubyの範囲リテラルによってカバーされる`Float`; `Float[0.0...1.0]`は終端を除外、`Float[0.0..]`は`+Infinity`を含む、`Float[0.0...Float::INFINITY]`は含まない;決して`NaN`ではない | `Float` |
| `non-nan-float` | `Float[-Float::INFINITY..]`: `NaN`を除くすべての`Float` | `Float` |
| `finite-float` | `Float[-Float::MAX..Float::MAX]`: `NaN`および無限大を除くすべての`Float` | `Float` |

正規の小文字文字列名は`lowercase-string`です;具体的な使いやすさの問題が現れない限り、`lower-string`は別のエイリアスとして受け付けてはなりません（MUST NOT）。

## 数値リファインメントのスコープ

整数リファインメントは意図的に`Integer`のリファインメントであり、すべての`Numeric`値の符号リファインメントでは**ありません**。Rubyの数値クラスは異なる等価、順序付け、昇格の挙動を持つため、Rigorは名前的数値境界を越えて`positive-int`、`negative-int`、または`non-zero-int`を一般化してはなりません（MUST NOT）。

引数なし、またはリテラル引数`10`を持つ`Integer#to_s`（および同一の値を印字する`#inspect`）は、符号に関係なくすべての`Integer`に対して`decimal-int-string`となります —— 述語の先頭の`-?`はすでに符号付き文法に及んでいるため、非有界な`Integer`レシーバーは、有界な`IntegerRange`レシーバーが依然として必要とするような符号の証明を必要としません。他のいかなる基数も、それが異なるリテラルであれ静的に不明な値であれ、`non-empty-string`にのみなります: `to_s(base)`が`""`を返すことは決してありませんが、非10進基数の数字はRigorが名指しするいかなるリファインメントも帯びていません（`255.to_s(16)`は`"ff"`であり、`hex-int-string`が期待する`0xff`リテラルではありません）。これは有界で証明可能に非負な`IntegerRange`レシーバーに対しても同様に成り立ちます: 基数10は依然として`decimal-int-string`に達しますが（符号の証明は不要 —— すべてのメンバーが`>= 0`）、基数8または16は`non-empty-string`に達し、決して`octal-int-string` / `hex-int-string`には達しません —— `to_s(base)`はそれらの述語が要求するプレフィックスを出力しないためです（[#1004](https://github.com/rigortype/rigor/issues/1004)）。

正規表現ソース認識器（[`lib/rigor/builtins/regex_refinement.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/builtins/regex_refinement.rb)）は、マッチしたキャプチャを同じように絞り込みます: 16進数字クラス本体（`\h+`、`[0-9a-fA-F]+`、`[0-9a-f]+`、`[0-9A-F]+`）または8進数字クラス本体（`[0-7]+`）はプレフィックスのない文字列（`"ff"`、`"17"`）にマッチするため、`non-empty-string`にマップされます —— `+` / 有界な`{n,}`（n >= 1）量化子が、そのマッチが構造的に保証する唯一の性質です。まったく同じ理由から、`hex-int-string` / `octal-int-string`にマップしてはなりません（MUST NOT）。POSIX数字クラス本体（`[[:digit:]]+`）も同様に`non-empty-string`にマップされ、決して`numeric-string`にはなりません: Onigmoの`[[:digit:]]`はUnicodeの10進数字（全角`１２３`）にもマッチしますが、`numeric-string`の述語はこれを拒否するためです（[#3084](https://github.com/rigortype/rigor/issues/3084)）。大文字・小文字を区別しないモード（casefold）または拡張モード（`/i`、`/x`、またはインラインの`(?i)`/`(?x)`）でコンパイルされたパターンも同じようにフォールバックします: これらのフラグだけがキュレーションされたシェイプがマッチする対象を変化させるためです —— casefoldは文字クラスをそのリファインメントを超えて広げてしまいます（`/(?<t>[a-z]+)/i`は`"ABC"`にマッチします） —— 一方、複数行モードとエンコーディングフラグ（`/m`、`/n`、`/e`、`/s`、`/u`）はナローイングを維持します（[#4064](https://github.com/rigortype/rigor/issues/4064)）。

非整数数値リファインメントには別のルールがあります:

- `Float`リテラル等価と網羅性ナローイング（narrowing）はデフォルトで拒否されます。`NaN`、無限大、符号付きゼロ、強制変換に敏感な比較はリテラルパーティションを誤って述べやすくします。Rigorはfloat比較から関係的ファクト（fact）を保持する場合があります（MAY）。
- `Float`リテラルキャリアはその`==`同値類ではなく値をピン留めします: `1.0 / 0.0`と`1.0 / -0.0`は異なるため、`0.0`と`-0.0`は別個のキャリアであり、`0.0 | -0.0`は両方のメンバーを保持します（[#1513](https://github.com/rigortype/rigor/issues/1513)）。`Complex`リテラルも各部分を同様に比較します。`NaN != NaN`であるにもかかわらずキャリアの等価性は`NaN`に対して反射的であり続けるため、`NaN`の結果が繰り返されてもユニオンメンバーが増殖することはありません。Ruby自身の`==` / `eql?`によるナローイング（`x == 0.0`）は依然としてRubyに従い、2つのゼロは等しいとみなされます。
- `Float`範囲は同じ`cover?`定義に従います（[ADR-109](../../adr/109-ruby-native-range-notation/) WD4）: `Float[R]`は`{ x | x.is_a?(Float) && R.cover?(x) }`であり、`FloatRange`キャリアによって表示され、`Float`へと消去されます。`Float[0.0...1.0]`は半開区間、`Float[0.0..]`は`+Infinity`で閉じており、`Float[0.0...Float::INFINITY]`は有限かつ非負であり、いかなる有界な範囲も`NaN`を含みません。終端はFloatまたはIntegerリテラル（`(0..1).cover?(0.5)`と同様にIntegerは強制変換される）、明記された定数`Float::INFINITY`、`-Float::INFINITY`、`Float::MAX`、`-Float::MAX`、またはその側の無限大を表す省略 / `nil`です; `(nil..nil).cover?(Float::NAN)`は真であるため`Float[nil..nil]`は`Float`自体に正規化され、空の範囲（`Float[2.0..1.0]`、`Float[1.0...1.0]`）は解決不能なペイロードとして拒絶されなければなりません（MUST decline）。同じ倍精度浮動小数点数をカバーする2つの表記は同一の型です（`Float[0.0...1.0]`は`Float[0.0..0.9999999999999999]`と等しい）;表示は書かれた終端を保持します。2つの名前は範囲のエイリアスであり、独立したNaN性リファインメントではありません: `non-nan-float`は`Float[-Float::INFINITY..]`、`finite-float`は`Float[-Float::MAX..Float::MAX]`です;表示は名前を優先します。`FloatRange`は`Float`および`Float`のis-a関係にあるものによって受け入れられます;カバーされるFloatリテラルと含まれる`FloatRange`を受け入れ、`Float`自体は決して受け入れません（`Float`は`NaN`の可能性があるため）。`Float::NAN`は`Constant`キャリアになってはなりません（MUST NOT）。
- `Float`比較ナローイング（ADR-109 WD5）は真値エッジのみをナローイングします: `x > c`および`x >= c`は閉じた`Float[c..]`へ（厳密な`(c, ∞]`よりも倍精度1つ分広い;厳密な`Float[c.next_float..]`はルールが除外された点を要求するまで延期される）、`x < c`は`Float[...c]`へ、`x <= c`は`Float[..c]`へ、`x.between?(a, b)`は`Float[a..b]`へナローイングし、それぞれより厳密な側で既存の範囲と交差します。偽値エッジは進入時の型を維持しなければなりません（MUST）。`!(x > c)`が`NaN`を許容するためです。`x.nan?`はその偽値エッジのみを`non-nan-float`へナローイングし、`x.finite?`はその真値エッジのみを`finite-float`へナローイングします。ユニオンでは、`Float`メンバーは任意の`FloatRange`メンバーを吸収し、`FloatRange`メンバーはそれが含むものを吸収するため、ガードの後の結合は1つの集合を指名します —— そして同じ吸収は同アリティのタプルまたは同一形状のハッシュシェイプの`Float`要素にも及びます（[normalization.md](../normalization/) §「メンバーの吸収」）。規範的な述語カタログは[control-flow-analysis.md](../control-flow-analysis/)です。
- `Float#to_s`（および同一の値である`#inspect`）は、レシーバーに関する有限性の証明がある場合にのみ`numeric-string`に達します: `finite-float`、両方の境界が有限な倍精度浮動小数点数である任意の`FloatRange`、または有限な`Float`リテラル（このルールではなく定数畳み込みによって直接畳み込まれる）です。`Float[0.0..]`は意図的にそのような証明では**ありません** —— その終わりのない上界は`Float::INFINITY`です —— 一方で`Float[0.0...Float::INFINITY]`は証明となります。排他的な終端によって正規境界が`Float::MAX`に落ちるためです。有限性の証明がない場合、結果は`non-empty-string`にのみなります: `Float::INFINITY`、`-Float::INFINITY`、および`Float::NAN`はすべて、Rubyの数値リテラルではない非空の文字列（`"Infinity"`、`"-Infinity"`、`"NaN"`）として印字されます。
- `Rational`は正確で順序付けられていますが`Integer`ではありません。`Rational`の将来の符号または範囲ファクトはRational固有でなければならず（MUST）、`*-int`名を再使用してはなりません（MUST NOT）。
- `Complex`はRubyでは全順序を持たないため、正、負、区間リファインメントは`Complex`に適用してはなりません（MUST NOT）。ゼロ性、実部、虚部、または大きさに関するファクトには明示的な述語またはプラグイン/RBS効果が必要です。
- 混合数値演算と比較は部分型（subtype）昇格ではなく、Rubyのメソッドディスパッチと`coerce`に従います。リファインメントは`Integer`から`Float`、`Rational`、または別の`Numeric`クラスに自動的に越境してはなりません（MUST NOT）。混合演算が既知の場合、結果型はRuby/RBS演算子シグネチャまたは信頼されたプラグインファクトに従います;そうでなければRigorは関係的または動的由来ファクトを保持し、保守的に拡幅します。

非整数数値精度は、`*-int`リファインメントの名前的数値境界を越えた静かな昇格によってではなく、将来の組み込み、信頼された述語、またはプラグインとRBS効果を通じてオプトインです。

## 初期コレクションとシェイプリファインメント

| Rigor型 | 意味 | RBS消去 |
| --- | --- | --- |
| `non-empty-array[T]` | 少なくとも1つの要素を持つ`Array[T]` | `Array[T]` |
| `non-empty-hash[K, V]` | 少なくとも1つのエントリーを持つ`Hash[K, V]` | `Hash[K, V]` |
| オプショナルキーを持つハッシュシェイプ（shape） | 既知の必須およびオプショナルキーを持つHash | 正確な場合はRBSレコード、そうでなければ`Hash[K, V]` |
| 追加キーポリシーを持つハッシュシェイプ | オープン、クローズ、または既知の値型の追加キーのみオープンなハッシュシェイプ | 正確でクローズドの場合はRBSレコード、そうでなければ`Hash[K, V]` |
| 読み取り専用ハッシュシェイプエントリー | 現在の参照を通じて読み取ることはできるが書き込むべきでないキー | エントリーのミュータビリティマーカーは消去 |
| タプルリファインメント | 固定または有界な配列位置 | 正確な場合はRBSタプル、そうでなければ`Array[T]` |
| オブジェクトシェイプ | 既知の公開メソッドまたはシングルトンケイパビリティ（capability）を持つオブジェクト | 利用可能であれば名前付きインターフェース、そうでなければ`top`または名前的ベース |

4つの空証拠リファインメント（empty-witness refinement）——`non-empty-string`、`non-zero-int`、`non-empty-array[T]`、および`non-empty-hash[K, V]`——は、それぞれのベースから1つの値（`""`、`0`、`[]`、`{}`）を除去するため、ベースがそれを受け入れ、かつ型がその値の不在を証明する場合にのみ型を受け入れます。その証明はキャリアから読み取られます: 除去された値以外のリテラル; `0`をカバーしない`Integer`範囲（`positive-int`、`Integer[-5..-1]`）;タプルのアリティ（arity）は固定されているため、非ゼロのアリティを持つタプル（`[1, 2, 3]`）;すべての要素がそのキーを保持するため、オープンかクローズドかを問わず少なくとも1つの必須キーを持つハッシュシェイプ（`{ name: 1 }`）;同じ値を除去するリファインメント（`non-empty-array[Integer]`に対する`non-empty-array[1]`）;およびその述語が除去された値を拒絶する述語リファインメント（`non-empty-string`に対する`decimal-int-string`）。ユニオンはすべてのメンバーが受け入れられる場合に受け入れられ、インターセクションはいずれか1つのメンバーが受け入れられる場合に受け入れられます —— ベースのチェックと証明の双方がそのメンバーに対して行われます。他のいかなるキャリアも証明とはならず、その値がたまたま除去された値を除外している場合でも保守的に拒絶されます。これらは除去された値と重複するため、拒絶されなければなりません（MUST）: ベース自身（`Array[Integer]`）、`0`をカバーする範囲（`non-negative-int`）、空タプルまたはクローズドな`{}`、すべてのキーがオプショナルであるハッシュシェイプ（`{ ?name: Integer }`は`{}`を保持します）、その述語が除去された値を許容する述語リファインメント（`lowercase-string`は`""`を保持します）、およびそのようなメンバーを持つ任意のユニオン。同じ規則がメソッド本体に対する`RBS::Extended`の`return:`や、呼び出しの引数に対する`param:`にも適用されるため、`non-empty-array[Integer]`の戻り値は`[1, 2, 3]`や`flag ? [1] : [2, 3]`の本体を受け入れつつ、`flag ? [1] : []`に対しては依然として`def.return-type-mismatch`を報告します。

Pythonの`TypedDict`はシェイプの正確性の語彙を提供します: 必須および非必須キー、読み取り専用エントリー、オープン、クローズド、または型付き追加キーポリシー。Rigorはそれらのアイデアをハッシュ、オプションハッシュ、キーワード引数に適用します。読み取り専用エントリーは現在の値のビューに対する静的な書き込み制限です;基礎となるRubyオブジェクトがfrozenであることを証明するものでは**ありません**。

RigorはPHPStanの`list<T>`と`non-empty-list<T>`を別個の表面型として初期にインポートしてはなりません（MUST NOT）。Ruby `Array[T]`はすでにリスト的なインデックスセマンティクスを持ちます; `non-empty-array[T]`は別のスペルを追加せずに有用なリファインメントをカバーします。

## 初期型関数と演算子

| Rigor形式 | 意味 |
| --- | --- |
| `key_of[T]` | レコード、ハッシュシェイプ、タプル、またはシェイプ的型の既知キー |
| `value_of[T]` | レコード、ハッシュシェイプ、タプル、またはシェイプ的型の既知値のユニオン（union、合併型とも） |
| `pick_of[T, K]` | キーが`K`に含まれるものに制限されたレコード/シェイプ |
| `omit_of[T, K]` | キーが`K`に含まれるエントリーが削除されたレコード/シェイプ |
| `partial_of[T]` | `T`の必須エントリーすべてを任意にしたレコード/シェイプ |
| `required_of[T]` | `T`の任意エントリーすべてを必須にしたレコード/シェイプ |
| `readonly_of[T]` | `T`の各エントリーを現在のビューで読み取り専用としてマークしたレコード/シェイプ |
| `T[K]` | タプル、レコード、オブジェクトシェイプ、またはジェネリックコンテナメタデータへのインデックスアクセス |
| `int_mask[1, 2, 4]` | `0`を含む、リストされたフラグのビットORで表現可能な整数 |
| `int_mask_of[T]` | 有限整数リテラルユニオンまたは定数由来セットから導出されたビットマスク |

`key_of[T]`は正規のスペルです。具体的なメリットがない限り、RigorはPHPStanスタイルの`key-of<T>`とTypeScriptスタイルの`keyof T`の両方を受け付けてはなりません（MUST NOT）。

これらの演算子（および差分と補完演算子）の診断表示規則は[type-operators.md](../type-operators/)で定義されています。

## 先送りまたは拒否されたインポート

以下のインポートは意図的に提供されません。各項目は将来の提案が根拠を再議論することなく単一のルールを参照できるように記録されています。

- Pythonの`Any`と`object`はRigorのスペルになってはなりません（MUST NOT）。Rigorは動的境界には`untyped`を、最大の静的値型には`top`を使います。
- Pythonの`Never`と`NoReturn`は`bot`のエイリアスになってはなりません（MUST NOT）。RBSはすでに正規のボトム型を提供しています。
- Pythonの`Protocol`、`TypedDict`、`Annotated`、`TypeGuard`、`TypeIs`、`Final`、`ClassVar`はRigor表面構文になってはなりません（MUST NOT）。それらの有用なアイデアはRBSインターフェース、Rigorシェイプリファインメント、`%a{...}`アノテーション、フロー効果、別個のシンボルまたはメンバーファクトにマッピングされます。
- Pythonの`type[C]`は構文としてインポートしてはなりません（MUST NOT）。RBSはクラスオブジェクトに対してすでに`singleton(C)`を使います;将来の`instance_type[T]`投影はRubyファクトリーAPIを中心に設計すべきです。
- `int`が`float`または`complex`に代入可能のようなPythonの数値昇格は直接インポートしてはなりません（MUST NOT）。Ruby数値挙動はRubyクラスとRBSシグネチャからモデル化されます。
- `class-string`、`interface-string`、`trait-string`、`enum-string`は先送りです。RubyはクラスとモジュールオブジェクトをDirectに渡すことができ、RBSはクラスオブジェクトにすでに`singleton(C)`を持ちます。
- PHPStanの`new`のような型操作は将来の候補として残りますが、クラス名文字列ではなくRubyクラスオブジェクトを中心に設計されなければなりません（MUST）。例えば、将来の`instance_type[T]`はファクトリーAPIがその精度を必要とするときにクラスオブジェクトによって作成されたインスタンス型を投影できます。
- Rubyではすべての`String`値が真値であるため、`non-falsy-string`と`truthy-string`は追加してはなりません（MUST NOT）。
- `non-decimal-int-string`は初期に名前付き組み込みになってはなりません（MUST NOT）; `String - decimal-int-string`を使ってください。
- `empty`、`empty-scalar`、`non-empty-scalar`、`non-empty-mixed`のようなPHPの真偽性指向型は直接インポートしてはなりません（MUST NOT）。Rigorは`false | nil`フローファクトと明示的なコレクション/文字列リファインメントでRubyの真偽性をモデル化します。
- `Exclude`、`Extract`、`NonNullable`は初期に表面エイリアスとしてインポートしてはなりません（MUST NOT）。Rigorはそれらを`T - U`、`T & U`、`T - nil`として表現します。オプトインの`rigor-typescript-utility-types`プラグイン（[ADR-13](../../adr/13-typenode-resolver-plugin/)を参照）は、これらのTypeScript正準名を同じコア演算子に解決されるプラグイン提供語彙として登録してもよい（MAY）。
- TypeScriptのユーティリティまたはマッピング型エイリアス（`Partial`、`Required`、`Readonly`、`Pick`、`Omit`、`Record`、`Parameters`、`ReturnType`、`InstanceType`）は初期にRigor表面形式としてインポートしてはなりません（MUST NOT）。シェイプ射影系（`Partial`、`Required`、`Readonly`、`Pick`、`Omit`）は、上記表に従いコアの正準Rigor型関数（`partial_of[T]`、`required_of[T]`、`readonly_of[T]`、`pick_of[T, K]`、`omit_of[T, K]`）を持つ;`Record<K, V>`はRBSの`Hash[K, V]`で既に表現可能。TypeScript正準スペルは[ADR-13](../../adr/13-typenode-resolver-plugin/)に従いオプトインの`rigor-typescript-utility-types`プラグインを通じて提供され、各TS名を解析時にマッチするRigorコア演算子に変換する。関数型射影（`Parameters`、`ReturnType`）とクラス射影系（`InstanceType`）は、対応するコア演算子（`params_of[F]`、`return_of[F]`、`instance_type[C]`）がランディングするまで先送り。
