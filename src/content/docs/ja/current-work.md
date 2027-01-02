---
title: "現在の作業 — セッションハンドオフ"
description: "rigortype/rigor docs/CURRENT_WORK.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/CURRENT_WORK.md"
sourcePath: "docs/CURRENT_WORK.md"
sourceSha: "4aba0cbc69a2de818695ce88039397f61462c6abbfbf8f6dc675c0a560a83e9b"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T16:41:06+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

<!--
セッションハンドオフ（ADR-98）。1つの問いにのみ答える: 次のセッションは何をすべきか？

- 作業を完了まで持っていった際は、このファイルの内容を置き換えること。下に追記してはならない。
  2セッション以上存続するようなものはここには属さない: バックログ → GitHub issue
  （docs/agents/issue-tracker.md）、運用の落とし穴 → ワークフローのスキル、決定事項 → ADR、
  測定結果 → docs/notes/、出荷済み → CHANGELOG.md。
- ハードキャップ: 120行（spec/docs/agent_index_spec.rbで強制）。追記せず圧縮すること。
- 引き継ぐ前に、プロキシではなく決定を下す実体によって主張を検証すること —
  このファイル内の主張も含め。3セッション連続で、自身のポインタが間違っていたことがある。
-->

一時的な文書であり、全体が置き換えられます。バックログはGitHub Issuesで、リリース計画はMilestonesで管理されます。
このファイルがADR、CHANGELOG、またはissueと食い違う場合、間違っているのはこのファイル側です。

## 2027-01-02時点の状態: v0.5.2の準備

`v0.5.1`は2026-12-22に出荷済み。`v0.5.1`以降、Ruby 4.1ホストサポート、`prism` 2.3および`rbs` 4.4.1サポート、エージェントナビゲーションコマンド（`rigor definition`、`rigor references`、`rigor symbols` + MCPツール）、`call.block-not-accepted`、`call.deprecated-string-crypt`、および制御フロー / 推論 / エフェクト / RBS修正が`master`に着地している。

- `approval-queue.d/`には`README.md`のみがある（保留中の未批准エントリーはなし）。
- `changelog.d/`には統合待ちの`v0.5.2`フラグメントがある（`added/`、`changed/`、`fixed/`）。

## 次に取り組むこと

1. `master`に`v0.5.1..HEAD`のドキュメント同期を着地させる（リリース準備がバンプするまで厳密なバージョンピンは`0.5.1`のまま維持する）。
2. 新しい`bin/rigor-worktree release/0.5.2 origin/master` worktreeで`/rigor-release-prep`を実行し、`changelog.d/`を`CHANGELOG.md`に統合して`Rigor::VERSION`とピンをバンプし、リリースゲートを実行して`v0.5.2`をカットする。
