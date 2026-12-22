---
title: "付録: PHPStanから来た場合"
description: "rigortype/rigor docs/handbook/appendix-phpstan.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-phpstan.md"
sourcePath: "docs/handbook/appendix-phpstan.md"
sourceSha: "827fe4b00cd2749d2d2b536c2ceca8bc148863b6538fbaa242b18ac6f6adc73e"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "PHPStanから来た場合"
---

PHPStanは、Rigorが他の言語で持つ最も近い精神的なピアツールである。両者ともアナライザーが特徴付けられないコードには沈黙し、必須アノテーションよりも推論に依拠し、高信頼の診断の厳選されたカタログを表面化する。Rigorの多くの設計選択（設定ファイルの形状、ベースライン（baseline）diff、深刻度プロファイル、`assert`ディレクティブ）はPHPStanから直接情報を得ている。

## 5秒ピッチ

| 問い | PHPStan | Rigor |
| --- | --- | --- |
| アノテーションはどこに書くか？ | PHPDocの`/** ... */`ブロック | `.rb`の隣の`.rbs`ファイル |
| デフォルト動作 | 推論、見通せなければ沈黙 | 推論、見通せなければ沈黙 |
| 「レベル」 | 0 – 10（数値） | `lenient` / `balanced` / `strict`（名前付き） |
| ルールごとの制御 | `ignoreErrors:`正規表現、レベル降格 | `disable:`、`severity_overrides:` |
| ベースライン | `phpstan-baseline.neon` | `.rigor-baseline.yml` / `rigor diff` |
| スタブ形式 | PHPスタブファイル | RBSファイル |
| カスタムナローイング（narrowing） | Type-Specifying Extensions | プラグイン（[第9章](../09-plugins/)） |
| カスタム戻り値シェイプ（shape） | Dynamic Return Type Extensions | プラグインの`dynamic_return` |

## 型語彙マッピング

PHPStanとRigorはほぼ同じリファインメント（refinement、篩型とも）語彙を共有する:

| PHPStanのPHPDoc | Rigorの表現 | 備考 |
| --- | --- | --- |
| `string` / `int` / `float` | `String` / `Integer` / `Float` | |
| `bool` / `null` | `bool` / `Constant<nil>` | |
| `mixed` / `never` / `void` | `Top` / `Bot` / `void` | |
| `array<T>` / `array<K, V>` | `Array[T]` / `Hash[K, V]` | Rubyはコンテナの種類で分ける。 |
| `array{name: string, age: int}` | `HashShape{name: String, age: Integer}` | 同じキーごとのモデル。 |
| `array{0: int, 1: string}` | `Tuple[Integer, String]` | 同じ位置ごとのモデル。 |
| `non-empty-string` / `non-falsy-string` | `non-empty-string` | Rigorはfalsy-but-nonemptyを分けない。 |
| `numeric-string` / `lowercase-string` | `numeric-string` / `lowercase-string` | 同一。 |
| `literal-string` | `literal-string` | ソースのリテラルから構築されたことが証明可能（補間を通じて合成される）。 |
| `class-string` | `Singleton[T]` | 等価なシェイプ。 |
| `int<1, 9>` | `Integer[1..9]` | Rubyの範囲構文（`Integer[1..]`、`Integer[..9]`）。 |
| `positive-int` / `negative-int` / `non-zero-int` | `positive-int` / `negative-int` / `non-zero-int` | 同一。 |
| `non-empty-array<T>` / `non-empty-list<T>` | `non-empty-array[T]` | Rubyにはlist/dictの分割がない。 |
| `T \| U` / `T & U` | `T \| U` / `Intersection[T, U]` | |
| `'hello'` / `42` | `Constant<"hello">` / `Constant<42>` | |

## `@phpstan-assert`ファミリー

PHPStanのアサーションナローイングPHPDocタグは、Rigorの`RBS::Extended`ディレクティブに直接対応する（[第7章](../07-rbs-and-extended/)、リファレンスは[マニュアル: RBS::Extendedアノテーション](../../manual/16-rbs-extended-annotations/)）:

| PHPStanのPHPDoc | Rigorの`RBS::Extended` | 効果 |
| --- | --- | --- |
| `@phpstan-assert T $x` | `%a{rigor:v1:assert x is T}` | returnの後、呼び出し元の`x`は`T`。 |
| `@phpstan-assert-if-true T $x` | `%a{rigor:v1:predicate-if-true x is T}` | truthyを返せば`x`を`T`にナローイングする。 |
| `@phpstan-assert-if-false T $x` | `%a{rigor:v1:predicate-if-false x is T}` | falseyを返せば`x`を`T`にナローイングする。 |
| `@phpstan-assert !T $x` | `%a{rigor:v1:assert x is ~T}` | returnの後、`x`は`T`**ではない**。 |
| `@phpstan-self-out T` | `%a{rigor:v1:assert self is T}` | `self`が呼び出し元スコープでナローイングされる。 |
| `@phpstan-impure` | （対応なし） | Rigorはビルトインごとに純粋性を内部で追跡する。 |

## Type-Specifying Extensions ↔ プラグイン

呼び出しシェイプで認識されるナローイングと戻り値型（return type）は、Rigorのプラグインフックに対応する（[第9章](../09-plugins/)）:

| PHPStanの拡張型 | Rigorの対応物 |
| --- | --- |
| `MethodTypeSpecifyingExtension` | `Fact(target_kind: :parameter)`を発行する`narrowing_facts` |
| `StaticMethodTypeSpecifyingExtension` | 同様、`Fact(target_kind: :receiver-class)`を使用 |
| `FunctionTypeSpecifyingExtension` | 同様、`Fact(target_kind: :argument)`を使用 |
| `DynamicMethodReturnTypeExtension` | `dynamic_return(methods:) { \|call_node, scope, ...\| ... }` |

`rigor-sorbet`アダプタ（[第10章](../10-sorbet/)）は、呼び出しシェイプによって`T.must`、`T.cast`、`T.bind`、`T.assert_type!`を認識する作業例である。

## 設定、スタブ、レベル

| PHPStan（`phpstan.neon` / `.dist`） | Rigor（`.rigor.yml` / `.rigor.dist.yml`） |
| --- | --- |
| `paths:` / `excludePaths:` / `includes:` | `paths:` / `exclude:` / `includes:`（`.dist`には明示的なincludeが必要） |
| `level:`（0–2 / 3–6 / 7–10） | `severity_profile:`（`lenient` / `balanced` / `strict`） |
| `ignoreErrors:` | `disable:`（プロジェクト） / `# rigor:disable-file <rule>` |
| `phpstan-baseline.neon`（`--generate-baseline`） | `.rigor-baseline.yml`（`rigor baseline generate`）または`rigor diff` |
| `*.stub` + PHPDoc | `sig/*.rbs` + `rbs_collection.lock.yaml` + `RBS::Extended` |

PHPStanと同様、Rigorもスタブが`sig/`にある場合は本番メソッドをきれいに保つ（ただし`RBS::Inline`はファイル内オプションを提供する）。[マニュアル: ベースライン](../../manual/06-baseline/)は管理型ベースラインとアドホックな`rigor diff`の両方を扱っている。

## 何が異なるか — そしてマイグレーションvignette

- **PHPStanにあるもの**: スタブライブラリ全体にわたる成熟したジェネリクス、`@phpstan-impure`（Rigorは純粋性を`data/builtins/ruby_core/`の内部で追跡する）、カスタムAST`Rule`クラス、および`treatPhpDocTypesAsCertain`（Rigorは常にRBSを信頼する）。
- **Rigorにあるもの**: 純粋ビルトインメソッドを通じた積極的な定数folding、Rubyの述語メソッド（`empty?`、`zero?`、`positive?`）に対する標準搭載のナローイング、文字列補間を通じた`literal-string`伝播、および並行するSorbet入力アダプタ。

PHPStanでアノテートされたクラスを移植する:

```php
class Slug {
    /**
     * @phpstan-param non-empty-string $name
     * @phpstan-return non-empty-lowercase-string
     */
    public function normalise(string $name): string {
        return strtolower(preg_replace('/\s+/', '-', $name));
    }

    /** @phpstan-assert non-empty-string $value */
    public function assertNotEmpty(string $value): void {
        if ($value === '') throw new InvalidArgumentException();
    }
}
```

```ruby
# lib/slug.rb
class Slug
  def normalise(name)        = name.downcase.gsub(/\s+/, "-")
  def assert_not_empty(val)  = (raise ArgumentError if val.empty?)
end
```

```ruby
# sig/slug.rbs
class Slug
  %a{rigor:v1:param: name is non-empty-string}
  %a{rigor:v1:return: non-empty-lowercase-string}
  def normalise: (String name) -> String

  %a{rigor:v1:assert val is non-empty-string}
  def assert_not_empty: (String val) -> void
end
```

## 次のステップ

- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — ディレクティブ文法（[マニュアル: RBS::Extendedアノテーション](../../manual/16-rbs-extended-annotations/)）。
- [第8章: エラーの読み方](../08-understanding-errors/) — 診断、プロファイル、および[ベースライン](../../manual/06-baseline/)。
- [第9章: プラグイン](../09-plugins/) — Type-Specifying / Dynamic-Returnの対応物。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
