---
title: "ADR-47 — ナローイング駆動の節到達可能性（`flow.unreachable-clause`）"
description: "rigortype/rigor docs/adr/47-narrowing-driven-clause-reachability.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/adr/47-narrowing-driven-clause-reachability.md"
sourcePath: "docs/adr/47-narrowing-driven-clause-reachability.md"
sourceSha: "5633f2a5dbf366803a72ddf803d31d83e0ca90c41d9f6a0eb3b356d553aebd02"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-26T11:26:09+09:00"
translationStatus: "translated"
sidebar:
  order: 4047
---

ステータス: **Accepted、2026-06-05**。

## 動機

Elixir v1.20の型システム（[`docs/notes/20260604-elixir-v1.20-type-system-rigor-review.md`](../../notes/20260604-elixir-v1.20-type-system-rigor-review/)を参照）は、`case`節をまたいで対象（subject）の型を絞り込み、**決してマッチしない節をデッドコードとして報告する** —— これは高シグナル・低偽陽性の診断クラスだ。型が到達不能だと証明する節は、ほぼ常に本物のロジックエラー（古い`when`、順序を誤った節、分岐の下から型が移動してしまったケース）だからだ。

Rigorはこの作業の難しい半分を既に行っている。欠けているのはその上に乗る診断であり、それも`case`に対してだけだ —— `if`/`unless`は既にカバーされている。

## 現状

到達可能性ルールは2つあり、いずれも`IfNode` / `UnlessNode`に限定されている:

1. **`flow.unreachable-branch`**（v0.1.2）—— 述語が**構文上のリテラル**（`if false`、`expr if true`、…）のときだけ発火する。デッドな分岐を指す。[`check_rules.rb:1013`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/check_rules.rb)で挙げられている推論された定数による偽陽性を避けるため、意図的にリテラルのみとしている。
2. **`flow.always-truthy-condition`** —— 推論された定数版。非リテラルの述語が`Type::Constant`に畳み込まれるときに発火し、保守的なエンベロープを持つ: **ループ / ブロック内**の述語をスキップ（ミューテーション追跡が不完全なため）し、**防御的な述語呼び出し**（`nil?` / `empty?` / `zero?` / `respond_to?` / …）をスキップする —— ここでは戻り値に厳格なRBSが実際の実行時チェックと日常的に食い違う（`Module#name -> String`対 無名クラスの`nil`）。[`always_truthy_condition_collector.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/check_rules/always_truthy_condition_collector.rb)を参照。

フローエンジンは**既に`case`を絞り込んでいる**。`eval_case_when_branches`（[`statement_evaluator.rb:527`](https://github.com/rigortype/rigor/blob/master/lib/rigor/inference/statement_evaluator.rb)）は`falsey_scope`アキュムレータを`when`分岐にまたいで通し、`Narrowing.case_when_scopes`（[`narrowing.rb:338`](https://github.com/rigortype/rigor/blob/master/lib/rigor/inference/narrowing.rb)）は各分岐について、`body_scope`（節の真エッジによって絞り込まれた対象）と`falsey_scope`（先行するすべての節の否定の連言によって絞り込まれた対象）を返す。つまり各`when`において、*それより前の節がどれもマッチしなかったと仮定したときの*対象の型を既に計算している —— これはまさに到達可能性診断が必要とする事実だ。

2つのギャップ:

- **`case`節は到達可能性診断を一切生成しない**。ナローイングは分岐ボディの型付けにのみ消費される。
- **`in`（パターンマッチ）分岐は網羅性を追跡しない**。`branch_body_and_falsey_scopes`（[`statement_evaluator.rb:542`](https://github.com/rigortype/rigor/blob/master/lib/rigor/inference/statement_evaluator.rb)）は`InNode`に対して`falsey_scope`を変更しないままにする（「保守的: まだ網羅性追跡なし」）。

## 互いに素であることのシグナル

`when C`節は、その節に入る`falsey_scope`のもとでの対象の型が`C`のマッチ型と**互いに素（disjoint、交わりが空）**であるとき到達不能だ。これはまさにElixirの`dynamic()`の*compatibility*テスト（「受理型と供給型が互いに素なときだけ違反」）であり、Rigorはそれを表現するキャリア（carrier）代数を既に持っている。

基盤（substrate）はこのシグナルを無償で与える: 入口の`falsey_scope`を節`C`の真エッジで絞り込むと、`C`がマッチしえないとき正確に、対象のローカルが**`bot`**（空の交差）になる`body_scope`が得られる。新しいdisjointness述語は不要だ —— 計算された`body_scope`内の`bot`な対象ローカルが到達不能性の証明*そのもの*だ。2つの形が導かれる:

1. **節ごとのdisjointness** —— 対象型 ∧ 節型 = `bot`（例: 対象が`Integer`に絞られた後の、後続の`when String`）。
2. **先行網羅（prior-exhaustion）** —— 節に入る`falsey_scope`が既に`bot`な対象を持つ（先行するすべての節の和が対象型をカバーした）ため、この節とそれ以降のすべてがデッドになる。

## 設計

### 新ルール: `flow.unreachable-clause`

- **発火対象:** `CaseNode` / `CaseMatchNode`内の`WhenNode`（および、ゲート付きで`InNode`）であって、計算された`body_scope`が対象ローカルを`bot`に絞り込むもの、または入口の`falsey_scope`が既に`bot`な対象を持つもの。
- **指す位置**: デッドな節の`statements`（決して実行されないボディ）—— `flow.unreachable-branch`の「デッドコードに波線」という配置をミラーする。空のボディを持つ節（有用な位置がない）はリテラルルールと同様にスキップする。
- **重大度:** `warning`、2つの`flow.*`兄弟に合わせる。`flow.unreachable-branch`と並べて[`severity_profile.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/severity_profile.rb)の3つの層（`info` / `warning` / `error`）すべてに配線する。
- **抑制**: デッド節の行に`# rigor:disable unreachable-clause`、[`rule_catalog.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/rule_catalog.rb)に登録する。

### 仕組み

ナローイングは`eval_case_when_branches`で既に計算されている;ルールは分岐ごとの`(body_scope, falsey_scope)`の組を診断パスに表出させる必要がある。`check_rules`でナローイングを再計算するよりも、**評価時に収集する**（`AlwaysTruthyConditionCollector`に類似した、対象 + 絞り込み済みスコープを与えられるコレクター）ことを優先する —— こうすればルールとボディ型付けが同一のナローイングを読み、乖離しえない。

### 偽陽性エンベロープ（継承、交渉の余地なし）

`flow.always-truthy-condition`のエンベロープをそのまま再利用する —— このルールは同じリスククラスだ:

- **対象は絞り込まれなければならない**。`case_when_scopes`は、対象が既知の型を持つ`LocalVariableReadNode`でない限り、既に入口スコープにバイルアウトする（[`narrowing.rb:364`](https://github.com/rigortype/rigor/blob/master/lib/rigor/inference/narrowing.rb)）。ナローイングなし ⇒ 発火なし。これだけで大半の危険な形が除外される。
- **ループ / ブロック内をスキップ** —— 同じミューテーション追跡のギャップ。
- **防御的な形の対象 / 節をスキップ** —— エンジンがnilになりえないと信じているRBS厳格な戻り値に対して防御する`when nil`を咎めない。
- **具体的な絞り込み済みキャリアを要求する** —— `Nominal` / `Constant` / `Tuple` / 互いに素なユニオン（union、合併型とも）で発火する;`Dynamic[T]`や未解決のシェイプ（shape）では決して発火しない。`Dynamic`に対するdisjointnessは決して証明できないため、そこでは決して発火しない —— 漸進的保証が保たれる。

> **[ADR-117](../117-standard-streams-typed-by-idiom/)（決定ポイント3）により部分的に置き換え**。`Nominal`の対象はそれ単独ではもはや十分ではない。`when C` / 裸の`in C`節に入る対象が`C`と互いに素な`Nominal`を保持しているとき、このルールは発火しない。その`Nominal`はプログラムが遵守していない慣用的な期待（`$stdout`が`IO`と型付けされている、テストが`StringIO`を渡している）である可能性があり、それに対するクラスガードはデッドコードではなく証拠である（#1429、PR #1453、`Narrowing.disjoint_nominal_guard?`）。慣用的な代役が到達する`IO` / `File`対象をカバーする節の後の末尾`else`も同様に静かである（#2071）。規範的ルールは[control-flow-analysis.md](../../type-specification/control-flow-analysis/) § クラスガードの箇条書きにある。互いに素なメンバーが、ファイルが文字通り示すものを記録するキャリア（`Constant`、`Tuple`、`HashShape`、`Singleton`）または値に固定された`nil` / `true` / `false`クラスのみである対象は、引き続き上記のとおり発火する。

## 作業決定スライス

- **WD1 —— `when`のdisjointness（節ごと）**。狭く価値の高い中核: `body_scope`の対象が`bot`になる`when C`。リテラルクラスの`when`を最初に（`when String` / `when MyClass`）、`case_when_scopes`が既に認識する形。
- **WD2 —— 先行網羅のメッセージ精度向上 + デッドな`else`（landed、v0.1.17）**。デッドな`when`は`:prior_exhaustion`（「より前の`when`で既にカバー済み」）対`:disjoint`（WD1の表現）と読めるようになった。節に入る時点のスコープで区別する: `eval_case_when_branches`は節の最初の条件ノードにその入口`falsey_scope`を記録し（`record_clause_entry_scope`、`on_enter`のみで部分式が新たに型付けされることはない;`propagate`が保持）、コレクターはそのエントリーが既に対象を`bot`に絞り込んでいたかどうかで分類する。末尾の`else`で、最終的な`falsey_scope`（`else`ノードに既に記録済み）が対象を`bot`に絞り込む場合もフラグされる —— ただし防御的な`else`ボディ（むき出しの`raise` / `fail` / `throw` / `abort` / `exit`）は除く。これは意図的なガードであり、削除可能なデッドコードではない（偽陽性規律のカーブアウト）。新しいナローイングなし;エンジン自身のスコープを読む。
- **WD3a —— `in`裸クラスパターン（landed、v0.1.17）**。`in C` / `in C => x`は`C === subject`（純粋な`is_a?`、分解なし）でマッチするため、`when C`と全く同様に健全に絞り込まれる。`branch_body_and_falsey_scopes`は裸クラスの`in`を`Narrowing.case_when_scopes`にルーティングする（`Narrowing::InPatterns.bare_class_node`が`ConstantReadNode` / `ConstantPathNode`と、それをラップする`CapturePatternNode`を認識）;コレクターは同じ`body_scope == bot`シグナルで`CaseMatchNode` + `InNode`を処理する。これはその場限りの網羅性ではない —— 真偽両方のナローイングが健全な、唯一のパターン形状に限定して、既存の健全な`when`クラスナローイングを再利用する。
- **WD3b —— 分解 / 値 / 変数キャッチオールパターン（先送り）**。配列 / ハッシュ / findパターン、値パターン、`in x`キャッチオールは実際の`InNode`パターン網羅性が必要だ —— より大きく独立した精度プロジェクトだ（先送りされたADR-36の`is_a?`網羅性が隣接する）。網羅性をその場限りで推論して出荷**しない**こと;現在これらは保守的なfalsey変更なし形状を維持しているため、より前の裸クラス節が既に対象を網羅した場合にのみ発火する。

> **注記、2026-12-26**（[#4383](https://github.com/rigortype/rigor/pull/4383)）。リテラルのみからなる値パターン（`in :add`、`in 1 | 2`）は現在、両方のエッジを絞り込む;規範的ルールは[control-flow-analysis.md](../../type-specification/control-flow-analysis/) §「Literal value patterns」である。そのナローイングのみによってデッドとなる節または`else`は報告されない。分解パターンおよびキャッチオールパターンに関する上記の決定は変わらない。
- **WD4 —— コーパスFPゲート（run、v0.1.17;balancedは`:info`のまま）**。16のOSSコーパスをスイープ（Mastodon + Redmineの`app lib`;parser、rubocop-ast、kramdown、mail、liquid、haml、hamlit、herb、slim、oj、ox、protobuf、textbringer、rglの`lib`）を`--no-cache`で —— [`docs/notes/20260605-adr47-unreachable-clause-corpus-sweep.md`](../../notes/20260605-adr47-unreachable-clause-corpus-sweep/)。**どこもゼロ発火**（GitLab FOSSは`lib`全体スコープで遅すぎるため中断、カウントなし）。ゼロヒット ⇒ 偽陽性ゼロだが、*空虚な*パスは不在証拠であり安全性の証拠ではない: トリアージする実際の発火がない状態では、デフォルトをより大きくすることが正当化されるシグナルがないため、balancedは**`:info`のまま**（strictは`:warning`を維持）。昇格は検査すべき実際のコーパス発火を待つ。保守的エンベロープがその仕事をしている —— キャッチ可能な形（具体的型を持つローカルがdisjointな / 既にカバー済みのクラスにマッチされる）はプログラマーが滅多に書かない。明らかに冗長だからだ。
- **WD5 —— バージョンガードのブランチ到達可能性（landed）**。上記のルールは*「どの節が決してマッチしないか？」*を問う。WD5は`if`/`unless`について鏡像の問いをする: *「このRuby上でどのブランチが決して実行されないか？」* —— そしてそれをナローイングからではなくリテラルから答える。

  きっかけは#614コーパスブランチによって表面化した`mail/lib/mail/yaml.rb:26`だった。`::YAML`がレキシカルな`Mail::YAML`シャドウではなくPsychに解決されるようになると、以下で`call.wrong-arity`が発火した:

  ```ruby
  if Gem::Version.new(Psych::VERSION) >= Gem::Version.new("3.1.0.pre1")
    ::YAML.safe_load(yaml, permitted_classes: permitted_classes)
  else
    ::YAML.safe_load(yaml, permitted_classes)   # Psych < 3.1の位置引数形式
  end
  ```

  この報告はRuby 4のPsychシグネチャに対しては*正直*（honest）だが、それを実行している人間にとっては*誤り*（wrong）である: その行は彼らのRuby上では決して実行されないからだ。これは最も重大な偽陽性 —— 動いているコードに対する診断 —— であり、「プログラムが動くこと」は最悪ケースの静的解釈に優越する（[ADR-5](../5-robustness-principle/)）。複数バージョン対応のgemはこの形状をいたるところに抱えている: `mail`、`concurrent-ruby`（`RUBY_VERSION >= '3.2'`、`RUBY_ENGINE == 'jruby'`）、`net-ssh`（`RUBY_VERSION < "2.1"`ブランチからなる`pageant.rb`全体）。

  **メカニズム**。`Inference::VersionGuard.verdict`は述語ASTの純粋関数であり —— スコープも環境も持たない —— したがってそれを必要とする2つの読み手がドリフトすることはない: `StatementEvaluator#live_branch_for_if` / `#live_branch_for_unless`はキャリア確実性の判定の*前に*これを参照し、`Constant[false]`に対して行うのとまったく同様にデッドなブランチを省略する（そのブランチは評価されないため、その書き込みが`if`を越えて結合することはない）。そして`CheckRules::DeadVersionGuardArms`は診断時に同じ純粋関数を再度参照して、そのブランチの内部に落ちた診断をドロップする。後半部分は重要である（load-bearing）: ルールの巡回は評価器が型付けしたかどうかにかかわらずすべてのノードを訪問するため、自身で型付け可能なレシーバー（定数やリテラル）を持つ呼び出しは、この処理がなければ報告されてしまう。このフィルタのコストは、ファイルが何らかの診断を生成した場合にのみ支払われる。

  **偽陽性エンベロープ**。畳み込まれるセットは閉じられており小さい（[control-flow-analysis.md § バージョンガードの条件畳み込み](../../type-specification/control-flow-analysis/#バージョンガードの条件畳み込み)で規範的）: 比較は実際に書かれた表記のセマンティクスに従う（むき出しの`RUBY_VERSION`比較にはString —— `RUBY_VERSION >= "3.10"`は3.9上では実際にfalseであり、それを再現することが要点である;ラップされた形式には`Gem::Version`）。混在した表記や`<=>`は決して畳み込まれず、読み取れないオペランドは両方のブランチを生存させたままにする。`RUBY_PLATFORM`は完全に除外される —— それに対するすべての比較はプラットフォームに依存し、チェックを行うマシンが実行マシンであるとは限らないためだ。`X::VERSION`は実行中のRubyのデフォルトgemに対してのみ読み取られる。そこでは「アナライザーのRubyがターゲットのRubyである」という前提（`PredefinedConstantRefinements`やバンドルされたコアRBSが既に依拠しているのと同じ前提）がそれをカバーする。`Gemfile.lock`で解決されたgemは対象外である。アナライザーのコピーとプロジェクトのコピーが異なる可能性があるためだ。

  **`flow.always-truthy-condition`は意図的にガード上で沈黙を保つ**。バージョンガードは意図的なものであり、冗長な条件ではない。そこで発火させることは、この修正が取り除くのと同クラスの偽陽性になってしまう。これは特例による除外ではなく構造によって沈黙を保つ: ガード自体の式型は依然として`bool`であるため、ルールが畳み込まれた定数を見ることはない。

  **スコープ外、記録用:** `defined?(Ractor)` / `respond_to?`の機能プローブ（「このビルドに機能があるか」であって「どのバージョンか」ではない異なる問い）、`!` / `&&` / `||`の合成、`case`の対象、およびアナライザー自身のRubyと一致しない`target_ruby`の尊重（この設定は現在Prismの*パース*バージョンであり、推論レイヤーには伝播されていない）。[2026-10-10の修正](#2026-10-10の修正--明示的なtarget_rubyは指定されたランタイムである)は、明示的な`target_ruby`を非推奨化ルールにのみ伝播し、それ以外には伝播しない;[2026-12-27の修正](#2026-12-27の修正--実行中のrubyが40および41ホスト間で基準のままとなる)は、4.0および4.1ホスト間で実行中のRubyを再確認している。

## 2026-10-10の修正 ── 明示的な`target_ruby`は指定されたランタイムである

アーキタイプ: 熟議型（deliberative）。ステークス: 中。可逆的であり、`target_ruby`を自身で設定したプロジェクトにのみ届くが、あるRubyで正しいコードが別のRubyで発見事項としてカウントされる時期を決定する。

**コンテキスト**。Ruby 4.1は4.0で正しかった呼び出しを非推奨化する: `ruby2_keywords`ファミリー（Feature #22205）および2つの`alias`ルックアップ（Bug #22273、Bug #22276）。それらを報告するにはプロジェクトが動作するRubyが必要だが、WD5はRigorがそれを持たないと述べている: `target_ruby`はPrismのパースバージョンであり、そのデフォルト`"4.0"`はユーザーの言明ではない（[#1692](https://github.com/rigortype/rigor/issues/1692)）。

**決定**。`target_ruby`は2つの意味を持ち、その基準は誰がその値を書いたかである。

- **パースバージョン** ── デフォルトを含むすべての値。変更なし。
- **指定されたランタイム** ── ユーザーが`.rigor.yml`またはインクルードされたファイルで設定した`"latest"`以外の値（`Configuration#stated_runtime_ruby`）。これはプロジェクトが動作する最低のRubyである。Rubyの非推奨化ルールのみがこれを読み取り、指定された4.1以降のもとでの`call.deprecated-ruby2-keywords`から始まる。

`VersionGuard`、ナローイング、および`DeadVersionGuardArms`はアナライザー自身の`RUBY_VERSION`を保持するため、WD5の前提はこれらのルールを除くすべてのルールで成立する。非推奨化ルールは、呼び出しを囲むバージョンガードを代わりに指定されたランタイムに対して読み取り（`VersionGuard.verdict(stated_ruby:)`）、アナライザーのRubyによるデッドアームフィルタをスキップし、決定できない`RUBY_VERSION`ガードのもとでは沈黙を保つ。規範的なルールは[control-flow-analysis.md § 指定されたランタイムに対して読み取られるガード](../../type-specification/control-flow-analysis/#指定されたランタイムに対して読み取られるガード)にある。

`"latest"`はいかなるランタイムも指定しない。これは同梱のPrismがパースする最新の構文を指名するため、Rigorのアップグレードによって変更されていない設定に対して新しい非推奨化がオンになってしまい、それを書いた誰もどのRubyがコードを実行するかを述べていない。

**却下 / 先送り**。

- *ターゲットに関係なく報告する* ── 却下: 正しい4.0コードに対する診断となる。
- *デフォルトを言明として扱う* ── 却下: デフォルトが`"4.1"`に移行した日に、それを選択したことのないプロジェクトで4.1の非推奨化を報告し始めてしまう。
- *すべてのルールに対して指定されたランタイムを`VersionGuard`に伝播する* ── 却下: Rigorが読み取るcoreおよびstdlibのRBSは依然としてアナライザーのRubyに属するため、別のRubyに対してガードを畳み込むと、あるRubyのアームと別のRubyのシグネチャをペアにしてしまう。
- *`required_ruby_version`、`.ruby-version`、またはGemfileの`ruby`行を読み取る* ── 別のissueに先送り: ランタイムを指定する者を拡大することになり、この修正はそれに依存しない。

**結果**。`Configuration`は`target_ruby`が書かれたかどうかを記録し（`#target_ruby_explicit?`）、`#to_h`はそれを運ぶため、キャッシュは指定された`"4.0"`とデフォルトを区別する。したがって`rigor init`はそのキーをコメントアウトして書き出す: デフォルトを書き出すスターターはそれを誰も行っていない言明に変えてしまい、デフォルトが`"4.1"`に達した日にすべての新しいプロジェクトが非推奨化を報告してしまう。`spec/rigor/analysis/check_rules/deprecated_ruby2_keywords_spec.rb`が保持するゲート: キーなし、`"4.0"`、`"latest"`、および書かれていない`"4.1"`では沈黙;書かれた`"4.1"`では報告する。2つの`alias`ルールは[#1776](https://github.com/rigortype/rigor/issues/1776)である: #1692が求めたプローブにより、Rigorがまだ「`Object`フォールバックを通じてのみ見つかった」または「prependされたモジュールで定義された」を確実に区別できないことが判明した。

## 2026-12-27の修正 ── 実行中のRubyが4.0および4.1ホスト間で基準のままとなる

アーキタイプ: 熟議型（deliberative）。ステークス: 中。可逆的であり、新しいエンジンルールは導入しないが、サポート対象の2つのホストRubyが同じ`target_ruby`上で異なる診断を報告してよいかどうかを決定する。

**コンテキスト**。4.0と並んでRuby 4.1をホストインタプリタとして受け入れたこと（[#4349](https://github.com/rigortype/rigor/pull/4349)）により、`.rigor.yml`が`target_ruby: "4.0"`を設定している場合であっても、サポート対象の2つのホストが両者の間で分岐する`RUBY_VERSION`ガードについて食い違うことになる: `x = RUBY_VERSION < "4.1" ? "s" : nil; x.upcase`は4.0ホストでは沈黙し、4.1ホストでは`nil`に対する`call.undefined-method`を報告する（[#4372](https://github.com/rigortype/rigor/issues/4372)）。

**決定**。`target_ruby`にかかわらず、Ruby 4.0および4.1ホスト間で`Inference::VersionGuard`、ナローイング、および`DeadVersionGuardArms`の基準として実行中のRubyを維持する。4.0と4.1のホストで`RUBY_VERSION`ガードについて結果が異なり得ることを文書化し、同一の診断が必要な場合は一致するRuby上でRigorを実行してCIでRigorのRubyをピン留めするよう助言し、`#4372`の例を`spec/rigor/analysis/check_rules/dead_version_guard_arms_spec.rb`にピン留めする。実行中のRubyをキーとする実行キャッシュおよびインクリメンタルスナップショットは[#4349](https://github.com/rigortype/rigor/pull/4349)で出荷された。

**却下**。

- *明示的な`target_ruby`で`RUBY_VERSION`を畳み込む（省略時または`"latest"`時は実行中のRubyにフォールバックする）* ── 却下: coreおよびstdlibのRBSは依然としてホストRubyに属するため（`core_root:`がcoreを置き換えない限り）、古い`target_ruby`向けに畳み込むと古いRubyのアームと4.xのシグネチャがペアになり（例えば`target_ruby: "3.4"`では`if RUBY_VERSION >= "4.0"; ractor.value; else; ractor.take; end`の`else`アームが生きていることになり、4.xのRBSに対して`Ractor#take`の`call.undefined-method`を報告する）、またマイナーな`target_ruby: "4.1"`が`"4.1.0"`へパディングされるとパッチレベルのガードを誤って畳み込む（`RUBY_VERSION >= "4.1.2"`が4.1.2ホスト上でも偽に畳み込まれる）。また、`target_ruby`が省略された場合（`rigor init`のデフォルト）や`"latest"`の場合のホスト間の食い違いも解消しない。
- *明示的な`target_ruby`を下限区間`[target_ruby, ∞)`として読み取り、分岐するガードを未決定のままにする* ── 却下: 分岐するガード（`RUBY_VERSION >= "4.0"`に対する`target_ruby: "3.4"`や、`RUBY_VERSION >= "4.2"`に対する`target_ruby: "4.0"`など）で両方のアームを生かしたままにすると、WD5（[#627](https://github.com/rigortype/rigor/issues/627)）が防ぐために構築されたシグネチャとアームの不一致による偽陽性を再導入し、同様に`target_ruby`が省略された場合や`"latest"`の場合のホスト間の食い違いも残る。

## 却下 / 先送りした代替案

- **`check_rules`でナローイングを再計算する**（エンジンのスコープを再利用しない）—— 却下: 2つのナローイング経路がドリフトし、ここでの乖離は偽陽性、すなわち大罪だ（[`feedback_false_positive_discipline`]）。評価時に収集すること。
- **`Dynamic[T]`な対象で発火する** —— 却下: 漸進的（gradual）な`Dynamic`のもとではdisjointnessは決して証明できないため、そこでの発火は不健全で*かつ*偽陽性だ。これはElixirの*compatibility*ルールも引く境界だ。
- **`in`の完全なパターンマッチ網羅性** —— 独自の作業に先送り（WD3 + ADR-36の隣接）。ここではスコープ外。
- **Elixir流のstrong arrowsによる健全性** —— 追求しない。Rigorはロバストネス原則（[ADR-5](../5-robustness-principle/)）のもとで意図的に不健全だ;このルールは*証明可能な*`bot`のケースだけを報告し、そのエンベロープ内に留まる。対比のために記録する、採用はしない。

## 根拠

- [`docs/notes/20260604-elixir-v1.20-type-system-rigor-review.md`](../../notes/20260604-elixir-v1.20-type-system-rigor-review/) —— 出典の比較（§4-2）。
- [`docs/type-specification/control-flow-analysis.md`](../../type-specification/control-flow-analysis/) —— このルールが読むナローイング / ファクト安定性の契約（contract）。
- [`docs/type-specification/diagnostic-policy.md`](../../type-specification/diagnostic-policy/) —— `flow.*`の分類体系 + 重大度解決。
- [ADR-36](../36-mangrove-enum-nested-class-emission/) —— WD3が依存する、先送りされた`is_a?`網羅性の作業。
