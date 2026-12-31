---
title: "軽量HKT（`JSON.parse`とその仲間たち）"
description: "rigortype/rigor docs/handbook/12-lightweight-hkt.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/12-lightweight-hkt.md"
sourcePath: "docs/handbook/12-lightweight-hkt.md"
sourceSha: "1b8505f19730b4ce0782d0743056836b27a3c5d60a3c8fe52cf1b9e57b890eea"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-26T00:15:08+09:00"
translationStatus: "translated"
sidebar:
  order: 1012
---

`JSON.parse(str)`は「何らかのJSON値」を返します: `nil`、bool、数値、文字列、JSON値の配列、またはJSON値のハッシュ。RBSはこれを`untyped`として記述します。型コンストラクタを量化することなく再帰的な直和型（sum type）を綴る方法がないからです。ほとんどの型チェッカーは肩をすくめ、`JSON.parse(str)`を`Dynamic[top]`に消え去らせます。

Rigorはこれを正確にモデル化します:

```ruby
parsed = JSON.parse('{"name": "Alice"}')
assert_type(
  "Array[json::value[String]] | Float | " \
  "Hash[String, json::value[String]] | Integer | " \
  "String | false | nil | true",
  parsed)
```

この背後にある仕組み ── そして自前の`.rbs`オーバーレイに同じ形状を配線できるようにするもの ── が**軽量HKT**、Rigorによる高階型の脱関数化エンコーディングです。ほとんどの読者に必要なのは最初の2つのセクション（キャリア（carrier）がどう見えるか、そしてどのstdlibメソッドが最初から配線されているか）だけです。

## 5秒で分かる要点

| 概念 | Rigorでの綴り | 見かける場所 |
| --- | --- | --- |
| 型コンストラクタのタグ | 名前空間付きURI（`json::value`、`my_app::box`） | `%a{rigor:v1:hkt_register: uri=…}`ディレクティブ |
| 型レベル定義 | `%a{rigor:v1:hkt_define: uri=… params=… body=…}` | `.rbs`オーバーレイファイル |
| 展開された結果 | `Array[...]` / `Hash[...]`内の`json::value[String]` | `rigor check`での推論された型 |

## 今日バンドルされているもの

Rigorは最初から2つのHKT登録を出荷しています。主要なものは**`json::value[K]`**、再帰的なJSON値の直和です:

```ruby
# 登録 ── タグを命名し、そのアリティ、分散、および消去境界
# （簡約が停止したときに使われる）を宣言する。
uri=json::value arity=1 variance=out bound=untyped

# 定義 ── K（ハッシュキー型）でパラメータ化されている。
# 自己参照する`App[json::value, K]`アームは遅延展開される。
params=K body=
  nil | true | false | Integer | Float | String
  | Array[App[json::value, K]]
  | Hash[K, App[json::value, K]]
```

9つのstdlibメソッドがこれを経由します:

- `JSON.parse` / `JSON.parse!` / `JSON.load` / `JSON.load_file` / `JSON.load_file!`
- `YAML.safe_load` / `YAML.safe_load_file`
- `Psych.safe_load` / `Psych.safe_load_file`

上流のRBSが`JSON.parse: (string, ?options) -> untyped`と宣言していても、Rigorは簡約されたユニオン（union、合併型とも）を返します。`YAML.load` / `YAML.unsafe_load`は意図的に外しています ── これらはどんなRubyオブジェクトでも返しうるため、有用なエンベロープを持ちません。

2つ目のバンドル登録**`csv::parsed[K]`**は、`CSV.parse` / `CSV.read`を`Array[Array[K | nil]]`（ヘッダーなしの形状）としてモデル化します。ヘッダーを有効にしうる呼び出し（`headers: true`、読み取れない`headers:`値、スプラットされた引数リスト）は`Dynamic`を返すため、その結果に対しては何も報告されません。正確な規則は[`rbs-extended.md`](../../type-specification/rbs-extended/)にあります。`CSV.foreach`（返すのではなくyieldする）は上流のRBS型にフォールスルーします。

## 呼び出しサイトの判別

バンドルされたオーバーライドは呼び出しサイトのリテラルオプションを検査します:

### `symbolize_names: true`が`K`を差し替える

```ruby
JSON.parse(str)
# parsed: ... | Hash[String, json::value[String]] | ...

JSON.parse(str, symbolize_names: true)
# parsed: ... | Hash[Symbol, json::value[Symbol]] | ...
```

第2引数が`symbolize_names: true`を含むハッシュリテラルであるとき、`K`は`String`から`Symbol`に切り替わります。リテラルでないオプション（例: `symbolize_names: flag`）はデフォルトの`String`ブランチにとどまります。

### `permitted_classes:`が追加のアームをユニオンする

```ruby
require "date"
parsed = YAML.safe_load(str, permitted_classes: [Date])
# parsed: ... | Date | ...
```

`permitted_classes:`がクラスオブジェクトのリテラル配列（`[Date, Symbol]`など）であるとき、Rigorはそれらのクラスを結果のユニオンに加えます。リテラルでない値は無視されるため、Rigorが静的に見られないクラスをでっち上げることはありません。

## 自前のオーバーレイを書く

`signature_paths:`配下の`.rbs`ファイルで自前のHKT URIを登録できます。アノテーションはクラスまたはモジュール宣言にアタッチします（RBS構文の要件です）:

```ruby
%a{rigor:v1:hkt_register: uri=my_app::box arity=1 variance=out bound=untyped}
%a{rigor:v1:hkt_define: uri=my_app::box params=K body=K | nil}
class MyAppBoxOverlay
end
```

守るべきルール:

- **URIは名前空間付きでなければならない**（`<author>::<name>`）── オーバーレイ間の衝突を防ぐためです。
- **ペイロードはスペース区切りの`key=value`ペアを使用する**。RBSの`%a{...}`構文はクォートを拒否するため、JSONペイロードはパースされません。
- **`body=`はペイロードの末尾までを丸ごと消費する**ため、スペース、`|`、`[]`にエスケープは不要です。
- **`params=`は大文字識別子のカンマ区切りリスト**（`params=K`または`params=T,E`）です。
- **`bound=`は`untyped`（デフォルト）または素のクラス名を受け付ける**。

Rigorは読み込まれた`.rbs`ファイルをスキャンしてこれらのアノテーションを探し、バンドルされた組み込みの上にマージします（URI衝突時は後勝ちになるため、必要に応じてオーバーレイで`json::value`を上書きできます）。

## ボディの文法

| 形式 | 例 | 意味 |
| --- | --- | --- |
| アトム | `nil` / `true` / `false` / `bool` / `untyped` | 定数と`Dynamic[top]` |
| 名前的クラス | `Integer` / `String` / `Foo::Bar` / `::String` | クラスインスタンス型 |
| パラメータ参照 | `K`、`T`、`E`（`params`にあるとき） | 簡約時に代入される |
| パラメータ化された名前的型（nominal type、公称型とも） | `Array[K]`、`Hash[K, V]` | ジェネリッククラス適用 |
| HKT適用 | `App[json::value, K]` | 再帰またはネストされたHKT適用、遅延簡約される |
| ユニオン | `A \| B \| C` | アームのユニオン |
| 条件 | `(K <: String ? Integer : Float)` | 型テストで分岐 |

`params`内の大文字の名前は、`::`または`[`が続く場合を除きパラメータ参照として扱われます。`::`や`[`が続く場合はクラス名として扱われます（`K`はパラメータ、`K[X]`は`X`に適用されたクラス`K`）。

### 条件型

条件型を使うと、境界型に基づいてボディを分岐できます:

```ruby
%a{rigor:v1:hkt_define: uri=my_app::result params=K body=
  (K <: String ? Integer : Float)
}
```

3つのテスト演算子がサポートされています:

| テスト | 例 | 意味 |
| --- | --- | --- |
| `<:`（部分型） | `K <: String` | `K`が`String`の部分型（subtype）のとき真 |
| `==`（構造的等価） | `K == :symbol` | `K`が右辺と等しいとき真 |
| `in [...]`（メンバーシップ） | `K in [String, Symbol]` | `K`がいずれかの列挙された選択肢と等しいとき真 |

レデューサは**3値判定**を使用します: 真と証明された場合は`then`ブランチを簡約し、偽と証明された場合は`else`ブランチを簡約し、未決（例: `Dynamic[top]`）の場合は両方のブランチを保守的にユニオンします。ブランチはユニオンとネストされた条件を受け付けます:

```ruby
%a{rigor:v1:hkt_define: uri=my_app::numeric params=E body=
  (E <: Integer ? Integer
    : (E <: Float ? Float
      : (E <: String ? Integer | Float | nil
        : untyped)))
}
```

テストの両辺は単一のアームでなければなりません（必要に応じてユニオンを別の`App[...]`でラップしてください）。

## 遅延「結び目固め」簡約

`json::value`のボディは`Array[App[json::value, K]]` ── 自己参照 ── を含みます。無限ループを避けるため、Rigorは`(uri, args)`ペアの進行中スタックを追跡します。すでにスタック上にある`App[...]`に遭遇すると、さらに展開する代わりに`json::value[...]`キャリアをそのまま残します:

```text
Union[ nil, true, false, Integer, Float, String,
       Array[ json::value[String] ],
       Hash[ String, json::value[String] ] ]
```

下流のチェックは、未展開の`json::value[...]`キャリアをその`bound`（デフォルト`Dynamic[top]`）経由で扱います。ステップバジェット（呼び出しサイトあたりデフォルト64ステップ）が暴走する展開を制限し、使い果たした場合は`bound`にフォールバックします。

## まだしないこと

- **バインダー抽出を伴うパターンマッチ**（`E <: [:if, _, A, B] ? ...`） ── 条件はパターンから新しい型変数を束縛することなくyes/no/maybeをテストします。
- **複数引数の非再帰コンテナ**（`Result[T, E]` / `Maybe[T]`） ── シールドユニオンコンテナ形状はまだサポートされていません。
- **糖衣構文** ── 現在は`%a{rigor:v1:hkt_register / hkt_define}`が唯一の構文であり、再帰的`type`エイリアスの略記はまだありません。
- **プラグイン側の登録** ── レジストリを埋めるのはRigorバンドルの登録とユーザー`.rbs`オーバーレイのみです。

## 次に読むもの

- レデューサが出力するキャリア一覧については[第2章: 日常的に出会う型](../02-everyday-types/)。
- より広い`%a{rigor:v1:...}`アノテーション文法については[第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/)。
- Rigorが完全な高階推論ではなく軽量HKTを使う理由については[付録: 型理論との接続](../appendix-type-theory/)。
