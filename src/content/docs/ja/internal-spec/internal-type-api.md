---
title: "内部型API"
description: "rigortype/rigor docs/internal-spec/internal-type-api.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/internal-type-api.md"
sourcePath: "docs/internal-spec/internal-type-api.md"
sourceSha: "349b01341028f138331d2ea9f6addc862acf8cb37f3ec93c223cb3b56d1ce288"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

Rigorの型キャリア（carrier）、結果値オブジェクト、およびファクトリーエントリーポイントのRuby契約（contract）（[ADR-3](../../adr/3-type-representation/)）を規定します。型言語のセマンティクスについては[`docs/type-specification/`](../../type-specification/)が拘束します。

> **ステータス（[ADR-92](../../adr/92-normative-status-fidelity/)）:**
> - **実装済み:**同一性／不変性ルール、`describe(verbosity)`、`erase_to_rbs`、`accepts(other, mode:)`（`AcceptanceRouter`経由でルーティング）、`Rigor::Trinary`、`Rigor::Type::AcceptsResult`、および`Rigor::Type::Combinator`。
> - **未実装（抽象的な目標サーフェス（surface））:** `normalize`、`traverse`、`consistent_with`、`equal_value`、`subtype_of`、およびキャリアごとのケイパビリティ（capability）／射影／構造クエリメソッド（`has_method`、`method`、`members`、`key_type`、`value_type`、`tuple_arity`、`iterable_*`）。サブタイピング（subtyping）および互換性述語は現在`Rigor::Inference::Acceptance`と`Rigor::Type::Combinator`上に置かれています。

## スコープ

拘束するもの: 不変性、構造的同一性、`Trinary`、`AcceptsResult`、`Combinator`ファクトリー正規化、ラッパー合成、および[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)（`describe`）と[`rbs-erasure.md`](../../type-specification/rbs-erasure/)（`erase_to_rbs`）へのルーティング。

具体的な`Rigor::Type::*`キャリアクラスや`?`サフィックスの綴り（ADR-3の未解決問題）は拘束**しません**。

## 同一性と不変性

- すべての型オブジェクトは構築時に`freeze`されなければならず（MUST）、構築後の変更は契約違反です。
- `==`、`eql?`、および`hash`は構造的（オブジェクト同一性から独立）でなければならず（MUST）、判別子を含みます（例: `Constant[1] != Constant[1.0]`）。フライウェイト化は最適化に使用してもかまいません（MAY）が、正確さのために必須であってはなりません（MUST NOT）。
- キャリアは[`sig/rigor/type.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/type.rbs)の`_Type`に適合します。`Rigor::Type`はドキュメント専用の名前空間です（キャリアは振る舞いのためにこれを継承したり`include`したりしてはなりません（MUST NOT））。

## `Rigor::Trinary`

三値論理（[`relations-and-certainty.md`](../../type-specification/relations-and-certainty/)）:

- フライウェイトファクトリー`Trinary.yes`、`Trinary.no`、`Trinary.maybe`（`equal?`、`==`、`eql?`を満たす）および`Trinary.from_symbol`。
- `yes?`、`no?`、`maybe?`のみがブール値を返します（`?`規約）。
- コンビネータ`and(other)`、`or(other)`、`negate`（`yes ↔ no`、`maybe → maybe`）は`Rigor::Trinary`を返します。
- 暗黙にブール値へ強制変換されてはならず（MUST NOT）、`maybe`は繰り返しの証拠によって`yes`に昇格されてはなりません（MUST NOT）。

## `Rigor::Type::AcceptsResult`

`accepts(other, mode:)`向けの不変かつ構造的に比較可能な結果オブジェクト:

- フィールド: `trinary`（`Rigor::Trinary`）、`mode`（`:gradual`、`:declared`、または予約済み`:strict`）、`reasons`（凍結された`Array<String>`、表示／ロギング専用）。
- `yes?`、`no?`、`maybe?`は`trinary`に委譲（唯一の`?`述語）。
- `with_reason(reason)`は`reason`を末尾に追加した新しいインスタンスを返す（`nil`/空では`self`を返す）。
- 構造的等価性は`(trinary, mode, reasons)`を比較します。

## `Rigor::Type::Combinator`と合成

- 本番コードは[`normalization.md`](../../type-specification/normalization/)に従って正規化をルーティングする`Rigor::Type::Combinator`（`top`、`bot`、`untyped`、`nominal_of`、`singleton_of`、`constant_of`、`union`、`intersection`、`difference`、`complement_within`、`refine`、`dynamic`、…）を通じて型を構築しなければなりません（MUST）。直接キャリアコンストラクタは内部専用であり、インスタンスは変更するコンビネータを公開してはなりません（MUST NOT）。
- `Combinator.untyped?(type)`（[ADR-130](../../adr/130-interface-typed-values-dispatch-under-untyped-parity/)）は`Dynamic[top]`およびファセットが`untyped`に消去される任意の`Dynamic`に対して`true`を返します。緩和チェックは`Top`や`untyped`と比較するのではなく`untyped?`を使用しなければなりません（MUST）。
- ラッパー（`Dynamic[T]`、リファインメント、`Union`、`Intersection`、`Difference`、`Complement`、ジェネリックキャリア）は（継承ではなく）内部の`Rigor::Type`参照を通じて合成し、来歴を保持しなければなりません（MUST）。

## キャリア操作と安定性

- `describe(verbosity)`は[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)、[`type-operators.md`](../../type-specification/type-operators/)、および[`rbs-erasure.md`](../../type-specification/rbs-erasure/)に従って診断文字列をレンダリングします（`inspect`はデバッグ専用）。
- `erase_to_rbs`は[`rbs-erasure.md`](../../type-specification/rbs-erasure/)に従って保守的で有効なRBS文字列を返します。
- **メジャーバージョン内で安定:** `Trinary`、`AcceptsResult`、`Combinator`ファクトリー正規化ルーティング、`describe`/`erase_to_rbs`/`accepts`ルーティング、およびラッパー合成。具体的な`Rigor::Type::*`クラスはADR-3が解決するまで内部のままです。
