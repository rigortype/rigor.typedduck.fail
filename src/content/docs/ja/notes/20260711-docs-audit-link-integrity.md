---
title: "ドキュメント監査 —— ツリー全体のリンク整合性（2026-07-11）"
description: "rigortype/rigor docs/notes/20260711-docs-audit-link-integrity.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20260711-docs-audit-link-integrity.md"
sourcePath: "docs/notes/20260711-docs-audit-link-integrity.md"
sourceSha: "6fdd503fdc1b3b8bc6d0d442a98e62c17da9de40368d1cab7aca6e72e1965f9b"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
translationStatus: "translated"
sidebar:
  order: 20266711
---

> **履歴メモ**（2026-11-20付記）: ゲートの拡張は`322bd7ab6`で着地し、アーカイブを壊れたまま保つ決定はlink-integrityスペックにあります。[`spec/docs/link_integrity_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/docs/link_integrity_spec.rb)により置き換えられました。記録のために残されていますが、デフォルトの`rg`はスキップします（[notes README](../#historical-notes)を参照）。

包括的な「その他ドキュメント」の整合性監査（ステップ2のフォローアップ）の一部です。L0の`link_integrity_spec`はこれまで`docs/handbook/`＋`docs/manual/`しかカバーしていませんでした。`docs/`ツリー全体＋トップレベルのREADMEにわたる相対マークダウンリンクをすべて洗い出しました。

## 結果

**出荷／規範ドキュメントはリンク的にクリーン: 259ファイル／2,664本の相対リンクにわたって破損0本**（`#anchor`フラグメントと`:line`ソースポインタ接尾辞を取り除き、コードスパンを無視した状態で）。これは`docs/{type-specification,internal-spec,adr,design}`、トップレベルの`docs/*.md`（ROADMAP、compatibility、types、install、CURRENT_WORK）、そしてREADME／plugins／examplesをカバーします。

## 唯一の本物のクラスタ —— 凍結アーカイブのチェンジログ（決定により未修正）

`docs/CHANGELOG-0.0.x.md`と`docs/CHANGELOG-0.1.x.md`は、約200本の破損した相対リンクを抱えています。根本原因: これらはルートの`CHANGELOG.md`（そこでは`docs/adr/…`／`lib/…`のルート相対リンクが正しく解決される）から**リンクを書き換えないまま**`docs/`へ切り出されたため、新しい配置場所からは`docs/adr/…`が`docs/docs/adr/…`に解決されてしまいます。加えて、いくつかのターゲット（`lib/rigor/flow_contribution.rb`、`docs/internal-spec/cache.md`、`docs/MILESTONES.md`、…）は、0.1.x時代以降にリネームまたは削除されたファイルを指しています。

**決定: そのまま残す**。これらは凍結された歴史的記録であり、リンクは執筆当時にはリポジトリルート基準で正しく、約200本のリンク —— そのいくつかはもはや存在しないファイル向け —— を一括で書き換えるのは、チェンジログのアーカイブに対する高チャーンで部分的に不可能な歴史改変です。ここに記録し、ゲートからは除外します。

`docs/notes/`もまた、ルート相対リンクや外部論文へのリンクを抱えています（一時的なレビュー／セッションのメモであり、出荷ドキュメントではない）—— これも同様に除外します。

## 着地した変更

`spec/docs/link_integrity_spec.rb`を拡張し、`docs/notes/`と`CHANGELOG-0.*.x.md`アーカイブを除いた**`docs/`ツリー全体**（handbook＋manualだけではない）をゲートするようにし、存在チェックの前に末尾の`:line`／`:line:col`ソースポインタ接尾辞を取り除くようにしました。`make docs-check`の230個の例がグリーンです。
