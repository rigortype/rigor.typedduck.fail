---
title: "RbsDispatchの分割（#3487）: RBS層の境界と単一のスロット演算"
description: "rigortype/rigor docs/notes/20261202-v050-design-rbs-dispatch.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261202-v050-design-rbs-dispatch.md"
sourcePath: "docs/notes/20261202-v050-design-rbs-dispatch.md"
sourceSha: "a2540b97543b3879bd3fa3207c043be8515de1e33f986f3e7e43af8fee1ef3ce"
sourceCommit: "362d9cd493f2da6b2bf99c162570ac4340c36004"
translationStatus: "translated"
sidebar:
  order: 20267202
---

ステータス: 設計記録。§「2026-12-02に承認された決定事項」の決定事項はメンテナーにより承認済みであり、それ以外は設計上のコミットメントを伴わない調査ノートである。エンジンは2026-12-02時点の`origin/master` `56b1b2e9f`（Rigor v0.4.9）で精読した。コンサルテーションのプローブは`f3caad620`上で実行されており、これは同一の`lib/rigor/inference`、`scope.rb`、`type/`および`sig/rigor/inference.rbs`を持つ。`rbs_dispatch.rb`は`lib/rigor/inference/method_dispatcher/rbs_dispatch.rb`を指し、単独の`:1498`はその行番号である。この決定は[ADR-116](../../adr/116-hot-file-restructuring/)のWD14およびWD15に対する修正である。

関連ノート: [長期見通しとv0.5.0ロードマップ](../20261202-v050-design-horizon/)、[インクリメンタル／読み取り台帳](../20261202-v050-design-incremental/)、[ミュータブル値フロア](../20261202-v050-design-mut/)、[参照検索とリネーム](../20261202-v050-design-rename/)、[定義ジャンプ](../20261202-v050-design-definition/)、[コンテキスト非依存の戻り値計測](../20261202-v050-design-callee-summary/)、[ty 1.0との比較](../20261202-ty-10-design-comparison/)。

## この設計ノートの作成経緯

2つの独立したコンサルテーション（xhigh effortのOpus 5.5およびFable 5.2）がそれぞれ独立に分割案を提案し、互いに批評（クロスクリティーク）を行った。xhigh effortのFableによる統合（synthesis）が両者を調停し、双方が引用したプローブを再実行した。敵対的レッドチームがこの統合を攻撃し（32件の指摘、付録参照）、v2統合がレッドチームの指摘を取り込んで本ノートで報告する新たな計測を実施した。2つのv0.5.0長期見通しコンサルテーションが§「ロードマップ間で意見が分かれた点」の制約を提供した。本プログラムはリポジトリ、Issue、プルリクエストに一切変更を加えていないが、§「不具合」の3件の不具合を#3531、#3532、#3533として起票した。プローブスクリプト、ミュータントエンジン、生ログは一時ファイルであり保存されていない。

ラベル: **[V]**統合によって検証済み（引用行の精読、または実行により確認）、**[P]**コンサルテーションがプローブで報告し未再実行、**[R]**レッドチームによる実行、**[I]**推論。

## 2026-12-02に承認された決定事項

1. **以下の草案どおりWD14およびWD15を受諾する**。
2. **呼び出し側は別設計とする**（§「呼び出し側」）。#3487はyield側のみを提供する。
3. **#1739は#1813の重複としてクローズする**。
4. **スライス（slice）S1の実施は修正案承認時に決定し、フォールバックはP1′とする**。 2つのパスは3,813箇所中6箇所の実サイトで分岐し、P1′はチェーン内の他の作業に追加コストを生じない。
5. **3487-Y1と3487-Y2はv0.5.0から外す**。 Y1は#3359の移動を、Y2は#3344の修正を待つ。ウェーブの切り分けは[長期見通しノート](../20261202-v050-design-horizon/)にある。

## 修正案

> **WD14 — RBS層の2つのパスは1種類の値を読み取り、並んで到達する**。 `RbsDispatch`は実測されたコールグラフに沿って分割する。メソッド探索、型変数バインディング、レシーバー射影、配列変換は、それぞれのエントリー背後に純粋移動として切り出す。残る部分は各パスにおける*resolve、reach、translate*となる。すなわち、各パスが自身のために構築する凍結された`Resolved`値、1つのモジュールに並んで配置されセレクタに問い合わせる唯一のコードである2つのreach関数、そして2つのコンシューマー（戻り値変換とブロックプローブ）である。`Reach::RULES`は2つのパス間のすべての差異を、理由付きの設計行またはIssue付きのドリフト行として宣言し、パリティフィクスチャがコードをそのテーブルに拘束する。
>
> **WD15 — 位置引数の着地はCRubyに拘束された単一の整数関数とする**。 `Inference::SlotLanding`は*n*個の値が`(required, optional, rest, post)`のどこに着地するかを、strictまたはlenientで答える。`Inference::SlotDemand`はパラメータリストをそれらの整数へ射影する。オラクルスペックがCRubyに対して双方を検証し、1つのテーブルが着地を計算するすべての箇所を、カーネルコンシューマーまたはIssue名を挙げたドリフト行として列挙する。`Inference::BlockSignature`はすべてのブロックパラメータソースからすべてのバインダーへの唯一の共通通貨とする。#3487はyield側を提供し、呼び出し側は別枠で起票する。

以前の草案ではこの層が「1回解決する（resolves once）」と述べていた。実際にはそうではない（プローブはブロックが型付けされる前に走り、戻り値パスは後に走る）。またその表現は、一方のパスの辞退（decline）を他方に持ち込む共有resolveステップを誘発する（レッドチームA9）。

## 両コンサルテーションで合意された点

1. **探索用のリゾルバオブジェクトは作らない**。 3つのメモは発見、環境、記録をキーとする宣言済み`TypingState`スロット（`:86`、`:947`、`:1128` [V]）である。オブジェクトにすると探索ごとのアロケーションか第2のキャッシュになる。
2. **純粋移動を最初に行い、エントリーの背後に置き、呼び出し元を再修飾し、委譲メソッド（delegator）を置かない**: 探索、型変数バインディング（`:2427–2456`の`singleton(T)`対および`Enumerable#sum`を含む）、レシーバー記述子、配列変換。双方の静的センサスで、探索とバインディングからの逆呼び出しがゼロであることが確認されている[P]。
3. **レシーバーメンバーごとに1つの凍結されたプレーンクラス値**を探索成功後に構築し、引き回されている10〜13個のパラメータ（17箇所の`Metrics/ParameterLists`無効化[V]）と`call_site`配列（`:1347`、`:2423`）を置き換える。
4. **再発する不具合はファイルの大きさではなく、ドリフトする2つの選択ドライバである**。 `CallLadder`方式で固定する。すなわち差異のテーブルを置き、修正が入るたびにそのドリフト行を削除する。
5. **選択とバインディングはデータを共有し、オブジェクトや単一アルゴリズムは共有しない**。オーバーロードごとの`Match`オブジェクトは作らない。
6. **センサスの「単一バインダー」は半分正しい**。プローブはブロック節へ射影された選択であり、ディスパッチ内に留まる。共有されるのは`RbsDispatch`の外にあるyield形状（`BlockSignature`）とスロット演算である。プラグインのブロック型（#3166）は`MethodDispatcher.expected_block_signature`におけるもう1つのソースとなる。
7. **大半のDISPおよびBINDのIssueはこのファイルのバックログではない**（Opus: 48件中19件、Fable: 46件中約17件）。`CallLadder::EXCEPTIONS`のIssue（#3257、#3358、#3368、#3369、#3370）および#3460は範囲外である。
8. **サイズ**。 2,600行から3つの移動後には約1,100行、最終的には約400行になる。新しいファイルに予算行は不要である。

## 根拠

| # | 問い | 回答 |
| --- | --- | --- |
| Ev1 | アロケーション削減見積り−590Kはこの値オブジェクトによるものか？ | いいえ。`:1498`の`selector` Hashが、それを読まない`:1501`の早期リターンの前に構築されているためである。これを移動すると267,310オブジェクト（Fable）、再実行で268,434オブジェクト削減される（`.rigor.gates.yml`下の`lib/rigor/inference`で−0.51%、ダイジェストは同一[V]）。 |
| Ev2 | 位置引数コンストラクタかキーワード引数コンストラクタか？ | キーワード。Ruby 4.0.5では12個のキーワードパラメータを持つプレーンクラスは`new`あたり1.0オブジェクトをアロケートし、位置引数と同じである。5フィールドの`Data.new`は3.0アロケートする[V]。 |
| Ev3 | `args`と`block_type`はこの値オブジェクトに属するか？ | いいえ。分配呼び出しは各リストを独自の引数で変換し（`:1449–1456`、`:1513–1520`）、`dispatch_interface`は2回変換する（`:524–525`）[V]。 |
| Ev4 | 値オブジェクト構築時に`Tuple`のsplatを展開できるか？ | いいえ。splatは`Dynamic[top]`としてこの層に到達し（`expression_typer.rb:217`、`:601–603`）、層は「一切の型付けを行ってはならない」（ADR-116 `:510`）。タイパーはローカル変数の`Tuple`を「古い畳み込み（stale fold）」の可能性があるとして意図的に辞退する（`:1655–1657`）[V]。#1813はミューテーションフロアに依存する呼び出し側の作業である。 |
| Ev5 | WD12/WD9のコーパスは選択リファクタリングを保証できるか？ | いいえ。#2379の分配を無効化しても、`lib/rigor/inference`は同一の診断と同一の1,339,295行の回答ログを返す。フィクスチャコーパス上では、診断は11個の選択ミュータントのうち4個しか検出せず、回答ログは7個である[V]。 |
| Ev6 | マーカーフィクスチャはコーパスが見逃すものを捕捉できるか？ | はい。20行のフィクスチャ（オーバーロード*i*が`:r<i>`を返し、`P<i>`をyieldする）は診断JSON上で11個のミュータントすべてを失敗させ、中立な並び替えの下では同一になる[V]。 |
| Ev7 | フラグ付きの単一ドライバか、2つのreach関数か？ | 2つ。Fableの4つのフラグ以外にも、木構造はキーワードトリガー（`:1348`/`:2394`）、キーワードフォールスルー（`:1351–1354`/`:2395`）、ファセットおよびsplatのルーティング（`:2400–2403`/`overload_selector.rb:109–115`）、`block_required`（`:1362`/`:2414`）で異なっており、合計8箇所でFable自身の閾値6を超えている。Fableは単一ドライバ案を取り下げた。 |
| Ev8 | ユニオン引数プローブの不具合は分配の欠如かフォールバックか？ | フォールバック。プローブは`block_fallback: false`で1回だけ選択を行い（`:2406–2418`）、すべてのオーバーロードがブロックを要求する場合に`no_match_fallback.rb:20`が`overloads.first`を返す。両コンサルテーションはこれを設計と呼んだが、コードはドリフトを示している[V]。 |
| Ev9 | 固定アリティ（arity）のブロック着地は現在正しいか？ | いいえ。`(Integer, String, Symbol)`に対する`{ \|a, *r, z\| }`は`z : String`をバインドし、`(Integer, String)`に対する`{ \|a, b = 9, c\| }`は`b : String`、`c : Dynamic[top]`をバインドする。CRubyは`:t`と`[1, 9, "s"]`に着地させる。該当箇所は`block_parameter_binder.rb:184–212`、`block_auto_splat.rb:147–153` [V]。 |
| Ev10 | 単一カーネルは実現可能か？ | はい。20行の整数関数が1,344個の位置形状でCRuby 4.0.5と一致し、ルールK（呼び出し先がキーワードを宣言していない場合に限り、キーワードHashは1つの追加位置値になる）により3,024個のキーワード形状で一致し、既存のauto-splat述語（`block_auto_splat.rb:70–75`）により1,188個の単一Array形状で一致する。不一致は0件である[V]。 |
| Ev11 | `kw(u, k: 1)`は新規の不具合か？ | いいえ、#1869項目3である。`keywords_last`が分配をスキップしている（`:1382`、`:1395`）[V]。 |
| Ev12 | `opt_t(1)`はsplat修正と原因を共有するか？ | 同ファミリーだがトリガーが異なる。`[T] (?T, Integer) -> T?`に`opt_t(1)`を渡すと`1?`を返す。「splatで辞退する」は`vt(1, *xs)`のみを修正する。`inference-engine.md:413`がこのzipを規定している[V]。 |
| Ev13 | 書き換えと移動を1つのPRで行うか？ | いいえ。本体同一性（body identity）で一切カバーできなくなる。その場で書き換えてから移動する。 |
| Ev14 | 呼び出し側は#3487に属するか？ | いいえ。ユーザーメソッドの段はRBS値オブジェクトを構築しない。呼び出し側には独自の対応関係（`expression_typer.rb:1610–1625`）と2箇所のキーワードpop（`:2990`、`:3812`）がある[V]。 |
| Ev15 | ゲートNは純粋移動を保証できるか？ | いいえ。3箇所の`rescue StandardError`（`:489`、`:1030`、`:2358`）が`NameError`を辞退に変換し、13個の定数が`class << self`内に置かれておりネストしたモジュールのレキシカルスコープ外にある。`mentions_class?`が欠落定数を参照しても、フィクスチャコーパス上の診断JSONはバイト同一（センサス49行変化、45件の`NameError` [R]）であり、`lib/rigor/inference`上でも同様（1,390,881行中1,143行変化、83件の`NameError` [V]）で、本体同一性もパスする。 |
| Ev16 | 2つのパスが別々のオーバーロードに到達する頻度はどの程度か？ | prependにより3,813箇所の対になったブロック呼び出し箇所で各パスのブロック節を記録した。プローブが不一致のオーバーロードからバインドするのが7箇所、戻り値が辞退する箇所でバインドするのが1箇所であり、うち2箇所はフィクスチャの`node_rule`行（#2686）である。実サイトは6箇所で、Rigorの`lib`内の`String#scan` 2箇所と`Array#product`、`mail`の`IO#popen`、Mastodonの`Open3#popen3`と`RequestPool#with`である。この計装はフィクスチャの5つのパリティ違反を正確に検出した[V]。 |
| Ev17 | 新しい行はレッドチームの8つのスリップを検出するか？ | 拡張フィクスチャ上で8個中7個を検出する。8番目（`call_node`を与えられたプローブの探索）は計測されたどこでも何も変化させない（Q5）[V]。 |
| Ev18 | コピーすると壊れるセンチネルはどれか？ | `NOT_DISTRIBUTED`（`Object.new.freeze`、`:1422`、4箇所で`equal?`により比較）。`EXTEND_OWNER_STOP`はSymbolである（`:1287`）[V]。 |
| Ev19 | 誤ってバインドしている型変数zipはいくつあるか？ | 2つ: `arg_type_var_bindings`（`:1987–1988`）と`singleton_bindings`（`:2446–2456`）。`arguments_at_variable`はsplatや後続位置引数で辞退する（`:1881`、`:1884`）[V]。 |
| Ev20 | オラクルの盲点はどこにあるか？ | Prismから整数への射影、キーワード種別、`range`にあり、カーネルの算術にはない。さらに40個の形状について、ベースエンジンはCRubyがバインドするものをバインドするか`Dynamic[top]`にフロアする[R]。 |

Opusの履歴テーブルは1行多く計上しており（#2845は両パスを変更した）、Opusの呼び出し回数（1,230,416回の`try_dispatch`呼び出し等）はデフォルト設定での1回の実行によるものである[P]。

## コード移動前のゲート

### コーパスが観測する範囲

12個のエンジンは、それぞれベースに対して`rbs_dispatch.rb`への1つの編集を加えたものである。「Answers」はすべての`try_dispatch`、`block_param_types`、`block_signature`の回答を記録する（ベースでフィクスチャコーパス上64,775行）[V]。

| エンジン | 編集内容 | パリティ行 | フィクスチャ: answers | フィクスチャ: JSON |
| --- | --- | ---: | --- | --- |
| Control | `selector`を早期リターンの下に移動（R0） | 0 | 同一 | 同一 |
| A | `distributed_argument_return`が分配しない（#2379） | 1 | **同一** | **同一** |
| B | 戻り値パスがキーワード分配をスキップ（`:1348`） | 1 | **同一** | **同一** |
| C | プローブがキーワード分岐をスキップ（`:2394`） | 3 | 相違 | 同一 |
| D | プローブがファセットとsplat分岐をスキップ（`:2400`） | 2 | **同一** | **同一** |
| E | プローブが#2429のブロックフォールバックを取る（`:2417`） | 3 | **同一** | **同一** |
| F | プローブが`SelfSubstitute`の判定を無視（`:2391`） | 1 | 相違 | 同一 |
| G | プローブが`singleton(T)`バインディングをスキップ（`:2432`） | 1 | 相違 | 相違 |
| H | 戻り値が最初の候補のみをjoin（`:1403`） | 6 | 相違 | 相違 |
| I | `splat_indices`がnilを返す（`:1563`） | 2 | 相違 | 相違 |
| J | 戻り値が`block_required: false`で選択（`:1362`） | 10 | 相違 | 相違 |
| K | プローブがユニオンレシーバーの最初のメンバーを取る（`:2326`） | 1 | 相違 | 同一 |

`--workers 0`でのサーベイ対象コピー。セルはミュータント下で欠落したベース回答行数を示し、Hは対照群である[V]:

| 対象（回答行数） | A | B | D | E | H | JSONが相違するエンジン |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `kramdown` (28,852) | 0 | 0 | 0 | 0 | 105 | なし |
| `ac-library-rb` (17,880) | 1 | 0 | 0 | 0 | 5,108 | H |
| `mail` (32,251) | 0 | 0 | 0 | 0 | 1,813 | なし |
| `textbringer` (44,822) | 16 | 1 | 0 | 0 | 994 | H |
| `algorithms` (11,392) | 0 | 0 | 0 | 0 | 1,047 | なし |
| `Ruby` (TheAlgorithms; 290,156) | 33 | 0 | 0 | 0 | 5,284 | なし |
| `mastodon` (436,025) | 0 | 0 | 0 | 2 | 未実行 | なし |

診断差分はこの層の中立性ゲートにならない。Hでさえ6対象中4対象の診断を同一のままにする。回答センサスは必要条件だが十分ではない（Dを一切検出しない）。パリティフィクスチャのみがすべてのルールを観測するため、フィクスチャをゲート、センサスを網羅チェックとし、ミューテーションテーブルが「同一」が何に依拠しているかを記録する。

レッドチームの8つのスリップ（初回フィクスチャとフィクスチャコーパス[R]、拡張フィクスチャ[V]）:

| スリップ（スライス） | 初回フィクスチャ | フィクスチャ: センサス行数, JSON | 拡張フィクスチャ |
| --- | --- | --- | --- |
| M1: `mentions_class?`が`RETURN_TYPE_UNWRAP_DEPTH`を失い`:1030`のrescueが辞退 | 同一 | 49, **同一** | `SubE.new("x").message`が変化、1件の`NameError` |
| M2: `mentions_variable?`が同定数を失い`:489`のrescueが辞退 | 同一 | 67,相違 | `fold(0) { }`が変化、2件の`NameError` |
| F1: 戻り値パスがプローブのブロックなし判定を読む | 同一 | 0, **同一** | ブロック付き`merge!`が変化 |
| F1: プローブが`inferred-return`メンバーを辞退 | 同一 | 0, **同一** | `inf { }`が変化 |
| F1: プローブが戻り値オーバーライドで辞退 | 同一 | 0, **同一** | `ovr { }`が変化 |
| F1: クラスから`selector_self`を取得 | 同一 | 0, **同一** | `Box#same`が変化 |
| F1: プローブの探索に`call_node`を渡す | 同一 | 0, **同一** | 同一（Q5） |
| S1: 1個または2個の到達オーバーロードで由来を記録 | 同一 | 0, **同一** | writer行が2件増加、`bleeding_edge: true`で誤った`static.value-use.void`が2件 |

純粋移動にはJSONと本体同一性だけでなく、センサスと`NameError`カウントが必要である。またフィクスチャは行が名前を挙げているルールしか検出できない。

### G-P: パリティフィクスチャ

- `spec/integration/fixtures/dispatch_parity/`に独自の`.rigor.yml`（`paths: [lib]`、`signature_paths: [sig]`）、`bleeding_edge: true`を追加した第2の設定、`sig/parity.rbs`、および`lib/`を置き、ディレクトリ内からチェックする。
- *マーカー行。*オーバーロード*i*は`:r<i>`を返し`P<i>`をyieldするため、ダンプは各パスが読んだオーバーロード名を明示する。20項目: 精密引数（2）、精密ユニオン、untyped（2）、非シールおよびシール済みファセット、スーパータイプ、キーワード精密／ユニオン／untyped、キーワード下の位置ユニオン、splat、どのオーバーロードも受け取らない引数、ブロックなし対ブロックあり（2）、`singleton(T)`、ジェネリックおよびプレーンレシーバー上の`-> self`、ユニオンレシーバー。
- *固定行*（マーカー読み取りのないルール用、ベースダンプ[V]）:

  | 行 | ルール | ベース |
  | --- | --- | --- |
  | `SubE.new("x").message`（`SubE < StandardError`） | 探索のcoreおよびstdlib祖先分岐 | `String` |
  | `vt(1, 2)`; `fold(0) { \|x\| x }` | 型変数バインディングとその深度ガード | `1 \| 2`; `Integer` |
  | `Hash[Symbol, Integer]`上のブロックあり／なし`merge!({ b: 2 })` | 判定は戻り値パスでのみブロックを読む | `Hash`; `Hash[Symbol, Integer]` |
  | `inf { \|v\| }`（inferred-return）、`ovr { \|v\| }`（戻り値オーバーライド）、`priv { \|v\| }`（private） | メンバー辞退は戻り値パスに属する | 3つすべてで`v : P0` |
  | `(self) \| (untyped)`に対する`Box[Integer]`上の`same(Box[String])`、`same(Box[Integer])` | `selector_self`は各パス固有 | `:r1`, `P1`; `:r0`, `P0` |
  | `(String) -> void \| (Integer) -> Integer`に対する`vs(u)`、`kvs(k: u)`、`vsb(u) { }` | 1つのオーバーロードに到達したときのみ由来を記録 | `top`; `static.value-use.void`なし |
  | `for a, *r in Each3.new`; `for b in Each3.new` | プローブの`signature: true`分岐 | `Integer`, `Array[String \| Symbol]`; `Integer` |

- *G0で追加が残っているもの:*番号付きパラメータと`it`、ブロック渡し、インターフェース、シングルトンおよびシーケンス要素レシーバー、非`HashShape`キーワードハッシュ（Q4）、オプショナルブロック、`ClassKeyedBlockParams`行（`:2357`）。
- *スペック*（`spec/rigor/inference/method_dispatcher/dispatch_parity_spec.rb`）は各呼び出し、設定ごとの2つのダンプ、およびその`RULES`キーを保持する。マーカー行の関係は次のように計算される: プローブの集合が戻り値の集合に含まれ、かつ両者の合意または空であるときは*parity*、そうでなければオープンIssue付きの*drift*または理由付きの*design*。修正により行が反転すると、同じプルリクエストでその`RULES`行を削除するまでスペックが失敗する。
- *master上では* 20マーカー行のうち5行がパリティに違反している: `pos(any)`、`gra(any)`（#2823）、`pos(1 | "s")`、`sup(Numeric)`、`pos(:sym)`（#3531）。

### G-C: 固定された陽性対照付きの回答センサス

`tool/typing_census.rb`に倣った`tool/dispatch_answer_census.rb --base REV --head REV [--corpus-dir DIR]… [--self-test]`:

- 各エンジン（`lib data plugins`）をアーカイブし、`try_dispatch`、`block_param_types`、`block_signature`、`def_declaration`、`array_conversion_free?`、および2つのサイドテーブルライター（`Scope#record_void_origin`、`#record_optimistic_origin`）に対するprepend付きで`rigor check --no-cache --workers 0`を実行する。*同一（Identical）*には回答とライター行が含まれる。
- 値はキャリアごとに1つの`census_dump`を通し、`inspect`は使わない（M3で変わるクラスパスが出力されるため）。行はパス、行、列でキー付けし、呼び出しノードを持たない行（`for`ループの`block_signature`）はパスと出現順でキー付けする。
- `TracePoint(:raise)`により`method_dispatcher/`および新しい`Inference::`ファイル下のすべての`NameError`をカウントする。ベースで0であり、ヘッドでも0でなければならない。両アームは各自のアーカイブから同一の正のファイル数を解析しなければならない。
- `--self-test`はヘッドに各ミュータントを適用する。**各ミュータントは固定されたシグネチャを持つ**（ベースで記録された、そのミュータントが変化させるフィクスチャ行）。スライスはアンカーテキストを編集できてもシグネチャは決して編集できないため、自身の対照群を弱めることはできない。テーブルは19個（上記11個、レッドチームスリップ7個、コントロール1個）から始まり、`RULES`行ごとに1個、移動したモジュールごとに埋め込んだ`NameError`を1個追加する（Q16）。フィクスチャ行番号によるベースシグネチャ: A 12; B 25; C 25, 26, 28; D 20, 30; E 12, 22, 32; F 39; G 37; H 14, 15, 20, 26, 30; I 30; J 10行; K 43;さらにA、E、F、Jおよび7スリップの固定行。最初の11個はレッドチームの独立計算と一致する。
- サーベイ対象: `textbringer`、`ac-library-rb`、`Ruby`（戻り値側ルールを観測）、`mastodon`（プローブのフォールバックを観測）、Q13で適格と認められれば`redmine`。対象は、そのミュータントがそこで変化を起こすルールファミリーに対してのみカウントする。スライスレポートはフィクスチャのみに依拠するルールを明記する。

### 各スライスが課されるゲート

| ゲート | 内容 |
| --- | --- |
| N | WD12およびWD9のリスト: 移動ユニットのPrism本体同一性、`lib/rigor/inference`およびフィクスチャコーパス上の`--workers 0`および`2`でのバイト同一な`rigor check --format json`、同一の`rigor sig-gen --format=json`、`tool/engine_alloc_ab.rb` 3回、ラチェット、同一PR内のゲートファイル更新（`typing_state_closure_spec.rb:164`、`admission_census.yml:294,345,371`、`producers.yml:249`、`lib_file_budgets.yml:21`、コードマップ、`inference-engine.md`）、削除ミューテーション付きミラースペック、レビュー、当日中のランディング。レッドチーム後の追加事項: `NameError`カウント0、移動した名前が`rbs_dispatch.rb`に残定義されていないこと、新規ファイルごとにクロージャスペック行、`bleeding_edge: true`でのJSON実行の反復、5つのロードパスが`TypingState.slots`で一致するスペック、`verify_partial_doubles`下で`let`を通じて再修飾されたスタブまたは`send`呼び出しメソッド。 |
| C | `lib`、フィクスチャコーパス、両設定のフィクスチャ、および適格サーベイ対象におけるライター行を含めたG-C同一、`NameError`が0、すべての固定シグネチャの再現。 |
| P | パリティスペック: 行変化なし、または指定された行のみが変化しその`RULES`行が削除されること。 |
| O | オラクルスペック: 行変化なし、または指定されたドリフト行のみが削除されること。 |
| D | `lib`、`plugins/*/lib`、`examples/*/lib`、フィクスチャコーパスおよび裁定付きサーベイ対象に対する`tool/engine_diag_diff.rb`（デフォルトおよび`bleeding_edge: true`）、センサスのpick反転、アロケーションA/B。 |

WD14チェーンのすべてのスライスは、3つの移動を含めCを課される（Ev15）。

## WD14: 境界

### モジュールマップ

| モジュール（`lib/rigor/inference/`配下） | 保持内容 | 公開リスト | スライス |
| --- | --- | --- | --- |
| `MethodDispatcher::RbsDispatch`（最終的に約400行） | 層エントリー、ユニオンおよびメンバー単位ディスパッチ、インターフェースディスパッチ、宇宙船エンベロープ、`method_private?`、`declared_singleton_return`、`block_param_types`、`block_signature` | 変更なし | — |
| `RbsDispatch::MethodLookup`（約700行） | `lookup_method`と分岐、3つのメモ、extendブリッジ、`def_declaration` | `lookup_method`、`def_declaration`、`rbs_instance_ancestor_names` | M1 |
| `RbsDispatch::TypeVarBinding`（約600行） | 型変数クラスタ、`singleton_bindings` | `compose_type_vars`、`compose_singleton_arg_type_vars`、`value_classes` | M2 |
| `RbsDispatch::EnumerableSum`（約100行） | `sum`の読み取り（`:1649–1735`） | `combining_overload?`、`class_level_sum` | M2 |
| `RbsDispatch::ReceiverProjection`（約170行） | `receiver_descriptor`、型変数ビルダー、`interface_method`、新規`DECLINED_CARRIERS` | `receiver_descriptor`、`build_type_vars`、`interface_type_vars`、`interface_method` | M3 |
| `Inference::ArrayConversion`（約90行） | `array_conversion_free?` | 同上 | M3 |
| `Inference::BlockSignature` | yield形状（`:289`から） | 値オブジェクト | M3 |
| `RbsDispatch::Resolved`（約60行） | メンバー単位の値 | `for_return`、`for_block`、リーダー群 | F1 |
| `RbsDispatch::Reach`（約350行） | 2つのreach関数、`RULES` | `return_reach`、`block_reach`、`RULES` | S1、のちP1 |
| `RbsDispatch::ReturnTranslation`（約330行） | `translate_return_type`、join、`merged_return_type`、voidおよびオプティミスティック記録 | `translate_return_type` | P1 |
| `RbsDispatch::BlockProbe`（約200行） | `probe_block_param_types`、`block_self_type`、合意 | `probe_block_param_types` | P1 |

ネストしたモジュールは層のモジュールレベル定数（`:75–326`）を参照できるが、`class << self`内で定義された13個の定数（`:566`、`:569`、`:947`、`:1052`、`:1128`、`:1287`、`:1324`、`:1422`、`:1670`、`:1674`、`:1678`、`:2080`、`:2248`）は参照できない。各移動は本体が参照する定数と移動後の配置先を列挙する。2つのモジュールが参照する値定数はコピーし（`RETURN_TYPE_UNWRAP_DEPTH`）、同一性センチネルは1つの所有者を持ち修飾名で参照する（`NOT_DISTRIBUTED`）。命名: `Site`ではなく`Resolved`（ADR-116では`CallContext`に*site*を使用している）、`Reach`は`RbsDispatch`配下にネストし、値オブジェクトは層内部でのみ構築される。層外の呼び出し元（E1、#1435）には修正によって新しい`RbsDispatch`エントリーを提供する。

### `Resolved`

```ruby
Resolved.new(definition:, class_name:, kind:, method_name:, self_type:, instance_type:, type_vars:,
             environment:, scope:, call_node:, keywords_last:, splats:)
resolved.selector_self   # Dynamic時のself_typeの静的ファセット（現在 :1360, :1439, :1498, :2393）
Resolved.for_return(…)   # self: オーバーライド、SelfSubstituteのワイド化された回答、またはクラス（:485–486, :1343–1344）
Resolved.for_block(…)    # self: block_self_type、次にブロックなしのSelfSubstituteの判定（:2379–2391）
```

各パスは自身の値を構築し、クラス以外は何も共有しない。

- `for_return`は探索後、戻り値専用メンバーの辞退（`:469`、`:477`、`:478`）後、かつ`merged_return_type`のオーバーライド終了（`:1335`）後に構築されるため、辞退やオーバーライドでは一切アロケーションしない。
- `for_block`はプローブ自身の探索（`:2338–2339`）後に、上記4つを一切問わないパス上で構築される（I3）。ブロックは今日と同様に`inferred-return`、オーバーライド済み、またはprivateメンバーでもバインドされる。
- 各ビルダーは自身のブロック引数で`SelfSubstitute.for`を呼び出す（戻り値パスでは呼び出しのブロック`:486`、プローブでは`nil` `:2390`）。判定は`COLLECTION_ADDERS`（`self_substitute.rb:86–88`）を通じて異なり得る。値オブジェクトは`self_type`を保持し、判定結果は保持しない。
- `args`、`block_type`、`block_required`は持たない（Ev3）。reachが各コンシューマーにオーバーロードを選択した引数リストを手渡す。`keywords_last`と`splats`は1回だけ計算される（現在は5回）。

### `Reach`と`RULES`

```ruby
Reach.return_reach(resolved, args, block_required)   # 戻り値パスの木構造、:1345–1543（変換を除く）
Reach.block_reach(resolved, args)                    # プローブの木構造、:2393–2419および:2491–2563
#  -> セレクターの候補Array | 分配されたリストとそのオーバーロード
#  -> Reach::OVER_LIMIT (Dynamic[top]を返す) | Reach::UNMATCHED (辞退)
```

各関数は一致した分岐を返し、ポリシーは呼び出し側に属する。`ReturnTranslation`は1つのオーバーロードに到達したときのみjoinと由来記録を行い（`:1446–1448`、`:1510–1512`）、`BlockProbe`は到達したオーバーロードが合意するものを取る。

| ルール | 戻り値パス | ブロックプローブ | 行種別 |
| --- | --- | --- | --- |
| 不精密な引数（#521） | すべての漸進的（gradual）一致をjoin | 位置: 最初の漸進的一致、キーワード: 合意 | drift, #2823 |
| 精密ユニオンまたはスーパータイプ引数（#2379） | 値ごとに分配、キーワードハッシュ下では非分配（`:1382`, `:1395`） | 1回選択 | drift, #3531;キーワード例外 #1869項目3 |
| 呼び出しを受け入れるオーバーロードなし | #2429のブロックフォールバック、または辞退 | すべてがブロック必須なら`overloads.first` | drift, #3531 |
| キーワード分配トリガー | `HashShape`のみ（`:1348`） | 任意のキーワードハッシュ（`:2394`） | 要分類, Q4 |
| キーワードフォールスルー | `NOT_DISTRIBUTED`時にそのまま選択 | 終端 | design |
| ファセット引数（#1350, #1750, #1782） | メンバー単位、`:joined` | 真の一致、`:gradual`フォールバック | design |
| Splat（#1801） | セレクタへ`splats:` | `splats`付き`facet_matches` | 双方問い合わせ |
| `block_required` | `!block_type.nil?` | `true` | design |
| `InterfaceShape.accepting` | 呼び出しから`block:`（`:515`） | `block: true`（`:2369`） | design |
| メソッドレベル変数位置 | ブロック戻り値、裸、`Range[A]`、`singleton(T)` | `singleton(T)`のみ | design, #2845 |
| `self`置換 | 呼び出しブロック付き判定とワイド化 | ブロックなし判定 | design, #1130 |
| 戻り値オーバーライド（`:1335`） | それを返す | バインドする | design |
| `inferred-return`メンバー（`:477`） | 辞退する | バインドする | design (#823) |
| `public_only`下のprivateメンバー（`:469`） | 辞退する | バインドする | 要分類, Q17 |
| 継承された同一性`<=>`（`:478`） | エンベロープ | 問い合わせない | design |
| ユニオンレシーバー | メンバーごとにjoin | すべて同一、またはなし（`:2321–2329`） | design |
| 探索の`call_node` | 渡す（`:467`） | 渡さない（`:2366`） | 要分類, Q5 |
| `ClassKeyedBlockParams.rebind` | — | 適用（`:2357`） | drift, #2823 |

18行中7行がドリフトまたは未分類であり、これがフラグ付き単一ドライバが出発点ではなく到達点である理由である。B1、B2、Q4がドリフト行を削除した後、両関数の統合は#3487外の後続の中立スライスとなる。

### S1ルールとP1′

S1を試みるかどうかは承認時に決定し、却下されれば計画はP1′となり他に何も変わらない。一度試みられた場合、そのPRは次のすべてを満たすときにマージされる:（1）ライター行を含め`NameError`が0でゲートCが同一、（2）パリティスペックが両設定で未編集のままパス、（3）すべての固定シグネチャが再現されミューテーションテーブルの差分がアンカーテキストのみ。2回目のレビューラウンド終了時にいずれかが失敗した場合、そのPRはクローズされ**P1′**が着地する。すなわち`ReturnTranslation`と`BlockProbe`は2つのパスのまま切り出し、既存のマッチ専用ドライバ（`keyword_distributions`、`keyword_matches`、`facet_matches`、`distributed_keyword_matches`、`argument_distribution_matches`、`distributable_arguments?`、`splat_indices`）は`Reach`として切り出し、`RULES`はI4のファイルレベルチェック下のデータとして着地させ、停止の判断を`approval-queue.d/`に記録する。

S1の正当化は発生頻度（3,813箇所中6箇所、すべて#2823または#3531）ではなくインターフェースにある。B1とB2はプローブが戻り値の到達結果を読むことを必要とし、B5（#1369）はオーバーロードを選択したリストを、E1（#1435）は層外の到達オーバーロードを必要とする。

**変更なし**。選択は`OverloadSelector`内に留まり、ループ内に`FacetDistribution`と`SplatArity`を置く。委譲メソッドは作らない。`method_private?`はエントリーに留まる。[ADR-46](../../adr/46-incremental-dependency-graph/)のエッジは移動しない。選択はエッジを記録せず、探索は`Resolved`に先行する。

## WD15: 単一のスロット演算

### `SlotLanding`と`SlotDemand`

`lib/rigor/inference/slot_landing.rb`: 整数とSymbolのみを扱い、型、Prismノード、`Scope`、`require`は一切持たない。

```ruby
SlotLanding.fixed(count, required, optional, rest, post, strict:)
#  -> スロットごとの供給インデックスまたはABSENT; restのインデックス範囲; strictなアリティエラー時はnil
SlotLanding.range(min, max_or_nil, required, optional, rest, post, strict:)
#  -> スロットごとの着地し得るインデックスとabsentの有無; カウント1での単独Arrayに対するspread_at_one
SlotLanding.auto_splat?(required, optional, rest, post)   # 現在のParameterShape#splats?、block_auto_splat.rb:70–75
SlotLanding.keyword_value_lands?(demand, supply)
#  demand :none \| :declared \| :forbidden (**nil); supply :present \| :absent \| :maybe -> true \| false \| :maybe \| :error
```

`strict: true`はメソッドまたは直接呼ばれたlambdaであり、`strict: false`はproc、多重代入、または`for`インデックスである（不足値は`ABSENT`、余剰は破棄）。寛容さ（leniency）は位置引数のみであり、必須キーワードと未知キーワードは両モードで例外を送出する。ブロックとして渡されたlambdaはスコープ外である。その着地はyield側のyield方法に依存するためである（`[[1, "s"]].each(&->(a, b) {})`は例外を投げ、`{ a: 1 }.map(&->(k, v) {})`は投げない[R]）。`range`はカウントにわたる`fixed`の和集合ではない。カウント1では展開（spreading）要求がArrayの要素を着地させるためである（Q18）。コンシューマーはすべてのポリシー（オプティミスティックマーク、`to_ary`、[ADR-57](../../adr/57-self-call-return-adoption/)と[ADR-101](../../adr/101-optimistic-carrier-branch-elision/)の緩和、`Dynamic[top]`フロア）を保持し、値がどこに着地するかだけを問い合わせる。

`lib/rigor/inference/slot_demand.rb`は射影であり、レッドチームの盲点がすべて集中する場所である（Ev20）:

```ruby
SlotDemand.of_block(parameters_node, strict:)   # BlockParametersNodeまたはnil
SlotDemand.of_numbered(maximum)                 # 使用個数ではなく使われた最大インデックス
SlotDemand.of_it
SlotDemand.of_rbs(function)                     # RBS::Types::Function
#  -> [required, optional, rest, post, keywords]
```

これは両モードで`rest: !params_node.rest.nil?`を読んでいた`BlockAutoSplat::ParameterShape.of`および`.of_arity`（`block_auto_splat.rb:52–61`）を置き換える。これはPrismとRBSを参照できるが、`SlotLanding`は参照してはならない。

### 2層のオラクル

`spec/rigor/inference/slot_landing_oracle_spec.rb`は`eval`で呼び出し先を構築し、センチネルを渡して着地を比較する。ホストインタプリタがセマンティクスとなる（gemspec `>= 4.0.0, < 4.1`、CIマトリックス`"4.0"`）。

| 第1層 次元 | ドメイン | 形状数 | 状態 |
| --- | --- | ---: | --- |
| 位置引数 | `required ≤ 3, optional ≤ 2, rest, post ≤ 2, n ≤ 7`; lambda、proc、多重代入 | 1,344 | 不一致0 |
| キーワード供給 | キーワードなし、`k:`、`**kw`; `n ≤ 6` | 3,024 | ルールKで0 |
| 単一Array供給 | Proc; 0〜5個のセンチネルを持つ1つのArray | 1,188 | 0 |
| キーワード種別 | `**nil`、必須キーワード;供給`**{}`、`**h` | G1 | `**nil`は両モードでキーワード供給時に例外、`proc { \|a, b\| }.call(1, **{})`は`[1, nil]` [R] |
| 可変供給（`range`） | `yield(*xs)`、0〜3値、センチネルまたはセンチネルArray | G1 (Q18) | `m([1, "s"]) { \|a, b\| }`は`a = 1`に着地[R] |
| Hashで終わるArray | キーワード宣言ありの要求に対して | G1 | `\|a, b, k: 0\|`は`b` = そのHashに着地[R] |

第2層はパラメータリストをテキストとして生成し、CRubyで実行し、Prism、`SlotDemand`、`SlotLanding`を通して読み取る:

| ソース | CRuby [R] | 射影 |
| --- | --- | --- |
| `\|a,\|` | Procは`[1, "s"]`を`1`として着地、lambdaは2値で例外 | lenientではrest、strictでは非rest |
| `_1`、`_2`単独、`_3`単独、`it` | `proc { _2 }`はアリティ2で展開する、`_1`と`it`はArrayを保持 | 最大インデックス、`it`は展開しない1スロット |
| `\|a; b\|` | `b`はブロックローカル | パラメータではない |
| `\|(a, b), c\|` | 1スロットののち`to_ary`によるネスト代入 | グループごとに1スロット、ネスト着地は第2のlenient呼び出し |
| `\|a, &b\|`、`\|a, **nil\|`、`\|a, k:\|` | `&b`は何も取らない、`**nil`はキーワードで例外、キーワードはprocモードで例外 | 位置ではない、`:forbidden`、`:declared`（寛容性なし） |

スコープ外: キャリア（carrier）、オプティミスティックマーク、`ruby2_keywords`、ブロック渡し、ブロック位置のlambda、裸ハッシュに対するブレース（#3161）。

### 箇所テーブル

着地を計算する場所ごとの1行: *kernel*、*agrees*、*drift*（オープンIssue付き、修正時に削除）、または*outside*。ドリフト行なしで不一致となる箇所は失敗し、手修正されたのにドリフト行が残っている箇所も同様である。Q7が以下を確認する:

| 箇所 | 期待値 |
| --- | --- |
| `BlockParameterBinder#bind_positionals` (`block_parameter_binder.rb:184–212`) | drift, #3533 |
| `BlockAutoSplat.tuple_table` (`block_auto_splat.rb:147–153`) | drift, #3533 |
| `BlockAutoSplat::ParameterShape` (`block_auto_splat.rb:52–75`) | procモードでagrees [R]; strictモードなし |
| `arg_type_var_bindings`（`:1987–1988`）、`singleton_bindings` (`:2446–2456`) | drift, #3532 |
| `arguments_at_variable` (`:1880–1895`) | 回答する範囲でagrees |
| `MultiTargetBinder.slot_offsets` (`multi_target_binder.rb:371–374`) | agrees |
| `ForYieldSlots.slots` (`for_yield_slots.rb:92–107`) | agrees;オプショナル要求なし |
| `OverloadSelector.positional_params_for`、`arity_compatible?` (`overload_selector.rb:435–474`) | agrees (strict) |
| `GuardRebinding.block_parameter_scope` (`guard_rebinding.rb:386–405`) | 部分的: requiredのみ |
| `Narrowing.lookup_positional_arg`（`narrowing.rb:2284–2296`）、`lookup_post_return_arg` (`statement_evaluator/def_arguments_and_assertions.rb:337–351`) | drift, #1435 |
| `CheckRules::ArgumentType` (`argument_type.rb:302`, `:554`) | 対象サブセット上でagrees（`:755`）[V] |
| `ExpressionTyper#bind_params_from_call_types`（`expression_typer.rb:3807`）、`:2990`の対 | outside: 呼び出し側 |

`.requireds`および`required_positionals`のリーダー数（23ファイルで51箇所の`.requireds`読み取り[V]）を固定することで、新しい箇所の出現が可視化される。

### 唯一の共通通貨としての`BlockSignature`

`MethodDispatcher.expected_block_signature`が順序付きクエリとなる: プラグインソース（#3166）、`IteratorDispatch`、`BlockProbe`。各ソースはシグネチャまたはnilを返し、`BlockParameterBinder`は`signature:`を受け取る。`expected_block_param_types`（`method_dispatcher.rb:628–640`）と平坦化（`:2569–2577`）はY1で削除される（シグネチャ上の合意はフラットリスト上の合意より厳格なため振る舞いスライスとなる）。`ClassKeyedBlockParams.rebind`は現在フラットリスト上でのみ動作するため（`:2355`が`:2357`に先行）、Y1で移植する。スコープ: ブロックリテラル、番号付きパラメータと`it`、`for`インデックス、ガード再バインディング走査、および型変数バインディングのstrictモード。

## 不変条件

| # | 不変条件 | ゲート |
| --- | --- | --- |
| I1 | 宣言されたモジュールグラフ: `MethodLookup`、`TypeVarBinding`、`EnumerableSum`、`ReceiverProjection`は`RbsDispatch`を一切参照せず、`Reach`はどのコンシューマーも参照しない。 | `rbs_dispatch_layering_spec.rb`: 凍結されたエッジテーブルに対するPrism定数参照チェック。 |
| I2 | 公開リストは修正なしには縮小のみ可。 | ミラースペックごとにピン留め。 |
| I3 | `Resolved`は凍結され、2つのビルダーによってのみ構築され、`args`、`block_type`、`block_required`および判定結果を持たない。`for_block`のパスは`method_private?`、`inferred_return?`、`inherited_identity_spaceship?`、`merged_return_type`を一切参照しない。各ビルダーは自身で`SelfSubstitute.for`を呼び出す。 | Prismスキャン、リーダーリストのピン留め、フィクスチャ行。 |
| I4 | (a) `reach.rb`のみが選択エントリー（`OverloadSelector.select*`、`.contested_matches`、`KeywordArguments.distributions`、`ArgumentDistribution.lists`、`FacetDistribution.select`、`SplatArity.expansions`）を参照し、例外はピン留めされた2箇所の`InterfaceShape.accepting`のみ。（b）各reach関数は自身の`RULES`列が示すエントリーのみを参照する。（c）すべての`RULES`行はその種別に一致するフィクスチャ行名を挙げる。 | `call_ladder`に倣ったPrismピン留め、G-P。Q10が（b）を決定する。 |
| I5 | 中立スライスは回答もサイドテーブル書き込みも変更せず、そのゲートが「否」と言えること。 | `--self-test`付きゲートC。 |
| I6 | すべての`Rigor::Type`キャリアは`receiver_descriptor`の分岐か、理由またはIssue付きの`DECLINED_CARRIERS`行である。 | `lib/rigor/type.rb`に対するPrism読み取り。 |
| I7 | 着地はカーネル、射影、およびすべての箇所でCRubyと一致する。 | G-Oと箇所テーブル。 |
| I8 | `SlotLanding`は何もrequireせず、`SlotDemand`はPrismとRBSのみを参照し、`block_probe.rb`はそのどちらも参照しない。 | [ADR-132](../../adr/132-reflective-call-view/) WD2に倣った衛生スペック。 |
| I9 | `TypingState.slots`はすべてのロードパス下で同一のスロット名集合を持ち、各ロードパスにおいてベースとヘッドで同一の順序を持つ。 | CI上の集合用5ロードパススペック、順序用のゲートC `--load-paths`（WD12のガードレール、並び替えを捕捉する唯一の場所）。#3590で修正: 全エンジンパスは`master`上で同じ名前を異なる順に並べており、プロセスを跨いで位置でスロットを索引付けするものはない。 |
| I10 | `rbs_dispatch.rb`の予算行はスライスごとに減少し1,000行未満になる。どの新規ファイルも800行を超えない。 | `lib_file_budgets_spec.rb`。 |
| I11 | 移動されたコードは、`rescue`で握りつぶされるものを含め`NameError`を送出しない。 | ゲートCのカウント、埋め込みエラー（Q16）。 |
| I12 | 移動された名前は`rbs_dispatch.rb`に依然として定義されていない（現在19個の名前を共有する兄弟間のルールではない）。 | Prism、ゲートN。 |
| I13 | 同一性センチネルは1つの所有者を持ち、イミュータブル即値のみをコピーする。 | I1のエッジテーブル。 |
| I14 | [ADR-129](../../adr/129-type-of-result-memo/)のクロージャスペックがカバーするファイルから出るコードは引き続きカバーされる。 | 新規ファイルごとに1行。 |

**完了条件（#3487）:** `rbs_dispatch.rb`の予算行がないこと、オープンIssueのないドリフト行がないこと、`reach.rb`（P1′では`return_translation.rb`と`block_probe.rb`も含む）以外にピン留めされた2箇所の`InterfaceShape.accepting`以外の選択エントリーを参照する箇所がないこと、コードマップと`inference-engine.md`が各モジュール名を記載していること、M1–P1を通じてゲートCが同一であること。

## スライス

各スライスは1つの担当PRとして当日中にランディングする。`rbs_dispatch.rb`を編集するスライスは前のスライスのヘッドから分岐する。このファイルに対するDISP修正レーンはM3を待つ。ミューテーションアンカーを移動するスライスは同一PR内でそれを更新する。

### WD14チェーン

| Id | スライス | 依存 | 種別 | ゲート | 完了後の行数 |
| --- | --- | --- | --- | --- | --- |
| R0 | `selector`（`:1498–1500`）を`distributable_arguments?`（`:1501`、`method_definition`、`args`、`call_node`のみ参照）の下へ移動。F1の差分を可視化するため単独で行う | — | 中立 | N; −0.51%アロケーション見込み | 2,600 |
| G0 | G-PとG-C: フィクスチャ、スペック、センサスツール、ミューテーションテーブルとシグネチャ、ロードパススペック。`lib/`の変更なし。 | — | 中立 | セルフテストがベース上で19シグネチャを再現 | 2,600 |
| G1 | G-O: `SlotLanding`、`SlotDemand`、両オラクル層、箇所テーブル | — | 中立 | 第1層が不一致0; Q7とQ18がその報告 | 2,600 |
| M1 | `MethodLookup`。`RETURN_TYPE_UNWRAP_DEPTH`をコピー（`:1946`の`mentions_variable?`は引き続き旧定数を参照）、メモはリーダーと共に移動、`recording_memo_parity_spec.rb`を`let(:dispatch)`（`:13`;スタブ`:62`, `:76`, `:153`, `:165`、`send` `:149`）および`resolution_chain_existence_spec.rb:99`で再修飾、`admission_census.yml`のキー付け替え | R0, G0 | 中立（移動） | NおよびC | 約1,900 |
| M2 | `TypeVarBinding`（定数の独自コピー、旧定数は削除）および`EnumerableSum` | M1 | 中立（移動） | NおよびC | 約1,250 |
| M3 | `DECLINED_CARRIERS`付き`ReceiverProjection`、I1およびI6スペック、`ArrayConversion`（`multi_target_binder.rb:7`が層のrequireを停止）、`BlockSignature` | M2 | 中立（移動） | NおよびC | 約1,100 |
| F1 | その場で`Resolved`導入、`ParameterLists`無効化を削除、`selector`引数が変わる場合は`block_aware_fallback_overload_spec.rb:217–218`を変更 | M3 | 中立（リファクタ） | 本体同一性なしのN、C、P、I3; Q1, Q11 | 約1,050 |
| S1 | `return_reach`、`block_reach`、`RULES`、I4ピン留め、承認時に決定 | F1 | 中立（リファクタ） | S1ルール、2回のレビューラウンド | 約1,050 |
| P1 | `Reach`、`ReturnTranslation`、`BlockProbe`をファイルから切り出し、#3487をクローズ | S1 | 中立（移動） | N, C, P | 約400 |
| P1′ | S1が却下または停止した場合のみ（§「S1ルールとP1′」）、#3487をクローズ | F1 | 中立（移動） | N, C, P | 約400 |

R0、G0、G1は同時に開始できる。M1–M3はゲートCを課されるためG0を待つ。

### WD15（yield側）

Y1とY2はv0.5.0から除外された（承認済み）が、設計としては維持される。

| Id | スライス | 依存 | 種別 | クローズ対象 |
| --- | --- | --- | --- | --- |
| K1 | `BlockParameterBinder#bind_positionals`と`BlockAutoSplat`がカーネルに問い合わせ、`inference-engine.md:1121`（先頭詰め、head-first fill）が変更 | G1 | 振る舞い（O, D） | #3533 |
| K2 | `MultiTargetBinder.slot_offsets`、`ForYieldSlots.slots`がカーネルに問い合わせ、`positional_params_for`はアロケーションA/Bがフラットな場合のみ（コピーなし高速パス、`overload_selector.rb:464`、#775） | K1 | Q7が確認すれば中立 | — |
| Y1 | `BlockSignature`がブロックリテラルに到達、`range`またはカウント別`fixed`による可変供給（Q18）、再バインドの移植、フラットリストの削除。`expression_typer.rb`（`:4070–4078`、`:4194`、`:4240–4249`、`:5188`、`:5680–5684`）、`statement_evaluator.rb`（`:4279–4296`、`:8826–8833`、`:8881–8893`）、`guard_rebinding.rb:412`、`repeated_or_writes.rb:814`を編集 | K1; P1またはP1′; #3359 | 振る舞い（O, D, Q8, Q9） | #3485 |
| Y2 | `Enumerator`フロア（`statement_evaluator.rb:4308`）がパスに合流 | Y1; #3344の修正 | 振る舞い、フロアはメンテナー判断 | #3259 |
| Y3 | [ADR-2](../../adr/2-extension-api/)修正を伴うプラグイン`BlockSignature`ソース、ブロックとして渡されたlambdaには決してstrictを適用しない | Y1 | 機能 | #3166 |

Y1が#3359に依存するのは、Y1が編集するタイパーメソッド群が#3359によって本体同一性下で移動されるクラスタ内にあるためであり、そのレーンが両番号を担当する。Y2が#3344（WD8、文種別フックポイント）に依存するのは、`Enumerator`フロアが1つの文種別に手書き配線されたフロー機能であるためである。

### WD14モジュール上の振る舞いスライス

各スライスはゲートDを課され、自身が修正する行を削除する。「S1」は「S1またはP1′」と読む。

| Id | スライス | 依存 | クローズ対象 |
| --- | --- | --- | --- |
| B1 | `block_reach`が不一致呼び出しを戻り値と同様の値ごとに読み、`overloads.first`を決して取らない、合意または空を維持 | S1 | #3531 |
| B2 | すべての漸進的一致ののち合意またはユニオン（Q3）、`ClassKeyedBlockParams`削除、5つの実サイト（Ev16） | B1 | #2823 |
| B3 | 型変数zipが`SlotLanding.fixed(strict: true)`経由で着地しsplatで辞退、`inference-engine.md:413`変更 | M2, G1 | #3532 |
| B4 | セレクタが`TypeVarBinding`経由でメソッドレベル変数の上限を読む | M2 | #3033 |
| B5 | バインディングがファセットメンバーのオーバーロードを選択したリストを読む | S1 | #1369 |
| B6 | 位置リストとキーワードリストがリテラル消去（erasure）後に1つの上限を共有 | S1 | #1869項目3, #2388 |
| B7 | 同一パラメータリストを持つオーバーロードをjoin（ユニオンか`Dynamic`かはメンテナー判断） | S1 | #1462 |
| B8a/b | 定数`Range`または`Set`が要素型を運び、プローブ次に戻り値 | M3 | #3207, #1712 |
| E1 | エフェクトターゲットが新しいエントリーを通じて到達オーバーロードを読む | S1, B3 | #1435 |
| 後続 | #527, #1773, #2215（`MethodLookup`）; #1866; #1124; #1795（分散設計を伴う）; Q14後の#1356 | M1–M3 | — |

### 呼び出し側

#1813、#3161、#3221、#3233は別設計へ移り、#1739は#1813の重複としてクローズされる（`two(*[1, 2])`と`two(*xs)`は双方とも`Dynamic[:one | :two]`を返す[V]）。いずれも承認済み。そのスコープは、呼び出しの引数が型付けされる場所で計算される1つの`ArgumentShape`（末尾ハッシュの種別と空性、splat位置と`Tuple`展開、フォワーディング）であり、これを`Resolved`のビルダー、ユーザーメソッドバインダー（`bind_params_from_call_types`とその対）、および[ADR-84](../../adr/84-cross-file-return-memo-scoping/)戻り値メモキーが読み取り、strictモードの`SlotLanding`を通じて着地させる。これはWD14チェーンではなくG1を必要とし、T2およびサマリー層のコンテキストキー（[callee-summaryノート](../20261202-v050-design-callee-summary/)）より前に着地する。#1813と#3233はまた、ローカル変数の`Tuple`がいつリテラルのままであるかについての[ミュータブル値フロア](../20261202-v050-design-mut/)の回答も必要とする。長期見通しではこれをv0.6に位置づけているが、担当者はまだ決まっていない。

## ロードマップ間で意見が分かれた点

- **バインダーの配置**。 Opus D1（`method_dispatcher/`外、型レベル入力）とFableルール1（`Scope`、`Environment`、`RbsDispatch`、RBS型を持たない）の双方を満たす。`SlotLanding`は整数を取り、`SlotDemand`のみがPrismとRBSを参照する。
- **#3487が何を提供するか**。 v0.5.0で7件のIssueをクローズするFableの単一`CallBinding`ではなく、Ev4とEv14に基づきOpus D1（yield側のみ）を採用し、承認された。
- **バインダーの中立採用**。どちらの長期見通しにも従わない。現在3箇所が誤っており（Ev9）、CRubyに拘束されたカーネル内にバグ互換フラグを入れるのはEv7で却下されたドリフトフラグ案と同じである。ドリフト行が現在の回答を固定し、各修正が振る舞いスライスとなる。
- **選択とバインディング**。当面はOpus D4（分岐を返すインターフェース、ポリシーは呼び出し側）、最終状態としてはFableルール3（双方に1つのスロット割り当て）。v0.5.0でルール3が必要になった場合、変更されるのはK2のセレクタ行のみである。
- **`method_dispatcher/`配下のブロックモジュール**。 `BlockProbe`は存在するが何もバインドしない。その唯一のスロットロジックである平坦化はY1に移る（I8）。
- **探索**はモジュール関数と宣言済みスロットを使い、オブジェクトを作らない。**中立**とは両長期見通しの定義に加えて、陽性対照付き回答センサスを意味する（Ev5）。

## 不具合

本プログラムによって起票。再現コードはベースエンジン上で実行し、Rubyの回答はCRuby 4.0.5で実行した。

**#3531: 呼び出し引数がそのままではどのオーバーロードにも一致しないとき、ブロックパラメータが最初のオーバーロードからバインドされる**。

```ruby
class K
  def blk: (Integer) { (Integer) -> void } -> Integer
         | (String) { (String) -> void } -> String
end
```

```ruby
def f(flag)
  u = flag ? 1 : "s"
  K.new.blk(u) { |v| Rigor.dump_type(v) if v.is_a?(String) }
end
# return: Integer | String.  v: 実行時が"s"のときに通る分岐内で`bot`。
```

スーパータイプ引数やどのオーバーロードも受け取らない引数（`blk(:sym) { |v| }`）でも`v`が最初のオーバーロードにバインドされる。メカニズムはEv8であり、`rbs_dispatch.rb:2416`と`overload_selector.rb:99–100`のコメントは逆の意図を述べている。#2823（不精密な引数）ではないが関連する。実サイトは1箇所、Mastodonの`RequestPool#with`。B1で修正される。

**#3532: 型変数バインディングが引数を`required + optional`に対してzipしている**。

```ruby
k.opt_t(1)          # [T] (?T, Integer) -> T?   Rigor: 1?            Ruby: 1はIntegerに着地; Tは未束縛
k.vt(1, *["a"])     # [T] (T, T) -> T           Rigor: 1             Ruby: "a"が2番目; vt(1, "a")は"a" | 1
k.rest_t(1, "s")    # [T] (*Integer, T) -> T    Rigor: Dynamic[top]  Ruby: Tは"s"（精度のみ）
```

箇所はEv19のとおりであり、`inference-engine.md:413`がこのzipを規定している。B3で修正される。

**#3533: ブロックリテラルの位置パラメータが先頭詰めカーソルで埋められている**。

```ruby
k.three { |a, *r, z| }               # (Integer, String, Symbol)  Rigor z: String           Ruby: Symbol
k.two { |a, b = 9, c| }              # (Integer, String)          Rigor b: String, c: top   Ruby: b = 9, c = String
[[1, "s"]].each { |a, b = 9, *r, c| } #                           Rigor c: Dynamic[top]     Ruby: "s"
```

箇所はEv9のとおり（バインダーのpostがoptionalの直後に続きrestを無視し、`block_auto_splat.rb:144–146`のタプルテーブルのコメントは長いタプルでのみ成り立つ）。`inference-engine.md:1121`が先頭詰めを規定している。K1で修正される。

**新規でないもの**。 `kw(u, k: 1)`は#1869項目3であり、B6向けに独立したIssueへ分割予定。#2823には5箇所の実サイトがあり（Ev16）、一部は#3531のユニオン行の可能性がある。`pos(Dynamic[Integer | String])`は#1368である。OpusのN3（`receiver_descriptor`が`Intersection`、裸の`Interface`、`App`、`Result`、`Maybe`を辞退する件）はQ6の結果待ちである。

## 未解決の問い

いずれもR0、G0、G1およびM1–M3をブロックしない。

| # | 問い | 計測 | 決定事項 |
| --- | --- | --- | --- |
| Q1 | `Resolved`はアロケーションコストを増やすか？ | R0マージ後からF1までの`engine_alloc_ab`、3回実行 | `:2335`、`:2339`を超えた箇所でのみプローブ値を構築するか |
| Q2 | 2つのパスが分岐する頻度はどの程度か？ | 計測済み: Ev16 | B1/B2の優先度のみ |
| Q3 | B2の精度コスト | サーベイ上の`engine_diag_diff`、センサス遷移、5箇所に限定 | 合意、ユニオン、または`Dynamic[top]` |
| Q4 | キーワードトリガーの差異はドリフトか？ | 任意のキーワードハッシュで分配に入るS1ヘッド分岐 | 設計行かドリフト行か |
| Q5 | `call_node`なしでのプローブ探索は回答を変えるか？ | ベースとミュータント下での`extend`候補行 | フィクスチャ行、または「観測可能な差異なし」の設計行 |
| Q6 | どのキャリアが`receiver_descriptor`で辞退するか？ | prependでキャリア別の`nil`をカウント | `DECLINED_CARRIERS`の理由またはIssue |
| Q7 | どの箇所がCRubyと不一致か？ | G1のアダプタ群 | ドリフト行、K2の中立性 |
| Q8 | 常に`BlockSignature`を返すか？ | `engine_alloc_ab`下の2つのY1ヘッド | +0.1%を超えない限り維持 |
| Q9 | Y1の精度コスト | 可変スロット回答数のカウント、core RBSブロックの走査 | フロアかユニオンか |
| Q10 | I4（b）はその存在価値に見合うか？ | S1のヘッド上で3通りの方法でルールを手追加 | I4（b）の維持または廃止 |
| Q11 | `Resolved`はラチェットを動かすか？ | `rigor coverage --config .rigor.gates.yml` | `sig-gen`からの`sig/`行 |
| Q12 | バインディングzipは診断に到達するか？ | `arg_type_var_bindings`でのENV制御カウント | B3の優先度 |
| Q13 | いずれかの対象がミュータントDを観測するか、`redmine`と`lib`は何を観測するか？ | プライベートコピー上のA、B、D、E | ゲートCのサーベイリスト |
| Q14 | #1356が`Float \| Integer`ではなく`Dynamic[top]`を返す件 | `distributed_argument_return`の各出口をログ | 再トリアージ |
| Q15 | どのコーパスが8つのスリップを観測するか？ | `lib`とサーベイコピー上のスリップ実行 | ルールごとにスライスが引用可能なコーパス |
| Q16 | モジュールごとに埋め込んだ`NameError`がコーパス上で現れるか？ | セルフテストミュータント | 移動前のフィクスチャ行 |
| Q17 | プローブがprivateメンバーのブロックをバインドするのは設計かドリフトか？ | 呼び出し自身のレポートを確認 | `public_only`行の種別 |
| Q18 | `range`はCRubyと一致するか？ | G1の可変供給次元 | `range`かカウント別`fixed`か |
| Q19 | M1–P1のスペックは`verify_partial_doubles`下でパスするか？ | 有効にして実行 | スコープ限定かスイート全体設定か |

## リスク

- **フィクスチャは列挙されたルールしか見ない**。レッドチームの8つのスリップは最初の20行をすり抜けた。フィクスチャ行とミュータントを持たない`RULES`行はI4（c）とセルフテストに失敗する。Q15がルールとコーパスを対応付ける。
- **純粋移動は構成上安全とは言えない**（Ev15）。`NameError`カウント、ゲートC、埋め込みエラーがこれに答え、何も送出しない古いコピーはI12がカバーする。
- **F1とS1はホットパスに触れる**。その文言が誘発する各スリップには今や行、`RULES`行、不変条件が用意されている。
- **S1は判断事項である**。 B1、B2、B5、E1がP1′のモジュール上でより単純であると判明すれば、S1を却下しても他にコストはかからない。
- **オラクルは算術と射影を検査し、キャリアは検査しない**ため、バインダーは自身のスペックを保持する。`range`は未構築である。
- **Y1は健全性のために精度をトレードオフし**、最も多くの依存関係を持つ。Q9とそのコーパス差分がそれを計測する。
- **ホットファイルの衝突**: `rbs_dispatch.rb`は1日あたり約0.6回のファーストペアレントマージを受けている[P]。スライスは当日中にランディングさせる。
- **未再検証事項**: 静的センサス、Opusの呼び出し回数、履歴テーブル、ファイルサイズはコンサルテーションの報告値である。

## 付録: レッドチーム

レッドチームは最初の統合を、ベースエンジン上にモデル化した8つのスリップ、`NameError`の`TracePoint`付きセンサス、初回フィクスチャに12個の呼び出し行を追加したプロジェクト、フィクスチャコーパス（385ファイル、68,201センサス行）、カーネル外の40個のCRuby形状、およびRSpecスタブプローブで攻撃した。スリップ下で`lib/rigor/inference`やサーベイは実行しなかった（後に統合が`lib/rigor/inference`上でM1を実行した、Ev15）。レッドチームは、初回フィクスチャがスリップを1つも検出しないこと、ゲートNがM1定数スリップを見逃すこと、3箇所のrescueが移動エラーを無音にすることを発見した。有効だったもの: admissionセンサスのキー付け替えとコピーされた`NOT_DISTRIBUTED`は即座に派手に失敗し、選択はADR-46エッジを記録せず、オラクルの次元外の24個のエンジン呼び出しにおいてエンジンはCRubyがバインドするものをバインドするかフロアした。

High: 中立スライスが回答を変え、かつ割り当てられたすべてのゲートをパスするもの。Medium: ありそうなスリップを要するゲートの隙間。Low: まれな形状または未記載のスコープ。32行のうち24行が取り込まれ、2行が絞られ、1行が一部却下され、2行が計測待ち、3行が対応不要となった。

| 行 | 攻撃 | 重要度 | 処置 |
| --- | --- | --- | --- |
| A1 | `RETURN_TYPE_UNWRAP_DEPTH`は`MethodLookup`外で読まれており、それなしで移動してもゲートNをパスする | High | 取り込み: M1でコピー、移動にゲートC、`NameError`カウント |
| A2 | 移動後の本体内の未解決名がrescueされた辞退になる | High | 取り込み: カウント、埋め込みエラー（Q16）、移動ごとの定数リスト |
| A3 | 移動された`def`がprivateコピーとして残される | Medium | I12へ絞込み（兄弟は現在名前を共有している） |
| A4 | ADR-129クロージャスペックがスロット宣言ファイルのみを強制ロードする | Medium | 取り込み: I14 |
| A5 | 削除されたメソッドへのスタブが`verify_partial_doubles`なしでパスする | Medium | 取り込み: `let`経由で再修飾、Q19 |
| A6 | `inspect`経由のセンサス、位置情報のない`for`行 | Medium | 取り込み: `census_dump`、出現順キー、`for`行 |
| A7 | コピーされた同一性センチネルが`equal?`を壊す | Low | 取り込み（I13）、Symbol `EXTEND_OWNER_STOP`については却下 |
| A8 | 共有されたブロックなし`SelfSubstitute`判定が`merge!`のブロック値を失う | High | 取り込み: 行、`RULES`行、値オブジェクトに判定を持たせない |
| A9 | 共有resolveがメンバー辞退をプローブに持ち込む | High | 取り込み: 4つの`RULES`行、フィクスチャ行、I3; Q17 |
| A10 | プローブの探索が`call_node`を得る | Medium | 計測: Q5 |
| A11 | クラスから`selector_self`を取得 | Medium | 取り込み: `Box#same`行 |
| A12 | 無条件由来が誤った`static.value-use.void`を生む | High | 取り込み: `void`行、「同一」にライター行、`bleeding_edge`実行 |
| A13 | S1が自身の陽性対照を書き換える | High | 取り込み: 固定シグネチャ |
| A14 | `InterfaceShape.accepting`が第3の選択ドライバである | Medium | 取り込み: I4（a）と`RULES`行 |
| A15 | スペックの`send`が誤ったスライスにスケジュールされている | Low | 取り込み |
| A16, A17 | admissionキー付け替え、ADR-46エッジ並び替え | — | 対応不要 |
| B1–B3 | `\|a,\|`、番号付きパラメータ、ブロックローカル、ネストグループは射影の問い | Med./Low | 取り込み: ソースレベル行付き`SlotDemand` |
| B4, B5, B8 | procモードでの`**nil`、空`**{}`、必須および未知キーワード | Low/Med. | 取り込み: 要求種別、供給存在性、位置のみの寛容性 |
| B6 | `fixed`の和集合としての`range`がカウント1の展開を見逃す | Medium | 次元として取り込み、Q18 |
| B7 | Hashで終わるタプル | Low | 取り込み |
| B9, B10 | ブロック位置のlambda、`ruby2_keywords` | Low | スコープ外として明記 |
| C1, C2 | #3359に対するY1、#3344に対するY2 | Medium | 取り込み: 明示的依存関係 |
| C3 | マージされた`TypingState.slots`の順序が未検査 | Low | 絞込み: ロードパス比較、リテラルリストなし |
| C4 | Y1が`ClassKeyedBlockParams.rebind`を落とす、ゲートDが`plugins/`を省く | Medium | 取り込み: rebind移植、ゲートDがpluginsとexamplesを読む |
| C5 | S1停止ルールの定義が曖昧 | Medium | 取り込み: 1つのルール、Q2をmasterで計測 |
