---
title: "TypeGuessrのメソッド集合推論と、ユーザーメソッドへのmust-raise呼び出しに対するシャドウプローブ"
description: "rigortype/rigor docs/notes/20261217-type-guessr-and-must-reach-param-calls.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261217-type-guessr-and-must-reach-param-calls.md"
sourcePath: "docs/notes/20261217-type-guessr-and-must-reach-param-calls.md"
sourceSha: "ebf90f9e0b1bcf21bd618aeaa4d208894962393a5a860d1a4d0cd657147c93ea"
sourceCommit: "0744d47e7e68ce87462faa1d56957d126ceb3c19"
sourceDate: "2026-12-17T03:18:59+09:00"
translationStatus: "translated"
sidebar:
  order: 20267217
---

**Status:**設計スパイク、計測済み。非規範的;本ノートが材料を提供する決定は[ADR-67](../../adr/67-parameter-type-inference/)が担う。
**Date:** 2026-12-17、Rigor `master`（`0204ccca2`）。

## 問い

```ruby
def up(x)   # x: Dynamic[top]
  x.upcase  #=> Dynamic[top]
end
up("a")     #=> "A"
up(1)       #=> Dynamic[top], 診断なし
```

[TypeGuessr](https://github.com/riseshia/type-guessr)（[RubyKaigi 2026トーク](https://speakerdeck.com/riseshia/good-enough-types-heuristic-type-inference-for-ruby)）は、パラメータ（parameter）に対して呼ばれたメソッドを収集し、それらすべてを定義するクラスを列挙し（`upcase` → `String`、`Symbol`）、その候補集合からパラメータを型付けする。Rigorでも同じことができるか？

## TypeGuessrが答えを得る仕組み

- メソッドインデックスは実行時に構築される。サブプロセスがプロジェクトを起動し、`eager_load!`と`define_attribute_methods`を呼び、`ObjectSpace`を走査する（`lib/type_guessr/runtime/server.rb`）。したがってActiveRecordのアクセサやその他すべての動的に定義されるメソッドがインデックスに入る。
- `Object`のインスタンスメソッドはメソッド集合から除外される;それらのみから成る集合は`untyped`になる。
- 出力は主にLSPのホバーである。候補が0件の集合は`NoMethodError`の可能性として報告されるが、そのためには独自の`open_receiver?`許可リストが必要になる。作者は大規模Railsアプリで変数の10〜20%が候補1件のみになると報告し、診断（diagnostic）を「hard」と呼んでいる。

## なぜRigorは名前的推測を採用しないのか

Rigorはプログラムを実行しない（[ADR-0](../../adr/0-concept/)）ため、そのインデックスはRBSとdef走査になる。そのインデックスは定義元を取りこぼし、定義元を取りこぼすと候補集合が*縮む*。すると「候補がちょうど1件」がより頻繁になり、より誤りやすくなる。[2026-07-06のWD2スパイク](../20260706-adr67-wd2-in-body-inference-design-spike/)はその領域を計測した: untypedなパラメータの約10%が2つ以上の特徴的なメソッドを持つが、そのうち最も有望なものはRailsモデルのパラメータであり、その特徴的なメソッドはdef走査には見えないARアクセサである。

用途別に見ると:

- **表示のみ**。 `String | Symbol`は閉世界（RBSのないgemも、refinementも、`upcase`に応答するdelegatorもない）を主張することになる。また`check`が使わない型を`annotate`が表示することにもなる。推測は決して`sig-gen`に届いてはならない。そこでは契約（contract）になってしまうからである（[ADR-5](../../adr/5-robustness-principle/)）。構築上真であるのは構文的事実、すなわち「`untyped`、`upcase`を呼ぶ」である。
- **本体走査への供給**。推測を根とするすべてのネガティブルールにはADR-67のWD6bガードが必要になるが、そのガードは出会った7番目のコーパスで破綻した（#236）。それが稼ぐ保護クレジットは循環している（WD2スパイク、fact 3）。
- **呼び出し元の拒否**。それはADR-67で却下された「推論されたパラメータを宣言済みとして扱う」行であり、しかも実呼び出し箇所より弱い根拠に基づいている。

[ADR-130](../../adr/130-interface-typed-values-dispatch-under-untyped-parity/)の`Type::Interface`は、2026-06-26時点の「キャリア（carrier）がない」という反論だけを取り除く。匿名の`{upcase}`ファセットは名前もメンバーシグネチャも持たないため、ADR-130のパリティの下では本体内で何もしないし、`concrete_receiver?`は`Dynamic`を保護済みとして数えない。仕様がすでに予約している表現は、名前的推測ではなく、推論されたケイパビリティロール（[rigor-extensions.md](../../type-specification/rigor-extensions/)）である。

## 今日なぜ`up(1)`が沈黙しているのか

コールラダーは呼び出しの実引数型の下で本体を再型付けする（`CallLadder::TopLevelDef.infer_top_level_user_method` → `ExpressionTyper#infer_user_method_return`）。`evaluate_body_with_returns`は型だけを保持して他は捨て、メモヒット時は本体をスキップする。ルールはファイル走査のインデックスを読むが、そこでは`x`が`Dynamic[top]`になっている。インラインの`1.upcase`であれば`call.undefined-method`が報告される。

再型付けされた本体に対してルールを走らせることは安全ではない。リテラル型のローカル変数の下では、インラインのルールは`y.class == String ? y.upcase : …`やカスタム述語、`[String, Symbol].include?(y.class)`、`rescue NoMethodError`を素通りして発火してしまう;尊重されていたのは`respond_to?`だけだった。これらはインラインでは稀だが、多相的なヘルパーでは普通に見られる。

## プローブ: 必ず例外を送出する呼び出し

証明に最も近い読み方: 先行する文を正常に完了するすべての経路上で本体がパラメータに対して呼ぶメソッドを、呼び出し箇所が実際に渡す実引数に対して判定すること。これは証明ではない。先行する各文が正常に戻り、パラメータのメソッドテーブルを変更しないことを仮定しており、パラメータを落とすのはそのパラメータ*自身に対して*行われたメタ呼び出しのときだけである（§ 解釈を参照）。

1. **defごとのサマリー（defの同一性でメモ化）**。各必須位置パラメータについて、直線位置で裸のレシーバとして呼ばれたメソッドを収集する。すなわち、プレーンな`StatementsNode`本体のトップレベル文（defレベルの`rescue`/`ensure`はサマリーを作らない）を評価順に辿り、呼び出し・リテラル・`self`・定数読み取りとパス・ローカル変数とivarの読み書き・配列・ハッシュ・括弧・式展開以外のものを含む最初の文まで見る。ブロック、`&.`、`&&`/`||`、あらゆる条件分岐、`return`、レシーバなしの`raise`/`fail`/`exit`/`exit!`/`abort`/`throw`/`loop`/`catch`、`binding`、`eval`は走査を打ち切る。パラメータへの再代入、またはパラメータに対するメタ呼び出し（`extend`、`instance_eval`、`send`、`respond_to?`、`define_singleton_method`、…）は、それ以降そのパラメータを対象から外す。postパラメータを持つdefはスキップする。
2. **ファイル走査の各呼び出し箇所での判定**。ラダーの3つのユーザーメソッド段（トップレベルdef、インスタンスメソッド、プロジェクト特異メソッド）がdefを解決する。サマリー化されたパラメータのうち実引数がプレーンな位置引数である各組について、`ArgumentType`のインターフェースチェックと同じやり方で（#3597）、呼び出し元スコープ内の実引数ノードと実引数の型を渡して`UndefinedMethod.reports_call?`に問い合わせる。インラインのルールが持つ免除（クラス上のプロジェクト`def`、`method_missing`、refinement、オープンレシーバ、プラグイン）はすべて適用される。再型付けされた本体（`source_path`を持たないスコープ）および位置対応のない呼び出しは判定しない。
3. **ミュータントの代役**。サマリー化されたパラメータに入る各リテラル実引数について、ADR-62の`type_swap`演算子と同じ方法でリテラルのクラスを入れ替えた（String → Integer、Integer/Float → String; `lib/rigor/protection/mutator.rb`）うえで同じ問い合わせを行う。さらに同演算子が変異させないSymbol → Integerも拡張して含めた。問い合わせはプロセス内で行い、ファイルは書き換えない。

プローブは`RUBYOPT=-r`で`rigor check --no-cache --workers=0`にロードし、記録のみを行った。合成コントロールでは`up(1)`、`two(1, 2)`（`Integer#length`）、`Box.new.wrap(3)`、`Box.make(4)`、`mm(Object.new)`で発火し、`is_a?`による早期リターン、`class ==`の三項演算子、defレベルの`rescue`、再代入されたパラメータ、`Integer`を再オープンするプロジェクト`def`では沈黙を保った。

## 結果

調査ターゲットのプライベート`rsync`コピー（設定済みパス）と、Rigor自身の`lib`および`plugins/*/lib`をその場で対象とした。

| ターゲット | 解決されたユーザーメソッド呼び出し | 判定対象 | 発火 | Swapミュータント | Kill |
| --- | ---: | ---: | ---: | ---: | ---: |
| kramdown | 1,250 | 31 | 0 | 0 | 0 |
| liquid | 1,305 | 18 | 0 | 0 | 0 |
| haml | 1,234 | 32 | 0 | 0 | 0 |
| mail | 4,880 | 43 | 0 | 0 | 0 |
| redmine | 18,761 | 152 | 0 | 38 | 0 |
| mastodon | 61,738 | 232 | 0 | 8 | 8 |
| Rigor `lib` | 571,558 | 2,672 | 1 | 23 | 6 |
| `plugins/*/lib` | 31,333 | 259 | 1 | 0 | 0 |

「解決された」は再型付けされた本体を含むすべてのラダー通過を数え、「判定対象」は空でないサマリーとプレーンな位置引数を持つ個別のファイル走査呼び出し箇所を数える。プローブは生の引数リストから実引数ノードを取っていたが、ラダーの型は`send`セレクタの分だけシフトしているため、`send(:m, …)`箇所ではセレクタを第1実引数として読んでいた。そのようなミュータント2件（redmine `app/models/query.rb:1156`、Rigor `lib/rigor/inference/statement_evaluator.rb:4628`）は表から除外した;いずれもkillではなく、発火もしなかった。どのターゲットでもテストルートは解析していない（すべての設定が`paths:`配下に`lib`または`app`のみを列挙しているため）。

**2件の発火はいずれも偽陽性（false positive）**であり、同一のパターンである。実引数の静的型がスーパータイプで、そのメソッドが実行時サブクラスに定義されているケースである。

- `plugins/rigor-rspec/lib/rigor/plugin/rspec/let_scope_index.rb:82`、`build_record(node, anchor)`。`node`は`Prism::CallNode`を保証するカスタム述語`describe_call?(node)`の後でも`Prism::Node`であり、本体は`describe_call.block`を呼んでいる。
- `lib/rigor/inference/last_line/self_evidence.rb:145`、`segment(context)`。`context`は`is_a?(Prism::Node)`のみでナローイング（narrowing）されており、本体は`declaration.constant_path`を呼んでいる。

インラインのルールも同じ露出を抱えている;そのファイルには`#block`のためにナローイングしようとして`is_a?(Prism::CallNode)`を書き直した旨のコメントがある。しかし呼び出し境界を跨ぐと、呼び出し元は本体がどのメソッドを必要としているかを見ることができないため、その回避策が見えない。正確なクラスがわかっている実引数（リテラル値のキャリア）に限定すると、どちらの発火も消え、かつすべてのkillが維持される（各ミュータントはリテラルだからである）。この限定は事後に適用したものであり、新しいターゲットに対してはまだ実行していない。

**killは本物だが、範囲は狭い**。 14件すべてが、`Integer`が持たないメソッドに対してリテラルを`0`に入れ替えたものであり、2つのdefに集中している: `deprecate_api('2022-03-30')`（mastodon、`date.to_datetime`、Stringミュータント8件）と`add_declaration_sourced(:ivar, …)`（Rigorの`Scope`、`kind.to_sym`、Symbolミュータント6件）。masterはどちらもkillしない（どちらのdefにもシグネチャがないため）。Symbol拡張を除いたADR-62自身の演算子では、63ミュータント中8 kill（13%）となり、すべてmastodonの1つのdefによる。Redmineの38ミュータントはすべて、`Integer`も応答するメソッドをサマリーに含むパラメータに入っていた。

**コスト**は、ロードアベレージ約8の状態で各アーム1回実行したところ3秒以内だった（開始時に`uptime`で確認）: Rigor `lib`がプローブあり203秒・なし205秒、`plugins`が37秒・34秒、mastodonが61秒・60秒、残りは1秒以内。各アーム1回の実行では数パーセントの差をノイズから分離できない。

## 解釈

- プローブのゼロ偽陽性ゲートは書かれたままでは不合格となった: コミット済みコードで2件発火、2件が偽陽性、真陽性は0件。正確なクラスへの限定を入れればコミット済みコードでの発火は0件になる（初回実行でクラッシュするバグとしては予想通りである）。
- リテラル型スワップに対するkill率は、Symbol拡張ありで69件中14件、ADR-62の演算子下では63件中8件（13%）であり、2つのdefに由来し、すべてmasterが保護していない箇所である。サマリー化されたパラメータに入るリテラル実引数は稀で、8つのツリー全体で69件しかない。
- 正確なクラスへの限定を施しても、サマリーが仮定で切り捨てているパターンは閉じない。レビュアーのフィクスチャでは、それぞれ正確なクラスの実引数を与えたにもかかわらず、Rubyが先に別の例外を送出する箇所（`ArgumentError`を上げるユーザーの`check!(x)`、`Kernel.raise`）や、呼び出しが成功する箇所（`x.shout`の前にパラメータへ`o.extend(Shout)`するヘルパー;正しいコードに対する偽陽性）でプローブが発火した。インラインのルールにも2番目の露出はある（`o = Object.new; decorate!(o); o.shout`は`call.undefined-method`を報告する）が、インラインでは呼び出し元からヘルパーが見えるのに対し、呼び出し境界を跨ぐと見えない。
- 価値があるとすれば編集時やエージェントループでのフィードバック（打ち込んだばかりの`up(1)`）であり、コミット済みコードのコーパスでは計測できない。

## ADR-67へ送る決定

- 本体内のメソッド集合からの名前的推測: 3つの用途のいずれでも追求しない。これは2026-07-06のスパイクを狭めるものである。あのスパイクはキャリアなしの名前的解決を「偽陽性安全（0件または複数一致なら`untyped`）だが低収率」と呼んだが、定義元を取りこぼすインデックスの下では単一一致であっても安全ではない。WD2自身の再評価トリガー（AR属性の罠がないコードベース）は構造的上限に対しては引き続き有効である。
- must-raise呼び出し箇所チェック: 先送り。再検討の条件は次の通り: 正確なクラスへの限定;先行する呼び出しへパラメータがエスケープする箇所およびユーザー呼び出しや修飾付き呼び出しによる非局所脱出でサマリーを打ち切ること;意図的な誤型呼び出し（`expect { up(1) }.to raise_error`）が存在するテストルート上での実行;「パラメータの推論型」と「必ず`NoMethodError`を送出する呼び出し」を分離するADR-67の改定;そして計測されたkillが編集時のキャッチ（言語サーバーやエージェントループのミューテーションオラクル（oracle））につながるという根拠。
