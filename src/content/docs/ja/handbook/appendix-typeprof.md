---
title: "付録: TypeProfから来た場合"
description: "rigortype/rigor docs/handbook/appendix-typeprof.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-typeprof.md"
sourcePath: "docs/handbook/appendix-typeprof.md"
sourceSha: "ef0b28d7333279acd3f93c0fd30ebf7ab3097e6e10c8c196e991a16ee6ba2337"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "TypeProfから来た場合"
---

[TypeProf](https://github.com/ruby/typeprof)はRubyの公式な型*推論*ツールであり、アノテートされていない`.rb`ファイルを読んで型を導出する、Rubyコア内でメンテナンスされている型レベルの抽象インタープリタだ。**RigorとTypeProfはTypeProfの目玉となる約束を共有している**: どちらもまず`.rbs`を書くことを要求しない。Steepの付録が「両者とも同じRBSを消費する」で始まるのに対し、こちらはその逆: 両者ともプレーンなRubyから型情報を*生成する*で始まる。違いは*どのように*推論するか、そして*結果をどう扱うか*にある。

## 5秒ピッチ

| 問い | TypeProf | Rigor |
| --- | --- | --- |
| 主な仕事 | RubyからRBSプロトタイプを生成する | 証明可能なバグについてRubyをチェックする（`rigor check`） |
| 開始に`.rbs`が必要か？ | いいえ — `.rb`から推論する | いいえ — `.rb`から推論する |
| 推論戦略 | エントリーポイントからのプログラム全体の抽象解釈 | バジェット付きのローカルなメソッドごと推論 + カタログ |
| スケールターゲット | 小さなファイル / プロトタイピングパス | コードベース全体、インクリメンタル、キャッシュ |
| デフォルト出力 | RBSシグネチャ（+ 副作用としていくつかのエラー） | 診断（+ `sig-gen`経由でオンデマンドのRBS） |
| 診断の哲学 | 抽象解釈がつまずいたものを報告する | バグが証明可能な場合のみ沈黙を破る |
| リテラル精度 | 出力で名前的型（nominal type、公称型とも）に拡大する（`1` → `Integer`） | `Constant<1>`、リファインメント（refinement、篩型とも）、`IntegerRange`を保持する |

`rigor sig-gen`（[第11章](../11-sig-gen/)）はTypeProfのCLIと最も直接重なる機能である。

## 両者ともアノテーションなしで推論する — 共通の基盤

TypeProfもRigorも、`.rbs`ファイルがゼロの`lib/`ディレクトリに対して有用な出力を出す:

```ruby
# slug.rb — no sig/ directory anywhere
class Slug
  def normalise(raw)
    raw.strip.downcase
  end
end
```

`String`を渡す呼び出しサイトが与えられると、TypeProfは`def normalise: (String) -> String`を出力する。Rigorはコア/stdlibのカタログに対してボディを局所的に推論し（エントリーポイントもハーネスも不要）、内部で境界において`String`に消去（erasure）されるより細かいキャリア（carrier）を追跡しつつ、`sig-gen`で同じシグネチャを出力する。

## 型語彙 — TypeProfの出力vs Rigorのキャリア

TypeProfはRBSを出力し、Rigorは同じRBSを読んで消去する。アナライザーの内部では、Rigorはより豊かな精度を運び、境界でのみそれを消去する:

| Ruby式 | TypeProfの出力 | Rigor内部（表示） |
| --- | --- | --- |
| `1` | `Integer` | `Constant<1>`（消去後: `Integer`） |
| `"foo".upcase` | `String` | `Constant<"FOO">`（消去後: `String`） |
| `[1, "a"]` | `[Integer, String]` | `Tuple[Constant<1>, Constant<"a">]` |
| `{name: "x", age: 1}` | `{name: String, age: Integer}` | `HashShape{name: …, age: …}` |
| `x`不明 | `untyped` | `Dynamic[top]`（表示: `untyped`） |
| `nil`または`Integer` | `Integer?` | `Integer \| Constant<nil>`（表示: `Integer?`） |
| `> 0`でガードされたint | `Integer` | `positive-int`リファインメント（消去後: `Integer`） |

両ツールとも型同一性述語（`is_a?` / `nil?`）に対してフローセンシティブ（flow-sensitive）なナローイング（narrowing）を行うが、TypeProfにはRigorの値述語リファインメントレイヤー（`unless s.empty?` → `non-empty-string`）と純粋メソッドの定数foldingがない。

## 解析モデル — 最大の概念的違い

**TypeProfはプログラム全体の抽象インタープリタだ**。エントリーポイントから辿って*型レベルで実行*し、引数型を呼び出し先のボディへ伝播させ、戻り値型（return type）を戻す。メソッドのパラメータ型をその呼ばれ方だけから推論できる — その代償として、大規模で多態的なコードベースでは組み合わせ爆発が起きる。TypeProfは小さなプログラム、単一ファイル、または出発点のRBSパス向けに設計されている。

**Rigorは境界にカタログを持つ、バジェット付きの局所的推論器だ**。呼び出し先のボディを再解釈するのではなく、カタログ（コア、stdlib、gemのRBS、プラグイン）で呼び出し先を引きながら、一度に1メソッドずつ推論する。未解決の呼び出しは`Dynamic[top]`になり、そこで止まる。RigorはTypeProfのように単一の呼び出しサイトからパラメータ型を導出することはしないが、明示的な推論バジェットとファイル単位のキャッシュによりコードベース全体で高速に保たれる。

| | TypeProf | Rigor |
| --- | --- | --- |
| 解析単位 | エントリーポイントからのプログラム全体 | 一度に1メソッド |
| メソッド横断の型 | 呼び出し先のボディを再解釈 | カタログで呼び出し先を引く |
| 呼び出しサイトからパラメータを推論するか？ | はい（得意技） | いいえ（パラメータのデフォルトは`Dynamic[top]`） |
| 境界があるか？ | 実用上の爆発限界による | 明示的な推論バジェットによる |
| インクリメンタル / キャッシュ？ | TypeProf 2 / `--lsp`で改善 | 実行をまたぐファイル単位のキャッシュ |

## RBS生成 — `typeprof` CLI vs `rigor sig-gen`

| | `typeprof foo.rb` | `rigor sig-gen` |
| --- | --- | --- |
| 出力 | 標準出力へのRBS | `--print` / `--diff` / `--write`経由のRBS |
| パラメータ型 | 呼び出しサイトから推論 | 保守的（デフォルトは`untyped`、`--params=observed`でオプトイン） |
| 既存のsig | ゼロから再生成 | `new-file` / `new-method` / `tighter-return`、人間が絞った戻り値を決して上書きしない |
| 駆動シグナル | 手編集するための一発プロトタイプ | `sig-gen`のギャップがより良い推論へフィードバックされる |

## 推論の燃料としてのテスト — 双方向の問い

- **テスト → メソッド型**: TypeProfには「テスト」という概念がなく、specを通常のRuby呼び出しサイトとして実行するため、spec内の`Foo.new.bar(42)`はTypeProfに`bar`が`Integer`を取ると教える。Rigorの`rigor check`はパラメータを絞るために`spec/`を読むことは決してない。テストがパラメータを供給するのはオプトインの`rigor sig-gen --params=observed --observe=spec/`パス（[第11章](../11-sig-gen/)）のみであり、`subject`、`let`、`described_class`を構造的に認識する:

```ruby
RSpec.describe Calc do
  subject { Calc.new }                  # :subject → Nominal[Calc]
  let(:other) { Calc.new }              # :other   → Nominal[Calc]
  it { subject.greet("Alice") }         # observed: Calc#greet receives String
  it { described_class.new.add(1, 2) }  # observed: Calc#add receives Integer, Integer
end
```

  ロバストネス原則（厳密な戻り値、寛容なパラメータ）のもとで、観測されたパラメータはレビュー可能な提案であり凍結された契約（contract）ではない — スイートの現在の使い方が将来のすべての呼び出し側を暗黙に制約すべきではないからだ。（2つの制限: 同名のネストされた`let`は後勝ちであり、`before` / `around`フックは参照されない。）
- **メソッド型 → テスト**: シグネチャが`sig/`に入れば、`rigor check`（および`rigor-rspec`）が`subject` / `let`のボディやマッチャーを実際の戻り値型に照らしてチェックし、次の`sig-gen`実行を研ぎ澄ます。

## 診断 — 副作用vs主製品

TypeProfは抽象解釈のノイジーな副産物としてエラーを報告するのであり、厳選されたリンターではない。Rigorはこれを逆転させる: 診断ストリームこそが製品であり、偽陽性なしの<ruby>規律<rp>（</rp><rt>discipline</rt><rp>）</rp></ruby>に支配されている（[第8章](../08-understanding-errors/)）。`rigor check lib`は見つかった型のトランスクリプトではなく、証明可能に誤っている箇所の小さなセットを出力すると期待してほしい（型のトランスクリプトには`rigor sig-gen --print`を使う）。

## 起動方法

| TypeProf | Rigor |
| --- | --- |
| `typeprof app.rb` | `rigor sig-gen --print lib/app.rb`（RBS） / `rigor check lib`（バグ） |
| `typeprof -I sig app.rb` | `.rigor.yml`の`signature_paths:`（自動検出） |
| `typeprof --lsp` | `rigor lsp` |
| 呼び出しサイト推論を駆動するハーネスファイル | 不要 — メソッドごとの局所推論 |
| コア/stdlibのRBSを自動ロード | コア/stdlib型のカタログを自動ロード |

両ツールともSteepが使うのと同じ仕組みである`rbs-collection`経由でgemのRBSを読む。

## 何が異なるか — そして共存 / マイグレーションパターン

- **TypeProfにあるもの**: 呼び出しサイトからのパラメータ推論、小さな自己完結プログラムに対する手続き間ボディ解釈、そしてファーストクラスのプロトタイプ生成。
- **Rigorにあるもの**: 値述語リファインメントキャリア、純粋メソッドの定数folding、厳選された低ノイズ診断、コードベース全体のキャッシュ、`RBS::Extended`ディレクティブ、およびプラグイン（`rigor-sorbet`、Railsナローイング、`dynamic_return`）。

両者は自然に組み合わさる: 必要なら`typeprof`でブートストラップし、証明可能なバグのゲートとして`rigor check lib`を走らせ、RBS生成を`rigor sig-gen --diff`（`tighter-return`を尊重し手で絞ったパラメータを決して上書きしない）に切り替え、オプションでその上に`RBS::Extended`（`%a{rigor:v1:…}`）ディレクティブを重ねる — TypeProfはそれらをコメントとして無視し、Rigorはリファインメントディレクティブとして読む。両者のRBSが食い違う場合（TypeProfが呼び出しサイトからより狭いパラメータを推論する一方、Rigorが`untyped`のままにする場合）、両ツールに尊重させたければその狭いパラメータを`sig/`に書き込む。

## 次のステップ

- [第11章: `rigor sig-gen`によるRBS生成](../11-sig-gen/) — RigorのRBSジェネレーターとその上書き禁止分類。
- [第8章: エラーの読み方](../08-understanding-errors/) — 証明可能なバグの診断ゲート。

兄弟付録ページ: [Steep](../appendix-steep/)、[TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
