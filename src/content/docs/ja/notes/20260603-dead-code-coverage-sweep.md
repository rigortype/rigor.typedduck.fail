---
title: "デッドコード／カバレッジスイープ — 2026-06-03"
description: "rigortype/rigor docs/notes/20260603-dead-code-coverage-sweep.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20260603-dead-code-coverage-sweep.md"
sourcePath: "docs/notes/20260603-dead-code-coverage-sweep.md"
sourceSha: "2504e605f91ea01dde4cf850b86dc5ce398dfda866884d4d03c1ac897d0c539f"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
translationStatus: "translated"
sidebar:
  order: 20266603
---

> **履歴メモ**（2026-11-20付記）: 一回限りの作業ログです: デッドコードは見つからず、不足していたテストは`9fae4cba`で着地しました。記録のために残されていますが、デフォルトの`rg`はスキップします（[notes README](../#historical-notes)を参照）。

## 動機

次バージョンの内部最適化テーマ。最初のステップとして、ラインカバレッジの走査
（sweep）を実行しカバレッジ80%未満の全ファイルを精査することで、コードベースに
実行されないデッドコードがないことを検証する。

## 方法

Rubyの組み込み`Coverage`モジュールを使い、`spec/spec_helper.rb`に`COVERAGE=1`の
インストルメンテーションを追加した（追加のgemは不要。ネイティブ拡張はすでにFlakeに
含まれている）。Nixシェル内で`COVERAGE=1 bundle exec rspec`を実行すると、カバレッジ比
の昇順でソートされた`coverage_report.txt`が生成される。

全スイート: 走査時点で**5 376 examples, 0 failures**。

## 80%未満のファイルとその判定

| File | Coverage | Verdict |
|---|---|---|
| `rigor/mcp/loop.rb` | 38.1% | **テストの欠落** —— specが存在しなかった |
| `rigor/plugin/box.rb` | 52.9% | **環境ゲート付き**（`RUBY_BOX=1`、ADR-39） |
| `rigor/testing.rb` | 66.7% | **テストの欠落** —— `Rigor.dump_type` / `assert_type`の便宜エイリアスが未カバー |
| `rigor/cli.rb` | 72.5% | サブコマンドのパスは統合テスト経由で実行済み。残りの欠落はI/Oエラー分岐 |
| `rigor/inference/precision_scanner.rb` | 74.2% | **テストの欠落** —— `FileResult`ヘルパーとUnion/Intersection/Difference分類の分岐 |
| `rigor/plugin/isolation.rb` | 75.0% | **環境ゲート付き**（`ruby_box`戦略には`RUBY_BOX=1`が必要）。`fork`ベースのパスは既存のspecでカバー済み |
| `rigor/plugin/io_boundary.rb` | 77.2% | **意図的な境界** —— `DefaultHttpClient`は本物の`Net::HTTP`を使う。テストはフェイクのクライアントを注入する |
| `rigor/mcp/server.rb` | 77.6% | **テストの欠落** —— `rigor_triage`と`rigor_coverage`のツール呼び出しが未テスト |
| `rigor/language_server/server.rb` | 79.3% | LSPのパスはランナー経由で実行済み。残り＝エラーパスの分岐 |

## 見つかったデッドコード

**なし**。

低カバレッジのファイルはいずれも、特定可能なデッドではない理由を持っていた——
環境ゲート付きのフィーチャーフラグ、意図的なI/O境界、あるいは単にまだ書かれて
いなかったテスト。

## 追加したテスト（commit 9fae4cba）

| New / updated spec | What it covers |
|---|---|
| `spec/rigor/mcp/loop_spec.rb` *(new)* | 通常のディスパッチ、JSONパースエラーからの回復、空行スキップ、通知（nil → 書き込みなし）、複数リクエストのシーケンス |
| `spec/rigor/testing_spec.rb` *(new)* | `Rigor::Testing.dump_type` / `assert_type`、および`Rigor.dump_type` / `Rigor.assert_type`の委譲エイリアス |
| `spec/rigor/inference/precision_scanner_spec.rb` *(extended)* | `FileResult`の比率ヘルパー（合計ゼロを含むエッジケース）、`dynamic_count`、Union/Intersection分類 |
| `spec/rigor/mcp/server_spec.rb` *(extended)* | `rigor_triage`のラウンドトリップ、`rigor_coverage`のラウンドトリップ、`--top=`と`--params=`のargv受け渡し |

実施後のスイート: **5 402 examples, 0 failures**。
