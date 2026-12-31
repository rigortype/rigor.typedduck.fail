---
title: "rigor-rbs-inline"
description: "rigortype/rigor docs/manual/plugins/rigor-rbs-inline.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-rbs-inline.md"
sourcePath: "docs/manual/plugins/rigor-rbs-inline.md"
sourceSha: "62c3051a7a6caa32f5f75303f5d0f6c000efceaf2bc242bd3572d9ba10db0f4b"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-31T02:16:23+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

Rubyソース内の[rbs-inline](https://github.com/soutaro/rbs-inline)形式のコメント（`# @rbs name: T`、`#: () -> T`、`# @rbs return: T`、`# @rbs!`、…）を取り込み、合成されたRBSを解析環境に供給します（[ADR-32](../../../adr/32-rbs-inline-comment-ingestion/)）。

`rigortype`にバンドルされて出荷され、リーダーが利用可能なときはいつでも自動的に有効化されます（デフォルトでは`rbs` 4.1+組み込みパーサ、古い`rbs`では`rbs-inline` gem;[ADR-93](../../../adr/93-default-rbs-inline-ingestion/)、[ADR-141](../../../adr/141-builtin-inline-rbs-reader-default/)）。設定するか`enabled: false`を設定する場合にのみ`plugins:`の下に列挙してください。

> **完全なガイド:** [ハンドブック第7章 — RBSとExtended](../../../handbook/07-rbs-and-extended/) §「Rubyソース内のインラインRBS」。

## 何をするか

アノテーション付きのファイルはマジックコメントなしで自動的に読み取られます（ファイル単位でオプトアウトするには`# rbs_inline: disabled`）:

```ruby
class AscDesc
  # @rbs asc_or_desc: :asc | :desc
  def ascdesc(asc_or_desc) = asc_or_desc
end

AscDesc.new.ascdesc(:bad)   # error: 引数の型の不一致 — :asc | :desc を期待したが :bad だった
```

合成されたRBSはコンテンツSHA、プラグインのバージョン／設定、`rbs` / `rbs-inline`のバージョン、およびリーダーによってファイルごとにキャッシュされます。

| ルール | 重大度 | 発火するとき |
| --- | --- | --- |
| `plugin.rbs-inline.source-rbs-synthesis-failed` | info | リーダーがファイルのパースに失敗した;インラインRBSなしにフォールバック |
| `plugin.rbs-inline.source-rbs-annotation-not-honoured` | info | アノテーションはパースされたが何も寄与しなかった（曖昧な`sig/`重複、未サポートの`module-self`綴り、パース不能な`#:` / 同一行`%a{}` / `@rbs name:`、未認識の`@rbs-*`タグ、読み取れない`@extrbs`、または`reader: builtin`でドロップされた構文） |
| `plugin.rbs-inline.load-error` | warning | 利用可能なリーダーがない（`rbs-inline` gemなしの`reader: rbs-inline`または`rbs` < 4.1）;設定ファイルで1回報告 |
| `rbs.coverage.inline-rbs-dropped` | warning | ファイルのレンダリングされたRBSがパースに失敗するか別のソースと衝突した;ファイル全体のインラインRBSをドロップ |
| `rbs.contradicting-signature` | error | インライン宣言が同じメソッドの`sig/`と矛盾する、またはインラインの`%a{rigor:v1:…}`リファインメントが自身の宣言型と互いに素である |

## 優先順位

メソッドが`sig/`とインラインの**両方**で宣言されている場合、Rigorは位置ごとに比較します（ファイル内の他のアノテーションは引き続きバインドします）:

- **一方が他方をリファインする:** `.rbs`メンバーが可視性やアノテーション（`rigor:v1:*`、`%a{pure}`）を失わない限り、狭い方の型が黙ってバインドします（例: `Symbol`に対して`:asc | :desc`、`String`に対して`non-empty-string`、`untyped`に対して`void`）。同一のコピー（`rigor sig-gen --write`が書いたものなど）は沈黙します。
- **両者が矛盾する:** `sig/`の行で[`rbs.contradicting-signature`](../../04-diagnostics/#rule-rbs-contradicting-signature)を発火し、`.rbs`をバインドします。互いに素であることは絶対指定のコア／stdlibクラス（`::String` vs `::Integer`）および互換性のない必須パラメータに対してのみ証明されます。
- **Rigorが判断できない:** `.rbs`をバインドし、`:info`で`plugin.rbs-inline.source-rbs-annotation-not-honoured`を出します（例: 型エイリアス、インターフェース、`self`、`String` vs `Integer`のような相対名、重複するパラメータ形状、一致しないオーバーロード、または各側が異なる位置を絞り込んでいる場合）。

`rigor sig-gen --write` / `--check`が変更されたインラインアノテーションを見た場合、同期するか`--overwrite`を渡す（または`sig_gen.inline_declared: skip`を設定する）まで`1`で終了します;[ハンドブック第11章](../../../handbook/11-sig-gen/#インラインで宣言されたメソッド)を参照してください。*バンドル済み*RBSとの重複はファイルごとに隔離され（`rbs.coverage.quarantined-signature`）、同じメンバーを宣言する2つの`.rbs`ファイルは引き続き失敗します（`rbs.coverage.definition-build-failed`）。

## RigorはインラインRBSのどの方言を読むか

`reader: builtin`（`rbs` 4.1+の`RBS::InlineParser`、デフォルト）と`reader: rbs-inline`（`rbs-inline` gem）はほとんどの構文（`#:`、`@rbs`メソッド型、`def self.`、ivar、`@rbs skip`）を共有しており、1つのよくある違いがあります:

| 書き方 | 組み込みリーダー（デフォルト） | `reader: rbs-inline` |
| --- | --- | --- |
| `# @rbs module-self: Comparable` | する | **しない** |
| `# @rbs module-self Comparable` | **しない** | する |

gemのみがサポートする構文（`@rbs generic`、`@rbs!`、`@rbs inherits`、`@rbs override`、単独行`# @rbs %a{…}`）は`builtin`の下で`plugin.rbs-inline.source-rbs-annotation-not-honoured`とともにドロップされます。gemがインストールされていて`reader:`が未設定の場合、Rigorはドロップされたgem専用構文を数える1つの`:info`サマリーも設定ファイルに出力します。

## アノテーションの失敗パターン

- **同一行`%a{…}`アノテーション**（`# @rbs %a{…} () -> String`、`#: %a{pure} () -> String`）: 両方のリーダーでサポートされます（Rigorがgem実行前に分割します）。パース不能なメソッド型はuntypedにフォールバックし、`source-rbs-annotation-not-honoured`を報告します。
- **パース不能な`#:`型**（例: `#: (finite-float) -> String`）: ドロップされ、`source-rbs-annotation-not-honoured`として報告されます（`finite-float`は素のRBSではなく[リファインメント](../../16-rbs-extended-annotations/)です）。
- **解決不能な`# @rbs name: TYPE`**（例: `# @rbs g: finite-float`）: upstreamが`-`で切り詰め、`finite`を`RBS::DefinitionBuilder`に送り、`%a{rigor:v1:…}`を使うヒントとともにクラス全体のビルドを失敗させます（`rbs.coverage.definition-build-failed`）。
- **パース不能な`# @rbs name: TYPE`**（例: `# @rbs n: Integer[1..10]`）: gemの任意型文法が`n`を型なしのまま残します;Rigorは`source-rbs-annotation-not-honoured`を報告し、`%a{rigor:v1:param:}`を提案します。
- **未認識の`@rbs-*`タグ**（例: `# @rbs-ext …`）: gemは段落を通常のコメントに落とします;Rigorは未認識の行を`source-rbs-annotation-not-honoured`として報告します。

## `@extrbs`行

Rigorは`def`の上にある`# @extrbs`コメントを、マジックコメントを要求せずに`%a{rigor:v1:…}`アノテーション（および`@rbs` / `#:`がスロットをバインドしない場合は素のRBS型）として読み取ります（[ADR-112](../../../adr/112-extrbs-comment-channel/)）;構文については[RBS::Extendedアノテーション](../../16-rbs-extended-annotations/#extrbsコメント-rbsで表現できないものを1度だけ書く)を参照してください。読み取れない、またはインデントが誤っている行は`source-rbs-annotation-not-honoured`を報告します（`builtin`の下では、`@rbs return:`に吸収されたインデント行はその`@rbs`行もドロップします）:

```rb
class Reader
  # @rbs return: String
  #  @extrbs return: non-empty-string   # スペース1つを超えてインデント: 報告される
  def name = "x"
end
```

コメントブロックの最初に`# @extrbs …`と書いてください。

## 設定

```yaml
plugins:
  - gem: rigor-rbs-inline
    config:
      require_magic_comment: false  # default
      reader: rbs-inline            # unset: built-in reader on rbs 4.1+
```

- **`require_magic_comment`**（デフォルト`false`）: `# rbs_inline: enabled`を持つファイルのみを処理するには`true`を設定します。
- **`reader`**（未設定 = `rbs` 4.1+では`builtin`、それ以外はインストールされていれば`rbs-inline` gem）: `builtin`または`rbs-inline`を設定します。`rbs` < 4.1で`builtin`を設定するとプラグインのロードに失敗します。

注目すべき`reader: builtin`の挙動（ドロップ時は`source-rbs-annotation-not-honoured`を出力）:

- **未サポートのタグ:** `@rbs override`、`# @rbs module-self Foo`（`:`なし）、単独行`# @rbs %a{…}`、`#: T -- note`、およびクラス本体外の`# @rbs @ivar: T`はドロップされます。`@rbs generic`、`@rbs!`、または`@rbs inherits`を使うファイルは、クラス／モジュール／型パラメータ宣言を保持しつつメンバーアノテーションをドロップします（`sig-gen`は`sig.skipped.inline-not-read`でそれらをスキップ;`sig/`の型パラメータは引き続きマージされます）。
- **`# @rbs use`:** `Name`、`Name as Alias`、および`Namespace::*`（カンマ区切り;末尾の`-- note` / `# remark`は無視）を受け付けます。`rigor sig-gen`はインポートされた名前を`::Name`に修飾します（部分実行やワイルドカードペイロードでは`sig.skipped.inline-import-unresolved`でスキップ）。
- **スコープとエンドレス`def`:** `class << self`の内部では`def`と`attr_*`が適用されます;`include`、定数、ネストしたクラス、`def self.x`、`class << obj`、および`instance_eval` / `class_eval` / `refine` / `Class.new`内のメソッドはドロップされます。エンドレス`def`上の末尾`#: T`（`def x = 1 #: Integer`）は読み取られません（`def`の上に置いてください）;散文の`#:`コメントには通知が出ます。
- **`Data.define` / `Struct.new`と定数:**型のない非リテラル定数はスキップされます;リテラルシンボルの`Data.define(…)` / `Struct.new(…)`は`#: T`メンバー型付きで宣言されます（非リテラル形式は名前のみで宣言）。そのようなクラス上の`[]`は未定義メソッドとして報告されません。注意: `sig/`が同じ定数名（`Item: untyped`）を宣言している場合、衝突によりファイルのインラインRBSがstderrの1行とともにドロップされます。
- **UTF-8ではないファイル**（`# coding: iso-8859-1`）: 非ASCIIテキストがコメントの散文内にのみある場合に読み取られます。コードやアノテーションに非ASCIIの名前・文字列・型が含まれる場合、`\xE9`・`\u00E9`・`\1`のようなエスケープを含む場合、または`@rbs!`・`@rbs generic`・`@rbs inherits`を使う場合は、非ASCIIコメントによってファイルのアノテーションが引き続き失われます。読み取らせるにはファイルをUTF-8として保存してください。
- **分割代入 / `...`:**分割代入や`...`パラメータを持つ`# @rbs name: T`メソッドは`(?) -> T`を出力します。

## 制限事項

- **トップレベル`def`はRBSを生成しない**（`rbs-inline`から継承）;`class`または`module`で包んでください。
- **パース失敗はソフトフェイルする**（`:info`診断;`severity_profile:`でエスカレート）。
- **`@extrbs`は`require_magic_comment: true`を尊重する**（`# rbs_inline: enabled`のないファイルは丸ごとスキップされます）。
- **ランタイム依存:**デフォルトリーダーは`rbs` 4.1+のみを必要とします;`reader: rbs-inline`（または`rbs` < 4.1）はバンドル内に`rbs-inline` gemが必要です。

## プラグインの内部

[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-rbs-inline/README.md)、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)、および[`rigor-plugin-author`](../../08-skills/)スキルを参照してください。
