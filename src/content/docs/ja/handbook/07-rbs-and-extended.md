---
title: "RBSと`RBS::Extended`"
description: "rigortype/rigor docs/handbook/07-rbs-and-extended.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/07-rbs-and-extended.md"
sourcePath: "docs/handbook/07-rbs-and-extended.md"
sourceSha: "4235a9cce1f47f6f687f20c92c7c2f61318dabf24d4fe5ebc50795d939a54750"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1007
---

Rigorの推論が型を証明できないとき、次の逃げ道はRBS（Rubyのシグネチャ言語）です。RBSが求める精密な契約（contract）を表現できないとき、`RBS::Extended`がその上に小さなアノテーション表面を追加します。

## RBSが必要なとき

以下の場合にRBSファイルが必要になるでしょう:

- メソッドの戻り値型が、Rigorのバンドルされたstdlibがカバーしていない外部gemに依存している。
- 不正な引数に対して`call.argument-type-mismatch`を発火させたい（インソース`def`はパラメータ契約を強制しません; RBS宣言メソッドのみが強制します）。
- 本体の推論された戻り値が宣言された戻り値からずれたときに`def.return-type-mismatch`を発火させたい。
- 別のRBS対応ツール（Steep、ruby-lsp）が同じファイルを読むことになる。

プロジェクトのプライベートメソッドが短く、Rigorがすでに正しい戻り値型を推論している場合や、すでにシグネチャを持つメソッドをラップしている場合は、RBSは**不要**でしょう。

## 最初のシグ

新しいプロジェクトで:

```text
my-app/
├── lib/
│   └── slug.rb
└── sig/
    └── slug.rbs       # ← あなたのシグ
```

```ruby
# lib/slug.rb
class Slug
  def normalise(id)
    id.downcase.gsub(/\s+/, "-")
  end
end
```

```ruby
# sig/slug.rbs
class Slug
  def normalise: (String) -> String
end
```

`.rbs`ファイルを`sig/`に置けばRigorが自動的に拾います（`signature_paths`はデフォルトで`sig/`を自動検出します）。その後`Slug.new.normalise(42)`を呼び出すと`call.argument-type-mismatch`が発火します。

## RBSシェイプが広すぎるとき

`Slug#normalise`は常に非空の小文字文字列を返しますが、RBSは`String`としか言っていません。より狭い契約を表現するために`RBS::Extended`アノテーションを付けます:

```ruby
class Slug
  %a{rigor:v1:return: non-empty-lowercase-string}
  def normalise: (String) -> String
end
```

これで:

```ruby
s = Slug.new.normalise("Hello World")
# s: non-empty-lowercase-string
s.empty?            # Constant<false>  — proven
s.size              # positive-int     — proven
s == "hello-world"  # bool — equality narrowing applies
```

`.rbs`ファイルは有効なRBSのままです ── `%a{...}`は標準のRBSアノテーション構文なので、Steep、TypeProf、ruby-lspはコメントとして扱い、Rigorはリファインメント（refinement、篩型とも）として読み取ります。

## ディレクティブ文法

メソッド単位のディレクティブは7つあり、その事実が*いつ*適用されるかで分かれます: `return:`と`param:`はシグネチャそのものを型付けし直し、`predicate-if-true` / `predicate-if-false`は分岐エッジをまたいで変数をナローイング（narrowing）し、`assert` / `assert-if-true` / `assert-if-false`は呼び出しが返った後に変数をナローイングします。それぞれは`def`の上に置く`%a{rigor:v1:…}`アノテーションで、任意の順序で重ねられます。

完全なディレクティブ表は[マニュアル: RBS::Extendedアノテーション](../../manual/16-rbs-extended-annotations/#メソッド単位のディレクティブ)を、規範的なマージ・競合ルールは[`docs/type-specification/rbs-extended.md`](../../type-specification/rbs-extended/)を参照してください。

## リファインメント名

完全なカタログは[`docs/type-specification/imported-built-in-types.md`](../../type-specification/imported-built-in-types/)にあります。短いリファレンス:

| ファミリー | 名前 |
| --- | --- |
| 空/非空 | `non-empty-string`、`non-empty-array[T]`、`non-empty-hash[K, V]` |
| 整数範囲 | `positive-int`、`non-negative-int`、`negative-int`、`non-positive-int`、`non-zero-int`、`Integer[min..max]` |
| Float範囲 | `Float[0.0..1.0]`、`Float[0.0...1.0]`、`Float[0.0..]`、`non-nan-float`、`finite-float` |
| 文字列述語 | `lowercase-string`、`uppercase-string`、`numeric-string`、`decimal-int-string`、`octal-int-string`、`hex-int-string`、`literal-string` |
| ペアになった補完 | `non-lowercase-string`、`non-uppercase-string`、`non-numeric-string` |
| 合成 | `non-empty-lowercase-string`、`non-empty-uppercase-string`、`non-empty-literal-string` |
| シェイプ射影 | `pick_of[T, K]`、`omit_of[T, K]`、`partial_of[T]`、`required_of[T]`、`readonly_of[T]` ── [第4章 §「新しいシェイプを派生させる」](../04-tuples-and-shapes/#deriving-new-shapes--pick_of--omit_of--partial_of--required_of--readonly_of)を参照。 |

## 適合を宣言する: `conforms-to`

`class`または`module`宣言に`conforms-to`を付けて、名前付きの構造的インターフェースを満たすことを表明します:

```ruby
%a{rigor:v1:conforms-to _RewindableStream}
class MyBuffer
  def read: (Integer) -> String
  def rewind: () -> void
end
```

`MyBuffer`が必須メソッドを欠いている場合、Rigorは`rbs_extended.unsatisfied-conformance`を報告します。暗黙的な構造的チェックはインターフェース型付けされたパラメータに値が渡される箇所でのみ実行されるため、`conforms-to`を使うとライブラリは呼び出し元を待たずに構造的契約を事前に表明できます。[マニュアル: `conforms-to`](../../manual/16-rbs-extended-annotations/#conforms-to-チェック付きの構造的契約)を参照してください。

## メソッドが*何をするか*を制限する: エフェクトエンベロープ

メソッドの副作用を制約することもできます:

```ruby
class UserRepository
  %a{rigor:v1:effect io.db}
  def find: (Integer) -> User

  %a{pure}
  def slug: (String) -> String
end
```

`%a{rigor:v1:effect io.db}`はメソッドをデータベースのエフェクトに限定し、`%a{pure}`（標準のRBS/Steep構文）は観測可能な副作用がないことを宣言します。どちらも、決して外に出ないローカルに確保されたオブジェクトの変更は許容します。

ペイロードは[effect-labels.md](../../type-specification/effect-labels/)から取ったラベルのカンマ区切りリストです。`class`や`module`にアノテーションを置くとそのすべてのメソッド（再オープンや`attr_writer`を含むが、サブクラスは除く）に適用され、メソッド単位のアノテーションがそれを上書きします。

エンベロープはメソッドの推移的な呼び出しグラフをカバーします。`find`がヘルパー経由でHTTP呼び出しに到達する場合、RigorはRubyの`def`上で完全な呼び出しチェーンを報告します:

```text
lib/user_repository.rb:12: warning: Method UserRepository#find
performs io.network.http (Net::HTTP.get via PaymentGateway#charge),
but is declared %a{rigor:v1:effect io.db} at sig/repo.rbs:3,
so io.network.http exceeds the envelope.
```

Rigorは未解決の呼び出しから疑わしいエフェクト（「and possibly more」）を報告することは決してありません。エフェクトチェックはデフォルトでオンになっています;診断なしで[`rigor effects`](../../manual/02-cli-reference/#rigor-effects)の報告を保つには`effects.check: false`を、収集自体を無効にするには`effects: false`を設定してください。

既知のラベルの綴りを間違えると、そのタグは無制限のままになり（偽陽性を避けるため）、最も近い一致を伴って[`effect.unknown-label`](../../manual/04-diagnostics/#rule-effect-unknown-label)が報告されます;既知のラベルに似ていない未知の語は沈黙のままなので、独自のルートを定義できます。

## 実例

### アサーションゲートと否定

```ruby
class Validator
  %a{rigor:v1:assert x is non-empty-string}
  def assert_non_empty: (String x) -> void
end
```

```ruby
def configure(host)
  Validator.new.assert_non_empty(host)
  # host: non-empty-string after this call
  host.size   # positive-int — proven
end
```

ペイロードは`~T`で否定でき（たとえば`%a{rigor:v1:assert x is ~nil}`）、`self`経由でレシーバーをターゲットにできます（`%a{rigor:v1:assert self is Connected}`）。PHPDocの`@phpstan-assert`を知っているなら、[付録: PHPStanから来た人へ](../appendix-phpstan/#phpstan-assertファミリー)のマッピングを参照してください。

### 型述語

```ruby
class Range
  %a{rigor:v1:predicate-if-true value is Integer}
  def integer?: (untyped value) -> bool
end
```

```ruby
def double_if_int(value)
  if (1..10).integer?(value)
    # value: Integer  in the truthy branch
    value * 2
  else
    value
  end
end
```

### パラメータオーバーライド

```ruby
class FileLoader
  %a{rigor:v1:param: path is non-empty-string}
  def load: (String path) -> String?
end
```

`param:`は呼び出しサイトをチェックし（ランタイムで穏やかに`nil`を返すとしても、`FileLoader.new.load("")`は`call.argument-type-mismatch`を発火させます）、メソッド本体の内側でパラメータをナローイングします。

## アノテーションの置き場所

`.rbs`ファイル内の`def`の上に`RBS::Extended`アノテーションをグループ化します:

```ruby
class Slug
  %a{rigor:v1:return: non-empty-string}
  %a{rigor:v1:param: id is non-empty-string}
  def normalise: (String id) -> String
end
```

メソッド型と同じ行のインラインRBSコメントとして**`.rb`ファイル内に**書くこともできます:

```rb
class Slug
  #: %a{rigor:v1:return: non-empty-string} (String id) -> String
  def normalise(id) = id.strip
end
```

`%a{}`は標準のインラインRBS構文なので、インラインRBSリーダーはすべての`RBS::Extended`ディレクティブ（`%a{pure}`や`%a{rigor:v1:effect …}`を含む）を、あたかも`sig/`に存在するかのように生成されたシグネチャにコピーします。独立行の`# @rbs %a{…}`は`rbs-inline` gemの構文です: デフォルトの組み込みリーダーは注意を出してこれをドロップし、`reader: rbs-inline`がこれを読み取ります（下記参照）。

Rigorには抑制用の`# rigor:disable` / `# rigor:disable-file`以外の独自コメント方言はありません。

## RubyソースへのインラインRBS: `rigor-rbs-inline`プラグイン

バンドルされたプラグインを使うと、`rbs`と[rbs-inline](https://github.com/soutaro/rbs-inline)のインラインRBS構文を使って、`.rb`ファイル内の`def`の直上にメソッド型を直接書けます:

```rb
class AscDesc
  # @rbs asc_or_desc: :asc | :desc
  def ascdesc(asc_or_desc)
    asc_or_desc
  end
end

AscDesc.new.ascdesc(:bad)
# => error: argument type mismatch at parameter `asc_or_desc' of
#    `ascdesc' on AscDesc: expected :asc | :desc, got :bad
```

`# @rbs name: T`、`#: () -> T`、`# @rbs return: T`、属性`#:`キャスト、および`# @rbs @ivar: T`はすべてRigorのRBS環境に自動的に流れ込みます ── `# rbs_inline: enabled`マジックコメントは不要です（`# rbs_inline: disabled`でファイルをオプトアウトできます）。

デフォルトでは、Rigorは`rbs` 4.1以降に組み込まれたインラインRBSパーサを使用します。`rbs-inline` gemのみがサポートする構文（`# @rbs generic`、`# @rbs!`、`# @rbs inherits`、`# @rbs override`、独立行の`# @rbs %a{…}`）は、`rbs-inline`をインストールして以下を設定しない限り、`source-rbs-annotation-not-honoured`という注意を出してドロップされます:

```yaml
# .rigor.yml
plugins:
  - gem: rigor-rbs-inline
    config:
      reader: rbs-inline
```

2つのレイヤーの違いに注意してください: `# @rbs`および`#:`コメントは通常のRBSに転写される上流インラインRBS構文であるのに対し、`%a{rigor:v1:…}`ディレクティブは`.rbs`ファイルまたは`.rb`ファイル内のインラインRBS `#:` / `# @rbs %a{...}`コメント内に配置できるRigor固有の`RBS::Extended`アノテーションです。

主なエッジケース:

- **トップレベル`def`**: インラインアノテーションを有効にするには、メソッドを`class`または`module`でラップします。
- **パース失敗**: `source-rbs-synthesis-failed`（`:info`）として表面化し、穏やかにフォールバックします。
- **`sig/`との重複**: 一方が他方をリファインする場合（`Symbol`対`:asc | :desc`）、より精密な方が静かにバインドします。矛盾する場合（`String`対`Integer`）、`.rbs`が勝ち、Rigorは`rbs.contradicting-signature`を報告します。Rigorが判別できない場合は、`.rbs`が勝ち、`source-rbs-annotation-not-honoured` `:info`の注意が出ます。

完全なプラグインオプションは[`docs/manual/plugins/rigor-rbs-inline.md`](../../manual/plugins/rigor-rbs-inline/)にあります。

## `untyped`へのフォールバック

シグネチャにRBSが表現できない型が含まれる場合、`untyped`を使用します:

```ruby
def deserialize: (String) -> untyped
```

Rigorは`untyped`レシーバーに対して沈黙を保ちます。これは真に動的な境界（`eval`、デシリアライズ、プラグインエントリーポイント）のために取っておいてください。

## RBSが助けにならないとき: プラグインの逃げ道

メソッドの戻り値型が**ランタイムでの引数のシェイプに依存する**場合（`Lisp.eval([:+, 1, 2])`対`Lisp.eval([:<, 1, 2])`）、どのRBSシグネチャもそれを表現できません。それがプラグインのためのものです ── [第9章](../09-plugins/)と[examples/](https://github.com/rigortype/rigor/blob/master/examples/README.md)を参照してください。

## 次に読むもの

第8章は診断を読むことについてです ── 各ルールファミリーが何を主張するか、期待していないときになぜ1つが発火するか、そして静かにしたいときにどのレイヤーに手を伸ばすか。
