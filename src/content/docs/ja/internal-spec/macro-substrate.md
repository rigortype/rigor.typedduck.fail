---
title: "マクロ／DSL展開基板"
description: "rigortype/rigor docs/internal-spec/macro-substrate.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/macro-substrate.md"
sourcePath: "docs/internal-spec/macro-substrate.md"
sourceSha: "0e3a026c65cbe8b953978bb744145b0e7f4eee013da63d5e9ef5b3eaaae18134"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

**マクロ基板（macro substrate）**は、静的ソースだけでは見えないメタプログラミングライブラリが公開する呼び出し形状（`define_method`、`class_eval`、`const_missing`、enum DSL）をRigorに教えるプラグインマニフェストの値オブジェクト群です（[ADR-16](../../adr/16-macro-expansion/)、[ADR-18](../../adr/18-substrate-per-call-site-return-type/)、[ADR-36](../../adr/36-mangrove-enum-nested-class-emission/)）。

本ドキュメントは**プラグイン作者向けの値オブジェクト形状**（フィールド、型、検証、および同一性／不変性契約）を規定します。エンジン側の消費（ディスパッチャーの合成メソッドティアと`Environment#synthetic_method_index`）は[`inference-engine.md`](../inference-engine/)で規範的に定義されています。

4つの呼び出し形状クラスは`Rigor::Plugin::Macro`（`lib/rigor/plugin/macro/`）配下にあり、[`Manifest`](../plugin/#rigorpluginmanifest)スロット（`block_as_methods:`、`heredoc_templates:`、`trait_registries:`、`nested_class_templates:`）を通じて宣言されます。需要ゲート型のティアD（**テンプレート単位**、`#392`）は`Rigor::Plugin::TemplateUnit`（`lib/rigor/plugin/template_unit.rb`）を使用し、[テンプレート単位](#テンプレート単位--templateunit-template_globs--template_units_for_file-392)で規定されます。

## 共通の値オブジェクト契約

すべてのマクロ値オブジェクトは以下を満たさなければなりません（MUST）:

- **構築時にフリーズ:**すべてのフィールドは`#initialize`内でdup-freezeされ、インスタンス自体もフリーズされ、`Ractor.shareable?`が`true`でなければなりません（MUST）（ADR-15 Phase 1）。
- **構築時に検証:**不正なフィールドはスキャン時に黙って失敗するのではなく、マニフェスト構築時に`ArgumentError`を送出しなければなりません（MUST）。`Manifest`スロットはエントリークラスを再検証します。
- **値による同一性:** `#==` / `#eql?` / `#hash`はフィールド値で比較します（通常は正準的な`#to_h`経由）。
- **`#to_h`のキャッシュ安定性:**すべてのクラスはキャッシュキー用に`Manifest#to_h`へ畳み込まれる文字列キーの`#to_h`を公開します。

### `receiver_constraint`のマッチング

すべてのティアは`receiver_constraint`（完全修飾クラス/モジュール名）を運びます:

- **インスタンス／一般レシーバー:**呼び出しの字句的レシーバークラスが`Environment#class_ordering`経由で`receiver_constraint`と等しいかそれを継承するときに一致します。
- **`Singleton[X]`レシーバー（クラスレベルDSL呼び出し）:**シングルトン祖先探索順で`extend`エッジも参照し（`scope.discovered_extends`の最近接優先、次いで発見されたスーパークラスチェーン、`Environment#singleton_extended_modules`が表面化するRBS宣言の`extend`を含む）、解決されたモジュールが`receiver_constraint`と等しくかつ`method_name`を定義しているときに発火します。

#### シングルトンdefのシャドウイング

クラス自身のシングルトン`def`はすべての`extend`エッジに先行しますが、実行された後に限られます（`sig { ... }; def self.sig`は依然として`T::Sig`を束縛します）:

- `Scope#singleton_def_shadows_call?`は`discovered_deferred_ranges`（ファイルごとのdef / block / lambda本体範囲）を参照します。
- 遅延範囲内の呼び出しは、同じオーナーの同名`def`が既知（すでに発見済みか、サイトテーブルが見逃した行により記録済み）である場合にのみシャドウされます。
- 先行評価されるクラス本体の呼び出しは、開始バイトオフセットがそれに先行する同名・同オーナーの`def`によってのみシャドウされます（最先の一致`def`が決定し、行は修飾オーナーを運びます）。
- 遅延範囲内にネストされた`def`は呼び出し時にインストールされ順序付けから除外されます;`module_function`行は呼び出し箇所でのモード切り替えと`module_function :x`の遡及的インストールをモデル化します。
- ファイル横断の`def`および未見のファイルはともにシャドウされたものとしてカウントされます（保守的、捏造された診断の回避）。

#### 先行評価される本体、`cref`、および`self`の分割

先行評価される本体（`Const = Class.new { ... }`、`class_eval`ファミリー、`instance_eval`ファミリー）は遅延範囲ではありません;そのコンテキスト規則がすべての発見ウォークを支配します:

- **`class_eval` / `module_eval`:** 2コンテキスト分割 ── `Module.nesting`（`cref`）は字句的なまま（`class`/`module`/定数書き込みは字句的名前空間に登録）、一方`def`、可視性、およびextendは命名可能なレシーバーに束縛されます。eval本体内部では`self`はレシーバーであるため、ネストされた`self.class_eval`、素の`class_eval`、または`self::X.class_eval`は囲むレシーバーに対して解決されます;定数レシーバー（`Y.class_eval`）は`Module.nesting`を通じて解決されます（ファイル内で宣言された最初の`<rung>::X`が最内優先で勝ち、どのラングも宣言しないシャドウは書かれたとおりに登録されます）。
- **`class <<`本体:** `self`はシングルトンです。`self::X`読み取りおよび`self::X`/素の定数書き込みはシングルトンの定数テーブルに着地し辞退されます。`class <<`内部の素の`class D`は`#<singleton>::D`を開くため、すべての発見ウォーク（メソッド、シングルトンdef、可視性、includes/extends、スーパークラス、defネスト、ivar、メンバーレイアウト）はクラスなしの下に登録され、宣言/発見プロデューサー（`discovered_classes`、`class_sources`、`declared_types`、`local_constant_names`）は`C::D` / `C::K`を登録しません（`ScopeIndexer::ConstantTables.known_namespace?`の相互汚染を防止）。明示的基底のパス（`::T`、`C::D`、`Foo::Bar`、`::K =`、`C::K =`）は字句的に解決されコンパクトヘッダー近似の下で再アンカーされます。`class << expr`式自体は囲むコンテキストで評価されます;シングルトン内の`class << self`は`#<Class:#<Class:C>>`（命名不能）を開きます。
- **`class <<`内のeval / メタブロック:** `self`を再束縛しながら`cref`を保持するため、`self::`にアンカーされたevalレシーバーはすべてのコンシューマーウォークで辞退し、`class << <non-self>`配下の素/`self`レシーバーは何も命名しません。
- **`instance_eval` / `instance_exec`:** `self`をレシーバーに再束縛し（`extend M`、`include M`）、一方デフォルトの被定義者はレシーバーのシングルトンになります（`def m`、キーワード`alias`/`undef`は個別の`defs_singleton`フラグ経由でシングルトン側に束縛）。`define_method`、`attr_*`、`alias_method`、および可視性はレシーバーのインスタンスサーフェスに残ります。`define_method`本体および無名`Class.new { ... }`ブロックはオーナーなしで歩きます。すでにシングルトンである本体内部では、素/`self`の`instance_eval`は同じシングルトン`self`を再評価し（`define_method`/`include`/`extend`はシングルトンのインスタンスサーフェスに着地）、一方`def`/`alias`は`#<Class:#<Class:S>>`上に束縛されます（`:unnameable`とマーク、リーフは辞退）。
- **メタnewブロック（`K = Class.new { ... }`）:** `self`を`K`に再束縛します（`def`、alias、mixin、および`self::`アンカーファクトは`K`に帰属;ファクトリーレシーバー/引数は囲むコンテキストで評価）。`Module.nesting`は字句的なままなので、ネストされた`class`/`module`は囲む`cref`を保持します（`class <<`配下では辞退）。

## ティアA ── `BlockAsMethod`（`block_as_methods:`）

クラスレベルDSL呼び出しに渡されたブロックは、`self_type`に従って型付けされた`self`で実行されます（例: Sinatra `get '/path' { ... }`）。スコープインデクサーの未進入ブロックウォーク（[`inference-engine.md`](../inference-engine/)）を介して、文の位置、代入値、および未進入の値の位置（呼び出し引数、キーワード引数、レシーバーチェーン）に適用されます。クラス本体内の`:receiver_instance`ブロックはインスタンスメソッド本体としてADR-58 ivarセンサスにも加わります（`#1768`）。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `receiver_constraint` | 空でない`String` | 呼び出しの字句的レシーバーがそれであるか継承しなければならないFQクラス名。 |
| `method_names` | 空でない`Array<Symbol>` | DSLメソッド名（`Symbol` / 空でない`String`から強制変換）。 |
| `self_type` | `Symbol`または`String` | `:receiver_instance`（デフォルト）は`Nominal[receiver class]`を束縛。`"Foo::Bar"`は`Nominal[Foo::Bar]`を束縛し、さらに`Nominal[Y ≤ receiver_constraint]`レシーバーにもマッチ。`"singleton(Foo::Bar)"`は`Singleton[Foo::Bar]`を束縛し`Singleton`レシーバーのみにマッチ。`:lexical`（`#1667`）は呼び出し元の`self`を保持し（呼び出し元の`self`が未知なら未知のまま、`#1717`）、`Singleton`と`Nominal[Y ≤ receiver_constraint]`の両方にマッチ。`:receiver_singleton`と`:dsl_recorder`は予約済みでまだ未受理。 |
| `refinements` | `Array<String>` | デフォルト`[]`（`#1667`、ADR-121 WD5）。`Proc#refined`経由で適用されるFQモジュール名であり、宣言順にブロックの字句的refinementの後に追加されます（後勝ち、ネストブロックは継承）。呼び出しには最初にマッチしたエントリーのみが適用されます。`to_h`、`==`、および`hash`の一部。 |

トップレベルの暗黙的self呼び出しは`Object`上でマッチします;`receiver_constraint: "Object"`はすべてのレシーバー（明示的スーパークラスのないプロジェクトクラスを含む）にマッチします。

## ティアC ── `HeredocTemplate`（`heredoc_templates:`）

クラスレベル呼び出し`<receiver_constraint>.<method_name>(name_arg, ...)`は、`symbol_arg_position`のリテラルSymbolを補間して呼び出し元クラスに合成メソッドを発行します（例: `attribute :name, T`、`has_one_attached :avatar`）。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `receiver_constraint` | 空でない`String` | FQクラス名（等しいか継承）。 |
| `method_name` | `Symbol` | DSLメソッド（`Symbol` / 空でない`String`から）。 |
| `symbol_arg_position` | `Integer >= 0` | デフォルト`0`。`name`として補間されるリテラルSymbolの引数インデックス。 |
| `emit` | `Array<Emit>` | 合成するインスタンスメソッド（`Hash`から強制変換）。 |
| `class_level_emit` | `Array<Emit>` | 合成するシングルトン（クラスレベル）メソッド。 |

`NAME_PLACEHOLDER`は`Emit#name`内で補間されるリテラル`"#{name}"`トークンです。

### `HeredocTemplate::Emit`

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `name` | 空でない`String` | メソッド名テンプレート（`"#{name}"`を補間）。 |
| `returns` | 空でない`String`または`nil` | `Environment#nominal_for_name`経由で解決される宣言された戻り値型名。`returns`と`returns_from_arg`の両方が`nil`のとき`Dynamic[top]`（ADR-16 WD13）にフォールバック。 |
| `returns_from_arg` | `ReturnsFromArg`または`nil` | 呼び出し箇所ごとの戻り値型（ADR-18）、`Hash`から強制変換。 |

### `HeredocTemplate::ReturnsFromArg`（ADR-18）

プラグイン横断の[`FactStore`](../../adr/9-cross-plugin-api/)チャネルを参照する`HeredocTemplate`配下の`Emit`の兄弟クラス（`returns_from_arg: { position: 1, lookup_via: { plugin_id: "dry-types", fact: :dry_type_aliases } }`）。`.coerce(value)`は`Hash`（`lookup_via:` Hashを要求）、`ReturnsFromArg`、または`nil`を受理し、それ以外は例外を送出します。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `position` | `Integer >= 0` | ソース表現が探索キーとなる呼び出し箇所の引数インデックス。 |
| `plugin_id` | 空でない`String` | 生成側プラグイン（`lookup_via:`から）。 |
| `fact` | `Symbol` | そのプラグインの`FactStore`バケット内のファクト名（`lookup_via:`から）。 |

## ティアB ── `TraitRegistry`（`trait_registries:`）

クラスレベル呼び出し`<receiver_constraint>.<method_name>(:trait_a, :trait_b, ...)`は、`modules_by_symbol[sym]`と`always_included`を呼び出し元クラスにincludeします（例: `devise :database_authenticatable, :recoverable`）。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `receiver_constraint` | 空でない`String` | FQクラス名（等しいか継承）。 |
| `method_name` | `Symbol` | DSLメソッド（例: `:devise`）。 |
| `symbol_arg_position` | `:rest`または`Integer >= 0` | `:rest`（デフォルト、スキャナが尊重する唯一の形式）はすべての位置Symbol引数をトレイトとして扱う;`Integer`は予約済み。 |
| `modules_by_symbol` | `Hash<Symbol, String>` | トレイトシンボルからFQモジュール名へのマップ。未認識のシンボルは素通りし`macro.tier_b.unknown-trait` `:info`マーカーを発行。 |
| `always_included` | `Array<String>` | マッチするすべての呼び出し箇所で追加されるFQモジュール名。 |

`#module_for(symbol)`はFQモジュール名または`nil`を返します。ティアBは`Dynamic[T]`をフロアにするのではなく、includeされたモジュールの著者記述のRBS戻り値型を再生します（ADR-5）。

### ティアB事前パス環境

トレイトモジュールを展開する際、`synthetic_method_index:`**なしで**構築された別の環境から`Runner::ScanEnvironment#rbs_loader`および`#class_ordering`を読み取ります:

- **遅延・条件付き:**ロード済みプラグインがトレイトレジストリを登録している場合にのみ、かつ最初にマッチした呼び出し箇所で構築されます（`method_name`テキストを持たないプロジェクトは何もパースしません）。
- **フェイルソフト:**構築失敗やトレイトモジュールRBSの欠落は黙ってスキップされます（`SyntheticMethodScanner.scan(environment: nil)`はレジストリのみのスキャンに対して空のインデックスを返します）。
- **乖離の注意点:** `source_rbs_synthesizer`はそれに対して再実行されます;プールモードではコーディネーターの`#prepare`シグネチャが欠落します; LSPモードでは`source_files:`が欠落します。一方の環境に存在し他方に存在しないモジュールは、発行されないか`origin_module`探索時に`Dynamic[top]`にフォールバックします。

### ティアBが合成するトレイトモジュールメソッド

トレイトモジュールのRBSインスタンス定義からのメソッドは、以下の**すべて**が成り立つ場合にのみ保持されます:

1. その`defined_in`オーナーがモジュール自身または自身の`include`/`prepend`祖先の1つである（`ActiveRecord::Base`自己型メソッドや`Object`/`Kernel`メソッドは除外）。
2. publicである。
3. プロジェクトがそのクラス上でその名前を宣言していない ── `def`、`alias`/`alias_method`、`attr_*`、`define_method`、または`delegate`を書く任意の再オープン、あるいはクラスがinclude/prependする任意のプロジェクトモジュール（自身の`include`/`prepend`を辿り、DSL呼び出しに対する`include`の順序に関わらず名前または`::`サフィックスで一致）。辞退すると下位ディスパッチティアに委譲され、`SourceArity#project_patched?`（`call.wrong-arity`の引き下がり）がクラス自身の`def`で発火するのを防ぎます。

インデックスは`--incremental`向けにダイジェストされます（`synthetic_surface_digest`、[`cache.md`](../cache/)）。

## ネストクラスティア ── `NestedClassTemplate`（`nested_class_templates:`、ADR-36）

enum形状のブロックDSLで宣言されたネストサブクラスを合成します（例: Mangroveの`variants do variant Circle, Float end` → `#inner : Float`を持つ`Shape::Circle < Shape`）。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `receiver_constraint` | 空でない`String` | 囲むクラスが`extend`しなければならないFQモジュール名（例: `"Mangrove::Enum"`）。 |
| `block_method` | `Symbol` | 囲むDSLブロック。デフォルト`:variants`。 |
| `variant_method` | `Symbol` | ブロック内の宣言呼び出し。デフォルト`:variant`。 |
| `symbol_arg_position` | `Integer >= 0` | デフォルト`0`。リテラル定数がネストサブクラスを名指す引数インデックス。 |
| `inner_arg_position` | `Integer >= 0` | デフォルト`1`。型式が`#inner`の戻り値型となる引数インデックス（非定数は`Dynamic[top]`に降格）。 |
| `inner_reader` | `Symbol` | 各バリアントサブクラスに合成されるペイロードリーダー。デフォルト`:inner`。 |

`sealed`-親の`is_a?`バリアント横断網羅性（ADR-36 WD3）は先送りされたceilingです。

## 実装状況

| ティア | クラス | マニフェストスロット | エンジン状況 |
| --- | --- | --- | --- |
| A | `BlockAsMethod` | `block_as_methods:` | 稼働中（`rigor-sinatra`）。 |
| B | `TraitRegistry` | `trait_registries:` | 稼働中（`rigor-devise`）。 |
| C | `HeredocTemplate`（+ `Emit` / `ReturnsFromArg`） | `heredoc_templates:` | 稼働中（`rigor-dry-struct` / `rigor-dry-types`）; ADR-18に従う`returns_from_arg`。 |
| ネストクラス | `NestedClassTemplate` | `nested_class_templates:` | 稼働中、スライスA（`rigor-mangrove`）; sealed-親網羅性は先送り。 |
| D | `TemplateUnit` | `template_globs:` + `#template_units_for_file` | 稼働中（`#392`、`spec/fixtures/template_units`フィクスチャ;`rigor-actionpack`でのERBは`#393`）。 |

[ADR-16 WD13](../../adr/16-macro-expansion/)に従い、基板出力は**floor**（クリーンなパース + 識別子解決）で出荷され、精密な戻り値型はティアごとにレイヤー化されます（`Environment#nominal_for_name`、ADR-13 `TypeNodeResolver`）。

## ドリフトピン状況

[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)は、`BlockAsMethod`、`HeredocTemplate`、`HeredocTemplate::Emit`、`HeredocTemplate::ReturnsFromArg`（`PLUGIN_MACRO_HEREDOC_TEMPLATE_RETURNS_FROM_ARG_INSTANCE`）、`TraitRegistry`、`NestedClassTemplate`（`PLUGIN_MACRO_NESTED_CLASS_TEMPLATE_INSTANCE`）、および`Rigor::Plugin::TemplateUnit`（`PLUGIN_TEMPLATE_UNIT_INSTANCE`）のランタイムインスタンスメソッド集合をピン留めします。いずれもまだ`sig/rigor/*.rbs`シグネチャを持っていません。

## テンプレート単位 ── `TemplateUnit`（`template_globs:` + `#template_units_for_file`、`#392`）

復活した[ADR-16](../../adr/16-macro-expansion/)ティアD: パースに先立って行マップ付きのソース変換を実行する**クレーム＋フック**。

| サーフェス | 形状 | 役割 |
| --- | --- | --- |
| `Manifest#template_globs` | `Array<String>` | プラグインがクレームするプロジェクト相対glob（絶対globと`..`セグメントはマニフェスト構築時に拒否）。 |
| `Base#template_units_for_file(path:, source:)` | `-> Array<TemplateUnit>` | マッチしたファイルごとに解析前に親プロセス上で1回呼び出される変換フック;`[]`はそのファイルを辞退。 |

- **パス契約:**返されるユニットは`unit.path == path`を満たさなければなりません（MUST）（それ以外は拒否）。
- **失敗隔離（[ADR-2](../../adr/2-extension-api/)）:**例外を送出する変換、読み取り不能なテンプレート、および不正パスのユニットはそれぞれテンプレートファイル位置で1つの`:plugin_loader` `runtime-error`診断を発行し、ユニットを寄与せず、実行を継続させます。
- **衝突:**異なるパスをまたいで`logical_name`を共有するユニットは1つの`view:`キーの下に統合されます;重複した`path`クレームは登録順で後のプラグインを脱落させます（最初のクレームが勝ち）。

### `TemplateUnit`

`Rigor::Plugin::TemplateUnit.new(logical_name:, path:, ruby_source:, line_map: {}, self_type: nil, locals: {}, ivar_seeds: {}, transform_id: nil, suppressed_rules: [])`

共通の値オブジェクト契約（フリーズ、構築時`ArgumentError`検証、値同一性、`#to_h`ラウンドトリップ）を満たし、フォークプール向けに**`Marshal`クリーン**です。

| フィールド | 型 | 注記 |
| --- | --- | --- |
| `logical_name` | 空でない`String` | ハンドラ非依存の名前（例: `users/show.html`）;`view:<logical_name>`と綴られる。 |
| `path` | 空でない`String` | プロジェクト相対のテンプレートパス;診断および`Runner#effect_sources`で使用。 |
| `ruby_source` | `String` | ファイルとしてパースされるコンパイル済みRuby（`class ... def`でラップされない）。 |
| `line_map` | `Hash<Integer, Integer>` | `{ ruby_source_line => template_line }`、両側1始まり（非正値は例外）。空マップ = 恒等変換。 |
| `self_type` | `String?` | 本体の`self`および暗黙的self解決のためのFQクラス。 |
| `locals` | `Hash<String, String>` | `{ name => type_name }`レンダー箇所パラメータ。 |
| `ivar_seeds` | `Hash<String, String>` | レンダリングアクションからの`{ "@name" => type_name }`アサイン。 |
| `transform_id` | `String?` | コンパイラ識別子（例: `"erubi-1.13"`）;デフォルトは`<plugin_id>@<version>`。 |
| `suppressed_rules` | `Array<String>` | このユニットの診断に対して除外されるルールIDプレフィックス（`#393`）。 |

`self_type`、`locals`、または`ivar_seeds`内の解決不能な型名は`Dynamic[top]`に束縛されます（未束縛のまま残さず、偽の`call.unresolved-toplevel`ノイズを回避、[ADR-5](../../adr/5-robustness-principle/)）。

### 位置

- `ruby_source`は`StatementEvaluator#build_method_entry_scope`（`self_type`、`locals`、`ivar_seeds`）経由でシードされたファイルごとの`Scope`の下でそのままパースされます。
- `locals:`名は囲む`scopes:`としてPrismに渡されるため、素のローカル参照がメソッド呼び出しではなくローカル読み取りとしてパースされます。
- `Analysis::TemplateUnits#remap`は`line_map`を通じて診断を再指定します（ファイルパスはすでにテンプレートのもの）。`line_map`が空でない場合、列は`1`にリセットされ、マップされていない行は直前の最も近いマップされた行（なければ1行目）にアンカーされます。`line_map`が空の場合、位置はそのまま通過します。

### ルール姿勢（`#393`）

`suppressed_rules:`はドット区切りルールファミリープレフィックス（`"call."`）または完全なルールIDを列挙し、`String#start_with?`でマッチされ、親プロセスを離れる前に`Analysis::TemplateUnits#remap`によって破棄されます（デフォルト`[]`）。`disable:`とは異なり、抑制は`.rb`ファイルではなくユニットにスコープされ、ユニットダイジェストに乗ります（`rigor-actionpack`は`["call.", "flow."]`を宣言）。

### エフェクト、キャッシュ、プール

- **エフェクトユニット:**ファイルごとに1つの`view:<logical_name>`ユニット（`Effects::Scanner#scan_template_unit`）、`Runner#effect_sources`経由で`path`へ遡り、`MethodKey.envelope_owner`経由で`effects.envelopes:`内で選択されます。
- **キャッシュ同一性:**ユニットダイジェストは`ruby_source`バイト列 + `transform_id` + `TemplateUnit::SYNTHESIS_VERSION`。いずれかのプラグインがglobをクレームすると:
  - ADR-45実行結果キーは、クレームされたglob、ユニットダイジェスト、および失敗をハッシュ化した`template-units` `configs:`スロットを追加します（これによりADR-87 boot-slimプローブは古い行を返すのではなくミスします）。
  - 読み取られたテンプレート（成功と失敗）は`:stat`ファイル行として依存記述子に加わります。
  - クレームされたすべての`template_globs:`パターンは`:names` glob行として加わります（`#979`、新規出現テンプレートを検知）。
- **フォークプール:**インデックスは親プロセスで構築され`WorkerSession`に継承されるため、プール出力とシーケンシャル出力が一致します。
- **`--incremental`:**ユニットはADR-46依存クロージャに参加せず、常に再解析されます（`Runner#target_files`はまず`.rb`ファイルを絞り込み次にユニットを追加;`IncrementalSession`は`@analyzed`からユニットパスを除外）。
- **エディタモード:**単一バッファ公開（クロージャなしの`buffer:`）は要求されたバッファのみを解析します（バッファが`--tmp-file` / `--instead-of`経由のテンプレートである場合は`BufferBinding`バイト列を使用）;`--incremental --tmp-file`はすべてのユニットを解析します。
- **インデックスの引き継ぎ（`#1038`、`#1047`）:** `Analysis::ProjectScan`はコンパイル済みインデックスを保持するため、`LanguageServer::ProjectContext`は`TemplateUnits.collect(previous:)`経由でそれを渡し、`Cache::FileDigest.with_run`内で`Cache::FileDigest.stat_fresh?`を使ってglobを再展開し生き残ったテンプレートを再検証します（`ProjectPrePasses#build_template_units`）。辞退/エラーとなったテンプレートはパスごとに再提供されます。ルート、glob、またはglobクレームプラグインの変更はインデックス全体を再構築します;ディスク上のクレーム済みテンプレートの編集、追加、または削除はそのプラグインのクレームを丸ごと再構築します（`rigor-actionpack`のような変換が兄弟テンプレートを読み取る可能性があるため）。`Plugin::Base#template_units_pass_started`はパスごとに1回プラグインに通知します。エディタバッファバイト列は公開時に常に再コンパイルされ共有インデックスには決して入りません; CLI実行は`previous:`を渡しません。
- **パスの綴り:** `Analysis::TemplateUnitPaths`は絶対、`./`、`../`、およびシンボリックリンクパス（最も近い既存祖先までシンボリックリンクを辿る）をプロジェクト相対`Dir.glob(base:)`キーに正規化します;縮約後も絶対のままのパスはプロジェクト外であり辞退されます。
- **位置プローブ（`rigor type-of`、`#1040`）:** `Analysis::TemplateUnitPositions`は逆マップ経由でテンプレート位置をコンパイル済みノードにマップします:
  - *行:*テンプレート行はその`template_line`を持つコンパイル済み行の集合にマップされます。
  - *列:*最深ノードが単一行上の連続部分の内側に完全に位置し、かつ対抗配置のノードが自身の連続部分の内側かつ勝利連続部分のスパンの外側に位置しない限り（勝利連続部分内での繰り返しは免除）、それらの行全体でテンプレート列のバイトに一致する一意な**最長一致の逐語的連続部分**を通じて解決されます。
  - *巻き上げられたテキスト:*テンプレート行のコンパイル済み行の上にある最も近い空でないコンパイル済み行上の文字列リテラルを含みます（ERBの先頭テキスト巻き上げを処理）。
  - 素の`FILE:LINE`は正確な`FILE:LINE:COL`がラウンドトリップする式に絞り込みます;`--trace`はテンプレート行にフォールバックします;`dump_type`は`rigor check`経由で報告します; LSPホバーはまだユニット経由でルーティングされていません。
- **その他のファイルセット:**ユニットは解析対象ファイルであり（`RunStats#target_files`がカウント）、`source_rbs_synthesizer`用の`source_files:`には決して含まれません。
- **コンシューマーパターン（`rigor-actionpack`、`#393`、`#1047`、`#1048`）:**レイアウトがトップレベルRubyとしてパースされるよう変換内で`yield`をビューコンテキスト呼び出しに書き換えます;コントローラー`render`のアトリビューション`callee:`ルールは`view:<logical_name>`へ直接エッジを張ります。
