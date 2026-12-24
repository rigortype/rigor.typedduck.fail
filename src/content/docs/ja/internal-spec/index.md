---
title: "Rigor内部仕様"
description: "rigortype/rigor docs/internal-spec/README.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/README.md"
sourcePath: "docs/internal-spec/README.md"
sourceSha: "f361ecae96123543c7535115831a6faa3b105a3fba5275c1dd72d6e1206f5d10"
sourceCommit: "ddc8d375a3db70284858b7a5e58b502ae542842e"
sourceDate: "2026-12-24T01:39:32+09:00"
translationStatus: "translated"
sidebar:
  order: 3000
---

## ステータス

ドラフト。このディレクトリはRigorの解析器内部の契約（contract）に関する正規仕様です。下流の機能が依存するエンジン表面と、プラグイン・ルール・CLIコンポーネントが利用する型オブジェクトの公開モデルを定義します。

`docs/internal-spec/`以下の文書は、解析器が**内部的に何で構成されているか**を記述します。エンジンとプラグインのコードが守らなければならない不変な形（shape）、公開メソッド表面、同一性ルール、正規化ルーティング、安定性保証を扱います。型言語の**セマンティクス**（RBS相互運用、値束、ナローイング（narrowing）規則、正規化規則、消去規則、診断識別子）は[`docs/type-specification/`](../type-specification/)にあり、本ディレクトリの記述が型言語の挙動と矛盾するときは型仕様が拘束します。

設計の根拠、決定の履歴、却下/保留された選択肢、未解決事項は`docs/adr/`（とりわけ型オブジェクトモデルについては`docs/adr/3-type-representation.md`）にあります。本仕様とADRが解析器の挙動について矛盾しているように見えるときは、**本仕様が拘束**し、ADRを修正すべきです。

## 規約

本仕様で使うMUST、MUST NOT、SHOULD、SHOULD NOT、MAYのキーワードは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と[RFC 8174](https://www.rfc-editor.org/rfc/rfc8174)に従って解釈します。

Rubyの識別子（`Rigor::Type`、`Rigor::Trinary`、`Rigor::Type::Combinator`など）は本仕様で使う仮の名前です。記述する契約が保たれている限り、実装段階で改名してかまいません。例の中の型表現は[`docs/type-specification/`](../type-specification/)の規約に従います。

## 他文書との関係

- [`docs/type-specification/`](../type-specification/)は型言語の**意味**を定義します。本ディレクトリは、その意味を満たすために解析器が**公開する**ものを定義します。
- [`docs/adr/1-types.md`](../adr/1-types/)は型モデルの根拠を記録します。型仕様は結果として現れる挙動を拘束し、本ディレクトリは結果として現れる内部契約を拘束します。
- [`docs/adr/2-extension-api.md`](../adr/2-extension-api/)は拡張APIの決定を記録します。その決定の一部（Type問い合わせ、Scope問い合わせ、ケイパビリティ（capability）ロール適合）は本書で規範的になり、ADRは引き続き根拠の文書です。
- [`docs/adr/3-type-representation.md`](../adr/3-type-representation/)は内部型表現の根拠と未解決事項を記録します。安定した決定は[`internal-type-api.md`](internal-type-api/)で規範的になります。
- [`docs/adr/4-type-inference-engine.md`](../adr/4-type-inference-engine/)は型推論エンジンの根拠、スライス（slice）のロードマップ、ADR-3の未解決事項に対する暫定回答を記録します。安定した決定は[`inference-engine.md`](inference-engine/)で規範的になります。

## 読み順

| 文書 | 範囲 |
| --- | --- |
| [implementation-expectations.md](implementation-expectations/) | エンジン表面 — `Scope`、ファクトストア、効果モデル、ケイパビリティロール推論、正規化、RBS消去のルーティング、公開安定性ルール。 |
| [internal-type-api.md](internal-type-api/) | 型オブジェクトの公開契約 — メソッド表面、同一性と等価性、不変性、ファクトリー経由の正規化ルーティング、診断表示のルーティング。 |
| [inference-engine.md](inference-engine/) | `Rigor::Scope#type_of(node)`問い合わせ — 純粋性、不変なScope規律、`Dynamic[top]`への安全フォールバックポリシー、環境ローディング境界。 |
| [reflection.md](reflection/) | `Rigor::Reflection`読み取り側ファサード — `ClassRegistry` + `RbsLoader` + `Scope`で発見した事実を統合した読み取り表面。v0.1.0のプラグインAPIレディネス向け公開読み取り表面。 |
| [cache.md](cache/) | `Rigor::Cache`層 — ディスクリプタスキーマ、ファイルシステム実装のStore、最初のキャッシュ生成器（`RbsConstantTable`）、CLIの可観測性、診断provenance。 |
| [config.md](config/) | `.rigor.yml`のセマンティクス — 対等な2つの信頼できる情報源（`Configuration::DEFAULTS`とJSONスキーマ）、3つの検証ティアとそれぞれの失敗モード、予約された名前空間（スキーマで検査されるが評価はされない）、姉妹実装のキーのための予約パイプライン（ADR-99）。 |
| [flow-contribution.md](flow-contribution/) | `Rigor::FlowContribution`バンドル — プラグイン、`RBS::Extended`注釈、組み込みナローイングルールが、単一の呼び出しエッジで解析器に事実と効果を渡すための公開パッケージ。 |
| [flow-contribution-merger.md](flow-contribution-merger/) | `Rigor::FlowContribution::Merger` — 1つの呼び出しエッジでの複数の貢献を、権限ティアと競合検出を備えた単一のタグ付き要素リストへ畳み込む決定論的なマージポリシー。 |
| [plugin.md](plugin/) | プラグイン契約 — `Rigor::Plugin::Base`、`Manifest`（すべての拡張フィールド）、`Loader` / `Registry`の登録 + トポロジカル順序付け、`Services`注入。 |
| [plugin-trust.md](plugin-trust/) | プラグインのトラスト & I/Oポリシー — `TrustPolicy`（`trusted_gems`、`allowed_read_roots`、`network_policy`）、仲介されたファイル / ネットワーク表面である`IoBoundary`、`Services`の追加。 |
| [plugin-cache-producers.md](plugin-cache-producers/) | プラグイン側のキャッシュプロデューサー — `Plugin::Base.producer` DSL（`watch:`を含む）、記録して検証する`#cache_for`呼び出し可能オブジェクト、ディスクリプタの自動プレフィックス、`producer_value` / `producer_error`ヘルパー。 |
| [macro-substrate.md](macro-substrate/) | マクロ / DSL展開基盤 — プラグインがメタプログラミングライブラリの呼び出し形（shape）をRigorに教えるために宣言する`Plugin::Macro::*`値オブジェクトのシェイプ（shape）（ティアA/B/C/D + ネストクラス放出）（ADR-16 / ADR-18 / ADR-36）。 |
| [public-api.md](public-api/) | 公開APIの安定境界 — プラグイン契約が設計対象とする名前空間（`Rigor::Scope`、`Type`、`Environment`、`Reflection`、`FlowContribution`、`Diagnostic`）、および内部に留めておく表面。 |
| [diagnostic-shape.md](diagnostic-shape/) | `Rigor::Analysis::Diagnostic`のフィールドシェイプ（shape）— フィールド、`from_node` / `from_location`の位置規約、`qualified_rule`の導出 + provenance。記述的で、まだロックされていない（`public-api.md`を参照）。 |
| [mcp.md](mcp/) | `rigor mcp` — stdioトランスポート、リクエストごとのプロトコル時代選択（レガシー`initialize`およびリビジョン2026-07-28）、メソッドテーブルとエラーコード、ツールカタログと各ツールのCLI argv、`isError`ルールと追加コンテンツブロック、および予約済み拡張機能継ぎ目（ADR-33）。 |
| [language-server.md](language-server/) | `rigor lsp` — クライアントが`initializationOptions`および`workspace/didChangeConfiguration`で送信するエディタ設定: 表示専用スコープ、受理されるキー、無視されログに記録されるもの、およびプロジェクトのエディタに対する優先順位（#2726）。 |
| [lens.md](lens/) | `rigor lens`出力 — `lens/v0`リビジョン1: check等価の計算、起動と終了ステータス、シリアライズ規約、サイトとメンバー、タグ付きスロット、アンカー（ADR-113）。実験的。 |
| [lens-claims.md](lens-claims/) | `rigor lens --claims` — ドキュメント主張チェック、リビジョン1: リクエスト、整合性エラー、判定と理由、主張文法、有向の`documentation_coverage`関係とその信頼済み証明フラグメント（ADR-113、2026-11-04改訂）。実装済み、v0.4.8でリリース。 |
| [navigation.md](navigation/) | エージェント向けナビゲーションコマンド（`rigor definition`、`rigor references`）— ターゲット、シンボル解決、`navigation/v0`ドキュメント、終了コード（ADR-142）。実験的。 |
| [baseline.md](baseline/) | ベースライン（baseline）のバケットキー導出 — `[file, rule, message_regex]`のタプル、パスの相対化、`:rule` / `:message`のマッチモード（ADR-22）。 |
| [worker-session.md](worker-session/) | ワーカーセッションプロトコル — `WorkerSession`の共有可能な入力、ワーカーごとの所有境界、並列解析の背後にある逐次等価性契約（ADR-15）。 |
| [dependency-source-inference.md](dependency-source-inference/) | オプトイン依存関係ソース推論（ADR-10）— `dependencies.source_inference:`設定、ウォーカー / ディスパッチャーティア、`DependencyEntry`キャッシュスライス、`dynamic.dependency-source.*`診断ファミリー。 |
| [effect-summaries.md](effect-summaries/) | エフェクトラベルの収集と伝播（ADR-103）— `effects:`有効化スイッチとオフのときのコスト、単位の同一性、スキャンが観測してよいもの、ファイルごとの形とマージ、プール後の不動点、フェイルソフトのレベル。 |

このリストは、追加の内部契約が安定するにつれて拡大します。
