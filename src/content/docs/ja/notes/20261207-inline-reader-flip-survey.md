---
title: "インラインRBSリーダーの切り替え: ADR-141 WD7前の調査"
description: "rigortype/rigor docs/notes/20261207-inline-reader-flip-survey.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261207-inline-reader-flip-survey.md"
sourcePath: "docs/notes/20261207-inline-reader-flip-survey.md"
sourceSha: "6143b9d92a719ef9630359a293e27870cfc8f9094072f49c20147df00bb3779e"
sourceCommit: "9925882bd9fa4292d50f45a0f856856c81db98b2"
translationStatus: "translated"
sidebar:
  order: 20267207
---

日付: 2026-12-07。rbs 4.2.0、rbs-inline 0.14.0、エンジンは`origin/master` 70a9816e6に`tool/inline_reader_diff.rb`を加えたもの。
[ADR-141](../../adr/141-builtin-inline-rbs-reader-default/)のWD7切り替えの根拠;先行するプロトタイプの数値は[`20261206-builtin-inline-reader-prototype.md`](../20261206-builtin-inline-reader-prototype/)にあります。

ステータス: **測定ノート**。`rigor-survey/corpus.yml`（2026-11-18生成）の調査リビジョンにおける一度限りの記録であり、ゲートではありません。`rbs`のバージョンアップやリリース準備の際には以下のコマンドで再実行してください。

## WD7の事前条件に対する判定

**充足**。 ADR-93 WD4が挙げるアノテーションなしコーパス（mail、kramdown、haml、liquid）、およびfaraday、concurrent-ruby、mangrove、gitlabの`app/models`は、`stats.wall_seconds`と`stats.peak_rss_bytes`を除き、現在のデフォルトとシミュレートされた切り替え（`default → flip`）の下でバイト単位で同一の`rigor check` JSONを出力します。gitlab `app/models`を除くすべてにおいて、gemが解決しない場合（`nogem → nogem-flip`: 切り替えによりプラグインが新たに自動配線されるWD5の拡大母集団）でも同様です; gitlabは`default → flip`のみ実行しました。リーダーファクト比較ツールは、gitlab `app/models`を含むいずれのプロジェクトでも、どちらのリーダーからの寄与も検出しませんでした。

一方、ADR-141の想定どおり、アノテーション付きの3プロジェクトでは切り替えにより変化が生じます: 通知（notice）、および全体をカバーする`sig/`のないプロジェクトでのクラス構築失敗です（後述の「残余の発見」を参照）。

## 測定内容

1. **リーダーファクト**。各チェックアウトのすべての`.rb`ファイルに対し、その場で`tool/inline_reader_diff.rb`を実行しました（エンジンは実行せず、書き込みも行いません）。
2. **エンジン出力**。各チェックアウトのプライベートAPFSクローン（`cp -cR`、`.rigor/cache`およびすべての`.rigor.yml`を削除）上で、`rigor check --no-cache --no-baseline --format json`を以下の条件（arm）で1回ずつ実行しました:
   - `default`: コミットされた状態のビルド（未設定の`reader:`はgemに解決される）;
   - `flip`: 同上だが、`-r`プリロードによりそのプロセス内に限り`Rigor::InlineRbsReader`の`@builtin_default`をtrueに設定。各実行の標準エラー出力にある`at_exit`行で、暗黙のリーダーが`:builtin`であったことを確認;
   - `cfg-builtin` / `cfg-rbs-inline`: 第2のクローンの`.rigor.dist.yml`に`- gem: rigor-rbs-inline`と`config: { reader: … }`を設定したもの（アノテーション付きプロジェクトのみ）;
   - `nogem` / `nogem-flip`: `default` / `flip`と同様だが、`InlineRbsReader.gem_available?`をfalseにスタブし、自動配線ゲートがgemなしのスタンドアロンインストールを見ている状態を再現。`at_exit`行により`reader_available?`がそれぞれfalseおよびtrueであったことを確認。

   診断はクローンの接頭辞を取り除いた上で`[path, line, column, rule, severity, message]`によって比較しました;通知とは`source-rbs-annotation-not-honoured`行のことです。

```sh
# 1. リーダーファクト（ワークツリーから）
nix develop --command bundle exec ruby tool/inline_reader_diff.rb --json tmp/diff-<p>.json ~/repo/ruby/rigor-survey/<p>
# 2. エンジンの各条件（クローンから; flip条件ではRUBYOPT=-r<flip.rb>を指定）
cd <clone> && BUNDLE_GEMFILE=<wt>/Gemfile bundle exec <wt>/exe/rigor check --no-cache --no-baseline --format json </dev/null
```

切り替え用プリロードは次の3行です:

```ruby
require "<wt>/lib/rigor/inline_rbs_reader"
Rigor::InlineRbsReader.instance_variable_set(:@builtin_default, true)
at_exit { warn "[flip] implicit reader: #{Rigor::InlineRbsReader.resolve(nil).reader.inspect}" }
```

## リーダーファクト（`tool/inline_reader_diff.rb`）

| プロジェクト | `.rb`ファイル数 | gem寄与 | 組み込み寄与 | gemのみ（ファイル数） | 組み込み新規ファクト（ファイル数） | gemのみファクト | 組み込み通知 | エラー |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| herb | 407 | 145 | 136 | 9 | 13（4） | 590 | 51 | 0 |
| sponsor-app | 355 | 105 | 105 | 0 | 0 | 92 | 43 | 0 |
| conference-app | 369 | 106 | 93 | 13 | 11（6） | 142 | 54 | 0 |
| mail, kramdown, liquid, haml, faraday, concurrent-ruby, mangrove | 196, 63, 150, 100, 83, 345, 31 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| gitlab `app/models` | 1,267 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **組み込み側の新規ファクトはすべてgem側の欠陥**。 24件すべてが、`private_class_method :name`または`private_class_method def self.x`によってprivateにされた特異メソッド（gem側はpublicとして宣言）と、`class << self`内の`attr_writer` 1件（herbの`CSSInliner.inliner=`、gem側はインスタンス上に宣言）です。すべてソースと照合して確認しました。組み込み側に誤ったファクトはありません。
- **gemのみが寄与するファイル**。 16件は`@rbs!`、`@rbs! include`/`extend`、または`@rbs inherits`によりファイル全体で見送られ（stand down）、それぞれに通知が出ます。残りの6件（herb 5、conference-app 1）はローカル変数アサーション（`x = [] #: Array[String]`）のみを含みます: gemの存在ゲートはそのようなファイルをオプトインし、すべての`def`の推論シグネチャ骨格とリテラル型付けされた定数をレンダリングしますが、組み込み側は何も寄与しません。そこに書かれたものは何もドロップされないため通知は出ません;失われるのは定数型に対するgemの推測のみです。
- **gemのみのファクト**は、主に組み込み側が合成しない`X = Data.define(…)` / `Struct.new(…)`クラス（ADR-141で文書化された通知）、見送られたファイル、gem側のみが読む位置に書かれたインスタンス変数、および上記の可視性（visibility）修正に対応するpublic側の双対です。
- **種別ごとの通知**（ツール集計、チェックアウト全体）: herb: `Data.define`/`Struct.new`未宣言38、構文エラー7、ファイル見送り4、未使用アノテーション2。sponsor-app: 構文エラー24（うち13件は`attr_*`行の上にある前置`#: T`であり、確認したケースではgem側も黙って型なしのままにしている）、未使用アノテーション10（リーダーが紐付けない`def`の上のアノテーション;確認したケースは`Data.define`ブロック内にある）、`Data.define`未宣言9。conference-app: クラス本体外の`# @rbs @ivar` 33、ファイル見送り12、コロンなしの`module-self` 6、`Data.define`未宣言3。

## エンジン出力（`rigor check`）

| プロジェクト | 条件 | 非通知診断 | 通知 | クラス構築失敗 | バイト同一 |
| --- | --- | --- | --- | --- | --- |
| mail, kramdown, liquid, haml | default → flip; nogem → nogem-flip | 31, 7, 45, 4: 一致 | 0 → 0 | 0 → 0 | はい、全8ペア |
| faraday, concurrent-ruby, mangrove | default → flip; nogem → nogem-flip | 3, 21, 2: 一致 | 0 → 0 | 0 → 0 | はい、全6ペア |
| gitlab `app/models` | default → flip | 655: 一致 | 0 → 0 | 0 → 0 | はい |
| herb（`sig/`あり） | default → flip | 10 → 10、同一 | 9 → 48 | 0 → 0 | いいえ（通知のみ） |
| herb（`sig/`削除） | default → flip | 13 → 12（1件消失、1件綴り変化;後述） | 9 → 48 | 30 → 46 | いいえ |
| sponsor-app | default → flip | 728 → 724（新規0、消失4） | 6 → 39 | 16 → 18 | いいえ |
| conference-app | default → flip | 786 → 786、同一 | 0 → 54 | 0 → 0 | いいえ（通知のみ） |

- 3つのアノテーション付きプロジェクトすべてにおいて、`cfg-rbs-inline`は`default`と、`cfg-builtin`は`flip`とバイト単位で同一であり、シミュレートされた切り替えは設定されたリーダーと一致します。`nogem-flip`はすべてのプロジェクトで`flip`とバイト単位で同一です。
- アノテーション付きプロジェクトにおける`nogem → nogem-flip`は「プラグインなし」対「組み込みリーダー」の比較です: 非通知診断はherbで11 → 10、conference-appで787 → 786、sponsor-appで620 → 724（構築失敗16 → 18）となります。これはgemを持たないプロジェクトに対してWD5が追加する取り込みの結果であり、切り替えによるリグレッションではありません。
- sponsor-appで失われる4行は、`FormDescription`と`TitoTicketRetraction`（構築できなくなる2つのクラス）上の`call.undefined-method`です: 静かにはなりますが、クリーンになったわけではありません。`sig/`なしのherbも同様に`TemplateDependencies#guarded_locals`上の`def.return-type-mismatch`を1件失い、1件の`call.argument-type-mismatch`は未解決型の綴りのみが変わります（`Herb::Engine::Slots::StateDirectives::Declaration`に対して`Declaration`）。

これらはプロトタイプのsponsor-app（728 → 724、16 → 18）およびconference-app（786で同一）の行と一致しています。

## 残余の発見: ドロップされた`Data.define`はそれを名指すクラスを失敗させる

誤ったファクトではないためWD3の規則には反しませんが、`sig/`を持たないプロジェクトにおける切り替え最大のコストです。組み込みリーダーは`X = Data.define(…)`や`X = Struct.new(…)`を宣言せず（通知は出す）、同じクラス内の兄弟アノテーションは依然として`X`を名指します。すると`RBS::DefinitionBuilder`が参照元のクラス全体に対して`NoTypeFoundError`を送出し、その中のすべてのアノテーションが失われます; `rbs.coverage.definition-build-failed`がこれを報告します。`@rbs inherits`により見送られたファイルも、それを名指すクラスに対して同じことを起こします（herbの`Visitor::Stack`）。herbでの16件の追加失敗とsponsor-appの2件は、すべてそのような名前（`Resolved`、`RenderSite`、`Failure`、`Entry`、`Declaration`、…）に対する`NoTypeFoundError`です。

最小再現例（`paths: [lib]`およびプラグインの`reader:`を設定した`.rigor.yml`、`sig/`なし）、このビルドで確認済み:

```ruby
class Catalog
  Item = Data.define(:name)

  #: () -> Array[Item]
  def items = []

  #: () -> Integer
  def size = 0
end

Catalog.new.size.upcase
```

`reader: rbs-inline`の下では最終行が`undefined method 'upcase' for Integer`を報告します。`reader: builtin`の下では`Item = Data.define(…)`の通知と`1 RBS class definition(s) failed to build: Catalog. First failure: RBS::NoTypeFoundError on 'Item'`の横で`… for 0`を報告します: 宣言された`Integer`が消え、代わりに本体推論が答えており、本体から推論できないメソッドは`Dynamic[top]`と読まれることになります。`Item = Data.define(…)`の通知は現在「The file's other annotations are unaffected（ファイル内の他のアノテーションは影響を受けません）」で終わっていますが、ここで起きていることはその逆です;この発見を修正するレーンではその文言も対象に含めます。gem経路は`Item`を合成するため、この問題に遭遇することはありません。コーディネーター向けの修正候補: ドロップされた定数に対して不透明な`class Item < Data end`（または`< Struct[untyped]`）を宣言する（精度は落ちるが真である）、あるいは欠損型スタブ化を仮想バッファーにも適用する。ここではどちらも試していません。[#3810](https://github.com/rigortype/rigor/pull/3810)により置き換えられました: 組み込みリーダーはgemが合成するクラス（`DataLike`）と、見送られたファイルのメンバーなし骨格を宣言するようになりました。不正確な`Data.define` / `Struct.new`（`Data.define(*FIELDS)`）、見送られたファイルのジェネリッククラスまたはタグなしスーパークラスのクラス、および`@rbs!`内部でのみ宣言された名前は依然として未宣言のままであり、それらを名指すクラスを失敗させます。

## 未測定の範囲

- 4.1より古いrbs、またはCIのrbs互換マトリックス。すべての条件はrbs 4.2.0で実行しました。
- `test_paths`解析および`rigor`のウォーム/インクリメンタル経路: すべての実行は`paths:`に対するコールドな`--no-cache`チェックでした。
- `app/models`以外のgitlab、およびherbの`vendor/`（すべての条件で設定により除外）。
