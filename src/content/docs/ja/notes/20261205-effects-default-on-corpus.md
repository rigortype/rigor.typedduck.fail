---
title: "エフェクトのデフォルト有効化: 実コードで何が変わるか"
description: "rigortype/rigor docs/notes/20261205-effects-default-on-corpus.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261205-effects-default-on-corpus.md"
sourcePath: "docs/notes/20261205-effects-default-on-corpus.md"
sourceSha: "7f8d019cdbe546461f80f34e0ba938cd23c821f95f913e0e8c05bad936a8ca24"
sourceCommit: "386dbefb78394afe8be1bc8af033dce7b64106ba"
translationStatus: "translated"
sidebar:
  order: 20267205
---

ステータス: [#409](https://github.com/rigortype/rigor/issues/409)の受け入れ条件（「コーパス数値を`docs/notes/`のノートに記録すること」）のための計測ノート。PR [#3690](https://github.com/rigortype/rigor/pull/3690)の第1回レビューラウンド後の2026-12-05に作成した。切り替え自体とこのラウンドで追加された規則は、[ADR-103](../../adr/103-effect-labels/) WD15、WD18、WD19、WD20にある。ローカルパスはプレースホルダーに置き換えている。

## 手法

各ターゲットをPRのエンジンで`rigor check --no-cache --format json`により2回チェックした。1回は`effects:`キーを書かない設定（新しいデフォルト、収集有効）の下で、もう1回は`effects: false`を指定した点以外は同一の設定の下で実行した。2つの診断ストリームを行ごとに比較した。読み込み元の設定ファイル名を示す実行レベル行（`<config>:1:1`の`rbs.coverage.*`）はそのパスのみが異なるため、同一としてカウントしている。

## 結果

| ターゲット | ファイル数 | 行数（`effects: false`） | 行数（デフォルト） | `effect.*`以外 | 追加された`effect.*`行 |
| --- | ---: | ---: | ---: | --- | ---: |
| `spec/integration/fixtures`（`sig/`読み込みなし） | 387 | 886 | 886 | 同一 | 0 |
| Steep `lib` + `sig`（`2fb6e64`時点の`rigor-references`コピー、12のシグネチャファイルが`%a{pure}`を持つ） | — | 156 | 158 | 同一 | 2 |

最初のhead（`89dbce736`）のレビューではフィクスチャとRedmineサーベイのチェックアウトを同様に計測し、`effect.*`以外の差分は見つからなかった。Steepでは追加された11件の`effect.envelope-exceeded`行が見つかり分類された。このラウンドのheadでは2件が追加され、残りの9件は消滅した:

- レビューでメモ化（memoize）リーダー（`@x ||= …`）と読まれた9行のうち7行は沈黙した。これらは現在、どのエンベロープ（envelope）も許容する`mutate.self.memo`（WD20）になっている: `Factory#type_name_resolver`に到達する6件の`Collection#*_type`行と、`ModuleContext#class_variables`。
- コンストラクタの2行（`Proc#initialize`、`Union.build → Union#initialize`）は、`new`が割り当てたばかりのオブジェクトに対して呼び出し元に`mutate.self`を課していたが、沈黙した。この書き込みは現在`mutate.local`として呼び出し元に到達する。
- メモ形状の9行のうち残る2行は以下の2件であり、そのまま残る。

残っているのは、`load_collection_lock`経由で到達する`Steep::Project::Options#collection_lock`（`%a{pure}`宣言あり）の2行である:

- `io.fs.read`（`Pathname#file?`）: メモ化された値はlockfileの遅延読み取りである。WD20が免除するのはメモ書き込みのみであり、メモ化された式が行う処理は免除しないため、これは仕様どおりに機能しているエンベロープである。
- `mutate.self`（`ivar-write`）: `load_collection_lock(force: false)`は`@collection_lock = nil if force`も書き込む。強制リロードは呼び出し元が観測できる状態変更であるため、この2つ目の無ガード書き込みによりメモ形状の適格性が失われる。この規則は意図的に狭く設計されている（WD20 § decision 2）。

どちらもSteepの著者が書いた宣言に対する指摘であり、批准された規則の下ではいずれも偽陽性ではない。

## このラウンドのエンジンコスト

ベースコミットのツリー（コーパス`e21713949`）に対する`tool/engine_alloc_ab.rb`を同一条件で実行した。そのコーパスの設定は`effects:`キーを持たないため、両エンジンとも生成された`.rigor.effects-off.yml`（`effects: false`）を実行した。ベースは89,614,199アロケーション、headは89,617,369であり、許容帯1.0%に対して+3,170（+0.00%）だった。収集自体のコストはWD19に記録された数値であり、ここでは再計測していない。
