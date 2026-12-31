---
title: "ADR-139 — 制御フローエッジは名前リストではなくソーススコープから構築する"
description: "rigortype/rigor docs/adr/139-control-flow-edges-from-source-scopes.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/adr/139-control-flow-edges-from-source-scopes.md"
sourcePath: "docs/adr/139-control-flow-edges-from-source-scopes.md"
sourceSha: "cf4b43539aa84e079001ca2f05e50ffbf0a03990abd716ac5fb28591f0cd6628"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-31T03:46:26+09:00"
translationStatus: "translated"
sidebar:
  order: 4139
---

Status: **Accepted, 2026-12-06.**

Tracked in: #3789.

Grounding:
- 制御フローエッジファミリーに関する2件のブラインド設計協議（2026-12-06、`ed5af3224`上、#3789に要約）: Ruby 4.0.10に対して判定された生成エッジ×ストレージマトリクス、およびRigorの`lib`、yard、mail、net-ssh、tdiary-core上で計測されたraise規則と`while`/`until`フロアの実行時プロトタイプ。数値は#3789の記載どおりに引用している。
- メンテナーは2026-12-06に推奨設計を批准した（#3789）。
- #1397および#1837: rescue入口での精密なjoin（構築された後に撤回）。
- ADR-49アーキタイプ: deliberative（熟議型）。重要度: high（高）。落としすぎるフロアは`begin`の後ろの真陽性を失い、残しすぎるフロアは正しいプログラム上の誤検出（finding）となる。

## コンテキスト

制御フローエッジとは、節（clause）、ループやブロックの本体、またはそれらの後ろのコードが入っていくときのスコープである。すべての非局所エッジはそのスコープを同じ方法で構築する。すなわち、エッジの入口スコープをコピーし、本体の構文的な書き込みスキャンが見つけた名前をパッチする。該当するエッジは`rescue`、`rescue`修飾子、`ensure`、`retry`、`while`/`until`/`for`/`loop do`のバックエッジ、ブロックの書き戻し（write-back）、および`when`アームである。いずれも本体の評価が生成したスコープを読み取らず、すべてのフィールドに対する規則をすでに持つ`Scope#join`（`lib/rigor/scope.rb`、`#join`および`#build_joined_scope`）も使っていない。

これらのスキャンは名前リストである。すなわち、`ClauseWidening::WRITE_NODES`（`lib/rigor/inference/clause_widening.rb`）、`StatementEvaluator#clause_fact_scope`内のraiseポイントテーブルフィルタ、`RETRY_KIND_TABLES`、およびブロック書き戻し走査（`CapturedLocals.writes(…, ivars: true)`）である。それぞれが特定のストレージ種別のノードクラスを列挙しているため、リスト外のすべてのストレージ種別、書き込みスペル、および構文要素は入口の答えをそのまま保持する。#3789が扱うIssueはこの単一のギャップのセルである。masterではマトリクス内の168セルのうち57セルが陳腐化している（`spec/fixtures/oracle_rows/edge_matrix.yml`）。クラス変数は19個の非制御エッジのうち15個で陳腐化しており、`for`と`loop do`は通常のローカル変数についてさえ陳腐化している。

また、このスキャンは正しいコードに対しても報告を行う。本体が1回書き込み、節が言及しない名前は、節を通じて入口の束縛を保持するため、`x = nil; begin; x = "s"; work(s); rescue ArgumentError; end; x.upcase`はRubyが決して到達しない`call.possible-nil-receiver`を報告する。

## 決定

**基準: エッジのターゲットは、すべての`Scope`フィールドにわたるソーススコープの関数である**。入口スコープはそのソースの1つにすぎない。どのエッジも名前リストを読み取らない。関数の精密化（refinement）は、すべてのソースを包含する場合にのみ保持される。

規則は次のとおりである。

- **R1.**エッジのターゲットは`Scope`のすべてのフィールドにわたってそのソースから計算され、フィールドのクラスがその方法を決定する（WD1）。入口はソースの1つにすぎない。
- **R2. raiseエッジ（`rescue`、`rescue`修飾子、`ensure`）は同一性またはフロアである**。束縛（binding）が生存するのは、到達したすべてのソースが同一のオブジェクトを保持する場合のみであり、それ以外は`Dynamic[top]`となる。一部のソースでのみ束縛されている名前も`Dynamic[top]`となり、未束縛にも`nil`にも決してならない。ファクト（fact）も同じ同一性テストで生存し、それ以外は破棄される。定数は`Scope`内に束縛を持たないため、すべてのソースが依然としてそのナローイングが作られたときのガードレコードを保持している箇所でもナローイングが生存する（その場合、本体はそれをさらにナローイング（narrowing）しただけだからである）。マークは`Scope#join`における自身の規則に従い、ソース全体にわたって畳み込まれる。#3773のロンダリング（launder）テーブルが着地すれば、そこに列挙されたマークについてはその規則が優先される。ソースはmay-raiseポイントのpre-scopeである（WD3）。
  1つの内容スキャンが同一性テストを補完する。オペランドにネストされた呼び出しはスコープにエフェクトを適用しないため（[#1257](https://github.com/rigortype/rigor/issues/1257)）、`work(fill!(xs), s)`はすべてのソースで`xs`を同一の`[]`のまま残す。テストを生き延び、かつそのオブジェクトを本体がミューテーションした可能性のあるローカル変数は、リテラルシェイプ（shape）ではなく内容フロア（`Array[Dynamic[top]]`）を読む。このスキャン（`ClauseContentFloor`）は#1257とともに削除される。
- **R3. バックエッジおよび出口エッジは提案と検査（propose and check）である**。既存の不動点（fixpoint）とオーバーレイは提案者（proposer）として残る。すべてのフィールドにわたる単一の`closed?(target, sources)`が、提案が包含しないものをすべてフロアする。`BodyFixpoint`は最終パスの前にワイドニングを行うため、同じパス数でそのパスが検査になる（#1220）。アームエッジおよびjoinエッジは`Scope#join`の既存規則の下での前方マージであり、これらにも`closed?`が適用される。
- **R4. ゲート**（§「ゲート」）: フィールド行テーブル、ノードクラスエッジテーブル、生成されたエッジマトリクス、specモード監査、名前リストの排除を維持するラチェット（ratchet）、および各スライス（slice）での診断・型付けセンサス・アロケーションA/B計測。

### WD1 — 単一のフィールド行テーブル（ADR-138 G2と共有）

`Scope::FieldPolicy::ROWS`（`lib/rigor/scope/field_policy.rb`）は`Scope`の各フィールドにつき1行（そのクラスとフェイルクローズ値）を保持する。ADR-138 G2は実行ポイントにおけるフローテーブルごとのポリシー行を求めているが、2つ目のテーブルを保持するのではなく、これらの行に自身の列を追加する。

| クラス | フィールド | エッジでのフェイルクローズ値 |
|---|---|---|
| binding | `locals`, `ivars`, `cvars`, `globals` | `Dynamic[top]` |
| fact | `fact_store`, `indexed_narrowings`, `method_chain_narrowings`, `constant_narrowings`, `bot_guard_classes`, `struct_fold_safe_locals` | なし（absent） |
| mark | `declaration_sourced`, `published_constant_sourced`, `repeated_or_writes`, `optimistic_locals`, `optimistic_ivars`, `local_origins`, `ivar_origins`, `guard_records`, `construction_facts`, `report_doubts` | ソース全体にわたって畳み込まれた、そのフィールド自身の`Scope#join`規則 |
| frame | `self_type`, `source_path`, `lexical_nesting`, `singleton_class_body`, `opaque_block_self`, `block_self_unknown`, `match_frame`, `declared_refinements` | 入口の値 |
| side table | `dynamic_origins`, `void_origins`, `plugin_typed_calls`, `optimistic_origins`, `sequence_doubts` | 参照による共有 |
| environment | `environment`, `discovery` | 入口の値 |

`construction_facts`はファクトではなくマークである。その集合は共通部分（intersect）をとるが、その`:grown`メンバーは和集合（union）でjoinしてキャリア（carrier）をフロアするため（`Scope#join_fact_sets`）、集合を破棄するとフロアが失われる。`self_type`はフロー内でナローイング（narrowing）によって書き換えられる（`Scope#with_self_type`）。入口の値が健全であるのは、1つの本体内では入口がエッジのすべてのソースを支配し、そこでは`self`が決して再束縛されないからである。

マーク自身のjoinを畳み込むことで、入口が保持しパス出口が保持しないwithholdマークが破棄される（#3778、#2928）。現状では両エッジとも型のみを比較している。

### WD2 — raiseエッジはjoinしない

raiseエッジでの精密なjoinは却下する。#1397はこれを構築した（raiseポイントのレコーダーと、rescue入口への名前単位のjoin）。4回のレビューを経てもなお正しいコードに対して報告を行っており（再送出スコープに通常出口が含まれていた内部`ensure`）、#1837がそれを現在の`Dynamic[top]`規則に置き換えた。この理由は一般化できる。raiseソース集合は時間に関して過大近似する。すなわち、どのraiseもそこから開始しないスコープを保持する。joinはそれぞれの偽のソースをユニオンメンバーに変え、ユニオンメンバーは報告になる。したがってraiseエッジでは過大近似は`Dynamic`へ向かって縮退しなければならず、同一性またはフロアがそれを実現する。受容テストも同様により安全とは言えない。`x = v ? "s" : nil; begin; x = "s"; work(s); rescue; x.upcase; end`では、入口の`"s"?`が本体の`"s"`を受容して保持されてしまい、節に到達しえない`nil`を報告することになる。

*cover*規則（残りを包含するときに最も広いソースを保持する）は後のスライスであり、単独で計測される。

### WD3 — raiseソースはmay-raiseポイントのpre-scopeである

raiseソースはmay-raise*ポイント*が部分式粒度で開始するときのスコープであり、その後ろのスコープではない。`r = nil; begin; r = work(s); rescue; r; end`ではraiseは書き込みの前に起きるため、`r = work(s)`のpost-scopeはどのraiseもそこから抜けないスコープである。post-scopeを記録していたことが#1837が`Dynamic`にフォールバックした理由である。

ステートメントのpre-scopeでも十分ではない。ステートメントは自身のmay-raiseポイントの前に書き込むことがある。`x = nil; begin; work(x = "s", Integer(s)); rescue ArgumentError; x.upcase; end`では、`Integer(s)`でのraiseは`x = "s"`の後で開始するため、ステートメントのpre-scopeの集合では`nil`が保持されて報告されてしまう。masterはそこで`Dynamic[top]`と読み取っており、E2はこれを退行させてはならない。

したがって、E1のレコーダーがポイント粒度に達するまで、暫定規則は精密ではなくフェイルクローズとする。

- may-raiseポイントを含むステートメントは、そのpre-scopeだけでなくpost-scopeもソースとして寄与する。同一性またはフロアの下では、チャネルを問わず（書き込み、呼び出し先のエフェクト`work(init!, …)`、スロットまたはファクトの書き込み）、そのステートメントが変更したすべてのものがフロアされる。名前リストは関与しない。
- ステートメントが書き込み、その内部でリセットする（そのためpost-scopeがpre-scopeと一致する）名前も、そのステートメントが寄与するソースにおいて、当該フィールドのフェイルクローズ値（WD1）へフロアされる。

この暫定規則はE1が着地するまでR1およびEG5から免除される。書き込まれた名前の検査はスキャンであるためである。余分なソースは精度を落とすだけであり、ADR-138の実行ポイント述語が後に精度としてソースを取り除く。

### WD4 — `Kernel#loop`はバックエッジを持つ

`loop do … end`はそのブロックを繰り返し実行するため、エンジンが即時と読み取る他の反復ブロックと同様にバックエッジを持つ。現在、それが再束縛するキャプチャは呼び出しサイトの束縛を保持している（`block_call_timing.rb`）。その出口には2つの入力がある。

- R3の下で提案・検査される各`break`サイトのスコープ。
- `loop`は`StopIteration`をrescueするため、本体内のすべてのmay-raiseポイントのraiseソース（WD3）をR2の下で畳み込んだもの。

出口ターゲットは両者のjoinであり、両者が一致しない箇所ではすべてR2フロアが勝つ。ほとんどのループの後ではこれにより精度が失われる。これは偽陽性ではなく真陽性の喪失である。E5がこの喪失を計測し、`StopIteration`ソースをそれを送出しうる呼び出しに絞る可能性がある。タイミング不明のブロックはADR-138 WD3およびWD5に従う。

## エッジとそのソース

`Inference::ControlFlowEdges`（`lib/rigor/inference/control_flow_edges.rb`）は、すべてのPrismノードクラスに対し、それが所有するエッジを以下の種別で与える。

| 種別 | ターゲット | ソース | 規則 |
|---|---|---|---|
| raise | rescue節またはrescue修飾子節の入口、raiseパス上のensure節の入口 | 本体の入口と、本体のフレームが評価するすべてのmay-raiseポイントのpre-scope（WD3、ネストしたループパスと終了分岐を含む）。ensureの場合は各rescue節と`else`のものも含む | R2 |
| back | ループ本体の入口、反復する即時ブロック本体（WD4）、`retry`または`redo`が再突入する本体 | 入口、ターゲットから評価された本体の各出口（フォールスルーおよび各`next`）、各`redo`サイトのスコープ（条件をスキップする）、各`retry`スコープ | R3 |
| exit | ループまたはブロック呼び出しの後ろのスコープ | 0回反復スコープ（存在する場合）、最終パスの出口、各`break`スコープ | R3 |
| arm | 次の`when`または`in`節 | 前の節の条件が失敗エッジに残したスコープ | `Scope#join`の下での前方マージ、`closed?`を適用 |
| join | `if`、`case`、`&&`/`\|\|`、条件付きまたは安全ナビゲーション書き込み、パラメータデフォルトの後ろ、`begin`の後ろのマージ | 各アームの出口 | `Scope#join`の下での前方マージ、`closed?`を適用 |
| jump | 独自のものはない: `break`、`next`、`return`、`throw`はexitエッジ、backエッジ、またはreturnエッジが読み取るシンク（sink）へ自身のスコープを渡す。`ensure`を抜けるジャンプはまずその節の入口のソースとなり、その節のエフェクトが適用された状態でシンクに到達する | | |
| deferred | 後で実行される本体 | ADR-138 WD3 | ADR-138 |
| frame | `def`、クラス、モジュール、またはプログラム本体 | 外側の本体からのものはなし | 自身の入口 |

`ensure`は3つのパスで実行される。

- **通常完了**。入口は本体の出口スコープ（`else`またはrescue節の後ろ）であり、節の後ろのスコープはその出口に節のエフェクトを加えたものである。
- **raise**。入口は上記のraiseソース全体に対するR2ターゲットであり、例外は節の後ろへ継続する。
- **ジャンプ**。節を抜けて本体から出る各`return`、`break`、`next`、または`throw`スコープは、R2の下でその入口のソースとなる。その後、ジャンプは節のエフェクトが適用された状態で自身のシンクへ継続する。`x = nil; begin; x = 1; return; ensure; x.succ; end`では、節はmasterと同様に`x`を`Dynamic[top]`として読み取る。E3はこれを退行禁止フィクスチャとして維持する。

`closed?`および後のcoverスライスにおける同一性テストの代替で使われる、各フィールドクラスにおける*包含する（covers）*の意味は次のとおりである。

| クラス | ターゲットのエントリーがソースのエントリーを包含する条件 |
|---|---|
| binding | ターゲットがすべてのソースの値を受容すること（現行の`retry_binding_accepted?`: `Dynamic`を持つソースは`Dynamic`メンバーを持つターゲットによってのみ包含される） |
| fact | すべてのソースに同一のものが存在する場合にのみ存在すること |
| mark | ソース全体にわたるマーク自身のjoinが与える値であること。和集合でjoinされるマークはいずれかのソースが保持していれば保持され、共通部分でjoinされるマークはすべてが保持している場合にのみ保持される |
| frame | すべてのソースを支配する入口の値であること |
| side table、environment | 参照により共有される。常に包含する |

## ゲート

| | 不変条件 | ゲート |
|---|---|---|
| EG1 | すべての`Scope`フィールドが行を持つ（WD1）。 | `spec/rigor/scope/field_policy_spec.rb`が行と`Scope#initialize`のパラメータを比較し、行のないフィールドがあれば失敗する。E1からは`scope.rb`のロード時にも検査が実行される。 |
| EG2 | すべてのPrismノードクラスは直線的、未評価（`defined?`）、または自身のエッジを明記している。 | `Inference::ControlFlowEdges`（`lib/rigor/inference/control_flow_edges.rb`）および`spec/rigor/inference/control_flow_edges_spec.rb`。ADR-138 G1は実行ポイントのために同じノードクラスを分類しており、単一の列挙である。 |
| EG3 | すべての（エッジ,ストレージ）セルはCRubyに対して判定される。 | `spec/integration/edge_matrix_spec.rb`: セルは`spec/fixtures/oracle_rows/edge_matrix.yml`の2つのリストの直積であるため、新しいストレージスペルは列になり、新しい構文要素は行になる。陳腐化したセルには`stale(#N)`がピン留めされ、状態または答えが動いたセルは再ピン留めされるまで失敗する。制御行はすべての列に精密に答えなければならない。 |
| EG4 | 高速パスは定義と等しい。 | specモード監査: 各エッジサイトはソース全体にわたる定義的畳み込みによってターゲットを再計算し、比較する。 |
| EG5 | 名前リストは復活しない。 | 本ADRが廃止する書き込みスキャン定数に対するラチェット。 |
| EG6 | 移動は何も変えず、振る舞いスライスは名指したものだけを変える。 | 各スライスで`tool/engine_diag_diff.rb`、`tool/typing_census.rb`、および`tool/engine_alloc_ab.rb`を実行する。 |

## スライス

各1つのプルリクエストであり、すべて#3789で追跡される。E0からE3は現在のエビデンスに基づいて着地し、E4のパス数がE5からE7をどこまで進めるかを決定する。

| スライス | 内容 |
|---|---|
| E0 | 本ADR、読み手なしのフィールド行テーブル（EG1）およびノードクラスエッジテーブル（EG2）、現在の答えでピン留めされたエッジマトリクス（EG3） |
| E1 | raiseポイントレコーダー: 各may-raiseポイントのpre-scope、オペランド書き込み（レコーダーがステートメントより細かくなるまでWD3に従いフロア）、即時ブロック本体 |
| E2 | ステートメントレベルにおけるR2の下でのrescueおよびrescue修飾子（`Scope#at_raise_edge`）（オペランド位置は#4037で続く）、`clause_fact_scope`を削除し、`ClauseWidening`の内容半分をR2が#1257の修正まで保持する補完である`ClauseContentFloor`へ縮小。WD3の`work(x = "s", Integer(s))`の例は退行禁止フィクスチャとする（節はmasterと同様に`x`を`Dynamic[top]`として読み取る） |
| E3 | R2の下でのensure（raiseパスおよびジャンプパス）。このエッジのみが依然として読み取っていた`#ensure_writes`、`#clause_writes`、および`#widen_clause_entry`を削除し、#4037がオペランド位置の節をそこから型付けしなくなった時点で`ClauseWidening`も削除する。`x = nil; begin; x = 1; return; ensure; x.succ; end`を退行禁止フィクスチャとする |
| E4 | `closed?`、R3の下での`while`/`until`（パス数を計測） |
| E5 | `for`、`loop do`、`loop do`の`StopIteration`ソースがもたらす精度コストを計測（WD4） |
| E6 | `retry`、retryワイドニングは検査付き提案者として残す |
| E7 | 同一性差分としてのブロック書き戻し |
| E8 | `when`および`in`アーム、どのスライスも提案者として残さなかったものの削除 |

## 却下された代替案

| 代替案 | 却下理由 |
|---|---|
| raiseエッジでの精密なjoin | #1397（WD2）。 |
| raiseソースをmay-raiseステートメントのpost-scopeとする | raiseは書き込みの前に起きる（WD3）。 |
| スキャンごとにストレージ種別を1つ追加する（各名前リストに`cvars`と`globals`を足す） | ストレージは3つの軸の1つにすぎない。書き込みスペル（`h[:k] += v`）と構文要素（`for`、`loop do`）が他の軸であり、各リストに3つすべてが必要になる。 |
| ADR-138の改訂とする | ADR-138は実行ポイントでファクトがいつ消滅するかを決定し、本ADRはエッジが何を運ぶかを決定する。両者は2つのテーブルを共有する（WD1、EG2）。 |

## 結果

- プラス面: 57個の陳腐化セルがIssueごとの個別修正ではなく1つの規則に収束し、各スライスの着地に伴って書き込みスキャン、種別ごとのretryテーブル、および名前ごとのオーバーレイが削除される。R2のプロトタイプは#2064の2件の偽陽性と#1464の陳腐化したグローバル変数を取り除き、実行した5つのコーパスに診断行を1つも追加しなかった。
- マイナス面: R2は本体がナローイングのみを行うローカル変数について、rescue節内では現在のスキャンより精度が低く、`begin`の後ろでは真陽性を黙らせることがある（`r = nil; begin; r = fetch; rescue; warn; end; r.x`）。プロトタイプでは、masterが`String`と読み取るところで#2493の`buf`を節内で`Dynamic[top]`と読み取る。E2はこれを受け入れる。
- 引き継ぎ事項: `Scope`の外に保持される状態（#2798）は本規則の対象外である。不動点収束（#1260、#2678）は本規則によって変わらない。

## 他のADRとの関係

- ADR-138: フィールド行テーブル（そのG2）およびノードクラス列挙（そのG1）を共有する。その実行ポイント述語は後にWD3のraiseソースを狭める。
- ADR-56およびADR-135: 内容joinおよび可変値フロアは維持され、ここでは提案者となる。
- ADR-4: ステートメント評価器が非局所エッジをまたいでスコープをスレッド化する方法を精密化する。
