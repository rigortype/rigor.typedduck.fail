---
title: "オプトイン依存関係ソース推論"
description: "rigortype/rigor docs/internal-spec/dependency-source-inference.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/dependency-source-inference.md"
sourcePath: "docs/internal-spec/dependency-source-inference.md"
sourceSha: "e764e66f1be26bcbea26110cdbf2a018c93a0a3358fe73c0141ff60cb598b72c"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。オプトインのgemソース走査（`dependencies.source_inference:`、[ADR-10](../../adr/10-dependency-source-inference/)。矛盾する場合はADR-10が拘束）を規定します。

## スコープと設定

デフォルトでは、シグネチャのないgemメソッドは`Dynamic[top]`に解決されます。`.rigor.yml`の`dependencies.source_inference:`に列挙されたgemは`.rb`ソースが辿られ（読み取り専用。決して実行されない）、gem境界を越える推論は`Dynamic[T]`でラップされます（[ADR-5](../../adr/5-robustness-principle/)）。

| キー | 型 | デフォルト | セマンティクス |
| --- | --- | --- | --- |
| `gem` | 非空`String` | 必須 | Bundle解決可能なgem名。 |
| `mode` | `:disabled \| :when_missing \| :full` | `when_missing` | `disabled`: スキップ。`when_missing`: シグネチャ／プラグイン契約（contract）が存在しない場合にのみ辿る。`full`: RBSが存在しても辿る（RBSが勝ち、重複は`dynamic.dependency-source.boundary-cross`を出力）。 |
| `roots` | `Array<String>` | `["lib"]` | 許可されるgemごとのサブディレクトリ。`roots:`外のファイルは決して訪問されない。 |
| `dependencies.budget_per_gem` | `Integer`（`1250..20000`） | `5000` | gemごとのメソッド定義収集上限。 |
| `dependencies.budget_overrun_strategy` | `:walker_cap \| :dependency_silence` | `:walker_cap` | `:walker_cap`は収集を停止して下位ティアへフォールスルーし、`:dependency_silence`は超過gemにマップされたクラス上の未収集メソッドに対して`Dynamic[top]`を返す。 |

**ハード除外:**ウォーカーは非`.rb`ファイル、C拡張、トップレベルの`spec/` / `test/` / `bin/`ディレクトリ、および`roots:`外のファイルをスキップしなければなりません（MUST）。パース不能なgemファイルはプロジェクト診断を汚染することなくフェイルソフト（何も寄与しない）します。

## インデックス化、リファインメント、およびディスパッチャーティア

- **解決（`GemResolver` / `Builder` / `Index`）:**ロード済み／Bundlerスペック経由で非disabledなgemを特定します（`Resolved`対`dynamic.dependency-source.gem-not-found`を出力する`Unresolvable`）。`class`/`module`/`class << self`/`def`/`def self.`および定数書き込みを辿り、未認識／欠落ファイルはサイレントに縮退します。
- **リファインメント:**辿られたgem内の`refine X do ... end`本体は`#method_catalog`ではなく`Index#refinements`（計算されたターゲットまたは綴り不能な`const_set`/非クラス定数用のワイルドカードキー付き）に格納され、gemのrefine呼び出しは`Dynamic[top]`として型付けされます（ADR-121）。
- **ディスパッチャーティア:** `DependencySource.try_dispatch`はRBSおよびプラグイン契約の厳密に下位、かつ`UserClassFallback`の上位に位置します。`manifest(owns_receivers:)`を主張するプラグインはそれらの階層に対するgemソース推論を拒否します（ADR-9）。一致するエントリーは`Dynamic[top]`（`Type::Combinator.untyped`）を返します。

## キャッシュスライスと診断

- **キャッシュ:** [`Cache::Descriptor`](../cache/)は`DependencyEntry(gem_name:, gem_version:, mode:)`を運び、`Descriptor.compose`は`gem_version`または`mode`の不一致で`Conflict`を送出します。`disabled`および`Unresolvable`なgemは除外されます。`gem_version`を変更せずにgemファイルを編集しても検出されません。
- **診断（`dynamic.dependency-source.*`）:**
  - `dynamic.dependency-source.gem-not-found`（`:warning`） — bundleにgemが欠落。
  - `dynamic.dependency-source.budget-exceeded`（`:warning`） — `budget_per_gem`に到達したgemごとに1回。
  - `dynamic.dependency-source.boundary-cross`（`:info`） — `mode: :full`のgemが非`Dynamic[top]`のRBSと重複（RBSが勝ち、`(class, method, gem)`ごとに重複排除）。
  - `dynamic.dependency-source.config-conflict`（`:warning`） — `.rigor.yml`の`includes:`が`mode:`で不一致（後が勝ち、`roots:`はユニオン）。
