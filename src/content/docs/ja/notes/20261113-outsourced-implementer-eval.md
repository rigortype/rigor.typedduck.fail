---
title: "1つの計画に対する外部委託実装モデルの評価（2026-11-13）"
description: "rigortype/rigor docs/notes/20261113-outsourced-implementer-eval.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261113-outsourced-implementer-eval.md"
sourcePath: "docs/notes/20261113-outsourced-implementer-eval.md"
sourceSha: "bae200cec8f8c5a4173b7fc47eebffd7e4b9b3760101703fd4a7b2277e7cf390"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-12-10T18:03:41+09:00"
translationStatus: "translated"
sidebar:
  order: 20267113
---

ステータス: 調査ノート、設計上のコミットメントなし。2026-11-13時点のRigor `master`で測定。

4つの非Claude実装モデルが、同じ計画から易しいissue 1件と難しいissue 1件に対してそれぞれtaktの`develop`ステップを1回ずつ実行した。各結果は共有された指示書（brief）をもとにClaude Opusによってブラインドレビューされた。ローカルブランチは`eval/<model>-<issue>`であり、何もプッシュされていない。

| 実装者 | #2586（易） | #3056（難） |
|---|---|---|
| Devin `swe-2-flash-high` | 16分、Nit 1 | 38分、Severe 1 |
| Grok `grok-4.7-build-fast`（プロトタイプtaktプロバイダ） | 9分、Minor 1 | 15分、Severe 2、Moderate 1 |
| GLM `opencode-go/glm-5.3-flash`（takt `pi`プロバイダ経由） | 12分、Minor 1 | 26分、Severe 2、Moderate 1（受け入れ基準の半分が未達） |
| DeepSeek `opencode-go/deepseek-v4.1-flash`（`pi`経由） | 24分、Nit 1（および既存1件） | 33分、Severe 2 |

易しいissueでは4つすべてが軽微な修正で着地可能だった。難しいissueでは4つすべてが偽陽性を出荷し、Devin以外の3モデルが同じ2つの誤りを犯した。

難しいissueは、同じ計画にそれら2つの偽陽性クラスを名指しし、双方の修正にフェイルオープンを要求する補遺（addendum）を加えて再実行した:

| 実装者 | #3056の再実行 |
|---|---|
| Grok | Severe 0、29分 |
| DeepSeek | Severe 1、49分 |
| GLM | Severe 0、Moderate 3、90分 |
| Devin | Severe 1、153分 |

すべてのモデルが補遺の17項目すべてを満たし、残った欠陥が重複した2モデルはなかった。第1ラウンドの重大な偽陽性の原因は実装者ではなく計画にあった。各再実行は初回試行の2〜4倍の時間を要し、6〜8ファイルではなく10〜14ファイルに触れた。

Devinは6つの同時セッションを拒否することなく実行した。他のプロバイダのレーンあたりクォータは測定していない。これが導いたルールは[`parallel-lanes.md`](../../agents/parallel-lanes/)ステップ2にある。
