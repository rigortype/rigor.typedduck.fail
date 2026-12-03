---
title: "v0.5.0に向けた参照検索とリネーム（#2730）: 単一の名前台帳と拒否するリネーム"
description: "rigortype/rigor docs/notes/20261202-v050-design-rename.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261202-v050-design-rename.md"
sourcePath: "docs/notes/20261202-v050-design-rename.md"
sourceSha: "1d95f877cfe979150e947dd99704e2de96bd857c2ee064efa5ac84c1912c16f3"
sourceCommit: "362d9cd493f2da6b2bf99c162570ac4340c36004"
translationStatus: "translated"
sidebar:
  order: 20267202
---

ステータス: 設計記録。§「2026-12-02に承認された決定事項」の決定事項はメンテナーにより承認済みであり、それ以外は設計上のコミットメントを伴わない調査ノートである。2026-12-02時点の`origin/master` `56b1b2e9f`（Rigor v0.4.9）に対して執筆。以下のADR草案は2026-12-02にメンテナーに受諾されてADR-136となり、そのファイルはPR #3544で提案されている。

関連ノート: [長期見通しとv0.5.0ロードマップ](../20261202-v050-design-horizon/)、[読み取り台帳](../20261202-v050-design-incremental/)、[ミュータブル値フロア](../20261202-v050-design-mut/)、[定義ジャンプ](../20261202-v050-design-definition/)、[RbsDispatch](../20261202-v050-design-rbs-dispatch/)、[コンテキスト非依存の戻り値](../20261202-v050-design-callee-summary/)。

## この設計ノートの作成経緯

2つの独立したコンサルテーション（xhigh effortのOpus 5.5およびFable 5.2）がそれぞれ#2730の設計を提案し、互いに批評（クロスクリティーク）を行った。xhigh effortのFableによる統合が両者を調停し、敵対的レッドチームが実行可能なフィクスチャでその統合を攻撃し、v2統合がレッドチームの指摘を取り込んだ。本ノートはv2を要約したものであり、レッドチームの攻撃テーブルを付録として収録する。本プログラムはリポジトリに一切変更を加えておらず、スライス（slice）は後からIssueとして起票した（R1–R3を#3565–#3567、R4–R5bとメソッドリネームゲートを#3568として起票）。プローブスクリプト、サーベイ実行、レッドチームフィクスチャは一時ファイルであり保存されていない。スライスR0でフィクスチャがリポジトリに入る。

タグ: **[V]** `56b1b2e9f`の引用行の精読、サーベイチェックアウト、またはRuby実行により検証済み、**[P]**コンサルテーション、批評、またはレッドチームによる報告、**[I]**推論。

## 2026-12-02に承認された決定事項

チャット上でメンテナーにより推奨どおり承認された。いずれも`docs/agents/contribution-flow.md` §「Decisions and the approval queue」の下で重大決定事項（serious）に該当する。これらが位置するウェーブの切り分けは[長期見通しノート](../20261202-v050-design-horizon/)にある。

1. **絞り込めない名前とコードは拒否する**。解析がナローイング（narrowing）できない名前やコード（型なしレシーバー上の`send(x)`、`define_method(x)`、`eval(x)`）がある場合、メソッドリネームは拒否する。確認ティア（confirm tier）も設定キーも設けない。
2. **メソッドリネームはv0.5.0以降へ延期する**。 v0.5.0ではR0–R3（must-not-breakコーパスを含むADR、ローカル変数リネーム、出現箇所走査、未解決理由付きの`references`）を出荷する。
3. **メソッドリネームは、次の3つすべてが成り立つ場合にのみv0.6で構築する:**センサスで大部分の対象において`def`定義ファミリーの少なくとも5%がリネーム可能であること、すべてのmust-not-breakフィクスチャが処理されていること、実装された述語に対する第2回レッドチームラウンドでHighの破壊が見つからないこと。そうでなければ#2730のリネーム半分は「参照検索＋拒否レポート」でクローズする。
4. **#2730を分割する**。 v0.5.0部分（R0–R3）は単独でクローズし、コードレンズと拒否スペックの基準（R4、R5b）は後続Issueへ移す。

## レッドチームが変えた点

最初の統合は、20個の形状（付録）で振る舞いを変えてしまうリネームを提示していた。そのいずれも列挙された計算済みシンクを含んでいなかったため、計算済みディスパッチのデフォルトはどれに対しても防御にならなかった。20個すべてがメソッドリネームの形状である。2つの提案、2つの批評、1つの統合が20個すべてを見落としたため、述語の完全性をレビューで確立することはできない。v2ではそれを独自のゲートを持つ経験的性質として扱う（WD9）。

v2は修正F1–F9を取り込み（F2は強化、F7はアノテーション（annotation）、F8は閉包チェックとして採用）、F10は明記された制限としてのみ残し、取り込んだ3つのルールは計測まで未拘束のままにしている（A6、A10、A12: M16、M15、M14）。各取り込みが拒否を増やすため、プローブの可用性数値（6プロジェクト中5プロジェクトでstrict 0%、確認ティア下で2–20%）は上限値である。

v0.5.0スコープは影響を受けない。どの破壊もR0–R3が行う編集ではないためである。`references`は表示のみであり、ローカル変数リネームはメソッドテーブルとルールを一切共有しない。4つの修正は「部分的であり、その旨を明示する」契約を持つ`references`に関わり、R2とR3に入る。すなわち、コーパスがすべてのRubyファイルを読み他のテキストファイルをカウントすること（A4、A12）、識別子境界がピン留めされること（P4）、`super`が1行になること（A11）、オープンなincluder集合が最初から逆継承に含まれること（A5）である。

## 両コンサルテーションで判明した点

**独立に合意した点**。参照検索、コードレンズ、リネームの基盤となる単一の名前台帳: メソッド名のすべての出現箇所は1つの判定を持つ1行であり、参照はbound行、未解決行は別に報告され、リネームはまさにboundなバイト範囲を編集する。デフォルト分岐は拒否とする。単位は階層上で閉じたメソッドファミリーである。コーパスは`paths:`より広い（[ADR-102](../../adr/102-unused-code-reachability-report/) WD7）: テストと補助Rubyはオンデマンドで型付けされ、テンプレートは単語走査され#2731まで拒否される。永続的な名前インデックスは持たない（事前フィルタはMastodon上で1名前あたり2–6 msかかる[P]）。「型なし（untyped）」の読み取りは`ProtectionScanner#concrete_receiver?`（`lib/rigor/inference/protection_scanner.rb:79` [V]）に統一し、下限レシーバー（`InferredParamGuard.rooted?`、`lib/rigor/analysis/check_rules/inferred_param_guard.rb:55` [V]）はオープンとみなす。`prepareRename`は理由付きで`RequestFailed`を返し、`rename`は再計算し、編集はバージョン付きの`documentChanges`とし、部分的な`references`は`window/showMessage`でその旨を伝える。gemの公開APIには拒否ではなく確認アノテーションを付ける。ローカルリネームをPrismのみで先に出荷する。#143は再オープンを跨ぐすべての定義箇所を公開しなければならない（[定義ノート](../20261202-v050-design-definition/)）。ゲートはRubyを実行する。strictに読むと、型なしレシーバー上の計算済みディスパッチにより大部分のプロジェクトでメソッドリネームは利用不可になる。

**根拠によって決着した点**

| 問い | 決着内容 | 根拠 |
| --- | --- | --- |
| 可用性見積りが分かれた理由（34–84% 対2–19%） | 指標の違い。同じブロッカーで切り直すと両コンサルテーションは4ポイント以内で一致（例: 71.6対73.6%）。Opus自身のルールでは2.6–30%。 | [P] |
| 型なし計算済みディスパッチでの厳格拒否 | どちらの設計でも6プロジェクト中5プロジェクトで0%リネーム可能。conference-appのみ8–20%を維持 | [P] 両プローブ; alba 5箇所とliquid 8箇所が一致 |
| `ProjectContext#generation`上のキー | 非健全: 入力変更を検知したラウンドがそれをインクリメントせずに再ベースライン（baseline）化する。VS Code拡張は`.rb`ファイルを監視していない | [V] `lib/rigor/language_server/project_context.rb:208-209`, `:259-262`; `editors/vscode/src/extension.ts:517-523` |
| メソッドを指す文字列とラベル | 全値文字列、コード形状のセグメント、ラベル、キーが抜け穴になる。1–7個の単独ブロッカーファミリー | [P]; liquidの`COMMAND_METHODS`が`object.send(key)`に渡る（`lib/liquid/variable_lookup.rb:5`, `:71`）[V] |
| 定義器内の`__method__`;シャドウされた裸呼び出しの`m()`への書き換え | 双方とも拒否（振る舞いの変化、n→m→nを破壊） | [P] 証人例 |
| ウォーカー自身による網羅数カウント | 網羅性にならない。独立したバイトカウントが必要 | Opusが同意 |
| 型なしレシーバー上のブロック内の暗黙`self` | 型付けされていない。kramdownとfaradayには0や2ではなく3個と6個のグローバルブロッカーがある | [V] kramdown `parser/kramdown.rb:149`, `:234`; `lib/rigor/scope.rb:748` |
| チェーン読み取りからの`foreign`判定 | さらに必要な条件: object-extendedなファミリーモジュールがないこと、定義器の前に無名ミックスインがないこと | [V] `lib/rigor/scope/discovery_index.rb:250`, `:398` |
| `method_missing`の名前パラメータが渡されるシンク | パラメータが未変更なら自由な計算済みディスパッチではない | [P] mail `field.rb:262-267`;反例`message.rb:1388` |
| saveラウンドからの行の収集 | 表示には問題ない（`on_file_indexed`は`workers: 0`セッションの全ファイルに到達する）。リネームはそれを信頼してはならない | [V] `lib/rigor/analysis/runner.rb:331-335` |
| プラグインのナローイング | 新しいフックではなく既存のファクト（fact）チャネル上の2つのファクト | [P] |

**統合中に見つかった訂正事項**。

1. `GenuineSend`はnet-sshの`socket.send(data, 0)`ブロッカーを解除しない。`Dynamic`、`top`、およびすべての不透明キャリア（carrier）に対して「リフレクティブ」と答えるためである（`lib/rigor/inference/genuine_send.rb:34` [V]）。
2. 両コンサルテーションのファミリー定義が異なっていた。Fableの定義は任意のプロジェクト祖先配下のすべてのプロジェクトクラスを含んでいたため、`Post#title`をリネームすると`ApplicationRecord`経由ですべてのモデルの`title`がリネームされてしまう[I]。WD2は狭い定義を採用する。
3. 確認ティアの残余は常にソース外にあるとは限らない[V]。kramdownの`def self.define_parser(name, ..., meth_name = "parse_#{name}")`（`lib/kramdown/parser/kramdown.rb:329`）はブロック内の暗黙`self`上の`send(@parsers[name].method)`に渡る（`:149`、`:234`）。`parse_blank_line`は自身の`def`に1回しか綴られない。フィクスチャは変更前に`[:blank]`を出力し変更後に例外を投げる。WD5のレキシカルselfルールがこれを閉じるため、これはティアではなく確認ティアを推す論拠を反駁するものである。
4. 破壊は無音であり得る[V]。redmineは構築した`"receive_#{klass}_reply"`に対して`private_instance_methods.collect(&:to_s).include?(method_name)`を確認し、そうでなければメールを無視する（`app/models/mail_handler.rb:157-162`）。両設計ともこれを拒否する。

## 未実施の計測

すべて1つのツール`tool/rename_census.rb`（スライスR5b）の列として、10個のサーベイ対象（alba、slim、rgl、kramdown、faraday、liquid、net-ssh、mail、redmine、conference-app）のプライベートコピー上で実行する。

| # | 計測 | 決定事項 |
| --- | --- | --- |
| M1 | ラダー後に残る約64個の計算済みシンクについて: 名前の由来、アノテーションがレシーバーをナローイングするか、confirmリネーム可能な呼び出し先への`send`ファミリーヒットを記録する各スイートの`TracePoint`実行、strict対confirmの閉包率、クライアントが`needsConfirmation`をどう表示するか | 決定1を再検討するか否か |
| M2 | WD5の各段が処理するシンクの割合、全段後のstrict閉包率 | conference-app以外にstrictリネームが存在するか |
| M3 | 50個のゼロbound・それ以外は閉じたメソッドの裁定（デッドコード、API、規約、計算済み） | `external.no-visible-caller` |
| M4 | 名前で呼び出すcore/stdlib祖先配下のファミリー | `external.framework-facing`の形式 |
| M5 | 不透明ブロック内の暗黙`self`呼び出し。yield側が`self`を再バインドするか | self保存ブロック段 |
| M6 | 兄弟`didSave`やrigor-rails下の`db/schema.rb`がトークンを動かすか | トークン内のプラグイン入力 |
| M7, M8 | 現在安全でないforeign行、同一`def`のループやブロック内で書かれたローカルに根を持つ型付き判定 | 閉じた穴の大きさ、`site.fragile-flow`のコスト |
| M9 | ハーベスターあり・なしのMastodon saveラウンド、需要駆動のみの`references`のp95 | R4b、レンズのデフォルト |
| M10, M11 | 拒否寄り4ルールの単独ブロッカー数、ファミリーサイズ分布 | 何を先にナローイングするか、ダックファミリー分岐 |
| M12–M18 | v2取り込みのコスト: 計算済みサーフェス（surface）ライター、コードコンシューマー、未分類ファイル（と第0層走査時間）、セグメント種別ごとのコメントコード、生成されたプロトコルテーブル、`super`行、オープンincluder集合 | 各取り込みが草案どおり拘束力を持つか |

部分M1（約64箇所中30箇所、精読のみ、未実行[V]）: ルールが見逃すソース内構築が1箇所（kramdown、暗黙`self`）、明示的な型なしレシーバー上には0箇所。albaの`target.__send__(@name)`箇所（`lib/alba/association.rb:80`、`resource.rb:155`、`:273`）、faradayのJSONミドルウェア、liquidの`condition.rb:131`、`:192`、および複数のredmine箇所をナローイングするアノテーションは存在しない。5プロジェクト中4プロジェクトがそのような箇所を持つ。

## ADR-136案: 参照検索とリネームは単一の名前台帳を読み、リネームは閉じていない限り拒否する

v2統合が執筆したADR-136草案。ADR-136は2026-12-02に受諾され、そのファイルはPR #3544で提案されている。リスクは重大である。誤ったリネームは診断なしで正しいプログラムを破壊するためである。

**コンテキスト**。 `rigor lsp`には`references`、コードレンズ、`rename`がない（#2730）。未解決箇所をスキップするリネームはそこでプログラムを破壊し、AGENTS.mdが最も重視する偽陽性に該当する。発見には既知のギャップがあり（80件のオープンなDECLクラスタIssue [P]）、型は健全性のためではなく偽陽性対策として調整されている（#1220、#2925、#3343、`docs/internal-spec/language-server.md:146-166` [V]）。レビューによって書かれた拒否テーブルは不完全であることが予想される。

**決定**。リネームは、プロジェクトのファイルがその名前を綴るすべての場所に肯定的な分類があり、ファミリーのすべての定義が把握されており、かつ列挙された名前またはコードの受け手がソースで固定されないものでファミリーに到達できない場合にのみ提供される。それ以外はすべて理由と箇所を挙げて拒否する。拒否リストと`references`が成果物である。**メソッドリネームは実装された述語上でWD9のゲートがパスするまで提供しない**: 本ADRは台帳、その不変条件、参照検索、ローカルリネームを決定し、WD4のメソッドテーブルはそれを実装するスライスと共にはじめて拘束スペックに入る。新しい破壊クラスには修正案ではなくフィクスチャと行を追加する。

### WD1: 台帳

`Rigor::References`（`lib/rigor/references/`、LSP型なし）は1つのメソッド名の出現ごとに1行を構築する:

```ruby
Row = Data.define(:path, :digest, :range, :shape, :verdict, :targets, :reason)
# shape   — :def | :call | :super | :attr_write | :compound_write | :call_target | :operand | :symbol | :to_proc
#           | :string | :comment | :local | :ivar | :heredoc_tag | :rbs_member | :template_word | :text_word
# verdict — :bound | :foreign | :inert | :other_name | :unresolved
# targets — [SymbolId], ADR-46と#143の表記による"Owner#name"; reason — WD4コード
```

オンデマンドの3層: 第0層、`bytes.include?(stem)`ののちWD6の境界走査（再計算）、第1層、候補Rubyファイルごとに1回のPrismウォーク（コンテンツダイジェストでキー付け）、第2層、call形状・`super`・リフレクティブ行の型付き判定（WD7）。

**コーパス**はルート配下のすべてのテキストファイル（ドットファイルを含む）のうち、`VENDOR_DIRS`（`lib/rigor/analysis/reachability/project_files.rb:13`）とgit-ignoredパスを除いたものである。masterのglobは`**/*.{rb,rake}`および`**/*.{erb,haml,slim,yml,yaml,json}`（`lib/rigor/cli/unused_command.rb:40`, `:46` [V]）であり、`exe/`スクリプトと`Rakefile`を見逃している（A4）。Rubyは拡張子（`.rb`、`.rake`、`.ru`、`.gemspec`、`.thor`、`.jbuilder`、`.builder`、`.rabl`）、ベース名（`Rakefile`、`Gemfile`、その他の`*file` DSL、`.irbrc`、`.pryrc`）、または`ruby`シバンで認識してパースする。シグネチャパス配下の`.rbs`はメンバー行を与える。テンプレート（`.erb`、`.haml`、`.slim`、`.liquid`）は`mention.template`として単語走査し、その他の非バイナリファイルは`mention.unclassified-file`とする。明記された制限: プログラムが読むgit-ignoredファイル、およびルート外のファイル。リフレクティブな綴りは[ADR-132](../../adr/132-reflective-call-view/)の境界から、レキシカル所有者は`DeclarationWalk`から、定義器は#143から得る。

### WD2: ファミリー

`F(n)`はカーソル下の定義器のオーバーライド連結成分を不動点まで取ったものである。HはFのすべてのメンバーの祖先およびプロジェクト内子孫であり、FはH内でその側において`n`を定義するクラス群である。`n`を定義しない祖先はその他の子孫を引き込まない。2つの成分に到達する呼び出しは`site.split-receiver`となる。モジュール関数または`extend self`メソッドは両側を1つのファミリーに持つ（`discovery_index.rb:194` [V]）。

### WD3: 判定

**逆継承**（`descendants`、`includers`、`extenders`）は#143のバンドル上の畳み込みであり、R3で構築される。モジュールのincluder集合は、`ENVELOPE_OBJECT_EXTENDED_MARK`（`discovery_index.rb:250`）を持つとき、定数でもレキシカル`self`でもないレシーバー上でミックスイン呼び出しがそれを名指すとき（A5b）、またはミックスイン呼び出しがそれになり得る非定数引数を持つときに**オープン**となる。既知の所有者を持つ`def n`が**Hの外にあると証明される**のは、所有者が無関係なクラスであるか、Hと関連するクラスを一切持たない閉じたincluder集合を持つモジュールである場合のみであり、そうでなければ`definer.unowned`となる。

call形状の行では、RTは各レシーバークラスとそのプロジェクト内子孫である。モジュール本体内の暗黙`self`では、閉じているときはincludersとextenders、そうでなければ`site.open-mixin-self`となる（A5c）。

- **bound** ⇔ RTからのすべての探索がFに着地し、少なくとも1つが着地し、かつそれに対して`Reflection.method_definers(...).closed?`が成り立つ（ADR-119 A6）。
- **foreign** ⇔ チェーン上の最初の定義器がFの外にあり、F内のどの祖先も子孫も`n`を定義せず、チェーンが打ち切られておらず、無名ミックスインが前方に位置せず（`DiscoveryIndex.unnamed_mixin_on_chain?`, `:398`）、かつF内のどのモジュールもオープンなincluder集合を持たない。
- それ以外は**unresolved**。

**`super`行**。 `def n`内のすべての`super`は定義器を越えた`n`の呼び出しである。Prismの`SuperNode`と`ForwardingSuperNode`は名前フィールドを持たないため[V]、ウォークは囲む`def`から行を出力する。着地先に応じてboundまたはforeignとなり、`method_missing`または無に到達した場合は`site.forwarding-super`となる（A11、A11b）。

**unresolvedへのダウングレード:** `Dynamic`、`top`または下限レシーバー、未知の`self`（`Scope#entering_opaque_block`またはトップレベル）、プラグインが回答した呼び出し、同一`def`のループ・ブロック・lambda内で書かれたローカルに根を持つレシーバー（`site.fragile-flow`; `language-server.md:164-166` [V]）。台帳は`ResolutionChain`と`candidate_set`を読み取り、コールラダーを再実行しない（#3358）。

### WD4: 拒否テーブル

**(R)**はレッドチーム後に追加または変更されたコードを示す。

| グループ | コード | 拒否条件 |
| --- | --- | --- |
| 定義 | `definer.kind` | F内の定義器がプレーンなレキシカル所有の`def`でない（`attr_*`、`alias`、リテラル`define_method`、`Struct`/`Data`メンバー、delegator、プラグイン合成、RBSのみ、`@rbs!`） |
| | `definer.unowned` (R) | FになくHの外とも証明されない`def n`または定義器リテラル（未知の`self`、`Class.new do`、`included do`、evalブロック、nil所有者、オープンincluderモジュール、係争中ADR-119エントリー） |
| | `definer.outside-analysis` | 上記と同じで`paths:`外にあるもの。`test_paths:`が解除する |
| | `definer.computed-on-family` (R) | 定義器、エイリアス器、削除器、または可視性（visibility）セッターが計算された名前を取り、そのレシーバーまたはレキシカルクラスがHと交わる |
| | `definer.computed-untyped` (R) | 型なしまたは非レキシカルレシーバー上の同上。グローバル。 |
| | `definer.reads-own-name` | 本体が`__method__`または`__callee__`を使う。明記された制限: `caller`を読む呼び出し先は新しい名前を見る（A13）。 |
| | `definer.top-level`, `definer.library-owned` | Fがトップレベル`def`である。所有者がプロジェクト所有でないか、依存ライブラリが再オープンしている |
| | `surface.open` | H内のクラスがオープン名前マーク・動的マーク・refinementマーク、書き換えられたサーフェス、`n`の削除、無名ミックスイン、または`n`に対する`possible_*`/`contested_*`エントリーを持つ（`discovery_index.rb:95`, `:242-263`, `:380`, `:415`） |
| | `surface.incomplete-hierarchy` (R) | 式スーパークラス、打ち切られたチェーン、`candidate_set`の辞退、またはF内のモジュールがオープンincluder集合を持つ |
| | `name.protocol` (R) | `n`が綴られることなくRubyまたはライブラリから呼ばれる。ピン留めされたCRubyツリー（`references/ruby`配下で`rb_funcall*`、`rb_check_funcall*`、`rb_respond_to`に渡されるID）と規約リスト（`update`、fiberスケジューラフック、`json_create`）からドリフトスペック付きで生成 |
| | `name.interface-member` | いずれかのRBSインターフェースが`n`を宣言している |
| 外部 | `external.declares`, `external.unknown-ancestor` | H内のチェーンがプロジェクト外の`n`の宣言に到達するか、RBSが知らない外部エントリーに到達する（`lib/rigor/scope/resolution_chain.rb:97` [V]） |
| | `external.framework-facing` | `Enumerable`、`Comparable`、`Kernel`以外の非プロジェクト祖先配下のpublicまたはprotected定義器 |
| | `external.no-visible-caller` | bound行が1つもない（M3） |
| | `external.packaged-api`（R,アノテーション） | gemspecプロジェクト内で可視性にかかわらず、`needsConfirmation`と「このワークスペース外の呼び出し元とサブクラスはリネームされません」を添えて提示 |
| 綴り | `site.untyped-receiver`, `site.unknown-self`, `site.lower-bound-receiver`, `site.unresolved-class` | WD3が行を型付けできなかったか、クラスが`n`に応答しない |
| | `site.split-receiver`, `site.forwarding-receiver` | 探索がFの内外に着地する、または`method_missing`が転送し得る場所で何も見つからない |
| | `site.forwarding-super` (R), `site.open-mixin-self` (R) | WD3の`super`およびモジュール`self`ルール |
| | `site.plugin-answered`, `site.fragile-flow`, `site.paired-accessor` | プラグインが回答、WD3のフローダウングレード、`n`/`n=`の一方のみがFにある複合代入 |
| | `mention.reflective`, `mention.to-proc`, `mention.symbol` | WD5の名前受け取りのリテラル名前引数、`&:n`、その他の`:n`・`%i[]`要素・ハッシュキーまたはラベル |
| | `mention.string` | 全体値が`n`である文字列、または`.`、`#`、`:`、`&:`の後にそれを保持する文字列 |
| | `mention.string-eval` (R) | コードコンシューマーのリテラルまたは定数集合引数内の完全な単語 |
| | `mention.comment-code` (R) | コメント内の`.n`、`#n`、`n(`、`{Owner#n}`。草案、M15待ち。 |
| | `mention.template`, `mention.unclassified-file` (R), `mention.unparsed` | テンプレート内の単語、未分類テキストファイル（名前付き）内の単語、パース不可または未型付けファイル・`@rbs!`ブロック・`__END__`以降の単語 |
| | `mention.rigor-config` | `.rigor-effects.yml`または`effects.attribution:`キーとしての`Owner#n`（`lib/rigor/effects/method_key.rb:5-13` [V]） |
| | `mention.unclassified` | どの行もカバーしないレキシカル一致（WD6） |
| | `pattern.constructs-name` (R) | 式展開シンボル、または`to_sym`/`intern`/`to_proc`を伴う文字列で、その骨格が`n`を綴り得るもの |
| 計算済み | `dispatch.computed-on-family` | レシーバーがHと交わる計算済み名前を持つディスパッチャーまたは名前コンシューマー |
| | `dispatch.computed-untyped` | 型なしレシーバーまたは未知`self`上の同上。グローバル。 |
| | `eval.computed-code` (R) | プレーンリテラルでも定数文字列集合でもないコード引数。グローバル。 |
| 新しい名前 | `new-name.invalid`, `new-name.protocol` (R) | メソッド識別子でない、キーワード、種別変更、またはプロトコル・インターフェース・規約名 |
| | `new-name.taken`, `new-name.in-use`, `new-name.shadowed` | Hまたはその外部チェーンが`m`を定義している、`m`の台帳にHへboundされた行または任意のunresolved行がある、暗黙レシーバー箇所で`m`がローカル変数である |
| | `edit.not-isomorphic` | 対象Rubyバージョンでの再パースが置換された名前を超えて異なっている |
| ワールド | `world.unsaved`, `world.moved`, `world.incomplete`, `world.cold` | ダーティバッファ（`buffer_table.rb:97` [V]）、トークンが2回移動した、未分類ファイルまたは予算停止、#143の畳み込みビューが未準備 |
| | `client.cannot-apply` | `documentChanges`がない、またはアノテーションが必要なときに`changeAnnotationSupport`がない |

不活性であり拒否されないもの: コード形状セグメントのないコメント、文字列または正規表現内の散文単語、ヒアドキュメントタグ、および同じ綴りのivar・cvar・gvar。明記された制限: どのリストにも載らないコードコンシューマー（`Mustache.render("{{label}}", obj)`）。型付けなしで編集されるもの: `alias`/`alias_method`の旧名前オペランド、およびHのクラス本体内の暗黙`self`上のリテラル可視性オペランド。

**ローカル変数**（台帳なしの別プロバイダ、レッドチームによる検証なし）は次の場合に拒否する: `local.reflective`（`binding`、`local_variables`、`local_variable_get`/`_set`、文字列`eval`）、`local.keyword-parameter`、`local.named-capture`、`local.implicit`（`it`、番号付きパラメータ）、`local.new-name-taken`、`local.would-shadow-call`、`local.new-name-invalid`、`local.rebinds`（再パースでローカル変数が異なる解決になる）。短縮記法（`f(x:)`、`{x:}`、`in {x:}`）は`x: y`に展開され、`# @rbs x:`は書き換えられる。明記された制限[I]: ブロックの`Proc#binding`を読む呼び出し先。

### WD5: 計算された名前と計算されたコード

| 役割 | メンバー | 宣言場所 |
| --- | --- | --- |
| 呼び出し器（Invokers） | `send`ファミリー、`method`/`instance_method`チェーン、`bind_call`、`&expr` | ADR-132の境界 |
| 名前コンシューマー（Name consumers） | `respond_to?`、`*method_defined?`、`singleton_method`を含む裸ハンドル、`enum_for`、`to_enum`、`inject`、`reduce`、`try`、非リテラルSymbol上の`to_proc` | 新規`NAME_CONSUMERS`役割 |
| サーフェスライター（Surface writers） | `DEFINERS`、`SINGLETON_DEFINERS`、`ALIASERS`、`VISIBILITY_SETTERS`、`remove_method`、`undef_method`、`attr_*`、delegatorマクロ、非リテラル`Struct.new`/`Data.define` | ADR-132 WD4 |
| コードコンシューマー（Code consumers） | `STRING_EVALUATORS`、`Binding#eval`、`ERB.new` + `#result`/`#run`、`ISeq.compile*`;プラグインファクト経由のgemエンジン | ADR-132 WD4;新規`CODE_CONSUMERS` |

すべての役割はmay-consumerである。**役割閉包チェック:**スペックが`interned`パラメータを持つすべてのcore-RBSメソッドを導出し（`references/rbs/core/builtin.rbs:271` [V]; 3ファイルに少なくとも45個）、どの役割にも非メソッド名テーブル（`instance_variable_get`、`const_get`、`autoload`、…）にもないものが1つでもあれば失敗する。導出自体をリストにすることはできない。RBSは`private`/`public`/`protected`/`module_function`のオペランドを`Symbol | _ToStr`（`references/rbs/core/module.rbs:1226-1228`）、`inject`のオペランドを`Symbol`と型付けしているためである。

**名前ラダー**。受け手を無関係として最初に決着させた段が勝つ:

| 段 | 決着条件 | 適用対象 |
| --- | --- | --- |
| 0 | 自身の`send`を定義するクラスの型付きレシーバー（`GenuineSend`） | `send`ファミリー |
| 1 | 子孫を含めた型付きレシーバークラス集合がHと互いに素 | すべて |
| 2 | public専用の受け手でありFがすべてprivate | 呼び出し器、コンシューマー |
| 3 | 引数が`n`を含まない有限定数集合 | すべて |
| 4 | リテラル骨格が`n`を綴り得ない式展開 | すべて |
| 5 | 囲む`method_missing`/`respond_to_missing?`の未変更の名前パラメータ | 呼び出し器 |

段5は`super`を含めすべての呼び出し箇所が行であるためにのみ成り立つ（A11b）。残ったものは`…computed-on-family`または`…computed-untyped`となる。**レキシカルself:**クラスC内の不透明ブロック内の暗黙`self`受け手、またはクラス本体内のサーフェスライターは、型なしだけでなくCのコーンに対してもon-familyとして数える（kramdown、A2）。**コードラダー:**プレーンリテラルの単語は`mention.string-eval`行、定数文字列集合の値も同様[I: リテラル型が生き残る必要がある]、それ以外は式展開ヒアドキュメントを含め`eval.computed-code`となる。コードにはレシーバー段が存在しない。

### WD6: 3つの閉包不変条件

- **バイト網羅**。語幹のすべての境界一致、および値がその名前であるすべてのリテラルは、ウォークと一切コードを共有しない正規表現走査によって数えられるただ1つの行に属する。識別子バイトは`[A-Za-z0-9_]`および0x80以上であり、`@`、`@@`、`$`の後の一致は別の名前である。スペック: 行数が一致数と等しいこと、1つの分岐を外したウォーカーが`unclassified`を生じること、require衛生スペック。
- **ノード種別閉包**。名前を保持するフィールドを持つすべての`Prism::Node`サブクラスが分類されているか無関係と宣言されていること（Prism 1.9.0: 151クラス、46個が`name`を持つ[V]）。対のスペックがローカル変数用の`depth`/`locals`をカバーする。
- **暗黙名前閉包**。 `super`ノードは囲む`def`の名前を暗黙に持つ。他のノードは固定名を暗黙に持つ（`.()` → `call`、インデックス代入 → `[]=`、式展開 → `to_s`、splat → `to_a`、`**` → `to_hash`、`for` → `each`、`when` → `===`、パターン → `deconstruct*`、多重代入 → `to_ary`）。これらはすべてプロトコルテーブルに含まれていなければならない。

### WD7: 鮮度

ここではキーを組み立てず、`generation`は決して使わない。第1層の行はファイルのバイト列、対象Ruby、スキーマバージョンの純粋関数である。`references`とレンズ用の型付き行は、#3493スライスが公開するワールドトークン（バッファを重ねたファイルごとの入力ダイジェスト、加えてフィンガープリントとエフェクト同一性、`project_context.rb:212-214` [V]）の下で有効である。[読み取り台帳ノート](../20261202-v050-design-incremental/)を参照。リネームは保存済み判定を読まない。クリーンなバッファを要求し、トークンを読み、再計算し、再読み取りし、1回リトライし、それでも変わっていれば`world.moved`とする。位置はそれが由来するバイト列に対してのみ送信する。`references`または`rename`の後ろに積まれた`didChange`は`ContentModified`を返す（`lib/rigor/language_server/loop.rb:41-44` [V]）。M6向けの制限: フィンガープリント外のプラグイン読み取り入力はトークンを動かさない可能性がある[I]。

### WD8: 依存関係

- **ADR-132**（2026-11-12受諾、未着地）: S0（境界、`Spellings`、マトリックス、ラチェット）、2つの新しい役割と削除器、およびクロージャスペック。そのハンドルリーダーは`singleton_method`を欠いている（`132-reflective-call-view.md:78` [V]）。`references`とレンズはこれに依存しない。
- プロトコル生成器（R5a）用の**`references/ruby`**（AGENTS.mdがカタログ抽出用に予約しているとおり読み取り専用）。
- **#143:** `LocalBinding`（R1）、`:site`付きの`candidate_set`（リネームは`closed`でのみ進行）、`SymbolId`を返す`Reflection.method_definers`、`DefinitionSites`と貢献者ルール、逆継承用の畳み込みビュー、`sig/`編集用のRBS位置。

### WD9: ゲート

| # | ゲート | スライス |
| --- | --- | --- |
| 1 | `spec/fixtures/rename/must_not_break/<name>/`の**Must-not-breakコーパス**: プログラムと不完全な述語が出力する編集。（a）Rubyが両者の相違を示し、（b）述語が拒否するか出力を保存する編集を出す。24個のレッドチームフィクスチャ（21個の拒否、A4の完全編集、A8のアノテーション、A13のピン留め制限）と8個の以前の証人例で初期化。増加のみ。 | (a) R0, (b) R5b |
| 2 | コードごとの双方実行: 各理由に拒否フィクスチャがあり、その理由をスタブで無効にすると破壊が現れる | R5b |
| 3–5 | 受諾されたリネームがRuby出力を保存する、パース同型性、n→m→nが元のバイト列を返す | R1, R6 |
| 6 | `m`を`n`として読んだとき`rigor check --no-baseline`が前後で同一 | R6 |
| 7 | **実装された述語に対する独立したレッドチームラウンドでHighの破壊が見つからないこと**。その破壊はゲート1に加わる | R6への入口 |
| 8 | サンプリングされたリネーム下でサーベイスイートが不変であり、PRに添付されること | R6 |

### WD10: サーフェス

`references`はbound行（boundな`super`はそのキーワード位置）に加え、`includeDeclaration`時に定義器を返す。未解決行と未分類ファイルは1つの`window/showMessage`で件数を伝え、`window/logMessage`に一覧を出す。レンズは「N references」と「M unresolved」を表示し、M9までデフォルトオフとする。`prepareRename`は`{range, placeholder}`を返すか、メッセージに最初の理由、dataに完全な`{code, sites}`リストを入れた`RequestFailed`（-32803）を返す。`rename`は名前トークンのみを編集し、ファイルごとに1つの`TextDocumentEdit`を出す。テンプレート、その他のテキスト、`.rigor-baseline.yml`は決して編集しない。後続分岐: `sig/`、エフェクトキー、`attr_*`ペア、プラグインファクト`:method_references`と`:convention_callers`。`rigor references`コマンドは[ADR-126](../../adr/126-cli-grammar-and-catalogue/)の下でセンサスに続く。

### 却下された代替案

解決済み箇所のみのリネーム（無音の見逃し）、同名のすべてのトークンのリネーム、型付けパスからの解決済み呼び出しインデックス（ラダーは呼び出し先ではなく型を返す、#3358）、`generation`をキーとした保存済みインデックス、完全性について発見テーブルを信頼すること、デフォルトで確認ダイアログ（決定1）、広いファミリー、レビューで受諾するメソッドテーブル（20件の破壊）、手保守のプロトコルテーブル（5件の見逃し、A6）、RBSのみから導出した役割、呼び出し元のフレームを読む呼び出し先の拒否（A13）、publicメソッドから呼ばれるgem privateメソッドの拒否（A8）。

### 結果

分類器の分岐欠落は見逃しではなく拒否となり、1つの理由テーブルがスペック、メッセージ、センサスに共通して使われる。メソッドリネームは大部分のプロジェクトの大部分のメソッドで拒否され、出荷されない可能性がある。ウォークは1つ増える走査となり、`foreign`は解決チェーンの第3の読み手となり、プロトコルテーブルはCRubyと歩調を合わせて保守すべきもう1つの生成カタログとなる。

## 計算された名前: なぜ拒否するのか

決定1の背景。Opusは厳格（strict）を主張した: 名前はメソッドテーブルと`+`から来るため確認ダイアログが唯一の障壁であり、ほぼすべてのリネームで表示されることになる。Fableは確認（confirm）を主張した: リテラルと断片は捕捉されるため残余は外部であり、アノテーションはそれをナローイングしない。根拠: Fableの「残余は外部」はkramdownによって反駁され、Opusのメソッドテーブルと連結された名前は実在の形状（1つは無音）であり、Opusの「数箇所を型付けすればリネームが通る」は5プロジェクト中4プロジェクトで偽であり、Fableの「そこでは厳格拒否が永続する」はalba、liquid、redmine、およびfaradayのpublicメソッドで成り立つ。

レッドチームが重みを決めた: 20個の破壊すべてが両ポリシーの共通する述語部分にあり、確認ティアは残りが閉じていることに依拠している。拒否のコストは有界だが、誤編集のコストはそうではなく例外を投げるとも限らない。毎回出る確認ダイアログは読まれない。後からstrictを緩めるのは追加的だが、confirmを厳しくするのはできていたリネームを奪うことになる。ゲート7がパスする前にオプトインは検討しない。もし検討する場合も、その形はスイッチではなく`.rigor.yml`内のレビュー済み箇所リストになる。

## スライスとv0.5.0スコープ

最初の3行は#2730のものではなく、その配置は[長期見通しノート](../20261202-v050-design-horizon/)にある。

| # | スライス | 依存 | v0.5.0 |
| --- | --- | --- | --- |
| — | ADR-132 S0; #143 S0–S2; #3493トークンスライス | — | はい |
| R0 | ADR-136（PR #3544）とゲート1（a）付きmust-not-breakコーパス（25個の相違実行[V]） | ADR受諾 | はい |
| R1 | ローカル変数およびブロックパラメータのリネーム。メソッド対象には「まだ利用不可」と回答。ゲート3–5、`local.*`コードごとに1フィクスチャ、レビュー時のレッドチームパス。 | `LocalBinding` | はい |
| R2 | `References::OccurrenceScan`: WD1コーパス、第0–1層、WD6不変条件。A4のファイルをRubyとして読む | — | はい |
| R3 | ファミリー、逆継承、`super`行付きWD3判定、部分的`references`。各判定と`site.*`理由ごとに1フィクスチャ、レイテンシテーブル | R2; #143 S0, S2 | #143が着地すればはい、さもなければv0.6 |
| R4, R4b | レンズ（デフォルトオフ）、`on_file_indexed`を通じた収集（M9） | R3;トークンスライス | いいえ（後続Issue） |
| R5a | 生成プロトコルテーブル、規約リスト、役割閉包スペック | ADR-132 S0 | いいえ |
| R5b | 完全述語、`tool/rename_census.rb`、`language-server.md`内のメソッドテーブル。メソッド上の`prepareRename`は拒否レポートのみを返す。ゲート1（b）、2; M1, M12–M18。 | R3; R5a | いいえ（後続Issue、v0.6） |
| — | 決定ゲート: メンテナーが決定3をセンサスに適用 | R5b | — |
| R6–R8+ | `def`のみファミリーのメソッドリネーム、`sig/`およびエフェクトキー編集、単独ブロッカー数順に1PR 1分岐 | ゲート7 | いいえ |

大部分の対象でstrict閉包率が5%未満、2ラウンド後もゲート7がHighの破壊を見つけ続ける、またはゲート1フィクスチャがメンテナーの却下するコストのルールを必要とする場合、リネーム半分は「参照検索＋拒否レポート」でクローズする。#2730の基準はこれを許容している。これが最もありそうな結果である（v2の取り込み前、strictは6プロジェクト中5プロジェクトで0%だった[P]）。

**長期見通しとの整合**。台帳は宣言ストリームとADR-132のビューの畳み込みであり、`language_server/`配下のどのウォークも綴りを認識せず、エントリーはADR-119の確実性を運び、鮮度は#3493のトークンであり、プロトコルテーブルは`data/`配下の生成データである。候補ファイルをオンデマンドで再型付けする点のみ意図的に逸脱している。Fable長期見通しはリネームをv0.6.0に、Opus長期見通しはv0.9に位置づけていたが、レッドチーム後はR6についてOpusの配置がより近く見える。

## リスク

- テーブルはまだ不完全であり、ゲート1と7はリスクを有界にするが除去はしない。
- どの役割にも列挙されていないgemの名前受け取りやコードコンシューマーは不可視である。閉包スペックはcore RBSのみをカバーする。
- エンジン型は証明ではない。誤ったクラスは過剰編集（bound）または過少編集（foreign）を引き起こす。クロスチェック[I]: すべての`n`行がforeignであるファイルから`Owner#n`へのADR-46エッジがある場合、それらをunresolvedにすべきである。
- M12–M18は未計測である。`size`や`name`を出力するプロトコルテーブル、ドキュメント化されたプロジェクトでの`mention.comment-code`、ロケールファイル上の`mention.unclassified-file`は、それぞれ大部分のメソッドを拒否し得る。`eval.computed-code`はグローバルである。
- プロトコル生成器はCソースに対する正規表現であり[I]、A6の4つの名前でしか検査されていない。
- 部分M1は薄い（約64箇所中30箇所、1人の精読、トレースなし）。リネームは候補ファイルを1つあたり34–266 msで型付けする[P]。
- ローカルリネームはレッドチームによる検証を受けていない。

メンテナーがリネームの大部分が動作することを望む場合（その場合は拒否テーブルでグループ化したプレビューが成果物になる）、センサスが取り込みコストの小ささを示す場合、第2回レッドチームラウンドが同数の破壊を見つける場合（その場合はメソッドリネームを延期ではなくクローズすべき）、またはM9がレンズを除外する場合、この見立ては誤りとなる。

## 付録: レッドチーム

レッドチームは最初の統合のADR草案を原文のまま精読した。各フィクスチャは`before/`プログラムと草案が出力する編集を施した`after/`ツリーを保持した（ファミリーの`def`名とbound行をリネームし、不活性・foreign・コーパス外行を残す）。Flake Ruby 4.0.5で各ペアを実行したところ、24フィクスチャにわたる全25ペアで出力が異なり、v2統合でも再現された。どのフィクスチャも列挙された計算済みシンクを含まない。`56b1b2e9f`での`rigor check`が攻撃の依拠する型付き判定を確認した（A1、A5）。

| # | 形状 | 実行時の破壊 | 草案が見逃した理由 | 重要度 | 処置 |
| --- | --- | --- | --- | --- | --- |
| A1 | ヘルパーが`Employee`上で`klass.define_method("#{part}_name") { "Dr. #{super()}" }`を実行し、`Person#full_name`をリネーム | 無音: `Dr.`オーバーライドが孤立する | 計算済み定義器がシンクになかった。発見は囲むモジュールをマークする（`scope_indexer.rb:2700-2709` [V]） | High | 取り込みF1: `definer.computed-*`; M12 |
| A1b | `klass.alias_method(old, cur)`、`cur`を`join`で構築 | ロード時`NameError` | A1と同じ | Med | 取り込みF1 |
| A2 | `private HIDDEN`、`HIDDEN`を`join`で構築 | ロード時`NameError` | リテラルオペランドのみが行だった（`scope_indexer.rb:5375-5377` [V]） | Med | 取り込みF1 |
| A2b | `private(*instance_methods(false).grep(/\Astep_/))` | 無音: メソッドがpublicになる | 正規表現単語が不活性。列挙が可視性呼び出しに渡った | Low | 取り込みF1; A2のルールがカバー |
| A3 | `instance_eval(TOTAL_FORMULA)`、定数`"subtotal + tax"` | `NameError` | 散文単語が不活性。ADR-132は`eval`をビュー外に置く（`:84` [V]） | High | 取り込みF2（強化）: `eval.computed-code`;緩い単語ルールはM13でコスト計測 |
| A3b | `<%= heading %>`を含む`ERB.new(<<~T)`、`.result(binding)` | `(erb)`内で`NameError` | コード形状でない。ERBがコンシューマーでない | High | 取り込みF2 |
| A4 | `exe/report`と`Rakefile`が`Report.new.headline`を呼ぶ | 双方で`NoMethodError` | glob外（`unused_command.rb:40`, `:46` [V]） | High | 取り込みF3: 完全編集 |
| A5 | object-extendedな`module Shouting; def label = super.upcase; end` | 無音: `ITEM`が`item`になる | F外のマーク付きモジュールがH外と証明済みとみなされた | High | 取り込みF4（とF9） |
| A5b | `[Item].each { \|k\| k.prepend(Shouting) }` | 無音 | ブロック変数prependがどのクラスもマークしない | High | 取り込みF4 |
| A5c | ミックスインの`"<#{label}>"`を`Item`がincludeし、`Tag`にextend | `Tag`上で`NameError` | モジュール`self`のRTが未定義 | Med | 取り込みF4 |
| A6 | それぞれ1つの明示呼び出しを持つ`succ`、`size`、`to_open`、`instance_variables_to_inspect`、`Observable#update` | `Range#each`、`each_slice.size`、`Kernel#open`、`inspect`、`add_observer`が破壊 | 手動テーブルにもrbs 4.2.0の82インターフェース名にも含まれず[V] | Med | 取り込みF5; M16 |
| A7 | `Pair#parts`を`to_ary`へリネーム | `puts`と分割代入が変化 | `m`に対する暗黙名チェックなし | Med | 取り込みF6 |
| A8 | gemのprivateフックがワークスペース外でオーバーライドされる | 無音 | `packaged-api`がpublicのみだった | Med | 全可視性向けアノテーション（F7）;拒否は却下 |
| A9 | `singleton_method("build_#{kind}").call` | Abort（別のCRubyセグフォールト） | `singleton_method`がどの役割にもない | Med | 閉包チェックとしてF8を取り込み |
| A9b | `:"total_#{part}".to_proc.call(self)` | `NoMethodError` | `&`なしの`to_proc`がシンクでない | Med | 取り込みF8 |
| A10 | ベンダー化doctest gemが実行するYARD `@example` | doctest内で`NoMethodError` | コメントが不活性。評価器がベンダー化 | Med | `mention.comment-code`、M15待ち |
| A11 | `def label = super.upcase`を持つ`LoudItem < SimpleDelegator` | `method_missing`経由で`NoMethodError` | foreign判定、`super`に名前バイトがない[V] | High | 取り込みF9 |
| A11b | `method_missing`が`public_send(name)`で転送する`LoudProxy < Proxy` | `NoMethodError` | 段5がすべての呼び出し箇所が行であると仮定 | High | 取り込みF9 |
| A12 | ベンダー化gemが`public_send("#{k}=")`で読む`config/app.ini` | `host=`で`NoMethodError` | すべてのglob外のデータファイル | Med | 取り込みF3; M14 |
| A13 | 呼び出し先が`caller_locations(1,1).first.label`を記録 | ラベルテキストが変化 | `__method__`のみカバーしていた | Low | 明記された制限;拡張は却下 |

**検証済みかつ正しく拒否されたもの:** `&:n`、`method(:n)`、`respond_to?(:n)`、リテラル`alias_method`、`method_missing`やプロトコル名（`<=>`、`each`、`to_s`、`coerce`）のリネーム、計算済み`def_delegators`（オープン名前マーク、#2793）、オーバーライドなしの`SimpleDelegator`、`json_create`、`marshal_*`、`to_json`、`pretty_print`、`Struct`/`Data`メンバーとrefinement、`%w[n]`、`__END__`、`when :n`、`in {n:}`、`.erb`、`Label`または`it`へのリネーム（再パースが対象バージョンを使えば`edit.not-isomorphic` [I]）。

**精度コスト:** P1ラベルと無関係なシンボル（一部修正: foreign定義器リテラルはmentionでない）、P2ロケールキー（M14）、P3インターフェースメンバー名（受諾; M10、M16）、P4一致としての`@label`（WD6で修正）、P5名前と等しいエラーテキスト（受諾）、P6未呼び出しメソッド（M3）、P7ミックスインテンプレートメソッド（F4で修正）、P8ヒアドキュメントタグ（修正）と`__END__`テキスト（依然拒否）、P9 F2、F9およびコメントルールのコスト（M13、M17、M15）。

どの破壊クラスにも拒否があることを何も証明していない、というレッドチームの結びの指摘がWD9ゲート1および7となった。
