---
title: "`rigor lens`出力: `lens/v0`、リビジョン1"
description: "rigortype/rigor docs/internal-spec/lens.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/lens.md"
sourcePath: "docs/internal-spec/lens.md"
sourceSha: "318f0945bca653fe9921a19fa6d5f322e58da8ac2f9bb44b020abb2079b0bb51"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実験的**。`rigor lens`の拘束力のある仕様（[ADR-113](../../adr/113-rigor-lens/)）。`lens/v1`まで互換性保証の対象外です（[`docs/compatibility.md`](../../compatibility/)）;破壊的変更は`revision`をバンプします。型文字列と診断の発火は契約になりません（ADR-50）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)に従います。

## 計算、呼び出し、および規約

```text
rigor lens [--format text|json] [--config FILE] [--workers N] FILE...
```

- **計算:** `--incremental`で実行します（`rigor check --incremental`とスナップショットを共有し、対象を解析対象セットに強制的に組み込みます）。診断（ベースライン前）と宣言ファクトは`rigor check --no-cache`と一致しなければなりません（MUST）。`analysis.run-diagnostics`からは回答できません。
- **引数と終了ステータス:**重複した対象は引数ごとに1つの`files`エントリーを生成します（後続のコピーは`status: "duplicate"`を報告）。終了コード`0`: `>= 1`個の対象が`ok`、`1`: `ok`なし（JSONは引き続き書き出される）、`64`: 使用法/設定エラー（JSONなし）、`70`: 致命的クラッシュ（JSONなし;単一対象の失敗は`status: "failed"`を報告）。
- **規約:**パスは`/`セパレータを用いた作業ディレクトリ相対です（計算された絶対パスなし;ドキュメントはcwdに束縛されます）。スパンは`{start_line, start_column, end_line, end_column, start_offset, end_offset}`（1始まり行、0始まり・終端排他的バイト列/オフセット）です。ダイジェストは`xxh3-64:<16 lowercase hex>`です。各オブジェクト種類のすべてのフィールドは常に存在します（空のときは`null`または`[]`）;欠落したフィールドはケイパビリティの欠如を示します。

## ドキュメントとコンテキスト

トップレベルJSON: `schema`（`"lens/v0"`）、`revision`（`1`）、`producer`（`{name, version, engine_source}`）、`context`、`capabilities`（`["class", "module", "method", "attribute", "constant", "module_function", "builder", "alias", "body_return", "diagnostics", "inputs", "claims", "extrbs"]`）、`files`、`members`、`claims`（`--claims`でない限り`null`、[`lens-claims.md`](../lens-claims/)）。

- **`context`:** `config`、`target_ruby`、`rbs_version`、`signature_roots`、`signature_digest`、`plugins`（`[{id, version}]`）、`lockfiles`（`[{path, digest}]`）、`digest`（他のすべての`context`フィールドに対する不透明な等価性ダイジェスト）。

## `files`エントリー

各エントリーは`argument`、`path`、`status`（`ok` | `not_found` | `not_ruby` | `outside_project` | `duplicate` | `parse_error` | `failed`）、`reason`、`digest`、`complete`（`omissions.empty?`）、`omissions`、`sites`、`diagnostics`（`[{rule, severity, message, line, column}]`、1始まり）、および`inputs`（読み取られたプロジェクトRubyファイルの`[{path, digest}]`;シグネチャ/gem/プラグインを除外するため、不変の`inputs`は不変のファクトの証明にはなりません）を持ちます。

- **モデル化されるサイト:** `class` / `module`本体、`def` / `def self.x` / `class << self` `def` / トップレベル`def`（`Object`インスタンス`private`）、直接の`attr_*`、直接の素の`X = value`（`constant`）、直接の`Foo = Data.define(:a, ...)` / `Struct.new(:a, ...)`（`builder`、`class` + `attribute`フィールドサイト + ブロックメソッドを出力）、リテラル名を持つ直接の`alias` / `alias_method`（`alias`）、モジュール内の素の`module_function`の後の直接の`def`（`module_function: true`）。
- **省略（`[{kind, owner, scope, name, span, reason: "unsupported_kind"}]`）:**複合/パス/非直接の定数書き込み、非モデル化`Data`/`Struct`形式、計算済み/ラップされた/制御フロー`alias`、`define_method`、非`self` `def`、ブロック内の宣言、`class << obj`、`refine`、プラグイン合成メンバー、および名前付き/トグル/制御フロー`module_function`。`(owner, scope)`かつ`name: null`の省略は、その側のすべてのメンバーのプロジェクト定義として数えます。

## `sites`

フィールド: `key`（`<path>:<start_offset>-<end_offset>:<ordinal>`、一時的）、`kind`（`class` | `module` | `method` | `attribute` | `constant`）、`name`、`owner`、`scope`（`instance` | `singleton` | `null`）、`attribute`（`reader` | `writer` | `accessor` | `null`）、`members`、`builder`（`"data"` | `"struct"` | `null`）、`alias_of`、`value`（定数スロット）、`module_function`、`ordinal`、`span`、`contract_span`、`anchor`、`visibility`（`public` | `protected` | `private` | `null`）、`contract`（`"inline"` | `null`）、`params`、`block`、`body_return`。

- **定数`value`:**ファイル横断で推論された値（`inferred`）、そうでなければRBS宣言（`sig` / `library` / 同一ファイル内の後置`inline`）、そうでなければ`unavailable`（`not_computed`）。
- **`visibility`:**ファイルローカルな可視性呼び出し（`initialize*`/`respond_to_missing?`のデフォルトは`private`;トップレベル`def`は`private`;条件付き/動的/部分的呼び出し → `null`）;定数は直接の`private_constant`に従います。
- **`contract`:**サイトが契約コメント（`@extrbs`を含む）を持ち、かつデフォルト化されていないインライン宣言でメンバーを定義している場合に限り`"inline"`（`inferred-signature`およびブロックのみの注釈は`null`のまま）。

## `members`と`slots`

要求されたファイルで定義された`(owner, scope, name)`ごとに1エントリー（`module_function`は両側を出力;シングルトン戻り値は本体が`self`/`super`/ivar/cvarに触れるか`owner`を返す場合はドロップ）。

- **メンバーフィールド:** `owner`、`scope`、`name`、`kind`（`method` | `attribute`）、`visibility`（共通可視性または`null`）、`sites`、`also_defined_at`（`[{path, line}]`）、`basis`（`contract` | `single_site` | `contested`）、`overloads`（`[{rbs, params, block, return}]`）。
  - `params`: `[{name, kind, type}]`（`kind`: `required` | `optional` | `rest` | `post` | `keyreq` | `key` | `keyrest`;無名なら`name`は`null`; `type`はスロットで、未宣言パラメータは`dynamic` `provenance: "inferred"` / `cause: "inferred_return_untyped"`となる）、または`...` / `(?)` / 読み取り不能な契約では`null`。
  - `block`: `{required, type}`（`type`は波括弧内のブロックのRBS関数型、例: `(::Integer) -> void`を運ぶスロット）、または宣言/検出なしなら`null`（契約なしの`&blk`または非ネスト`yield`は`{required: false, type: <dynamic>}`を出力;デフォルトの`?{ (?) -> untyped }`ブロックは宣言済みとして読み取らない）。
  - `rbs`: 記述された`%a{rigor:v1:…}`アノテーションを先頭にした`sig-gen`表記、またはいずれかのスロットが`unavailable`なら`null`。
- **デフォルト化されたインラインマーク:** `rigor:v1:inferred-signature`は契約ではありません;`rigor:v1:inferred-return`は推論された`return`（`contested`なら`unavailable`）を持つ`basis: "contract"`です。
- **スロット状態:**
  - `typed`: `{type, provenance, path, from_site}`（`provenance`: `sig` | `inline` | `inferred` | `plugin:<id>` | `library`）。
  - `dynamic`: `{type: "untyped", provenance, path, from_site, cause}`（ADR-75 `cause`または`null`）。
  - `unavailable`: `{reason}`（`contested` | `not_computed` | `definition_build_failed`;決して`"untyped"`とは綴られない）。

## アンカー

`anchor`は、以下をハッシュした`<1-based first line>:<low 16 bits xxh3-64 hex>`です: （1）連続する先行契約コメント（`#:`、`#[`、`# @rbs`、`# @extrbs`、およびインデントされた`@rbs`/`@extrbs`継続行; `#:nodoc:`/散文/マジックを除外）、（2）宣言スパンバイト列、および（3）宣言の最終行上の後置`#:`（ビルダーフィールドは代入の最初の行から後置`#:`のみをハッシュ）。コンシューマーはファイルの`digest`が動くたびに再関連付けしなければなりません（MUST）。

*リビジョン1で省略されるもの:*名前付き型参照、継承メンバー、シンボル検索、プラグイン合成メンバー、分離された`@extrbs`プロバナンス、推論されたリファインメント、エフェクトラベル、ソース本体、および呼び出し元。
