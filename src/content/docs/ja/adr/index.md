---
title: "アーキテクチャ決定記録"
description: "rigortype/rigor docs/adr/README.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/adr/README.md"
sourcePath: "docs/adr/README.md"
sourceSha: "2022e1d7e933e0c2929d2ad11d5ff8ebdb1e5412c58add988eebcec8347ce49c"
sourceCommit: "ddc8d375a3db70284858b7a5e58b502ae542842e"
sourceDate: "2026-12-23T18:49:18+09:00"
translationStatus: "translated"
sidebar:
  order: 4000
---

このディレクトリにはRigorのアーキテクチャ決定記録（Architecture Decision Records、ADR）が含まれています。各ドキュメントは、重要な設計上の決定、その背景、検討された選択肢、そして結果を記録しています。

## 読み方

- **ADR-0**は基礎ドキュメントです — プロジェクトの中核的な原則とアーキテクチャを知るには、ここから始めてください。
- **ADR-1**から**ADR-3**は型モデル、拡張API、型表現を定義します — アナライザーの概念的な中核です。
- 番号の大きいADRは基礎の上に構築されており、必要に応じて読むことができます。
- 各ADRには**Status**フィールドがあります：`Accepted`、`Proposed`、`Superseded`のいずれかです。[ADR-133](133-adr-status-decision-and-pointers/)のもとでは、決定の語と日付（および文書全体の後継に対する`Superseded by ADR-N`）のみであり、それ以外の記述は含まれません。新しいADRはすべてこの形式を使用します。`Accepted`にはトリガーの背後への先送りの決定も含まれます。提案はDraft PR内では`Proposed`と読み取られますが、そのまま着地することはありません: ゲートがDraft以外のすべてのCI実行で失敗させるため、`Proposed`のADRを含むready状態のPRは赤くなります（ADR-133 § 2026-12-02の改訂）。進捗は状態を持たないissueポインタの`Tracked in:`行で表します。本文は日付付きの`## Amendment`セクションによって変更され、何が着地したかの履歴はADRではなく`git log`、issue、およびPRにあります。2026-12-02（#3505）以降、すべてのADRがこの形式になっています。
- ADR-111のみが文書全体の`Superseded`ステータスを持ちます: これはProposedの勧告であり、ADR-112が逆の裁定を下したためです。コーパス内の他のすべての置き換えは**部分的**です: 残りのADRが維持される一方で、1つの作業上の決定、スライス、または却下された代替案の行が追い越されます。部分的な置き換えによってステータスの語が変わることはありません。これは双方の該当箇所に`> **[ADR-N](49-adr-authoring-guidelines/) (§ X / WDn)により部分的に置き換えられました。** <何が変更されたか>`とマークされます ── [ADR-49](49-adr-authoring-guidelines/)の軸6の注記を参照してください。

## 索引

| # | Title | Status |
| --- | --- | --- |
| ADR-0 | [Rigorの基盤とコアアーキテクチャ](0-concept/) | Accepted, 2026-04-26 |
| ADR-1 | [型モデルとRBSスーパーセット戦略](1-types/) | Accepted, 2026-05-29 |
| ADR-2 | [拡張API戦略](2-extension-api/) | Accepted, 2026-05-29; ADR-11を部分的に置き換え |
| ADR-3 | [内部型表現](3-type-representation/) | Accepted, 2026-05-29 |
| ADR-4 | [型推論エンジンと`Scope#type_of`クエリ](4-type-inference-engine/) | Accepted, 2026-05-29 |
| ADR-5 | [Rigor型のロバストネス原則](5-robustness-principle/) | Accepted, 2026-05-29 |
| ADR-6 | [キャッシュ永続化バックエンド](6-cache-persistence-backend/) | Accepted, 2026-05-23; ADR-54により部分的に置き換え |
| ADR-7 | [v0.1.0スライス4〜6作業上の決定](7-v010-slice-decisions/) | Accepted, 2026-05-06; ADR-54により部分的に置き換え |
| ADR-8 | [Steepに着想を得た改善](8-steep-inspired-improvements/) | Accepted, 2026-05-06 |
| ADR-9 | [クロスプラグインAPI](9-cross-plugin-api/) | Accepted, 2026-05-29 |
| ADR-10 | [オプトイン依存関係ソース推論](10-dependency-source-inference/) | Accepted, 2026-05-23 |
| ADR-11 | [プラグインアダプタとしてのSorbet入力](11-sorbet-input-adapter/) | Accepted, 2026-05-23; ADR-2およびADR-52により部分的に置き換え |
| ADR-12 | [dry-rbプラグインパッケージング](12-dry-rb-packaging/) | Accepted, 2026-05-16; ADR-31により部分的に置き換え |
| ADR-13 | [`TypeNode`リゾルバプラグインフック + TypeScriptユーティリティ型アダプタ](13-typenode-resolver-plugin/) | Accepted, 2026-05-23 |
| ADR-14 | [推論からのRBSシグネチャ生成と拡張](14-rbs-sig-generation/) | Accepted, 2026-05-23 |
| ADR-15 | [アナライザーのRactorベース並行性モデル](15-ractor-concurrency/) | Accepted, 2026-05-23 |
| ADR-16 | [マクロ / DSL展開基板](16-macro-expansion/) | Accepted, 2026-05-15 |
| ADR-17 | [プロジェクト側monkey-patchの事前評価](17-monkey-patch-pre-evaluation/) | Accepted, 2026-05-29 |
| ADR-18 | [基板の呼び出しサイトごとの戻り値型DSL](18-substrate-per-call-site-return-type/) | Accepted, 2026-05-29 |
| ADR-19 | [言語サーバーのパッケージング](19-language-server-packaging/) | Accepted, 2026-05-17 |
| ADR-20 | [軽量高階多相性（Lightweight HKT）](20-lightweight-hkt/) | Accepted, 2026-05-18 |
| ADR-21 | [Rubydex評価（基礎、バックエンド、ツール？）](21-rubydex-evaluation/) | Accepted, 2026-12-02; ADR-102により部分的に置き換え |
| ADR-22 | [ベースラインメカニズム + プロジェクトオンボーディングSKILL](22-baseline-and-project-onboarding/) | Accepted, 2026-05-23 |
| ADR-23 | [診断トリアージコマンド（`rigor triage`）](23-diagnostic-triage-command/) | Accepted, 2026-05-23 |
| ADR-24 | [implicit-selfメソッド呼び出し解決](24-self-method-call-resolution/) | Accepted, 2026-05-23 |
| ADR-25 | [プラグインが提供するRBSシグネチャ](25-plugin-contributed-rbs/) | Accepted, 2026-05-21 |
| ADR-26 | [ActiveRecord relationの型付け](26-activerecord-relation-typing/) | Accepted, 2026-05-22 |
| ADR-27 | [ツール配布・インストールモデル](27-tool-distribution-model/) | Accepted, 2026-05-29 |
| ADR-28 | [パススコープのメソッドプロトコル契約](28-path-scoped-protocol-contracts/) | Accepted, 2026-05-23 |
| ADR-29 | [ブラウザプレイグラウンド](29-browser-playground/) | Accepted, 2026-05-29 |
| ADR-30 | [`rigor-ffi`プラグインの形状](30-rigor-ffi-plugin-shape/) | Accepted, 2026-09-03 |
| ADR-31 | [貢献およびサプライチェーンポリシー](31-contribution-and-supply-chain-policy/) | Accepted, 2026-05-29; ADR-12を部分的に置き換え |
| ADR-32 | [オプトインプラグインとしてのインラインRBSコメント取り込み](32-rbs-inline-comment-ingestion/) | Accepted, 2026-05-29; ADR-93、ADR-112およびADR-141により部分的に置き換え; ADR-94を部分的に置き換え |
| ADR-33 | [MCPサーバーパッケージング](33-mcp-server/) | Accepted, 2026-05-29 |
| ADR-34 | [トップレベルのunresolved implicit-self呼び出しはデフォルトで警告する](34-toplevel-unresolved-self-call-default/) | Accepted, 2026-05-29; ADR-52により部分的に置き換え |
| ADR-35 | [オーバーライドのシグネチャ互換性（リスコフのシグネチャ規則）](35-override-signature-compatibility/) | Accepted, 2026-05-29 |
| ADR-36 | [マクロ基板のネストクラス生成ティア（Mangrove `Enum`）](36-mangrove-enum-nested-class-emission/) | Accepted, 2026-05-30 |
| ADR-37 | [プラグインのインターフェース分離（狭い拡張プロトコル）](37-plugin-interface-segregation/) | Accepted, 2026-06-02; ADR-52により部分的に置き換え |
| ADR-38 | [プラグインが宣言する追加イニシャライザー](38-additional-initializers/) | Accepted, 2026-06-02 |
| ADR-39 | [プラグインは対象ライブラリの安全なメソッドを直接呼び出せる](39-plugin-target-library-invocation/) | Accepted, 2026-06-02 |
| ADR-40 | [`config_schema`で宣言するデフォルト値（`{kind:, default:}`）](40-config-schema-defaults/) | Accepted, 2026-06-02 |
| ADR-41 | [推論バジェットの設計（配線、ヒット時ポリシー、計測ゲート付きデフォルト）](41-inference-budget-design/) | Accepted, 2026-12-02; ADR-55により部分的に置き換え |
| ADR-42 | [プラグインが提供する二項演算子の戻り値型（coerce方向）](42-plugin-binary-operator-return-types/) | Accepted, 2026-12-02 |
| ADR-43 | [RBS完全な祖先解決（許可リストによる継承メソッドのディスパッチ）](43-rbs-complete-ancestor-resolution/) | Accepted, 2026-06-03; ADR-114により部分的に置き換え |
| ADR-44 | [ディスパッチごと／ナローイングごとのアロケーションチャーン（Scope、CallContext）](44-dispatch-allocation-churn/) | Accepted, 2026-06-04 |
| ADR-45 | [変更なしプロジェクトの高速パス（実行結果キャッシュ）](45-unchanged-project-fast-path/) | Accepted, 2026-06-04 |
| ADR-46 | [ファイル間依存グラフによるインクリメンタル解析](46-incremental-dependency-graph/) | Accepted, 2026-06-05; ADR-134により部分的に置き換え |
| ADR-47 | [ナローイング駆動の節到達可能性（`flow.unreachable-clause`）](47-narrowing-driven-clause-reachability/) | Accepted, 2026-06-05; ADR-117により部分的に置き換え |
| ADR-48 | [Struct / Data値畳み込み（メンバーシェイプキャリア）](48-data-struct-value-folding/) | Accepted, 2026-06-05 |
| ADR-49 | [ADR執筆ガイドライン（必要十分なADRのためのルーブリック）](49-adr-authoring-guidelines/) | Accepted, 2026-06-05; ADR-133により部分的に置き換え |
| ADR-50 | [リリースエンジニアリングと安定化戦略（v0.2.0 → v1.0.0）](50-release-engineering-and-stability-strategy/) | Accepted, 2026-12-02 |
| ADR-51 | [CIネイティブな診断出力フォーマット](51-ci-diagnostic-output-formats/) | Accepted, 2026-06-06 |
| ADR-52 | [コンパイル済みプラグイン貢献ディスパッチ](52-compiled-plugin-contribution-dispatch/) | Accepted, 2026-06-10; ADR-11、ADR-34、ADR-37を部分的に置き換え |
| ADR-53 | [Scopeの発見インデックス分離 + チェックルールウォークの統合](53-scope-discovery-index-separation/) | Accepted, 2026-06-11; ADR-116により部分的に置き換え |
| ADR-54 | [キャッシュのスリム化: definitions-blobの廃止、ペイロード圧縮、デフォルトのエビクション](54-cache-slimming/) | Accepted, 2026-06-10; ADR-6およびADR-7を部分的に置き換え |
| ADR-55 | [再帰メソッドの戻り値型精度（定数引数の有界アンロール + 不動点の戻り値型サマリー）](55-recursive-return-precision/) | Accepted, 2026-06-11; ADR-41を部分的に置き換え |
| ADR-56 | [ブロックがキャプチャしたローカルのライトバックとループ本体の不動点（ミューテーション効果の健全性）](56-block-captured-local-mutation/) | Accepted, 2026-06-11; [`docs/internal-spec/inference-engine.md`](../internal-spec/inference-engine/)により部分的に置き換え |
| ADR-57 | [implicit-self呼び出しの戻り値採用ゲートを開く（ADR-24 WD3の再検討）](57-self-call-return-adoption/) | Accepted, 2026-06-12 |
| ADR-58 | [インスタンス変数のフィールド型付け: 宣言由来のnilポリシー、同種書き込みの読み取り、コンストラクタの確定代入](58-ivar-field-typing/) | Accepted, 2026-06-12; [`docs/internal-spec/inference-engine.md`](../internal-spec/inference-engine/)により部分的に置き換え |
| ADR-59 | [スペックのアサーションは実装のシグネチャではない](59-spec-assertions-are-not-signatures/) | Accepted, 2026-06-12 |
| ADR-60 | [フリーズ前のプラグイン契約統合](60-pre-freeze-plugin-contract-consolidation/) | Accepted, 2026-06-13 |
| ADR-61 | [エージェントに優しい診断統計（構造化セレクタ軸）](61-agent-friendly-diagnostic-statistics/) | Accepted, 2026-06-13 |
| ADR-62 | [アナライザーのミューテーションテスト（偽陰性／歯の計測）](62-mutation-testing-teeth-measurement/) | Accepted, 2026-06-13 |
| ADR-63 | [ユーザー向け型保護カバレッジ](63-type-protection-coverage/) | Accepted, 2026-06-14 |
| ADR-64 | [非nilの引数型不一致とcoerceの障壁](64-non-nil-argument-type-mismatch/) | Accepted, 2026-06-14 |
| ADR-65 | [診断の証拠ティアとドキュメントURL](65-diagnostic-evidence-tier-and-doc-url/) | Accepted, 2026-06-15 |
| ADR-66 | [タグ付きユニオンのメンバー型付け（タグキーによるナローイング）](66-discriminated-union-member-typing/) | Accepted, 2026-12-02 |
| ADR-67 | [パラメータ型推論（M3フロンティア）: 呼び出しサイトと本体内、精度加算的のみ](67-parameter-type-inference/) | Accepted, 2026-06-16 |
| ADR-68 | [プラグインが宣言可能なクラスビルダー畳み込み（Struct / Dataを超えるメンバーシェイプキャリア）](68-class-builder-folding/) | Accepted, 2026-12-02 |
| ADR-69 | [プラグイン可能なミューテーション基盤（キルオラクル + オペレータシーム）](69-pluggable-mutation-substrate/) | Accepted, 2026-06-17 |
| ADR-70 | [静的∪動的の融合保護カバレッジ](70-fused-protection-coverage/) | Accepted, 2026-06-17 |
| ADR-71 | [型ガイド付き外部インクリメンタルミューテーションテスト](71-type-guided-external-mutation-testing/) | Accepted, 2026-12-02 |
| ADR-72 | [Gemfile.lockでゲートされたバンドルRBSオーバーレイ](72-gemfile-lock-gated-rbs-overlays/) | Accepted, 2026-06-17 |
| ADR-73 | [SKILL駆動のRigorユーザー体験](73-skill-driven-user-experience/) | Accepted, 2026-06-20 |
| ADR-74 | [オフラインドキュメントアクセス（`rigor docs`）と`llms.txt`連携](74-offline-doc-access-and-llms-txt/) | Accepted, 2026-06-20 |
| ADR-75 | [`Dynamic[T]`の来歴（provenance）と説明](75-dynamic-provenance/) | Accepted, 2026-06-24 |
| ADR-76 | [`freeze` / `dup` / `clone`のエフェクトモデリングとシェイプキャリアの保存](76-effect-modeling-freeze-dup-shape-preservation/) | Accepted, 2026-06-24 |
| ADR-77 | [`rigor doctor`と`rigor upgrade`の証拠ルーティングコマンド](77-doctor-and-upgrade-commands/) | Accepted, 2026-06-24 |
| ADR-78 | [反射的な過剰畳み込みと`flow.always-truthy-condition`の許容範囲](78-reflexive-overfold-always-truthy/) | Accepted, 2026-06-26 |
| ADR-79 | [チェッカー固定の決定性よりRBSバージョン範囲への忠実性](79-rbs-version-range-over-pinned-determinism/) | Accepted, 2026-06-26 |
| ADR-80 | [`type_specifier`プラグインフックを`narrowing_facts`へ改名](80-narrowing-facts-rename/) | Accepted, 2026-06-26 |
| ADR-81 | [スキルセット最適化: スキルごとの鮮度 + `waza`評価スタンス](81-skill-set-optimization/) | Accepted, 2026-07-05 |
| ADR-82 | [`Dynamic[T]`の由来（provenance）配線: 実アプリでキャッチオールを打破する](82-dynamic-provenance-wiring/) | Accepted, 2026-07-06 |
| ADR-83 | [Dynamic-origin代数: `Dynamic`へ吸収せずユニオンアームを保つ](83-dynamic-origin-algebra/) | Accepted, 2026-07-11 |
| ADR-84 | [クロスファイル戻り値メモのスコープ設定とtaint-preciseなストアゲート](84-cross-file-return-memo-scoping/) | Accepted, 2026-07-13 |
| ADR-85 | [ファイルごとのシードバンドルと遅延def-nodeハンドル（事前パスのインクリメンタル化）](85-seed-bundles-and-lazy-def-node-handles/) | Accepted, 2026-07-13 |
| ADR-86 | [残余のホットパスに対する部分的ネイティブ拡張（却下;rigor-rsがネイティブ速度を所有する）](86-partial-native-extensions/) | Accepted, 2026-07-14; ADR-87により部分的に置き換え |
| ADR-87 | [ヌルビルドフロア: stat-then-digest検証、ゼロ変更のスナップショットスキップ、ヒットパスのブートスリム化](87-null-build-floor/) | Accepted, 2026-07-13; ADR-86を部分的に置き換え |
| ADR-88 | [インクリメンタルなプラグインファクトの健全性](88-incremental-plugin-fact-soundness/) | Accepted, 2026-07-14 |
| ADR-89 | [セマンティックな伝播ゲート: 宣言シェイプと観測キーの戻り値サマリー](89-semantic-propagation-gates/) | Accepted, 2026-07-14 |
| ADR-90 | [解析対象プロジェクトのバンドルからのターゲットライブラリ解決](90-target-library-resolution-from-project-bundle/) | Accepted, 2026-07-16 |
| ADR-91 | [Kernel組み込み畳み込みの所有権ゲート＋綴りパリティ不変条件](91-kernel-intrinsic-fold-ownership-gate/) | Accepted, 2026-07-16 |
| ADR-92 | [規範的ステータスの忠実性: 創設期の地層とdeclare-or-markゲート](92-normative-status-fidelity/) | Accepted, 2026-07-16 |
| ADR-93 | [デフォルトのrbs-inline取り込み: ADR-32のオプトインとalways-parse仕様の調停](93-default-rbs-inline-ingestion/) | Accepted, 2026-07-18; ADR-32を部分的に置き換え |
| ADR-94 | [インラインRBSリーダー: `RBS::InlineParser`とrbs 3.xの下限](94-rbs-inline-reader-and-the-rbs-3x-floor/) | Accepted, 2026-07-16; ADR-32およびADR-141により部分的に置き換え |
| ADR-95 | [Homebrew配布: シングルバイナリの後ろに先送り](95-homebrew-tap-deferral/) | Accepted, 2026-12-02 |
| ADR-96 | [プラグインのターゲットgem宣言、プラグインギャップ勧告、存在ゲート付きアンブレラ拡張](96-plugin-target-gems/) | Accepted, 2026-07-17 |
| ADR-97 | [索引エントリーはサマリーではない: ADR索引のバジェットとそのゲート](97-adr-index-budgets/) | Accepted, 2026-07-17; ADR-133により部分的に置き換え |
| ADR-98 | [開発フロー文書の役割: ハンドオフ、issue、changelog](98-development-flow-document-roles/) | Accepted, 2026-07-17 |
| ADR-99 | [設定スキーマは信頼できる情報源である: `.rigor.yml`のティアと予約パイプライン](99-config-schema-authority/) | Accepted, 2026-07-17 |
| ADR-100 | [`static.*`診断ファミリーの形状と`void_origins`サイドテーブル](100-static-diagnostic-family-and-void-origins/) | Accepted, 2026-07-18 |
| ADR-101 | [分岐の削除は楽観的にnilフリーとされたキャリアに依拠してはならない](101-optimistic-carrier-branch-elision/) | Accepted, 2026-08-06; ADR-117により部分的に置き換え |
| ADR-102 | [未使用コードの到達可能性レポートは診断ではなくレポートである](102-unused-code-reachability-report/) | Accepted, 2026-09-10; ADR-21を部分的に置き換え |
| ADR-103 | [エフェクトラベル: オプトインの、スナップショット優先のエフェクトシステム](103-effect-labels/) | Accepted, 2026-09-10 |
| ADR-104 | [エフェクトサーフェスのためのブートスリムプローブ](104-effects-boot-slim-probe/) | Accepted, 2026-08-26 |
| ADR-105 | [PRの着地フロー: 逐次マージとchangelogフラグメント](105-pr-landing-flow/) | Accepted, 2026-09-01; `AGENTS.md` §「Commit and PR Etiquette」により部分的に置き換え |
| ADR-106 | [スペックスイートのminitestへの移行](106-minitest-migration/) | Accepted, 2026-09-02 |
| ADR-107 | [Rigor自身のツリーにおけるチェック対象の型と型記述のないコメント](107-checked-types-and-typeless-comments/) | Accepted, 2026-09-08 |
| ADR-108 | [エージェントのための型の来歴: `rigor-type-oracle`スキルと導入プロジェクトの契約](108-type-provenance-for-agents/) | Accepted, 2026-09-08 |
| ADR-109 | [数値範囲リファインメントの記法およびセマンティクスとしてのRuby範囲リテラル](109-ruby-native-range-notation/) | Accepted, 2026-09-08 |
| ADR-110 | [継承された宣言はレシーバー自身の`def`より優先されない](110-inherited-declaration-precedence/) | Accepted, 2026-09-09 |
| ADR-111 | [リファインメントを`.rb`ファイル内のどこに書くか: 1つのキャリア、Rigor独自のコメント方言なし](111-inline-refinement-carrier/) | Superseded, 2026-09-19; ADR-112により置き換え |
| ADR-112 | [`@extrbs`: RBSで表現できないもののためのRigorが読み取るコメントチャンネル](112-extrbs-comment-channel/) | Accepted, 2026-09-19; ADR-32を部分的に置き換え |
| ADR-113 | [`rigor lens`: エージェントおよびツールのための、型の由来を持つ宣言マップ](113-rigor-lens/) | Accepted, 2026-09-19 |
| ADR-114 | [コアおよびstdlib RBSへの継承ディスパッチ](114-core-stdlib-ancestor-dispatch/) | Accepted, 2026-09-20; ADR-43を部分的に置き換え |
| ADR-115 | [piによるマルチモデルエージェントハーネス（自社ソフトウェア第一）](115-pi-multi-model-harness/) | Accepted, 2026-12-02 |
| ADR-116 | [エンジンのホットファイルの再構築: 増加する種類は1回宣言し、各走査は1回巡回する](116-hot-file-restructuring/) | Accepted, 2026-09-23; ADR-140により部分的に置き換え; ADR-53を部分的に置き換え |
| ADR-117 | [標準ストリーム: イディオムによって型付けされ、ランタイム契約によってチェックされる](117-standard-streams-typed-by-idiom/) | Accepted, 2026-09-26; ADR-47およびADR-101を部分的に置き換え |
| ADR-119 | [発見ファクトの確実性、解決チェーン上の候補セット読み取り](119-discovery-fact-certainty/) | Accepted, 2026-10-01; ADR-137により部分的に置き換え |
| ADR-120 | [デフォルトのローカル`check`ルートとしての`--incremental`](120-incremental-by-default/) | Accepted, 2026-12-02 |
| ADR-121 | [Rubyのrefinementを通じた呼び出しの型付け、および`Proc#refined`](121-ruby-refinement-typing/) | Accepted, 2026-10-09 |
| ADR-122 | [精度単調なRBSリファインメントとレイアウト安定なコード生成](122-precision-monotonic-rbs-refinement/) | Accepted, 2026-12-02 |
| ADR-123 | [マージキューへの着地と事後承認](123-merge-queue-and-post-hoc-approval/) | Accepted, 2026-10-19 |
| ADR-124 | [エディタのpublishがクロスファイル発見のシードになる](124-editor-publish-cross-file-discovery/) | Accepted, 2026-10-20 |
| ADR-125 | [プラグインが宣言する呼び出しごとのクラス](125-per-invocation-classes/) | Accepted, 2026-10-22 |
| ADR-126 | [1つのCLI文法、バージョニングされたJSONドキュメント、およびゲートされたコマンドカタログ](126-cli-grammar-and-catalogue/) | Accepted, 2026-10-30 |
| ADR-127 | [呼び出し先のミューテーションフロアは走査ではなくグラフ特性に答える](127-callee-floor-graph-budget/) | Accepted, 2026-11-01 |
| ADR-128 | [構造的インターフェースとしてのプラグインフックサーフェス、および破壊的変更の出荷方法](128-plugin-hook-surface-interfaces/) | Accepted, 2026-11-03 |
| ADR-129 | [閉じた型付け状態のもとで`type_of`の結果を記憶する](129-type-of-result-memo/) | Accepted, 2026-11-04 |
| ADR-130 | [プラグインインターフェース値: メンバーディスパッチ、およびそれ以外のすべての場所での`untyped`](130-interface-typed-values-dispatch-under-untyped-parity/) | Accepted, 2026-11-04 |
| ADR-131 | [宣言は契約である: RBSオーサリングソースとしての文書化された意図](131-declarations-are-contracts/) | Accepted, 2026-11-11 |
| ADR-132 | [すべての解析のための単一のリフレクティブ呼び出しビュー](132-reflective-call-view/) | Accepted, 2026-11-12 |
| ADR-133 | [現在形は状態の所有者に属する: ADRのステータスはその決定とポインタである](133-adr-status-decision-and-pointers/) | Accepted, 2026-12-02; ADR-49およびADR-97を部分的に置き換え |
| ADR-134 | [単一の読み取り台帳: ファクト行、ワールド差分、読み取り内容から決まる再利用](134-read-ledger/) | Accepted, 2026-12-02; ADR-46を部分的に置き換え |
| ADR-135 | [コンテンツファクトの正の証明: ミュータブル値フロア](135-mutable-value-floor/) | Accepted, 2026-12-04; ADR-138により部分的に置き換え |
| ADR-136 | [参照検索とリネームは単一の名前台帳を読み、台帳が閉じていなければリネームを拒否する](136-references-and-rename/) | Accepted, 2026-12-02 |
| ADR-137 | [定義チャンネルはサーフェス書き込みであり、単一の位置規則で読み取られる](137-surface-writes/) | Accepted, 2026-12-06; ADR-119を部分的に置き換え |
| ADR-138 | [プロジェクトコードが実行されうる場所: 単一の実行点述語と単一の遅延本体エントリー規則](138-run-points-and-deferred-entry/) | Accepted, 2026-12-06; ADR-135を部分的に置き換え |
| ADR-139 | [制御フローエッジは名前リストではなくソーススコープから構築される](139-control-flow-edges-from-source-scopes/) | Accepted, 2026-12-06 |
| ADR-140 | [到達範囲によるオーバーロード選択: 単一のオーバーラップオラクル、単一のウォーク、位置非依存](140-overload-selection-by-reach/) | Accepted, 2026-12-06; ADR-116を部分的に置き換え |
| ADR-141 | [組み込みの`RBS::InlineParser`がデフォルトのインラインRBSリーダー; `rbs-inline` gemは明示的なフォールバック](141-builtin-inline-rbs-reader-default/) | Accepted, 2026-12-06; ADR-32およびADR-94を部分的に置き換え |
| ADR-142 | [エージェント向けナビゲーションコマンドはラベル付きで台帳全体を出力する](142-agent-navigation-commands/) | Accepted, 2026-12-23 |

## 取り下げられた番号

ここの番号は、着地しなかったか削除されたADRに使用されたものであり、それへの引用が引き続き解決されるよう予約されたままになる（ADR-133 § 2026-12-02の改訂）。

- **ADR-118** — `master`に到達する前に#1531のもとで取り下げられた走査契約ADRのドラフト;その本文は`walk-statement-sequences-prototype`ブランチにある。

## 新しいADRの追加

重要なアーキテクチャ上の決定を行うとき：

1. このディレクトリで次に空いている番号を見つけます。
2. 既存のADRからテンプレートをコピーするか、同じ構造（Status、Context、Decisions、Consequences）に従って新しいファイルを作成します。
3. 上記の索引テーブルにエントリーを追加し、`nix develop --command ruby tool/adr_status.rb index`を実行してそのステータスセルを書き込みます（[ADR-133](133-adr-status-decision-and-pointers/) WD4）。
4. 適切なコードコメント、他のADR、または`AGENTS.md`からそのADRを参照します。

## 他のドキュメントとの関係

- **`docs/type-specification/`** — 規範的な型仕様。トピックごとのドキュメントに分割されています（索引: `docs/type-specification/README.md`）。ADRと仕様ドキュメントが同じ領域を論じているとき、*アナライザーが何をするか*については仕様が権威を持ち、*なぜそうするか*についてはADRが権威を持ちます。
- **`docs/types.md`** — 型モデルの参考用クイックガイド。何も束縛しません。
- **`docs/internal-spec/`** — アナライザー内部の契約（contract）（エンジンサーフェス（surface）、型オブジェクトの公開API）。
- **`docs/handbook/`** — エンドユーザー向けハンドブック。静的型付けの予備知識を持たないRubyプログラマー向けに書かれています。
- **`AGENTS.md`** — このリポジトリで作業するエージェント向けの開発契約。
