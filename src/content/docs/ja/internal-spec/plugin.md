---
title: "プラグインの登録と読み込み"
description: "rigortype/rigor docs/internal-spec/plugin.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin.md"
sourcePath: "docs/internal-spec/plugin.md"
sourceSha: "c06720b5b73b05082e4d40b615438ad4483ebfaead4d10d0324ee7f134cfeca5"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-27T00:49:23+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **規範的**。プラグイン作者がプラグインの**登録**・**マニフェスト宣言**・`Analysis::Runner`による**ロード**・ADR-37の狭いプロトコルを通じた**貢献**に関して使用するパブリックサーフェスを固定します。

拘束力のある設計サーフェスは[ADR-2](../../adr/2-extension-api/)です; v0.1.0準備状況マップは[`docs/design/20260505-v0.1.0-readiness.md`](../../design/20260505-v010-readiness/)にあります。この仕様がADR-2と矛盾する場合、ADRが優先されます。

## パブリックネームスペース（ドリフト固定済み）

- [`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)で**ドリフト固定済み**: `Rigor::Plugin`、`Rigor::Plugin::Base`、`Rigor::Plugin::Manifest`、`Rigor::Plugin::TypeNodeResolver`、`Rigor::Plugin::Services`、および`Rigor::Plugin::Registry`。シグネチャ変更は同じコミットで対応する`PublicApiDriftSnapshots::*`定数を更新しなければなりません。
- **ドリフト非固定:** `Plugin::Inflector`、`Plugin::Isolation`、`Plugin::Box`、`Plugin::BoxProbe`、`LoadError`、`NodeContext`、`ProtocolContract`、`AdditionalInitializer`、`FirstParty`、`BundledCatalog`、および`Effect*`値オブジェクト。

### `Rigor::Plugin`

プラグイン登録のモジュールレベルエントリー。

| メソッド | 目的 |
| --- | --- |
| `Rigor::Plugin.register(plugin_class)` | プラグインgemがロード時に`Rigor::Plugin::Base`サブクラスを広告するために呼び出す。 |
| `Rigor::Plugin.registered_for(id)` | マニフェストIDによるローダー側のルックアップ。 |
| `Rigor::Plugin.registered` | 凍結された`{ id => class }`スナップショット。 |
| `Rigor::Plugin.unregister!(id = nil)` | テスト専用リセット。レジストリを空にするが、ローダーのgem→idメモは保持する（`require`を取り消せないため）。 |

- **レジストリ不変条件:**プロセスグローバルかつmutexガードされています。同じクラスを2回登録するのはno-op;同じIDで異なるクラスを登録すると`Rigor::Plugin::LoadError`を送出します。
- **Gem→IDメモ（`#3639`）:** `require`はプロセスごとに1回だけgemを実行するため、ローダーはgemごとに登録されたクラス（または直接requireされた場合はそのgemの`lib/`配下で定義されたクラス）のプロセスグローバルなメモを保持し、`unregister!`がドロップした場合に復元します。`record_gem_registration`、`ids_for_gem`、および`restore_gem_registration`はローダー内部であり、プラグインAPIではありません。

### `Rigor::Plugin::Base`

すべてのプラグインがサブクラス化する基底クラス。

```ruby
class MyPlugin < Rigor::Plugin::Base
  manifest(
    id: "my-plugin",
    version: "0.1.0",
    description: "...",
    config_schema: { "flag" => :boolean }
  )

  def init(services)
    @reflection = services.reflection
  end
end
```

- **ライフサイクルと設定:**クラスレベルの`manifest(**fields)`はマニフェストを1回宣言します（引数なしでキャッシュされた`Manifest`を返し、インスタンスの`#manifest`はクラスに委譲）。`#initialize(services:, config: {})`は注入されたサービスと、その下にマニフェストのデフォルトがマージされたユーザー設定の凍結コピーを格納します。`#init(services)`は任意のオーバーライドフックです（デフォルトはno-op）。
- **RBSと適合性ゲート:** [`sig/rigor/plugin/base.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/plugin/base.rbs)の`Base`サーフェスは`make check-plugins`経由で自己チェックされます（`rigor check` + ADR-43 RBS完全祖先解決）。[`spec/integration/plugin_contract_conformance_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/integration/plugin_contract_conformance_spec.rb)は`init`、`prepare`、および`diagnostics_for_file`のパラメータ/アリティのリスコフ互換性（ADR-5）を検証します。
- **ファイル全体の診断（`#diagnostics_for_file(path:, scope:, root:)`）:**デフォルトは`[]`を返します。ノードスコープのチェックには`node_rule`を優先し、`#diagnostics_for_file`はファイル全体のチェックやロードエラー行のために予約してください。返された診断には`source_family: "plugin.<manifest.id>"`がスタンプされます;例外は`:plugin_loader` `runtime-error`診断として隔離されます。

#### プロジェクトファイルのパース ── `#parse_source`（[#4143](https://github.com/rigortype/rigor/issues/4143)）

`#parse_source(source, path: nil)`はプロジェクトに設定された`target_ruby`向けにプロジェクトのRubyソースをパースし、`Prism::ProgramNode`を返します（そのRubyがソースを拒否した場合は`nil`）。プラグイン自身がパースするすべてのプロジェクトファイルに対してこれを使用すべきです（SHOULD）。フックにエンジンが渡すファイルごとの`root`は既にパース済みです。

- **拒否された（Rejected）**とは`Prism::ParseResult#errors`ではなく[`Analysis::ParseErrorFilter`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/parse_error_filter.rb)の回答です: target Rubyが送出しないエラーのみのソース（prism 2.xかつターゲット4.1未満における`def m; X ||= 1; end`）は返されます。
- **`ParseResult`ではなくノード:**エラー、警告、およびコメントは回答に含まれません。
- **ターゲット:**呼び出すスレッドやフェーズにかかわらず`services.configuration.target_ruby`です。読み込まれたPrismがサポートしないターゲットであっても例外は送出されず、ソースはPrismのデフォルトバージョンでパースされ、実行は設定エラーを報告します。
- **入力:** `source`はファイルの内容です。エンコーディングはソースのマジックコメントが指定するもの、またはUTF-8であり、String自身のエンコーディングは読み取られません。コード内でそのエンコーディングにおいて不正なバイト列は、エンジン自身のファイルパースと同様に構文エラー（`nil`）になります。コメント内や`__END__`以降では、Rubyがそのようなファイルを受け入れるためエラーにはなりません。したがってノードが返ったとしてもテキストがそのエンコーディングで有効であるとは限りません。`nil`のソースは`TypeError`を送出します。`path`（`String`、`Pathname`、または`nil`）はPrismの`filepath`になります。
- **読み取り:**このヘルパーはファイルを読み取りません。プロデューサーが依存関係を記録できるよう`#io_boundary`経由で読み取ってください。プロデューサーのキャッシュキーにはパーサーバージョンと設定されたターゲットを含めます。

#### プロジェクトグローバルな開示 ── `#disclose_once`（[#1051](https://github.com/rigortype/rigor/issues/1051)）

`#disclose_once(key, message:, severity: :info, rule: "load-error")`は、実行入力に関する通知（例: 欠落した`db/schema.rb`）のための**実行スコープ**の放出チャネルです。

- **呼び出し箇所と戻り値:** `#prepare`、`#diagnostics_for_file`、または`node_rule`から呼び出し可能;常に`nil`を返します。`key`はインスタンスごとの変動がない安定した`#to_s`を持たなければなりません。行には`source_family: "plugin.<manifest.id>"`がスタンプされます。
- **実行ごとに正確に1回:**親はコーディネーターの登録（`#prepare`を含む）、fork子プロセスの`disclosures:`ペイロード、およびRactorの`:done`メッセージをまたいで`(plugin id, key)`により重複排除し、`--workers 0`と`--workers N`の下で同一の多重集合を出力します。
  - *Ractorバックエンドの例外（`#1055`）:* Ractorワーカーが死亡した場合、`PoolCoordinator#reanalyze_degraded_in_process`は`WorkerSession`なしでそのスライスを再実行するため、そのワーカーから`#prepare`で登録された開示は失われますが、`#diagnostics_for_file`の開示は存続します。forkバックエンドにはそのようなギャップはありません。
- **設定の`1:1`に位置付け:**ロードされた設定ファイルの`1:1`（未ロードなら`.rigor.yml`、ロード済みなら`.rigor.dist.yml`または`--config`、`#2742`）に放出され、解析対象ファイルや合成されたテンプレート単位（`#393`）には決して配置されません。既存の`@emitted`開示をここへ移行するのは**ベースラインから可視**です（`rigor baseline regenerate`で移行）。
- **放出順序:** `(registry position, key)`（トポロジカルロード順、次いでキー文字列）で決定論的に順序付けされます。

#### プロジェクト全体の有位置バッチ ── `#emit_once`（[#1060](https://github.com/rigortype/rigor/issues/1060)）

`#emit_once(key, diagnostics)`は、各行の`path` / `line` / `column`を保持したまま実行ごとに1回放出する`Rigor::Analysis::Diagnostic`のバッチを`key`の下に登録します（単一の解析対象ファイルが所有しないファイルを名指すプロジェクト全体のスキャン向け、例: `rigor-rails-i18n`のビュースキャン）。

- **共有テーブルとキー種別:** `#disclose_once`のテーブル、呼び出し箇所、`nil`戻り値、重複排除ソース、Ractorの注意点、および`(registry position, key)`順序を共有します。キーは最初に登録された種別を保持します;同じチャネルでの繰り返しはno-opであり、`#disclose_once`と`#emit_once`をまたいでキーを再利用すると`ArgumentError`を送出します（`runtime-error`として隔離）。
- **位置とベースライン:**エンジンは`source_family: "plugin.<manifest.id>"`のみをスタンプします。`@emitted`からの移行は**ベースライン中立**です。行はテンプレート単位の行再マップをバイパスするため、ユーザーが編集可能なソース位置を名指さなければなりません（MUST）。
- **最初の登録が勝つ:**同じキーの下での後続のバッチ（どのワーカーからのものであっても）は丸ごと破棄され、行ごとにマージされることはありません。
- **ストリーム配置とキャッシュ:**ファイル位置付きストリーム内のファイルごとの行の後かつ開示の前に、`(registry position, key)`次いでバッチ行順でスタンプされます。ファイルごとのインクリメンタルキャッシュには格納されません（ファイルを解析しない絞り込まれた`--incremental`実行はバッチをリプレイしません）。
- **共有可能性:**各行は登録時にコピーされ凍結されます（MarshalおよびRactorクリーン）;非`Diagnostic`要素は`ArgumentError`を送出します（`runtime-error`として隔離）。

#### テンプレート単位 ── `template_globs:` / `#template_units_for_file`（[#392](https://github.com/rigortype/rigor/issues/392)）

`#template_units_for_file(path:, source:)`は、`template_globs:`に一致したファイルを`Array<Rigor::Plugin::TemplateUnit>`に変換します（デフォルト`[]`）。

- **パスとエラー隔離:**返されるすべてのユニットは`unit.path == path`を満たさなければなりません（MUST）。変換の送出、読み取り不能なテンプレート、または不正な`unit.path`はテンプレートファイル位置で1つの`:plugin_loader` `runtime-error`診断を放出し、そのファイルのユニットを落とし、実行を継続します。
- **実行と安全性:**解析前に親プロセス上で1回実行されます（ワーカーやエフェクトスキャン内ではプラグインコードを実行しません、ADR-103 WD13）;ロードされたプラグインが`template_globs:`を宣言しない場合はコストゼロです。
- **ユニットごとのルール抑制（`suppressed_rules:`）:**そのユニットの診断に対して除外されるルールIDプレフィックス（`#393`）。
- **`#template_units_pass_started`（`#1047`）:**プラグインのクレームに対するすべての収集パスの開始時に1回呼び出されます（すべてのユニットが引き継がれた場合でも）。デフォルトはno-op;送出は飲み込まれます。プラグインのクレーム済みテンプレートにおける任意の編集、追加、または削除は引き継がれたクレーム全体を無効化します。
- **規範的なユニット仕様:**値オブジェクトフィールド、位置マッピング、`view:<logical_name>`エフェクトキー、ルール姿勢、キャッシュ同一性、および`--incremental`境界は[`macro-substrate.md`](../macro-substrate/#テンプレート単位--templateunit-template_globs--template_units_for_file-392)にあります。

#### ノードスコープのルール ── `node_rule` / `#node_rule_diagnostics`（ADR-37）

- **`node_rule(node_type) { |node, scope, path, file_context, context| … }`:**ノードスコープのルールを宣言するクラスレベルDSL（`node_type`は`Prism::Node`サブクラスでなければなりません（MUST））。エンジンは各ファイルのASTを1回歩き（`Prism::DefinedNode`オペランドには降下せず、`#318`）、宣言順に`instance_exec`経由で一致するノードをディスパッチし、`Array<Diagnostic>`を返します。
- **プラグイン自己チェックの型バインディング（`#2686`）:**リテラルクラスまたはクラスオブジェクトのユニオンは`node`をその型にバインドします（動的であれば`untyped`）;残りのパラメータは`sig/rigor/plugin/base.rbs`オーバーロードからバインドされます（`MethodDispatcher::ClassKeyedBlockParams`）。
- **共有ウォーク:**エンジンは`Plugin::Registry#node_rule_walk`（[`NodeRuleWalk`](https://github.com/rigortype/rigor/blob/master/lib/rigor/plugin/node_rule_walk.rb)、ADR-52 WD4）経由で1回のファイルごとの走査ですべてのプラグインをディスパッチし、`plugin.<id>`スタンピングとプラグインごとの隔離の下で`#diagnostics_for_file`とマージします。`#node_rule_diagnostics(path:, scope:, root:)`はスペック用の単一プラグインエントリーポイントとして残ります。
- **`context`（`Rigor::Plugin::NodeContext`）:**字句的祖先（ノードを除く最外優先の`#ancestors`、`#enclosing_def`、`#enclosing_module`、`#enclosing_block(name)`）を運びます。末尾のブロックパラメータは任意です。
- **`node_file_context { |root, scope| … }`:**ノードルールの前にファイルごとに1回`instance_exec`経由で実行されます;戻り値は同一ファイル2パス収集・検証パターンのため`file_context`（第4引数）として渡されます。クロスファイル収集は`#prepare` + `services.fact_store`に属します。

#### 作者向けヘルパー

| メソッド | 目的 |
| --- | --- |
| `#diagnostic(node, path:, message:, severity: :error, rule: nil, location: nil)` | 1始まりの`line` / `start_column + 1`を使って`Diagnostic`を構築（`location:`が`nil`のときは`node.location`にフォールバック）。作者は`source_family`を設定してはなりません（MUST NOT）。コアの同等品: `Diagnostic.from_node`、`Diagnostic.from_location`。 |
| `#diagnostics_for(violations, path:, node: nil)` | `#diagnostic`経由で違反オブジェクト（`#message`必須;任意で`#node`、`#location`、`#severity`デフォルト`:error`、`#rule`）をマップ（ADR-60 WD4）。 |
| `Base.suggest(name, candidates)` | `DidYouMean::SpellChecker`経由で最も近い候補または`nil`を返すクラスメソッド（提案テキストのみ）。 |
| `Base.ffi_binding_recognizer(name, &block)` / `.ffi_binding_recognizers` | FFIバインディング認識器プラグイン向けに`rigor-ffi`が寄与するクラスレベルDSL（ADR-30 / `#727`）。 |
| `#read_fact(plugin_id:, name:)` | クロスプラグインファクトを読み取り（ADR-9）、`nil`を含めてインスタンス上で`(plugin_id, name)`ごとにメモ化（ADR-60 WD4）。 |
| `#prepare(services)` | ファイルごとの解析前にプラグインインスタンスごとに1回呼ばれるプロジェクト全体の事前パスフック（`consumes:`によりトポロジカル順序付け）。デフォルトはno-op。 |

#### 到達可能性ルートの貢献 ── `:reachability_roots`（[ADR-102](../../adr/102-unused-code-reachability-report/) WD3）

`rigor unused`が読み取る予約済みファクト名。プラグインは`produces: [:reachability_roots]`を宣言し、`#prepare`から完全修飾定数名の`Array<String>`を公開します:

```ruby
manifest(id: "rails-routes", version: "0.29.0",
         produces: %i[helper_table reachability_roots])

def prepare(services)
  services.fact_store.publish(plugin_id: manifest.id, name: :reachability_roots,
                              value: ["Admin::UsersController", "HomeController"])
end
```

- 先頭の`::`は剥がされます;定数形状でないエントリーは落とされます。ファクトを省略するとルートを寄与しません。
- **供給不足は供給過多に勝る:**動的ターゲット（例: `to: redirect(...)`、式展開された名前）に対する推測を公開しないでください。
- **データのみ:**値は`String`に留めてください（ワーカーごとに再構築）。
- **エントリーポイントのみ:**解析対象コードの外側から呼び出されるもの（ルート、DI配線、登録DSL）のみ。

#### 到達可能性参照の貢献 ── `:reachability_references`（WD3 / WD8）

2つ目の予約済みファクト名であり、非定数形式でコードが名指すターゲット向け（例: `factory :user, class: "Admin::User"`）。プラグインは`produces: [:reachability_references]`を宣言し、`#prepare`から`{name:, role:}`の`Array<Hash>`を公開します:

```ruby
manifest(id: "factorybot", version: "0.3.0",
         produces: [:reachability_references])

def prepare(services)
  services.fact_store.publish(plugin_id: manifest.id, name: :reachability_references,
                              value: [{ name: "Admin::User", role: :test }])
end
```

- `name`はルートと同様に検証されます;`role`は`:production`、`:test`、`:task`、または`:config`でなければなりません（MUST）（未認識のロールはエントリーを落とします; Stringキー/ロールを受理）。
- **ルートvs参照:**外部からのフレームワーク呼び出し → `:reachability_roots`;定数ノードなしでクラスを名指すコード → `:reachability_references`。どちらも`#prepare`エラーや不正ペイロードではフェイルソフトします。

#### 引数リテラルの抽出 ── `Source::Literals`

`Rigor::Source::Literals`（`module_function`、`SOURCE_LITERALS_SINGLETON`経由でドリフト固定済み、[`public-api.md`](../public-api/)の「`Rigor::Source::*`は内部」ルールから免除）は`#unescaped`を使ってリテラル`:sym` / `"str"`引数を抽出します（その他/nilノード、および自身のエンコーディングで不正なバイト列を含むリテラルには`nil`を返します）。名前はそのファイルのエンコーディングを保持するため、そこでそれを綴る`call_node.name`と等しくなります。`Diagnostic`はメッセージをUTF-8に変換しますが、複数ファイルの名前を結合したり独自の非ASCIIテキストを追加したりするプラグインは、先にそれらを変換しなければなりません:

| 受理 | → `Symbol` | → `String` |
| --- | --- | --- |
| `:sym`のみ | `.symbol(node)` | `.symbol_name(node)` |
| `:sym`または`"str"` | `.symbol_or_string(node)` | `.symbol_or_string_name(node)` |

- `.symbol_named?(node, name)` ── `node`が`#unescaped == name`の`SymbolNode`である場合に限り`true`（`"str"`にはマッチしません）。
- `.symbol_arguments(call_node)` → `Array[Symbol]` ── すべてのリテラルSymbol/String位置引数を順に（なければ`[]`）。
- `.symbol_arg(call_node, index)` → `Symbol?` ── 位置`index`のリテラル、または`nil`。

#### 戻り値型とナローイングの貢献 ── `dynamic_return` / `narrowing_facts`（ADR-37スライス2）

削除された`#flow_contribution_for`フックを置き換えます（ADR-52 WD3で削除;定義するとロード時に`ArgumentError`を送出）。

##### `dynamic_return(receivers:, methods:, file_methods:) { |call_node, scope| Type | nil }`

- **ゲート（少なくとも1つ必須;ゲートなしのルールはロード時に拒否）:**
  - `receivers:` ── クラス名の空でない`Array`、または`#prepare`後に実行ごとに1回解決される`-> { … }`呼び出し可能オブジェクト（ADR-52スライス3）。`Environment#class_ordering`およびレシーバー**種別**（`#701`）経由でマッチ: `"Widget"`はインスタンスレシーバー（`Type::Nominal[Widget]`、`Type::Result`、`Type::Maybe`）にマッチ; `"singleton(Widget)"`は`Type::Singleton[Widget]`にマッチ。閉じられていない`singleton(`はロード時に拒否。
  - `methods:` ── `call_node.name`でゲーティングするSymbol/String名の`Array`または実行時呼び出し可能オブジェクト（ADR-52スライス4）。
  - `file_methods:` ── `path`を受け取り`(rule, path)`ごとにメモ化される呼び出し可能オブジェクト（ADR-52スライス5a）;`methods:`を置き換えます。
- **ディスパッチと無名ノード:**静的`methods:`を持たないルールは無名ノード（`&:sym`、複合書き込み、`#2717`）も受け取ります;`methods:`/`file_methods:`ルールは後のルールが実行されるようそれらを辞退します（`#2764`）。最初の非`nil`回答が勝ちます。エンジンは`#dynamic_return_answer(call_node:, scope:, receiver_type:)`を呼び出します（`#dynamic_return_type`は型にアンラップ）。
- **ゲートのみのクエリ（`#3597`）:** `#dynamic_return_admits?(call_node:, scope:, receiver_type:)`はブロックを実行せずにいずれかのルールのゲートが呼び出しを許容するかチェックします（例外を送出するゲートは許容）。インターフェース必須メソッドのために`call.argument-type-mismatch`が使用;プラグインはこれをオーバーライドしてはなりません（MUST NOT）。
- **楽観的nilフリー回答（`#3322`）:** `optimistic_nil_free(type)`（`Plugin::OptimisticReturn`）を返すと、`Prism::CallNode`サイトを`type`として型付けし`OptimisticOrigin::PLUGIN_NIL_FREE`をマークするため、確実性コンシューマーは定数畳み込みを辞退しつつ（`%a{implicitly-returns-nil}`と同様）、`rigor sig-gen`が`| nil`を追加しないようにします。`nil`のラップは辞退;非`CallNode`サイトは素の`type`を受け取ります。
- **二項演算子:** `a + b`は`Prism::CallNode`（`:+`）としてパースされここにディスパッチされます; Rubyは`1 + money`を`Integer`上でディスパッチするため、`["Money"]`ルールはそこで発火しない点に注意（ADR-42）。
- **優先順位と`call.undefined-method`抑制（`#700`、`#653`）:** `MethodDispatcher#resolve_site`は`RbsDispatch`より先に`PluginContribution.try_dispatch`（`FlowContribution::Merger.merge`経由で交差）を参照します;非`nil`回答はRBS戻り値を黙って置き換え（`overrides_rbs: "<reason>"`が意図的なオーバーライドを文書化、`#1413`）、`Scope#plugin_typed_calls`に呼び出しサイトを記録して`CheckRules`が呼び出しサイトごとに`call.undefined-method`を抑制するようにします。`call.wrong-arity`と`call.argument-type-mismatch`は引き続き共存するRBSシグネチャに対して検証されます。

##### `narrowing_facts(methods:) { |call_node, scope| facts | nil }`

- `methods:`内の`call_node.name`でゲートされた戻り値後ナローイングファクトで、`#narrowing_facts_for(call_node:, scope:)`経由で呼び出されます（ADR-80で`type_specifier`から改名;旧動詞/リーダーは0.3.0で削除）。

#### 合成されたメンバーの列挙 ── `#declared_members`（ADR-113 WD4、[#1082](https://github.com/rigortype/rigor/issues/1082)）

`rigor lens`が呼び出すクラスごとの列挙フック（`check`のホットパスでは決して呼ばれない;デフォルト`[]`）。`Array<{ name: String, kind: Symbol, type: Rigor::Type | nil }>`を返します。意図的に動的なメンバーには`Rigor::Type::Combinator.untyped`（`Dynamic[top]`）を報告してください（`nil`「回答なし」とは区別）。`#prepare`状態を読み取ることができます。

#### 機械可読なケイパビリティカタログ ── `rigor plugins --capabilities`（ADR-37スライス3）

**ロード済み**プラグインの宣言的ゲートを出力します。`--format json`使用時:

```json
{
  "schema_version": 1,
  "mode": "capabilities",
  "configuration": "<path to .rigor.yml, or null>",
  "capabilities": [
    {
      "id": "<plugin id>",
      "gem": "<gem name>",
      "version": "<plugin version>",
      "node_rule_types": ["<Prism node class name>", "..."],
      "dynamic_return_receivers": ["<receiver class name>", "..."],
      "narrowing_facts_methods": ["<method name>", "..."],
      "produces": ["<fact id>", "..."],
      "consumes": ["<plugin_id/fact_name>", "..."]
    }
  ]
}
```

### ターゲットライブラリ呼び出し ── `Plugin::Inflector` / `Plugin::Isolation` / `Plugin::Box`（ADR-39）

プラグインが信頼済みターゲットライブラリの純粋で許可リスト入りのメソッドを再実装せずに呼び出せるようにします（解析対象アプリケーションコードの実行禁止というADR-2の規約を緩和することなく）。

- **`Rigor::Plugin::Inflector`:** `underscore`、`camelize`、`singularize`、`pluralize`、`classify`（`ALLOWED_METHODS`）を`ActiveSupport::Inflector`に委譲します。`tableize`は`::` → `_`を伴って`underscore`/`pluralize`を合成します（`rigor-activerecord`などの呼び出し元は先にdemodulizeします）。到達不能時は例外を送出します（近似なし）。
- **`Rigor::Plugin::Isolation`:** `RIGOR_PLUGIN_ISOLATION`環境変数（優先）または`.rigor.yml`の`plugins_isolation:`で選択される3つのバックエンド上の`call(feature:, receiver:, method:, args:)`（`plugins_isolation: ruby_box`は`ConfigurationError`を送出、`#911`）:
  - `process`（デフォルト）: Marshalパイプ上のプロセスごとの単一永続forkワーカー（`owner_pid`で追跡され、pidごとの`Mutex`で直列化）。forkされた子プロセスは継承したパイプ端を閉じて自身のワーカーをスポーンし、ワーカークラッシュは封じ込められ、reapされて再スポーンされます。`fork`が使えない環境では`none`にフォールバック。
  - `none`: 直接インプロセス呼び出し。
  - `ruby_box`: `Ruby::Box`（`Rigor::Plugin::Box`、`exe/rigor`が`RUBY_BOX=1`で再exec）内で実行。実験的。
- **`Rigor::Plugin::BoxProbe`:** `ruby_box`再execの前（または`RUBY_BOX`がすでに有効な場合）に、子Ruby（`RUBY_BOX=1`、空の`RUBYOPT`、`DEADLINE_SECONDS` = 10秒）でRuby Bug #22260再現コードを実行します。シグナルクラッシュまたは失敗時はstderrに通知（`$stderr.puts`）を書き、`ruby_box`/`RUBY_BOX`を剥がしてフォールバック/再execします（ループ防止のため`RIGOR_BOX_PROBED`を使用）。pass/crash-signal/inactive判定をRubyバージョン/パッチレベル/リビジョン/記述、実行ファイルパス、プローブスクリプトでキー付けして`$XDG_CACHE_HOME/rigor/ruby-box-probe/`（または`$HOME/.cache/rigor/ruby-box-probe/`、相対/空なら無効）にキャッシュします。
- **`Rigor::Plugin::Box`:** `Ruby::Box`ラッパー（`enabled?` / `require_feature` / `eval`）。

### `Rigor::Plugin::Manifest`

1つのプラグインのアイデンティティを記述する凍結値オブジェクト。

**コアフィールド:**

| フィールド | 型 | 目的 |
| --- | --- | --- |
| `id` | `/\A[a-z][a-z0-9._-]*\z/`に一致する`String` | 安定した識別子;`PluginEntry#id`および`plugin.<id>.<rule>`プレフィックスとして使用。 |
| `version` | 空でない`String` | プラグインバージョン;キャッシュ無効化のため`PluginEntry#version`に入る。 |
| `description` | `String?` | 人間が読めるサマリー。 |
| `config_schema` | `{ String => Symbol \| { kind:, default: } }` | 受け付けられる設定キーを種別（`:string`、`:boolean`、`:integer`、`:array`、`:hash`、`:any`）および任意のデフォルトへマップ（ADR-40）。 |

**任意の拡張フィールド:**

| フィールド | 型 | 目的 |
| --- | --- | --- |
| `target_gems` | `Array<String>` | モデル化される`Gemfile.lock` gem名（ADR-96 WD1）。ロックファイル`DEPENDENCIES` + `UMBRELLA_GEMS`に対する`rigor doctor` / `rigor skill describe`アドバイザリ用に`Plugin::BundledCatalog`（IDごとに1エントリー、`plugins/`優先、`#982`）が読み取る。空配列 = gemをモデル化しない。 |
| `produces` | `Array<Symbol>` | 公開されるクロスプラグインファクト（ADR-9）。 |
| `consumes` | `Array<Consumption>` | 読み取られるクロスプラグインファクト（`{ plugin_id:, name:, optional: }`）;トポロジカルロード順を駆動（ADR-9）。 |
| `signature_paths` | `Array<String>` | 環境にマージされるプラグインgemルート相対のRBSディレクトリ（ADR-25）。パラメータリストはここで宣言されたクラスとして型付けされた任意のサブクラスのオーバーライドを許容しなければならない。 |
| `owns_receivers` | `Array<String>` | ディスパッチルーティング用に所有されるレシーバークラス名。 |
| `rbs_complete_extends` | `Array<String>` | RBS*インスタンス*サーフェスが完全に宣言されたモジュール（`#1097`）;`extend M`シングルトン呼び出しと`Environment#singleton_extended_modules`スーパークラスを解決。より近いソース`def self.x`にシャドウされる（`Scope#singleton_def_shadows_call?` + `discovered_deferred_ranges`）。 |
| `rbs_complete_ancestors` | `Array<String>` | RBSサーフェスが完全に宣言されたクラス（ADR-43 WD4）;サブクラスをRBS既知とマークせずにRubyソースサブクラス呼び出しと非`initialize`オーバーライドパラメータ（`#2681`）を橋渡し（サブクラス上で`call.undefined-method`/`wrong-arity`/`argument-type-mismatch`はオフのまま）。より近いソース`def`にシャドウされる。 |
| `open_receivers` | `Array<String>` | 非有界サーフェスレシーバークラス（ADR-26）;`call.undefined-method`から除外され、継承メソッドに対する`call.wrong-arity`/`argument-type-mismatch`からも除外。`RbsLoader#synthesized_type_names`および`CheckRules::ReceiverPredicates::GEM_OVERLAY_OPEN_RECEIVERS`（`gem_overlay_loaded?`がactivesupportオーバーレイまたは双子`sig/`のロードを確認したとき、`#632`、`#672`、`#2857`）からも供給。 |
| `type_node_resolvers` | `Array` | `Plugin::TypeNodeResolver`インスタンス（ADR-13）。 |
| `protocol_contracts` | `Array<ProtocolContract>` | パススコープの振る舞い契約（`path_glob`、`method_name`、`singleton`、パラメータ/戻り値型、`severity`; ADR-28）。 |
| `source_rbs_synthesizer` | `#call(path) -> String?` | 環境構築時にソースファイルからRBSを合成（ADR-32）。未アノテーションの戻り値は`%a{rigor:v1:inferred-return}`を使用しなければならない（MUST）（ADR-93 WD6）。ファイルバイト列、プラグイン設定、およびエンジンの純粋関数でなければならず、`#prepare`なしでマニフェスト上で宣言される（`#1536`）。 |
| `block_as_methods`、`heredoc_templates`、`trait_registries` | `Array<Plugin::Macro::*>` | ADR-16マクロ/DSL展開ティア（A / C / B）; [`macro-substrate.md`](../macro-substrate/)参照。 |
| `template_globs` | `Array<String>` | `#template_units_for_file`用のプロジェクト相対glob（`#392`）。絶対globと`..`はマニフェスト構築時に送出。 |
| `nested_class_templates` | `Array<Plugin::Macro::NestedClassTemplate>` | enum形状のネストサブクラス発行（`variant <Const>, <Type>`、ADR-36）; [`macro-substrate.md`](../macro-substrate/)参照。 |
| `hkt_registrations`、`hkt_definitions` | `Array` | 軽量HKT型関数登録（ADR-20）。 |
| `additional_initializers` | `Array<AdditionalInitializer>` | `ScopeIndexer`のnilゲート用にivar状態をシードする`{ receiver_constraint:, methods:, block_methods: }`（少なくとも1つ非空）（ADR-38）。 |
| `per_invocation_classes` | `Array<String>` | そのインスタンスが呼び出しごとに1つのアクションを提供するクラス（ADR-125）;先頭`::`は落とされる。 |
| `per_invocation_non_action_macros` | `Array<Symbol>` | このマニフェストの`per_invocation_classes`に対する非アクションpublicメソッドを名指すクラス本体マクロ（`per_invocation_classes`が空なら拒否）。 |
| `effect_root` | `String?`（`/\A[a-z][a-z0-9]*(?:-[a-z0-9]+)*\z/`） | エフェクトラベルルート（ADR-103 WD2）;ファーストパーティバンドルプラグインのみ。 |
| `effect_labels` | `Array<String>` | 実行の語彙に登録されるエフェクトラベル（ADR-103 WD2）。 |
| `effect_attributions` | `Array<EffectAttribution>` | フレームワーク呼び出しエフェクト境界（ADR-103 WD6 / WD10）。 |
| `effect_edges` | `Array<EffectEdge>` | 合成フレームワーク呼び出しグラフエッジ（ADR-103 WD10）。 |
| `effect_entry_points` | `Array<EffectEntryPoints>` | 名前付き`effects.snapshot.reach:`プリセット（ADR-103 WD14）。 |
| `effect_ancestry` | `Array<EffectAncestry>` | 暗黙的フレームワーク祖先エッジ（ADR-103 WD17）;ファーストパーティバンドルプラグインのみ。 |

`#validate_config(config)`はエラー文字列の配列を返します（非空は`LoadError`になります）。

#### 呼び出しごとのクラス ── `per_invocation_classes` / `per_invocation_non_action_macros`（[ADR-125](../../adr/125-per-invocation-classes/)、`#575`）

- クラスのインスタンス`Scope::ResolutionChain`が宣言された`per_invocation_classes`名を含む場合、そのクラスは*呼び出しごと（per-invocation）*です（プロジェクト祖先は名前で;外部スーパークラスは最初の既知環境スペリング、またはプロジェクトクラスが共有しない場合はリテラル名経由;打ち切り/曖昧チェーンは除外）。
- *アクション*とは、同じクラス本体およびファイル内のレシーバーなし/`self.`呼び出し上のどの`per_invocation_non_action_macros:`リテラルSymbol/Stringまたはインライン`def`引数でも名指されないpublicメソッド（`initialize`と未決着の可視性を除く）です。
- `def.ivar-write-mismatch`は、クラス内のそのivarのすべての競合する非nil具象クラス書き込みが異なる名前のアクションに置かれている場合、アクション内の乖離した書き込み`W`を差し控えます。

#### エフェクト貢献 ── `effect_root` / `effect_labels` / `effect_attributions` / `effect_edges` / `effect_entry_points` / `effect_ancestry`（[ADR-103](../../adr/103-effect-labels/)、`#387`）

6つのフィールドすべてがプロセスごとに1回`Rigor::Effects::PluginFacts`にコンパイルされる深く凍結されたMarshalクリーンな値オブジェクトを保持します（エフェクトスキャンではプラグインコードを実行しません、WD13）。

- **オフ時のコスト:** `Plugin::Registry#effect_contributions`は遅延であり、`effects: false`の下では決して呼ばれません。
- **チャネル選択:**
  - プラグインがRBSシグネチャを出荷する（または`open_receivers:`クラス上で`-> untyped`を宣言できる）場合は、`signature_paths:`で`%a{rigor:v1:effect …}` / `%a{pure}`を使用します。
  - 動的/アプリごとのメソッド（`find_by_*`、スコープ、関連付けリーダー）や未シグネチャのクラスには`effect_attributions:`を使用します。1つのメソッドを両方のチャネルに入れないでください。
  - 境界とパラメータリストは、宣言クラスとして型付けされたすべての実行時サブクラスをカバーしなければなりません（例: `CollectionProxy#build`の`writes-this`と`delete_all(dependent = nil)`をカバーする`ActiveRecord::Relation`）。
  - 境界はあらゆるパス上のすべての直接的な`io.db.read`/`io.db.write`を名指します（スキーマリフレクションとモデルコールバック/バリデータを除く）;暗黙的トランザクション上の`io.db.transaction`はまだ必須ではありません。
- **`EffectAttribution`:** `Rigor::Plugin::EffectAttribution.new(receiver:, method:, labels:, why:, singleton: false, narrow: nil, discharge: false, within: nil, on_result: false, taint: nil, callee: nil, callee_fallbacks: nil, responds: false)`。
  - `why:`は必須かつ非空です。`labels:`は呼び出しを記述します（暗黙的self/呼び出し元所有状態には`writes-this`;リクエスト/プロセス状態には`writes-global.*`;ユニットルールでのみ空）。
  - `receiver:`はクラス名（RBSではなく`discovered_superclasses`経由）、レシーバー式パス（`"Rails.cache"`）、またはselfパス（`"self.session"`、`within:`が必要）でマッチします。`on_result: true`はそのクラスへの呼び出しの戻り値上の呼び出しにマッチします。
  - `narrow:`は`Rigor::Effects::Narrowing`ハンドラを名指します。`taint:`は`template-not-analysed`または`opaque-callable`に制限されます。
  - `callee:`は呼び出しリテラル、オーナークラス、およびユニットキーのみを読み取る`Rigor::Effects::CalleeRule`（`rails_render`、`rails_render_partial`、`rails_implicit_render`）を名指します;未解決のターゲットはプロパゲータ上に`taint_if_unresolved`をシードします。
  - `callee_fallbacks:`（`#1065`）はセレクタ → 順序付きフォールバックセレクタをマップします（継承されたフォーマットに対してのみ`rails_render_partial`が参照;`Analysis::TemplateUnits#declined_unit_keys`で停止）。
  - `responds: true`はレスポンス終端呼び出しをマークし、暗黙的レンダーのユニットルールがトップレベルで引き下がるようにします（分岐、rescue節、`respond_to`/`respond_with`以外のブロック/ラムダ、`Effects::Visibility`経由の`private`/`protected`、ネスト`def`、およびシングルトンメソッドは無視）。
- **ディスカージとファーストパーティの立場:** `FirstParty.bundled?(id)`（`plugins/rigor-<id>`から導出）は`effect_root:`、`discharge: true`、および`effect_ancestry:`（`EffectAncestry.new(child:, parent:, why:)`）を付与します。サードパーティプラグインでは`effect_root:`/`discharge:`/`effect_ancestry:`が`PluginFacts#warnings`上の警告とともに降格されます（`Registry::OwnershipError`は未宣言ルートを落とします）。すべてのプラグインラベルは`proven`ではなく**declared**レーンに入ります。
- **`EffectEdge`:** `Rigor::Plugin::EffectEdge.new(receiver:, target:, why:, method: nil, singleton: false)`であり、閉じた`target:` enum（`:activerecord_callbacks`、`:perform_now`、`:mailer_body`）を持ち、`Rigor::Effects::FrameworkUnits`として実体化されます（`perform_later` → `perform`は`queue_adapter = :inline`のときのみ出力）。
- **`EffectEntryPoints`:** `Rigor::Plugin::EffectEntryPoints.new(name:, globs:, why: "")`、`effects.snapshot.reach:`用に`Rigor::Effects::EntryPoints`に登録されます。
- **キャッシュ同一性:** `PluginFacts#digest`は`Effects::Identity`に加わります。`--incremental`エフェクトスナップショットはロード境界をまたいでプラグイン盲目です（[`effect-summaries.md`](../effect-summaries/)参照）。

#### 宣言された設定デフォルト ── `config_schema` `{ kind:, default: }`（ADR-40）

- `config_schema`は素の種別（`:string`）または`{ kind:, default: }`を受け付けます。
- `Manifest#config_schema`は`{ String => Symbol }`のままです;`Manifest#config_defaults`はデフォルトを持つキーの凍結された`{ String => value }`を公開します。
- 宣言されたデフォルトはマニフェスト構築時に`kind:`に対して検証されます（不一致で`ArgumentError`）。
- `Plugin::Base#initialize`は`manifest.config_defaults.merge(user_config)`（凍結）をマージするため、ユーザー設定が勝ちます。`config_defaults`はキャッシュキーではなく`Manifest#to_h`/`#==`/`#hash`に関与します。

### `Rigor::Plugin::TypeNodeResolver`（ADR-13）

カスタムRBS::Extended `%a{rigor:v1:…}`型語彙リゾルバの基底クラス（`Manifest`上の`type_node_resolvers:`）。

- `#resolve(node, scope) -> Rigor::Type::Base | nil`をオーバーライドします（`node`は`TypeNode::Identifier`または`TypeNode::Generic`; `scope`は`TypeNode::NameScope`;フォールスルーするには`nil`を返す）。
- エンジンは登録順（`Registry#type_node_resolvers`）にリゾルバを`Rigor::TypeNode::ResolverChain`へ集約します（空のときは短絡）。リゾルバはステートレスかつ再入可能であるべきです（SHOULD）。

### `Rigor::Plugin::Services`

`#initialize`、`#init`、および`#prepare`に渡される凍結DIコンテナ:

| サービス | 型 |
| --- | --- |
| `reflection` | `Rigor::Reflection`（モジュール）。 |
| `type` | `Rigor::Type::Combinator`（モジュール）。 |
| `configuration` | `Rigor::Configuration`（読み取り専用プロジェクト設定）。 |
| `cache_store` | `Rigor::Cache::Store`または`nil`。 |
| `trust_policy` | `Rigor::Plugin::TrustPolicy`（[`plugin-trust.md`](../plugin-trust/)）。 |
| `fact_store` | `Rigor::Plugin::FactStore`（実行ごとのクロスプラグインファクトストア、ADR-9）。 |

### `Rigor::Plugin::Registry`

`Loader.load`が返し、`Analysis::Runner#plugin_registry`として公開される読み取り専用スナップショット（`Registry::EMPTY`は凍結された空シングルトン）。

| メソッド | 戻り値 |
| --- | --- |
| `#plugins` | 決定論的順序のロード済み`Rigor::Plugin::Base`インスタンス。 |
| `#ids` | `#plugins`と並行するマニフェストIDの`Array<String>`。 |
| `#find(id)` | IDによるルックアップ;不在時は`nil`。 |
| `#load_errors` | ロードとレジストリ構築からの`Array<Rigor::Plugin::LoadError>`。 |
| `#empty?` / `#any_load_errors?` | 述語。 |

### `Rigor::Plugin::LoadError`

`plugin_ref`、`cause_class`、および`resolved_path`（`require`が即座に失敗した場合は`nil`）を運ぶローダー失敗用のパブリック例外。

## 内部サーフェス（パブリックではない）

- `Rigor::Plugin::Loader` ── 内部基盤;エントリーポイントは`Loader.load(configuration:, services:, requirer:, feature_resolver:)`。

## `.rigor.yml`のプラグインエントリー

```yaml
plugins:
  - rigor-activerecord                  # bare gem name
  - gem: rigor-rspec
    id: rspec                           # required only when gem registers > 1 plugin
    config:
      include_specs: true
  - gem: rigor-rbs-inline
    enabled: false                      # opts entry out without requiring gem (ADR-93 WD3)
```

`Configuration#plugins`はすべてのエントリーを正規化します;`enabled:`のデフォルトは`true`です。

## ロード順序

エントリーは`.rigor.yml`順にロードされます。複数クラスを登録するgemは`id:`を要求します（そうでなければ`LoadError`）;エントリー間で重複するIDは`LoadError`を送出します。

## バンドルプラグイン解決（[ADR-93](../../adr/93-default-rbs-inline-ingestion/) WD5）

`<engine root>/plugins/<gem>/lib/<gem>.rb`が存在する場合、ローダーは**絶対パス**でそれを`require`し、`<engine root>/plugins/*/lib`を`$LOAD_PATH`の先頭に追加してバンドル版が古いインストール済みgemに勝つようにします（`#194`）。トリミングされたシングルバイナリパッケージ（ADR-27）は素のgem名`require`にフォールバックします。`rigor doctor`はエンジンツリー外で解決されたバンドルプラグインをフラグ付けします。

## 失敗隔離（ADR-2 §「プラグインの信頼とI/Oポリシー」準拠）

各プラグインは独立してロードされます;レジストリ構築は同じ隔離下で各`#manifest`を読み取ります（例外を送出する`#manifest`は構築時集約に何も寄与せず、プラグインクラスを名指す`LoadError`を追加します）。`Analysis::Runner#run`は各`LoadError`を`:error` `Diagnostic`（`path:`はロードされた設定ファイルまたは`.rigor.yml` `#2742`、`line: 1`、`column: 1`、`source_family: :plugin_loader`、`rule: "load-error"`、`resolved_path`が存在するとき`message:`に` (loaded from <path>)`を付加）として表面化し、残りのプラグインで実行を継続します。

## 並行性と値オブジェクトの共有可能性（ADR-15）

出荷されているワーカープールはforkされた永続ワーカーを使用しますが（Ractorプールは先送り）、プラグイン契約はより厳格なRactor境界を対象としています:

- **深く凍結され`Ractor.shareable?`なマニフェスト:** `Manifest`およびすべてのネストされたキャリア（`Macro::*`、`ProtocolContract`、`AdditionalInitializer`、`Consumption`、`TypeNodeResolver`、`source_rbs_synthesizer`）は構築時に深く凍結され`Ractor.shareable?`でなければなりません（MUST）。
- **`Blueprint`経由のワーカーごとのプラグインインスタンス:** `Rigor::Plugin::Blueprint`（凍結、`Ractor.shareable?`）はプラグインクラス定数パス`String`とディープコピーされた共有可能`config`を運びます。各ワーカーは`WorkerSession`起動時に`Blueprint#materialize(services:)`（`const_get` → `new` → `#init`）を呼び出して自身のインスタンス上で`#prepare(services)`を実行し、ワーカーごとに`fact_store`を再構築します。可変なプラグイン状態がワーカー境界を越えることは決してありません。
- **文書化された例外:** `Environment::Reflection`（`Rigor::Reflection`の背後にある内部キャリア）は凍結されていますが`Ractor.shareable?`ではないため（`RBS::Location`オブジェクトを保持、ADR-15 WD6）、`Cache::Store`からワーカーごとに再構築されます。
