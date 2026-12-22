---
title: "ZRuby (tenderlove/zruby) の仕様と参照論文 — Rigor 型付けへの示唆"
description: "Imported from rigortype/rigor docs/notes/20261216-zruby-spec-and-papers-survey.md."
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261216-zruby-spec-and-papers-survey.md"
sourcePath: "docs/notes/20261216-zruby-spec-and-papers-survey.md"
sourceSha: "bb048e34ceb89649198b6603f4ce4f8729353c99842b98fd1516b8540e668f12"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-16T03:22:49+09:00"
sourceLanguage: "ja"
sidebar:
  order: 20267216
---

**Status:** research note, no design commitments.
**Date:** 2026-12-16。
**Sources surveyed:**

- リポジトリ[`tenderlove/zruby`](https://github.com/tenderlove/zruby)の`main`を、`3ef3627cc4e4ee36a1906f025940d052d4ae8fbd`（2026-12-15 09:21 -0800、PR #203のマージ）でshallow cloneして読んだ。読んだのは`README.md`、`docs/`の4本のPDFと`docs/c-extensions.md`の一覧、`src/frontend/`の型・SSA関連ファイル、`src/shape.zig`、`src/object.zig`の`Atom`と`TypeSet`。
- Issueは2026-12-16時点の全142件（open 87、closed 55）を`gh issue view --json body,comments`で本文・コメントまで取得し、論文・DOI・外部URLを検索した。PR 73件は本文の外部URLだけを走査した。論文の引用は見つからず、外部URLはAIレビューのバッジ、`femto/egg`、`claude.com`だけだった。
- 各論文の書誌はCrossref API（`api.crossref.org/works/<DOI>`）で照合した。アブストラクトは、ZRuby同梱のPDF、著者リポジトリのPDF、著者サイトのいずれかで本文を読んで確認した。

Rigor側の照合先として、`docs/adr/0-concept.md`、`docs/adr/1-types.md`（§ "Subtyping and Gradual Consistency Are Separate"、§ "Fact Stability and Mutation Effects"）、`docs/adr/4-type-inference-engine.md`（Slice 5）、`docs/adr/5-robustness-principle.md`、`docs/adr/58-ivar-field-typing.md`、`docs/adr/135-mutable-value-floor.md`、`docs/adr/140-overload-selection-by-reach.md`、`CONTEXT.md`、`docs/internal-spec/effect-summaries.md`、`lib/rigor/inference/closure_escape_analyzer.rb`を開いた。既存の論文レビュー3本（下記 §4.0）とは重複しないようにした。

---

## 1. ZRuby概要

- **何か:** Zigで書かれたRuby実装。パーサはPrism、GCはMMTkで、Ruby master（4.1）を対象とする。オブジェクトの関係と内部構造はCRubyに近い（[README § Description](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md)）。
- **動機と目標:**もともとはZJITに入れる前のコンパイラ技法を試す場として書かれた。今は「言語レベルのトレードオフ」、つまり言語機能の一部を手放して速度や実装の容易さを得るRuby実装を目標にしている。CRubyとの100% 互換は狙わず、よく使われるコードとイディオムへの高い互換を狙う。大規模アプリでの高速化は、大きなコンパイル単位のAOTと、動的コード向けの投機的JITの組み合わせで目指す（同README）。
- **アーキテクチャ（README § Architecture）:**
  - VMはレジスタ型のバイトコードインタプリタ。RTL命令は64 bit固定長で、レジスタは19本（割付可能16、scratch 3）。
  - コンパイラはPrism ASTからHIR（SSAのCFG）を作る。構築にはBraunらのSSA構築法を使う。最適化はHIR上で行い、レジスタ割付（Wimmerのlinear scan、lifetime holesあり）もHIR上で行う。その後LIRに下ろしてエンコードする。LIRからHIRに戻すlifterもある。
  - 型は「型lattice」と、組み込みクラスのRBSコメントから引く（`tool/gentypes/main.zig`がビルド時にRBSをパースして表を作る）。
- **状況:** README § Roadmapによると、CRubyの`btest`は既知の失敗7件を除いて通り、`ruby/spec`の約3,790ファイル中約2,970がCIで走る。CRubyより遅いことはREADME自身が認めている。ロードマップはPhase 1（互換性）、Phase 2（最適化コンパイラ: #13〜#19）、Phase 3（閉世界コンパイル #22、AOT #25、投機的JIT #26）、Phase 4（FFI、`ZRuby::Types.of`など）の4段。
- **開発体制:** PRはvouch済みの貢献者からしか受け付けない（README § Contributing）。Issueの大半（#29〜#131）は`ruby/spec`のディレクトリ別burn-downチケット。

## 2. 仕様・設計（型付けに関係する部分を中心に）

### 2.1 CRubyとの意図的な非互換（README § Incompatibilities with CRuby）

いずれも最適化のために言語の自由度を削る決定。

| 決定 | 内容 | 型・最適化への効き方 |
| --- | --- | --- |
| `eval` / `binding`の別名呼び出し禁止 | `alias my_eval eval`経由の呼び出しはエラー | ローカル変数を、CRubyができない形で最適化できる |
| 文字列エンコーディングはUTF-8とbinaryのみ | `force_encoding("Shift_JIS")`は拒否する | 文字列表現が単純になる |
| 文字列リテラルは既定でfrozen | `# frozen_string_literal: false`でオプトアウト | 不変性の事実 |
| `Time`は不変 | `Time#utc`などは新しいインスタンスを返す | 同上 |
| **RBSコメントを強制** | `#: (Integer) -> String`を可能ならコンパイル時に、無理なら実行時に検査する。失敗はrescueできないfatal error | 型注釈を「信頼できる事実」に昇格させる |
| **組み込みメソッドの再定義禁止** | `Integer#+`などはmonkey patchできない（`ZRUBY_RELAXED=1`で緩和） | 定数畳み込みと静的束縛の前提になる |
| `# @frozen` / `# @final` | `@frozen`はメソッド再定義を、`@final`はサブクラスでのoverrideや（クラスに付けた場合）継承を禁じる | 静的束縛（#13のlazy bind）の根拠になる |

### 2.2型lattice（`src/frontend/type_lattice.zig`、`src/object.zig`）

- **値の型は`TypeSet`:** atom集合（`fixnum`、`bignum`、`flonum`、`heap_float`、`symbol`、`nil`、`true_`、`false_`、`string`、`array`、`hash`、`object`など）と、クラス事実`Class = any | inexact(name) | exact(name)`の組（[`src/object.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/object.zig)の`Atom`と`TypeSet`）。合流点で`exact`が残るのは両側とも`exact`のときだけ（`Class.join`）。表現（atom）とクラス名を分けて持つので、ガードは実行時に`Value.atomOf`で同じ集合を検査できる。
- **RBSオーバーロードからの戻り値規則（`ReturnTable.get`）:**静的に束縛された呼び出しの戻り値を組み込みRBSから引く。ソース中のコメントは、引数のatomと重なるオーバーロードの戻り値を合わせるが、それが許されるのは、重なるオーバーロード群が各引数のatomを**すべて覆う**ときだけだとしている。覆わなければ、同じarityの全オーバーロードの戻り値を合わせる。コメントの理由は「最初の一致を取るのはunsound（`Array#*`は`(Integer) -> Array | (String) -> String`）」で、注釈にない経路（`coerce`や暗黙変換）を引数が通りうるからだという。
- **静的型エラーは「交わりが空」のときだけ（`checkTypes`）:** `checkdecl`の入力型と宣言型の交わりが空で、かつ入力型が ⊥ でないときにだけ、コンパイル時に`expected X, got Y`を出す。静的に束縛した呼び出しが、どのオーバーロードにも合わない場合も同様。それ以外は実行時検査に回す。
- **ガードによる絞り込み:**同一の値に対する同一の`guardtype`が支配関係で上にあれば別名化し（「ある読みへのテストが他の読みも絞る」）、`cond`しか到達しない分岐の先頭に絞った`guardtype`を置く（`type_lattice.zig`の584行目と651行目付近のコメント）。
- **`Kernel#is_a?`と`Module#===`はfinal**なので、sealedなコードではレシーバのクラスに関係なく畳み込める。

### 2.3宣言型の強制とivar型（README § Types、#14、#24）

- ivar型はSorbetのRBSコメント構文で書く。`attr_*`の上の`#:`か、`initialize`内の代入の後ろの`#:`で、型はクラス全体に適用される。`initialize`の最上位での**最初の**書き込みが型付き引数からの直代入なら、その引数の型を引き継ぐ。ivar 1つにつき型は1つで、二重宣言はエラー（README）。
- `Array[Integer]`や`Hash[String, Integer]`は束縛時の型引数を**格納のたびに検査する**。型引数で束縛したArray/Hashはivarを持てない（README）。
- **#14「Track implicit types on instance variables」**（[issue](https://github.com/tenderlove/zruby/issues/14)）は、宣言のないivarの型をshapeで追跡する計画。設計上の問いとして次が挙がっている。
  - 事実を置く場所: shape transitionごとか、クラスごとか、両方か。同じクラスのオブジェクトでもshapeの経路は異なりうる。
  - 記録する内容: 格納のたびに広がる`TypeSet`。`@foo`は代入までは`{nil, B}`、代入後は`B`。
  - **deoptなしの健全性:** AOT前提なので、後から別の型が格納されても、狭い事実で作ったコードを壊してはならない。案はガードとslow path、依存の記録と再コンパイル、trusted codeと`@frozen` / `@final`に限って事実を信頼する、の3つ。
  - 未初期化読み: 全コンストラクタ経路が代入しない限り、`nil`は集合に残る。
  - 関連として #13（exact class facts）を挙げ、Prior art節で後述の論文を引いている。
- **#24**（[issue](https://github.com/tenderlove/zruby/issues/24)）は`ZRuby::Types.of`の公開を扱う。現状はオーバーロードが平坦化されて`Integer | String`に合併されてしまうこと（「`go(1)`がIntegerを返すことはない」）を、記録のバグとして挙げている。unionやgenerics、`untyped`、`void`を実行時の型オブジェクトでどう返すかは未解決。

### 2.4 shape（`src/shape.zig`）

shapeのtransitionはivarが取るスロットを表す。素のivarはその名前で、宣言のあるivarは`DeclTable`上の位置で表す。宣言そのものと、割り当て時に束縛された型パラメータもedgeとして載る（`shape.zig`の82〜87行目のコメント）。1つのクラスが2番目以降の子shapeを足しすぎると、そのオブジェクトは "complex" に落ちる（16行目）。#14は、このtransitionに「格納された値の型」も記録する案を出している。

### 2.5フロー解析・エフェクト・エスケープ

- **SSA構築:** Braunらの方式（`src/frontend/scope.zig`、`compiler.zig`）。trivial phiは不動点で除去し（`scope.zig`の375行目）、ループヘッダはlatchが埋まった時点でsealする（`memory_ssa.zig`）。
- **MemorySSA:** CFGができた後に、Braunらの同じアルゴリズムでメモリアクセスのSSAを作る（[`src/frontend/memory_ssa.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/frontend/memory_ssa.zig)の36行目）。表示はLLVMの`-print-memoryssa`に倣う（`src/printers/ascii.zig`）。
- **割り当てサイト単位のヒープ（`src/frontend/heap_ssa.zig`）:**新しく割り当てた可変コンテナにprivate heapを割り当て、エスケープを伝播させる。エスケープしていないheapへのstoreは観測できないので削除する。
- **#15「Captured locals stay env-resident in loops」**（[issue](https://github.com/tenderlove/zruby/issues/15)）: ブロックがローカルを捕捉すると、以後の読み書きはすべてenv経由になる。`Array#each`がブロックを保持するかもしれないと仮定せざるをえないのが原因。提案は「`yield`するだけのメソッド（trusted builtins、RBS、`&blk`のエスケープ解析）に渡したブロックは、呼び出しより長生きしない」と知ることで、Rigorのclosure escape分類と同じ問いになっている（§4.2）。
- **#16**（インライナ）と**#17**（Briggs/Cooper/SimpsonのDVNTによるGVN）では、「純粋で型付きの命令だけが併合対象。動的な`call ... %+`は、エフェクトが純粋だと言わない限り併合してはならない」と書かれている。
- **#22**（閉世界コンパイル）は、gemやアプリ全体を単位とし、単位内で`eval`、クラスの再オープン、`const_set`、monkey patchなどをどこまで禁じるかを設計課題にしている。

## 3. 参照論文一覧

「引用箇所」がZRuby側の出典。書誌はCrossrefと論文本体の表紙で照合した。

| # | 論文（著者 / 会議・誌 / 年 / リンク） | 照合 | ZRubyでの引用箇所 | ZRubyでの用途 |
| --- | --- | --- | --- | --- |
| P1 | **An Object Storage Model for the Truffle Language Implementation Framework** — Andreas Wöß, Christian Wirth, Daniele Bonetta, Chris Seaton, Christian Humer, Hanspeter Mössenböck / PPPJ '14, pp. 133–144 / 2014 / [doi:10.1145/2647508.2647517](https://doi.org/10.1145/2647508.2647517) | 確認済（Crossref、同梱PDFの表紙） | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14)、[`docs/pppj14-om.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/pppj14-om.pdf) | shapeの各propertyに型付きlocationを持たせ、型が広がったら新しいshapeへ移す方式。#14の「transitionに型を記録する」案にいちばん近い先行例として挙げられている |
| P2 | **Efficient and Thread-Safe Objects for Dynamically-Typed Languages** — Benoit Daloze, Stefan Marr, Daniele Bonetta, Hanspeter Mössenböck / OOPSLA 2016, pp. 642–659 / 2016 / [doi:10.1145/2983990.2984001](https://doi.org/10.1145/2983990.2984001) | 確認済（Crossref、KARの著者稿） | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14) | 同じshapeモデルにshared/thread-safe objectsを足したもの。型付きlocationと並行書き込みの相互作用の参考として挙げられている |
| P3 | **Specialising Dynamic Techniques for Implementing the Ruby Programming Language** — Chris Seaton / PhD thesis, University of Manchester / 2015 / [PDF](https://chrisseaton.com/phd/specialising-ruby.pdf) | 確認済（PDFの表紙: "A thesis submitted to the University of Manchester … 2015"） | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14) | TruffleRubyのオブジェクトモデルと型付きivar格納を、Rubyの文脈で説明した資料として挙げられている |
| P4 | **Storage Strategies for Collections in Dynamically Typed Languages** — Carl Friedrich Bolz, Lukas Diekmann, Laurence Tratt / OOPSLA '13, pp. 167–182 / 2013 / [doi:10.1145/2509136.2509531](https://doi.org/10.1145/2509136.2509531) | 確認済（Crossref、同梱PDFの表紙） | [#14 Prior art](https://github.com/tenderlove/zruby/issues/14)、[`docs/2509136.2509531.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/2509136.2509531.pdf) | オブジェクトのフィールドではなく、コレクションの要素型に同じ考え方を当てたものとして挙げられている |
| P5 | **Value Numbering** — Preston Briggs, Keith D. Cooper, L. Taylor Simpson / Software: Practice and Experience 27(6), pp. 701–724 / 1997 / [doi:10.1002/(SICI)1097-024X(199706)27:6<701::AID-SPE104>3.0.CO;2-0](https://doi.org/10.1002/(SICI)1097-024X(199706)27:6%3C701::AID-SPE104%3E3.0.CO;2-0) | 書誌は確認済（Crossref）。本文は未読（Wileyは有料） | [#17](https://github.com/tenderlove/zruby/issues/17) | GVNをハッシュベースの支配木値番号付け（DVNT、Figure 4）で実装する計画 |
| P6 | **Simple and Efficient Construction of Static Single Assignment Form** — Matthias Braun, Sebastian Buchwald, Sebastian Hack, Roland Leißa, Christoph Mallon, Andreas Zwinkau / CC 2013, LNCS 7791, pp. 102–122 / 2013 / [doi:10.1007/978-3-642-37051-9_6](https://doi.org/10.1007/978-3-642-37051-9_6) | 確認済（Crossref、著者PDF） | [README § Compiler](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md)（[PDF](https://c9x.me/compile/bib/braun13cc.pdf)へのリンク）、`src/frontend/scope.zig`、`compiler.zig`、`memory_ssa.zig`、`src/backends/vm/lift.zig` | ASTから直接SSA HIRを作る。MemorySSAの構築と、LIRからHIRへのliftにも同じ方式を使う |
| P7 | **Linear Scan Register Allocation on SSA Form** — Christian Wimmer, Michael Franz / CGO '10, pp. 170–179 / 2010 / [doi:10.1145/1772954.1772979](https://doi.org/10.1145/1772954.1772979) | 確認済（Crossref、同梱PDFの表紙） | [`docs/1772954.1772979.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/1772954.1772979.pdf)、`src/frontend/function.zig`（"Paper Figure 4"、"Wimmer CFG"） | HIR上のlive interval構築（逆向きパス）とループ検出 |
| P8 | **Optimized Interval Splitting in a Linear Scan Register Allocator** — Christian Wimmer, Hanspeter Mössenböck / VEE '05, pp. 132–141 / 2005 / [doi:10.1145/1064979.1064998](https://doi.org/10.1145/1064979.1064998) | 確認済（Crossref、同梱PDFの表紙） | [`docs/p132-wimmer.pdf`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/docs/p132-wimmer.pdf)、`src/backends/regalloc.zig`（"Wimmer Figure 2/4/5"、"Paper §5.2"） | linear scan本体（`freeUntilPos`、`nextUsePos`、スピル、register hint） |
| P9 | **A Simple, Fast Dominance Algorithm** — Keith D. Cooper, Timothy J. Harvey, Ken Kennedy / Rice Computer Science TR-06-33870 / 年はPDFに記載なし / [PDF](https://c9x.me/compile/bib/quickdom.pdf) | 題名・著者・TR番号はPDF表紙で確認。雑誌版の書誌は未確認（§5） | [`src/frontend/dominators.zig`](https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/src/frontend/dominators.zig)の5行目 | 支配木（GVN #17、ガードの別名化、MemorySSAの前提） |
| P10 | **Detecting Equality of Variables in Programs** — Bowen Alpern, Mark N. Wegman, F. Kenneth Zadeck / POPL '88, pp. 1–11 / 1988 / [doi:10.1145/73560.73561](https://doi.org/10.1145/73560.73561) | 書誌は確認済（Crossref）。ZRuby側は "AWZ" という略称で触れるだけで、題名を引いていない | [#17](https://github.com/tenderlove/zruby/issues/17)（"unlike the partitioning (AWZ) approach"） | 採らなかった代替（分割型の値番号付け）として言及 |

**論文以外の先行事例**（#14が引くもの。論文ではないので表に入れていない）: V8ブログの[The story of a V8 performance cliff in React](https://v8.dev/blog/react-cliff)（2019）と[Fast properties in V8](https://v8.dev/blog/fast-properties)（2017）。mapにフィールド表現と（HeapObjectなら）フィールドのmapを記録し、型が広がるとmapをdeprecateして遅延移行し、依存するコードを無効化する仕組み。ほかにLLVMのMemorySSA表記（`ascii.zig`）、ZJITのparallel copyの移植（`src/utils/parcopy.zig`）、SpiderMonkeyのiongraphのJSON形式（`src/printers/iongraph.zig`）がある。

## 4. Rigorへの示唆

### 4.0前提の差と既存レビューとの関係

ZRubyは**最適化コンパイラ**で、Rigorは**false positiveを健全性より重く見るgradualな検査器**（ADR-0、ADR-5、ADR-1 § "Trinary Certainty"）。前提の違いは次のとおり。

- **健全性の向きが逆**。 ZRubyの事実は「最適化しても挙動が変わらない」ことを保証するためにあり、外れればfatal errorかdeoptになる。Rigorは事実が外れれば、正しいプログラムへの誤報になる。ZRubyが求める「狭い事実の安全性」は、Rigorでは「狭い事実を誤報の燃料にしないこと」に読み替える必要がある。
- **実行時情報**。 P1〜P4はどれも実行時プロファイルか、実行時の表現切り替え（deoptや移行）を前提にしている。Rigorは実行時に関与しない（ADR-0 § 1 "Zero Runtime Overhead"）ので、移せるのはデータ構造と経験的知見だけ。
- **閉世界**。 ZRubyは組み込みメソッドの再定義を禁じ、`@final`や（将来は）閉世界単位で静的束縛を得る。Rigorは再オープンやsurface writeを開いたまま扱う（`CONTEXT.md`の "reopening"、"surface write"）。ZRubyの畳み込みの前提をRigorがそのまま借りることはできない。

既存の論文レビューのうち、[Matsumoto & Minamide 2010](../20260518-matsumoto-2010-cfa-rigor-review/)はRubyのCFA、[Ren et al. 2013](../20260712-ren-2013-ruby-type-checker-rigor-review/)はrtcの実行時型検査、[TypeProf internals survey](../20260531-typeprof-internals-survey/)は全プログラム抽象解釈を扱っている。今回の論文群（オブジェクトモデル、コレクション表現、SSAや値番号付け）と重なる論文はない。ZRubyの「RBSを実行時に強制する」という立場はRen 2013のrtcと同系統なので、あちらのレビューの論点（注釈を実行時契約にする意味）がそのまま当てはまる。

### 4.1テーマA — オブジェクトのフィールド型（ivar）とshape

**P1 Wöß et al. 2014（Truffle OSM）— 評価: 高**
一行理由: 「ivarの型をフィールドごとのlocation型として持ち、格納で単調に一般化する」データ構造が、Rigorのclass-ivar indexに欠けている「どの構築経路でその型になったか」の軸を補える。

- 本文で確認した内容: shapeはproperty名からlocationへの写像で、propertyの集合が変わるたびに新しいshapeになり、transition mapで後続のshapeを共有する（PDF § 3）。locationはint、long、double、boolean、Objectと型付けされる。#14の要約によれば、合わない型を格納するとより一般的なlocationを持つ新しいshapeに移る。
- Rigorでの受け皿: [`docs/adr/58-ivar-field-typing.md`](../../adr/58-ivar-field-typing/)は、class-ivar pre-passが`@x = …`をクラス全体でフロー非感応に合併することを前提に、**declaration-sourced nil**（ctorのseedと、メソッドをまたいだ書き込みの合併から来るnil）を診断の燃料にしないと決めている。`CONTEXT.md`の "declaration-sourced" も同じ語。担当は`lib/rigor/inference/scope_indexer/class_ivar_index.rb`（`docs/agents/code-map.md`によれば`ClassIvarIndex.build_class_ivar_index`）。
- 移せそうな技法: shape treeの「同じクラスのオブジェクトが異なる経路でivarを得る」という見方を静的に写すと、**コンストラクタ経路ごとのivar集合と型**になる。#14の "Uninitialized reads … `nil` stays in the set unless every constructor path assigns the ivar" は、ADR-58のctor definite assignmentと同じ問題を、shape経路という別の座標で述べている。経路ごとの型を持てば、「この経路で作られたオブジェクトでは`@next`が必ず代入されている」と言える場面が増える可能性がある。
- 移らない前提: Truffleは型が広がったらdeoptする。Rigorにはそれに当たるものがなく、型の一般化はすべての書き込みを見た上での合併になる。精度を上げるとADR-58のFPクラスを悪化させうるというADR-58自身の警告（"*adding* precision … would make the FP class worse"）が優先する。

**P2 Daloze et al. 2016（thread-safe objects）— 評価: 低**
一行理由: 並行書き込み下でのobject modelの安全性はVMの実装課題で、静的型の問いにはならない。

- 本文で確認した内容: フィールド読みに同期を要さず、スレッド間で共有されたオブジェクトへの書き込みだけを同期させる。スレッドローカルなオブジェクトではpeak性能のオーバーヘッドが0、並列ベンチマークでは平均3%（アブストラクト）。
- Rigorとの接点: 「共有されたオブジェクトだけ扱いを変える」という区別は、Rigorのエフェクト側にあるframe-ownedとescapedの区別（`docs/internal-spec/effect-summaries.md`の138〜144行目: 新しく割り当てられエスケープしないローカルはframe-owned）と形が似ている。ただRigor側はすでにより保守的な方向（"strictly more conservative than 'escaped before the mutating call'"）で決着しているので、この論文から足せるものは見当たらない。

**P3 Seaton 2015（TruffleRuby博士論文）— 評価: 中**
一行理由: Rubyのメタプログラミング（動的なメソッド名による`send`など）を「値に特殊化する」という発想は、Rigorが静的なリテラル引数で`send`や`define_method`を解決するときの、実行時側の対応物にあたる。

- 本文で確認した内容: アブストラクトは、通常のデータフローや制御フローを超えた条件（動的なメソッド名や変数名、デバッガのブレークポイント、トレース）にプロファイル駆動の特殊化を広げると述べている。第5章 "Optimising Metaprogramming in Dynamic Languages" の中心はdispatch chain（§ 5.4）。
- Rigorでの受け皿: メタプログラミングはプラグインAPIに寄せる（ADR-0 § 3、AGENTS.md "CLI-first; keep metaprogramming support in the plugin API"）。第5章でRubyの実コードがどんなメタプログラミングを内側のループで使っているかという調査部分は、プラグインやコアでどのパターンを優先するかの判断材料になりうる。特殊化そのもの（実行時の値に依存する）は移らない。
- 注意: ivarの型付き格納の説明について #14は「informally」と書いている。本稿ではその章を特定しておらず、§5に残す。

### 4.2テーマB — コレクションの要素型

**P4 Bolz, Diekmann, Tratt 2013（storage strategies）— 評価: 高**
一行理由: 「同種要素のコレクションは後から異種化することがまれで、異種化するなら早い」という仮説を、実プログラムで定量検証している。Rigorが`Tuple`や`HashShape`をいつ一般化型に落とすか（ADR-135のmutable-value floor）を決めるときの、数少ない経験的な根拠になる。

- 本文で確認した内容: 仮説H1は、プリミティブ型の要素だけを持つ同種コレクションが後で異種化するのはまれだというもの、H2は異種化が起きても少数の要素を足した時点で起きるというもの（§ 3）。§ 5.6の検証では、最適化されたstorage strategyを使うコレクションのうち、後で異種化したのは全体平均で10% 弱、StringListでは15% 強。ただしFeedparserやormのように、その倍以上が異種化するベンチマークもある。PyPyでの実装で、実Pythonプログラムのベンチマークが18% 速くなった（アブストラクト）。
- Rigorでの受け皿: [`docs/adr/135-mutable-value-floor.md`](../../adr/135-mutable-value-floor/)は、可変オブジェクトについて値精度の答え（tupleのスロット、hash shapeのキーなど）を保ち、変更の検出漏れが正しいプログラムへの誤答になる、という84件のissueに共通する機構を、正の証明側に倒した。ADR-4 Slice 5は`[1, 2, 3]`を`Tuple[Constant[1], …]`に上げ、射影では`Array[1 | 2 | 3]`でdispatchする。
- 移せそうな知見: 「要素が同種のまま」という事実は、Pythonの実データでは9割程度保たれる。だから変更が入ったときに精密な`Tuple`を捨てて**要素型のunionを保った`Array[E]`に落とす**のは、多くの場合に失うものが少ない。逆に「異種化しないはず」と仮定して`Array[E]`への`<<`をE以外で警告すると、残りの1割（ベンチマークによっては2割以上）で誤報になる。ZRubyが`Array[Integer]`の格納違反をfatalにできるのは、ユーザーが注釈で明示したときだけで、推論型でそうしているわけではない（README § Types）。この線引きは、Rigorの「推論型は誤報の燃料にしない」側と整合する。
- 移らない前提: 対象はPython（PyPy）で、Rubyで同じ比率になるかは未測定。プリミティブ型（int、float、str）の同種性だけを測っており、Rigorの`Constant`精度（リテラル値そのもの）の保持率は別の問いになる。

### 4.3テーマC — SSA、値番号付け、支配関係

**P6 Braun et al. 2013（ASTからの直接SSA構築）— 評価: 中**
一行理由: 完成していないCFG上で、ブロックのsealとtrivial phiの除去を使って、ASTを一度歩くだけでSSAを作る。Rigorのループやcaptured localの扱いを、「ローカルの値の合流」として整理し直すときの参照になる。

- 本文で確認した内容: 事前の解析なしにASTやバイトコードからSSAベースのIRを直接作り、構築中も常にSSAを保つ。完成するとminimalでprunedなSSAになり、実行時間はCytronらの方式と同等（アブストラクト）。支配木もiterated dominance frontierも要らない（§ 1）。
- Rigorとの対応: Rigorはブランチごとに不変の`Scope`スナップショットを持ち、合流でjoinする（ADR-1 § "Fact Stability and Mutation Effects"）。Braun方式の「未sealのブロック（ループヘッダ）では仮のphiを置き、latchが埋まったら確定する」という手順は、ループ本体を固定点まで回すことの別の定式化にあたる。trivial phiの除去（すべての入力が同じ値ならphiを消す）は、joinの結果が片側と同じ型なら新しいunionを作らない、というRigor側の最適化と同じ形をしている。
- ZRubyの使い方で示唆的なのは、**同じアルゴリズムをMemorySSA（ヒープ状態）にも使っている**点（`memory_ssa.zig`）。Rigorのobject-content factsの無効化（ADR-1は「unknown method callはescapeしうるターゲットのヒープ事実を無効化する」と定め、ADR-135はpositive proofを求める）を、ローカルと同じ合流規則でヒープ状態のトークンに持たせる設計の先行例になる。ただしRigorはSSAを持たないAST walkerで（`lib/`とbinding specにSSAやdominatorの語はない）、この方式の導入は表現の大改造になる。中とするのは発想の参照としてで、実装の候補としてではない。

**P5 Briggs, Cooper, Simpson 1997（Value Numbering）— 評価: 低**
一行理由: 値番号付けは同値な式を併合する最適化で、Rigorの型付けに効くのは「純粋な呼び出しの結果を覚える」ことに限られ、それはすでにADR-1のpurity policyが扱っている。

- ZRuby #17自身が「動的な`call`はエフェクトが純粋だと言わない限り併合しない」と書いている。これはRigorの "Methods are treated as impure by default"（ADR-1 § "Fact Stability and Mutation Effects"）と同じ規則。式の同値類を使って、同じ式を2度読んだときに絞り込みを共有する（`if a.b; a.b.foo`）という応用はありうるが、Rigorはpurityを根拠にしたremembered valueでそれを扱う方針をすでに持っている。本文は未読（§5）。

**P9 Cooper, Harvey, Kennedy（Simple, Fast Dominance）— 評価: 低**
一行理由: 支配木の構築法で、Rigorは支配木を使わない。ZRubyではガードの別名化（支配するガードが後続の読みを絞る）の前提になっているが、Rigorの同じ効果はスナップショットの継承で得ている。

**P10 Alpern, Wegman, Zadeck 1988 — 評価: 低**
一行理由: ZRubyが採らなかった代替として名前を挙げているだけで、Rigorへの接点もない。

### 4.4テーマD — レジスタ割付

**P7 Wimmer & Franz 2010 / P8 Wimmer & Mössenböck 2005 — 評価: 低**
一行理由: バックエンドのレジスタ割付で、型付けとは無関係。網羅のために挙げる。

### 4.5論文ではなくZRuby自身の設計から得られる示唆

論文より、ZRubyの設計判断そのものの方がRigorに近い。どれもZRubyのソースとIssueによる。

1. **静的エラーは「交わりが空」のときだけ**。 `checkTypes`は`in ∩ declared = ⊥`（かつ`in ≠ ⊥`）でしか静的エラーを出さず、それ以外は実行時に回す（§2.2）。これはRigorのtrinary（`yes` / `no` / `maybe`）で、`no`だけを報告し`maybe`を報告しない姿勢と同じ形をしている（ADR-1 § "Trinary Certainty Is Not a Proof System Shortcut"）。最適化コンパイラも、誤った静的拒否を避ける同じ線に着地している。
2. **オーバーロード選択は「到達するもの全部」で、位置では決めない**。 `ReturnTable.get`は、引数と重なるオーバーロードが引数のatomを覆うときだけその戻り値の合併を使い、覆わなければ同じarityの全オーバーロードの合併に戻す。「最初の一致はunsound」という理由付けも含め、[`docs/adr/140-overload-selection-by-reach.md`](../../adr/140-overload-selection-by-reach/)（"position must not decide"）と独立に同じ結論に達している。覆わない場合に`coerce`や暗黙変換の経路を考える点は、ADR-140が挙げる`1 + my_num`（`coerce`を定義した`Numeric`サブクラス）の例と同じ問題を見ている。
3. **ブロックのエスケープ**。 #15の「`yield`するだけのメソッドに渡したブロックは呼び出しより長生きしない」は、Rigorの`lib/rigor/inference/closure_escape_analyzer.rb`の`:non_escaping` / `:escaping` / `:unknown`分類と同じ問いで、Rigorは`:unknown`を`:escaping`と同じく保守的に扱う。ZRubyはまだこれを持たず、そのために`Array#each`を含む関数全体がenv昇格の対象から外れている。Rigor側のtiming oracle（`effect-summaries.md`の248行目: 実インタプリタで、ブロックが呼び出しの後に走らないことを確かめる）は、ZRubyが「trusted builtinsの注釈」に頼ろうとしている部分を実測で裏付ける手段なので、逆方向に参考になりうる。
4. **#24のオーバーロード平坦化バグ**。 `(Integer) -> String | (String) -> Integer`を`() -> Integer | String`に潰すと情報が失われる、という指摘は、Rigorの`sig-gen`や表示がオーバーロードをどう出すかの点検項目になる。ここでは確認していない（§5）。

### 4.6まとめ（評価順）

| 評価 | 論文 | 一行理由 | Rigorの関係箇所 |
| --- | --- | --- | --- |
| 高 | P4 Bolz et al. 2013 | 同種コレクションの異種化はまれで早い、という定量的根拠 | ADR-135、ADR-4 Slice 5（`Tuple` / `HashShape`の射影） |
| 高 | P1 Wöß et al. 2014 | フィールドごとの単調に一般化するlocation型と、構築経路（shape経路）という軸 | ADR-58、`scope_indexer/class_ivar_index.rb` |
| 中 | P6 Braun et al. 2013 | 未完成のCFGでsealとtrivial phiを使う合流規則。ヒープ状態にも同じ規則を使う先行例 | ADR-1 § "Fact Stability…"、ADR-135 |
| 中 | P3 Seaton 2015 | Rubyのメタプログラミングの実態と、値への特殊化 | ADR-0 § 3（プラグインAPI） |
| 低 | P2 Daloze et al. 2016 | VMの並行安全性。Rigorのownershipはすでにより保守的 | `effect-summaries.md`のframe-owned |
| 低 | P5 Briggs et al. 1997 | 純粋呼び出しの記憶はADR-1のpurity policyの範囲 | ADR-1 § "Purity policy" |
| 低 | P9、P10 | 支配木と分割型の値番号付け。Rigorは使わない | なし |
| 低 | P7、P8 | レジスタ割付 | なし |

## 5. 未確認事項 / 追跡候補

- **P5の本文を読んでいない**。 Wileyの有料ページで、Riceの著者稿を探していない。DVNTのFigure 4の内容はZRuby #17の記述によるもの。
- **P9の発行年と正式な掲載先**。手元のPDFはRice TR-06-33870の版で、年の記載がない。一般にSoftware Practice & Experience（2001）として引かれることがあるが、Crossrefでは見つからず、確認できていない。
- **`src/frontend/function.zig`の620行目と1358行目にある "Cooper/Harvey/Kennedy's fourth rewrite"（`cleanPass`）の出典**。 CFGの "Clean" パス（冗長な分岐の畳み込み、空ブロックの除去、ブロックの結合、分岐の引き上げ）を指すように読めるが、ZRubyは文献を示していない。Cooper & Torczonの*Engineering a Compiler*のCleanを指している可能性があるものの、未確認なので表には入れていない。
- **P3のどの章がivarの型付き格納を扱うか**。 #14は「論文とTruffleRubyのブログ記事が非公式に説明している」と書くだけ。目次で確認できたのは第5章（メタプログラミング）、第6章（デバッグ）、第7章（safepoint）、第8章（ネイティブ拡張）で、オブジェクトモデルの節は特定していない。
- **追加の追跡候補**（ZRubyは引用していない。P2のアブストラクトと導入が引く文献）: Selfのmaps（P2の本文では "SELF's maps [5]"）。hidden classの原典として、P1とP2の土台にあたる。書誌は確認していない。
- **BolzのH1とH2をRubyで測る**。 Rigorのsurveyコーパスで、配列リテラル由来の`Tuple`が変更されて一般化される頻度や、`<<`で要素型が広がる頻度を数えれば、§4.2の示唆をRubyで検証できる。測定は本稿の範囲外。
- **ZRubyの`ReturnTable.get`とADR-140の挙動を、同じ入力で突き合わせる**。 `Array#*`、`Integer#+`に`coerce`を持つ引数を渡す場合などを比べると、Rigorのpin（`spec/integration/overload_reach_pins_spec.rb`）の外部オラクルになりうる。手間がかかるので候補として挙げるにとどめる。
- PR 73件は本文のURLだけを走査し、コミットメッセージとレビューコメントは見ていない。Issueのコメントは全件を読んだ。

## 6. 出典一覧

ZRuby（いずれも2026-12-16に取得。リポジトリは`3ef3627cc4e4`で読んだ）:

- README: <https://github.com/tenderlove/zruby/blob/3ef3627cc4e4ee36a1906f025940d052d4ae8fbd/README.md>
- Issue #13 <https://github.com/tenderlove/zruby/issues/13>、#14 <https://github.com/tenderlove/zruby/issues/14>、#15 <https://github.com/tenderlove/zruby/issues/15>、#16 <https://github.com/tenderlove/zruby/issues/16>、#17 <https://github.com/tenderlove/zruby/issues/17>、#22 <https://github.com/tenderlove/zruby/issues/22>、#24 <https://github.com/tenderlove/zruby/issues/24>、#25 <https://github.com/tenderlove/zruby/issues/25>、#26 <https://github.com/tenderlove/zruby/issues/26>
- ソース（`3ef3627cc4e4`の時点）: `src/frontend/type_lattice.zig`、`src/object.zig`、`src/shape.zig`、`src/frontend/memory_ssa.zig`、`src/frontend/heap_ssa.zig`、`src/frontend/dominators.zig`、`src/frontend/function.zig`、`src/frontend/scope.zig`、`src/backends/regalloc.zig`
- 同梱PDF: `docs/pppj14-om.pdf`、`docs/2509136.2509531.pdf`、`docs/1772954.1772979.pdf`、`docs/p132-wimmer.pdf`

論文の一次記録:

- P1 <https://doi.org/10.1145/2647508.2647517>
- P2 <https://doi.org/10.1145/2983990.2984001>（著者稿 <https://kar.kent.ac.uk/63818/>）
- P3 <https://chrisseaton.com/phd/specialising-ruby.pdf>、<https://chrisseaton.com/phd/>
- P4 <https://doi.org/10.1145/2509136.2509531>（HTML版 <https://tratt.net/laurie/research/pubs/html/bolz_diekmann_tratt__storage_strategies_for_collections_in_dynamically_typed_languages/>）
- P5 <https://doi.org/10.1002/(SICI)1097-024X(199706)27:6%3C701::AID-SPE104%3E3.0.CO;2-0>
- P6 <https://doi.org/10.1007/978-3-642-37051-9_6>（PDF <https://c9x.me/compile/bib/braun13cc.pdf>）
- P7 <https://doi.org/10.1145/1772954.1772979>
- P8 <https://doi.org/10.1145/1064979.1064998>
- P9 <https://c9x.me/compile/bib/quickdom.pdf>
- P10 <https://doi.org/10.1145/73560.73561>
- 書誌の照合: Crossref REST API <https://api.crossref.org/works/>

論文以外:

- V8: <https://v8.dev/blog/react-cliff>、<https://v8.dev/blog/fast-properties>
