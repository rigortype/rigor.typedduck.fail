---
title: "ベースラインキー導出"
description: "rigortype/rigor docs/internal-spec/baseline.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/baseline.md"
sourcePath: "docs/internal-spec/baseline.md"
sourceSha: "2f7b79cc1b1f6c96c47a5621887775f912525275ebc5c27f37117c3cbb8fcf96"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

`Rigor::Analysis::Baseline`は、インラインの`# rigor:disable`マーカーおよび深刻度解決（[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/#severity-resolution)）の後の最後の抑制レイヤーとして、`.rigor-baseline.yml`（[ADR-22](../../adr/22-baseline-and-project-onboarding/)）に照らしてdiagnosticをフィルタリングします。格納されるフォーマットバージョンは`Baseline::CURRENT_VERSION`（`1`）です。

## バケットキー

各行（`Baseline::Bucket`）は`[ file, rule, message_regex ]`と出現回数`count`（カウントが増えたときに回帰を顕在化させる）でキー付けされます:

- **`file`**: プロジェクトルート（作業ディレクトリ）からの相対パスに正規化されたdiagnosticのパス。
- **`rule`**: diagnosticの`qualified_rule`（[`diagnostic-shape.md`](../diagnostic-shape/)）。`qualified_rule`が`nil`または`path`が`nil`のdiagnosticは**決して**ベースライン（baseline）化されません。
- **`message_regex`**: `:rule`モードでは`nil`、`:message`モードではエスケープされた`Regexp`。

## マッチモード

- **`:rule`** — `message_regex`は`nil`であり、`(file, qualified_rule)`のすべての出現を集約します。
- **`:message`** — `message_regex`のデフォルトは厳密なメッセージ一致のための`Regexp.escape(message)`です（手作業でよりゆるいパターンに編集可能）。
