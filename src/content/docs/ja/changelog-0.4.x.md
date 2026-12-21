---
title: "チェンジログ — 0.4.xアーカイブ"
description: "rigortype/rigor docs/CHANGELOG-0.4.x.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/CHANGELOG-0.4.x.md"
sourcePath: "docs/CHANGELOG-0.4.x.md"
sourceSha: "43c437b4726166a2febf8c3a789b62c6697688a02c3ca6320b88afd306503e91"
sourceCommit: "39fb67d80b97d044312c47961a9985a312dd8eba"
sourceDate: "2026-12-22T02:12:27+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

`0.4.x`開発サイクルのアーカイブリリースノートです——`0.4.0`から`0.4.9`まで。

フォーマットは[Keep a Changelog](https://keepachangelog.com/en/1.1.0/)に従い、プロジェクトは[Semantic Versioning](https://semver.org/spec/v2.0.0.html)に準拠しています。

このファイルは`0.4.0`から`0.4.9`までの静的アーカイブであり、プロジェクトのアーカイブルールに従ってメインの[`CHANGELOG.md`](https://github.com/rigortype/rigor/blob/master/CHANGELOG.md)から移動されました: **マイナーバンプ後の最初のリリース（ここでは`0.4.x` → `0.5.x`バンプ後の最初のリリースである`0.5.1`）の時点で、以前のマイナーの範囲全体が`docs/CHANGELOG-<old-prefix>.md`アーカイブファイルに移動されます**。

現在のサイクルのリリースノートは[`CHANGELOG.md`](https://github.com/rigortype/rigor/blob/master/CHANGELOG.md)に存在します。次のマイナーバンプの最初のパッチ（`0.6.1`）がリリースされたとき、同じルールに従って`0.5.x`ブロックが`docs/CHANGELOG-0.5.x.md`に移動されます。

## [0.4.9] - 2026-12-01

v0.4.9は引き続き正しいコードからの偽陽性を取り除きます: 網羅的な`case`/`when`、空チェックガード後の`Array#pop`、インデックス`0`からの範囲読み取り、ハッシュシェイプ（shape）のユニオンに対するキー読み取り、ループ本体が格納する値が不要な`nil`を拾わなくなり、別ファイルで再束縛されたモジュールフックや定数が古い型を残さなくなりました。第2の軸は堅牢性です: `rigor`、その設定ローダー、および`rigor mcp`は、不正な引数、設定ファイル、シグネチャファイル、JSON-RPCメッセージに対してバックトレースではなく明確なエラーを返すようになりました。また、`rigor mcp`はMCPリビジョン2026-07-28に対応してRigor同梱のスキルをClaude Codeに提供し、`rigor coverage`は`Dynamic`を返す呼び出しサイトの数を報告します。

### 追加

- **[rigor mcp]** `rigor mcp`が`server/discover`を含むMCPプロトコルリビジョン2026-07-28に対応し、`initialize`で開始するクライアントにも従来どおり応答するようになりました（[#3404](https://github.com/rigortype/rigor/pull/3404)）。
  - Claude Codeはまずstdioサーバーに2026-07-28をプローブします。プローブに対して起動が遅すぎるサーバーには、同じツール群を備えたレガシーハンドシェイク経由で接続されます。
- **[rigor mcp]** `rigor mcp`がMCP Skills拡張を通じてgem同梱スキルを提供するようになり、Claude Code v2.1.331+はインストール済みバイナリから`rigor:<skill>`として読み込むようになりました（[#3423](https://github.com/rigortype/rigor/pull/3423)）。
  - 各スキルのマニフェストには提供バイト列のSHA-256ダイジェストとサイズが含まれ、`rigor mcp --no-skills`はツールのみを提供します。
  - `rigor-plugin-review`内でリポジトリ内を指していた3つのリンクはGitHubを指すようになりました。
- **[rigor coverage]** `rigor coverage`が呼び出しサイトの総数とそのうち`Dynamic`を返す数を報告するようになりました（[#3356](https://github.com/rigortype/rigor/pull/3356)）。
  - テキスト出力ではサマリーに両方の件数を表示します。`--format json`では`summary`に`call_sites`、`dynamic_call_count`、`dynamic_call_ratio`が追加され、各`by_file`行に`call_sites`と`dynamic_call_count`が追加されます。
- **[plugin contract]** `dynamic_return`ブロックが`optimistic_nil_free(type)`を返せるようになり、呼び出しを`type`として型付けしつつ、その値に対するnilチェックや存在チェックが常に真と報告されないようにできるようになりました（[#3385](https://github.com/rigortype/rigor/pull/3385)）。
  - `dynamic_return_type`を呼び出すプラグインには従来どおり素の型が渡されます。

### 変更

- **[inference]** `h[k].present?`のようにRigorが選択的にnilフリーとして読み取る値に対する`present?`と`blank?`は、ActiveSupportのシグネチャのように`NilClass`がそれらを宣言している場合でも定数に畳み込まれなくなりました（[#3385](https://github.com/rigortype/rigor/pull/3385)）。
- **[rigor check]** `rigor check`はRigor自身のコードベース規模においてオブジェクト割り当てを約3%削減し、すべての診断結果は変わりません（[#3361](https://github.com/rigortype/rigor/pull/3361)）。

### 修正

- **[inference]** `else`のない`case`/`when`で節が対象のすべての値を網羅している場合、その式の値や節内で代入されたローカル変数に`nil`が追加されなくなりました（[#3446](https://github.com/rigortype/rigor/pull/3446)）。
  - `dice = rand(1..6)`に対する`case dice when 1..3 then "low" when 4..6 then "high" end`は`"high" | "low"`となり、それに対して`String`メソッドを呼び出しても`call.possible-nil-receiver`が報告されなくなります。クラス、Integerリテラル、Symbolリテラルの節でも同様です。
  - 節に未網羅の値が残る`case`や、対象が素の`Integer`、`Symbol`、または型付けされていない値である`case`は、従来どおり`nil`へフォールスルーします。
- **[inference]**空でないことが証明された配列（`return if xs.empty?`の後、`if xs.any?`や`until xs.empty?`の内部）に対する引数なしの`Array#pop`は、nilableではなく要素型を返すようになりました（[#3339](https://github.com/rigortype/rigor/pull/3339)）。
  - ワークリストループ`node = stack.pop; node.foo`で`call.possible-nil-receiver`が報告されなくなりました。
  - `pop`自体は空でないというファクト（fact）を解除するため、同じコード内の2回目の`pop`はnilableのままとなります。`pop(n)`は変更ありません。
- **[inference]**開始位置が静的に`0`である`Array#[]`、`Array#slice`、`String#[]`、`String#slice`（`a[0...-1]`、`a[0..i]`、`a[..n]`、`s[0..]`）はnilableとして読み取られなくなり、その結果に対する`call.possible-nil-receiver`が発火しなくなりました（[#3330](https://github.com/rigortype/rigor/pull/3330)）。
  - 2引数形式`a[0, len]`は、`[1][0, -1]`がnilになるため、`len`が非負であることがわかっている場合にのみnilを取り除きます。
  - それ以外の開始位置、メソッドをオーバーライドするサブクラス、有効なrefinement、`pre_eval:`パッチでは、宣言された`Array[Elem]?` / `String?`が維持されます。
- **[inference]**ハッシュシェイプまたはタプルのユニオンに対するリテラルキー読み取りは、すべてのキーのすべての値ではなく、各メンバーが持つそのキー自身の値を返すようになりました（[#3328](https://github.com/rigortype/rigor/pull/3328)）。
  - `(flag ? { local: :x, exact: false } : { local: :y, exact: true }).fetch(:local)`は従来の`bool | :x | :y`ではなく`:x | :y`となり、`Symbol`パラメータに渡しても`call.argument-type-mismatch`が報告されなくなりました。
  - 値固定のキーによる`[]`、`fetch`、`dig`、およびタプルの`first`と`last`が対象です。キーを持たないメンバーは単独シェイプと同じ値（`[]`なら`nil`）を寄与し、計算されたキー、素の`Hash`メンバー、`nil`メンバー、未型付けメンバーは従来どおり読み取られます。
- **[inference]** `while`または`until`の本体がコレクションに格納する値は、格納時点での型として型付けされるようになり、本体内で最初に代入されたローカル変数がコレクション要素をnilableにしなくなりました（[#3341](https://github.com/rigortype/rigor/pull/3341)）。
  - `out = []; while cond; s = ENV.fetch("X", "a"); out << s; end`は`out`を従来の`Array[String?]`ではなく`Array[String]`と読み取るため、`out.each { |o| o.upcase }`が`call.possible-nil-receiver`を報告しなくなりました。
  - 格納後の再束縛は格納された型を変えず、ループ前で`nil`であり本体内の格納前に代入されたローカル変数は代入された値として読み取られます。
  - 格納時点で`nil`になりうる値（`s = ENV["X"]; out << s`）は`nil`を保持します。`<<`、`push`、`unshift`、`[]=`、`store`が対象で、ブロックアキュムレータと`for`は従来どおりです。
- **[inference]**コレクションのリテラルシェイプおよび空チェックガードが残す`non-empty-array`は、呼び出しサイトが変数へのミューテータとして書かれていないミューテーションを越えて存続しなくなりました（[#3347](https://github.com/rigortype/rigor/pull/3347)）。
  - `return if xs.empty?`の後、`xs`を空にするクロージャ（`f = -> { xs.clear }; f.call`）、popする`loop`本体、空にする`begin`本体の後の`rescue`、`yield xs`、`xs.send(name)`、`@xs`をクリアする`self`上のメソッドを越えると、`xs.size`は`non-negative-int`として読み取られます。
  - 同じ位置でコレクションを読み取るだけのコードはガードのファクトを保持し、空チェックガードは同一メソッド内のlambda、proc、`define_method`本体が空にできるローカル変数をナローイングしなくなりました。
  - Rigorがリンクしないエイリアス経由のミューテーション（`ys = xs; f = -> { ys.clear }`）は依然としてファクトを古くする可能性があります。
- **[engine]**定数またはクラス変数から読み取った要素をミューテートするメソッド（`S[0] << "b"`、`NESTED[0] << 2`、`H[:a] << "x"`、`W[0][0] = 1`）はその要素のリテラルを固定したままにしなくなり、それを変更するコードで`S[0] == "a"`が`flow.always-truthy-condition`を報告しなくなりました（[#3264](https://github.com/rigortype/rigor/pull/3264)）。
  - 読み取りが到達した要素のみが広げられ、コンテナのサイズや他の要素は正確な型を保ち、Integer要素はその値を保ちます（`INTS[0] << 3`はシフト演算です）。
  - メソッドが構築したミューテート済み`Array`（`[[1]].shuffle`）も内包するネストされたリテラルの固定を止め、そのような`Array`への名前全体のミューテーション（`NS << 1`）は格納内容を受け入れるようになるため、`NS[1].odd?`が`call.undefined-method`を報告しなくなりました。
- **[inference]**別ファイルでsplatまたはネストされた多重代入ターゲット（`x, *LIMIT = 2, 3`）、`for`インデックス、`rescue => LIMIT`参照、またはクラス/モジュールヘッダ（`class Sub < (LIMIT = Base)`）を通じて再束縛された定数は、そのリテラルをプロジェクト全体に公開しなくなりました（[#3407](https://github.com/rigortype/rigor/issues/3407)、[#3434](https://github.com/rigortype/rigor/pull/3434)）。
  - `LIMIT.first`が別ファイルの`LIMIT = 1`に対して`call.undefined-method`を報告しなくなりました。
- **[inference]**読み取り側ファイルが読み取りから到達しない名前空間で同名定数を代入している場合、別ファイルが宣言する定数に対して`flow.always-truthy-condition`が報告されなくなりました（[#3437](https://github.com/rigortype/rigor/issues/3437)、[#3440](https://github.com/rigortype/rigor/pull/3440)）。
  - `M::MODE`のみを代入するファイル内のトップレベルの`if MODE == :production`は静かになります。ファイル自身の定数は記述箇所で参照が解決できる名前によって認識され、`::MODE`は常にトップレベル定数を読み取ります。
  - 定数を一度ローカル変数、インスタンス変数、または別定数にコピーした場合や、条件がその定数を読み取るプロジェクトメソッドを呼び出す場合も同様です。
- **[rigor check]**別ファイルが公開する定数からコピーされたクラス変数に対するテスト（あるメソッドで`@@mode = MODE`、別メソッドで`@@mode == :production`）は、インスタンス変数への同様のコピーと同様に`flow.always-truthy-condition`を報告しなくなりました（[#3462](https://github.com/rigortype/rigor/pull/3462)）。
  - クラス本体、`@@mode ||= MODE`経由、テストするメソッド内、または同一ファイルのスーパークラス木（兄弟クラスを含む）の任意のクラスで行われたコピーも対象です。
  - 読み取り側ファイル自身の定数からコピーされたもの、リテラルからシードされたもの、テスト前にメソッド内で書き換えられたものは引き続き報告されます。
- **[engine]**サブクラスが読み取るクラス変数は同一ファイル内のスーパークラスが代入する値と合流するようになり、スーパークラスが`@@x = nil`を設定している場合にサブクラスの`@@x.nil?`が畳み込まれなくなりました（[#3253](https://github.com/rigortype/rigor/pull/3253)）。
  - 別ファイルまたはシグネチャで宣言されたスーパークラスや`Struct.new`のような式で書かれたスーパークラスの下、およびそのようなクラスの同一ファイル内再オープンでは、クラス変数の読み取りは既知の型を保ちつつ畳み込まれなくなります。
- **[inference]**モジュールの`def self.included`フックは、`extended`フックや`inherited`フックと同様に、それをincludeするクラス上に特異メソッドを定義しうるものとして読み取られるようになりました（[#3448](https://github.com/rigortype/rigor/pull/3448)、@MaxonTに感謝します！）。
  - フック内の`base.define_singleton_method(:name)`があっても継承元の`def self.name`で呼び出しを型付けして偽の`call.undefined-method`を報告することがなくなりました。
- **[inference]**モジュールやクラスの本体の外に書かれたフックが先にメソッドを定義しうる場合、継承された`def self.x`は呼び出しを型付けせず、その結果に対する偽の`call.undefined-method`も報告しなくなりました（[#3458](https://github.com/rigortype/rigor/pull/3458)）。
  - `def Hk.included(base)`、`def Tt.inherited(s)`、`def Ex.extended(b)`、`Hk.define_singleton_method(:included) { … }`として書かれたフックは継承された`def`を差し控えます。
  - includerをpost、無名`*`、分解代入、第2位置引数、または`it`/`_1`ブロックパラメータ経由で受け取る`included`フックや、自身の`extend`/`include`/`prepend`呼び出しの戻り値からincluderを読み取るフックも同様に差し控えます。
- **[engine]**独自の`send`を定義するクラスは、`obj.send(:m, …)`を`m`の呼び出しとして型付けしたり、`send(:lambda) { return … }`ブロックをlambdaとして読み取ったりしなくなりました（[#3254](https://github.com/rigortype/rigor/pull/3254)）。
  - `Mailer.new.send(:hello, 0)`は`Mailer#send`を実行するようになり、結果に対する偽の`call.undefined-method`が取り除かれます。これはプロジェクトのスーパークラスやincludeされたモジュールから継承された`send`、クラスメソッドの`send`、およびソース本体より優先されるRBS宣言の`send`にも適用されます。
  - `__send__`、`public_send`、および本来の`Kernel#send`は従来の読み取りを維持します。
- **[rigor check]** `flow.return-in-ensure`は、`ensure`節内に書かれた`send(:define_method, …)`、`__send__`、`public_send`のブロック内の`return`を報告しなくなりました（[#3477](https://github.com/rigortype/rigor/pull/3477)）。
  - その`return`は直接の`define_method`ブロックと同様に、ブロックが定義するメソッドを抜けます。
- **[inference]**複数の値をyieldする`each`に対する単一の`for`ターゲットは、yield全体をタプルとして扱うのではなく、Rubyどおり最初の値を束縛するようになりました（[#3256](https://github.com/rigortype/rigor/pull/3256)）。
  - `Hash#each`、`Struct#each_pair`、ペアをyieldする`Array`メソッドとそのLazy形式を含め、要素がタプルである`Enumerator`に対しては、型がスロット群をyieldするのか1つの配列をyieldするのかを示さないため、ターゲットは`Dynamic[top]`に束縛されます。
  - `rescue => x.r`は`for x.r in`と同様に`x`上のリーダーチェーンナローイングを解除するようになりました。
- **[engine]**可変長位置パラメータを宣言するブロックを持つ`each`に対するrest付き`for`インデックス（`for a, *s in e`）は、restを空配列に束縛しなくなりました（[#3480](https://github.com/rigortype/rigor/pull/3480)）。
  - `s`はrestの型の`Array`に束縛されるようになり、`s.first.succ`がnilに対する`call.undefined-method`を報告しなくなりました。省略可能または可変長位置パラメータが空にしうるスロットは`Dynamic[top]`に束縛されます。
  - キーワードを宣言するブロックは、キーワードが末尾のHashとして渡されるため、マルチターゲットまたはsplatの`for`インデックスのすべてのスロットを`Dynamic[top]`に束縛します。
- **[inference]**自身のクラスの新しいインスタンスに対して再帰する`Struct`または`Data`のメソッド（`Pt.new(x + 1).m`）が`SystemStackError`で解析を中断しなくなりました（[#3464](https://github.com/rigortype/rigor/pull/3464)）。
  - サイクル内の呼び出しは`Dynamic[top]`を返し、ADR-55のfuel（32ステップ）以内で固定フィールド値上で終了する再帰は引き続きその値に畳み込まれます。
- **[inference]** `CSV.new(Tempfile.new(...))`のように`IO`または`File`が宣言された箇所に`Tempfile`を渡しても、`call.argument-type-mismatch`が報告されなくなりました（[#3384](https://github.com/rigortype/rigor/pull/3384)）。
- **[plugins/rigor-activerecord]** `if user.completed_at.present?`のように、スキーマで`null: false`が宣言されていないカラムに対するnilまたは存在チェックで`flow.always-truthy-condition`が報告されなくなりました（[#3385](https://github.com/rigortype/rigor/pull/3385)）。
  - リーダーはnilフリーな型を維持するため、`user.email.downcase`は引き続き何も報告せず、`rigor sig-gen`もそれを返すメソッドに対して`-> Time`を提案し続けます。
- **[rigor sig-gen]** `initialize`がインスタンス変数を未設定のままにしうる場合、`rigor sig-gen`は属性型に`nil`を保持するようになり、`@y = nil; return if c; @y = 1`に対して`-> 1`ではなく`def y: () -> (1 | nil)`を提案します（[#3428](https://github.com/rigortype/rigor/pull/3428)）。
  - `new`が呼び出さない`def self.initialize`のみが書き込むインスタンス変数や、何かが設定する前に`initialize`が読み取るインスタンス変数でも同様です。
  - `rigor check`では、そのようなインスタンス変数に対する兄弟メソッドの`@y ? @y.size : 0`が`flow.always-truthy-condition`を報告しなくなりました。
- **[config]** Rigorが読み取れない設定、または拒否する値を含む設定は、バックトレースではなく`rigor:`使用法エラーで停止するようになりました。
  - 対象: ディレクトリまたは読み取り不可の`includes:`エントリー、ディレクトリである自動検出された`.rigor.yml`、YAMLエイリアス、および`YAML.safe_load`が拒否するタグや値（`!ruby/object:…`、`:symbol`）（[#3466](https://github.com/rigortype/rigor/pull/3466)）。
  - 設定ファイル内の任意の箇所にあるNULバイトはドット区切りのキーパスとファイル名を明示した使用法エラーとなり、UTF-16バイトオーダーマーク付きのファイルも読み込めるようになりました（[#3471](https://github.com/rigortype/rigor/issues/3471)、[#3473](https://github.com/rigortype/rigor/issues/3473)、[#3484](https://github.com/rigortype/rigor/pull/3484)）。
  - stdinがJSON-RPCチャネルである`rigor mcp`では、`/dev/stdin`またはFIFOの`config`は`isError`結果になります。CLIは引き続き`--config=<(…)`と`--config=/dev/null`を読み取ります（[#3466](https://github.com/rigortype/rigor/pull/3466)）。
- **[cli]**コマンドライン引数のバイト列がロケールのエンコーディングで有効でない場合でも、OptionParserのバックトレースで`rigor`がクラッシュしなくなりました（[#3483](https://github.com/rigortype/rigor/pull/3483)）。
  - 有効なUTF-8バイト列の引数はUTF-8として読み取られるため、UTF-8名のファイルは`LC_ALL=C`や`LC_ALL=ja_JP.eucJP`の下でも`--format json`、キャッシュ済み`check`、`triage`出力を含めて解析されます。
  - その他の引数はバイト列のまま保持されてバイト列として照合され、`rigor triage`は表示できないバイトを`?`にしてファイル名を表示します。
- **[rigor mcp]** `rigor mcp`はリクエストが不正または失敗したときに終了して後続のすべてのリクエストを無応答にするのではなく、応答を継続するようになりました。
  - 有効なJSONでない行はメッセージがサニタイズされたパースエラー、JSON-RPCが許可しないidは`-32600`、1つのリクエスト処理中の失敗は`-32603`になります（[#3459](https://github.com/rigortype/rigor/pull/3459)）。
  - バッチや裸の数値などリクエストオブジェクトでないJSON行は`-32600`、`params`がオブジェクトでない`tools/call`は`-32602`になります（[#3411](https://github.com/rigortype/rigor/issues/3411)、[#3425](https://github.com/rigortype/rigor/pull/3425)）。
  - `config`がディレクトリ、読み取り不可ファイル、または文字列でないツール呼び出しは、内部エラーではなくコマンドの使用法エラーを返します（[#3413](https://github.com/rigortype/rigor/issues/3413)、[#3431](https://github.com/rigortype/rigor/pull/3431)）。
- **[rigor mcp]** `rigor mcp`ツールスキーマの`required`リストがサーバーが呼び出しを拒否する条件と一致するようになり、拒否メッセージに不足している引数名が含まれるようになりました（[#3412](https://github.com/rigortype/rigor/issues/3412)、[#3430](https://github.com/rigortype/rigor/pull/3430)）。
  - `rigor_check`と`rigor_coverage`は`paths`を必須としなくなりました。省略時は`rigor_triage`や`rigor_sig_gen`と同様に、設定されたパス全体に対して実行されます。
- **[rbs]**シンボリックリンクを解決できないシグネチャファイル（シンボリックリンクループ、ファイル経由のリンク、システム制限を超えるターゲット名）があっても、キャッシュの有無にかかわらず`rigor check`がクラッシュしなくなりました（[#3482](https://github.com/rigortype/rigor/pull/3482)）。
  - 実行は壊れたシンボリックリンク、`*.rbs`という名前のディレクトリ、読み取り不可ファイルをスキップするのと同様にそのファイルをスキップし、他のシグネチャファイルを読み込みます。
  - `rigor lens`とMCP `rigor_lens`ツールも`sig/`内のこれらのファイルでクラッシュしなくなりました。
- **[cache]** bundle gemの`sig/*.rbs`ファイルに読み取り権限がない場合、通常または`--incremental`のキャッシュ実行が`Errno::EACCES`でクラッシュしなくなりました（[#3465](https://github.com/rigortype/rigor/pull/3465)）。
  - キャッシュ実行は`--no-cache`実行と同様にそのファイルをスキップし、読み取り可能になった次の実行で読み込むようになりました。
- **[incremental]** `rigor check --incremental`は、`rbs_collection.lock.yaml`が同じままインストール済みの`rbs collection`シグネチャが編集・追加・削除された後にもファイルを再チェックするようになりました（[#3478](https://github.com/rigortype/rigor/pull/3478)）。
- **[docs]** TypeScriptハンドブック付録でTypeScriptをsoundness-first（健全性優先）と呼ばなくなり、TypeScriptのパラメータデフォルトと`classify`の結果を各ツールが報告するとおりに記述しました（[#3452](https://github.com/rigortype/rigor/issues/3452)、[#3453](https://github.com/rigortype/rigor/pull/3453)）。

## [0.4.8] - 2026-11-15

v0.4.8も正しいコードからの偽陽性の除去を中心としており、とりわけRubyが実行時に定義するメソッド（計算された`define_method`名、クラスマクロ、`Forwardable`デリゲータ、`ActiveSupport::Concern`クラスメソッド、Rigorが名前を特定できないミックスイン）に対する`call.undefined-method`に対処しています。推論はブロック、コピー、再帰呼び出しが値に行う操作を追跡するようになり、`--incremental`は古い判定がスキップしていたファイルを再チェックし、`rbs collection`、gem自身の`sig/`、stdlibからのシグネチャがクラスを`Dynamic[top]`に潰すことなく統合されるようになりました。プラグイン作成者向けには、フック引数が型付きインターフェースになり（[ADR-128](../adr/128-plugin-hook-surface-interfaces/)、[ADR-130](../adr/130-interface-typed-values-dispatch-under-untyped-parity/)）、その外側の呼び出しに対するオプトインの`plugin.api-surface`ルールが追加されました。その他の修正には、`rigor sig-gen`の提案、ActiveRecordの主キー、decimalカラム、`select`ブロック、書き込み不可な出力パスに対する明確なエラーが含まれます。

### 追加

- **[rigor check]**新しいオプトインルール`plugin.api-surface`は、プラグインコード内で`Rigor::Plugin`インターフェースが宣言していないメンバーへの呼び出しを報告し、新しい`bleeding-edge`機能`plugin-api-surface`の背後で提供されます（[#2822](https://github.com/rigortype/rigor/pull/2822)、[#3224](https://github.com/rigortype/rigor/pull/3224)）。
  - プラグインコードとは、直接または独自の基底クラス経由で`Rigor::Plugin::Base`を継承するクラス内のコードを指します。そのような呼び出しは現在動作しますが、Rigorが維持を約束するプラグインAPIの外側であるため、メッセージはインターフェース名と`sig/rigor/plugin/interfaces.rbs`を示します。
  - すべてのオブジェクトが持つメンバーの呼び出し（`scope.nil?`、`scope.respond_to?(:x)`）や、インターフェース型を失った値は静かなままです。
  - このルールは、`bleeding_edge:`でこの機能を採用するか、`severity_overrides:`で`plugin.api-surface`を指定しない限り、すべての重大度プロファイルでオフです。`plugin`ファミリーキーでは有効になりません。
- **[engine]**リテラル`Tuple`、`HashShape`、`Range`型が残りの`Array`および`Enumerable`メソッド全体にわたって畳み込まれるようになりました（[#3239](https://github.com/rigortype/rigor/pull/3239)）。
- **[rigor lens]** `--claims=REQUEST`が、同じJSON lens実行内でドキュメントの型主張（type claims）を記述されたメソッド契約（contract）と照合するようになりました（[#2854](https://github.com/rigortype/rigor/pull/2854)）。
- **[skills]**新しい`rigor-rbs-contract`スキルは、gem自身の`sig/`、アプリケーションの`sig/`、またはgem_rbs_collectionエントリーの契約としてRBS宣言を監査・修復・拡張します（[#3061](https://github.com/rigortype/rigor/pull/3061)）。
  - Rigorの証明またはライブラリのドキュメント化された振る舞いに基づいてのみ宣言を変更し、ライブラリが値をドキュメント化していない限り宣言された`void`を維持します。
  - 実行時ウィットネスを信頼する前にネガティブコントロールを要求し、どの実行もチェックしない宣言を列挙する宣言ミューテーション手順を備え、新しい宣言セット（スケルトン、新メソッドの戻り値、ブロック、RBSのない依存関係）をカバーします（[#3073](https://github.com/rigortype/rigor/pull/3073)）。
- **[plugin contract]** `Rigor::Reflection.class_declarations_in`はパース済みファイルを走査し、宣言するクラスを`Rigor::Reflection::ClassDeclaration`値として返し、オプションで訪問した各呼び出しを`Rigor::Reflection::DeclaredCall`としてyieldします（[#2763](https://github.com/rigortype/rigor/pull/2763)）。
  - 各`ClassDeclaration`は`name`、`nesting`、`node`を保持し、各`DeclaredCall`は`node`とそれが属するクラスまたはモジュールである`owner`を保持します。
- **[plugin contract]** `Rigor::Reflection.project_method_defined`は、プロジェクトがクラスまたはその祖先上にメソッドを定義しているかを`Rigor::Trinary`として返し、祖先走査が予算を使い切った場合は`maybe`を返します（[#2688](https://github.com/rigortype/rigor/pull/2688)）。
  - `kind:`は`:instance`または`:singleton`、`source:`は`:def`、`:discovered`（`attr_*`と`define_method`も数える）、または`:either`です。
  - `Rigor::Trinary`が公開としてリストされました。

### 変更

- **[plugin contract]**プラグイン契約がフックから受け取るエンジンオブジェクト上で呼び出してよいものを明示するようになり、`Rigor::Plugin::_Scope`、`_Environment`、`_Services`、`_FactStore`、`_Configuration`が公開API内の`Rigor::Scope`と`Rigor::Environment`を置き換え、`Plugin::Base`のフックシグネチャがそれらに対して型付けされました（[#2714](https://github.com/rigortype/rigor/pull/2714)）。
  - 実行時は何も変わりません。インターフェースを越えた呼び出しも引き続き動作しますが、リリース間で約束されるのはインターフェースのメンバーのみです。`_Scope`は`type_of`、`self_type`、`local`、`source_path`、`with_local`、`environment`を持ちます。
- **[plugin contract]**プラグインコード内で、`Rigor::Plugin`インターフェースが宣言するメンバーへの呼び出しがそのメンバーのシグネチャを通じて型付けされるようになり、フック内の`scope.type_of(node)`が`Dynamic[top]`ではなく`Rigor::Type::t`として読み取られるようになりました（[#2815](https://github.com/rigortype/rigor/pull/2815)）。
  - ローカル変数が`_Scope#local`、`_Scope#self_type`、`_Scope#source_path`、または`_Environment#nominal_for_name`の戻り値を保持し、それに対する呼び出しがガードされていない場合、サードパーティのプラグインコードで`call.possible-nil-receiver`が発火するようになりました。
  - メンバーのどのオーバーロードも適合しない場合、呼び出しは従来どおり`Dynamic[top]`となり、他のすべてのRBSインターフェースも引き続き`Dynamic[top]`となります。
- **[plugin contract]**プラグインクラス内で、`node_rule`ブロックの`node`パラメータがルールが登録するノードクラスとして型付けされるようになり、`node_rule(Prism::IfNode) { |node, ...| node.predicate }`が`node`を`Prism::IfNode`としてチェックするようになりました（[#2822](https://github.com/rigortype/rigor/pull/2822)）。
  - ノードクラスのユニオンは`node`をそれらのインスタンスのユニオンとして型付けし、Rigorが読み取れないクラス引数は`node`を未型付けのままにします。
- **[plugin contract]**独自のRBSを持たないRubyで書かれたプラグインクラスが、オーバーライドするフックパラメータ、クラス本体DSLブロックパラメータ、継承されたリーダーに対して`Rigor::Plugin::Base`のシグネチャ型を受け取るようになりました（[#2768](https://github.com/rigortype/rigor/pull/2768)）。
  - 以前は、プラグインが自身のクラスの空のRBS宣言を同梱しない限り、これらの位置は`Dynamic[top]`として読み取られていました。
  - rigor-graphql、rigor-grape、rigor-sorbetが完全と宣言するクラスに対するアプリケーションコードでも同様で、同梱RBSが宣言するメソッドをオーバーライドする`def`はそのRBSからパラメータを束縛するようになりました。
  - オーバーライドする`initialize`、中間クラスも定義するフック、およびADR-43許可リスト外のクラスのサブクラスは`Dynamic[top]`パラメータを維持します。
- **[inference]**パラメータに対する単一の`is_a?`、`kind_of?`、または`instance_of?`テストをブロックに持つ`find`、`detect`、`rfind`は、テストされたクラスまたはnilを返すようになりました（[#2918](https://github.com/rigortype/rigor/pull/2918)）。
  - `Array[Prism::Node]`に対する`nodes.rfind { |n| n.is_a?(Prism::DefNode) }`は、従来の`Prism::Node?`ではなく`Prism::DefNode?`として読み取られます。
  - その他のブロック、`ifnone`引数、要素型と順序付けできないクラスは要素型を維持します。
- **[rigor sig-gen]** `rigor sig-gen`は、宣言された`Prism::Node?`に対する`Prism::DefNode?`のように、他の宣言済みメンバーをすべて維持したまま宣言済みメンバーをそのサブクラスへナローイングする戻り値を提案するようになりました（[#2934](https://github.com/rigortype/rigor/pull/2934)）。
  - `nil`や他のメンバーの削除、ワイドニング、解析器が順序を決定できないクラスは引き続き辞退します。
- **[rigor check]** `rigor check`は各呼び出しのレシーバーをルールごとではなくすべての呼び出しルールに対して1回だけ型付けするようになり、Mastodonで約16%、Redmineで約10%、Rigor自身のコードベース規模で約3%の割り当てを削減し、すべての診断結果は変わりません（[#2789](https://github.com/rigortype/rigor/pull/2789)）。
- **[effects]** 0.3.xノートでv0.4.0に予定されていたエフェクトのデフォルトオン切り替えはv0.5.0へ移動し、それまでは`effects-on-by-default`がオプトインプレビューのままとなります（[#2342](https://github.com/rigortype/rigor/pull/2342)）。
- **[docs]** CLIマニュアルが`explain`、`diff`、`annotate`、`lens`、`trace`、`type-scan`、`playground`、`describe`、`upgrade`をオプション表、呼び出し形式、出力スキーマ、終了コードとともに解説するようになりました（[#2896](https://github.com/rigortype/rigor/pull/2896)）。

### 修正

- **[rigor check]**計算された`define_method`名、クラスマクロ、`Forwardable`デリゲータ、またはRBSの`method_missing`を通じてクラスが動的に定義するメソッドに対して、`call.undefined-method`が発火しなくなりました。
  - 本体が計算された名前で`define_method`、`define_singleton_method`、`attr_accessor(*NAMES)`を呼び出すクラスやそれを行うマクロは、それらのメソッドが着地する側でオープンとして読み取られるようになり、そのサブクラスも同様です（[#2897](https://github.com/rigortype/rigor/pull/2897)、[#2972](https://github.com/rigortype/rigor/pull/2972)）。
  - リテラルの`send(:define_method, :x)`、`define_singleton_method(:x)`、`Other.define_method(:x)`は正しいクラスと側にメソッドを記録し、さらに多くのマクロ形式がクラスをオープンにします（[#2982](https://github.com/rigortype/rigor/pull/2982)）。
  - `def_delegator`、`def_delegators`、`delegate`およびそれらの`SingleForwardable`表記で定義されたメソッドはRubyが定義する側で見つかります（[#2836](https://github.com/rigortype/rigor/pull/2836)）。
  - クラスまたは祖先がRBSで`method_missing`を宣言しているレシーバー（`SimpleDelegator`など）は報告されなくなりました（[#2894](https://github.com/rigortype/rigor/pull/2894)）。
- **[rigor check]** `ActiveSupport::Concern`または`included`フックがincluderに提供するクラス側メソッドに対して、`call.undefined-method`が発火しなくなりました。
  - concernの`class_methods do … end`ブロック、`ClassMethods`モジュール、`included`または`prepended`ブロック内の`extend`、または`self.included(base)`フックからのメソッドが見つかり、同名のスーパークラスメソッドより優先して呼び出しが型付けされます（[#2996](https://github.com/rigortype/rigor/pull/2996)）。
  - concernの`class_methods`ブロックまたは`ClassMethods`が提供し、計算された名前でメソッドを定義するクラスマクロがルールをトリガーしなくなりました（[#2989](https://github.com/rigortype/rigor/pull/2989)）。
  - 別のモジュールやconcernを通じてクラスに到達するconcernや、`included`または`prepended`フックのブロック内で呼び出されるマクロでも同様です（[#2999](https://github.com/rigortype/rigor/pull/2999)）。
  - concernの再オープン、`define_singleton_method(:included)`フック、`class << self`本体内の`def included`も同様に読み取られます（[#3003](https://github.com/rigortype/rigor/pull/3003)）。
  - 再オープンの`included`ブロック、`included`ブロック内の`def self.x`や`class << self`本体、`self.extend ActiveSupport::Concern`もconcernとして読み取られ、`rigor sig-gen`はそれらの`def self.x`をconcern自身には書き出さなくなりました（[#3014](https://github.com/rigortype/rigor/pull/3014)、[#3025](https://github.com/rigortype/rigor/pull/3025)）。
  - Railsコールバックのような名前を持つプロジェクトマクロ（`after_foo`）のブロック内の計算された定義者はincluderをオープンにするようになり、本物のRailsコールバックマクロと`Kernel.lambda`ブロックは引き続きスキップされます（[#3008](https://github.com/rigortype/rigor/pull/3008)）。
  - 新しいファイルが`Comparable`のようなRBS既知モジュールを再オープンすると、ウォーム`--incremental`実行はコールド実行が辞退する`call.wrong-arity`報告を取り下げるようになりました（[#3014](https://github.com/rigortype/rigor/pull/3014)）。
- **[rigor check]** Rigorが名前を特定できないモジュールをミックスインするクラスに対して`call.undefined-method`が発火しなくなり、`self.`や`send`を通じたミックスイン呼び出しも記録されるようになりました。
  - `include(*MODS)`、`include helper`、計算された名前の`send(meth, M)`、`class_eval { include M }`ブロックなどのsplatまたは計算されたミックスインは、報告する代わりに任意の名前を受け入れます（[#2993](https://github.com/rigortype/rigor/pull/2993)、[#3021](https://github.com/rigortype/rigor/pull/3021)）。
  - そのようなクラスは同名のトップレベル`def`やスーパークラスのクラスメソッドから呼び出しを型付けしなくなりました（[#3011](https://github.com/rigortype/rigor/pull/3011)）。
  - `self.include M`、`self.prepend M`、`self.extend M`およびそれらの名前の`send`、`public_send`、`__send__`は素の`include M`と同様に記録されます（[#3004](https://github.com/rigortype/rigor/pull/3004)）。
  - `if`、`begin`、`each`、`tap`の下またはトップレベル`def`内のトップレベル`include M`は`M`を`Object`にミックスインします（[#3013](https://github.com/rigortype/rigor/pull/3013)）。
  - リテラル配列に対する`each`のブロックパラメータが供給される計算名の`send`は配列の要素を候補名として読み取るため、`[:before_save].each { |cb| send(cb, :x) }`は何もオープンにしません（[#3040](https://github.com/rigortype/rigor/pull/3040)）。
- **[rigor check]** splatされたメンバーやクラス名Stringを持つStructクラスに対して、`call.undefined-method`とrails-routesの`unknown-helper`が発火しなくなりました。
  - `P = Struct.new(*FIELDS)`と`Data.define(*FIELDS)`は不明なメンバーリストを持つクラスとして読み取られ、`Struct.new("Named", :a)`はそのメンバーを`K`と`Struct::Named`の両方に付与します（[#2977](https://github.com/rigortype/rigor/pull/2977)）。
  - `K = Struct.new("Named", …)`のいずれかの名前で定義されたメソッドは、ミックスインを含めもう一方の名前でも見つかります（[#2990](https://github.com/rigortype/rigor/pull/2990)）。
- **[rigor check]** `def OBJ.x`、`OBJ.define_singleton_method(:x)`、または`singleton_class.class_eval`ブロックが定数のオブジェクト上に定義するメソッドを`call.undefined-method`が報告しなくなりました（[#3017](https://github.com/rigortype/rigor/pull/3017)、[#3027](https://github.com/rigortype/rigor/pull/3027)）。
  - どこにも定義されていない名前は引き続き報告され、サブクラスのクラスオブジェクトはそのスーパークラスの該当メソッドを返します。
- **[rigor check]**有効なクラスオブジェクト引数およびナローイングされた引数に対して`call.argument-type-mismatch`が報告されなくなりました。
  - `singleton(X)`パラメータに渡された`Class`または`Module`値は受け入れられ、別クラスのインスタンスやユニオンの残りは引き続き報告されます（[#2862](https://github.com/rigortype/rigor/pull/2862)）。
  - コンストラクタが`nil`でシードするインスタンス変数内に保持されたクラスオブジェクトは、インスタンスの場合と同様に差し控えられます（[#2902](https://github.com/rigortype/rigor/pull/2902)、[#2844](https://github.com/rigortype/rigor/issues/2844)）。
  - 未型付けの値に対する`is_a?(String)`のようなクラスガードが、その値をリテラル型パラメータで失敗させなくなりました（[#2920](https://github.com/rigortype/rigor/pull/2920)）。
- **[engine]**いくつかの形式において、正しいコードに対して`flow.always-truthy-condition`と`flow.always-raises`が発火しなくなりました。
  - 位置splat、空またはオープンのダブルsplat（`r.count(*idx)`、`r.count(**h)`、`r.count(1, 2, **opts)`）を伴う呼び出しは、splatを1つの引数として束縛したユーザーメソッド本体から戻り値を型付けしなくなりました（[#3097](https://github.com/rigortype/rigor/pull/3097)、[#3190](https://github.com/rigortype/rigor/pull/3190)、[#3216](https://github.com/rigortype/rigor/pull/3216)）。
  - `v ||= h[k]`、`$g = h[k]`、`a, b = h[k]`のような書き込みの背後にある楽観的なnilフリー検索が報告されなくなりました（[#3133](https://github.com/rigortype/rigor/pull/3133)、[#3054](https://github.com/rigortype/rigor/issues/3054)）。
  - あるメソッド内の`rescue => @err`または`for @x in`の書き込みが兄弟メソッドの`if @err`をコンストラクタの値で畳み込ませなくなり、クラス本体の`@@x = nil`がそれを代入するメソッド内で`@@x.nil?`を畳み込ませなくなりました（[#3202](https://github.com/rigortype/rigor/pull/3202)、[#3218](https://github.com/rigortype/rigor/pull/3218)）。
  - 再帰メソッド内のループ値が不動点計算の最初の推測値として型付けされなくなりました（[#2843](https://github.com/rigortype/rigor/pull/2843)）。
  - `flow.always-raises`は、`rescue`が`ZeroDivisionError`を捕捉しうる`begin`または`def`本体内のゼロ除算をスキップします（[#3039](https://github.com/rigortype/rigor/pull/3039)）。
- **[rigor check]**再帰ウォーカーにとってネストが深すぎるファイルが`SystemStackError`と終了コード70で実行全体を中断しなくなり、他のすべてのファイルが通常どおり報告される中で1つの`internal analyzer error`行を得るようになりました（[#2927](https://github.com/rigortype/rigor/pull/2927)、[#2455](https://github.com/rigortype/rigor/issues/2455)）。
- **[engine]** `rigor check`がメソッド本体の型付け中にセグメンテーションフォルトまたはYJITパニックでRuby 4.0 VMを断続的にクラッシュさせなくなりました（[#2879](https://github.com/rigortype/rigor/pull/2879)）。
  - 原因は非リテラルデフォルト値を持つメソッドの31番目以降の省略されたキーワードによって引き起こされるCRuby Bug #22500であり、エンジンはそれを排除しました。
- **[engine]** `def.override-return-widened`と`def.override-param-narrowed`は、Ruby本体が空でRBSがそのメソッドを宣言しているプロジェクトクラスに対するオーバーライドをチェックするようになり、オーナーがRBSのみの祖先である場合は静かなままになります（[#3174](https://github.com/rigortype/rigor/pull/3174)、[#3154](https://github.com/rigortype/rigor/pull/3154)）。
  - 親の戻り値が厳密に`nil`である場合の`-> void`オーバーライドはワイドニングとして報告されなくなりました。
- **[engine]**プロジェクトが`rbs collection`から`addressable`のRBSを取得している場合、`Addressable::URI.parse(nil)`が偽の`call.argument-type-mismatch`を報告しなくなりました（[#3041](https://github.com/rigortype/rigor/pull/3041)、[#2857](https://github.com/rigortype/rigor/issues/2857)）。
  - 呼び出しは`nil`として型付けされ、`parse(String | URI)`は引き続き`Addressable::URI`を返し、`addressable` RBSのないプロジェクトでは変化ありません。
- **[engine]** `non-empty-string`およびその他の空ウィットネスリファインメントは、述語が`""`を拒否するリファインされた文字列を受け入れるようになり、`decimal-int-string`が正しいコードに対して`def.return-type-mismatch`や`call.argument-type-mismatch`を報告しなくなりました（[#3075](https://github.com/rigortype/rigor/pull/3075)）。
- **[engine]** `rbs.coverage.*`、`pre-eval.*`、プラグインロードエラーなど設定ファイルにアンカーされる診断は、常に`.rigor.yml`ではなく実際に読み込まれたファイル名を指すようになりました（[#3093](https://github.com/rigortype/rigor/pull/3093)）。
  - これらの行に対して`.rigor.yml`で記録されたベースライン（baseline）エントリーは、読み込まれるファイル名が異なると一致しなくなるため、`rigor baseline regenerate`でキーを再設定してください。
- **[rigor check]**可変長アリティの`def`（restパラメータをそのまま渡すRSpec `describe`ブロック内の`def`など、呼び出しが実際に実行するメソッドとは限らないもの）に渡されたsplatで`rigor check`と`rigor sig-gen`がクラッシュしなくなりました（[#2734](https://github.com/rigortype/rigor/pull/2734)）。
  - 以前は`check`がファイル全体を内部解析エラーとして報告し、`sig-gen`が中断していました。
- **[inference]**ブロックがインプレースで拡張する変数はブロック前の内容を保持しなくなり、後続の比較で偽の`flow.always-truthy-condition`を報告しなくなりました。
  - ブロックによって拡張されるインスタンス変数（`[1, 2].each { |x| @out << x }`）やブロックが再束縛した後に読み取られる変数をカバーします（[#3094](https://github.com/rigortype/rigor/pull/3094)）。
  - ブロックによって拡張されるクラス変数やグローバル変数（`@@log = [0]; [1, 2].each { |x| @@log << x }`）を、別オブジェクト上で実行されるブロック内を含めてカバーします（[#3120](https://github.com/rigortype/rigor/pull/3120)）。
  - エスケープするブロックによって拡張されるnilableまたは混合型のインスタンス変数（`button.on_click { @buf&.push(2) }`）をカバーします（[#3103](https://github.com/rigortype/rigor/pull/3103)）。
  - ブロックがそれを呼び出すかどうかにかかわらず、ブロック内で定義されたメソッドによって変更される変数をカバーします（[#3169](https://github.com/rigortype/rigor/pull/3169)）。
- **[inference]**コピー、ブロックパラメータ、コンテナ、インスタンス変数、またはオブジェクトを保持するメソッドを通じてオブジェクトが変更されたときにローカル変数のリテラル型が古くならなくなり、後続の読み取りで偽の`undefined method`を報告しなくなりました（[#2677](https://github.com/rigortype/rigor/pull/2677)）。
  - `y = x; y << "s"`、`a.each { |x| x << "s" }`、`h[:k] = a; h[:k] << "s"`、`@a = a; @a << "s"`、および渡されたオブジェクトに追加するメソッドをカバーします。
  - `a.send(:push, "s")`も`a.push("s")`と同様に`a`を広げるようになりました。
- **[inference]**カウンタをキーワード引数として渡す再帰メソッドが`bot`を推論して呼び出し後のコードを到達不能とマークすることがなくなりました（[#3158](https://github.com/rigortype/rigor/pull/3158)）。
  - `def rp(a, n:) = n > 0 ? rp(a, n: n - 1) : a`は位置引数形式と同じ結果を返すようになり、`**opts`、相互再帰、パラメータデフォルト値から始まるカウンタでも同様です。
  - カウンタが固定されていないとき、再帰呼び出しが変更するパラメータは最初の呼び出しの値で応答しなくなり、メソッドがそのパラメータを返すときは`untyped`になります。
- **[inference]**再帰メソッドが別のものを渡す呼び出しに対して最初の呼び出しの引数値で応答しなくなり、正しいコードで`flow.always-truthy-condition`が報告されていた問題が解消されました（[#3183](https://github.com/rigortype/rigor/pull/3183)）。
  - `acc(rand(10), 1)`として呼び出された`def acc(n, k) = n <= 0 ? k : acc(n - 1, k + 1)`は、従来の`1`ではなく`1 | Dynamic[top]`となり、`acc(rand(10), 1) == 5`は静かになります。
- **[inference]**再帰呼び出し内の呼び出し先の`next`が呼び出し元のブロック値に漏れ出さなくなりました（[#2868](https://github.com/rigortype/rigor/pull/2868)）。
  - `def f(n) = [1].map { |y| next n if y > 0; f(:sym) }`は`P.new.f(1)`をRubyが決して通らない分岐を含む`[1 | :sym | Dynamic[top]]`として型付けしていましたが、`[1 | Dynamic[top]]`になりました。
- **[inference]**ユーザーメソッドの推論された戻り値に対する呼び出しが、`for`本体とループ述語のどちらが先にメソッドに到達したかに依存しなくなりました（[#2773](https://github.com/rigortype/rigor/pull/2773)）。
  - その戻り値に対する真の`call.undefined-method`が、文の順序やファイル名順によって報告されないことがありました。
  - ブロック畳み込みを通じた同様の順序依存性は残っています（[#2782](https://github.com/rigortype/rigor/issues/2782)）。
- **[inference]**インスタンス変数センサスが別の`self`からメソッド定義やインスタンス変数書き込みを行うコードにおいてRubyとより一致するようになり、そのようなインスタンス変数の読み取りが`nil`に対する偽の呼び出しや偽の`def.ivar-write-mismatch`を報告しなくなりました。
  - 明示的なクラスレシーバー上で呼び出された`attr_writer`、`attr_accessor`、`define_method`（`E.attr_writer :w`）は、呼び出し側ファイルおよび他のすべてのファイルで書き込みとして数えられます（[#2933](https://github.com/rigortype/rigor/pull/2933)）。
  - 祖先、`Object`、`Kernel`上、またはString引数で`class_eval`や`module_eval`によって定義されたメソッドは書き込みとして数えられます（[#3001](https://github.com/rigortype/rigor/pull/3001)）。
  - `self.class.class_eval { … }`または`class << self`本体内の`def`は数えられ、`self`が確実に別オブジェクトであるブロック内の書き込みは`def.ivar-write-mismatch`をトリガーしなくなりました（[#2980](https://github.com/rigortype/rigor/pull/2980)）。
  - `self`が確実に別オブジェクトであるブロック（`Other.new.instance_eval`、`Class.new`、`Struct.new`、`Data.define`）内の書き込みは、外側のクラスのインスタンス変数書き込みとして数えられなくなりました（[#2938](https://github.com/rigortype/rigor/pull/2938)）。
  - モジュールのインスタンス変数センサスは、それがincludeまたはprependするモジュールの書き込みを合流するようになりました（[#2919](https://github.com/rigortype/rigor/pull/2919)）。
- **[inference]**クラス側呼び出しは、クラス自身のクラスメソッドよりも前に、クラスが自身の特異クラスにprependしたモジュールから型付けされるようになりました。
  - `class << self; prepend M; end`、`singleton_class.prepend M`、`singleton_class.send(:prepend, M)`をカバーし、サブクラスも同様に呼び出しを解決します（[#3009](https://github.com/rigortype/rigor/pull/3009)）。
  - `class << Const; prepend M; end`をカバーし、`class << Const; include M; end`は`M`をクラスオブジェクトの特異側の自身のクラスメソッドの後ろに配置するようになりました（[#3019](https://github.com/rigortype/rigor/pull/3019)）。
  - splatされたモジュールのprepend（`prepend(*MODS)`）は、クラス自身のクラスメソッドではなく呼び出しを`Dynamic`として型付けします（[#3026](https://github.com/rigortype/rigor/pull/3026)）。
  - prependの順序が不明な箇所でも呼び出しは`Dynamic`として型付けされます。
- **[inference]** `scan`、`gsub`、`sub`、`grep`のブロック、lambdaやprocの本体、`Enumerator.new`や`Hash.new`のブロックは、メソッド内の先行する文がナローイングした`$1`や`$_`を読み取らなくなりました。
  - ブロックが自身の呼び出しのグループを読み取るため、`return if line =~ /^(#)/; line.gsub(/(\w+)/) { w = $1; w.capitalize }`が静かになりました（[#3193](https://github.com/rigortype/rigor/pull/3193)）。
  - `Enumerator.new`、`Hash.new`、lambda、procの本体内では、ブロックが後続のマッチ後に実行されうるため、`$1`と`$_`は`Dynamic[top]`となります（[#3220](https://github.com/rigortype/rigor/pull/3220)）。
- **[inference]**正規表現リテラルと他の条件を混ぜた`when`節（`when /(a)/, "lit"`）が本体内で`$~`を`MatchData`、`$1`を`String`として読み取らなくなり、後の使用が実行されていない可能性のあるマッチを信頼しなくなりました（[#3142](https://github.com/rigortype/rigor/pull/3142)）。
  - `when /(a)(b)/, "lit"`は`$~`を`MatchData | nil`、番号付きグローバルを`String | nil`として読み取り、正規表現リテラルのみの節は変更ありません。
- **[inference]** `{,n}`は0回の繰り返しを許容して実行時にグループを`nil`のままにしうるため、`line =~ /(a){,3}(b)/`がマッチエッジで`$1`を`String`にナローイングしなくなりました（[#1475](https://github.com/rigortype/rigor/issues/1475)、[#3076](https://github.com/rigortype/rigor/pull/3076)）。
- **[inference]** RBSシグネチャとパラメータ配置が異なる`def`が別のパラメータの宣言型に束縛されなくなり、`(Integer x, ?String y)`の下の`def opt(x = 0, y = "")`が`x`を`String`として読み取って偽の`undefined method`を報告することがなくなりました（[#2768](https://github.com/rigortype/rigor/pull/2768)）。
  - 位置パラメータは位置で一致するようになり、`*rest`や`**opts`は`def`が宣言された形状に一致するときのみ束縛され、他のパラメータは未型付けのままになります。
- **[inference]**定数ブロック付きで呼び出されたレシーバー独自の`find`、`detect`、`find_index`、`count`、`all?`、`any?`、`none?`が、コアの`nil`、`0`、booleanではなく自身の戻り値から型付けされるようになりました（[#3249](https://github.com/rigortype/rigor/pull/3249)）。
  - `Bag#find`がIntegerを返すとき、`Bag.new.find { false } + 1`が`nil`に対する`call.undefined-method`を報告しなくなり、`Bag.new.count { false } == 0`も常に真として読み取られなくなりました。
  - コアコレクション、配列・ハッシュリテラル、未型付けレシーバーは畳み込みを維持します。
- **[inference]** `else`の横で確実に終了する`if`または`unless`分岐が条件文の後のスコープに書き込みを合流させなくなり、`if c then x = nil; raise else x = "s" end; x.upcase`が`call.possible-nil-receiver`を報告しなくなりました（[#3104](https://github.com/rigortype/rigor/pull/3104)）。
  - `else`の述語ナローイングも生き残ります: `if x.nil? then raise else … end`の後、`x`は非nilです。
  - `bot`と型付けされたヘルパー呼び出しで終わる分岐は、従来どおり`else`の横で合流します（[#3110](https://github.com/rigortype/rigor/issues/3110)）。
- **[inference]**引数として渡されたブロックやレシーバーとしてチェーンされたブロックが文レベルのブロックと同様にチェックされるようになり、そのパラメータはレシーバーから型付けされ、パラメータの誤用やブロックが再代入する前に読み取られた外側ローカル変数の誤用が報告されるようになりました（[#2829](https://github.com/rigortype/rigor/pull/2829)）。
  - `show([1].map { |v| v.upcase })`が`undefined method 'upcase' for 1`を報告するようになりました。
- **[inference]**引数として渡されたクロージャやレシーバーとしてチェーンされたクロージャが、再代入する外側ローカル変数や内部に書かれた`def`のパラメータに対して偽の`undefined method`を報告しなくなりました（[#2826](https://github.com/rigortype/rigor/pull/2826)）。
  - `x = 1; show([1].map { x = "s"; x.upcase })`は静かになりました。
- **[inference]**先行する`h[k] ||= default`がナローイングしたスロットへの複合インデックス書き込み（`h[:e] += 1`、`h[:e] &&= 5`）がナローイングを格納された値で置き換えるようになり、`h[:e] == 0`が常に真に畳み込まれなくなりました（[#3105](https://github.com/rigortype/rigor/pull/3105)）。
  - インデックスが単一のリテラルキーでないストアや負の`Array`インデックスは、任意のスロットを上書きしうるためレシーバー上のすべてのスロットナローイングを解除します。
  - スロットナローイングは`Hash`または`Array`レシーバー上にのみ記録されるようになり、`String`のスライスやプロジェクトクラスの`[]=`が常に真に畳み込まれなくなりました。
- **[inference]**複合インデックス書き込みのレシーバーやインデックス引数内で書き込まれた変数（`(h ||= {})[k] ||= v`、`h[(i = 1)] ||= v`）がその後も新しい値を保持するようになり、後続の`h.fetch(k)`が`nil`に対する`call.undefined-method`を報告しなくなりました（[#3098](https://github.com/rigortype/rigor/pull/3098)）。
  - ローカル変数、インスタンス変数、クラス変数、グローバル変数のレシーバーをカバーし、レシーバーがスキップしうる書き込みでは変数はnilableのままになります。
- **[inference]**レシーバーを通じた複合代入、多重代入、または`for`書き込みがそのリーダーの`is_a?`ナローイングを終了するようになり、[#2911](https://github.com/rigortype/rigor/pull/2911)で修正されました。
  - `return unless x.r.is_a?(Integer)`の後、`x.r ||= v`、`x.r += 1`、`for x.r in list`のような書き込みは`x.r`を`Integer`ではなく宣言された型に戻します。
- **[inference]** `rescue`節が`begin`本体ですでに無効化されたインデックス付き（`h[:k]`）またはメソッドチェーン（`x.r`）のナローイングを読み取らなくなり、`raise`前の`x.r = nil`によってアーム内の`x.r`が宣言型で読み取られるようになりました（[#2910](https://github.com/rigortype/rigor/pull/2910)）。
- **[inference]**別ファイルのイテレータブロックから呼び出されたプロジェクトのトップレベル`def`が、同名の`Kernel`メソッドへフォールスルーする代わりに束縛されるようになりました（[#2907](https://github.com/rigortype/rigor/pull/2907)）。
  - 一方のファイルに`def format(x) = 42`があるとき、別ファイルの`rows.map { |r| format(r).bit_length }`が`undefined method 'bit_length' for String`を報告しなくなりました。
  - 呼び出し先が別オブジェクト上で実行しうるブロックは引き続き束縛を辞退し、呼び出しは`Dynamic`になります。
- **[inference]** refinementが再定義するメソッド（`refine Integer`の`times`、`refine Object`の`tap`）に渡されたブロックは、そのrefinementの`using`が有効な箇所で不透明`self`マークを保持するようになり、その内部のファイル横断トップレベル`def`が束縛される代わりに`Dynamic`を返すようになりました（[#3140](https://github.com/rigortype/rigor/pull/3140)）。
  - `using R`の下の`5.times { format(1).upcase }`が`undefined method 'upcase' for 42`を報告しなくなりました。
- **[inference]** `X.new`が、プロジェクトまたはgemシグネチャが宣言する`def self.new`から型を受け取るようになりました（[#2899](https://github.com/rigortype/rigor/pull/2899)）。
  - `class X; def self.new: () -> Y; end`は`X.new`を`X`として型付けし`X.new.hello`で偽の`call.undefined-method`を報告していましたが、`Y`となり、独自のシグネチャを持たないRubyサブクラスもその宣言を継承します。
- **[inference]**モジュールが継承する名前に対する名前付き`module_function :x`（例: `pre_eval`ファイル内の`module Kernel; include KHelp; module_function :kx`）がRubyの作成するpublic特異コピーを記録するようになり、`Kernel.kx`が`call.undefined-method`を報告しなくなりました（[#2908](https://github.com/rigortype/rigor/pull/2908)）。
- **[inference]** `module_function`によって作成された`pre_eval:`特異コピーがRubyの可視性（visibility）に従うようになり、オーナー外部からのprotectedコピー呼び出しは`call.undefined-method`を報告し、`private_class_method :x`でprivateにされたコピーはprivateのままになります（[#3132](https://github.com/rigortype/rigor/pull/3132)）。
  - 繰り返された`module_function :x`呼び出しの間の`def x`再定義は、Rubyどおり次のコピーを再びpublicにします。
- **[inference]** `Resolv::DNS#getresources`、`#getresource`、`#each_resource`が渡された型クラスのレコードを返すようになり、`dns.getresources(d, Resolv::DNS::Resource::IN::MX).map { |mx| mx.exchange }`が偽の`undefined method`を報告しなくなりました（[#2845](https://github.com/rigortype/rigor/pull/2845)）。
  - `singleton(T)`として宣言されたメソッド型変数は、その宣言された上限の範囲内で呼び出しが渡すクラスに束縛されるようになりました。
- **[inference]**ローカル変数に保持されたリテラルSetに対する`Set#first`が`Dynamic[top]?`として読み取られなくなり、`mode: ("r" | "w") -> void`に対する`s = Set["r"]; Sink.new.mode(s.first)`が`call.argument-type-mismatch`を報告しなくなりました（[#2912](https://github.com/rigortype/rigor/pull/2912)）。
- **[inference]**コレクション読み取りが`send(:eval, ...)`のようなリフレクションによるフレームアクセスを越えて定数畳み込みされなくなりました（[#3057](https://github.com/rigortype/rigor/issues/3057)、[#3119](https://github.com/rigortype/rigor/pull/3119)）。
  - `s = Set["r"]; send(:eval, "s.clear"); s.first`は`"r"`ではなく`Dynamic[top]?`として読み取られるようになりました。
- **[inference]**読み取りがミスしうる楽観的nilフリー検索であるとき、`if (v = h[k])`が偽の`flow.always-truthy-condition`を報告しなくなりました（[#2917](https://github.com/rigortype/rigor/pull/2917)）。
- **[incremental]**編集された到達先メソッドが引き続き同じ値を返すために再チェックがスキップされたファイルに対して、`rigor check --incremental`が古い診断を提供しなくなりました。
  - 9種類以上の異なる引数型組み合わせで呼び出されるメソッドの読み取り側が本体編集時に再チェックされるようになり、以前の再チェックで追加・編集・漏れていた読み取り側が見落とされなくなりました（[#3159](https://github.com/rigortype/rigor/pull/3159)、[#3178](https://github.com/rigortype/rigor/pull/3178)）。
  - 自身の編集が戻り値保存的としてスキップされた別メソッド経由でのみ編集済みメソッドに到達するファイルは、呼び出し先が変更されると再チェックされるようになりました（[#3182](https://github.com/rigortype/rigor/pull/3182)）。
  - 別ファイルの定数の読み取りを開始・停止する編集や、ファイルを読み取るプラグインを呼び出す編集は、スキップされた呼び出し元を再チェックするようになり、コールド実行と同様にプラグインの実行レベル通知も報告するようになりました（[#3196](https://github.com/rigortype/rigor/pull/3196)）。
  - クラスの祖先にメソッドが存在しないことに依存して答えが決まったファイル、および呼び出し先が`defined?`で定数をプローブする`flow.always-truthy-condition`の読み取り側も、古い判定を提供する代わりに再チェックされます（[#2924](https://github.com/rigortype/rigor/pull/2924)、[#3217](https://github.com/rigortype/rigor/pull/3217)）。
  - 旧バージョンからのインクリメンタルスナップショットは一度再構築されるため、アップグレード後の初回実行はコールド実行になります。
- **[cache]**解析対象ファイルが変更されていない間にbundle gemが自身の`sig/`ディレクトリを獲得・喪失したりその中の`.rbs`が編集されたりしたとき、通常または`--incremental`のウォーム実行が古い結果を返さなくなりました（[#2988](https://github.com/rigortype/rigor/pull/2988)）。
- **[rbs]** `rbs_collection.lock.yaml`内の`source: { type: stdlib }`エントリーがそのstdlibライブラリを`rbs` CLIと同様に読み込むようになりました。@takayamakiに感謝します！（[#2946](https://github.com/rigortype/rigor/issues/2946)、[#2958](https://github.com/rigortype/rigor/pull/2958)）
  - そのようなライブラリをサブクラス化するシグネチャ（`class NodeParser < ::Ripper`）は以前`RBS::NoSuperclassFoundError`で失敗し`Dynamic[top]`となってタイポが未報告になっていましたが、構築されるようになりました。
  - `sig/`内でそのようなライブラリを手動でスタブしていたプロジェクトは、重複メソッドが`rbs validate`と同様にクラスの構築を失敗させるため、ライブラリも宣言しているメソッドのスタブを削除する必要があります。
- **[rbs]**独自の`sig/`を同梱しつつ`rbs collection`コピーも持つgemで、両者が同じメソッドを宣言しているときにクラスが`Dynamic[top]`に潰れなくなりました（[#2985](https://github.com/rigortype/rigor/pull/2985)）。
  - コレクションコピーのみが宣言するメソッドが`call.undefined-method`を報告しなくなり、名前に`-<digit>`を含み`sig/`を同梱するgem（`foo-2fa`）が`rbs.coverage.missing-gem`に挙げられなくなりました。
- **[rbs]** RigorのActiveSupportオーバーレイも宣言するメソッド（`Integer#ordinalize`や`ActiveSupport::NumericWithFormat#to_fs`など）を再宣言するプロジェクト`sig/`が、そのクラスを`Dynamic[top]`に潰さなくなりました（[#2981](https://github.com/rigortype/rigor/pull/2981)）。
  - そのようなメソッド上のrigor-rbs-inlineアノテーションも同じように束縛されるため、本体が偽の`def.return-type-mismatch`を引かなくなりました。
- **[rbs]** gem_rbs_collectionの`_test/`ディレクトリ内でRigorを実行しても、収集されたgemの`_test/`フィクスチャを読み込んだりgemを二重に読み込んだりしなくなり、それらのクラスが`Dynamic[top]`にならなくなりました（[#3043](https://github.com/rigortype/rigor/pull/3043)）。
  - `rbs_collection.lock.yaml`用に設定されたディレクトリにロックファイルがない場合、新しい`rbs.coverage.collection-not-installed` infoがセットアップ手順を示します。
- **[config]** `rbs collection install`でインストールされかつ`libraries:`の下にも指定されたgemがコレクションシグネチャを保持するようになり、`libraries:`監査がそれを未知のRBSライブラリと呼ばなくなりました（[#2971](https://github.com/rigortype/rigor/issues/2971)、[#2976](https://github.com/rigortype/rigor/pull/2976)）。
- **[config]**未知の`libraries:`エントリーおよび未知の`rbs_collection.lock.yaml` stdlibエントリーに対する警告が、黙って破棄される代わりに`rigor check`と`rigor doctor`から出力されるようになりました（[#2961](https://github.com/rigortype/rigor/issues/2961)、[#2970](https://github.com/rigortype/rigor/pull/2970)）。
- **[rbs]** `rbs.coverage.missing-gem`が、`libraries:`または`rbs_collection.lock.yaml`の`source: { type: stdlib }`エントリー経由でRBSが読み込まれるロック済みgemを列挙しなくなりました（[#2962](https://github.com/rigortype/rigor/issues/2962)、[#3079](https://github.com/rigortype/rigor/pull/3079)）。
- **[rbs]** `BigDecimal#precision`、`#scale`、`#precision_scale`、`#n_significant_digits`が`call.undefined-method`を報告しなくなりました（[#2973](https://github.com/rigortype/rigor/pull/2973)）。
  - rbs 4.2とbigdecimal gem自身のシグネチャの両方がこれらを欠いているため、Rigorはbigdecimalライブラリが読み込まれるたびに読み込まれるコアオーバーレイでこれらを宣言します。
- **[plugins/rigor-activesupport-core-ext]** ActiveSupportがロックされているとき、Integer、Float、BigDecimal上の`to_fs`と`to_formatted_s`の正しい呼び出しが`call.undefined-method`を報告しなくなりました（[#2973](https://github.com/rigortype/rigor/pull/2973)）。
  - `Integer#to_fs`を独自に宣言するプロジェクト`sig/`は引き続き優先され、options引数はStringキーを含む任意のHashを受け入れます。
- **[rigor sig-gen]** `rigor sig-gen`が`rigor check`の合流するインスタンス変数書き込みからリーダーの戻り値型を提案するようになり、提案をコミットしても`def.return-type-mismatch`がトリガーされなくなりました（[#2942](https://github.com/rigortype/rigor/pull/2942)）。
  - 合流は別ファイルおよびクラスの祖先内の書き込みをカバーするため、`def get = @x`は`() -> nil`ではなく`() -> (String | nil)`として提案され、合流型が未型付けのリーダーはスキップされます。
- **[rigor sig-gen]** `rigor sig-gen`が`module M`内の`def M.x`を特異メソッドとして書き出すようになり、同名のインスタンスメソッドが自身の提案を保ち、`rigor check`もそれに対して静かになりました（[#3153](https://github.com/rigortype/rigor/pull/3153)）。
  - 旧バージョンが書き出した`sig/`ファイルは誤ったインスタンス行を保持しているため、各`def Const.x`メソッドのインスタンス`def x`行を削除して再度`rigor sig-gen --write`を実行してください。
- **[rigor sig-gen]** `rigor sig-gen`が抽象メソッドやサブクラス・include先クラスがオーバーライドするメソッドに対して`-> bot`を提案しなくなりました（[#3037](https://github.com/rigortype/rigor/pull/3037)）。
  - そのような提案は`sig.skipped.overridden-bot`、`sig.skipped.abstract-method`、または`sig.skipped.template-method`としてスキップされ、何もオーバーライドしない最終の`bot`は引き続き提案されます。
- **[rigor sig-gen]** `RUBY_ENGINE`、`RUBY_PLATFORM`、または`defined?(...)` requireガードの下でのみRubyが読み込むファイルから`rigor sig-gen`がシグネチャを提案しなくなりました（[#3042](https://github.com/rigortype/rigor/pull/3042)）。
  - そのようなファイルからの候補は、別のスキャン対象ファイルもそのメソッドを提供しているか推論された戻り値が`bot`である場合、`sig.skipped.platform-guarded`としてスキップされます。
- **[rigor sig-gen]**解決不能なスーパークラスのためにスキップしたクラスをネストされた宣言のコンテナとして書き出さなくなり、次の`rigor check`が`RBS::NoSuperclassFoundError`で失敗しなくなりました（[#3063](https://github.com/rigortype/rigor/pull/3063)）。
  - 旧バージョンが書き出した`sig/`ファイルは、削除して再生成するまでそのヘッダを保持します。
- **[engine]**レシーバーが外側のクラスでない`def`（`class L`内の`def String.q`、`def obj.q`）が`rigor sig-gen`の提案や呼び出しサイトの型においてクラス自身の同名メソッドを置き換えなくなりました（[#3168](https://github.com/rigortype/rigor/pull/3168)）。
  - `def.return-type-mismatch`が特異defをクラスの`def self.x`シグネチャや後のdefが置き換えるものと照合しなくなり、`def.ivar-write-mismatch`がレシーバー付きdefのインスタンス変数書き込みを数えなくなりました。
  - `rigor sig-gen`は`module M`内の`class << M`を`class << self`として読み取ります。
- **[cli]** `rigor baseline generate`、`regenerate`、`prune`、`rigor effects update`、`rigor sig-gen --write`が書き込み不可の出力パスに対してRubyのバックトレースではなく`rigor <cmd>: cannot write PATH: REASON`の1行を終了コード`64`で報告するようになりました（[#2576](https://github.com/rigortype/rigor/issues/2576)、[#3085](https://github.com/rigortype/rigor/pull/3085)）。
- **[plugins/rigor-activerecord]** `id`リーダーが常に`Integer`ではなく主キーカラムの型を取るようになり、文字列キーのテーブルに対する`Setting.find("a").id.upcase`が`call.undefined-method`を報告しなくなりました。@takayamakiに感謝します！（[#2956](https://github.com/rigortype/rigor/issues/2956)、[#3135](https://github.com/rigortype/rigor/pull/3135)）
  - `id: :uuid`、`id: :string`、`id: { type: :string, limit: 64 }`はすべて`String`となり、`id: true`、`id: :serial`、`id: :bigserial`は`Integer`となり、複合または読み取り不可の`primary_key:`は`id`を未型付けのままにします。
- **[plugins/rigor-activerecord]** `create_table`の`primary_key: "name"`がそのカラムを登録するようになり、それに対するクエリやそれをターゲットとする`alias_attribute`が`unknown-column`を報告しなくなりました。@takayamakiに感謝します！（[#2951](https://github.com/rigortype/rigor/pull/2951)）
  - Railsがどちらの場合もキーを作成しないため、`id: nil`の`create_table`は`id: false`と同様に`id`カラムを持たない扱いになります。
- **[plugins/rigor-activerecord]** `relation.select { … }`と`Model.select { … }`がrelationではなくモデルの配列として型付けされるようになりました（[#1408](https://github.com/rigortype/rigor/issues/1408)、[#3165](https://github.com/rigortype/rigor/pull/3165)）。
  - ブロックなしの`select(:col)`は引き続きrelationを返し、独自の`self.select`を定義するモデルは独自の戻り値を維持します。
  - 結果に対するActiveSupport Arrayメソッド（`pluck`、`second`、`to_sentence`）には、`to_a`の後と同様に`rigor-activesupport-core-ext`プラグインが必要です。
- **[plugins/rigor-activerecord]** `decimal`カラムのリーダーが`Float`ではなくスケール0では`Integer`、非ゼロのリテラルスケールでは`BigDecimal`として型付けされるようになり、RBSで宣言された`Integer`や`BigDecimal`メソッドが`call.undefined-method`を報告しなくなりました。@takayamakiに感謝します！（[#2967](https://github.com/rigortype/rigor/pull/2967)）
  - スケールなし、または非リテラルスケールのdecimalは、データベースアダプタがクラスを決定するため未型付けのままになります。
- **[plugins/rigor-activejob]** `#perform`が受け入れるキーワード引数を持つ`perform_later`と`perform_now`呼び出しが`plugin.activejob.wrong-arity`を報告しなくなりました。@takayamakiに感謝します！（[#2944](https://github.com/rigortype/rigor/issues/2944)、[#2954](https://github.com/rigortype/rigor/pull/2954)）
  - キーワードはキーワードパラメータと照合され、`**splat`引数は受け入れられ、`#perform`がキーワードを取らないジョブは引き続き`NoArgsJob.perform_later(name: "alice")`を報告します。
  - キーワードの隣で必須位置引数が欠けている場合は報告されるようになり、`perform(...)`、省略可能パラメータの後のパラメータ、`*splat`や`...`引数を伴う呼び出しは偽陽性を引かなくなりました。
- **[plugins/rigor-actionpack]** `ActionController::Parameters`のRBSが読み込まれているとき、`params.expect(:k)`と`params.require(:k)`がスカラーのメソッド（`.to_sym`、`.match?`）に対して`call.undefined-method`を報告しなくなりました。@takayamakiに感謝します！（[#2947](https://github.com/rigortype/rigor/issues/2947)、[#2955](https://github.com/rigortype/rigor/pull/2955)）
  - `params.permit(:name).no_such_method`は引き続き報告されます。
- **[plugins/rigor-rails-routes]**すでに`self`上のメソッドであるレシーバーなしの`*_url`または`*_path`名が`unknown-helper`を報告しなくなりました。@takayamakiに感謝します！（[#2960](https://github.com/rigortype/rigor/pull/2960)）
  - 名前はクラスまたは別ファイルの親クラスの`attr_reader`、特異メソッド、`controller_path`のようなRailsフレームワークメソッドに由来しうるほか、`{ destination_url: }`ハッシュ省略記法もカバーされます。
  - ルートもメソッドも存在しない名前は引き続き報告されます。
  - `Const = Struct.new(...) do … end`または`Data.define`ブロック内のレシーバーなしの名前が、その定数のメンバーと照合されるようになりました（[#2966](https://github.com/rigortype/rigor/pull/2966)）。
- **[plugins/rigor-sorbet]**プロジェクトのRBSがそのクラスを宣言しているとき、`T::Struct`、`T::InexactStruct`、`T::ImmutableStruct`サブクラスの`prop`および`const`アクセサが`call.undefined-method`を報告する代わりにSorbet型で解決されるようになりました（[#2832](https://github.com/rigortype/rigor/pull/2832)）。
  - `prop`はそのライターも返し、`const`ライターおよび`T::ImmutableStruct`下のあらゆるライターは引き続き報告されます。
- **[plugin contract]** `methods:`または`file_methods:`でゲートされた`dynamic_return`ルールが、ゲートなしのプラグインに渡される名前のないノードに対して例外を投げてプラグインの後続ルールをスキップする代わりに辞退するようになりました（[#2764](https://github.com/rigortype/rigor/issues/2764)、[#3078](https://github.com/rigortype/rigor/pull/3078)）。
  - rigor-mangroveのレシーバー専用ルールも同じノードを辞退します（[#2762](https://github.com/rigortype/rigor/pull/2762)）。
- **[rigor unused]**定数を名指しするプラグインが`plugins_io.allowed_paths`を通じてプロジェクト外からスケジュールファイルを読み取る場合、`rigor unused`がその定数を未使用として報告しなくなりました（[#2586](https://github.com/rigortype/rigor/issues/2586)、[#3145](https://github.com/rigortype/rigor/pull/3145)）。
- **[rigor lsp]** `.rbs`編集がその内部にネストされたエイリアスを変更した後、言語サーバーが変更されていないエイリアスに対して古い宣言型を読み取らなくなりました（[#2821](https://github.com/rigortype/rigor/pull/2821)）。
- **[docs]**インストールガイドで、bundleパスがデフォルトのときに`mise use gem:rigortype`が`bundle exec`下でプロジェクトの`rbs`より前に自身の`rbs`を配置しうることを警告するようになりました。@takayamakiに感謝します！（[#2949](https://github.com/rigortype/rigor/issues/2949)、[#2952](https://github.com/rigortype/rigor/pull/2952)、[#2957](https://github.com/rigortype/rigor/pull/2957)）

## [0.4.7] - 2026-11-03

v0.4.7は引き続き正しいコード上の偽陽性を除去し、主な柱は呼び出し先ミューテーションフロア（callee mutation floor、[ADR-127](../adr/127-callee-floor-graph-budget/)）です: ブロック、継承、`send`、splat、またはさらなる受け渡しを通じて自身を変更するメソッドに渡されたリテラルハッシュや配列が、古いリテラルシェイプを保持しなくなりました。コレクションはプログラムが格納および削除する内容も追跡するようになり、インスタンス変数は代入元の定数や宣言されたパラメータの型を取ります。`rigor sig-gen`はプロジェクト全体のヘルパーを読み取ってより多くのプロジェクトで`rbs validate`を通過するシグネチャを書き出し、CLIにはJSONコマンドカタログ、バージョニングされたJSONドキュメント（[ADR-126](../adr/126-cli-grammar-and-catalogue/)）、および古いRubyのコアに対してチェックするための`core_root:`オプションが追加されました。その他の修正は、同梱プラグイン・`rbs collection`・プロジェクト`sig/`間のシグネチャ衝突、エディタでの設定警告、`rigor baseline`・`rigor init`・`--format`からのより明確な使用法エラーを扱います。

### 追加

- **[cli]** `rigor help --format=json`がすべてのコマンドをフラグ、受け入れ可能なフォーマット、MCPツールとともに出力し、`rigor help <command>`がそのコマンドのヘルプを出力するようになりました（[#2508](https://github.com/rigortype/rigor/pull/2508)）。
  - テキストの`rigor help`も同じカタログから描画されるため、コマンドリストがCLIのディスパッチするコマンドと乖離しなくなります。
  - `rigor help <command>`は1つのコマンドのみを受け取るため、`rigor help nonesuch`と`rigor help baseline drift`は終了コード`64`で終了し、`rigor help -h`は引き続きコマンド一覧を表示します。
  - `rigor describe --help`、`rigor skill describe --help`、`rigor upgrade --help`が使用法を出力して終了コード`0`で終了するようになりました。
  - `triage`、`doctor`、`plugins`、`effects`、`lens`、`sig-gen`、`annotate`、`diff`、`explain`、`baseline dump`、`show-bleedingedge`は`--format`を完全一致で照合し、サポートされない値を`invalid argument: --format=…`として拒否するため、`--format=j`のようなプレフィックスは補完されなくなりました。
- **[cli]** `type-of`、`explain`、`trace`を除くトップレベルオブジェクトであるすべての`--format=json`ドキュメントが`"schema_version": 1`で始まるようになりました（[ADR-126](../adr/126-cli-grammar-and-catalogue/)、[#2509](https://github.com/rigortype/rigor/pull/2509)）。
  - `coverage`は`"mode"`（`precision`、`protection`、`mutation`、`protection-fused`）も持ち、`plugins`も同様です（`status`、`capabilities`）。
  - `lens`、`baseline dump`、`check`のCIフォーマットは独自のマーカーを維持します。今後キーの追加はマイナー変更となり、削除またはリネームはv1.0.0におけるメジャー変更のみとなります。
- **[config]** `core_root:`が`rbs` gem自身のコアの代わりにコアRBSシグネチャのディレクトリを読み込むようになり、古いRuby上のプロジェクトをそのRubyのAPIに対してチェックできるようになりました（[#2518](https://github.com/rigortype/rigor/pull/2518)）。
  - [rbs-shifter](https://github.com/rigortype/rbs-shifter)によって生成されたコアを対象としています: Ruby 3.3のコアでは、`[1, 2].rfind { ... }`が`call.undefined-method`を報告します。
  - シグネチャを追加するだけの`signature_paths:`とは異なりコアを置き換え、プロジェクトシグネチャ、プラグイン、`libraries:`は引き続きその上に読み込まれます。
  - `core_root:`が存在しない、`.rbs`ファイルを含まない、または構築に失敗した場合は終了コード`64`で実行を停止し、コアの切り替えはキャッシュとインクリメンタルスナップショットを無効化します。
- **[rigor init]** `rigor init`が、プロジェクトの`Gemfile.lock`が宣言するgemに対応する同梱プラグインを`plugins:`の下にコメントアウトされたエントリーとして提案するようになり、`--no-plugins`は提案を書き出しません（[#2557](https://github.com/rigortype/rigor/pull/2557)）。
  - 提案は`rigor doctor`がすでに行っている読み取りと同じものであり、行のコメントを解除するまで何も読み込まれません。
  - `rigor doctor`と`rigor init`は、`rspec`または`rspec-rails`を宣言するGemfileに対して`rigor-rspec`も提案するようになり、`rspec-rails`には`rigor-rspec-rails`も提案します（[#2567](https://github.com/rigortype/rigor/pull/2567)）。
- **[rigor init]** Railsアプリケーションにおいて、`rigor init`が変更なしの`paths: [lib]`の下に`app`と`lib`を指定するコメント付き`paths:`提案を書き出すようになりました（[#2594](https://github.com/rigortype/rigor/pull/2594)）。
  - Railsアプリケーションとは`config/application.rb`を持つものであり、各ディレクトリは存在する場合にのみ提案されます。

### 変更

- **[inference]**定数または宣言されたメソッドパラメータに対する式を代入されたインスタンス変数が、兄弟メソッドおよび`rigor sig-gen`でその型として読み取られるようになりました。
  - `@q = LIT`は定数の型を読み取るため、ファイルがその定数を再束縛しうる場合を除き、`def q = @q`のようなリーダーが未型付けとしてスキップされなくなりました（[#2384](https://github.com/rigortype/rigor/pull/2384)）。
  - `(String path) -> void`の下の`@path = path.dup.freeze`は`String`となり、`(Array[Symbol] labels)`の下の`@labels = labels.map(&:to_s)`は`Array[String]`となります（[#2375](https://github.com/rigortype/rigor/pull/2375)）。
  - 読み取るパラメータが未宣言または`untyped`を保持する場合、内部の呼び出しがユニオン型引数を取る場合、またはブロックを持つ場合、書き込みは以前の読み取りを維持します。
- **[inference]** `filter_map`がブロックから結果を型付けするようになり、`Array[Symbol]`に対する`refs.filter_map { |r| r.to_s if r }`が`Array[untyped]`ではなく`Array[String]`になりました（[#2421](https://github.com/rigortype/rigor/pull/2421)）。
  - 要素は`nil`と`false`を除いたブロックの型となり、そのような値を返すメソッドは`rigor sig-gen`によってスキップされなくなりました。
- **[inference]**呼び出し先ミューテーションフロアがパラメータごとに最大64個の受け渡しノードを追跡するようになり（以前は32個）、多くの読み取り専用の呼び出し先に渡されたリテラルがファクトを保持するようになりました（[ADR-127](../adr/127-callee-floor-graph-budget/)、[#2520](https://github.com/rigortype/rigor/issues/2520)、[#2564](https://github.com/rigortype/rigor/pull/2564)）。
  - 40個の純粋ヘルパーに受け渡すdefや40個の読み取り専用チェーンの下に渡されたリテラルがフロアに落ちなくなり、リテラル上で誤っている呼び出しが再び報告されるようになります。
- **[rigor sig-gen]** `rigor sig-gen`が、ヘルパーを呼び出すメソッドをすべてスキップする代わりに、`rigor check`と同様にプロジェクトの他ファイルで定義されたヘルパー、祖先、定数を読み取るようになりました（[#2408](https://github.com/rigortype/rigor/pull/2408)）。
  - Rigor自身の`lib/`では、`untyped-return`としてスキップされていた446個のメソッドがシグネチャを得るようになりました。
  - `mail`の`Mail::CommonField#singular?`のように自身のファイルのみに依存していたメソッドの答えが変わることがあり、それは`-> false`と書かれる代わりにスキップされるようになりました。
- **[rigor sig-gen]** `--params=observed`の下で、リテラル引数が提案前にそのクラスへ広げられるようになり、`def initialize: ("hello") -> void`が`def initialize: (String) -> void`になるようになりました（[#2665](https://github.com/rigortype/rigor/pull/2665)）。
- **[rigor coverage]** `rigor coverage`と`rigor_coverage` MCPツールが、存在しないパスに対して`rigor check`と同じ文言と処理を行うようになりました（[#2662](https://github.com/rigortype/rigor/pull/2662)）。
  - 存在しないパスはstderrに`PATH:1:1: error: no such file or directory`と出力され、計測可能なファイルの横では警告とともにスキップされるため、`64`ではなく計測結果に応じて終了します。
  - 明示的に指定された`.rb`以外の既存ファイルは計測されなくなり、Rubyファイルを含まないパスは`coverage: no Ruby files under the given paths`と表示します。
  - `--format=json`ではパス診断はstderrに出力され、`rigor_coverage`ツールはそれらを2つ目のテキストブロックとして運びます。
- **[cli]**未知のコマンド、`baseline`サブコマンド、`effects`サブコマンドが、「Did you mean `rigor check`?」のように最も近い名前を提示するようになりました（[#2512](https://github.com/rigortype/rigor/pull/2512)）。
  - すべてのサブコマンド、`rigor version`、非推奨の`rigor plugin`サブコマンドが`--help`に対して使用法を返し、`rigor diff`は保存された`rigor check --format=json`の結果を読み取る旨を表示します。
  - `rigor plugin <unknown>`は、以前は終了コード64で「Unknown subcommand」を出していましたが、終了コード1で「Unknown plugin」を出して終了するようになりました。
- **[rigor check]** `rigor check --verify-incremental-edits=N`は、サンプリングされた各ファイルについてクラスまたはモジュール本体の文を1つ削除したコピーも最大2つ再生するようになり、本体を保持する編集でのみ発揮される無効化もテストされるようになりました（[#2387](https://github.com/rigortype/rigor/pull/2387)）。
  - サンプリングされた各ファイルで最大2回ではなく4回の再生が行われるため、比例して実行時間が長くなります。

### 非推奨

- **[cli]** `rigor plugin list`、`rigor plugin path <name>`、`rigor plugin print <name>`、`rigor plugin root`は、`rigor skill` / `rigor docs`文法に合わせて非推奨になりました（[#2512](https://github.com/rigortype/rigor/pull/2512)）。
  - それぞれ`rigor plugin --list`、`rigor plugin --path <name>`、`rigor plugin <name>`、`rigor plugin --root`になります。
  - 旧サブコマンドは1マイナーリリースの間は同じ出力と終了ステータスで動作を続け、stderrに置き換え先を示す通知を出力します。
- **[cli]** `--format=json`付きの`rigor type-of`、`rigor explain`、`rigor trace`は、次のマイナーリリースで出力を`{ "schema_version": 1, ... }`オブジェクトでラップする旨の通知をstderrに出力します（[#2509](https://github.com/rigortype/rigor/pull/2509)）。
  - このリリースではstdoutは変更されず、MCP経由の`rigor_type_of`と`rigor_explain`は同じ注記を追加テキストブロックとして付加します。

### 修正

- **[inference]**ミューテートするメソッドに渡されたリテラルコレクションが呼び出し後にリテラル内容を保持しなくなり、一連の偽の`call.undefined-method`および`flow.always-truthy-condition`報告が取り除かれました（[ADR-127](../adr/127-callee-floor-graph-budget/)、[#2515](https://github.com/rigortype/rigor/issues/2515)）。
  - `def poke(acc) = 2.times { |i| acc[i] = "x" }`のように呼び出し先のブロック内で行われた変更や、`[1].each { poke(acc) }`のように呼び出し元自身のブロック内から行われた呼び出しも対象です（[#2373](https://github.com/rigortype/rigor/pull/2373)、[#2400](https://github.com/rigortype/rigor/pull/2400)）。
  - ヘルパーを用いるOptionParserイディオムが受け入れられます: ヘルパーが`on`ブロック内で`options[:format]`を書き込む`OptionParser.new { |o| Opts.add_format(o, options) }`が`options`に対する条件を報告しなくなりました（[#2510](https://github.com/rigortype/rigor/issues/2510)、[#2514](https://github.com/rigortype/rigor/pull/2514)、[#2516](https://github.com/rigortype/rigor/pull/2516)）。
  - 呼び出し先はクラスメソッド、シンボル付き`send` / `public_send`、Rubyの定数解決と同様に解決されるインスタンスまたは定数レシーバー、継承またはオーバーライドされたメソッド、`method_missing`、トップレベル`def`を通じて探索されます（[#2394](https://github.com/rigortype/rigor/pull/2394)、[#2558](https://github.com/rigortype/rigor/pull/2558)、[#2570](https://github.com/rigortype/rigor/pull/2570)、[#2623](https://github.com/rigortype/rigor/pull/2623)）。
  - パラメータやローカルレシーバー、splat配列、`yield`、ProcやMethodの`call`、`instance_exec`、`define_method`本体を通じてコレクションを受け渡す呼び出し先も同様に広げます（[#2607](https://github.com/rigortype/rigor/pull/2607)、[#2611](https://github.com/rigortype/rigor/pull/2611)、[#2649](https://github.com/rigortype/rigor/pull/2649)）。
  - エイリアス、`tap`、コンテナのブロック、インスタンス変数を通じた書き込みを含め、すべてのインプレース`Array` / `Hash`ミューテータが対象となり、`h.merge`のような純粋なリーダーや`h = h.dup`後の書き込みはリテラルを保持します（[#2624](https://github.com/rigortype/rigor/pull/2624)）。
  - 呼び出し先を1つの定義に特定できない場合、Stringまたはコンテナ要素は`Dynamic[String]`のような漸進的（gradual）な型へ広げられるため、下流のリテラル型パラメータが正しいコードで`call.argument-type-mismatch`を報告しなくなりました（[#2623](https://github.com/rigortype/rigor/pull/2623)、[#2646](https://github.com/rigortype/rigor/pull/2646)、[#2653](https://github.com/rigortype/rigor/pull/2653)）。
- **[engine]** `h.values`、`a.dup`、`each_with_index`などの呼び出しや外側のインデックス、あるいはSetの`add`、`merge`、`subtract`を通じてコレクション要素をミューテートするループやブロックが、元のリテラルシェイプを残さなくなりました。
  - `h = { a: [1] }; h.values.each { |v| v << 2 }; puts 1 if h[:a].size == 1`が条件を常に真と報告しなくなり、読み取りのみのループは精密なシェイプを保持します（[#2395](https://github.com/rigortype/rigor/pull/2395)）。
  - ハッシュに保持されたSetに対する`arr = [Set["a"]]; arr.each { |e| e.add(1) }`と`h[:k].add(1)`がSetの要素を広げるようになりました（[#2390](https://github.com/rigortype/rigor/pull/2390)）。
- **[inference]**プログラムが別のクラスの値を格納したときコレクションが要素型を広げるようになり、格納された値の読み取りが偽の`undefined method`や常に偽の条件を報告しなくなりました。
  - `Set[...]`または`Set.new`で構築されたSetが`<<`、`add`、`merge`、`replace`、`map!`、`clear`の下で広げられ、`|`、`union`、`+`、`^`は両オペランドにわたって結果を型付けします（[#2360](https://github.com/rigortype/rigor/pull/2360)）。
  - `ARGV.dup`のような精密な`Array[E]`または`Set[E]`が`clear`と再充填の後に再成長するようになり、`undefined method 'fdiv' for String`を報告しなくなりました（[#2423](https://github.com/rigortype/rigor/pull/2423)）。
  - メソッド自身が構築したコレクションが後続の格納を学習するようになり、`Array.new(n, 0); a << "s"`は`Array[Integer | String]`となり、`transform_values!`は古い値型を置き換えます（[#2606](https://github.com/rigortype/rigor/pull/2606)、[#1119](https://github.com/rigortype/rigor/issues/1119)、[#1289](https://github.com/rigortype/rigor/issues/1289)、[#2534](https://github.com/rigortype/rigor/issues/2534)）。
  - `h = Hash.new(0); h[:y] = "s"; h[:y].upcase`が`undefined method 'upcase' for Integer`を報告しなくなりました（[#2616](https://github.com/rigortype/rigor/pull/2616)）。
  - パラメータ、シグネチャ、インスタンス変数、または他のローカル変数に由来するコレクションはより慎重な読み取りを維持し、シグネチャによって精密に型付けされたSetは宣言された要素を維持します。
- **[engine]**コレクションのリムーバやフィルタが削除するものによってコレクションをナローイングするようになり、要素を使用する前に`nil`を取り除くコードがpossible-nil receiverを報告しなくなりました（[#2608](https://github.com/rigortype/rigor/issues/2608)、[#2621](https://github.com/rigortype/rigor/pull/2621)）。
  - `compact!`はArrayの要素またはHashの値から`nil`を取り除き、`delete(nil)`はArrayまたはSetからそれを取り除き、`h = { a: 1, b: 2 }; h.delete(:a)`は`{ b: 2 }`となります。
  - `{ |x| x.nil? }`や`(&:nil?)`のような1式ブロックを伴う`reject!`、`select!`、`filter!`、`keep_if`、`delete_if`は、対応する`if`と同様に要素をナローイングします。
  - ナローイングはメソッドが他の保持者に渡さないローカル変数に適用され、`pop`、`shift`、`slice!`、`subtract`、`clear`は従来の読み取りを維持します。
  - 要素が`nil`になりうる配列リテラルに対する`compact`が`nil`のない`Array[E]`を返すようになりました（[#2569](https://github.com/rigortype/rigor/pull/2569)）。
- **[inference]**型付き配列に対する`map!`、`collect!`、`flatten!`の呼び出しがその呼び出しが生成する要素型を配列に与えるようになり、後で要素を読み取っても偽の`undefined method`が報告されなくなりました（[#2452](https://github.com/rigortype/rigor/pull/2452)）。
  - `a = ARGV.dup; a.map!(&:to_i)`はIntegerのArrayとして読み取られ、`a.map!.with_index { … }`のように新しい要素型を算出できない場合、要素は未知になります。
  - リテラル配列の配列に対する`flatten`と`flatten!`は内側の配列を平坦化し、型付きSetに対する`map!`は同じ要素型を得ます。
- **[engine]**未型付けスロットに対するメモ化の`h[k] ||= {}`、`||= []`、`||= 1`が新しいリテラルとして読み取られなくなり、`(h[k] ||= {})[:name].upcase`が`nil`に対する呼び出しとして報告されなくなりました。
  - `untyped`と型付けされたレシーバー上では、`{}`または`[]`の値は`Hash[untyped, untyped]`または`Array[untyped]`として読み取られます（[#2351](https://github.com/rigortype/rigor/pull/2351)）。
  - `initialize`で設定された`@cache = {}`のようなインスタンス変数、`Hash[Symbol, untyped]`パラメータ、ネストされた`||=`でも同様であり、メソッド自身が束縛するローカル変数は精密な読み取りを維持します（[#2435](https://github.com/rigortype/rigor/pull/2435)）。
- **[engine]**空リテラルでシードされたインスタンス変数、クラス変数、グローバル変数、または定数が他のメソッド内で空として読み取られなくなりました（[#2500](https://github.com/rigortype/rigor/pull/2500)）。
  - `@s = ""`、`@buf ||= +""`、`$list = []`、`PREFIX = ""`はサブクラス、ミックスイン、別ファイルが中身を入れうるアキュムレータであるため、`@s.length > 0`が常に偽に畳み込まれなくなりました。
  - 非空リテラルは正確な型を維持し、`io.read(n, buf)`、`readpartial`、`sysread`、`read_nonblock`、`StringIO.new`に渡されたバッファはそのシードとして読み取られなくなりました。
- **[inference]**インスタンス変数に対するnilガードとその読み取りの間にある`self`上のメソッド呼び出しが偽の`possible nil receiver`報告を再発させなくなりました（[#2469](https://github.com/rigortype/rigor/pull/2469)）。
  - これは、`attr_reader`や`@tag = @tag.strip`のように書き換えるメソッドなど、呼び出されたメソッドの本体がその変数への`nil`の書き込みを示さない場合に適用されます。
  - `nil`を代入し、その後条件やブロックの外でリテラルを代入するメソッドは報告しなくなり、一方で`nil`になりうる`a || nil`や多重代入ターゲットは報告するようになりました（[#2585](https://github.com/rigortype/rigor/pull/2585)）。
  - `nil`が計算値、`define_method`、`attr_writer`、`instance_variable_set`、`send`、`method_missing`、または8階層を超える呼び出しの深さから来るメソッドは報告しなくなりました。
- **[inference]**別ファイルでのクラスの再オープン、include/prependされたモジュール、またはスーパークラス内で書き込まれたインスタンス変数が、クラスのメソッドが読み取る型に算入されるようになりました（[#2486](https://github.com/rigortype/rigor/pull/2486)）。
  - これはクラス本体自身も書き込む変数にのみ適用され、非リテラル値や`attr_writer`は未知として数えられるため、その変数の読み取りはチェックされなくなります。
- **[inference]**グローバル変数を代入するプロジェクトメソッドに到達しうる呼び出しを越えてグローバル変数の値が存続しなくなり、`def reset! = ($g = 1); $g = nil; reset!; $g + 1`が`undefined method '+' for nil`を報告しなくなりました（[#2382](https://github.com/rigortype/rigor/pull/2382)）。
  - `puts`のような組み込みメソッドを含め、そのグローバル変数を書き込むメソッドに到達しない呼び出しは値を保持し、グローバル変数に対する`case`も呼び出しを行う`when`テストに対して同じルールに従います。
- **[inference]**ループまたはイテレータ内でyieldするプロジェクトメソッドに渡されたブロックが複数回実行されうるものとして型付けされるようになり、それがインクリメントするカウンタがエントリー時の値で読み取られなくなりました（[#2364](https://github.com/rigortype/rigor/pull/2364)）。
- **[engine]**引数が宣言されたパラメータ型のユニオンまたはスーパータイプであるメソッド呼び出しが、最初のオーバーロードだけでなく到達しうるすべてのオーバーロードの結果を返すようになりました（[#2383](https://github.com/rigortype/rigor/pull/2383)）。
  - `Integer + (Integer | Float)`は`Float | Integer`となり、`(a + b).integer?`が常に真として報告されなくなりました。
- **[inference]**引数が宣言されたどのオーバーロードにも一致しないブロック付き呼び出しが適合するブロック付きオーバーロードから型を取るようになり、`URI.open(url, read_timeout: 3) { |io| io.read }`が偽の戻り値型不一致を報告しなくなりました（[#2446](https://github.com/rigortype/rigor/pull/2446)）。
  - 適合するオーバーロード間で一致しない場合、異なる型の値を保持しうる引数は各値が選択するオーバーロードによって型付けされ、それ以外の場合は呼び出しは未知として読み取られます。
- **[inference]**タプルとして宣言されたパラメータが要素の適合する`Array`引数を報告しなくなり、フィルタやpushの後の`URI.encode_www_form(URI.decode_www_form(s))`が受け入れられるようになりました（[#2447](https://github.com/rigortype/rigor/pull/2447)）。
  - `[Integer, Integer]`に渡された`Array[String]`のようにタプルメンバーが拒否する要素を持つ配列は引き続き報告されます。
- **[inference]**プロジェクトの`def self.name`または特異側の`Module` / `Class`メソッドの他のオーバーライドが、`Module#name`の`String`に負ける代わりにクラスオブジェクト上の呼び出しを型付けするようになりました（[#2348](https://github.com/rigortype/rigor/pull/2348)）。
  - 条件付きオーバーライドは`Dynamic`となり、`define_singleton_method`でメソッドを再定義するサブクラスはその呼び出しを`Dynamic`として型付けします。
- **[inference]** Stringに対する`scan`、`gsub`、`gsub!`、`sub`、`sub!`ブロック内の`Regexp.last_match`と`$~`がその呼び出し自身のマッチとして読み取られるようになり、そこでの`Regexp.last_match.begin(0)`がpossible `nil` receiverを報告しなくなりました（[#2468](https://github.com/rigortype/rigor/pull/2468)）。
- **[engine]** `parameter_inference: true`の下で、すべての分岐が推論されたパラメータをそのまま通過させる条件式および`Array(param)`が、パラメータの呼び出しサイト下限に対して報告しなくなりました（[#2367](https://github.com/rigortype/rigor/pull/2367)）。
  - `(c ? name : name).upcase`と`Array(name).first.upcase`は`name.upcase`と同様にガードされ、シグネチャが宣言するパラメータは引き続き報告されます。
- **[engine]**インスタンス変数のクラスガードナローイングが、Rigorが名前を特定できないメソッドを持つものを含め、暗黙のself呼び出しをリルートしうるrefinementを考慮するようになりました（[#2203](https://github.com/rigortype/rigor/issues/2203)、[#2590](https://github.com/rigortype/rigor/pull/2590)）。
  - `self`が到達するクラスのrefinement内の計算名の`define_method`または`import_methods`は、呼び出された名前のリテラル`def`と同様にナローイングを解除します。
  - `refine String`のように`self`が到達できないクラスのrefinementはそれを解除しなくなり、`call.undefined-method`が報告されなくなりました。
- **[engine]**メッセージ内のハッシュ型がRBSどおりにキーを表記するようになり、StringキーとSymbolキーが同じように読み取られなくなりました（[#2449](https://github.com/rigortype/rigor/pull/2449)）。
  - Stringキーは`"a-b" => Integer`、非識別子Symbolキーは`:"a-b" => Integer`となり、識別子Symbolキーは`a: Integer`のままとなります。
  - そのようなハッシュを表記する`assert_type`文字列と`--match-mode message`ベースラインエントリーは新しい表記が必要になるため再確認してください。
- **[engine]**スーパークラスチェーンが自身にループバックするシグネチャが、`SystemStackError`で実行を中断する代わりにそのクラスの`rbs.coverage.definition-build-failed`（`RecursiveAncestorError`）として報告されるようになりました（[#2573](https://github.com/rigortype/rigor/pull/2573)）。
- **[engine]** MCPホストやspecスイートのようにインプロセスで`rigor check`や`rigor sig-gen`を繰り返し実行するプロセスで、実行ごとにメモリが増大しなくなりました（[#2453](https://github.com/rigortype/rigor/pull/2453)）。
- **[rigor check]**ファイルが送信される前にワーカーが死亡したときRactorバックエンド実行が`Ractor::ClosedError`で中断しなくなり、それらのファイルはインプロセスで再解析されるようになりました（[#2420](https://github.com/rigortype/rigor/pull/2420)）。
- **[rbs]** `Gemfile.lock`が`paths:`内の`path:`ディレクトリから取得しているgemに対して`rbs collection`シグネチャが読み込まれなくなり、プロジェクト自身の`sig/`と衝突しなくなりました（[#2441](https://github.com/rigortype/rigor/issues/2441)、[#2573](https://github.com/rigortype/rigor/pull/2573)）。
  - `sig/`と並んで読み込まれ両者が共有するすべてのクラスが`DuplicatedMethodDefinitionError`で構築に失敗していた状況がなくなり、それらのgemに対するRigor同梱のオーバーレイも読み込まれなくなりました。
  - `path:` gemはRigorがその`.rb`ファイルを少なくとも1つ解析するときにのみ自身のgemとして数えられるため、`exclude:`パターンが除外するgemはコレクションRBSを保持します（[#2592](https://github.com/rigortype/rigor/issues/2592)、[#2601](https://github.com/rigortype/rigor/pull/2601)）。
- **[rbs]** `rbs collection`、自身の`sig/`、またはインラインRBSが同じメソッドまたは定数の1つを宣言しているとき、同梱プラグインのシグネチャが`Object`下のすべてのクラスを壊さなくなりました（[#2424](https://github.com/rigortype/rigor/pull/2424)）。
  - プラグインとコレクションまたはgemの両方が宣言するメソッドは両方のシグネチャを取り、自身のシグネチャが宣言するものは自身のものを使ってプラグイン側が引き下がります。
  - プラグインファイルごとに1つの`rbs.coverage.plugin-signature-stood-down` info行が、引き下がった内容と代わりに使われたファイルを明示します。
  - `rigor-activesupport-core-ext`では、`Hash#deep_merge`、`deep_transform_keys`およびそれらの破壊的形式が引数とブロックの型を保持するようになりました。
- **[rbs]** activerecord 7.1以降の`rbs collection`と並んだ`rigor-activerecord`が、`ActiveRecord::StatementInvalid`およびそれをrescueまたはサブクラス化するすべてのクラスの構築に失敗しなくなりました（[#2464](https://github.com/rigortype/rigor/pull/2464)）。
  - 別のシグネチャソースがすでにクラスにスーパークラスを与えている場合、同梱プラグインの宣言は独自のスーパークラスなしでそれを再オープンします。
- **[rbs]** Rigorのベンダー済みgemシグネチャも宣言するクラスに対してプロジェクトの`sig/`、`rbs collection`エントリー、またはgemの`sig/`が宣言するメソッドが、クラスの定義構築を失敗させる代わりにそのソースから束縛されるようになりました（[#2600](https://github.com/rigortype/rigor/pull/2600)）。
  - activerecord 8.1コレクションの`PG::Connection#async_exec`がベンダー済み`pg`エイリアスと衝突していたため、`PG::Connection`へのすべての呼び出しが`Dynamic[top]`になっていました。
- **[rbs]** `sig/`の下に`rbs-inline --output`のRBSをコミットしているプロジェクトが、`# @rbs @ivar: T`アノテーションやミックスインがコミット済みファイル内で重複しているすべてのクラスの定義構築に失敗しなくなりました（[#2467](https://github.com/rigortype/rigor/pull/2467)）。
  - インスタンス変数の2つの宣言が異なる場合、`sig/`側が束縛され、インライン側は`:info`で報告されます。
  - `rbs.coverage.definition-build-failed`警告が衝突している両ファイルを名指しし、原因に合った助言を出します。
- **[rbs]** `module A; class ::Abs`として書かれた`sig/`宣言がトップレベルの`Abs`を指すようになり、インラインの`A::Abs`と衝突してクラス全体が失敗することがなくなりました（[#2582](https://github.com/rigortype/rigor/pull/2582)）。
- **[rbs]** `rigor sig-gen`が書き出したプロジェクト`sig/`によって、ソースがオープンのままにしているクラスメソッド呼び出しを`call.undefined-method`が報告することがなくなりました（[#2477](https://github.com/rigortype/rigor/pull/2477)）。
  - `C`またはプロジェクトのスーパークラスが`include Singleton`を持つ場合、`C.instance`は報告されなくなりました。
  - プロジェクトのシグネチャがメンバーなしでクラスを宣言し、ソースが（たとえば`inherited`フック、`method_missing`、`ApplicationRecord`のようなライブラリスーパークラスを通じて）それをオープンのままにしている場合、他のクラスメソッドも報告されません。
- **[rbs]** `Gem.loaded_specs`エントリーに対する`full_gem_path`や、`Bundler::LockfileParser`に対する`dependencies`の呼び出しが、偽の`undefined method`を報告しなくなりました（[#2554](https://github.com/rigortype/rigor/pull/2554)）。
- **[rigor sig-gen]**本体に`rescue`節を持つメソッドが、各rescueアームの値を含む提案戻り値型を得るようになりました（[#2414](https://github.com/rigortype/rigor/pull/2414)）。
  - `def load; parse; rescue StandardError; nil; end`は`nil`を含むようになり、`else`節の値は本体の値の代わりになります。
  - ローカル変数、インスタンス変数、またはパラメータを返すアームは提案を得ず、`rigor annotate`と`rigor lens`も同じ修正を共有します。
- **[rigor sig-gen]** `each_with_object({})`または`each_with_object([])`で終わるメソッドが、`-> {}`や`-> []`ではなくそのブロックが満たすコレクションを得るようになりました（[#2415](https://github.com/rigortype/rigor/pull/2415)）。
  - `def pairs = h.each_with_object({}) { |(k, v), out| out[k] = v }`は格納されたキーと値の型の`Hash`を得て、呼び出しが値として使われるすべての箇所にも同じ型が適用されます。
- **[rigor sig-gen]** `else`のない`if`または`unless`でテストされた検索結果が、提案される戻り値に`nil`を保持するようになりました（[#2359](https://github.com/rigortype/rigor/pull/2359)）。
  - `x = h[k]; if x; …; end; x`は、存在しないキーが`nil`を返すにもかかわらず、以前は値型のみを提案していました。
  - `rigor check`では、同じ検索に対する後の真偽値テストが`call.possible-nil-receiver`からミスを隠さなくなりました。
- **[rigor sig-gen]** `class Array`や`class Hash`のように再オープンされたジェネリッククラスが宣言された型パラメータ付きで書き出されるようになり、`--write`が旧リリースで書き出された裸のヘッダを修復するため、`rbs validate`が`GenericParameterMismatchError`で失敗しなくなりました。
  - パラメータがすべて素である場合、最初に読み込まれた宣言からパラメータがコピーされ、上限やデフォルトを持つパラメータのクラスは`sig.skipped.generic-reopening`としてスキップされます（[#2473](https://github.com/rigortype/rigor/pull/2473)）。
  - `--write`は`sig/`下の任意のファイルに対して`repaired N generic header(s)`を報告し、`--check`は修復が書き込まれるまで失敗します（[#2602](https://github.com/rigortype/rigor/pull/2602)）。
  - メンバーがパラメータと同じ名前の型を指定しているために保留されたヘッダは`generic header left bare`として報告され、その名前を`::E`と書くことで修復を通すことができます（[#2655](https://github.com/rigortype/rigor/pull/2655)）。
- **[rigor sig-gen]** `rigor sig-gen --write`がクラス名とスーパークラス名をRubyの意図するクラスに解決されるように表記するようになり、その出力が`rbs validate`を通過するようになりました。
  - `Foo::Set`を宣言する`module Foo`内ではコアの`Set`は`::Set[untyped]`と書かれ、`class MyHash < Hash; end`のような空サブクラスはそれを返すメソッドの横に宣言されます（[#2224](https://github.com/rigortype/rigor/issues/2224)、[#2230](https://github.com/rigortype/rigor/issues/2230)、[#2454](https://github.com/rigortype/rigor/pull/2454)）。
  - 独自の`Hash`を持つ名前空間内で`::Hash`と表記されたスーパークラスはトップレベルのクラスを維持します（[#2465](https://github.com/rigortype/rigor/pull/2465)）。
  - ネストされた`class B < B`はクラスを自身のスーパークラスにする代わりにRubyどおり外側の`B`を指します（[#2661](https://github.com/rigortype/rigor/pull/2661)）。
  - `module A; class ::Box`はトップレベルの`Box`を宣言するため、`--write`が重複する`class Box`を追記しなくなりました（[#2654](https://github.com/rigortype/rigor/pull/2654)）。
- **[rigor sig-gen]** `sig-gen --write`自身が書き出さないプロジェクトのスーパークラスに対するサブクラスを書き出さなくなり、次の`rigor check`が`RBS::NoSuperclassFoundError`を報告しなくなりました（[#2478](https://github.com/rigortype/rigor/pull/2478)）。
  - そのようなサブクラスはスキップされてソース推論に戻り、警告はスーパークラスを型付けするかその`sig/`ファイルを修正することを提案します。
- **[rigor sig-gen]**書き込み先となる対象の`.rbs`がパースできないとき、`sig-gen --check`が`sig/`を最新として報告しなくなりました（[#2587](https://github.com/rigortype/rigor/pull/2587)）。
  - パース位置とともにファイル名を報告して失敗し、`--write`はファイルを手つかずのままにし、`--format=json`はそれをアクション`skipped_unparseable`としてリストします。
  - そのような拒否は古いファイルとは別に数えられ、サマリーは`--write`を指す代わりに手で修復すべきファイル名を列挙します（[#2659](https://github.com/rigortype/rigor/pull/2659)）。
- **[rigor sig-gen]** `rigor sig-gen`が、何も書き出していなかった`public def x`や`private def x`を通じた再定義をRubyが保持する定義として書き出すようになりました（[#2665](https://github.com/rigortype/rigor/pull/2665)）。
- **[rigor sig-gen]** concernの`class_methods do … end`ブロック内の`def`または`attr_*`がモジュールのインスタンスメソッドとして書き出されなくなりました（[#2666](https://github.com/rigortype/rigor/pull/2666)）。
- **[rigor check]** `--incremental`エディタモードがディスク上にまだないファイルの`--tmp-file`バッファを解析するようになり、繰り返された`--tmp-file`または`--instead-of`は使用法エラーになります（[#2658](https://github.com/rigortype/rigor/pull/2658)）。
  - 新しいファイルに対するウォーム実行は以前「re-analysed 0 file（s）」と診断なしで返していました。
  - 2つ目の`--tmp-file`または`--instead-of`は終了コード`64`で終了し、`rigor check`と`rigor type-of`のどちらでも重複したフラグ名を表示します。
- **[cli]**サポートされない`--format`値が、`check`、`coverage`、`type-of`、`type-scan`、`trace`、`unused`で解析実行前に報告される使用法エラー（終了コード`64`）になりました（[#2502](https://github.com/rigortype/rigor/issues/2502)、[#2507](https://github.com/rigortype/rigor/pull/2507)）。
  - 値は完全一致する必要があるため、`--format=j`のようなプレフィックスは補完されずに拒否されます。
- **[config]** `--bleeding-edge`が、機能を有効と報告しながらエフェクトがオフのままだった代わりに、ファイル内の`bleeding_edge:`キーと同様にエフェクト収集をオンにするようになりました（[#2578](https://github.com/rigortype/rigor/pull/2578)）。
  - ファイル内の明示的な`effects: false`は引き続きこの機能より優先されます。
- **[rigor baseline]** `rigor baseline generate`、`regenerate`、`dump`、`drift`、`prune`が位置引数のパスを黙って無視する代わりに、使用法エラー（終了コード`64`）で拒否するようになりました（[#2575](https://github.com/rigortype/rigor/pull/2575)、[#2650](https://github.com/rigortype/rigor/pull/2650)）。
- **[rigor baseline]** `rigor baseline generate`と`regenerate`が書き込まれたバケットがカバーする診断のみを数え、ベースライン化できなかった件数を表示するようになりました（[#2442](https://github.com/rigortype/rigor/issues/2442)、[#2463](https://github.com/rigortype/rigor/pull/2463)）。
  - パースエラーなどルールのない診断はキー付けできず、2行目がその件数とファイル名を示します。
- **[rigor init]**存在しないディレクトリや書き込み不可のパスへの`rigor init --path`が、Rubyのバックトレースではなく`rigor init: cannot write`の1行を出力して終了コード`64`で終了するようになりました（[#2574](https://github.com/rigortype/rigor/pull/2574)）。
- **[rigor lsp]**ホバー、補完、シグネチャヘルプがプロジェクトのファイル横断宣言を読み取り、`rigor type-of`がパラメータ推論テーブルを適用するようになり、`rigor check`と同じ結果を返すようになりました（[#2377](https://github.com/rigortype/rigor/pull/2377)）。
- **[rigor lsp]**言語サーバーとMCPツールが、以前は`rigor check`と`rigor doctor`のみが表示していた設定警告を報告するようになりました（[#2456](https://github.com/rigortype/rigor/pull/2456)）。
  - `rigor lsp`はエディタ接続時に各警告を`window/showMessage`警告として表示し、保存後は`.rigor.yml`の再読み込みで新たに発生した警告のみを表示します（[#2660](https://github.com/rigortype/rigor/pull/2660)）。
  - `config`引数を取るすべての`rigor mcp`ツールが、`rigor check --format json`が使う形式で`{"config_warnings": [...]}`コンテンツブロックを付加します。
- **[rigor lsp]**フラグはパースされるものの未使用だった`rigor lsp --log=PATH`が、LSPワイヤログとサーバーデバッグ出力を`PATH`に書き出すようになりました（[#2556](https://github.com/rigortype/rigor/pull/2556)）。
- **[plugins]** `rigor-activestorage`やFFIサブプラグインがロードエラーで失敗していたソースチェックアウトから`ruby -I lib exe/rigor`でRigorを実行した場合でも、同梱プラグインが読み込まれるようになりました。
  - `rigor-activestorage`が自身のファイルの読み込みに失敗しなくなりました（[#2565](https://github.com/rigortype/rigor/pull/2565)）。
  - ローダーが各同梱プラグインの`lib`をロードパスの先頭に置くようになったため、`rigor-ethon`、`rigor-sassc`、`rigor-ffi-rzmq`、`rigor-rbnacl`が`cannot load such file -- rigor-ffi`で失敗しなくなりました（[#2566](https://github.com/rigortype/rigor/issues/2566)、[#2651](https://github.com/rigortype/rigor/pull/2651)）。
- **[plugins]** `rigor-activejob`と`rigor-sidekiq`が、作業ディレクトリ配下ではなく絶対パスの`recurring_paths:`または`schedule_paths:`エントリーをその配置場所で監視するようになりました（[#2584](https://github.com/rigortype/rigor/pull/2584)）。
- **[plugins/rigor-actionpack]**コントローラ内の`params[:key]`読み取りが宣言された`String`パラメータで`call.argument-type-mismatch`を引かなくなり、`Model.find(params[:id])`が静かになりました（[#2445](https://github.com/rigortype/rigor/pull/2445)）。
  - `params[:user][:name]`、`permit`、`require`はStrong Parametersの型付けを維持します。
  - `params[:q].to_s`のようにそのチェーンの外で値に対して呼び出されたメソッドは、`"" | String`ではなく`Dynamic[top]`を返すようになりました。
- **[plugins/rigor-actionmailer]**コールバックまたは`helper_method`マクロによって指定されたメーラーメソッドが`missing-view`警告を受けなくなり、Railsがディスパッチするとおりアクションとして呼び出し可能のままになりました（[#2344](https://github.com/rigortype/rigor/pull/2344)）。
  - `prepend_` / `append_`形式や`*_deliver`コールバックもカバーされ、メーラーconcern内の裸の`module_function`の後の`def`はアクションにならなくなりました。
- **[plugins/rigor-activesupport-core-ext]** `Hash#symbolize_keys`と`#to_options`がIntegerキーをSymbolとして読み取らなくなり、`Hash[Integer, Integer]`に対する`hash.symbolize_keys.keys.first + 1`が`undefined method '+' for Symbol`を報告しなくなりました（[#2450](https://github.com/rigortype/rigor/pull/2450)）。
  - StringまたはSymbolキーは`Symbol`となり、他のキーは`untyped`となり、activesupportオーバーレイ単独ではキーは`untyped`となります。

## [0.4.6] - 2026-10-23

v0.4.6は0.4系の安定化を継続し、主な柱は正しいコード上の偽陽性を取り除くことです。Railsコントローラとメーラーは異なるアクションで行われたインスタンス変数書き込みを報告しなくなり（[ADR-125](../adr/125-per-invocation-classes/)）、ループやヘルパーメソッドによってインプレースでミューテートされたコレクションは古いリテラルシェイプを保持しなくなり、`call.unresolved-toplevel`はプロジェクトメソッドが別の`self`の下で実行しうるブロック内で辞退するようになりました。`rigor sig-gen`は手編集が少なくて済むシグネチャを書き出し、言語サーバーと`rigor type-of`が`rigor check`と同様にプロジェクト全体を見るようになり、インスタンス変数は宣言されたRBS型を取ります。その他の修正には、新しい`--verify-incremental-edits`でテストできる`--incremental`下のさらなるファイル横断編集や、巨大な文字列畳み込みと深くネストされたループでの解析器ストールの解消が含まれます。

### 追加

- **[rigor check]** `rigor check --verify-incremental-edits=N`はサンプリングされた`N`個のファイルそれぞれに対して2つの編集を再生し、各ウォーム再チェックが編集済みツリーのフル解析と一致することを確認します（[#2272](https://github.com/rigortype/rigor/pull/2272)）。
  - 各ファイルはディスク上ではなくメモリ内のエディタバッファを通じて空にされ、次に`class` / `module`宣言のみに削減されます。
  - 通常の`--verify-incremental`は変更のないツリーを再解析するため、影響するファイルの再チェックに失敗する編集を検出できません。
- **[plugin contract]**プラグインが新しい`per_invocation_classes:`と`per_invocation_non_action_macros:`マニフェストフィールドを通じて、すべてのインスタンスが1つのアクションに仕えるクラスを宣言できるようになりました（[ADR-125](../adr/125-per-invocation-classes/)、[#2307](https://github.com/rigortype/rigor/pull/2307)）。
  - これにより、`def.ivar-write-mismatch`は競合するすべての書き込みがそのクラスの異なるアクション内に置かれている乖離書き込みを見逃すようになります。
  - `rigor plugins`がテキスト行およびJSONキーとして両フィールドをリストします（[#2318](https://github.com/rigortype/rigor/pull/2318)）。

### 変更

- **[engine]**インスタンス変数がRBS宣言または代入元のパラメータが宣言する型を取るようになり、宣言された属性が`untyped`や`nil`として読み取られなくなりました。
  - `sig/`またはインラインの`@x: T`宣言や型付き`attr_reader` / `attr_writer` / `attr_accessor`が書き込みの示唆する型より優先されるため、記述するコードより緩い宣言が診断を表面化できるようになりました（[#2221](https://github.com/rigortype/rigor/pull/2221)）。
  - `@x = x`は`rigor check`と`rigor sig-gen`の双方で`sig/`またはインラインの`# @rbs` / `#:`アノテーションからパラメータの宣言型を取ります（[#2199](https://github.com/rigortype/rigor/pull/2199)）。
- **[rigor check]** `backtrace`メソッドの出現・消失後の`--incremental`再チェックが、`rescue`を持つすべてのファイルを再チェックしていた代わりに、`rescue`節が`$@`を読み取るファイルのみを再チェックするようになりました（[#2272](https://github.com/rigortype/rigor/pull/2272)）。
- **[cli]** `--config`が使用可能なファイル（不存在、ディレクトリ、読み取り不可、または空）を指定しない場合の終了コードが変更されました: 以前はデフォルト設定で実行されていましたが、すべてのコマンドが終了コード64で終了し、MCPツールは`isError: true`を返すようになりました（[#2204](https://github.com/rigortype/rigor/pull/2204)）。

### 修正

- **[plugins]** Railsが1インスタンスあたり1アクションを実行するため、Railsコントローラまたはメーラーの異なる2つのアクション内の書き込みに対して`def.ivar-write-mismatch`が発火しなくなりました（[#575](https://github.com/rigortype/rigor/issues/575)、[#2307](https://github.com/rigortype/rigor/pull/2307)）。
  - private/protectedヘルパー、`initialize`、同一アクション内の別書き込み、または同一ファイル内のマクロが指定するコールバックターゲットや`helper_method`に対する乖離は引き続き報告されます。
  - 別ファイルやconcern内のマクロのみが指定するpublicメソッドやlambdaコールバック経由で到達するメソッドはアクションとして数えられ、別のアクションを呼び出すアクションは報告されません。
  - rigor-actionmailerも同様にメーラーを読み取り、最終的にprotectedまたはprivateになったメーラーメソッドはアクションではなくなるため、missing-viewチェックを受けず、それへの呼び出しはRailsが例外を送出するとおりerror重大度の`unknown-action`になります（[#2318](https://github.com/rigortype/rigor/pull/2318)）。
- **[engine]** `def self.define(&blk) = module_eval(&blk)`を伴う`Ext.define { refine(String) { … } }`のように、プロジェクトメソッドが別の`self`の下で実行しうるトップレベルブロック内の裸の呼び出しを`call.unresolved-toplevel`が報告しなくなりました（[#2183](https://github.com/rigortype/rigor/pull/2183)）。
  - 呼び出し先はブロックやメソッド本体内の`define_singleton_method`、`define_method`、`alias_method`、`def`を通じて定義されるか、プロジェクトの`method_missing`を通じて応答しうるものであり、`define_method`呼び出しのブロックはそのままメソッド本体として読み取られます（[#2263](https://github.com/rigortype/rigor/pull/2263)）。
  - ブロックはローカル変数（`blk = proc { … }; Ext.define(&blk)`）、Methodオブジェクト、または`instance_exec`ファミリー経由で到達でき、`Kernel.eval`、`send(:binding)`、または文字列`instance_eval`経由でブロックに到達する呼び出し先はそれを再束縛しうるものとして数えられます（[#2265](https://github.com/rigortype/rigor/pull/2265)）。
  - `yield`のみを行うメソッドやプロジェクトファイルが定義しないメソッドに渡されたブロック、およびその場で呼び出されたproc（`proc { … }.call`）は引き続き報告されます。
- **[engine]**ループ、ブロック、または呼び出されたメソッドが要素をインプレースでミューテートするコレクションがその後リテラルシェイプを保持しなくなり、`a = [[1]]; a.each { |x| x << 2 }; a[0].size == 2`で`flow.always-truthy-condition`のような偽陽性を引いていた問題が解消されました。
  - ループやブロック内で、ブロックパラメータや`for`インデックス上、それらを起点とするインデックスチェーン上、またはシンボルproc（`a.each(&:strip!)`）として呼び出されたミューテータはすべての深さでシェイプを解除し、読み取りのみの本体はそれを保持します（[#2285](https://github.com/rigortype/rigor/pull/2285)）。
  - クラスの複数メソッド、再帰、キーワード引数、イテレータブロックを通じてそれをミューテートするメソッドに受け渡すメソッドへ渡されたコレクションも同様に読み取られます（[#2295](https://github.com/rigortype/rigor/pull/2295)）。
  - 要素のエイリアス（`y = x`）、呼び出しに渡された要素、および解析が追跡する最初の32パラメータを超える受け渡しはリテラルシェイプを保持します。
- **[engine]**別のループ内の三項演算子分岐や`unless`修飾子にネストされたループが条件式の各型付けごとに再評価されなくなり、8階層で数分かかっていた問題が解消されました（[#2285](https://github.com/rigortype/rigor/pull/2285)）。
- **[engine]**配列要素、ハッシュ値、呼び出し引数、または式展開として書かれた`&&`、`||`、`if`、三項演算子、`while`、`case`が文形式と同様にチェックされるようになり、`[column && (column + 1)]`が`call.possible-nil-receiver`を報告しなくなりました（[#2202](https://github.com/rigortype/rigor/pull/2202)）。
  - 構造内の書き込みや呼び出しも追跡されるため、`[c && (c = c.size; c.even?)]`は報告しなくなり、`[c && (c = nil; c + 1)]`は引き続き報告します。
  - `case (x = v) when String then x.upcase end`は各節で`x`をナローイングし、メソッドを呼び出す`when`テストはグローバル対象を以前の値のままで読み取らなくなりました（[#2260](https://github.com/rigortype/rigor/pull/2260)）。
  - `Array`または`Hash`のサブクラス内で呼び出された`select { … }`が`Kernel#select`の`Array[String]`として型付けされなくなりました。
- **[engine]** `x &&= v`が`x && (x = v)`と同様に`v`の内部で`x`を真として読み取るようになり、nilになりうる値に対する`c &&= c + 1`がpossible nil receiverを報告しなくなりました（[#2253](https://github.com/rigortype/rigor/pull/2253)）。
- **[engine]**自身のブロックをそのまま渡すメソッド（`g(x, &)`や`g(x, &blk)`）が呼び出し先の`yield`に呼び出し元のブロック型を与えるようになり、そのようなヘルパーが`untyped`にならなくなりました（[#2301](https://github.com/rigortype/rigor/pull/2301)）。
  - 転送はRBS宣言の呼び出し先にも届くため、`{ "a" }`付きで呼び出された`def m(arr, &) = arr.map(&)`は`Array["a"]`になります。
  - ブロックをそのまま渡すプロジェクトメソッドに渡されたブロックは、複数回実行されうるものとして扱われます。
- **[engine]** `parameter_inference:`の下で、推論されたパラメータを保持する配列・ハッシュリテラルに対する呼び出しや、同一メソッドがそれから書き込んだインスタンス変数に対する呼び出しが、パラメータの呼び出しサイト型に対して報告しなくなりました（[#2279](https://github.com/rigortype/rigor/pull/2279)）。
  - `[name].first.upcase`、`{a: name}[:a].upcase`、`@x = name; @x.upcase`は`name.upcase`と同様に辞退するようになり、シグネチャが宣言するパラメータは引き続き報告されます。
- **[engine]** `for`ループの値が反復したコレクションになり、`break value`で終了した`while` / `until`ループがその値を返すようになり、`r = for i in [1, 2]; end; r.size`がundefined methodを報告しなくなりました（[#2242](https://github.com/rigortype/rigor/pull/2242)）。
  - `each`が自身を返すことがわかっていないコレクションに対する`for`は値をuntypedとして型付けし、リテラル`while true`ループは`break`値のみを返します。
- **[engine]**ループの後の反復でのみ到達する`return`、または複数回yieldするプロジェクトメソッドに渡されたブロックの後の実行でのみ到達する`return`がメソッドの推論された戻り値型に合流するようになり、呼び出し元でのそれに対するテストがalways-truthy conditionにならなくなりました（[#2250](https://github.com/rigortype/rigor/pull/2250)）。
- **[engine]**同名の`alias x y`または`alias_method :x, :y`の後に書かれた`def`が`x`を型付けするようになり、`call.undefined-method`がエイリアス先からそれを読み取らなくなりました（[#2225](https://github.com/rigortype/rigor/pull/2225)）。
  - エイリアスはエイリアス時点で古い名前が保持していたものをコピーするため、`alias old_x x; def x = 1`は引き続き最初の`def`から`old_x`を型付けします。
  - エイリアスの後の`define_method(:x)`や`attr_*`リーダーは代わりに呼び出しをuntypedにします。
- **[engine]** private `def x`の後に書かれた`define_method(:x)`やエイリアスによって、`def.override-visibility-reduced`が置き換えられた`def`を報告したり、`def.method-visibility-mismatch`が別ファイルからの`x`への呼び出しを報告したりすることがなくなりました（[#2237](https://github.com/rigortype/rigor/pull/2237)）。
- **[engine]**自身を`extend`するモジュールの再オープン内の`self.module_function :name`および`send(:module_function, :name)`が特異呼び出しをpublicにするようになり、`def.method-visibility-mismatch`がprivateとして報告しなくなりました（[#2245](https://github.com/rigortype/rigor/pull/2245)）。
  - `send(:module_function, *names)`のようにRigorが名前を読み取れない表記では、モジュールのすべての名前に対してルールが辞退します。
- **[engine]**コアクラスにミックスインされたプロジェクトモジュールによって、RigorがRBSを持たないgem DSLから得るメソッドを`call.undefined-method`が報告することがなくなりました（[#2269](https://github.com/rigortype/rigor/pull/2269)）。
  - そのようなDSLを`extend`するモジュールやそのマクロの1つにメソッド名（`dsl_method :name`）を渡すモジュールは、それを定義しうるものとして数えられます。
- **[engine]** rbs-inlineアノテーションのみが宣言するクラスに対して、クラスの別ファイルでの`alias_method`または`def`を通じてプロジェクトが定義するメソッドが、`pre_eval:`の助言付きの`call.undefined-method`を報告しなくなりました（[#2172](https://github.com/rigortype/rigor/pull/2172)）。
  - そのようなクラスは`sig/`宣言クラスと同様にプロジェクト自身のものとなるため、ファイル横断の`def`は`call.wrong-arity`でチェックされ、サブクラスオーバーライドは本体から型付けされ、下流で新しい診断が表面化する可能性があります。
- **[engine]**プロジェクト自身のRBSのみで再オープンされたクラスの名前がRubyの同梱するライブラリに属しプロジェクトがそれをrequireしている場合（例: matrixシグネチャなしで`require "matrix"`の横にある`class Matrix`）、そのライブラリ自身のメソッドに対して`call.undefined-method`を報告しなくなりました（[#2264](https://github.com/rigortype/rigor/pull/2264)）。
- **[engine]** `/re/ === x`と`case x when /re/`が、`Dynamic[top]`や`bot`になっていた箇所で、クラスが`to_str`を定義する対象をマッチアーム上で保持するようになりました（[#2256](https://github.com/rigortype/rigor/pull/2256)）。
- **[engine]** `io = STDOUT; case io when IO then 1 else 2 end`のように`StringIO`または`Tempfile`が代わりになりうる対象に対する`when IO`または`when File`の後の`else`を`flow.unreachable-clause`が報告しなくなりました（[#2274](https://github.com/rigortype/rigor/pull/2274)）。
- **[engine]** `0.0`と`-0.0`がユニオンの別個のメンバーになり、`1.0 / (flag ? 0.0 : -0.0)`は`-Infinity | Infinity`となってそれに対する符号テストが`flow.always-truthy-condition`を報告しなくなりました（[#2252](https://github.com/rigortype/rigor/pull/2252)）。
- **[engine]**非定数メンバーに対する`Set[x, y]`と`Set.new(array)`が、`Set[Dynamic[top]]`や裸の`Set`ではなく`Set[String | Dynamic[top]]`のように広げられた要素クラスを保持するようになりました（[#2278](https://github.com/rigortype/rigor/issues/2278)、[#2290](https://github.com/rigortype/rigor/pull/2290)）。
  - `.freeze`と`.dup`は要素型を保持し、`Set.new(enum) { ... }`は引数自身の要素へ畳み込まれなくなりました。
  - プログラムがミューテートしてもSetの要素を広げるものがないため要素は`Dynamic[top]`メンバーを保持し、`rigor sig-gen`は引き続き`Set[untyped]`を書き出します。
- **[engine]**文字列を生成するすべての定数畳み込みが4096バイトで上限設定されるようになり、`"%02000000000d" % 1`のような大きなフォーマット幅やパディング幅が解析器をストールさせなくなりました（[#2247](https://github.com/rigortype/rigor/pull/2247)）。
  - `gsub`、`(2**13000).to_s(2)`、`tr`、`dump`が巨大な定数に畳み込まれなくなり、1つの過大メンバーを持つユニオンレシーバーが他のメンバーのみに畳み込まれなくなりました。
- **[plugins/rigor-devise]** rigor-deviseのようなトレイトレジストリプラグインが合成メソッドを寄与するようになり、プロジェクトのRBSがモジュールを宣言しているとき`user.valid_password?`がストラテジーモジュールの`bool`に解決されるようになりました（[#476](https://github.com/rigortype/rigor/issues/476)、[#2286](https://github.com/rigortype/rigor/pull/2286)）。
  - モデルまたはそれがinclude/prependするプロジェクトモジュールが定義するメソッドはその定義から応答され、モジュールのprivateメソッドは寄与されません。
  - `devise` gemはRBSを同梱しておらずRigorも`Devise::Models::*`を同梱していないため、`signature_paths:`または`rbs collection`を通じて供給してください。
  - `devise`を記述するプロジェクトはスキャンのためにプロジェクト全体のパース（mastodonで約0.45秒）を要し、`--incremental`は編集で`devise`呼び出しが追加または削除されるとプロジェクト全体を再解析します。
- **[plugins/rigor-rspec]** rigor-rspecが`expect(x).to match(/regex/)`の対象を`String`にナローイングしなくなり、`expect(x).not_to match(/regex/)`がString対象を`bot`として読み取らなくなりました（[#2258](https://github.com/rigortype/rigor/pull/2258)）。
- **[plugins]** rigor-dry-types、rigor-activejob、rigor-sidekiq、rigor-typelizerが、名前に`[`、`]`、`{`、`}`、`*`、`?`を含む設定パスを別のファイルにマッチするパターンとしてではなくそのファイルとして監視するようになりました（[#2220](https://github.com/rigortype/rigor/pull/2220)）。
- **[rigor check]**別ファイルが変更されるより多くのケースで、`rigor check --incremental`が前回の実行結果を返す代わりにフル実行と一致するようになりました。
  - プロジェクトファイルがその名前のメソッド定義を開始または停止したとき、`call.deprecated-ruby2-keywords`呼び出しが再チェックされます（[#2156](https://github.com/rigortype/rigor/pull/2156)）。
  - 別ファイルが再オープンや`class_eval`ブロック内の`private :foo`などそれが読み取った可視性呼び出しを追加または削除したとき、`def.override-visibility-reduced`、`def.override-return-widened`、特異`def.method-visibility-mismatch`判定が再チェックされます（[#2159](https://github.com/rigortype/rigor/pull/2159)）。
  - 別ファイルが呼び出しのチェーン上または外のクラスのそれに関係する`refine`を追加または削除したとき、インスタンス変数ナローイングが自己呼び出し証明に依拠する呼び出しが再チェックされます（[#2162](https://github.com/rigortype/rigor/pull/2162)、[#2194](https://github.com/rigortype/rigor/pull/2194)）。
  - 別ファイルが`private :name`を`module_function :name`へ、またはその逆に切り替えたとき、自身を`extend`するモジュール上の特異呼び出しが再チェックされます（[#2200](https://github.com/rigortype/rigor/pull/2200)）。
  - 別ファイルが`write`メソッド、`write`を追加するrefinement、変数のエイリアス、トップレベルミックスインなどそれを免除していたものの定義を停止したとき、`global.write-type-mismatch`または`global.readonly-write`書き込みが再び報告されます（[#2205](https://github.com/rigortype/rigor/pull/2205)）。
  - 変更なしの再実行が、`--cache-stats`または`--workers 2`の下で脱落していた壊れたロケールファイルに対するrigor-rails-i18nの`load-error`のような実行スコープのプラグイン行を、コールド実行と同様に報告するようになりました（[#2268](https://github.com/rigortype/rigor/pull/2268)）。
- **[rigor check]** `rigor check --tmp-file T --instead-of F F`が、継承メソッドに対する`call.undefined-method`のようなエラーを報告する代わりに、`rigor check F`と同様に他のプロジェクトファイルが宣言するクラスやメソッドを見るようになりました（[#2188](https://github.com/rigortype/rigor/pull/2188)）。
  - 相対パスやシンボリックリンク経由のパスなど、引数が`--instead-of`と異なるパス表記を持つ新しいバッファファイルも受け入れるようになりました（[#2227](https://github.com/rigortype/rigor/pull/2227)）。
- **[rigor check]**設定された`paths:`外のファイルを単独でチェックするときに`require_relative`で読み込むファイルも読み取るようになり、兄弟ファイルで宣言されたネスト定数が同名の外側定数に解決されなくなりました（[#2236](https://github.com/rigortype/rigor/pull/2236)）。
- **[rigor lsp]**言語サーバーのバッファごと診断が他のプロジェクトファイルが宣言するクラスやメソッドを見るようになり、`SyntaxError`のプロジェクトサブクラスに対する`call.wrong-arity`のようなエディタ限定のエラーを報告しなくなりました（[#2164](https://github.com/rigortype/rigor/pull/2164)）。
  - `rigor check`がすでに報告していたファイル横断の診断も表示するようになりました。
  - `pre_eval:`設定時はプロジェクトのリテラル定数も認識し、別ファイルも代入する`pre_eval:`定数を`rigor check`と同様に取り下げます（[#2180](https://github.com/rigortype/rigor/pull/2180)）。
  - ファイルを保存するとそれを読み取る他の開かれた未保存バッファの診断が更新され、監視ファイルまたは設定の変更は開かれているすべてのバッファを更新します（[#2175](https://github.com/rigortype/rigor/pull/2175)）。
- **[rigor type-of]** `rigor type-of`が他のプロジェクトファイルが宣言するクラスや定数を`Dynamic[top]`ではなく`rigor check`と同様に型付けするようになりました（[#512](https://github.com/rigortype/rigor/issues/512)、[#2281](https://github.com/rigortype/rigor/pull/2281)）。
  - 宣言は裸の`rigor check --incremental`が残したスナップショットから取得され、再利用可能なスナップショットがない場合、プローブは従来どおりその1ファイル単独で型付けします。
- **[rigor sig-gen]** `rigor sig-gen`が、`Array[E]`または`Hash[K, V]`アームの横にある空コレクションの早期returnやフォールバックからの余分な`[]`または`{}`アームを残さなくなり、`Array[String] | []`が`Array[String]`として提案されるようになりました。
  - `return [] if table.empty?`（[#2298](https://github.com/rigortype/rigor/pull/2298)）および`return {} if ...`や`table[key] || {}`（[#2311](https://github.com/rigortype/rigor/pull/2311)）をカバーします。
  - 単独の`[]`や`{}`、別クラスの横にあるもの、オープンまたは非空ハッシュシェイプは従来どおり提案されます。
- **[rigor sig-gen]** `rigor sig-gen`がミスしうる検索が返す`nil`を保持するようになり、`def sup(h, k) = h[k]`に対してnilフリーの`-> String`ではなく`-> (String | nil)`を提案するようになりました（[#2249](https://github.com/rigortype/rigor/pull/2249)）。
  - 直接またはローカル変数、分岐、`&.`、`&&`、`||=`を通じて読み取られた`Hash#[]`、`Array#[]`、`#first`、`#last`、およびインスタンス変数がそれを代入された属性をカバーします。
  - `fetch`、`h[k] || default`、値をテストするガードはnilフリーのままになり、`rigor check`は従来どおり検索を読み取ります。
- **[rigor sig-gen]** `by_key = (@cache[key] ||= {}); by_key[tag] ||= new(...)`のようにネストされた`||=`テーブルを通じてメモ化するファクトリーを、`sig.skipped.untyped-return`としてスキップする代わりに型付けするようになりました（[#1155](https://github.com/rigortype/rigor/issues/1155)、[#2288](https://github.com/rigortype/rigor/pull/2288)）。
  - メモ化する`x[k] ||= v`に束縛されたローカル変数は、`new(...)`右辺値のクラス、または`{}` / `[]`右辺値に対する`Hash[untyped, untyped]` / `Array[untyped]`を取り、他の右辺値は`untyped | v`を保持します。
- **[rigor sig-gen]**クラス内で2回定義されたメソッドに対して、RBSが拒否する重複`def`ではなくRubyが保持する定義1エントリーのみを書き出すようになりました（[#2239](https://github.com/rigortype/rigor/pull/2239)）。
  - `def x`と`attr_reader :x`は後のものを保持し、`def`によって再定義された`Data.define`や`Struct.new`メンバーは`def`として1回だけ書き出されます。
  - 条件付きやブロック内など再定義が実行されない可能性がある場合、そのメソッドに対しては何も書き出されません。
- **[rigor sig-gen]** `rigor sig-gen --overwrite`が、インターフェース、`self`、`instance`、インターセクション（intersection）、`untyped`のエイリアスなど、`untyped`のように変換されるだけの宣言済み戻り値を本体の型で置き換えなくなりました（[#2234](https://github.com/rigortype/rigor/pull/2234)）。
- **[rigor sig-gen]** `rbs validate`が拒否する裸の名前の代わりに、`Set`戻り値を`Set[untyped]`、無名`Struct`戻り値を`Struct[untyped]`、レコード値内の裸のジェネリックを`untyped`引数付きで書き出すようになりました（[#2219](https://github.com/rigortype/rigor/pull/2219)）。
- **[rigor sig-gen]**クォートが必要なSymbolレコードキーをStringキー`"data-x" =>`ではなく`:"data-x" =>`として書き出すようになり、`rigor check`が書き出し元のメソッドで`def.return-type-mismatch`を報告しなくなりました（[#2228](https://github.com/rigortype/rigor/pull/2228)）。
- **[rigor sig-gen]** `sig/`で宣言された`-> untyped`に対して、`rigor sig-gen`がトップレベルのものと同様にタプル、レコード、または型引数内にネストされたリテラルも広げるようになり、同じシェイプの別の値を返すサブクラスオーバーライドが`def.override-return-widened`を報告しなくなりました（[#2173](https://github.com/rigortype/rigor/pull/2173)）。
- **[rigor sig-gen]**サブディレクトリから、またはMCPツール`rigor_sig_gen`を通じて実行されたとき、すべてのパラメータを`untyped`のままにする代わりに、`rigor sig-gen --params=observed`がプロジェクトのテストを観察するようになりました（[#2240](https://github.com/rigortype/rigor/pull/2240)）。
  - `spec/`と`test/`は設定ファイルのディレクトリ、次に作業ディレクトリで自動検出され、コマンドライン上でのみ指定されたクラスも観察された呼び出しサイトに認識されます。
- **[rigor sig-gen]** `lib/`がないときのデフォルト`paths: [lib]`を含め、渡されたパスが1つも読み取り不可のとき`rigor sig-gen`が`rigor check`と同様に終了コード1で終了するようになりました（[#2204](https://github.com/rigortype/rigor/pull/2204)）。
- **[config]** `undefined-method`のように`severity_overrides:`キーとして使われたレガシーエイリアスが、正規IDを示して効果がない旨の警告を出すようになりました（[#2223](https://github.com/rigortype/rigor/pull/2223)）。

## [0.4.5] - 2026-10-19

v0.4.5は0.4系の安定化を継続し、主な柱は`rigor check --incremental`をフル実行と足並みを揃えることです。ウォーム実行が、削除された`attr_*` / `alias_method` / `define_method`、クラスにマークのみを付けるファイル、プラグインのファイル読み取り、またはディレクトリとファイルの間で変化したルートに対して古いまま残していた呼び出しを再チェックするようになりました。また、`yield`、ループ、`rescue`節を跨ぐインスタンス変数周りの偽陽性を取り除き、`pre_eval:`パッチがパッチ対象クラスの子孫に到達するようにしました。`severity_overrides:`はプラグインの診断を修飾IDで指定するようになり、巨大な定数畳み込み、構築不能な範囲、globメタ文字を含むプロジェクトパスで解析器がハングまたは中断しなくなりました。

### 追加

- **[rigor check]** `def.method-visibility-mismatch`が、`private_class_method`または`class << self`内の`private`によってprivateにされた特異メソッドへの`K.x`のような呼び出しを報告するようになりました（[#2061](https://github.com/rigortype/rigor/pull/2061)）。
  - プロジェクトの`method_missing`がそのprivate呼び出しに応答しうる場合は静かなままです。
- **[rigor sig-gen]** `rigor sig-gen --params=observed`（`--print`、`--diff`、およびMCP `rigor_sig_gen`ツール）のJSON出力に、観察されたテストルートと存在しない宣言済みテストルートを明記する`observation`キーが追加されました（[#2076](https://github.com/rigortype/rigor/pull/2076)）。
  - stderrを読み取らないコンシューマーも、なぜすべてのパラメータが`untyped`のままだったのかを判別できるようになりました。
- **[plugin contract]** `IoBoundary#list_directory_kinds(path)`がディレクトリのエントリーをその`lstat`種別（file、directory、またはsymlink）とともに列挙し、同じ名前でエントリーの種別が変わるとそのキャッシュ結果が無効化されるようになりました（[#2112](https://github.com/rigortype/rigor/pull/2112)）。

### 変更

- **[config]** `severity_overrides:`がプラグインの診断を裸のルール名ではなく修飾ID（`plugin.<id>.<rule>`またはプラグイン全体の`plugin.<id>`）で指定するようになりました（[#2000](https://github.com/rigortype/rigor/pull/2000)）。
  - `load-error: off`がすべてのプラグイン自身の`load-error`を黙らせなくなり、`rspec: warning`のようなファミリーワイルドカードがプラグインのドット付きルールを再スタンプしなくなりました。
  - プラグインローダーの行はまず`plugin_loader.load-error`に、次に裸の`load-error`に応答します。
  - `rigor check`はどの行にも到達しないオーバーライドキー（裸のプラグインルール、`rspec`や`all`などのプラグインファミリーキー、`plugins:`が設定していないプラグインの`plugin.<id>`キー）について警告します。`rigor doctor`は以前は終了コード0でしたが、そのような警告を`[FAIL]`として報告し終了コード1で終了するようになりました。
- **[plugins/rigor-ffi]** rigor-ffiがキャッシュ済みカタログを検証するためにツリー内の`vendor/`を走査しなくなり、大きな`vendor/bundle`を持つプロジェクトに対するウォーム実行が高速に保たれ、そこでの`bundle install`がキャッシュを無効化しなくなりました（[#2112](https://github.com/rigortype/rigor/pull/2112)）。
- **[rigor lens]** `rigor lens`が未注釈の定数に対してrbs-inlineプラグインが与える型（`[]`に対する`Array[untyped]`など）を`unavailable`ではなく報告するようになりました（[#1998](https://github.com/rigortype/rigor/pull/1998)）。
- **[rigor check]** `rigor check`がインスタンス変数証明ごとではなく実行ごとに1回だけプロジェクトのサブクラスマップを構築するようになり、Rigor自身のコードベース規模で割り当てを約2.5%削減しました（[#2146](https://github.com/rigortype/rigor/pull/2146)）。

### 修正

- **[rigor check]**プロジェクトの`attr_*`、`alias_method`、または`define_method`が応答していた呼び出しについて、その宣言が削除されたときに`rigor check --incremental`がその呼び出しを再チェックするようになりました（[#2121](https://github.com/rigortype/rigor/issues/2121)、[#2132](https://github.com/rigortype/rigor/pull/2132)）。
- **[rigor check]**メソッド本体内の`extend`、オブジェクト上の`singleton_class.prepend`、`refine`ブロック、または名前空間候補上の動的・削除済み名前マークなど、クラスマークのみをファイルが追加または削除したときに`rigor check --incremental`が影響を受ける呼び出しを再チェックするようになりました（[#1833](https://github.com/rigortype/rigor/issues/1833)、[#2089](https://github.com/rigortype/rigor/pull/2089)）。
  - `module N; class Sub < Foo; end; end`の横にある`module N; Foo.send(:define_method, :zz) { }; end`のようなマークのみのファイルが、スーパークラスまたはミックスインされたモジュールを通じて黙らせる`call.wrong-arity`呼び出しを再チェックするようになりました（[#2136](https://github.com/rigortype/rigor/pull/2136)）。
- **[rigor check]** `include(*MODS)`、ブロックやループ内の`include`、`send(:include, M)`など、RBSのみが宣言したモジュールにRigorが配置できない`include`をファイルが追加または編集したときに、`rigor check --incremental`が影響を受ける呼び出しを再チェックするようになりました（[#2096](https://github.com/rigortype/rigor/pull/2096)）。
- **[rigor check]**別ファイルがクラス本体の外に書かれた`def Const.x`をリネーム、追加、または削除したときに、`rigor check --incremental`が呼び出し元を再チェックするようになりました（[#2043](https://github.com/rigortype/rigor/pull/2043)）。
- **[rigor check]**解析がプラグイン経由で別ファイルを読み取った（`IoBoundary`の読み取り、プローブ、ディレクトリリスト、glob）ファイルについて、そのファイルが編集・削除・作成されたときに`rigor check --incremental`が再チェックするようになりました（[#2072](https://github.com/rigortype/rigor/pull/2072)）。
- **[rigor check]**解析ルート、`pre_eval:`エントリー、または`sig/`のようなシグネチャルートがディレクトリとファイルの間で変化したときに、`rigor check --incremental`が再応答するようになりました（[#1977](https://github.com/rigortype/rigor/issues/1977)、[#2024](https://github.com/rigortype/rigor/pull/2024)）。
  - 以前は前回の実行のパスエラー、診断、`--fail-on`終了コードを返していました。
- **[rigor check]**設定済みパス内のファイルまたはディレクトリに対する`rigor check --incremental`が、設定済みパスの別ファイルに依存する指摘事項を含め、同じ引数に対するフル実行と同じ結果を報告するようになりました（[#2084](https://github.com/rigortype/rigor/pull/2084)）。
  - 別ファイルが編集・追加・削除されるとそれらの指摘事項を再チェックし、`--verify-incremental`がそのような引数で失敗しなくなりました。
  - キャッシュ済み`rigor check <file>`も、設定済みパスの下に新しいファイルが現れると再チェックします。
- **[rigor check]** `rbs.coverage.definition-build-failed`行が名指しするrbs-inlineソースを編集または削除した後のウォーム`--incremental`実行が、コールド実行と同じ失敗クラスを列挙するようになりました（[#2058](https://github.com/rigortype/rigor/pull/2058)）。
- **[rigor check]** `rigor coverage`、保護スキャン、`parameter_inference:`が`rigor check`の見ているファイル横断テーブルを見るようになり、別ファイルが書き込む定数がそこで`Dynamic`にならなくなりました（[#2103](https://github.com/rigortype/rigor/pull/2103)）。
  - 呼び出しサイトがそのような定数を渡すパラメータが推論されるようになりました。
- **[rigor check]** `2 ** 100_000_000`、`(1..Float::INFINITY).to_a`、`("a".."zzzzz").to_a`など、値が巨大または無限である定数畳み込みで`rigor check`がハングしなくなりました（[#2122](https://github.com/rigortype/rigor/pull/2122)）。
  - 13,606ビットを超える数値はそのクラス（`Integer`、`Rational`、または`Complex`）で型付けされ、1024個を超える要素を走査するRangeメソッドはそのメソッドの宣言された戻り値型へ広げられます。
- **[rigor check]** `1.."a"`のようにRubyが構築できない終点を持つ範囲リテラルが内部解析エラーでファイルを中断しなくなり、`Range[Integer | String]`として型付けされるようになりました（[#2114](https://github.com/rigortype/rigor/pull/2114)）。
- **[rigor check]** `ds [x]`や`ds{a}`のようにパスにglobメタ文字を含むプロジェクトが他のプロジェクトと同様に解析されるようになりました（[#2049](https://github.com/rigortype/rigor/pull/2049)）。
  - 以前は`rigor check`がそこでファイルを見つけられなかったり、パスがパターンとしてマッチした兄弟ディレクトリを読み取ったりしていました。
  - rigor-ffiが`vendor/`ディレクトリ配下に置かれたプロジェクトに対してもカタログを構築するようになりました。
- **[inference]** `self.attr_accessor :x`として、またはリテラル名付きの`send`、`public_send`、`__send__`を通じて書かれた`attr_*`が、レシーバーなし形式と同様にメソッドを定義するようになり、それらなしでクラスを宣言する`sig/`がそれらへの呼び出しで`call.undefined-method`を報告しなくなりました（[#2120](https://github.com/rigortype/rigor/pull/2120)）。
- **[inference]**同一ファイル内の同名の`def`の後に書かれた`attr_reader`、`attr_accessor`、または`define_method`が型付けにおいて`def`を置き換えるようになり、その結果に対する呼び出しが`call.undefined-method`を報告しなくなりました（[#2003](https://github.com/rigortype/rigor/pull/2003)）。
  - 名前をattrリーダーに向ける`alias_method`または`alias`も同様です。
- **[inference]** `def self.x`の後に置き換えられたクラスメソッドが置き換え前の`def`から型付けされなくなり、その結果に対する呼び出しが正しいコードで報告しなくなりました（[#2045](https://github.com/rigortype/rigor/pull/2045)）。
  - `singleton_class.alias_method`、`define_method`、`remove_method`、`attr_*`、`class_eval`、`define_singleton_method`、および`class << self`本体の`attr_*`、`alias_method`、`alias`をカバーします。
  - `singleton_class.attr_writer :x`が`def self.x`上のアリティエラーを隠さなくなりました。
- **[inference]**モジュール関数のインスタンスコピーがRubyの作成するとおりprivateとして記録されるようになり、そのモジュールをincludeしてメソッドの1つをprivateにオーバーライドするクラスが`def.override-visibility-reduced`を報告しなくなりました（[#2055](https://github.com/rigortype/rigor/pull/2055)）。
  - `rigor sig-gen`が`module_function :x`や`module_function def x`に対してpublicの`def x`を書き出さなくなり、`--include-private`指定時のみそのprivateメソッドを出力します。
  - `def self.two(a, b)`と`private def two(a, b)`の横にある`M.two(1)`のようにインスタンスコピーがprivateであるメソッドへの特異側呼び出しが、そこでRubyが`ArgumentError`を送出するとおり`call.wrong-arity`を報告するようになりました。
- **[inference]**リテラル、素の`Integer`や`String`、または1クラスの文字列リテラルのユニオンなどのコアクラスレシーバーに対して、プログラムが別の方法でそのメソッドを与えている場合に`call.undefined-method`が報告されなくなりました（[#2086](https://github.com/rigortype/rigor/pull/2086)）。
  - カバーされる方法は、クラスまたは祖先上の`method_missing`、レシーバー形式の`Integer.include(Ext)`または祖先のミックスイン、レシーバーローカル上の特異メソッド（`s.extend(M)`、`define_singleton_method`、`class << s`）、およびクラスを返すシグネチャ経由で到達したプロジェクトサブクラスです。
- **[inference]** `extend M; extend Enumerable`が`C.to_a`を`Enumerable#to_a`にするように、クラスがプロジェクトモジュールの後にextendしたRBS既知モジュールがそのメソッドを先に定義しているとき、クラスメソッド呼び出しが`call.undefined-method`を報告しなくなりました（[#2073](https://github.com/rigortype/rigor/pull/2073)）。
  - Rubyが先に到達するモジュールがその名前を定義しているとき、`Rigor::Plugin::Base`のようなRBS完全祖先のサブクラス上の呼び出しはその祖先から型付けされなくなりました。
- **[inference]** `yield`、`super`、またはローカルprocの呼び出し（`blk.call`、`blk.()`）を越えてインスタンス変数が呼び出し前の値を保持しなくなり、後続のそれに対する条件が`flow.always-truthy-condition`を報告しなくなりました（[#2077](https://github.com/rigortype/rigor/pull/2077)）。
  - これは呼び出しがどこに現れても（文、条件、別呼び出しのレシーバーまたは引数、ブロック）、また本体が`self`上のメソッドを呼び出す別レシーバー上のブロックを越えても成り立ちます。
  - インスタンスメソッド内では、クラスオブジェクト上で実行されるブロック（`Other.class_eval { … }`、`self.class.instance_eval { … }`）がインスタンス自身のインスタンス変数を変更しなくなりました。
- **[inference]** `while`または`until`本体が再束縛するインスタンス変数がローカル変数と同様に反復を跨いで広げられるようになり、ループ後のそれに対する条件や書き込み前の読み取りが`flow.always-truthy-condition`や`call.undefined-method`を報告しなくなりました（[#2029](https://github.com/rigortype/rigor/pull/2029)）。
- **[inference]** `self`上の`instance_variable_set`がクラスのインスタンス変数型付けにおける書き込みとして数えられるようになり、別メソッド内のリーダーが変数を先行リテラルとして型付けしなくなりました（[#2017](https://github.com/rigortype/rigor/pull/2017)）。
- **[inference]** rigor-sinatra下の`get "/" do @user = "alice" end`のようにプラグインが宣言するルートブロック内のインスタンス変数書き込みが、クラスのインスタンス変数型付けに算入されるようになりました（[#2099](https://github.com/rigortype/rigor/pull/2099)）。
  - `initialize`または別のルートが`nil`を設定するインスタンス変数に対して兄弟メソッドが`nil`上の呼び出しを報告しなくなりました。
  - rigor-sinatraは`before`と`after`フィルタ、および`error`と`not_found`ハンドラもカバーするようになりました。
  - `def`ライターと同様に、そのようなインスタンス変数のRBS宣言非nilリーダーが`def.return-type-mismatch`を報告できるようになりました。
- **[inference]**インスタンス変数を代入する条件内の呼び出しが、条件の前の部分がそれに対して行ったナローイングを終了するようになり、`@x.upcase if @x.nil? && reset!`が`call.undefined-method`を報告しなくなりました（[#2036](https://github.com/rigortype/rigor/pull/2036)）。
  - `case` / `when`テスト全体でも同様であり、コードを実行する`when`テストはその後続の節の前に評価されるようになりました。
- **[inference]**プロジェクト内の別クラスがコアクラスの`Data.define`、`Struct.new`、または`Class.new`上に構築され`to_s`や`==`のようなメソッドを定義している場合でも、書き込まないことが証明された呼び出しを越えてインスタンス変数のクラスガードのナローイングが再び生き残るようになりました（[#2051](https://github.com/rigortype/rigor/pull/2051)）。
- **[inference]** rescue節の値、それがフォールスルーするスコープ、およびそこからの`return`が`begin`本体の書き込みを見るようになり、`got = begin; conn = make; work; rescue; conn; end; got.size`が`undefined method 'size' for nil`を報告しなくなりました（[#2062](https://github.com/rigortype/rigor/pull/2062)）。
- **[inference]**オペランド位置の`begin … rescue`およびrescue修飾子のフォールバックが本体の書き込みを見るようになり、`take(begin; conn = make; work; rescue; conn.size; end)`が`undefined method 'size' for nil`を報告しなくなりました（[#2111](https://github.com/rigortype/rigor/pull/2111)）。
  - オペランド位置とは、`return`、`next`、`break`、`yield`値以外の呼び出し引数、ハッシュ値、配列要素、式展開、メソッドチェーンレシーバーです。
- **[inference]**値位置の`if`、`elsif`、`unless`、または三項演算子が、条件の書き込むローカル変数を書き込み前の型として読み取らなくなり、`[if (x ||= "d").empty? then 0 else x.upcase end]`が`call.possible-nil-receiver`を報告しなくなりました（[#2054](https://github.com/rigortype/rigor/pull/2054)）。
- **[inference]** `each`、`times`、`loop`など呼び出しが複数回実行しうるブロック内の`return`が、後の実行でのみ到達する場合でも外側のメソッドの推論された戻り値型に合流するようになりました（[#2126](https://github.com/rigortype/rigor/pull/2126)）。
  - `seen = 0; items.each { return false if (seen += 1) > 3 }; true`の結果に対する呼び出し元の条件が`flow.always-truthy-condition`によって報告されなくなりました。
- **[inference]** `s.match?(/\A\d+\z/)`、`/re/ === s`、`case s when /re/`がSymbolまたは未型付けの`s`をStringへナローイングしなくなり、マッチ後にそれに対して呼び出されたSymbolメソッドが報告されなくなりました（[#1999](https://github.com/rigortype/rigor/pull/1999)）。
  - `case s when /re/`の`else`アームは対象の型の中に`String`を保持します。
- **[inference]** `io = STDOUT`上の`when IO`の後の`when StringIO`で起きたように、先行する節が対象に対してRigorが読み取った型のみをカバーしていたときに`flow.unreachable-clause`が`when`または`in`節をカバー済みとして報告しなくなりました（[#2068](https://github.com/rigortype/rigor/pull/2068)）。
  - `when IO`の後の`when File`のように、クラスが先行節のクラスの下位にある節は引き続き報告されます。
- **[inference]**引数なしのRangeリテラルの`first`と`last`がRubyどおりその終点に畳み込まれるようになり、`(5..1).first`は`nil`と`9`ではなく`5`、`(1...10).last`は`10`になりました（[#2129](https://github.com/rigortype/rigor/pull/2129)）。
- **[inference]**祖先クラスまたはモジュール（`class Object`、`class Numeric`、`module Enumerable`、`module Kernel`）上の`pre_eval:`パッチがその子孫のレシーバーに到達するようになり、`rand(3).zz`、`[1].sum_by`、`Integer.zz`が`call.undefined-method`を報告しなくなりました（[#2098](https://github.com/rigortype/rigor/pull/2098)）。
  - `rand(3).zz`のようにそのクラスによって型付けされたレシーバーがパッチから型付けされるようになりました。
- **[inference]** `paths:`外の`pre_eval:`ファイルが定義してクラスにincludeまたはprependするモジュール（`Numeric.include(M)`、`class Numeric; include M; end`）がそのクラスのレシーバーに応答するようになり、`1.m`が`call.undefined-method`を報告しなくなりました（[#2107](https://github.com/rigortype/rigor/pull/2107)）。
  - 明示的なレシーバー付きで呼び出された`private`または`protected`の`pre_eval:`パッチは、Rubyが`NoMethodError`を送出するとおり報告されるようになりました。
- **[inference]** `Numeric.include(M) unless Numeric.include?(M)`のように、`pre_eval:`ファイルが`include?`または`<`ガードの下でincludeまたはprependするモジュールが、Rubyどおりそのメソッドに応答するようになりました（[#2109](https://github.com/rigortype/rigor/issues/2109)、[#2130](https://github.com/rigortype/rigor/pull/2130)）。
- **[rigor sig-gen]** `sig/`で宣言された`-> untyped`に対して、`rigor sig-gen`が`true`または`false`の戻り値を`bool`として書き出し、`nil`のみの戻り値に対しては`untyped`を保持するようになり、サブクラスオーバーライドが`def.override-return-widened`を報告しなくなりました（[#2069](https://github.com/rigortype/rigor/pull/2069)）。
  - Rangeリテラルは`rbs validate`が拒否する裸の`Range`ではなく`Range[Integer]`（または`Range[untyped]`）として書き出されます。
- **[rigor sig-gen]** `--params=observed`の下で、`attr_accessor`、`attr_writer`、またはクラスの別メソッドが書き込むフィールドがコンストラクタの呼び出しサイトが渡したリテラルとして型付けされなくなりました（[#2093](https://github.com/rigortype/rigor/pull/2093)）。
  - `Box.new(0)`は以前`box.count = 5`を拒否する`def count=: (0) -> 0`を提案していました。手書きのセッターと同様にリーダーとライターはスキップされるようになりました。
- **[rigor sig-gen]** `rigor sig-gen --params=observed`が、テストメソッド内で読み取られるMinitest `setup`インスタンス変数やRSpec `before`ブロックが代入するインスタンス変数など、`Foo | nil`と型付けされたレシーバー上の呼び出しを観察するようになりました（[#2081](https://github.com/rigortype/rigor/pull/2081)）。
- **[rigor sig-gen]** `rigor sig-gen --write`が、横に重複`def`を挿入する代わりに`sig/`内の`alias`をその名前の宣言として扱うようになりました（[#2028](https://github.com/rigortype/rigor/pull/2028)）。
  - 何も出力しないのではなく、スキップした各提案を列挙します。
  - `--format json`の下では、最初のシグネチャパス外のスキップはその候補を`write_skip_reason: "outside_sig_root"`とともに`skipped`に含めます。
- **[rigor sig-gen]** Rubyがモジュール関数モードを終了する箇所である、裸の`module_function`に続く裸の`public`、`private`、または`protected`の後に定義されたメソッドに対して、`rigor sig-gen`が`def self?.x`を書き出さなくなりました（[#2016](https://github.com/rigortype/rigor/pull/2016)）。
  - 裸の`private`に続く`module_function`のモジュール関数に対しては`def self?.x`を書き出すようになりました。
  - 実行されない可能性がある（`if`の下またはブロック内の）そのような呼び出しの後のメソッドは新しい理由`sig.skipped.uncertain-module-function`でスキップされ、stderrのスキップサマリーに計上されます。
- **[rigor lens]** `rigor lens`が宣言されたブロックの型をオブジェクト表現ではなく`(::Integer) -> void`のようなRBSとして表記するようになりました（[#1995](https://github.com/rigortype/rigor/pull/1995)）。
- **[rigor lens]** `rigor lens`が`# @rbs &block:`のみで宣言されたブロックを破棄する代わりに読み取るようになりました（[#2001](https://github.com/rigortype/rigor/pull/2001)）。
  - 部分的にアノテーションされたメソッドの未注釈`&block`は、記述された`(?) -> untyped`ではなく未宣言として読み取られるようになりました。
- **[rigor lens]** `rigor lens`が`initialize_copy`という名前の`Data`または`Struct`フィールド、あるいはRubyが強制的にprivateにする他の名前を、publicではなくprivateまたはunknownとして読み取るようになりました（[#1997](https://github.com/rigortype/rigor/pull/1997)）。
- **[rigor unused]**名前を特定できるレシーバー上の`include`、`prepend`、または`extend`を通じて`self`上のリテラル`const_get`が到達する定数を、`rigor unused`が未使用として列挙しなくなりました（[#2035](https://github.com/rigortype/rigor/pull/2035)）。
  - イニシャライザ内の`K.include(Mix)`とその`send`表記、`K = Class.new(Base)`、evalブロックが定義するメソッドをカバーします。
  - レシーバーの名前を特定できない箇所では、includeされたモジュール自身のリテラル検索が保持されます。
- **[plugins/rigor-ffi]**プロジェクト内の`*.rb`という名前のfifo上でrigor-ffiがハングしなくなり、`x.rb`という名前のトップレベルディレクトリがそのカタログを空にしなくなりました（[#2118](https://github.com/rigortype/rigor/pull/2118)）。
- **[plugins/rigor-rails-i18n]**壊れた`config/locales/*.yml`ファイルが壊れたままである限り、rigor-rails-i18nが毎回の実行で`plugin.rails-i18n.load-error`を報告するようになりました（[#2019](https://github.com/rigortype/rigor/pull/2019)）。
  - 設定編集後のウォーム実行や`--workers`実行では以前その行が脱落していました。
- **[plugins/rigor-actionpack]** rigor-actionpackが`app/helpers`の下に追加されたヘルパー、またはテンプレートglobが主張しない`view_search_paths:`ルートの下に追加されたテンプレートを認識するようになり、キャッシュ済みまたは`--incremental`実行が古いテンプレート診断を返さなくなりました（[#2102](https://github.com/rigortype/rigor/pull/2102)）。
- **[docs]**ユーザーマニュアルが終了コード70、不足していたCLIフラグ、一般化された`rigor doctor`チェック、および同梱スキルを解説するようになりました（[#2135](https://github.com/rigortype/rigor/pull/2135)）。
  - MCP `rigor_explain`ツールが受け入れるすべてのルールファミリー、および`rigor doctor`のプラグインギャップチェックとバンドルレイアウトチェックがいつ警告または失敗するかも列挙しています（[#2141](https://github.com/rigortype/rigor/pull/2141)）。
  - rigor-rspecマニュアルにローカル変数をナローイングするマッチャーの表が追加されました（[#2032](https://github.com/rigortype/rigor/pull/2032)）。
  - 同梱の`rigor-doctor`および`rigor-type-oracle`スキルが`rigor explain`のルールファミリーおよびそれらの`rigor doctor`チェックと一致するようになりました（[#2144](https://github.com/rigortype/rigor/pull/2144)）。

## [0.4.4] - 2026-10-16

v0.4.4は0.4系の安定化を継続します。修正の大部分はフローナローイングからの偽陽性を取り除きます: `case` / `when`（対象なし、`when nil`、値として使われる`case`）、`=~`ガード、自己呼び出しや`define_method`ブロックを跨ぐインスタンス変数、可視性呼び出しでラップされた`def`。また、実行結果キャッシュとインクリメンタルキャッシュにおけるいくつかの古い応答ギャップを閉じ、`disable:`が修飾IDでプラグインの診断に到達できるようにしました。実験的な`rigor lens`コマンドは定数、エイリアス、モジュール関数、`Data.define` / `Struct.new`クラスをカバーするようになり、MCP経由でも利用可能になりました。

### 追加

- **[rigor check]** `disable:`と`# rigor:disable`が修飾ID `plugin.<id>.<rule>`、またはプラグイン全体の`plugin.<id>`でプラグインの診断に到達できるようになりました（[#1953](https://github.com/rigortype/rigor/issues/1953)、[#1983](https://github.com/rigortype/rigor/pull/1983)）。
  - shoulda-matchersマニュアルがすでに解説していた`# rigor:disable plugin.shoulda-matchers.unknown-column`表記は以前何もしませんでしたが、動作するようになりました。
  - `rigor check`は何にも到達できない`disable:`エントリー（プラグインの裸のルール、`plugins:`にないプラグイン、または`severity_overrides:`のみが制御する実行レベル行）について警告するようになりました。`rigor doctor`はすべての設定警告を失敗として報告するため、これらのエントリーでも失敗するようになりました。
- **[rigor lens]** `rigor lens`が名前空間本体内またはトップレベルに直接書かれた定数を、それぞれのオーナー、可視性、値の型とともにリストするようになりました（[#1935](https://github.com/rigortype/rigor/pull/1935)）。
- **[rigor lens]** `rigor lens`が`alias`と`alias_method`を、Rubyがコピーする可視性付きで`alias_of`が元の名前を指すメソッドサイトとしてリストするようになりました（[#1939](https://github.com/rigortype/rigor/pull/1939)）。
- **[rigor lens]** `rigor lens`が`module_function`のカバーする`def`をprivateインスタンスメソッドとpublic特異メソッドの両方としてリストするようになりました（[#1918](https://github.com/rigortype/rigor/pull/1918)）。
- **[rigor lens]** `rigor lens`が`Foo = Data.define(...)`と`Foo = Struct.new(...)`で定義されたクラスを、フィールドごとの属性とブロック内のメソッドとともにリストするようになりました（[#1927](https://github.com/rigortype/rigor/pull/1927)）。
- **[rigor mcp]** MCPサーバーに、指定ファイルの`lens/v0`宣言マップを返す`rigor_lens`ツールが追加されました（[#1923](https://github.com/rigortype/rigor/pull/1923)）。

### 修正

- **[inference]**対象のない`case`が同等の`if` / `elsif`チェーンと同様に`when`条件によってナローイングされるようになり、`case; when x.nil? then 1; else x.upcase end`がpossible `nil` receiverを報告しなくなりました（[#1919](https://github.com/rigortype/rigor/pull/1919)）。
  - `when line =~ /(\w+)=/`本体は`$1`を`String`として読み取るようになりました。
- **[inference]** `case`節の`when nil`、`when true`、`when false`が`when NilClass`、`when TrueClass`、`when FalseClass`と同様に対象をナローイングするようになり、`case x when nil then 0 else x.upcase end`が`call.possible-nil-receiver`を報告しなくなりました（[#1970](https://github.com/rigortype/rigor/pull/1970)）。
  - そのような節によって到達不能になった末尾の`else`は、クラス表記と同様に`flow.unreachable-clause`を報告します。
- **[inference]**配列要素、呼び出し引数、またはレシーバーとして使われた対象付き`case`が文形式と同様にアームをナローイングするようになり、`[case io when StringIO then io.string end]`が`call.undefined-method`を報告しなくなりました（[#1961](https://github.com/rigortype/rigor/pull/1961)）。
- **[inference]** `=~`ガードがSymbolまたは未型付けの対象をStringにリファインしなくなり、`name =~ /\A\d+\z/`の後の`name.to_proc`が報告されなくなりました（[#1949](https://github.com/rigortype/rigor/pull/1949)）。
  - 対象が`nil`になりうるか未型付けであるとき、`NilClass#=~`が直前のマッチを束縛したままにするため、非マッチエッジは`$1`を`nil`ではなく`String?`として読み取ります。
  - クラスがプロジェクトから独自の`=~`を得るレシーバーは、両方のエッジで`$1`を`String?`として読み取るようになりました。
- **[inference]**インスタンス変数に対するガードとその読み取りの間にある暗黙のselfまたは`self.`呼び出しが、呼び出し先がナローイングされたインスタンス変数を書き込まないことをRigorが証明した場合に変数を広げなくなり、`return unless @io.is_a?(StringIO); log("dumping"); @io.string`が報告されなくなりました（[#1965](https://github.com/rigortype/rigor/pull/1965)）。
  - `@label = nil`のような通常の代入もそのような呼び出しを越えて値を保持するようになり、後続の`@label.upcase`が報告されるようになりました。
- **[inference]**クラス本体内の`define_method`ブロックが代入するインスタンス変数がクラスの他メソッドで`nil`として読み取られなくなり、そこでの`@x.upcase`が`nil`に対する呼び出しとして報告されなくなりました（[#1768](https://github.com/rigortype/rigor/issues/1768)、[#1957](https://github.com/rigortype/rigor/pull/1957)）。
- **[inference]**ブロック形式の`inject` / `reduce`アキュムレータから代入されたキャプチャ変数や`instance_variable_set(:@name, value)`で書き込まれたインスタンス変数が、以前の定数に固定されたまま正しいコードで`flow.always-truthy-condition`を報告することがなくなりました（[#1928](https://github.com/rigortype/rigor/pull/1928)）。
- **[inference]** `c[:k] ||= :e if cond; l = (c[:k] ||= :f)`のように同じスロットへの先行ストアに続くメモ化インデックス`||=`がスロットを空として読み取らなくなり、`l == :e`が常に偽として報告されなくなりました（[#1932](https://github.com/rigortype/rigor/pull/1932)）。
- **[inference]**特異コピーがRubyどおり呼び出し前に書かれたdefを保持するため、`module_function :label`の後に再定義されたメソッドが`Fmt.label`の戻り値を変えなくなりました（[#1966](https://github.com/rigortype/rigor/pull/1966)）。
- **[inference]** `private def secret = 1`や`private attr_accessor :x`のように可視性呼び出しでラップされた`def`や`attr_*`がその呼び出しの可視性を取るようになり、クラス外からのそのようなprivateメンバーへの呼び出しが`def.method-visibility-mismatch`によって報告されるようになりました（[#1819](https://github.com/rigortype/rigor/issues/1819)、[#1981](https://github.com/rigortype/rigor/pull/1981)）。
  - `attr_*`メンバーが実行中のデフォルト可視性を取るようになり、裸の`private`の後の`public def foo`や`private def`のprivateオーバーライドは報告されなくなりました。
  - `rigor sig-gen`も同じ読み取りに従います: デフォルトで`private def`または`protected def`をスキップし、裸の`private`の後に書かれた`public def`を出力します。
- **[inference]**クラス本体内またはトップレベルに直接書かれたリテラル名付きの`singleton_class.alias_method`、`define_method`、`remove_method`が指定された特異メソッドのみを隠すようになり、`singleton_class.alias_method :o2, :own`の後に`call.wrong-arity`が再び`D.own(1, 2)`を報告するようになりました（[#1906](https://github.com/rigortype/rigor/issues/1906)、[#1933](https://github.com/rigortype/rigor/pull/1933)）。
  - メソッド本体、フック、または実行されない可能性のあるブロックや分岐内の同じ呼び出しは、引き続きそのクラスのすべての特異メソッドを隠します。
- **[inference]** `OpenStruct.new(name: "x").name`や`o.age = 3`のような`OpenStruct`フィールドの読み書きが`call.undefined-method`として報告されなくなりました（[#1456](https://github.com/rigortype/rigor/issues/1456)、[#1982](https://github.com/rigortype/rigor/pull/1982)）。
- **[rigor check]**解析ルート、`sig/`のようなシグネチャルート、または`pre_eval:`ファイルが作成・削除・ディレクトリとファイル間で変化したときに、キャッシュ済み`rigor check`が前回の実行のパスエラー、診断、終了コードを返す代わりに再応答するようになりました（[#1555](https://github.com/rigortype/rigor/issues/1555)、[#1962](https://github.com/rigortype/rigor/issues/1962)、[#1973](https://github.com/rigortype/rigor/pull/1973)）。
- **[rigor check]** `extra`が存在しないときにキャッシュ済み`rigor check lib extra`と`rigor check lib`が1つの結果を共有しなくなり、誤った`no such file or directory (skipped)`警告を返して`--fail-on=warning`下の終了コードを変えていた問題が解消されました（[#1559](https://github.com/rigortype/rigor/issues/1559)、[#1960](https://github.com/rigortype/rigor/pull/1960)）。
- **[rigor check]**宣言ファイルが未解析のまま残る再チェックで`rigor check --incremental`と言語サーバーが`effect.envelope-exceeded`を落とさなくなり、`--verify-incremental`もそのようなプロジェクトで失敗しなくなりました（[#1947](https://github.com/rigortype/rigor/pull/1947)）。
- **[rigor check]** `gets`または`readline`後の`$_`読み取りがその名前のプロジェクトメソッドに依存しているファイルについて、別ファイルがそのような定義を追加または削除したときに`rigor check --incremental`がそのファイルを再チェックするようになりました（[#1964](https://github.com/rigortype/rigor/pull/1964)）。
- **[rigor check]**本体の外からクラスの特異メソッドを書き換えるファイルが書き換える名前を変更したとき、ウォーム`--incremental`実行が呼び出し元を再チェックするようになりました（[#1933](https://github.com/rigortype/rigor/pull/1933)）。
- **[rigor check]** `.rigor.yml`内の`disable: [all]`が`# rigor:disable-file all`と同様にすべての組み込みチェックルールをオフにするようになりました（[#1948](https://github.com/rigortype/rigor/pull/1948)）。
  - 実行レベルの`rbs.contradicting-signature`行が`disable: [rbs.contradicting-signature]`に応答するようになりました。
  - マッピングでない`dependencies.source_inference:`エントリー、または文字列でない`mode:`や`budget_overrun_strategy:`は、クラッシュではなく1行の設定エラーとして報告されます。
  - `type-scan`、`trace`、`annotate`、`sig-gen`が`rigor check`と同様に`pre_eval:`パッチを読み取るようになりました。
- **[rigor check]** `--workers N`実行で欠落していたプラグインの`plugin_trust.read-refused`行が`--workers 0`と同様にそこにも表示されるようになり、ワーカープールの逐次フォールバックがプラグイン`#prepare`を実行するようになりました（[#1938](https://github.com/rigortype/rigor/pull/1938)）。
- **[rbs]** `rbs.coverage.definition-build-failed`が実行がクラス定義を要求した順序に依存しなくなり、コールド、`--no-cache`、ワーカープール、ウォーム`--incremental`の各実行が同じメッセージを報告するようになりました（[#1922](https://github.com/rigortype/rigor/pull/1922)）。
- **[rigor unused]**サブクラス、includer/extender、明示的`instance_eval` / `class_eval`レシーバーなど、`self`上のリテラル`const_get`の実行時レシーバー上でのみ宣言されている定数を`rigor unused`が未使用として列挙しなくなりました（[#1944](https://github.com/rigortype/rigor/pull/1944)）。
- **[rigor sig-gen]** `rigor sig-gen --write --overwrite`が`sig/`ですでに宣言されているメソッドの2つ目の宣言を挿入してクラスが`RBS::DuplicatedMethodDefinitionError`で定義構築に失敗する問題が解消されました（[#1972](https://github.com/rigortype/rigor/pull/1972)）。
- **[rigor lens]** `rigor lens`が`left, = [1, 2]`のような末尾カンマ付き多重代入を含むファイルで失敗しなくなり、多重代入、`for`インデックス、または`rescue => E`によって代入された定数を省略（omission）としてリストするようになりました（[#1915](https://github.com/rigortype/rigor/pull/1915)）。
- **[rigor mcp]** `rigor_check`や`rigor_type_of`などのMCPツールがパス、ファイル、ルール引数を`--`の後ろに渡すようになり、`--format=text`のような引数が実行を黙って変更する代わりにパスとして読み取られるようになりました（[#1926](https://github.com/rigortype/rigor/issues/1926)、[#1990](https://github.com/rigortype/rigor/pull/1990)）。
- **[plugins]** `rigor-ffi`のアタッチされた関数が変更されたとき、または除外されたファイルが`rigor-dry-schema`スキーマや`rigor-dry-validation`契約の宣言を開始したとき、キャッシュ済み`rigor check`が古い診断を返さなくなりました（[#1803](https://github.com/rigortype/rigor/issues/1803)、[#1952](https://github.com/rigortype/rigor/pull/1952)）。
- **[plugins/rigor-rspec]** `x`が独自の`==`を持ちうる場合、`rigor-rspec`が`expect(x).to eq(literal)`または`eql(literal)`の後でローカル変数の型を置き換えなくなり、`==`が`to_i`を比較するクラスが正しいコードで`call.undefined-method`を報告しなくなりました（[#1807](https://github.com/rigortype/rigor/issues/1807)、[#1917](https://github.com/rigortype/rigor/pull/1917)）。
  - 型が組み込みの等価性を持つコアクラスである場合、`x`は引き続きナローイングされます。
- **[packaging]**ランチャーが修正の有無を確認して通知を出力し`RUBY_BOX`なしで再起動するようになったため、[Ruby Bug #22260](https://bugs.ruby-lang.org/issues/22260)の修正がないRuby上で`RUBY_BOX=1`がすでに設定された状態で`rigor`を実行してもセグメンテーションフォルトを起こさなくなりました（[#1346](https://github.com/rigortype/rigor/issues/1346)、[#1986](https://github.com/rigortype/rigor/pull/1986)）。

## [0.4.3] - 2026-10-15

v0.4.3は安定化リリースです。`rescue`および`ensure`節、ブロック形式の`inject` / `reduce`、ループ内のメモ化`||=`、未型付け値の再合流ナローイング、`Hash.new(capacity:)`、`min_by(nil)`、`Rational(x, 1)`などの呼び出しに関する一連の偽陽性を取り除きます。ウォーム、インクリメンタル、言語サーバーの各キャッシュにおける古い応答を修正し、`exclude:`、`rigor init`、`pre_eval:`をドキュメントどおりに動作させます。また、実験的な`rigor lens`コマンドを追加し、Nixパッケージを修正しました。

### 追加

- **[rigor lens]**実験的な`rigor lens FILE...`コマンドが、ファイルのクラス、モジュール、メソッド、属性を、`rigor check`がそれぞれに与える型とその型の由来（`sig/`、インラインコメント、プラグイン、ライブラリ、または推論）とともに、テキストまたはZARDなどのツール向け`lens/v0` JSONドキュメントとしてマッピングします（[#1910](https://github.com/rigortype/rigor/pull/1910)）。

### 変更

- **[rigor check]**ウォーム`rigor check --incremental`実行が、解析対象セット全体のサイズではなく再解析したファイル数（変更・追加・削除された件数およびビューテンプレートを伴う`re-analysed N of M files`）を報告するようになりました（[#1526](https://github.com/rigortype/rigor/issues/1526)、[#1896](https://github.com/rigortype/rigor/pull/1896)）。
- **[rigor check]** `rigor check --incremental`が、なぜ各プラグインがフル解析を強制するのかを報告するようになり、処理できないプロデューサー・ファクト・フック値、例外を投げたフック、または読み取り不可のファクトストアを名指しするようになりました（[#1579](https://github.com/rigortype/rigor/issues/1579)、[#1884](https://github.com/rigortype/rigor/pull/1884)）。
- **[rigor check]** `--verify-incremental`が診断の順序も比較するようになり、リストが分岐する最初のインデックスを明記した「same set, different order」報告で失敗するようになりました（[#1542](https://github.com/rigortype/rigor/issues/1542)、[#1897](https://github.com/rigortype/rigor/pull/1897)）。

### 修正

- **[inference]**ブロックがキャプチャされた変数を再束縛またはミューテートするブロック形式の`inject` / `reduce`が、最初の反復の定数に畳み込まれて偽の`flow.always-truthy-condition`を報告することがなくなりました（[#1332](https://github.com/rigortype/rigor/issues/1332)、[#1877](https://github.com/rigortype/rigor/pull/1877)）。
  - ブロックローカルのエイリアスを通じたミューテーション（`l2 = log; l2 << e`）が、すべての繰り返しブロックおよびループ本体内でキャプチャされたコレクションを広げるようになりました。
- **[inference]**値がキャプチャされたローカル変数を通じてエスケープする繰り返しブロック内のメモ化`cache[k] ||= v`が毎回の実行で空スロットとして読み取られなくなり、後の比較が常に偽に畳み込まれる問題が解消されました（[#1336](https://github.com/rigortype/rigor/issues/1336)、[#1882](https://github.com/rigortype/rigor/pull/1882)）。
- **[inference]**未型付け値をナローイングした分岐（`x.nil?`、次に`case x when String`）を再合流すると元の未型付け型に戻るようになり、正しいコードでの後続呼び出しが`call.possible-nil-receiver`を報告しなくなりました（[#1840](https://github.com/rigortype/rigor/issues/1840)、[#1875](https://github.com/rigortype/rigor/pull/1875)）。
- **[inference]** `rescue`アームまたは`ensure`節が、`begin`本体の書き込む変数を`begin`前の値ではなくuntypedとして読み取るようになり、`conn = nil; begin; conn = open_conn; …; rescue`後の`conn.size`や`ensure`内の`unless done`が正しいコードで報告されなくなりました（[#1231](https://github.com/rigortype/rigor/issues/1231)、[#1457](https://github.com/rigortype/rigor/issues/1457)、[#1837](https://github.com/rigortype/rigor/pull/1837)）。
  - ワイドニングは節の内部にのみ適用され、そこでのその変数の誤用は報告されなくなり、`begin`の後のコードは精密な型を維持します。
- **[inference]** `Hash.new(capacity: n)`が`capacity:`キーワードをデフォルト値として読み取らなくなり、ハッシュからの読み取りが`{ capacity: n }`として型付けされなくなりました（[#1812](https://github.com/rigortype/rigor/issues/1812)、[#1868](https://github.com/rigortype/rigor/pull/1868)）。
- **[inference]** `nil`カウント付きの`min`、`max`、`min_by`、`max_by`がカウントなし呼び出しとして型付けされるようになり、`nil`になりうるlimit付きの`xs.min_by(limit) { … }.succ`が`call.undefined-method`を報告しなくなりました（[#1393](https://github.com/rigortype/rigor/issues/1393)、[#1870](https://github.com/rigortype/rigor/pull/1870)）。
- **[inference]** Float、Integer、BigDecimalの`x`に対する`Rational(x, 1)`が引数のクラスではなく`Rational`、Complex `x`に対しては`Rational | Complex`として型付けされるようになりました（[#1357](https://github.com/rigortype/rigor/issues/1357)、[#1879](https://github.com/rigortype/rigor/pull/1879)）。
- **[inference]**正規表現マッチを再実行しうる呼び出し、または10個以上のグループを持つマッチ内のネストされた`=~`がすべての番号付きマッチグローバルを忘れるようになり、その後`$10`以降が`$9`と同様に`String?`となるようになりました（[#1384](https://github.com/rigortype/rigor/issues/1384)、[#1886](https://github.com/rigortype/rigor/pull/1886)）。
- **[engine]** `Object`、`Module`、`Class`、`Kernel`、`BasicObject`、またはクラスがextendするモジュールのrefinementがクラスオブジェクト上の呼び出しに到達するようになり、`refine(Object) { def oo = :o }`の下の`Integer.oo`が`call.undefined-method`を報告しなくなりました（[#1752](https://github.com/rigortype/rigor/issues/1752)、[#1836](https://github.com/rigortype/rigor/pull/1836)）。
  - フックが見えない形でクラス自身のメソッドをインストールしうるため、そのような呼び出しは`Dynamic`として型付けされ、クラスオブジェクト自身の特異メソッドは引き続き優先されます。
  - Rigorが読み取れないモジュールの`using`内でも、クラスオブジェクト上の呼び出しは`Dynamic`として型付けされます。
- **[engine]** `Struct`インスタンスが`Data#with`であるかのように`with`に応答しなくなり、独自の`with`を定義する`Struct`サブクラスがそれによって型付けされるようになりました（[#1335](https://github.com/rigortype/rigor/issues/1335)、[#1862](https://github.com/rigortype/rigor/pull/1862)）。
- **[config]** `lib/gen/**`のような相対`exclude:` globがパス引数だけでなく設定された`paths:`にも適用されるようになり、`rigor check`と`rigor check lib`が同じファイルをスキップするようになりました（[#1576](https://github.com/rigortype/rigor/issues/1576)、[#1858](https://github.com/rigortype/rigor/pull/1858)）。
  - 相対パターンは設定ファイルのディレクトリからの相対パスに対して照合され、それより上位のディレクトリに対しては照合されません。
- **[pre_eval]** 2つの`pre_eval:`ファイルで宣言されたメソッドが、Rubyが実行するとおり最後に記載された宣言として型付けされるようになりました（[#1710](https://github.com/rigortype/rigor/issues/1710)、[#1880](https://github.com/rigortype/rigor/pull/1880)）。
  - シャドウされた先行宣言に対して`pre-eval.duplicate-declaration`が報告され、`method_defined?`でガードされた定義は先行宣言をシャドウしなくなりました。
- **[rigor check]** `pre-eval.*`診断が`# rigor:disable`、`# rigor:disable-file`、`.rigor.yml`の`disable:`リスト、`pre-eval`ファミリー・トークンに従うようになりました（[#1883](https://github.com/rigortype/rigor/issues/1883)、[#1892](https://github.com/rigortype/rigor/pull/1892)）。
- **[rigor check]**変更なしの`--incremental --workers N`再チェック、およびRubyファイルのないプロジェクトに対する`--workers N`実行がプラグインの`prepare`時行を保持するようになり、プラグイン`prepare`が例外を投げたプロジェクトがパスしなくなりました（[#1541](https://github.com/rigortype/rigor/issues/1541)、[#1894](https://github.com/rigortype/rigor/pull/1894)）。
- **[rigor check]** `rigor check --incremental --explain`が`--explain`フォールバック行を落とす代わりに出力するようになりました（[#1533](https://github.com/rigortype/rigor/issues/1533)、[#1863](https://github.com/rigortype/rigor/pull/1863)）。
  - `--explain`実行は独自のインクリメンタルスナップショットを保持するため、通常実行のものを再利用も追い出しもしません（[#1867](https://github.com/rigortype/rigor/issues/1867)、[#1899](https://github.com/rigortype/rigor/pull/1899)）。
- **[rigor check]** macOSでの`--incremental`実行が、表示もしないピークメモリ数値のために`ps`をforkしなくなりました（[#1529](https://github.com/rigortype/rigor/issues/1529)、[#1871](https://github.com/rigortype/rigor/pull/1871)）。
- **[cache]**ソースチェックアウトのキャッシュがエンジン自身のデータファイルおよび同梱プラグインシグネチャをキーに含めるようになり、データのみの編集後にウォームキャッシュから以前のエンジンの診断が再生されなくなりました（[#1492](https://github.com/rigortype/rigor/issues/1492)、[#1865](https://github.com/rigortype/rigor/pull/1865)）。
- **[rigor lsp]**保存の間に`pre_eval:`ファイル、自動検出された`sig/*.rbs`、ロックファイル、または`.rigor.yml`が変更されたとき、再起動するまで古い入力からの診断を提供し続ける代わりに、言語サーバーが最初から再チェックするようになりました（[#1613](https://github.com/rigortype/rigor/issues/1613)、[#1893](https://github.com/rigortype/rigor/pull/1893)）。
- **[rigor type-of]** `rigor type-of`が`pre_eval:`レジストリを読み取るようになり、パッチされたメソッド上で`rigor check`と一致するようになりました（[#1883](https://github.com/rigortype/rigor/issues/1883)、[#1892](https://github.com/rigortype/rigor/pull/1892)）。
- **[rigor init]** `rigor init --path=PATH`が`paths:`を設定ファイルからの相対パスで書き出すようになり、サブディレクトリ内の設定がプロジェクトの`lib/`に戻るようになりました（[#1399](https://github.com/rigortype/rigor/issues/1399)、[#1859](https://github.com/rigortype/rigor/pull/1859)）。
- **[rigor sig-gen]** `rigor sig-gen`が`-> untyped`と宣言されたメンバーに対して`-> 1`のような固定リテラル戻り値を提案しなくなり、代わりにInteger、String、またはSymbolリテラルをそのクラスに広げるようになりました（[#1489](https://github.com/rigortype/rigor/issues/1489)、[#1890](https://github.com/rigortype/rigor/pull/1890)）。
- **[rigor unused]** `rigor unused`がリテラル`const_get`名をそのレシーバーおよびレシーバーの祖先で解決するようになり、`Finder.const_get(:Params, false)`が`Finder::Params`を未使用リストに残さなくなりました（[#1767](https://github.com/rigortype/rigor/pull/1767)）。
- **[rigor unused]** `rigor unused`が1つのプロジェクトルートを読み取るようになり、`--config`付きでサブディレクトリから実行しても`test/`ヘルパーをテストコードとして分類し、2つの表記で到達したファイルを1回だけパースするようになりました（[#1888](https://github.com/rigortype/rigor/pull/1888)）。
- **[rigor docs]**ロケールがUTF-8でないときに`rigor docs <page>`が`invalid byte sequence in US-ASCII`でクラッシュしなくなりました（[#1860](https://github.com/rigortype/rigor/issues/1860)、[#1873](https://github.com/rigortype/rigor/pull/1873)）。
- **[rbs]**複数プラットフォーム用にロックされたgem（`bundle lock --add-platform`）がすべてのホスト上で同梱`sig/`を保持するようになり、macOS上で`ffi`のシグネチャが消えなくなりました（[#1854](https://github.com/rigortype/rigor/pull/1854)）。@n-rodriguezに感謝します！
  - 以前はロックファイルフィルタが最後にリストされたプラットフォームバリアントのみを記憶していたため、`::FFI::Struct`を継承するすべてのクラスが構築に失敗していました。
- **[coverage]** `coverage --protection`がプラットフォームビルドとしてインストールされたgem（`commonmarker-2.10.0-arm64-darwin`）の定数を、それへの読み取りをエンジンギャップとして報告する代わりにそのgemに帰属させるようになりました（[#1855](https://github.com/rigortype/rigor/pull/1855)）。
- **[plugins/rigor-active-model-serializers]**それぞれスーパークラス名を指定する複数ファイルで宣言されたシリアライザクラスが1つのクラスとして読み取られるようになり、兄弟ファイルが有効なファイルの属性を`object`型付けから隠せなくなりました（[#1831](https://github.com/rigortype/rigor/issues/1831)、[#1864](https://github.com/rigortype/rigor/pull/1864)）。
  - ファイルが異なるスーパークラス名を指定するクラスは未決定のままにされます。
- **[packaging]** Nixパッケージが同梱の`docs/`、`skills/`、`plugins/`ツリーを同梱するようになり、パッケージ済みバイナリ上で`rigor docs`、`rigor skill --list`、`.rigor.yml`に指定されたプラグインが動作するようになりました（[#1853](https://github.com/rigortype/rigor/issues/1853)、[#1857](https://github.com/rigortype/rigor/pull/1857)）。
- **[packaging]** Nixパッケージが、スイートおよびリリースゲートが検証するものと同じ`rbs`（4.2.0）および`language_server-protocol`（3.17.0.6）を同梱するようになりました（[#1850](https://github.com/rigortype/rigor/pull/1850)）。
- **[docs]** Railsクイックスタートと`rigor-project-init`スキルの例が、裸のディレクトリ名では決してマッチしなかった`exclude:`エントリーをglob（`vendor/**`、`tmp/**`）として記述するようになりました（[#1861](https://github.com/rigortype/rigor/issues/1861)）。

## [0.4.2] - 2026-10-11

v0.4.2はRuby refinementの完全な型付けサポート（[ADR-121](../adr/121-ruby-refinement-typing/)）を導入し、`using`およびRuby 4.1の`Proc#refined`下のメソッド呼び出しを置き換えられたメソッドではなくrefinement本体から解決するようになりました。Ruby 4.1サポートは新しいコアメソッドのシグネチャ、`ruby2_keywords`の非推奨診断、およびrefinementされたブロックのプラグインサポートによって拡張されました。オーバーロード選択はキーワード引数、splatパラメータ、未型付け引数を正確に扱うよう全面刷新され、呼び出しが曖昧な場合は候補の戻り値を合流します。新しいプラグインは`ac-library-rb`、Albaシリアライザ、Typelizerの同梱シグネチャを追加し、`rigor unused`のルート検出改善およびエンコーディングクラッシュ修正も行われました。

### 追加

- **[engine]**有効なRuby refinementを通じたメソッド呼び出しが、置き換えられるメソッドではなくrefinement本体から直接型付けされるようになりました（[#1664](https://github.com/rigortype/rigor/issues/1664)、[#1747](https://github.com/rigortype/rigor/pull/1747)）。
  - 後の`using`文が優先され、サブクラスメソッドが祖先refinementに勝つRubyのrefinement探索順を尊重します（[ADR-121](../adr/121-ruby-refinement-typing/)）。
  - 読み取り不能なrefinement本体とメタプログラミングディスパッチ（`send`、`respond_to?`、`method`、`&:symbol`）は安全に`Dynamic[top]`へフォールバックします。
- **[engine]** Procリテラル上のRuby 4.1の`Proc#refined`のサポートを追加し、そのシグネチャを宣言しました（[#1665](https://github.com/rigortype/rigor/issues/1665)、[#1711](https://github.com/rigortype/rigor/pull/1711)）。
  - `proc`、`lambda`、`Proc.new`リテラル上の`.refined(M)`チェーン経由で有効化されたrefinementは、ブロック本体およびネストされたブロック内で効力を持ちます（[#1666](https://github.com/rigortype/rigor/issues/1666)、[#1738](https://github.com/rigortype/rigor/pull/1738)）。
- **[rigor check]**新しい`call.deprecated-ruby2-keywords`診断が、`target_ruby`が`"4.1"`以降に設定されているときRuby 4.1で非推奨となった`ruby2_keywords`ファミリーへの呼び出しを報告します（[#1692](https://github.com/rigortype/rigor/issues/1692)、[#1780](https://github.com/rigortype/rigor/pull/1780)）。
  - `Module#ruby2_keywords`、トップレベル`ruby2_keywords`、`Proc#ruby2_keywords`、`Hash.ruby2_keywords_hash?` / `Hash.ruby2_keywords_hash`をカバーします。
- **[rbs]**新しいRuby 4.1メソッドのコアシグネチャが`call.undefined-method`を報告せずに解決されるようになりました（[#1714](https://github.com/rigortype/rigor/pull/1714)、[#1731](https://github.com/rigortype/rigor/pull/1731)）。
  - `Integer#bit_count`、`IO::Buffer#bit_count`、Stringのビット演算とHash付き`tr`、`Range#clamp`、`MatchData#integer_at`、`Module#descendants`、3引数の`method_defined?`、`autoload_relative`、`ENV.fetch_values`、`GC.stat` / `GC.start`キーワード引数を含みます。
- **[plugin contract]**プラグインマニフェストがRuby 4.1の`Proc#refined`下でブロックを実行するメソッドをモデル化するために、`block_as_methods:`エントリー上で`refinements:`を宣言できるようになりました（[#1667](https://github.com/rigortype/rigor/issues/1667)、[#1744](https://github.com/rigortype/rigor/pull/1744)）。
  - マッチするブロックおよびネストされたブロック内のrefinementされた呼び出しが`call.undefined-method`や引数の不一致を報告しなくなりました。
  - 呼び出し元の`self`を保持する`self_type: :lexical`をサポートし、トップレベルの暗黙の呼び出しが`Object`レシーバー制約に一致します。
- **[plugin contract]** `Rigor::Plugin::IoBoundary#glob(root, pattern)`により、プラグインがルートディレクトリ配下のディレクトリglobマッチを追跡できるようになりました（[#1802](https://github.com/rigortype/rigor/pull/1802)）。
  - 記録されたglob結果はマッチするパスが変更されると実行キャッシュを無効化し、`..`、波括弧、またはバックスラッシュで`root`から脱出しうるパターンは拒否されます。
- **[plugins/rigor-ac-library-rb]**新しい`rigor-ac-library-rb`プラグインが、AtCoder LibraryのRubyポートであるac-library-rbのRBSシグネチャを提供します（[#1679](https://github.com/rigortype/rigor/issues/1679)、[#1680](https://github.com/rigortype/rigor/pull/1680)）。
  - セグメント木、DSU、`ModInt`、フロー、`SCC`、`TwoSAT`、数学・文字列関数をカバーし、gemへの呼び出しが`Dynamic[top]`にならなくなりました。
- **[plugins/rigor-alba]**新しい`rigor-alba`プラグインがAlbaシリアライザDSLブロックを型付けし、推論された関連リソースクラスをルート化します（[#1688](https://github.com/rigortype/rigor/pull/1688)）。
  - `Alba.serialize`および`Alba.hashify`ブロック内の`self`を型付けするため、DSL呼び出しが`call.unresolved-toplevel`を報告しなくなりました。
  - `many`および`one`関連から推論されたリソースクラスをルートとしてマークし、`rigor unused`がそれらにフラグを立てないようにします。
- **[plugins/rigor-typelizer]**新しい`rigor-typelizer`プラグインが`Typelizer::DSL`を使用するシリアライザをルートとしてマークし、`rigor unused`が報告しないようにします（[#1707](https://github.com/rigortype/rigor/pull/1707)）。
- **[plugins/rigor-activerecord]**関連名またはリテラル`class_name:`で読み込まれるモデルが`rigor unused`によってルートとして認識されるようになりました（[#1725](https://github.com/rigortype/rigor/pull/1725)）。
  - `with_options`ブロック上のリテラルオプションも、その中で定義された関連およびそのリーダー型に適用されるようになりました。

### 変更

- **[rigor sig-gen]**素のトップレベルメソッド定義が黙って落とされるのではなく、JSONおよびテキストサマリーでスキップされた候補（`sig.skipped.top-level-def`）として報告されるようになりました（[#1765](https://github.com/rigortype/rigor/pull/1765)）。

### 修正

- **[engine]**有効なRuby refinementを通じたメソッド呼び出しが、完全なrefinementセマンティクスおよび探索規則の下で評価されるようになりました（[#1671](https://github.com/rigortype/rigor/issues/1671)、[#1672](https://github.com/rigortype/rigor/issues/1672)、[#1684](https://github.com/rigortype/rigor/pull/1684)、[#1686](https://github.com/rigortype/rigor/pull/1686)、[#1749](https://github.com/rigortype/rigor/issues/1749)、[#1814](https://github.com/rigortype/rigor/issues/1814)、[#1815](https://github.com/rigortype/rigor/issues/1815)、[#1835](https://github.com/rigortype/rigor/pull/1835)、[#1838](https://github.com/rigortype/rigor/pull/1838)）。
  - `using M`がRubyどおり`M`によって推移的にincludeされたモジュールからのrefinementを有効化します（[#1671](https://github.com/rigortype/rigor/issues/1671)、[#1684](https://github.com/rigortype/rigor/pull/1684)）。
  - Gemソース推論がgemの`refine`ブロック内のメソッド定義をモジュールメソッドではなくrefinementとして認識します（[#1672](https://github.com/rigortype/rigor/issues/1672)、[#1686](https://github.com/rigortype/rigor/pull/1686)）。
  - モジュールの特異メソッド（`def self.setup`）内の`refine`がモジュールのrefinementとして記録されます（[#1749](https://github.com/rigortype/rigor/issues/1749)、[#1835](https://github.com/rigortype/rigor/pull/1835)）。
  - 定数エイリアスまたはオプトインされたgem依存関係を通じて解決されたrefinementターゲットが`using`の下で正しく型付けされます（[#1814](https://github.com/rigortype/rigor/issues/1814)、[#1815](https://github.com/rigortype/rigor/issues/1815)、[#1838](https://github.com/rigortype/rigor/pull/1838)）。
- **[engine]** `using`下のrefinementされた再定義への呼び出しが、refinementされていない祖先のシグネチャに対してアリティや引数型をチェックしなくなりました（[#1663](https://github.com/rigortype/rigor/issues/1663)、[#1685](https://github.com/rigortype/rigor/pull/1685)、[#1740](https://github.com/rigortype/rigor/issues/1740)、[#1797](https://github.com/rigortype/rigor/issues/1797)、[#1811](https://github.com/rigortype/rigor/pull/1811)、[#1820](https://github.com/rigortype/rigor/pull/1820)）。
  - プロジェクトクラスのrefinementがすべてのサブクラスメソッド上の`call.wrong-arity`を黙らせなくなり、refinementが呼び出しに応答しうる場合のみチェックを辞退します（[#1797](https://github.com/rigortype/rigor/issues/1797)、[#1820](https://github.com/rigortype/rigor/pull/1820)）。
  - `alias`、`alias_method`、`define_method`、`attr_*`経由でメソッドを定義するrefinementが`using`下のundefined methodおよびarityチェックを適切に抑制します（[#1811](https://github.com/rigortype/rigor/pull/1811)）。
- **[engine]**クラス本体内の`refine`ブロックおよびその内部の明示的な`self.`呼び出しが正しく束縛されるようになりました（[#1689](https://github.com/rigortype/rigor/issues/1689)、[#1745](https://github.com/rigortype/rigor/pull/1745)、[#1762](https://github.com/rigortype/rigor/pull/1762)）。
  - クラス本体内の`refine`呼び出しが`Module#refine`ではなくクラス自身のメソッドとして扱われます（[#1689](https://github.com/rigortype/rigor/issues/1689)、[#1745](https://github.com/rigortype/rigor/pull/1745)）。
  - `refine`ブロック内の明示的な`self.`呼び出しと`def self.m`定義がrefinementされたクラスに対してチェックされなくなりました（[#1762](https://github.com/rigortype/rigor/pull/1762)）。
- **[engine]**オーバーロード選択がキーワード引数とsplat引数を正確に区別するようになりました（[#1736](https://github.com/rigortype/rigor/pull/1736)、[#1800](https://github.com/rigortype/rigor/issues/1800)、[#1801](https://github.com/rigortype/rigor/issues/1801)、[#1808](https://github.com/rigortype/rigor/pull/1808)、[#1810](https://github.com/rigortype/rigor/pull/1810)）。
  - キーワード引数を位置引数として扱う代わりに、一致するキーワードオーバーロードを選択します（[#1800](https://github.com/rigortype/rigor/issues/1800)、[#1808](https://github.com/rigortype/rigor/pull/1808)）。
  - splat引数が単一の位置パラメータとして数えられなくなり、有効なオーバーロードがアリティのみで除外されることを防ぎます（[#1801](https://github.com/rigortype/rigor/issues/1801)、[#1810](https://github.com/rigortype/rigor/pull/1810)）。
  - 未型付けのキーワード引数が宣言順にデフォルト設定されなくなり、ブロックは選択されたオーバーロードからパラメータ型を受け取ります（[#1742](https://github.com/rigortype/rigor/pull/1742)）。
  - ユニオンのキーワード値を渡す呼び出しが、一致するすべてのオーバーロードの戻り値型を合流します（[#1775](https://github.com/rigortype/rigor/pull/1775)）。
- **[engine]**曖昧な`Dynamic`引数を伴う呼び出しが、最初のオーバーロードを選択する代わりに到達しうるすべてのオーバーロードの戻り値を合流するようになりました（[#1798](https://github.com/rigortype/rigor/pull/1798)）。
  - 呼び出しが到達しうるすべてのオーバーロードが一致するときのみブロックパラメータが束縛され、有効なコードでの偽のundefined methodエラーを防ぎます（[#1781](https://github.com/rigortype/rigor/pull/1781)）。
- **[engine]**未型付けの値と精密な型を組み合わせた呼び出し引数が、最初の一致オーバーロードだけでなく互換性のあるすべてのオーバーロードに到達するようになりました（[#1675](https://github.com/rigortype/rigor/issues/1675)、[#1677](https://github.com/rigortype/rigor/pull/1677)）。
- **[engine]**ステップ境界が整数のとき、`Integer#step`がブロックパラメータおよび算術数列要素を正確に`Integer`として型付けするようになりました（[#1792](https://github.com/rigortype/rigor/pull/1792)、[#1794](https://github.com/rigortype/rigor/issues/1794)、[#1809](https://github.com/rigortype/rigor/pull/1809)）。
  - `.even?`や`.map`のようなEnumerable操作での偽の`undefined method for Numeric`エラーを防ぎます。
- **[engine]** `prime` gem用のベンダー済みシグネチャがRigorに同梱され、`require "prime"`で有効化されるようになりました（[#1700](https://github.com/rigortype/rigor/issues/1700)、[#1701](https://github.com/rigortype/rigor/pull/1701)）。
  - `prime`の個々のメンバーを再定義するプロジェクトシグネチャは、ベンダー済みシグネチャ全体ではなく競合するメンバーのみを引き下げます（[#1770](https://github.com/rigortype/rigor/pull/1770)）。
- **[engine]** `using`、`include`、`define_method`のような`main`のprivate特異メソッドへのトップレベル呼び出しが`call.unresolved-toplevel`を報告しなくなりました（[#1383](https://github.com/rigortype/rigor/issues/1383)、[#1683](https://github.com/rigortype/rigor/pull/1683)）。
- **[engine]**トップレベル`include M`がメソッド呼び出し解決ルールのために`M`を`Object`にミックスインするようになりました（[#1697](https://github.com/rigortype/rigor/issues/1697)、[#1706](https://github.com/rigortype/rigor/pull/1706)）。
- **[engine]**モジュールがRBSのみで宣言されている場合でも、includeまたはprependされたモジュールを通じてアクセスされる定数が解決されるようになりました（[#1698](https://github.com/rigortype/rigor/issues/1698)、[#1755](https://github.com/rigortype/rigor/pull/1755)）。
- **[engine]** `pre_eval:`モンキーパッチ内の`alias`および`alias_method`定義がプロジェクト全体に公開されるようになりました（[#1702](https://github.com/rigortype/rigor/issues/1702)、[#1705](https://github.com/rigortype/rigor/pull/1705)）。
  - 同一パッチファイル内の後の定義が、重複宣言エラーを起こさずに前のものをオーバーライドします。
- **[engine]**変数またはリーダーのキーを使って`key?`、`include?`、`member?`で閉じたハッシュ読み取りをガードすると、`call.possible-nil-receiver`チェックから`nil`が除去されるようになりました（[#1709](https://github.com/rigortype/rigor/pull/1709)）。
- **[engine]** `Hash.ruby2_keywords_hash?`と`Hash.ruby2_keywords_hash`が`call.undefined-method`を報告せずにコアオーバーレイ経由で解決されるようになりました（[#1778](https://github.com/rigortype/rigor/issues/1778)、[#1790](https://github.com/rigortype/rigor/pull/1790)）。
- **[engine]** `def.override-param-narrowed`、`def.override-return-widened`、`def.override-visibility-reduced`が`initialize`およびコピーフックで発火しなくなりました（[#1723](https://github.com/rigortype/rigor/pull/1723)）。
  - Rubyがprivateとして規定しているため、`respond_to_missing?`も可視性縮小診断から免除されます。
- **[engine]**インスタンス変数のRBS宣言が初期の代入型と後続の代入型の両方を収容する場合、`def.ivar-write-mismatch`が静かなままになるようになりました（[#1662](https://github.com/rigortype/rigor/pull/1662)）。
- **[engine]**呼び出し引数、レシーバーチェーン、またはリテラル要素として配置されている場合でも、プラグイン`block_as_methods`と`define_method`ブロックが`self`をナローイングするようになりました（[#1690](https://github.com/rigortype/rigor/pull/1690)）。
- **[engine]**引数またはレシーバー位置の`Class.new`、`Module.new`、`Struct.new`、`Data.define`、`refine`のブロックがクラス本体として適切に入力されるようになりました（[#1757](https://github.com/rigortype/rigor/pull/1757)）。
- **[engine]** `define_method`を含め、`self`がナローイングされたブロックが外側のクラス本体からインスタンス変数束縛を継承しなくなりました（[#1769](https://github.com/rigortype/rigor/pull/1769)）。
- **[engine]**未知の`self`を持つブロック内の明示的な`self.foo`呼び出しが、外側のメソッドのレシーバーに対して`call.undefined-method`を報告しなくなりました（[#1726](https://github.com/rigortype/rigor/pull/1726)）。
- **[engine]** `self.extended`またはインスタンスの`included`フックを通じてミックスインされたモジュールが、インスタンスメソッド呼び出しで偽のエラーを引き起こさなくなりました（[#1730](https://github.com/rigortype/rigor/issues/1730)、[#1735](https://github.com/rigortype/rigor/pull/1735)）。
- **[engine]** RBS宣言モジュールのインスタンスメソッド内の`self.class`が、モジュール特異型ではなく`Dynamic[Class]`として型付けされるようになりました（[#1668](https://github.com/rigortype/rigor/pull/1668)）。
- **[engine]**単一クラスのリテラルから構成されたユニオンレシーバー上のスペルミスされたメソッドを`call.undefined-method`が報告するようになりました（[#1699](https://github.com/rigortype/rigor/issues/1699)、[#1719](https://github.com/rigortype/rigor/pull/1719)）。
- **[engine]** Float範囲ナローイングおよび受け入れチェックがRuby 4.1下の`Float::NAN`で`ArgumentError`を送出しなくなりました（[#1784](https://github.com/rigortype/rigor/issues/1784)、[#1789](https://github.com/rigortype/rigor/pull/1789)）。
- **[engine]**クラス祖先の外部モジュールが別ファイルでフック定義を得たときに、`rigor check --incremental`がファイルを再チェックするようになりました（[#1641](https://github.com/rigortype/rigor/issues/1641)、[#1660](https://github.com/rigortype/rigor/pull/1660)）。
- **[rigor check]** `FalseClass`、`TrueClass`、`NilClass`と型付けされた値が宣言された`bool`、`true`、`false`、`nil`型を満たすようになりました（[#1681](https://github.com/rigortype/rigor/pull/1681)）。
- **[rigor unused]**非定数スーパークラス、外部パス、テストスイートを跨ぐ到達可能性追跡を改善しました（[#1724](https://github.com/rigortype/rigor/pull/1724)、[#1748](https://github.com/rigortype/rigor/pull/1748)、[#1756](https://github.com/rigortype/rigor/pull/1756)、[#1758](https://github.com/rigortype/rigor/pull/1758)）。
  - 所有パス外（`config/application.rb`、イニシャライザ、マイグレーション、specなど）からの参照がファイルレベルコードとして数えられ、参照されるクラスにフラグが立たなくなりました（[#1748](https://github.com/rigortype/rigor/pull/1748)）。
  - スーパークラスが到達可能なサブクラスに帰属され、到達可能な子によって指定された基底クラスが報告されるのを防ぎます（[#1724](https://github.com/rigortype/rigor/pull/1724)）。
  - プロジェクトルートの`qa/`、`e2e/`、`features/`ディレクトリがテストスイートとして認識されます（[#1756](https://github.com/rigortype/rigor/pull/1756)）。
  - `Struct.new(...)`や`Migration[7.1]`のような非定数スーパークラスと動的な`const_get`呼び出しが、候補を未使用として扱うことなく走査されます（[#1758](https://github.com/rigortype/rigor/pull/1758)）。
- **[rigor sig-gen]** `rigor sig-gen`が`refine`ブロック内で定義されたメソッドを外側のモジュールのメンバーとして出力しなくなりました（[#1766](https://github.com/rigortype/rigor/pull/1766)）。
- **[inference]**ブロック引数（`&block`）付きで呼び出された`Module.new`、`Class.new`、`Struct.new`、`Data.define`が内部エラーで解析を中断しなくなりました（[#1816](https://github.com/rigortype/rigor/issues/1816)、[#1824](https://github.com/rigortype/rigor/pull/1824)）。
- **[inference]** UTF-8で無効なバイトを含む文字列リテラルメソッド名が`EncodingError`で解析を中断しなくなりました（[#1821](https://github.com/rigortype/rigor/issues/1821)、[#1825](https://github.com/rigortype/rigor/pull/1825)）。
  - `alias_method`、`private`、`module_function`、`method`、`attr_*`内のそのような名前は計算された名前として扱われ、ファイルの残りが解析されます。
- **[cli]**無効なUTF-8バイトを含むコメントによって抑止スキャンやCLIコマンドが内部解析エラーでクラッシュしなくなりました（[#1818](https://github.com/rigortype/rigor/issues/1818)、[#1823](https://github.com/rigortype/rigor/pull/1823)）。
  - `rigor check`の抑止スキャンはサニタイズされたコピーを通じてコメントを読み取り、`rigor annotate`と`rigor trace`は無効なバイトを安全に処理します。
- **[cli]** `rigor baseline generate`と`regenerate`が、省略されたキーリストから再構築する代わりに読み込まれた設定を保持するようになりました（[#1777](https://github.com/rigortype/rigor/issues/1777)、[#1805](https://github.com/rigortype/rigor/pull/1805)）。
  - `bleeding_edge`、`parameter_inference`、`dependencies`、`effects`で有効化された指摘事項が、次のチェックで発火する代わりにベースラインに記録されます。
- **[plugins/rigor-ffi]** `rigor-ffi`が`IoBoundary`を通じて`Gemfile.lock`と`extconf.rb`を追跡するようになり、ターゲットの変更がインクリメンタル解析キャッシュを無効化するようになりました（[#1652](https://github.com/rigortype/rigor/issues/1652)、[#1802](https://github.com/rigortype/rigor/pull/1802)）。
- **[plugins/rigor-minitest]**カスタム`==`メソッドや混合数値型が等価性を満たしうる場合に、`assert_equal`と`must_equal`が型をナローイングしなくなりました（[#1678](https://github.com/rigortype/rigor/issues/1678)、[#1806](https://github.com/rigortype/rigor/pull/1806)）。

## [0.4.1] - 2026-10-08

v0.4.1は大規模Railsアプリでの反復実行をより高速かつ信頼できるものにします: 変更のない`--incremental`実行は解析器を起動せずにキャッシュから応答され、コールド実行の割り当てが減り、`--incremental`が編集前に計算された応答を返していた一連のケースが修正されました。メソッド、定数、オーバーライドの検索はRubyの祖先順に従うようになり、ファイルがその順序を証明できない箇所（定義者より前にあるRBSなしのgemモジュール、フック駆動または条件付きのinclude）ではRigorは推測する代わりに辞退するようになり、Railsアプリ上で型付けされる呼び出しが減る代わりに一連の偽陽性が取り除かれました。「変更」の下のアップグレード注記を参照してください。また、`~something`という名前のディレクトリ上と、非定数レシーバー上の`class_eval`内の`class self::X`上での2つの内部エラークラッシュも修正されました。

### 変更

- **[rigor check]**ファイルが順序付けできない祖先を通じて到達した呼び出しが、最初に来た定義者からではなく`Dynamic`として型付けされるようになり、`included do`ブロックが真の定義者をincludeするconcern includer上の`call.undefined-method`偽陽性が取り除かれました（[#1594](https://github.com/rigortype/rigor/issues/1594)、[#1629](https://github.com/rigortype/rigor/pull/1629)）。
  - アップグレード注記: Railsアプリ上で型付けされる呼び出しが減るため`rigor coverage`が低下し（GitLabのコントローラで約4分の3、Mastodonで約5分の1）、1つの順序に依存していた真陽性が失われます。回復は[#1651](https://github.com/rigortype/rigor/issues/1651)で追跡しています。
  - 順序付けできないケースは、定義者より前にincludeされたRBSなしのgemモジュール、`included do`フックまたは条件下で行われたinclude、条件付きで定義されたメソッドです。
  - メソッドのすべてのプロジェクト定義者が例外を送出する場合、呼び出しは引き続き`bot`として型付けされるため、`fail_with 'no' unless x`のようなガードは引き続き`x`をナローイングします。
- **[rigor check]**成立しない可能性のあるメソッドや可視性が不確かとして読み取られるようになり、`call.wrong-arity`やオーバーライド・可視性解析がそれに対してチェックする代わりに静かなままになりました（[#1623](https://github.com/rigortype/rigor/pull/1623)、[#1631](https://github.com/rigortype/rigor/pull/1631)）。
  - メソッドは、条件下、`Class.new` / `Module.new` / `Struct.new` / `Data.define`本体以外のブロック内、rescueする`begin`内、または修飾子下で再オープンされたクラス内で定義された場合に欠如しうるとみなされます。
  - 条件下、ブロック内、または`begin`内に書かれた`private`、`protected`、`public`、`module_function`呼び出しの後は可視性が不確かになるため、条件付き`module_function`の後のモジュールの`def`がincluderのprivateオーバーライドによって狭められたと報告されなくなりました。
- **[rigor check]**前回から変更のない`--incremental`実行が、Railsビューテンプレートを含め解析器を起動せずにキャッシュから応答されるようになりました（[#1552](https://github.com/rigortype/rigor/pull/1552)）。
  - Mastodonではこれによりnull実行が0.94秒から0.18秒に、rigor-actionpackおよび他のRailsプラグイン付きでは2.49秒から0.28秒に短縮されました。
  - `--workers`、`--explain`、エディタバッファ、または`effects:`ブロックの下ではこのショートカットは回避されます。
- **[plugins/rigor-rbs-inline]**ファイルの宣言と合成RBSを変更しない`--incremental`編集がそのファイルのみを再チェックするようになり、Mastodon上のコメント編集が311ファイル13秒ではなく1ファイル2秒で再チェックされるようになりました（[#1545](https://github.com/rigortype/rigor/pull/1545)）。
  - アノテーション付きファイルにおいて、rbs-inlineが書き出す内容を変える編集（アノテーション、または`def`の追加・削除・リネーム）はプロジェクト全体を再解析し、プラグインエントリー上の`enabled: false`もここで尊重されます。
- **[rigor check]**コールドおよび`--incremental`実行の割り当てと計算量が減少し、すべての診断結果は変わりません。
  - コールド実行がオブジェクト割り当てを約5%削減し、v0.4.0がブロック進入、呼び出し引数型付け、テンプレート検索、宣言走査に追加したコストを回復しました（[#1508](https://github.com/rigortype/rigor/pull/1508)、[#1509](https://github.com/rigortype/rigor/pull/1509)）。
  - ユニオン構築時の順序付けのためのメンバー説明描画を大幅に削減し、コールド実行の割り当てをさらに約4%節約しました（[#1511](https://github.com/rigortype/rigor/pull/1511)）。
  - `--incremental`用の依存関係記録がオブジェクト割り当てを約4分の3削減し、Rigor自身の`lib`上のコールドインクリメンタル実行のCPU使用量が約5分の1減少しました（[#1546](https://github.com/rigortype/rigor/pull/1546)）。
  - 解析される各ファイルがプロジェクト全体のメソッド名前空間テーブルをコピーしなくなり、Mastodon上のコールド実行あたり約0.25秒のCPU時間を節約しました（[#1551](https://github.com/rigortype/rigor/pull/1551)）。
  - キャッシュがzlibの最速レベルで圧縮されるようになり、キャッシュサイズが約4分の1増える一方でスナップショット書き換えとRBS環境ストアが高速化されました（[#1530](https://github.com/rigortype/rigor/pull/1530)）。
- **[skills]**新規プロジェクト上の診断ゼロゲートはシグネチャやRBS作業でのみ解消できる正しいコード上の診断に遭遇するため、`rigor-project-init`がすべてのプロジェクトでacknowledgeモード（ベースライン）を推奨し、strictモードはオプトインとしてのみ提示するようになりました（[#1539](https://github.com/rigortype/rigor/pull/1539)）。

### 修正

- **[rigor check]** `~drafts`ディレクトリのように最初のセグメントが`~`で始まるパス引数が、`rigor check`、`rigor unused`、`rigor effects`を`ArgumentError: user drafts doesn't exist`で停止させなくなりました（[#1510](https://github.com/rigortype/rigor/issues/1510)、[#1639](https://github.com/rigortype/rigor/pull/1639)）。
  - `.rigor.yml`のパス設定とBundlerの`BUNDLE_PATH`では、`~/`と裸の`~`は引き続きホームディレクトリに展開され、`~name`はリテラルディレクトリ名として読み取られます。
- **[rigor check]**非定数レシーバー上の`class_eval`または`class_exec`ブロック内の`class self::Opaque`が、`rigor check`や`rigor sig-gen`を`anonymous class has no name`内部エラーで停止させなくなりました（[#1518](https://github.com/rigortype/rigor/issues/1518)、[#1642](https://github.com/rigortype/rigor/pull/1642)）。
  - 宣言は辞退され、その本体は同じレキシカル名のクラスとして読み取られなくなるため、ファイルの残りは通常どおり解析されます。
- **[engine]**メソッド、定数、オーバーライドの検索がRubyの祖先順に従うようになり、includeされたモジュールがincludeするモジュールがスーパークラスより先に回答するようになりました（[#1567](https://github.com/rigortype/rigor/issues/1567)、[#1578](https://github.com/rigortype/rigor/pull/1578)）。
  - `A`が`M`をincludeする`class C < Base; include A`は、`C.new.foo`、`extend A`を通じた`C.foo`、および`C::X`を`Base`ではなく`M`から型付けするようになりました。
  - privateな`C#foo`の上にprependされたpublicな`P#foo`が`def.override-visibility-reduced`や`def.method-visibility-mismatch`を報告しなくなりました（[#1568](https://github.com/rigortype/rigor/issues/1568)、[#1571](https://github.com/rigortype/rigor/issues/1571)）。
- **[rigor check]**レシーバーに対するRubyの祖先順が証明可能でない箇所で、`call.wrong-arity`やオーバーライド・可視性解析が発火しなくなりました。
  - `Base`がすでに`M`をincludeしている`class C < Base; include M`が、Rubyが実行する`Base`メソッドではなく`M`のメソッドに対してチェックされていた問題が解消されました（[#1570](https://github.com/rigortype/rigor/issues/1570)、[#1605](https://github.com/rigortype/rigor/pull/1605)）。
  - クラスメソッド呼び出しが、Rubyがスキップする`extend`や`inherited`フックが変更しうるクラスを通じてチェックされなくなりました（[#1607](https://github.com/rigortype/rigor/issues/1607)、[#1632](https://github.com/rigortype/rigor/pull/1632)）。
  - `def.override-*`と`def.method-visibility-mismatch`解析がRubyが到達しえない親やprependされた定義者を読み取らなくなり、`class << self`内のレシーバーなし`def`が特異シグネチャと比較されるようになりました（[#1606](https://github.com/rigortype/rigor/pull/1606)）。
- **[engine]** `3.times { extend X }`のようにクラス本体内で実行されることが確実なブロック内に書かれた`extend X`と`class << self; include X; end`が記録されるようになり、それらを通じたクラスメソッド呼び出しが偽の`call.undefined-method`を報告しなくなりました（[#1592](https://github.com/rigortype/rigor/issues/1592)、[#1593](https://github.com/rigortype/rigor/pull/1593)）。
- **[inference]**クラスガード（`is_a?`、`kind_of?`、`instance_of?`、`C === @x`、`case @x when C`、`case @x in C`）がインスタンス変数レシーバーをナローイングするようになり、`@io.is_a?(StringIO) ? @io.string : nil`が`call.undefined-method`を報告しなくなりました（[#1446](https://github.com/rigortype/rigor/issues/1446)、[#1499](https://github.com/rigortype/rigor/pull/1499)）。
- **[inference]** `!~`ガードが`=~`の否定として正規表現マッチグローバルをナローイングするようになり、`return if line !~ /\A(\w+)=/`に続く`$1`のコピーへの呼び出しが`call.possible-nil-receiver`を報告しなくなりました（[#1379](https://github.com/rigortype/rigor/issues/1379)、[#1496](https://github.com/rigortype/rigor/pull/1496)）。
- **[rigor check]** `paths:`の下に`lib`がある状態での`rigor check lib`のように、設定されたパスを指定するパス引数がプロジェクトの定数を互いに隠さなくなり、Integer定数に対する`LIMIT.upcase`のような呼び出しが再び報告されるようになりました（[#1556](https://github.com/rigortype/rigor/issues/1556)、[#1582](https://github.com/rigortype/rigor/pull/1582)）。
- **[rigor check]**以前は編集を見落としていた入力への編集前に計算された応答を`--incremental`が返さなくなりました。
  - 解析対象パス外の`pre_eval:`ファイル、または自動検出された`sig/*.rbs`（[#1554](https://github.com/rigortype/rigor/issues/1554)、[#1585](https://github.com/rigortype/rigor/issues/1585)、[#1618](https://github.com/rigortype/rigor/pull/1618)）。
  - デフォルト以外のパスに`bundler.lockfile:`または`rbs_collection.lockfile:`で設定されたロックファイル、およびrigor-ffiがターゲット選択のために読み取る`Gemfile.lock`または`ext/**/extconf.rb`（[#1532](https://github.com/rigortype/rigor/issues/1532)、[#1644](https://github.com/rigortype/rigor/pull/1644)）。
  - インラインRBSアノテーション（アノテーションされたクラスが別の場所にサブクラスを持つ場合に呼び出し元が古い型を保持し、アノテーションされた`attr_reader`リーダーがまったく再チェックされていなかった）（[#1536](https://github.com/rigortype/rigor/issues/1536)、[#1545](https://github.com/rigortype/rigor/pull/1545)）。
  - 別ファイルで定義されたクラス自身の`deconstruct`または`deconstruct_keys`（シードバンドルから提供されたときにもクラッシュしなくなりました）（[#1615](https://github.com/rigortype/rigor/issues/1615)、[#1620](https://github.com/rigortype/rigor/pull/1620)）。
- **[rigor check]** `rigor check --incremental --no-cache`が前回の実行の診断を再生する代わりに、インクリメンタルスナップショットを読みも書きもしないコールドフル解析になるようになりました（[#1525](https://github.com/rigortype/rigor/issues/1525)、[#1643](https://github.com/rigortype/rigor/pull/1643)）。
- **[rigor check]**以前は毎回の実行で「plugin fact surface changed」と報告してフル解析していたrigor-sidekiq、rigor-rails-i18n、rigor-rails-routesを使用するプロジェクトで、`rigor check --incremental`がウォームを保つようになりました（[#1574](https://github.com/rigortype/rigor/issues/1574)、[#1577](https://github.com/rigortype/rigor/pull/1577)）。
  - Mastodonでは編集に約21秒ではなく約2秒かかるようになりました。
- **[rigor check]**ウォーム`--incremental`実行が同じツリーのフル実行と同じ順序で診断をリストするようになり、テキストとJSON出力がシャッフルされなくなりました（[#1524](https://github.com/rigortype/rigor/issues/1524)、[#1535](https://github.com/rigortype/rigor/pull/1535)）。
- **[plugins]**自身のキャッシュから提供されるプラグインプロデューサーがその入力を実行結果キャッシュへ引き継ぐようになり、モデルのみの編集後に`db/schema.rb`へ追加されたカラムが`--no-cache`まで`plugin.activerecord.unknown-column`のままにならなくなりました（[#1558](https://github.com/rigortype/rigor/issues/1558)、[#1564](https://github.com/rigortype/rigor/pull/1564)）。
- **[rigor coverage]** `rigor coverage --protection`がファイルごとのスコープをシードするときにクラスの`extend`エッジを失わなくなり、シードされたミュータントが元ファイルの遅延範囲オフセットで判定されなくなりました（[#1603](https://github.com/rigortype/rigor/issues/1603)、[#1616](https://github.com/rigortype/rigor/pull/1616)、[#1548](https://github.com/rigortype/rigor/issues/1548)、[#1598](https://github.com/rigortype/rigor/pull/1598)）。
- **[docs]**エージェントインストールガイド（`docs/install.md`）がRubyGems上の最新リリースを検索して明示的にインストールするようになり、エージェントがPATH上にすでにある古いRigorのまま作業を続けることがなくなりました（[#1534](https://github.com/rigortype/rigor/pull/1534)）。
  - miseの`minimum_release_age`隔離がリリースを保留している場合、エージェントはバイパスする前にユーザーに確認します。

## [0.4.0] - 2026-09-27

v0.4.0はRailsビューを解析に取り込むことで0.4系を開幕します: rigor-actionpackはERBテンプレートを`rigor effects`、`rigor type-of`、コントローラのエフェクトサマリーが見える単位にコンパイルし、`rigor check`はビュー内の`flow.*`を報告し、新規または拡張されたプラグインがGrape、Sorbet、GraphQL、Active Model SerializersのDSLを型付けします。Rubyの特殊変数（`$`系: `$~`、`$1`、`$_`、`$!`、`$?`）がRubyの従うスコーピング規則で型付けされるようになり、2つの新しいルールがRubyが常に拒否するグローバル書き込みを報告します。`rigor sig-gen`はデフォルトでインライン宣言メソッドを`sig/`にコピーするようになり、`--check` CIゲートが追加され、インラインアノテーションと矛盾する`sig/`宣言はエラーとなったため、「変更」の下のアップグレード注記をお読みください。残りは大規模な偽陽性バッチであり、その大部分は最初の反復の値でカウンタやコレクションを読み取っていたブロック、ループ、インプレースミューテーションの推論に関するものです。

### 追加

- **[plugin contract]**プラグインが`template_globs:`でRuby以外のプロジェクトファイルを主張し、それぞれをテンプレート単位にコンパイルできるようになり、Rigorはそれをパース、型付けし、テンプレート自身の行で報告して`rigor effects`に`view:<name>`としてリストします（[#1037](https://github.com/rigortype/rigor/pull/1037)）。
- **[plugins/rigor-actionpack]** `app/views/`配下のERBビューがテンプレート単位として解析されるようになり、ビューのエフェクトが`rigor effects`に`view:users/show.html`として現れ、`effects.envelopes:`がビューに予算を課せるようになりました（[#1050](https://github.com/rigortype/rigor/pull/1050)）。
  - バンドルがErubiを解決する場合はErubiが、それ以外の場合はstdlibの`ERB`がビューをコンパイルし、テンプレート内ではデフォルトで`flow.*`チェックが報告され、`call.*`チェックは`view_type_checks: true`を設定するまでオフのままです。
  - パーシャルのローカル変数はそれを描画するサイトから束縛されるためビュー内で`flow.*`を報告でき、レイアウトもエフェクト単位にコンパイルされます（[#1066](https://github.com/rigortype/rigor/pull/1066)）。
  - 言語サーバーセッションはディスク上で変更されたテンプレートのみを再コンパイルするため、Redmine上のバッファごと公開では506回ではなく4回のERBコンパイルが実行されます（[#1053](https://github.com/rigortype/rigor/pull/1053)）。
- **[plugins/rigor-actionpack]**コントローラアクションのエフェクトサマリーに、明示的または暗黙のrenderを通じて描画するテンプレートが含まれるようになり、各テンプレートはそれが描画するパーシャルに到達します（[#1057](https://github.com/rigortype/rigor/pull/1057)）。
  - `respond_to`ブロックの各`format.<fmt>`アームは自身の慣例テンプレートに到達し、`format.any` / `format.all`はどれも名指ししません（[#1071](https://github.com/rigortype/rigor/issues/1071)、[#1160](https://github.com/rigortype/rigor/pull/1160)）。
  - HTMLのみのパーシャルを描画する`.js.erb`テンプレートはAction Viewの`.js`から`.html`への探索に従い、Railsが実行するのがHamlまたはBuilderテンプレートである箇所で探索は停止します（[#1070](https://github.com/rigortype/rigor/pull/1070)）。
- **[rigor type-of]** ERBビュー上の`rigor type-of`がテンプレート自身の行と列でビューの`self`、ローカル変数、インスタンス変数の下でコンパイル済みコードを型付けし、マークアップ内の位置ではパースエラーで失敗する代わりに辞退します（[#1069](https://github.com/rigortype/rigor/pull/1069)）。
- **[plugins/rigor-grape]**新しい同梱`rigor-grape`プラグインが`Grape::API`エンドポイントDSLと`Grape::Entity` `expose`宣言を型付けするようになり、以前はすべて`Dynamic[top]`だった呼び出しが型付けされます（[#1099](https://github.com/rigortype/rigor/issues/1099)、[#1111](https://github.com/rigortype/rigor/pull/1111)）。
  - `desc 'x' do … end`本体は`self`をGrapeのルート属性コンテキストに束縛するため、その内部の未宣言の名前はGrapeが`NoMethodError`を送出するとおり`call.undefined-method`を報告します（[#1117](https://github.com/rigortype/rigor/issues/1117)、[#1118](https://github.com/rigortype/rigor/pull/1118)）。
- **[plugins/rigor-active-model-serializers]**新しい`rigor-active-model-serializers`プラグインが`ActiveModel::Serializer`サブクラス内の`object`リーダーをシリアライズ対象のモデルとして型付けし、モデルがシリアライザの読み取るすべての名前に応答しない限り手をつけません（[#1044](https://github.com/rigortype/rigor/pull/1044)）。
  - rigor-activerecordが公開するモデルインデックスに`delegate`、concernの関連、PaperclipおよびActive Storageのアタッチメント、enum述語を記録するようになり、シリアライザプラグインがそれらに応答するモデルを辞退しなくなりました（[#1052](https://github.com/rigortype/rigor/pull/1052)）。
- **[plugins/rigor-sorbet]**プラグインが同梱の`sorbet-runtime`シグネチャを通じてSorbet自身のアノテーションDSLを型付けするようになり、`sig { params(…).returns(…) }`、`T::Array[…]`、`T.*`型関数、`T::ImmutableStruct` / `T::Enum`クラスマクロが`Dynamic[top]`にならず解決されます（[#1097](https://github.com/rigortype/rigor/issues/1097)、[#1135](https://github.com/rigortype/rigor/pull/1135)）。
  - 素の`T::Struct`サブクラスには引き続き独自の`extend T::Sig`が必要であり、`T`のサーフェス（surface）は意図的に部分的であるため、モデル化されていない`T.*`呼び出しは未定義ではなく不透明として読み取られます。
- **[plugins/rigor-graphql]**プラグインがgraphql-rubyのクラスレベルDSLシグネチャを同梱するようになり、`GraphQL::Schema::*`サブクラス内の`field`、`argument`、`value`、`implements`、スキーマ登録マクロが`Dynamic[top]`にならず解決されます（[#1106](https://github.com/rigortype/rigor/pull/1106)）。
- **[plugin contract]**マニフェストに`rbs_complete_ancestors:`と`rbs_complete_extends:`が追加され、Rubyサブクラスやモジュールを`extend`するクラスがプラグインの同梱シグネチャに対して継承された呼び出しを解決できるようになりました（[#1106](https://github.com/rigortype/rigor/pull/1106)、[#1135](https://github.com/rigortype/rigor/pull/1135)）。
  - ブロックがレシーバーとは異なるオブジェクト上で実行されるDSL向けに、`Macro::BlockAsMethod`の`self_type:`が`instance_eval`ターゲット名を指定するStringも受け入れるようになりました（[#1111](https://github.com/rigortype/rigor/pull/1111)）。
- **[plugins/rigor-activerecord]** concernの`included do … end`ブロック内で宣言された`scope`がそのconcernをincludeするすべてのモデルに畳み込まれるようになり、`Account.without_suspended`が`ActiveRecord::Relation[Account]`として型付けされます（[#1034](https://github.com/rigortype/rigor/pull/1034)）。
- **[rigor check]**実行時にRubyが毎回拒否する特殊グローバルへの書き込みを報告する2つの新しいルールが追加されました（[#1448](https://github.com/rigortype/rigor/pull/1448)）。
  - `global.write-type-mismatch`は`$/ = 1`、`$`関係では`$~ = "x"`や`$stdout = 1`のようにセッターが`TypeError`で拒否するリテラルを報告し、リテラルとして書き込まれた値のみを判定します。
  - `global.readonly-write`は`NameError`を送出する`$!`、`$$`、`$`関係では`$?`や`$LOAD_PATH`のような読み取り専用特殊変数への書き込みを報告します。
  - どちらもデフォルトの`balanced`プロファイルではerrorであるため、そのような書き込みは`rigor check`を失敗させます。`global.write-type-mismatch`は`lenient`ではwarningです。
- **[rigor check]** `call.wrong-arity`がプロジェクトがRubyで定義するメソッドへの呼び出しをチェックするようになり、何も宣言していない場合は`def`自身のパラメータリストに対して、`sig/`またはインラインアノテーションが型付けしている場合はその宣言に対してチェックします（[#999](https://github.com/rigortype/rigor/pull/999)、[#1010](https://github.com/rigortype/rigor/pull/1010)）。
  - メタプログラミング、再オープンされたクラス、ミックスイン、サブクラス、プラグインによって別の定義が実行されうる箇所では静かなままです。
- **[rigor sig-gen]** CI鮮度ゲートとして使用するために、同じオプションでの`--write`が`sig/`内で何かを変更または拒否する場合に`rigor sig-gen --check`が終了コード1で終了するようになりました（[#1422](https://github.com/rigortype/rigor/pull/1422)）。
- **[rigor sig-gen]** `effects:`オプトインがオンのとき、`rigor sig-gen`がエフェクト閉包を完全に読み取って空と判明したすべてのメソッドの上に`%a{pure}`（および新しい`--effect-envelopes`の下では`%a{rigor:v1:effect …}`）を書き出すようになりました（[#1036](https://github.com/rigortype/rigor/pull/1036)）。
  - `effects.tolerated:`が許容しているためにのみクリーンなメソッドや何も記述しない呼び出し先に到達するメソッドにはアノテーションを付けず、すでにアノテーションされた宣言は手つかずのままにします。
- **[rigor sig-gen]**提案される型が`sig/`の宣言する型エイリアスの展開と一致する場合、22個のメンバーの代わりに`-> ::Rigor::Type::t`のようにエイリアス名として書き出されます（[#1032](https://github.com/rigortype/rigor/pull/1032)）。
- **[config]**新しい`test_paths:`キーがプロジェクトのテストの所在を宣言し、`rigor sig-gen --params=observed`がそれらのルートを観察するようになり、Minitestプロジェクトの`test/`が`--observe`なしでパラメータを型付けします（[#1395](https://github.com/rigortype/rigor/pull/1395)）。
  - 未設定時は`spec/`と`test/`を自動検出し、`rigor init`は見つかったルートを書き出します。
- **[inference]** `Integer#to_s`が`decimal-int-string`として型付けされ、`Float#to_s`はレシーバーが有限と証明された場合は`numeric-string`、それ以外の場合は`non-empty-string`として型付けされるようになり、以前はどちらも素の`String`へ広げられていました（[#1001](https://github.com/rigortype/rigor/pull/1001)）。
- **[docs]**新しい型仕様トピック[グローバル変数](../type-specification/global-variables/)が、グローバル変数の型の由来、各特殊変数のスコープ、およびRigorがイディオムによって読み取る型をどの証拠が変えるかを述べています（[#1478](https://github.com/rigortype/rigor/pull/1478)）。
- **[docs]** [DeepWiki](https://deepwiki.com/rigortype/rigor)ページが保守されたアウトラインから生成されるようになり、推測する代わりに拘束力のある仕様とプロジェクト自身の用語に従うようになりました（[#1460](https://github.com/rigortype/rigor/pull/1460)）。

### 変更

- **[rigor sig-gen]** **破壊的変更:** `rigor sig-gen`がデフォルトで`# @rbs` / `#:`によってインライン宣言されたメソッドを`sig/`に書き出すようになり、`sig/`宣言がインラインのものと食い違う場合、`--write`は両者が一致するか`--overwrite`が置き換えるまで終了コード1で拒否します（[#1422](https://github.com/rigortype/rigor/pull/1422)）。
  - Steepが同じアノテーションを読み取るプロジェクト（`signature "sig"`の横の`inline: true`）は`.rigor.yml`に`sig_gen: { inline_declared: skip }`を設定しないと、Steepがコピーされた各メソッドを`DuplicatedMethodDefinition`として報告します。
  - `--print`、`--diff`、`--write`、`--check`のうち2つを組み合わせると、最後のフラグが黙って勝つ代わりに終了コード64の使用法エラーになります。
- **[plugins/rigor-rbs-inline]** `sig/`とインラインの両方で宣言されたメソッドが比較されるようになり、より精密な宣言が束縛され、証明された矛盾は`sig/`行で新しい`rbs.contradicting-signature`エラーを報告します（[#1428](https://github.com/rigortype/rigor/pull/1428)）。
  - インラインの`:asc | :desc`に対する`sig/`の`Symbol`のようなリファインメントのペアは診断なしでインライン側を束縛し、絶対的に書かれたコアまたはstdlibクラスのみが2つの型を互いに素と証明します。
  - **アップグレード注記:**以前はinfoだった矛盾ペアが`rigor check`を失敗させるようになり、より精密なインラインパラメータ型が古い`sig/`型では受け入れられていた新しい呼び出しサイトエラーを表面化させる可能性があります。
- **[plugins]** `load-error`やrigor-activerecordのmissing-schema通知などプラグインのプロジェクト全体の開示が、解析ファイルごとや`--workers`ワーカーごとではなく実行あたり1回`.rigor.yml:1:1`で報告されるようになりました（[#1054](https://github.com/rigortype/rigor/pull/1054)、[#1062](https://github.com/rigortype/rigor/pull/1062)）。
  - **アップグレード注記:**古いファイル位置で記録されたベースライン行は一致しなくなり新規として表面化するため、またプラグインの`load-error`行のようなwarningレベル行は`--fail-on=warning`を失敗させるため、`rigor baseline regenerate`を実行してください。
  - rigor-rails-i18nのビューテンプレート診断は自身のファイルを維持し、新しい`Plugin::Base#emit_once`チャネルを通じて`--workers N`下でも1回だけ報告され、ベースラインの変更は不要です（[#1067](https://github.com/rigortype/rigor/pull/1067)）。
- **[engine]** `$_`はフレームローカルとなり、Ruby自身のものであるとRigorが証明できる`gets`条件が`while $stdin.gets`および暗黙selfの`while gets`の双方でループ内を`String`、ループ後を`nil`にナローイングします（[#1405](https://github.com/rigortype/rigor/pull/1405)、[#1449](https://github.com/rigortype/rigor/pull/1449)）。
  - `while`本体がローカル変数を再代入しない場合でも条件のナローイングを読み取るようになり、`while (line = STDIN.gets); line.chomp; end`が偽の`call.possible-nil-receiver`を報告しなくなりました。
  - `self`のリーダーがRubyで書かれうることをファイルが示す箇所では暗黙selfナローイングは辞退され、暗黙selfの`readline`はまだナローイングしません（[#1458](https://github.com/rigortype/rigor/issues/1458)）。
- **[engine]** `$!`と`$@`が`rescue`節内でrescueされた例外とそのバックトレースとして読み取られ、`$?`と`Process.last_status`がバッククォートコマンド、`system`、またはブロッキング`Process.wait`の後に`Process::Status`として読み取られるようになりました（[#1425](https://github.com/rigortype/rigor/pull/1425)、[#1438](https://github.com/rigortype/rigor/pull/1438)）。
  - `Process.last_status`が`call.undefined-method`を報告しなくなりました。
  - ファイルが`WNOHANG` waitまたは`waitall`も実行する場合、あるいはrescueがサブプロセスに割り込みうる場合、`$?`は`nil`になりうるままになります。
- **[inference]**コアまたはstdlibクラスをサブクラス化するRubyクラスがそのクラスのシグネチャに対して継承呼び出しを解決するようになり、`class MyError < StandardError`が`message`を未型付けのままにする代わりに`String`として読み取るようになりました（[#1131](https://github.com/rigortype/rigor/pull/1131)）。
- **[inference]** `tap`、`then`、`yield_self`がブロックを厳密に1回実行するため、正常に完了しないブロックは呼び出しの型にレシーバーを残さなくなりました（`[1, 2].tap { raise "x" }`は`bot`）（[#1105](https://github.com/rigortype/rigor/pull/1105)）。
- **[rigor check]** 3つのファイルごとメモキャッシュが実行の残りの間すべての解析ファイルの発見インデックスを固定しなくなったため、大規模プロジェクトの解析が大幅に少ないメモリしか保持しなくなりました（[#1133](https://github.com/rigortype/rigor/pull/1133)、[#1136](https://github.com/rigortype/rigor/pull/1136)）。
  - このリポジトリ自身の`lib`と`plugins`上では28.7 MBと56.9 MBを保持していましたが、診断結果は変わりません。
- **[testing]** `Rigor::Testing.dump_type`と`assert_type`が`[A] (…, A value) -> A`を宣言するようになり、ヘルパーの結果が再び読み取られるときにプローブされた値が型を維持するようになりました（[#1171](https://github.com/rigortype/rigor/pull/1171)）。
- **[plugin contract]** `Plugin::ProtocolContract`、`Plugin::AdditionalInitializer`、エフェクト行クラスなどプラグインAPIの値クラスが同梱の`sig/`で宣言され、それらを返すマニフェストおよびレジストリリーダーが`untyped`ではなく実際の型を持つようになりました（[#1174](https://github.com/rigortype/rigor/pull/1174)、[#1180](https://github.com/rigortype/rigor/pull/1180)、[#1185](https://github.com/rigortype/rigor/pull/1185)、[#1186](https://github.com/rigortype/rigor/pull/1186)、[#1190](https://github.com/rigortype/rigor/pull/1190)）。
  - `Rigor::Plugin.unregister!`と`Plugin::Base.node_file_context`は戻り値が付随的であったため`-> void`を宣言するようになりました（[#1169](https://github.com/rigortype/rigor/pull/1169)）。

### 修正

- **[engine]**正規表現マッチ後の`$~` / `$1`ナローイングが、どの呼び出しが実際にそれらのグローバルを再束縛しうるかに従うようになり、マッチと読み取りの間のRuby定義メソッドへの呼び出しやリテラル引数検索でそれが落ちなくなりました（[#1374](https://github.com/rigortype/rigor/pull/1374)、[#1378](https://github.com/rigortype/rigor/pull/1378)）。
  - Rubyがそれらのグローバルをメソッドと共有するため、ブロック内または同一メソッド内で作られたlambda内のマッチは外側のナローイングを落とします（[#1370](https://github.com/rigortype/rigor/pull/1370)）。
  - `Thread.new`、`Fiber.new`、`Ractor.new`に渡されたブロックは独自の特殊変数スロットを持ち、外側のナローイングを読み取りも落としもしません（[#1392](https://github.com/rigortype/rigor/pull/1392)）。
  - `u !~ re`、`u.start_with?(/re/)`、`u.send(:=~, re)`、および引数内のマッチする呼び出しはRubyどおりそれを落とします（[#1378](https://github.com/rigortype/rigor/pull/1378)）。
  - `when /(x)/`アームや`&&`の右オペランドなどより少ないグループを持つ後続のマッチは先行する`$2`、`$3`を落とし、名前付きグループも持つパターン内の通常のグループはキャプチャとして数えられなくなりました（[#1385](https://github.com/rigortype/rigor/issues/1385)、[#1471](https://github.com/rigortype/rigor/issues/1471)、[#1470](https://github.com/rigortype/rigor/pull/1470)）。
- **[engine]**真偽性、`nil?`、`&.`、クラスガードがローカル変数と同様にグローバル変数と定数の読み取りもナローイングするようになり、`return unless $sep; $sep.length`や`$stdout.is_a?(StringIO) ? $stdout.string : nil`が報告されなくなりました（[#1429](https://github.com/rigortype/rigor/issues/1429)、[#1453](https://github.com/rigortype/rigor/pull/1453)）。
  - ナローイングはプロジェクトメソッド、ブロック、ループの次の周回、`const_set`などグローバル変数や定数を再束縛するコードが実行されうる箇所で解除され、コアおよび標準ライブラリの呼び出しでは維持されます。
  - 対象がリテラルでない限り、レシーバーの型が保持できないクラスを指す`when`または`in`節が`flow.unreachable-clause`によって報告されなくなりました。
- **[engine]** `$VERBOSE = true`や`$stdout = StringIO.new`のようなインタプリタが設定するグローバル変数への書き込みが、宣言された型を置き換える代わりに広げるようになり、`warn "x" if $VERBOSE`が常に真として報告されなくなりました（[#1433](https://github.com/rigortype/rigor/pull/1433)）。
- **[effects]**メソッド内の`$_`または`$~`への書き込みと`$@`の読み取りがグローバルエフェクトとして数えられなくなり、それを行う`%a{pure}`メソッドが`effect.envelope-exceeded`を報告しなくなりました（[#1442](https://github.com/rigortype/rigor/pull/1442)）。
- **[inference]**キャプチャされたローカル変数、インスタンス変数、クラス変数、またはグローバル変数を再束縛するブロックの結果が最初の反復の値から型付けされなくなり、カウンタやフラグに対する一連の偽のalways-truthyおよびalways-falsey報告が閉じられました（[#1204](https://github.com/rigortype/rigor/pull/1204)、[#1206](https://github.com/rigortype/rigor/pull/1206)、[#1210](https://github.com/rigortype/rigor/pull/1210)、[#1225](https://github.com/rigortype/rigor/pull/1225)）。
  - `@count = 0; items.each { @count += 1 }; puts "empty" if @count == 0`、保存されたコールバックが設定するフラグ、および`xs.all? { seen += 1; seen == 1 }`が畳み込まれなくなりました。
  - 未型付けのレシーバーおよび`Enumerable`をincludeするプロジェクトクラスに対しても同様です（[#1420](https://github.com/rigortype/rigor/pull/1420)）。
  - そのようなクラスが呼び出し後もブロックの再束縛を保持するようになったため、コレクションが空のときに`nil`のままになるローカル変数が新たに`call.possible-nil-receiver`を報告することがあります。
- **[inference]**キャプチャされた配列またはハッシュに格納またはミューテートするブロックやループ本体がそれをループ前の内容として読み取らなくなり、カウントイディオム`h[k] = h[k] + 1`や`depth.last`チェック後の`depth << tl`が偽の報告を引かなくなりました（[#1203](https://github.com/rigortype/rigor/pull/1203)、[#1207](https://github.com/rigortype/rigor/pull/1207)、[#1224](https://github.com/rigortype/rigor/pull/1224)、[#1249](https://github.com/rigortype/rigor/pull/1249)、[#1441](https://github.com/rigortype/rigor/pull/1441)）。
  - 再代入もするローカル変数を格納するブロック（`total += x; out << total`）がブロック前からのローカル変数の値を記録しなくなりました（[#1221](https://github.com/rigortype/rigor/pull/1221)）。
  - 別の複数文ブロック内にネストされたブロックや後の反復でのみ再代入されるキャプチャ済みコレクションでも同様です（[#1213](https://github.com/rigortype/rigor/pull/1213)、[#1244](https://github.com/rigortype/rigor/pull/1244)、[#1254](https://github.com/rigortype/rigor/pull/1254)）。
- **[inference]** `h[k] += v`、`h[k] ||= v`、`h[k] &&= v`が格納する値として型付けされ現れる場所すべてでコレクションを広げるようになり、`words.map { |w| counts[w] += 1 }`が`[1, 1, 1]`にならなくなりました（[#1202](https://github.com/rigortype/rigor/pull/1202)、[#1205](https://github.com/rigortype/rigor/pull/1205)、[#1236](https://github.com/rigortype/rigor/pull/1236)）。
  - コア`Hash`または`Array`上の`if (h[k] &&= v)`は、存在しないスロットが書き込みを`nil`にするため偽の`flow.always-truthy-condition`を引かなくなりました。
  - `for`ターゲット、`rescue =>`ターゲット、多重代入（`for h[:a] in xs`、`h[:a], z = 1, 2`）を通じたストアが`h[:a] = x`と同様にコレクションを広げます（[#1209](https://github.com/rigortype/rigor/pull/1209)、[#1211](https://github.com/rigortype/rigor/pull/1211)）。
- **[inference]** `find`などのブロック内の1行メモ化`cache[:first] ||= e`が後の実行のスロットを空として読み取らなくなり、`find`が定数に畳み込まれなくなりました（[#1331](https://github.com/rigortype/rigor/pull/1331)）。
- **[inference]** `map!`、`transform_values!`、`merge!`、ブロック形式`fill`など格納内容を明示しない引数のインプレースミューテータが書き換えるコレクションを広げるようになり、`a = [1]; a.map!(&:to_s); a.first.upcase`が`call.undefined-method`を報告しなくなりました（[#1277](https://github.com/rigortype/rigor/pull/1277)）。
  - ミューテータがレシーバーまたは引数として使われた場合（`b.push(2).size`）、グローバル変数・クラス変数・`it`上、混合`Array | Hash`ローカル変数上、および書き換えられた非空コレクション上の`map`結果にも同じワイドニングが適用されます（[#1261](https://github.com/rigortype/rigor/pull/1261)、[#1269](https://github.com/rigortype/rigor/pull/1269)、[#1294](https://github.com/rigortype/rigor/pull/1294)、[#1296](https://github.com/rigortype/rigor/pull/1296)）。
  - `delete_prefix!`、`encode!`、`setbyte`その他テーブルから漏れていたStringミューテータの後で文字列リテラルが値を保持しなくなり、`Hash#shift`は`delete`と同様に広げられます（[#1253](https://github.com/rigortype/rigor/pull/1253)、[#1270](https://github.com/rigortype/rigor/pull/1270)）。
- **[inference]**ファイルがミューテートするハッシュまたは配列を保持する定数またはクラス変数がリテラル内容として読み取られなくなり、それに対する比較もそれを返すメソッドも元の値に対して判定されなくなりました（[#1291](https://github.com/rigortype/rigor/pull/1291)、[#1419](https://github.com/rigortype/rigor/pull/1419)）。
- **[inference]** `initialize`のみが`nil`に設定するインスタンス変数からコピーされたローカル変数が、`r = @name; r << "!"; r.size`のようにインプレースでミューテートされた後に偽の`call.possible-nil-receiver`を報告しなくなりました（[#1396](https://github.com/rigortype/rigor/pull/1396)）。
- **[inference]** `next`または`break`でブロックやループを抜けるパス上、あるいは`retry`の前に再代入されたローカル変数が、その値をブロック、ループ、または`begin`の先へ引き継ぐようになりました（[#1215](https://github.com/rigortype/rigor/pull/1215)、[#1248](https://github.com/rigortype/rigor/pull/1248)、[#1259](https://github.com/rigortype/rigor/pull/1259)）。
  - `found = nil; xs.each { |x| if x > 1; found = x; break; end }`が`if found`を常に偽に畳み込まなくなり、リトライカウンタ`tries += 1; raise "boom" if tries < 3`が報告されなくなりました。
- **[inference]**呼び出しのレシーバーまたは引数、リテラル、式展開の内部で書き込まれた変数がその後のコードに到達するようになり、後の引数が前の引数の残したスコープから型付けされるようになりました（[#1250](https://github.com/rigortype/rigor/pull/1250)、[#1310](https://github.com/rigortype/rigor/pull/1310)）。
  - `puts(b.unshift("s"), b.first.upcase)`がIntegerに対する`call.undefined-method`を報告しなくなり、`(buf ||= []) << x`が`buf`を広げます。
- **[inference]**外側のローカル変数と名前を共有するブロックまたはlambdaパラメータがそのローカル変数として読み書きされなくなり、Rigorがインプレースで評価しないブロック内も含まれます（[#1245](https://github.com/rigortype/rigor/pull/1245)、[#1279](https://github.com/rigortype/rigor/pull/1279)）。
- **[inference]**ブロック内の`return`が外側のメソッドの戻り値型に属する一方でlambdaまたは`define_method`本体内の`return`は属さなくなり、`rigor sig-gen`が`@m.synchronize { return nil if flag; 1 }`に対して`-> (1 | nil)`を提案するようになりました（[#1250](https://github.com/rigortype/rigor/pull/1250)、[#1390](https://github.com/rigortype/rigor/pull/1390)）。
- **[inference]**非タプル`Array[T]`、ユニオン右辺値、`to_ary`のない値、インスタンス変数ターゲットに対して、分解代入が各スロットを`Dynamic[top]`ではなく要素型に束縛するようになりました（[#1103](https://github.com/rigortype/rigor/pull/1103)、[#1104](https://github.com/rigortype/rigor/pull/1104)、[#1114](https://github.com/rigortype/rigor/pull/1114)）。
  - `a, b = 1`はRubyの`[1]`として束縛され、`nil`になりうるスロットや`MAP[key]`のような検索に対する`v == nil`ガードが`flow.always-truthy-condition`を報告しなくなりました。
  - `_2`以降を参照するブロックが`|a, b|`と同様にyieldされた配列を自動splatするようになり、Rigorが分解できない値の自動splatは各位置を`Dynamic[top]`に束縛します（[#1112](https://github.com/rigortype/rigor/pull/1112)、[#1128](https://github.com/rigortype/rigor/pull/1128)）。
  - `k, v = pairs.first`のように楽観的にnilフリーな読み取りから分解された値が非nilと証明済みとして扱われなくなりました（[#1295](https://github.com/rigortype/rigor/pull/1295)）。
- **[inference]** `case/in`のパターン名が`Dynamic[top]`ではなく対象の型に対して束縛されるようになり、`else`のない`case/in`が束縛した名前を`nil`になりうるものにしなくなりました（[#1164](https://github.com/rigortype/rigor/pull/1164)）。
- **[inference]** RBSの戻り値型が`self`であるメソッドがレシーバーの型引数を保持し、レシーバーを受け取るブロックパラメータが同じ型を束縛するようになり、`ints.tap { |a| }`が`Array[Integer]`を束縛し`ints.freeze.first`が`Integer`になりました（[#1096](https://github.com/rigortype/rigor/pull/1096)、[#1130](https://github.com/rigortype/rigor/issues/1130)、[#1159](https://github.com/rigortype/rigor/pull/1159)）。
- **[inference]**述語ガードが、三項演算子引数や`x.finite? && x`など値として使われる条件式または`&&` / `||`式を、文として書かれた同じガードと同様にナローイングするようになりました（[#1015](https://github.com/rigortype/rigor/pull/1015)、[#1020](https://github.com/rigortype/rigor/pull/1020)、[#1024](https://github.com/rigortype/rigor/pull/1024)）。
- **[inference]** `hash[key]`のような楽観的にnilフリーな読み取りに対する`x.nil?`、`!x`、`x == nil`が定数ではなく`bool`を返すようになり、読み取りがローカル変数を経由した場合でも`!h[k].nil?`で終わるヘルパーが呼び出し元のガードを常に真にしなくなりました（[#1172](https://github.com/rigortype/rigor/issues/1172)、[#1176](https://github.com/rigortype/rigor/pull/1176)、[#1401](https://github.com/rigortype/rigor/pull/1401)）。
- **[inference]** Rubyは`recv`がnilでないときにのみ`recv&.m(...)`の引数とブロックを実行するため、それらが`nil`を除いた`recv`を読み取るようになり、`klass&.new(klass.flag? ? 1 : nil)`が偽の`call.possible-nil-receiver`を報告しなくなりました（[#1468](https://github.com/rigortype/rigor/issues/1468)、[#1479](https://github.com/rigortype/rigor/pull/1479)）。
- **[inference]**同じアリティのタプルまたは同じ形状のハッシュシェイプのユニオンが別のアームにすでに含まれるアームを落とすようになり、ガード後の合流が同じ集合の3通りの表現ではなく`[Float, String]`となるようになりました（[#1006](https://github.com/rigortype/rigor/pull/1006)）。
- **[inference]**ユニオンレシーバーまたは`nil`を越えてナローイングされた`T?`上のメソッド呼び出しが各メンバー上でディスパッチして結果を合流するようになり、`params[:key].present?`が`Dynamic[top]`にならず解決されるようになりました（[#1129](https://github.com/rigortype/rigor/pull/1129)）。
- **[inference]** `include Enumerable`や`include Comparable`などプロジェクトクラスのRBS既知モジュールの`include`がそのモジュールのメソッドを`Dynamic[top]`にならず解決するようになりました（[#1173](https://github.com/rigortype/rigor/issues/1173)、[#1178](https://github.com/rigortype/rigor/pull/1178)）。
  - クラスのモジュールがRubyの順序で探索されるようになり、後の`include`が前のものに勝ちます。
- **[inference]** `Module#prepend`がモジュールをクラスの前に配置するようになり、モジュールがオーバーライドするメソッドが実際に実行されるものとして型付けされ、その`super`がクラス自身の定義に到達するようになりました（[#1165](https://github.com/rigortype/rigor/pull/1165)）。
- **[inference]**モジュールの`using`が有効な箇所で`refine X do … end`ブロック内に定義されたメソッドが`call.undefined-method`を報告しなくなり、refineブロックは`X`のインスタンスを`self`として見ます（[#1120](https://github.com/rigortype/rigor/issues/1120)、[#1424](https://github.com/rigortype/rigor/pull/1424)）。
- **[inference]** `define_method`ブロック内や`Struct.new … end.freeze`表記を含め、暗黙のself呼び出しが同名のトップレベル`def`より先にクラス自身のメンバー、プラグイン提供メンバー、または`Struct`メンバーを束縛するようになりました（[#1030](https://github.com/rigortype/rigor/pull/1030)、[#1035](https://github.com/rigortype/rigor/pull/1035)、[#1063](https://github.com/rigortype/rigor/pull/1063)）。
- **[inference]** `**h`付きで呼び出されたメソッドや`...`転送経由で到達したメソッドが、`Dynamic[top]`パラメータで本体を解析する代わりにそれらの呼び出しサイトからパラメータを束縛するようになりました（[#1125](https://github.com/rigortype/rigor/issues/1125)、[#1166](https://github.com/rigortype/rigor/pull/1166)）。
- **[inference]** `H ||= x`や`Conf::H += x`のような定数の複合書き込みが格納する値として型付けされ、別ファイルもその定数を束縛している場合はuntypedになりうるものとして型付けされるようになりました（[#1243](https://github.com/rigortype/rigor/pull/1243)、[#1276](https://github.com/rigortype/rigor/pull/1276)）。
- **[inference]**名前空間内の定数読み取りが外側の定数へフォールスルーする代わりに、Rubyどおり別ファイルがそこに代入する同名の定数で停止するようになりました（[#1290](https://github.com/rigortype/rigor/issues/1290)、[#1301](https://github.com/rigortype/rigor/pull/1301)）。
- **[inference]** 1つのクラスの2つの宣言が祖先名を異なるプロジェクトクラスに解決したとき、Rigorは誤った`call.wrong-arity`を報告する代わりに辞退するようになりました（[#1029](https://github.com/rigortype/rigor/pull/1029)）。
- **[inference]** `attr_writer`または`attr_accessor`がそのインスタンス変数への書き込みとして数えられるようになり、アクセサ経由で注入され`initialize`で`nil`に設定されたインスタンス変数が偽の`flow.always-truthy-condition`やnil receiverを報告しなくなりました。@bash0C7に感謝します！（[#541](https://github.com/rigortype/rigor/issues/541)、[#1409](https://github.com/rigortype/rigor/pull/1409)）
  - ライターは何でも代入できるため、`rigor sig-gen`はアクセサに裏付けられたリーダーやライターを`sig.skipped.untyped-return`としてスキップするようになりました。
  - RBSで宣言されライターのみのインスタンス変数を返すリーダーは、RBSのattr型が使われるまで`def.return-type-mismatch`を報告することがあります（[#1406](https://github.com/rigortype/rigor/issues/1406)）。
- **[inference]**メソッドがどの順序で書かれていても、インスタンス変数の`||=`、`&&=`、演算子書き込みがクラスの他メソッドでその型をシードするようになりました（[#1175](https://github.com/rigortype/rigor/issues/1175)、[#1179](https://github.com/rigortype/rigor/pull/1179)、[#1343](https://github.com/rigortype/rigor/pull/1343)）。
- **[inference]**目に見える形で何も代入されていない変数上の`||=`や`&&=`がRubyが返さない場合に右辺を値として取らなくなり、`@settings ||= raise("boot first")`が`bot`として読み取られなくなりました（[#1338](https://github.com/rigortype/rigor/pull/1338)、[#1340](https://github.com/rigortype/rigor/pull/1340)）。
  - `rigor sig-gen`はそのようなリーダーに`-> bot`を宣言しなくなり、唯一の書き込みが`@token &&= "refreshed"`であるアクセサにリテラルライター型も宣言しなくなりました。
- **[inference]** Rubyのコア数値間の算術がRubyの返すクラスとして型付けされるようになり、`Rational + Float`は`Float`、`Integer % Float`は`Float`、`Float * Complex`は`Complex`となりました（[#1348](https://github.com/rigortype/rigor/pull/1348)）。
  - 未型付けの`v`に対する`Float(v)`のようにクラスのみがわかっている引数がそのクラスのオーバーロードを選択するようになりました（[#1354](https://github.com/rigortype/rigor/pull/1354)）。
  - `Rational * Float`や`setbyte`のようにRBS型変数に上限があるメソッドが、引数のリテラルとして型付けされなくなりました（[#1355](https://github.com/rigortype/rigor/pull/1355)）。
- **[inference]**引数が`nil`になりうる未知の値である呼び出しが`nil`の場合のみで選ばれたオーバーロードに解決されなくなり、`/re/.match?(value)`が常に`false`として型付けされなくなりました（[#1022](https://github.com/rigortype/rigor/pull/1022)）。
- **[inference]** `Integer#to_s(8)` / `#to_s(16)`と裸の16進・8進数字キャプチャが、`0o` / `0x`プレフィックスをどちらも持たない`octal-int-string` / `hex-int-string`ではなく`non-empty-string`として型付けされるようになりました（[#1013](https://github.com/rigortype/rigor/pull/1013)）。
- **[inference]** `**splat`エントリーを持つハッシュリテラルがsplatされたキーと値を含めるようになり、ハッシュシェイプの計算キー読み取りが宣言されていないキーに対して`nil`を含めるようになりました（[#1252](https://github.com/rigortype/rigor/pull/1252)、[#1278](https://github.com/rigortype/rigor/pull/1278)）。
  - そのような読み取りを束縛してメソッドを呼び出すと、`String#[]`読み取りと同様に`call.possible-nil-receiver`が報告されるようになります。
  - `default=`や`default_proc=`が設定されたリテラルハッシュは存在しないキーを`nil`として読み取らなくなりました（[#1280](https://github.com/rigortype/rigor/pull/1280)）。
- **[inference]**マッピングハッシュ付き`transform_keys`がキー型にマッピングの値を含めるようになり、既知キーハッシュ上の`transform_values!` / `transform_keys!`がRubyの生成しないシェイプに畳み込まれなくなりました（[#1212](https://github.com/rigortype/rigor/pull/1212)、[#1247](https://github.com/rigortype/rigor/pull/1247)）。
  - `rbs` 3.x系の下で、`transform_keys`が偽の`call.wrong-arity`なしに置換ハッシュを受け入れるようになりました（[#1266](https://github.com/rigortype/rigor/pull/1266)）。
- **[inference]**ブロックがすべてのエントリーを落としても`Hash#select`、`#filter`、`#reject`がHashとして型付けされ、`Set`または`Range`上のフィルタはRubyが返すArrayとして型付けされるようになりました（[#1263](https://github.com/rigortype/rigor/issues/1263)、[#1265](https://github.com/rigortype/rigor/pull/1265)）。
- **[inference]**配列・範囲リテラルおよび任意のEnumerable上で、フォールバック付きで呼び出された`find`と`detect`が要素に一致しないとき`nil`ではなくフォールバックを返すようになりました（[#1242](https://github.com/rigortype/rigor/pull/1242)、[#1274](https://github.com/rigortype/rigor/pull/1274)）。
  - パターンを与えられた`all?`、`any?`、`none?`がRubyが無視するブロックの答えに畳み込まれなくなりました。
- **[inference]** `Enumerable#sum`、`inject`、`Enumerator.produce`がブロックのリテラルを結果として取らなくなり、`[1, 2].each.sum(0.0)`は`Float`、`h.sum(0) { |_k, v| v }`は`Integer`になりました（[#1273](https://github.com/rigortype/rigor/pull/1273)、[#1293](https://github.com/rigortype/rigor/pull/1293)、[#1303](https://github.com/rigortype/rigor/pull/1303)）。
- **[inference]**非空配列または範囲リテラル上のブロック付き`min_by` / `max_by`が結果に`nil`を追加しなくなりました（[#1391](https://github.com/rigortype/rigor/pull/1391)）。
- **[inference]**最後のスライスが短くなりうるためブロックなしの`each_slice(2)`が`Array[T]`スライスをyieldするようになり、ブロック形式は`void`ではなくレシーバーを返すようになりました（[#1115](https://github.com/rigortype/rigor/pull/1115)）。
- **[inference]** `Enumerator::Lazy`チェーンがクラスと要素型を維持するようになり、`.force`、`.eager`、`.first(n)`がundefined methodを報告しなくなりました（[#1163](https://github.com/rigortype/rigor/pull/1163)）。
- **[inference]**本体で`StopIteration`を送出しうるため、`loop { out << e.next }`が`bot`ではなく`untyped`を返すようになりました（[#1113](https://github.com/rigortype/rigor/pull/1113)）。
- **[inference]** `IO`、`File`、`StringIO`上の`each_with_index`、`map`、その他の先行評価Enumerableメソッドに渡されたブロックが`each_line`と同様にループ本体として再ナローイングされるようになりました（[#1308](https://github.com/rigortype/rigor/pull/1308)）。
  - そのようなブロック内で書き込まれたローカル変数が呼び出し後にuntypedになる代わりに型を維持するようになり、真の`call.possible-nil-receiver`がそれに続きうるようになりました。
- **[rbs]**実行時どおり`StringIO`が`Enumerable[String]`になり、`StringIO.new(s).map`および残りのEnumerableが`call.undefined-method`を報告しなくなりました（[#1307](https://github.com/rigortype/rigor/pull/1307)）。
- **[inference]** `arr[i, n] = other`と`arr[range] = other`が`other`自身ではなく`other`の要素を配列の要素型に追加するようになりました（[#1140](https://github.com/rigortype/rigor/issues/1140)、[#1142](https://github.com/rigortype/rigor/pull/1142)）。
- **[rigor check]** `non-empty-array[T]`、`non-empty-hash[K, V]`、`non-zero-int`オーバーライドが、`[1, 2, 3]`や`xs.size + 1`のように空やゼロになりえない値に対して型の不一致を報告する代わりに受け入れるようになりました（[#1255](https://github.com/rigortype/rigor/pull/1255)）。
- **[rigor check]** `**splat`エントリーを持つハッシュリテラル、キーごとに埋められた`Hash.new`、`Hash[Symbol, untyped]`、および`rigor-dry-schema`の結果が、満たしうるRBSレコード型に対して報告されなくなりました（[#1275](https://github.com/rigortype/rigor/pull/1275)、[#1404](https://github.com/rigortype/rigor/pull/1404)）。
- **[rigor check]** `sig/`が未型付けのパラメータリスト`(?)`で宣言するメソッドが内部解析エラーでファイル全体を失敗させなくなりました（[#1434](https://github.com/rigortype/rigor/pull/1434)）。
- **[rigor check]**逐次解析にフォールバックする`--workers N`実行が、合成名前空間、適合性、定義構築の行を落とす代わりに通常の逐次実行と同じ行を報告するようになりました（[#1201](https://github.com/rigortype/rigor/pull/1201)）。
- **[rigor check]**オプトインのRactorワーカープール（`RIGOR_POOL_BACKEND=ractor`）が`Ractor::IsolationError`でワーカーを失ったり各自の中で`Gemfile.lock`依存関係発見を無効化したりしなくなりました（[#1061](https://github.com/rigortype/rigor/pull/1061)、[#1068](https://github.com/rigortype/rigor/pull/1068)）。
- **[cache]**ソースチェックアウトからのウォーム`rigor check`が、エンジン編集後に以前のビルドのインラインRBS合成、プラグインキャッシュ値、RBS由来テーブルを返さなくなり、`--no-cache`実行と一致するようになりました（[#1012](https://github.com/rigortype/rigor/pull/1012)、[#1031](https://github.com/rigortype/rigor/pull/1031)）。
- **[plugins/rigor-rbs-inline]** RBS型が入るべき箇所に書かれたRigorリファインメント名が誤解を招く「duplicate declaration」メッセージの背後でクラス全体を劣化させなくなり、パース不能な`#:`アノテーションが破棄される代わりに報告されるようになりました（[#1005](https://github.com/rigortype/rigor/pull/1005)）。
- **[plugins/rigor-rbs-inline]**メソッド型と同じ行にある`%a{…}`アノテーション（`#: %a{…} () -> String`）がrbs自身のインラインパーサーやSteepと同様に両方を適用するようになりました（[#1018](https://github.com/rigortype/rigor/pull/1018)）。
- **[plugins/rigor-rbs-inline]** `T`がパースできない`# @rbs name: T`アノテーションおよびgemが認識しない`@rbs`プレフィックス付きタグが、黙って無視される代わりに`source-rbs-annotation-not-honoured`として報告されるようになりました（[#1023](https://github.com/rigortype/rigor/pull/1023)）。
- **[rigor sig-gen]**宣言された戻り値が`untyped`であるメソッドやプロジェクトの型エイリアスで表記されたメソッドが、消えたり誤って提案されたりする代わりに正しい`tighter-return`提案を得るようになりました（[#1000](https://github.com/rigortype/rigor/pull/1000)）。
- **[rigor sig-gen]** `tighter-return`提案が宣言されたパラメータ、アノテーション、可視性を保持して戻り値のみを変更するようになり、`--write --overwrite`が`def m: (Integer x) -> Numeric`を`(untyped) -> Integer`に書き換えなくなりました（[#1436](https://github.com/rigortype/rigor/issues/1436)、[#1483](https://github.com/rigortype/rigor/pull/1483)）。
  - 宣言された`initialize`が`[new]`としてリストされなくなり、複数のオーバーロードを持つメンバーや`alias`で宣言されたメンバーにはそれらをマージ・誤読する提案の代わりに提案を出さなくなりました。
- **[effects]** `Const.new`呼び出しがそのクラスの`#initialize`に解決されるようになり、コンストラクタのラベルが呼び出し元に到達して`%a{pure}`を差し控えることがなくなりました（[#1042](https://github.com/rigortype/rigor/pull/1042)）。
- **[effects]**メソッド、`include`、`prepend`がRubyが定義するクラスの側に帰属されるようになり、`class << self`内の`define_method`はクラスメソッドとなり、そこでの`include`はインスタンス呼び出し元に到達しなくなりました（[#1316](https://github.com/rigortype/rigor/pull/1316)、[#1320](https://github.com/rigortype/rigor/pull/1320)）。
  - `Class.new`、`Struct.new`、`other.class_eval`内や単一オブジェクト上に定義されたメソッドが外側のクラスの下に記録されなくなり、コミットされたエフェクトスナップショットの再生成が必要になる場合があります。
  - 特異側ミックスインから`new`を得るクラスが空のコンストラクタを持つものとして読み取られるようになり、`sig-gen`が`new`で作業を行う呼び出し元に`%a{pure}`を書き込めるようになりました（[#1322](https://github.com/rigortype/rigor/issues/1322)）。
- **[effects]** `Hash#compare_by_identity`、`#rehash`、`#shift`、`String#force_encoding`、その他のインプレースStringミューテータがレシーバーのミューテーションとして数えられ、新鮮な割り当てやコピーのミューテーションは`mutate.local`として読み取られるようになりました（[#1253](https://github.com/rigortype/rigor/pull/1253)、[#1270](https://github.com/rigortype/rigor/pull/1270)、[#1292](https://github.com/rigortype/rigor/pull/1292)）。
  - `new`は定数、`class`呼び出し、またはクラスメソッド内の`self`上でのみ新鮮な割り当てとして数えられるため、`user.posts.new`への書き込みは`unknown-ownership`汚染として読み取られます（[#1306](https://github.com/rigortype/rigor/pull/1306)）。
  - そのような呼び出しを行う`%a{pure}`メソッドは`effect.envelope-exceeded`を報告するようになり、コミットされたエフェクトスナップショットの再生成が必要になる場合があります。
- **[plugins/rigor-activesupport-core-ext]**同梱のActiveSupportオーバーレイが`Object#presence_in`、`#deep_dup`、`Enumerable#many?`、`Hash#with_defaults`、`Range#overlaps?`など約30個のコア拡張を追加宣言するようになり、それらへの呼び出しが`call.undefined-method`を報告しなくなりました（[#1326](https://github.com/rigortype/rigor/pull/1326)、[#1330](https://github.com/rigortype/rigor/pull/1330)、[#1334](https://github.com/rigortype/rigor/pull/1334)）。
  - 古い偽陽性を黙らせるためにプロジェクトの`sig/`でこれらのいずれかを宣言していた場合、重複がRigorのクラス構築を止めるためその宣言を削除してください。
  - `Hash#reverse_merge`と`#with_defaults`が結果にレシーバーのキーのみが含まれると主張しなくなり、`Hash#deep_dup`は`%a{pure}`とマークされなくなりました。
- **[plugins/rigor-activerecord]** `find`が呼び出される形式で型付けされるようになり、ブロック形式は`Post | nil`、2つ以上のidは`Array[Post]`、モデル自身の`self.find`はそのメソッドとして読み取られます（[#1321](https://github.com/rigortype/rigor/pull/1321)、[#1327](https://github.com/rigortype/rigor/pull/1327)、[#1328](https://github.com/rigortype/rigor/pull/1328)）。
  - 以前はモデルとして読み取られていたrelationのブロック形式`find`が`Post | nil`となるため、nilチェックなしで使用すると`call.possible-nil-receiver`が報告されます。
  - コントローラが複数レコードを返しうる呼び出しから代入したときに、rigor-actionpackがビューの`@ivar`を単一モデルとしてシードしなくなりました（[#1323](https://github.com/rigortype/rigor/pull/1323)）。
- **[plugins/rigor-activerecord]** enumに裏付けられたカラムの読み取りが、カラムのストレージ型ではなく`"active" | "archived"`のようにenumのキーとして型付けされるようになりました（[#1089](https://github.com/rigortype/rigor/issues/1089)、[#1161](https://github.com/rigortype/rigor/pull/1161)）。
- **[plugins/rigor-activerecord]** `user.posts`のような関連リーダー上の`delete_all(:nullify)`が偽の`call.wrong-arity`を報告しなくなりました（[#1312](https://github.com/rigortype/rigor/pull/1312)）。
- **[plugins/rigor-activerecord]** Active Recordライターが自身の持つエフェクトを運ぶようになり、関連ビルダーとプロキシライターは`mutate`、`insert`と`upsert`は`io.db.write`、先にクエリを実行するライターは`io.db.read`を運びます（[#1309](https://github.com/rigortype/rigor/pull/1309)、[#1314](https://github.com/rigortype/rigor/pull/1314)、[#1315](https://github.com/rigortype/rigor/pull/1315)）。
  - 独自の`sig/`で`ActiveRecord::Relation`上に`insert`、`insert!`、`upsert`を宣言していたプロジェクトは、両者が`RBS::DuplicatedMethodDefinitionError`として衝突するため削除してください。
- **[plugins]** `RIGOR_PLUGIN_ISOLATION=ruby_box`が4.0.7までのすべてのリリースを含む[Ruby Bug #22260](https://bugs.ruby-lang.org/issues/22260)の修正のないRuby上でクラッシュしなくなり、警告を出して設定された分離方式へフォールバックするようになりました（[#1345](https://github.com/rigortype/rigor/pull/1345)）。
- **[skills]**同梱のエージェントスキルが、素の`rigor diff`や`< 0.2.0`バージョンピンなど失敗するコマンドや古い助言を出さなくなりました（[#1222](https://github.com/rigortype/rigor/pull/1222)）。
- **[playground]**プレイグラウンドエディタでTabがインデントするようになり（フォーカスを外へ戻す方法も表示されます）、ダークテーマのカーソルが再び見えるようになりました（[#990](https://github.com/rigortype/rigor/pull/990)）。

[0.4.9]: https://github.com/rigortype/rigor/compare/v0.4.8...v0.4.9
[0.4.8]: https://github.com/rigortype/rigor/compare/v0.4.7...v0.4.8
[0.4.7]: https://github.com/rigortype/rigor/compare/v0.4.6...v0.4.7
[0.4.6]: https://github.com/rigortype/rigor/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/rigortype/rigor/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/rigortype/rigor/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/rigortype/rigor/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/rigortype/rigor/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/rigortype/rigor/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/rigortype/rigor/compare/v0.3.9...v0.4.0
