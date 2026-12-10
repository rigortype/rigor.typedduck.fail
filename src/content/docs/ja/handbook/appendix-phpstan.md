---
title: "付録: PHPStanから来た場合"
description: "rigortype/rigor docs/handbook/appendix-phpstan.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-phpstan.md"
sourcePath: "docs/handbook/appendix-phpstan.md"
sourceSha: "af9ae5dc2e6f8a2cb1ea113115a44b4f39acee7fb79e27429919dcd88c275a2b"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-10-30T13:13:55+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "PHPStanから来た場合"
---

PHPStanは、Rigorが他の言語で持つ最も近い精神的なピアツールである。両ツールは同じ優先事項を共有する: アナライザーが特徴付けられないコードには沈黙し、必須アノテーションよりも推論に依拠し、高信頼の診断の小さなカタログを示す。Rigorの多くの設計選択（設定ファイルの形状、ベースライン（baseline）diff、深刻度プロファイル、`assert`系ディレクティブ）はPHPStanから直接影響を受けた。

PHPStanを使ったことがあれば、メンタルモデルはほぼそのまま持ち越せる。この付録は語彙をマッピングする。

## 5秒ピッチ

| 問い | PHPStan | Rigor |
| --- | --- | --- |
| アノテーションはどこに書くか？ | PHPDocの`/** ... */`ブロック | `.rb`の隣の`.rbs`ファイル |
| デフォルト動作 | 推論、見通せなければ沈黙 | 推論、見通せなければ沈黙 |
| 「レベル」 | 0 – 10（数値） | `lenient`/`balanced`/`strict`（名前付き） |
| ルールごとの制御 | `ignoreErrors:`正規表現、レベル降格 | `disable:`、`severity_overrides:` |
| ベースライン | `phpstan-baseline.neon` | `.rigor-baseline.yml`（管理型） / `rigor-check.json`（アドホック） |
| スタブ形式 | PHPスタブファイル | RBSファイル |
| カスタムナローイング（narrowing） | Type-Specifying Extensions | プラグイン（第9章） |
| カスタム戻り値シェイプ（shape） | Dynamic Return Type Extensions | プラグインの`dynamic_return` |

ふたつのツールは基礎的な決定のほとんどで一致している。最大の違いはサーフェス（surface、Rubyの構文とランタイムシェイプ）であり、哲学ではない。

## 型語彙マッピング

PHPStanとRigorには重複するリファインメント（refinement、篩型とも）語彙があり、これはどのピアツールとも最も近いマッチだ。

| PHPStanのPHPDoc | Rigorの表現 | 備考 |
| --- | --- | --- |
| `string` | `String` | |
| `int` | `Integer` | |
| `float` | `Float` | |
| `bool` | `bool`（`Constant<true> \| Constant<false>`） | |
| `null` | `Constant<nil>` | Rubyには`nil`のみ。 |
| `mixed` | `Top` | 「何でもあり」キャリア（carrier）。 |
| `never` | `Bot` | 空の型。 |
| `void` | `void` | 同様。 |
| `array<T>` / `T[]` | `Array[T]` | |
| `array<K, V>` | `Hash[K, V]` | Rubyはコンテナの種類で分ける。 |
| `array{name: string, age: int}` | `HashShape{name: String, age: Integer}` | 同じキーごとのモデル。 |
| `array{0: int, 1: string}`（リストシェイプ） | `Tuple[Integer, String]` | 同じ位置ごとのモデル。 |
| `non-empty-string` | `non-empty-string` | **名前と意味が同一**。 |
| `non-falsy-string` | `non-empty-string` | Rigorはfalsy-but-nonemptyのケースを分けない。 |
| `numeric-string` | `numeric-string` | 同一。 |
| `lowercase-string` | `lowercase-string` | 同一。 |
| `class-string` | `Singleton[T]` | 等価なシェイプ。 |
| `int<1, 9>` | `Integer[1..9]` | 同じキャリア。Rigorは境界を`Range#cover?`が読み取るRubyの範囲リテラルとして綴る（`Integer[1..]`、`Integer[..9]`）。 |
| `positive-int` | `positive-int` | 同一。 |
| `negative-int` | `negative-int` | 同一。 |
| `non-zero-int` | `non-zero-int` | 同一。 |
| `non-empty-array<T>` | `non-empty-array[T]` | 同一。 |
| `non-empty-list<T>` | （独立したキャリアなし。`non-empty-array[T]`でカバー） | Rubyにはlist/dict分割がない。 |
| `T \| U` | `T \| U` | |
| `T & U` | `Intersection[T, U]` | |
| `literal-string` | `literal-string` | **概念が同一**。ソースコードのリテラルから構築されたことが証明可能。 |
| `'hello'`（リテラル型） | `Constant<"hello">` | |
| `42`（リテラル型） | `Constant<42>` | |

このテーブルは付録の中で最も密度が高い。重複がとても近いからだ。PHPStanの「PHPDoc Types」ページを別のタブで開いているなら、ほぼすべての高度なリファインメントが転用できる。

## `@phpstan-assert`ファミリー

PHPStanのアサーションナローイングPHPDocタグは、Rigorの`RBS::Extended`ディレクティブ文法に直接対応する。これがそのマッピングであり、[第7章](../07-rbs-and-extended/)がRigor側を例で扱い、ディレクティブリファレンスそのものは[マニュアル: RBS::Extendedアノテーション](../../manual/16-rbs-extended-annotations/)である:

| PHPStanのPHPDoc | Rigorの`RBS::Extended` | 効果 |
| --- | --- | --- |
| `@phpstan-assert T $x` | `%a{rigor:v1:assert x is T}` | returnの後、呼び出し元の`x`は`T`。 |
| `@phpstan-assert-if-true T $x` | `%a{rigor:v1:predicate-if-true x is T}` | メソッドがtruthyを返せば、呼び出し元の`x`は`T`。 |
| `@phpstan-assert-if-false T $x` | `%a{rigor:v1:predicate-if-false x is T}` | メソッドがfalseyを返せば、呼び出し元の`x`は`T`。 |
| `@phpstan-assert !T $x` | `%a{rigor:v1:assert x is ~T}` | returnの後、呼び出し元の`x`は`T`**ではない**。 |
| `@phpstan-assert =T $x`（assert-and-narrow） | （`assert:`でカバー） | 同じ効果。 |
| `@phpstan-self-out T` | `%a{rigor:v1:assert self is T}` | `self`が呼び出し元スコープでナローイングされる。 |
| `@phpstan-impure` | （対応なし） | Rigorはfold-through-method-callの純粋性をまだモデル化していない。 |

Rigorの文法が提供するすべてのディレクティブにはPHPStanのPHPDoc対応物がある。「このメソッドがreturnした後に何が何をナローイングするか」についてPHPStanのメンタルモデルがあれば、そのまま転用できる。

## Type-Specifying Extensions ↔ プラグイン

アサーションが**呼び出しシェイプ**で認識される場合（PHPStanの`TypeSpecifyingExtension`インターフェースで、フレームワークがインスタンス化して「この呼び出しが与えられたとき、どのナローイングが生じるか？」と問うクラスを書く）、Rigorの対応物はプラグインの`narrowing_facts` / `dynamic_return`と`#diagnostics_for_file`フックとエンジンの`post_return_facts`基盤。

| PHPStanの拡張型 | Rigorの対応物 |
| --- | --- |
| `MethodTypeSpecifyingExtension` | `narrowing_facts`から返されるプラグインの`Fact(target_kind: :parameter)` |
| `StaticMethodTypeSpecifyingExtension` | `Fact(target_kind: :receiver-class)`付きで同様 |
| `FunctionTypeSpecifyingExtension` | `Fact(target_kind: :argument)`付きで同様 |
| `DynamicMethodReturnTypeExtension` | プラグインの`dynamic_return(methods:) { \|call_node, scope, ...\| ... }` |
| `DynamicStaticMethodReturnTypeExtension` | プラグインコード内でreceiver-classブランチによって変化する、同様 |
| `DynamicFunctionReturnTypeExtension` | モジュールレベルメソッドに対して同様 |

[`docs/internal-spec/plugin.md`](../../internal-spec/plugin/)に固定されたプラグイン契約（contract）は、PHPStanの拡張APIがカバーするすべてのシェイプを与える。同様のライフサイクル（マニフェスト宣言、呼び出しごとのディスパッチ、ファクト（fact）発行）を持つ。第9章には高レベルの方向性がある。内部仕様が拘束力のある契約。

第10章の`rigor-sorbet`アダプタは「スケールでのType-Specifying Extension」の作業例そのものだ。`T.must`、`T.cast`、`T.bind`、`T.assert_type!`のすべての呼び出しはsigではなく呼び出しシェイプで認識される。

## 設定

PHPStanの`phpstan.neon`とRigorの`.rigor.yml`/`.rigor.dist.yml`は同じ形状を使う: プロジェクトルートの単一の設定ファイル、存在する場合は自動ロード、`paths:`、深刻度コントロール、includesを持つ。

| PHPStan | Rigor |
| --- | --- |
| `phpstan.neon` | `.rigor.yml` |
| `phpstan.neon.dist` | `.rigor.dist.yml` |
| `paths:` | `paths:` |
| `level:` | `severity_profile:` |
| `excludePaths:` | `exclude:` |
| `ignoreErrors:`（正規表現/パターン） | `disable:`（ルール識別子またはワイルドカード） |
| `parameters: ignoreErrors:`パスごと | ファイルヘッドの`# rigor:disable-file <rule>` |
| `includes:` | `includes:` |
| `phpstan-baseline.neon` | `.rigor-baseline.yml`（管理型）。またはアドホックの`rigor-check.json` |
| `phpstan analyse --generate-baseline` | `rigor baseline generate`（管理型）。またはアドホックの`rigor check --format=json > rigor-check.json` |
| `phpstan analyse` | `rigor check` |
| `phpstan analyse --baseline` | `baseline: .rigor-baseline.yml`を設定した`rigor check`（管理型）。またはアドホックの`rigor diff rigor-check.json` |
| パス解決: 宣言ファイルからの相対 | パス解決: 宣言ファイルからの相対（同じルール）。 |

Rigorにはふたつのベースライン機構がある: **管理型**ベースライン（`rigor baseline generate`で`.rigor-baseline.yml`を生成し、`baseline:`設定キー経由で次回の`rigor check`が読み込む。PHPStanの`--baseline`に最も近い）と、**軽量**なアドホックスナップショット（`--format=json`ダンプに対する`rigor diff`）だ。[マニュアル: ベースライン](../../manual/06-baseline/)が両方を説明している。

`includes:`のセマンティクスもPHPStanのものと一致する: 宣言順、後のものが前のものをオーバーライドし、現在のファイルのキーはincludeされたファイルより優先される。Rigorの`.rigor.yml`は`.rigor.dist.yml`と自動マージしない。オーバーライドは`includes:`の下にdistファイルを明示的にリストしなければならない。PHPStanも`phpstan.neon`と`phpstan.neon.dist`の両方がある場合に同じ動作をする。

## スタブ ↔ RBS

PHPStanはPHPDocを提供しないライブラリにはPHPスタブファイル（`.stub`）を読む。Rigorは同じ目的のために`.rbs`ファイルを読む。ディスパッチは類似している。両ツールとも「スタブ宣言された契約が推論ボディより優先」をレイヤーリングし、そして両方ともPHPDoc/`RBS::Extended`アノテーション経由でリファインメントを付与するための正統な場所としてスタブファイルを使う。

| PHPStan | Rigor |
| --- | --- |
| `*.stub`ファイル | `sig/`（プロジェクト）と`rbs_collection.lock.yaml`（サードパーティ）の`.rbs`ファイル |
| スタブのPHPDoc | `RBS::Extended`の`%a{rigor:v1:...}`アノテーション |
| `#[Override]` / `#[\Deprecated]`属性 | RBSの`attr_*`と`def`宣言 |
| `phpstan/extension-installer` | プラグインgemのBundler + `Gemfile` |

両方の世界で機能する実践的なパターン: スタブ/RBSファイルをパブリック契約の権威として保持し、スタブの隣に`@phpstan-*`/`RBS::Extended`ディレクティブを使ってプロジェクト固有の締め付けをレイヤーリングする。

## 深刻度プロファイルvs PHPStanレベル

PHPStanのレベルは数値のはしご（0 = 「形状のみ」、10 = 「最も厳格」）。Rigorのプロファイルは名前付き（`lenient`、`balanced`、`strict`）。

| PHPStanのレベル | Rigorのプロファイル（大まかな対応） | 備考 |
| --- | --- | --- |
| 0 – 2 | `lenient` | ほとんどのルール → `:warning`。不確かなルールは`:info`に下げる。 |
| 3 – 6 | `balanced`（デフォルト） | ほとんどのルール → `:error`。 |
| 7 – 10 | `strict` | ほぼすべてのルール → `:error`（オプトインのルールは`:off`のまま、`flow.unreachable-clause` / `suppression.*` / `effect.unknown-label`は`:warning`、廃止された`effect.annotations-unchecked`は`:info`）。 |

マッピングは近似（ルールセットが1:1ではない）だが実践的なアドバイスは同じ: デフォルトから始めて時間をかけて締め付けていく。第8章の「有用なワークフロー」はPHPStanのオンボーディングパターンと合致する。

## 「アノテーション不要」: そうだが、スタブは必要

PHPStanとRigorは**推論が重い仕事をする**という哲学を共有する。すべての変数をアノテートするのではなく、境界（関数シグネチャ、ライブラリスタブ）をアノテートし、推論が内側に伝播する。

PHPStanの問題はPHPDocがPHPソースと同じファイルに存在すること。Rigorの問題はRBSが`sig/`という並行ツリーに存在すること。トレードオフは知られている:

- **同一ファイルのPHPDoc**は文書を記述するコードの隣に置く。更新しやすく、忘れにくい。
- **並行する`.rbs`**は型を気にしない開発者のためにランタイムソースをきれいに保つ。本番メソッドへのPHPDocの混入なし。

Rigorは文化的理由（Rubyのコンパクトなソースの伝統）から並行ファイルモデルに傾いているが、`RBS::Inline`はPHPDocスタイルの隣接性を好むプロジェクトのためのファイル内代替を提供する。根拠はADR-1参照。

## PHPStanにあってRigorにないもの

- **スタブライブラリ全体にわたるバウンド付き制約のジェネリクス**。PHPStanのジェネリクスエコシステムはより成熟している。RBSのジェネリクスは存在するが標準ライブラリのカバレッジはより断片的。
- **`@phpstan-impure`とpure-by-defaultモデリング**。Rigorは組み込みの`data/builtins/ruby_core/` YAMLでメソッドごとの純粋性をカタログ化しているが、fold-throughのためにメソッドを純粋と宣言するユーザー向けの手段をまだ公開していない。
- **カスタムルール**。PHPStanの`Rule`インターフェースはASTパターンで発火するルールをPHPで書かせる。Rigorのプラグインサーフェスは`#diagnostics_for_file`経由で診断の発行をカバーするが、ルールの形状はPHPStanのフレームワークほど洗練されていない。
- **`treatPhpDocTypesAsCertain`**。PHPStanの「PHPDocを信頼する」ノブにRigorの対応物はない。RigorはRBS宣言を常に権威として信頼する。

## RigorにあってPHPStanにないもの

- **メソッド呼び出しを通じた定数folding**。PHPStanは定数伝播をいくらか行う。Rigorはカタログ化されたビルトイン（`Numeric`、`String`、`Symbol`、`Array`、`Hash`）を通じて積極的にfoldする。
- **Rubyの述語メソッドに対するファーストクラスのフローセンシティブ（flow-sensitive）なナローイング**。`s.empty?`/`n.zero?`/`n.positive?`等は名前で認識され、それに応じてナローイングされる。PHPStanはType-Specifying Extensionsで同じアイデアを持つが、Rigorはカタログを標準で提供する。
- **`literal-string`キャリア**。両ツールともこの概念を持つが、Rigorのキャリアは補間を通じて合成される。`"#{a}#{b}"`は`a`と`b`の両方がliteral-stringなら`literal-string`になる。PHPStanには「この位置でのリテラル」としての`literal-string`があるが伝播ルールが異なる。
- **Sorbet入力アダプタ**。プロジェクトが部分的にSorbet（いくつかのファイルはRBSに移行したが残りはそのまま）の場合、Rigorは両ソースを並行して読む。PHPStanには対応するものがない。「PHPのSorbet」に相当するものはない。

## マイグレーションvignette

PHPStanで締め付けられたライブラリをRubyに移植している。元のPHP:

```php
class Slug {
    /**
     * @phpstan-param non-empty-string $name
     * @phpstan-return non-empty-lowercase-string
     */
    public function normalise(string $name): string {
        return strtolower(preg_replace('/\s+/', '-', $name));
    }

    /**
     * @phpstan-assert non-empty-string $value
     */
    public function assertNotEmpty(string $value): void {
        if ($value === '') throw new InvalidArgumentException();
    }
}
```

Rigorの移植（Rubyソースは慣用的なまま変更なし、境界のRBS）:

```ruby
# lib/slug.rb
class Slug
  def normalise(name)
    name.downcase.gsub(/\s+/, "-")
  end

  def assert_not_empty(value)
    raise ArgumentError if value.empty?
  end
end
```

```ruby
# sig/slug.rbs
class Slug
  %a{rigor:v1:param: name is non-empty-string}
  %a{rigor:v1:return: non-empty-lowercase-string}
  def normalise: (String name) -> String

  %a{rigor:v1:assert value is non-empty-string}
  def assert_not_empty: (String value) -> void
end
```

ディレクティブ文法は構造的に変換そのもの: すべてのPHPStanの`@phpstan-*`は`.rbs`ファイルの対応する`def`行の`%a{rigor:v1:...}`アノテーションになる。

## 次のステップ

この付録セクションの残りを順番に読む必要はおそらくない。3つの有用なポインタ:

- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/): ディレクティブ文法を例で扱う。リファレンステーブルは[マニュアル: RBS::Extendedアノテーション](../../manual/16-rbs-extended-annotations/)。
- [第8章: エラーの読み方](../08-understanding-errors/): 診断の読み方とどのつまみに手を伸ばすかを説明する。カタログ、深刻度プロファイル、ベースライン（すべてのPHPStanオンボーディング対応物）は[マニュアル: 診断](../../manual/04-diagnostics/)と[マニュアル: ベースライン](../../manual/06-baseline/)。
- [第9章: プラグイン](../09-plugins/): Type-Specifying / Dynamic-Return対応物のために。

他のツールと比較したい場合は、兄弟付録ページが[TypeScript](../appendix-typescript/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)をカバーしている。
