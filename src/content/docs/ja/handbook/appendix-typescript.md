---
title: "付録: TypeScriptから来た場合"
description: "rigortype/rigor docs/handbook/appendix-typescript.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-typescript.md"
sourcePath: "docs/handbook/appendix-typescript.md"
sourceSha: "c93b5cc2e056aaf6003b65fc537280d3b40b95c81b015b62af5f05ac899f7955"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "TypeScriptから来た場合"
---

静的型チェッカーを見て「ああ、TypeScriptみたいなものか」と感じるなら、この付録はRigorの語彙をすでに知っているTypeScriptの概念にマッピングする。

両システムともランタイム前にバグを捕捉する目標を共有する一方、その道筋で意見が分かれる: TypeScriptは生産性のために健全性をトレードオフにしており（健全な型システムを非目標に挙げている）、`strict`（TypeScript 6.0以降デフォルトで有効な`noImplicitAny`）の下でアノテートされていないパラメータを報告する。Rigorはまず推論し、誤りだと証明できないものについては沈黙を守る。

## 5秒ピッチ

| 問い | TypeScript | Rigor |
| --- | --- | --- |
| アノテーションはどこに書くか？ | ソース内（`x: number`） | `.rb`の隣の`.rbs`ファイル |
| 誰が書くか？ | コードの作者 | 作者OR推論 |
| デフォルトは？ | `any`（`strict`の下では`noImplicitAny`エラー） | 精密に推論、または`Dynamic[top]` |
| 型の同一性 | 構造的 | 名前的（nominal） + 構造的ファセット |
| 「まだ分からない」のコスト | アノテーションするまで赤い波線 | 沈黙 — `Dynamic[top]`は診断を出さない |
| 診断が発火するタイミング | チェッカーが不一致を見つけたとき | Rigorが不健全性を**証明**できるときだけ |

## 型語彙マッピング

| TypeScriptの形式 | Rigorの形式 | 備考 |
| --- | --- | --- |
| `string` | `String` | 表示は`Nominal[]`を省く。 |
| `number` | `Integer` / `Float` / `Numeric` | TSはintとfloatを統合する。RigorはRubyのランタイムに合わせて分割する。 |
| `boolean` | `bool`（`Constant<true> \| Constant<false>`） | 構造的には2つの定数のユニオン型（union type）。 |
| `null` | `nil`（`Constant<nil>`） | Rubyには`nil`のみ。TSは`null`と`undefined`を区別する。 |
| `undefined` | （対応なし） | 未設定のRubyローカルは`NameError`をraiseする。 |
| `any` | `Dynamic[top]` | 「ここは黙っていて」キャリア（carrier）。 |
| `unknown` | `Top` | ナローイング（narrowing）するまでディスパッチを拒む。`Dynamic[top]`より`Top`に近い。 |
| `never` | `Bot` | 空の型 — 到達不能な分岐、`raise`のみのボディ。 |
| `void` | `void` | 呼び出し側は値を消費してはならない。 |
| `T \| U` / `T & U` | `T \| U` / `Intersection[T, U]` | Rigorではリファインメント（refinement、篩型とも）がインターセクションを置き換えることが多い。 |
| `"hello"` / `42` | `Constant<"hello">` / `Constant<42>` | `as const`なしで定数が自動的にfoldされる。 |
| `[number, string]` | `Tuple[Integer, String]` | 同じ位置ごとのモデル。 |
| `{ name: string; age: number }` | `HashShape{name: String, age: Integer}` | Rubyは慣用的にSymbolキーを使う。 |
| `Array<T>` / `Record<K, V>` | `Array[T]` / `Hash[K, V]` | |
| `Readonly<T>` | `readonly_of[T]`（[`rigor-typescript-utility-types`](../../manual/plugins/rigor-typescript-utility-types/)経由） | `HashShape`上のビューレベルの読み取り専用マーカー（frozenであることは証明しない）。 |
| `Partial<T>` / `Required<T>` | `partial_of[T]` / `required_of[T]`（同じプラグイン） | `HashShape`上の必須性を反転する（`Partial`は値を`nil`に広げない）。 |
| `Pick<T, K>` / `Omit<T, K>` | `pick_of[T, K]` / `omit_of[T, K]`（同じプラグイン） | キーユニオンによる`HashShape`の射影、または整数インデックスによる`Tuple`の射影。 |
| 条件型`T extends U ? A : B` | （コアにはなし。プラグイン`dynamic_return`） | プラグインが引数シェイプ（shape）によって戻り値型（return type）を変えられる。 |
| `keyof T` | （なし） | `HashShape`は型演算子としてではなく内部でキーを追跡する。 |
| `T['k']` | `T[k]`インデックスアクセス | `HashShape`と`Tuple`でサポートされる。 |
| テンプレートリテラル型 | `literal-string`キャリア | 「リテラルから構築されたことが証明可能」（[第2章](../02-everyday-types/)）。 |

## ナローイング — 親しみやすい部分

| TypeScript | Rigor |
| --- | --- |
| `if (x)` / `x !== null && x !== undefined` | `if x` — truthy側のエッジから`false` / `nil`を除去 |
| `typeof x === "string"` / `x instanceof Foo` | `x.is_a?(String)` / `x.is_a?(Foo)` |
| `x === null` | `x.nil?`（および`x == nil`） |
| リテラル/クラスユニオン上の`switch (x)` | `case x; when :foo`または`when String` |
| `function isFoo(x): x is Foo` | `%a{rigor:v1:predicate-if-true x is Foo}`ディレクティブ |
| `as`キャスト / `x!`アサーション | ソース内キャストなし。`nil?` / `is_a?`ガード、`.rbs`、または`rigor-sorbet`（[第10章](../10-sorbet/)）を使用 |
| `as const` | 定数は自動的にfoldされる |

`case`/`when`はリテラルシンボルまたは洗練されていない組み込み / RBS宣言クラスのユニオンをナローイングする（`rigor annotate`出力）:

```ruby
sym = rand < 0.5 ? :circle : :square  #=> :circle | :square
case sym                              #=> :circle | :square
when :circle                          #=> :circle
  a = sym                             #=> :circle
when :square                          #=> :square
  b = sym                             #=> :square
end                                   #=> :circle | :square
```

リテラル判別キーによるハッシュシェイプのユニオンのナローイング（`case x; in {kind: :foo}`、`case x[:kind]`、または`if x[:kind] == ...`）は現在サポートされておらず、腕の欠落に対する網羅性診断も計画されていない。

## 「アノテーション不要」とヌル許容性

TypeScriptでは、`noImplicitAny`の下で`classify(n)`に`: number`が必要だ:

```typescript
function classify(n: number): "zero" | "positive" | "negative" {
  if (n === 0) return "zero";
  if (n > 0) return "positive";
  return "negative";
}
const result = classify(7); // "zero" | "positive" | "negative"
```

```ruby
def classify(n)
  return :zero     if n.zero?
  return :positive if n.positive?
  :negative
end

result = classify(7)          # Rigor: :negative | :positive
```

Rigorはパラメータのアノテーションも戻り値のアノテーションも必要とせず、`classify(7)`では推論されたユニオンから`:zero`を落とす。境界を強制する必要があるとき、シグネチャは`sig/<file>.rbs`に置く。

Rigorのnilナローイングは（`strictNullChecks`のように）常にオンだ: `T?`は`T | nil`に展開され、`return 0 if s.nil?`は続く行で`s`を`String`にナローイングする。

## 何が異なるか — そしてマイグレーションvignette

- **TypeScriptにあるもの**: 条件型（`T extends U ? A : B`）、チューリング完全な型レベル計算、テンプレートリテラル文字列変換（`Uppercase<S>`）、アノテートされた関数に対するボディ推論戻り値、そして成熟したIDE IntelliSense（`rigor lsp`はより若い）。
- **Rigorにあるもの**: ファーストクラスのリファインメント（`non-empty-string`、`positive-int`、`Integer[1..9]`、`numeric-string`）、純粋メソッドの定数folding（`"foo".upcase` → `Constant<"FOO">`）、沈黙する`Dynamic[top]`、そしてアノテーション税なし。

ジェネリックなTypeScriptの`pick`ヘルパーを移植する:

```typescript
function pick<K extends keyof T, T extends object>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) { if (k in obj) out[k] = obj[k]; }
  return out;
}
```

```ruby
# lib/utils.rb
def pick(obj, keys)
  keys.each_with_object({}) { |k, out| out[k] = obj[k] if obj.key?(k) }
end
```

```ruby
# sig/utils.rbs
def pick: [K, V] (Hash[K, V] obj, Array[K] keys) -> Hash[K, V]
```

RBSシグネチャはジェネリックなまま（`Hash[K, V]`）になる。`rigor-typescript-utility-types`はメソッド型変数が与えられたときの`Pick[T, K]`をまだ解決しない。

## 次のステップ

- [第2章: 日常的に出会う型](../02-everyday-types/) — リファインメントキャリア。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — カスタム型述語。
- [第10章: Sorbetとの共存](../10-sorbet/) — `T.let`、`T.cast`、および`T.must`。

兄弟付録ページ: [PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
