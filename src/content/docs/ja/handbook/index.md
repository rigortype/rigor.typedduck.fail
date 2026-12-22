---
title: "Rigorハンドブック"
description: "rigortype/rigor docs/handbook/README.mdからインポートされたドキュメントの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/README.md"
sourcePath: "docs/handbook/README.md"
sourceSha: "c55a7d5014efb5ecca214032801b3a5424c03a007eb4f77b7c82104f27d62a52"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-09-08T23:15:10+09:00"
translationStatus: "translated"
sidebar:
  order: 1000
---

Rubyプログラマー向けに書かれた、Rigorの型モデルの解説です。静的型付けの予備知識は前提にしません。最初に読むときは順番どおり通読し、必要なときに章単位で参照してください。

## 想定読者

業務でRubyを書いていて、`nil`への`NoMethodError`に何度かぶつかったことがあり、次のような疑問を持っている人を想定しています:

- `rigor check`は実際に何を見ているのか？
- なぜこの式に警告を出したのか。もっとよくあるのは、なぜ自分が想定した式に警告を出さなかったのか？
- 推論が及ばないとき、`.rb`ファイルに注釈を書き散らさずにどう推論を補強すればよいか？

ハンドブックはこれらの疑問に答えます。エッジケースについては[正規型仕様](../type-specification/)が拘束力のある情報源であり、インストール・CLIフラグ・設定キー・ベースライン（baseline）・CIは[ユーザーマニュアル](../manual/)が扱います。

## 目次

1. [**はじめに**](01-getting-started/): `rigor check`の実行、診断の読み方、「注釈は書かない」というスタンス。
2. [**日常的に出会う型**](02-everyday-types/): 定数、整数の範囲、リファインメント（refinement、篩型とも）、ユニオン（union、合併型とも）、`Dynamic[top]`。
3. [**ナローイング**](03-narrowing/): `if`、`case`、述語メソッドが、分岐ごとに変数の型をどう絞り込むか。
4. [**タプルとハッシュシェイプ**](04-tuples-and-shapes/): `[a, b, c]`や`{key: value}`リテラルのための構造的なキャリア（carrier）、およびシェイプ（shape）射影（`pick_of`、`omit_of`、`partial_of`、`required_of`、`readonly_of`）。
5. [**メソッドとブロック**](05-methods-and-blocks/): 引数の型付け、戻り値型の推論、ブロックパラメータ、アリティ（arity）。
6. [**クラス**](06-classes/): インスタンス側とクラス側、`self`、`attr_accessor`、`Data.define`。
7. [**RBSとRBS::Extended**](07-rbs-and-extended/): `.rbs`ファイル、インラインRBSコメント、`%a{rigor:v1:…}`ディレクティブによる推論の後押し。
8. [**エラーの読み方**](08-understanding-errors/): 診断の読み方、ルールが発火する理由または沈黙する理由、そして静かにする方法（カタログは[マニュアル: 診断](../manual/04-diagnostics/)）。
9. [**プラグイン**](09-plugins/): プラグインを使うべきタイミングと、[examples/](https://github.com/rigortype/rigor/blob/master/examples/README.md)および[plugins/](https://github.com/rigortype/rigor/blob/master/plugins/README.md)へのポインタ。
10. [**Sorbetとの共存**](10-sorbet/): [`rigor-sorbet`](../manual/plugins/rigor-sorbet/)を使用して、RBSで書き直すことなく`sig { ... }`、RBIファイル、`T.let` / `T.cast` / `T.must` / `T.unsafe`を読み取る方法。
11. [**`rigor sig-gen`でRBSを生成する**](11-sig-gen/): 推論結果からのRBS発行、`--print` / `--diff` / `--write` / `--check`モード、`--params`ポリシー、RSpecを意識した観察。
12. [**軽量HKT（JSON.parseとその仲間たち）**](12-lightweight-hkt/): `JSON.parse` / `YAML.safe_load`のような再帰的な直和型（sum type）をRigorがどのようにモデル化するか、呼び出しサイトの判別子、カスタム`.rbs`オーバーレイ。

### 付録: 他の型チェッカーから来た場合

Rigorの語彙を他のツールのメンタルモデルに対応付ける言語間リファレンスです:

- [**TypeScriptから来た場合**](appendix-typescript/): 構造的型付けvs名前的型付け（nominal typing）＋リファインメント、`unknown` / `any` / `never` ↔ `Top` / `Dynamic[top]` / `Bot`、型ガード ↔ `predicate-if-true`。
- [**PHPStanから来た場合**](appendix-phpstan/): 共通のリファインメント語彙（`non-empty-string`、`Integer[min..max]`、`numeric-string`）、`@phpstan-assert*` ↔ `RBS::Extended`、ベースライン。
- [**mypy / Pyrightから来た場合**](appendix-mypy/): <ruby>漸進的型付け<rp>（</rp><rt>gradual typing</rt><rp>）</rp></ruby>の類似点、`Literal` ↔ `Constant`、`TypeGuard` / `TypeIs` ↔ 述語、`Protocol` ↔ RBSの`interface`。
- [**Steepから来た場合**](appendix-steep/): SteepとRigorの間での`.rbs`ファイルの共有、各ツールが付け加えるもの、両方の併用。
- [**TypeProfから来た場合**](appendix-typeprof/): プログラム全体vsローカル推論、`rigor sig-gen` vs `typeprof`、診断vsRBS出力。
- [**Java / C#から来た場合**](appendix-java-csharp/): 推論優先vsアノテーション優先、レコード ↔ `Data.define`、`Optional<T>` / `string?` ↔ `T?`、分散（variance）、到達不能節のチェック。
- [**Rustから来た場合**](appendix-rust/): `Option<T>` ↔ `T?`、`Result` ↔ raise、`enum` ↔ `Data.define`のユニオン、`match` ↔ `case`/`in`、トレイト ↔ RBSの構造的インターフェース。
- [**Goから来た場合**](appendix-go/): 暗黙的に満たされる`interface` ↔ RBSの`interface`、`any` ↔ `Dynamic[top]`、型switch ↔ `case`/`in`、ユニオン/リファインメント。
- [**Elixirから来た場合**](appendix-elixir/): 漸進的型付けとサクセスタイピングの類似点、パターンマッチング＋ガード ↔ ナローイング（narrowing）、集合論的型（`~T`、`T - U`）。

### 付録: プロトコルと構造的型付け

- [**プロトコル、インターフェース、構造的型付け**](appendix-protocols-and-structural-typing/): RBSの構造的`interface`（Goの`interface`やPythonの`Protocol`のようなもの）と、プラグイン宣言によるパススコープのプロトコル契約（contract）を整理し、「どちらが欲しいのか？」ガイドを提供します。

### 付録: 型理論との接続

- [**型理論との接続**](appendix-type-theory/): Rigorの語彙を形式的な型理論の概念（束、サブタイピング（subtyping）vs漸進的一貫性、分散、occurrence typing、エフェクトシステム）に対応付け、非目標を列挙します。
- [**リスコフの置換原則**](appendix-liskov/): なぜLSPがRubyに適用されるのか、Rigorの「厳密な戻り値、寛容なパラメータ」規則がどのように共変（covariant）な戻り値と反変（contravariant）なパラメータと一致するのか、そしてRigorがどの振る舞い的義務を強制しないのか。

## 読み方

各章は理論を最小限に抑え、例を多く載せています。すべての例はMRIで素のまま動く現実のRubyコードであり、その周りの解説文は`rigor check`がそのコードに対して言うであろう内容です。

スニペット中に`assert_type(...)`行が現れたら、それはRigorの内部観察用ヘルパーであり、実行時チェックではありません。プログラム上のその位置で推論された型を固定し、解説文と実際の解析器出力を比較できるようにするためのものです。`dump_type(...)`も同じ趣旨ですが、不一致でも失敗せずに通知を出力します。

スニペットの記法:

```ruby
n = 1 + 2
assert_type("3", n)  # Rigorがリテラル和をたたみ込む
```

これは「`assert_type`呼び出しの位置で、Rigorの`n`に対する推論が`3`、つまりたたみ込まれたリテラル値になっている」という意味です。

用語の約束 ── **「interface」**: RigorのRBS `interface`は（Javaの`implements`のような）名前的ではなく、（Goの`interface`やPythonの`Protocol`のような）*構造的*です。各章の初出では**「構造的インターフェース」**または**「RBSインターフェース」**と限定します。

ハンドブック外のより深い参照文書:

- [`docs/types.md`](../types/): 1ページのメンタルモデル。
- [`docs/type-specification/`](../type-specification/): 正規型仕様。

## このハンドブックの非目標

ハンドブックは数時間で通読できることを目指しています。短く保つために:

- Rubyそのものの入門は**しません**（`def`、`class`、ブロック、モジュール、`attr_*`、正規表現、RBSの基礎は前提とします）。
- 全エッジケースは扱い**ません**（それらは[型仕様](../type-specification/)にあります）。
- プラグインの作成には踏み込み**ません** ── それは[examples/](https://github.com/rigortype/rigor/blob/master/examples/README.md)の役割です。第9章は1ページのポインタです。
