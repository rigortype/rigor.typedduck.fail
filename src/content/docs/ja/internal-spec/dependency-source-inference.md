---
title: "オプトイン依存関係ソース推論"
description: "rigortype/rigor docs/internal-spec/dependency-source-inference.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/dependency-source-inference.md"
sourcePath: "docs/internal-spec/dependency-source-inference.md"
sourceSha: "94b63083d5bb918993489665534f6130c7f195ba7728187ba5c565f4349ca7d4"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
sourceDate: "2026-10-11T19:39:13+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定（v0.1.4で出荷）**。[ADR-10](../../adr/10-dependency-source-inference/)のスライス1、2a、2b-i、2b-ii、3、4、5がすべて着地・出荷され（v0.1.3のエンベロープはv0.1.4としてカット）、ADR-10の実装エンベロープは完了。このドキュメントは提供されたサーフェス（surface）の解析器契約（contract）を固定し、ADR-10 §「オープンクエスチョン」で引き続き追跡されるオープンなフォローアップ（特にgemソースからの呼び出しごとの戻り値型精度）を名付けます。

拘束力のある設計サーフェスは[ADR-10](../../adr/10-dependency-source-inference/)にあります。リリースごとの計画サーフェスはGitHub Issues / Milestonesです（[`docs/agents/issue-tracker.md`](../../agents/issue-tracker/)を参照）。この仕様がADR-10と不一致の場合、ADRが拘束力を持ち、このドキュメントは古くなっています。

## スコープ

Rigorのデフォルトの推論境界はRBSです。シグネチャ（RBS / RBS::Inline / 生成スタブ / プラグイン契約）のないクラスのメソッドは`Dynamic[top]`に解決されます——エンジンはサードパーティのソースを辿りません。ADR-10は意図的な例外を切り出します: ユーザーが`.rigor.yml`の`dependencies.source_inference:`経由でオプトインしたgemは、`paths:`を辿る同じエンジンによってRuby実装を辿られることがあります。gem境界を越える推論は`Dynamic[T]`でラップされるため、証明は作成済みではなくサードパーティとして扱われます。

オプトインはgemごとで、`paths:`（ユーザー自身のソース）と`signature_paths:` / `libraries:`（RBS境界）に直交しています。`dependencies:`以下に列挙されていないgemは既存のデフォルトを保持します。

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

この形状は[`Rigor::Configuration::Dependencies`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/dependencies.rb)でパースされます。[`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json)のJSONスキーマ行がパーサを反映します。

| フィールド | 型 | 必須 | デフォルト | 注記 |
| --- | --- | --- | --- | --- |
| `gem` | 非空String | yes | — | Bundle解決可能なgem名。 |
| `mode` | enum | no | `when_missing` | `disabled`、`when_missing`、`full`のいずれか。 |
| `roots` | Array&lt;String&gt; | no | `["lib"]` | ウォーカーが訪問してよいgemごとのサブディレクトリ。 |
| `dependencies.budget_per_gem` | Integer | no | `5000` | gemごとのカタログキャップ（メソッド定義数）。範囲`1250 .. 20000`（ADR-10 §「予算のインタラクション」によるデフォルトの0.25×〜4×）。ウォーカーがgemのキャップに達すると収集を停止し、ランナーは`dynamic.dependency-source.budget-exceeded`警告を発行します。 |

### モード

| モード | 挙動 |
| --- | --- |
| `disabled` | ドキュメント / 将来のトグル便宜のために列挙。{Builder}は解決前にエントリーをスキップ; gemは何も貢献しない。 |
| `when_missing` | レシーバークラス / メソッドペアに利用可能なシグネチャ契約がない場合のみgemソースを辿る。RBS / RBS::Inline / 生成スタブ / プラグイン契約は常に勝つ。**推奨デフォルト**。 |
| `full` | RBSも存在する場合でも常にgemソースを辿る。ユーザーがgemソースがバンドルされたRBSより正確と判断したケース向け; ADR-10 §「決定」に従い既知のチャーンリスクを伴う。 |

v0.1.3のディスパッチャーティアは`when_missing`と`full`を同じように実装します——両方とも同じ`MethodDispatcher::DependencySource.try_dispatch`サイトを通じます。ディスパッチャーでのモード区別挙動（例: `full`がRBSをオーバーライド、RBS競合診断）は後続スライスのためにキューに入れられています;設定サーフェスは今固定されているため、コンシューマーは後で`.rigor.yml`の書き直しなしに最終的な区別を表現できます。

### ハード除外

列挙されていても、ウォーカーはスキップしなければなりません:

- **Cエクステンションおよびその他の非Rubyソース**。ウォーカーは`.rb`ファイルのみをロードします;他のものはカタログに到達できません。
- **トップレベルの`spec/` / `test/` / `bin/`ルート**。`DependencySourceInference::Walker::HARD_EXCLUDED_ROOTS`によってファイルシステムウォーク実行前にフィルタリングされます。`lib/`内に深くネストされた`spec/` / `test/`ディレクトリはフィルタリングされません（一部のgemは正当に`lib/.../spec/`を同梱します）。
- **gemの列挙された`roots:`外のファイル**。デフォルトは`lib/`のみ;ユーザーはエントリーごとにこれを広げることができますが、ウォーカーは列挙されたルート外を読み取りません。

除外はローダーに組み込まれており、ユーザーは設定でオーバーライドできません。

## パブリックAPIドリフトサーフェス

以下のすべての名前空間は[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)によってロックされています。シグネチャ変更は同じコミットで対応する`PublicApiDriftSnapshots::*`定数を更新します。

| サーフェス | モジュール | スライス |
| --- | --- | --- |
| `Rigor::Configuration#dependencies` | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies`値オブジェクト | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies::Entry` Data形状 | Configuration | スライス1 |
| `Rigor::Configuration::Dependencies::DEFAULT_BUDGET_PER_GEM` / `MIN_BUDGET_PER_GEM` / `MAX_BUDGET_PER_GEM` | Configuration | スライス4 |
| `Rigor::Configuration::Dependencies#budget_per_gem` | Configuration | スライス4 |
| `Rigor::Analysis::DependencySourceInference`名前空間 | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::GemResolver.resolve` | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::Index` | Analysis | スライス2a / 2b-i |
| `Rigor::Analysis::DependencySourceInference::Index#budget_exceeded` | Analysis | スライス4 |
| `Rigor::Analysis::DependencySourceInference::Builder.build` | Analysis | スライス2a |
| `Rigor::Analysis::DependencySourceInference::Walker.walk(budget:)` | Analysis | スライス2b-i / 4 |
| `Rigor::Analysis::DependencySourceInference::Walker::Outcome` Data形状 | Analysis | スライス4 / #1672（`refinements`） |
| `Rigor::Analysis::DependencySourceInference::Index#refinements` | Analysis | #1672 |
| `Rigor::Environment#dependency_source_index` | Environment | スライス2b-ii |
| `Rigor::Cache::Descriptor::DependencyEntry` | Cache | スライス3 |
| `Rigor::Cache::Descriptor#dependencies`スロット | Cache | スライス3 |
| `Rigor::Analysis::DependencySourceInference::Index#cache_descriptor` | Analysis | スライス3 |

## 解決とインデックス化（スライス2a）

`Analysis::Runner#run`はプラグインローディング後、ファイルごとの反復前に、実行ごとに一度`DependencySourceInference::Index`をビルドします:

```text
Configuration::Dependencies      ─┐
                                   │
Builder.build(dependencies)        ▼
                                  GemResolverを通じてエントリーを解決
                                  Walkerを通じて解決されたgemを辿る（スライス2b-i）
                                  フリーズされたIndexを返す
```

`GemResolver.resolve(entry)`はまず`Gem.loaded_specs[name]`を参照し、`Gem::Specification.find_by_name(name)`にフォールバックします。

| 結果 | 意味 |
| --- | --- |
| `Resolved(gem_name:, version:, gem_dir:, mode:, roots:)` | RubyGemsがスペックを特定した; `version`はキャッシュディスクリプタに往復するためStringとしてのスペックバージョン。 |
| `Unresolvable(gem_name:, reason: :not_in_bundle)` | スペックが不在。ランナーは`dynamic.dependency-source.gem-not-found` `:warning`診断を表面化し、gemは実行に何も貢献しない。 |

`Builder.build`はエントリーを分割します: `Resolved`行はウォーカーにフィード、`Unresolvable`行は上記の診断として表面化。`mode: :disabled`のエントリーは解決前にスキップされます（意図的に列挙-オフされたgemに対して欠落gemの診断なし）。

`Index`は以下を公開します:

- `#resolved_gems` — `Resolved`の配列。
- `#unresolvable` — `Unresolvable`の配列。
- `#method_catalog` — ウォーカーによって設定されたフラットな`Hash{[class_name, method_name] => :instance | :singleton}`（スライス2b-i）。
- `#contribution_for(class_name:, method_name:)` — 記録された種類または`nil`を返す。
- `#refinements` — gemの`refine`本体（issue #1672;下の「refine本体」を参照）、フリーズされた`Hash{refined_class => Hash{method_name => Array<refining_module>}}`。
- `#bound_constant?(segment)` — 辿られたgemが、クラスやモジュールを宣言することなく、最後のセグメントが`segment`である定数を書き込んでいるか（issue #1814; `Walker::Outcome#bound`、gem間でユニオン;下の「refine本体」を参照）。
- `#empty?` — 解決されたgemが登録されていない場合にtrue。
- `#cache_descriptor` — 解決されたgemごとに1つの`DependencyEntry`を持つフリーズされた[`Cache::Descriptor`](../cache/)（スライス3;以下の「キャッシュスライス」参照）。

`Index::EMPTY`はgemがオプトインしていない場合に使用されるシングルトンのフリーズされた空のインデックスです。

## ウォーカー（スライス2b-i）

`DependencySourceInference::Walker.walk(gem_dir:, roots:)`は各受け入れられたルート以下のすべての`*.rb`ファイルをパースし、`(class_name, method_name)`をメソッドの種類にマッピングするフラットなカタログを返します。ウォーカーはgem-source推論がスコープコンテキストなしで実行されるため、`Inference::Scope`から切り離されています。

認識ルール:

- `class Foo` / `module Bar`は修飾名プレフィックスに`Foo` / `Bar`をプッシュし、ボディに再帰。
- `class << self`（のみ——その他の`expr`に対する`class << expr`は不透明として扱われる）はシングルトンスコープフラグをプッシュ。
- `def foo`は`(Class, :foo, :instance)`（またはシングルトンスコープフラグ下では`:singleton`）を記録。
- `def self.foo`は周囲のフラグに関係なく`(Class, :foo, :singleton)`を記録。
- クラスごとの先着書き込みが勝つ。異なる種類の同じクラスの同名メソッド（稀;主にプライベートAPI）は、クラスごとの最初のウォークで勝った種類を持つ。
- `refine X do … end`はrefine本体であり、囲むモジュールの一部ではない（下の「refine本体」を参照）。
- ファイルが書き込む定数、および宣言するクラスとモジュールは、`Outcome#bound`のために収集される（下の「refine本体」を参照）。

### refine本体（issue #1672）

ウォーカーはプロジェクトのウォークが行うrefine呼び出し形状（`Inference::ScopeIndexer.module_refine_target`）を認識する: 1つの定数引数とリテラルブロックを持つ暗黙的レシーバーまたは`self`レシーバーの`refine`であり、`self`がクラスであることが既知でない場合である。`Class`は`Module#refine`を未定義化するため、`class`や`class << …`本体の直下、あるいは`Class.new` / `Struct.new` / `Data.define`ブロック内の`refine`はそのクラス自身のメソッドであり、他の任意の呼び出しと同様にウォークされる（issue #1689）。refine本体のインスタンス`def`はカタログに入ってはならない（MUST NOT）: それらはリファインするモジュールのメソッドではなく、`using`の後にのみリファインされるクラスのメソッドとなるからである;本体内で宣言された`class` / `module`は引き続き字句プレフィックスのもとでウォークされる。

テーブル自体はウォーカーの下行（descent）からは構築されない（issue #1814）: `Walker.walk`は各ファイルを、プロジェクトウォークの国勢調査（census、`build_methods_and_def_nodes`）のリファインメントテーブルである`Inference::ScopeIndexer.refinement_table`を通じて読み取り、プロジェクトの畳み込み（fold）が行うのと同様にファイルごとのテーブルをユニオンする。計算されたターゲットはその名前をワイルドカードクラスの下に記録し、名前が不完全な本体は名前ワイルドカード行を記録し、メソッド内の`refine`または`:refine`リテラルはそれが実行されるモジュールのターゲットワイルドカード行を記録する（ADR-121 WD7）── まさにプロジェクトファイルにおける挙動と同様である。したがって囲むモジュールのない`refine`は、プロジェクトウォークが記録するのと同様に、いかなる`using`も名指さないモジュール名`""`の下に記録される。`walker_walk_census_parity_spec.rb`は同じソースに対して2つのウォークを1つのテーブルに束縛する。センサスが帰属させることができない`:refine`リテラルをソース内に保持するgem（`rspec-support`の`Module.private_method_defined?(:refine)`）は、その行を持つプロジェクトファイルが残すのと同様に`"*"`モジュール行を残し、これがすべてのモジュールを不透明にする（#1829）。

定数の書き込みがバインドするrefineターゲット（このgem、別のオプトインgem、またはプロジェクトにおける`K = String; refine(K)`）は、その書き込みが保持するどのような値をも名指すが、ウォーカーはそれを解決できない。それらの行はセンサスが記録したとおりに残る（`K`および`M::K`）;各ファイルにわたるウォークのパスは、クラスやモジュールを宣言することなく定数書き込みがバインドする名前（代入、演算子書き込み、多重代入、ルート指定されたパス書き込み）も収集する（`Point = Struct.new(:x)`は、プロジェクトウォーク自身の`DeclarationWalk::Rules.meta_new_rvalue`読み取りを通じてクラスやモジュールを宣言する）。素の書き込みはその名前を周囲の`class` / `module`ヘッダーの字句的ネストの下でバインドし（`module Shared; Target = String; end`に対しては`Shared::Target`、ブロックはこれを変更しない）、ネストされたコンパクトヘッダーが指し示しうるすべての名前の下でバインドする（`module W; module Shared::Inner`は`W::Shared::Inner`または`Shared::Inner`を開く）。`Walker::Outcome#bound`はそれらの名前を保持し、`#bound_segments`はウォークがその所有者を特定（spell）できない書き込みの最後のセグメントを保持し（ルート指定されていないパス書き込み──`Wrap::K = …`はインクルードされたモジュールの`Wrap`の下でバインドする可能性があり、ブロック内の`self::K = …`はブロックの`self`の下でバインドするため; `class << …`の下の書き込み;その値がクラスを作成しない限りリテラル名を持つ`const_set`）、`Index#bound_constant?(name)`は辿られたgem全体で両方をユニオンする: gemがバインドする名前、または特定できない所有者の下でgemがその最後のセグメントをバインドする名前についてtrueとなる。リーダーは読み取り時にキーを決定する（`InEffectRefinements.class_wildcard_key?`、ADR-121 WD7）: 全体としていかなるクラスもRBSも知らないキーは、そのいずれかのセグメントがプロジェクトのセンサスがバインドする定数である場合、あるいはそのいずれかのプレフィックス（先頭の`Object::`は除外）が辿られたgemがバインドする名前である場合、クラス不明となる。したがって、あるgemの`module Shared; Target = String; end`がプロジェクト内または別のgem内の`refine(Shared::Target)`の隣にある場合、およびプレフィックスエイリアス（`Enc = ::Encoding; refine(Enc::Converter)`）は、いかなるレシーバーにも一致しない行を保持する代わりに、すべてのレシーバーにおいてその本体の名前を辞退する（#1815項目5）。gemの書き込みを、その最後のセグメントではなくそれがバインドする名前によって照合することにより、単にコアクラスの名前を共有しているだけのgem定数（`RBS::BuiltinNames`が書き込む`String`、`Array`、…）が、`module Ext`内のプロジェクトの`refine String`も記録する兄弟スペル（`Ext::String`）を動かしてしまうことを防ぐ。gem自身のモジュールは不透明なままであるため（#1811）、それを`using`している下ではスパンはいずれにせよ辞退する;これらの行はプロジェクトモジュールの`using`およびモジュールを名指さない`using`に到達する。

`Builder`はすべてのgemのテーブルを`Index#refinements`へとユニオンし、ランナーはそれをプロジェクトの`discovered_refinements`シード（issue #1120の`call.undefined-method`リファインメントチェックが読み取るテーブル）へとユニオンする。したがって、gemのリファインするモジュールを`using`するプロジェクトファイルは、その字句領域においてgemのリファインされた呼び出しを解決し、他の場所では引き続きそれを報告する。インデックスは毎回の実行が行う事前パスによって再構築されるため、ウォーム実行で再解析されたファイルにはコールド実行がシードするのと同じテーブルがシードされる。変更されていないファイルのキャッシュ結果は、カタログの貢献と同様にgemの名前、バージョン、およびモードでキー付けされるため（「キャッシュスライス」参照;実行結果キーとインクリメンタルスナップショットのフィンガープリントはissue #1814以降その行を運ぶ）、バージョンバンプなしにgemのrefine本体を編集しても、そのファイルが再解析されるまでは反映されない。カタログはgemごとのバジェットで停止し、バジェットがトリップしたためにウォークが到達しなかったファイルは行もバインドされた定数も貢献しない。ADR-121 WD3により、gemのrefine本体は推論されない: その中へのリファインされた呼び出しは`Dynamic[top]`として型付けされる（現在は未解決メソッドフォールバックを通じて;リファインされたディスパッチアーム#1664はその答えを維持する）。

ファイルごとのエラーはサイレントに「このファイルからの貢献なし」に降格します:

- Prismがパースできないファイル。
- `Prism.parse_file`中に例外が発生するファイル。
- gemの列挙された`roots:`外のファイル。

辿れないgemソースはユーザー向けの診断ストリームを汚染してはなりません——ユーザーはファイルを作成しておらず修正できません。

## ディスパッチャーティア（スライス2b-ii）

`Inference::MethodDispatcher.dispatch`はRBSディスパッチが失敗した後、ユーザークラスフォールバック前にインデックスを参照します:

```text
定数フォールドティア
シェイプ / カーネル / イテレータ / ブロックフォールド精度ティア
RbsDispatch.try_dispatch                              ── RBS / RBS::Inline / スタブ / プラグイン
                                                         ↓ （契約なし）
DependencySource.try_dispatch                         ── ADR-10（このティア）
                                                         ↓ （エントリーなし）
UserClassFallback.try_dispatch                        ── Kernel / Module組み込み
                                                         ↓
call.undefined-method                                 ── 最終
```

`DependencySource.try_dispatch`はレシーバーがカタログエントリーとクラス名 + メソッド名がマッチする`Type::Nominal` / `Type::Singleton`を持つ場合、`Type::Combinator.untyped`（つまり`Dynamic[top]`）を返します。このティアは**プラグインより厳密に下位に**座ります: プラグイン契約はADR-10 WD6に従って競合時に勝ちます（プラグインは作成済み契約; gem-source推論は日和見的）。

スライス2b-iiは`Dynamic[top]`で意図的に停止します。メソッドごとの戻り値型精度（つまり非`top`静的ファセットを持つ`Dynamic[T]`）は後のスライスにキューに入れられており、まだ`DependencySource.try_dispatch`エンベロープを通じて表面化しません。現在の可視のペイオフは、オプトインgemメソッドコール上の`call.undefined-method`の不在です（Rigorが`Nominal[T]`でレシーバーを認識できる場合、通常ユーザーがRBSスケルトンを作成したか、RBSがコンストラクタコールを解決したため）。

## 予算強制（スライス4）

ADR-10 §「予算のインタラクション」に従い、各オプトインgemは**別の予算プール**を取得するため、境界の悪いgemがユーザー自身の解析を飢えさせることができません。

単位は**カタログに収集されたメソッド定義数**です。デフォルト`5000`はすべての現実的なオプトインターゲット（Rack≈1500、Faraday≈500、Sidekiq≈800）をカバーしつつ、ユーザーがRBSを同梱するかgemをリスト解除すべきActiveSupport規模のライブラリ（〜10,000+メソッド）に対して診断を表面化します。設定値は`MIN_BUDGET_PER_GEM`（`1250`、デフォルトの0.25×）と`MAX_BUDGET_PER_GEM`（`20000`、4×）定数によって制限されます。

### ウォーカー側キャップ（セマンティクスα）

`Walker.walk(gem_dir:, roots:, budget:)`が単一gemに対して`budget`カタログエントリーに達すると、収集を停止します:

- 現在のファイルの残りの`def`ノードは記録されません。
- 同じgemの後続のファイル（とルート）は訪問されません。
- ウォーカーはキャップに達したことを示すために`Outcome.new(catalog: ..., truncated: true)`を返します。

累積されたカタログは有効なまま;ただしgemを完全にカバーしていません。キャップ前に**収集された**メソッドについては、ディスパッチャーティアは他のカタログヒットと全く同じように動作します（`Dynamic[top]`を返す）。**収集されなかった**メソッド——つまりキャップを過ぎたもの——については、ディスパッチャーは既存のユーザークラスフォールバックパスに落ちます: レシーバークラスがRBS既知だがメソッドが違う場合は通常`call.undefined-method`。

これはADR-10 WD4の**（α）セマンティクス**: 予算は収集をキャップし、ディスパッチはキャップしません。より豊富な（β）セマンティクス（「予算超過gemのクラスへのコールはカタログヒットに関係なく`Dynamic[top]`を返す」）は、{Index}上のクラスからgemへの逆インデックスとそれを参照するディスパッチャーブランチが必要になります;そのフォローアップは（α）の経験が具体的なニーズを表面化した場合の後のスライスにキューに入れられています。

### 診断発行

`Index#budget_exceeded`はビルド中にキャップをトリップしたgem名のフリーズされた配列です。ランナーは`#dependency_source_budget_diagnostics`を通じて実行ごとに一度このリストを消費し、列挙されたgemごとに1つの`dynamic.dependency-source.budget-exceeded` `:warning`を発行します。診断メッセージはgem名、設定されたキャップを名付け、3つの修正方法（RBSを同梱、`mode:`を`full`から`when_missing`に減らす、リスト解除）をユーザーに示します。

重複排除はコールサイトごとではなくgemごとです。記録されていないメソッドが何百もある予算超過gemは正確に1つの警告を生成します;ユーザーは数十の同一メッセージを抑制する必要がありません。

## キャッシュスライス（スライス3）

[`Rigor::Cache::Descriptor`](../cache/)は`DependencyEntry`行を持つトップレベルの`dependencies:`スロットを取得します:

```ruby
Rigor::Cache::Descriptor::DependencyEntry.new(
  gem_name: "rack",
  gem_version: "3.0.0",
  mode: :when_missing
)
```

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `gem_name` | String | エントリーで宣言されたBundle解決可能な名前。 |
| `gem_version` | String | 実行の`Resolved.version`（`Gem::Version`をStringにレンダリング）。 |
| `mode` | `:disabled` / `:when_missing` / `:full` | {Configuration::Dependencies::VALID_MODES}を反映。 |

合成（`Cache::Descriptor.compose`）は`gem_name`でグループ化し、2つの貢献者が`gem_version`または`mode`で不一致の場合に`Conflict`を発生させます。有効なデプロイメントではBundlerはgemごとに1バージョンをインストールし、パーサはgemごとに1エントリーを生成するため、競合パスは例外的です。

`Index#cache_descriptor`はすべての`Resolved`行を`DependencyEntry`に変換し、`dependencies:`スロットが設定されたフリーズされた`Cache::Descriptor`を返します。ADR-10推論出力を観察するキャッシュプロデューサーはこのディスクリプタを自身のもの（`RbsDescriptor`、プラグインディスクリプタ、ファイルダイジェスト）と`Cache::Descriptor.compose`を通じて合成するため、列挙されたgemの`bundle update`がそのgemのスライスだけを無効化し、キャッシュの残りをホットのままにします。

`Unresolvable`エントリーは何も貢献しません——キーにするバージョンがなく、ランナーはすでにそれらを`dynamic.dependency-source.gem-not-found`診断として表面化しています。解決済み-無効エントリーは{Builder}によって上流でフィルタリングされ、インデックスに到達しません。

`Cache::Descriptor::SCHEMA_VERSION`はこのスライスで2にバンプされました。正規ハッシュ形状にトップレベルスロットを追加することは定数の文書化された契約に従って非互換な変更であるため、バンプは`Cache::Store#ensure_schema_version!`をトリガーして古い形状のエントリーが孤立として残らないよう最初の実行後にキャッシュルートを消去します。

スライス3エンベロープはgemバージョンごとの無効化の**プリミティブ**を着地させます。ADR-10推論を`Store#fetch_or_compute`経由でルーティングするキャッシュプロデューサーはgemごとの予算機械と並行してスライス4にキューに入れられます。

Issue #1814はこれを、ウォーム実行がゲートされる2つのアイデンティティへと配線します。リファインメントテーブルのgem側、メソッドカタログ、およびgemがバインドする定数はすべてのファイルのチェックに到達し、解析されたファイルはそれらを記録しないため、`GemResolver.dependency_entries(dependencies)`はgemを辿ることなく解決される無効化されていない各エントリーをその`DependencyEntry`へと引き上げ、`Analysis::RunCacheKey.descriptor`はその行を自身の`dependencies:`スロットに運び、`IncrementalSnapshot.fingerprint`はそれらを`dependency-source`部分としてハッシュします。`bundle update`はすでにロックファイルのダイジェストによってカバーされていました;これらの行はロックファイルのないプロジェクト、またはバンドルの隣にインストールされたgemをカバーします。gemをリストしないプロジェクトは行を追加しないため、そのキーとフィンガープリントは以前のままです。gemのバージョンを変更しないファイル編集は引き続き認識されません。

## 診断ファミリー

依存関係ソースパスで発行されるすべての診断は[`docs/type-specification/diagnostic-policy.md`](../../type-specification/diagnostic-policy/) §「診断識別子の分類」に従って`dynamic.dependency-source.*`プレフィックスを使用します。

| ルール | 重大度（作成） | ステータス | 意味 |
| --- | --- | --- | --- |
| `dynamic.dependency-source.gem-not-found` | `:warning` | ライブ（スライス2a） | 列挙されたgemがRubyGemsで解決不能だった。実行は継続; gemは何も貢献しない。 |
| `dynamic.dependency-source.budget-exceeded` | `:warning` | ライブ（スライス4） | gemごとの予算がトリップした。ウォーカーは`dependencies.budget_per_gem`メソッド定義で収集を停止した;残りのサイトは既存のRBS-または-`Dynamic[top]`境界を通じて解決される。実行ごとgemごとに最大1回発行。推奨: RBSを同梱、modeを`full`から`when_missing`に減らす、またはgemをリスト解除。 |
| `dynamic.dependency-source.boundary-cross` | `:info` | ライブ（スライス5c） | RBSと`mode: :full`オプトインgemのソースカタログの両方が同じ`(class_name, method_name)`について意見を持つ。ディスパッチではRBSが勝つ;診断は純粋に助言的で、ユーザーがRBS契約とgemのソースの間のドリフトを監査できるようにする。`(class_name, method_name, gem_name)`ごとに重複除去。 |
| `dynamic.dependency-source.config-conflict` | `:warning` | ライブ（スライス5d） | `.rigor.yml` `includes:`チェーンが同じgemに対して不一致の`mode:`を持つ2つの`dependencies.source_inference[]`エントリーを生成した。後の（下流インクルード）エントリーが勝つ; `roots:`はサイレントにユニオン（union、合併型とも）される。競合する`(gem, prior-mode, new-mode)`トリプルごとに1つの診断。 |

[`docs/type-specification/diagnostic-policy.md`](../../type-specification/diagnostic-policy/)の分類行はすでに`dynamic.dependency-source.*`ファミリーをカバーしています——ファミリー内の新しいルールが出荷されるにつれ仕様変更は不要です。

## 境界契約

### ADR-2（信頼済みgem信頼モデル）との関係

gemを`source_inference`以下に列挙することは**読み取り専用**の信頼付与です。Rigorはgemのファイルをパースして解析器を通じて実行しますが、コードをロードまたは実行しません。ADR-2 §「プラグインの信頼とI/Oポリシー」の「プラグインはアプリケーションコードを実行してはならない」ルールが逐語的に適用されます。ネットワークアクセスは無効のまま;ファイル読み取りはgemの`roots:`にスコープされたまま。

### ADR-5（ロバストネス原則）との関係

[`docs/type-specification/robustness-principle.md`](../../type-specification/robustness-principle/)はRigor作成型が戻り値に対して厳格であることを求めます。Gem-source推論は偶発的に狭い戻り値型を生成します——推論された戻り値型は今日の実装を反映し、gemの作者がコミットしたであろう契約ではありません。

この緊張は**推論された狭い型を作成済みであるかのように公開しない**ことで解決されます。Gem推論された戻り値型は`Dynamic[T]`でラップされます。ラッパーは漸進的（gradual）一貫性セマンティクスを型付き境界を越えて保持しつつ、偶発的に狭い推論への暗黙の依存をブロックします。RBS消去（[`docs/type-specification/rbs-erasure.md`](../../type-specification/rbs-erasure/)）は`Dynamic[T]`を`untyped`としてエクスポートします;静的ファセット`T`は作成済みシグネチャに漏れません。

### ADR-9（クロスプラグインAPI）との関係

プラグイン作者は現在、自分が所有するレシーバーに対してgem-source推論を拒否できません。ADR-10 §「オープンクエスチョン」はこれをおそらくのフォローアップとして特定しています——`Plugin::Base#owns_receiver?`または`manifest`フィールド——しかし少なくとも1つのプラグインがそれを必要とするまで設計を延期します。ディスパッチャーティアの順序付けはとりあえず不在を良性にします: プラグインはdependency-sourceティアの前に参照されるため、レシーバークラスを所有するプラグインは競合時に勝ちます。

## 安定性

「パブリックAPIドリフトサーフェス」で名付けられたサーフェスはv0.1.3の`master`上で未リリースとして安定しており、ドリフトスペックによってロックされています。ADR-10の5スライス実装エンベロープは完了しています;さらなる作業は以下の「オープンクエスチョン」で追跡されています。

## オープンクエスチョン

[ADR-10](../../adr/10-dependency-source-inference/) §「オープンクエスチョン」で追跡 — 具体的なニーズが表面化するにつれ再検討:

- ✅ **レシーバーごとのプラグイン拒否権** — 着地（スライス5a）。プラグインはレシーバークラス（とそのサブクラス、`Environment#class_ordering`経由）の唯一の所有権を主張するために`manifest(owns_receivers: ["ActiveRecord::Base"])`を宣言します。dependency-source-inferenceティアはカタログを参照する前にレジストリを参照します: 登録されたプラグインが所有するレシーバーは辞退するため、プラグイン貢献は権威を維持します。
- ✅ **`mode: full`独自ディスパッチ** — 着地（スライス5cの前提条件）。`Index`は`class_to_gem` → `gem_modes`をチェーンすることで`mode_for(class_name)` / `full_mode?(class_name)`を公開し、クラスごとのモード認識を提供します。RBSディスパッチがコールを解決した後、ディスパッチャーは`(class_name, method_name)`についてインデックスを参照し、レシーバークラスが`mode: :full`のgemに属しANDそのgemのソースカタログが同じメソッドを含むときに`Environment#boundary_cross_reporter`上に`dynamic.dependency-source.boundary-cross`イベントを記録します。RBSが引き続きディスパッチ結果で勝ちます — 診断は純粋に助言的です。
- **キャッシュサイズキャップ（`dependencies.cache_size`）** — ADR-10 WD5ごとのキャッシュスライスは（gem、バージョン、モード）ごと;グローバルサイズキャップはドッグフーディング中にキャッシュバックエンドが成長問題を示すまで延期されます。
- **設定可能なディスパッチャーティア順序付け** — 狭いケースでプラグイン出力をgemソースに譲らせたいユーザー向け。デフォルト: いいえ、ただし最初の具体的なユーザーリクエストの後に再検討。
- ✅ **より豊富な（β）予算セマンティクス** — 着地（スライス5b）。`dependencies.budget_overrun_strategy: dependency_silence`は（β）セマンティクスにオプトインします: ウォーカーは引き続き`budget_per_gem`でキャップしますが、ディスパッチャーはカタログミス時に`Index#class_to_gem`（クラスごとの逆ルックアップテーブル）を追加参照します;レシーバークラスが予算超過gemに属する場合、コールはユーザークラスフォールバックに落ちる代わりに`Dynamic[top]`に解決されます。デフォルトは後方互換性のために`:walker_cap`（α）のまま。
- ✅ **`dynamic.dependency-source.boundary-cross`診断** — 着地。`mode: :full`オプトインgemで定義されたメソッドへのRBSとgem-sourceの重複を表面化します。ディスパッチャーは、RBSが非`Dynamic[top]`キャリア（carrier）に解決AND gem-sourceカタログが同じ`(class_name, method_name)`を持つAND所有gemが`mode: :full`であるたびに、`Environment#boundary_cross_reporter`を介して交差を記録します。RBSがディスパッチで引き続き勝ちます; `:info`診断は純粋に助言的で、`(class_name, method_name, gem_name)`ごとに重複除去されるため、多くのファイルから呼ばれるメソッドは1つの診断を生成します。深刻度プロファイルはプロジェクトの好みに応じてルールを再スタンプします。
- **`dynamic.dependency-source.config-conflict`診断** — `.rigor.yml`パース / マージの不一致（`includes:`を越えた同じgemに対する2つの互換性のないエントリー）を表面化します。設定ローダーの`includes:`監査作業と並行して着地します。
