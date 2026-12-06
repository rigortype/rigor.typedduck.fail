---
title: "ADR-119 — 発見ファクトの確実性、解決チェーン上の候補セット読み取り"
description: "rigortype/rigor docs/adr/119-discovery-fact-certainty.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/adr/119-discovery-fact-certainty.md"
sourcePath: "docs/adr/119-discovery-fact-certainty.md"
sourceSha: "3d9657bff5b1c2e26f817eed5cdfb2b57ce2705be06b8b1b77b3c86e4ff3e712"
sourceCommit: "386dbefb78394afe8be1bc8af033dce7b64106ba"
sourceDate: "2026-10-09T19:42:15+09:00"
translationStatus: "translated"
sidebar:
  order: 4119
---

ステータス: **Accepted、2026-10-01**。

追跡先: #1573、#3502、#1651、#1591、#1609、#1626、#143、#3560、#3561、#3562、#3563、#3564。

根拠: #1531および#1507に関する設計レビューラウンド、#1562で敵対的にレビューされた本ADRの14のドラフト、#1578の測定結果（Rubyウィットネススイート、8,000プログラムのファズ、5つのコーパスにわたるmixinセンサス、Rigorの`lib/`およびMastodon v4.5.10に対する計測実行）、#1584の割り当てスイープ、#1593のレビュー、ならびにコンテキストおよびWD2で挙げられたプローブ。各々は`rigor check --no-cache`（ワーカー0）およびRuby 4.0.5の下、`a841adac4`のエンジン（#1593以前のmaster）に対してRuby自身の答えを傍らに置いて実行された。ADR-49アーキタイプ: 討議的（deliberative）;賭け金: 高（すべての祖先読み取りの偽陽性エンベロープ）。

## サマリー

**スコープ**。3つの決定、3つのドキュメント、各々は成立する最小限のもの。**解決チェーン**はADR-24（§「2026-09-28の改訂」、2026-09-30時点で着地済み）のもの: Rubyの線形化、それが維持される条件、およびその依存関係契約。**本ADR**はゲート、ファクトの確実性、およびそのチェーン上の候補セット読み取りを所管する。**後続のADR**はincluderごとにインスタンス化されるconcernフックを所管する。§ 本ADRが立脚するチェーンは、本ADRが依存するもののみを再掲する。

## コンテキスト

ADR-116 WD5は、`ScopeIndexer`のテーブルウォーカーを単一の宣言ウォークへと移行させ、各移植は置き換えるウォーカーとバイト単位で同一であることが求められ、ウォーカー間で意見が分かれる場所には名前付きの*バリアント*（variant）を置いた（`docs/adr/116-hot-file-restructuring.md:160–184`）。4つのテーブルが移植された（#1517、#1522、#1527）;次の4つの契約は#1531で3回の敵対的ラウンドを経たが収束しなかった。レビューはその原因を5つの失敗モードに帰属させており、決定はその各々にメカニズムで対処する。

1. **散文による列挙は決して収束しない**。各リストは次のラウンドで不完全となった: 癖（quirk）リスト、「4ウォーカー対20ウォーカー」の一時停止スコープ、そして`ScopeIndexer`外部のコンテキスト計算器 ── sig-genの`module_function`ルール（`lib/rigor/sig_gen/generator.rb:667`）、`Effects::DefinitionContext`（`lib/rigor/effects/definition_context.rb:58`）、`SyntheticMethodScanner#build_hierarchy`（`lib/rigor/inference/synthetic_method_scanner.rb:369`）、ActiveRecord `ModelDiscoverer`の`included do`降下（`model_discoverer.rb:471, 518`）。WD6のトリップワイヤーは現在、71ファイル内の393個のそのようなプロデューサーをリストしている（`spec/rigor/declaration_facts/producers.yml`）。読み取り側では、`Scope`がすべてのテーブルを生のまま公開しており（`lib/rigor/scope.rb:42–60`）、#1578以前は6つのコンシューマーが独自に祖先を走査し、さらに4つが意図的に生テーブルをループしていた。
2. **コードを読むことでバリアントが見つかった**ため、O（ウォーカー × カテゴリー）で増加し（`lib/rigor/inference/declaration_walk/traversal.rb:89`）、どのコーパスも行使しない振る舞いを保護し（#1527の対照群は67,137ファイルで発散を見出さなかった）、ある構文を欠くコーパスに対するシャドウスイープは何の検証もなしにパスしてしまう。
3. **1つの意味論的問いに複数の実装が存在し、基準がなかった**。`module_function`の被定義者は、#1563が読み取りを単一のヘルパーの背後にバイト単位で同一に置くまで4つの方法で計算されていたため、4つの意味論が依然として存続しており（SI:4233, 4614, 4922, 4988; `generator.rb:667`）、Rubyの答えは実行依存である。**メソッド解決順序も同じ問題を抱えていた**: 2つの幅優先ウォーク、独自の合意ルールと8つのヘッジを持つ`SourceArity`のレベルウォーク、そのいずれもRubyの順序ではない ── 正しいプログラムに対する3つの偽陽性（両側での#1567、エラーレベルでの#1568、#1570）。最初の2つはチェーンによって修正される; #1570はそうではない（§ 本ADRが立脚するチェーン）。
4. **間違っているか意図的に過剰近似しているウォーカーに対してバイト単位の同一性が要求された**。extendsウォーカーは意図的に、ADR-5安全な方向に過剰近似しており（SI:6072–6078）、#1593までは安全でない方向に過小近似していた: ブロック内のシングルトン側のmixin ── メソッド内のブロックを含む ── は脱落し、メソッド本体内に直接書かれたものは記録されリストされていた（#1592、所見（d））。#1518–#1520は複数のウォーカーで同時に間違っているルールである; #1550は正しいRubyに対する偽陽性である（名前付き形式が*後の* `def`を解決する、SI:4984–4988）。
5. **正当化の根拠が移植の着地基準なしに速度からC2へとシフトした**;速度の根拠は測定され、存在しないことが判明した（`docs/adr/116-hot-file-restructuring.md:175`は依然としてマージを「壁のレバー」と呼んでいる）。

7つの所見が設計を境界づける。**(a)**型付き事前パスはプロジェクトシードおよびプラグインレジストリの下で`scope.type_of`を呼び出すため（9箇所、SI:1747–3029）、ファイルごとに純粋ではない。**(b)**テーブルごとまたは読み取りごとの方向性は不適切である: 可視性は発火するために読み取られ`nil`によって沈黙し、定数は両方向に読み取られ（`scope.rb:140`）、祖先ウォークでは`possible`エッジを保持するとさらなる祖先をシャドウし、それを落とすと祖先が露出する。**(c)**幅優先ウォーク上の候補セットも健全ではない: 間違った順序での確実な最も近い定義者。**（d）一部のエッジにはファクトである位置が存在せず、一部のシングルトン側のエッジはまったく記録されない**。メソッド内の`include`はメソッドが呼び出されたときに効力を生じる; `included do include A end`エッジはconcern上に記録されるがRubyはそれをincluderに適用し、そこでの`prepend`はincluderの前に配置される; 1つのクラスを再オープンする2つのファイルはそのincludeをロード順で順序付ける;そしてチェーンがすでに存在するものとしてスキップするincludeは後の再オープンによって位置づけられる（単一の線形化に対するRubyの`[C, M, Base, M]`）。#1584および#1578以降、最初の3つは*未確定*（unsettled）なチェーンであり、4番目はカウントされる*フォーク*である。シングルトン側では、#1593以前、extendウォークは認識しないブロックには降下しなかった: ブロックの`extend X`または`class << self; include X; end` ── クラス本体内、メソッド内、またはconcernの`included do`内 ── は記録もリストもされず、フックの`base.extend(X)`はフックモジュール上でのみ`"*"`をリストし、includerのシングルトンチェーンはそれを一切利用しない;各形状においてRubyが`X#bar`を実行する一方で`K.bar.upcase`は`Base.bar`を通じて`call.undefined-method`を発火させていた（#1592、既存の問題）。これに対し、本体直下の`extend X if ENV["E"]`およびメソッド本体の`extend X`はリストされ、未確定となり沈黙していた。#1593は本体の`self`を伴って証明可能に1回実行されるブロック（`extends_block_plan`、SI:6225; `runs_body_block_once?`、SI:6258）を走査し、残りは依然としてスキップする。**（e）一部のエッジは記録されず、マークされるのみである**: `send(:include, M)`、レシーバー形式`C.include(M)`、および`prepend_mod_with`などのヘルパーはmixinテーブルに何も追加しない（`MIXIN_CALL_NAMES`、SI:5633; `SURFACE_MIXIN_HELPER`、SI:6812）;各々はクラス上に`ENVELOPE_DYNAMIC_MARK`を刻印し（SI:6835, 6845）、#1584以降、`unpositioned_mixins`内のオーナーの側に`"*"`をリストする。3つのリーダーがマーク上で辞退する（`source_arity.rb:244`; `rbs_dispatch.rb:621, 656, 739–748`; `check_rules.rb:2506, 2522`）;他のすべての読み取りはそれを通じて型付けする。**（f）チェーンはプロジェクトクラスのみを見る**ため、「不在は`NoMethodError`を意味する」は偽である: `include M if X`および`M#to_s(fmt)`において、`X`が未設定のときは`Object#to_s`が答えるにもかかわらず`call.wrong-arity`が発火する; `include M; include Enumerable`は`Enumerable#to_a`が答えるにもかかわらずエラーレベルの`undefined method 'first' for 1`を発火させる（#1572）。プロジェクトモジュールはリーダーのフレーバー（RC:339–349）の下でのみプロジェクトエントリーとなる: すべてのメソッドがループ内の`define_method`であるモジュールは`discovered_methods`の行を持たず、`known_user_class?`（`scope.rb:1680–1683`）に失敗し、動的マークを運ぶ**外部**エントリーとしてincluderの`:methods`チェーンに入る。**(g)**単一値テーブルにはunionが存在せず（後勝ち、SI:4972）、スカラーコンシューマーは値をデリファレンスする（`runner.rb:605–609`）。

**最初のドラフトと本書の間に着地したもの**。チェーン（#1578、2026-09-30）は、エンジンリーダー内部のすべての「どの定義者か」ウォークを1つのRuby順序実装と1つの決定メソッドに置き換え、リーダーのシグネチャは一切変更しなかった;そのコーパス診断および`rigor sig-gen`出力は、Rigorの`lib/`およびMastodon v4.5.10（デフォルトおよびstrictプロファイル; 9,208行のsig-gen）上でmasterのものと同一であり、5つのウィットネスフィクスチャがmasterの`lib/`に対して失敗し、エンジン割り当てはプレーン実行で−0.03 %、記録実行で+5.1 %動いた（#1590）。その計測された精度実行（#1578の説明、§「精度」）が、本ADRが現在設計の基準としている数値である: Rigorの`lib/`上では5,336個中339個のチェーンが未確定であり、135,225回の読み取りの1.0 %がmasterの順序から答える; Mastodon上では11,714個中1,273個のチェーンが未確定であり、49個が1つのretro適格フォークを運び、他の種類のフォークを運ぶものはなく、**145,182回の読み取りの21.3 %がmasterの順序から答え、そのすべてが未確定チェーン上にある**（#1591として引き継がれた）。`unpositioned_mixins`（#1584）はそれらの評決が読み取るデータである;これは+0.03 %の割り当てを要し、シードバンドルおよびスナップショットのスキーマをバンプさせた（`descriptor.rb:80`; `incremental_snapshot.rb:165`; #1593および#1600によって再バンプ）。それ以降: #1598は#1548をクローズした（`merge_deferred_ranges_seed`、SI:344–350は、シードされたファイルの範囲を再ウォークし、行が等しい場合にのみシードを保持するため、ダイジェストやパースバージョンのメンバーは不要となった）; #1600はWD1の兄弟ペアをすべて空で着地させた; #1597は#1570、#1572、#1573および#1594のウィットネスフィクスチャを着地させ、それぞれ修正を待つ`pending`とした（WD5）; #1599はコミット間アリティ差分とそのCIジョブを着地させた（WD2）。

## 決定

**基準**。発見プロデューサーは前身との同一性によってではなく、Rubyが目撃（witness）できる関係によって判断される: ファクトは*確実*（certain、ファイルのトップレベルが実行されるときは常に成立する）または*可能*（possible）である。読み取りは、テーブルが開いたままにしているすべての世界 ── 依存する`possible`ファクトのすべての割り当て、およびチェーンが保証できないすべての順序 ── の下で答えが同一である場合にのみ答え、それ以外では*unknown*と答え、すべてのコンシューマーはそれを沈黙として扱う（ADR-5）。2つのリーダーがその評決を異なって運ぶ。**既存のリーダー**はその戻り値の形状を維持し、チェーンが維持されない場所では前身が答えていたもの（`ResolutionChain::MasterOrder`、RC:361）を答えるため、チェーン単独によって発火が追加されることも削除されることもない。**内部の候補セット読み取り**（WD2）は、*absent*とは別の値型で`Unknown`と答え、本ADRのPRが移行する発火サイトおよび型付けサイトのみがそれを参照する。マークされたエントリーは厳密にmasterの辞退を維持し、何も追加しない。振る舞いの変更はWD7の第2レーンの下で着地し、振る舞いを維持する変更は第1レーンの下で着地する。**未確定は辞退ではない**（§ 本ADRが立脚するチェーン、「#1593と#1594の教訓」）。

### 本ADRが立脚するチェーン（ADR-24改訂、#1578によって着地済み）

拘束力のあるテキスト: ADR-24 §「2026-09-28の改訂」（`docs/adr/24-self-method-call-resolution.md:522–697`）および`docs/internal-spec/inference-engine.md:670`。本ADRは以下に依拠し、それ以上は規定しない。

- **1つのウォーカー、1つの決定**。`Scope::ResolutionChain`（RC:82）はCRubyの`include_modules_at`をテーブル上で再生する ── クラスの前にprepend、文の順序でその後にinclude、チェーン内のどこかにすでに存在するモジュールはスキップ、スーパークラスの前にあるスキップされたモジュールは挿入位置を進め、シングルトン側は記録された`extend`および`class << self; include`エッジを通じてincludeルールの下で ── そしてこれは内部向けである: `spec/rigor/public_api_drift_spec.rb`が固定する`Scope`サーフェスには何も加わらず、`sig/rigor/scope.rbs`も変更されない。エンジンのすべての「どの定義者か」リーダーがそれを読み取り、そのシグネチャと戻り値型を維持する: `user_def_through_ancestors`（`scope.rb:1396`）、`singleton_def_through_ancestors`（`:1435`; #1567のシングルトン形状）、`external_ancestor_name_candidates`（`:1469`）、`discovered_method_through_ancestors?`（`:1517`）、`nearest_ancestor_visibility`（`:3837`）および`nearest_ancestor_method_def`（`:3931`）の背後にあるオーバーライドツールの`each_project_ancestor`（`check_rules.rb:3800`）、可視性ルールのprepend領域チェック（`:2664`、#1568）、`SourceArity`のレベル（`source_arity.rb:109–129`、すべてのヘッジを維持）、`Reflection.ancestor_constant_scopes`（`constant_ancestors.rb:41–64`、#1571）、および`ExpressionTyper#related_to_owner?`（`expression_typer.rb:2675`）。`ResolutionChain#settle`（RC:146–158）が唯一の決定である: `:chain`または`:master`。`spec/rigor/scope/ancestry_walker_detection_spec.rb`は、10個の祖先リーダーのうち2つを読み取る（`spec/support/ancestry_walker_scan.rb:13–17`）、ループ内または再帰メソッド内で1つを読み取る、またはretro世界自体を読み取る（`:117–127`）他の任意のメソッドに対して失敗する; 14個のウォーカーが残り、理由付きで許可リストに入れられている（`:47–88`）: 差し控えるためにのみ使用される11個のunionと、テーブルが運ばないRBS宣言エッジ上の3つのブリッジウォーク。そのうち2つはチェーン外部の最初の定義者ウォークである ── `macro_block_self_type#singleton_extends_reach?`（`:157`;それが見るものについてのRubyのシングルトン順序）および`rbs_dispatch#each_source_ancestor_candidate`（`method_dispatcher/rbs_dispatch.rb:861`;幅優先、その`allowed_rbs_complete_ancestor`ガードは#1572へ延期）。
- **フォーク、およびチェーンが維持される条件**。テーブルは文の実行された順序ではなく、最終状態を保持する。再生は、エントリーが2つ目の経路でチェーンに到達した場所ごとに*フォーク*をカウントする ── チェーンがモジュールを保持しているためにスキップされたinclude（RC:789–792）、prepend領域でスキップされたprepend（RC:757–760）、またはクラスがすでに保持しているprependされたモジュールのサブチェーンのエントリー（RC:762）;モジュール自身の直接のprependは何のフォークも起こさず（RC:762の`modules.include?`テスト）、同一オーナーの繰り返された`prepend`は最初の文が勝って破棄される（RC:752）。2つ目の世界が「とにかく挿入が行われた」ではないフォークは、retro世界なしでmasterへと確定する（`fork_without_retro`、RC:806–809）。`settle`は**フォークなし**では`:chain`と答える;サブチェーンの最後のエントリーにおいてクラスまたはクラス以降のinclude側のスキップである**正確に1つのフォーク**では、retro世界（とにかく挿入が行われたもの、100プロジェクトエントリーを超えると破棄される、RC:601–609）を構築し、リーダーのブロックがそこでも同じ答えを与える場合にのみ`:chain`と答える; **他の任意のフォーク、または2つ以上のフォーク**では、retro世界なしで`:master`と答える ── 2つより多くの世界が存在し、2者間の合意は何の証明にもならない（ウィットネス「どちらの世界もRubyが呼び出す定義者に到達しない2つのスキップ」、`spec/integration/resolution_chain_witness_spec.rb`）。`extend`しか行わないシングルトンスーパークラスは外部として解決され、2つの重みを持ってmasterへと確定する（RC:724–729）。
- **未確定なチェーン**。`Builder#mark_unsettled`（RC:698–701）は、線形化される側で`DiscoveryIndex#unpositioned_mixins`が何かをリストするとき、またはそのクラスが2つ以上のファイルで宣言されており（`discovered_class_sources`、#1584以降すべての実行でシードされる）、その側に2つ以上のエッジを持つとき、ノードをマークする;この印はそのノードを利用するすべてのチェーンに伝播し（RC:547–552, 636）、concernの`included do include A end`エッジはすべてのincluderの**インスタンス**チェーンを推移的に汚染し、`settle`は未確定チェーンに対してフォーク数に関係なく`:master`と答える（RC:151）。伝播するのはbooleanである: `Frame`はフォーク数の傍らで`unsettled`を上位に渡し（RC:547–552）、メモタプルはそれを格納し（RC:656）、未確定チェーンは決してそのretro世界を構築しない（RC:573）。固定された形状は`spec/integration/ruby_order_resolution_spec.rb:414–478`にある。シングルトン側では印はincludeエッジを越えない: includeされたモジュールの`:extend`側のエントリー（フックの`"*"`）は、そのモジュール自身のシングルトンチェーンが構築されるときにのみ読み取られ（RC:683–684）、どのincluderのシングルトンチェーンもそれを行わないため、コンテキスト（d）の`K`のシングルトンチェーンはフォークも印もなく維持され、一方でRubyのものは`X`を運ぶ。
- **#1593と#1594の教訓: 未確定は辞退ではない**。未確定チェーンはmasterの順序を答えるため、印はmasterの答えが正しい場所でのみ役立ち、正しいチェーンを間違ったものにしてしまうことがある。#1594: `A`が`M#foo`をincludeしているconcernの`included do include A end`と、`Base#foo`を持つ`class C < Base; include Concern` ── チェーン単体では`[C, Concern, A, M, Base]`であり、フォークはなく、Rubyと同様に`M#foo`と答える（Rubyの順序は`[C, A, M, Concern, Base]`である;チェーンはconcernの位置を誤るが、同じ最初の定義者に到達する）; #1584がconcern上にリストする印は、すべてのincluderをmasterの`Base#foo`へと送り、正しいコードに対するエラーレベルの`call.undefined-method`となる（既存の問題: #1578以前のmasterも同じ答えを出していた）。#1593の最初のドラフトは、フックの`:extend`印をinclude閉包を通じてincluderのシングルトンチェーンへと伝播させた; masterのシングルトンウォークはスーパークラス限定であるため、その汚染は`A`が`M`をincludeしている`class C < Base; extend A`に対して`Base.bar`と答えてしまい ── #1567のシングルトンの偽陽性が再発 ── それでもフック形状に対しては依然として`Base.bar`であった;これは取り下げられた。本ADRが導き出すルール: **印は、その形状についてmasterの順序が正しいことが示された場合にのみ追加される（WD7（g））;それが間違っている場合、唯一の健全な手段は移行された読み取りの`Unknown`（WD2、WD3）であり、既存のリーダーは後続のADRがincluderごとにフックをモデル化するまでmasterの偽陽性を維持する**。
- **`unpositioned_mixins`**（#1584; `discovery_index.rb:37`、`:116`で`:set_valued`に分類）は`{owner => {include: [names], extend: [names]}}`であり、`:include`はインスタンス側、`:extend`はシングルトン側である。`ScopeIndexer::MixinAccumulator`は、宣言自身が直接文である中で、クラス自身の本体またはその`class << self`本体の直接文以外に書かれたエッジをリストし（`direct_body`、MA:55–63; `note`、MA:101–106）、ウォークが記録できない呼び出しに対して番兵`"*"`をリストする（`WILDCARD`、MA:35; `taint`、MA:109–111; `with_hook_params`を通じたフックパラメータの呼び出し、MA:83–89）;ルールとコンシューマーの義務は`inference-engine.md:67`にある。**リストはそれを供給するウォークと同程度にしか完全ではない**: インスタンスウォークはすべての子へと降下するため、`[1].each { }`内の`include`は記録されリストされるが、extendウォークは#1593まで、認識しないブロックからは走査せずにリターンしていたため、シングルトン側は直接本体文の条件付きエッジ、メソッド本体の`extend`、およびフックの`"*"`をリストし、ブロック内に書かれたものは何もリストしなかった（#1592）。**#1593（2026-10-01に着地、レビューで3回絞り込み）**は、直接のクラス本体文として、`self`が保持された状態でブロックが証明可能に少なくとも1回実行される場合にのみ、ブロックの`extend`または`class << self` mixinを*配置済み*（positioned）エッジとして記録する（`runs_body_block_once?`、SI:6258; `literal_or_self?`、SI:6272） ── リテラルレシーバー上の`tap` / `then`、`each` / `map`などの下にある空でないリテラルArrayまたはHash、正のIntegerリテラルの`times`、空でない整数リテラルRange ── そして他のあらゆるブロックに対しては何も記録もリストもしないため（`extends_block_plan`、SI:6216、`:skip`）、`items.each { extend X }`、メソッド内のブロック、およびconcernの`included do extend X end`は未記録かつ未リストのままとなる。#1593の後に残るのは、不透明なevalブロックに対するMAのルールである（`block_mixes_in?`、SI:6003–6010）: クラス自身の`self`上でmixin呼び出しを保持するブロックは、少なくとも`"*"`をリストしなければならない（#1592によって追跡）。
- **マークされたエントリーは厳密にmasterの辞退を維持し、何も追加しない**。コンテキスト（e）のサイトは`ENVELOPE_DYNAMIC_MARK`上の唯一の辞退である; #1578は各々を保持した（`ruby_order_resolution_spec.rb:215–235`）。マークされたエントリーを通じて型付けすることは既知の残余事項であり、ルールではない: GitLab上では1,730個のエンティティがマークを運んでおり（Project、Group、User、Issue、MergeRequestなど）、したがって（class, name）ペアの41–51 %が1つのマーク以上で解決される; Mastodon上では4.7–7.6 %である。そこで辞退すると、その割合が`Dynamic`に変わってしまう。

  > **[ADR-137](../137-surface-writes/)（WD3、WD4）により部分的に置き換え、2026-12-06**。マークされたエントリーは
  > ADR-137のモデルのオープンなエントリーである: その背後で回答される読み取りは、書き込みがどこに着地し、
  > 何を運びうるかによって決まり、そこでの`:definer`読み取りは回答を保持して値にピン留めされた結果のみを落とすため、
  > 上記の割合が`Dynamic`に変わることはない。この箇条書きは、#3774の該当するマークを移行するスライスが着地するまで
  > 各マークに対するルールとして維持される; A9の残余リストは、そのスライスS7においてADR-137の名前付き仮定によってキーが付け直される。
- **3つの名前解決フレーバー**（RC:280, 339–349）: `known_user_class?`による`:methods`、宣言された名前空間による`:constants`、#986のあいまいな名前を展開した`SourceArity`の述語による`:arity`。バグ修正がそれらを統合することはない。
- **依存関係契約（ADR-46）**。`search`は回答の前にあるルートおよびすべてのプロジェクトエントリーを記録する（RC:169–183）; `settle`は回答以降のすべてのエントリーを`record_beyond`を通じて提出し、プロジェクトエントリーの非修飾名に対する否定のクラスエッジを伴い、外部エントリーに対してはそれが表しうる名前のサイトのみを提出して**否定のエッジは提出しない**（RC:204–217、RC:214の`unless entry.external?`）; masterのみの読み取り（`unknown_for:`なし、RC:206）においてルートが自身のチェーンの先頭に立ち自身を答えるときは、それ以上何も提出されない; `unknown_for:`のもとでは、他のあらゆる回答と同様にその後ろのエントリーが提出される（#1637）。masterの答えはその順序がリストするすべてのクラスを記録する; `spec/rigor/analysis/unsettled_chain_incremental_spec.rb`がウォームとコールドの同一性を固定する。それらのエッジのコンシューマーごとの重複排除は#1590である。
  正誤表（2026-10-09、#1641）: 「否定のエッジは提出しない」により、外部エントリーにフックを与える新しいプロジェクトファイル（`module Comparable; def self.included(base) = base.prepend(P); end`）が何も再チェックされず、コールド読み取りはそれを辞退するため、v0.4.1のウォーム実行はコールド実行が差し控える診断を保持していた。`record_beyond`は現在、コンシューマーおよびチェーンごとに1回、チェーン上のすべての外部エントリーのすべての候補名のすべての`Relevance::HOOKS`名に対して否定のメソッドエッジ`method:Name.hook`も提出する;フック以外のメソッドを追加するファイルは何も再チェックせず、否定のクラスエッジは未提出のままとなる。`spec/rigor/analysis/external_hook_incremental_spec.rb`がこれを固定する。
- **未決のまま残され、本ADRが再開しないもの:** #1570（リーダーがmasterの答えを維持する1フォークの不一致; `ruby_order_resolution_spec.rb:142–147`が「ADR-119 PR Cのときにこれを反転する」というコメントと共に固定）、#1572（プロジェクト定義者の前にある外部定義者）、#1573（繰り返された`extend`の位置）、#1588（`combine_rekeyed_entries`、SI:8819が再キー付けされたクラスのincludeを間違った順序でマージする）、#1589（prepend伝播によるCRubyの末尾の重複）、#1590、#1591（21.3 %）、#1592の証明不能ブロックおよびフック形状、#1594（WD3が移行された読み取りがその間に何を行うかを規定）、およびADR-24 §「テーブルが表現できないもの」が記録する2つのテーブルギャップ。

本ADRがテーブルが保持する以上のものを必要とする場合 ── フック駆動またはメソッド内のエッジの位置、マルチファイルクラスのエッジの順序、マークされるのみのエッジ、フックのシングルトン側エッジ ── データを追加するのではなく、辞退するかmasterの答えを維持する。唯一の例外は、すでに存在するデータからPR Cが計算するものである: 未配置エッジの閉包がどの*名前*を定義するか（WD2）。

### WD1 ── ストレージ: 今日のテーブルは今日通りの意味を保ち、その傍らに`possible`が同居する

- すべての既存のメンバーは、その現在の内容および意味論、すなわち**union**（`certain ∪ possible`）を厳密に維持する。既存のリーダー、生の読み取り、およびスカラーのデリファレンスはその意味を維持する。
- **mixinメンバーは兄弟を必要としない**。`unpositioned_mixins`は側ごとに、存在または位置がファクトではない`discovered_includes`、`discovered_prepends`および`discovered_extends`のすべての*記録された*エッジをリストする: 本体の内部の制御フロー下のエッジはリストされる（直接文ではないため）ので、ウォークが記録する*possible*なmixinエッジはリストされ、確実なリストされたエッジ（トップレベルの`Base.prepend(M)`）はより保守的に読み取られるだけである。この主張は記録されたエッジに関するものである: ブロック内のシングルトン側のエッジはメンバーにもリストにも入っておらず（#1592） ── 捏造された*不在*であり、チェーンがモジュールなしで成立してしまうためADR-5安全でない方向 ── #1593は証明可能に実行されるブロックについてのみそれをクローズした（§ 本ADRが立脚するチェーン）;フックのシングルトン側エッジはincluder上に決して記録されない。WD3の義務は移行されたサイトで両方をカバーする;既存のリーダーでは何もそれらをカバーしない。v12の`position_unknown_*`トリプルはこのメンバーのために取り下げられた。
- **定義者メンバーは兄弟を獲得する（着地済み、#1600）**。`DiscoveryIndex::SIBLINGS`（`discovery_index.rb:81–88`）は、`possible`ファクトを受け入れるよう指定された各メンバーをその兄弟とペアにする: `discovered_methods`および`discovered_deferred_ranges`（set-valued）は、メンバーの形状を持ち`⊆ member`である`possible_discovered_methods`および`possible_discovered_deferred_ranges`とペアになる（`discovered_methods`ペアは`:both`、`METHOD_KIND_BOTH`、`:178`を伴う`{class => {name => kind}}`）; `discovered_def_nodes`、`discovered_singleton_def_nodes`、`discovered_method_visibilities`および`discovered_parameter_envelopes`（single-valued;スロットは今日の畳み込みを維持する）は、メンバーへの**キーパス**のSet ── `[class, name]`、およびエンベロープに対する`[class, [kind, name]]` ── である`contested_*`兄弟とペアになり、値が`possible`ファクトに依存するエントリー（唯一の定義者が`possible`であるエントリーを含む）ごとに1つとなる。プロデューサーがファクトを受け入れる（C1）まではすべての兄弟が空であるため、すべてのメンバーはその意味を維持する。スロットが新しいラッパーを保持することは決してない。
- **兄弟は常にそのメンバーと共に移動する（着地済み、#1600）**。`DiscoveryIndex#with`（`:469–479`）は、相棒を伴わずに到着したメンバーまたは兄弟に対してraiseする; `DiscoveryIndex.compact_pairs`（`:436–448`）は**両方の**半分が空の場合にのみペアをドロップし、空の値で**半分のペアを補完する**ため、空でない兄弟が空のメンバーによって孤立することはない（シードが持っていたテーブルごとの`reject { empty? }`、`discovery_seed.rb:108–111`）。兄弟は単一の`siblings:`サブハッシュとして、アキュムレータ、畳み込み（`fold_siblings`、SI:7619）、コンパクトヘッダーの改名（`rename_siblings`、SI:7645。これはクラスキー付きの兄弟をそのメンバーと共に再キー付けし、パスキー付きの`possible_discovered_deferred_ranges`はそのままにする）、`finalize_def_index`（SI:7926）、およびADR-85バンドル（SI:7836, 7879）を通過する。`spec/rigor/scope/discovery_sibling_pairing_spec.rb`は、空でない兄弟*および*空の兄弟によって7つのすべてのコピーパスをラウンドトリップ検証する;シードバンドルおよびスナップショットのスキーマはバンプされた（`descriptor.rb:80`、`incremental_snapshot.rb:165`）。
- **受け入れの前提条件**。あるメンバーが`possible`ファクトを受け入れることができるのは、（i）そのペアがラウンドトリップし（6つすべてで着地済み）、かつ（ii）single-valuedメンバーについて、センサスがテーブル所有者の外部でそれについて記録するすべての読み取りが`contested_*`を参照するか`Scope`リーダーを経由する場合に限られる。センサスは`spec/rigor/declaration_facts/admission_census_spec.rb`（#1566、`admission_census.yml`）である: メンバーごとに、テーブル全体を読み取るかコピーする所有者外部のファイル、およびすべてのメンバーを一度に読み取るかコピーするファイル ── スロットリーダーの移行リストであり、チェーンのウォーカー許可リストとは異なる。正誤表（2026-10-01）: センサスspecのヘッダー（`admission_census_spec.rb:14`）は、メンバーが`possible`ファクトを受け入れるのは「ここでのそのエントリーが空になったときのみ」と述べているが、これは（ii）と矛盾する ── 存在または同一性をテストするだけ、あるいはキャッシュのキーとするだけのテーブル全体の読み取りはWD2が許可するものであり、#1600のペアコピーはセンサスがリストし続けなければならない読み取りである ── そしてセンサスには読み取りが`contested_*`を参照することを記録するフィールドがない。C1d0はファイルごとの`justified:`分類を追加し（存在、同一性、またはWD2が許可するキャッシュキー読み取り; #1600のペアコピー）、値の読み取りを`Scope`リーダーの背後へと移動し、ヘッダーを（ii）に合わせて言い換える; Q12はメンテナーに確認を求める。
- **C1のストレージ義務**。ここに記録され、受け入れのブロッカーではないもの: `discovered_def_sources`および`discovered_singleton_def_sources`（single-valued、先勝ち）は兄弟を持たない ── C1は兄弟を追加するか、それらが`discovered_def_nodes`の傍らでのみ読み取られると規定する;エンベロープテーブルのプロジェクト全体のキーおよびそのクラスマーク（`ENVELOPE_MODULE_MARK`、`ENVELOPE_DYNAMIC_MARK`、`discovery_index.rb:213–214`）がcontestedになりうるか; `possible`コピーに対するextendsの畳み込み（`fold_extends_into_singleton_tables`、SI:6502）および`subtract_def_methods`（SI:7971）のフォロー付随;そしてコンパクトヘッダー改名の下での`possible_discovered_deferred_ranges`のパスキー（現在はそのままにされている）。
  正誤表（2026-10-08）: C1d0が各々を解決する（PR #1617、レーン1、振る舞いはバイト単位で同一）:
  - *2つのdef-sourceテーブルは兄弟を持たない。*これらはサイトテーブル ── 依存関係エッジ、位置、およびフィンガープリント ── であり、いかなる読み取りもそれらから定義者、可視性、アリティ、型を取得しない;確実性はサイトを動かさない。3つの読み取りがサイトから決定を行っており、C1dに委ねられ各々を処理しなければならない: `Scope#same_file_top_level_def?`（`scope.rb:1164–1168`）、および#1097のペア`#singleton_def_shadows_call?`と`#instance_def_shadows_call?`（`scope.rb:1229–1260`、`user_singleton_def_site_for`と`user_def_site_for`上）。これらでは条件付きdefのサイトが定義者の決定に対して「shadows」と答えてしまう。これはドラフトの「`discovered_def_nodes`の傍らでのみ読み取られる」を訂正するものであり、いかなるセンサスエントリーもそれを支持していない。
  - *エンベロープマークは決してcontestedにならない。* `ENVELOPE_PROJECT_WIDE`、`ENVELOPE_MODULE_MARK`および`ENVELOPE_DYNAMIC_MARK`は読み取りを辞退させるだけの存在ファクトである; contestedなエンベロープパスは常に`[class, [kind, name]]`である。
  - *extendsの畳み込みは兄弟に従う*（`fold_extends_into_singleton_tables`、両サイト: 未配置unionが確定された後のファイルごとの畳み込み、および`finalize_def_index`）。コピーは、`unpositioned_mixins[class][:extend]`が書かれた通りのモジュール名を指定しているか、`"*"`を保持している場合に*リスト*される。コピーが書き込んだスロット（`nil`であったもの）は、エッジがリストされているか元のスロットがcontestedである場合にcontestedとなる;別のコピーが書き込んだスロットはそのコピーのままとなる。シングルトン名は、エッジがリストされているか元の名前がインスタンス側でpossibleである場合に`possible`となる（シングルトンがすでにそれを確実に答えていた場合を除く）。そしてインスタンス側は触れられないため、畳み込みは`:both`を決して書き込まず、`:singleton`のみを書き込む。確実なコピーは、名前のpossibleな種別から`:singleton`を削除する（`:both`は`:instance`になる）。したがって、値のみの競合（value-only contest）は確実な名前を持つ（確実なエッジを通じて到達されたcontestedなソースはスロットをcontestedにし、名前は確実なまま残す）。そしてpossibleなモジュールの後の確実なモジュールはスロットをcontestedにし、名前は確実なまま残す。ファイルごとのパスは書き込み時にシードのテーブルをコピーするため、引き継がれるのはシードの兄弟にこのファイルの追加分を加え、確実なコピーが確定した名前を引いたものである;ファイルの自身の`def`が置き換えるシードスロットはそのcontestedマークを保持し、これは過剰に競合（over-contests）となるが安全であり、ファイルを優先させるのはC1dの洗練である。
  - *`subtract_def_methods`はその兄弟に従う。*同じドロップがインスタンス側のみについて`possible_discovered_methods`（`subtract_sibling_methods!`）にも適用される: `:instance`が削除され、`:both`は`:singleton`になり、`:singleton`は維持される。defはインスタンス側であり、メンバーは名前のシングルトン側を保持するからである。これにより兄弟はそのメンバーの部分集合であり続け、名前を定義するクラスに対する条件付きシングルトンextendはそれをpossibleに保つ。これはシングルトン限定のメンバーエントリーもドロップする`subtract_def_methods`のルールとは異なる。
  - *遅延範囲の兄弟はC2まで受け入れられない。* `possible_discovered_deferred_ranges`はパスによってキー付けされているため、コンパクトヘッダー改名はメンバーをそのままにするのと同様にそれをそのままにし、C2の型付けサイトが必要とする前にそれを投入するプロデューサーは存在しない。
  - *改名のスキップは今日、振る舞いにおいて区別がつかない。*パスキーはコンパクトクラス名になることは決してないため、`SIBLINGS_KEYED_BY_PATH`がそれをスキップしようとHashアームが再キー付けしようと、`rename_siblings`は`possible_discovered_deferred_ranges`をそのままにし、いずれのアームも行のクラス名を書き換えない。以前のコンパクトヘッダーの例はスキップについて何も固定していなかった;現在は、兄弟の行がメンバーの行が保持するクラス名を維持することを固定しており、定数はパスキー付きの兄弟が改名によって変更される可能性のあるキーを保持できるようになるまで、意図を文書化している。

### WD2 ── チェーン上の候補セット読み取り

あるメンバーに関する問い ── 定義者、可視性、アリティ、型、またはどの祖先か ── に答える読み取りはチェーン上で定義され、`settle`に尋ねる:

- **内部API**。`Rigor::Inference::DefinerResolution.resolve(scope, class_name, method_name, side, question:, from: 0, &answer_in)`が候補セット読み取りである（正誤表2026-10-01: `from:`およびブロックの仕様が不足していた）。`from:`は読み取りが開始されるチェーンインデックスである ── 定義者読み取りでは`0`、オーバーライドツールのウォーク（`each_project_ancestor`）ではクラスの後の位置、`SourceArity`ではレベルの開始 ── そして`answer_in`はチェーンごとの回答関数である: チェーンと開始位置が与えられると、その世界における問いの答え（レベルの合意されたエンベロープ、可視性、最も近い定義者）を計算するため、`settle`のブロックはその同じ関数をretro世界に適用でき、オーバーライドツールはそこにRBS宣言された親を配置できる。これは`Scope`メソッドではないため、固定された公開サーフェスは変更されない。これは`Known(answer, owner)` ── `answer`は問いによってキー付けされる: `:definer`では`[node, owner]`ペア、`:visibility`では可視性、`:arity`ではエンベロープ。したがって答えで合意するがノードで異なる候補も依然として`Known`となる; `owner`は診断のテキストのための、回答したエントリー ──、`Unknown`、または`Absent`を返す。結果は同一メソッド内の網羅的な`case/in`によってのみ消費され、3つの各々に対するアームを持ち、`Unknown`を発火アームへと畳み込んでしまう可能性のある**`else`や`in _`アームを持たない**;保存されることも、返されることも、真偽判定されることも決してない（`Absent`と`Unknown`は両方ともtruthyである）。PR Cはすべての呼び出しサイトでこれを構文的に強制するspecを追加する;本ADRのPRが移行しないすべてのサイトは既存のリーダーを通じて読み取る。
- **`settle`が唯一の決定であり続ける**。PR Cは`settle`に呼び出し元が指定するオプション（移行された読み取りはこれを渡し、既存のリーダーは渡さない）を与え、その下で（i）`:master`評決は`:unknown`となり、（ii）未確定の印は以下の関連性ルールによって名前ごとに解消される。いかなるリーダーもフォーク数、retro世界、印、または未配置テーブル自体を読み取らない;検出specのガード（`ancestry_walker_detection_spec.rb:117–127`）はオプションの入力にも及ぶ。評決（i）はいかなる種類の新しいデータも必要としない: #1570および条件付きincludeのアリティ形状は、チェーンがすでに運んでいるbooleanに基づき、`SourceArity`の決定ポイントで発火を停止する。
- **世界と候補**。`:chain`において、読み取りはチェーンを歩いて**候補セット**を収集する: 最初の定義者、およびその定義者が`possible`（`contested_*`キーまたは`possible_*`エントリー）である間は次の定義者;何も続かないときは*absent*がセットに加わる。retro適格なフォークについて、候補セットは`settle`のブロックがretro世界で計算する答えであるため、両方の世界が同じセットを与える場合にのみチェーンは維持される。読み取りは、すべての候補が尋ねられた問いに対して同じ答えを与えるときに`Known`と答え、それ以外では`Unknown`と答える。セットはパス上の`possible`定義者の数に対して線形であるため、**v12の4つの上限は廃止される**: エッジの世界が列挙されることは決してない。
- **印（PR Cのチェーンメモの変更）**。関連性にはチェーンを何がマークしたかが必要であるが、チェーンはそれを運んでいない: `Frame`はbooleanを上位に渡し、`settle`はそれに基づいてリターンする（RC:547–552, 151）。PR Cは`Frame`およびメモタプル（RC:656）に**印**を運ばせ ── マークするノードごとに: 側、それについてリストされた各名前付きエントリー（`"*"`を含む）、およびマルチファイルルールが発火したかどうか ── 既存のリーダーが見るbooleanとして`unsettled?`を維持する（RC:127）。チェーンはある名前について、自身自身のノードおよびすべての利用されたノード上の**すべての**印がその名前について解消された場合にのみ絞り込まれる。正誤表（2026-10-01）: 印はフォークのないチェーン（下記）でのみ解消されるため、解消されたチェーンには構築すべきretro世界が存在しない;この箇条書きが挙げたオンデマンドの`build_retro`（RC:573, 601–609）は決定されたルールの下では到達不能であり、Q10の緩和にのみ属する。これは発見テーブルを変更しない;チェーンメモを増大させ、WD7（d）がそのコストを挙げている。
- **名前ごとの関連性（`unsettled`の絞り込み、#1591）**。印は、**フォークのない**チェーン上でのみ、問い合わせられた名前について解消される。2種類の印、2つのルール:
  - ノード`N`の側にリストされた**名前付きエントリー** `Q`（`Q ≠ "*"`）は、`Q`自身の**閉包** ── メモ化された`Q`自身のインスタンスチェーンのすべてのエントリー ── が以下のすべてを満たすとき、名前`n`について解消される: （i）すべてのエントリーがプロジェクトエントリーであるか、またはRBSが知っておりその宣言が`n`を欠いている外部エントリーである（`Rigor::Reflection.rbs_class_known?`および`instance_method_definition(...).nil?`、`lib/rigor/reflection.rb:71, 386`、`SourceArity#external_mixin_lacks_method?`がすでに適用しているテスト、`source_arity.rb:269`）;（ii）動的マークを運ぶプロジェクトエントリーがなく（`parameter_envelopes_of`上の`DiscoveryIndex.rewritten_surface?`、`source_arity.rb:244`の`dynamic_surface?`と同様）、読み取られた側で`"*"`をリストせず、または`method_missing`を記録していない（`check_rules.rb:1513`と同様に`discovered_method?(…, :method_missing, :instance)`）; (iii) `discovered_methods`（union上のいずれかの種類）**または`discovered_method_visibilities`**に`n`を記録しているプロジェクトエントリーがない ── `private :to_s`などの可視性のみの文は2番目のテーブルにのみ記録され、`:visibility`の問いに対する答えを動かす。（i）および（ii）の下では、`Ext`が未宣言である`include Ext if …`、および`U`のメソッドが`define_method`ループから来ている`include U if …`は解消されない; masterは両者において`C.new.foo.upcase`で発火する。
  - ノード`N`上の**マルチファイル印**（2つ以上のファイル、読み取られた側で2つ以上のエッジ）は特定のエントリーを名指さない: これは`N`のエッジの閉包のうち最大**1つ**が`n`を記録するときに`n`について解消され、ここで（i）または（ii）に失敗する閉包は`n`を記録しているとみなされる。
  - `"*"`は決して解消されない;フォークを持つチェーンは決して絞り込まれない;解消された印も依然として閉包のエッジを記録する（下記）。目撃されるべき論拠（まだ目撃されていない）: フォークがない場合、すべてのエントリーは1つの経路によってチェーンに到達したため、未配置モジュールの存在、不在、または位置はそれ自身の閉包のエントリーのみを追加または削除し、他のどのエントリーの最初の出現も動かさない;したがって`n`に答えることができない閉包は、`n`の最初の定義者を動かすことができない。
  - **なぜルールがフォークで停止するのか**。単一経路の論拠はフォークのないケースについてのみ述べられており、本ADRは1フォークのチェーンに対していずれの方向にも論拠を持たない;以前のドラフトの2フォーク形状（`Base`が`M`をincludeしている上の`include M; include X; include Z`、Rubyがロード順で`W`または`X`と答える）はいかなる印が読み取られる前にも`:master`であり、ここでは何も決定しない。**PR Cの識別的ウィットネス**は、`Base`が`M`をincludeし、`M#foo`、`X#foo`、`Base#foo`、および`Q#bar`のみを持つ`class C < Base; include M; include X; include Q if ENV["Q"]; end`である: `M`上に1つのretro適格フォーク、1つの無関係な印、チェーン`[C, Q, X, Base, M]`は未確定であり、Rubyは4つの世界すべて（両方のロード順、`Q`の存在または不在）で`X#foo`と答える ── 読み取りは`Unknown`のままであり、「関連性が1フォークチェーンに拡張された場合にこれを反転する」というコメントと共に本条項の意図的な辞退として固定される。`X`を持たないその兄弟（両方の`Q`世界において、ロード順でRubyは`Base#foo`または`M#foo`）も本条項によって`Unknown`のままであり ── フォークしたチェーンは決して絞り込まれないため、retro比較は実行されない ── 将来のQ10緩和のガードとして保持され、その下でもフォークルールは依然としてそこで`Unknown`と答えなければならない（正誤表2026-10-01: 現在は2つのルールを区別していない）。GitLabのProject、Group、およびUserはフック複製されたincludeからのフォークを運ぶため（v12のスキップカウントから推測）、後続のADRまで移行されたサイトで`Unknown`のままである。
- **マークされたエントリー**。動的マークを運ぶチェーンエントリーは厳密にmasterの辞退を維持し（§ 本ADRが立脚するチェーン）、何も追加しない。
- **不在候補**（型付けサイトおよび関係性リントのみ; `SourceArity`はすでに*absent*で沈黙している）。*Absent*は、**RigorがロードするRBS ── プロジェクトの`sig/`、プラグイン合成RBS、およびチェーン内のすべての外部エントリーのRBS ── のいずれもレシーバーのRBS祖先（`Object`を含む）についてその名前のメソッドを宣言しておらず、それらのいずれも`method_missing`または`respond_to_missing?`を宣言していない**場合にのみ落とされる。RBSが知らない外部エントリーはその名前を定義しているとみなされ、読み取りは`Unknown`となる。それ以外の場合、外部定義者はそのRBSシグネチャを答えとして持つ候補となる（`Object#to_s`は`M#to_s(fmt)`と不一致: `Unknown`; `Enumerable#to_a`が最初の定義者、#1572）。2つのオーバーライドリントについては、*absent*は常にカウントされる。
- **`SourceArity`差分（コミット間;着地済み、#1599）**。`SourceArity` ── そのレベルルールおよび8つのヘッジ: `load_order_dependent?`（`source_arity.rb:168`）、`object_extension_may_shadow?`（`:178`）、ならびに`clean_level?`（`:239–242`）の下の`dynamic_surface?`（`:244`）、`project_patched?`（`:248`）および`external_mixin_lacks_method?`（`:269`）、次いで`public_at?`（`:278`）、`chain_free_of_hooks?`（`:285`）および`subclasses_agree?`（`:301`） ── は、ツリー内のオラクルフラグに対してではなく、**2つのコミット**にわたって比較される: ルールの凍結されたコピーであっても、変更が動かす稼働中のスコープ、チェーン、およびテーブルを依然として読み取り、構造上それと一致してしまうからである。`tool/engine_diag_diff.rb`はマージベースのエンジンとheadのエンジンを丸ごとアーカイブし、同一のコーパスに対して新鮮なプロセスで各々を実行し、headが削除および追加した`call.wrong-arity`の行を出力する。変更後の発火はベースのものの部分集合でなければならない;そのセット外の発火は、PRが名指しフィクスチャが目撃するメカニズムについてのみ許可される。**各差分は判定される**（`spec/integration/fixtures/arity_differential/arity_adjudication.yml`） ── 削除された行は`fp-silenced`または`tp-lost`として、追加された行は`named-mechanism`としてのみ;各エントリーは自身が書かれたマージベースのshaを保持するため（`base:`）、現在のマージベースのエントリーのみが判定されるか古いものとしてカウントされ（どの行にもマッチしないエントリーは実行を失敗させる）、別のベースのエントリーは無視対象としてリストされ、PRがマージされると休眠状態となり、リベースは`base`を更新する ── PR内の各評決のカウントを伴う。フィクスチャディレクトリは、C1が沈黙させることを意図している形状（#1570の`C.new.foo`呼び出し、条件付き`def`、条件付き`include`）、保持しなければならない2つの対照群（#1570の`E.new.foo(1)`、および生存者の床がカバーしないリテラルサーフェス）、ならびに`survivors/`（Rubyの下で本物のアリティエラーである5つのプレーンな発火）を保持する: 床（`--require-rows-in survivors/:5`）はベース**および**headにおいてそれらをカウントし、床のあるパスの下の判定エントリーはその評決が何であれ失敗するため、床が保護するものを判定によって除去することはできない。正誤表（2026-10-01）: 条件付き`def`および`include`のフィクスチャは`RUBY_VERSION > "3"`でガードされており、これはスイートのRuby 4.0の下で真であるため、両方の呼び出しはそこで`ArgumentError`を発生させ、C1によるそれらの沈黙は設計上`tp-lost`と判定される ── 修正された偽陽性ではなく、`possible`定義者の代償である;そして10個すべてのベース行は`arity_differential/`から来ている（masterのエンジンで検証済み: 5つの生存者、3つの形状、2つの対照群）、`declaration_witness/`は`call.wrong-arity`行に何も寄与していない。CIの`arity-differential`ジョブ（`.github/workflows/ci.yml:818–848`）は、コードを変更するすべてのPRで、両方のディレクトリに対してそれを実行する;レーン2のコーパス実行は調査チェックアウトを伴う同じコマンドである（`docs/agents/measurement.md:54`）。未確定チェーン上で辞退することはRailsアプリの読み取りの5分の1でカバレッジを奪うため（#1591）、ADRは判定されたカウントに対してのみそれを受け入れる。
- **条件付き定義者**。制御フロー内、メソッド本体内、または**Rigorがすでにクラス本体として扱っている即時評価メタnewブロック以外の**ブロック ── 定数書き込み形式`K = Class.new`/`Module.new`/`Struct.new`/`Data.define do … end`（`meta_new_block_split`、SI:3797; `meta_new_constant_rvalue?`、SI:8882）およびウォークが認識する素のファクトリブロック（`AnonymousMetaClass.block_form_receiver`、`lib/rigor/inference/anonymous_meta_class.rb:42`）、その確実性は囲み文のものである ── の内部の`def`は`possible`定義者である: defノードテーブル内のそのスロット、その可視性、およびそのパラメータエンベロープ（`Scope#parameter_envelopes_of`、`scope.rb:1737`）はcontestedとなる。`class_methods`、`included`、`prepended`、`helpers`、および`class_eval`ブロックは、後続のADRがそれらを位置づけるまで`possible`のままである。
- **存在の読み取り**。肯定的に使用されるboolean読み取り（`check_rules.rb:951`の`discovered_method?`、`known_user_class?`、`published_constant?`）はunion上で答え、構造上差し控える;リーダーの結果に対する存在テストはリーダーの順序で答える（#1578が変更しなかった7つのプローブ、`resolution_chain_existence_spec.rb`）;否定または比較されるboolean読み取り（`singleton_context_def?`、`check_rules.rb:3671–3673`）はPR Cで候補セット読み取りとなる。
- **ADR-46の記録**。候補セット読み取りは`search`および`settle`が記録するものを記録する ── 関連性テストの閉包を含め、チェーン上のすべてのエントリーのクラスエッジ ── そして関連性は、自身がテストする閉包エントリーごとに、`Owner#name`上の否定のメソッドエッジを追加し（`DependencyRecorder.read_missing(:method, …)`、`SourceArity#settle_by_definitions`が提出するのと同様、`source_arity.rb:86`。`Scope#discovered_method?`（`scope.rb:1048–1054`）自身は何も記録しないため）、**さらに、自身がテストする各外部閉包エントリーについて、その綴りの非修飾名上の否定のクラスエッジを追加する**（`read_missing(:class, …)`。これは`record_beyond`がプロジェクトエントリーに対して提出し、設計上外部エントリーに対しては提出しないもの、RC:214）。これにより、`module Ext`を宣言する新しいファイルがコンシューマーを再チェックするようになる;無関係な`Admin::Ext`に対する過剰トリガーはその代償であり、未確定チェーン上でのみ支払われる。
- コスト: `possible`定義者のない維持されたチェーン上では、読み取りはメモ化された1つのチェーンと、それがすでに支払っている`settle`を要する;関連性は、未確定チェーン上でのみ、各名前付きエントリーのメモ化された閉包と、閉包エントリーごとに3つのテーブルプローブ、動的マークテスト、そして外部については1つのRBSルックアップを要する。定数テーブルは本ADRにおいて`possible`ファクトを受け入れない。

### WD3 ── 何が確実（certain）か

ファクトは、その文がファイルのトップレベルが実行されるときは常に実行される場合に`certain`である: 囲む制御フロー、ブロック、メソッド本体、`rescue`/`else`/`ensure`節、または`BEGIN`/`END`がなく、`class`、`module`、および`class << self`本体のみを通じて到達可能であること; WD2で挙げられたメタnewブロックは本体としてカウントされる。その他のすべては`possible`である。`class`キーワードが条件文の内部にある再オープンは、他にいくつの定義が存在しようともその文を`possible`とする。`class << self`本体内の無条件の`include`は、`certain`なシングルトン側のエッジである。確実性と位置は2つの異なる問いである: `unpositioned_mixins`はエッジについて2番目の問いに答え、WD3は定義者について最初の問いに答え、mixinエッジは2番目のみを必要とする（WD1）。**extendsの畳み込みは本ADRに留まる**: 両方のサイト（SI:410, 7940）は`||=`でコピーする（SI:6512）; `possible`なextendエッジ ── `extend X if …`、`class << self; include X if …`、`def self.setup; extend X; end` ── を通じたコピーはキーをcontestedとしてマークする。**後続のADRへと延期されるもの**: includerごとにインスタンス化されるフックファクト（PHPStanのトレイトモデル、<https://phpstan.org/blog/how-phpstan-analyses-traits>）。現在、すべてのウォーカーは`included do`および`class_methods do`をconcern自身のオーナーの下での通常の呼び出しとして扱う; `SyntheticMethodScanner`は`included do`マクロ呼び出しのみを再生する（`synthetic_method_scanner.rb:336`）; `ModelDiscoverer`はオーバーライドのために`included do`へと降下する（`model_discoverer.rb:471, 518`）。後続のADRはActiveSupport 8.1.3で調査された優先順位ルール（`extend X; include M`は`M::ClassMethods`に解決され、逆は`X`に解決される; `prepend M`はincluder自身の`def self.build`に勝つ）、インクリメンタル閉包、ADR-89シグネチャ、および畳み込みのdefソース行を所管する。**それまでは、フックの義務は両面であり、どちら側においても印だけでは不十分である**。インスタンス側ではフックエッジがconcern上にリストされ、すべてのincluderのチェーンは未確定となる（§ 本ADRが立脚するチェーン）。これはmasterの答えを維持するが ── フックのモジュールが名前を定義している場所ではどこでも間違っている（#1594）;移行された読み取りの`Unknown`のみがそこでは健全であり、既存のリーダーは後続のADRまでmasterの偽陽性を維持する。シングルトン側ではフックのエッジ ── `included do extend X end`、`class_methods do`、フック内の`base.extend(X)` ── はどのincluder上にも記録されず、includerのシングルトンチェーンにいかなる印も到達せず、masterのスーパークラス限定シングルトンウォークもそれを見ない（#1592）。したがって、いかなるチェーン状態もそれを運ぶことができない。**したがって、移行されたシングルトン側の読み取りはチェーンではなく閉包によって辞退する**（置き換え済み: 以下の正誤表が辞退を位置的なものとする）: レシーバーの**インスタンスチェーン**（それ自身およびそのスーパークラスのincludeおよびprepend。したがって`ApplicationRecord`上のconcernはすべてのモデルについてカウントされる）上の任意のモジュールが自身の`:extend`側で何かをリストしているとき（フックの`"*"`）、シングルトンの`included`、`extended`、`prepended`または`inherited` defを記録しているとき（`extended`および`inherited`はフックのmixin呼び出しがすでにリストする`"*"`と重複しており、無害である）、または`ActiveSupport::Concern`をextendしているとき ── concern形状の唯一のシグナルであり、後続のADRがプラグインAPIの背後へ移動させるフレームワーク名 ──、これは`Unknown`と答える。既存のリーダーはmasterのシングルトンの答えを維持し、#1592のフック形状は後続のADRまでそこでの偽陽性のままとなる。#1593が着地したことで、PR Cでのシングルトン側の移行を進めることができる;ウォークが依然として保証できないブロックは未記録かつ未リストのままであり、読み取り側のシグナルはそれを検出しない（§ 本ADRが立脚するチェーンの残された義務）。

**正誤表（2026-10-08）、PR C2-a: シングルトン側の辞退は位置的（positional）である**。これは上記の閉包による辞退（および対応する「影響」の箇条書き）を置き換える; `Inference::SingletonHookDecline`がこれを実装し、`spec/integration/definer_resolution_witness_spec.rb` §「シングルトン側」がこれを目撃し、各フィクスチャはRubyの`singleton_class.ancestors`および`Method#owner`の傍らに置かれる。Rubyの`C.singleton_class.ancestors`は`#<Class:C>`、`C`のextend（最後の`extend`が最も近い）、`#<Class:Base>`、`Base`のextend、と続き、外部スーパークラスがその末尾全体を提供する。フックが`K`のシングルトンチェーンに到達する経路は2つのみである: （U1）`K.extend(X)`、`class_methods do`、concernの`ClassMethods`が`X`を`#<Class:K>`の後かつ`#<Class:K.superclass>`の前に挿入する;（U2）`included do def self.x end`、`define_singleton_method`および`singleton_class.class_eval`が`#<Class:K>`自身に定義する。したがってレベル`i`のフックはそのレベルの先頭またはそれ以前にある定義者を動かすことはできず、`K_j`自身の本体に書かれた、`#<Class:K_j>`で見つかる定義者はレベル`j`およびそれ以降のすべてのフックの影響を受けない。

- **読み取り**。`settle`が維持したチェーンにおいて、最後の候補の**境界**（bound）は、それが`#<Class:K_j>`でありその`def`の記録されたネスティングが`K_j`で始まる場合はそのインデックスであり、それ以外（extendされたモジュールのエントリー、再オープンブロック内に書かれた`def`）ではその1つ後、そして何も答えないときはチェーンの長さである。テストされるレベルは、境界の前に始まり`from`の前に終了しないレベルである。テストされたレベル自身のインスタンスレベル（`K_i`、そのprependおよびincludeとその閉包: `K_i`のインスタンスチェーンの最初のレベル）またはそのシングルトンセグメント（`#<Class:K_i>`およびそのextendの閉包）が**フック適格**（hook-capable）なエントリーを保持するとき、あるいは最も浅いテスト対象レベルより深いレベルが同じテストによってフック適格であるとき、読み取りは`Unknown`となる。後者の`inherited`はすべてのサブクラスのシングルトン上に定義し、そのクラス自身の`def`である必要はないためである（concernの`class_methods do def inherited`、クラスをそれを定義するモジュールでextendするフック、`define_singleton_method(:inherited)`）。それより深い外部スーパークラスは、RBSがそれを知っていない限りフック適格である: その`inherited`は構造上未知である。（最初のドラフトはこれを`class_attribute`から論じた; ActiveSupport 8.1のライターは公開名ではなく`__class_attr_<name>`を再定義するため、その論拠は成り立たない。公開のものを何も定義しないフレームワークスーパークラスに対するプラグイン宣言による免除が将来の絞り込みである。）
- **フック適格**。プロジェクトエントリー、またはチェーンが外部として保持する宣言されたモジュール（その綴りの候補が`discovered_class_sources`、`discovered_classes`、`discovered_includes`または`discovered_extends`のキーであるもの;あいまいな綴りは宣言されたすべての候補をテストし、適格なもののいずれかが辞退する）であって、いずれかの側で`"*"`をリストするもの、いずれかの側でまたはエンベロープキーとして`included`、`extended`、`prepended`、`inherited`、`append_features`、`extend_object`または`prepend_features`を記録するもの（モジュールのインスタンス`def inherited`は一度extendされるとフックとなる; `singleton_class.define_method(:inherited)`はインスタンスメソッドとして記録され、`define_singleton_method(:inherited)`は不透明なエンベロープとしてのみ記録される）、あるいは`ActiveSupport::Concern`をextendしているもの;およびRBSが知らない未宣言の外部。RBS既知の外部はクリーンである（WD2（i）の限界）;動的マークはフックシグナルではない。
- **側別の外部**。外部スーパークラスのエントリーはその末尾全体を表し、`Reflection.singleton_method_definition`（これは`Class`、`Module`および`Kernel`に達する）でテストされる; extendされた外部モジュールは`instance_method_definition`でテストされる;プロジェクトの最後のスーパークラスの後の暗黙の末尾は`Object`のシングルトン側としてテストされる。
- **畳み込みコピー**。extendsの畳み込み（`fold_extends_into_singleton_tables`）はextendされたモジュールの`def`をクラスのシングルトンテーブルへとコピーするため、クラスエントリーがそれに答える。これはRubyがメソッドを見つける場所ではない: クラスとモジュールの間のエントリー（名前を宣言するRBS既知の外部、より近いモジュールのinclude）が先に答え、#1607のフォークではそのコピーは両方の世界にわたって合意するがRubyのものは合意しない。したがって、その`def`が畳み込みがコピーしたレシーバーのないノードであるクラスエントリー ── そのネスティング先頭が同一レベルのシングルトンセグメントのモジュールを名指し、そのモジュールのインスタンステーブルが同一ノードを保持している ── は通り越して尋ねられ、モジュールは自身の自身のエントリーで答える。モジュール本体内に書かれた`def C.x`または`class << C; def x; end`はネスティング先頭を共有するがクラス自身のものである;コピーではなく、次のケースで辞退する。（ウォークはそのような`def C.x`をモジュールのインスタンスメソッドとしても記録するため、ノードの同一性だけでは区別できない;そのレシーバーが区別する。）ネスティング先頭がそのレベルが保持しないモジュールを名指すものは辞退する: 畳み込みとチェーンが`extend`の名前を異なって解決したためである（`X`と`A::X`の両方が宣言された`module A`内の`extend X`で、畳み込みがトップレベルの`X`をコピーするケース;および`extend ::X`で、extendsテーブルが`X`と記録しチェーンが`A::X`に解決するケース ── チェーン自身の誤解決）。
- **ADR-46**。テストされたプロジェクトエントリーごとにそのクラスエッジとその非修飾名に対する否定のクラスエッジ;テストされた外部ごとにその候補のクラスエッジとその綴りの最後のセグメントに対する否定のクラスエッジ。評決は尋ねられた名前に依存せず、記録がアクティブな間に再生されるエッジと共に、チェーンのフレーバーバケット内でエントリーごとにメモ化される。
- **既知の残余事項**（固定され、未修正）: `class << self; prepend P`は`extend`として記録されるため、`P`は自身の`def self.x`の前で不可視となる（§ チェーン）; concernはすべての名前について適格である;自身の`def self.x`はそのレベル自身のU2フックおよび同一クラスの再定義に対して信頼される ── その後に実行される`included do def self.x end`または素の`def self.included(b) = b.define_singleton_method(:x)`、その後の`define_singleton_method(:x)`、`singleton_class.class_eval { def x }`、シングルトンの`alias_method`または`class << self; attr_accessor :x`（オーナーは正しいが本体はシャドウされる）; `class Class; def inherited`モンキーパッチは見えない; `extend`のみを行うスーパークラスは2つのフォークを追加するため、そのサブクラスでのすべての読み取りは自身の`def self.x`を含めて`Unknown`となる。`class << self`内の`def`はネスティング`["C"]`を記録する（#1305）; #1305が`#<Class:C>`を記録する場合、そのようなdefは非所有として読み取られ、より多く辞退する。`instance_eval { def x }`はもはや残余事項ではない: C1d-aの確実性分類器は非メタブロック内の`def`をPOSSIBLEとして記録し、シングルトンスロットをcontestedにするため、読み取りは辞退する。
- **影響**。Mastodon `af3596316`（`app`、`lib`および`config`、テーブルは`DiscoverySeed`から、`:definer`読み取り）での測定: 272個の自身の`def self.x`読み取り（ネスティング先頭がそのクラスであるプロジェクトクラスのシングルトン`def`）のうち、閉包ルールが112個を辞退させたのに対し`Unknown`は1個（`UserSettings::DSL.included`、自身の`"*"`マークを`settle`が決して解消しない）; 437個の継承された読み取り（プロジェクトスーパークラス自身の本体が定義し、定義しないサブクラスで読み取られる名前）のうち、閉包ルールの346個に対して366個が`Unknown`。より深いレベルをテスト対象レベルとしてテストすることがそのうち105個を占め（より深いクラス自身の`inherited`のみがカウントされたときは247個）、外部スーパークラス条項がさらに14個を占める（それなしでは352個）、そこでのRBSが知らないスーパークラス（`ActiveModel::Serializer`、`ActiveRecord::Base`、`Thor`）のサブクラスにおいて。
- **C1c行**（§ 移行）: `singleton_context_def?`は`resolve`を通じて移行されるのではなく、`Scope#singleton_class_body?`（どの世界も変化させない構文的ファクト）に置き換えられて退役した; C1cにはシングルトン側の読み取りはない。
- **C2行、C2計画より:**（E1）C2は新しいメモを通じて、`expression_typer.rb:2283`（`try_user_method_inference`）での型付け呼び出しのみを移行する;存在の読み取り（`:1638`、`:2127`）およびself純粋性スキャン（`:3660`）はunion上に留まる。（E2）absentルールのRBSセンサスは型付けサイトでは無意味である。（E5）条件付きincludeの固定は設計上`tp-lost`であり、WD2がC1bに対して判定した通りである。（E6）#1572のpending固定は読み取りが`Unknown`であるC2-b1でパスするが、何も修正しない; Q5およびC2行はそのように読まれる。（E7）条件付き定義者の形状はC1d-aが兄弟を投入して初めて動く。（E8）PR C2-cは`SourceArity`のシングルトン側を`resolve(…, :singleton, question: :arity)`へと移行し、これは#1607（Rubyがスキップする`extend`）を修正し、フックが再定義した可能性のある呼び出しを沈黙させる;シングルトン側の`MasterOrder`フォールバックおよびその`arity_levels`順序は削除される。

### WD4 ── すべての`DiscoveryIndex`メンバーの分類と構造チェック（着地済み）

`DiscoveryIndex::MEMBER_CLASSES`（`discovery_index.rb:107–170`、#1566）は、各`Data.define`メンバー（`:13–59`;現在46個: #1584以降の`unpositioned_mixins`、#1600以降の6つの兄弟）を1行の理由と共に6つのクラスのいずれかちょうど1つに分類し、`spec/rigor/declaration_facts/member_classes_spec.rb`は未分類または2重に分類されたメンバーで失敗し、2ファイルのフィクスチャプロジェクトで各クラスの形状を検証する。インデックスに追加されたテーブルは同じ変更内で分類されなければならない。

| クラス | メンバー | 形状チェック | 参照 |
| --- | --- | --- | --- |
| `:set_valued`（`possible_*`を受け入れ可能） | `discovered_classes`, `discovered_methods`, `discovered_refinements`, `discovered_global_write_census`, `discovered_includes`, `discovered_prepends`, `discovered_extends`, `unpositioned_mixins`, `discovered_class_sources`, `discovered_deferred_ranges`, `constant_sources`, `constant_writers`, `constant_shadowers`, `published_constant_names`, `local_constant_names`, `published_constant_alias_names`, `published_constant_ivars` | 名前または行のコレクション;メンバーが`possible`を受け入れる場合、その兄弟が存在しすべての兄弟エントリーがメンバー内に存在する | Rubyウィットネス |
| `:single_valued`（`contested_*`を受け入れ可能） | `discovered_def_nodes`, `discovered_singleton_def_nodes`, `discovered_def_sources`, `discovered_singleton_def_sources`, `discovered_method_visibilities`, `discovered_parameter_envelopes`, `discovered_superclasses`, `discovered_header_nestings`, `data_member_layouts`, `struct_member_layouts` | メンバーごとに記録されるスロット種別、確実性ラッパーなし;メンバーが`contested_*`を受け入れる場合、兄弟が存在しそのキー ⊆ メンバーのキー | Rubyウィットネス（defの同一性は`source_location`） |
| `:typed` | `declared_types`, `class_ivars`, `class_cvars`, `program_globals`, `program_global_seeds`, `in_source_constants`, `param_inferred_types` | すべての葉が`Rigor::Type`の値 | 型ラティス |
| `:syntactic` | `discovered_def_nestings`, `patched_line_readers`, `clears_last_status`, `defines_case_equality`, `implicit_self_evidence` | ファイルのパースのみからの同じ値（これらについてはADR-53シャドウハーネスが維持される） | パース |
| `:run_state` | `run_generation` | ランナーのシードのみが供給する不透明なトークン | なし |
| `:sibling`（着地済み、#1600） | `possible_discovered_methods`, `possible_discovered_deferred_ranges`, `contested_discovered_def_nodes`, `contested_discovered_singleton_def_nodes`, `contested_discovered_method_visibilities`, `contested_discovered_parameter_envelopes` | `possible_*`はそのメンバーの形状を持ちすべてのエントリーがメンバー内に存在する; `contested_*`はメンバー内で解決されるキーパスのSet（`spec/support/declaration_member_shapes.rb:48–80`）、プロデューサーが投入するまでは注入された値に対してチェックされる | そのメンバーのもの |

兄弟が存在するのは**そのメンバーが`DiscoveryIndex::SIBLINGS`で宣言されている場合、かつそのときに限られる** ── プロデューサーがそれを投入しているかどうかにかかわらず、`possible`ファクトを受け入れるよう指定されている ── そして形状チェックはキーパス形式をゲートする: `[class, name]`、およびエンベロープに対する`[class, [kind, name]]`であり、各々はメンバー内で解決される。

### WD5 ── 2つのレベルにおけるウィットネス

- **テーブルレベル**（着地済み、#1566: `spec/support/declaration_witness.rb`、`spec/integration/fixtures/declaration_witness/`配下のフィクスチャ、`witness_spec.rb`）。フィクスチャはスイートのRuby下で実行され、ネスティング、`source_location`を伴う側および可視性別のメソッド、mixin、スーパークラス、およびクラス変数のクラスを記録し、`ScopeIndexer.index`（SI:103）が構築するインデックスと比較される。set-valuedテーブルは`certain ⊆ runtime ⊆ certain ∪ possible`を満たさなければならず、single-valuedテーブルはそれが答えるすべての場所で一致しなければならない。まだ`possible_*`テーブルが存在しないため、Rubyが示さないself-extendエッジを除き、すべてのエントリーは`certain`として読み取られる。`issue_1519`、`issue_1520`および`issue_1550`は、今日の正確な違反の固定（`witness_spec.rb:147–189`）と共に`pending`である; `issue_1518`は#1642以降パスする（宣言が辞退される、`:136–145`）。`issue_1573`も#1597以降固定されている（`:191–203`）。#1592のブロック形状は、どのフィクスチャも保持していなかった関係の`runtime ⊄ certain ∪ possible`のケースである; #1593はそのブロック形状を読み取りレベルで追加し（`ruby_order_resolution_spec.rb:588`）、フック形状をその偽陽性で固定した（`:718–735`）。
- **読み取りレベル**（着地済み、#1578: `spec/integration/resolution_chain_witness_spec.rb`、21フィクスチャ、および`spec/integration/ruby_order_resolution_spec.rb`）。各フィクスチャはサブプロセスのFlake Ruby下で実行され、`Method#owner`、`source_location`および`Module#ancestors`を報告する;チェーンのプロジェクトエントリー、その最初の定義者、およびその`super`チェーンが、フィクスチャが名指すスキップ世界またはretro世界で比較される。これは、テーブルは正しいが読み取りが間違っているチェーン、フォークルール、および未確定ルールに対する唯一のウィットネスである。#1597以降、未決のissueはここでも固定されており、各々は修正を待つ`pending`であり、タイムアウト付きの`RubyRun`サブプロセス（`spec/support/ruby_run.rb`）からのRubyの答えを伴う: C1bで反転する診断としての#1570（`ruby_order_resolution_spec.rb:198–209`）、固有の修正を持つ診断としての#1572（`:751–790`）、テーブル（上記）および読み取り（`resolution_chain_witness_spec.rb:875–925`）での#1573（レーン2プロデューサーの修正）、ならびにC2で反転する`ActiveSupport::Concern` shim下の診断としての#1594（`:796–843`）。**PR Cは**すべての候補セットルールに対するフィクスチャを追加する: 両方の種類の印に対する関連性ルールの肯定形状、その5つの非解消形状（RBSが知らない外部閉包エントリー、動的サーフェスを持つ閉包エントリー、可視性のみの文、`method_missing`、および`"*"`）、1フォークウィットネスとそのガード、移行されたインスタンス側サイトでの#1594、WD3の3つのシングルトン側シグナル、条件付き定義者、absentルール、ならびに#1597の固定の反転: C1bでの#1570、C2での#1594（正誤表2026-10-01; #1594固定はC2を名指し、#1570固定はC1と述べておりC1b着地時にC1bと言い換えられる）。
- フィクスチャはその修正前に`master`で失敗しなければならない。**限界:** 1回の実行は1回の実行を目撃する;「すべての世界」は各分岐を取るフィクスチャバリアントによって近似され、捏造された`certain`ファクトはバリアントの実行がそれを欠く場所でのみ捕捉される。重要な構文に対するロード率（2–7 %）が50 %を超えるまで、ファザーはローカルに留まる。

### WD6 ── プロデューサーのトリップワイヤー（着地済み）

`spec/rigor/declaration_facts/producers_spec.rb`（#1566）は、`lib/`および`plugins/*/lib/`配下のすべてのRubyファイルをPrismでパースし、以下を満たす各メソッド、あるいはクラスまたはモジュール本体をリストする: （i）宣言ノードクラスまたはその`Prism::Visitor`フックを参照する、（ii）ノードタイプシンボルを名指す、（iii）可視性またはmixinキーワードをシンボルとして名指す、あるいは（iv）それらから構築された定数を読み取る（`CLASS_BODY_NODES`、SI:4115）;または（v）`ScopeIndexer.index`（SI:103）、`.accumulate_project_index`（SI:7986）、`.finalize_def_index`（SI:7926）、マルチファイルエントリーポイント、または他の対象ファイルが`ScopeIndexer.x`として呼び出す任意のメソッドから、同一ファイル内呼び出しを通じて到達可能であり、テーブルパラメータに書き込む;または（vi）`DeclarationWalk::Collector`をincludeする。ルール（v）は、ルールi–ivが見逃すバグサイトをマークするものである（SI:4984, 4972, 6502, 6907）。`producers.yml`は71ファイル内に393個のエントリーを保持する: 371個が`grandfathered`（数とダイジェストによって固定されたクローズドリスト）、およびそれ以降に正当化された22個。新しいプロデューサーは理由と共に記録されなければならない; `RIGOR_REGENERATE_GATES=1`はそれを`TODO`として追加するが、正当化されるまでspecはそれを拒否する。スキャンが見ることができないものはspecのヘッダーにある（`producers_spec.rb:20–22`）;また、ノードを走査せずにリターンするプロデューサー（extendウォークのブロックリターン、#1592）も見ることができず、これはウィットネスのみが捕捉する。

### WD7 ── 着地ルール

2つのレーン。どちらのレーンのリストも十分条件ではない: `docs/agents/contribution-flow.md`のレビューサイクルはすべてのPRに適用され、リストされたゲートをスキップしたり主張で置き換えたりすることはできない。

- **レーン1 ── 振る舞いを維持する変更**（リファクタリング、`DeclarationWalk`への移植、何も読み取らない新しいデータ、性能および割り当て作業、ウォークのルールが再現する`RULE_VARIANTS`エントリーの削除）: バイト単位で同一のコーパス診断、バイト単位で同一のコーパス`rigor sig-gen`出力、テーブルが再構築される場所でのシャドウハーネス、マージごとの割り当てスイープ。移植がファクトを変更してはならない。#1584（割り当て+0.03 %）、#1598、および#1600はこのレーンの下で着地した。
- **レーン2 ── 宣言ファクトまたは読み取りの回答方法に対する振る舞いの変更**（`ScopeIndexer`ウォーカー、`DeclarationWalk`コレクター、`ModuleFunctionState`、畳み込み、`ResolutionChain`、sig-gen、Effects、プラグインディスカバラー、または`Scope`リーダー内、およびバリアントがバグであった`RULE_VARIANTS`エントリーの削除）。必要条件（十分ではない）: （a）再現されたバグのWD5フィクスチャが変更前に失敗し、変更後にパスする;（b）コーパス診断差分**および**コーパスsig-gen差分、変更されたすべての行が偽陽性ルールの下で判定される（`visibility_excludes?`は可視性の変更を診断から隠す、`generator.rb:732, 907`）;（c）前身とのバイト単位の同一性もバリアントも主張されない;（d）マージごとの割り当てスイープが実行され、その回答がプレーン実行**および**記録実行の両方についてPR内にある ── 正誤表（2026-10-01）: `tool/engine_alloc_ab.rb`はプレーンな`rigor check --no-cache`のみを測定するため（オプションは`--base`、`--head`、`--corpus`、`--target`、`--thresholds`、`--summary`）、モードが追加されるまでは記録実行はその方法によって手動で測定される: 各エンジンを丸ごとアーカイブし、同一の凍結コーパスに対して新鮮なプロセスでコールドな`rigor check --incremental`を実行し、#1578が報告したのと同様に`GC.stat(:total_allocated_objects)`をカウントする ── そしてチェーンメモのタプルに対する変更（WD2の印）は、記録エッジとは別にメモの増大を報告する; (e) `call.wrong-arity`発火を追加または削除しうる任意の変更について、コミット間差分（WD2）: CIの`arity-differential`ジョブがグリーンであり、削除されたすべての行が`fp-silenced`または`tp-lost`として、追加されたすべての行がPRのマージベースの下で`named-mechanism`として判定され、生存者の床がベースとheadで維持され、レーン2コーパス実行の判定がPR内にある;（f）読み取りを`Dynamic`へと広げうる変更は、レーン2コーパスにわたり、`rigor check --no-cache`自身のスコープから取得された`Dynamic`と答える読み取りの（class, name）センサスの変化を報告する（`rigor coverage`は`DiscoverySeed.discovery_tables`からシードし（`lib/rigor/cli/coverage_scan.rb:60`）、`rigor type-of`はすべてのクロスファイル宣言を`Dynamic[top]`として読み取るため（`docs/agents/measurement.md:60–65`）、計測された実行）、`rigor coverage`の`dynamic_specific` / `dynamic_top`ティア（`coverage_command.rb:38–39`）を二次的な数値とする; (g) **本ADR以降**、未確定の印または汚染を追加する変更は、印がリーダーを送る場所でmasterの答えが正しいことをフィクスチャ上で示す ── #1584のconcern印はそのようなゲートを持たず#1594の形状で失敗し、#1593の最初のドラフトは#1567で失敗した（§ 本ADRが立脚するチェーン）。#1578は（a）–（f）を伴ってこのレーンの下で着地した; #1593は（g）も含めてその下で着地した。

### 各部が何を除去し、何が残るか

| 失敗モード | 何によって除去されるか | 何が残るか |
| --- | --- | --- |
| 1散文による列挙 | WD4（メンバーは`Data.define`から導出され形状チェックされる;着地済み）; WD6（プロデューサーがパースされる;着地済み）; WD1（コピーパスがペア化される;スロットリーダーがセンサスされる、着地済み）;チェーンの検出spec（着地済み; `case/in`規律はPR Cで構文的にチェックされる） | 既得権（grandfathered）のプロデューサー、ウォーカー、およびスロットリーダーはバグが報告されるにつれて収束する;パターン自体が規定されたリストである;降下せずにリターンするウォークはトリップワイヤーには見えない（#1592） |
| 2コード読みによるバリアント;無意味なスイープ | WD1 + WD7(c): バリアントなし;不一致はフィクスチャであるか、さもなくば何もない;両方のレベルでのWD5（着地済み） | 未知の構文はユーザーによって発見される; 1回の実行は1回の実行を目撃する |
| 3 1つの問いに対する複数の実装 | `module_function`: 1つのヘルパー（#1563）;解決順序: すべてのエンジンリーダー内部で1つのチェーン（#1578） | ヘルパーはPR B–Cまで4つの意味論を保持する;許可リストに入れられたunionウォークと2つのRBSインターリーブ第1定義者ブリッジは設計上存続する; concernフックは後続のADRを待つ |
| 4間違ったレガシーに対するバイト同一性 | WD1 + WD2 + WD7: 過剰近似は`possible`としてのみ許容される;移行された読み取りは`possible`定義者、未配置エッジ、および未確定またはフォークしたチェーンからは答えない;マークされたエントリーはmasterの辞退を維持する | フィクスチャがカバーしない捏造された`certain`ファクトは報告されるまで残る;いずれの側におけるフックのエッジも、後続のADRまで既存のすべてのリーダーにおいて偽陽性となる（#1592、#1594）;マークされたエントリーを通じた型付けはmasterと同様に残り、GitLabのペアの41–51 %;未移行のリーダーはMastodonの読み取りの21.3 %でmasterの答えを維持する |
| 5正当化の根拠のシフト | WD7: 固定された必要なゲートを持つ2つのレーン（#1584および#1578がそれらの下で着地した） | トリアージが何を再現とみなすかを決定する |

## 移行

**受け入れ前に着地したもの**。 #1551（レーン1）; #1563（レーン1）; #1566（レーン1; 4つのゲート）; #1584（レーン1; `unpositioned_mixins`、すべての実行での`discovered_class_sources`、mixin順序を運ぶシグネチャ）; #1578（レーン2;チェーン、`settle`、`MasterOrder`、ウォーカー許可リスト、読み取りレベルウィットネス）; #1593（レーン2;証明可能に実行されるブロック形状、§ 本ADRが立脚するチェーン）; #1597（修正待ちで`pending`の#1570、#1572、#1573および#1594のウィットネスフィクスチャ）; #1598（レーン1;シードされたファイルの遅延範囲を再ウォークすることで#1548をクローズ、SI:344–350）; #1600（レーン1; WD1の兄弟ペア、すべての兄弟が空）; #1599（コミット間アリティ差分、そのフィクスチャおよびCIジョブ）。**受け入れ前にまだ着地すべきもの:**何も残っていない。#1531は本ADRによって置き換えられクローズされる。

**受け入れ後 ── WD7のレーンの下で（各行はそのレーンを名指す）。以下のC1の分割はC1計画時に採用された（正誤表2026-10-01）; C1aは、Q3が決定したとおり、最初の発火サイトでアクティブになるよう関連性を着地させる**。

| PR | 変更 | 予想されるコーパス差分 | 予想されるsig-gen差分 | 偽陽性チェック |
| --- | --- | --- | --- | --- |
| A ── #1550 | 名前付き形式は呼び出し前の最後のレシーバーなし`def`をスナップショットする（SI:4975） | ゼロ（稀） | シングルトンは以前の本体の型を維持する | フィクスチャが`Fmt.label == "one"`をアサートする |
| B ── リセット、レシーバーなし限定、プライベート化 | 素の可視性呼び出しがトグルを終了する; `def self.x`はインスタンスコピーを得ない; `attr_reader`はプライベート、シングルトンコピーなし; `define_method`は両方; `certain`なモジュール関数のインスタンスコピーはプライベートとして記録される（SI:6556–6563）; sig-genはモジュール関数に対して`visibility_excludes?`をバイパスする | 存在に関してゼロ; `Helpers#fmt`が発火を停止する | リセット後のモジュール関数がシングルトンとして描画されるのを停止する;省略されたものが現れる | プローブP1–P13、`vis.rb` |
| C1a ── 読み取りと関連性（レーン1） | `Known(answer, owner)`を伴う`DefinerResolution.resolve(…, from:, &answer_in)`; `settle`のオプション（`:unknown`評決、チェーンメモが現在運ぶ印に対する名前ごとの関連性）; `case/in` spec。まだどのサイトもそれを参照しないため診断は動かない;関連性は最初の発火サイトからアクティブである（Q3） | なし | なし | WD5の関連性フィクスチャ;メモに対するWD7(d) |
| C1b ── `SourceArity`（レーン2） | アリティルールの決定ポイントでの両方のsettle: `walk_to_owner`（`source_arity.rb:109–129`）**および** `subclass_levels`（`:315–320`、`subclasses_agree?`が読み取るサブクラスごとのレベル）。各々は`:unknown`でエンベロープなしと答え、別のファイルの編集がそれを解除できるためウォークの読み取りは読み取り済みとして記録される; `MasterOrder.arity_levels`（RC:421）はデッドとなり削除される; #1570のpinが反転する; `issue_1570_skipped_include.rb`のヘッダーコメントがその発火行（22および23）に修正され、#1570 pinのテキストがC1bに修正される | #1570ならびに条件付き`def`および条件付き`include`の形状を沈黙させる。後者2つは設計上`tp-lost`と判定される（WD2）; `possible`限定の定義者を通じて解決された発火を沈黙させる可能性がある; **削除されたすべての`call.wrong-arity`が判定される** | なし | 生存者の床を伴うコミット間差分; 1フォークウィットネスとそのガードは`Unknown`のままとなる |
| C1c ── 関係性リント（レーン2） | オーバーライドスーパーメソッドリント（`each_project_ancestor`、`check_rules.rb:3800`、および`override_visibility_diagnostic`、`:3736`）、可視性不一致（`:2664`）、および`singleton_context_def?`（`:3671`、WD3のシングルトン側辞退を伴う）。各々はクラスを越えた`from:`と、RBS宣言された親を配置する`answer_in`を伴う`resolve`を経由する | 一部の世界にスーパーメソッドが存在しない場所でリントを沈黙させる | なし | 5つの非解消形状は`Unknown`のままとなる; WD5のリントフィクスチャ |
| C1d0 ── ストレージ（レーン1） | WD1のC1義務: 2つのdefソーステーブルに対する兄弟、または`discovered_def_nodes`の傍らでのみ読み取られる旨の記述;エンベロープキーおよびクラスマーク; extendsの畳み込みおよび`subtract_def_methods`の追随;センサスの`justified:`分類およびヘッダー（Q12） | なし | なし | ペアリングspecの拡張;センサスspec（その`justified:`チェックは、エントリーを持たないcontested兄弟メンバーの読み取りまたはコピー、記録されていないファイルを名指すエントリー、および`existence`、`identity`、`cache_key`、`paired_copy`、`consults_contested`以外の種別で失敗する） |
| C1d ── `possible`ファクト（レーン2） | WD3のプロデューサーが兄弟を投入する: 条件付き`def`のスロット、可視性およびエンベロープがcontestedとなり、条件付き`discovered_methods`エントリーが`possible`となる; `Helpers2#fmt2`フィクスチャを構築する（ツリーにそのようなファイルは存在しない;その沈黙にはcontested可視性が必要であり、PR Bと相互作用する） | `possible`限定の定義者を通じて解決された発火を沈黙させる可能性がある; `Helpers2#fmt2`のオーバーライド | `possible`定義者は新しいものを何も描画しない（RBSには条件付き形式がない） | 両方のウィットネスレベル;差分 |
| C1e ── sig-genの注記（任意） | `possible`なモジュール関数に対する注記 | なし | 注記 | sig-gen差分 |
| C2 ── 型付けサイト | `resolve_user_def_through_ancestors`（`expression_typer.rb:2471, 2496`、ここで`Unknown`は`Dynamic`と型付けされる）およびシングルトンメモ（`:2386`、WD3のシングルトン側辞退を伴う）を通じた戻り値推論; RBSセンサスを伴うabsentルール | 条件付き定義者および条件付きincludeの`call.undefined-method`形状、このサイトでの#1594、および移行されたシングルトンサイトでの#1592フック形状（修正ではなく`Unknown`）を沈黙させる; `gemmod3`は#1572を待つ | 予想されない | WD7（f）の前後センサス、判定済み: GitLabのコアモデルはPR Dまでこれらのサイトで`Dynamic`と型付けされ、PRはそのカウントを記載する |
| D ── includerごとのフックファクト | 後続のADRへ延期 | ── | ── | ── |

正誤表（2026-10-08）、C1d計画より; C1dはC1d-a（WD3の分類器およびdef提供プロデューサー: `possible_discovered_methods`、defノード、シングルトンdefノードおよびエンベロープの競合; #1623）とC1d-b（contested可視性）に分割される:

- *C1c行の`singleton_context_def?`は古い。* C1cはレシーバーなしdefのシングルトンコンテキストを候補セット読み取りではなくスコープ（`Scope#singleton_class_body?`）およびノードのインデクサーの記録から読み取っており、`DefinerResolution.resolve`は依然として`side: :singleton`でraiseする。したがってC1d-aが生成するシングルトン側の競合（`contested_discovered_singleton_def_nodes`）にはまだ移行されたリーダーが存在しない; `DefinerResolution#possible?`が唯一の兄弟リーダーであり、インスタンス側に存在する。
- *WD3の`rescue`の表現。* `rescue`節の*ない*`begin`はその本体文およびその`ensure`節を確実（certain）に保つ（実行されるか、発生した例外がファイルのトップレベルを離脱するかのいずれかであるため）; `rescue`節の*ある*`begin`は全体を通じてpossibleであり、本体文も含まれる。捕捉された例外は例外発生文以降のすべての文をスキップするためである（`lib/rigor/inference/scope_indexer/certainty.rb`）。
- *ブロック内defの影響カウントは現在の値ではなくv12のものである。* C1d-aの分類器のもとでツリー内のすべての`def`ノードをカウントすると、Rigorの`lib`は8,634個中8個のpossible def（#1623のHEAD時点）、調査のMastodonチェックアウト（`af3596316`、`app lib config`）は7,208個中78個（ほぼすべてが`class_methods`および`included`ブロック内）、GitLabの`app/controllers`は4,345個中3個を持つ。
- *分類器の受け入れられた2つの限界（#1626）。*トップレベルの`return if …`ガード、および`||=`メタnew定数書き込み（`K ||= Class.new do … end`）は、Rubyがガードまたは書き込みに続く内容をスキップできるにもかかわらずcertainに分類される;そしてpossibleな`alias`はそのソース名を過剰に競合（over-contests）させるため、ソースのcertainな`def`もcontestedとして読み取られる。各々は発火ではなく`Unknown`またはcontestedスロットの方向へと誤り、各々はC1d-aで修正されるのではなく不正確さとして受け入れられる。
- *C1d行の`Helpers2#fmt2`。*そのオーバーライド沈黙にはC1d-bのcontested可視性のみが必要である; PR Bは捏造されたシングルトンコピーに対してのみ必要とされる。
- *C1d-bの可視性競合（2026-10-08、#1631）。*条件付き`def`のスロットを超えて、可視性スロットはpossibleな名前付きターゲット（`private :x if …`）がそれを書き込んだとき、またはその`def`が不確かな素のトグルに続くときにcontestedとなる: 引数なしの`private`、`protected`、`public`または`module_function`であって、possibleであるもの、あるいは本体の文リスト以外の子の下（`begin private end`、`(private)`、ブロック）に位置するもの（Rubyはこれを以降の`def`に適用するがウォークは適用しない）。本体内のcertainなトグルはデフォルトを再び確定させる;不確かなトグルの後の名前付きターゲットはデフォルトを読み取らないため、contestedにならない。記録される値は変更されないため、ラップアラウンドの`private def x`は記録上公開のまま維持され（ウィットネスの`Probe#hidden`固定）、`Helpers2`リントspecのincluderはそのプライベートな`fmt2`を素の`private`の下で宣言し、これはmasterが記録する形式である。シングルトンコピーはモジュールのself-extendエッジを通じて`possible`となるため、ウィットネスはそれに対する固定を必要としない。

正誤表（2026-10-08）、C2が分割されC2-b1が着地（インスタンス型付けサイト;レーン2、PR #1629）:

- *C2-b1は`try_user_method_inference`の定義者読み取りのみを移行する。*新しいメモ`resolve_typing_def_with_owner`が`DefinerResolution`（`question: :definer`）を通じて答える; `UNKNOWN`と`ABSENT`はそこでは両方とも`[nil, nil]`と答える（型付けサイトではabsentルールは無意味である: 定義者なしおよび未確定チェーンは両方とも`Dynamic`へとフォールスルーする）。存在の読み取り（`instance_self_answers?`、`self_call_method_known?`、self純粋性スキャン）はunionメモ上に留まる。存在の読み取りがfalseになると`call.self-undefined-method`レコードが追加されるためである;レコーダーspecがこれを固定する。
- *固定（Pins）。* #1594のpendingの例はパスし、現在は肯定的な例である; #1572のものはC2-b1で`UNKNOWN`を読み取る（`Dynamic`、C2-b1は`Enumerable`から型付けしなかった）;条件付きincludeの形状は`[]`であり、設計上tp-lostである（条件が設定されていないRubyは例外を発生させ、もう一方の世界のStringは`M#foo`のものである）。
- *`bot`例外（メンテナーにより採用、2026-10-08）。* `Unknown`は`Dynamic`と型付けされるが、チェーンが保持するすべてのプロジェクト定義者が`bot`と型付けされる場合を除き、その呼び出しは`bot`と型付けされる: `bot`は値について何も報告せず、エクスポージャーはmasterのものである。正確には: `UNKNOWN`において、予算によって切り詰められていないチェーンであり、その名前の`def`を持つ少なくとも1つのプロジェクトエントリーが存在し（順序が未知であるため任意の位置で）、各々が呼び出しのレシーバーと引数によって`bot`と推論され、その名前の唯一のレコードが本体を持たないプロジェクトエントリー（その`def`を持たない`attr_*`または`define_method`）が存在せず、`possible`またはcontestedなファクトに依存する定義者が存在せず、その名前を宣言するRBS既知の外部が存在しないこと; `ABSENT`は`Dynamic`のままである。「チェーン」とはテーブルが保持するものである: `X`の本体の外側に書かれたレシーバー形式の`X.include(M)`はそこに乗っておらず（チェーンはそれに対して`"*"`をリストする）、自身のその名前の`def`の傍らにあるエントリーの`define_method`または`attr_reader`は見えない（`def`がテーブルのスロットを保持する）、これは`Known`パス上およびmaster上の両方と同様である; 2番目のものは意図的な偽陰性として固定されている。予算によって切り詰められたチェーンは辞退し、例外を発生させる定義者が切り詰めの前にある場合に固定された偽陽性となる。これはMastodonの`lib/mastodon/cli/media.rb:281`での`fail_with_message ... unless x`の背後にある絞り込みを復元する。この絞り込みは、定義者の前にincludeされたRBS未知のモジュール（`Base`の前の`include ActionView::Helpers::NumberHelper`）によって偽陽性に変わっていた。受け入れられた失敗: RBS未知のモジュールが実際にその名前を定義してリターンするため、ガードが誤って絞り込まれ、その後の文が到達不能として読み取られる。これは`ruby_order_resolution_spec.rb`で意図的な偽陰性として固定されている。この読み取りはすべてのエントリーのクラスエッジ、各々の否定クラスエッジ、およびプロジェクトエントリーごとにメソッドエッジ（`def`を欠く場合は`read_missing(:method, "Owner#name")`）を提出する。`candidates`がnilを返すと`settle`がスキップされ、`DefinerResolution`は外部以降には何も提出しないためである。
- *WD7（f）センサス*（`tool/typing_census.rb`、`try_user_method_inference`、`--workers 0`、ベースmaster `f65193940`、`bot`例外あり）: Rigor `lib`で型付けされた呼び出しは55,174から55,022（24ペア損失）; Mastodon `af3596316` `app lib config`（`data/oss-sweep/mastodon-rigor.yml`下）で44,398から30,841（1,710ペア損失）、プラグイン有効な`.rigor.dist.yml`下で92,128から73,103（1,712ペア損失）;プラグインなしのGitLab `289f6e1c` `app/models`および`app/controllers`で78,018から18,765（7,814ペア損失、10のコアモデルで831ペア: Project, MergeRequest, User, Ci::Build, Ci::Pipeline, Group, Note, Namespace, Member, Issue）、プラグインありで92,316から23,667（7,789ペア損失、それらのモデルで840ペア）。得られたペアはない。例外の前は、同じMastodon実行で1,814ペアが失われていた。この損失はmaster上で受け入れられている（Q9）。
- *コーパス差分*（`tool/engine_diag_diff.rb`、すべてのルール、同一ベース）: Rigor `lib`で1から1; sweep設定下のMastodonで19から19、プラグイン下で2,611から2,602（9行削除、0行追加）;プラグインなしのGitLabで57から53、プラグインありで2,631から2,625（4行および6行削除、0行追加）。削除されたすべての行は、Mastodonの`quote_request.rb:28:26`（nilを返す`FetchRemoteStatusService#call`、`tp-lost`）を除き`fp-silenced`である。`rigor sig-gen --print`はRigor `lib`上でバイト単位で同一; Mastodonは`RoutingHelper#frontend_asset_url`の`-> String`を落とし、GitLabはconcernモジュールの15個のシグネチャを落とす（13個削除、2個拡大）、その中にはmasterの不健全な`FastDestroyAll#fast_destroy_all: () -> bot`（その被呼び出し先は各includerがオーバーライドする抽象スタブである）が含まれる。追加または絞り込まれたシグネチャはない。

精度見積もり、v12から変更なしで再測定なし（着地したPRはそれを動かすプロデューサーを変更していない）: Mastodonの`app`内の940個のmixin呼び出しのうち約13個、`app/lib`内の85個中6個が無条件の本体の外側に位置する; Redmineは17個の`send(:include)`と6個のメソッド内mixin呼び出しを持つ。C1およびC2がMastodon上で要するコストは、masterからすでに答えている読み取りの21.3 %によって上限づけられ、関連性はPR Cが測定する量だけそれを低下させる。

## 他のADRとの関係

- **[ADR-24](../24-self-method-call-resolution/) ── 改訂（着地済み）**。その§「2026-09-28の改訂」がチェーン、`settle`、フォーク、未確定チェーン、単一のウォーカー、および依存関係エッジの拘束力のあるテキストである; slice 2の幅優先ウォークは置き換え注記を運ぶ（`:345–350`）。その#1570パラグラフ（`:634–644`）は本ADRが述べることを述べている: 新しいディスカバリデーターなしで、`SourceArity`の2つの決定ポイントにおいてPR C（C1b）によって修正される（チェーンメモの変更は関連性のものであり、WD2、#1570のものではない）。本ADRの読み取りはそのチェーン上で定義され、その上に確実性を追加する。
- **[ADR-116](../116-hot-file-restructuring/) WD5 ── 部分的に置き換え**。バイト同一性およびバリアントルール（`:160–184`）は振る舞いの変更のために廃止された;そのガードレールはレーン1に留まる。移植された4つのコレクターは存続する; `RULE_VARIANTS`エントリーはそのケースが属するレーンの下で削除される。#1531は置き換えによりクローズされる; READMEの行は受け入れ時に「WD5進行中」を落とす。
- **[ADR-53](../53-scope-discovery-index-separation/)** ── シャドウハーネスはWD4の構文メンバーおよびレーン1へと絞り込まれる;「汎用ビジターの書き直し: 延期」の行（`:233`）は置き換え済みとマークされる。
- **[ADR-85](../85-seed-bundles-and-lazy-def-node-handles/) WD2 ── 改訂（着地済み）**。バンドルはプレーンデータとして`unpositioned_mixins`および6つのWD1兄弟を運ぶ（#1584、#1593および#1600のスキーマバンプ）; `docs/internal-spec/inference-engine.md:75`が兄弟を文書化している。
- **[ADR-89](../89-semantic-propagation-gates/)** ── 宣言シグネチャはソース順でのmixinリストおよび未配置テーブルを運ぶため（SI:7365、#1584により着地済み）、includeの順序変更またはガードのみを行う編集がそれを動かす; ADR-89 WD1はそれ以外は変更されない。
- **[ADR-46](../46-incremental-dependency-graph/)** ── チェーンの依存関係契約および`Scope`リーダーを通じたWD2の記録、ならびにテストされた外部に対して関連性が提出する否定のクラスエッジによって保持される; #1590はコストレバーであり、契約の変更ではない。
- **[ADR-17](../17-monkey-patch-pre-evaluation/)** ── 畳み込みの引き算（SI:7941）は、WD5の関係がその周りに述べられているコンシューマーポリシーである。
- **[ADR-15](../15-ractor-concurrency/)** ── プレーンなフローズンデータ;チェーンメモはインデックスごとである（RC:285–299）。
- **[ADR-5](../5-robustness-principle/)** ── すべての移行された読み取りにおいて「未知は沈黙」。
- **[ADR-38](../38-additional-initializers/)** ── 型付き事前パスのレジストリ読み取りが、型付きメンバーがWD1の外にある理由である。
- **[ADR-2](../2-extension-api/) ── 変更なし**。プラグインは同じ形状で同じリーダーを維持し（`user_def_for`については`docs/internal-spec/inference-engine.md:655`、ペアを返すウォークについては`:663`）、修正された順序をバグ修正として受け取った; `Scope::ResolutionChain`および`DefinerResolution`は内部向けである。いずれかをプラグインに公開するには、独自のADR-2改訂が必要である。WD3の`ActiveSupport::Concern`名テストは、後続のADRまでエンジンが読み取る唯一のフレームワーク名である。
- **`rigor sig-gen`出力はゲートされた成果物である**（両方のレーンにおいて）。
- **後続のADR（番号未定）: includerごとのフックファクト**（両側において）。

## 却下 / 延期された代替案

| 候補 | ステータス | 理由 |
| --- | --- | --- |
| ファイルごとの宣言ファクトIR（ラウンド1） | 却下 | 型付き事前パスはファイルごとに純粋ではない（SI:1738–3020）; ivarパスは行に収まらない;デフォルトパスはスナップショットをロードしない。 |
| すべての不一致の判定者としてのRuby | 却下 | テキストごとに複数のRubyの答えがある（コンテキスト3）;意図的な過剰近似（SI:6063–6069）; Zeitwerkフィクスチャがraiseする; 5つのメンバーには実行時の対応物がない。RubyはWD5の*ウィットネス*である。 |
| テーブルごとの単一近似ポリシー;リーダーごとの方向;呼び出しサイトごとの方向 | 却下（ドラフト1–2） | 可視性、定数、および祖先は両方向に読み取られる;ウォークではどちらの方向も安全ではない;ラベルは自己申告であった。 |
| 幅優先ウォーク上の候補セット（ドラフト3） | 却下 | Rubyの順序ではない（#1567、#1568）。 |
| スキップされたincludeに対する単一の線形化（ドラフト5） | 却下 | サブクラスが線形化された後に再オープンされた本体はモジュールを異なって位置づける;着地したフォークルールはすべての2つ目の経路をカウントし、世界が証明可能に合意する場合にのみ維持される。 |
| 2つのスキップ世界のみ、または2つ以上の*関連する*スキップにおけるmasterの答え（ドラフト5–12） | #1578により置き換え | スキップの混在は第3の定義者を先頭に置く（WD2の2フォーク形状）。チェーンはすべてのフォークをカウントし、回答ごとに、1つの2世界形状以外のいずれでも維持されない。 |
| mixinメンバーごとの`position_unknown_*`兄弟（ドラフト6–12） | 取り下げ | `unpositioned_mixins`（#1584）が側ごとのそのデータであり、兄弟が欠いていた`"*"`番兵を伴う;記録された`possible` mixinエッジはその部分集合である。3つの兄弟の代わりに1つのメンバー。 |
| 位置不明エッジとしての「`send`経由」;マークされたエントリーを通じたすべての読み取りをunknownとする（ドラフト5–6） | 却下 | `send(:include, …)`、`C.include(M)`および`prepend_mod_with`はエッジを記録せず、マークと現在の`"*"`のみを記録する;マークを通じたすべての読み取りを辞退するとGitLabのペアの41–51 %が`Dynamic`に変わってしまう。マークは厳密にmasterの辞退を維持する。 |
| includerのシングルトンチェーンへと伝播されたフックの`:extend`マーク、およびブロックが何であれレキシカルクラスの下で記録されたブロックの`extend`（#1593の最初のドラフト） | 取り下げ | § 本ADRが立脚するチェーン、「#1593と#1594の教訓」: 印はリーダーをmasterの順序へと送り、`self`が再束縛されたりブロックが実行されない可能性があるとレキシカルクラスは間違ったものとなる。 |
| 1つのretro適格フォークを持つチェーン上の名前ごとの関連性（ドラフト13は2フォーク形状でこれを拒否した） | 延期 | 2フォーク形状は何も決定しない（いかなる印が読み取られる前にも`:master`）; 1フォークチェーン上ではフォークルールが世界自体を比較し、無関係な印がそこで解消されうるかどうかはここでは論じられない。目撃されたコストはWD2の識別的形状であり、Rubyが4つの世界すべてで`X#foo`と答えるにもかかわらず`Unknown`となる。 |
| その名前のプロジェクト定義者を持たない閉包上の印の解消（ドラフト13） | 却下 | 外部エントリーおよび動的に定義されたモジュール上で無意味であり、`private :to_s`および`method_missing`を見落とす（WD2）。ルールは現在、その名前に答えることができないことが証明可能な閉包を要求する。 |
| フラグの背後にあるツリー内`SourceArity`オラクル（ドラフト4–15） | #1599により置き換え | ルールの凍結コピーであっても変更が動かす稼働中のスコープ、チェーン、およびテーブルを依然として読み取るため、構造上変更と合意してしまう;差分は2つのアーカイブされたエンジンを比較する（WD2）。 |
| 4つの関連エッジおよびスキップの上限、世界列挙を伴う（ドラフト4–12） | 廃止 | 読み取りはもはやエッジの世界を列挙しない: 関連する未配置エッジは`Unknown`となり、`possible`定義者は線形の候補リストを形成する。上限を設定すべきものは何も残っていない。 |
| 既存のリーダーを幅優先ウォーク上に残し、呼び出しサイトを1つずつ移行する（ドラフト9） | 却下 | #1567のシングルトン側および#1571は、どの移行リストも名指さなかったリーダーを通じて発火した;すべてのリーダー内部でウォークを変更することで、すべての呼び出しサイトが一度に修正され、すべての形状が維持された（#1578）。 |
| 既存のリーダーがノード位置で返すtruthyなunknown番兵（ドラフト8） | 却下 | 9つのラッパーがリーダーの結果を他の名前の下で返し、しばしば`rescue StandardError`の下でそれから遠く離れてデリファレンスする;デリファレンス検出器は完全であり得ず、番兵はプラグインAPIを越えてしまう（`plugin/base.rb:178`; `inference-engine.md:655, 663`）。 |
| 「不在は`NoMethodError`を意味する」（ドラフト4） | 却下 | チェーンはプロジェクトクラスのみを見る; `Object#to_s`および`Enumerable#to_a`が答える。 |
| チェーンのためのディスカバリデーターの変更（テーブルの分離、エッジのファイルの記録） | 却下 | テーブルはすでにprependを分離し順序を維持している;ファズは同一モジュールのインターリーブの下でのみ発散したが、センサスはそれをどこにも見出さない;マルチファイルクラスはエッジのファイルなしでエッジレベルで辞退する（§ 本ADRが立脚するチェーン）。 |
| マルチファイルクラスのすべてのmixinエッジを未配置とする（ドラフト6） | 却下 | 単一の定義閉包上で辞退する: GitLabの107クラス、Namespaceは198個中89個の名前を失う。エッジレベルのルールは169ペア（0.04 %）のコストであり、関連性は名前ごとにそれを絞り込む。 |
| 確実限定世界とunion世界の合意; `certain_*`兄弟;本ADRでのフックインスタンス化;チェーンのための独立したADR;オーバーレイ; CIゲートとしてのファザー;段階的な移植の継続 | ドラフト3–5と同様に却下または延期 | 理由は不変: 補償定義者;テーブルコピー;畳み込みレベルのファクトは独自のプローブとウィットネスを必要とする; ADR-24が順序を所管する（ADR-49エコノミー、ADR-97バジェット）;バイト同一ではない; 2–7 %のロード率;コールド実行の0.2 %。 |

## 影響

肯定的一面:

- バリアントルールおよび振る舞い変更に対するバイト同一性は消滅した; 2つのコンテキスト計算器間の不一致は、Rubyウィットネスを持つフィクスチャであるか、さもなくば何もない。
- 1つのチェーンがすべてのエンジンリーダー内部での解決のための基準となり、着地した: 両側での#1567、#1568および#1571はすべての呼び出しサイトおよびすべてのプラグインについて修正され、どのコーパスでも発火は追加されなかった; #1570はC1bが両方のアリティ決定ポイントを移行する場所で修正される。許可リストに入れられた14個のunionおよびブリッジウォークを除き、どのコンシューマーも独自に祖先を走査することはなく、specがそれを維持する。
- どの読み取りも方向ラベルを運ばない;移行されたサイトは1つのルールによって答えるか沈黙し、コミット間アリティ差分によって床が設定される;他のすべてのサイトおよびすべてのプラグインは同じリーダーを通じて修正された順序を読み取る;メンバーはそのコピーパスがペア化されスロット読み取りが移行された場合にのみ`possible`ファクトを保持する。`module_function`は1つの実装を持つ; #1550、両方の`vis.rb`偽陽性、および祖先プローブは規定された関係の下で修正される。

否定的一面:

- **unknownの精度コスト**。移行されたサイトでは、`possible`限定の定義者、contestedな定義者、関連する未配置エッジ、または維持されないチェーンは`Dynamic`と答える;関係性リントは一部の世界にスーパーメソッドがない場合に沈黙する。Mastodon上では上限は関連性の前で祖先読み取りの21.3 %である（#1591）; GitLab上では、Project、Group、およびUserは後続のADRまで移行されたサイトで`Unknown`のままである。関連性はフォークで停止するため、世界が合意する1フォークチェーンも依然として辞退する。移行されたシングルトン側の読み取りは、フックがその回答の前に配置されうる場所で辞退する（WD3、正誤表2026-10-08;それが置き換えた閉包ルールは、インスタンスチェーンがconcernまたはフックを保持するすべてのクラスで辞退していた ── Railsアプリでは、`ApplicationRecord` concernの下にあるすべてのモデル）。**ブロック内のdef**は`possible`定義者となる: v12はMastodonで7,181個中74個のdef、GitLabで`ee/`を含め3,772個（約142個がメタnewブロックとして免除）、Rigorの`lib`で9,657個中162個（132個免除）をカウントした;残りは後続のADRがそれらを位置づけるまで移行されたサイトで`Dynamic`と型付けされる。
- **どちらかの側でのフックのエッジは、後続のADRまで既存のリーダーにおいて偽陽性のままである**（#1592のフック形状、#1594）;いかなるチェーンの印もそれを修正することはできず（§ 本ADRが立脚するチェーン）、WD3の辞退は移行されたサイトにのみ届く。
- **辞退のカバレッジコスト**。C1の`SourceArity`は未確定チェーン上で発火を停止する: Railsアプリでは祖先読み取りの5分の1。削除された各発火はPR内で判定される;そこで失われる真陽性は沈黙する偽陽性の代償であり、カウントが関連性を最初に着地させるべきかどうかを決定する。
- **記録コスト**。記録実行は、`settle`が提出する回答後のエッジに対して+5.1 %の割り当てを支払う（#1578、#1590以前）; C1は閉包プローブ、テストされた外部の否定のクラスエッジ、およびチェーンメモの印を追加し、WD7（d）は両方の実行についてそれを報告する。
- **ユーザーに見えるsig-genの変更**（PR B）、各々更新履歴エントリーを伴う。
- **既得権セット**: 371個のプロデューサーエントリー、チェーンの14個の許可リスト入りウォーカー、およびセンサスが報告するスロットリーダーは、バグが報告されるにつれてのみ収束する。
- メンバーの傍らにある6つの常に空の兄弟、半分のペアでraiseする`with`、および2つのスキーマバンプ（着地済み、#1600）は、C1がそれらを投入するまですべてのコピーパスで運ばれる。
- 速度の向上は主張されない。

## メンテナー向けの未決事項

受け入れ時に解決済み（2026-10-01）: 以下のすべてのデフォルトが採用された。

1. **`possible`のスコープ**。規定どおりとするか、本体直下の制御フローに制限するか？* デフォルト: 規定どおり。*
2. **possible限定の定義者を通じた型付け**は`Dynamic`と答える。*デフォルト: 受け入れ。*
3. **関連性の前または後のC1**。C1は`SourceArity`においてすべての未確定チェーン上で辞退し、同じPRで関連性を着地させてもよいし、関連性を最初に着地させて#1591の内訳を測定してもよい。*デフォルト: 単一のPRとし、削除された発火の判定カウントがマージするかどうかを決定する。*
4. **マルチファイルクラス**。読み取りは、フォークのないチェーン上で、クラスのエッジの閉包のうち2つ以上が名前を定義する場合にのみ辞退する。*デフォルト: 規定どおり。*
5. **#1572**: 型付けのためのチェーンの外部定義者読み取り。*デフォルト: C2の前の、チェーンの後続作業。*
6. **ブロック内defの免除**。Rigorがすでに認識しているメタnewブロックを免除する;他のすべては後続の作業を待つ。*デフォルト: 規定どおり。*
7. **更新履歴におけるsig-genの変更**。*デフォルト: はい、PR Bのための1つのエントリー。*
8. **既得権セットのペース**。*デフォルト: 報告されたバグごと;ゲートが増加を防ぐ。*
9. **後続のADRのタイミング**。*デフォルト: C1着地後; GitLab上のWD7（f）センサスが受け入れられない場合、またはコーパスから#1592もしくは#1594の形状が報告された場合はC2の前。* **採用（メンテナー、2026-10-08）**。C2-b1の型付け損失（WD7（f）、C2-b1正誤表）は後続のADRに先立ってmaster上で受け入れられた; [#1651](https://github.com/rigortype/rigor/issues/1651)がv0.5.0をゲートする: そのカットの前に損失が回復されるか、または明示的に受け入れられる。
10. **1フォークチェーン上の関連性**。ここでは延期;合意する世界のウィットネスは辞退として固定される。*デフォルト: PR Cの#1591内訳がそれが回復する割合を示すまで延期。*
11. **WD3のシングルトン側辞退シグナル**。`ActiveSupport::Concern`名テストはエンジン内のフレームワーク名である。*デフォルト: プラグインAPIをその本拠地として、後続のADRまで受け入れ。*
12. **センサスの`justified:`分類（C1d0;受け入れ後に提起、正誤表2026-10-01）**。WD1（ii）は、存在や同一性をテストするだけ、あるいはキャッシュのキーとするだけのテーブル全体の読み取り、または#1600のペアコピーの1つである読み取りを維持することを許可し、それ以外を`Scope`リーダーの背後へと移動させる;センサスspecのヘッダーは依然として「ここでのそのエントリーが空になったときのみ」と述べている。*デフォルト: 分類を採用しヘッダーを言い換える;メンテナーの確認を要する。* **採用（メンテナー、2026-10-08）**。

## 2026-12-02修正 — 候補セットは値であり、`:site`は問いであり、`Known`は証明ではない（#143）

根拠: #143の設計記録、`docs/notes/20261202-v050-design-definition.md`（2つの提案、相互批評、統合、レッドチームとその改訂;以下で引用する計測値とフィクスチャはそこにある）、および`docs/notes/20261202-v050-design-horizon.md`。ADR-49アーキタイプ: 討議的（deliberative）;賭け金: 高（定義を列挙または編集するあらゆるエディタ機能がこの判定を読む）。

**コンテキスト**。WD2は候補セットを定義し、その判定のみを返していた。`textDocument/definition`（#143）、およびそれに続くreferencesとrename（#2730）は、セットそのものを必要とする: すなわち、いずれか1つが応答するかどうかだけでなく、どのエントリーがその名前を記録しているかである。最初の統合に対するレッドチームはさらに、`resolve`が`Known`を返すセットであってもRubyが呼び出すメソッドを見逃しうることを示した: フックが呼び出すヘルパー、`included do`ブロック内の`def`、プロジェクトが再オープンするライブラリモジュール、およびライブラリがパッチを当てるコアモジュールはすべてテーブルの外に存在する。プロバイダの拘束文書は[`docs/internal-spec/language-server.md`](../../internal-spec/language-server/) §「Definition」である。

**2026-12-02にメンテナーにより批准**（#143に関するプログラム決定#8）:

> 1. definitionをイシューの常設シンボルインデックスとしてではなく、リクエストのフォールドとdefハンドルに対する射影として実装する。
> 2. 統合のリスト規則の下で、closedでない候補セットに対してもリストまたは単一の応答として回答する。セットが`closed`のときにのみ回答するやり方は取らない。closedのみにすると、mastodonのプロジェクト定義self呼び出しの79%、redmineの26%にしか回答できない。
> 3. 名前空間リストに上限を設けない。

**基準**。定義を*表示する*だけのリーダーは、テーブルまたは宣言ファイルが名指しできるすべての候補が応答に含まれ、かつ残余が名指しされているならば、knownでないセットに対しても回答してよい。*編集する*リーダーは`Known`以上のものを必要とし、`closed?`を読む。

### 決定事項

- **A1. 2つ目のエントリーがセットを返す**。`DefinerResolution.candidate_set`はヒット（チェーン上でその名前を記録するプロジェクトエントリー、チェーン順）、無名ミックスイン、オブジェクトextendモジュール、回答しうる外部エントリー、`known`、`tainted`、および`declined`を返す。これと`resolve`は1つの計算を実行する。実装された完全なメンバーリスト（`implicit_tail`、`incomplete`、および5つ目のテイントを追加し、未確定のフォークをオープンな順序として読む）は[`docs/internal-spec/inference-engine.md`](../../internal-spec/inference-engine/)の`candidate_set`項目にある。
- **A2. `:site`はどのエントリーが名前を*記録しているか*を問う**。`:definer`はその意味を保つ。シングルトン側では、`:site`の応答はメソッドテーブル内の`module_function`メソッドのフォールドコピーを飛び越えて問い、ちょうど`resolve`がdefテーブル内でそれらを飛び越えて問うのと同様にするため、extenderがオーナーとして名指しされることはない。
- **A3. マークが解消（discharge）されない箇所では、セットはチェーン上で名前を記録するすべてのエントリーである**。名前を削除もするチェーンエントリー（リテラルの`undef`、`remove_method`、`undef_method`; `[:removed, name]`エンベロープエントリー）は飛び越えて問われるため、次の定義者が加わる;拒否するとリストが保持する応答を失うことになる。マークがミックスインのセットが未知であると述べている箇所、またはチェーンエントリーがミックスインフック（`hook_def`または`hook_extend_open`エントリー、あるいは`ResolutionChain::Relevance::HOOKS`に挙げられたシングルトンメソッド）を定義している箇所では、チェーン外でその名前を記録するプロジェクトモジュールがセットの傍らに報告される。`ENVELOPE_OBJECT_EXTENDED_MARK`を運ぶモジュールも同様である。
- **A4. `Known`は、テーブルが1つの定義者を保持し、テーブルが記録する何もそれと矛盾しないことを述べる**。他の定義者が存在しないとは述べていない。編集を行うリーダーは`Known`を必要条件として扱い、十分条件としては決して扱わない。
- **A5. リスト表示を行うコンシューマーはknownでない読み取りに対しても回答してよい**が、それは自身の仕様が拘束するテーブルによる場合に限られ、最初の候補を取ることによっては決して行わない。
- **A6. `known`と`closed?`は2つの異なるファクトである**。`known`はこのADRの判定であり、`resolve`自身のコードによって計算され、何もそれを広げたり狭めたりしない。`closed?`は`known`であり、テイント（`:set_unknown_mark`、`:hook_on_chain`、`:removal`、`:object_extension`、`:dynamic_surface`）がなく、かつその名前のブロック定義や無帰属`def`がないことである。これは両方のレイヤーを保持する唯一の場所である`Reflection.method_definers`で計算され、編集機能が読むものである:

  | レイヤー | 読む対象 | 計算する内容 |
  | --- | --- | --- |
  | `Inference::DefinerResolution.candidate_set` | チェーン、そのマーク、エンベロープエントリー | ヒット、削除の飛び越し、無名ミックスイン、オブジェクト拡張、外部、`known`、`tainted`、`declined` |
  | `Reflection::DefinitionSites` | フォールドビューのバンドルと宣言ファイルのバイト列 | `def`サイト、ブロック定義、無帰属定義、concern形状テスト、ヘッダおよびメンバーサイト |
  | `Reflection.method_definers` | 両者 | `SymbolId`およびサイトとしての候補、`known?`、`closed?` |

  `inference/`は何もパースしない;ファイルのバイト列を必要とするすべてのファクトは`reflection/`にある。
- **A7. R3のボディテストはパース側で行う**。プロジェクトがモジュールを宣言していること（`Entry#declared_name`）は、そのボディが何も定義しないことを意味しない: `delegate`、計算された`define_method`、文字列の`module_eval`、および再オープンされたgemモジュールはすべてそれを通過する。プロジェクトが宣言する外部エントリーが回答するのは、宣言するすべてのボディの直接のステートメントが定数書き込み、ネストされた宣言、`extend ActiveSupport::Concern`、または`included` / `prepended` / `class_methods`ブロックのみであり、かついずれかのボディがその`extend`を保持する場合に限られる。エンベロープはこれを言えないため（`included do`内にネストされた呼び出しに対してもボディ呼び出しエントリーが登録される）、`DefinitionSites`がボディをパースする。このテストはフェイルクローズドである: 未知のステートメントは拒否する。4つのステートメント種別を認識し、エンジンが知っている以上のことは回答できない。
- **A8. 厳密な読み取りは自身がパースしたバイト列をハッシュ化する**。`def`サイトはそのハンドルのノードidで読み取られ、ノードの名前、ソースフィンガープリント、およびレキシカルネストがハンドルのものと等しくない限り破棄される;名前によるフォールバックはない。フォールドのものと比較されるダイジェストは手元にあるバイト列の`Digest::SHA256`であり、#3530のリクエストスコープがリクエストのためにパスごとにメモ化する`Cache::FileDigest.hexdigest`ではない。あるキーに対するファイルの`def`サイトは、そのハンドルのノードとそのオーナー、名前、サイドのすべての`def`行である;それらがファイル全体のサイトセットとなるのは、ハンドルがその名前の`def`を名指しし、かつスロットがpossibleでもcontestedでもない場合に限られ、そうでなければメンバーリーダーが残りを供給するか、応答が拒否する。
- **A9. 残余の限界**。セットは依然としてその外側にRubyのオーナーを置きながら回答しえ、`closed?`はテーブルが記録するものによって上限が定まる: ファクトを残さない形状はclosedかつ誤りであり、そのような形状の集合は開いている。[`docs/internal-spec/inference-engine.md`](../../internal-spec/inference-engine/)（`candidate_set`項目、「Residuals」）はこれまでに発見されたクラスをサンプルフィクスチャとともに記述しているが、完全なリストではない。この修正のスライスS0時点で、ウィットネスはセットが`closed?`かつ誤りである6クラス17フィクスチャ（したがって編集を行うリーダーも誤る）と、セットがtaintedでありリスト表示するリーダーのみが誤る33フィクスチャを保持している。最初のグループには`r3b`（ライブラリモジュールを再オープンするチェーン上のプロジェクトモジュール）と`mp`（シグネチャもプラグインもないコアモジュール上のライブラリメソッド）が含まれ、2番目のグループには`g1`（テーブルが名指しできない呼び出しを通じてミックスインされたプロジェクト外のモジュール）が含まれる。`spec/integration/definition_witness_spec.rb`の「holds exactly the reviewed residuals」のexampleがこれらのフィクスチャをピン留めするため、レビューされた変更によってのみグループへの出入りが行われるが、クラス自体を制限するものではない。redmine上では、`def`サイトを持つ391個のclosedなself呼び出しキーすべてがRubyの`source_location`と一致する;すべての残余は構築されたものであり、`g1`、`r3b`、および`mp`にはそれぞれ以下に未解決の計測がある。

**変更されないもの**。`settle`、関連性ルール、および既存のすべての問いに対する応答。

### 不変条件とそのゲート

| 不変条件 | ゲート |
| --- | --- |
| `known == (resolve(question: :site) in Known)` | すべてのウィットネスフィクスチャに対するスペック（S0） |
| 候補オーナーがRubyのオーナーを含むか、読み取りが辞退するか、フィクスチャが名前付き残余である | メカニズムごとの`spec/integration/definition_witness_spec.rb`、A9のレビュー済み`residual`リスト付き |
| `module_function`のextenderがオーナーとして名指しされない | ウィットネスフィクスチャ（S0） |
| 位置情報は一切永続化、キャッシュ、またはキー化されない | 内部スペックのMUST NOT、`definition_provider_spec.rb`でピン留め（S2） |
| すべての`null`が閉じたリストから理由を名指しする | `definition_provider_spec.rb`（S1） |

### スライス

各行は1つのPRであり、いずれも#3493のキャッシュに依存しない。

| # | スライス | 依存先 | v0.5.0対象 | 追跡先 |
| --- | --- | --- | --- | --- |
| S0 | `known`と`tainted`を伴う`candidate_set`;削除の飛び越し;マークまたはフック下の無名ミックスイン;オブジェクト拡張;フォールドコピーを飛び越えて問う`:site`; `Reflection.method_definers`、`SymbolId`; `inference-engine.md` | — | はい | #3560 |
| S1 | `Reflection::LocalBinding`;ローカル変数向けプロバイダ;ケイパビリティ;位置リクエストおよびリクエストスコープリスト;理由ログ | — | はい | #3561 |
| S2 | フォールドビュー; `DefinitionSites`（A8の厳密な読み取り、すべての`def`行、メンバーリーダー条件、ブロックおよび無帰属定義、A7のテスト、ヘッダサイト）; `closed?` | S0 | はい | #3562 |
| S3 | 構文レーン: 定数、`def`およびヘッダ名、ブロック外の`def`内のself呼び出し、self-extendするモジュールの両側、ナローイング述語; `tool/definition_census.rb` | S1、S2 | はい | #3563 |
| S4 | 型付きレーン: 明示的レシーバー、ブロック内のself呼び出し、ユニオン、`&.`、`Foo.new` | S3; #3530 | はい | #3564 |
| S5 | RBSサイト;名前を宣言する外部;順序のみのマーク下でヒットなし; `textDocument/declaration` | S3 | ストレッチ | issue起票予定 |
| S6 | メンバーサイト: `attr_*`、エイリアス、リテラル`define_method`、`Struct` / `Data`メンバー、Forwardable | S3 | ストレッチ | issue起票予定 |
| S7+ | クラスの`def`内の`super`; `_1`と`it`;名前付きターゲットを伴う`singleton_hook` | S4〜S6 | いいえ | issue起票予定 |

`docs/internal-spec/inference-engine.md`はS0で`candidate_set`と`:site`の契約を獲得し、S0はそれが記述する関数を追加する。

この設計が名指しするが修正しないエンジンイシュー。いずれもS0〜S4をブロックしない:

1. チェーンがconcern形状のプロジェクトモジュールを外部として保持するため、`resolve`がその背後で辞退する（mastodonのself呼び出し319件）。#3282。
2. フック外のローカルレシーバーに対する`include`または`prepend`が、`extend`とは異なりマークを残さない（F3残余）。#3581。
3. ミックスインウォークがリテラル配列定数のスプラット（`g1`）を読まない。#3582。
4. チェーンがセンサスによってモジュールに束縛された定数（`HELPER = Polite; include HELPER`）を辿らない。#3583。
5. 定数センサスがレシーバー形式の`X.const_set(:N, …)`または`remove_const`を記録せず、エンジンが古い書き込みから定数を型付けする。S6の値定数はこれを待つ。#2386。

### 未解決の計測

| # | 計測 | 決定事項 |
| --- | --- | --- |
| Q1 | 2つ目のRailsプロジェクト上の`g1`: 設計記録のプローブとRubyオラクル | set-unknownマークの背後にあるヒットを単一のままにするか（拒否するとmastodonで225件、redmineで16件の呼び出しを失う） |
| Q3′ | `singleton_hook`下のmastodon呼び出し27件とredmineキー1件のうち、いくつの`hook_extend`ターゲットがすべてチェーン上にあるか | S7がそれらに回答するかどうか |
| Q9′ | `Gemfile.lock`のgem内で検索された、プロジェクト宣言の各モジュール | #2730が「依存関係がチェーンエントリーを再オープンする」拒否（`r3b`）を必要とするか |
| Q10 | 5つの追加調査プロジェクト上の、フック外のローカルレシーバーに対するミックスイン | エンジンイシュー2 |
| Q11 | テイントごとのTracePoint実行下での明示的レシーバー | S4の行 |
| Q12 | 実際の`candidate_set`に対して再実行されたレッドチームのフィクスチャ | S0のゲート;それまでリスト規則はモデルである |
| Q13 | S6までpossibleスロットが拒否する26件の呼び出しのうち、ファイル内に非`def`定義者がいくつないか | S3が単なるpossibleスロットの`def`行を列挙するかどうか |

### 却下された案

| 候補 | 理由 |
| --- | --- |
| 位置をキーとする永続化シンボルインデックス（起票時の#143） | 決定1。位置は編集間で古くなる;フォールドはすでにそのバンドルとdefハンドルを返している。 |
| closedなセットに対してのみ回答する | 決定2: mastodonのプロジェクト定義self呼び出しの79%、redmineの26%にしか回答しない。 |
| 名前空間リストに上限を設ける | 決定3。上限付きリストは部分的な応答であり、仕様が禁じている。 |
| `closed`が「`resolve`が`Known`を返す」ことを意味する | レッドチームのclosedで誤った単一応答（`h1`、`h3`、`h5`、`h6`、`D8`、`ty2`）。 |
| ヘルパー経由でミックスインするフックに対する新しいプロジェクト全体のファクト | master上にすでにある`hook_def`エントリーが両方のフィクスチャをカバーしている;残余は3つのコーパスで0、0、約5回発生する（エンジンイシュー2）。 |
| あるキーの遅延`def`行をすべて列挙する | ハンドル行がエイリアスマッピング（`D2`）であるファイルが、死んだ`def`を単一として回答してしまう。 |
| 削除時に拒否する | リストは次の定義者の応答を保持する。 |
| プロバイダでスプラット定数、定数エイリアス、およびレシーバー形式`const_set`を処理する | プロバイダはエンジンに欠けているものを認識しない;それらはエンジンイシュー3〜5である。 |
| レシーバークラス自身の定義者に対するインスタンス側のマークを解消する | マークはprependをカバーし、フックのミックスイン呼び出しはフックのモジュールに記録される。 |

### 影響

- **肯定的**。プロバイダは何も永続化せず、探索ファクトも追加しない; A7を除くすべてのレッドチーム修正は既存のテーブルを読む。redmineのclosedでないキーでは、リスト規則は`def`サイトを持つすべてのキーでRubyと一致する（単一1,026件、Rubyのサイトを含むリスト51件、誤り0件）。
- **否定的**。修正によりredmineの47件とmastodonの16件の単一応答がリストになり、S6まで26件の呼び出しを拒否し、`closed`を37件から減らす。チェーン上のフックはセットを開くため、モジュール名が広く共有されるプロジェクトほどコストが増える; S3のセンサスがそれを報告する。concern形状テストはRails寄りである: ヒットの前にある定数だけの素のモジュールは拒否する。1つの無帰属な`def initialize`がすべての`initialize`の応答に加わる。マクロファミリー（クラスボディ内の`delegate`）はテーブルの外に留まり、これが`closed?`の意味しうる範囲の上限を定める。
- **#2730のreferences/rename ADR向け**。それは`Known`ではなく`Reflection.method_definers(...).closed?`を読み、それを自身の拒否条件の1つとして扱う。各closedセットの反例は、そこで名前付きの理由とmust-not-breakコーパス内のフィクスチャによって拒否される。依存関係スキャンなしの`r3b`およびプラグインなしの`mp`はテーブルから拒否できない;あのADRはそれらを事前に名指しする。オーナーはS0のコピー修正後の`method_definers`から来る。「ミックスインのセットが未知である」（ここ）と「includerセットが開いている」（あちら）は1つのファクトである: #2730が開いたincluderセットを計算するようになったら、無名およびオブジェクトextend候補がそれらを読み、それまではスペックが両方のリーダーが`h5`、`h6`、`h7`、`h7b`、および`ty2`について一致することをピン留めする。
