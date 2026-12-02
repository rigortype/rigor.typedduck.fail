---
title: "ワーカーセッションプロトコル"
description: "rigortype/rigor docs/internal-spec/worker-session.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/worker-session.md"
sourcePath: "docs/internal-spec/worker-session.md"
sourceSha: "2734d65fa06383f772e7e531db116711b5ab32bde95a88478907e5f51191f88b"
sourceCommit: "56b1b2e9fc99c4ddb90fb741f2885c63bbf5a5b4"
sourceDate: "2026-10-26T12:07:37+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

`Rigor::Analysis::WorkerSession`は、並列解析を可能にするワーカーごとの解析基盤です。このページはセッションが満たす**契約（contract）**――共有可能な入力、所有権の境界、そして並列出力を逐次出力と同一に保つ等価性保証――を確定させます。並行性の*根拠*、フェーズのロードマップ、そしてforkかRactorかの決定は[ADR-15](../../adr/15-ractor-concurrency/)にあります。このプロトコルが依存する値オブジェクトの共有可能性要件は
[`plugin.md`](../plugin/#concurrency-and-value-object-shareability-adr-15)にあります。

## ステータス

出荷されている並列バックエンドは**forkされた永続ワーカー**プールです（ADR-15の修正）。Ractorで隔離されたプールは先送りされた目標です。`WorkerSession`基盤（ADR-15 Phase 4a）は、入力が`Ractor.shareable?`になるように作られています。forkバックエンドは今日これを使っており、同じセッションは将来のRactorプールが`Ractor.new`でラップするものでもあります。

## 共有可能な入力

コンストラクタは、ワーカー境界を安全にまたぐ入力のみを受け付けます。

- `configuration` ── `Rigor::Configuration`（`Ractor.shareable?`）。
- `cache_store` ── `Rigor::Cache::Store`、またはキャッシュを無効化する`nil`。fork／Ractorワーカーは、`Store`を渡される代わりに共有キャッシュルートディレクトリで自前の`Store`を構築してもよい（MAY）。
- `plugin_blueprints` ── `Array<Rigor::Plugin::Blueprint>`
  （`Ractor.shareable?`）。ワーカーごとのプラグインインスタンスはこれらから具体化されます（[`plugin.md`](../plugin/#concurrency-and-value-object-shareability-adr-15)を参照）。
- `explain` ── Boolean。
- `record_dependencies` ── Boolean（デフォルト`false`）。設定されると、`#analyze`は各ファイルの解析をADR-46の`DependencyRecorder`ウィンドウでラップし、ワーカーがそのファイルのクロスファイル読み込みを捕捉して、`#drain_reporters`と並んで`#drain_dependencies`で排出します。レコーダー自身の無効化時のファストパスにより、未設定のケースはコストゼロです。
- `synthetic_method_index` / `project_patched_methods` / `project_scope_seed` ── 任意、デフォルトは`nil` / `{}`。これらは`Ractor.shareable?`では**ありません**（シードテーブルがPrismのdefノードを保持するため）。そのためRactorプールはこれらを未設定のままにします。forkバックエンド（親プロセスでfork前にセッションを構築する）はランナーのプロジェクトスキャン結果をここに通し、ファイルごとの推論が逐次パスと正確に一致するようにします。`source_files`はセッションの環境が構築される対象となる解析対象ファイル集合で、同じ等価性の理由からスレッド化されます。`project_scope_seed`はランナーのクロスファイル事前パステーブル群（`Runner#project_scope_seed_tables` ── 逐次パスで`seed_project_scope`が適用するのと同じテーブル群）です。これを渡さずに構築したセッションは、プロジェクト内の他ファイルで定義されたメソッドへの呼び出しを解決できず、偽の`call.undefined-method`診断を出して等価性契約に違反します。
- `locked_gems` ── 任意、デフォルトは`nil`。プロジェクトの解決された`Gemfile.lock`マップ（`LockfileResolver.locked_gems`）であり、freezeされ`Ractor.shareable?`であること。Ractorバックエンドは、ワーカーがBundlerのパーサを実行できないためにこれを渡す（後述参照）。`nil`は環境構築の内部でこれを解決する。

### コンストラクタが到達するデフォルト値

上記の各入力は任意であり、省略された入力に対してコンストラクタが代入する値には**ワーカー内部で**到達します ── RactorバックエンドではメインでないRactorの内部であり、そこではクラス／モジュールのインスタンス変数は一切書き込めず、その値が深く共有可能である場合にのみ読み取り可能です。したがって、コンストラクタがフォールバックするシングルトン（空のテンプレートユニットインデックス`TemplateUnits.empty`、空のエフェクト帰属テーブル`Effects::Attribution.empty`）は、ロード時にメインRactor上で先行して構築され（**MUST**）、`Ractor.shareable?`でなければなりません（**MUST**）。遅延した`@empty ||= new(…)`はクラスivarへの書き込みであり、`Ractor::IsolationError`を送出します。この例外はコンストラクタ内で発生するため、何らかを解析する前にすべてのプロジェクトにおいて、実行が何を求められていたかに関わらずワーカーを強制終了させます ── コーディネーターはその終了を観測し、ファイルセット全体をインプロセスの再解析へとデグレードさせます（[#1055](https://github.com/rigortype/rigor/issues/1055)）。

このルールは引数に限定されません。ワーカーの`Environment`を構築する過程でコンストラクタが到達するあらゆるものもこれに拘束されます。これには`Cache::EngineSource.process_identity`も含まれ、これはソースRBSシンセサイザーが配線されているときは常に（ADR-93の`rigor-rbs-inline`の自動配線により、実際のすべてのCLI実行が該当します）、`Environment.for_project`が`EngineSource.key_config_entries`を通じて到達します。そのメモはディレクトリ走査であり、require時に先行ロードすることはできないため、ルールが許容するもう一方の形状をとります：コーディネーターはプールをスポーンする前にメインRactor上でそれを事前にウォームアップしなければならず（**MUST**）、メモ化された値はワーカーのアクセスが適法な読み取りとなるようfreezeされていなければなりません（**MUST**）。シンセサイザーをオフに固定したスペック群ではこれが実行されず、そのために`master`に到達してしまっていました。

同じルールは、ファイルごとの解析が後から到達するプロセス全体のテーブルにも拘束力を持ちますが、1つの緩和があります：**肥大化する**テーブル（`FactStore::Target.local`のもののようなインターンキャッシュ）はfreezeして先行共有することができないため、`Ractor.main?`でガードされなければならず（MUST）、ワーカーはそのテーブルなしで同等の値を生成するパスを通らなければなりません（MUST）。それが健全となるのは、テーブルが同一性契約ではなくアロケーション削減である場合のみです。

定数も同じ読み取りルールに拘束され、定数はクラスivarよりもはるかに頻繁に読み取られます。`Rigor`配下のすべての定数 ── private定数、`class << self`の定数、およびワーカーが実体化するクラスであるバンドルプラグインの定数を含む ── は、`Ractor.shareable?`な値を保持しなければなりません（**MUST**）。要素がString、Array、Hash、またはlambdaであるHashやArray、あるいは計算されたString（`File.expand_path(…)`）や`Regexp.new(…)`に対しては、`.freeze`だけでは不十分です。そのような定数はその定義において`Ractor.make_shareable`（または可変な部分を持たないStringやRegexpに対する`.freeze`）を取る必要があり、これには呼び出しごとのコストはありません。共有不可能な状態を維持しなければならない定数 ── 現状では、freezeされたシェルが実行ごとのメモテーブルを保持し、どのワーカーも読み取らない`Plugin::Registry::EMPTY`のみ ── は、`spec/rigor/ractor_readiness_spec.rb`の許可リストに理由とともに明記され、その全件走査はそれ以外の定数で失敗します（[#1064](https://github.com/rigortype/rigor/issues/1064)）。

このルールは、コンストラクタの`Environment`構築がRigorの外部から読み取るものも拘束します。Bundlerの`Gemfile.lock`パーサはメインでないRactorが触れてはならないRubyGemsモジュールの状態を読み取るため、ワーカーはロックファイル自身を解決してはなりません（**MUST NOT**）：RactorコーディネーターはメインRactor上で`LockfileResolver.locked_gems`を1回解決し、そのマップを共有可能にして、`source_files`を引き渡すのと同様に`locked_gems:`としてすべてのワーカーに引き渡します（そのキャッシュ事前ウォーム環境が構築されるのと同じ値です）。フォークバックエンドおよび他のすべての呼び出し元が渡す`locked_gems: nil`は、以前とまったく同様に`Environment.for_project`の内部で解決されます。フォークバックエンドは親プロセス上でセッションを構築するため、すでにそこで解決されています。それにも関わらず`Ractor::IsolationError`に遭遇したリゾルバは、不正なロックファイルとしてではなく、そのエラーとして報告します。

## 所有権の境界

セッションは、実行が蓄積する可変な機構を**所有し、決して共有しません**。

- ワーカーごとの`Store`に束縛された`Rigor::Plugin::Services`。
- ブループリントから具体化された`Rigor::Plugin::Registry`。すべてのプラグインインスタンスと、その可変な実行ごとのアキュムレータ（探索インデックス、到達可能性集合）を含む。
- `RbsExtended::Reporter`と、依存元の`BoundaryCrossReporter`（どちらもMutexを持ち、意図的にワーカーごと。ランナーはプール後に`#drain_reporters`でそれらのエントリーを、`#drain_dependencies`で記録された依存関係をマージする）。
- ワーカーごとのレポーターを通した`Rigor::Environment`。これにより推論／ディスパッチからのレポーター書き込みがワーカー自身の状態に蓄積されます——これにはクラスごとのRBS定義構築の失敗が同じドレイン（drain）に乗る`RbsLoader`も含まれます（[#696](https://github.com/rigortype/rigor/issues/696)）。

定義BUILD（構築）のみが観察できる実行全体の条件は、コーディネーター自身のローダーから読み取るのではなく、ワーカーから排出しなければなりません（MUST）。プール下ではコーディネーターはファイルを解析しないため、そのローダーが定義を要求することはなく、失敗したビルドに到達することはありません;それに結び付けられた診断は`--workers=0`で現れ、`--workers=N`で消えてしまいます。コーディネーターはクラス名で重複排除しながら、ワーカー全体のユニオン（union）を蓄積します: 各ワーカーは自身のローダーとクラスごとのメモを保持するため、2つのワーカーが触れたクラスは2回届き、1つのワーカーが触れたクラスは1回届き、どちらのワーカー単独でも実行が遭遇したセットにはなりません。これがドレインルールです;それが運ぶ診断は[diagnostic-policy.md](../../type-specification/diagnostic-policy/)において規範的であり、もう一方の軸にある関連ルールも含みます——プールの事前ウォーム（pre-warm）はすべての既知のクラスを解決するため、そこで発見されたものが診断に届いてはなりません（届いてしまうと、同じプロジェクトがコールドキャッシュとウォームキャッシュで異なる報告をしてしまいます）。

`#drain_reporters`ペイロード内のすべての値は、Marshal可能（Marshal-clean）かつ`Ractor.shareable?`でなければなりません（MUST）── forkバックエンドはそれを`Marshal.dump`で送り返すため、そこでのraiseはファイルが解析された*後に*ワーカーを終了させてしまい、コーディネーターはインプロセスでその割り当て分を再解析して`pool-degraded`を報告することでしか吸収できなくなります。したがってソース位置は`(path, line, column)`プリミティブとして渡され、`_dump`を持たないC拡張オブジェクトである`RBS::Location`としては決して渡されません。`RbsExtended::Reporter`の記録メソッドはこの3つ組（triple）を取るため、呼び出し側がエントリーに位置（location）を入れることはできません（[#785](https://github.com/rigortype/rigor/issues/785)、[#805](https://github.com/rigortype/rigor/issues/805)）。重複排除も独立して同じ形状を必要とします: `RBS::Location`は同一の`RBS::Buffer`オブジェクト上の位置に対してのみ同値と比較され、各ワーカーは自身でパースを行うため、位置を運ぶエントリーをマージするコーディネーターはワーカーごとに1行を出力してしまうからです。

`#drain_reporters`ペイロードのどちらの半分も手作業で列挙されていません（[ADR-116](../../adr/116-hot-file-restructuring/) WD3、[#1195](https://github.com/rigortype/rigor/issues/1195)）。各レポーターは自身のストリームをスナップショットし（`#snapshot`）、コーディネーターはワーカーのコピーをレポーター自身の記録メソッド（`#absorb`）を通じて再生します；ペイロードが運ぶ実行レベルのファクトは`Runner::RunLevelFacts`が宣言する`:analysis`ファクトであり、コーディネーター側のパスが解析に用いた環境に適用するのと同じ`RunLevelFacts.drain`によって読み取られ、各ファクトが宣言するマージ規則によって畳み込まれます。セッションのドレインは1つの`Runner::WorkerPayload`としてまとめて受け渡されます ── fork子プロセスのペイロードファイル、Ractorワーカーの`:done`メッセージ、およびforkのデグレードパスにおける親セッションの回収 ── そのため、新しいストリームやファクトを追加しても変更されるのはそのレポーターや宣言だけであり、プールのマージ箇所は決して変更されません。

プラグインの`#prepare`は**構築時に一度**実行され、各ワーカーが最初の`#analyze`呼び出し前にウォームになるようにします。`prepare`からのraiseはすべて`#prepare_diagnostics`に捕捉され、ワーカーを中断する代わりにランナーがファイルごとのストリームと並べて顕在化させます。

`#drain_trust_refusals`は、セッションのプラグインが前回のドレイン以降に行った`Plugin::IoBoundary`トラストポリシー拒否をプラグインごとに報告します（[#1900](https://github.com/rigortype/rigor/issues/1900)）。他のドレインとは異なり、コーディネーターがドレインを合算するため、新しいものだけを報告します。最初のドレインは`#init`の後に始まります：すべてのレジストリが`#init`を実行し、コーディネーター側のレジストリはそれらの読み取りを自身で報告します。forkバックエンドは`#prepare`の後かつfork前に親セッションをドレインするため、親の境界を継承した子プロセスはprepare時の拒否を二重にカウントしません；各子プロセスはすべてのファイルの後にドレインし、コーディネーターはそれらのドレインをファイル順にマージし、死亡した子プロセスのスライスは親が再解析する際にファイルごとにドレインします。Ractorバックエンドは1つのワーカーのprepare拒否と各ファイルの拒否をファイル順にカウントできるよう、`#prepare`の後および各ファイルの後にドレインします。これらの順序付けにより、Ractorデグレードの後またはプラグインの`#init`がレジストリごとに異なる拒否をする場合を除き、最初に拒否されたパスが逐次実行と一致します；件数と行の有無はそれに関わらず一致します。

プールがワーカーをディスパッチできない場合（`fork`がない、またはキャッシュストアなしのRactorバックエンド）、コーディネーター側のレジストリ上での解析にフォールバックします。そのレジストリの`#prepare`はプール化された事前パスによってスキップされるため、フォールバックはそれを ── 逐次事前パスが行うのと同様に環境構築の前に1回 ── 実行し、その行をストリームの先頭に置かなければなりません（**MUST**）。さもなければすべてのプラグインが未準備のまま解析し、そのprepare行およびprepare時の拒否が失われます（[#1900](https://github.com/rigortype/rigor/issues/1900)）。その行は逐次実行が置く場所（pre-eval行の前）ではなく、プールバックエンドがワーカーのprepare行を置く位置に配置されます：実行はそのファイル前ブロックを、フォールバックがまだ実行されていない解析前に組み立てるためです。

## 等価性契約

同一の`(configuration, cache_store, plugin_blueprints)`が与えられたとき、`paths.flat_map { |p| session.analyze(p) }`からのdiagnosticの多重集合に`#prepare_diagnostics`と排出されたレポーターのエントリーを加えたものは、`Rigor::Analysis::Runner#run`の出力の対応する部分集合と等しくなければなりません（MUST）。ただし深刻度プロファイルの再スタンプは除きます。セッションはこれを意図的に呼び出し側に委ねます。なぜならそれは実行ごとの集約的な関心事だからです（[深刻度解決](../../type-specification/diagnostic-policy/#severity-resolution)を参照）。これは、`rigor check`が報告する内容を変えることなく、ランナーがファイルをワーカー間でシャーディングできるようにする性質です。これはspecによって証明されています。

## Forkプールスライス

forkバックエンドはファイルリストを件数ではなく推定コストで最大`--workers`個のスライスに分割します（[#3513](https://github.com/rigortype/rigor/issues/3513)）: ファイルは`File.size`の大きい順に取り出され、それぞれがそれまでの合計バイト数が最も少ないスライスに入り、同点の場合はファイル順が保たれます; statできないファイルは0バイトとして数えられ、通常どおり解析されます。各スライスはファイル順に解析されますが、スライスはファイルリストの連続した区間ではないため、コーディネーターがマージするものは何であれスライス順に従ってはいけません。子プロセスは、各ファイルの後に各レポーターストリームの長さ、そのファイルの拒否ドレイン、およびその解析中に最初に行われた実行スコープの登録（`disclose_once`、`emit_once`）を記録します（`WorkerPayload#file_marks`上の`Runner::ForkSlices::Marks`）。死亡した子プロセスのファイルは親上でファイル順に再解析され、同様にマークされます。コーディネーターは、すべての子プロセスと再解析のファイル前レポーターエントリーを再生し、次に各ファイルのエントリーをファイル順に、次に各回収時の残余を再生するため、レポーター行は逐次実行が記録するのと同じ順序で出力されます。拒否と先勝ち登録も同様にマージするため、保持される登録は最も早い登録ファイルが行ったものになります。パスをキーとする依存関係テーブル、解析読み取りテーブル、解析開示テーブル、およびエフェクトテーブルはファイル順にキー付けされます。
