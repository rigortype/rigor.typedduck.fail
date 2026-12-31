---
title: "定義と参照の検索"
description: "rigortype/rigor docs/manual/20-navigating-code.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/20-navigating-code.md"
sourcePath: "docs/manual/20-navigating-code.md"
sourceSha: "c2ab750f5e3a0515433bc503b9198d96477a12e4360c3740aa140e5e69daef79"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-24T20:14:12+09:00"
translationStatus: "translated"
sidebar:
  order: 9020
---

メソッドの名前変更、削除、またはシグネチャの変更を行う前に、何がそれを定義しており、誰がそれを呼び出しているかを知りたいことがあります。エディタを使わずにシェルからそれに答える3つのコマンドがあります: `rigor symbols`、`rigor definition`、および`rigor references`です。これらは**実験的（experimental）**であり、フラグや`navigation/v0` JSONドキュメントは今後変更される可能性があります。

回答は読むべき箇所のリストです。**空のリストを含め、いずれもメソッドが未使用であることを証明するものではありません**。[回答が見落とすもの](#回答が見落とすもの)を参照してください。

以下の例は`paths: [lib]`を持つ小規模なプロジェクトからのものです。`definition`と`symbols`は`paths:`内のファイルから宣言を取得し、`references`はgitが無視しないプロジェクト内のすべてのファイルを読み取ります。`references`の回答は`not seen:`行で、`symbols`の回答は`not listed:`行で終わります（以下では示されている場合を除き省略しています）。`definition`はそのような文を出力しません。

## 名前を見つける

`rigor symbols`は、プロジェクトが宣言しているクラス、モジュール、メソッド、および定数のうち、完全名にクエリを含むものを一覧表示します:

```sh
rigor symbols total
```

```text
2 declarations matching "total"
method Demo::Invoice#total  lib/demo/invoice.rb:15
method Demo::Invoice#total_label  lib/demo/invoice.rb:19
```

出力された名前は下の2つのコマンドのターゲットになりますが、どちらのコマンドもそれを拒否する場合があります（`references`はメソッドのみを受け取り、`definition`は`attr_reader`など`def`によって書かれていないメソッドを拒否します）。ターゲットは`Foo`、`Foo#bar`、`Foo.baz`、または`FILE:LINE:COL`（1始まり、列はバイト数でカウント）です。プロジェクト名の末尾のみに一致する名前を指定すると、候補を一覧表示して終了コード`2`で終了します:

```text
$ rigor definition 'Invoice#total'
rigor definition: ambiguous symbol; ask again with one of the candidates
Demo::Invoice#total
```

## どこで定義されているか？

```sh
rigor definition 'Demo::Invoice#total'
```

```text
lib/demo/invoice.rb:15:9
        def total
            ^
```

`--overrides`は、プロジェクトのサブクラスおよびインクルード元がこの定義より前に置く定義を追加します;それらのために読み取られるのは`paths:`内のファイルのみです。この定義がオーバーライド（override）する祖先定義は一覧表示されず、`paths:`の外（例えば`spec/`内）で再オープンされたクラスは黙って欠落します。拒否はオール・オア・ナッシングであり、終了コード`1`で終了します: `attr_reader`に対する`rigor definition 'Demo::Invoice#number'`は`rigor definition: site_unrecoverable`を出力します。

## 誰が呼び出しているか？

```sh
rigor references 'Demo::Invoice#total'
```

```text
references to `total` of Demo::Invoice#total
3 bound (definitions: 1, calls: 2), 2 unresolved, 0 foreign, 2 inert, 0 other_name: 7 rows
bound definitions: 1 (2 unresolved)
lib/demo/invoice.rb
  15:9 def total
bound calls: 2 (2 unresolved)
lib/demo/checkout.rb
  11:23 "paid #{invoice.total}"
lib/demo/invoice.rb
  20:17 "total: #{total}"
unresolved site.untyped-receiver: 1
lib/demo/checkout.rb
  19:14 [entry.total, entry.reference_code]
unresolved mention.symbol: 1
lib/demo/invoice.rb
  5:27 SORT_KEYS = %i[number total].freeze
foreign: 0 (--verdict foreign lists them)
inert: 2 (--verdict inert lists them)
other_name: 0 (--verdict other_name lists them)
not seen: names built at run time (send, public_send, define_method with a computed name); callers outside the corpus (a gem, the framework, a vendored directory, a submodule); git-ignored files; calls that do not spell the name (Foo.new for initialize, x.(), interpolation, for, &x, pattern matching)
```

その名前が綴られているすべての行が出力またはカウントされます。最初の行は、それらの行が属する**ファミリー（family）**を名指しします。これは問い合わせたクラスよりも広い場合があります: `Coupon < Discount`の双方が`label`を定義している場合、`Coupon#label`について尋ねると``references to `label` of Demo::Coupon#label, Demo::Discount#label``と回答されます。名前変更はファミリー全体を対象とするか、一切行わないかのどちらかです。

- **`bound`**: Rigorがそのファミリーに帰属させる定義または呼び出し。
- **unresolved（未解決）**: 理由コード付きで判定できなかった行。ここでは`entry`に既知の型がないため、`entry.total`はこのメソッドである場合もそうでない場合もあります。未解決行は非呼び出し元**ではありません**。
- **mentions（言及、`mention.*`、未解決に含まれる）**: シンボル、文字列、テンプレート語、コード風コメントとしての名前。`before_action :name`やビューが唯一の呼び出し元である場合もあります。`--mentions`を渡すか、どの呼び出し行も`bound`または未解決でない場合を除き、各グループは最初の5行を表示します。
- **`foreign`、`inert`、`other_name`**: 別の何かであると判定されたもの（別のクラスのメソッド、散文のコメントや文字列を含む呼び出しではない語、同じ名前の変数）。`--verdict NAME`で一覧表示できます。

属性（attribute）は2つのメソッドです。`Foo#bar`と`Foo#bar=`のそれぞれについて問い合わせてください: どちらも他方の呼び出しを束縛せず、`attr_*`行は`bound`定義ではなく、`@bar`は`other_name`の下に入ります。名前を共有しているだけのパラメーターやキーワードもそこに記載され、属性の一部ではありません。

エディタとは異なり、このコマンドはその名前を綴るファイルの型付けに時間制限を設けません。[CLIリファレンス](../02-cli-reference/#rigor-references)にフラグと終了コードの一覧があります。

## 回答が見落とすもの

実行時に構築される名前は行を残しません。次のクラスを考えてみてください:

```ruby
module Demo
  class ReportExporter
    def initialize(rows)
      @rows = rows
    end

    def export_csv
      @rows.map { |row| row.join(",") }.join("\n")
    end

    def export_tsv
      @rows.map { |row| row.join("\t") }.join("\n")
    end
  end
end
```

別のファイルが計算された名前を通じてこれを呼び出します（`:tsv`を伴う`@exporter.public_send("export_#{format}")`など）。`export_tsv`に対する回答には自身の`def`のみが含まれ、他には何も含まれません:

```text
$ rigor references 'Demo::ReportExporter#export_tsv'
references to `export_tsv` of Demo::ReportExporter#export_tsv
1 bound (definitions: 1, calls: 0), 0 unresolved, 0 foreign, 0 inert, 0 other_name: 1 rows
bound definitions: 1 (0 unresolved)
lib/demo/report_exporter.rb
  13:9 def export_tsv
bound calls: 0 (0 unresolved)
...
```

このメソッドは生きています。すべての回答の先まで、名前の一部（`git grep --untracked -n 'export_'`）や`send`、`public_send`、`define_method`を検索してください。他にどの回答も見落とすものとして、プロジェクトのファイル外の呼び出し元（gem、フレームワーク、ベンダリングされたディレクトリ、サブモジュール）、git無視されたファイル、および名前を綴らない呼び出し（`initialize`に対する`Foo.new`、`x.()`、式展開、`for`、`&x`、パターンマッチ）があります。

クラスやモジュールに対しては`references`の回答はありません: `definition`がそれを宣言する箇所を一覧表示し、その使用箇所はテキスト検索で見つけます。

## エージェントから

同梱の[`rigor-navigate`](../08-skills/)スキルは、AIエージェントが何かを名前変更または削除する前にこの手順を案内します。[MCPサーバー](../10-mcp-server/)では、同じドキュメントが`rigor_symbols`、`rigor_definition`、および`rigor_references`から得られます。束縛の振る舞いは[ナビゲーション仕様](../../internal-spec/navigation/)です。
