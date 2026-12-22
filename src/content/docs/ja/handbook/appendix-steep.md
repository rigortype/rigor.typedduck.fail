---
title: "付録: Steepから来た場合"
description: "rigortype/rigor docs/handbook/appendix-steep.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-steep.md"
sourcePath: "docs/handbook/appendix-steep.md"
sourceSha: "6a3ea512cae748644e963468b018da681b98f0939157a48a4bcb2d874a5034aa"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "Steepから来た場合"
---

[Steep](https://github.com/soutaro/steep)はRubyの確立したRBS駆動の静的型チェッカーである。**Rigorは同じ`.rbs`ファイルを読む** — 既存のシグネチャは変更なしで移植でき、ふたつのツールは排他的ではなく補完的だ。

## 5秒ピッチ

| 問い | Steep | Rigor |
| --- | --- | --- |
| 型のソース | `.rbs`ファイル（境界では必須） | `.rbs`ファイル（オプション — 推論がギャップを埋める） |
| `.rb`内のアノテーション | `# @type`コメント、`_ = x`キャスト | ほぼなし — 内省用の`assert_type` / `dump_type` |
| カバレッジ要件 | Steepfileの`check`/`signature`がsigを要求 | なし — `rigor check lib`はゼロ`.rbs`でも動作する |
| アノテートされていないコードのデフォルト | チェック時にエラー | 精密に推論、または`Dynamic[top]` |
| ツールのフォーカス | オプトインサーフェス（surface）への強い型付け | すべてのファイルへのベストエフォートな精度 |
| 診断の哲学 | すべての型シェイプ（shape）の不一致を示す | バグが証明可能な場合のみ沈黙を破る |

## 両者ともRBSを消費する: 共通の基盤

Steep向けに書いた`.rbs`ファイルはRigorでも変更なしに動作する: Steepは`Slug#normalise`をそのシグネチャに対してチェックし、ドリフトがあればエラーを出す。Rigorは`def.return-type-mismatch`（[第8章](../08-understanding-errors/)）の下で同じ契約（contract）をチェックする。

両者ともRBSを話すため、宣言レベルの語彙は同一だ:

| RBSの形式 | Steep | Rigor |
| --- | --- | --- |
| `String` | `String` | `Nominal[String]`（表示: `String`） |
| `Integer?` | `Integer \| nil` | `Integer \| Constant<nil>`（表示: `Integer?`） |
| `Array[Integer]` / `[Integer, String]` | `Array[Integer]` / タプル | `Array[Integer]` / `Tuple[Integer, String]` |
| `{name: String, age: Integer}` | レコード | `HashShape{name: String, age: Integer}` |
| `_Comparable` | 構造的 | 構造的ファセット |
| `untyped` / `bot` / `top` | `untyped` / `bot` / `top` | `Dynamic[top]` / `Bot` / `Top` |
| `bool` / `void` | `bool` / `void` | `Constant<true> \| Constant<false>` / `void` |

Rigorの内部キャリア（`Constant`、`IntegerRange`、`Refined`、`Tuple`、`HashShape`）は境界でRBS等価に消去されるため、`-> String`と宣言されたメソッドはRigorが内部的に`non-empty-lowercase-string`と知っていても呼び出し側を満たす。

## `.rb`ソース内のアノテーション

Steepは`# @type var x: Integer`、`# @type self: Foo`、`# @type method`、および`_ = x`キャストを認識する。Rigorは`.rb`ファイルをきれいに保つため、コアではソース内アノテーションコメントを意図的に省いており、アノテーションは`.rbs`境界に置き、推論がローカル代入をカバーする。Steepからの移行中にソース内アサーションが必要な場合は、`rigor-sorbet`プラグイン経由で`T.let` / `T.cast` / `T.bind`を使う（[第10章](../10-sorbet/)）。

## Steepfile vs `.rigor.yml`と診断

| Steep（`Steepfile`） | Rigor（`.rigor.yml`） |
| --- | --- |
| `target :lib do ... end` / `check "lib"` | `paths: [lib]`（プロジェクトごとに単一プロファイル） |
| `signature "sig"` / `library` | `signature_paths: [sig]`（自動検出） / `rbs_collection.lock.yaml` |
| `configure_code_diagnostics(D::Ruby.lenient/default/strict)` | `severity_profile: lenient / balanced / strict` + `severity_overrides:` |
| `# steep:ignore` / `# steep:ignore Ruby::NoMethod` | `# rigor:disable all` / `# rigor:disable call.undefined-method` / `# rigor:disable-file` |
| `Ruby::NoMethod` | `call.undefined-method` |
| `Ruby::ArgumentTypeMismatch` / `UnexpectedKeywordArgument` | `call.argument-type-mismatch` |
| `Ruby::MethodBodyTypeMismatch` | `def.return-type-mismatch` |
| `Ruby::IncompatibleAssignment` | `def.ivar-write-mismatch`（インスタンス変数;ローカル変数はフラグされない） |

Steepのターゲットごとの`Steepfile`により`lib/`を厳格に、`app/`を緩くチェックできるが、Rigorのプロファイルはプロジェクト全体であり、ルールごととファイルごとのオーバーライドを持つ。

## 「アノテーション不要」— 最大の実践的な違い

Steepはチェック対象パスのすべてのメソッドがRBSシグネチャを持つことを期待し、アノテートされていない`lib/`に対してmissing sigsを報告する。Rigorは推論できるものを推論し、`Dynamic[top]`には沈黙するため、`.rbs`ファイルがゼロでもボディレベルの証明可能な小さな診断セットを生む。Steepはグリーンフィールドで型ファーストのプロジェクトに合い、Rigorは型をインクリメンタルに採用する既存のコードベースに合う — あるいは両者を並行して走らせることもできる。

## 何が異なるか — そして共存 / マイグレーションパターン

- **Steepにあるもの**: `# @type`ソース内アノテーション、ターゲットごとの`Steepfile`プロファイル、チェーン呼び出しにおけるよりタイトなジェネリクスインスタンス化、そしてより長く定着した診断分類体系。
- **Rigorにあるもの**: RBSなしの推論、自動リファインメント（refinement、篩型とも）キャリア（carrier、`non-empty-string`、`positive-int`）、純粋メソッドの定数folding、プラグインの`dynamic_return`フック、並行するSorbet入力アダプタ、および実行をまたぐファイル単位のキャッシュ。

`sig/`を共有するSteepプロジェクトで両方を実行するには:

```yaml
# .rigor.yml
paths: [lib]
severity_profile: balanced
# signature_paths is auto-detected; sig/ is shared with Steep
```

1. **`steep check`と並べて`rigor check lib`を実行する** — RigorはSteepの`# @type`コメントを無視しつつ、ナローイング（narrowing）対応の発見（`flow.always-truthy-condition`、`def.return-type-mismatch`）を表面化する。（Steepがある行をフラグしRigorがしない場合は調査すること: SteepはRigorの消去（erasure）が吸収するsigドリフトを捕捉する。）
2. **オプションで`# @type`を`T.let` / `T.cast`に変換する**（`rigor-sorbet`） — Rigorにもそれらを尊重させたい場合。
3. **オプションで`RBS::Extended`（`%a{rigor:v1:...}`）で`sig/`を締め付ける** — Steepはそれらを通常のコメントとして扱い、Rigorはリファインメントディレクティブとして読む。

## 次のステップ

- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — 既存のRBSにディレクティブを重ねる。
- [第8章: エラーの読み方](../08-understanding-errors/)と[マニュアル: 診断](../../manual/04-diagnostics/) — Rigorのルールカタログと深刻度プロファイル。

兄弟付録ページ: [TypeProf](../appendix-typeprof/)、[TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy](../appendix-mypy/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
