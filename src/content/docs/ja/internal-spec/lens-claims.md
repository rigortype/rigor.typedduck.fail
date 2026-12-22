---
title: "`rigor lens --claims`: ドキュメント主張チェック、リビジョン1"
description: "rigortype/rigor docs/internal-spec/lens-claims.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/lens-claims.md"
sourcePath: "docs/internal-spec/lens-claims.md"
sourceSha: "37b90473d66c94c088bc4b0fedeaeceb4ed04c3da0064b592b43e6d09e4174b0"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **実装済み; v0.4.8でリリース**（[#2854](https://github.com/rigortype/rigor/pull/2854)）。`rigor lens --claims`の拘束力のある仕様（[ADR-113](../../adr/113-rigor-lens/) §「Amendment 2026-11-04」、[#2737](https://github.com/rigortype/rigor/issues/2737)でZARDと合意）。周囲のドキュメント、コンテキスト、対象、および終了ステータスは[`lens.md`](../lens/)に従います。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と同様に解釈されます。

## 主張（claim）とは何か

**ドキュメント主張（documentation claim）**とは、APIドキュメントタグに書かれた型（`@param text [String]`、`@return [Integer]`）のことです。これは任意の表明であり、契約（メンバーの著者記述による`sig/`またはインラインの`@rbs` / `#:`シグネチャ）ではありません。主張チェックは、その契約がドキュメント化された約束を裏付けているかを検証します。

主張はRigorの解析に入ったり、シグネチャになったり、型や診断を変更したり、いかなるキャッシュやスナップショットにも到達したりしてはなりません（MUST NOT）。`claims`以外のlensドキュメントのすべてのフィールドは、`--claims`なしで生成されたドキュメントと等しくなければなりません（MUST）。

## 呼び出し

```text
rigor lens --format json --claims REQUEST [--config FILE] [--workers N] FILE...
```

- `REQUEST`: リクエストJSON（§ Request）へのパス（作業ディレクトリ基準）。同じエンジン実行内でチェックされます。
- `--claims`には`--format json`が必要です（`--format text`では終了コード`64`）。
- `capabilities`に`claims`を追加し、トップレベルの`claims`を埋めます（§ Response、`--claims`なしでは`null`）。
- 終了ステータスは`lens.md`に従い、さらにリクエスト整合性エラー（§ Integrity errors）では終了コード`64`（ドキュメントなし）になります。`unknown`、`unavailable`、`conflict`の判定が終了ステータスを変えることはありません。

## リクエスト

UTF-8 JSON:

```json
{
  "schema": "lens-claims-request/v0",
  "revision": 1,
  "grammar": "rbs",
  "files": [{ "path": "lib/widget.rb", "digest": "xxh3-64:0123456789abcdef" }],
  "claims": [
    {
      "id": "widget-result:tag-0",
      "file": "lib/widget.rb",
      "declaration": {
        "kind": "method", "owner": "Widget", "scope": "instance", "name": "result",
        "span": { "start_offset": 80, "end_offset": 110 }
      },
      "tag": { "name": "return", "subject": null, "span": { "start_offset": 40, "end_offset": 79 } },
      "claim": "String"
    }
  ]
}
```

- `grammar`: リビジョン1では`rbs`のみ（§ Grammar）。
- `files`: 正確なバイト列の`digest`（`lens.md`）を持つ一意なルート相対の`path`。各パスは呼び出しの`FILE`対象（存在しない場合でも作業ディレクトリ基準で解決）と一致しなければなりません（MUST）。重複したCLI対象は最初の引数を参照します。
- `claims`: `id`は不透明でリクエスト内で一意な呼び出し元IDであり、結果にそのまま返されます。
- `declaration`: `span`（`lens.md` § Sitesに基づく0始まり・終端排他的バイトスパン`{start_offset, end_offset}`）およびコンシューマーのパースによる`kind`、`owner`、`scope`、`name`。
- `tag`: `name`（リビジョン1では`param`または`return`、それ以外は`unknown`）、`subject`（パラメータ名または`null`）、およびファイル内のバイト`span`（Rigorはタグと宣言の紐付けを検証しません）。
- `claim`: 角括弧を除いたタグの型テキスト。

### 宣言の解決

対象のlens `status != "ok"`の場合、主張は`unavailable`になります（§ Verdicts）。それ以外の場合、`declaration`は対象のlensサイトに対して解決されます（隣接するサイトには決して解決されません）:

1. そのメンバー`(owner, scope, name)`がそのサイトをリストしている1つの`method`サイトの正確な`span`に一致 → そのサイトとメンバーにバインドされます（モジュール関数はいずれのスコープでもバインドします）。
2. あるサイトの`span`に一致するがステップ1に失敗 → `unknown`: `unsupported_declaration`（非`method`サイト、または`attr_reader :a, :b`のような共有スパン）または`declaration_mismatch`（メンバーがそれをリストしていない）。
3. 省略（`lens.md` § Omissions）の`span`に一致 → `unknown`（`unsupported_declaration`）。
4. それ以外 → `unknown`（`no_such_declaration`）。

結果はバインドされたサイトの一時的な`key`を返しますが、これを実行をまたいで保存してはなりません（MUST NOT）。

### 整合性エラー

ドキュメントなしの終了コード`64`（解析開始前に検証）:

- リクエストファイルが読み取れない、無効なUTF-8 JSON、または必須フィールドの欠落;
- サポートされない`schema`、`revision`、または`grammar`;
- 重複した`id`、重複した`files`パス、または`files`に存在しない主張の`file`;
- 呼び出し対象に含まれない`files`パス;
- ディスク上の読み取り可能なファイルに対する`files`ダイジェストの不一致（欠落している対象は`unavailable`と判定）;
- そのようなファイルの範囲外にある`declaration`または`tag`スパン。

認識されないフィールドは無視されます。主張ごとのセマンティックな問題は整合性エラーではなく結果になります。

## レスポンス

```json
{
  "schema": "lens-claims/v0",
  "revision": 1,
  "request_digest": "xxh3-64:fedcba9876543210",
  "grammar": "rbs",
  "capabilities": ["return", "required_param", "required_keyword"],
  "results": [
    {
      "id": "widget-result:tag-0",
      "verdict": "conflict",
      "reason": "proven_disjoint_arm",
      "relation": "documentation_coverage",
      "direction": "contract_within_claim",
      "site": "lib/widget.rb:80-110:0",
      "member": { "owner": "Widget", "scope": "instance", "name": "result" },
      "slot": { "kind": "return" },
      "contract": { "type": "::Integer", "provenance": "sig", "path": "sig/widget.rbs" },
      "evidence": [{ "rule": "unrelated_classes", "arm": "::Integer", "against": "::String" }]
    }
  ]
}
```

- `schema` / `revision`: `lens/v0`とは独立してバージョニングされます。
- `request_digest`: リクエストファイルバイト列のxxh3-64。コンシューマーは判定を受け入れる前にこれを検証しなければなりません（MUST）。
- `capabilities`: `return`、`required_param`、`required_keyword`。欠落しているサブジェクトは`unknown`と回答されます。
- `results`: リクエスト順で主張ごとに1つ。

### Resultフィールド

| フィールド | 内容 |
| --- | --- |
| `id` | リクエストの`id`。 |
| `verdict` | § Verdicts。 |
| `reason` | 非`null`の理由コード（§ Verdicts）。 |
| `relation` | スロットが解決された場合は`"documentation_coverage"`、それ以外は`null`。 |
| `direction` | `"claim_within_contract"`（パラメータ）、`"contract_within_claim"`（戻り値）、または`null`。 |
| `site` | バインドされたサイトのlens `key`、または`null`。 |
| `member` | 契約メンバーの`{owner, scope, name}`、または`null`。 |
| `slot` | `{kind: "return"}`、`{kind: "param", name, param_kind, index}`（契約オーバーロード`params`内の0始まりインデックス）、または`null`。 |
| `contract` | `{type, provenance, path}`（`typed`なlensスロットと同様に綴られる）、または`null`。 |
| `evidence` | `compatible`（`S`のアームごとに1つ）または`conflict`（`P`のすべてに対する`S`の決定アーム）に対する`[{rule, arm, against}]`;それ以外は`[]`。表示テキスト専用（ADR-50 § Decision 3）であり、コンシューマーはここから判定を再導出してはなりません（MUST NOT）。 |

## Verdicts

| `verdict` | 意味 | `reason` |
| --- | --- | --- |
| `compatible` | 要求される包含を証明した。 | `proven_inclusion` |
| `conflict` | 要求される包含が偽であることを証明した。 | `proven_disjoint_arm` |
| `unknown` | 解析されたが、どちらも証明されなかった。 | 下記参照。 |
| `invalid_claim` | `grammar`の下でパース不能。 | `syntax_error` |
| `unavailable` | 対象のlens `status != "ok"`。 | 対象の`status`（`not_found`、`not_ruby`、`outside_project`、`parse_error`、`failed`）。 |

`ok`対象については、まず`invalid_claim`が勝ち、次に下記の正確な順序で`unknown`理由、その後にリレーション評価（`compatible`、`conflict`、`unproven`）が行われます。コンシューマーは認識できない理由コードを`unknown`として扱わなければなりません（MUST）。

| `reason` | 条件 |
| --- | --- |
| `no_such_declaration` | `declaration.span`を持つサイトまたは省略が存在しない。 |
| `unsupported_declaration` | 省略、非`method`サイト、または共有スパン。 |
| `declaration_mismatch` | サイトスパンは一致するが、`member`がそれをリストしていない。 |
| `unsupported_subject` | タグが`@param`/`@return`でない、または`@param`に`subject`がない。 |
| `no_authored_contract` | `sig`/`inline`の契約がない（`basis != "contract"`、推論されたスロット、または`unavailable`）。 |
| `unsupported_contract_source` | 契約プロバナンスが`library`または`plugin:<id>`。 |
| `refined_contract` | 契約が著者記述の`%a{rigor:v1:…}`リファインメントを持つ。 |
| `unsupported_overloads` | 複数のオーバーロードまたは転送パラメータ（`params: null`）。 |
| `no_such_parameter` | サイトに`subject`という名前のパラメータがない。 |
| `unsupported_parameter_kind` | パラメータが必須位置引数でも必須キーワード引数でもない。 |
| `unmatched_parameter` | 位置パラメータの長さ・種類が異なる、または契約が必須キーワードを欠いている（§ Subjects）。 |
| `unsupported_grammar_feature` | RBSパーサに拒否されたが有効なRigor拡張型（`non-empty-string`）である。 |
| `unresolved_name` | 主張内の型名が解決しない。 |
| `ambiguous_name` | 相対名が未見のクラスを指す可能性がある（§ Grammar）。 |
| `dynamic_type` | 主張または契約スロットのどこかに`untyped`が現れる。 |
| `unsupported_type` | § Relation外の形式（`top`、`bot`、`void`、`self`、タプル、インターフェイスなど）。 |
| `unproven` | すべての入力はサポートされているが、包含も互いに素であることも証明されなかった。 |

## Grammar

`rbs`は`claim`を1つのRBS型式としてパースします（`context.rbs_version`）。

- RBSに拒否されたがRigorの`%a{rigor:v1:…}`リファインメント文法に受理されるテキスト → `unknown`（`unsupported_grammar_feature`）;両方に拒否された場合 → `invalid_claim`。パース後の不正な型（未知の名前、型引数個数の誤り）は`invalid_claim`ではありません。
- 型エイリアスは展開されます;ジェネリックエイリアスは`unsupported_type`です。型変数はスコープ外です（解決に失敗します）。

**名前解決:**

- 絶対名（`::String`）は記述通りに読まれます。
- 相対名はRBS（宣言上のインライン`@rbs`アノテーションとして）とRuby（`paths:`でシードされたプロジェクトインデックス上で、Rubyのレキシカルネスト → 最も内側の祖先チェーン → モジュールなら`Object`の順）の両方で解決されます。インデックスに一致がない場合、RubyはRBSの答えを採用します;インデックスがRBSの名指さないプロジェクト定数を見つけた場合、または祖先に解決不能・RBS未宣言のスーパークラス（`Struct`/`Data`ビルダークラスの親を含む）がある場合、主張は`ambiguous_name`になります。
- 相対型エイリアスにはRuby側の読み取りがありません: 主張のレキシカルコンテキストとオーナーの名前空間で解決され、不一致 → `ambiguous_name`。展開されたアームは`conflict`において相対名として数えられます。
- **特殊なコンテキスト:** `Struct.new`/`Data.define`ブロック内のメソッドは囲むスコープのレキシカルネストを使用します（エイリアスは引き続きビルダークラスをクロスチェックします）;エイリアスは元の`def`のレキシカルコンテキストを使用します（特定不能な場合、相対名 → `ambiguous_name`）;`class << self`内のメソッドは`def self.method`とは異なり相対クラス名・エイリアス名を辞退します（`ambiguous_name`）。これらすべてにおいて絶対名は引き続きチェック可能です。
- **conflictガード:**インデックスは除外ファイル、RBSなしgem、`const_set`、`class_eval`を見ることができないため、相対名は`compatible`を証明できても（ただしコンシューマーは実行時証明として提示してはなりません（MUST NOT））、`conflict`を証明できるのはトップレベル`def`（オーナー`Object`、空のネスト）**のみ**です。それ以外（再オープンされたコアクラスを含む）では、`conflict`には絶対名（`::Integer`）が必要です。

## Relation

`C`を主張型、`F`を契約スロット型とします。`documentation_coverage`は`S ⊆ P`をチェックします:

- パラメータ（`claim_within_contract`）: `S = C`、`P = F`。
- 戻り値（`contract_within_claim`）: `S = F`、`P = C`。

### アーム

型は**アーム（arms）**のユニオンに分解されます（`T?` → `T | nil`; `bool` → `true | false`）:

- **リテラル:**文字列、シンボル、整数、`true`、`false`、`nil`（型引数のない`TrueClass`、`FalseClass`、`NilClass`はそれぞれの単一リテラルにマップされます）。
- **クラスインスタンス:**型引数の有無を問わないクラス/モジュール名。

その他の形式（`top`、`bot`、`void`、`self`、`instance`、`class`、`singleton(…)`、インターフェイス、タプル、レコード、proc、インターセクション、型変数） → `unknown`（`unsupported_type`、`dynamic_type`の後にチェック）。

### 包含: `compatible`

`S`のアーム`s`が`P`に含まれるのは、`P`のあるアーム`p`が次のいずれかを満たすときです:

- 名前解決・エイリアス展開後、型引数を含めて`s`と等しい（ユニオンはアーム集合として比較）（`equal`）;
- そのRBS祖先にリテラル`s`のクラスを含む非ジェネリッククラス（`literal_class_ancestor`）;または
- クラスインスタンス`s`のRBS祖先である非ジェネリッククラス/モジュール（`class_ancestor`）。

RBS祖先にはプロジェクト宣言が含まれますが、既知のRuby/RBS不一致を持つクラス（`MemberConsistency::RbsProof::UNRELIABLE_ANCESTRY`、例: `Tempfile`）は除外されます。`S`のすべてのアームが含まれるとき`compatible`が成り立ちます。

### 非包含: `conflict`

`S`のアーム`s`が`P`のどのアーム`p`とも値を共有しないとき、`s`は`P`と互いに素です（`Environment::MemberConsistency::Comparator#disjoint?`）:

- 異なるリテラル（`distinct_literals`）;
- そのクラスがRBS祖先`p`を欠くリテラル（`literal_outside_class`）;
- どちらも他方のRBS祖先ではない2つのクラスインスタンス（`unrelated_classes`）。

§ Grammarのconflictガードを通過する信頼されたRubyコア/stdlib**クラス**（モジュール、プロジェクトクラス、gemクラスは不可; `RbsProof#class_ancestors`）のみが互いに素であることを証明します;型引数は無視されます。`S`のあるアームが`P`と互いに素であり、かつ`compatible`が成り立たないとき、`conflict`が成り立ちます。重複のみでは`unproven`です。

## サブジェクト

契約は`basis == "contract"`かつちょうど1つのオーバーロード（マージされた`sig/` + インライン）を持たなければなりません。

- **戻り値:**契約オーバーロードの`return`スロット。
- **必須位置パラメータ:**サイトの`params`が位置パラメータ（`required`、`optional`、`rest`、`post`）内での`subject`のインデックスを与えます; `required`でなければなりません。両方の位置リストの長さが等しく、すべてのインデックスで同じ`kind`を持つ場合にのみそのインデックスの契約の位置パラメータを読み取ります（それ以外は`unmatched_parameter`）。契約のパラメータ名は無視されます。
- **必須キーワードパラメータ:**サイトが`subject`という名前の`keyreq`を宣言している場合、契約のその名前の`keyreq`を読み取ります（契約内で任意または不在の場合は`unmatched_parameter`）。

## 適合性フィクスチャ

`claims`を広告する前に、プロデューサーのスイートは隔離されたフィクスチャ上でCLIを実行し、リクエスト、ソース、シグネチャ、期待ドキュメント、stderr、および終了ステータスをピン留めしなければなりません（MUST）。対象範囲: 双方向の`compatible`/`conflict`（#2737を含む）;異なる綴り/エイリアス間での等しい型;より狭いパラメータ/より広い戻り値と重複の対比;プロジェクト祖先の包含と順位付け不可のプロジェクトクラス;プロジェクト名前空間、`paths:`外、再オープンされたコアクラス、トップレベル`def`におけるシャドウされた/相対名;相対gem名（`Faraday::Response`）;宣言の不一致/属性/欠落スパン;すべての`unknown`理由と`unavailable`; `invalid_claim`と`unsupported_grammar_feature`;すべての終了コード64整合性エラー;および`--claims`有無でのドキュメント等価性。
