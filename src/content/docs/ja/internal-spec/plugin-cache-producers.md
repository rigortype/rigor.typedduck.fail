---
title: "プラグイン側キャッシュプロデューサー（スライス6）"
description: "rigortype/rigor docs/internal-spec/plugin-cache-producers.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin-cache-producers.md"
sourcePath: "docs/internal-spec/plugin-cache-producers.md"
sourceSha: "c269cffa7155b9c436ac753aae01cca5e976b2cf2459d43bd00fc584507d62d8"
sourceCommit: "ff2a2a12a21d9ff5e9f1c319ef8d217582cd5c82"
sourceDate: "2026-12-22T14:09:27+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス：**v0.1.0スライス（slice）6規範的**。プラグイン作成者がキャッシュ済みプロデューサーを宣言するためのサーフェス（surface）を固定します——`Plugin::Base.producer` DSL・`Plugin::Base#cache_for`呼び出し可能オブジェクト・自動的な`PluginEntry`の追加・`plugin.<manifest.id>.`キャッシュidサンドボックス。これらのサーフェスの背後にある設計上の決定は[ADR-7 §「スライス6」](../../adr/7-v0.1.0-slice-decisions/)に記録されています；このドキュメントがADRと矛盾する場合、ADRが優先されます。

## なぜこれが存在するか

Rigorの永続キャッシュ（ADR-6、v0.0.8/v0.0.9）は`(producer_id, params, descriptor)`をキーとするバイナリエントリーの単一シャードディレクトリです。スライス6はその契約（contract）のプロデューサー側をプラグイン作成者に拡張することで、計算コストが高いプラグイン貢献（スキーマの解析、動的メンバーテーブルの構築、生成メタデータのインデックス作成）が`rigor check`の実行をまたいでキャッシュされ、入力が変更されたときに正しく無効化されるようにします。

ADR-7 §「スライス6」は3つの実装上の選択を固定します：

- **6-A.** DSL宣言（`Plugin::Base.producer`）と命令型ヘルパー（`Plugin::Base#cache_for`）のハイブリッド。宣言はidとシリアライザのペアを持ち；ヘルパーがラウンドトリップを実行するため、プラグイン作成者は`Cache::Descriptor`を手作業で構築する必要がありません。
- **6-B.**ローダー/サービスヘルパーがすべての`cache_for`ラウンドトリップにプラグインごとの`PluginEntry`テンプレート（id・バージョン・`config_hash`）を自動的に追加します。プラグインid・バージョン・config不変条件が構築時に強制されます。
- **6-C.**プラグインが宣言したプロデューサーidには`plugin.<manifest.id>.`が自動的にプレフィックスとして追加されるため、プラグインキャッシュは組み込みプロデューサー（`rbs.*`など）や互いから切り離されたサンドボックスに保たれます。

## パブリックサーフェス（ドリフト固定済み）

### `Rigor::Plugin::Base.producer(id, watch: nil, serialize: nil, deserialize: nil, generation_cap: :unbounded, &block)`

プロデューサーを登録するクラスレベルDSL。ブロックはプロデューサー本体です；`instance_exec`を通じて実行されるため、ブロック内の`self`はプラグインインスタンス——`io_boundary`・`services`・`manifest`・`config`がすべてスコープ内にあります。ブロックは呼び出しサイトの`params`ハッシュを唯一の引数として受け取ります；`params`は`Cache::Descriptor#cache_key_for`（v0.0.8）に従ってキャッシュキーに混合されます。

ブロックは生成するすべてのものを戻り値として返さなければなりません（MUST）。キャッシュヒット時はブロックがスキップされるため、ブロックが引き起こしていたはずのあらゆる副作用（設定したインスタンス変数、登録した開示情報など）もスキップされます。ウォーム実行時にプラグインが再び必要とするもの（一例として、開示すべきパースエラー）は、戻り値に載せて受け渡します（[#1954](https://github.com/rigortype/rigor/issues/1954)）。

`watch:`（ADR-60 WD3）は発見スタイルのプロデューサーのグロブカバレッジ——プロデューサーブロックが入力をグロブで読み込んだ場合でも、ファイルの*追加*／*削除*がキャッシュ値を無効化しなければならないディレクトリ——を宣言します（ブロック内の読み込みは、そこに存在しなかったファイルを見ることができないため）。これは`[roots, pattern, …]`タプルの静的な`Array`（`roots`は`String`または`Array<String>`；1タプルにつき1つ以上のグロブパターンサフィックス）か、または`cache_for`時にプラグインインスタンス上で`instance_exec`を通じて実行され（クラス定義時ではなく——検索ルートは通常`#init`でconfigから計算されます）そのArrayを返す`Proc`のいずれかです。評価された各`(root, pattern)`はプロデューサーの依存ディスクリプタ内の`Cache::Descriptor::GlobEntry`行になります——1つのエントリーがグロブ全体をダイジェストするので、コンテンツ変更・追加・削除のいずれもが無効化を引き起こします。プラグイン行は常にデフォルトの`:stat`モードです: `watch:`はプロデューサーが読み取る入力を宣言するため、その行はコンテンツを保持しなければなりません。より狭い`:names`モード（[`cache.md`](../cache/) § 「スロットエントリー」、#979）はファイルが個別にカバーされているリスティング向けであり、プラグイン行に該当するものはありません。

`generation_cap:`は、このプロデューサーのエントリーの何世代が`Cache::Store#evict!`のコンパクションパスを生き延びるかを宣言します（[`cache.md`](../cache/) § 「コンパクション」を参照）。デフォルトの`Cache::Store::UNBOUNDED_GENERATIONS`は、通常のプラグインプロデューサー——ファイルごと・発見単位ごとにキー付けされ、多くのエントリーが同時にライブ——に適し、サイズベースのLRUパスだけに委ねます。エントリーがプロジェクト全体かつ内容キーである（各実行が前のエントリーを孤立させる）プロデューサーは、代わりに小さな正の`Integer`を宣言します。他の任意の値はクラス定義時に`ArgumentError`を発生させるので、プロジェクト全体のプラグインプロデューサーが黙って上限なしになることはありえません。

`serialize:` / `deserialize:`はプロデューサーの返り**値**に適用されます（キャッシュ層が格納される`[value, dependency_descriptor]`ペアの周りにそれらをラップします）。デフォルトのラウンドトリップはv0.0.9の呼び出し可能サーフェスに従う`Marshal.dump` / `Marshal.load`です；返り値がMarshalクリーンでないプロデューサー（`RBS::Location`メンバーを持つRBSネイティブオブジェクト・生の`IO`など）は独自のペアを提供しなければなりません（MUST）。

`Plugin::Base.producers`は凍結された`{ id => entry }`スナップショットを返します。スーパークラスからの継承されたプロデューサーは表面化されません——ローダーは登録ごとに1つのサブクラスをインスタンス化し、プロデューサーテーブルはフラットのままです。

### `Rigor::Plugin::Base#io_boundary`

プラグインごとにメモ化された`Rigor::Plugin::IoBoundary`（スライス2）。境界が蓄積したエントリーが`cache_for`ラウンドトリップのキャッシュ無効化に使われます: ADR-60 WD3のrecord-and-validateの下では、境界スナップショットはプロデューサーブロックの実行**後に**取られるため、ブロックが行うすべての読み込み（計算の途中で発見した読み込みを含む）がキャプチャされます——「`cache_for`の前に読む」という順序要件はありません。`#read_file(path)`は`:stat`の`FileEntry`を記録します——あるいはパスが存在しないときは、ファイルが現れた時点で古くなる不在の行（`FileEntry.absent`、ADR-45 WD1 / #577）を記録します; `#file?(path)` / `#directory?(path)`はプロデューサーが読み取らなかったプローブに対して同じ存在依存関係を記録します（`FileEntry.present` / `FileEntry.absent`、WD1b / #613）——代わりに`File.file?`で自身の処理をゲートしたプロデューサーは何も記録せず、ファイルが現れた後も提供されてしまいます; `#list_directory(path)`は`path/*`にわたる`GlobEntry`を記録します（ADR-45 WD1c / #629） ── 「これら候補ファイルのうちどれがここに存在するか？」に答えるプロデューサーのためのリスティングフィンガープリントであり、候補パスごとではなく参照されたディレクトリごとに1行で、その配下での追加・削除・編集のいずれに対しても古くなります; `#list_directory_kinds(path)`は`path/*`にわたる`:kinds` `GlobEntry`を記録し、エントリーが現れたり消えたり種類が変わったりしたときに陳腐化したと判定されます（#1959）。それらの`GlobEntry`行は、依存ディスクリプタ内でプロデューサーの評価された`watch:`グロブに合流します; `#open_url(url)`は`"url:#{url}"`でキーされた`ConfigEntry`を記録し、その`value_hash`はレスポンスボディのSHA-256です。依存ディスクリプタ内の`ConfigEntry`（URL読み込み）はそのエントリーを決して新鮮（fresh）でない状態にします——URLをフェッチしたプロデューサーは毎回再計算しますが、これは健全です（リモートドキュメントには安価なローカル再検証手段がありません）。以下の「無効化契約」を参照してください。

ADR-60 WD3で`Plugin::Base#glob_descriptor(roots, *patterns)`は**プライベート**になりました（これは`watch:`が実装される土台となるビルディングブロックです）；プラグインコードはディスクリプタを手作業で合成する代わりに`watch:`を宣言します。

### `Rigor::Plugin::Base#cache_for(producer_id, params: {}, descriptor: nil)`

名前付きプロデューサーのキャッシュラウンドトリップを`Cache::Store#fetch_or_validate`（ADR-45のrecord-and-validateパス）を通じて実行する呼び出し可能オブジェクトを返します。その呼び出し可能オブジェクトは、呼び出されると、記録された依存関係がまだ新鮮（fresh）であればキャッシュされた値を返し、そうでなければプロデューサーブロックを実行して新鮮なエントリーを記録します。

値がどちらの経路で到達したとしても、プラグインの`io_boundary`はそのプロデューサーの依存ディスクリプタのすべての行を保持するようになります（[#1558](https://github.com/rigortype/rigor/issues/1558)）。ヒット時はブロックが実行されないため、提供されたエントリーの保存済み行が境界へとリプレイされます（`IoBoundary#replay`、`fetch_or_validate`の`on_hit:`によって行が渡されます）。ミス時はそれ自身で入力を読み取っており、記録したばかりのディスクリプタをリプレイすることで、ブロックが記録しなかった唯一の行である評価済み`watch:`行が追加されます。境界はプラグインインスタンスごとであり、実行全体で累積されるため、これらの行は以下に到達します:

- 実行後にすべてのプラグイン境界を畳み込むADR-45実行結果ディスクリプタ（[`cache.md`](../cache/) §「実行ディスクリプタ行のインベントリ」を参照）;および
- 同じインスタンス上でその後に計算されるすべてのプロデューサーの依存ディスクリプタ: そのブロックがこのプロデューサーに問い合わせたもの、およびこのプロデューサーが実行の前の時点で返した値を合成するもの。

リプレイがない場合、提供されたプロデューサーの入力は両方から抜け落ちてしまい、それらの入力が変更された後もそれぞれが新鮮（fresh）として検証されてしまっていました。`:schema_table`が提供されている間にモデル編集後に再計算されたrigor-activerecordの`:model_index`は、その後の`db/schema.rb`編集をまたいでも、実行スロット内・`--workers`下・`--incremental`下で`--no-cache`が指定されるまで古いカラムを保持し続けていました。

リプレイされた行は、ヒットがファイルシステムに対して検証したばかりの行であり、境界自身の優先順位に従ってマージされます（[`plugin-trust.md`](../plugin-trust/) § `IoBoundary`を参照）: 行が重複することはなく、境界がすでに保持している行が弱められることもありません。境界ディスクリプタは検証専用であり、リプレイによってプロデューサーのキーが構築される元となる情報が変わることはないため、キャッシュキーが移動することはありません。#1558より前に書き込まれたエントリーにはリプレイ行が欠落しているため、`Descriptor::SCHEMA_VERSION`は11へ進められ、そのようなエントリーはすべて一度ミスします（エンジンアイデンティティ単独では保護されなかった1つのインストールレイアウトについては[`cache.md`](../cache/) §「実行ディスクリプタ行のインベントリ」を参照）。

`services.cache_store`が`nil`（例：CLI `--no-cache`）の場合、呼び出し可能オブジェクトはキャッシュをバイパスしてプロデューサーブロックを毎回実行します——組み込みプロデューサーのv0.0.9キャッシュサーフェスと同じセマンティクスです。

プロデューサーidには`plugin.<manifest.id>.`が自動的にプレフィックスとして追加されます；`manifest.id = "rails"`のプラグインに`:schema_table`として登録されたプロデューサーのキャッシュストアレイアウトは`<root>/plugin.rails.schema_table/<2-prefix>/<62-suffix>.entry`にあります。

オプションの`descriptor:`キーワード引数は、キャッシュ*キー*に属する**識別子**入力のための追加の`Cache::Descriptor`行を提供します——通常はgemバージョンの`GemEntry`ピン・または`IoBoundary`が自身でキャプチャできない外部状態の`ConfigEntry`行です。渡されたディスクリプタは自動構築された`PluginEntry`テンプレートと`Cache::Descriptor.compose`を通じて流れます；スロットごとの競合は`Cache::Descriptor::Conflict`を発生させ、異なる入力が暗黙に上書きされることなく表面化します。`IoBoundary`の読み込み履歴はキーに入りません——それは計算後に依存ディスクリプタへ記録されます。

## キャッシュディスクリプタ合成（6-B）

`Plugin::Base#cache_for`はエントリーを安定した識別子入力でキーし、読み込み依存関係を別々に記録します：

- **キーディスクリプタ**——プラグインの**`PluginEntry`テンプレート**`(id, version, config_hash)`（`config_hash`は正規化されたプラグインconfig——キーソート済み・再帰的なSymbol→String変換——のSHA-256であるため、`config:`が異なる2つのインスタンスは異なるスライスに置かれます）に、`engine-source`行（[`cache.md`](../cache/)参照）、プラグイン自身のパースが読み取るPrismバージョンと`target_ruby`に対する`project-parse`行（[#4123](https://github.com/rigortype/rigor/issues/4123)）、オプションの`descriptor:`識別子の追加分を合成し、さらにユーザーの**`params:`**ハッシュ（`Descriptor#cache_key_for`を通じて混合される）を加えたもの。
- **依存ディスクリプタ**（ブロック実行後に記録され、次回実行時に`Descriptor#fresh?`を介した再ダイジェストで再検証される）——`IoBoundary`の計算後の`FileEntry` / `ConfigEntry` / `GlobEntry`行に、評価された`watch:`の`GlobEntry`行を加えたもの。境界はその実行でプラグインインスタンスがこれまでに観測したすべてを保持するため、計算されたか提供されたかに関係なく、先に問い合わせられた任意のプロデューサーの行が含まれます（上記の#1558）。ADR-60 WD3はこの過剰近似を受け入れています: 不必要な再計算を招く可能性はあっても、陳腐化したヒットを生むことは決してありません。

プラグイン作成者はディスクリプタを手動で構築しません：ブロック内の読み込みは自動的にキャプチャされ、`watch:`がグロブカバレッジを宣言します。

## 無効化契約

IoBoundary統合は`cache_for`が呼び出される**前に**行われた読み込みのみを反映します。推奨パターン：

```ruby
class MyRailsPlugin < Rigor::Plugin::Base
  manifest(id: "rails", version: "0.1.0")

  producer :schema_table do |params|
    schema = io_boundary.read_file(params.fetch(:schema_path))
    parse_schema(schema, params.fetch(:table))
  end

  def schema_for(table)
    schema_path = "db/schema.rb"
    io_boundary.read_file(schema_path)             # populate boundary BEFORE cache_for
    cache_for(:schema_table, params: { schema_path: schema_path, table: table }).call
  end
end
```

`cache_for`の前の`read_file`はディスクリプタに格納される`:stat`の`FileEntry`を記録します；ファイルが実行間で変更された場合、ダイジェストが変わり、キャッシュキーが変わり、`cache_for`はプロデューサーにフォールスルーします。パスが存在しないために失敗する`read_file`は、代わりに不在の行を記録します（ADR-45 WD1、#577）。したがって、欠けているファイルに対してフォールバックを取ったプロデューサー——`Errno::ENOENT`をrescueした`:schema_table`——は、そのファイルが現れた時点で再計算します。プロデューサー本体は同じパスのファイルを再読み込みします；キャッシュミス時に境界が再びデータを収集し、事後のダイジェストが新しいエントリーに書き込まれます。

より豊かな無効化（gemバージョン・外部設定ファイル・兄弟プラグインの状態）を求めるプラグイン作成者は現在それらをparamsハッシュに合成します；将来の拡張が`cache_for`に明示的なディスクリプタパラメータを追加するかもしれません。

**プラグインが読み取り、一覧表示し、またはプローブするすべてのプロジェクトファイルは、行に到達しなければなりません（MUST）**: バウンダリ（`#read_file`、`#file?`、`#directory?`、`#list_directory`、`#list_directory_kinds`、`#glob`）を通じて、あるいはプロデューサーブロックの読み取りについてはそのファイルをカバーする`watch:`グロブを通じて行います。素の`File.read`、`Dir.glob`、`Prism.parse_file`は、プロデューサーブロック内と同様に`#prepare`内でも何も記録しません。実行結果キャッシュは、解析対象ファイルが変更されていない実行に対してプラグインをロードすることなく応答し、行を持たないプロデューサーエントリーはあらゆる編集の後にそのまま提供されてしまいます。`rigor-ffi`の`:ffi_catalog`は`watch:`を宣言せず、すべての`.rb`を`Prism.parse_file`でパースしていたため、解析対象ファイルの編集をまたいでも最初のカタログを保持し続けていました。現在その走査では、`#list_directory_kinds`でプロジェクトルートを一覧表示し、`vendor/`以外の各実トップレベルディレクトリ配下の`**/*.rb`をグロブするため、ウォーム検証もインツリー`vendor/bundle`への`bundle install`もそのツリーを走査することはありません（[#1959](https://github.com/rigortype/rigor/issues/1959)）;一覧表示の行は各エントリーの種類を運びます。これは走査がシンボリックリンクされたディレクトリではなく実ディレクトリに降下するためであり、同じ名前で種類が変わったトップレベルの`gen`は読み取り内容を変えるためです。読み取るのは通常ファイルのみであり、シンボリックリンクは通常ファイルに解決される場合にのみ読み取ります: `*.rb`という名前のディレクトリは走査されるものの読み取られず、FIFO、ソケット、またはデバイスは一切読み取られません（[#2113](https://github.com/rigortype/rigor/issues/2113)）。既知のギャップ: 存在するが通常ファイルではないパス（FIFO、ソケット、`*.rb`という名前のディレクトリ、またはこれらへのシンボリックリンク）は存在行を記録しません。`#file?`は存在する非ファイルに対して何も記録しないためです。ネストされた一致は名前のみのメンバーシップフィンガープリントである`:names`行でのみカバーされるため、後になって同じ名前で通常ファイルになるネストされたFIFOや空ディレクトリは走査を新鮮なままにし、ウォーム実行はそのファイルの宣言がないままカタログを提供し続けます。種類が変わったトップレベルエントリーは`:kinds`行によって捕捉されますが、ターゲットの種類が変わったトップレベルシンボリックリンクは捕捉されません。フォローアップissueを起票予定です。`rigor-dry-schema`、`rigor-dry-validation`、および`rigor-graphql`は`Dir.glob`で`paths:`ディレクトリを一覧表示していたため、`exclude:`が解析から除外し、かつそれらが同様にスキャンする新しいファイルがどのキャッシュにも到達していませんでした（[#1803](https://github.com/rigortype/rigor/issues/1803)）。`rigor-actionpack`のrender-localsインデックスも同様に`app/helpers`と`view_search_paths:`ルートを一覧表示していたため、ヘルパーや、テンプレートグロブが主張しないルート配下のテンプレートもキャッシュに到達していませんでした。そのview-assigns走査と`rigor-activejob`の`config/environments`一覧表示も`#glob`を通じて一覧表示しますが、それぞれ別の行がすでにカバーしていました: `:controller_index`の`watch:`グロブ、およびキューアダプタを運ぶ`Effects::PluginFacts#digest`です。たまたま一覧表示をカバーする行は、一覧表示自身の行ではありません。メンバーシップのみの`#glob`行には、答えが依存する各一致の`#read_file`が必要です。`spec/docs/plugin_io_boundary_spec.rb`は`plugins/*/lib`内の一般的な表記（`File.read`、`Dir.glob`、`Pathname(...).read`、`open(`、`YAML.load_file`、…）に対する字句チェックであり、証明ではありません: 変数に保持されたレシーバー、`send`、またはプラグインが呼び出すライブラリ内部の読み取りは見えません。これは見つけた各呼び出しを、行が不要な理由または行が必要な既知のギャップとともに列挙し、新しいものがあると失敗します。

同じプラグインの別のプロデューサーを消費するプロデューサーは、特別な宣言を何も行う必要がありません。自身のブロック内で問い合わせられた場合でも、実行の前の時点で問い合わせられた場合でも、消費されたプロデューサーは計算されたか提供されたかに関係なくその行を境界に残すため（#1558）、消費されたプロデューサーの入力が変更されたときにコンシューマーのエントリーは古くなります。

**別のプラグインのファクトを読み取るプロデューサーは、`descriptor:`を通じてそのファクトでキー付けしなければなりません（MUST）**。`services.fact_store`に公開されたファクトは依存関係行を保持しません: その入力はコンシューマーの境界ではなく公開側プラグインの境界を通じて読み取られたものであるため、コンシューマーのエントリーにはそれらが変更されたときに動くものが何も記録されません。したがって、ブロックが`read_fact(plugin_id: …, name: …)`を合成するプロデューサーは、公開側の入力が編集された後も、実行スロット内および`--incremental`下の双方において`--no-cache`が指定されるまで古いファクトを提供し続けてしまいます。ファクトの値をダイジェストした`value_hash`を持つ`ConfigEntry`を`descriptor:`に渡すことで、ファクトの変更が異なるキーとなりキャッシュミスとなります。`producer_value`は`descriptor:`を取らないため、そのようなコンシューマーは`cache_for`を自身で呼び出します:

```ruby
table = read_fact(plugin_id: "schema-source", name: :schema_table)
fact_row = Rigor::Cache::Descriptor::ConfigEntry.new(
  key: "fact:schema-source:schema_table",
  value_hash: Digest::SHA256.hexdigest(Marshal.dump(table))
)
cache_for(:model_index, descriptor: Rigor::Cache::Descriptor.new(configs: [fact_row])).call
```

バンドルされたプロデューサーでブロック内でファクトを読み取るものはありません;バンドルされたプラグインは、任意のプロデューサーの外部で、`#prepare`内またはファイルごとにファクトを読み取ります。

### `Rigor::Plugin::Base#incremental_state_fingerprint` — `--incremental`のファクトサーフェス（[ADR-88](../../adr/88-incremental-plugin-fact-soundness/)）

`--incremental`スナップショットの`plugin_fact_digest`（[`cache.md` § IncrementalSnapshot](../cache/#plugin_fact_digest--プラグインファクトの健全性adr-88)を参照）は、キャッシュ済み診断が依存しうるすべてのクロスファイル値をカバーしなければなりません。さもなければプラグインの編集がコンシューマーを陳腐化させたまま放置しかねません。2つのチャネルは自動です —— すべてのADR-9ファクトストア公開とすべての`producer`値は、プラグインの協力なしにダイジェストされます。この**オプションの**フックは3番目のチャネルであり、`dynamic_return` / `narrowing_facts`の貢献が、ファクトストア公開でも`producer`値でもない内部カタログから読み込むプラグインのためのものです。

```ruby
class MyPlugin < Rigor::Plugin::Base
  # Return a stable, Marshal-clean value that CHANGES exactly when this
  # plugin's cross-file contribution surface changes, and is STABLE across
  # runs when it does not.
  def incremental_state_fingerprint
    catalog_digest   # e.g. a SHA-256 over the plugin's parsed sig catalog
  end
end
```

契約:

- フックは**オプション**です —— それを定義するプラグインは（`respond_to?`を通じて）参照され、定義しないプラグインは参照されません。`Plugin::Base`上にデフォルトはありません。
- 貢献が各解析対象ファイル自身の内容**のみ**から導出される（そのファイルが変わったときに既に再解析される）プラグインは、それ*自身の*クロスファイルサーフェスを持ちません。それでもフックを定義して**安定したセンチネル文字列**（例: `"per-file-lets"`）を返すべきです —— これは「クロスファイルのファクトサーフェスなし」を積極的に宣言し、プラグインをインクリメンタル対応のまま保ちます。バンドルされた`rigor-rspec`・`rigor-minitest`・`rigor-mangrove`・`rigor-railties`・`rigor-activesupport-core-ext`はまさにこれを行います。`rigor-ffi`は代わりに検出された`:ffx` / `:ffi`ターゲットを返します。このターゲットは`./Gemfile.lock`と`ext/**/extconf.rb`から読み取られ、解析対象ファイルのいずれの内容にもカバーされないためです。
- このフックは`--incremental`スナップショットのみをカバーします。実行結果キャッシュ ── `--incremental`スロットおよびプレーンな`rigor check`エントリー ── はプラグインをロードすることなく変更のない実行に答えるため、フックを決して呼び出しません: それらはプラグインの`IoBoundary`が記録した行を通じてのみ、その背後にある状態を認識します。したがって、値がプロジェクトファイルに依存するフックは、境界を通じてそれらを読み取らなければならず（MUST、`#read_file`、`#file?`、`#glob`など）、さもなければソース編集を伴わないファイル変更に対して以前の回答が提供されてしまいます。`#glob`はどのファイルが一致したかのみを記録するため、一致の内容に依存するフックはその一致を`#read_file`しなければなりません。`rigor-ffi`はそのターゲットの入力をそのように読み取ります（[#1652](https://github.com/rigortype/rigor/issues/1652)）。
- `dynamic_return` / `narrowing_facts`の貢献を登録し、3つのチャネルの**いずれも**提供しないプラグインは、そのランでスナップショットを再利用不能にし、ランの出力で名指しされます —— インクリメンタルは、陳腐化した再利用のリスクを冒すのではなく、フル解析へ格下げされます。
- 3つのチャネルはすべて値によってダイジェストされます（`Cache::ValueDigest`、[#1574](https://github.com/rigortype/rigor/issues/1574)）: オブジェクトをどのように共有しているかに関係なく等しい値は同様にダイジェストされるため、キャッシュから提供されたプロデューサー値は計算時と同じようにダイジェストされます。ダイジェストが読み取れない値 ── Proc、IO、デフォルトprocを持つHash、無名クラスのインスタンス、循環構造 ── はプラグインを不透明にします。`--incremental`の注記にはその理由が記載されます: 問題のソース（プロデューサー、ファクト、またはフック）と値のクラスが名指しされるため、作者は何を変更すべきかが分かります（例外を送出するフックはその例外クラスで名指しされます）。貢献の状態はダイジェストが読み取る場所に保持してください: 単純な値、Data、Struct、例外（message、backtrace、cause）、およびインスタンス変数であり、String、Array、Hashに設定されたインスタンス変数や、オブジェクトに`extend`されたモジュールではありません。
- `--verify-incremental`は常設のバックストップです: プラグインの実際の貢献が動いたのに動かなかったフックは、そこでバイト不一致として表面化します。

## キャッシュidサンドボックス（6-C）

`Plugin::Base#cache_for`はプロデューサーidを`plugin.<manifest.id>.<id>`に書き換えるため、プラグイン作成者は組み込みプロデューサー（現在は接頭辞なしの`rbs.*`idを使用）や互いと衝突できません（すべてのプラグインのidはそれぞれのマニフェストidネームスペース下に置かれます）。プレフィックスは既存の`Cache::Store::VALID_PRODUCER_ID = /\A[a-z][a-z0-9._-]*\z/`正規表現の範囲内にあります；ディスク上の帰属は`rigor check --cache-stats`を通じて明確に確認できます。

## スライス6が意図的に行わないこと

- **v0.0.9のメソッドごとの`Reflection`キャッシュの持ち越しの再試行**。ADR-7 §「スライス6-D」に従い、その作業は別のv0.1.xチケットに移管されており、エンジン内部の回帰調査が新しいパブリックプラグインAPIと絡み合わないようにしています。
- **マシン間キャッシュ共有**。ADR-6に従い、キャッシュは単一マシン用です；プラグイン側プロデューサーはその制約を継承します。
- **LRU退去/サイズ上限**。*（ADR-54によって置き換えられました。）*スライス6時点ではプラグインキャッシュはADR-6の無制限レイアウトを共有していました；ADR-54 WD3は共有`Cache::Store`に256 MBデフォルトの`cache.max_bytes`と、チェックごとに走るLRUの`#evict!`パスを与えました。プラグイン側プロデューサーのエントリーは同じStoreに存在し、組み込みの`rbs.*`エントリーとまったく同じようにmtimeで刈り取られます ── もはや無制限ではありません。無制限レイアウトを復元するには`cache.max_bytes: null`を設定し、消去するには`--clear-cache`を実行します。
