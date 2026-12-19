---
title: "ivar構築経路センサス（#4011）"
description: "rigortype/rigor docs/notes/20261217-ivar-construction-path-census.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261217-ivar-construction-path-census.md"
sourcePath: "docs/notes/20261217-ivar-construction-path-census.md"
sourceSha: "cd014a67a92cf486138e9c89457c6d29622c0d5abbf566d8c4ad94bfefe9d826"
sourceCommit: "0744d47e7e68ce87462faa1d56957d126ceb3c19"
sourceDate: "2026-12-17T13:36:53+09:00"
translationStatus: "translated"
sidebar:
  order: 20267217
---

Status: 2026-12-17に`8e84a42b8`（同日付の[ADR-58](../../adr/58-ivar-field-typing/) WD3改定を追加するHEAD）に対して計測。同改定の材料とし、構築経路（construction path）ごとの軸についてはnull結果を記録する。

## 問い

Issue [#4011](https://github.com/rigortype/rigor/issues/4011)は、Wöß et al. 2014（Truffleのオブジェクトストレージモデル; [`20261216-zruby-spec-and-papers-survey.md`](../20261216-zruby-spec-and-papers-survey/) § 4.1を参照）に倣ってインスタンス変数（ivar）を構築経路ごとに型付けすることで、正しいコードが抱える宣言由来の`nil`を取り除けるかを問うた。計測したのは次の2点である。

1. ivarを書き込むクラスのうち、`initialize`以外の経路でインスタンスを構築するものがいくつあるか;
2. あるメソッドが書き込みより先に読み取るすべてのクラスivarについて、class-ivar事前パスがそのread-before-writeの`nil`をどう判定するか。

## 手法

`tool/ivar_nil_census.rb`（本PRに含まれる）は、コーパスを作業ディレクトリとして単一プロセスで`rigor check --no-cache --no-baseline --no-stats --workers 0`を実行し、`ClassIvarIndex.contribute_read_before_write_nil!`と`CtorCallCredit.credit!`の上にモジュールをprependする。read-before-writeの根拠とセンサス（census）エントリを持つ各（クラス、ivar）には1つの結果が割り当てられ、クラスおよびivarごとに1回ずつカウントされる。

- `nil_added`: コンストラクタの書き込みがクレジットされなかったため、エントリに`nil`が追加された;
- `ctor_write`: #4011以前と同様に、`initialize`、プラグインイニシャライザ、またはクラス本体がivarを書き込む;
- `ctor_call`: `initialize`がWD3の証明する同一クラス内呼び出しを通じてのみ代入する（今回の改定によるクレジット）。これらは改定前にはいずれも`nil`を読み取っていた。

構築経路側の計測では、同じファイルをPrismでパースし、`def`内でivarを書き込むクラスまたはモジュールごとに、`initialize`、`initialize_copy`、および暗黙のレシーバまたは`self`に対して`allocate`や`new`を呼ぶ特異メソッド（`def self.x`または`class << self`内のメソッド）を定義しているかを調べる。定数はレキシカルなネストで命名し、解決は行わない。

診断差分は、同じターゲット上で`tool/engine_diag_diff.rb --base 8e84a42b8 --head <branch> --corpus-dir DIR --target …`を実行して取得した。各実行ではロードされたエンジン（`…/rigor-wt/ivar-wd3-credits-init-writes/lib/rigor/cli.rb`）と非ゼロのファイル数が出力された。

コーパスとリビジョン: CRuby `lib`（`references/ruby` `15c71c929a`）、Redmine `app lib`（`b6767e225`）、Mastodon `app/models`（`cf82613ff7`）、アルゴリズムコーパスとしてkanwei `algorithms` `lib`（`72bb2c8`）、ADSR `.`（`92b952f`）、DSAR `.`（`50e3b02`）、TheAlgorithms `Ruby` `.`（`bda11bd`）、およびHEAD時点のRigor自身の`lib`。

## 結果

| コーパス | ファイル数 | ivarクラス数 | `initialize`以外あり | `nil_added` | `ctor_write` | `ctor_call` | 診断base → head |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CRuby `lib` | 626 | 576 | 112 | 193 | 1286 | 8 | 211 → 211 |
| Redmine | 364 | 166 | 5 | 209 | 95 | 0 | 1852 → 1852 |
| Mastodon `app/models` | 263 | 55 | 2 | 22 | 26 | 0 | 504 → 504 |
| kanwei `algorithms` | 14 | 13 | 0 | 2 | 24 | 0 | 1 → 1 |
| ADSR | 259 | 41 | 0 | 5 | 58 | 0 | 32 → 32 |
| DSAR | 118 | 12 | 0 | 0 | 6 | 0 | 26 → 26 |
| TheAlgorithms | 192 | 20 | 0 | 3 | 16 | 0 | 40 → 40 |
| Rigor `lib` | 914 | 407 | 62 | 169 | 1492 | 18 | 1 → 1 |

「`initialize`以外あり」は`initialize`以外の経路を持つすべてのクラスである。どのコーパスでも、その経路は自身に`new`を呼ぶ特異ファクトリか`initialize_copy`である（CRuby `lib`はファクトリ109・`initialize_copy` 7、Rigor `lib`は62・1、Redmineはファクトリ5、Mastodonは2）。**`def`内でivarを書き込むクラスのうち、自身に`allocate`を呼ぶ特異メソッドを持つものは1つもなかった**（`initialize`をスキップする唯一のRuby経路）。最も近い例は`Gem::Commands::GenerateIndexCommand.new`（`lib/rubygems/commands/generate_index_command.rb:43`）だが、これは`allocate`後に`send`経由で`initialize`を呼んでおり、そのクラスは`def`内でivarを書き込んでいない。

どのコーパスでも診断（diagnostic）行は1件も変わらなかった。最初のHEADではCRubyの2行、`lib/uri/ldap.rb:159`と`:164`（`dn`と`set_dn`に対する`def.return-type-mismatch`、「declared String, inferred `Dynamic[top]?`」および「`Dynamic[top] | String | nil`」）が消えていた。`URI::LDAP#initialize`は`parse_dn`経由で`@dn`に到達するため、その`nil`はread-before-writeのシードだったためである。レビュー後のHEADではこれらが残っている。その`initialize`は`parse_dn`の前に`super`を呼んでおり、親コンストラクタはdefテーブルに見えないコードだからである。

RedmineとMastodonでは、差分ツールが3件と4件の`rbs.coverage.plugin-signature-stood-down`行を「削除かつ追加」として報告している。各ペアの違いはメッセージ内のアーカイブ済みエンジンの一時パス（`…/base/plugins/…`対`…/head/plugins/…`）だけなので、これらは同一の行であり変更ではない。

`ctor_call`の内訳: CRuby `lib`は`Bundler::PubGrub::PartialSolution`（7、`reset!`）と`Gem::ConfigFile`（1）; Rigor `lib`は5クラスにわたる18件（`Lens::Run` 5、`References::ReverseAncestry` 5、`Protection::ClosureKillOracle` 3、`BlockParameterBinder` 3、`Configuration` 2）。

数値はレビュー後のHEADのものである。このHEADは、構築が先にivarを読み取りうる場合、defテーブルが追わないコードを実行する場合、またはテーブルが示すdefを実行しない可能性がある場合にクレジットを保留する（次節を参照）。ガードは3回のレビューを経て増えた。最初のHEADはすべてのWD3証明をクレジットして35、2、1、41を数え、上述のuri/ldapの2行を消した。ラウンド2のHEADは26、2、1、25を数えた（`Gem::Installer`の11個のオプションivar、`SyntaxSuggest::CodeLine`、Redmineの`CvsRevisionHelper`や`Plugin::Registry`などが含まれ、現在はいずれも未解決のself呼び出しやクラスへの定数参照により保留されている）。また当時のセンサスは、クラス本体での書き込みや再オープン側の`initialize`ですでに免除されていたエントリを重複カウントしていたが、現在のツールではそれも解消されている。

## 解釈

- **構築経路ごとの軸はnull結果である**。どのクラスも`initialize`を通じてインスタンスを構築している。`new`を呼ぶファクトリは`initialize`を実行してから別のレシーバをミューテートする（WD2はこれを読まない判断をしている）し、`initialize_copy`は先にivarをコピーするためコンストラクタのファクト（fact）を無効化しない。`nil`を運ぶ読み取りは`self`上の`@x`読み取りであり、メソッドはその構築経路を知りえないため、レシーバの経路を追跡してもここでは何も得られない。
- **ギャップはWD3の到達範囲だった**。 WD3は同一クラス内呼び出しによる代入を証明していたが、その証明を読んでいたのは`dead_transient_nil_writes`だけだった。26個のエントリ（8 + 18）はコンストラクタが排除するはずのread-before-write `nil`を抱えており、かつすべてのガードを通過する。これらをクレジットしても、Rigor自身の`lib`を含むコーパス上で診断行は変化しない;得られる利益は各読み取りにおけるより狭いフィールド型である。
- **Issueの「新しい検出は絶対に増えない」という前提はそのままでは成り立たない**。シードの`nil`は診断行を抑制することもあるため、クレジットによって`call.undefined-method`や`flow.always-truthy-condition`が再び有効化される（`initialize`内の直接書き込みですでにそれらが出る箇所と同じ; `spec/integration/ctor_call_definite_assignment_spec.rb`）。コーパス上では1件も現れなかった。
- **クレジットされた呼び出しは、1点において直接書き込みとは異なる**: ivarがまだ`nil`のままの状態でコードを実行する点である。リセットイディオム（`def reset = (log(@count) if @count; @count = 0)`）は古い値を先に読むため、そこではクレジットを保留する。また、構築中に`super`、`yield`、リフレクティブなself呼び出しを実行する場合、`self`を他に渡すかクラスのdefが応答しないメソッドを呼ぶ場合、defが他の手段で再定義されうる場合、あるいは所有者がモジュールまたは同一ファイル内で別の名前を持つ・prependされるクラスである場合も保留する（`ctor_call_credit_spec.rb`）。直接書き込みゲートにも同じギャップがあり、[#4022](https://github.com/rigortype/rigor/issues/4022)および[#4024](https://github.com/rigortype/rigor/issues/4024)として起票されている。

## 制約

- 共有マシン上でコーパスごとに1回実行した結果である。RedmineとMastodonは未追跡の生成済み`sig/`を持っており（Redmineの`sig/models/query.rbs`は定義ビルドに失敗する）、それがセンサスのシードを置き換えうる;カウントはコード単体ではなく、今日のRigorがそこで返す結果のものである。
- 結果は読み取りごとではなくセンサスエントリごとの集計であり、各`ctor_call`エントリがいくつの読み取りを型付けするかは数えていない。
- これらのコーパス以外でのクレジットは未計測である。34チェックアウトの調査リストは実行していない。
- 規模未計測: `super`経由で到達または継承される祖先の`initialize`、別ファイルにあるコンストラクタ、`super`をスキップするサブクラスの`initialize`。これらはいずれも書き込みメソッドを記録するセンサス行を必要とする。
- インスタンスエントリに合流する特異クラス側の書き込み（`def self.reset = @n = nil`によりインスタンスの`@n`が`1?`と読まれる; HEADで確認）は別のギャップであり、[#1958](https://github.com/rigortype/rigor/issues/1958)で追跡されている。

## 再現方法

`nix develop`内で、ブランチのチェックアウトからコーパスごとに1つずつ実行する:

```sh
bundle exec ruby tool/ivar_nil_census.rb --json out.json ~/repo/ruby/rigor-survey/redmine app lib
bundle exec ruby tool/engine_diag_diff.rb --base 8e84a42b8 --head HEAD \
  --corpus-dir ~/repo/ruby/rigor-survey/redmine --target app --target lib
```
