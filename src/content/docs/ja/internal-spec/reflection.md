---
title: "リフレクションファサード — `Rigor::Reflection`"
description: "rigortype/rigor docs/internal-spec/reflection.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/reflection.md"
sourcePath: "docs/internal-spec/reflection.md"
sourceSha: "b521186c0b1db684b3cc61dab34f0d8cdcdf17a784a0448d52748166d5d8f322"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **パブリック読み取り形状**。Rigorの3つのリフレクションソースに対する読み取り専用の追加的ファサードです。`Rigor::Scope`と`Rigor::Environment::RbsLoader`への直接読み取りも引き続き動作します。

## 結合されるリフレクションソース

| ソース | 提供するもの | 変更可能性 |
| --- | --- | --- |
| `Rigor::Environment::ClassRegistry` | 起動時に登録されたRubyの`Class` / `Module`オブジェクト（`Integer`、`Float`、`Set`、`Pathname`、…）。 | `rigor check`実行中は静的。 |
| `Rigor::Environment::RbsLoader` | RBS側の宣言: インスタンス/シングルトンメソッド、クラス階層、定数。 | `sig/`とバンドルstdlib RBSからオンデマンドでロード。 |
| `Rigor::Scope`で発見されたファクト | `Rigor::Inference::ScopeIndexer`によるソース側の発見: ユーザー定義クラス/モジュール、ソース内定数、発見されたメソッドノード、クラスのivar/cvar宣言。 | スコープごと;不変値オブジェクト。 |

ファサードはキャッシュしません;基底ソースがすでにキャッシュしています（`RbsLoader`は定義をメモ化;`ClassRegistry`は定数;`Scope`は不変）。

## パブリックAPI

### 存在確認と順序付け

- `Rigor::Reflection.class_known?(class_name, scope: Scope.empty)` ── いずれかのソースがクラス/モジュール名を認識する場合に`true`。
- `Rigor::Reflection.rbs_class_known?(class_name, scope: nil, environment: nil)` ── RBSがクラスを定義する場合のみ`true`（ソースで発見された`class Foo; end`は無視）。RBSメソッドテーブルを歩くときに使用します。
- `Rigor::Reflection.class_ordering(lhs, rhs, scope: Scope.empty)` ── `:equal` / `:subclass` / `:superclass` / `:disjoint` / `:unknown`（`Environment#class_ordering`に委譲）。

### 型キャリア

- `Rigor::Reflection.nominal_for_name(class_name, scope: Scope.empty)` ── `Rigor::Type::Nominal`または`nil`。
- `Rigor::Reflection.singleton_for_name(class_name, scope: Scope.empty)` ── `Rigor::Type::Singleton`または`nil`。

### 定数

- `Rigor::Reflection.constant_type_for(constant_name, scope: Scope.empty)` ── ソース内定数（`ScopeIndexer`）とRBS定数を結合します。**衝突時はソース内が優先**。
- `Rigor::Reflection::ConstantBinding.resolve(name, scope: Scope.empty, rooted: false)` → `ConstantBinding(name, kind)`または`nil`（[#3563](https://github.com/rigortype/rigor/issues/3563)） ── 宣言リーダー向けの**エンジン向け**ステートレス定数参照リゾルバ（[`language-server.md`](../language-server/) §「Definition」）。`resolve_constant_type`に問い合わせた後、Rubyの探索順（`Module.nesting`、最も内側の`:constants`チェーンのプロジェクトエントリー、次に素/ルート化名）を歩きます。その名前のルート化`resolve_constant_type`が参照の型と一致する場合にのみ最初の既知の束縛を返します;そうでなければ`:undecided`（`nil`の`name`）となり、`resolve_constant_type`が歩かない段（パス先頭の祖先、未決着チェーンの幅優先順、またはRBSのみミックスイン背後での停止）を通じて解決された場合も同様です。一覧表示するリーダーは`:undecided`で拒否しなければなりません（MUST）。`kind`の優先順: `:class`、`:project_class`、`:value`、`:rbs_constant`、`:written`（`Scope#shadowing_constant_names`）。*固定済み:* `spec/rigor/reflection/constant_binding_spec.rb`、`spec/rigor/reflection/definition_sites/buffer_keys_spec.rb`。

### メソッド

RBSを参照するメソッドは`scope:`**または**`environment:`のどちらかを受け付けます（デフォルトは`Scope.empty`の環境）:

- `Rigor::Reflection.instance_method_definition(class_name, method_name, scope: nil, environment: nil)` ── `RBS::Definition::Method`または`nil`。
- `Rigor::Reflection.singleton_method_definition(class_name, method_name, scope: nil, environment: nil)` ── `RBS::Definition::Method`または`nil`。
- `Rigor::Reflection.instance_definition(class_name, scope: nil, environment: nil)` ── 完全なインスタンス`RBS::Definition`または`nil`。
- `Rigor::Reflection.singleton_definition(class_name, scope: nil, environment: nil)` ── 完全なシングルトン`RBS::Definition`または`nil`。
- `Rigor::Reflection.class_type_param_names(class_name, scope: nil, environment: nil)` ── `Array<Symbol>`（例: `[:Elem]`）、または`[]`。
- `Rigor::Reflection.project_declared_class?(class_name, scope: nil, environment: nil)` ── `class_name`のすべてのRBS宣言がプロジェクト`signature_paths:`配下にあるかプロジェクトソースから合成されている場合（例: `rigor-rbs-inline`、[#1934](https://github.com/rigortype/rigor/issues/1934)）に`true`;インラインで再オープンされたバンドルクラスは`false`のまま。帰属を決定できない場合（ローダー/環境なし、またはバッファ名を欠くキャッシュ済みBLOB）は常に`false`を返します。

### ソース側の発見

- `Rigor::Reflection.discovered_class?(class_name, scope: Scope.empty)` ── 解析対象ソースがクラス/モジュールを宣言するとき`true`（RBSは参照しない）。
- `Rigor::Reflection.discovered_method?(class_name, method_name, kind: :instance, scope: Scope.empty)` ── `ScopeIndexer`が一致する種類の`def`を記録したときに`true`（`METHOD_KIND_BOTH`はどちらの種類でも`true`を返さなければなりません（MUST））。**ミス**は、`Analysis::DependencyRecorder`が有効なときADR-46の負の依存関係`method:<Class>#<name>`（`:singleton`では`method:<Class>.<name>`）を記録しなければなりません（MUST）（`Analysis::IncrementalSession#negative_key_for`）。ファイルをまたぐ場合、`kind: :instance`はアクセサ/エイリアス/`define_method`とシングルトン定義をカバーし、素のインスタンス`def`は差し控えます（ADR-17、`ScopeIndexer#finalize_def_index` ── 素のインスタンス`def`が必要なときは`Scope#user_def_for`を使用）。ただし、`project_declared_class?`が`true`のとき、プロジェクト定義の`def`または`alias_method`に対して`call.undefined-method`を発火してはなりません（MUST NOT）（代わりに`pre_eval:`アドバイスを運びます）。トップレベル擬似クラスは`toplevel:<name>`でキー付けされます（現在はプローブされません）。
- `Rigor::Reflection.project_method_defined(class_name, method_name, kind:, source:, scope:)` → `Rigor::Trinary`（ADR-128 WD1） ── `class_name`またはプロジェクト宣言された祖先が`method_name`を定義しているかをチェックします。`kind:`は`:instance`または`:singleton`、`source:`は`:def`、`:discovered`、または`:either`（3値OR;不正値は`ArgumentError`）。`nil`の`class_name` → `no`。
  - 見つかれば`yes`、見つからず`ResolutionChain`が打ち切られなければ`no`、バジェットで打ち切られれば`maybe`（ADR-41 WD4）を返します。
  - `:discovered`（および`:either`）は、定義元が見つからずチェーンエントリーがオープン名マーク（`ENVELOPE_OPEN_NAMES_MARK`、`ENVELOPE_OPEN_INSTANCE_NAMES_MARK`、`ENVELOPE_OPEN_SINGLETON_NAMES_MARK`、[#2968](https://github.com/rigortype/rigor/issues/2968)）を持つ場合、または`kind: :instance`でチェーンが無名ミックスインを持つ場合（`Scope::DiscoveryIndex.unnamed_mixin_on_chain?`、[#2994](https://github.com/rigortype/rigor/issues/2994)）にも`maybe`を返します。呼び出し元は`:def`に`yes?`、`:discovered`/`:either`に`!no?`をテストしてウォークセマンティクスを保ちます。
  - `DependencyRecorder`が有効な間のミスでは、ADR-46の負の依存関係を記録します: 各プロジェクトエントリーには`method:<Entry>#<name>`（シングルトンチェーン上のクラスオブジェクトには`.`、モジュールには`#`）と`class:<Entry>`;各外部エントリーには`class:<last segment>`（`#2689`）。
- `Rigor::Reflection.rbs_method_defined(class_name, method_name, kind:, scope:)` → `Rigor::Trinary` ── `class_name`の`ResolutionChain`を歩き、各エントリー（および外部エントリーの候補スペリング）上でRBSをチェックします。`kind:`は`:instance`または`:singleton`（それ以外は`ArgumentError`）;`nil`の`class_name` → `no`。`ResolutionChain#search`のADR-46エッジを記録します。
- `Rigor::Reflection.ancestry_reaches(class_name, ancestor_names, kind:, scope:)` → `Rigor::Trinary` ── プロジェクト祖先が`ancestor_names`内のいずれかの修飾名に到達するか（先頭の`::`は無視;外部祖先は候補スペリングで一致）。`Trinary`、`kind:`、および記録は`rbs_method_defined`と同じ。
- `Rigor::Reflection.method_definers(class_name, method_name, kind:, scope:)` → `Rigor::Reflection::MethodDefiners`（[ADR-119](../../adr/119-discovery-fact-certainty/) §「Amendment 2026-12-02」、[#3560](https://github.com/rigortype/rigor/issues/3560)） ── **エンジン向け**（プラグインAPIではない）。
  - `candidate_set`: `Inference::DefinerResolution::Candidates`（`hits`、`unnamed`、`extended`、`externals`、`implicit_tail`、`known`、`tainted`、`declined`、`incomplete`）。
  - `targets`: 重複排除された`Array<Rigor::Reflection::SymbolId>`（`owner`、`name`、`side` `:instance`/`:singleton`; `to_s` → `Owner#name` / `Owner.name`）、順序: hits、unnamed mixins、object-extended modules。
  - `known?`: `candidate_set.known`。`closed?`: `known? && tainted.empty? && !unowned_def?`（`known?`と分離を保つ必要があります: 編集は`closed?`を読み、一覧表示はどちらも単独では読みません）。
  - オプションの`sites:`（`DefinitionSites`）: `unowned_def?`のみを変更します。`sites:`なしでは、いずれかのファイルのrange行に一致するsideなし行（`def`、リテラル`define_method`/`alias_method`）があれば`true`。`sites:`ありでは、`DefinitionSites#ownerless`が`name`に対して何かを持っていれば`true`（concernブロック定義は[#3606](https://github.com/rigortype/rigor/issues/3606)が動的`include`を追跡するまでグローバルに`closed?`を差し控えます）。
- `Rigor::Reflection.implicit_tail_definers(method_name, scope:)` → `Array[Rigor::Reflection::SymbolId]`（[#3562](https://github.com/rigortype/rigor/issues/3562)） ── `method_definers`が省略するプロジェクト定義の`Object#name`、`Kernel#name`、`BasicObject#name`（順に、トップレベル`def`は`Object#name`としてカウント）を返します。一覧表示リーダーは`method_definers`が`:absent`として辞退するか`implicit_tail`を設定したときにこれを参照しなければなりません（MUST）。
- `Rigor::Reflection::DefinitionSites`（`require "rigor/reflection/definition_sites"`、[ADR-119](../../adr/119-discovery-fact-certainty/) A6–A8、[#3562](https://github.com/rigortype/rigor/issues/3562)） ── `DefinitionSites.for_fold(fold, source:)`経由で構築される**エンジン向け**バイト範囲ロケーター:
  - **入力:**フォールドのファイルごとのバンドル、コンパクトヘッダーリネーム、`source.call(path)`バイト列、および`Fold#discovery`上の`Scope::DiscoveryIndex#uncertain_def_slot?`のみを読み取ります（プロジェクト全体のテーブル、`discovered_def_sources`、フォールドされたdefノードテーブル、または`DefNodeResolver`は決して読み取りません）。
  - **バイト列と厳密読み取り:** `source.call(path)`の`Digest::SHA256`がバンドルのダイジェストと一致するときのみファイルを最大1回パースします（`Cache::FileDigest.hexdigest`は決して使いません;不一致/読み取り不能 = *moved*）。`def`ハンドル行`[node_id, name, fingerprint, nesting]`は、`node_id`が`def`名、`ParseContext.def_fingerprint`、および`DefNestingsCollector`ネストと一致しない限りドロップされます。
  - **`Site(path, digest, range, selection, mechanism)`:** `mechanism`は`:def`、`:block_def`、`:unattributed_def`、`:header`、`:superclass_header`、または`:constant_write`。
  - **`method_sites(owner, name, side)`** → `KeySites(sites, status)`: `status`は`:moved`、`:unrecoverable`、`:member_reader`（欠落/エイリアスされたハンドル、`uncertain_def_slot?`、非`def`行、隣接する`attr_*`/`Struct`/`Data`メンバー、またはカバーされないハンドル`def`）、`:whole`、または`:absent`。`sites`は`:moved`/`:unrecoverable`/`:absent`では空で、それ以外は`(path, offset)`順。
  - **`ownerless(name)`** → `Ownerless(block_definitions, unattributed, placements, member_rows, unread)`: `ActiveSupport::Concern`の`included`/`prepended`/`class_methods` `def`（`block_definitions`）を、他のsideなし`def`（`unattributed`、`Placement(site, owner, side)`ヒント付き）、非`def`行（`member_rows`）、および移動済みファイル（`unread`）から分離します。`placed?`は`unattributed.empty? && unread.empty? && !member_rows`。
  - **`block_definers(class_name, name, scope:)`:**そのownerが`class_name`のインスタンス/シングルトン`ResolutionChain`上に現れる`block_definitions`キー（打ち切り時は全キー）。一覧表示の補助のみ;`closed?`は読み取りません。
  - **`header_sites(name)`** → `KeySites`: `class`/`module`ヘッダーおよびクラスを作成する定数書き込み（`Class.new`、`Struct.new`、`Data.define`、`Module.new`）。
  - **`concern_shaped?(name)`**（A7）: すべての宣言ファイルの本体が副作用のない定数書き込み、ネストされた`class`/`module`、`extend ActiveSupport::Concern`、およびレシーバーなし/引数なしの`included`/`prepended`/`class_methods`ブロックのみを保持する場合に限り`true`（少なくとも1つの`extend`、`rescue`/`ensure`なし、移動済みファイルなし）。
  - **`extend self`:** `extend self`モジュールのシングルトン側読み取りはインスタンスキー（`Scope#singleton_extends_of`）にフォールバックし、両方が`:absent`のときのみ拒否します。コンパクトヘッダー（`module Wrap`内の`class Outer::Leaf`、[#722](https://github.com/rigortype/rigor/issues/722)）はフォールドキーの下で問い合わせられ、ファイルごとの行名に一致します。
  - **位置読み取り**（[#3563](https://github.com/rigortype/rigor/issues/3563)）: `reads?(path)`、`def_key(path, start, finish)` → `DefKey(owner, name, sides)`または`nil`、`method_owners(name, side)`、`classes_named(segment)`、`dynamic_constant?(path, segment)`、`dynamic_constant_of?(owner, segment)`（ダイジェスト検証済みバイト列が`const_set`/`autoload`を綴るファイルのみパース）、`object_singleton_defs(name)` → `[sites, unread paths]`、`declared_name(path, start, finish)`、`lexical_place(path, offset)` → `LexicalPlace(nesting, side)`（`#over(scope)`）。*固定済み:* `spec/rigor/reflection/definition_sites_spec.rb`、`buffer_keys_spec.rb`、`definition_witness_spec.rb`、`project_context_spec.rb`。
- `Rigor::Reflection::DefinitionAnswer`（`require "rigor/reflection/definition_answer"`、[#3563](https://github.com/rigortype/rigor/issues/3563)） ── `Answer(sites, reason, tainted, closed)`を返す[`language-server.md`](../language-server/) §「Definition」向けの**エンジン向け**応答テーブル:
  - `for_method(class_name, name, sides, scope:, sites:, refined: nil)`: `sides`を統合し、優先順位（`incomplete` → `refined` → 暗黙の末尾 → 外部 → `unsettled_no_definer`/`no_definer` → サイト、concernブロックdef、`object_singleton_defs`、unattributed def、および`extend self`フォールバックを含む）を強制します。
  - `self_sides(owner, sides, scope:)`、`for_constant(name, scope:, sites:, rooted: false, buffer: nil)`（`DefinitionAnswer::Constants`構文レーンチェック付き）、`for_declaration(name, sites:)`、`for_key(key, scope:, sites:)`。*固定済み:* `definition_answer_spec.rb`、`definition_answer/constants_spec.rb`、`definition_position_witness_spec.rb`。
- `Rigor::Reflection.class_declarations_in(root) { |declared_call| … }` → `Array[Rigor::Reflection::ClassDeclaration]`（`#2708`） ── `Prism::Node`上のパブリックなファイルごとの宣言ウォーク:
  - 名前付き`class`ヘッダーに対してソース順に`ClassDeclaration(name, nesting, node)`をyieldします（`module`、`class << self`、`Class.new`、`class << self`配下のヘッダーは除外;`class foo::Bar`のような動的ベースヘッダーは未指定）。
  - ブロック付きの場合、文、`class`/`module`/`class << self`本体、およびブロック内の呼び出しに対して外側から順に`DeclaredCall(node, owner)`をyieldします（ヘッダー式、`K = Class.new { … }`ファクトリー/末尾呼び出し、および`P::K = …`定数パス親は除外;`spec/rigor/reflection_class_declarations_in_spec.rb`で固定）。`DeclarationWalk::Context`や`Collector`は公開しません。

## 安定性

メソッドシグネチャは安定したパブリック読み取り形状です（名前変更/削除にはマイナー/メジャーバンプが必要）。基底のキャッシング/ディスパッチ戦略は予告なく変更される場合があります（`constant_type_for`の優先順位は安定を保ちます）。

## 将来の進化

> **ステータス ── 以下の3つの軸はいずれも出荷されていません（[ADR-92](../../adr/92-normative-status-fidelity/) WD2）**。契約ではなく意図としてのみ記録されています:

- **来歴:**読み取り上の`(value, source_family)`ペア。
- **統合された`MethodDefinition`キャリア:**ソース`def`、RBSシグネチャ、およびプラグイン動的メンバーの結合。
- **キャッシュスライスディスクリプタ:**読み取りごとの宣言的キャッシュキー（[ADR-2](../../adr/2-extension-api/)）。
