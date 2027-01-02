---
title: "リフレクションファサード — `Rigor::Reflection`"
description: "rigortype/rigor docs/internal-spec/reflection.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/reflection.md"
sourcePath: "docs/internal-spec/reflection.md"
sourceSha: "a36f3405d20093df20616225e29e3c86ddcc6dc9b50696287515edf25b46871a"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:32:58+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **パブリック読み取り形状**。`Environment::ClassRegistry`、`Environment::RbsLoader`、および`Scope`で発見されたファクトを統合する読み取り専用ファサードです（[`public-api.md`](../public-api/)）。キャッシュは行わず、基底ソースがキャッシュするか不変です。

## パブリックAPI（ドリフト固定済み）

RBSを参照するクエリは`scope:`**または**`environment:`の**どちらか**を受け付けます（デフォルトは`Scope.empty`の環境）。

### 存在確認、順序付け、および型キャリア

- `class_known?(class_name, scope: Scope.empty)` ── いずれかのソースがクラス/モジュールを認識する場合に`true`。
- `rbs_class_known?(class_name, scope: nil, environment: nil)` ── RBSがクラスを定義する場合のみ`true`。
- `class_ordering(lhs, rhs, scope: Scope.empty)` ── `:equal` | `:subclass` | `:superclass` | `:disjoint` | `:unknown`。
- `nominal_for_name(class_name, scope: Scope.empty)` / `singleton_for_name(class_name, scope: Scope.empty)` ── `Rigor::Type::Nominal` / `Singleton`または`nil`。
- `constant_type_for(constant_name, scope: Scope.empty)` ── ソース内定数とRBS定数を結合します; **衝突時はソース内が優先**。

### メソッドとクラスメタデータ

- `instance_method_definition(class_name, method_name, scope: nil, environment: nil)` / `singleton_method_definition(...)` ── `RBS::Definition::Method`または`nil`。
- `instance_definition(class_name, scope: nil, environment: nil)` / `singleton_definition(...)` ── `RBS::Definition`または`nil`。
- `class_type_param_names(class_name, scope: nil, environment: nil)` ── `Array<Symbol>`または`[]`。
- `project_declared_class?(class_name, scope: nil, environment: nil)` ── `class_name`のすべてのRBS宣言がプロジェクト`signature_paths:`またはプロジェクト合成インラインRBSに存在する場合に`true`（帰属が利用不能な場合は`false`）。

### ソース側の発見

- `discovered_class?(class_name, scope: Scope.empty)` ── 解析対象ソースがクラス/モジュールを宣言するとき`true`（RBSは無視）。
- `discovered_method?(class_name, method_name, kind: :instance, scope: Scope.empty)` ── `ScopeIndexer`が一致する定義を記録したときに`true`（`METHOD_KIND_BOTH`は両方に一致）。ミスは記録が有効なときADR-46 `method:`の負の依存関係を記録します。
- `project_method_defined(class_name, method_name, kind:, source:, scope:) -> Rigor::Trinary`（[ADR-128](../../adr/128-plugin-hook-surface-interfaces/)） ── `class_name`またはプロジェクト宣言された祖先が`method_name`を定義しているかをチェックします（`kind:` `:instance`/`:singleton`; `source:` `:def`/`:discovered`/`:either`;不正値では`ArgumentError`を送出）。チェーンバジェット打ち切り、オープン名マーク（`:discovered`/`:either`）、または無名インスタンスミックスインでは`maybe`を返します。ミスはADR-46 `method:`および`class:`エッジを記録します。
- `rbs_method_defined(class_name, method_name, kind:, scope:) -> Rigor::Trinary` ── `ResolutionChain`を歩いて各エントリー上でRBSをチェックし、チェーンエッジを記録します。
- `ancestry_reaches(class_name, ancestor_names, kind:, scope:) -> Rigor::Trinary` ── プロジェクト祖先が`ancestor_names`内のいずれかの修飾名に到達するかをチェックします。
- `class_declarations_in(root) { |declared_call| … } -> Array<ClassDeclaration>` ── 名前付き`class`ヘッダー（`module`、`class << self`、`Class.new`を除外）に対してソース順で`ClassDeclaration(name, nesting, node)`を出力し、ブロック付きでは外側から順に`DeclaredCall(node, owner)`エントリーをyieldします。

## エンジン向けサーフェス（プラグインAPIではない）

- `Rigor::Reflection::ConstantBinding.resolve(name, scope: Scope.empty, rooted: false)` ── `ConstantBinding(name, kind)`（`:class`、`:project_class`、`:value`、`:rbs_constant`、`:written`）、`:undecided`、または`nil`を返すステートレス定数参照リゾルバ。一覧表示コンシューマーは`:undecided`で拒否しなければなりません（MUST）。
- `Rigor::Reflection.method_definers(class_name, method_name, kind:, scope:, sites: nil) -> MethodDefiners`（[ADR-119](../../adr/119-discovery-fact-certainty/)） ── `candidate_set`、重複排除済み`targets`（`SymbolId`）、`known?`、および`closed?`（`known? && tainted.empty? && !unowned_def?`）を返します。一覧表示機能は`closed?`を無視し、編集機能はそれを要求します。
- `Rigor::Reflection.implicit_tail_definers(method_name, scope:) -> Array<SymbolId>` ── `method_definers`が省略するプロジェクト定義の`Object`/`Kernel`/`BasicObject`定義。
- `Rigor::Reflection::DefinitionSites.for_fold(fold, source:)` ── フォールドバンドル、コンパクトヘッダーリネーム、およびSHA-256で検証された`source.call(path)`バイト列のみを読み取るバイト範囲ロケーター（不一致/読み取り不能 = `:moved`;プロジェクト全体のテーブルを読み取ったり位置を永続化したりすることはありません）。`method_sites`、`ownerless`、`block_definers`、`header_sites`、`concern_shaped?`、`reads?`、`def_key`、`method_owners`、`classes_named`、`dynamic_constant?`、`dynamic_constant_of?`、`object_singleton_defs`、`declared_name`、`lexical_place`を公開します。
- `Rigor::Reflection::DefinitionAnswer` ── [`language-server.md`](../language-server/) §「定義」および[`navigation.md`](../navigation/)を裏付ける回答ビルダー（`for_method`、`self_sides`、`for_constant`、`for_declaration`、`for_key`）。

## 安定性

パブリッククエリのシグネチャはマイナー/メジャー境界内で安定しています（削除/リネームにはバンプが必要）。内部キャッシングとルックアップ戦略は進化してもよいです（MAY）。注: `Reflection`プロバナンスペア、統合`MethodDefinition`キャリア、および読み取りごとのキャッシュディスクリプタは未実装のままです（[ADR-92](../../adr/92-normative-status-fidelity/)）。
