---
title: "rigor-activerecord"
description: "rigortype/rigor docs/manual/plugins/rigor-activerecord.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-activerecord.md"
sourcePath: "docs/manual/plugins/rigor-activerecord.md"
sourceSha: "714d19f64b4232696013ff5f1c46073de20e1e5395b40e728ba388cc7792b1a3"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

`active_record`をロードせずに、`db/schema.rb`と発見されたモデルクラスに対してActiveRecordのファインダー呼び出しとリレーション呼び出しを型付けします。

`rigortype`にバンドルされて出荷されます。`plugins:`の下で有効化します:

```yaml
plugins:
  - rigor-activerecord
```

## 何をチェックするか

```text
demo.rb:18:1: info: `User.find` returns User (table: `users`) [plugin.activerecord.model-call]
demo.rb:21:1: info: `User.where` (:admin) on table `users` [plugin.activerecord.model-call]

errors_demo.rb:12:1: error: `User.where(emial: ...)` references unknown column `emial` on table `users` (did you mean `:email`?) [plugin.activerecord.unknown-column]
errors_demo.rb:24:1: error: `User.find` expects at least 1 argument, got 0 [plugin.activerecord.wrong-arity]
```

| 診断 | 重大度 | ルール |
| --- | --- | --- |
| 認識された`Model.find` / `Model.find_by` / `Model.where`呼び出し | `:info` | `plugin.activerecord.model-call` |
| `Model.find_by(unknown: ...)` / `Model.where(unknown: ...)` | `:error` | `plugin.activerecord.unknown-column` |
| 引数0個かつブロックなしの`Model.find`（モデルが`self.find`を定義する場合を除く） | `:error` | `plugin.activerecord.wrong-arity` |
| スキーマソース（`db/schema.rb`または`db/structure.sql`）なし — 縮退モード | `:info` | `plugin.activerecord.load-error` |
| 読み取り不能またはパース不能なスキーマソース | `:warning` | `plugin.activerecord.load-error` |

「もしかして」候補はテーブルのカラムに対して`DidYouMean`を用います。`self.find`を定義するモデルは自身のアリティ（arity）を所有します（複数id／ブロック形式での`wrong-arity`とノートを抑制;エディタ内では同一ファイルの`self.find`はまだ認識されません）。

## 設定

```yaml
plugins:
  - gem: rigor-activerecord
    config:
      schema_file: "db/schema.rb"                                  # default
      structure_sql_file: "db/structure.sql"                       # default fallback
      model_search_paths: ["app/models"]                           # default
      model_base_classes: ["ApplicationRecord", "ActiveRecord::Base"]  # default
```

## 何を推論するか

- **ファインダー:** `User.find(1)` → `User`（`params[:id]`がモデル型を維持できるよう、`User.find([1, 2])`でも単一引数は`User`のまま）;`User.find(1, 2)` → `Array[User]`; `User.find_by(...)` → `User | nil`; `User.find_by!(...)` → `User`; `find { |u| ... }` → `User | nil`（ブロックパラメータはリレーション上では型付けされ、クラス上では型なし）。同じルールがリレーション／関連にも適用されます。
- **カラムと関連:** `user.name` → カラム型（`user.email.downcase`が静かなままになるよう`nil`なしで型付けしつつ、nullableなカラムでも`.present?` / `.nil?`チェックは畳み込まない）;`user.admin?` → `bool`; `post.user` → ターゲットモデル。
- **リレーションとスコープ:** `where`、`all`、`order`、`has_many` / `has_and_belongs_to_many`、および宣言された`scope`は`ActiveRecord::Relation[Model]`を返し、チェーンと`each`を通じて要素型を保持します。
- **Concern:** concernの`included do ... end`ブロック内の`scope`および`belongs_to` / `has_one` / `has_many` / `has_and_belongs_to_many`は`include`エッジに沿って（`ApplicationRecord`経由を含め）伝播します。`class_methods`、`def self.included`、またはベースクラス内に直接書かれたスコープは折りたたまれません。モデルが関連を再宣言した場合は自身のものを保持します。
- **`table_name`:** `User.table_name`は（クラスまたはSTI祖先上に計算による上書きなしに）リテラル`self.table_name = "people"`として宣言されている場合にのみ厳密な文字列となり、それ以外は`String`のままです。`User.quoted_table_name`は常に`String`です。名前空間付きモデル（`Blog::Post`）は名前空間を落とし（`posts`）、囲む名前空間からのリテラルな`table_name_prefix` / `table_name_suffix`（`def self.table_name_prefix`、`mattr_accessor`、`mattr_writer`は除く）を適用します; prefix/suffixが計算されるか競合する場合、カラム／関連チェックは推測せず役目を降ります。

`rbs collection install`も（型パラメータなしの）`ActiveRecord::Relation`を宣言している場合、プラグインの`ActiveRecord::Relation[Elem]`は身を引き（`rbs.coverage.plugin-signature-stood-down`）、リレーション呼び出しサイトの型は保持しつつリレーションメソッドをコレクションへ委譲します。

### マクロが定義する名前

プラグインは`delegate`（モデルまたはconcern内の`prefix:`付き）、Paperclipの`has_attached_file`、Active Storageの`has_one_attached` / `has_many_attached`、および`enum`述語（`prefix:` / `suffix:`付き、`instance_methods: false`を尊重）について、メソッド*名*（戻り値型なし）を記録します。[`rigor-active-model-serializers`](../rigor-active-model-serializers/)のようなコンシューマーがこのサーフェスを使用します;非リテラルのマクロ引数はスキップされます。

## フレームワーク定数の解決

バンドルされたシグネチャは`ActiveRecordError`とrescueされるサブクラス（`RecordNotFound`、`RecordInvalid`、`RecordNotSaved`、`StatementInvalid`、`RecordNotUnique`、`StaleObjectError`、…）、`ActiveModel`、および`Arel`をオープンなサーフェスで宣言します。`ActiveRecord::Base`はモデルをオープンに保つため未宣言のままです。

## `rigor unused`のルート

```ruby
class Recipe < ApplicationRecord
  belongs_to :user                              # ActiveRecord loads User
  has_many :comments, as: :commentable          # ... and Comment
  has_many :tags, through: :taggings            # no root of its own unless class_name:/source_type:
  belongs_to :owner, polymorphic: true          # no single target: no root
end
```

プラグインは[`rigor unused`](../../02-cli-reference/#rigor-unused)のために`:reachability_roots`として関連ターゲットを公開します（リテラルな`class_name:`、またはネストした／囲む名前空間／トップレベルの単数形化・キャメルケース化された名前を解決;リテラルな`with_options`ブロックをマージし、これは`optional:`のnilabilityと`polymorphic:` / `class_name:`のリーダー型も制御します）。非リテラルオプション、`class_name:` / `source_type:`なしの`through:`、`anonymous_class:`、およびカスタムインフレクションはスキップされます。ルートはフラットであり、縮退モードでも動作します。

## 制限事項

- **直接のスーパークラスのみマッチ:** `class Admin < User`では`User`を`model_base_classes`に追加する必要があります。
- **ネストしたモデル:**別の*非抽象*モデル内にネストされたモデルは役目を降ります（`Post::Comment`は結合されたテーブル名を持ちます）;抽象親クラス（`self.abstract_class = true` / `primary_abstract_class`）内のモデルは通常どおり解決します。
- **外部の`table_name_prefix`/`suffix`とエンジン:** `model_search_paths`外の宣言（例: `isolate_namespace`）があると、影響を受けるモデルは安全に役目を降ります。
- **PostgreSQL `db/structure.sql`:**フォールバックとしてパースされます（PostgreSQL DDLのみ; enum / `tsvector` / `ltree`などの未マップ型は`Object`になり、`public`以外のパーティションはスキップされます）。
- **縮退モード（スキーマなし）:**テーブル名、ファインダー、スコープ、関連は引き続き動作します;カラムの読み取り／検証は`.rigor.yml`上の1つの`:info`診断を出して役目を降ります（古い位置から移行する場合は再ベースライン化してください;スキーマ追加後は`--no-cache`を渡してください）。
- **共有されたリレーションシグネチャ:** `user.posts`と`Post.where(...)`は`ActiveRecord::Relation[Post]`を共有するため、`CollectionProxy`専用の引数もすべてのリレーションで受け入れられます。
- **カラムの読み取りのみ:**セッター（`name=`）とダーティトラッキング（`name_changed?`）は型付けされません。
- **カスタムインフレクション:** `config/initializers/inflections.rb`は読み取られません;`self.table_name`を使ってください。

## プラグインの内部

`rigor lens`向けに`Plugin::Base#declared_members`（ADR-113 WD4）を実装しています（カラムリーダーには`Dynamic[top]`、その他には具象型）。[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-activerecord/README.md)、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)、および[`rigor-plugin-author`](../../08-skills/)を参照してください。
