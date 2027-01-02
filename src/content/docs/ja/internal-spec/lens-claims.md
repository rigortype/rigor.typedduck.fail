---
title: "`rigor lens --claims`: ドキュメント主張チェック、リビジョン1"
description: "rigortype/rigor docs/internal-spec/lens-claims.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/lens-claims.md"
sourcePath: "docs/internal-spec/lens-claims.md"
sourceSha: "2241659624caa10672cdfa97ab4ff153f2d952ec65d8ae2310ec2c7c532f3f8a"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **実装済み; v0.4.8でリリース**。`rigor lens --claims`の拘束力のある仕様（[ADR-113](../../adr/113-rigor-lens/)）。コンテキスト、対象、および終了ステータスは[`lens.md`](../lens/)に従います。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。

## 契約と呼び出し

```text
rigor lens --format json --claims REQUEST [--config FILE] [--workers N] FILE...
```

ドキュメント主張（`@param`、`@return`）は、記述された契約（`sig/`またはインライン）に対して検証される任意の表明です。主張はRigorの解析に入ったり、型や診断を変更したり、キャッシュを変異させたりしてはなりません（MUST NOT）。`claims`以外のすべてのlensフィールドは`--claims`なしの出力と等しくなければなりません（MUST）。`--format json`が必須です（`--format text`では終了コード`64`）。判定結果が終了ステータスを変えることはありません。

## リクエスト、解決、および整合性エラー

- **リクエストJSON:** `schema: "lens-claims-request/v0"`、`revision: 1`、`grammar: "rbs"`、`files: [{path, digest}]`、`claims: [{id, file, declaration: {kind, owner, scope, name, span}, tag: {name, subject, span}, claim}]`。
- **整合性エラー（終了コード`64`、JSONなし）:**読み取り不能/不正なリクエストJSON、未サポートの`schema`/`revision`/`grammar`、重複する`id`または`files`パス、`files`に欠落した主張の`file`またはCLI対象に欠落した`files`エントリー、読み取り可能ファイルでのダイジェスト不一致、範囲外の`declaration`/`tag`スパン。
- **宣言のバインド:**その`(owner, scope, name)`メンバーがリストしている`method`サイトの正確な`span`に一致します（隣接サイトには決して一致しない）。非`method`/共有/省略スパン → `unknown`（`unsupported_declaration`）、メンバー不一致 → `declaration_mismatch`、一致なし → `no_such_declaration`。

## レスポンスと判定

レスポンスJSON: `schema: "lens-claims/v0"`、`revision: 1`、`request_digest`（リクエストファイルのxxh3-64;コンシューマーは検証しなければなりません（MUST））、`grammar: "rbs"`、`capabilities: ["return", "required_param", "required_keyword"]`、`results: [{id, verdict, reason, relation, direction, site, member, slot, contract, evidence}]`（`evidence`は表示専用であり、コンシューマーはそれから判定を再導出してはなりません（MUST NOT））。

- **`relation`:** `"documentation_coverage"`（`direction`: `@param`では`"claim_within_contract"`、`@return`では`"contract_within_claim"`）。
- **トップレベル判定:** `compatible`（`proven_inclusion`）、`conflict`（`proven_disjoint_arm`）、`unknown`（下記の順序付き理由）、`invalid_claim`（`syntax_error`）、`unavailable`（対象の`lens` `status`）。
- **`unknown`理由の優先順位（`ok`な対象に対し、`invalid_claim`の後;コンシューマーは未認識のコードを`unknown`として扱わなければなりません（MUST））:**
  1. `no_such_declaration` → `unsupported_declaration` → `declaration_mismatch` → `unsupported_subject`
  2. `no_authored_contract` → `unsupported_contract_source`（`library`/`plugin:<id>`） → `refined_contract` → `unsupported_overloads`
  3. `no_such_parameter` → `unsupported_parameter_kind`（必須位置引数および`keyreq`のみ） → `unmatched_parameter`
  4. `unsupported_grammar_feature`（RBSパーサで拒否され、Rigorリファインメント文法で受理される） → `unresolved_name` → `ambiguous_name`
  5. `dynamic_type`（主張または契約内の`untyped`） → `unsupported_type` → `unproven`

## 文法、名前解決、および関係（`S ⊆ P`）

- **名前解決:**絶対名（`::String`）は書かれたとおりに読み取られます。相対名はRBSと`paths:`シード済みプロジェクトインデックスを照合します（不一致または解決不能/ビルダー祖先 → `ambiguous_name`; `class << self`は相対名を辞退）。**競合ガード:**相対名は`compatible`を証明してもよいですが（MAY）、`conflict`を証明できるのはトップレベル`def`（オーナー`Object`、空のネスト）内に**限られます**。それ以外で`conflict`を証明するには絶対名が必要です。
- **関係（`S ⊆ P`、パラメータは`S = C, P = F`、戻り値は`S = F, P = C`）:**リテラル（`String`、`Symbol`、`Integer`、`true`、`false`、`nil`）とクラスインスタンスのユニオンを分解します（`top`、`bot`、`void`、`self`、タプル、インターフェース等 → `unsupported_type`）。
  - **`compatible`:** `S`のすべての選択肢が`P`の選択肢（型引数付き）と等しいか、あるいはリテラル/インスタンスであってそのRBS祖先（`Tempfile`のような信頼できないクラスを除く）が`P`の非ジェネリックなクラス/モジュール選択肢を含む。
  - **`conflict`:** `compatible`ではなく、かつ`S`のいずれかの選択肢が`P`のすべての選択肢と互いに素（`distinct_literals`、`literal_outside_class`、競合ガードを通過した信頼済みRubyコア/stdlibクラスに対する`unrelated_classes`;モジュール/プロジェクト/gemクラスは互いに素性を証明しない）。
- **対象（subject）:**単一オーバーロードかつ`basis == "contract"`のみ。位置パラメータは双方の位置形状が長さとスロットごとの`kind`で一致するとき0始まりインデックスで照合し、キーワードパラメータは`keyreq`を名前で照合します。
