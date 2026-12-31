---
title: "`rigor lsp`: 言語サーバー"
description: "rigortype/rigor docs/internal-spec/language-server.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/language-server.md"
sourcePath: "docs/internal-spec/language-server.md"
sourceSha: "61e3476875610893bc441769c305e6105d6d06de0eed8dccd3eaf27ec1f4a248"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-26T05:31:39+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実装に対して拘束力あり**。`rigor lsp`の規範的契約: 位置（#2795）、リクエスト順序とキャンセル（#3493）、リクエストスコープ（#3493）、位置インデックスキャッシュ（#3493）、エディタでのエフェクト（#3665）、エディタ設定（#2726）、インレイヒント（#2727）、コードアクション（#2728）、定義（#143）、参照（#3567）、およびリネーム（#2730）。関連ドキュメント: [`docs/design/20260517-language-server.md`](../../design/20260517-language-server/)、[ADR-19](../../adr/19-language-server-packaging/)、および[マニュアル第9章](../../manual/09-editor-integration/)。この挙動を変更する場合は、同じプルリクエストでこのページを更新しなければなりません（MUST）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。「サーバー」は`rigor lsp`プロセスを意味します。

## 位置

サーバーは`positionEncoding: "utf-16"`を宣言します。送信（診断、ホバー範囲、ドキュメントシンボル、選択範囲、インレイヒント、テキスト編集）および読み取りするすべての`character`はUTF-16コード単位で数えなければなりません（MUST）。Rigorの内部列番号はバイト列のまま保持され、サーバーは境界で`LineIndex`を介して変換します:

- **ソーステキスト:**位置はその列番号が計算されたテキストに対して変換されなければなりません（MUST）（公開される診断は解析バイト列に対してであり、後のバッファ編集に対してではありません）。クライアント送信バッファはマジックコメントにかかわらず常にUTF-8です。プロジェクト全体のディスク読み取りは、マジックコメントが宣言するエンコーディング（`Shift_JIS`は`cp932`として読み取り）でのデコード結果が行末を除いてクライアントの行と同じUTF-16長を持つ場合に限りそのエンコーディングで変換し、それ以外はUTF-8として変換します。ディスク上の先頭のUTF-8 BOM（Prismが1行目でカウント）は0単位として数えます。
- **行末:** Prismが行を数えるとおり、行は`\n`で終わり、直前の`\r`は行の一部ではありません。
- **クランプと不正バイト:**行末を超えた列は行末にクランプしなければならず（MUST）、文字の途中の列はその文字の先頭に切り捨てます。どちらも例外を送出しません。テキストのエンコーディングで不正なバイト列の極大不正部分（maximal subpart）は1単位として数えます（`String#scrub`に一致）。
- **診断:**診断は点範囲（`start == end`）です。

`rigor check`はバイト列を出力します。VS Code拡張のcheckタスクは完了時に同じ規則（開いているドキュメントのテキストはクライアントのものとして扱う）を用いて変換します。contributed problem matcherは変換できません。

## リクエスト順序とキャンセル

サーバーは読み取った順序でメッセージを逐次処理し、リクエストの実行中に先読みしてキューイングされたメッセージを検査します（#3493）:

- **レスポンス:**すべてのリクエストはちょうど1つのレスポンスを受け取らなければならず（MUST）、通知（`didOpen`、`didChange`、`didSave`、`didClose`、`workspace/didChangeConfiguration`、…）はレスポンスを受け取らず、破棄や順序入れ替えなしに読み取った順序で実行されなければなりません（MUST）。
- **キャンセル:**キューイングされたリクエストに対する`$/cancelRequest`は実行を阻止し、到達時に`RequestCancelled`（`-32800`）を返さなければなりません（MUST）。実行中、回答済み、または未知のリクエストのキャンセルはno-opであり、`initialize`と`shutdown`は決してキャンセルされません。`$/cancelRequest`は`params`がIntegerまたはStringの`id`を持つオブジェクトである通知としてのみ消費され、それ以外は通常どおり処理されます（`id`付きで送信された場合は`MethodNotFound` `-32601`を返します）。
- **古い位置リクエスト:**後ろにそのドキュメントに対するキューイングされた`didChange`がある位置リクエスト（`hover`、`inlayHint`、`codeAction`、`signatureHelp`、`completion`、`documentSymbol`、`selectionRange`、`definition`、`prepareRename`、`rename`）は実行してはならず（MUST NOT）、`ContentModified`（`-32801`）を返してから`didChange`を適用します。
- **古いプロジェクトリクエスト:** `references`はその名前を綴るすべてのファイルを読み取るため、後ろに*いずれかの*ドキュメントに対する`didChange`がキューイングされている場合`ContentModified`（`-32801`）を返します（[ADR-136](../../adr/136-references-and-rename/) WD7）。`prepareRename`と`rename`はローカルのみをリネームする間は単一ドキュメント規則を維持します。
- **ライフサイクルと検証:**どちらの回答も初期化後に適用されます。`initialize`前および`shutdown`後の状態エラーは引き続き適用されます。`params.textDocument`がオブジェクトでないリクエストや`didChange`は§「不正な入力」に従います。

*実装:* `Rigor::LanguageServer::Loop`。*固定テスト:* `spec/rigor/language_server/loop_spec.rb` §「queued requests」。

## 不正な入力

不正な形式のメッセージによってセッションを終了してはなりません（MUST NOT）（#3521）。各ケースはSTDERRへのログ行とともに出力して応答または破棄され、読み取りが継続されます:

- **フレーミング:**ヘッダー行は`\r\n`または`\n`で終わります。`Content-Length`に一致する行全体（大文字・小文字区別なし、最後が有効）のみがカウントされます。本体はチャンク単位で読み取られるため、メモリは主張された長さではなく到着バイト数に追従します。`Content-Length`が欠落している場合は`ParseError`（`-32700`、`id: null`）を返し、フレーム化されていないバイト列や短い本体の残余は次のヘッダーブロックの先頭に付加され、最後の`Content-Length:`で再同期します。`Content-Length`より長い本体は次のヘッダーを消費し、そのフレームは失われます。

| 条件 | レスポンス / 挙動 |
| --- | --- |
| フレーム化された本体が不正なJSON | `ParseError`（`-32700`）、`id: null`（読み取り順）。 |
| 有効なJSON、非オブジェクト（配列／スカラー） | `InvalidRequest`（`-32600`）、`id: null`。 |
| `method`も`result`/`error`もないオブジェクト、またはオブジェクト／配列の`id` | `InvalidRequest`（`-32600`）、Integer/Stringなら`id`、そうでなければ`null`。 |
| レスポンス（`method`なしの`result`または`error`） | `id`にかかわらず決して応答しない。 |
| 欠落／非オブジェクトの`params`または必須メンバー（`textDocument`、`position`、`uri`、…） | リクエスト: `InvalidParams`（`-32602`）。通知: ログ出力して破棄。 |
| `textDocument.uri`判明後の適用不能な`didChange`（欠落／非配列／読み取り不能な`contentChanges`、欠落した`textDocument.version`、または適用例外） | 保持テキストを維持し、ドキュメントを非同期としてマーク（適用不能な範囲編集と同様）し、空の診断を公開。全テキスト変更または再オープンのみがマークを解除し、範囲編集は維持する。 |
| ハンドラ／プロバイダ内のその他の`StandardError`（例: String `context`やサーバーの不具合） | リクエスト: `InternalError`（`-32603`）。通知: 破棄。メソッド + バックトレース先頭をログ出力。 |

- **境界と終了:**メンバーチェックはオブジェクト構造で停止します（非Stringの`uri`や非Integerの`line`はプロバイダに渡され、プロバイダが応答するか`InternalError`を送出します）。非`StandardError`例外（シグナル、`exit`）およびレスポンス書き込み失敗は引き続きプロセスを終了させます。ヘッダーまたは本体内のEOFはスタックトレースなしでログ出力して終了します（`exit`が送信されなかった場合は`0`）。リーダー例外は先行メッセージが処理された後に送出されます。

*実装:* `Rigor::LanguageServer::FrameReader`、`Loop`（`#reject`、`#dispatch`）、`Server#param`。*固定テスト:* `spec/rigor/language_server/frame_reader_spec.rb`、`spec/rigor/language_server/loop_spec.rb` §「malformed input」。

## リクエストスコープ

型付けを行うリクエスト（`hover`、`inlayHint`、`codeAction`、`signatureHelp`、`completion`、`definition`、`references`）はリクエストスコープ内で実行されます（#3493）:

- **単一パース:**ディスカバリハンドルが名指す各ファイルは、1リクエストにつき高々1回しかパースされてはなりません（MUST）。
- **寿命:**ディスパッチ時に開かれ、リターンまたは例外送出時に閉じられ、スレッドローカルな実行スコープのダイジェスト、stat、およびリゾルバのメモをすべて解放します。リクエストをまたいで生き残るのは§「位置インデックスキャッシュ」と`WorldWatch`のstat記録（現在のstatに対して再検証）のみであり、バッファバージョンをまたいでパースが再利用されることはありません。
- **等価性:**回答は`rigor check`と一致しなければならず（MUST）、異なるのはリゾルバがコンパクトな`class Outer::Flat`内の`def`の`Module.nesting`を再水和する箇所のみです（もはや`Outer`の定数を読み取りません）。
- **検証と保留:** `cache.validation`を運びます（`digest`はすべての鮮度チェックで再ハッシュ）。保留されたリクエスト（`RequestCancelled`、`ContentModified`）はスコープを開きません。

*実装:* `Rigor::LanguageServer::RequestScope`（`Server#dispatch`経由）。*固定テスト:* `spec/rigor/language_server/request_scope_spec.rb`。

## 位置インデックスキャッシュ

サーバーは開いているドキュメントごとに現在のバッファパース（`parse_for(path, entry)`）と型付け済みスコープインデックス（`with_scope_index(path, entry)`）をキャッシュします（[ADR-134](../../adr/134-read-ledger/) WD7、ティア1）:

- **基準とキー付け:**キャッシュされた回答は[ADR-87](../../adr/87-null-build-floor/)のstat前提の下で非キャッシュ実行と一致しなければなりません（MUST）。スロットはバッファエントリーの同一性（`didOpen`/`didChange`ごとに新しいエントリー）でキー付けされ、URI、バージョン、世代では決してキー付けされません。
- **ワールドトークン（`ProjectContext#world_token`、`WorldToken`）:**同一性で`Environment`とプロジェクトスキャンを比較し、設定内容、`effects:`同一性、`effects_mode`（§「エディタでのエフェクト」）、およびフォールド順の設定済みファイル内容ダイジェストを比較します。プラグイン読み取りはトークンではなくスロットのレシートに置かれます。コンシューマーは独自キーを組み立てるのではなくトークンを比較しなければなりません（MUST）。未保存の他バッファは、required-feature集合を動かさない限り入力になりません（[ADR-124](../../adr/124-editor-publish-cross-file-discovery/) WD2）。
- **ワールド再検証:** `workspace/didChangeWatchedFiles`なしでリクエストスコープごとに1回（最初のトークン読み取りまたは`ProjectContext#fold_view_for`時）チェックされます（#3634）: 設定済みファイルとシグネチャファイルを再リストし（stat検証）、`Plugin::IoBoundary`行を検証します。変更があればワールドをリセットして再構築します。構築済みワールドの一部のみがチェックされ、`Plugin::IoBoundary`外の読み取りはカバーされません。
- **ディレクトリリストと鮮度:**一致したリスト（設定済みパス、シグネチャルート、プラグイン`**/` + 1名前パターン）はリスト前に取得した走査済みディレクトリの`(inode, mtime, ctime)`を格納し、`mtime`と`ctime`の両方が取得時刻より1秒以上前の場合（#1586）かつ`cache.validation: digest`でない場合にのみ信頼されます。シグネチャファイル、プラグイン読み取りファイル、`:stat`行は毎リクエストstatチェックされ、他のプラグイン行パターンは毎リクエスト完全に検証されます。設定済みファイルとシグネチャのダイジェストはADR-87 statパックを使用します（安定 -> `File::Stat`、移動／競合 -> 再ハッシュ、`digest`モード -> 常に再ハッシュ）。#1586が修正されるまで、整秒のmtimeはファイルごとに信頼されません: 設定済みファイル、シグネチャファイル、またはプラグイン読み取りファイルは再ハッシュされ、定義へ移動のファイルごとファクトとrequired-featuresスキャンはそれを再読込し、時刻とプロジェクトスキャンの構築の間に1整秒以上の差がないファイルを列挙する`:stat`リスト行は古くなったとみなされます（その構築より後の変更時刻はchange timeのみで判定されます）。
- **粗粒度レシート:**トークンが動くとミスして再構築します（ワールド差分なし）。レシートは構築と後の読み取りからファイル／比較器（comparator）またはリストごとに最も早い`Plugin::IoBoundary`行を保持し、古い行があるとミスになります。
- **スコープ、保持、スレッド:**リクエストスコープ内でのみ構築／読み取りされます。開いているドキュメントごとに1スロット（現在のバッファのみ）を保持し、クローズ／変更時にドロップされ、上限は`PositionIndexCache::MAX_ENTRIES`（LRU）です。新しいトークンまたはワールドリセットはすべてのインデックスをドロップします（パースは残ります）。ディスパッチスレッド上でシングルスレッドであり、バックグラウンドのリセットは`WorldEpoch`を進め、ディスパッチスレッドが次のキャッシュエントリー時に適用します。
- **エポックゲート付きワールド構築（#3731、#3730）:**遅延ワールドフィールド（required features／シグネチャ記録を伴う環境、プロジェクトスキャン、ワールドキー、設定済みファイルリスト／実パス／ディスカバリバンドル、required-featureスキャン、保存ラウンドのインクリメンタルセッション。キャッシュストアは保存ラウンドリセットによってのみドロップ）は`WorldEpoch`ごとに1回構築されます。エポックはリセットおよび設定/`effects:`/`effects_mode`変更時に進みます。リーダーは進行中の現在エポック構築を待機し（fork済み／死亡スレッドを除く）、古いエポックの構築は何もインストールしません。同時生成されたフィールドはアトミックにインストールされ、ワールドキーが最初に取得されます。
- **フォールドとリクエスト使用:**更新されたディスカバリバンドルはコンテキストバンドルを置き換えます（バッファ自身のファイルはディスクバンドルを保持）。`PositionIndex#fold`はシードされたフォールド（テーブル、バンドル、コンパクトヘッダーリネーム）を運ぶため、キャッシュリーダーは再フォールドしません:
  - `hover`、`inlayHint`、`completion`、`signatureHelp`: インデックスを読み取る（センチネルが挿入された`completion`/`signatureHelp`のパースは非キャッシュで型付け）。
  - `definition`: パースを読み取り、型付けレーンがインデックスを読み取る（§「型付けレーン」）。
  - `documentSymbol`、`selectionRange`、`foldingRange`: パースを読み取る。
  - `rename`: パスなしのバイナリとしてバイト列をパースし、どちらも読み取らない。

*実装:* `PositionIndexCache`、`WorldWatch`、`WorldToken`、`WorldWatch::Inputs`、`WorldWatch::TreeSurvey`、`WorldEpoch`（`ProjectContext`経由）。*固定テスト:* `position_index_cache_spec.rb`、`world_revalidation_spec.rb`、`world_epoch_spec.rb`、`project_context_spec.rb` §「world builds racing a reset」。

## エディタでのエフェクト

サーバーは`Configuration#for_editor`で解析します: `effects:`に`lsp: true`と書かれていない限りエフェクト収集はオフです（[ADR-103](../../adr/103-effect-labels/) WD16項目4。保存ラウンドの設定再読み込みを含む）。`effects_written?`は引き続きプロジェクトに対して応答します。`effects.lsp`はエフェクトキャッシュ同一性とスナップショット`config_digest`から除外されますが、`Configuration#effects_mode`（エディタが収集するか、および`for_editor`がプロジェクト収集を抑制したか）は再ベースライン（baseline）キーと`WorldToken`に含まれるため、`effects.lsp`または`effects: false`を切り替えると再ベースラインされます。抑制時、`effect.*`診断は出力されません。

*実装:* `Rigor::Configuration#for_editor`（`ProjectContext`内）。*固定テスト:* `project_context_effects_spec.rb`、`project_context_spec.rb`、`position_index_cache_spec.rb`。

## エディタ設定

個人的なクライアント表示設定（共有される`.rigor.yml`とは別）。

### スコープ

エディタ設定は表示にのみ影響しなければならず（MUST）、解析、診断、キャッシュキー、解析入力には決して影響しません。

### 取得元

サーバーは`rigor`という1つのセクションを読み取ります:

- `initialize`の`initializationOptions`から（最初の公開で尊重）。
- `workspace/didChangeConfiguration`の`settings`から、セクション全体を置換（省略されたキーはデフォルトに戻り、`{}`をプッシュするEglotのようなクライアントは`initializationOptions`をリセット）。

ペイロードは`{ "rigor": { ... } }`または`{ ... }`であってかまいません（MAY）。`{}` / `{ "rigor": {} }`はデフォルトを与え、`null` / `{ "rigor": null }`は現在の設定を不変に保ちます。`initialize`前の通知は拒否されます。有効な`didChangeConfiguration`ごとにプロジェクトコンテキスト（project context）が無効化され、開いているすべてのドキュメントが再公開されます。

### 受け付けるキー

| キー | 型 | デフォルト | 効果 |
| --- | --- | --- | --- |
| `diagnostics.minimumSeverity` | `"error"`、`"warning"`、`"info"`、`"hint"` | `"hint"` | このLSP重大度未満の診断を省略。すべて省略された場合も既存マーカーがクリアされるよう空リストを公開。 |
| `inlayHints` | オブジェクト（種類 -> Boolean） | `{}` | 各[インレイヒントの種類](#インレイヒント)を切り替え。省略された種類はデフォルトでオン。未知の種類名はログ出力せず保持。 |

ホバー詳細度キーはありません（ホバーは1形式のみ）。

### 適用されないもの

未知のキーや誤った型の値は無視され（現在の値を保持。非オブジェクトペイロード／セクションはすべての設定を保持）、STDERRにログ出力され（`rigor-lsp: ignoring ...`）、エラーを返すことは決してありません（MUST）。

### プロジェクト設定の優先

プロジェクトの`.rigor.yml` `lsp.inlay_hints`（`variable_types`、`block_parameter_types`、`return_types`、`parameter_names`、デフォルト`true`）は種類を強制オフ（`false`）にでき、エディタ設定で再有効化はできません。エディタ設定はプロジェクトがオンのままにしているものを無効化できます。最後にロードされたプロジェクト設定を使用して、すべてのインレイヒントリクエストで`Rigor::LanguageServer::EditorSettings.effective`経由でマージされます。サーバーは未マージのエディタ設定を保持するため、`.rigor.yml`で種類を再有効化するとエディタの最後の設定が復元されます。*固定テスト:* `spec/rigor/language_server/server_spec.rb` §「inlay hints」。

## インレイヒント

`textDocument/inlayHint`（#2727）は推論された型とパラメータ名を表示します。保留されたヒントがより弱いヒントで置き換えられることは決してありません。

- **スコープとエラー:**ホバーのプロジェクトコンテキストを使用して開いているバッファ上で応答し、UTF-16位置で`range`内（両端含む）のヒントのみを返します。未開封、非同期、パース不能、または全種類オフの場合は`[]`を返します（エラーではない）。
- **型ラベル:** `Dynamic`（`untyped`）、`Dynamic`を含む任意の型、`top`、`bot`では保留されます。`nil`を隠すことは決してありません。3つを超える非`nil`メンバーを持つユニオン（union）は最初の3つ + `| …`（存在する場合は + `| nil`）に切り詰められます。100文字を超えるラベルは末尾の`?`、`| nil`、`| nil)`を保持して`…`で切り詰められます（必要に応じてまず`nil`を最後に移動）。それ以外はホバーと同じ形式でフォーマットされます。
- **ループとブロック:**
  - `while`、`until`、`for`、ブロック、またはラムダ内部（深さ問わず）: 値精密な型（`nil`を含むリテラル、有界の整数／浮動小数点範囲、またはそれらを含む型）に対して`variableTypes`と`blockParameterTypes`を保留します。クラス型は引き続き表示され、より広い型での代替は行われません。
  - 同じローカルスコープ（`def`、`class`、`module`、ファイル）内の`for`の後: 値精密な`variableTypes`を保留し、`for`を含む`def`は値精密な`returnTypes`を保留します（#3343）。
  - 暗黙的レシーバー`Kernel#loop`ブロック内部（深さ問わず）: クラス型を含めすべての`variableTypes`と`blockParameterTypes`を保留します（#2925）。
  - *既知の制限:*ブロック内で別のクラスに再束縛されたクラス型が誤って表示されることがあります（#1220）。

| 種類 | 場所 | ラベル | 保留される条件 |
| --- | --- | --- | --- |
| `variableTypes` | スコープ（`def`、`class`、`module`、ファイル）での最初の束縛時のローカル名の後 | `: T`（ホバー / `rigor type-of`と同様） | 右辺がリテラル（数値、文字列、シンボル、正規表現、`true`/`false`/`nil`、配列、ハッシュ、範囲、ラムダ）、定数上の`X.new`、いずれかの単項`+`/`-`または`.dup`コピー、またはいずれかで終わる連鎖代入。あるいはローカルが再代入、演算子代入（`+=`、`\|\|=`）、または多重代入、`rescue => e`、`for`、パターンで束縛。 |
| `blockParameterTypes` | ブロックの必須／任意パラメータの後 | `: T`（ブロック入口） | 番号付きパラメータおよび`it`。 |
| `returnTypes` | `def`パラメータリスト（なければ名前）の後 | `-> T`（`sig-gen`戻り値型（return type）の素のRBS消去（erasure）、括弧付きユニオン） | クラス／祖先上のRBSまたは行上／直上のrbs-inline（`#:` / `# @rbs`）で宣言済み。トップレベル`def`、非`self`上の`def`、または`initialize`。 |
| `parameterNames` | 位置引数の前 | `name:` | 位置引数が2つ未満、splatまたは`...`、引数が同名のローカル／呼び出し、レシーバーがRBS宣言を持つ単一クラスでない（`Dynamic`/ユニオン）、オーバーロードが不一致／名前なし／restに束縛、`send`/`public_send`/`__send__`、`[]`/`[]=`/ライター/演算子。キーワード／ブロック引数には一切ヒントを付けない。 |

- **デフォルトとリフレッシュ:**すべての種類はデフォルトでオンであり（#3493）、位置インデックスキャッシュから読み取ります。`didChangeConfiguration`または保存ラウンドの`.rigor.yml`再読み込み後に有効なオン種類が変化したとき、サーバーは`workspace.inlayHint.refreshSupport`を持つクライアントに`workspace/inlayHint/refresh`（#3493）を送信します（`initialize`時、no-op変更時、`shutdown`レスポンス後は決して送信しません。進行中の保存ラウンドのリフレッシュは`shutdown`レスポンス前に送出）。レスポンスは読み取られず、送信失敗はログ出力して引き続き診断を公開します。

*実装:* `Rigor::LanguageServer::InlayHintProvider`、`InlayHintRefresh`、`Rigor::SigGen::InferredReturn`（`sig-gen`のエイリアス畳み込み／`::`修飾なし）。*固定テスト:* `inlay_hint_provider_spec.rb`、`inlay_hint_refresh_spec.rb`。

## コードアクション

`textDocument/codeAction`（#2728）は`context.only`でフィルタされた`quickfix`（抑制、ルールドキュメント）と`refactor.rewrite`（推論シグネチャ）を提供します。クイックフィックスは`source: "rigor"`と文字列`code`（`Diagnostic#qualified_rule`、プラグインでは`plugin.<id>.<rule>`）を持つ`context.diagnostics`に対してのみ動作します。

### 抑制

最後に公開された診断バージョンに対する1つのバージョン付き`TextDocumentEdit`を持つ`WorkspaceEdit`。バッファバージョンが異なる、クライアントに`workspace.workspaceEdit.documentChanges`がない、非`.rb`、またはパース不能な場合は保留されます。ソース内抑制可能なルール（組み込みチェックルール、`pre-eval.*`、`plugin.<id>.<rule>`）に対してのみ提供され、実行レベルルール（`plugin_loader.*`、`rbs.coverage.*`、…）や`disable-next-line`には決して提供されません。位置はUTF-16です。

| アクション | タイトル | 編集 |
| --- | --- | --- |
| 行に対して | `Suppress <rule> on this line` | 診断の開始行に、`\n`/`\r\n`の前に`  # rigor:disable <rule>`（末尾空白の後はスペース1つ減）を追記、または既存の`# rigor:disable`マーカーに` <rule>` / `, <rule>`を追記。 |
| ファイルに対して | `Suppress <rule> in this file` | 存在すれば最初の`# rigor:disable-file`に追記。なければ最初の行の行末を用いてBOM（U+FEFF）、シバン、先頭マジックコメント（`frozen_string_literal`、`encoding`、`typed`、…）の後に`# rigor:disable-file <rule>`を挿入。 |

（line, rule）ごとおよび（file, rule）ごとに高々1回提供され、マーカーがすでにそのルールを列挙している場合は省略されます。行が複数行リテラル／ヒアドキュメント本体／`\`継続／`=begin`..`=end`内部で終わる（`NEWLINE`/`IGNORED_NEWLINE`でない）、`__END__`以降にある、または非`# rigor:disable`コメント（`foo # note`、`#:`、`disable-file`、`disable-next-line`）で終わる場合、行アクションは保留されます（ファイルアクションは引き続き提供）。ヒアドキュメントの開始行は引き続き受け付けます。

*受け入れ基準:*編集を適用すると診断が消え、`suppression.*`診断が追加されない。*固定テスト:* `code_action_provider_spec.rb`、`suppression_edits_spec.rb`。

### ルールのドキュメント

`Analysis::RuleCatalog.documentation_url`を持つ診断（組み込みルール）に対して、`[rule_id]`で`rigor.server.openRuleDocumentation`を実行する`Open the documentation for <rule>`を提供します。`workspace/executeCommand`は`null`を返し、`window.showDocument.support`があれば`window/showDocument`（`external: true`）、なければ`window/showMessage`（Info）を送信します。未知のコマンドまたはドキュメントのないルールは`InvalidParams`を返します。マルチフォルダークライアントはコマンドを1回登録します（`editors/vscode/src/serverCommands.ts`）。

*実装:* `CodeActionProvider`、`SuppressionEdits`。*固定テスト:* `server_spec.rb` §「code actions」。

### 推論されたシグネチャの書き込み

未宣言の`def`に対して、`refactor.rewrite`種類の`Write the inferred signature of <Class>#<method> to <target>`（特異メソッドでは`<Class>.<method>`、相対`<target>`）を提供します。`SigGen::Generator`（プロジェクト設定付きの単一ファイル`rigor sig-gen <file>`）と`SigGen::Writer`のdry-runマージを使用し、RBSを直接レンダリングすることは決してありません。

- **提供される条件**（`range`が触れるすべての`def`）: `self`上またはレシーバーなし、インスタンス`initialize`でない。行／直上にrbs-inline（`#:` / `# @rbs`）がない。`sig-gen`が`new-method`に分類しアノテーション行なしで出力する（private/protected、`untyped`戻り値、トップレベル`def`、未知レシーバーブロック`def`を除外。`Struct.new do`はsig-genに従い、`Class.new do`は何も出力しない）。
- **保留される条件:** `context.only`が不在または`refactor`/`refactor.rewrite`を欠く、`context.triggerKind == 2`（`Automatic`）、バッファバージョン != 最後に公開された診断バージョン、バッファ != ディスク、または構文エラー、`Configuration#effects_written?`がtrue、クライアントが`documentChanges`と`changeAnnotationSupport`を欠く。
- **ターゲットと編集:**
  - 存在しないターゲット: `CreateFile`（`overwrite: false`、`ignoreIfExists: false`）+ 先頭への全挿入（クライアントに`resourceOperations: ["create"]`がない場合は保留）。
  - 既存のターゲット: ターゲットの`\r\n`/`\n`に合わせて、マージ挿入点の手前に新しい行を1回挿入。不正なUTF-8/RBS、変更なし、または非挿入差分がある場合は保留。開いているターゲットは開いているバージョンで編集され（ディスクと異なる場合は保留）、未開封は`version: null`を使用。
  - クラスシェル: そのメソッドが必要とするシェル（祖先または参照されるクラス）のみを保持。
- **プレビュー:**すべての編集は変更アノテーション`rigor.writeSignature`（`Write the inferred signature`、`needsConfirmation: true`、説明 = メソッド行）を運びます。

*受け入れ基準:*挿入された行が`rigor sig-gen --print <file>`と等しく、`rigor check`がクリーンで`rbs validate`が通ること。*コスト:*リクエストごとに`ProjectEnvironment.build`を実行（設定済みファイルにはウォームディスカバリテーブルを再利用）。*実装:* `SignatureAction`、`TextInsertion`。*固定テスト:* `signature_action_spec.rb`、`code_action_provider_spec.rb`。

## 定義

`textDocument/definition`（#143）はサーバーが責任を持てるすべての場所、または`null`を返します（[ADR-119](../../adr/119-discovery-fact-certainty/) §「Amendment 2026-12-02」）。RBSおよびメンバーサイトはまだ読み取られないため、それを必要とする集合は`rbs_site_unavailable`または`site_unrecoverable`を返します。

### 回答

- **形式と完全性:** `textDocument.definition.linkSupport`があれば`LocationLink[]`、なければ`Location[]`。拒否は`null`。回答はすべての候補のすべてのサイトを上限なし・選択なしで保持し、パス次いでオフセットでソートしなければなりません（MUST）（スーパークラス節を持つクラス／モジュールヘッダーが先）。
- **汚染と閉包性:**汚染された候補集合は最初のヒットだけで応答してはならず（MUST NOT）（#3662）、もっともらしいすべての候補（名前を記録するチェーンエントリー + インスタンス側でそれを記録するチェーン外プロジェクトモジュール）を含みます。`Reflection.method_definers`は`known?`と`closed?`を報告し、`definition`は`closed?`にかかわらず応答する一方、編集機能は`closed?`を要求します。
- **フォールド再利用:** `ProjectContext#fold_view_for`と`Reflection::DefinitionSites.for_fold`（[`reflection.md`](../reflection/)）を使用します。バンドルのために2度フォールドしてはならず（MUST NOT）、フォールドが読み取ったバイト列を渡さなければなりません（MUST）。
- **拒否とログ:**すべての`null`はSTDERRに理由を名指しして1行でログ出力しなければなりません（MUST）。理由は閉じたリストです: `no_target`、`syntax_error`、`buffer_unsynced`、`implicit_local`、`opaque_receiver`、`unknown_self`、`chain_truncated`、`stray_copy`、`singleton_hook`、`external_unknown`、`unsettled_no_definer`、`no_definer`、`refined`、`site_unrecoverable`、`target_moved`、`rbs_site_unavailable`、`generated`。
- **スコープとオーバーライド:**リクエストスコープ（§「リクエストスコープ」）内の位置リクエスト（§「リクエスト順序とキャンセル」）。メソッドの回答は静的クラス（暗黙的selfは囲む`def`所有者、それ以外はレシーバー型のクラス）から始まり、レシーバーがプロジェクトのサブクラス／インクルーダー／エクステンダーになりうる箇所（`self`、または厳密なクラスでないレシーバー）でオーバーライドを広げ、開いている場合は拒否します（§「オーバーライド」、#3701）。

### 位置

- 同じバイト列（開いていれば開いているバッファ、そうでなければディスク）上の`LineIndex`経由でUTF-16に変換されたバイト範囲 + SHA-256。ダイジェストはパースされたバイト列（`Cache::FileDigest.hexdigest`）から計算しなければならず（MUST）、パスでメモ化してはなりません。
- `def`サイトはノードID + 名前 + ソースフィンガープリント + 字句的ネストで一致します（名前フォールバックなし）。ファイルの`def`サイト = ハンドルノード + 一致するすべての`def`行。ハンドルがその名前の`def`を名指しし、スロットがpossibleでもcontestedでもない場合にのみ完全となります（そうでなければメンバーリーダーが供給するか`site_unrecoverable`）。
- 寄与するいずれかのファイルからサイトが欠落している場合 -> `null`（`site_unrecoverable`または`target_moved`）。
- 位置を永続化したり、ディスカバリテーブル／シードバンドル／キャッシュキーに追加したり、初出／プロジェクト全体のdefノードスロットを読み取ったりしてはなりません（MUST NOT）。
- RBSサイトはディスク上の現在の`.rbs`ファイルをパースしなければなりません（MUST）（ロード済み環境、合成/`virtual:`バッファ、存在しないパスは決して不可）。

### ターゲット

| カーソル下 | 回答 |
| --- | --- |
| ローカル変数、パラメータ、ブロックパラメータ | その宣言（フォールド／型付けなし）。暗黙の`it`（ノード種別による）／番号付きパラメータ: `implicit_local`。 |
| プロジェクトのクラス／モジュールを名指す定数、`class`/`module`ヘッダー | 全ファイルにわたるそれを宣言するすべてのヘッダーと定数書き込み。 |
| RBSのみが宣言する定数 | その型名のすべてのRBS宣言。 |
| 値定数、`self`上のリテラル`const_set` | すべての書き込み。 |
| メソッド呼び出しの名前 | その候補集合のサイト（下記）。 |
| `def`の名前 | その`def`、および完全な場合はそのキーの他の`def`。 |
| `Foo.new` | 解決されればプロジェクト`self.new`、そうでなければ`initialize`、そうでなければクラス自身のサイト。 |
| その他すべて | `no_target`。 |

レシーバーのクラス／側は型から来ます（ホバーがマップするとおり）。ユニオンはメンバーの和集合を返します（いずれかのメンバーの拒否はリクエストを拒否）。`Dynamic`、`top`、`bot`、インターセクション、またはそれらを保持するユニオン -> `opaque_receiver`（§「型付けレーン」のフォールバックソースからのレシーバーも同様）。未知の`self` / `class << self` -> `unknown_self`。自己extendまたは`module_function`モジュールの`def`内の暗黙的self呼び出しはインスタンス側とシングルトン側の和集合を返します。

### ローカル

`Reflection::LocalBinding`によってバッファのPrismツリーから解決されます:

- **スコープ:** Prism `depth`ごとに束縛（プログラム、`def`、`class`/`module`/`class << x`、ブロック、ラムダ）。ブロックから外側ローカルへの書き込みは外側宣言を返し、ブロックパラメータはシャドウし、`def`/`class`本体は外側ローカルを見ません（`no_target`）。`def`レシーバーと`class`スーパークラスは外側スコープで読み取ります。
- **宣言:**最小ソース順の宣言的出現（パラメータ、ブロックローカル`|;x|`、書き込み、演算子書き込み、多重/`for`/rescue/パターン/左辺リテラル`=~`キャプチャ。パーサ順と異なるのはヒアドキュメント式展開のみ）。`^x`はピン留めされた束縛を読み取ります。名前付き正規表現キャプチャは一意の`(?<x>` / `(?'x'`テキスト一致にフォールバックし、なければ正規表現全体。
- **特殊:** `...`引数 -> `...`パラメータ。無名`*`/`**`/`&`パラメータ -> 自身。無名引数 / `**nil` -> `no_target`。暗黙の`it` / 番号付きパラメータ -> `implicit_local`（`it`という名前のローカル -> 自身）。`local_variable_set`シンボル、`eval`のみの名前、または文字列 -> `no_target`。スコープ内の`binding`/`eval`はPrism宣言をブロックしません。
- **カーソルと範囲:**識別子直後のカーソルもカウント（無名`*`/`**`/`&`/`...`の後ろは不可）。`Location.range` / `targetSelectionRange` = 宣言された名前、`targetRange` = 宣言ノード全体、`originSelectionRange` = カーソル下の名前。
- **エラーとログ:**未開／非同期 -> `buffer_unsynced`、パースエラー -> `syntax_error`。ログ: `definition: null (<reason>) for <uri>`。

### メソッドの候補

`(class, side, name)`に対して:

1. **ヒット:**名前を記録する最初の解決チェーンエントリー（およびpossibleな間の後続エントリー。未解消順序マーク下では全エントリー。リテラル`undef`/`remove_method`/`undef_method`で除去するエントリーは通り越して尋ねる）。
2. **ブロック定義:**ターゲット側上の`included`/`prepended`/`class_methods`ブロック内のプロジェクト`def`（#3606）。
3. **無名ミックスイン:**チェーン上の無名ミックスインマークまたはミックスインフック下で、名前を記録するすべてのチェーン外プロジェクトモジュール。
4. **オブジェクト拡張:** `extend`に渡された、またはオブジェクトのシングルトンクラスにprependされ、名前を記録するプロジェクトモジュール。
5. **無所属定義:**その名前の所有者のない`def`（クラスの`def`内にネストされた`def`は、そのクラスがインスタンス側チェーンエントリーである場合のみ）。
6. **汚染下:**名前を記録するすべてのチェーンエントリーとすべてのチェーン外プロジェクトモジュール（インスタンス側）。
7. **外部:**最後のヒットの手前で答えうる外部エントリー（または順序マーク下のミックスイン間のどこでも）。

| 集合条件 | 回答 |
| --- | --- |
| チェーン切断、または迷子のシングルトンコピー | `chain_truncated`、`stray_copy` |
| 最後のヒットの手前にあるシングルトン側フックエッジ | `singleton_hook` |
| レシーバー／チェーン上で有効なリファインメント、または読み取り不能 | `refined` |
| RBS既知でもプロジェクト宣言でもない外部 | `external_unknown` |
| 非自明な直接本体文（定数書き込み、ネスト宣言、`extend ActiveSupport::Concern`、concernブロック以外）を持つプロジェクト宣言済み外部モジュール、または`extend`欠落 | `external_unknown` |
| ヒットなし + 未知ミックスインマーク | `unsettled_no_definer` |
| ヒットなし + 順序マークのみ | 名前を宣言する外部のRBS宣言。なければ`no_definer` |
| ヒットなし、外部なし、マークなし | `no_definer`（決して`method_missing`ではない） |
| それ以外 | 1–6のサイト + 名前を宣言する外部のRBS宣言（リテラルのないプラグイン／合成 -> `generated`） |

*既知の制限:*ディスカバリテーブル外のオープンエンドな動的シェイプ。証人残余（`g1`、`r3b`、`mp`）は[`inference-engine.md`](../inference-engine/)にカタログ化されています。

### レーン

- **ローカル:**ディスカバリフォールドを実行したりファイルを型付けしたりしてはなりません（MUST NOT）。
- **構文レーン:**定数、ヘッダー、`def`名、および所有された`def`内のブロックされていない暗黙的self呼び出しはファイルを型付けしてはなりません（MUST NOT）。
- **型付けレーン:**その他すべては`ProjectContext#with_scope_index`経由で1回バッファを型付けし、再フォールドせずに`PositionIndex#fold`を読み取ります。

### 構文レーン

カーソル位置でPrismツリーを読み取り、他では`ProjectContext#fold_view_for`を読み取ります。`ScopeIndexer.index`を呼び出してはなりません（MUST NOT）。

- **バッファ:**フォールドが読み取ったファイルにのみ応答（他: `def`名 -> `def`、その他すべて -> `no_target`）。
- **self呼び出しと両方の側:**自身と`def`の間にブロック／ラムダ／`class`／`module`／`class <<`がないレシーバーなし呼び出し（パラメータのデフォルト値もカウント）。無所属`def`は型付けレーンへ。自己extend / `module_function`モジュールは両方の側をユニオン（どちらかの側のエラーで拒否、どちらにも定義者がなければ`no_definer`）。
- **暗黙の末尾とヒットなし:** `Object`なしの`BasicObject`インスタンスでない限り暗黙の末尾（`Object`、`Kernel`、`BasicObject`、`Reflection.implicit_tail_definers`）が参加。末尾上のRBS -> `rbs_site_unavailable`、未知のスーパークラス -> `external_unknown`。ヒットなし -> `unsettled_no_definer` / `no_definer` / `rbs_site_unavailable` / `external_unknown`。
- **クラスマクロと動的マーク:**最初のヒットの手前で非定義者呼び出し（`delegate`、`alias_attribute`）内にメソッドを名指すプロジェクトエントリー -> `site_unrecoverable`。動的マーク（`Inference::DefinerCandidates.dynamic?`）を持つ最初のヒットまでのプロジェクトエントリー -> `site_unrecoverable`（最初のヒットの後ろは拒否しない）。
- **無所属`def`と行:** concernブロック`def`はターゲット側に参加、ネスト`def`は囲むクラスのインスタンス側に参加、`class << expr`のレシーバーなし`def`は`def expr.name`と同様にインスタンス側に参加。無所属行のある移動済みファイル -> `target_moved`、非`def`無所属行 -> `site_unrecoverable`。
- **リファインメント:**すべてのチェーンエントリー（全外部綴り、エントリー自身の側）および`Object`/`Kernel`/`BasicObject`でチェック。予算カット -> `refined`。
- **定数とヘッダー:** `Reflection::DefinitionSites#lexical_place`（`Module.nesting`、`self`。ツリーからは決して導出しない。非`self` `class << expr` / `def expr.name`や失われたチェーン -> `unknown_self`）の下で`Reflection::ConstantBinding.resolve`。プロジェクトクラス／モジュール -> ヘッダー + 書き込み、RBSのみ -> `rbs_site_unavailable`、値／untyped／曖昧 -> `site_unrecoverable`、未知 -> `no_definer`。先頭`::`なしの祖先／トップレベル束縛は、チェーンが*開いており*（順序マーク、カット、式／定数書き込みスーパークラス、定数バインドチェーンエントリー、またはクラスオブジェクト順序マーク／カット。未シグネチャのgem祖先はチェーンを開かない）かつプロジェクトが最初のセグメントの別定数を保持する場合、ヘッドの祖先経由でパス末尾が見つかった場合、より近いスコープ／手前の祖先にリテラル`const_set`があるかファイルにリテラル`const_set`/`autoload`がある場合（または非最内束縛でバッファが任意のレシーバー上に持つ場合）、あるいは`class << self`バッファ本体が最初のセグメントを宣言している場合に`site_unrecoverable`で拒否。名前を宣言するRBS既知祖先 -> `rbs_site_unavailable`、`BasicObject`トップレベル読み取り -> `no_definer`。ヘッダー最終セグメント / クラス作成定数書き込み -> `Reflection::DefinitionSites#declared_name`（値定数書き込み -> `site_unrecoverable`）、他のヘッダーセグメント／スーパークラス -> 定数参照。
- **位置:**バッファ／他の開いたドキュメント／ディスクバイト列上の`LineIndex`経由で変換。フォールドに対して古い開いたドキュメント -> `target_moved`。

### 型付けレーン

レシーバー付き呼び出し、ブロックされた／トップレベルの暗黙的self呼び出し、および無所属`def`内の暗黙的self呼び出しを処理し、タイパースコープ + キャッシュ済み`PositionIndex#fold`を読み取ります（未フォールドファイル -> `no_target`）。

- **レシーバークラスと`ReceiverSource`:** `CheckRules::ReceiverPredicates.concrete_class_name`（`x&.m`は`nil`をドロップ）。型がクラスを名指さないとき、または`DefinitionProvider::ReceiverSource`が値を（括弧、`begin`/`rescue`/`else`、rescue修飾子、`if`/`unless`/三項、`&&`/`||`、ローカル書き込みを通じて）以下に追跡したときは`opaque_receiver`:
  1. メソッド呼び出し（プロジェクトシングルトン`new`のない定数上の`Foo.new`を除く）、`super`、または`yield`。
  2. ブロック／ラムダパラメータ、多重代入/`for`/`rescue =>`/パターンターゲット、または演算子書き込み。
  3. グローバル／クラス変数または非クラス定数。
  4. 非リテラルから書かれた、リテラル`instance_variable_set`で名指された、子孫／インクルーダーによって書かれた／書かれうる、インスタンス`def`外で読まれた、または`extend`/`include`/`prepend`/`define_singleton_method`/`singleton_class`/`instance_eval`/`instance_exec`/`Source::ReflectiveCall`/`extend_object`に渡された／使われたivar。
  5. それらのリフレクティブ呼び出しのレシーバー／引数、`self`、`extend_object`引数、`class << x`、または`def x.name`として使われたスコープローカル。
- **`self`と両方の側:**介在するブロックが`Inference::SelfPreservingBlock`（#316）であり、囲む`def`が`self`保存場所（例: `included do`）にある場合にのみタイパーから`self`を読み取ります。それ以外（トップレベル、トップレベル／シングルトン`def`、非`Module`メソッドの`class << self`） -> `unknown_self`（ivar／暗黙的self／`super`も同様）。`module_function`/自己extendモジュールでは両方の側をユニオン。
- **ユニオン、可視性、`Foo.new`、プラグイン、オーバーライド:**ユニオンはメンバーサイトをユニオン（いずれかのメンバーの拒否で拒否、`nil&.m` -> `no_definer`）。private/protectedエントリーまたはトップレベル`Object` `def`に当たる非`self`レシーバー -> `no_definer`。`Foo.new`はシングルトン`new` -> `initialize` -> クラス自身のサイト（`no_definer`/`rbs_site_unavailable`の場合）を試行。プラグインの`synthetic-method`/`dynamic_return`（`MethodDispatcher.plugin_member_answers?`） -> `generated`。§「オーバーライド」に従って拡張（厳密クラスの定数、リテラル、`Foo.new`を除く）。

### オーバーライド

すべての`self`呼び出しと非厳密クラス型付けレシーバーは`Reflection::DefinitionAnswer.with_descendants` / `Overrides.descendants`で拡張されます（静的クラスの拒否は維持。最初の介在する外部、クラスマクロ、または動的マークエントリーで拒否）。`Overrides.open_includers?`は自己extend（`extend self` / `module_function`）されていないすべてのプロジェクトモジュールのインスタンス側でtrueとなり、`unknown_self` / `opaque_receiver`で拒否します。

フォールド外のファイルをカバーするため、`DefinitionProvider::Corpus`は`CorpusCache`内で`(digest, target_ruby)`によりキャッシュされたプロジェクトRubyファイル（`.rb`、`.rake`、`.ru`、`.gemspec`、`.thor`、`Rakefile`、`Gemfile`、シバン付き`bin/`/`exe/`。`vendor/bundle`、`.bundle`、`node_modules`、ドットディレクトリを除く）をパースします:

- **非フォールドファイル:**静的クラスまたはその`holder_names`（最終セグメント一致）をサブクラス化／ミックスインする宣言を不動点まで結合します。結合された宣言のテキストがそのメソッド（またはセッターattr）を綴る、動的定義（`define_method`、`alias_method`、`method_missing`、`class_eval`、`send`、`delegate`）を使う、未宣言モジュールをミックスインする、または読み取り不能である場合、拡張された回答は開きます。
- **配置不能なミックスイン（`Corpus#wild?`）:**非定数上のミックスイン（`x.extend(M)`、`base.include(M)`、`Source::ReflectiveCall`、`x.singleton_class.include(M)`、`extend_object`）またはトップレベルの未知モジュールは、すべての型付け済み／拡張済み回答を拒否します（`unknown_self` / `opaque_receiver`）。プロジェクトクラス／モジュール上の配置不能なミックスインは、チェーン／ホルダーが`reached_names`（最終セグメント）に一致する回答を拒否します。リテラルのみの`include(...)`、非1引数の`extend_object`、および`Const`が非シングルトン`new`プロジェクトクラスである無名オブジェクト上の`Const.new(...)`引数は除外します。パース不能なディスクファイルは空として読み取り、パース不能な開いたドキュメントはすべてを拒否します。
- **フックミックスイン:** `included`/`extended`/`prepended`/`inherited`パラメータ上のミックスインはホルダー + 所有者に着地し、ミックスインされたモジュールがその名前を定義しうる場合（それを宣言するRBS既知、記録／汚染／外部のプロジェクトモジュール、外部／未知モジュール）は拒否します。

*既知の制限:* Gemサブクラス（例: Deviseコントローラ）、実行時メソッド名、非リテラル`send`、`const_get`/`eval`モジュール。

`rigor definition`は、ロケーションとしてレンダリングされる前の同じ回答を`DefinitionProvider#locate`経由で読み取ります（[`navigation.md`](../navigation/)）。

*実装:* `DefinitionProvider`（`SyntacticLane`、`TypedLane`、`ReceiverSource`、`Corpus`、`CorpusFacts`、`Target`、`Files`）、`CorpusCache`、`Reflection::DefinitionAnswer`（`Absence`、`Overrides`）、`DefinitionSites`、`LocalBinding`、`Reflection.method_definers`、`ConstantBinding.resolve`。*固定テスト:* `definition_witness_spec.rb`、`definition_position_witness_spec.rb`、`definition_provider_spec.rb`、`syntactic_lane_spec.rb`、`target_spec.rb`、`typed_lane_spec.rb`、`definition_typed_witness_spec.rb`、`receiver_source_spec.rb`、`corpus_spec.rb`、`corpus_facts_spec.rb`、`corpus_cache_spec.rb`、`definition_answer_spec.rb`、`constants_spec.rb`、`local_binding_spec.rb`。ツール`tool/definition_oracle.rb`、`tool/definition_census.rb`。

## 参照

`textDocument/references`（#3567、[ADR-136](../../adr/136-references-and-rename/) R3）はサーバーが責任を持てる呼び出しを返し、省略したものを報告します。

### 回答

- `referencesProvider`を宣言し、`Location[]`または`null`を返します。
- **ターゲット:** `def`名（`DefinitionSites#def_key`経由の所有者／側、解析外 -> `definer.outside-analysis`）または呼び出しメッセージ（呼び出し、attr書き込み、複合書き込み、多重代入呼び出しターゲット、`Reflection.method_definers`経由の単一閉ターゲット、分割ファミリー -> `site.split-receiver`）。その他の位置 -> `no_target`。
- **結果:**ティア2台帳からの厳密な`bound`行（キーワード位置の`bound` `super`を含む、`def`行は`context.includeDeclaration`のときのみ）をパス次いでオフセットでソート。`foreign`、`inert`、`other_name`、`unresolved`行は除外されます。
- **通知とログ:** `null`はSTDERRに`references: null (<reason>) for <uri>`をログ出力し、`window/showMessage`（type 3）`Rigor: no references here (<reason>).`を送信します。未解決行または未分類ファイルが存在するとき、応答前に送信します:
  - 毎リクエスト各未解決行（`path:line:column shape reason`、1始まり）と未分類ファイルを列挙する`window/logMessage`（type 4）。
  - 表示された参照、未解決サイト（untypedレシーバー数 + 期限スキップファイル数）、未分類ファイルを数える`(family, world_token)`ごとに1回の`window/showMessage`（type 3）。
- **リクエスト規則:**リクエストスコープ（§「リクエストスコープ」）内のプロジェクトリクエスト（§「リクエスト順序とキャンセル」）。毎リクエスト`world_token`を読み取ります（#3634）。

### 読み取るワールド

- **コーパス（`References::Corpus`）:**プロジェクトルート配下のベンダー外・gitignore外のすべてのテキストファイル（`paths:`より広い）、それぞれに1つの種類を割り当てます。
- **フォールドとバッファ:** `ProjectContext#fold_view_for`（リクエストバッファがそのファイルを置換、非フォールドRubyファイルはそれに対して型付け）。他の開いたドキュメントはディスクから読み取り、ダーティな兄弟バッファは入力にならず（ADR-124 WD2）、それらの開いた行は`world.unsaved`になります。位置は行のバイト列上の`LineIndex`経由で変換します。
- **型付け期限:** 2秒後に他ファイルの型付けを停止します（`ReferencesProvider::TYPING_DEADLINE`。カーソルファイルは常に型付け、他はパス順）。コールドワールド構築（`fold_view_for` + `MixinScan`）と初回RBS定義構築（`Environment::DefinitionBuildClock`）は2秒予算から除外されます（#3723）。未型付けの呼び出し行は`world.incomplete`になります。

### 台帳のティア2

ティア0–1（`References::OccurrenceScan`）は構文で識別子一致を分類し、ティア2（`References::Ledger`）はカーソル定義者ファミリーの開いた行を決定します:

- **ファミリー`F` / `H`（WD2）:** `F` = `H`内で名前を定義する側、`H` = `F`の祖先（`Scope::ResolutionChain`）とプロジェクト子孫（`References::ReverseAncestry`）+ それらの子孫のプロジェクト祖先を不動点まで（`F`がクラスインスタンス側を持ちプロジェクトがその上で名前を定義するとき`Object`/`Kernel`/`BasicObject`が`H`に参加）。`module_function`は両側を1つのファミリーに置きます。
- **開いたインクルーダー集合:**オブジェクト拡張されたとき、または非定数／非`self`の`include`/`prepend`/`extend`がそれを名指すか未知モジュールを取るときに開きます（コーパスRubyファイル上の`References::MixinScan`。リテラルとcall-argマッチャーは除外;ファイル内容とターゲットRubyによりリクエスト間で保持、`LanguageServer::MixinScans`）。定数書き込みエイリアス（リテラル／動的`const_set`を含む全コーパスRubyファイル上の`CorpusCensus`）と無名オブジェクト拡張（`Inference::ObjectExtensions`）はすべてのモジュールのインクルーダー集合を開きます（未知の外部定数パスは開かない）。`h5`、`h6`、`h7`、`h7b`、`ty2`で定義と一致します。
- **型付けされるもの:**ファイルはオープンな呼び出し形状の行を保持する場合にのみ型付けされ、その中の`def`は任意の深さ（ヒアドキュメントの式展開を含む）でそれを保持する場合にのみ進入されます。ファイルのテーブル（インスタンス変数・クラス変数、定数、メソッド発見）は引き続きすべての`def`から構築されます。行、判定、ターゲット、および理由はファイルの完全なインデックスのものと等しくなければなりません（MUST）が、再帰サイクル内で推論されるメソッド戻り値は、戻り値メモがサイクルのどのメソッドを先に問い合わせたかに依存するため、一方では`Dynamic[top]`を、他方では型を読み取る場合があります（[ADR-84](../../adr/84-cross-file-return-memo-scoping/) WD6）（`spec/rigor/references/ledger_def_scoped_typing_spec.rb`）。

| 行 | 判定 |
| --- | --- |
| `def` | 所有者側が`F`にあれば`bound`、`H`外（`Object`/`Kernel`/`BasicObject`でない、または`H`に子孫のない閉じたモジュール）に置かれていれば`foreign`、それ以外は`definer.unowned`（フォールド外なら`definer.outside-analysis`）。 |
| `super` | `def`所有者の先をルックアップ（`ancestors_start`）、開いたモジュール上では`site.open-mixin-self`、ブロック内では`site.unknown-self`、`definer.unowned` / `definer.outside-analysis`。 |
| シグネチャ語（`.rbs`、rbs-inline） | `mention.unparsed`。 |

**呼び出し判定**（レシーバー側 + 子孫`RT`。開いたモジュール -> 暗黙的`self`には`site.open-mixin-self`、他は`surface.incomplete-hierarchy`。最初の一致規則が勝つ）:

| 条件 | 判定 |
| --- | --- |
| `self`が未知でレシーバーがそれを読む | `site.unknown-self` |
| レシーバー型が`Dynamic`または`top`を持つ | `site.untyped-receiver` |
| レシーバーが下界（`References::ValueSources`が推論パラメータ、`ReceiverReads#self_open?`下の`self`/ivar、グローバル書き込み可能ivar、オーバーライド可能呼び出し / untypedレシーバーのプロジェクト定義呼び出し、クラス／グローバル変数、または`yield`に追跡） | `site.lower-bound-receiver` |
| プラグイン`dynamic_return`が回答 | `site.plugin-answered` |
| 同じ`def`のループ／ブロック／ラムダ内で書かれたローカルに根差す | `site.fragile-flow` |
| 型がクラスを名指さない、または`Object`/`BasicObject`/`Kernel`のインスタンス | `site.unresolved-class` |
| ルックアップが`F`の内外両方に着地 | `site.split-receiver` |
| ルックアップが`F`外の未配置定義者に着地 | `surface.incomplete-hierarchy` |
| ルックアップ集合が閉じていない | `surface.open`（除去／書き換え／無名ミックスイン）、`definer.unowned`（ブロック／無所属`def`）、それ以外は`surface.incomplete-hierarchy` |
| 定義者が見つからない | `site.forwarding-receiver`（非`BasicObject` `method_missing`）、それ以外は`site.unresolved-class`（`super`は`site.forwarding-super`） |
| すべてのルックアップが`F`に着地 | `bound`（複合書き込みは -> `site.paired-accessor`） |
| すべてのルックアップが`F`外に着地 | `foreign` |

`F`外の開いたモジュールがインスタンス側で名前を定義しているか`F`計算が打ち切られた場合、`bound`/`foreign`は`surface.incomplete-hierarchy`になります（`F`が開いたモジュールを持つ場合は`foreign`）。`x&.name`は`NilClass`をスキップします。可視性はチェーンの最初のエントリー（`ZSUPER`含む）をチェックし、アクセス不能なprivate/protected -> どこにも着地せず、競合する可視性 -> 閉じていない。

*既知の制限:*リフレクティブな綴りなし（[ADR-132](../../adr/132-reflective-call-view/)はR5b）。オーバーライドされた外部呼び出し経由でパラメータに渡された値は下界付けされません。*実装:* `ReferencesProvider`、`References::Ledger`（`Family`、`ReverseAncestry`、`MixinScan`、`Lookups`、`VerdictRules`、`ReceiverReads`、`FileSites`、`ReceiverClasses`）、`ObjectExtensions`。*固定テスト:* `ledger_spec.rb`、`reverse_ancestry_spec.rb`、`mixin_scan_spec.rb`、`must_not_break_corpus_spec.rb`、`references_provider_spec.rb`。

## リネーム

`textDocument/prepareRename`および`textDocument/rename`（#2730、[ADR-136](../../adr/136-references-and-rename/)）は、すべての綴りが分類され未固定の綴りから到達不能なとき、開いているバッファのローカル変数、パラメータ、またはブロックパラメータをリネームします。メソッド名は`target.method`で拒否し、他の位置は`null`を返します。

### 回答

- `textDocument.rename.prepareSupport`があれば`renameProvider: { prepareProvider: true }`、なければ`renameProvider: true`を宣言。
- `prepareRename`: `{ range, placeholder }`、`null`、または拒否（名前直後のカーソルもカウント）。
- `rename`: バッファから再計算し（`prepareRename`を決して信頼しない）、名前トークンのみを編集する（`x:`省略記法 -> キーの後ろに挿入して`x: total`を除く）バージョン付き`WorkspaceEdit`（`documentChanges`内の`TextDocumentEdit`）をUTF-16範囲で返します。文字列／ヒアドキュメント／コメント／シンボル/`__END__`には決して触れません。同名では空の編集を返します。
- 拒否は`RequestFailed`（`-32803`）を返します: `Cannot rename: <first reason> (line <n>) [<code>]`（なければ行番号省略）、`data` = すべての`{ code, sites }`理由。
- 位置リクエスト（§「リクエスト順序とキャンセル」）。フォールドも型付けも行いません。

### ローカルテーブル

閉じた理由リスト（`rename`はすべての既存理由、なければ新名前理由を報告）:

| コード | 拒否条件 | サイト |
| --- | --- | --- |
| `local.buffer-unsynced` | ドキュメント未開封または非同期 | なし |
| `client.cannot-apply` | クライアントに`workspace.workspaceEdit.documentChanges`がない | なし |
| `local.unparsed` | バッファに構文エラーがある | なし |
| `target.method` | ターゲットがメソッド名（メソッドリネームは未対応） | その名前 |
| `local.implicit` | ターゲットが暗黙の`it`または番号付きパラメータ | なし |
| `local.anonymous-parameter` | ターゲットが無名`*`/`**`/`&`パラメータまたは`...` | そのパラメータ |
| `local.reflective` | スコープまたは内側ブロック／ラムダが名前でローカルを読み書きできる（下記） | 各綴り |
| `local.keyword-parameter` | `def`/ブロック/ラムダの必須／任意キーワードパラメータ | 宣言 |
| `local.named-capture` | 正規表現名前付きキャプチャによる代入 | 各キャプチャ |
| `local.unclassified` | Prism `depth`と`Reflection::LocalBinding`の不一致 | 各綴り |
| `local.new-name-invalid` | `<name> = nil`が単一ローカル書き込みとしてパース失敗、または`it` | なし |
| `local.new-name-taken` | 再パースが異なり、同一／囲む／ネストスコープに新名前のローカルがある | 各宣言 |
| `local.would-shadow-call` | 再パースが異なり、スコープ／内側ブロックがレシーバーなしで新名前を呼ぶ | 各呼び出し |
| `local.warning-change` | 未読ローカル（`read`ロールなし、演算子書き込みは読み取りでない）が先頭`_`を追加／削除 | 宣言 |
| `local.rebinds` | 再パースが異なり、`new-name-taken`も`would-shadow-call`も該当しない | なし |

- **`local.reflective`（`#reflective?` / `#reflective_sites`）:** 9つのリフレクティブメソッド（`binding`、`local_variables`、`local_variable_get`、`local_variable_set`、`local_variable_defined?`、`eval`、`instance_eval`、`class_eval`、`module_eval`）:
  - *スコープ:*任意のレシーバー上の最初の6つ、または引数付きの後ろ3つ（ブロック形式除外）は、現在のスコープと最も近い`def`/`class`/`module`までの囲むスコープを拒否。
  - *Def:*リフレクティブメソッドにちなんで名付けられた`def`内のすべてのローカル（ブロック含む）。
  - *プログラムスコープ:*ファイルが`TOPLEVEL_BINDING`または`ERB`（定数またはリテラルシンボル／文字列）を名指す。
  - *ファイル:* 9つの名前のいずれかのリテラルシンボル／文字列、`TracePoint`/`DebugInspector`/`set_trace_func`/`add_trace_func`/`binding_of_caller`/`of_caller`（定数、呼び出し、またはリテラルシンボル／文字列）、または非`self`レシーバー上の`binding`（`blk.binding`）。隣接する文字列リテラルは比較前に結合され、式展開文字列とコメントは除外。
- **再パース（ADR-136 WD9ゲート4–5）:**編集されたバッファはエラーなく同一のノードクラス、非位置フィールド、`depth`、および`locals`（新名前付き。展開された省略記法は値として比較）に再パースされなければなりません（MUST）。衝突 = 再パースが変化するもの（別個の可視性ルールなし。無害なシャドウイングと呼び出しのまま残る引数付き呼び出しは許容）。
- **制限（拒否されない）:**別ファイルで渡されたブロックの`Proc#binding`を読む呼び出し先、非リテラル`send(name)`、`NameError#local_variables`、外部の`TOPLEVEL_BINDING`/`ERB`/`TracePoint`/ハンドル、`Method#parameters`/`Proc#parameters`。コメント（rbs-inline含む）は編集されません。

*実装:* `RenameProvider`、`LocalRename`、`Reflection::LocalBinding`（`ReflectiveSpelling`）。*固定テスト:* `local_rename_witness_spec.rb`、`local_rename_spec.rb`、`rename_provider_spec.rb`。
