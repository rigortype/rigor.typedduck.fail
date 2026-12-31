---
title: "型保護カバレッジ"
description: "rigortype/rigor docs/manual/15-type-protection-coverage.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/15-type-protection-coverage.md"
sourcePath: "docs/manual/15-type-protection-coverage.md"
sourceSha: "e088f7f5189e6101da73c85469d10a7473d6775bff5bba2ba703e3a606e3a4f0"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-25T10:35:30+09:00"
translationStatus: "translated"
sidebar:
  order: 9015
---

ほとんどの品質指標は、あなたが何かをどれだけ*多く*持っているか（カバーされた行数、型付けされた式）を教えてくれますが、**バグが捕まるかどうか**は教えてくれません。Rigorの型保護カバレッジ（type-protection coverage）は、あなたの**型とテストを1枚のセーフティネットとして**計測します。呼び出しサイトが安全なのは、型チェッカーが誤った呼び出しを却下する*か*、テストがレッドになる*かの*いずれかのときであり、無防備なのは**どちらも**起きないときに限られます。

## 精度は保護ではない

`rigor coverage [paths]`は**型精度（type precision）**——`Dynamic`でない型を与えられた式の割合——を報告します。精度は保護ではありません: 決して誤った呼び方をしない型付けされた式は何の得にもならず、テストが叩きまくる型のない式は安全です。3つのティアにわたって保護を計測するには、`--protection`を安価な順に加えます。

## ティア1 — ここでバグを捕まえられるか？（静的、即座に）

```sh
rigor coverage --protection [paths]
```

ティア1は、あらゆる**ディスパッチサイト（dispatch site）**（レシーバーを持つメソッド呼び出し）を、レシーバーが具象型を持つかどうかで分類します —— 高速な1パスの**健全な上界**です（具象レシーバーは診断の必要条件であり、十分条件ではありません）。

レポートはまず保護された比率を示し、続いてランク付けされた**「ここに型を足せ」**リスト（`Dynamic`レシーバーで最も多く呼ばれているメソッド）を示します。`--threshold=RATIO`はCIをゲートし（比率を下回ると`1`で終了）、`--format=json`は構造化されたフィールドを出力します。

呼び出しサイトの[パラメータ推論](../03-configuration/)（`parameter_inference:`）だけで型付けされたサイトは、広がることしかできない下界であるため、負のルールはそれに対して発火しません（[ADR-67](../../adr/67-parameter-type-inference/) WD6b）。それらは、保護された比率に影響を与えることなく、`protected`の*内側の*小計として`lower-bound-typed`（JSONでは`lower_bound_typed`）として報告されます。

`--workers=N`はパラメータ推論の事前パスとファイルごとのスキャンの両方をforkで並列化し（逐次実行とバイト同一）、`--workers` › `RIGOR_RACTOR_WORKERS` › [`parallel.workers:`](../03-configuration/) › `0`の順で解決されます。

## ティア2 — バグは*実際に*捕まるか？（ミューテーション）

```sh
rigor coverage --protection --mutation [paths]
```

ティア2は各サイトに型から見える破壊を導入し（引数を`nil`に落とす、その型を入れ替える、呼び出しを存在しないメソッドへ改名する）、ミューテーションされたコードを再解析して**キルレート**を報告します。生き残った破壊は、当て推量なしで本物の「ここに型を足せ」サイトを表面化します。

多数の解析を実行するため、ティア2はデフォルトで**gitで変更された**`.rb`ファイルを対象とし（広げるには明示的なパスを渡します）、オプトインのCI深掘りです。`--workers=N`は1回の事前パスの後にファイルごとの計測をforkマップします。

### 再実行は安い

各ファイルの計測は、そのファイル、クロスファイル依存関係、解決済みの設定、`sig/`、gemのセット、エンジンのバージョン、`--limit` / `--seed`、およびbleeding-edgeフラグが変わらない限りキャッシュされます。stderrのサマリーがキャッシュヒットを報告するため、`--format=json`のstdoutはクリーンなままです:

```
coverage: mutation cache — re-measured 2 file(s), 350 served from cache.
```

このキャッシュは`rigor check --incremental`が記録した依存エッジを使用します:

```sh
rigor check --incremental                    # エッジを記録する
rigor coverage --protection --mutation lib   # 計測し、キャッシュする
```

そのスナップショットがない場合（または`--no-cache`や`dependent-closure-kill-oracle`の下では）、すべてのファイルが再計測されます。

### ティア2がどのサイトを計測するか

ティア2は*具体的な*レシーバーを持つサイトのみをミューテーションします（`Dynamic`なレシーバーは構成上生き残ります）。デフォルトではファイル単独からこれを判断するため、兄弟ファイルのプロジェクトクラス（`Post.where`、`Account.find`）は分母から外れます。[`discovery-seeded-mutation-sites`](../02-cli-reference/#rigor-show-bleedingedge)を採用すると、ティア2にティア1と同じクロスファイルの視界が与えられます:

```yaml
# .rigor.yml
bleeding_edge:
  - discovery-seeded-mutation-sites
```

新たに認められるサイトはしばしば無防備であり、変更のないコードに対する報告比率が下がるためオプトインとなっています（固定した`--threshold=RATIO`があれば再ベースライン化してください）。

### 捕捉がどこに現れてよいか

デフォルトではティア2はミューテーションされたファイルの診断のみをチェックするため、**呼び出し元**で捕捉された戻り値型の破壊は見逃しとして採点されます。[`dependent-closure-kill-oracle`](../02-cli-reference/#rigor-show-bleedingedge)を採用すると、依存ファイルも再解析し、それらのどこかに新しい診断が現れればキルとして数えます:

```yaml
# .rigor.yml
bleeding_edge:
  - dependent-closure-kill-oracle
```

依存グラフと依存ファイルの再解析のために実時間が約30%増えますが、キルを増やすことしかできません。なお、Rigor自身の`lib`とredmineの`app/models`では、追加のキルは**1件も**増えませんでした —— 生き残った破壊はどこでも見逃されており、テストのギャップを直接指し示しています。

## 融合ビュー — 型**と**テスト（`--with-tests`）

```sh
rigor coverage --protection --mutation --with-tests \
  --test-command "bundle exec rspec" [paths]
```

型チェッカーが**捕まえない**破壊ごとに、Rigorはあなたのテストスイートを実行し、各ディスパッチサイトを3つのバケットのいずれかに配置します:

| 分類 | 意味 |
| --- | --- |
| **type-protected** | 型チェッカーがバグを却下する |
| **test-protected** | 型は見逃すが、テストがレッドになる |
| **unprotected** | どちらも捕まえない — 本物の、無防備なディスパッチサイト |

型チェッカーがすでに捕捉する破壊は短絡してテストスイートを実行しないため、コストは静的なギャップに比例し続けます。レポートはあらゆるギャップで**より安価な欠落軸**（*型を足せ* vs *テストを足せ*）を名指しします。`--format=json`は`mode`（`protection-fused`）、`type_killed`、`test_killed`、`unprotected`、`protected_ratio`、ファイルごとの行、そして`add_protection_here`を運びます;`--threshold`は融合比率でゲートします。

### test-commandフック

`--test-command=CMD`（デフォルトは`bundle exec rake`）はあなたのスイートを実行します:

- **スイートはまずクリーンなコードでパスしなければなりません**（さもなければ実行が中断します）。単一ファイル実行で失敗するカバレッジフロアは避けてください。
- **シェルなしで実行されます**（Rigor自身のBundler環境を取り除いた上でargvに直接分割されます）。`BUNDLE_GEMFILE=…`のようなシェル構文は解釈されません;`bundle config set --local gemfile PATH`を使うか、`bash -c '…'`で包んでください。

## `--include-dynamic` — 型のないコードをカバーする

デフォルトでは、融合ビューはRigorが型チェックできるサイトだけをミューテーションします。動的なRubyではほとんどのレシーバーが`Dynamic`であり、そこではテストが唯一の保護です。それらのサイトもミューテーションするには`--include-dynamic`を渡します:

```sh
rigor coverage --protection --mutation --with-tests --include-dynamic \
  --test-command "bundle exec rspec" --limit 40 [paths]
```

すべての`Dynamic`サイトがテストスイートを実行するため、これはオプトインです。`--limit=N`（`--seed=N`付き）はファイルごとに`N`個のミューテーションをサンプリングします;ファイルごとの比率は推定値になります（stderrに注記されます）。

## レポートを読む — 「ここに型**または**テストを足せ」リスト

無保護のサイトは通常3つのパターンに分かれます:

- **テストされていないメソッド本体** — *テストを足す*か`--test-command`を広げます。
- **到達されない分岐**（`rescue`、バージョンディスパッチ） — 重要なら*テストを足し*ます。
- **`Dynamic`レシーバーのコラボレータ**（外部gem、フレームワークのファサード、ダックタイピングされたパラメータ） — *型を足し*ます（多くは[`rigor sig-gen`](../02-cli-reference/#rigor-sig-gen)経由）。

`--test-command`をテストの部分集合にスコープすると、`unprotected`が過大報告されます;正確なマップのためには関連するすべてのテストを実行してください。

### 穴が型なしである理由 — provenance（由来）とtractability（対処可能性）

`Dynamic`レシーバーの穴について、`rigor coverage --protection`は`add_a_type_here`に*なぜ*レシーバーが型なしなのか（`dynamic_origin`）と*型で埋められるかどうか*（`tractability`）を記録します:

- **`dynamic_origin`**: `external_gem_without_rbs`、`framework_dsl_boundary`、`analyzer_budget_cutoff`、`explicit_untyped`、`inferred_return_untyped`、`unsupported_syntax`、`untracked_loop_exit`（実験的）、または`withheld_mutation_floor`（実験的）。
- **`tractability`**:
  - **`add_rbs`** — 型で埋められる（`rbs collection install`、`dependencies.source_inference:`、または`untyped`の引き締め）。
  - **`enable_plugin`** — フレームワーク／DSLの境界;プラグインや[`pre_eval:`](../03-configuration/)を使います。
  - **`engine_gap`** — 予算の打ち切り、推論のギャップ、またはモデル化されていない構文;報告してください。
  - **`withheld`**（実験的） — Rigorがルールにより精密な答えを採用しなかったもの（例: `withheld_mutation_floor`）;まだ呼び出し元に伝播されないため、現在はunattributed（帰属なし）として数えられます。

テキスト出力は`by tractability:`を出力し（JSON: `tractability_summary`）、実験的な`unattributed holes`カウント（JSONでは`unattributed`、`unattributed_share`）も出力します。`add_rbs`の穴から着手してください。

> **`external_gem_without_rbs`はディスク上のgemを必要とします**。RigorはBundlerインストールツリー（`vendor/bundle`、または[設定](../03-configuration/)の`bundler.bundle_path:`）内のgemエントリファイルを読み取ることでgemの所有権を確認します。デフォルトの`rbenv` / `mise` gemホームにあるgemは、`bundler.bundle_path:`を設定するまで見えず（[ADR-27](../../adr/27-tool-distribution-model/)）、`engine_gap`にフォールバックします。`Gemfile.lock`のないプロジェクトは、読み取れるインストール済みgemにフォールバックします。

Provenance（由来）は精度に加算されるだけです: 型、診断、深刻度、または保護比率を変えることは決してありません。

## コストとスコープ

- **スコープを絞る** — gitで変更されたデフォルトに頼るか、対象パスを渡します。
- **スイートを速く保つ** — コストは`(計測される破壊数) × (スイートの実行時間)`です。
- **`--limit`で上限を設ける** — `--include-dynamic`や大きなファイルで。
- **`--workers=N`で分散させる** — `--mutation`およびティア1で（`--with-tests`はスイートのフックが競合しないよう逐次実行されます）。

## CIでは

ティア1（`--protection`）はすべてのPRをゲートできます;ミューテーションと融合のティアはスケジュールされた、またはラベルでトリガーされるジョブに適しています。すべてのティアは`--threshold`と`--format=json`を尊重します。[CIでのRigor実行](../11-ci/)を参照してください。

## 関連項目

- [CLIコマンドリファレンス](../02-cli-reference/#rigor-coverage)
- [推論型の確認](../05-inspecting-types/)
- [提供スキル](../08-skills/)
