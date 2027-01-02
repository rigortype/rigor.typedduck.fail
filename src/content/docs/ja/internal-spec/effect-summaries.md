---
title: "エフェクトサマリー — 収集と伝播"
description: "rigortype/rigor docs/internal-spec/effect-summaries.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/effect-summaries.md"
sourcePath: "docs/internal-spec/effect-summaries.md"
sourceSha: "7bc66d537f6236724854b4ca4a2935078d24c61beb7fb896d67b8e349165216c"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト**。Rigorがエフェクトサマリーをどのように収集、伝播、チェック、スナップショット、およびキャッシュするかを規定します（[ADR-103](../../adr/103-effect-labels/)）。ラベル文法、包摂、共有レジストリ、レーン、および汚染原因は[`effect-labels.md`](../../type-specification/effect-labels/)で規範的です。

## 観測的収集と有効化

- **観測的不変条件:**ファイル解析中、収集はオンデマンドのメソッド走査を引き起こしたり、辞退された呼び出しを解決したり、`Scope`を変更したり、推論される型やdiagnosticに影響を与えたりしてはなりません（MUST NOT）（収集オフ時とバイト同一のdiagnosticストリームでゲートされます）。
- **遅延オペランド:**未進入のオペランド（`return`値、`yield`/`super`引数、式展開、splatオペランド）は、ファイルdiagnosticが存在した後に依存関係レコーダー内で実行全体レポーターを切り離し、戻り値メモ書き込みなしで型付けされます。
- **有効化:** `.rigor.yml`に`effects: false`と書かれていない限り有効です（真偽値ではなく存在。`effects: {}`で有効化）。`rigor lsp`は`effects.lsp: true`でない限りデフォルトでオフであり、`rigor effects`は収集を強制オンにします。`%a{rigor:v1:effect …}` / `%a{pure}`アノテーションが`effects: false`の下で収集を有効化することは決してありません。オフのとき、記録ガードは単一の整数読み取りに縮退します。

## 単位の同一性と配置

- **単位:** `Class#method`（インスタンス）、`Class.method`（シングルトン）、`<toplevel>#method`、`define_method(:literal)`（`Class#literal` / `Class.literal`）、`attr_*`リーダー（`∅`） / ライター（`writes-this`、シングルトン上では + `writes-global`）、および`view:<logical_name>`（テンプレート単位）。再オープンはユニオン（union）します。
- **配置:**レシーバーなしの`def`は字句的なデフォルトdefineeに束縛されます（`class << self`はシングルトンに切り替え）。`define_method` / `attr_*`は`self`に束縛されます。ネストされた`def` / リテラル`define_method`は新しい単位を開始し、ブロックリテラルは囲む単位に結合します。未配置の定義（`Class.new`ブロック、非`self`/`singleton_class`の`*_eval`、非定数`def obj.x`、`class << expr`）およびクラス本体は単位ではありません。

## 単位スキャンとカタログ

- **起点（行なし）:** **証明**レーンに`:catalogue` / `:construct`、**宣言**レーンに`:attribution` / `:envelope`を持つ`(what, source)`。スキャンは`xstring`（`io.process`）、`gvar`/`cvar`読み取り／書き込み（`define_method`書き込み外のフレームローカル`$~`/`$_`、`$!`、`$@`読み取りを除く）、`@ivar`書き込み（すべての書き込みがメモシェイプ（shape）に一致するとき`writes-this.memo`、クラス側では`writes-global`）、`alias`/`undef`/`define_method`（`writes-global`）、変更呼び出し、`super`エッジ、レシーバークラス射影（ユニオンはすべての非`nil`アームが一致するときに限り射影）、汚染（`dynamic-receiver`、`dynamic-send`、`opaque-callable`、`unresolved-self-call`、`unresolved-super`、`unevaluated-call`、`unknown-ownership`、`collector-error`、`plugin-attribution`、`template-not-analysed`）、および`unclaimed`ビット（`rigor sig-gen`専用。`exhaustive`やdiagnosticには決して影響しない）を記録します。
- **変更呼び出しの所有権:** `self`/`@ivar`/暗黙 → `writes-this`（シングルトン上では`writes-global`）、`@@cvar` → `writes-global`、パラメータ（または露出した`*rest`/`**opts`） → `writes-args`、証明可能にフレーム所有のローカル／確保または未露出の`*rest`/`**opts` → ラベルなし、それ以外 → `unknown-ownership`汚染。証明不能な所有権は、証明されたラベルを捏造するのではなく汚染しなければなりません（MUST）。
- **カタログ（`data/effects/core.yml`）:**行は`why:`付きの上界です（`∅`であってかまいません）。リスト済みクラスは`defaults:`姿勢（posture）にフォールバックします（`value` → `∅`、世界姿勢 → 姿勢ラベル。リスト外クラスは何も出力せず汚染もしません）。姿勢は暗黙的self/`self.`呼び出し、名前のない`Dynamic`レシーバー、または`send`/`call`に対して答えてはなりません（MUST NOT）。引数リテラルによるナローイング（narrowing）ハンドラ（`kernel_open`、`file_open`、`pathname_open`、`time_new`、`random_new`、`uri_open`、`sql_verb`、`path_resolution`）は行の上界に縮退します。
- **`purity:`の禁止:** `data/builtins/`の`purity:`をエフェクトソースとして読み取ってはなりません（MUST NOT）。

## マージと伝播

- **ファイルごとの収集:** `FileCollection`は1パスで結合的かつ可換にマージします（`O(files + methods)`）。
- **エッジ解決:**
  1. レシーバークラス、インスタンス`includes`、およびスーパークラスを辿り（ステップ1は`unclaimed`を確定）、次にプロジェクトサブクラスオーバーライドを結合します（ステップ2、閉世界）。未解決の通常エッジはドロップされます（汚染されません）。
  2. シングルトン`new`は`#initialize`に解決します（`def self.new`を優先、`OPAQUE_ANCESTOR`を辞退、定数レシーバー上のサブクラス結合をドロップ、`foreign_self`でない限り`writes-this`を局所化）。`Object`/`BasicObject`まで`#initialize`がない閉じたプロジェクトクラスは空のエフェクトで宣言済み（claimed）になります。
  3. `super`エッジは囲むクラスの上から開始し、サブクラスを結合することは決してなく、ミス時に`unresolved-super`を汚染します。
- **不動点:**有限集合（`proven`、`undischarged`、`declared`、`causes`、および論理積`exhaustive`、`unclaimed`）上の単調ソート済みワークリスト。レンダリング時はすでに`proven`にある`declared`ラベルを除去します。

## エンベロープ、リスコフ、およびプラグイン

- **プロジェクト対外部エンベロープ:**プロジェクト`.rbs`と`virtual_rbs`はチェック用に直接パースされ（`EnvelopeCheck`: メソッドごと > クラスレベル > `effects.envelopes:`最初一致設定）、キャッシュされた`<cached>`位置やgem RBSがプロジェクトメソッドを境界付けることは決してありません。`LiskovCheck`は生のメソッドごとのアノテーションと解決済みスーパークラスに対して`effect.liskov-widened`を出力します。`EnvelopeIndex`は呼び出しサイトの`declared`インポートと`dynamic-receiver`/`unresolved-self-call`の免責のために構築済み環境メソッドアノテーションを読み取ります。`effect.unknown-label`は`effects.check`配下で`EnvelopePass`に相乗りし、`effect.annotations-unchecked`は廃止されました（互換性のため`ALL_RULES`に保持）。
- **ポリシーによる免責（`effects.tolerated:`）:**いずれかのラベルが許容されている起点を免責します（`EnvelopeCheck`は`--no-tolerated-effects`でない限り`undischarged`を読み取ります）。
- **プラグインと設定帰属:** [`Manifest`](../plugin/#rigorpluginmanifest)のエフェクトフィールドはプロセスごとに1回`PluginFacts`へコンパイルされます（`effects: false`のときは遅延。エフェクトスキャン中にプラグインコードは実行されません）。`discharge: true`を持つファーストパーティのバンドル済みプラグインは`dynamic-receiver`、`unresolved-self-call`、および所有権を境界付け、サードパーティの主張と`effects.attribution:`は`declared`バンドル + `plugin-attribution`汚染を追加します。`EffectEnvelopePass`は`analysis.run-diagnostics`の外側で実行されます。

## スナップショット、障害分離、およびキャッシング

- **スナップショットドキュメント:** `schema`、`rigor`、`vocabulary`、`config_digest`（`effects.lsp`を除く）、`methods:`（直接）、および`reach:`（グロブまたは`EntryPoints`プリセットからの推移的閉包）を持つ手書きのJSON互換YAML。自明、汚染のみ、または`attr-writer`のみのときはデフォルトで省略されます（`--full`はすべての行を保持）。
- **判定と説明:** `SnapshotDiff`は`symmetric`（任意のイベント）または`additions`（`symbol-added`、`label-added`、`declared-added`、`exhaustive-lost`、`regeneration`、`missing-snapshot`）をチェックし、`--strict-tolerated` / `--no-tolerated-effects`でない限り起点ごとの許容を適用します。`rigor effects explain`は最短パスBFSを実行し、ドリフト位置は行を遅延パースします。
- **障害分離:**単位スキャンエラー → 非網羅単位 + `collector-error`、ファイルエラー → 空の`failed?`ファイル収集、伝播エラー → 空テーブル。
- **キャッシングと並列性:** `Effects::Identity`はdiagnosticキャッシュキーから独立して`analysis.run-effects-table`、`analysis.run-effects`、および`IncrementalSnapshot#effect_collections`をキー付けします（`effects:`は`Configuration#to_h`から省略）。収集実行は利用可能なとき`fork`プールに固定され、それ以外は逐次に縮退します。
