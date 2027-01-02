---
title: "Rigor内部仕様"
description: "rigortype/rigor docs/internal-spec/README.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/README.md"
sourcePath: "docs/internal-spec/README.md"
sourceSha: "f8d5d783a87eed8ca69ff9f228cbce0fd22a984528813f3c5a0dbca2b3185e20"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3000
---

## ステータス

ドラフト。Rigorの解析器内部の契約（contract）（エンジン境界、プラグイン／APIサーフェス（surface）、永続化スキーマ、およびエディタ／ツールプロトコル）に関する正規仕様です。

これらの文書は、解析器が**内部的に公開し保証するもの**を規定します。型言語のセマンティクス（RBS相互運用、束、ナローイング（narrowing）、消去、診断ポリシー）は[`docs/type-specification/`](../type-specification/)にあり、本ディレクトリの記述が型言語の挙動と矛盾するときは型仕様が拘束します。

設計の根拠と却下された選択肢は[`docs/adr/`](../adr/)にあります。仕様とADRが観測可能な挙動について矛盾するときは、**仕様が拘束**し、ADRを修正すべきです。

## 規約

MUST、MUST NOT、SHOULD、SHOULD NOT、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と[RFC 8174](https://www.rfc-editor.org/rfc/rfc8174)に従います。例の中の型表現は[`docs/type-specification/`](../type-specification/)に従います。

## ドキュメントマップ

| 文書 | 範囲 |
| --- | --- |
| [internal-type-api.md](internal-type-api/) | 型オブジェクトの契約 — 不変性、構造的等価性、`Trinary`、`AcceptsResult`、`Combinator`、ルーティング。 |
| [inference-engine.md](inference-engine/) | エンジン契約 — `Scope#type_of`/`#evaluate`の純粋性、`TypingState`、`DiscoveryIndex`、ディスパッチ／呼び出しラダー境界、`OptimisticOrigin`、`Environment`。 |
| [reflection.md](reflection/) | `Rigor::Reflection` — クラスレジストリ、RBS、および発見済みファクト（fact）上の読み取り側ファサードと、エンジン向け定義サイトクエリ。 |
| [public-api.md](public-api/) | 公開プラグインAPI境界 — `PLUGIN_INTERFACE_MEMBERS`、ドリフト固定名前空間、内部サーフェス、昇格パス。 |
| [plugin.md](plugin/) | プラグイン契約 — `Base`、`Manifest`、`Services`、`Registry`、`TrustPolicy`/`IoBoundary`、キャッシュプロデューサー（`producer`/`cache_for`）。 |
| [macro-substrate.md](macro-substrate/) | マクロ／DSL展開 — `Plugin::Macro::*`（ティアA/B/C、`NestedClassTemplate`）および`TemplateUnit`（ティアD）。 |
| [flow-contribution.md](flow-contribution/) | `Rigor::FlowContribution`バンドル、`Element`/`Conflict`/`MergeResult`/`Fact`、権限ティア、およびマージポリシー。 |
| [dependency-source-inference.md](dependency-source-inference/) | オプトイン依存関係ソース推論（ADR-10）— 設定、ウォーカー除外、ディスパッチャーティア、予算、キャッシュスライス（slice）、診断。 |
| [cache.md](cache/) | `Rigor::Cache` — `Descriptor`、`Store`、キー付け不変条件、`IncrementalSnapshot`、バンドル済みRBSプロデューサー、CLIの可観測性。 |
| [effect-summaries.md](effect-summaries/) | エフェクトサマリー（ADR-103）— 観測的収集、単位配置、カタログ姿勢、伝播束、エンベロープ、スナップショット、キャッシング。 |
| [config.md](config/) | `.rigor.yml`セマンティクス — 信頼できる情報源、検証ティア、パス解決、予約名前空間、予約パイプライン（ADR-99）。 |
| [diagnostic-shape.md](diagnostic-shape/) | `Rigor::Analysis::Diagnostic` — フィールド、JSONエンリッチメント、位置規約、`qualified_rule`の由来。 |
| [baseline.md](baseline/) | `Rigor::Analysis::Baseline` — `[file, rule, message_regex]`バケットキー導出とマッチモード（ADR-22）。 |
| [worker-session.md](worker-session/) | `WorkerSession` — 共有可能な入力、ワーカーごとの所有権、ドレインおよび逐次等価性契約（ADR-15）。 |
| [language-server.md](language-server/) | `rigor lsp` — UTF-16位置、リクエスト順序付け／キャンセル、フレーミング、リクエストスコープ／キャッシュ、エディタ設定、プロバイダ。 |
| [navigation.md](navigation/) | `rigor definition` / `references` / `symbols` — ターゲット、シンボル解決、`navigation/v0` JSONスキーマ、終了コード（ADR-142）。 |
| [mcp.md](mcp/) | `rigor mcp` — stdio JSON-RPC、プロトコル時代、メソッド、スキル拡張、ツールカタログ、保持ワールド、結果エンベロープ（ADR-33）。 |
| [lens.md](lens/) | `rigor lens` — `lens/v0`計算、JSONスキーマ、サイト、省略、メンバー、スロット、アンカー（ADR-113、実験的）。 |
| [lens-claims.md](lens-claims/) | `rigor lens --claims` — `lens-claims/v0`リクエスト／レスポンス、判定、文法、`documentation_coverage`関係（ADR-113）。 |
