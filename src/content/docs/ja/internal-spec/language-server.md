---
title: "`rigor lsp`: 言語サーバー"
description: "rigortype/rigor docs/internal-spec/language-server.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/language-server.md"
sourcePath: "docs/internal-spec/language-server.md"
sourceSha: "0f1d608383bc7bd2c53bed29b39a733726d2ac665a696d8c9ef7ad3e22704416"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実装に対して拘束力あり**。`rigor lsp`の規範的契約（[ADR-19](../../adr/19-language-server-packaging/)、ユーザーガイド: [マニュアル第9章](../../manual/09-editor-integration/)）。この挙動を変更する場合は、同じPR内で本ページを更新しなければなりません（MUST）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。

## 位置

サーバーは`positionEncoding: "utf-16"`を宣言します。送信および読み取りするすべての`character`はUTF-16コード単位で数えなければなりません（MUST）（`LineIndex`が内部のバイト列から境界で変換します）:

- **ソーステキスト:**その列番号が計算されたテキストに対して変換します（公開される診断は解析バイト列に対して）。クライアントバッファはマジックコメントにかかわらずUTF-8です。ディスク読み取りは、行のUTF-16長がクライアントの行と一致する場合に限りマジックコメントのエンコーディング（`Shift_JIS` → `cp932`）を使用し、それ以外はUTF-8を使用します。先頭のUTF-8 BOMは0単位として数えます。
- **行末とクランプ:**行は`\n`で終わります（`\r`は除外）。行末を超えた列は行末にクランプし、文字の途中の列は切り捨てます。不正なバイト列は極大不正部分（maximal subpart）ごとに1単位として数えます（`String#scrub`）。診断は点範囲（`start == end`）です。

## リクエスト順序、キャンセル、および不正な入力

メッセージは読み取った順序で逐次実行され、その間にキューイングされたキャンセルや編集を先読みします:

- すべてのリクエストは1つのレスポンスを受け取り、通知はレスポンスなしで読み取り順に実行されます。
- `$/cancelRequest`（Integer/Stringの`params.id`を持つ通知）はキューイングされたリクエストを`RequestCancelled`（`-32800`）でキャンセルします。`initialize`と`shutdown`は決してキャンセルされません。
- **古いリクエスト（`ContentModified` `-32801`）:**そのドキュメントに対するキューイングされた`didChange`の後ろにある位置リクエスト（`hover`、`inlayHint`、`codeAction`、`signatureHelp`、`completion`、`documentSymbol`、`selectionRange`、`definition`、`prepareRename`、`rename`）、または*いずれかの*ドキュメントに対する`didChange`の後ろにある`references`（[ADR-136](../../adr/136-references-and-rename/)）は実行してはならず（MUST NOT）、その`didChange`を適用する前に`ContentModified`を返さなければなりません（MUST）。
- **フレーミングと不正なメッセージ:**不正なメッセージによってセッションを終了してはなりません（MUST NOT）（STDERRへログ出力し、読み取りを継続します）。ヘッダーは`\r\n`または`\n`で終わります（最後の`Content-Length`が有効）。`Non-StandardError`例外とレスポンス書き込み失敗はプロセスを終了させます。EOFは正常終了します（`exit`が一度も到着しなければ`0`）。

| 条件 | レスポンス / 挙動 |
| --- | --- |
| `Content-Length`の欠落または不正なJSON本体 | `ParseError`（`-32700`）、`id: null`。 |
| 非オブジェクトJSON、`method`/`result`/`error`の欠落、または非スカラー`id` | `InvalidRequest`（`-32600`）、Integer/Stringなら`id`、そうでなければ`null`。 |
| `method`のないレスポンス | 無視（決して応答しない）。 |
| 欠落/非オブジェクトの`params`または必須メンバー（`textDocument`、`position`、`uri`、…） | リクエスト: `InvalidParams`（`-32602`）。通知: ログ出力して破棄。 |
| （`uri`判明後の）適用不能な`didChange` | 保持テキストを維持し、ドキュメントを非同期としてマークし、空の診断を公開（全テキスト変更または再オープン時のみ解除）。 |
| ハンドラ/プロバイダ内のその他の`StandardError` | リクエスト: `InternalError`（`-32603`）。通知: 破棄。 |

## リクエストスコープ、キャッシュ、およびエフェクト

- **リクエストスコープ:**型付けリクエスト（`hover`、`inlayHint`、`codeAction`、`signatureHelp`、`completion`、`definition`、`references`）はリクエストスコープ内で実行されます: すべてのディスカバリハンドルファイルは1リクエストにつき高々1回パースされ、スレッドローカルな実行スコープメモは終了時に解放されます。回答は`rigor check`と一致しなければなりません（MUST）（コンパクトな`Outer::Flat`の`Module.nesting`再水和を除く）。保留されたリクエストはスコープを開きません。
- **位置インデックスキャッシュ（[ADR-134](../../adr/134-read-ledger/)）:**現在のバッファのパースと型付け済みスコープインデックスを、バッファエントリー同一性でキー付けしてキャッシュします（URI/バージョン/世代では決してキー付けしない; LRU上限付き）。キャッシュされた回答は[ADR-87](../../adr/87-null-build-floor/)のstat検証の下で非キャッシュ実行と一致しなければなりません（MUST）（整秒のmtimeは再ハッシュなしでは決して信頼されない、#1586）。未保存の他バッファは、required-featureを動かさない限り入力になりません（[ADR-124](../../adr/124-editor-publish-cross-file-discovery/)）。ワールド再検証は設定済みファイル、シグネチャ、および`Plugin::IoBoundary`行をリクエストスコープごとに1回チェックします。
- **エフェクト（`effects.lsp`）:**サーバーは`Configuration#for_editor`で実行されます（`effects.lsp: true`でない限りエフェクト収集はオフ）。`effects.lsp`はエフェクトのキャッシュキー/スナップショットから除外される一方、`effects_mode`は切り替え時にワールド再構築をトリガーします。抑制されている間は`effect.*`診断は発火しません。

## エディタ設定

`rigor`セクション配下の表示専用設定（`initialize`時の`initializationOptions`、および再公開をトリガーする`workspace/didChangeConfiguration`時の全置換`settings`、`null`は変更なし）。未知のキーや誤った型の値は無視してSTDERRにログ出力しなければならず（MUST）（`rigor-lsp: ignoring ...`）、決してエラーを返してはなりません。

| キー | 型 | デフォルト | 効果 |
| --- | --- | --- | --- |
| `diagnostics.minimumSeverity` | `"error" \| "warning" \| "info" \| "hint"` | `"hint"` | 公開されるLSP診断を深刻度でフィルタ（マーカーを消去するため`[]`の公開は継続）。 |
| `inlayHints` | `{ kind => Boolean }` | `{}` | インレイヒントの種類を切り替え（省略時はオン;プロジェクトの`.rigor.yml`の`lsp.inlay_hints` `false`がエディタの`true`を上書き）。 |

## インレイヒント

`textDocument/inlayHint`は`range`内の開いているバッファに対してUTF-16位置で応答します（未オープン、非同期、パース不能、または全種類オフの場合は`[]`）。差し控え時に弱い型へ代替することは決してありません:

- **型ラベル:** `Dynamic`（`untyped`）、`Dynamic`を含む型、`top`、または`bot`では差し控えます。`nil`以外の選択肢が3つを超えるユニオンは切り詰め（`+ | …`）、100文字を超えるラベルは末尾の`?` / `| nil`を保持したまま切り詰めます。
- **ループとブロック:** `while`/`until`/`for`/ブロック/lambdaの内部、または同一ローカルスコープ内の`for`以降では、値精度の`variableTypes`/`blockParameterTypes`/`returnTypes`を差し控えます。暗黙の`Kernel#loop`内部では、すべての`variableTypes`と`blockParameterTypes`を差し控えます。
- **リフレッシュ:**設定リロード後に有効な種別が変化した場合、`workspace/inlayHint/refresh`を送信します（クライアントがサポートしている場合）。

| 種類 | 配置とラベル | 差し控え条件 |
| --- | --- | --- |
| `variableTypes` | スコープ内初回束縛の後ろに`: T` | リテラル/`X.new`/単項/コピー右辺、再代入、演算子代入、多重代入、`rescue =>`、`for`、またはパターン。 |
| `blockParameterTypes` | 必須/任意ブロックパラメータの後ろに`: T` | 番号付きパラメータおよび`it`。 |
| `returnTypes` | `def`パラメータ/名前の後ろに`-> T` | RBSまたはインライン（`#:`/`# @rbs`）宣言済み、トップレベル`def`、非`self` `def`、または`initialize`。 |
| `parameterNames` | 位置引数の前に`name:` | 位置引数が2未満、splat/`...`、引数が同名、単一クラスでない/`Dynamic`/ユニオンレシーバー、不一致/restオーバーロード、`send`/`[]`/writer/演算子、またはキーワード/ブロック引数。 |

## コードアクション

`textDocument/codeAction`のレスポンスは`context.only`でフィルタされます。クイックフィックスは文字列`code`（`qualified_rule`）を持つ`source: "rigor"`の診断にのみ作用します。

- **抑制（`quickfix`）:**バッファバージョンが一致し、クライアントが`documentChanges`をサポートし、ファイルが`.rb`であり、かつルールがソース内抑制可能（実行レベルルールや`disable-next-line`は不可）な場合、バージョン付き`TextDocumentEdit`（`Suppress <rule> on this line` / `Suppress <rule> in this file`）を出力します。行アクションは複数行リテラル/ヒアドキュメント本体/`\`継続/`__END__`/非`# rigor:disable`コメントでは差し控えられます（ファイルアクションはBOM/shebang/マジックコメントの直後に挿入）。
- **ルールドキュメント（`quickfix`）:** `documentation_url`を持つ組み込みルールに対し、`rigor.server.openRuleDocumentation`経由で`Open the documentation for <rule>`を提供します（`window/showDocument`または`window/showMessage`）。
- **推論されたシグネチャの書き込み（`refactor.rewrite`）:**未宣言の`self`/レシーバーなし`def`（`initialize`、トップレベル、private/protected、`untyped`戻り値、インライン注釈付きを除外）に対し、`context.only`に`refactor(.rewrite)`が含まれ、自動トリガーでなく、バッファが公開済みバージョンおよびディスクと一致し、`effects:`が未設定で、クライアントが`documentChanges` + `changeAnnotationSupport`（対象ファイルが欠落している場合は+ `create`）をサポートするとき、`SigGen::Generator` + `Writer`を用いて`Write the inferred signature of ... to <target>`を提供します。

## 定義

`textDocument/definition`はサーバーが保証できるすべてのサイトを返します（`linkSupport`なら`LocationLink[]`、そうでなければ`Location[]`）、または`null`を返します（すべての`null`はSTDERRに`definition: null (<reason>) for <uri>`をログ出力しなければなりません（MUST））。

理由は閉じたリストです: `no_target`、`syntax_error`、`buffer_unsynced`、`implicit_local`、`opaque_receiver`、`unknown_self`、`chain_truncated`、`stray_copy`、`singleton_hook`、`external_unknown`、`unsettled_no_definer`、`no_definer`、`refined`、`site_unrecoverable`、`target_moved`、`rbs_site_unavailable`、`generated`。

- **完全性と位置:**回答はすべての候補のすべてのサイトを保持し、`(path, offset)`順にソートされます（先頭一致による打ち切りなし）。SHA-256検証済みバイト列を使用します（`def`サイトはノードID、名前、パースフィンガープリント、およびネストの一致が必要;寄与サイトの欠落 → `site_unrecoverable` / `target_moved`）。RBSサイトはディスク上の`.rbs`ファイルを読み取ります（復元不能時は`rbs_site_unavailable`）。
- **ターゲットとレーン:**
  - *ローカル変数:* Prismの`depth`ごとに束縛（ソース順で最先の宣言; `^x`はピン留めされた束縛を読み取り; `...`/無名`*`/`**`/`&`パラメータは自身を返し; `it`/番号付きパラメータ → `implicit_local`）。フォールドや型付けは決して実行しません。
  - *構文レーン:*定数、ヘッダー、`def`名、およびブロックされていない所有済み暗黙self呼び出しは型付けなしでフォールド経由で解決します（`module_function`/自己extendモジュールは両側をユニオン）。
  - *型付きレーン:*レシーバー付き呼び出し、ブロックされた/トップレベル暗黙self呼び出し、および`Foo.new`はキャッシュされたスコープインデックス + `Overrides`経由で解決します（`self`および非厳密レシーバーはプロジェクト子孫とコーパスファイルへ拡張;オープンモジュールのインクルード元は自己extendでない限り拒否）。`Dynamic`/`top`/`bot`/追跡不能レシーバー → `opaque_receiver`、未知の`self` → `unknown_self`。

## 参照

`textDocument/references`は`Location[]`（ティア2名前台帳からの`bound`行、および`includeDeclaration`時の`bound`な`super`と`def`を含み、`(path, offset)`順にソート）、または`null`（STDERRログ + `window/showMessage`通知）を返します。

- **ターゲット:** `def`名（解析外 → `definer.outside-analysis`）、または単一の閉じたファミリーを持つ呼び出し/属性/複合代入メッセージ（分割ファミリー → `site.split-receiver`）。
- **ワールド、デッドライン、および通知:**現在のカーソルバッファに対してコーパステキストファイルを読み取り（ダーティな他ファイル → `world.unsaved`）、最大2秒のデッドラインまで他ファイルを型付けします（コールドワールド/RBS構築は除外;打ち切られたファイル → `world.incomplete`）。未解決行または未分類ファイルが存在する場合、`window/logMessage`（未解決/未分類リスト）および`(family, world_token)`ごとの`window/showMessage`サマリーを出力します。
- **判定の優先順位:** `site.unknown-self` → `site.untyped-receiver` → `site.lower-bound-receiver` → `site.plugin-answered` → `site.fragile-flow` → `site.unresolved-class` → `site.split-receiver` → `surface.incomplete-hierarchy` → `surface.open` / `definer.unowned` → `site.forwarding-receiver` / `site.forwarding-super` → `bound`（複合代入では`site.paired-accessor`） / `foreign`（`F`計算が打ち切られたか、オフ`F`のオープンモジュールが定義している場合は`surface.incomplete-hierarchy`へ降格）。

## リネーム

`textDocument/prepareRename`と`textDocument/rename`は、すべての出現が分類済みかつシャドウされていない場合に開いているバッファのローカル変数、パラメータ、およびブロックパラメータをリネームします（`prepareRename`: `{ range, placeholder }` / `null` / 拒否; `rename`: 名前トークンのみを編集し`x:`省略形を`x: new_name`へ展開するバージョン付き`TextDocumentEdit`）。拒否は`RequestFailed`（`-32803`）を`Cannot rename: <first reason> (line <n>) [<code>]`として返し、`data`にすべての`{ code, sites }`理由を含めます。

- **閉じた理由コード:** `local.buffer-unsynced`、`client.cannot-apply`、`local.unparsed`、`target.method`、`local.implicit`、`local.anonymous-parameter`、`local.reflective`、`local.keyword-parameter`、`local.named-capture`、`local.unclassified`、`local.new-name-invalid`、`local.new-name-taken`、`local.would-shadow-call`、`local.warning-change`、`local.rebinds`。
- **`local.reflective`:**スコープまたは囲むスコープが`binding`/`local_variables`/`local_variable_*`/`eval`/`*_eval`（引数付き）を呼び出す、`def`がそのいずれかの名前を持つ、プログラムが`TOPLEVEL_BINDING`/`ERB`を名指す、またはファイルがリフレクション/トレース/caller名を綴る場合に拒否します。
- **再パース等価性（[ADR-136](../../adr/136-references-and-rename/)）:**編集後のバッファはエラーなく再パースされ、同一のノードクラス、非ロケーションフィールド、`depth`、および`locals`（新しい名前を除く）にならなければなりません（MUST）。
