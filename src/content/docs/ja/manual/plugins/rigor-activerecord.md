---
title: "rigor-activerecord"
description: "rigortype/rigor docs/manual/plugins/rigor-activerecord.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-activerecord.md"
sourcePath: "docs/manual/plugins/rigor-activerecord.md"
sourceSha: "4c041193429e9ed0eba62c148a19da9c1fabc998f02d4809be66707484eb7c0f"
sourceCommit: "543cb31f361057b3e6021301e40b3d9dc7eb2f63"
sourceDate: "2026-10-10T06:50:22+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

ActiveRecordのファインダー呼び出しとリレーション呼び出しを、プロジェクトの`db/schema.rb`および発見したモデルクラスに対して型付けします。これにより`User.find(1)`は`User`に、`User.where(emial: …)`は未知のカラムとしてフラグが立ち、`user.posts`はチェーンを通じてその要素型を保持します。このプラグインはソースのみを読みます。`active_record`を決してロードしないため、RigorはRailsから切り離されたままです。

このプラグインは`rigortype`にバンドルされて提供され、別途のインストールは不要です。設定ファイルの`plugins:`の下で有効化します:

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
| 認識された`Model.find`／`Model.find_by`／`Model.where`の呼び出し | `:info` | `plugin.activerecord.model-call` |
| `Model.find_by(unknown: ...)`／`Model.where(unknown: ...)` | `:error` | `plugin.activerecord.unknown-column` |
| 引数0個かつブロックなしの`Model.find`（モデルが`self.find`を定義している場合を除く） | `:error` | `plugin.activerecord.wrong-arity` |
| スキーマソース（`db/schema.rb`または`db/structure.sql`）が存在しない——縮退モード | `:info` | `plugin.activerecord.load-error` |
| 存在するが読み取れない、またはパースできないスキーマソース | `:warning` | `plugin.activerecord.load-error` |

「もしかして」候補は、解決されたテーブルのカラム名に対する`DidYouMean`のファジーマッチングを用います。

自身で`self.find`を定義するモデルはそのメソッドのアリティを所有します。プラグインはそれに対して`wrong-arity`を報告せず、呼び出しがRailsの`find`ではなくモデルのメソッドとして型付けされる複数idやブロックの形式に対してもノートを報告しません。単一のidは依然としてモデルとしてノートされ、そのように型付けされます。エディタ内では、同一ファイル内の`self.find`はここではまだ認識されないため、ノートとエラーが依然としてそこに表示されます（[#1329](https://github.com/rigortype/rigor/issues/1329)）。

## 設定

```yaml
plugins:
  - gem: rigor-activerecord
    config:
      schema_file: "db/schema.rb"                                  # default
      structure_sql_file: "db/structure.sql"                       # default (fallback when schema_file is absent)
      model_search_paths: ["app/models"]                           # default
      model_base_classes: ["ApplicationRecord", "ActiveRecord::Base"]  # default
```

キーはすべて任意です。次のような場合に調整します:

- スキーマが別の場所にある（`schema_file: "shared/db/schema.rb"`）。
- プロジェクトが`schema_format = :sql`を使い、そのダンプがデフォルトパスにない（`structure_sql_file: "db/structure.sql"`）。
- モデルが標準外のディレクトリにある（`model_search_paths: ["domain/models", "engines/billing/app/models"]`）。
- ベースクラスがカスタムである（`model_base_classes: ["DbRecord", "ApplicationRecord"]`）。

## 何を推論するか

このプラグインは診断に加えて、呼び出し箇所の型も提供します。クラス側: `User.find(1)` → `User`、`User.find(1, 2)` → `Array[User]`、`User.find_by(...)` → `User | nil`、`User.find_by!(...)` → 非nullableの`User`。単一の引数は、それがArrayである場合（`User.find([1, 2])`）でも`User`のままであり、これにより`params[:id]`などの型なしの引数がモデル型を維持します。リレーションまたは関連（`user.posts.find(1, 2)`）も同様に応答します。ブロックを伴う場合、`find`はクラス上でもリレーション上でも同様にレコードに対する`Enumerable#find`となります: `User.find { |u| u.admin? }` → `User | nil`であり、idは取りません。ブロックのパラメータはリレーション上ではモデルとなり、クラス側では型なしのままとなります。インスタンス側: カラムの読み取り（`user.name`）はそのカラムの値型にナローイングされ、`user.admin?`は`bool`に、単数の関連（`post.user`）はターゲットモデルにナローイングされます。

カラムの読み取りは、そのカラムが`NULL`を保持できる場合でも`nil`なしで型付けされるため、`user.email.downcase`は静かなままです。スキーマがそのカラムが非nullであることを証明しない場合（`null: false`、主キー、または`structure.sql`の`NOT NULL`）、Rigorはその値に対するチェックを常に真または常に偽とも扱いません: `if user.completed_at.present?`、`.blank?`、`.nil?`、または素の`if user.completed_at`は何も報告しません。

リレーションを返す呼び出し箇所 ── `User.where(...)`、`User.all`、`User.order(...)`、`has_many`／`has_and_belongs_to_many`のアクセサ（`user.posts`）、ユーザー宣言の`scope`（`Post.published`）── は`ActiveRecord::Relation[Model]`にナローイングされます。チェーンされたクエリメソッドは要素型を保持し、イテレーション（`user.posts.each { |p| ... }`）はモデルを生み出します。型付きリレーションに対して呼び出されたユーザー定義のスコープ（`User.where(...).published`）が、誤った`call.undefined-method`を表面化させることはありません。

concernの`included do ... end`ブロックの内部で宣言された`scope`は、それをincludeするモデル自身のものとしてカウントされます。`Account`がそのスコープを宣言するconcernをincludeしている場合 ── 直接、あるいはそのconcernがincludeする別のconcern経由 ──、`Account.without_suspended`は`ActiveRecord::Relation[Account]`として型付けされます。ベースクラス（`ApplicationRecord`）で1回includeされたconcernは、その配下のすべてのモデルに到達します。帰属は名前ではなくあなたが書いた`include`を辿るため、何もincludeしていないモデルは、プロジェクト内の他のconcernが何を宣言していようとも何も得ません。

ゲートとなるのは`included do ... end`ブロック自体です。他の方法で宣言されたスコープ ── `class_methods do`ブロック内、`base.class_eval`を伴う手書きの`def self.included(base)`、あるいはconcern内ではなくベースクラスの本文内に直接宣言されたもの ── は折りたたまれず、呼び出しは以前と同様に型なしのままとなります。

同じ`included do ... end`ブロック内で宣言された`belongs_to` / `has_one` / `has_many` / `has_and_belongs_to_many`も、同じ`include`エッジの帰属を伴って、includeするモデル自身のものとしてカウントされます：`Account`が`has_one :user`を宣言するconcernをincludeしている場合、`account.user`は`User | nil`にナローイングされ、`where(user: ...)`は誤った`unknown-column`の報告を停止します。関連自体を宣言しているモデルは、自身のバージョンを保持します。

### マクロが定義する名前

3つのマクロファミリーが、カラムでも関連でもない通常のインスタンスメソッドを定義し、モデルの記録されたサーフェスはいまやそれらの名前を保持します：

- `delegate :followers_count, to: :account_stat` ── `prefix:`の綴り（`delegate :can?, to: :user, prefix: true`は`user_can?`を定義する）を含む、すべての委譲された名前。`delegate`はモデル本文、concernの`included do ... end`、およびconcern自身のトップレベル（includeするモデルが継承するインスタンスメソッドを定義する場所）から読み取られます。
- アタッチメントマクロ ── Paperclipの`has_attached_file :avatar`（`avatar`、`avatar=`、`avatar?`）、およびActive Storageの`has_one_attached` / `has_many_attached`（`banner`、`banner_attachment`、`banner_blob`；`docs`、`docs_attachments`、`docs_blobs`）。Paperclipの`avatar_file_name` / `avatar_content_type` / `avatar_file_size` / `avatar_updated_at`は実際のカラムであるため、マクロからではなくスキーマから取得されます。
- `enum`値の述語 ── `enum :visibility, { limited: 4 }, suffix: :visibility`は`limited_visibility?`を定義し、`prefix:` / `_prefix:` / `_suffix:`も同様に読み取られます。`instance_methods: false`と宣言された`enum`はそれらのいずれも定義せず、何も記録されません。

これらは**名前**として記録されます。委譲されたメソッドが何を返すかをここで述べるものは何もなく、プラグインはそれに対する型を貢献しません ── その価値は、「このモデルは`followers_count`に応答するか？」と問い合わせるコンシューマーが正しい答えを得られる点にあります。これが構築された対象のコンシューマーは[`rigor-active-model-serializers`](../rigor-active-model-serializers/)であり、これはシリアライザが読み取るすべての名前に候補モデルが応答する場合にのみ、シリアライザの`object`を型付けします。

このプラグインがソースから読み取ることができない宣言は、推測するのではなく何も貢献しません：`to:`がメソッド呼び出しである`prefix: true`、リテラルでない`prefix:`、計算されたenum値リストなどです。

プロジェクトが`rbs collection install`を通じて`activerecord`もインストールしている場合、コレクションは型パラメータなしの`ActiveRecord::Relation`を宣言し、プラグインは`ActiveRecord::Relation[Elem]`を宣言するため、RBSは両方を保持できません。プラグインの宣言は身を引きます: リレーションの呼び出しサイトは依然として`ActiveRecord::Relation[Model]`として型付けされますが、リレーションへの呼び出しはコレクションの宣言に対して解決されるため、プラグインの要素型付け（たとえば`.first`が`Model?`になるなど）は利用できなくなり、実行は両方のファイル名を名指す`rbs.coverage.plugin-signature-stood-down` info行を1つ報告します。何も壊れていません;プラグインの型付けは、コレクションがそのクラスの宣言を停止したときにのみ復帰します。

`User.table_name`は`String`と型付けされ、厳密な文字列になるのは、あなたのソースがその名前を述べているときだけです: クラス上またはSTIの祖先上のリテラルな`self.table_name = "people"`であって、その連鎖の中に実行時に名前を計算するものが何もない場合です（`def self.table_name`、その`class << self`版、補間を伴う代入は、いずれも計算しているとみなされます）。それ以外の名前——プラグインがクラス名を複数形化して導出したもの——はすべて素の`String`のままです。

これには確定して見える名前も含まれます。スキーマ内の`users`テーブルは、それが`User`のテーブルであることの証拠にはなりません: ベースクラスに`self.table_name_prefix`があれば`User`は実際には`app_users`を読みますし、別のモデルに属する`users`テーブルが誤った推測を「確定」させてしまうこともあります。誤った厳密な文字列は、正直な`String`よりも悪い——`User.table_name`を比較するコードが黙って誤った分岐を取ってしまう——ので、このプラグインはあなたが書き下したものだけを固定します。`User.quoted_table_name`は常に`String`です;クォートの仕方はデータベースアダプタ次第だからです。

Rubyのモジュールまたはクラスの内部で宣言されたモデル（`Blog::Post`）は、以下の場合においてRailsと同じ方法でそのテーブルを解決します: ネームスペースはドロップされ、名前にフラット化されないため、`Blog::Post`は`blog_posts`ではなく`posts`を読みます。囲むネームスペースがリテラルとして宣言した`table_name_prefix` / `table_name_suffix`（`def self.table_name_prefix = "blog_"`、同様の`class << self`、または`mattr_accessor :table_name_prefix, default: "blog_"`）はその上に適用されるため、`Blog`がそれを設定すると同じモデルは`blog_posts`を読みます。`mattr_writer`はカウントされません——リーダーを定義しないため、Railsは実際に値を読み戻すことはなく、プラグインも同様です。

`Blog`のprefix/suffixがプラグインがリテラルとして読み取れない形状（計算された値、2つの矛盾する宣言）で宣言されている場合、`Blog::Post.table_name`は依然として素のdemodulizeされた名前（`posts`）として読まれます——ただしこの場合、その文字列は情報提供のみを目的とします。プラグインはそれに対してカラムをルックアップするほどには信頼しません: 素の名前を推測することは、ネームスペース付きアプリにおいて無関係な実際のテーブルにヒットする可能性が最も高い推測であり、誤った裏付けは裏付けがないことよりも悪いため、`Blog::Post`のカラム、エイリアス、および関連のチェックは、実際のテーブルではないかもしれないテーブルに対して実行されるのではなく、完全に役目を降ります。

## フレームワーク定数の解決

バンドルされたシグネチャは、Active Recordの例外階層（`ActiveRecordError`およびアプリケーションがrescueするクラス群: `RecordNotFound`、`RecordInvalid`、`RecordNotSaved`、`StatementInvalid`、`RecordNotUnique`、`StaleObjectError`、…）、`ActiveModel`名前空間、および`Arel`も名指しします。`rescue ActiveRecord::RecordNotFound => e`は、`e`を不透明なままにする代わりに型付けします。

それらのいずれもメソッドサーフェスを宣言しません —— この宣言は定数解決をもたらすだけであり、それ以外の主張は何もしないため、`e.record`やその他の省略されたすべてのメンバーは、指摘されるのではなく寛容なまま保たれます。`ActiveRecord::Base`は意図的に宣言されて**いません**: これを閉じてしまうと、プロジェクト内のすべてのモデルを閉じてしまうことになるためです。

## `rigor unused`のルート

```ruby
class Recipe < ApplicationRecord
  belongs_to :user                              # ActiveRecord loads User
  has_many :comments, as: :commentable          # ... and Comment
  has_many :tags, through: :taggings            # no root of its own, see below
  belongs_to :owner, polymorphic: true          # no single target: no root
end
```

`User`と`Comment`はソース内のどこにも名前が挙げられていないため、[`rigor unused`](../../02-cli-reference/#rigor-unused)はこの方法でのみ到達されるモデルを一覧表示してしまいます。プラグインはActiveRecord自身のルックアップを反映して、各関連が解決されるクラスを`:reachability_roots`ファクトとして公開します:

- リテラルな`class_name:`（StringまたはSymbol、あるいはルート化された`"::Foo"`）が優先されます;
- それ以外の場合、`has_many` / `has_and_belongs_to_many`は単数形化・キャメルケース化された名前を使用し、`belongs_to` / `has_one`はキャメルケース化された名前を使用します;
- 名前はオーナー自身にネストされたものとして試行され（`Post`は`Post::Comment`を探す）、次にオーナーの囲む名前空間で最も内側から順に試行され（`Admin::Recipe`は`Admin::User`を探す）、その後にトップレベルで試行されます。候補がモデルではなくモデルの名前空間である場合、何もルート化されません。ActiveRecordがそのモジュールを選択するためです。

ルートはプロジェクトがその名前のモデルを宣言している場合にのみ公開されます。`polymorphic: true`の関連、非リテラルな`class_name:`または`**options`、あるいはリテラルな`class_name:` / `source_type:`を持たない`through:`関連（リテラルな`source_type:`はクラスを指名します;そうでなければそのターゲットはソース関連のものであり、その関連がそれをルート化します）に対しては何も公開されません。`class << self`、`def`、または`with_options`以外のブロック内部に書かれた関連は見えず、ブロックパラメータ形式`with_options(...) do |o| o.belongs_to :x end`も同様に見えません。`with_options`グループのリテラルオプションはその内部の関連にマージされ、Railsと同様に最も内側のグループが優先されます;非リテラルオプションを持つグループ（`with_options opts do`）はスキップされ、`anonymous_class:`、自身のオプションがクラスを隠す関連（`**splat`、オプション変数、非リテラルな`class_name:`）、およびオーナー自身の名前と等しい計算名（Rails 7.2以降はトップレベルクラスを最初に試行）も同様にスキップされます。マージされたオプションは関連リーダーの型も決定します: `with_options optional: true`は`belongs_to`リーダーをnilableにし、`class_name:`と`polymorphic:`はターゲットを設定するか、それを`Dynamic`にします。名前は本物の`ActiveSupport::Inflector`で活用されます;それがロードできない場合、プラグインは何も公開しません。

ルートはフラットです: `rigor unused`自体がデッドとして報告するモデル上の関連も依然としてそのターゲットをルート化するため、デッドモデルのチェーンは最後のモデルを未一覧のままにする可能性があります。プロジェクト固有のインフレクションは読み取られないため、それに依存する名前を持つモデルは、誤ってルート化されるのではなく、過小にルート化されます。ルートはスキーマに依存しないため、縮退モードでも公開されます。

## 制限事項

- **直接のスーパークラスのみマッチ**。`User < ApplicationRecord`である状況下での`class Admin < User`は発見されません。`User`を`model_base_classes`に追加するか、すべての具体的なモデルを明示的に列挙してください。
- **別の非抽象モデルクラスの内部にネストされたモデルは、推測するのではなく役目を降ります**。`Post < ApplicationRecord`であり`Post`が抽象でない`Post::Comment`は、まったく異なるRailsの名前付けルールに当たります——親自身のテーブル名がprefix/suffixではなく子の真ん中に結合されるため、プラグインはその形状を認識し、実際の名前を計算（または推測）する代わりに`Comment`のカラム / エイリアス / 関連のチェックの役目を降ろします。（`Base`が`self.abstract_class = true`または`primary_abstract_class`を宣言している`Base::Comment`のように、*抽象*親クラスの内部にネストされたモデルは、完全なカラムチェックを伴って素のdemodulizeされたテーブル名を正しく解決します。）
- **外部の`table_name_prefix` / `table_name_suffix`宣言とエンジン**。`model_search_paths`外の宣言（例: `lib/`やエンジンの`isolate_namespace`内）はプロジェクト全体で検出され、誤ったテーブル名を推測するのではなく、空のカラムセットで影響を受けるモデルを安全に役目から降ろします。`model_search_paths`内では、モデルレベルおよびベースクラスの`table_name_prefix`宣言（リテラルまたは計算済み）が直接解決されます。
- **PostgreSQLの`db/structure.sql`フォールバック**。`db/schema.rb`がないとき、プラグインは同じカラム／型テーブルのために`db/structure.sql`（`schema_format = :sql`のダンプ）をパースします。PostgreSQL DDLのみを読みます;SQL型にRubyのマッピングがないカラム（カスタムenum、`tsvector`、`ltree`）は`Object`へ降格し（決して落とさない）、`public`以外のスキーマのパーティションテーブルはスキップされます。
- **コミットされたスキーマがない——縮退モード**。生のマイグレーションを出荷し`db/schema.rb`をgitignoreするプロジェクト（DBに依存しないRailsのパターン）でも、テーブル名・ファインダー・スコープ・関連は得られます: それらはスキーマではなくあなたのモデルのソースから読まれるからです。役目を降りるのはカラムに依存する半分だけです——カラムのリーダーは型なしのままになり、`where(col:)`のキーは検証されません。スキーマが記述していないテーブルに対するのとまったく同じです。プラグインは`.rigor.yml`に位置付けられた`:info`で実行ごとに1回そう述べます ── これは任意の一つのソースファイルについてではなく、あなたの設定に関する事実であり、`--workers`の有無に関わらず同じ単一の行が得られます。この行を以前の位置（コントローラーまたはモデル）でベースライン化していた場合、そのベースラインエントリーは一致しなくなります ── `rigor baseline regenerate`を実行してください。スキーマのダンプをコミットする（または`schema_file` / `structure_sql_file`をそれへ向ける）と、次のコールドの実行からカラム側の半分が再びオンになります——ウォームなキャッシュは無効化されるまで縮退したインデックスを提供し続けるので、すぐに変化を見たいときは`rigor check --no-cache`（または`make cache-clean`）を使ってください。
- **あらゆる種類のリレーションが1つのシグネチャを共有する**。`user.posts`、`user.posts.where(...)`、および`Post.where(...)`はすべて`ActiveRecord::Relation[Post]`として型付けされますが、関連の`CollectionProxy`であるのは最初のものだけであるため、それらが共有するシグネチャはそれらのいずれかが受け取る最も広い引数リストを受け入れます。`user.posts.delete_all(:nullify)`は有効であり報告されません。他の2つに対する同じ呼び出しは実行時に`ArgumentError`を発生させますが、同様に報告されません。
- **カラムの読み取りであり、セッターではない**。このプラグインはインスタンス側のカラムの*読み取り*（`user.name`、`user.admin?`）と単数の関連を型付けしますが、`name=`セッターやダーティトラッキング系（`name_changed?`、`name_was`、…）は型付けしません。
- **プロジェクト独自のインフレクションはまだ読み取られない**。モデル↔テーブルの複数形化は本物のActiveSupportインフレクターを通ります（そのため`Person → people`、`Mouse → mice`は解決されます）が、`config/initializers/inflections.rb`で宣言したルールはまだ取り込まれません ── それに依存するモデルには`self.table_name`が必要です（ADR-39スライス3）。

## プラグインの内部

本プラグインは`Plugin::Base#declared_members`にも応答します（[ADR-113](../../../adr/113-rigor-lens/) WD4）：準備されたモデルインデックスから各モデルの合成メンバー ── カラムリーダーおよび`column?`述語、関連アクセサ、宣言されたスコープ、enum属性、マクロ定義名 ── を列挙するため、`rigor lens`はgrep可能な宣言なしに`User`のメンバーを一覧表示できます。行はプラグインがコミットするメンバーレベルの型を担います：カラムリーダーに対しては意図的に`Dynamic[top]`（裸のレシーバーなしの読み取りの回答 ── 書かれた`user.name`は引き続きカラムの型へと絞り込まれます）とし、プラグインが`check`時にすでに型を返している箇所でのみ型を返します。

アーキテクチャ（キャッシュされたスキーマパーサ → モデルインデックス → アナライザーのチェーン）、ソースのレイアウト、デモの実行方法、そしてこのプラグインが行使するプラグインの契約（contract）サーフェスは、[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-activerecord/README.md)に記載されています。自分自身のプラグインを書くには、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)のウォークスルーと[`rigor-plugin-author`](../../08-skills/)スキルを参照してください。
