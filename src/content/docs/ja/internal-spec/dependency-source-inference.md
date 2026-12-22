---
title: "オプトイン依存関係ソース推論"
description: "rigortype/rigor docs/internal-spec/dependency-source-inference.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/dependency-source-inference.md"
sourcePath: "docs/internal-spec/dependency-source-inference.md"
sourceSha: "435e457cff1439075e053bc8d75e4b1a8c20212c49480a14e3902eb812e7e646"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定（v0.1.4で出荷、スライス5拡張を含む）**。拘束力のある設計は[ADR-10](../../adr/10-dependency-source-inference/)です。この仕様がADR-10と一致しない場合はADRが拘束します。

## スコープ

Rigorのデフォルトの推論境界はRBSです。シグネチャ（RBS / RBS::Inline / 生成スタブ / プラグイン契約（contract））のないクラスのメソッドは`Dynamic[top]`に解決されます。`.rigor.yml`の`dependencies.source_inference:`経由でオプトインされたgemは、エンジンによってRubyソースが辿られ、gem境界を越える推論は`Dynamic[T]`でラップされます。オプトインはgemごとであり、`paths:`や`signature_paths:` / `libraries:`と直交しています。

## 設定

```yaml
# .rigor.yml
paths:
  - lib

dependencies:
  source_inference:
    - gem: rack
      mode: when_missing
    - gem: faraday
      mode: when_missing
      roots: [lib]
    - gem: legacy-noop-gem
      mode: disabled
```

[`Rigor::Configuration::Dependencies`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/dependencies.rb)でパースされ、[`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json)に反映されます。

| フィールド | 型 | 必須 | デフォルト | 注記 |
| --- | --- | --- | --- | --- |
| `gem` | 非空`String` | yes | — | Bundle解決可能なgem名。 |
| `mode` | enum | no | `when_missing` | `disabled`、`when_missing`、または`full`。 |
| `roots` | `Array<String>` | no | `["lib"]` | ウォーカーが訪問してよいgemごとのサブディレクトリ。 |
| `dependencies.budget_per_gem` | `Integer` | no | `5000` | gemごとのメソッド定義上限（`1250..20000`）。上限に達すると収集を停止し、`dynamic.dependency-source.budget-exceeded`を発行します。 |
| `dependencies.budget_overrun_strategy` | enum | no | `:walker_cap` | `:walker_cap`（α）または`dependency_silence`（β）。 |

### モード

| モード | 挙動 |
| --- | --- |
| `disabled` | 解決前に`Builder`によってスキップされ、何も貢献せず、欠落gemの診断も発行しません。 |
| `when_missing` | `(class_name, method_name)`のシグネチャ契約が存在しない場合にのみgemソースを辿ります。RBS / RBS::Inline / スタブ / プラグインが常に勝ちます。**推奨デフォルト**。 |
| `full` | RBSが存在する場合でも常にgemソースを辿ります。ディスパッチでは引き続きRBSが勝ち、重複すると`dynamic.dependency-source.boundary-cross`を発行します。 |

### ハード除外

列挙されていても、ウォーカーは以下をスキップしなければなりません（MUST）。

- **C拡張および非Rubyファイル:** `.rb`ファイルのみがロードされます。
- **トップレベルの`spec/` / `test/` / `bin/`ルート:**歩行前に`DependencySourceInference::Walker::HARD_EXCLUDED_ROOTS`でフィルタされます（`lib/`配下にネストされた`spec/` / `test/`は保持されます）。
- **`roots:`外のファイル:**デフォルト`["lib"]`。設定によって上位へオーバーライドされることはありません。

## パブリックAPIドリフトサーフェス

[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)でロックされており、シグネチャ変更時は同じコミットで`PublicApiDriftSnapshots::*`を更新する必要があります。

| サーフェス | モジュール | スライス |
| --- | --- | --- |
| `Rigor::Configuration#dependencies` | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies`値オブジェクト | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies::Entry` Dataシェイプ | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies::DEFAULT_BUDGET_PER_GEM` / `MIN_BUDGET_PER_GEM` / `MAX_BUDGET_PER_GEM` | Configuration | スライス4 |
| `Rigor::Configuration::Dependencies#budget_per_gem` | Configuration | スライス4 |
| `Rigor::Analysis::DependencySourceInference`名前空間 | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::GemResolver.resolve` | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::Index` | Analysis | スライス2a / 2b-i |
| `Rigor::Analysis::DependencySourceInference::Index#budget_exceeded` | Analysis | スライス4 |
| `Rigor::Analysis::DependencySourceInference::Builder.build` | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::Walker.walk(budget:)` | Analysis | スライス2b-i / 4 |
| `Rigor::Analysis::DependencySourceInference::Walker::Outcome` Dataシェイプ | Analysis | スライス4 / #1672（`refinements`） / #1814（`bound`） |
| `Rigor::Analysis::DependencySourceInference::Index#refinements` | Analysis | #1672 |
| `Rigor::Analysis::DependencySourceInference::Index#bound_constant?` | Analysis | #1814 |
| `Rigor::Analysis::DependencySourceInference::GemResolver.dependency_entries` / `Resolved#dependency_entry` | Analysis | #1814 |
| `Rigor::Environment#dependency_source_index` | Environment | スライス2b-ii |
| `Rigor::Cache::Descriptor::DependencyEntry` | Cache | スライス3 |
| `Rigor::Cache::Descriptor#dependencies`スロット | Cache | スライス3 |
| `Rigor::Analysis::DependencySourceInference::Index#cache_descriptor` | Analysis | スライス3 |

## 解決とインデックス化

`Analysis::Runner#run`は実行開始時（プラグインロード後、ファイルごとの反復前）に1回、実行ごとの`DependencySourceInference::Index`を構築します。

```text
Configuration::Dependencies -> Builder.build(dependencies)
                                 ├─ GemResolver.resolve(entry)
                                 ├─ Walker.walk(resolved, budget:)
                                 └─ returns frozen Index
```

`GemResolver.resolve(entry)`はまず`Gem.loaded_specs[name]`を確認し、次に`Gem::Specification.find_by_name(name)`を確認します。

| 結果 | 意味 |
| --- | --- |
| `Resolved(gem_name:, version:, gem_dir:, mode:, roots:)` | スペック特定済み。`version`はキャッシュディスクリプタのラウンドトリップ用の`String`。 |
| `Unresolvable(gem_name:, reason: :not_in_bundle)` | スペック不在。ランナーは`dynamic.dependency-source.gem-not-found`（`:warning`）を発行し、gemは何も貢献しません。 |

`Builder.build`は解決前に`mode: :disabled`エントリーをスキップし、`Resolved`エントリーを辿り、`Unresolvable`エントリーを表面化します。

`Index`リーダー（`Index::EMPTY`はフリーズされた空のシングルトン）:

- `#resolved_gems` / `#unresolvable` — `Resolved` / `Unresolvable`の`Array`。
- `#method_catalog` — フリーズされた`Hash{[class_name, method_name] => :instance | :singleton}`。
- `#contribution_for(class_name:, method_name:)` — 記録された種類または`nil`。
- `#refinements` — フリーズされた`Hash{refined_class => Hash{method_name => Array<refining_module>}}`（#1672）。
- `#bound_constant?(segment)` — 辿られたgemがクラス／モジュールを宣言せずに`segment`（または特定できない所有者の下での最後のセグメント）に一致する定数をバインドしている場合に`true`（#1814）。
- `#mode_for(class_name)` / `#full_mode?(class_name)` — `class_to_gem` → `gem_modes`をチェーン。
- `#budget_exceeded` — `budget_per_gem`に達したgem名のフリーズされた`Array<String>`。
- `#empty?` — 解決されたgemが登録されていないときに`true`。
- `#cache_descriptor` — 解決されたgemごとに1つの`DependencyEntry`を持つフリーズされた[`Cache::Descriptor`](../cache/)。

## ウォーカー

`DependencySourceInference::Walker.walk(gem_dir:, roots:, budget:)`は`Inference::Scope`なしで、受け入れられたルート配下の`*.rb`ファイルをパースします。

認識ルール:

- `class Foo` / `module Bar`は修飾名プレフィックスにプッシュして再帰。
- `class << self`（のみ。`class << expr`は不透明）はシングルトンスコープフラグをプッシュ。
- `def foo`は`(Class, :foo, :instance)`（または`class << self`配下では`:singleton`）を記録。
- `def self.foo`は周囲のフラグに関係なく`(Class, :foo, :singleton)`を記録。
- 異なる種類で同名が出現した場合はクラスごとの先着書き込みが勝つ。
- `refine X do ... end`は囲むモジュールの一部ではなくrefine本体として辿られる。
- クラス／モジュール宣言のない定数書き込みは`Outcome#bound` / `#bound_segments`のために収集される。

ファイルごとのエラー（Prismがパースできないファイル、`Prism.parse_file`例外、`roots:`外のファイル）はサイレントにそのファイルからの貢献なしへ降格するため、サードパーティのコードがユーザーの診断を汚染することはありません。

### refine本体（#1672、#1814）

- **認識:** `Inference::ScopeIndexer.module_refine_target`（1つの定数引数とリテラルブロックを持ち、`self`がクラスであることが既知でない暗黙的または`self`レシーバーの`refine`）に一致。`class`、`class << ...`、`Class.new`、`Struct.new`、`Data.define`内では、`refine`は通常の呼び出しとして辿られます（#1689）。`refine`本体内のインスタンス`def`は`#method_catalog`に入ってはなりません（MUST NOT）。ネストした`class` / `module`宣言は引き続き字句プレフィックス配下で辿られます。
- **テーブル構築:** `Walker.walk`は各ファイルを`Inference::ScopeIndexer.refinement_table`に委譲し、ファイルごとのテーブルをユニオン（union）します（パリティは`walker_walk_census_parity_spec.rb`で固定）。計算されたターゲットはワイルドカードクラス配下に記録し、不完全な本体は名前ワイルドカード行を記録し、メソッド内の`refine`または`:refine`リテラルはターゲットワイルドカード行を記録し（ADR-121 WD7）、トップレベルの`refine`は`""`配下に記録します。センサスが帰属できない`:refine`リテラルは`"*"`を残します（すべてのモジュールを不透明化、#1829）。
- **定数バインドターゲット（#1814）:** `Walker`はクラスやモジュールを宣言しない定数書き込み（代入、演算子／多重代入、ルート指定されたパス書き込み）を収集します（`DeclarationWalk::Rules.meta_new_rvalue`による）。
  - `Outcome#bound`は囲む`class` / `module`ヘッダー配下で字句的に解決された名前（すべてのコンパクトヘッダー読み取りを含む）を保持します。`#bound_segments`は特定できない所有者（ルート指定されていないパス書き込み、ブロック内の`self::K =`、`class << ...`配下の書き込み、クラスを作成しないリテラル`const_set`）の最後のセグメントを保持します。
  - `Index#bound_constant?`は辿られたgem全体で両方をユニオンします。読み取り時、`InEffectRefinements.class_wildcard_key?`（ADR-121 WD7）は、いずれかのセグメントがプロジェクトセンサスによってバインドされているか、いずれかのプレフィックス（先頭の`Object::`を除く）が辿られたgemによってバインドされている場合、クラス不明キーをワイルドカードとして扱います。最後のセグメントではなくバインドされた名前で照合することで、`RBS::BuiltinNames`の`String`のようなgem定数が`Ext::String`のような無関係なプロジェクト綴りを広げてしまうのを防ぎます。
- **統合と境界:** `Builder`はgemテーブルを`Index#refinements`にユニオンし、ランナーはそれを`discovered_refinements`にユニオンします。`budget_per_gem`到達後にスキップされたファイルは行もバインド定数も貢献しません。ADR-121 WD3により、gemのrefine本体は推論されず、その中へのリファインされた呼び出しは`Dynamic[top]`として型付けされます。

## ディスパッチャーティア

`Inference::MethodDispatcher.dispatch`はRBSおよびプラグイン契約の厳密に下位、かつ`UserClassFallback`の上位で`DependencySource.try_dispatch`を参照します。

```text
定数フォールド / シェイプ / カーネル / イテレータ / ブロックフォールドティア
RbsDispatch.try_dispatch                              ── RBS / RBS::Inline / スタブ / プラグイン
                                                         ↓ （契約なし）
DependencySource.try_dispatch                         ── ADR-10（このティア）
                                                         ↓ （エントリーなし）
UserClassFallback.try_dispatch                        ── Kernel / Module組み込み
                                                         ↓
call.undefined-method                                 ── 最終
```

- **レシーバー拒否権:**プラグインは`manifest(owns_receivers: ["ActiveRecord::Base"])`を宣言してクラスとそのサブクラスの単独所有権を主張します（`Environment#class_ordering`）。所有されたレシーバーはgemカタログを参照する前に辞退します。
- **戻り値型:** `Type::Nominal` / `Type::Singleton`レシーバーの`(class_name, method_name)`がカタログに一致するとき、`Dynamic[top]`（`Type::Combinator.untyped`）を返します。
- **`mode: :full`の重複:** RBSが非`Dynamic[top]`キャリア（carrier）に解決され、`mode: :full`のgemカタログも`(class_name, method_name)`を含むとき、ディスパッチではRBSが勝ち、ディスパッチャーは`Environment#boundary_cross_reporter`上に助言的な`dynamic.dependency-source.boundary-cross`イベントを記録します。

## 予算強制

各オプトインgemは独立した`budget_per_gem`プールを取得します（単位: 収集されたメソッド定義数。デフォルト`5000`、範囲`1250..20000`）。

- **ウォーカーキャップ（αセマンティクス、デフォルト`:walker_cap`）:** `budget`に達すると、`Walker.walk`は現在のファイルの収集を停止し、残りのファイル／ルートをスキップして`Outcome.new(catalog: ..., truncated: true)`を返します。収集済みメソッドは`Dynamic[top]`に解決され、未収集メソッドは`UserClassFallback`にフォールスルーします。
- **依存関係サイレンス（βセマンティクス、`budget_overrun_strategy: dependency_silence`）:**カタログミス時、`Index#class_to_gem`がレシーバークラスを予算超過gemにマップする場合、ディスパッチャーはフォールスルーする代わりに`Dynamic[top]`を返します。
- **診断発行:** `Runner`は実行ごとに1回`#dependency_source_budget_diagnostics`経由で`Index#budget_exceeded`を消費し、超過したgemごとに1つの`dynamic.dependency-source.budget-exceeded` `:warning`を発行します。

## キャッシュスライス

[`Rigor::Cache::Descriptor`](../cache/)（`SCHEMA_VERSION` 2）は`DependencyEntry`行の`dependencies:`スロットを運びます。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `gem_name` | `String` | 宣言されたgem名。 |
| `gem_version` | `String` | `String`としての`Resolved.version`。 |
| `mode` | `:disabled` / `:when_missing` / `:full` | `Configuration::Dependencies::VALID_MODES`を反映。 |

- `Cache::Descriptor.compose`は`gem_name`でグループ化し、寄与者が`gem_version`または`mode`で不一致の場合に`Conflict`を発生させます。
- `Index#cache_descriptor`は`Resolved`エントリーを`DependencyEntry`行に引き上げます（`Unresolvable`と`disabled`エントリーは除外）。
- `GemResolver.dependency_entries(dependencies)`はgemを辿ることなく非disabledの解決済みエントリーを引き上げます。`Analysis::RunCacheKey.descriptor`はそれらを`dependencies:`に運び、`IncrementalSnapshot.fingerprint`はそれらを`dependency-source`部分としてハッシュします（#1814）。バージョンを変更せずにgemのファイルを編集してもキャッシュでは検出されません。

## 診断ファミリー

すべてのルールは`dynamic.dependency-source.*`プレフィックスを使用します（[`diagnostic-policy.md`](../../type-specification/diagnostic-policy/)）。

| ルール | 深刻度 | ステータス | 意味 |
| --- | --- | --- | --- |
| `dynamic.dependency-source.gem-not-found` | `:warning` | ライブ | 列挙されたgemがRubyGems経由で解決不能。gemは何も貢献しない。 |
| `dynamic.dependency-source.budget-exceeded` | `:warning` | ライブ | gemごとの`budget_per_gem`に到達。実行ごとgemごとに最大1回発行。 |
| `dynamic.dependency-source.boundary-cross` | `:info` | ライブ | RBS（非`Dynamic[top]`）と`mode: :full`のgemカタログの双方が`(class_name, method_name)`を定義。RBSが勝ち、`(class_name, method_name, gem_name)`ごとに重複排除。 |
| `dynamic.dependency-source.config-conflict` | `:warning` | ライブ | `.rigor.yml` `includes:`チェーンが同じgemに対して競合する`mode:`エントリーを生成。後のエントリーが勝ち、`roots:`はユニオンされ、`(gem, prior-mode, new-mode)`ごとに重複排除。 |

## 境界契約

- **ADR-2（読み取り専用信頼）:** `source_inference`は読み取り専用です。Rigorは`roots:`配下の`.rb`ファイルをパースし、gemコードのロードや実行は決して行いません。ネットワークアクセスは無効のままです。
- **ADR-5（ロバストネス原則）:** gemから推論された戻り値は`Dynamic[T]`でラップされるため、偶発的に狭い推論が作成済み契約として漏れることはありません。RBS消去（[`rbs-erasure.md`](../../type-specification/rbs-erasure/)）は`Dynamic[T]`を`untyped`としてエクスポートします。
- **ADR-9（プラグイン）:**プラグインは依存関係ソースティアより厳密に上位に位置し、`manifest(owns_receivers:)`経由でレシーバー階層ごとにgemソース推論を拒否できます。

## 延期されたフォローアップ

[ADR-10](../../adr/10-dependency-source-inference/) § "Open questions"で追跡:

- **キャッシュサイズ上限（`dependencies.cache_size`）:**キャッシュの肥大化がグローバル上限を必要とするまで延期。
- **設定可能なディスパッチャーティア順序付け:**狭いケースでgemソースがプラグイン出力を上書きできるようにするもの。要望があるまで延期。
