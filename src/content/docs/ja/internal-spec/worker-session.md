---
title: "ワーカーセッションプロトコル"
description: "rigortype/rigor docs/internal-spec/worker-session.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/worker-session.md"
sourcePath: "docs/internal-spec/worker-session.md"
sourceSha: "75ae4de291db2101eb7f91465ca9a4d8fe4a8cc2a1109c855881ce0aea94b55e"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

`Rigor::Analysis::WorkerSession`は並列解析のためのワーカーごとの基盤です（[ADR-15](../../adr/15-ractor-concurrency/)）。出荷されているバックエンドは**forkされた永続ワーカープール**ですが、`WorkerSession`は両モデルが1つの契約を共有できるよう`Ractor`共有可能な入力境界を維持しています。

## 共有可能な入力とRactorルール

- **共有可能（`Ractor.shareable?`）:** `configuration`、`cache_store`（または`nil`）、`plugin_blueprints`（[`plugin.md`](../plugin/)）、`explain`、`record_dependencies`、および`locked_gems`（任意の凍結マップ; Ractorコーディネーターはこれを供給しなければなりません（MUST））。
- **pre-fork専用（Ractorモードでは省略）:** `synthetic_method_index`、`project_patched_methods`、`project_scope_seed`、`source_files`（Prismノードを運ぶ;クロスファイル解決が逐次実行と一致するようforkワーカーへ渡されます）。
- ワーカー構築/解析中に到達する省略時のフォールバックや定数はすべて`Ractor.shareable?`であり、メインスレッド/Ractor上で事前ウォームアップされなければなりません（MUST）。

## 所有権、ドレイン、および等価性

- 各セッションは`Plugin::Services`、具体化された`Plugin::Registry`、`RbsExtended::Reporter`、`BoundaryCrossReporter`、および`Environment` / `RbsLoader`を**所有し、決して共有しません**。
- `#prepare`はセッションごとに1回実行されます（エラーは`#prepare_diagnostics`に捕捉）。`#drain_reporters`、`#drain_dependencies`、および`#drain_trust_refusals`は、`Runner::RunLevelFacts`によって統合され元のファイル順で再組み立てされるMarshalクリーンで`Ractor.shareable?`なプリミティブ（`RBS::Location`ではなく`(path, line, column)`）を出力します。
- **逐次等価性:**同一の`(configuration, cache_store, plugin_blueprints)`が与えられたとき、診断、`#prepare_diagnostics`、および排出されたレポーターエントリーの多重集合とファイル順は、`Rigor::Analysis::Runner#run`の対応する部分集合と等しくなければなりません（MUST）。
