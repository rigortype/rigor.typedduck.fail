---
title: "GitLab調査: パス指定のローカルgem（`gems/*/lib`）の計測（2026-12-11）"
description: "rigortype/rigor docs/notes/20261211-gitlab-path-gems-measurement.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261211-gitlab-path-gems-measurement.md"
sourcePath: "docs/notes/20261211-gitlab-path-gems-measurement.md"
sourceSha: "5efcb8ec194abec207b4ac9bb48b4eb722f72651618e5c5c81ffe5402433e9ef"
sourceCommit: "6b7e150f81a6c5522247d3e508691f04cc042122"
sourceDate: "2026-12-11T10:23:59+09:00"
translationStatus: "translated"
sidebar:
  order: 20267211
---

[#3379](https://github.com/rigortype/rigor/issues/3379)に向けて`~/repo/ruby/rigor-survey/gitlab`のプライベートコピー上で計測した（[`20260708-gitlab-type-coverage-improvement-plan.md`](../20260708-gitlab-type-coverage-improvement-plan/)の項目9のフォローアップ）。

## `Gemfile.lock`内のパス指定gem

`Gemfile.lock`の`PATH`セクションには42個の`remote:`エントリーが列挙されている:

- `gems/*`配下に31個（うち30個に`lib/`がある。`gems/gitlab-deploy-driver-argo-rollouts`には`lib/`がなく、`gems/gitlab-backup-cli`には`sig/`もある）。`gems/`配下にはさらに2つの独立したサブgemがあり、ルートの`Gemfile.lock`の外に独自の`Gemfile`/`.gemspec`を持っている（`gems/gitlab-ai-principles-distiller/lib`と`gems/gitlab-database-lock_retries/lib`）。そのため`gems/*/lib`は32ディレクトリに展開される。
- `vendor/gems/*`配下に11個（`exclude: ["vendor/**"]`でカバーされている）。

注: `.rigor.dist.yml`の`paths:`は具体的なディレクトリパスを要求し、globを展開しない（`gems/*/lib`は`no such file or directory`で失敗する）。

## 計測結果

1. **`gems/*/lib`内の診断（`rigor check --no-cache --no-baseline --format json gems/*/lib`）**:
   - **654**個のRubyソースファイル（利用可能なRBSクラスは`11,768`個: プロジェクトの`sig/`が`10,014`個、バンドルが`1,754`個）。
   - `gems/*`内に**36**件の診断（`22 error`、`13 warning`、`1 info`）。そのうち5件は`gems/gitlab-ai-principles-distiller/lib`（ルートの`Gemfile.lock`外）にあり、**31**件はルート`Gemfile.lock`の30個の`PATH` gem内にある（フルの`--no-baseline`実行では、`gems/`とは無関係な既存の`app/views/**/*.erb`の診断76件と`.rigor.dist.yml`の`:info`行5件も出力される）。
2. **保護差分（`rigor coverage --protection --format json`）**:
   パスが指定された場合、`rigor coverage`は`configuration.paths`ではなく位置引数を走査するため、ターゲットファイルと並べて`gems/*/lib`を渡す必要がある:
   - **3ファイルスライス（`app/models/environment.rb`、`app/models/oauth_access_token.rb`、`app/models/wikis/page_history.rb`）**:
     - 変更前（3ファイルのみ）: 保護済み`149` / 未保護`192`（`0.437`、`environment.rb` `123/122`、`oauth_access_token.rb` `3/7`、`wikis/page_history.rb` `23/63`）。
     - 変更後（3ファイル + `gems/*/lib`をスコープに含む）: 同じ3ファイルで、保護済み`146` / 未保護`195`（`environment.rb` `124/121 = 0.5061`、`Gitlab::Utils::SanitizeNodeLink::UNSAFE_PROTOCOLS.include?`を解決して`unattributed`を`39`から`17`へ削減、`oauth_access_token.rb` `3/7 = 0.300`、`unattributed` `1 -> 0`、`wikis/page_history.rb` `19/67 = 0.2209`、`unattributed` `25 -> 17`）。
   - **`app/controllers/chaos_controller.rb`**（`Gitlab::Utils.to_boolean`）: `gems/gitlab-utils/lib`の追加前後ともに保護済み`16` / 未保護`8`（`0.6667`）。

## まとめ

ルート`Gemfile.lock`の30個の`gems/<name>/lib`ディレクトリを`paths:`に追加すると、654ファイル（`gems/*/lib`全体）と31〜36件の新規診断がレポートに入り、ミックスインされた定数に対する帰属が改善される（`environment.rb`の`unattributed`が`39 -> 17`）。一方で、`Gitlab::Utils.*`や`strong_memoize(:k) { ... }`の呼び出し元は、引き続きモジュールシングルトンファサード解決（改善計画の項目6）とモジュール横断の`yield`ブロック推論を待っている状態である。したがってオンボーディング時に、`rigor-project-init`はパス指定ローカルgemの`lib/`ディレクトリをデフォルトで追加するのではなく、このトレードオフを明記した上で具体的な`paths:`エントリーとして**提案**すべきである。
