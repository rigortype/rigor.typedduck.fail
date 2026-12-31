---
title: "ナビゲーションコマンド: `navigation/v0`"
description: "rigortype/rigor docs/internal-spec/navigation.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/navigation.md"
sourcePath: "docs/internal-spec/navigation.md"
sourceSha: "1c9ba8a77f39e98ac8468fee8cbb77ac6f73c0248464a6dfce4bb24128c92cdb"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-25T20:39:00+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

Status: **Draft, experimental.**エディタを持たないエージェントがプロジェクトをナビゲートするために実行するコマンドの拘束力のある仕様（[ADR-142](../../adr/142-agent-navigation-commands/)）。現時点では`rigor definition`、`rigor references`、および`rigor symbols`が対象である。`navigation/v0`は凍結されていない: 破壊的変更は`revision`をバンプし、コマンドとフラグは互換性保証の対象外である（[`docs/compatibility.md`](../../compatibility/)）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と同様に解釈される。

## 計算

ナビゲーションコマンドは、`rigor lsp`が構築するワールド（読み込まれた設定に基づく`LanguageServer::ProjectContext`）を、1回のリクエストのために、リクエストスコープ内で、ディスク上のそのままのファイルから構築する。新たな解析は追加せず、次の実行のために何も保持しない。ディスク上の同じファイルと同じ位置に対して、コマンドとエディタは単一の計算結果を読まなければならない（MUST）。

## ターゲット

`rigor definition`と`rigor references`は`TARGET`を取り、`rigor symbols`は自由な`QUERY`を取る。

`TARGET`はシンボルまたは位置である。`:`と数字で終わる引数は位置とみなす。

| 引数 | 解釈 |
| --- | --- |
| `Foo`, `Foo::Bar`, `::Foo` | クラス、モジュール、または定数 |
| `Foo#bar`, `Foo#bar?`, `Foo#bar!`, `Foo#bar=`, `Foo#==`, `Foo#[]`, `Foo#<=>` | インスタンスメソッド |
| `Foo.baz`, `Foo::Bar.baz` | 特異メソッド |
| `Foo::bar`（最後のセグメントが小文字） | 使用法エラー（ヒント`Foo.bar`を表示） |
| `FILE:LINE:COL` | 位置 |

**位置**。`LINE`と`COL`は1始まりである。`COL`は`rigor type-of`と同様にバイト数をカウントする。ファイルに存在しない行、およびその行の末尾より2つ以上後ろの列は使用法エラーである。

**シンボル解決**（ADR-113 WD3）。クラス部分は、プロジェクトの設定されたファイルが宣言または書き込みを行う名前と照合される: すべてのクラスおよびモジュール、ならびにファイルが代入を行うすべての定数（任意の右辺、`||=`、多重代入、エイリアス）が、その書き込みがレキシカルプレフィックスとともに綴る名前のもとで対象となる。完全な修飾一致が優先される。一致がない場合、末尾の`::`セグメントが書かれた名前と等しいすべてのプロジェクト名が候補となる: コマンドはそれらを列挙して終了コード`2`で終了する（候補がちょうど1つの場合も同様）。先頭に`::`を付けて書かれた名前は完全一致するか、まったく一致しないかのいずれかである。候補が存在しない場合は`unknown_symbol`となる。RBSまたはgemのみが宣言する名前、およびプロジェクトファイルが宣言しない場合の`Object`はunknownであり、プロジェクト候補より優先されることは決してない。

**クラスまたはモジュールとしてどのファイルも宣言しない定数**（値、または`Al = Real`のようなエイリアス）は、それへの参照と同じように応答する: シンボル自体は`site_unrecoverable`で拒否し、そのメソッド（`Al#m`）は`opaque_receiver`で拒否する。その定数は参照が書かれた箇所でのみ型付けされるため、書き込み元ファイル内の位置からはそれを通じた呼び出しを解決できる場合がある（MAY）。

## `rigor definition`

```text
rigor definition [--format=text|json] [--overrides] [--config=PATH] TARGET
```

- **位置**。サイトはディスク上の同じバイト列に対して`textDocument/definition`が応答する位置と等しくなければならず（MUST）、拒否時はエディタがログに出力する理由を伴う（[`language-server.md`](../language-server/) § "Definition"）。コマンドは列をプロトコルのUTF-16列に変換するだけである。
- **メソッドシンボル**。正確なクラスに対する`Reflection::DefinitionAnswer.for_method`であり、`#`ではインスタンス側、`.`では特異側を対象とする。これは呼び出しではなくクラスのメソッドのルックアップである: 祖先を辿るが、呼び出しのチェック（可視性（visibility）、プラグインが提供するメンバー、refinement、テーブルが配置できないミックスイン、`method_missing`、`initialize`を読む`Foo.new`）は一切適用しないため、シンボルが応答する箇所でも呼び出しは拒否されることがある。
- **クラスまたは定数シンボル**。`Reflection::DefinitionAnswer.for_declaration`: すべての`class` / `module`ヘッダーおよびクラスを作成する定数書き込み。値定数またはエイリアスは`site_unrecoverable`で拒否する。
- **拒否**は全か無か（all or nothing）である: 部分的なサイトは出力しない。理由はエディタの閉じたリストと、このコマンド固有の`unknown_symbol`である。`def`で定義されない名前（`attr_*`、`define_method`、`alias`）は`site_unrecoverable`で拒否する。
- **`--overrides`**は、メソッドシンボルに対して、そのクラスを祖先に持つプロジェクトのクラスおよびモジュールが先頭に置く定義を追加する（`DefinitionAnswer.with_descendants`）。**オーバーライドの読み取りには設定されたファイルのみが読まれ**、他のファイル（テストのサブクラス、サポートモジュール）からサイトが列挙されることはない: 応答は両方のフォーマットでその旨を示す（`overrides_scope`）。テーブルが記録する子孫の中で定義を列挙できない子孫がある場合、応答全体が拒否される: `Anon = Class.new(User) do def anon … end`のようにテーブルに見えないクラスは、ここでもエディタでも暗黙のうちに不在となる（[#4188](https://github.com/rigortype/rigor/issues/4188)）。位置、およびメソッドを持たないシンボルに対しては、このフラグは何も変えない。拡張された応答は見落としうるものを明示する;いずれの表明も応答を拒否することはない:
  - `includers_open`（モジュールのインスタンスメソッドの場合のみ）: テーブルが配置できないミックスインがそのモジュールをインクルードしうる場合（設定のディレクトリ配下のすべてのRubyファイルに対する`References::ReverseAncestry#open?`）、または設定されたファイル外のファイルがそのモジュールまたは記録されたインクルード元の1つをinclude、prepend、extend、あるいはサブクラス化している場合（それらのファイルに対するエディタの読み取り;名前は最後のセグメントで比較される）に`true`となる。`false`であっても他のインクルード元が存在しない証明にはならない（ビューにヘルパーをミックスインするフレームワークは呼び出しを書かない）。クラスおよびモジュールの特異メソッドに対しては`null`である。
  - `outside_definers_possible`: 設定されたファイル外のファイルに対するエディタのスキャンが、ターゲットの子孫上でその名前を定義しうるクラスまたはモジュールを見つけた場合に`true`となる（エディタが呼び出しを拒否するチェックの1つ）;そこにある宣言がそのようなファイルで宣言されていないモジュールをミックスインしている場合も該当する。`false`も証明にはならない: そのスキャンは値ではなく名前を読むためである。

## `rigor references`

```text
rigor references [--format=text|json] [--limit=N] [--offset=N] [--mentions] [--verdict=NAME] [--deadline=SECONDS] [--config=PATH] TARGET
```

メソッド名のすべての出現（spelling）を判定別にグループ化したもの: ディスク上のバイト列に対して読まれる[`language-server.md`](../language-server/) § "References"の名前台帳（`References::Ledger`、[ADR-136](../../adr/136-references-and-rename/)）である。`TARGET`はメソッドシンボルまたは位置であり、クラスまたは定数シンボル（`Foo`）は使用法エラーである。

- **位置**。`def`名または呼び出しの名前。`bound`行は、デッドラインなしでディスク上の同じバイト列に対して`textDocument/references`が応答する位置（定義を含む、`includeDeclaration`）と等しくなければならない（MUST）。拒否時はエディタがログに出力する理由を伴う。
- **メソッドシンボル**。クラスは`definition`と同様に解決される。ルックアップはそのクラスの、`#`ではインスタンス側、`.`では特異側に対して行われる:
  - クラスのチェーン上の最初の定義元（definer）（またはチェーン上に定義元がない場合は暗黙の`Object`末尾）が`def`を記録している場合、そのファミリーは`def`上のカーソルと同様に、その定義元の所有者とサイドからシードされる: `Sub#inherited`は`Base`からシードされる。トップレベルの`def`は、その上のカーソルと同様に`definer.unowned`で拒否する。
  - `def`で定義されない名前は、プロジェクトの子孫にわたるそのクラスの正確なレシーバー上の呼び出しとしてシードされ、その呼び出しが拒否する理由で拒否する: `attr_*`名は呼び出しがバインドする箇所で応答し、`define_method`名は`definer.unowned`で拒否する。どのテーブルも保持していない名前はルックアップの理由で拒否する。
  - 演算子名（`==`、`[]`）は`no_target`で拒否する: 台帳は識別子のみを検索するためである。
- **型付け**。デフォルトではデッドラインなし: その名前のオープンな呼び出しを持つすべてのファイルが、台帳のtier 2が読み取る範囲で型付けされる（[`language-server.md`](../language-server/) § "The ledger's tier 2"）。`--deadline SECONDS`はエディタの打ち切りを復元し、型付けされないまま残ったファイルの呼び出し行は`world.incomplete`になる。
- **ディスクのみ**。開かれたバッファはないため、`world.unsaved`になる行はない。

### `rigor symbols`

```text
rigor symbols [--format=text|json] [--limit=N] [--offset=N] [--config=PATH] QUERY
```

出力されるそのままの名前が大文字・小文字を区別せずに`QUERY`を含む、設定されたファイルの宣言（[ADR-142](../../adr/142-agent-navigation-commands/) WD1）。

- **クエリ**。修飾名全体に対してリテラルに照合されるため、`#`、`.`、`::`はテキストとして扱われる（`Issue#clos`）。`TARGET`ではない。UTF-8として読み取られる;空のクエリ、有効なUTF-8でないクエリ、または1つ以外の引数の個数は使用法エラーである。
- **読み取り**。発見フォールドのファイルごとのバンドルと、一致を宣言する各ファイルのパースのみを行う。型環境、プロジェクトスキャン、またはスコープは構築されず、何も型付けされない: コマンドは位置が読み取るフォールドビュー（環境を構築する）ではなく、`ProjectContext#discovery_fold_for`からフォールドを取得する。
- **行**。宣言サイトごとに1行であり、それぞれ種別（`class`、`module`、`method`、`constant`）、名前、メソッドのサイド、およびファイルと名前の行番号を持つ。フォールドが保持するすべてのサイトが列挙され、再オープンとメソッドの両方のファイルが含まれる。クラスまたはモジュールを作成する定数書き込み（`K = Class.new`、`M = Module.new`、`S = Struct.new(:a)`）は定数としてではなく、`class`または`module`行として列挙される。裸の`module_function`がカバーするメソッドは両方のサイドに列挙される。
- **行番号なし**。ファイル内の`def`がそこで定義していないメソッド（`attr_*`、`define_method`、`alias`、`Struct`または`Data`のメンバー、`def_delegators`、`class_attribute`）は、そのファイルに対して行番号なしで1回列挙され、コマンドが位置を特定できる`def`ではなく呼び出しまたはエイリアスが作成した旨が示される。同じ名前の`attr_*`と`def`の両方を持つファイルはその`def`の行番号を示し、その名前を後に`alias`または`alias_method`が取る`def`も同様である（ただしブロック内（`included do`）に書かれたものは除き、その行は所有者を持たない）。ファイルがもはや生成しない宣言（フォールドが読み取ってからバイト位置が移動したもの）にも行番号がなく、そのように失われた型は`constant`として列挙される。
- **名前**。シンボル文法がそれを同じクラス、メソッド、およびサイドとして読み戻し、§ "ターゲット"のリゾルバが完全一致する場合にのみ名前が列挙されるため、そのまま`rigor definition`および`rigor references`に引き渡すことができる;それらは依然として拒否することがある（`rigor references`はクラスや定数および演算子名を拒否し、`rigor definition`は値定数を拒否する）。そのため、文法が綴れない名前（`define_method("a b")`、無名クラス）、どのプロジェクトファイルも宣言しない名前のメソッド、トップレベルメソッド、およびUTF-8以外のエンコーディングで保持される名前は除外される。フォールドが再アンカーするコンパクトヘッダー配下の定数は、そのクラスと同様に命名される。
- **順序**。名前がクエリと等しい（大文字・小文字を無視して）行を先頭とし、その後は名前、種別、パス、行番号の順。
- **ページング**。`--limit`（デフォルト**200**）と`--offset`は、`references`と同様にチェックされる。合計は行の前に出力され、切り詰められたページはどの行を保持しているかを示す。
- **Rule 3**。すべての応答は、空であるかどうかにかかわらず、両方のフォーマットで、同じ項目を用いて、リストが保持していないものを明記する:
  - RBSまたはgemのみが宣言する名前;
  - 実行時に組み立てられる名前（計算された名前を伴う`define_method`または`attr_*`、`const_set`）;
  - 他のいくつかの呼び出しが作成する名前（`delegate`、`attr`、リテラルの`autoload`、`Struct`メンバーライター）;
  - `paths:`外のファイル、`exclude:`が除外するファイル、および読み取れないファイル（構文エラーのあるファイルはパーサが回復する範囲で列挙される）;
  - トップレベルメソッド、`def`内または`refine`ブロック内の`def`、およびオブジェクトまたはどのプロジェクトファイルも宣言しないクラスのメソッド（`def String.shout`）;
  - 受け取り側の名前の下にある継承、include、またはextendされたメソッド（サブクラスのもの、または`extend self`後の`M.x`）: メソッドはそれが書かれた場所に列挙される;
  - `class << self`内に書かれたクラスと定数、およびそのクラスのメソッド: フォールドの背後にあるウォークがそれらを記録しない;
  - 多重代入や`rescue =>`でパスにより書き込まれた定数、または計算されたベースを通じた定数（`klass::X = 1`）;
  - シンボル文法が綴れない名前、またはUTF-8でない名前。

  空の応答は、一致がないことはそのような名前が存在しない証明にはならないことも述べる。`bound`行を持たない`references`応答と同様に、`0`で終了する。

## 出力される内容

グループは台帳を網羅する: すべての行が出力またはカウントされ、各ヘッダーはそのすべての行の件数を持つ。順序は以下のとおり:

1. `bound`定義（`def`行）、続いて`bound`呼び出し（呼び出しおよび`super`）。`bound`グループのヘッダーは未解決行の件数も持つ。
2. `mention.*`以外の未解決理由コードごとにコード順で1グループ、続いて`mention.*`コードごとに1グループ。
3. `foreign`、`inert`、`other_name`ごとにカウント行を1つずつ出力し、`--verdict NAME`指定時はこれらも列挙する。

グループ内の行はパス順、次にバイトオフセット順にソートされる。グループの隣でその合計の外側として、スキャンが分類できなかったファイル、読み取れなかった（またはパスがUTF-8でない）ファイル、およびスキップしたバイナリファイルがパスで列挙される。未分類のテキストファイルは`mention.unclassified-file`行も持つため、両方の箇所に表示される。

- **Mention**。`mention.*`グループは先頭**5**行とその合計を列挙し、`--mentions`はすべてを列挙する。台帳の`call`形状または`super`行がいずれも`bound`でも未解決でもない場合（定義は数えない）、すべての`mention.*`グループが全件列挙され、デフォルトの`--limit`は適用されない。
- **ページング**。`--limit`（デフォルト**200**）と`--offset`は、グループをまたいで出力順に列挙行をページングする。ページから外れた行もそのグループのヘッダーにはカウントされ、列挙したより少ない行数しか出力しなかったテキスト応答はその旨を述べる。
- **ソース行**は`definition`と同様に**160文字**で切り詰められ、インデントを除いて出力され、名前の下にキャレットは付けない（[ADR-142](../../adr/142-agent-navigation-commands/)、2026-12-24改訂）。

### 台帳が見ることができないもの

すべての`ok`応答は、両方のフォーマットで、かつ定義以外を何も保持していないときも、台帳が以下を見ないことを明記しなければならない（MUST）: 実行時に組み立てられる名前、コーパス外の呼び出し元（gem、フレームワーク、vendorディレクトリ、サブモジュール）、git-ignoredファイル、および名前を綴らない呼び出し（`initialize`に対する`Foo.new`、`call`に対する`x.()`、`to_s`に対する文字列補間、`each`に対する`for`、`to_proc`に対する`&x`、`deconstruct`および`deconstruct_keys`に対するパターンマッチ; [ADR-136](../../adr/136-references-and-rename/) WD6）。`bound`行の件数は、その横に未解決行の件数を並べずに出力してはならない。いかなる行数もメソッドが未使用である証明にはならない。

## `rigor symbols`

```text
rigor symbols [--format=text|json] [--limit=N] [--offset=N] [--config=PATH] QUERY
```

出力されるそのままの名前が大文字・小文字を区別せずに`QUERY`を含む、設定されたファイルの宣言（[ADR-142](../../adr/142-agent-navigation-commands/) WD1）。

- **クエリ**。修飾名全体に対してリテラルに照合されるため、`#`、`.`、`::`はテキストとして扱われる（`Issue#clos`）。`TARGET`ではない。UTF-8として読み取られる;空のクエリ、有効なUTF-8でないクエリ、または1つ以外の引数の個数は使用法エラーである。
- **読み取り**。発見フォールドのファイルごとのバンドルと、一致を宣言する各ファイルのパースのみを行う。型環境、プロジェクトスキャン、またはスコープは構築されず、何も型付けされない: コマンドは位置が読み取るフォールドビュー（環境を構築する）ではなく、`ProjectContext#discovery_fold_for`からフォールドを取得する。
- **行**。宣言サイトごとに1行であり、それぞれ種別（`class`、`module`、`method`、`constant`）、名前、メソッドのサイド、およびファイルと名前の行番号を持つ。フォールドが保持するすべてのサイトが列挙され、再オープンとメソッドの両方のファイルが含まれる。クラスまたはモジュールを作成する定数書き込み（`K = Class.new`、`M = Module.new`、`S = Struct.new(:a)`）は定数としてではなく、`class`または`module`行として列挙される。裸の`module_function`がカバーするメソッドは両方のサイドに列挙される。
- **行番号なし**。ファイル内の`def`がそこで定義していないメソッド（`attr_*`、`define_method`、`alias`、`Struct`または`Data`のメンバー、`def_delegators`、`class_attribute`）は、そのファイルに対して行番号なしで1回列挙され、コマンドが位置を特定できる`def`ではなく呼び出しまたはエイリアスが作成した旨が示される。同じ名前の`attr_*`と`def`の両方を持つファイルはその`def`の行番号を示し、その名前を後に`alias`または`alias_method`が取る`def`も同様である（ただしブロック内（`included do`）に書かれたものは除き、その行は所有者を持たない）。ファイルがもはや生成しない宣言（フォールドが読み取ってからバイト位置が移動したもの）にも行番号がなく、そのように失われた型は`constant`として列挙される。
- **名前**。シンボル文法がそれを同じクラス、メソッド、およびサイドとして読み戻し、§ "ターゲット"のリゾルバが完全一致する場合にのみ名前が列挙されるため、そのまま`rigor definition`および`rigor references`に引き渡すことができる;それらは依然として拒否することがある（`rigor references`はクラスや定数および演算子名を拒否し、`rigor definition`は値定数を拒否する）。そのため、文法が綴れない名前（`define_method("a b")`、無名クラス）、どのプロジェクトファイルも宣言しない名前のメソッド、トップレベルメソッド、およびUTF-8以外のエンコーディングで保持される名前は除外される。フォールドが再アンカーするコンパクトヘッダー配下の定数は、そのクラスと同様に命名される。
- **順序**。名前がクエリと等しい（大文字・小文字を無視して）行を先頭とし、その後は名前、種別、パス、行番号の順。
- **ページング**。`--limit`（デフォルト**200**）と`--offset`は、`references`と同様にチェックされる。合計は行の前に出力され、切り詰められたページはどの行を保持しているかを示す。
- **Rule 3**。すべての応答は、空であるかどうかにかかわらず、両方のフォーマットで、同じ項目を用いて、リストが保持していないものを明記する:
  - RBSまたはgemのみが宣言する名前;
  - 実行時に組み立てられる名前（計算された名前を伴う`define_method`または`attr_*`、`const_set`）;
  - 他のいくつかの呼び出しが作成する名前（`delegate`、`attr`、リテラルの`autoload`、`Struct`メンバーライター）;
  - `paths:`外のファイル、`exclude:`が除外するファイル、および読み取れないファイル（構文エラーのあるファイルはパーサが回復する範囲で列挙される）;
  - トップレベルメソッド、`def`内または`refine`ブロック内の`def`、およびオブジェクトまたはどのプロジェクトファイルも宣言しないクラスのメソッド（`def String.shout`）;
  - 受け取り側の名前の下にある継承、include、またはextendされたメソッド（サブクラスのもの、または`extend self`後の`M.x`）: メソッドはそれが書かれた場所に列挙される;
  - `class << self`内に書かれたクラスと定数、およびそのクラスのメソッド: フォールドの背後にあるウォークがそれらを記録しない;
  - 多重代入や`rescue =>`でパスにより書き込まれた定数、または計算されたベースを通じた定数（`klass::X = 1`）;
  - シンボル文法が綴れない名前、またはUTF-8でない名前。

  空の応答は、一致がないことはそのような名前が存在しない証明にはならないことも述べる。`bound`行を持たない`references`応答と同様に、`0`で終了する。

## 出力

**テキスト**がデフォルトであり、そのレイアウトは契約ではない。拡張された応答は`overrides read from the configured files only`という行と、`true`である`includers_open`および`outside_definers_possible`それぞれについての行で終わる。各サイトは`path:line:col`、ソース行、および名前の下のキャレットである。ソース行は**160文字**で切り詰められる;名前が先頭120文字より後ろにある場合、切り出しはその40文字手前から始まる。候補は1行に1つ出力される。拒否時はstderrに`rigor definition: <reason>`を出力する。

このセクションの残りは、すべてのコマンドが書き出すフィールドテーブルのエンベロープを除き、`definition`について説明する。

`references`の場合、`ok`応答のテキストはファミリーを名指しし、5つの判定の件数、グループ（各`path`、続いて行ごとに1つの`line:col source`行）、ファイルリスト、および上記の声明を出力する。行にはキャレットがない: その列番号はファイル内の名前の位置をバイト単位でカウントしたものである。インデントが除かれ切り詰められている可能性のある出力テキスト内のカウントではない。

**`--format=json`**は、`64`および`70`以外のすべての終了ステータスに対して1つのドキュメントをstdoutに書き出す。すべてのオブジェクトにおいて、その種類のすべてのフィールドが存在する（空または該当なしの場合は`null`または`[]`）。

| フィールド | 内容 |
| --- | --- |
| `schema`, `revision` | `"navigation/v0"`, `1`. |
| `command` | `"definition"`、`"references"`、または`"symbols"`。 |
| `target` | `{argument, kind, path, line, column, class, method, scope}`: `argument`は渡されたまま; `kind`は`position`（`path`は記述のまま、`line`、`column`）、`symbol`（先頭の`::`を除いた`class`、`method`、`scope`は`instance`または`singleton`）、または`symbols`の場合は`query`（他のすべてのフィールドは`null`）。 |
| `overrides` | `--overrides`が指定されたかどうか。 |
| `status` | `ok`、`refused`、または`ambiguous`。 |
| `reason` | 拒否の理由、それ以外は`null`。 |
| `overrides_scope` | `--overrides`がメソッドシンボルの応答を拡張した場合は`"configured_files"`、それ以外は`null`。 |
| `includers_open` | モジュールのインスタンスメソッドを拡張した場合は`true`または`false`、それ以外は`null`。 |
| `outside_definers_possible` | メソッドシンボルの応答を拡張した場合は`true`または`false`、それ以外は`null`。 |
| `candidates` | 再問い合わせ用のシンボル一覧、それ以外は`[]`。 |
| `sites` | `[{path, line, column, mechanism, source, source_truncated}]`（エディタの順序）、`ok`以外は`[]`。 |

`references`はエンベロープ（`schema`、`revision`、`command`、`target`、`status`、`reason`、`candidates`）と以下を書き出す:

| フィールド | 内容 |
| --- | --- |
| `name` | メソッド名、`ok`以外は`null`。 |
| `family` | 行の判定対象となる`Owner#name` / `Owner.name`定義元一覧、`ok`以外は`[]`。 |
| `deadline` | 秒単位の`--deadline`、それ以外は`null`。 |
| `counts` | `{bound_definitions, bound_calls, unresolved, foreign, inert, other_name, total}`、`ok`以外は`null`。`total`は他の項目および全グループの`total`の合計。 |
| `groups` | `[{verdict, kind, reason, total, rows}]`（上記の順序）; `kind`は`bound`グループの場合は`definitions`または`calls`、それ以外は`null`; `reason`は`unresolved`グループに設定される。`bound`グループと判定済みグループは`total`が0でも存在する; `unresolved`グループは行を保持する場合のみ存在する。`ok`以外は`[]`。 |
| `rows` | `[{path, line, column, shape, source, source_truncated}]`（バジェットとページが出力するもの）。`shape`は台帳の出現形状（`def`、`call`、`super`、`symbol`、…）。 |
| `files` | `{unclassified, unreadable, binary}`、それぞれパスのリスト、`ok`以外は`[]`。 |
| `page` | `{limit, offset, listed, printed}`、`ok`以外は`null`。`limit`はリストを切り詰めない場合は`null`; `listed`はページング前に選択された行数をカウントする。 |
| `not_seen` | 台帳が見ることができないもの（文のリスト）、すべてのドキュメントに含まれる。 |

`symbols`はエンベロープ（`status`は常に`ok`、`reason`は`null`、`candidates`は`[]`）と以下を書き出す:

| フィールド | 内容 |
| --- | --- |
| `symbols` | `[{kind, name, side, path, line, note}]`、ページの行。`kind`は`class`、`module`、`method`、または`constant`; `side`はメソッドの場合は`instance`または`singleton`、それ以外は`null`;行番号が読み取れない場合は`line`が`null`となり、`note`がその理由を示す。 |
| `page` | `{limit, offset, listed, printed}`; `listed`は一致する行の総数。 |
| `not_seen` | リストが保持していないもの（文のリスト）、すべてのドキュメントに含まれる。 |

サイトの`path`は作業ディレクトリからの相対パスで、区切り文字は`/`である（作業ディレクトリ外のファイルは`..`）。`line`と`column`は1始まりで名前の位置を示す; `column`はバイト数をカウントする。`mechanism`は`def`、`block_def`、`unattributed_def`、`header`、`superclass_header`、`constant_write`、または`local`である。

## 終了ステータス

| ステータス | 意味 |
| --- | --- |
| `0` | 応答あり。 |
| `1` | 拒否。JSONドキュメントは引き続き出力される。 |
| `2` | 曖昧なシンボル。JSONドキュメントは引き続き出力される。 |
| `64` | 使用法エラー: どちらの形式でもないターゲット、存在しないファイルまたは場所、未知のフラグ、読み取れない設定。ドキュメントは出力されない。 |
| `70` | 実行がクラッシュした（`CLI::FATAL_ERRORS`）。ドキュメントは出力されない。 |

`bound`行が0件の応答は`0`である。

パーサがサポートしていない`target_ruby`を指定した設定は、`rigor check`が出す診断とともに`1`で終了し、ドキュメントは出力されない。
