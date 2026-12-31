---
title: "`rigor sig-gen`でRBSを生成する"
description: "rigortype/rigor docs/handbook/11-sig-gen.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/11-sig-gen.md"
sourcePath: "docs/handbook/11-sig-gen.md"
sourceSha: "6dc404ffb2585eff479fffa1536b274da1f5ffc49d58acfbe5d08e0dd4ccb496"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-24T20:39:50+09:00"
translationStatus: "translated"
sidebar:
  order: 1011
---

`rigor check`がコードに満足しているのに`sig/`がまだほぼ空のとき、`rigor sig-gen`はRigorが推論したシグネチャをRBSとして発行し、Steep、IDEのツールチップ、および下流の消費者がRigorの見ているものを見えるようにします。

## 使いたくなる場面

- RBSカバレッジがゼロのRubyプロジェクトを引き継ぎ、`rbs prototype rb`よりも正確な出発点が欲しい。
- メソッドを追加し、シグネチャを手で打ち直すことなく対応する`.rbs`ファイルを更新したい。
- 既存のRBSが`() -> Numeric`と宣言している一方でRigorが`() -> Integer`を証明しており、レビューしてより厳密な戻り値を適用したい。

`sig-gen`は、ソースコードに表れていない意図を捉える手書きのRBSを置き換えるものでは**ありません** ── たとえば、現在の呼び出し元がたまたま`String`しか渡していないときの`_ToStr`パラメータ契約（contract）などです（[`--params`ポリシー](#--paramsポリシー)を参照）。

## 初回の実行

`lib/calc.rb`が次のように与えられ、

```ruby
class Calc
  def add(a, b)
    "sum"
  end

  def greet(name)
    "hi"
  end
end
```

`sig/`が空のとき、`rigor sig-gen`はディスクに触れることなくRBSの提案を出力します:

```text
$ rigor sig-gen
# lib/calc.rb
class Calc
  # [new]
  def add: (untyped, untyped) -> String
  # [new]
  def greet: (untyped) -> String
end
```

## 出力モード

| モード | 動作 |
| --- | --- |
| `--print`（デフォルト） | 提案されたRBSをソースファイルとクラスでグループ化してstdoutに出力。 |
| `--diff` | 既存の宣言と推論された綴りを比較する統一スタイルのdiffを表示。読み取り専用。 |
| `--write` | 提案を`signature_paths`（デフォルト`sig/`）内に適用。ファイルを作成し、新しいメソッドを挿入し、新しいクラスブロックを追加。 |
| `--check` | `--write`をドライランし、何かが変更されるか拒絶される場合に`1`で終了。 |

4つのフラグは相互に排他的です。`--write`は`signature_paths`配下のファイルのみを変更します;それ以外のものは`skipped_outside_sig_root`として報告されます。

### CIで`sig/`を最新に保つ

`--check`は鮮度ゲートです:

```sh
rigor sig-gen --check lib
```

何も変更がないときは`0`（`sig/ is up to date`）で終了し、`--write`がファイルを作成・更新する場合やメソッドを拒絶する場合（`sig.skipped.inline-differs`）は`1`で終了します。`--write`は`--overwrite`が指定されない限り`tighter-return`の更新を辞退するため、`--check`がそれらをフラグするのは`--check --overwrite`が渡されたときのみです。`--check`には常に`--write`で使うのと同じ`--params`および`--effect-envelopes`フラグを渡してください。

## 分類モデル

`rigor sig-gen`が考慮するすべてのメソッドは、6つの状態のいずれかに着地します:

| 分類 | 意味 |
| --- | --- |
| `new-file` | レシーバークラスを宣言するRBSファイルがない。 |
| `new-method` | RBSファイルがクラスを宣言しているが、このメソッドは宣言していない。 |
| `tighter-return` | 既存のRBSがメソッドを宣言しており、推論された戻り値が宣言された戻り値の真の部分型（subtype）である。 |
| `inline-overwrite` | `--overwrite`下: `sig/`宣言が不一致であるインライン`# @rbs` / `#:`メソッドが、インラインのもので置き換えられる。 |
| `equivalent` | 提案するものは何もない（同一/より広い/無関係な戻り値、`void`戻り値、オーバーロードされた宣言、`alias`、またはすでに宣言済みの`initialize`）。 |
| `skipped` | 以下の`sig.skipped.*`理由のいずれかにより対象外。 |

主な`sig.skipped.*`理由（stderrサマリーでは理由ごとに、`--format=json`では行ごとに一覧表示されます）:

- `sig.skipped.untyped-return`: 本体が`Dynamic[top]`と型付けされる;`untyped`の発行はノイズになるため。
- `sig.skipped.user-authored`: `--overwrite`が設定されておらず、既存の宣言が置き換えられることになるため。
- `sig.skipped.inline-declared`: `.rigor.yml`で`sig_gen.inline_declared: skip`が設定されており、メソッドがインライン宣言されているため。
- `sig.skipped.inline-generic-class` / `sig.skipped.generic-reopening`: クラスがインラインでジェネリックである（または読み込まれたRBSで境界付き／デフォルト付きの型パラメータを持つ）にもかかわらず、`sig/`がまだ一致するヘッダーを宣言していないため。
- `sig.skipped.inline-not-read` / `sig.skipped.inline-import-unresolved`: インラインリーダーがアノテーションをドロップしたか、`# @rbs use`インポートを解決できなかったため。
- `sig.skipped.inline-differs`: インライン宣言と`sig/`宣言が一致しない（`--write`および`--check`は`1`で終了）。
- `sig.skipped.overridden-bot` / `sig.skipped.abstract-method` / `sig.skipped.template-method`: 本体が`bot`（決して戻らない）と型付けされるが、メソッドがオーバーライド（override）されている、`NotImplementedError` / `Abstract…`を発生させる、またはオーバーライド／抽象メソッドにディスパッチしているため。
- `sig.skipped.top-level-def`: 素のトップレベル`def`（private `Object`メソッド）; JSONには記載されるが`sig/`には書き込まれない。
- `sig.skipped.uncertain-module-function`: `module_function`と`def`の間の条件付き可視性（visibility）。
- `sig.skipped.platform-guarded`: 別の定義または`bot`スタブとともに`RUBY_ENGINE` / `RUBY_PLATFORM` / `defined?`ガード下で定義されているため。
- `sig.skipped.non-utf8-name`: 宣言にUTF-8テキストではない名前（別の`coding:`を持つソースファイルに由来するメソッド、パラメータ、またはそれを囲むクラスやスーパークラスなど）が含まれることになるため。`.rbs`ファイルはこれを保持できません。
- `sig.skipped.unrenderable-rbs`: Rigorが無効なRBSをレンダリングし、壊れた`.rbs`ファイルを書き込む代わりにその行をドロップしたため（Rigorのバグとして報告してください）。

### より厳密な戻り値は宣言されたパラメータを保持する

`tighter-return`は戻り値型のみを置き換え、可視性、アノテーション、型パラメータ、パラメータリスト、およびブロックを保持します:

```text
$ rigor sig-gen --diff lib/c.rb
--- lib/c.rb: C#m
- def m: (Integer x) -> untyped
+ def m: (Integer x) -> Float
```

先祖でのみ宣言されているメソッドは、子自身のクラスに`untyped`パラメータを持つ新しいオーバーライドを受け取ります。オーバーロードされた宣言（`def m: (A) -> B | (C) -> D`）、ローカルの`alias`宣言、およびすでに宣言済みの`initialize`メソッド（`--params=observed`下で`untyped`スロットを埋められる場合を除く）はそのまま残されます。

既存のシグネチャが`-> untyped`を宣言しているとき、リテラル戻り値はそのクラスに拡幅され（`1` → `Integer`、`true`/`false` → `bool`、`[1, "a"]` → `[Integer, String]`）、`nil`のみの本体はサブクラスを壊さないよう`untyped`のままになります。同様に、`-> void`およびより広い宣言済み戻り値（`"bot"`に対する`-> String`など）が`sig-gen`によってナローイング（narrowing）されることはありません。

## インライン宣言されたメソッド

メソッドが`# @rbs`または`#:`アノテーションを持つとき、`sig-gen`はその上から推論するのではなく、あなたが書いた契約を`sig/`にコピーします:

```ruby
class Greeter
  # @rbs name: String
  # @rbs return: String
  def greet(name) = "Hello, #{name}"

  #: () -> Integer
  def count = 1

  # @rbs num: Float
  def pair(num) = [num, num.to_s]
end
```

```text
$ rigor sig-gen
# lib/greeter.rb
class Greeter
  # [new]
  def greet: (String name) -> String
  # [new]
  def count: () -> Integer
  # [new]
  def pair: (Float num) -> [Float, String]
end
```

`count`は`Integer`（書かれた意図）のままになり、`pair`は書かれた`Float`パラメータを保持し本体から`[Float, String]`を推論します。`initialize`は常に`-> void`として書き込まれます。

インライン宣言と`sig/`宣言の両方が存在し型として一致するとき、`sig-gen`は沈黙します。一致しないとき、`sig-gen`はそのメソッドを拒絶し（`sig.skipped.inline-differs`）`1`で終了します:

- インライン宣言を保持するには、`--write --overwrite`で再実行します（`sig/`のメンバーを丸ごと置き換えます）。
- `sig/`を保持するには、インラインコメントを更新または削除します。

`signature "sig"`と並行して`inline: true`でSteepを実行している場合は、インライン宣言されたメソッドをスキップすることで重複定義を避けられます:

```yaml
sig_gen:
  inline_declared: skip
```

## `--params`ポリシー

`--params=POLICY`はパラメータ型の出力方法を制御します:

| ポリシー | 動作 |
| --- | --- |
| `untyped`（デフォルト） | すべてのパラメータに`untyped`を出力し、パラメータ契約を寛容かつあなたの制御下に保つ。 |
| `observed` | `--observe=PATH...`（デフォルトは`test_paths:`、または`spec/` / `test/`）配下の呼び出しサイトから引数の型を収集し、リテラルをそのクラスに拡幅してユニオン（union、合併型とも）を出力する。 |
| `observed-strict` | 将来のケイパビリティ（capability）ロール拡幅（`_ToStr`、`_ToS`、…）のために予約済み。現在は使用法エラー。 |

Rigorはデフォルトで`untyped`にすることで、既存のテスト呼び出しがメソッド本体が実際にサポートするよりも狭いパラメータ契約を誤って凍結しないようにしています。呼び出し元から観察されたユニオンを`sig/`に書き込みたいときに`--params=observed`をオプトインしてください。

### RSpecとMinitestの観察

`--params=observed`下では、`sig-gen`は`rigor-rspec`がインストールされていなくても一般的なRSpecバインディング（`RSpec.describe Foo`、`describe Foo`、`subject`、`let` / `let!`、`before { @ivar = ... }`、`described_class.new`）を認識します:

```ruby
RSpec.describe Calc do
  subject { Calc.new }         # :subject → Calc をバインド
  let(:other) { Calc.new }     # :other   → Calc をバインド
  before { @calc = Calc.new }  # @calc    → Calc をバインド

  it "..." do
    subject.greet("Alice")     # 観察: Calc#greet は String を受け取る
    other.greet("Bob")         # 観察: 同上
    @calc.greet("Carol")       # 観察: 同上
    described_class.new.add(1, 2)  # 観察: Calc#add は Integer, Integer を受け取る
  end
end
```

`test/`配下のMinitestスイートでは、`setup`内で代入されたレシーバーは`Foo | nil`として読み取られます;`nil`が応答しないメソッドへの呼び出しは依然として`Foo`として観察されます。

## エフェクトアノテーションの出力

`.rigor.yml`に`effects:`ブロックがあるとき、`sig-gen`は観測可能な副作用がないことが証明されたメソッドの上に`%a{pure}`を出力します:

```ruby
class Label
  def render
    parts = []
    parts << "a"
    parts.join
  end
end
```

```text
$ rigor sig-gen
# lib/label.rb
class Label
  # [new]
  %a{pure}
  def render: () -> String
end
```

エフェクトを持つメソッドに対して`%a{rigor:v1:effect io.db, nondeterministic.time}`のようなラベル付きエンベロープも出力するには、`--effect-envelopes`を渡してください。

誤った契約を出力するのを避けるため、`sig-gen`は以下の場合にエフェクトアノテーションを保留します:

- 到達可能な呼び出しのいずれかを解決できなかったとき（`sig.effect.withheld-non-exhaustive`）。
- `effects.tolerated:`がエフェクトを隠したためにのみメソッドがクリーンであるとき（`sig.effect.withheld-tolerated`）。
- 呼び出し先にエフェクト記述がないとき（`sig.effect.withheld-unclaimed-callee`）。
- メソッドまたはクラスがすでに作成済みのエンベロープを持っているとき（`sig.effect.withheld-declared`）。
- `--write`下で対象の宣言がすでにアノテーションを持っているとき（`sig.effect.left-unreadable`）。

## 型エイリアスとメソッド形状

**プロジェクトの型エイリアス**: 生成された型が、囲む名前空間内の自身の`sig/`で宣言された非ジェネリックなユニオン`type`エイリアスの正確なメンバー集合と一致するとき、`sig-gen`は長いユニオンを出力する代わりに絶対エイリアス名（例: `::MyApp::status`）へたたみ込みます。core、stdlib、gem、プラグインのエイリアスが置換されることはありません。

**サポートされる形状**:

- 任意のパラメータ形状（オプション、rest、キーワード、`...`、`&block`（`?{ (*untyped) -> untyped }`として出力））を持つインスタンスメソッド（`def foo`）。
- シングルトンメソッド（`def self.foo`および`class << self`）。
- リテラルシンボル引数を伴う`attr_reader`、`attr_writer`、`attr_accessor`（`def name: () -> T`として出力;既存の短縮形`attr_*`宣言はユーザー作成として扱われる）。
- core/stdlibクラスの空のサブクラス（`class MyHash < ::Hash[untyped, untyped]`）、および囲むモジュールによってシャドウされている場合の`::`アンカー付きの名前。

**未対応**: `define_method(:name) { ... }`、`def`なしの`Data.define`生成リーダー、本体が`Dynamic[top]`と型付けされるメソッド。

## 安全性と`--diff`のレビュー

`--write`は最初の`signature_paths`エントリー配下に新しい`.rbs`ファイルを作成し、既存クラスの閉じ`end`の前に新しいメソッドを挿入し（触れられていない行は逐語的に保持）、`--overwrite`なしでは`attr_*`宣言や既存メソッドを変更しません。

`--write --overwrite`を実行する前には必ず`--diff`をレビューしてください。`tighter-return`が既存のRBSが宣言しているユニオンメンバーを落としている場合（`T | nil → T`や`false | true → true`など）は、早期リターンや分岐パスでの推論が不完全である兆候として扱い、既存のシグネチャを保持してください。
