---
title: "スライスM1後のADR-135: 可変値フロアに関する2つのコンサルテーション"
description: "rigortype/rigor docs/notes/20261204-adr135-mut-floor-consult.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261204-adr135-mut-floor-consult.md"
sourcePath: "docs/notes/20261204-adr135-mut-floor-consult.md"
sourceSha: "1a62484928075272c957b80bafe383aee212159e5e58476d4fd233cacbf37314"
sourceCommit: "386dbefb78394afe8be1bc8af033dce7b64106ba"
translationStatus: "translated"
sidebar:
  order: 20267204
---

ステータス: 批准された決定の背景にあるリサーチノート。メンテナーは2026-12-04に[ADR-135](../../adr/135-mutable-value-floor/)をコンサルテーションのオプション1bへ改定したうえで承認した。ADRの§「Amendment 2026-12-04」が決定事項を保持している。ここにある内容はすべて、その裁定が参照したエビデンスであり、2026-12-04に記述された。数値はスライスM1のブランチ（PR #3644、エンジンコミット`6dd612a01`、`origin/master` `f140f4265`上のADR-135 S3の規則のプロトタイプ）で計測された。ローカルパスはプレースホルダーに置き換えている。

関連: [ADR-135の元になった設計記録](../20261202-v050-design-mut/)。スライスM1の報告はPR #3644の本文と#3557へのコメントである。

`[V]`はコンサルタントがコマンドまたは`file:line`で検証した事項、`[I]`は推論した事項を示す。

## 2人のコンサルタントへの諮問内容

M1は初版ドラフトどおりのフロア（ハッシュシェイプ（shape）から名前的（nominal）型へ）を計測した。21個の健全性マトリクス（soundness matrix）行が`stale`から`sound`へ変わり、プロジェクト内の何も応答しない引き渡し（hand-off）の前後で375件のシード検出（seeded detection）のうち5件が生存した。各コンサルタントは互いの報告を見ない状態でその報告を読み、必要に応じてM1の計測器具を再実行しながら、ADRを承認すべきか、改定すべきか、あるいは狭めるべきかを問われた。

## 統合（コーディネーターによるまとめ、メンテナーが参照）

#### 両コンサルタントが独立に到達した点（高い確信度）
- ドラフトのままADR-135を承認してはならない。
- 「その後S3はそれらの引数行を先に着地させる」を削除する: 行が取り戻すのは17件の検出のみである。
- 「結果（Consequences）」をM1の種別ごとの数値で書き直す。
- レシーバー呼び出しとフレームアクセス（frame access）の部分（#3541 D3および#3578 D4の反転（flip）、21件中7件）のコストはシード検出約1件である。安価で安全であり、どのオプションでも出荷できる。
- 真のトレードオフは、型なしレシーバー（untyped receiver）、`X.new`、または暗黙の`self`への引数引き渡しにある。
- M1の数値には偏りがあるか、下限値である:
  - 失われたシードの大半は死んだローカル変数上にある（370件中297件、後続読み取りがあるのは73件）。
  - GitLabがシードの約3分の2を占めている。
  - シードは人工的なものである。
  - マトリクスはフロア変種間の違いを価格付けできない。

#### 見解が分かれた点
- **Fable**。オプション1bの下でWD1とWD6を改定してADRを承認する: フロアはハッシュシェイプのキー集合を保持する（閉じた、必須キー、漸進的（gradual）な値）。これは計測済みである:
  - 21件の反転すべてを維持。
  - 375件の行なし（rowless）検出のうち225件を維持（222件のタイポキー（typo'd-key）検出すべてを含む）。
  - RedmineとMastodonでF-1がクリーン（0 / 0）。
  - シェイプは−49。

  要素クラスの150件の検出は、呼び出し先サマリー（S5）が到着するまで失われたままとなる。

  残余（residue）: キー集合の畳み込み（`size`、`key?`、`if h[:k]`）はキーを追加または削除する呼び出し先を越えて生存する。これは現在のベースと同じである。その露出箇所は213箇所中8箇所である。Fableはまず`stale`のマトリクス行としてピン留めすることを求めている。
- **Opus**。規則をエビデンスをキーとしたフロア（A）に改定する: エンジンが読み取れないコードをプログラムが示している箇所でのみフロアする。v0.5.0では計測済みの部分（D3およびD4の修正）のみを出荷し、ADRはDraftのままにする。型なしレシーバーについては後で決定する（D-f）。トリガーはBのプロトタイプであり、Bは`strict`の下でのみ仮定ティア（assumption tier）で報告する。Opusの案の中でFableの1bに最も近いオプションCは、呼び出し先がキーを追加したときに新しい偽陽性を生むと予測されるため、リスクが高いと判断された。

#### 片方のコンサルタントのみが発見した点
- **Fable**。プロトタイプはネストした引き渡しを見逃している（`statement_evaluator.rb:5354`は文自身の呼び出しのみを処理しており、呼び出しの約24%がネストしている）ため、M1の数値は下限である。再検討されている裁定は#3351ではなく#3331である。
- **Opus**。解決されたプロジェクトの呼び出し先への保持された引数はプロトタイプではボロー（borrow）となるため、M1はADR全体に対する下限である。Bは仮定ティアの指摘である。

#### コーディネーターの見解
Fableの1bはエンドツーエンドで計測された唯一のオプションである。すべての偽陽性修正と、行なし検出の60%を維持する。その残余は新しいものではなく、ベースがすでにキー集合を畳み込んでいる。OpusのCに対する懸念（呼び出し先がキーを追加して新しい偽陽性を生む）はオプショナルキーに当てはまるものであり、1bは必須キーを使用し、追加行0を計測した。推奨事項:
- v0.5.0: 1bに改定したADR-135を承認する。
- D3およびD4の修正を出荷する。
- キー追加とキー削除のマトリクス行を`stale`として追加する。
- プロトタイプのネストした引き渡しのギャップを修正し、S3着地前にM1を再実行する。
- v0.6向けにBをプロトタイピングする。

統合に対する1つの訂正（ADR内で実施済み）: キーを追加する呼び出し先に関するOpusの懸念はオプショナルキーに限られない。必須キーの下でも、`if h[:added]`はリテラル外のキーに対して依然として畳み込まれる（Fable § 2、オプション1b）。それが#3646で追跡している残余である。

## Fable 5.2の報告

`[V]` = コマンドまたは`file:line`でここで検証済み、`[I]` = 推論。すべて計測用ワークツリー`W = <the M1 worktree>`（`6dd612a01`）上の`nix develop`を通じて実行した。フロア変種は`RUBYOPT=-r…/vocab_patch2.rb`で読み込み、チェックアウトは一切編集していない。対照群[V]: 変種なしのパッチは全185行で`tmp/cells-proto2.json`を再現し、このツリー上のベースは1,855行および2,752行を与え、プロトタイプは報告の−53シェイプ式を与える。スクリプトと出力は`FW = <the consult scratch directory>`にある。

#### 1. 判定: 規則を改定し、承認する

計測されたトレードオフは2つのトレードオフから成る。21件の反転と失われた370件の検出のうち220件は異なるファクト（fact）に依拠しており、ドラフトされたフロアはそのうちの1つ、すなわちどの反転も読み取らないハッシュリテラルのキー集合を消去してしまっている[V]。未証明の使用がハッシュシェイプの値のみをフロアしキーを保持するようWD6を改定し、「結果」を以下の数値で書き直し、17件しか取り戻せない「その後S3はそれらの引数行を先に着地させる」を削除せよ。

これが再検討している裁定は#3331のもの（2026-11-18、その「Revisit when」はこのフロアと#2670を天秤にかけている）である。#3351のものではない: あちらはガードファクトであり、誤った`call.possible-nil-receiver`を取り除くために決定されたもので、S8に属する[V: issue本文、ノートのスライス表]。

##### 21件の反転の位置[V: 各行のログアーム、`FW/flips-log.json`]

| 引き渡し種別 | 反転数 | そこで失われた検出数（370） |
|---|---|---|
| クラスが応答しない、またはプロジェクトが再定義するレシーバー呼び出し | 4 | 1 |
| フレームアクセス | 3 | 0（シードなし） |
| 引数、型なしレシーバー | 6 | 160 |
| 引数、型付きレシーバー、呼び出し未追跡 | 4 | 32 |
| 引数、`X.new` | 1 | 69 |
| 引数、暗黙のself | 1 | 56 |
| 引数、シグネチャのみ | 2 | 30 |
| コアコンテナが保持する引数 | 0 | 22 |

ファクト別[V]: 11件の反転はリテラルが持つキーの値、Stringの値、またはサイズを読み取るalways-truthyの指摘を黙らせる。10件はArray要素のクラスを読み取る`undefined method`を黙らせる。リテラルが欠いているキーを読み取るものはない。222件のタイポキー検出はすべて`undefined method 'to_str' for nil`であり、必要なのはキーがリテラルの外にあることだけである。

#### 2. オプション

| | 維持された反転（21） | 維持された行なし検出（375） | 後続読み取りあり（73） | 追加行（Redmine / Mastodon） | `lib`シェイプ |
|---|---|---|---|---|---|
| ドラフト（プロトタイプ） | 21 | 5 | 0 | 0 / 0 | −53 |
| ドラフト + 45 stdlib行 | 未実行 | 22 | 5 | 未実行 | 未実行 |
| 1a. キー保持、オプショナル | 21 [V] | 225 [V] | 40 [V] | **+1** / 0 [V] | −49 [V] |
| 1b. キー保持、必須 | 21 [V] | 225 [V] | 40 [V] | 0 / 0 [V] | −49 [V] |
| 2. レシーバーとフレームイベントのみのS3 | 7 [V] | 374 [I] | 73 [I] | 未実行 | 未実行 |
| 3. 型の横のキー集合 | 21 [I] | 225 [I] | 40 [I] | 0 / 0 [I] | −53 [I] |

**オプション1: フロアがハッシュのキーを保持する**。ハッシュシェイプは同じキーを持ち、閉じた状態で、すべての値が漸進的（gradual）なシェイプへフロアする。タプルとStringはドラフトどおりにフロアする。これはWD6のfrozenコンテナフロア（「アリティとキーを保持する」）をすべての未証明の使用におけるハッシュへ適用するものであり、`callee_block_floor`（`lib/rigor/inference/unknown_store_widening.rb:125`）のおよそ15行である[I]。

- 計測[V]: マトリクスは全185行で種別、指摘、ダンプにおいてプロトタイプと一致する。222件のタイポキー検出はすべて残り、150件の要素検出は失われたままとなる（E10の裁定）。シードされた行以外に行は追加されない。
- 1aはF-1に失敗する: `redmine/lib/redmine/wiki_formatting.rb:33`が正しいコードに対してオプショナルキーに対するsig-gen記録ピンである`def.return-type-mismatch`を引く。
- 1bはF-1を通過するが、現在のベースが持つ挙動を残す: `h.size == 2`、`h.key?(:name)`、`if h[:added]`は引き渡しの後も畳み込まれる（`FW/p4`）。マトリクスにはキーを追加または削除する呼び出し先の行がないため、どちらも21と読まれる。
- その残余の露出[V: `FW/later_keys2.rb`、213本のシード行を見つける対照付き]: 213箇所の行なしハッシュ箇所のうち、フレームが後でリテラルキーを読むのが7箇所（8回の読み取り、すべてリテラル内）、サイズまたは存在メソッドを呼ぶのが1箇所である。
- 除去される失敗モード: 単一ビット。値、サイズ、要素クラスに対する不信が、プログラムが書いた名前まで消去することを止める。

**オプション2: オブジェクトまたはフレーム上で未知のコードが呼ばれた箇所のみのS3**。何もモデル化しないレシーバー呼び出しとフレームアクセスでのみドラフトどおりフロアする。引数の引き渡しは現在のまま残す。

- 計測[V]: 7件の反転（#3541 ×4、#3578 ×3）と1件の`sound → withheld`。失われた検出は1件[I: 失われた各シードはエスケープ種別をちょうど1つ持つ]。
- コスト: #3331、#2494、#601、#2700が既知の制限として残る。
- 失敗モードを何も除去しない。トレードオフが空である継ぎ目で停止している。その継ぎ目の計測数は少ない: ログ記録された1,944件の引き渡しのうち76件、シード箇所は3箇所。

**オプション3: 型の横のキー集合**。束縛はドラフトどおりフロアするため、WD1がそのまま保たれる。フロアはリテラルのキーをローカル単位の付随ファクト（ADR-101 WD1の形状）として記録し、その外側のリテラルキー読み取りはADR-101の楽観的マークの下で`nil`を返す: `h[:nmae].upcase`は報告し、`if h[:nmae]`、サイズ、`key?`は何も保証しない。

- 見積もり[I]: オプション1の検出数（同じファクト、別のキャリア（carrier））にプロトタイプの型ティアを組み合わせたもの。
- コスト: ペイロードを持つファクト1つ、ディスパッチフック1つ、およびWD12がすでに求めているシェイプティアのスタンプ。
- 型が保証するものと、ディスパッチがエビデンスとして使ってよいものとの結合を取り除く。

却下: 要素メソッドに対するより低い重大度の報告は、21件の反転のうち10件を再発火させる[I]。

#### 3. 推奨事項

- **v0.5.0:**未証明の使用が取り下げるのは確実性（値、サイズ、要素クラス）でありリテラルのキー語彙ではないと述べるようWD1とWD6を改定したうえで、ADR-135を承認する。オプション1bでS3を出荷する。その前に、キーを追加する呼び出し先と削除する呼び出し先のマトリクス行を`stale`でピン留めして追加し、残余を記録に残す。
- **メンテナーが未証明のキー集合を保持しない場合:**オプション2を出荷し、引数の引き渡しは裁定に委ねる。
- **待機:** 1bの残余を閉じるオプション3を、S4aの原因付き`Dynamic`と並行して進める。150件の要素検出は`X.new` → `initialize`から始まる呼び出し先サマリー（S5）を待つ。stdlib行は17件の検出のために1スライスを割く価値がない。
- どちら側にも割合（rate）はない。ベース → プロトタイプでは`lib`、Redmine、Mastodon、およびどのシード済みファイルでも行が1つも減らない。問題となっているコードは「構築してから渡す（build-then-pass）」であるためこれはポリシー判断であり、オプション1bはどちらの方向にも安価にする。

#### 4. 残りを決着させるための計測

`W`から実行し、負荷は10未満にする。

1. **盲点の行**。 `spec/fixtures/oracle_rows/mut_soundness_matrix.yml`に行を追加し、アームごとに実行する:
   `RUBYOPT=-r$FW/vocab_patch2.rb RIGOR_MUT_ARM=proto RIGOR_MUT_VOCAB=hashreq MUT_M1_OUT=$FW/cells.json nix develop --command bundle exec rspec tool/mut_m1/matrix_cells.rb </dev/null`
2. **1bの下での`lib`チェックとO12**（私はcoverageとシード済み`lib`ファイルのみ実行した）: 変数をunsetしたものと比較して、同じ環境で`bundle exec exe/rigor check --no-cache --no-baseline --workers=0 --format json --config .rigor.gates.yml lib </dev/null`を実行し、次に両方で`sig-gen --print`を実行する。
3. **シードに対するオプション2の計測:** `$FW/run_vocab.sh`で`RIGOR_MUT_KINDS=receiver_rowless,receiver_voided,frame_access`を指定し、次に`nix develop --command ruby $FW/vtally.rb tmp/m1 <out>`を実行する。
4. **ネストした引き渡し**（§ 5）: フックがネストした呼び出しを走査するようにした後、`RIGOR_MUT_ARM=proto`の下で`$FW/p3/prog.rb`の10、13、19行目が沈黙することを確認し、その後`tool/mut_m1/run_target.sh`と`run_f1.sh`を再実行する。
5. **現実的なシード:**文字転置キーと別のクラスが応答するメソッド（`tool/mut_m1/inject.rb:87`）を追加し、その後3の集計を再実行する。

#### 5. M1の数値を信用できない理由

- **プロトタイプがネストした引き渡しを見逃している**。 `statement_evaluator.rb:5354`は文の呼び出しに対してのみ`MutFloorPrototype.after_call`を呼び出しているが、4行上のエンジン自身のフロアはレシーバーチェーンを走査している。`FW/p3`では、`o.record(c).done`、`puts(o.record(d))`、`[o.record(f)]`は何もログに記録せず検出を維持する[V]。リテラルに束縛されたローカルを渡す呼び出しの約24%がこのような位置にある（1,262件中297件、構文的、`FW/nested.rb`）[I]。1,944件の引き渡し、「追加行0」、−53は下限値である。
- **375件の80%が死んだローカル上にある**。フレームが後でそのローカルを再び読み取る箇所にあるのは73件のみ（`tmp/tally.txt`）。
- **「行なし」に読み取り可能なプロジェクトコンストラクタが含まれている**。同じファイルに読み取り専用の`initialize`を持つ`Reader.new(a)`は`unresolved … escapes=true`をログに記録し、`Reader.total(c)`は`resolved`をログに記録する（`FW/p2`）[V]。69件の検出が`.new`にあるため、「どの行も到達できない」はコードではなくセンサス（census）を記述している。
- **1つのターゲット、しかもフレームワークなし**。 GitLabが375件中250件を占めており、Railsのシグネチャなしで解析されている: `content_tag`、`link_to`、`*_path`、`perform_async`、ロガー、メトリクス呼び出しが「何も応答しない」としてカウントされている[V]。
- **シードがタイポではない**。 `KEY_zz_typo`はどのキーからも遠く離れており、`zz_mut_seed`はどのクラスも応答しない名前であるため、この実行ではタイポと#601および#2700に衝突する唯一の種類である別クラスメソッドとを区別できない。
- **マトリクスはフロアを分ける要素を価格付けできない**。 3つのフロアが同一のセルを返す[V]。

## Opusの報告

プロトタイプのログアーム（`RIGOR_MUT_ARM=log`、ワークツリー`6dd612a01`）を反転した各マトリクスプログラム単体に対して実行し、`tmp/m1/*`からM1の集計を再計算した。失われた各シードはエスケープ種別をちょうど1つ持つため、最後の列は370件を分割する。

| 引き渡し種別 | 反転数（マトリクス行） | そこで失われた検出数 |
|---|---|---|
| フレームアクセス | 3: 3つの`d4-*`行 | 0（13回の引き渡し、0シード） |
| コアクラスが応答しない、またはプロジェクト定義者が無効化するレシーバー | 4: d3-project-def-on-core, d3-reopen-reader, d3-method-missing, i7-include | 1（55回の引き渡し、3シード） |
| 型付きプロジェクトレシーバー、メソッド未解決 | 5: open-2633, open-2673, rt-h2, rt-j2（`list=`）, rt-h1-zsuper（`Sub.new`） | 41、さらにコンストラクタで44 |
| 暗黙のself | 1: open-2401（`R.class_eval`内） | 65 |
| シグネチャのみ | 2: open-2667（`Kernel#print`、フック定義者により無効化）, open-2612（`bind_call`） | 13 |
| 型なしレシーバー | 6: open-601-sink, open-2494, open-2609, open-2700, open-3331 ×2 | 167 |
| コアキーパー、stdlib | 0 | 22, 17 |

#### 1. 判定: 規則を改定せよ。v0.5.0向けドラフトのまま承認してはならない

受け入れ条件は満たせる状態にある。しかし、ドラフトされたトリガーはすべての行なし引き渡しでフロアし、実コードでは何も除去しなかった: `lib`、Redmine、Mastodonで0行、30ターゲットのシード済みファイルでシード外行0である。375件のシード検出のうち370件を隠し、ADRのフォールバックである引数行はstdlibの17件が上限である。一方で21件の反転のうち7件のコストは1件の検出であるため、S3を取り下げるのではなくエビデンスに基づいて狭めよ。

#### 2. オプション

**A. エビデンスをキーとしたS3**。
- **メカニズム**。解析対象プログラムがエンジンの読み取れなかったコードを示している箇所でフロアする:
  - フレームアクセス、`yield`、`super`。
  - プロジェクト定義者が無効化する、またはコアクラスが応答しないレシーバー使用（D3、D4）。
  - 型付きプロジェクトレシーバー、または暗黙の`self`で、その祖先にセンサスが読み取れない定義者（生成されたwriterやdelegator、計算されたまたはフックによる`define_method`、`method_missing`、引数なし`super`、再束縛された`self`）を持つもの。
  - そのような定義者が無効化するシグネチャのみの呼び出し先、および`bind_call`。

  型なしレシーバー、gemとstdlibのシグネチャ、コアキーパーは現在の解釈を維持する。#2700の走査はすでにインプレースミューテーター（`out << a`）をホルダーとしてカウントしている。
- **修正される偽陽性**。 21件中15件: プロトタイプで実証済みの7件と、定義者エビデンスの配線が必要な8件。open-2625は`sound`のまま。6つの型なし行は明記された制限事項として`stale`のまま残る。
- **維持される検出**。
  - 少なくとも224件: 現在維持されている5件に加え、型なし167件、キーパー22件、stdlib 17件、シグネチャ13件。
  - 他の151件について、およそ60個の呼び出し先名を読むと: プロジェクトヘルパーはフロアされる（`check_rate_limit!`、rubocop-astの`def_callback`）。Railsヘルパー、`perform_async`、`create!`、`upsert`、および引数を保持するだけの`initialize`を持つコンストラクタはフロアされない。
  - 合計で325〜345件が維持されると見積もる。これは未計測である。
- **コストとリスク**。
  - （クラス、セレクタ）ごとのADR-119定義者ファクトが必要になる。
  - セレクタ名だけでのテストは失敗する: キーパーとstdlib以外の331件の損失のうち267件は、パスのどこかにその名前の定義者を持っている。
  - 型なしレシーバーではAは反証スタンス（refutation stance）に戻る。これをWD4の公理（「プログラムが示さない呼び出し先は引数をボローする」）として明記せよ。
- **何が取り除かれるか**。境界線が箇所の種別ではなくエビデンスによって引かれる。型なしレシーバーにおけるトレードオフは取り除かれるのではなく先送りされる。

**B. 仮定ティアの指摘**。
- **メカニズム**。
  - ドラフトどおりにフロアする。ローカル変数が再代入されるまで、フロア前の型をローカル単位のスロットに保持する。分岐が一致しないマージではスロットを破棄する。
  - そのローカルをルートとするレシーバーチェーン（`x.m`、`x[k].m`、`x.first.m`）上の`call.undefined-method`のみをそのスロットに対して再チェックする。
  - `strict`未満ではオフとなる別のルールの下で報告し、何もしないと仮定した呼び出しを名指しする。
  - 確実性判定、省略、戻り値型、呼び出し先型付けのいずれもそのスロットを読み取らない。
- **修正される偽陽性**。 21件すべてが主要ルールから外れる。`strict`の下では10件の要素メソッドのものがラベル付きで戻り、11件のalways-truthyのものは二度と戻らない。
- **維持される検出**。 `balanced`の下ではなし。`strict`の下では370件すべて: すべてのシードがそのようなチェーンである。
- **コストとリスク**。
  - Scopeスロット1つ、1つの診断箇所での有界な再型付けステップ、およびルールID 1つ。
  - ADR-135が楽観的マークを却下したのは陳腐化した型がそこから導出されるものへ流れ込むためだが、ここでは陳腐化した型が型に入ることは決してない。
  - プロトタイピングされていない。導出されたローカル（`x = a.first`）は仮定の指摘を得られないが、これは精度のみを損なう。
- **何が取り除かれるか**。現在は1つのビット（維持かフロアか）が「型は何か」と「報告する価値があるか」の両方に答えている。Bはそれぞれに独自の答えを与える。トレードオフは箇所の種別ごとに引き直される境界線ではなく、重大度プロファイル（severity profile）の設定になる。

**C. エビデンスのない引き渡しにおけるWD12の分割**。
- **メカニズム**。 Aがファクトを維持する箇所で、確実性判定が読み取るもの（値ピン、String値、空性、サイズ、キー存在）を落とす。欠落キーが引き続き`nil`と読まれるように、閉じたキー集合のみを維持する。
- **修正される偽陽性**。 19件: Aの15件に加え、always-truthyのopen-2494、open-2609、open-3331 ×2。open-601-sinkとopen-2700は残る。
- **維持される検出**。 Aのものに加え、それらの種別におけるタイポキーのシード（167件の型なし損失のうち104件）。そこにある63件の要素シードは失われたままとなる。
- **コストとリスク**。キーを追加する呼び出し先（`opts[:x] ||= v`、`parse!(into: opts)`）はその`nil`を新しい偽陽性に変え、それをカバーするマトリクス行はない。また、WD12の未構築の仕組みも必要となる。

#### 3. 推奨事項

- **v0.5.0**。決定#7によりADRなしで進められるD3（#3541）とD4（#3578）の欠陥修正としてAの計測済み部分を出荷する: フレームアクセスとレシーバー無効化、1件のシード検出に対して7件の反転。キーパーやstdlib呼び出し先でのフロアも、引数行テーブルも追加しない。
- **ADR-135はDraftのままにする**。
  - 「結果」には種別ごとのM1数値を記載し、3つのことを率直に述べる: 行なしフロアはそれらの箇所でのシードバグの約99%を隠すこと、行が取り戻すのは最大17件であること、21件の反転は再現コードでありコーパス行は1つも動かなかったこと。
  - 「その後S3はそれらの引数行を先に着地させる」を削除する。
  - S3のスコープをAにする。
  - 型なしレシーバーとgemシグネチャに対する先送りされた決定D-f（フロア、B、Cのいずれか）を追加する。そのトリガーはシードコーパス上でプロトタイピングされたBである。
- **v0.6**。コストを計測したうえでAの定義者エビデンス、その後D-f。

#### 4. 決着させるための計測

1. **Aの正確なコスト**。プロトタイプの`ESCAPES`が`RIGOR_MUT_ESCAPES`を読むようにし、新しい`tmp/m1`へ実行する:
   ```sh
   RIGOR_MUT_ESCAPES=frame_access,receiver_rowless,receiver_voided,yield,super \
     tool/mut_m1/run_target.sh NAME TARGET tmp/scan/NAME.txt
   ruby tool/mut_m1/tally.rb tmp/m1 --callees
   ```
2. **サンプル数の少ない種別**。シードする:
   - フレームアクセス: 13回の引き渡し、0シード。
   - `yield`と`super`: 8回の引き渡し、0シード。
   - 行なしレシーバー: 55回の引き渡し、3シード。
   - ユニオンローカル: 753回の引き渡し、0シード（open-3331-unionは反転）。これは`tool/mut_m1/inject.rb`の`seeds_for`をユニオンメンバーへ拡張することを意味する。
3. **定義者の確実性**。 `MutFloorPrototype.log`に（レシーバークラス、セレクタ）ごとのADR-119の確実性をログ記録し、30ターゲットに対して`RIGOR_MUT_ARM=log`を実行する。
4. **型なしレシーバーにおける実際の陳腐化**。 445回の型なし引き渡しのそれぞれについて、そのセレクタのすべてのプロジェクト定義に対して`CalleeWriteCensus`を実行し、書き込み、保持、ボローがいくつあるかを数える。
5. **gem呼び出し先の行**。型なしレシーバー上で引数を書き込むgemメソッドと、キーを追加する呼び出し先について`ruby_prelude`マトリクス行を追加する。その後`bundle exec rspec spec/integration/mut_soundness_matrix_spec.rb </dev/null`を実行する。

#### 5. 計測器具の注意点

1. **「21対370」は異質なものを比較している**。マトリクス行は素のRubyの下で実行できなければならないため、すべての反転のミューテート呼び出し先はプロジェクトコードである。唯一のgem風の行（`ruby_prelude`を通じた`d3-undefined-method`）は`stale`のままである。実コードではこのアームは0行しか除去しなかった。どちら側も割合ではない。
2. **GitLabが370件中248件を占めており**、そのgemのうち648個がRBSを欠いていて、これが型なし種別を増やしている。比率はGitLabなしでも成り立つ（125件中122件）が、件数は成り立たない。
3. **370件中297件は、その後フレームがそのローカルを二度と読み取らない引き渡しに続くもの**。現実的な露出は54箇所における73件の検出である。
4. **「解決済み（Resolved）」は現在の書き込みセンサスを意味する**。解決されたプロジェクト呼び出し先への保持された引数はプロトタイプではボローである（`resolved`は`ESCAPES`に含まれない。`mut_floor_prototype.rb:49-51, 139-140`）。WD2項目3およびWD8はそれをエスケープにする。したがって「289件中284件」はS3のみを計測しており、M1はADRに対する下限である。
5. **フレームアクセス、`yield`、`super`、行なしレシーバーにおける「コスト0」は未サンプリング**であり、計測済みではない。
6. **軽微な点**。 `lib`のシード済みコピーは`baseline.rb`のシードを2回保持している（275〜278行目）。それが`tmp/tally.txt`の「lib: removed 2」行である。

## 計測されたフロアの変種

Fableの変種は`RUBYOPT=-r<this file>`でM1プロトタイプの上に読み込まれたため、チェックアウトは一切編集されていない。`RIGOR_MUT_VOCAB=hashreq`が計測されたオプション1bであり、`hash`が1aである。その中の1点が2026-12-04のレビューでADR-135 WD6が現在述べている内容と異なっている: それは保持されたすべてのキーを必須として再構築するため（`HashShape.new(pairs, extra_keys: :closed)`）、オプショナルキーを必須に変えてしまう。どのシード箇所にもオプショナルキーはないため、数値には現れない。WD6は各キーの存在種別を維持する。WD6と同様、空のシェイプまたは開いたシェイプはドラフトされたフロアに委ねる。

```ruby
# frozen_string_literal: true
# Scratch probe (consult): variants of the 135-M1 prototype arm, loaded with RUBYOPT=-r. Edits nothing in a checkout.
#   RIGOR_MUT_VOCAB=hash   a hash shape floors to the same keys, all optional, values Dynamic[top] (closed vocabulary)
#   RIGOR_MUT_KINDS=a,b    only these (pseudo-)kinds escape. `unresolved` splits into unresolved_untyped,
#                          unresolved_self, unresolved_typed; any callee ending `.new` is `constructor`.
tp = TracePoint.new(:end) do |t|
  next unless t.self.name == "Rigor::Inference::MutFloorPrototype"

  tp.disable
  t.self.singleton_class.class_eval do
    define_method(:probe_kinds) do
      @probe_kinds ||= (raw = ENV.fetch("RIGOR_MUT_KINDS", nil)) ? raw.split(",").to_set : :all
    end

    define_method(:pseudo_kind) do |kind, callee|
      return "constructor" if callee.to_s.end_with?(".new") && %i[unresolved signature_only].include?(kind)
      return kind.to_s unless kind == :unresolved
      return "unresolved_untyped" if callee.start_with?("(untyped).")
      return "unresolved_self" if callee.start_with?("self.")

      "unresolved_typed"
    end

    define_method(:probe_floor) do |type|
      base = Rigor::Inference::UnknownStoreWidening.callee_block_floor(type)
      next base unless %w[hash hashreq].include?(ENV["RIGOR_MUT_VOCAB"])

      case type
      when Rigor::Type::HashShape
        next base if type.pairs.empty? || !type.closed?

        floor = Rigor::Inference::UnknownStoreWidening::FLOOR
        pairs = type.pairs.transform_values { Rigor::Inference::DynamicOrigin.untyped(floor) }
        (ENV["RIGOR_MUT_VOCAB"] == "hashreq" ? Rigor::Type::HashShape.new(pairs, extra_keys: :closed) : Rigor::Type::HashShape.new(pairs, optional_keys: pairs.keys, extra_keys: :closed))
      when Rigor::Type::Union then Rigor::Type::Combinator.union(*type.members.map { |m| probe_floor(m) })
      else base
      end
    end

    define_method(:apply) do |evaluator, node, scope, name, kind, callee|
      next scope unless scope.locals.key?(name)

      type = scope.local(name)
      next scope unless carrier?(type)

      frozen = scope.construction_fact?(name, Rigor::Inference::MutFloorPrototype::FROZEN)
      row = Rigor::Inference::MutFloorPrototype::ROWS.include?(callee)
      escapes = Rigor::Inference::MutFloorPrototype::ESCAPES.include?(kind) && !row && !frozen
      escapes &&= probe_kinds == :all || probe_kinds.include?(pseudo_kind(kind, callee))
      log(evaluator, node, type, local: name, kind: kind, callee: callee, escapes: escapes, row: row, frozen: frozen)
      next scope unless flooring? && escapes

      floored = probe_floor(type)
      next scope if floored == type

      pending << [name, type, floored]
      scope.with_mutated_local(name, floored)
    end

    define_method(:after_statement) do |evaluator, stmt, current, mark|
      acc = current
      yield_super_nodes(stmt).each do |node|
        kind = node.is_a?(Prism::YieldNode) ? :yield : :super
        argument_locals(node).uniq.each do |name|
          next unless acc.locals.key?(name) && carrier?(acc.local(name))

          acc = apply(evaluator, node, acc, name, kind, kind.to_s)
        end
      end
      queue = pending
      index = mark
      while index < queue.size
        name, type, floored = queue[index]
        index += 1
        next unless acc.locals.key?(name)

        bound = acc.local(name)
        next unless bound == type || (bound.is_a?(Rigor::Type::Union) && bound.members.include?(type))

        acc = acc.with_mutated_local(name, bound == type ? floored : probe_floor(bound))
      end
      acc
    end
  end
  warn "[probe] MutFloorPrototype patched" if ENV["RIGOR_MUT_PROBE_DEBUG"]
end
tp.enable
```

## 引き渡し種別ごとの数値

375件の行なし検出の種別ごとの内訳はどちらの報告にも載っていない。これはM1の保存済み出力とFableの1b実行からコンサルテーションの`bykind.rb`で再計算したものである:

```ruby
require "json"
require "set"
root, vdir = ARGV
def pk(e)
  k, c = e["kind"], e["callee"].to_s
  return "constructor" if c.end_with?(".new") && %w[unresolved signature_only].include?(k)
  return k unless k == "unresolved"
  return "unresolved_untyped" if c.start_with?("(untyped).")
  return "unresolved_self" if c.start_with?("self.")
  "unresolved_typed"
end
def idx(path)
  return nil unless File.size?(path)
  JSON.parse(File.read(path, encoding: "UTF-8")).fetch("diagnostics").reject { |d| d["severity"] == "info" }.to_set { |d| [d["path"], d["line"]] }
end
t = Hash.new { |h, k| h[k] = Hash.new(0) }
Dir.glob(File.join(root, "*", "seeds.json")).sort.each do |f|
  name = File.basename(File.dirname(f)); next if name == "probe"
  b = idx(File.join(File.dirname(f), "base.json")); p = idx(File.join(File.dirname(f), "proto.json")); v = idx(File.join(vdir, "#{name}.json"))
  next unless b && p && v
  JSON.parse(File.read(f))["seeds"].each do |s|
    esc = s["events"].select { |e| e["escapes"] }
    next if esc.empty?
    key = [s["path"], s["line"]]
    next unless b.include?(key)
    kinds = esc.map { |e| pk(e) }.uniq
    kinds.each do |k|
      t[k][:base] += 1; t[k][:proto] += 1 if p.include?(key); t[k][:vocab] += 1 if v.include?(key)
      t[k][:typo] += 1 if s["seed"] == "typo_key"
    end
    t["ALL"][:base] += 1; t["ALL"][:proto] += 1 if p.include?(key); t["ALL"][:vocab] += 1 if v.include?(key); t["ALL"][:typo] += 1 if s["seed"] == "typo_key"
  end
end
t.sort_by { |_, h| -h[:base] }.each { |k, h| puts "#{k}: base #{h[:base]} (typo #{h[:typo]}), proto keeps #{h[:proto]}, vocab keeps #{h[:vocab]}" }
```

`ruby bykind.rb <the M1 worktree>/tmp/m1 <the 1b run's output directory>`の出力（`proto`はドラフトされたフロア、`vocab`は1b）:

```
ALL: base 375 (typo 222), proto keeps 5, vocab keeps 225
unresolved_untyped: base 163 (typo 100), proto keeps 3, vocab keeps 102
constructor: base 69 (typo 40), proto keeps 0, vocab keeps 40
unresolved_self: base 58 (typo 32), proto keeps 2, vocab keeps 33
unresolved_typed: base 32 (typo 24), proto keeps 0, vocab keeps 24
signature_only: base 30 (typo 15), proto keeps 0, vocab keeps 15
core_kept: base 22 (typo 11), proto keeps 0, vocab keeps 11
receiver_rowless: base 1 (typo 0), proto keeps 0, vocab keeps 0
```

同じディレクトリに対するコンサルテーションの`vtally.rb`は、ADR-135が引用する合計値を出す: 行なしタイポキー222 → 2（ドラフト）→ 222（1b）、行なし要素153 → 3 → 3、後続読み取りありの行なし73 → 0 → 40、それ以外の全箇所300 → 295 → 299、シードされた行以外での追加行0。GitLabは586件の行なしシードのうち403件、375件の行なし検出のうち250件を占めている。

## 引き渡されたハッシュのその後の使用（レビューによる走査）

改定されたADRのレビュー（2026-12-04）では、陳腐化したキー集合が問題になり得るのは引き渡し後であるため、フレームがそのハッシュで何をしているかを調査した。M1の行なしタイポキー箇所に対する構文走査: 236箇所、そのうちローカルの後続読み取りがあるのは48箇所。使用別（1箇所をカテゴリーごとに1回カウント）:

| その後の使用 | 箇所数 |
|---|---|
| 引数としてさらに渡される | 32 |
| `[]`のレシーバー（10回の読み取り。Fableの走査ではすべてのリテラルキー読み取りがリテラル内だった） | 10 |
| `**h` | 6 |
| ハッシュリテラル内の値 | 3 |
| `h[k] op= v` | 2 |
| 裸の文 | 2 |
| `if`の条件 | 1 |
| 最後の式 | 1 |

レシーバーのセレクタ: `[]` 10、`[]=` 1、`keys` 1。つまり、キー集合の畳み込みを受けるのは1箇所（`keys`）、`**h`としてハッシュを渡すのが6箇所であり、リテラル外のキーの読み取りはない。Fableの以前の走査（213箇所、別の箇所フィルタ）では8箇所を数えた: リテラルキーの読み取りが7箇所、サイズまたは存在メソッドが1箇所。どちらの走査も、32件の再引き渡し、6件の`**h`、または導出された値が下流でキー集合をどう扱うかは数えていない。
