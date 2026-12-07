---
title: "組み込みインラインRBSリーダー: プロトタイプ測定"
description: "rigortype/rigor docs/notes/20261206-builtin-inline-reader-prototype.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261206-builtin-inline-reader-prototype.md"
sourcePath: "docs/notes/20261206-builtin-inline-reader-prototype.md"
sourceSha: "0feb65df487e4312a245f300467ffbc86696ec86bfe080ed6d7f5e2bed696c42"
sourceCommit: "9925882bd9fa4292d50f45a0f856856c81db98b2"
translationStatus: "translated"
sidebar:
  order: 20267206
---

日付: 2026-12-06。rbs 4.2.0、rbs-inline 0.14.0。[ADR-141](../../adr/141-builtin-inline-rbs-reader-default/)の根拠。

ステータス: **測定ノート**。プロトタイプ（`RBS::InlineParser`の宣言を`RBS::AST::*`に変換し、`RBS::Writer`でレンダリングして無改造のエンジンに通すもの）はスクラッチディレクトリで作成されたものであり、コミットされていません。以下の数値は`rigor-survey/`配下の調査対象プロジェクトのプライベートコピーを用い、`--no-cache`でgemリーダーとプロトタイプを比較したものです。これらは一度限りの記録であり、ゲートではありません。ゲートはADR-141 WD6です。

## rbs 4.2.0での検証結果

- `RBS::InlineParser.parse(buffer, prism)`は`RBS::Source::Ruby`が`Environment#add_source`へ渡せる宣言を返します。宣言には`to_rbs`がなく、`DefMember#annotations`は常に`[]`です。
- `class << self`内のアノテーション付き`def`は診断なしで`kind: :instance`として宣言されます。アップストリームのビジターには特異クラス（singleton-class）ビジターがありません。
- 後置必須パラメータを持つ`def`はそれを保持します（`(Integer x, ?untyped y, untyped z)`）。裸の`def`は`(?)`としてレンダリングされます。[#3796](https://github.com/rigortype/rigor/issues/3796)は再現しません。
- `def m((a, b), c)`は`(Integer c)`、`def m(...)`は`()`としてレンダリングされます。アリティ（arity）が誤っており、`RequiredParameterNode`のみが受け入れられました。
- `#:nodoc:`は拒否され、メソッドは型なし（untyped）のままになります。1行`def`（endless `def`）上の後置`#: T`は黙って読み飛ばされます。
- アノテーションのない`X = Data.define(...)`は`X: untyped`になります。
- `private`セクションと`private def`は黙ってドロップされます。裸の`module_function`はファイル内の後続のすべてのクラスに漏れ出します（gem側）。
- ネストしたクラスとコンパクト記法のクラスの出力は両リーダーでテキストレベルで同一であるため、宣言名前空間における型名解決はリーダーに依存しません（[#3795](https://github.com/rigortype/rigor/issues/3795)はペイロードリゾルバの問題です）。

## 調査プロジェクトの実行結果

| プロジェクト | 非通知診断（gem → 組み込み） | 通知（notice） | クラス構築失敗 |
| --- | --- | --- | --- |
| herb（`sig/`あり） | 10 → 10、同一 | 9 → 15 | 比較なし |
| herb（`sig/`削除） | 13 → 13 | 9 → 再集計なし | 31 → 44（ファイル単位の見送りガード前） |
| sponsor-app | 728 → 724（新規0、消失4） | 6 → 31（定数ルール前） | 16 → 18（同ルールあり;なしでは16 → 83） |
| conference-app | 786 → 786、同一 | 0 → 52 | 比較なし |

プロトタイプは`@rbs!`、Data/Structの合成、ファイル単位の見送り（stand-down）を実装しておらず、rbs 4.2.0のみを測定しました。`@extrbs`経路も備えていません。

## ADR-32 WD11の主張のうち再現しなかった点

WD11は、`class << self`の誤帰属が`call.undefined-method`の偽陽性を生むと述べていました。同一ファイル内でもファイル横断でも、ソースから発見された`def`がその呼び出しを救済するため、再現しませんでした。実際に再現するのは偽陰性（真の特異メソッドへの呼び出しがインスタンス上でフラグされない）と、宣言された型の喪失です。ガードが正当化される理由は、偽陽性ではなく、誤ったファクト（fact）と型の喪失にあります。
