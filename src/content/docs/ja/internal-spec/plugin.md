---
title: "プラグインの登録と読み込み"
description: "rigortype/rigor docs/internal-spec/plugin.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/plugin.md"
sourcePath: "docs/internal-spec/plugin.md"
sourceSha: "95fbe6aa7b3a4a7d9fccb2595e7ea850b92ef19ce5d0fb503897f272d7bec184"
sourceCommit: "6b7e150f81a6c5522247d3e508691f04cc042122"
sourceDate: "2026-11-15T09:50:10+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス：**規範的**。プラグイン作成者がプラグインの**登録**・**マニフェスト宣言**・`Analysis::Runner`による**ロード**・ADR-37の狭いプロトコルを通じた**貢献**に関して使用するパブリックサーフェス（surface）を固定します。創成期の貢献プロトコル（動的返却・型指定・動的リフレクション）はすべて`0.1.x`サイクルを通じて着地しました;`dynamic_return` / `narrowing_facts`は下記で仕様化され、`flow_contribution_for`はADR-52 WD3で除去されました。

拘束力のある設計サーフェスは[ADR-2](../../adr/2-extension-api/)です；v0.1.0の準備状況マップは[`docs/design/20260505-v0.1.0-readiness.md`](../../design/20260505-v0.1.0-readiness/)にあります。この仕様がADR-2と矛盾する場合、ADRが優先されます。

## パブリックネームスペース（ドリフト固定済み）

以下のパブリックネームスペースのうち、`Rigor::Plugin`、`Rigor::Plugin::Base`、`Rigor::Plugin::Manifest`、`Rigor::Plugin::TypeNodeResolver`、`Rigor::Plugin::Services`、および`Rigor::Plugin::Registry`は[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)によってロックされています。固定されたネームスペースのシグネチャの変更は、同じコミットで対応する`PublicApiDriftSnapshots::*`定数を更新します。（`Plugin::Inflector`、`Plugin::Isolation`、`Plugin::Box`、`Plugin::BoxProbe`、`LoadError`、`NodeContext`、`ProtocolContract`、`AdditionalInitializer`、`FirstParty`、`BundledCatalog`、および`Effect*`値オブジェクトは`public_api_drift_spec.rb`に含まれません。）

### `Rigor::Plugin`

プラグイン登録のモジュールレベルエントリー。

| メソッド | 目的 |
| --- | --- |
| `Rigor::Plugin.register(plugin_class)` | プラグインgemがロード時に`Rigor::Plugin::Base`サブクラスをアドバタイズするために呼び出す。 |
| `Rigor::Plugin.registered_for(id)` | マニフェストidによるローダー側のルックアップ。 |
| `Rigor::Plugin.registered` | 凍結された`{ id => class }`スナップショット。 |
| `Rigor::Plugin.unregister!(id = nil)` | テスト専用リセット。プラグイン契約（contract）はgem作成者にこれを呼び出すことを要求しない。レジストリを空にするが、`require`を取り消すことはできないためローダーのgem→idメモは保持する。 |

レジストリはプロセスグローバルでmutexガードされています。同じクラスを2回登録することはno-opです；同じidで異なるクラスを登録すると`Rigor::Plugin::LoadError`が発生するため、2つのプラグインが互いをサイレントに上書きすることはできません。

`require`はプロセスごとに1回だけプラグインgemの本体を実行するため、同じ裸名（bare-name）エントリーの2回目のロードでは新規登録が何も見えません。代わりにローダーはプロセスグローバルなメモからgemのプラグインを復元します。つまり、ローダーを通じたgemの初回ロードで登録されたクラス、またはローダー実行前にgemが直接`require`された場合はそのgemの`lib/`ディレクトリ配下で定義された登録済みクラスです。gemのファイルがロードされる際、その後に`unregister!`でドロップされていた場合でもローダーがそれらのクラスを再登録するため、裸名または`id:`エントリーはプロセス内のどのロードでも同じように解決されます（[#3639](https://github.com/rigortype/rigor/issues/3639)）。`Rigor::Plugin.record_gem_registration`、`ids_for_gem`、`restore_gem_registration`はこのメモのローダー側の機能であり、プラグインAPIではありません。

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

クラスレベルの`manifest(**fields)`はクラス定義時に一度マニフェストを宣言します；引数なしで呼び出すと、キャッシュされた`Manifest`を返します。インスタンスレベルの`manifest`はクラスに委譲します。

`#initialize(services:, config: {})`は注入されたサービスと、マニフェストの宣言されたデフォルトをその**下に**マージしたユーザーのconfigの凍結コピーを格納します（下記の_宣言されたconfigデフォルト_を参照）。`#init(services)`はプラグインがサービスコンテナから状態を接続するために使用するオーバーライドフックで、デフォルト実装はno-opです。

`Base`の完全なサーフェスはRBS（[`sig/rigor/plugin/base.rbs`](https://github.com/rigortype/rigor/blob/master/sig/rigor/plugin/base.rbs)）で宣言され、**自己チェック**されます。すなわちバンドルされたプラグイン／サンプルlibツリーが`rigor check`（`make verify`とCIにチェーンされた`make check-plugins`ゲート）を通ります。プラグインの部分型が継承する契約呼び出し（`manifest.…`・`io_boundary.…`）を`Base`のRBSに対して解決する[ADR-43](../../adr/43-rbs-complete-ancestor-resolution/)のRBS完全祖先解決と組み合わせることで、契約サーフェスを誤用するプラグイン（契約が宣言しないメソッドや、名前変更されたヘルパーを呼ぶプラグイン）は`call.undefined-method`でビルドを失敗させます。補完的な構造スペック（[`spec/integration/plugin_contract_conformance_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/integration/plugin_contract_conformance_spec.rb)）がもう半分をカバーします。すなわち各フックのオーバーライド（`init` / `prepare` / `diagnostics_for_file`）はエンジンの呼び出しでMUST呼び出し可能であり続けます ── エンジンが供給するパラメータを落とすナローイングオーバーライドは失敗します（パラメータ／アリティのリスコフ互換性、ADR-5）。

`#diagnostics_for_file(path:, scope:, root:)`（スライス5）は**ファイル全体**の診断フックです。デフォルトは空の配列を返します。プラグイン作成者はこれをオーバーライドして`root`（解析された`Prism::Node`）を自分で走査し、`Rigor::Analysis::Diagnostic`行の配列を返してもよい（MAY）ですが、ノードスコープのチェックに推奨されるサーフェスは`node_rule`（下記）であり、これはエンジンに走査を所有させます。`#diagnostics_for_file`は真にファイルスコープな診断——単一のロードエラー行、または解析済みファイル全体を一度に必要とするチェック——のために予約されています。ランナーはADR-7 §「スライス5-B」に従って返されたすべての診断を`source_family: "plugin.<manifest.id>"`で再スタンプするため、プラグイン作成者が誤って別のプラグインのidで公開することはありません。フック内のプラグイン例外は`rigor check`をクラッシュさせるのではなく、`:plugin_loader`の`runtime-error`診断として隔離されます。

#### プロジェクトグローバルな開示 — `#disclose_once`（[#1051](https://github.com/rigortype/rigor/issues/1051)）

`#disclose_once(key, message:, severity: :info, rule: "load-error")`は、**実行スコープ（run-scoped）**の放出チャネルです：ファイルの行についてではなく、実行の**入力**に関する通知です。正準的なケースはデグレードの開示（「`db/schema.rb`が存在しないため、カラムチェックはオフです」）です。

このメソッドは登録を行うものであり、行を返すわけではありません。プラグイン作者は任意のフックから呼び出してよい（MAY）（ファイルが読み取られる前にプロジェクトについて判明している事実を開示するのが通例であるため、通常は`#prepare`から呼び出します。`#diagnostics_for_file`や`node_rule`ブロックからの呼び出しも許可されています）。どの場合も`nil`を返します。エンジンは解析後に登録を収集し、**`(plugin id, key)`によって重複を排除し**、残ったペアごとに1行を放出します。`key`は安定した`#to_s`を持つ任意のオブジェクトです。ユーザーに表示されることはないため、プラグインインスタンス間で変動するものを補間してはなりません（MUST NOT）。行には、他のすべてのプラグイン放出行と同様に`source_family: "plugin.<manifest.id>"`がスタンプされます。

**2つの特性が拘束力を持ちます**。

*実行ごとに正確に1回。*重複排除は親プロセスにおいて、コーディネーター側のレジストリとすべてのプールワーカーのテーブルの結合に対して行われます：pre-forkの`WorkerSession`の登録（したがって`#prepare`中に登録された任意のもの）、各フォーク子プロセスの`disclosures:`ペイロードスロット、および各Ractorワーカーの`:done`メッセージです。したがって、実行は`--workers 0`と`--workers N`の下で同じ開示の多重集合を放出します。

1つの例外がRactorバックエンドのみに存在します（デフォルトではオフであり、現在実行を完了することすらできません ── [#1055](https://github.com/rigortype/rigor/issues/1055)を参照）：ワーカーが死亡すると、`PoolCoordinator#reanalyze_degraded_in_process`は`WorkerSession`のないベアな環境上でそのスライスを再実行し、プールモードではコーディネーター側のレジストリ上で`#prepare`が実行されないため、そのワーカーが`#prepare`から登録した開示はワーカーとともに失われます。`#diagnostics_for_file`から登録されたものは存続します。再解析によって収集側が読み取るコーディネーター側のプラグインインスタンスが実行されるためです。フォークバックエンドにはそのようなギャップはありません：そのデグレードは親セッション上で再解析され、それを排出します。

*読み込まれた設定ファイルの`1:1`に位置付けられる* ── ファイルが読み込まれなかった場合は`.rigor.yml`、読み込まれた場合は`.rigor.dist.yml`または`--config`パス（#2742）。最初に解析されたファイルではありません。開示には正しくなり得るソース位置が存在せず、設定ファイルこそが通知の対象である入力をユーザーが宣言した場所だからです ── プラグインのロードエラー、`#prepare`の例外、および`plugin_trust.read-refused`がすでに使用しているのと同じ位置です。そこにピン留めすることは、#1051が提起した問題も解決します：プロジェクトグローバルな開示が合成されたテンプレートユニットのパス（`.erb`、[#393](https://github.com/rigortype/rigor/issues/393)）に着地することは決してなく、そのビューに関する主張として読まれてしまうのを防ぎます。

したがって、既存の開示をこのチャネルに移行することは**ベースラインから可視（baseline-visible）**な変更です：`Analysis::Baseline`は`(file, qualified_rule[, message])`によってバケット化するため、行の古いファイル位置で記録されたエントリーは一致しなくなり、行は新規として浮上します。修飾されたルール名は変わらないため、`rigor baseline regenerate`が移行のすべてとなります ── ただし、この移行を行うプラグインは変更履歴とマニュアルノートでその旨をユーザーに伝える義務があります。さもないと、`:warning`グレードの開示によってアップグレード時に`--fail-on=warning`のCIが破壊されるためです。

放出順序は`(registry position, key)` ── プラグインのロード順序（`consumes:`によるトポロジカル順）に続くキー文字列 ── であり、プールがファイルリストをどのようにスライスしたかの関数である登録順序では**ありません**。

廃止されたイディオムは、`#diagnostics_for_file`から参照されるインスタンスごとの`@emitted`フラグです。これはプラグイン**インスタンス**ごとのものであり、フォークプールのワーカーはそれぞれ自身のインスタンスを持つため、`--workers N`はそのワーカーがたまたま最初に解析したファイルごとに最大N個のコピーを放出してしまっていました。依然としてこれを保持しているプラグインがサイレントに修正されることはありません：フラグはプラグインのものであり、エンジンは実行レベルの行とたまたま繰り返されたファイルレベルの行を区別できないためです。`#disclose_once`の採用がその移行となります。

チャネルを選択する問いは、その行に**正しく**なり得る位置があるかどうかです。「インデックスがロードされなかった」には存在せず、ここに向かいます。行のそれぞれが実際のファイルと行を指名するプロジェクト全体のスキャンには存在し、それを保持しなければなりません ── それは後述の`#emit_once`に向かいます。

#### プロジェクト全体の有位置バッチ — `#emit_once`（[#1060](https://github.com/rigortype/rigor/issues/1060)）

`#emit_once(key, diagnostics)`は`#disclose_once`の有位置版（positioned sibling）です：`key`の下に完全に構築された`Rigor::Analysis::Diagnostic`の**バッチ**を登録し、プラグインが与えた`path` / `line` / `column`を行ごとに保持したまま、実行ごとに1回放出します。これは、単一の解析対象ファイルが所有していないファイルを各行が指名するプロジェクト全体のスキャンのために存在します ── `rigor-rails-i18n`のビューテンプレートスキャンがバンドルされたケースです：ビューは通常解析対象ターゲットではなく（`.erb`がエンジンに届くのは、`template_globs:`プラグインが貢献するテンプレートユニットとしてのみです）、行をアンカーするためのファイルごとの戻り値が存在せず、あるインスタンスが最初に解析したファイルからそれらを返すと、フォークプールのワーカーごとにバッチが繰り返されてしまっていました。

これは`#disclose_once`の登録テーブルに乗るため、呼び出し箇所、`nil`の戻り値、重複排除ソース、Ractorデグレードの例外、および放出順序に関する上記の説明はすべて変更なく適用されます。`key`は`#disclose_once`とプラグインごとに1つの名前空間を共有しますが、キーは最初に登録された種類を保持します：同じチャネルで繰り返すことはno-opであり、どちらの順序であってももう一方のチャネルで再利用すると、2つの登録のいずれかをサイレントに破棄するのではなく、（`runtime-error`エンベロープを通じて報告される）`ArgumentError`を送出します。以下の相違点が拘束力を持ちます：

- *行はその位置を保持する。*エンジンは`source_family: "plugin.<manifest.id>"`（`#diagnostics_for_file`の行が受け取るスタンプ）のみをスタンプするため、修飾されたルールおよびベースラインエントリーがキーとするファイルは変更されません。したがって、バッチを`@emitted`フラグから`#emit_once`へと移行することは、`#disclose_once`への行の移行とは異なり、**ベースライン中立（baseline-neutral）**です。
- *重複排除はキーのみで行われ、最初の登録が丸ごと勝つ。*同じキーの下での後のバッチ（このインスタンスからのものであれ、他のワーカーのものであれ）は完全に破棄され、行ごとにマージされることは決してありません：すべてのワーカーが同じプロジェクトをスキャンするため、行単位の結合は部分的または乖離したビューを追加するだけだからです。
- *バッチはファイル位置付きストリームにスタンプされる。*ファイルごとの行の直後、開示が位置する実行レベルブロックの前に配置されます。順序は`(registry position, key)`であり、次にバッチ自身の行順序となり、`--workers 0`と`--workers N`の下で同一となります。これはインクリメンタルキャッシュが任意の1つのファイルに対して保存するファイルごとのストリームの一部ではありません。
- *行はソース位置を保持し、エンジンはそれらを再配置しない。*バッチはテンプレートユニットの行再マップをバイパスするため、各行はユーザーが編集するファイル内の位置（テンプレート自身の行、または`1:1`）を指名しなければなりません（MUST）。ユニットのコンパイル済みRubyの行から構築された行は、再配置されることなくそのコンパイル済み行で放出されます。

バッチは、登録フックに到達する実行によってのみ再登録されます。ファイルを解析しない絞り込まれた`--incremental`再チェックはプラグインを呼び出さないため、開示と同様に、`#diagnostics_for_file`から登録されたバッチを再生することはありません。

各行は登録時にコピーされfreezeされます（MarshalおよびRactorクリーン）。`Diagnostic`以外の要素は`ArgumentError`を送出し、通常の`runtime-error`隔離エンベロープを通じて報告されます。

#### テンプレート単位 — `template_globs:` / `#template_units_for_file`（[#392](https://github.com/rigortype/rigor/issues/392)）

`#template_units_for_file(path:, source:)`は、復活したADR-16ティアDの継ぎ目の**ソース変換**の半分です：`template_globs:`を宣言したプラグインにはマッチした各ファイルのバイト列が提示され、`Array<Rigor::Plugin::TemplateUnit>` ── コンパイルされたRubyに行マップ、宣言された`self`、レンダー箇所のlocals、およびレンダリングアクションのivar seedsを加えたもの ── を返します。デフォルトは`[]`を返すため、globを宣言しないプラグインは呼び出されることがなく、宣言するプラグインであっても読み取れないファイルを辞退できます。

返されるユニットは、提供されたファイルを指名しなければなりません（`unit.path == path`）（MUST）。それ以外のものを指名するユニットは拒否されます：このチェックがないと、別のプロジェクトファイルを指名する`path:`はそのファイルのソースを暗黙のうちに**置き換えてしまい**（エンジンはユニット自身のpathに対してそのバイト列を提供する）、プロジェクトルート外のものを指名する`path:`は依存記述子の行なしで解析されてしまいます ── いずれも1つの誤った文字列に起因します。

**例外を送出した**変換、**読み込めなかった**テンプレート、および**誤ったpathを指名した**ユニットは、それぞれテンプレートファイルに位置付けられた1つの`:plugin_loader` `runtime-error`診断として報告されます ── `#diagnostics_for_file`からの例外生成と同じ隔離エンベロープです（ADR-2 § 「プラグインの信頼とI/Oポリシー」）。ファイルはユニットに寄与せず、実行は継続し、プラグイン作者には読める情報が残ります。

3つの特性により、フリーズのこの時点において契約への追加が安全となっています：

- **解析前に親プロセス上で1回だけ実行される**。下流のすべてはfreezeされた`Marshal`クリーンの値オブジェクトであるため、フォークプールのワーカー内、エフェクトスキャン内（ADR-103 WD13がそこでの実行を禁じている）、あるいはいかなるファイルごとのホットパス上でもプラグインコードは実行されません。
- **`#diagnostics_for_file`と同様に隔離される**。例外はそのファイルのユニットを喪失させ、上記の行として浮上します。実行は継続します。テンプレートコンパイラが読み取れないファイルに遭遇しても、実行全体を犠牲にしてはなりません。
- **未使用時はゼロコスト**。ロードされたプラグインが`template_globs:`を宣言しない実行は、globを実行せず、プラグインを呼び出さず、キャッシュキースロットを追加せず、以前とまったく同じファイルを解析します。そのようなプロジェクトにおける`rigor check`はバイト単位で同一です。

ユニットは`suppressed_rules:` ── そのユニットの診断に対してエンジンが破棄するルールIDプレフィックス ── を宣言することもできます（[#393](https://github.com/rigortype/rigor/issues/393)）。これはユニットごとのルール姿勢です：自身のコンパイラの出力がどの所見ファミリーをサポートできるかを知っているのはプラグインだけであり、代替案であるプロジェクト全体の`disable:`エントリーは、プロジェクトの`.rb`ファイルでもそのルールを抑制してしまうことになります。rigor-actionpackは、その`view_type_checks:`がオフの間、ERBユニットに対して`["call."]`を宣言します（レンダー箇所のlocalsが追跡されるようになった時点で、[#1047](https://github.com/rigortype/rigor/issues/1047)において`flow.`はこの集合から外れました）。

`#template_units_pass_started`（[#1047](https://github.com/rigortype/rigor/issues/1047)）は、プラグインのクレームに対するすべての収集パスの開始時に1回呼び出されます ── その最初の`#template_units_for_file`の前であり、すべてのユニットが引き継がれたためにパスが何もコンパイルしない場合であっても呼び出されます。これは、クレームされたファイル全体で収集された状態を読み取り、それをプラグインインスタンス上にメモ化する変換のために存在します：長時間稼働するオーナー（`LanguageServer::ProjectContext`）はそのインスタンスをパス間で保持し、ウォームパスはエディタのバッファのみを提供するため、`#template_units_for_file`呼び出しの順序からはパスの区別がつかないためです。デフォルトは何もしないno-opであり、例外は吸収されます ── パスは進行し、プラグイン自身の再検証のみがスキップされます。同じファイル間依存関係こそが、コレクタがプラグインのクレームを全体として引き継ぐ理由です：引き継がれたインデックスが構築されて以降にそのテンプレートのいずれかが編集、追加、または削除された場合、そのユニットは1つも再利用されません（ユニットを生成しなかった削除されたテンプレートは、このルールが見逃す唯一の変更です）。

値オブジェクトのフィールド、位置マッピング、`view:<logical_name>`エフェクトキー、ルール姿勢、キャッシュ同一性、および`--incremental`の境界は、[`macro-substrate.md`](../macro-substrate/#テンプレート単位--templateunit-template_globs--template_units_for_file392)において規範的です。

#### ノードスコープのルール — `node_rule` / `#node_rule_diagnostics`（ADR-37）

`node_rule(node_type) { |node, scope, path, file_context, context| … }`は、ノードスコープの診断ルールを宣言するクラスレベルのDSL（`producer`スタイルの形状）です。エンジンは解析される各ファイルのASTを**一度**走査し、`node.is_a?(node_type)`となるすべてのノードをそのルールへディスパッチします。そのためプラグイン作成者はチェックを書き、走査は決して書きません。この走査は`Prism::DefinedNode`自体は生成しますが、そのオペランドの内部には降りません（issue #318）: `defined?`は自分の引数を静的に検査するだけで決してそれを評価しないので、あるルールがその下のノードを目にすることはありません。これはこのファイルごとの走査が到達する他のあらゆるノードと同様です——これがプラグインから手書きの`def walk` / `compact_child_nodes.each`の再帰を取り除けるようにするものです。ブロックは`instance_exec`を通して実行され（そのため`self`はプラグインインスタンス——`config`・`services`・`services.fact_store`・`diagnostic`がすべてスコープ内）、`(node, scope, path, file_context, context)`を受け取り、`Array<Rigor::Analysis::Diagnostic>`を返します（何も発火させない場合は空）。`node_type`は`Prism::Node`サブクラスでなければなりません（MUST）。型ごとの複数のルールは宣言順に実行されます。

`rigor check`がプラグインソースを解析するとき、ブロックの`node`はクラス引数から束縛されます（#2686）: `node_rule(Prism::IfNode)`は`Prism::IfNode`を束縛し、クラスオブジェクトのユニオンはそのインスタンスのユニオンを束縛し、クラスが未知の引数（メソッドパラメータ、`Class`値）は`untyped`を束縛します。`sig/rigor/plugin/base.rbs`のクラス別オーバーロードとその`Prism::Node`フォールバックは、オーバーロードが名指すリテラルクラスについて同じ契約を述べており、エンジンはそれ以外のすべてのクラスについて引数を読み取ります（`MethodDispatcher::ClassKeyedBlockParams`）。他の4つのブロックパラメータはオーバーロードから束縛されます。エンジンはそれらを1つの共有された実行ごとのウォーク`Plugin::Registry#node_rule_walk`（[`NodeRuleWalk`](https://github.com/rigortype/rigor/blob/master/lib/rigor/plugin/node_rule_walk.rb)、ADR-52 WD4）を通じてディスパッチします: ファイルごとの単一の走査がすべてのnode-ruleプラグインに供され、ランナーは各プラグインのバケットをその`#diagnostics_for_file`の結果と、同じ`plugin.<id>`スタンプとプラグインごとの例外隔離のもとでマージします;ルールを宣言しないプラグインはゼロコストです。インスタンスメソッド`#node_rule_diagnostics(path:, scope:, root:)`は同等の単一プラグインエントリーポイントとして`Base`に残っています（ドリフト固定済み、プラグインスペックが使用）が、エンジンはもはやそれを経由してルーティングしません。

**5番目**のブロック引数`context`（ADR-37スライス1d）は、ノードのレキシカルな祖先チェーンを担う`Rigor::Plugin::NodeContext`です——ADR-2が約束した`ContextInfo`です。これは`#ancestors`（完全なチェーン、最も外側が先、ノード自体を除く）に加えて、便利メソッド`#enclosing_def`・`#enclosing_module`・`#enclosing_block(name)`を公開します。ルールは、チェックがノードの*位置*に依存するときにそれを読みます: `before_action` / `render`が属する内包コントローラー（`rigor-actionpack`は名前空間修飾されたコントローラー名を`context.ancestors`から再導出する）、マッチャーが配置される`describe <Model>`（`rigor-shoulda-matchers`）、または遅延`t('.key')`が展開されるアクション（`rigor-rails-i18n`）など。より少ないパラメータを取るブロックは、末尾の引数を単に無視します（後方互換）。

`node_file_context { |root, scope| … }`は2パス（収集してから検証する）プラグインをサポートします。これはいずれのノードルールが発火する前に、ファイルごとに一度（`instance_exec`経由で）実行され、その戻り値は**4番目**のブロック引数としてすべてのルールへ渡されます（既存の3パラメータのブロックはそれを無視します）。*同一ファイル*の収集——参照を検証する前に宣言された名前を集める——はここに属します。なぜなら、エンジンの単一の前方走査は、参照に到達する前に収集を完了できないからです。*クロスファイル*の収集は代わりに`#prepare` + `services.fact_store`に属します;ノードルールは公開されたファクトを直接読み、ファイルごとのコンテキストを必要としません。

#### 診断の位置決め — `#diagnostic`（ADR-37作成者ヘルパー）

`#diagnostic(node, path:, message:, severity: :error, rule: nil, location: nil)`は、`node`に位置づけられた`Rigor::Analysis::Diagnostic`を構築し、他のすべてのプラグインが手作業で再導出する1始まりの`line` / `start_column + 1`の慣習を内部に取り込みます。サブロケーションを指すには`location:`（Prismのロケーション）——典型的には`node.message_loc`——を渡します。そうすればマッチャー／メソッド名の診断は、レシーバーにまたがる呼び出し全体ではなく、その名前を指します;`nil`の`location:`は`node.location`にフォールバックします。作成者は`source_family`を設定してはなりません（MUST NOT）（ランナーがスタンプします）。基礎となるコンストラクタ`Rigor::Analysis::Diagnostic.from_node(node, …)`と`.from_location(location, …)`は、コアルールやその他のプロデューサーのためにパブリックです。

`Rigor::Plugin::Base.suggest(name, candidates)`（ボイラープレート削減計画 §0c）は、共有の「もしかして…?」ヘルパーです: `DidYouMean::SpellChecker`（エンジンのRuby自身の`NoMethodError`ヒントが使うもの）経由で`candidates`のうち`name`に最も近いものを返すか、`nil`を返します。これは**クラス**メソッドなので、プラグインインスタンスからも`Analyzer`モジュール関数からも呼び出せ、プラグインがかつて持っていた手書きのLevenshteinのコピーを置き換えます。これは既に発行された診断の提案*テキスト*にのみ影響し、診断が発火するかどうかには決して影響しません。

`Rigor::Plugin::Base.ffi_binding_recognizer(name, &block)` / `.ffi_binding_recognizers`（[ADR-30](../../adr/30-rigor-ffi-plugin-shape/) / #727）は、`rigor-ffi`が提供するクラスレベルのDSLです。FFIバインディング認識器を作成するプラグイン（`rigor-rbnacl`、`rigor-sassc`など）はこのDSLを使ってカスタムバインディング認識器を登録し、FFIカタログがそれらのバインディング宣言を認識できるようにします。

`#diagnostics_for(violations, path:, node: nil)`（ADR-60 WD4）は、プラグイン自身の違反オブジェクトを`#diagnostic`を通して`Diagnostic`へマッピングし、node-ruleプラグインがさもなくば繰り返す`violations.map { |v| diagnostic(node, …) }`ブロックを吸収します。各違反は`#message`（必須）に加えて、任意の`#node`（位置を合わせるPrismノード——`node:`引数にフォールバックする）、`#location`、`#severity`（デフォルト`:error`）、`#rule`をダックタイピングします。`#diagnostics_for_file` / `node_rule`ブロックからの直接returnに適したArrayを返します。

`#read_fact(plugin_id:, name:)`（ADR-60 WD4）は、別のプラグインの`#prepare`が公開したクロスプラグインファクト（ADR-9）を読み、インスタンス上で`(plugin_id, name)`ごとに**nil結果も含めて**メモ化します。nilを含むメモは、「ファクトが未公開」と「まだ読んでいない」を区別するために発見プラグインが抱えていた手書きの`@x_resolved`フラグを退役させます;ロードされたどのプロデューサーも公開していないファクトは`nil`として読まれます。（`#producer_value` / `#producer_error`——これらのヘルパーのキャッシュプロデューサー版の双子——は[`plugin-cache-producers.md`](../plugin-cache-producers/)で仕様化されています。）

`#prepare(services)`（ADR-9）はプロジェクト全体の事前パスフックで、プラグインインスタンスごとに、そのインスタンスのファイルごとの解析が始まる前に一度呼ばれます（§_並行性と値オブジェクトの共有可能性_を参照）。クロスプラグインファクト（`manifest(produces:)`）を公開するプラグインはこれをオーバーライドしてプロジェクトを走査し、`services.fact_store.publish(...)`を呼びます;ローダーのトポロジカル順序付けが、プロデューサーの`prepare`がいずれのコンシューマーのものよりも先に実行されることを保証します。デフォルトはno-opです。

#### 到達可能性ルートの貢献 —— `:reachability_roots`ファクト（[ADR-102](../../adr/102-unused-code-reachability-report/) WD3）

`:reachability_roots`は**予約済みファクト名**です: コアはロード済みのすべてのプラグインからこれを読むので、コンシューマーが別のプラグインではなくRigor自身である唯一のファクトです。

プラグインは`produces: [:reachability_roots]`を宣言し、`#prepare`から完全修飾された定数名の`Array<String>`を公開します:

```ruby
manifest(id: "rails-routes", version: "0.29.0",
         produces: %i[helper_table reachability_roots])

def prepare(services)
  services.fact_store.publish(plugin_id: manifest.id, name: :reachability_roots,
                              value: ["Admin::UsersController", "HomeController"])
end
```

`rigor unused`（[ADR-102](../../adr/102-unused-code-reachability-report/)）はプロジェクトのプラグインをロードし、すべての`#prepare`を実行し、これらのファクトの和集合でマークアンドスイープをシードします。定数パスの形をしていないエントリーは落とされます;先頭の`::`は剥がされます。何も公開しない（またはファクトを完全に省く）ことが、プラグインが「ルートは貢献しない」と言う方法です。

契約のポイントは3つで、間違えたときの代償が大きい順に:

1. **供給不足は供給過多に勝ります**。プロジェクトが宣言していない定数を名指しするルートは不活性です。実際には到達しないものを主張するルートは本物の死んだコードを黙って隠し、それが起きたことを示す下流のシグナルはありません。ルートのターゲットが静的に読めないとき —— `to: redirect(...)`、補間されたコントローラー名 —— は、推測ではなく何も公開しないでください。
2. **値はオブジェクトではなくデータです**。これはワーカーセッションがプロセスごとに再構築するのと同じファクトストアを渡ります;Stringだけにとどめてください。
3. **ルートはエントリポイントのためのものであって、「たぶん使われている」のためのものではありません**。このファクトは「解析対象コードの外側の何かがこれを名前で呼ぶ」に答えるものであり、だからこそルートテーブル、DIの配線、登録DSLは該当し、ヒューリスティックは該当しません。

`rigor unused`は、供給されたルートのうちどの宣言にもマッチしなかった件数を報告するので、貢献を実プロジェクトでコーパスチェックできます。

#### 到達可能性参照の貢献 —— `:reachability_references`ファクト（WD3 / WD8）

`:reachability_references`は2つ目の予約済みファクト名で、上のファクトの兄弟です。答える問いが違います: 「フレームワークは外側から何を呼ぶか？」ではなく「このファイルは、定数走査には見えない何を名指ししているか？」です。

プラグインは`produces: [:reachability_references]`を宣言し、`#prepare`から`{name:, role:}`の`Array<Hash>`を公開します:

```ruby
manifest(id: "factorybot", version: "0.3.0",
         produces: [:reachability_references])

def prepare(services)
  services.fact_store.publish(plugin_id: manifest.id, name: :reachability_references,
                              value: [{ name: "Admin::User", role: :test }])
end
```

`name`はルートとまったく同じように検証されます。`role`は`:production`・`:test`・`:task`・`:config` —— `Reachability::Scan.role_for`がファイルに割り当てるロール（WD8）—— のいずれかでなければなりません（MUST）。認識されないロールは、`:production`にデフォルトするのではなくエントリーを落とします: デフォルトすればテストツリーの参照を黙って昇格させることになり、それこそWD8が防ぐために存在する唯一の結果だからです。StringのキーとStringのロールも受け付けられるので、キャッシュスロットを往復した値も届きます。

エントリーは、そのロールを運ぶファイルレベルの参照としてグラフに入り、ルートとしては**入りません**。2つのファクトのどちらにするかは、誰が名指しするのかを問うて選びます:

| クラスを名指しするのは誰か | ファクト |
| --- | --- |
| フレームワーク（解析対象コードの外側から） | `:reachability_roots` |
| コード自身（ただし定数ノードとしてではなく） | `:reachability_references` |

`rigor-factorybot`が2行目の動機となる事例です。`factory :user, class: "Admin::User"`はクラスを文字列で名指しし、素の`factory :user`はFactoryBot自身によるファクトリー名の定数化です —— どちらも定数ノードをどこにも残しません。しかしファクトリーはテストツリーに住んでいるので、それらをルートとして公開すれば、ファクトリーを持つすべてのクラスが本番到達可能になり、WD8の「テストからのみ到達可能」という答えが、まさにそれが最も関わりそうなクラスについて消えてしまいます。ロールがこの指摘を守ります。

両ファクトともオプションで、同じ方法でフェイルソフトです: `#prepare`で例外を投げる、あるいはゴミを公開するプラグインは、自身の貢献だけを失い、他には何も失いません。

#### 引数リテラルの抽出 — `Source::Literals`（ボイラープレート計画 §0a）

`Rigor::Source::Literals`は、「このPrism引数ノードはリテラルの`:sym` / `"str"`か、もしそうなら何を名指しているか？」——ほぼすべてのDSLウォーカーが問う質問（`state :draft`・`has_one_attached :avatar`・`validate_presence_of(:name)`）——への共有の答えです。手書きの`node.unescaped.to_sym if SymbolNode || StringNode`よりも推奨される抽出器で、パブリックAPIドリフト仕様（`SOURCE_LITERALS_SINGLETON`）に固定され、[`public-api.md`](../public-api/)の「`Rigor::Source::*`は内部である」ルールから免除されています。メソッドは`module_function`なので、それぞれ`Rigor::Source::Literals.symbol(node)`として呼び出せます。

単一ノードのサーフェスは2つの軸——どのノード種別を受け入れるか、呼び出し側が何を返してほしいか——にわたるグリッドで、それ以外のいかなるノード（`nil`を含む）に対しても`nil`を返します:

| 受け入れ | → `Symbol` | → `String` |
| --- | --- | --- |
| `:sym`のみ | `.symbol(node)` | `.symbol_name(node)` |
| `:sym`または`"str"` | `.symbol_or_string(node)` | `.symbol_or_string_name(node)` |

`SymbolNode`のみの形式が存在するのは、`state :draft`と`state "draft"`を区別するDSLが、サイレントに拡幅するのではなくその区別を保てるようにするためです。`#value`ではなく`#unescaped`が使われるのは、補間のない`"foo"` / `:foo`が両方のノード種別で一貫して`:foo` / `"foo"`へラウンドトリップするようにするためです。グリッドと並んで、`.symbol_named?(node, name)`は述語形式です——`node`が`#unescaped`が`String`の`name`と等しい`SymbolNode`であるとき`true`、それ以外のいかなるノードに対しても`false`——`.symbol(node)`の結果を比較することになる「この引数はちょうど`:draft`か？」というテスト向けです。`SymbolNode`のみのグリッド列と同様に、これは`"draft"`という文字列リテラルには**一致しません**。

グリッドの上に2つの呼び出し引数ヘルパーが乗ります:

- `.symbol_arguments(call_node)` → `Array[Symbol]` — ソース順のすべてのリテラルなSymbol/String位置引数;非リテラルの引数は捨てられます;呼び出しが引数リストを持たないときは`[]`。
- `.symbol_arg(call_node, index)` → `Symbol?` — 位置`index`のリテラル、または呼び出しが引数リストを持たない・インデックスが範囲外・その引数がリテラルなSymbol/Stringでないときは`nil`。

#### 戻り値型とナローイングの貢献 — `dynamic_return` / `narrowing_facts`（ADR-37スライス2）

`flow_contribution_for`はちょうど2つのエンジンサイトで参照され、それぞれが返されたバンドルのちょうど1スロットを読んでいました: `MethodDispatcher`は`.return_type`（呼び出しサイトごとの戻り値型）を読み、`StatementEvaluator`は`.post_return_facts`（アサーションエッジのナローイング）を読みます。ADR-37スライス2は、これら2つの消費サイトを2つの狭く宣言的にゲートされるクラスDSL——`producer`スタイルの形状なので、ブロックはロジックを担い`instance_exec`を通して実行されます——へ分割します:

- `dynamic_return(receivers:, methods:, file_methods:) { |call_node, scope| Type | nil }` — レシーバーのクラス、メソッド名、またはその両方でゲートされた、呼び出しサイトごとの**戻り値型**（少なくとも1つのゲートがREQUIRED ── どちらでもゲートしない規則はすべてのディスパッチで発火してしまうため、`dynamic_return`はロード時にそれを拒否します）。`receivers:`（クラス名の空でない`Array`、または`#prepare`の後に実行ごとに一度解決される`-> { … }`のcallable、ADR-52スライス3）を指定すると、エンジンは呼び出しのレシーバー型のクラスが宣言されたエントリーと等しいか、それを継承する場合にのみ（`Environment#class_ordering`経由でマッチ）**かつ**レシーバーがそのエントリーが名指す種別（kind）である場合にのみブロックを呼びます。`methods:`（Symbol／String名の`Array`、または実行時callable、ADR-52スライス4）は`call_node.name`でゲートします。`file_methods:`（パスを受け取り`(rule, path)`ごとにメモ化されるcallable、ADR-52スライス5a）は、解析対象ファイルによって変わる名前集合（rigor-rspecの`let`名）向けのファイルごとの特殊化であり、`methods:`を置き換えます。レジストリが名前ゲートできなかったプラグイン（receiversのみ、callableの`methods:`、または`file_methods:`の任意のルール）には、#2717の無名ノード ── `&:sym`ブロック引数および複合代入 ── も渡されます。ここでは`CallNode`のみが`name`に応答します; `methods:`/`file_methods:`ルールはそれらを辞退するため、同じプラグイン内で後から宣言されたルールは引き続き実行されます（#2764）。最初の非`nil`が勝ちます。エンジンはそれを`#dynamic_return_answer(call_node:, scope:, receiver_type:)`を通して呼び出します;`#dynamic_return_type`は同じ回答を型へアンラップしたものです。
  - **ゲート単体**（issue #3597）。エンジンは`#dynamic_return_admits?(call_node:, scope:, receiver_type:)`も尋ねます：いずれかの規則のゲート（`methods:`、`file_methods:`、`receivers:`）がその呼び出しを許容（admit）するかどうかです。ブロックは実行されず、例外をraiseするゲートはその呼び出しを許容します。`call.argument-type-mismatch`は、ブロックが読める呼び出しノードが存在しない場面で、インターフェースパラメータが引数に要求するメソッドについてこれを尋ねます；許容するゲートはプラグインがそのメソッドに答えうることを意味するため、その引数がそれを欠いているとは報告されません。これはエンジン向けリーダーであり、プラグインはこれをオーバーライドしてはなりません（MUST NOT）。したがって`receivers:`を持たない規則はあらゆるクラス上でそのメソッド名に対するそのチェックを保留するため、規則がレシーバーを持つ場合は`receivers:`を宣言してください。
  - **楽観的にnilフリーな回答**（issue #3322）。正直な型は`type | nil`であるものの、`nil`を寄与するとすべての呼び出し元が書くイディオムに対して`call.possible-nil-receiver`を報告してしまう場合、ブロックは`optimistic_nil_free(type)`（`Plugin::OptimisticReturn`）を返してよい（MAY）。エンジンはその呼び出しを`type`として型付けし、呼び出しノードに`OptimisticOrigin::PLUGIN_NIL_FREE`マークを記録するため、確実性のコンシューマーは`%a{implicitly-returns-nil}`の読み取りに対してとまったく同様にそれを辞退します（[inference-engine.md](../inference-engine/) §「That deferred-to answer is nil-free for a lookup that can miss」）: その値に対する条件は決して定数に畳み込まれません。複数のプラグインが1つの呼び出しに応答するとき、いずれかの楽観的回答がマージされた回答をマークします。原因はルックアップのものとは区別されており、`rigor sig-gen`は自身が書き出すシグネチャに省略された`nil`を**追加しません**（inference-engine.mdの#2197ルールはルックアップのみに適用されます）: `def g = user.completed_at`は`-> Time`として提案されます（`sig/`内の`-> Time?`はすべての呼び出し元の通常の呼び出しに対して`possible-nil-receiver`を報告してしまい、それこそがプラグインの回答が回避するために存在するコストだからです）。境界: マークは`Prism::CallNode`サイト上でのみ記録されます（`&:sym`ブロック引数または複合書き込みは素の型を得る）;これは回答自身のnilフリー性のみをカバーし、その要素はカバーしません; `nil`をラップする`OptimisticReturn`は辞退であるため、ルールウォークは次のルールへ進みます;そしてすでに`nil`を保持する型をラップしても観測可能なものは何も変わりません。スキーマが`NOT NULL`を証明しないカラムに対する`rigor-activerecord`のリーダーが、バンドルされたコンシューマーです。
  `rigor-mangrove`（アンラップ → 担われた`type_args[0]`）が実装済みのコンシューマーです。
  - **`receivers:`エントリーは単なるクラスだけでなく、レシーバーの種別（KIND）を名指す**（issue #701）。素のクラス名 ── `"Widget"` ── はインスタンス（INSTANCE）レシーバーにマッチします: `Type::Nominal[Widget]`、およびそのクラスのインスタンスである`Type::Result` / `Type::Maybe`キャリアです。クラスオブジェクト自体はRBS自身の綴りである`"singleton(Widget)"`で書かれ、`Type::Singleton[Widget]`にマッチします。意図的に両方を求める規則は両方のエントリーを宣言します（`["Widget", "singleton(Widget)"]`）; `rigor-ffi`がバンドルされたコンシューマーです。`attach_function`はライブラリモジュールがどちらの種別の下でも応答する束縛をインストールするためです。継承は両方の種別においてクラス名上でマッチするため、`"singleton(ActiveRecord::Base)"`は素のエントリーが`User`をカバーするのとまったく同様に`singleton(User)`をカバーします。名目的クラスを持たないレシーバーキャリア（リファインメント次元、推論されたシェイプ）はどのエントリーにもマッチしません。閉じられていないエントリーを開く`singleton(`はロード時に拒否されるため、誤って入力された種別ラッパーは沈黙のうちに決してマッチしなくなるのではなく、大声で失敗します。**これこそがインスタンス規則とクラスレベルの回答の違いです**: #701以前はエントリーが両方の種別にマッチしていたため、`Widget#price`向けに書かれた規則が`Widget.price`にも答えてしまい ── そして下記の#653の抑制以降、プラグインが生成を求められてすらいない型の力によって、その呼び出しの真正な`call.undefined-method`を沈黙させていました。
  - **二項演算子はここでは通常の呼び出しです**。Rubyの`a + b`は`:+`という名前の`Prism::CallNode`に解析されるため、他のあらゆる呼び出しと同様にこのフックへ到達します。すなわち`dynamic_return(receivers: ["Money"])`規則は`call_node.name ∈ {:+, :-, :*, :/, :<=>, …}`で分岐して演算子の結果型を返すことができ ── これはself／左オペランドのケースに対するPHPStanの`OperatorTypeSpecifyingExtension`のRigor版であり、演算子固有の拡張ポイントを持ちません。`spec/integration/plugin_operator_dynamic_return_spec.rb`によって確認済みです。**注意（coerce方向）：**ゲートは*レシーバー*のクラスにかかり、Rubyは`1 + money`を`Integer`でディスパッチするため、`["Money"]`規則はそこでは発火しません。その結果は`Integer`として左バイアスで型付けされます（ADR-42を参照）。
  - **`dynamic_return`の回答は、沈黙のうちにRBSの戻り値型より優先される**（[ADR-2](../../adr/2-extension-api/) §「2026-09-26修正条項 ── `dynamic_return`の回答はRBSの戻り値型より優位に立つ」、issue #700）。`MethodDispatcher#resolve_site`は、精度ティア（`MethodFolding.try_backward`、`dispatch_precise_tiers`）の後、`RbsDispatch.try_dispatch`で終わるすべてのRBS支援ティアの前に、プラグインティアを参照します。`PluginContribution.try_dispatch`はその呼び出しについてゲートされたすべてのプラグインの寄与を収集し、回答のインターセクションである`FlowContribution::Merger.merge(contributions).return_type`を返します（[flow-contribution.md](../flow-contribution/)を参照）。それが非`nil`である場合、宣言された戻り値をナローイングするか矛盾するかを問わず、RBSの戻り値を置き換え、エンジンはその差分を報告しません: RBSの戻り値はマージに決して入らないため、ティアの比較は存在しないからです。バンドルされたプラグインはこれに依存しています: `rigor-activesupport-core-ext`の`%i[+ - *]`ルールは、完全に宣言されたコアの`Time#-` / `Integer#*`に対して回答します。オペランドが`Duration`になるとRBSの射影が誤るためです（`Time.now - 30.minutes`は`Float`を射影します; `2 * 1.day`が`ActiveSupport::Duration`と型付けされることは`spec/integration/plugins/activesupport_core_ext_plugin_spec.rb` §「the arithmetic correction」で固定されています）。また、`rigor-dry-validation`は自身の`sig/`が契約に従って宣言する`Result#to_h`をナローイングします。
    - **このルールは戻り値型のみをカバーします**。`def`本体は依然としてその宣言されたRBS戻り値に対してチェックされ、`call.wrong-arity` / `call.argument-type-mismatch`は今日依然としてプラグインが回答した呼び出しをRBSシグネチャに対して検証します ── そうすべきかどうかは下記でオープンのまま残されています。
    - **セーフガードは診断ではなくテスト時のチェックです**（[#1413](https://github.com/rigortype/rigor/issues/1413)、未実装）。スイートは統合フィクスチャにおける各バンドルプラグインの回答をRBS戻り値と比較し、意図的にその外部で回答するルールはその`dynamic_return`上で`overrides_rbs: "<reason>"`を宣言します。#1413が着地するまでは、オーバーライドをチェックするものは何もありません。
  - **`dynamic_return`の回答はその呼び出しサイトでの`call.undefined-method`を抑制する**（issue #653）。呼び出しはプラグインを通じて解決されるため、存在チェックはその欠落を報告してはなりません。レシーバークラスごとではなく、呼び出しサイトごとに記録されます: RBSもプラグインも回答しない名前は同じレシーバー上で引き続き報告されます。
    - どのサブシステムが他方より優位であるかをチェックすることなく、すべてのプラグインの回答が記録されます: RBSで宣言されたメソッドは`lookup_method`を通じて解決されチェックに決して到達しないため、抑制は「プラグインの回答が優先される」と読まれようと「プラグインの回答がRBSにフォールバックする」と読まれようと同様に発火します。すべての回答について記録がチェックされるのは、それがより安価で誠実な形状だからです;優先順位自体は上記の箇条書きの通りです。
    - **抑制の健全性はプラグイン自身のレシーバーゲートと同程度でしかない**。そのため、そのゲートはレシーバーの種別（KIND）を保持します（上記issue #701）。`receivers:`エントリーがクラス名単独にマッチしていた間は、通常のインスタンスメソッドルール（`receivers: ["Widget"], methods: [:price]`）も`Widget.price`に答え、この記録はプラグインがすでに型付けを誤っていた呼び出しに対して、プラグインの言に従って本物の`undefined method 'price' for singleton(Widget)`を沈黙させてしまっていました。インスタンスエントリーはそこではもはや回答しないため、クラスレベルのミスは`RbsDispatch`に到達して報告されます。`"singleton(Widget)"`を宣言するルールはそれを抑制し、それこそが肝要な点です: プラグインはそのとき、クラスレベルの呼び出しをモデル化していると明示的に言明したことになります。
    - 解決されたシグネチャを読む2つのルール（`call.wrong-arity`、`call.argument-type-mismatch`）は、今日この記録によって**カバーされていません**: プラグインが回答したサイトにおいて、それらは依然としてその名前に対してRBSが宣言するどのようなシグネチャに対しても呼び出しを検証します。バンドルされたプラグインでその形状に達するものはありません ── それらのすべてが、共存するRBSが互換性のあるアリティで宣言するメソッドに答えます ── したがってこのギャップは現在出荷されているセットでは到達不能であり、それを塞ぐと本物のエラーを捕捉する2つのチェックを抑制してしまいます。実際にそれに遭遇するプラグインからの証拠に基づいて決定してください。
- `narrowing_facts(methods:) { |call_node, scope| facts | nil }` — `call_node.name`が宣言された`methods:`に含まれることでゲートされた、**戻り値後のナローイングファクト**。エンジンはそれを`#narrowing_facts_for(call_node:, scope:)`を通して呼び出します。`rigor-minitest`（アサーションナローイング）と`rigor-rspec`のマッチャーナローイングが実装済みのコンシューマーです。`narrowing_facts`は[ADR-80](../../adr/80-narrowing-facts-rename/)により`type_specifier`から改名されました;旧来の動詞は`0.2.x`の間は非推奨のエイリアスであり、0.3.0では、それが残していたリーダー（`type_specifiers`）・エンジンコンシューマー（`#type_specifier_facts`）・ケイパビリティキー（`type_specifier_methods`）とともに消えました。

`receivers:` / `methods:`は、`rigor plugins --capabilities`カタログ（ADR-37 §「機械可読なケイパビリティカタログ」）が列挙する、grep可能でインデックス可能なゲートです。

**`#flow_contribution_for`はADR-52 WD3（2026-06-11）で除去されました**。このフックを依然として定義するプラグインはロード時に`ArgumentError`をraiseします。本番の5つのユーザーはすべて`dynamic_return` / `narrowing_facts`へ移行しました（移行表の全体はCHANGELOGの`### Removed`を参照）。それが果たしていた歴史的役割 ── 呼び出しごとにゲートされない太いフックで`FlowContribution`バンドルを返すもの ── は、いまや上記で記述した狭くコンパイルディスパッチされるDSL形式で表現されます。

#### 合成メンバーの列挙 ── `#declared_members`（ADR-113 WD4、[#1082](https://github.com/rigortype/rigor/issues/1082)）

`dynamic_return`ルールは一度に1つの呼び出しサイトに対して*型*を回答します；「クラス`User`は`email`、`name`、…を持つ」と言うことはできません。`#declared_members(class_name)`は、`rigor lens`宣言マップ（[ADR-113](../../adr/113-rigor-lens/)）がプラグイン合成メンバー ── DSL生成メンバー上ではgrepが決して見つけられないサーフェス ── に対して呼び出すクラスごとの列挙フックです。

このフックは`{name:, kind:, type:}`のHashの`Array`を返します：

- `name` ── 呼び出し側が綴るとおりのメンバー名（`String`）。
- `kind` ── 同じ形状のメンバーをグループ化する`Symbol`（`:column_reader`）；lensは1つのグループを1行の名前にまとめます。
- `type` ── プラグインがメンバー自体に対してコミットする`Rigor::Type`、またはコミットしない場合はnil。これはメンバーレベルの回答であり、型付けされた呼び出しサイトが行える最善のものではありません：書かれたレシーバー上で`user.name`を`String`に絞り込むものの、素の`name`の読み出しを型付けすることを辞退するプラグインは、ここでは`Dynamic[top]` ── nilの「回答なし」とは異なる、明示的な動的回答である`Rigor::Type::Combinator.untyped` ── を報告します。rigor-activerecordのカラムリーダーは意図的に`untyped`を報告します：メンバーレベルでの正確なカラム型はmastodonにおいて57件の偽陽性を測定したためです（#963）。

デフォルトは`[]`を返します。このフックは`check`のホットパスの外にあります（ADR-52）：lensがそれを呼び出し、`check`は決して呼び出さないため、そのコストはlensの実行だけのものです；`#prepare`が構築した状態を読み取ることができます。rigor-activerecordが最初の実装者です ── 準備された`ModelIndex`から直接、カラムリーダーとその`column?`述語、関連付けアクセサ、宣言されたスコープ、enum属性（カラム行がまだその名前を持っていない場合に限る）、および`macro_methods`（delegate / attachment / enum述語名）を列挙します。`alias_attribute`のエイリアスや、プラグインがテーブル名を導出できないモデルのカラムはリストされ**ません** ── それらに対しても何も回答しない`check`と一致しています。

#### 機械可読なケイパビリティカタログ — `rigor plugins --capabilities`（ADR-37スライス3）

`rigor plugins --capabilities`は、各プラグインが何をするのかをエージェントが学ぶために列挙する、プラグインごとの拡張プロトコルゲートを出力します。**ロードされた**プラグインのみが現れます（ロードに失敗したプラグインはケイパビリティ（capability）を一切貢献しません）。`--format json`では出力は次のとおりです:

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

5つのケイパビリティ配列は、まさに上記の狭いプロトコルの宣言的ゲートです: `node_rule_types`は各`node_rule`ノード型から、`dynamic_return_receivers`は`dynamic_return(receivers:)`から、`narrowing_facts_methods`は`narrowing_facts(methods:)`から、`produces` / `consumes`はADR-9のマニフェストフィールドから来ます。プラグインがそのサーフェスに対して何も宣言しないとき配列は空になり、テキストビューは空のサーフェスを完全に省きます。これは、プラグインコードをロードせずにゲートをgrep可能・インデックス可能に保つ契約です。

### ターゲットライブラリの呼び出し — `Plugin::Inflector` / `Plugin::Isolation` / `Plugin::Box`（ADR-39）

[ADR-39](../../adr/39-plugin-target-library-invocation/)は、プラグインがターゲットとするライブラリの**純粋で許可リストに載ったメソッドを直接呼び出す**ことを許します（PHPStan拡張が実際のフレームワークを呼び出すことのRuby版）——それらを再実装するのではなく。ライブラリの実際の振る舞いから逸脱する再実装は誤ったファクト、すなわち偽陽性です。このルールは、エンジンの定数畳み込み層が使うのと同じハーネスによって境界づけられます: 明示的な純粋メソッドの許可リスト、Rigor由来の入力、チェックされたデータ結果、そしてライブラリが到達不能なときの**辞退（決して近似しない）**。これはADR-2の、解析対象の*アプリケーション*自身のコードを実行することの禁止を**緩めるものではありません**——ターゲットライブラリは信頼された宣言済みの依存であり、プロジェクトのソースとは区別されます。

- `Rigor::Plugin::Inflector` — 実装済みのコンシューマー + Railsファミリープラグインのための共有の語形変化ヘルパー。`underscore` / `camelize` / `singularize` / `pluralize` / `classify`は実際の`ActiveSupport::Inflector`（固定された`ALLOWED_METHODS`許可リスト）に委譲します; `tableize`は意図的に委譲され**ません** ── AS自身の`tableize("Admin::User")`はスラッシュ区切りの`"admin/users"`を返し、決して有効なSQL識別子ではないため、`.tableize`は代わりにASに支えられた`underscore` / `pluralize`を`::` → `_`の平坦化と合成します。ただし、その平坦化は名前空間付きモデルに対するActiveRecordの実際のテーブル名計算では**ありません** ── ARは脱モジュール化（囲みモジュールを完全に除去）し、囲みモジュールが宣言している場合にのみ`table_name_prefix` / `table_name_suffix`を適用するため、`Admin`がプレフィックスを設定しない限り`Admin::User`は`admin_users`ではなく`users`と読まれます。唯一の呼び出し元である`rigor-activerecord`の`ModelIndex.inflected_table_name`は、`tableize`を呼び出す前に名前空間付きモデルのクラス名を脱モジュール化するので、実際には`tableize`に名前空間付きのものを渡しません。これは**近似を一切持ちません**（gemが到達不能なときは例外を投げるので、呼び出し側は黙らせるために辞退します）。`rigor-rails-routes` / `rigor-activerecord` / `rigor-actionpack` / `rigor-actionmailer` / `rigor-factorybot` / `rigor-alba`がこれを使います。
- `Rigor::Plugin::Isolation` — 呼び出しのための**選択可能な分離戦略**で、`.rigor.yml`の`plugins_isolation:`キーまたは`RIGOR_PLUGIN_ISOLATION`によって選ばれます。**環境変数は設定に優先します**: これはオペレーターの1回の呼び出しごとのオーバーライドであり（1台のマシンでforkワーカーが異常動作する場合、forkできないCIイメージ）、コミットされたファイルが拒否権を行使できるオーバーライドはオーバーライドではありません;また、YAMLがパースされる前に、`exe/rigor`が環境変数単独に基づいて`RUBY_BOX=1`で再execするため、`ruby_box`が機能しうる唯一の順序付けでもあります（ADR-87 / ADR-104 boot-slim）。したがって設定ファイル内の`plugins_isolation: ruby_box`は環境変数を名指す`ConfigurationError`となり、別の戦略へ沈黙のうちにフォールバックすることはありません（[#911](https://github.com/rigortype/rigor/issues/911)）。3つのバックエンドにわたる1つの`call(feature:, receiver:, method:, args:)`インターフェースで、**`process`がデフォルト**:
  - `process`（デフォルト） — 単一のforkされた**永続ワーカー**（呼び出しごとではなく、一度だけforkして再利用）がライブラリをロード + 呼び出し、Marshalパイプ経由でデータを返します;ワーカーのクラッシュ（`SIGSEGV`さえも）は封じ込められます——親は辞退して再生成します。`fork`が利用できない場所では`none`にフォールバックします。
  - `none` — メイン空間にロードして直接呼び出します（分離なし;forkなしのフォールバック + 明示的なオプトアウト）。
  - `ruby_box` — `Ruby::Box`（`Rigor::Plugin::Box`; `exe/rigor`は`RUBY_BOX=1`のもとで再execします）の内部で呼び出します。モンキーパッチ + バージョンをインプロセスで分離します。実験的。再execの前に、`Rigor::Plugin::BoxProbe`はRuby Bug #22260の最小限の再現コード（`Ractor.make_shareable`によって分離されたクラス本体procがそのboxを失い、最初のメソッド呼び出しでsegfaultする）を、空の`RUBYOPT`と10秒のデッドラインの下、`RUBY_BOX=1`の子Rubyで実行します。シグナルによって強制終了された子プロセスのみがバグとして報告されます;誤った答えを出力したり、非ゼロで終了したり、起動できなかったり、タイムアウトしたり、`Ruby::Box`が非アクティブであると報告したものは、その通りに報告されます。いずれの場合もランチャーはstderrに通知を書き込み（`-W0`で隠蔽できないよう`$stderr.puts`を使用）、`RIGOR_PLUGIN_ISOLATION=ruby_box` / `RIGOR_BOX`を落として、設定された戦略の下で実行します。`RUBY_BOX`がすでに（手動またはラッパーによって）設定されており、`Ruby::Box`がアクティブである場合、プロセスはRigorコードが実行される前にbox内部で起動しているため、ランチャーはそこでも同じプローブを実行します: 拒否された場合はstderrに1行の通知を書き込み、`RUBY_BOX`（およびあらゆる`ruby_box`要求）を削除して自身を再execします;パスした場合は設定されたままの`RUBY_BOX`を保持します。いずれの再execも内部の`RIGOR_BOX_PROBED`マーカーを運ぶため、子プロセスは再度プローブも再execも行わず、Rigorがロードされる前にそれをクリアします。判定結果は、`XDG_CACHE_HOME`が絶対パスである場合は`$XDG_CACHE_HOME/rigor/ruby-box-probe/`配下に、そうでなければ`$HOME/.cache/rigor/ruby-box-probe/`配下にキャッシュされます;相対パスまたは空の`HOME`はキャッシュをオフにします。キーは`RUBY_VERSION`、`RUBY_PATCHLEVEL`、`RUBY_REVISION`、`RUBY_DESCRIPTION`、Ruby実行可能ファイルのパス、およびプローブスクリプトです。パス、クラッシュシグナル（`SEGV` / `BUS` / `ABRT` / `ILL`）、または非アクティブな`Ruby::Box`のみがキャッシュされます。開始できない、タイムアウトする、または別の方法で失敗するプローブは応答されますが次回再実行されるため、プローブがタイムアウトするRubyは該当するすべての実行で10秒のデッドライン（`DEADLINE_SECONDS`）を支払うことになります。読み取れないキャッシュファイル、またはフォーマット行が現行のものでないキャッシュファイルはミスとして扱われ、失敗したキャッシュ書き込みは無視されます。キャッシュされた判定結果に有効期限はありません: 修正を含めてRubyをインプレースで再ビルドした後は、ランチャーが再度プローブするように`$XDG_CACHE_HOME/rigor/ruby-box-probe`（または`~/.cache/rigor/ruby-box-probe`）を削除してください; `RUBY_REVISION`または`RUBY_DESCRIPTION`が変更されたビルドはいずれにせよミスします。
- `Rigor::Plugin::Box` — `ruby_box`戦略を支える`Ruby::Box`ラッパー（`enabled?` / `require_feature` / `eval`）。

ターゲットライブラリのファクトを必要とするプラグインは`Plugin::Inflector`を（または、新しいライブラリの場合は独自の許可リストを持つ`Isolation.call`を）呼びます;分離が重要なとき、ターゲットをメイン空間に直接`require`することは決してありません。ターゲットgemへの本番依存は、プラグイン自身のgemspecに属します。

### `Rigor::Plugin::Manifest`

1つのプラグインのアイデンティティを記述する凍結値オブジェクト。フィールド：

| フィールド | 型 | 目的 |
| --- | --- | --- |
| `id` | `/\A[a-z][a-z0-9._-]*\z/`に一致する`String` | 安定した識別子；`PluginEntry#id`と`plugin.<id>.<rule>`診断プレフィックスとして使用される。 |
| `version` | 空でない`String` | プラグインバージョン；キャッシュ無効化のため`PluginEntry#version`に格納される。 |
| `description` | `String?` | 人間が読めるサマリー。 |
| `config_schema` | `{ String => Symbol \| { kind:, default: } }` | 受け入れられるconfigキーと値の**種類**（kind、`:string`・`:boolean`・`:integer`・`:array`・`:hash`・`:any`）のマッピングで、宣言された**デフォルト**（default）をオプションで担う（ADR-40;下記の_宣言されたconfigデフォルト_を参照）。 |

以下の**拡張フィールド**は`0.1.x`サイクルを通じて追加されました。すべてオプションで、1.0前のプラグイン契約に対して追加的です;これらを1つも宣言しないプラグインはただのファイルごとのアナライザーです:

| フィールド | 型 | 目的 |
| --- | --- | --- |
| `target_gems` | `Array<String>` | このプラグインがモデル化するgem、`Gemfile.lock`が綴るとおりの表記（ADR-96 WD1）。プラグイン名から導出可能ではない ── `rigor-factorybot`は`factory_bot`をモデル化し、`rigor-rspec`は`rspec-core`をモデル化し、`rigor-rails-routes`は`actionpack` / `railties`をモデル化する ── ため、推論されるのではなく宣言されます。gemをモデル化しないプラグイン（`rigor-typescript-utility-types`）に対しては空のリストが意味のある回答であり、そのようなプラグインについて助言されることはありません。`Plugin::BundledCatalog`によって、そしてそれを通じて`rigor doctor` / `rigor skill describe`のプラグインギャップ助言（ADR-96 WD2）によって読まれ、これらの名前をロックファイルの`DEPENDENCIES`セクション（リストされたアンブレラgem（`rails`など、プロジェクトが自身でその構成要素を名指すことのないgem）向けの`lib/rigor/plugin_gap_advisory.rb`の`UMBRELLA_GEMS`テーブルを通じて展開されたプロジェクト自身の依存関係）と照合し、解決されたグラフとは決して照合しません。プラグインを名指すことは決してそれをロードしません: gemの存在は助言のための証拠であり、実行のためのものではありません。カタログはidごとに1つのエントリーを保持します: エンジンの`plugins/`ツリーの下で定義されたクラスがそのidを勝ち取り、匿名またはサードパーティのクラスはバンドルされたクラスが要求しないidに対してのみ参照されます（#982）;カタログは助言するだけであり、レジストリは依然としてidごとに2つ目のクラスを拒否します。 |
| `produces` | `Array<Symbol>` | このプラグインが公開するクロスプラグインファクト（ADR-9）。 |
| `consumes` | `Array<Consumption>` | このプラグインが読むクロスプラグインファクト（`{ plugin_id:, name:, optional: }`）;ローダーのトポロジカル順序付けを駆動する（ADR-9）。 |
| `signature_paths` | `Array<String>` | プラグインが貢献するRBSシグネチャディレクトリ、プラグインgemルートからの相対;`Loader`が解決し環境にマージする（ADR-25）。 |
| `owns_receivers` | `Array<String>` | ディスパッチルーティングのためにこのプラグインが所有するレシーバークラス名。 |
| `rbs_complete_extends` | `Array<String>` | `rbs_complete_ancestors`の`extend`エッジのツイン：このプラグインの`signature_paths:`がそのRBS**インスタンス**サーフェスを**完全に**宣言しているモジュール名。リストされた`M`に対する`extend M`を本体に含むRubyソースクラスまたはモジュールは、`M`の宣言されたインスタンスメソッドを通じてシングルトン側の呼び出しを解決する ── `class F; extend T::Sig; sig { ... }; end`は`T::Sig#sig`に到達する（issue #1097）。この探索は検出された各スーパークラス上の`Environment#singleton_extended_modules`も参照するため、`class Doc < T::ImmutableStruct`は`T::ImmutableStruct`自身のRBS宣言された`extend T::Sig`を拾い上げる。スーパークラスブリッジと同じガードが適用される：RBS認識されたレシーバーは直接ルックアップを通じて回答し、より近いソース`def self.x`はブリッジをシャドウし、プロジェクトクラス（または許可リストにないRBSモジュール）へと解決されてメソッドを定義する候補はそのエッジを所有して探索全体を停止させる ── 後続の`extend`やRBSスーパークラスは検索されず、`MacroBlockSelfType`と一致する。宣言されたサーフェスが部分的であるモジュールはここに属さない ── ブリッジが実際の呼び出しを`call.undefined-method`として誤って報告してしまうからである。より近いソース`def self.x`は実行された後にのみシャドウする：`Scope#singleton_def_shadows_call?`は`discovered_deferred_ranges`テーブルを通じて呼び出しに対してそれを順序付ける ── def / block / lambda本体内の呼び出しは呼び出し時に実行され、同じクラスの同名defが既知である場合にのみシャドウされる一方で、先行評価されるクラス本体の呼び出しは、自身の前に開始する同じクラスの同名defによってのみシャドウされる。 |
| `rbs_complete_ancestors` | `Array<String>` | このプラグインの`signature_paths:`が、サポート対象のDSLサーフェスに対して完全に宣言しているRBSサーフェスのクラス名（ADR-43 WD4）。リストされたクラスのRubyソースサブクラスは、継承された呼び出しを祖先のRBSへとブリッジし ── `RbsDispatch`許可リストのマニフェスト宣言側の半分 ── 、宣言されたメソッドの戻り値型とブロックパラメータがすべてのサブクラス上で解決されるようにし、`initialize`以外の宣言済みメソッドをオーバーライドするサブクラスの`def`がその宣言からパラメータを束縛するようにする（#2681）。このブリッジはシグネチャルックアップ**のみ**である: サブクラス自体はRBSの外側に留まり、3つのシグネチャ参照ルールは**レシーバー**自身のクラスがRBS既知であるかどうかでゲートされるため、レシーバーがサブクラスである**あらゆる**呼び出し──未宣言のものだけでなく、リストされた祖先が完全に宣言している名前を含む──では`call.undefined-method` / `call.wrong-arity` / `call.argument-type-mismatch`は発火しない（ADR-43コンテキスト §「改訂2026-11-15」）。したがってクラスをリストしてもサブクラス上で偽陽性を生むことはなく、不正確なリストが損なうのは下記の精度である。ここで未宣言の名前を静かに保っているのは`open_receivers:`ではなくレシーバーゲートだが、リストされたクラス自身がレシーバーである呼び出しをカバーするため、実行時にサーフェスが生成されるDSLに対して`open_receivers:`と組み合わせることが誠実な組み合わせである点は変わらない。サブクラスまたはより近いソース祖先上の同じ名前のプロジェクト`def`はブリッジをシャドウする。宣言されたサーフェスが正確であるクラスのみがここに属する ── 実行時に存在しないシグネチャメンバーは、真に失敗する呼び出しを沈黙のうちに解決させてしまう。 |
| `open_receivers` | `Array<String>` | メソッドのサーフェスが有界でないレシーバークラス名 ── たとえば`ActiveRecord::Relation`は、ユーザーが宣言したすべての`scope`をそのモデルへ委譲する（ADR-26）。そのようなクラスは`call.undefined-method`から丸ごと免除され、さらに、そのクラスが宣言したのではなく**継承した**メソッド名については、シグネチャを読む2つのルール（`call.wrong-arity`・`call.argument-type-mismatch`）からも免除される: 祖先の名前と衝突する委譲された名前（`relation.open` → `Kernel#open`）は、その呼び出しが実行しないシグネチャへ解決されるからだ。オープンクラス自身が宣言するメソッドは両方の検査を保つ;祖先を通じて本当に持っているメソッド（Relation上の`Enumerable`）も検査を失う ── 判定基準は委譲かどうかではなく定義サイトである。このフィールドは、プロジェクトが宣言元のプラグインをロードして初めて有効になる。他に2つのプラグイン非依存のソースが同じ`CheckRules::ReceiverPredicates.unbounded_receiver_surface?`ゲートに供給する: `RbsLoader#synthesized_type_names`スタブ型、および（issue #632、さらに#660で追跡）`CheckRules::ReceiverPredicates::GEM_OVERLAY_OPEN_RECEIVERS` ── マニフェストフィールドではなく単なる定数であり、Rigor自身のバンドルされたgemオーバーレイRBS（`data/gem_overlay/`、ADR-72）が、宣言が部分的であることを知って宣言しているクラス向けである。自動適用されるオーバーレイには`open_receivers:`エントリーが存在するためのプラグインマニフェストがないため、それがオープンと宣言するレシーバー（`ActiveSupport::Duration`、`method_missing`を介して未宣言のメンバーをラップされた数値に転送する）は、プラグインがロードされているかどうかとは無関係に保護を必要とする; `rigor-activesupport-core-ext`も同じクラスを自身の`open_receivers:`にリストしているため、設計上2つのソースはそこで重複している ── どちらか一方だけで十分であり、定数はマニフェストフィールドが構造的に到達できないオーバーレイ単独の場合をカバーするものである。ただし、その定数への所属それ自体は十分ではない: `CheckRules::ReceiverPredicates.gem_overlay_loaded?`はさらに、今実行でACTIVESUPPORTのRigor自身の部分的宣言が実際にロードされたこと ── `RbsLoader#signature_paths`が`data/gem_overlay/activesupport/`自体、すなわち`RbsLoader.gem_overlay_sig_paths(["activesupport"])`が再構築する正確なPathname（自動適用されるオーバーレイ）を含むか、または`RbsLoader.gem_overlay_twin_signatures_loaded?`に一致するもの（バンドルされたプラグインツイン自身の`sig/`、プロジェクトが`plugins:`ではなく`signature_paths:`経由で配線するときに到達する ── issue #672、オーバーレイは身を引きツインのマニフェストなしの宣言がロードされる唯一のものになる）を含むこと ── を要求する。そうでなければ、そのgemをロックしたことがなく、たまたま自身で同じ完全修飾名のクラスを所有しているプロジェクトが、そのクラスでの`call.undefined-method`のカバレッジを沈黙のうちに失ってしまうことになるからである。定数の両メンバーは`ActiveSupport`クラスであるため、ディレクトリ分岐はactivesupportオーバーレイのみをキーとし、「任意の`data/gem_overlay/`ディレクトリ」をキーとすることは決してない: #2857は2つ目のバンドルされたオーバーレイ（`:rbs_collection`カバレッジの下で適格な`addressable`）を追加しており、collectionプロジェクトはactivesupportオーバーレイが未ロードのままそれをロードできるため、任意のオーバーレイゲートではそれらの宣言を一度もロードしていない実行で`ActiveSupport::Duration` / `ActiveSupport::Concern`が開かれてしまう。これは、宣言元のプラグインのロードを要求することによって`open_receivers:`が無料で得ていた「その保護はRBSがアクティブであるまさにそのときにアクティブになる」という特性（ADR-26 WD1）を復元する。 |
| `type_node_resolvers` | `Array` | カスタムなRBS型名解決を貢献する`Plugin::TypeNodeResolver`エントリー（ADR-13）。 |
| `protocol_contracts` | `Array<ProtocolContract>` | パススコープの振る舞い契約（`path_glob` + `method_name` + `singleton` + param/return型 + 重大度）;provide-and-check（ADR-28）。 |
| `source_rbs_synthesizer` | `#call(path) -> String?` | env構築時にプロジェクトソースファイルからRBSを合成する呼び出し可能オブジェクト（例: rbs-inline取り込み）（ADR-32）。ソースが戻り値型を与えなかったメンバーを放出しなければならないシンセサイザーは、プレースホルダーの戻り値を宣言するのではなく、そのメンバーに`%a{rigor:v1:inferred-return}`注釈を付けなければならず（MUST）（[rbs-extended.md](../../type-specification/rbs-extended/)）、これによりメンバーが宣言されたまま保たれつつ呼び出し元は推論された型を保持します（[ADR-93](../../adr/93-default-rbs-inline-ingestion/) WD6）。その出力は、ファイルのバイト列、プラグインの設定、およびエンジンの純粋関数でなければならず（MUST、その`Cache::Store`エントリーが依拠するキー）、マニフェストは`#prepare`が実行されることなくそれを宣言しなければなりません（MUST）。インクリメンタルセッションは、`--incremental`クロージャを決定するために未準備のレジストリから各ファイルの出力をダイジェスト化します（[ADR-89](../../adr/89-semantic-propagation-gates/) 2026-09-28修正条項）。`#prepare`内でのみ宣言されたシンセサイザーは実行後に検出されます: ゲートは信頼不能となり、ファイルを変更するすべての`--incremental`実行はプロジェクト全体を再解析します（[#1536](https://github.com/rigortype/rigor/issues/1536)）。出力が他の何かに依存するシンセサイザーは検出不能であり、その陳腐化した出力はプラグインキャッシュおよびゲートの双方から同様に提供されてしまいます。 |
| `block_as_methods`, `heredoc_templates`, `trait_registries` | `Array<Plugin::Macro::*>` | ADR-16のマクロ / DSL展開基板のティア（A / C / B）。値オブジェクトの形状は[`macro-substrate.md`](../macro-substrate/)で仕様化されています。 |
| `template_globs` | `Array<String>` | このプラグインがテンプレートユニットへとコンパイルするファイルのプロジェクト相対glob ── 復活したADR-16ティアD（ADR-60 WD1で削除された`external_files:`が、[#392](https://github.com/rigortype/rigor/issues/392)で需要駆動のテンプレートユニットとして復活）。純粋なクレームであり、変換自体は後述の`#template_units_for_file`。マニフェスト構築時に絶対globと`..`セグメントは例外を送出する。[`macro-substrate.md`](../macro-substrate/#テンプレート単位--templateunit-template_globs--template_units_for_file392) § テンプレート単位 で仕様化。 |
| `nested_class_templates` | `Array<Plugin::Macro::NestedClassTemplate>` | enum形状のブロックDSL（`variant <Const>, <Type>`）からのネストされたサブクラス放出;メソッドだけでなくクラスを生み出すマクロ基板ティア（ADR-36）。[`macro-substrate.md`](../macro-substrate/)で仕様化されています。 |
| `hkt_registrations`, `hkt_definitions` | `Array` | 軽量HKTの型関数登録（ADR-20）。 |
| `additional_initializers` | `Array<AdditionalInitializer>` | クラス（およびそのサブクラス）上のどの`initialize`以外のメソッドがivar状態も確立するかを宣言する`{ receiver_constraint:, methods:, block_methods: }`エントリー——`methods:`は`def`形式（`def setup`）向け、`block_methods:`はブロック付き呼び出し形式（`before { … }`・`let(:x) { … }`）向け;少なくとも1つは空でないことが必要。`ScopeIndexer`の書き込み前読み込みnil健全性ゲートに供給する（ADR-38）。 |
| `per_invocation_classes` | `Array<String>` | 各インスタンスが厳密に1つのエントリーポイント（アクション）にのみ仕えるクラス名。これにより子孫の2つの異なるアクションにおけるivar書き込みが同時に生存することはない（[ADR-125](../../adr/125-per-invocation-classes/)）。先頭の`::`は落とされる。`Registry#per_invocation_classes`はそれらを集約し、`Registry#per_invocation_class?`は厳密一致のメンバーシップを返す。`def.ivar-write-mismatch`がこのフィールドを読む: 下記の_呼び出し単位クラス_を参照。`rigor-actionpack`は`ActionController::Base`と`ActionController::API`を宣言し、`rigor-actionmailer`は`ActionMailer::Base`を宣言する。 |
| `per_invocation_non_action_macros` | `Array<Symbol>` | リテラルのSymbol / String引数またはインライン`def`引数がアクションではないpublicメソッドを名指すクラス本体マクロ（`before_action :load`、`helper_method :current_user`）。このマニフェスト自身の`per_invocation_classes`向け（ADR-125）。`per_invocation_classes`が空のときは拒否される。`Registry#per_invocation_non_action_macros(class_name)`は`class_name`を宣言するマニフェスト群にわたるユニオンを返す。 |
| `effect_root` | `/\A[a-z][a-z0-9]*(?:-[a-z0-9]+)*\z/`にマッチする`String?` | このプラグインが開くことを求めるエフェクトラベルのルート（[ADR-103](../../adr/103-effect-labels/) WD2）。ファーストパーティのバンドルプラグインにのみ認められる;下記の_エフェクトの貢献_を参照。 |
| `effect_labels` | `Array<String>` | このプラグインがランのボキャブラリーへ登録するエフェクトラベル（ADR-103 WD2）。 |
| `effect_attributions` | `Array<EffectAttribution>` | このプラグインがモデル化するフレームワークへの呼び出しが何をするか（ADR-103 WD6 / WD10）。 |
| `effect_edges` | `Array<EffectEdge>` | 構文が含まないフレームワークの呼び出しグラフのエッジ —— コールバック、`perform_now`、メーラー本体（ADR-103 WD10）。 |
| `effect_entry_points` | `Array<EffectEntryPoints>` | 名前付きの`effects.snapshot.reach:`プリセット（ADR-103 WD14）。 |
| `effect_ancestry` | `Array<EffectAncestry>` | このプラグイン自身のgemが導入し、プロジェクトのソースが決して書かない祖先エッジ（ADR-103 WD17）。バンドルプラグイン限定;下記の「解消とファーストパーティの資格」を参照。 |

`#validate_config(config)`はエラー文字列の配列を返します；ローダーは空でない結果を`LoadError`に変換します。各拡張フィールドは`Manifest#initialize`で独自のバリデーションを持ちます。

#### 呼び出し単位クラス —— `per_invocation_classes` / `per_invocation_non_action_macros`（[ADR-125](../../adr/125-per-invocation-classes/)、issue #575）

クラスが**呼び出し単位（per-invocation）**であるのは、ロードされたいずれかのプラグインが`per_invocation_classes:`に列挙した名前であるか、その子孫であるときです。継承関係はクラスのインスタンス`Scope::ResolutionChain`から読み取られるため、プロジェクトのスーパークラスチェーン（`RolesController < ApplicationController < ActionController::Base`）もカウントされます。プロジェクトの祖先は名前で一致します。外部スーパークラスは、環境が知っている最初の候補表記を通じて、名前またはRBSの`:equal` / `:subclass`順序によって一致します。環境がそれらのいずれも知らない場合、文字どおり宣言された名前である候補が一致しますが、いずれかの候補がプロジェクトの宣言するクラスを名指している場合は除きます。途中で切れたチェーンや曖昧な表記は呼び出し単位になりません。

呼び出し単位クラスの**アクション**とは、そのクラスのメソッドのうち次の両方を満たすものです:

- publicであること。`initialize`およびその他の暗黙的にprivateなライフサイクルフックは決してpublicではなく、ディスカバリテーブルが可視性を確定できない（不在または競合している）メソッドもpublicではありません;
- 宣言元マニフェストのどの`per_invocation_non_action_macros:`エントリーによっても、書き込みを保持するファイル内の同じクラスのクラス本体にあるレシーバーなし（または`self.`）呼び出しのリテラルSymbol / String引数またはインライン`def`引数を通じて名指されていないこと。別ファイルのマクロや、ブロック引数またはlambda引数は何も名指しません。

`def.ivar-write-mismatch`は、分岐する書き込みWがアクション内にあり、かつ同じクラス内の同じivarの競合するすべての書き込み（非nilで、Wとは異なる具象クラス）がWのメソッドとは異なる名前のアクション内にあるとき、Wを差し控えます。

それ以外のすべては従来どおり報告されます: privateまたはprotectedメソッド内、非アクションマクロが名指すメソッド内、`initialize`内、あるいはW自身のメソッド内の競合する書き込みは所見を保ちます。このルールはアクションがどのヘルパーに到達するかを算出しません。別のアクションを呼び出すアクション、および別ファイルのマクロのみで名指されるかコールバックブロックまたはlambda経由でのみ到達するpublicメソッドは報告されません。

#### エフェクトの貢献 —— `effect_root` / `effect_labels` / `effect_attributions` / `effect_edges` / `effect_entry_points` / `effect_ancestry`（[ADR-103](../../adr/103-effect-labels/)、issue #387）

**ステータス: #387時点で規範的**。フレームワークをモデル化するプラグインは、アプリケーションのソースをどれだけ読んでも回復できないエフェクトに関する事柄を知っています: `save`はクラス本体のコールバックを走らせること、`perform_later`はSidekiqの下ではRedisへの書き込みでSolid Queueの下ではデータベースへの書き込みであること、`Rails.env`は可変なプロセス状態であること。この6つのフィールドが、プラグインがそれを言う方法です。

プラグインがここで宣言するものはすべて**宣言的かつ凍結済み**です: StringとSymbolの上に組み立てた値オブジェクトで、Marshalクリーンで、プロセスごとに一度`Rigor::Effects::PluginFacts`へコンパイルされます。エフェクト走査の中でプラグインコードが走ることはありません —— ADR-103 WD13はそこで解決・走査・型付けする何かを禁じており、コールバックは収集ウィンドウがまたぐフォークプールの境界も生き延びられないでしょう。

##### エフェクトがオフのときのコスト

マニフェストの確保を超えてゼロです。`Plugin::Registry#effect_contributions`は**遅延**です —— 遅延である唯一の集約で、プラグインがプロジェクトファクトから行を計算してよい（MAY）ためです（rigor-activejobは`config.active_job.queue_adapter`を読みますが、これは`IoBoundary`の読み取りです）—— そして、エフェクトが無効（`effects: false`）のときは何もこれを呼びません。`effects: false`の下での`rigor check`はバイト単位で同一で、余分なファイルを1つも開きません。

##### 行がどのチャネルに属するか

プラグインがフレームワークのメソッドに色を付ける方法は2つあり、その選択は好みの問題ではありません:

| プラグインが… | チャネル | 理由 |
| --- | --- | --- |
| そのメソッドのRBSシグネチャを既に出荷している | `signature_paths:`内の`%a{rigor:v1:effect …}` / `%a{pure}` | Tier 1。アノテーションは**受理済みシグネチャ**の層に乗ります。ADR-103 WD6が型について既に信頼している層で、境界は`Effects::EnvelopeIndex`によって呼び出し箇所にインポートされ、解消します。rigor-activerecordの`sig/active_record/relation.rbs`が実例です —— ビルダー／実体化子の分割はそこにあります。ファイルが既にその線を引いているからです。クラスが定義しているが出荷シグネチャが省略しており、既存の行がカバーしていないメソッドを束縛するために、それを宣言しても型が変わらない場合、プラグインはそれをシグネチャに追加します。`open_receivers:`クラスでは未宣言のメソッドはすでに`untyped`として型付けされるため、`-> untyped`宣言によって境界が追加され、宣言されたすべてのメソッドが受ける呼び出しチェック（`call.wrong-arity`、`call.possible-nil-receiver`）が追加されます。そのパラメータリストは、クラスおよびクラスとして型付けする各オーバーライドが受け入れるすべての呼び出しを受け入れなければなりません（MUST）。`Relation#insert` / `insert!` / `upsert`がその事例です。 |
| 出荷していない、あるいはアプリごとにメソッドを名指しできない | `effect_attributions:` | アソシエーションのリーダー、`find_by_*`、スコープ、Relation上の`Enumerable`委譲は、プロジェクトごとに異なるか、宣言すればメソッドの**型付け**を変えてしまうものです。プラグインがシグネチャをまったく出荷していないクラスも同様です。 |

1つの行が両方にあってはなりません: 1つのメソッドに2つのチャネルは1つのファクトに対して2つの起点を生み、`rigor effects explain`では重複として読めてしまいます。

境界は、名指すクラスだけでなく、**プラグインが宣言クラスとして型付けするすべての実行時クラス**に対して記述されます。プラグインがサブクラスのインスタンスを基底クラスとして型付けする場合、サブクラスに対する呼び出しがインポートするのは基底の境界であるため、サブクラスのオーバーライドも受け入れなければなりません（MUST）。rigor-activerecordは、`has_many`リーダーおよびその上で呼び出されるすべてのクエリビルダーを`ActiveRecord::Relation[Model]`として型付けします。リーダーは実際には`CollectionProxy`を返し、ビルダーは`AssociationRelation`を返し、双方の`build`は新しいレコードを関連のターゲットにプッシュします。したがって、素のRelationの`build`は何も変更しないにもかかわらず、`Relation#build`は`writes-this`を担います。サブクラスのみが定義するライター（プロキシの`<<`）は、基底クラスをキーとする`effect_attributions:`行となります。基底クラスにのみ適合する境界は、呼び出し元が依然として保持しているオブジェクトを変更するメソッドに`%a{pure}`を与えてしまうことになります。

この規則は境界だけでなくパラメータリストにも適用されます（§ `Rigor::Plugin::Manifest`の`signature_paths`行）。プロキシの`delete_all(dependent = nil)`こそが、素のRelationや`AssociationRelation`が取らないオプショナル引数を`Relation#delete_all`が宣言する理由です。その結果、チェックはそれらのいずれかに対する`delete_all(:nullify)`（実行時に`ArgumentError`を発生させる）を見逃すことになります。これは`build`の`writes-this`と同じトレードオフです: 基底クラスにのみ適合する宣言は、有効なRailsコードに対して`call.wrong-arity`を報告してしまいます。

境界はまた、**フレームワーク自身の実装が任意のパスで実行するすべての読み取りと書き込み**も名指します。兄弟リーフ同士は互いを包摂しないため、書き込みの前や失敗した書き込みの後にクエリを実行するライターは、`io.db.read`と`io.db.write`の双方を担います。rigor-activerecordの`find_or_create_by`は`find_by`の後にcreateを行うものであり、`destroy_all`は破棄するレコードをロードします。フレームワークが別のレシーバーに委譲するクラスメソッドは、そのレシーバーの境界を担います: `Model.update_all`は`Model.all.update_all`です。2種類の処理はそこから除外されます。スキーマのリフレクションはその1つであり、これをカウントするとすべてのクエリビルダーが読み取りになってしまうためです。もう1つは、`dependent:`や`touch:`などのアソシエーションオプションが登録するものを含む、モデルのコールバックとバリデーターです。これらはモデルに属し、`effect_edges:`戦略がそれらを運ぶことができる唯一のチャネルです。今日の戦略はシンボル引数のコールバックマクロと一意性バリデーターを運ぶため、それらのアソシエーションオプションが登録する読み取りは何によっても運ばれません。プロキシがどのアソシエーションを表すかはコールバックではありません: `has_many :through`プロキシの`delete_all`は最初にそのターゲットをロードするため、境界はその読み取りをカウントします。

`io.db.transaction`はまだこの規則に縛られていません。自身の周囲にトランザクションを開く書き込みにはラベル付けされません: `save`の暗黙のトランザクションや、`create_or_find_by`およびプロキシの`create`内の明示的なトランザクションにはラベル付けされません。rigor-activerecordのプロキシライター行と、その`transaction` / `with_lock`行はそれを担います。

##### `EffectAttribution`

`Rigor::Plugin::EffectAttribution.new(receiver:, method:, labels:, why:, singleton: false, narrow: nil,
discharge: false, within: nil, on_result: false, taint: nil, callee: nil, callee_fallbacks: nil,
responds: false)`。

`why:`は**必須かつ空でない**こと。`data/effects/core.yml`のすべての行が1つ要求するのとまったく同じです: 理由の述べられていないラベルは、誰もレビューできない主張です。

`labels:`は呼び出し先（callee）の本体ではなく**呼び出し（call）**を記述します。行はスキャンがコアミューテーターに適用する所有権の判定を実行できないため、語彙には「他のオブジェクト」への書き込みを表すラベルがありません。行は暗黙的self呼び出しおよび呼び出し元の`self`を通じて到達する状態に対して`writes-this`を指定します。リクエストスコープの状態は呼び出し元自身のものではありません: rigor-actionpackの`session[:k] = v`は`writes-global.session`、`redirect_to`は`writes-global.headers`であり、PHPの`$_SESSION`や`header()`と同様です。行が配置できないオブジェクトへの変更は書き込みラベルを持たないため、rigor-activerecordの関連ライター（`<<`、`push`、…）は`io.db.*`ラベルのみを持ちます。クラスレベルまたはプロセスグローバルな状態への変更はどのフレームにも属さず、どちらの場合も`writes-global`となります（rigor-railtiesの`Rails.application.reload_routes!`など）。RBSエンベロープは逆であり、呼び出し先自身の本体を束縛するためです（[`effect-labels.md`](../../type-specification/effect-labels/) § 呼び出し箇所における宣言レーン）。

`receiver:`は3通りのいずれかで綴られ、その綴りがマッチング規則を選びます:

| 綴り | 例 | マッチ対象 |
| --- | --- | --- |
| クラス名 | `"ActiveRecord::Base"` | レシーバーが射影されるクラス。**プロジェクト自身の`class … <`行を通じて**たどる。1行でアプリのすべてのモデルに届く。 |
| レシーバーパス | `"Rails.cache"` | 書かれたとおりのレシーバー*式*。`Rails.cache`は`config.cache_store`が名指しする何かを返すので、キーにできるクラスがない。 |
| selfパス | `"self.session"` | 同上、ただし暗黙のselfをルートとする。`within:`を運ばなければならない（MUST）—— 無関係なプロジェクトクラス内のレシーバーなし`session`は別の`session`である。 |

`on_result: true`はクラス名の行を1リンク外側へずらします: **そのクラスへの呼び出しが返したもの**に対する呼び出しにマッチします。`UserMailer.welcome(u).deliver_now`と`WelcomeJob.set(wait: 1.hour).perform_later`が、これを必要とする2つのイディオムです —— 中間のオブジェクトは誰も型を宣言していない遅延の`MessageDelivery` / `ConfiguredJob`ですが、それを生み出したクラスはすぐそこに書かれています。

継承の走査はクロスファイル発見事前パスの`discovered_superclasses`を読みます —— プロジェクト自身の宣言であって、意図的にRBSの祖先チェーン**ではありません**。RBSを読めば、行の到達範囲がプロジェクトがたまたま`rbs prototype`を走らせているかどうかの関数になり、貢献が無関係なツールとともに現れたり消えたりしてしまいます。モデルがRBSでのみ宣言されているプロジェクトはプラグインの帰属も汚染も得ません。それがフェイルクワイエットの方向です。

`narrow:`は`Rigor::Effects::Narrowing`ハンドラを名指しし、行では決められない問いを呼び出し自身の引数リテラルで決着させます: `connection.execute("UPDATE …")`は書き込みで、`execute(sql)`は`io.db`のままです。

`taint:`は、行が境界を述べつつ、その境界が話の全部ではないと言うことを可能にします。`template-not-analysed`と`opaque-callable`に限定されます —— フレームワークモデルが正直に見えないと言える、たった2つのものです。`render`がその事例です: コントローラーがすることは完全に述べられており、テンプレートがすることはレンダー箇所がテンプレート自身のユニットにエッジで結ばれるまで未知です。

##### `callee:` ── エッジでもあるフレームワークメソッド（[#1048](https://github.com/rigortype/rigor/issues/1048)）

`callee:`は`Rigor::Effects::CalleeRule`ルールを名指しし、まったく同じ理由から`narrow:`とまったく同じ形状をしています：プラグインは**名前**を供給し、エンジンが戦略を所有します。ブロックはファイルごとのエフェクトスキャン ── [ADR-103](../../adr/103-effect-labels/) WD13が解決、探索、型付けを行うあらゆるものを禁じている唯一の場所 ── の内部で実行されなければならず、フォークプール / Ractorの境界を越えて存続できません。ルールは呼び出し自身の引数リテラル、ユニットのオーナークラス、およびユニット自身のキーを読み、**それ以外は何も読みません**：データフローなし、型検査への問い合わせなし、ファイルシステムなし。

`UsersController`内の`render :show`は同期的にインプロセスで`app/views/users/show.html.erb`を実行し、[#393](https://github.com/rigortype/rigor/issues/393)以降、そのテンプレートは同じサマリーテーブルに配置される`view:users/show.html`をキーとするエフェクトユニットです。`effect_edges:`ではこれを綴ることができませんでした ── そのペイロードはレシーバーの*クラス名*であり、クラス本文上にユニットを鋳造するためです。そのため、エッジは呼び出し箇所において、作者が書いたリテラルからここで生成されます。

| ルール | 適用対象 | 読み取るもの |
| --- | --- | --- |
| `rails_render` | コントローラー内の1つの呼び出しノード | `render :show`、`render "show"`、`render "users/show"`、`render template:`、`render action:`、`render partial:`（`collection:`の有無に関わらず） |
| `rails_render_partial` | テンプレートユニット内の1つの呼び出しノード | 同上、ただし**裸の引数はパーシャルとして読み取られ**、`layout:`もパーシャルとして読み取られる（ビューにおいてそれらが意味するもの） |
| `rails_implicit_render` | ユニットごとに1回、そのオーナーとその自身のキーから | なし。生成するファクトは本文が呼び出しをまったく行わなかったこと |

リテラルのみからターゲットを確定できないルールは**nil**を返し、nilは`taint:`を含めてその箇所を元の状態のまま残します。実行のテーブルにユニットが存在しないキーを返すルールは何にも解決されないエッジを生成し、行の`taint:`は`FileCollection::Edge#taint_if_unresolved`から**伝播器（propagator）によって**シードされます ── 成功時に差し引くのではなく失敗時に追加されるため、不動点の各ステップは単調性を保ちます。これら2つのルールの組み合わせこそが、`render foo`、`render json:`、およびプラグインがコンパイルしなかったテンプレートの`render`（Hamlビュー、あるいは要求されたフォーマットにもそのフォールバックにも存在しないパーシャル）がすべて`template-not-analysed`汚染を保持し続ける一方で、実際のユニットに到達したrenderのみがそれを解消する理由です。

##### `callee_fallbacks:` ── データとしてのフレームワークのルックアップ順序（[#1065](https://github.com/rigortype/rigor/issues/1065)）

`callee_fallbacks:`は、calleeの**セレクタ**から、どのユニットもそれに応答しない場合に再試行する順序付きセレクタへのHashです ── rigor-actionpackのビュー行は`{ "js" => ["html"] }`を保持します。なぜなら`.js.erb`テンプレートがレンダリングされる間、Action Viewのルックアップコンテキストは`[:js, :html]`だからです。すべてのキーと値は1つの小文字セグメント（`/\A[a-z0-9_]+\z/`）です。自身のフォールバックとしてリストされたセレクタは破棄されます。`callee:`なしでこれを名指す行は構築時に拒否されます。

このテーブルがエンジンの定数ではなくプラグインデータである理由は、ルックアップ順序がフレームワークに関する事実であり、エンジンのルールは宣言的であり続けるためです。それを参照するか**どうか**は行ではなくルールの判断です。セレクタがどこから来たかを知っているのはルールだけだからです：

| ルール | テーブルを参照するか | 理由 |
| --- | --- | --- |
| `rails_render_partial` | 囲んでいるテンプレートユニットから**継承された**フォーマットに対してのみ | `formats:` / `format:`キーワード、または名前に綴られたフォーマット（`render "list.js"`）は作者自身の言葉であり、ルールは呼び出しがオーバーライドしたルックアップを推測するのではなく汚染を保持する |
| `rails_render` | 決して参照しない | そのフォーマットは作者のリテラルであるか、ルールが見ることのできないリクエストフォーマットの代役となる`html`デフォルトのいずれかである |
| `rails_implicit_render` | 決して参照しない | ユニットルールのエッジは保持すべき汚染を運ばず、その`html`も同じ代役である |

ルールはそのリストをエッジ上にコピーし（`FileCollection::Edge#fallback_selectors`）、**伝播器**が決定します。なぜなら`view:watchers/_list.js`が存在するかどうかはマージされたテーブルに関する問いであり、ファイルごとのスキャンでは問えないからです。解決される最初のセレクタ（要求されたもの、次に各フォールバックの順）がエッジの唯一のターゲットとなります。行の`taint:`はそれらすべてが失敗した場合にのみシードされます。候補ごとに1つのエッジではなく1つの順序付きリストにする理由は、2つのエッジにすると両方が存在する場所で**両方の**ユニットを結合してしまい、実際にはそのうちの1つしか実行されないためです。

フォールバックは、実行が辞退した要求されたキーを超えて試行されることは**ありません** ── プラグインがクレームしたもののユニットを生成しなかったテンプレートであり、`Analysis::TemplateUnits#declined_unit_keys`として保持されて`Propagator.propagate`に渡されます（[#1065](https://github.com/rigortype/rigor/issues/1065)）。「どのユニットも応答しない」と「そのようなテンプレートが存在しない」は異なる事実であり、2番目のものだけがフレームワークの次の候補を許可します：`_row.html.erb`の隣にある`_row.js.haml`はHamlとして実行されるため、ERBユニットを結合することはどの実行も生成しないラベルになってしまいます。自身がコンパイルしないハンドラに対してその保護を望むプラグインは、`template_globs:`でハンドラをクレームし、`template_units_for_file`でそれを辞退しなければなりません（MUST）。これはrigor-actionpackが`{haml,slim,jbuilder,builder,rabl,ruby}`に対して行っていることです。クレームされていないハンドラはエンジンから不可視であり、そのフォールバックはテンプレートが存在しなかったかのように発火します。

1つの過剰近似が残り、許容されています：フォールバックを*通じて*到達したパーシャルは、フレームワークのルックアップコンテキストが依然として元のリストであるにも関わらず、自身のユニットキーが運ぶフォーマットで自身のパーシャルをレンダリングします。ネストされたパーシャルが両方のフォーマットで存在する場合、最初のテンプレートは誤ったフォーマットのラベルを結合します ── 汚染ではなくラベルであり、実測コーパスでの発生件数はゼロです。

**ユニットルール**は、`effect_attributions:`も`effect_edges:`も従来運ぶことができなかった唯一の形状です。Railsの暗黙のrenderは*呼び出しをまったく行わなかった*メソッドに関する事実であるため、色付けすべき箇所はなく、どのメソッドが応答したかを見ることができるクラス本文も存在しません ── 完了したユニットスキャンだけが見ることができます。そのような行は**エッジのみを貢献し、他には何も貢献しません**：ラベルなし、汚染なし。したがって、何にも解決されないエッジはまったく何もコストをかけません。これは`labels:`が空であってもよい（MAY）唯一のケースでもあります。他のすべての行は依然として少なくとも1つを宣言しなければなりません。

`responds: true`は、その呼び出しがユニットの応答を供給する行をマークし、同じレシーバー上のユニットルールは身を引きます。`render`、`redirect_to`, `head`、`send_data`、`send_file`はそれぞれこれを運びます：これらのいずれかを呼び出したアクションはRailsの暗黙のrenderを行わなかったため、それを慣例のテンプレートにエッジで結ぶと、アクションが決して実行しないビューを帰属させてしまいます。`render_to_string`は意図的にこれを運び**ません** ── 文字列を構築し、応答を未回答のまま残すためです。

エンジンは祖先のマッチングを超えてユニットルールを3つの方法で絞り込みます。それぞれが、そうしなければ生じていた偽陽性です：

- `responds:`の呼び出しは、ユニットの**トップレベル**でのみカウントされます。`redirect_to root_path if @user.nil?`はもう一方のパスに暗黙のrenderを取らせるため、そこで身を引いてしまうとテンプレートエッジが脱落し、*かつ*ユニットの読み取りが網羅的であるかのようになってしまいます。分岐する祖先は、`If` / `Unless` / `Case` / ループ / `And` / `Or`（修飾子形式を含む）、`Rescue` ── それが保護する本文ではなくrescue**節**であるため、`begin … rescue … end`の`begin`側での`render`は深さゼロであり、正しくルールを身を引かせます（その側が実行されるため） ── および**ブロックやlambda**（呼び出しが決して行われない可能性のある本文、`User.transaction { redirect_to "/" }`、`[1].each { … }`、`@after = -> { redirect_to "/" }`）です。例外は`respond_to` / `respond_with`自身のブロックであり、これは分岐ではなくフォーマットディスパッチャーです。そのアームは通常のブロックであるため、`format.json { render json: @user }`はHTMLアームの暗黙のrenderを身を引かせなくなりました。3つの過剰近似が残っています ── すべてのブランチが応答する`if`/`else`、フォーマットアーム内の応答、および`redirect_to … and return` ── そしてそれぞれは、必要なエッジを脱落させるのではなく、不要なエッジを保持します。
- **`private`または`protected`**のメンバーはスキップされます。Railsの`action_methods`はコントローラーのpublicインスタンスメソッドであるため、`private def card`が`users/card`としてレンダリングされることは決してありません ── 一方で、たまたま`app/views/users/card.html.erb`を出荷しているプロジェクトでは、そうでなければそのテンプレートのエフェクトをヘルパーに渡してしまっていたでしょう。`Effects::Visibility`は`private` / `protected`をリージョンとして、またその引数形式（`private def foo`、`private :foo`、`private %i[foo bar]`）として読み取り、`public`はそれらすべてにおいて**差し引かれます**。リージョン内の`def self.x`は何にもマークしません。リージョンはシングルトンメソッドを隠さないためです。**splat**（`private(*names)`）は構文ではなく値であり読み取られないため、そのようなメンバーはpublicのまま残ります。クラス本文自身のトップレベルをソース順に読み取り、それより深いもの（`send(:private, :card)`、`class_eval`、include時にprivate化するconcern）はpublicとして読み取られます。これは推測するのではなく現状の動作をそのまま保ちます。
- **ネストされた`def`**と**シングルトンメソッド**は完全にスキップされます。いずれもアクションになることは決してありません。

##### 解消とファーストパーティの資格

ADR-103 WD6（および祖先関係についての[#465](https://github.com/rigortype/rigor/issues/465)）は、**ファーストパーティのバンドル**プラグインに、そしてそれ以外の何にも与えないものを3つ認めます:

- モデル化するフレームワークのエフェクトラベルルートを開いてよい（`rails.*`であって`activerecord.*`ではない）;
- その帰属は`discharge: true`を運んでよく、これは呼び出し箇所を汚染ではなく**網羅的**にします —— 受理済みシグネチャの`%a{…}`が持つのと同じ資格で、理由も同じです: 貢献はエンジンとともにバージョン管理され、このリポジトリでレビューされ、`make check-plugins`でゲートされています;
- その`effect_ancestry:`の主張は尊重されます（[#465](https://github.com/rigortype/rigor/issues/465)）。主張はラベルを一切運ばず、それがこれを3つのうち無害なものに見せている点です: 実際にすることは**他の**プラグインの行を到達可能にすることであり、したがって`Foo < ActiveRecord::Base`を主張するサードパーティプラグインは、rigor-activerecordのファーストパーティの解消する行を`Foo`の上に引き込むことになるでしょう。拒否された主張は黙って落とされるのではなく警告されます —— `effect_root:`の降格と同じ理屈で、主張が消えた作者にはそれが行が消えたことに読めるからです。

`Rigor::Plugin::EffectAncestry.new(child:, parent:, why:)`。`parent:`は直接のスーパークラスである必要はなく、**真の**祖先でありさえすればよいのです。祖先関係の唯一の用途は行を到達可能にすることであり、プロジェクトのクラスをキーとするプラグイン行は存在しないため、中間のリンクを飛ばしても何も失われません —— 一方で直接の親を要求すれば、プロジェクトが偽にできる主張を強いることになります: `Devise::SessionsController`の本当の親は`DeviseController`で、その親は`Devise.parent_controller`であり、これはアプリケーションが設定しうるものです。リンクを飛ばす主張はその旨を`why:`で述べます。

「ファーストパーティ」は**導出されるものであり、決して列挙されません**: `Rigor::Plugin::FirstParty.bundled?(id)`はエンジンが`rigor-<id>`をバンドルしているかを問い、これは`Loader.bundled_plugin_path`がプラグインをどうrequireするか決めるときに既に答えているのと同じ問いです。リストは`plugins/`と同期を保つべき第2の情報源になり、最初のドリフトがプラグインの行を黙って降格させるでしょう。

サードパーティプラグインの越権は**部分的に受理され、決して致命的ではありません**: その`effect_root:`は無視され、そのラベルはプラグインidにちなむルートを開きます;その`discharge: true`は無視され、その行はプロジェクト自身の`effects.attribution:`テーブルのように振る舞います —— 宣言されたもので、`plugin-attribution`汚染を運びます。両方の降格は`PluginFacts#warnings`に記録され、`rigor effects`で表面化されます。これらは診断では**ありません**: ユーザーが選んだプラグインは、プロジェクトの誤りとしてフラグされるべきものではないからです。ルートが存在もせず拡張者に属してもいないラベルは即座に拒否され（`Registry::OwnershipError`）、そのプラグインのラベルだけが落ちます —— 越権する1つのプラグインが別のプラグインのボキャブラリーの名を奪ってはなりません。

いずれにせよ、ラベルは**宣言**レーンに着地し、証明レーンには決して着地しません。解消する行は信頼された主張であって証明ではありません: 「これがそれのすることだ」であって、「アナライザーが本体を読んでこれを見た」ではありません。
[ADR-103](../../adr/103-effect-labels/) WD17はファーストパーティの行を`proven`に昇格させることを検討し、それを却下しました ── それは拡張ではなく`proven`の再定義になってしまい、`rigor check`の赤をRigorが読んだコードではなくプラグイン作者の正しさに賭けることになるからです。ポリシー作者が感じる結果として、`EnvelopeCheck`はプラグイン由来のラベルをまったく判断できません。それに対する強制サーフェスは`rigor effects check`です。

##### `EffectEdge`

`Rigor::Plugin::EffectEdge.new(receiver:, target:, why:, method: nil, singleton: false)`。`target:`はエンジンが実装する**閉じたenum**です;プラグインはパラメータだけを供給します。

| `target:` | エンジンがすること |
| --- | --- |
| `:activerecord_callbacks` | 祖先が`receiver:`に到達するすべてのプロジェクトクラスについて、クラス本体のコールバック／バリデーションマクロ（`before_save :sym`、`validate :sym`、`after_commit :sym`、…）を読み、永続化セレクタ（`save`、`create!`、`destroy`、`valid?`、…）をそれらのメソッドへエッジを張ったエフェクト単位として合成する。`validates … uniqueness: true`は追加で`io.db.read`起点を貢献する。 |
| `:perform_now` | `receiver:`のプロジェクトサブクラス上の`Job.perform_now(…)`は`Job#perform`に到達する。`method:`は合成されるセレクタを名指しし、デフォルトは`perform_now`。 |
| `:mailer_body` | `receiver:`のプロジェクトサブクラス上の`UserMailer.welcome(u)`は`UserMailer#welcome`に到達する。 |

エッジは、呼び出し箇所のエッジとしてではなく、**フレームワーククラス自身の上の合成エフェクト単位**（`Rigor::Effects::FrameworkUnits`）として実体化します: 呼び出し箇所は別のファイルにあり、コールバックはモデルのファイルにあるからです。伝播器はその後、通常の`(User, :instance, "save")`エッジを、他のあらゆるエッジを解決するのとまったく同じに —— 祖先と閉世界のオーバーライドjoinも含めて —— 合成単位へ解決します。

合成された単位はセレクタ全体を代表するので、その`(class, singleton, selector)`についてプラグイン自身の`effect_attributions:`が言うことも併せて運びます —— `ActiveRecord::Base#save`を`io.db.write`として行に載せるプラグインは、その書き込みを`user.save`の呼び出し箇所だけでなく`User#save`の上にも得ます。規範的なルール（`super`に到達せずにセレクタを置き換えるクラス本体という唯一の免除を含む）は[エフェクトサマリー仕様](../effect-summaries/)を参照してください。

このenumには**`perform_later` → `perform`の綴りがなく**、その不在がADR-103 WD4の強制です: 遅延実行される本体は別のプロセスの別のスタックで走るので、呼び出し元のコードはそれを含みません。唯一の例外はプラグインではなくプロジェクトによって許可されます —— 宣言された`queue_adapter = :inline`の下ではRailsは本当に呼び出し元のスタックでジョブを走らせるので、rigor-activejobはその宣言を読んだ後にのみ`target: :perform_now, method: :perform_later`を発行します。

##### `EffectEntryPoints`

`Rigor::Plugin::EffectEntryPoints.new(name:, globs:, why: "")`。`PluginFacts`のコンパイル時に`Rigor::Effects::EntryPoints`へ登録され、`effects.snapshot.reach:`で名前によって採用されます。

プリセットはプラグインが名付け、プラグインは検証中の設定**から**ロードされるので、`Configuration`は`reach:`エントリーがプリセット名の*形をしている*ことだけをチェックします;存在チェックは`Effects::Snapshot.expand_reach`で走ります。登録済みの集合が完全になる最初の地点だからです。異なるglobで2回登録された名前は本物の衝突で例外を投げます;同じ名前に同じglobならno-opなので、1プロセス内の2つのランは衝突しません。

##### キャッシュアイデンティティ

`PluginFacts#digest` —— コンパイル済みのすべてのラベル・帰属・エッジ・祖先関係の主張・プリセットを、それぞれ貢献したプラグインとともに含む内容ダイジェスト —— は`Effects::Identity`に加わります。したがって行を動かすプラグインのアップグレードは、再監査された`data/effects/core.yml`の行とまったく同じにエフェクトキャッシュスロットを無効化します。このダイジェストは意図的にプロジェクトのスーパークラステーブルから独立しています。それは診断のアイデンティティが既にカバーしているプロジェクト入力だからです。

`--incremental`スナップショット自身のエフェクトアイデンティティは意図的にプラグインに**盲目**です: その2つの側はランの反対側に位置し（復元はプラグインがロードされる前に問い、保存はその後）、プラグインファクトを折り込めば盲目のダイジェストと目の見えるダイジェストを比べることになって毎回外れます。それが残す境界 —— プラグインのアップグレードは`--incremental`スナップショットのエフェクトコレクションを無効化しない —— は[`effect-summaries.md`](../effect-summaries/)に記録されています;主要なフルラン経路にはそのような穴はありません。

#### 宣言されたconfigデフォルト — `config_schema`の`{ kind:, default: }`（ADR-40）

`config_schema`の値は、元の**素の種類**（`Symbol`/`String` — `"flag" => :boolean`）でも、`kind:`（必須）とオプションの`default:`を担う`Hash`でもよい（MAY）です:

```ruby
config_schema: {
  "dsl_method"   => :string,                                  # bare kind, no default
  "state_method" => { kind: :string, default: "state" },      # kind + declared default
  "events"       => { kind: :array,  default: [] }
}
```

2つの形式は1つの文法の純粋なスーパーセットです;エンジンは以下の契約を守らなければなりません（MUST）:

- **種類マップは形状が変わらない**。`Manifest#config_schema`は`{ String => Symbol }`（種類のみ）のままでなければならず（MUST）、そのため`#validate_config`・`#to_h`・`#==`・`#hash`は、キーがどちらの形式を使ったかに影響されません。`{ kind:, default: }`エントリーは、素の種類とまったく同じように`kind:`をこのマップへ貢献します。
- **`Manifest#config_defaults`**は、`default:`を宣言した**キーのみ**を保持する凍結された`{ String => value }`マップを公開しなければなりません（MUST）。これはパブリックリーダー（パブリックAPIドリフト仕様 + RBS sigに固定）です。宣言されたデフォルトを持たないキーは現れません。
- **宣言された`default:`は、マニフェスト構築時にその`kind:`に対してバリデートされなければなりません（MUST）**（`#validate_config`がユーザー値に適用するのと同じ`value_matches?`チェック）。誤った型のデフォルト（`kind: :string`のもとでの`default: 5`）は、使用時にサイレントに失敗するのではなく、ロード時に`ArgumentError`を発生させなければなりません（MUST）。
- **`Plugin::Base#config`はユーザーconfigの下にデフォルトをマージします**: `#initialize`は`manifest.config_defaults.merge(user_config)`（凍結済み）を`#config`として格納するので、それが設定するいかなるキーでも**ユーザーconfigが勝ちます**。したがってプラグインは`config.fetch("state_method")`（または`config["state_method"]`）を読み、`DEFAULT_*`定数も2番目の`fetch`引数もなしに宣言されたデフォルトを得ます;プラグインがなお望む強制変換（`.to_sym`・`Array(...)`）は読み取りサイトに留まります。マニフェストなしで宣言されたクラス（テストダブル）は、生のconfigを変更せずに保ちます。

この形式はconfigのエルゴノミクスのみです: ルールも型も変えないので、診断を導入することはできません。これはキャッシュセーフでもあります——デフォルトはプラグインの*コード*（その`version`）の一部であり、それは`Cache::Descriptor::PluginEntry`キーがすでに捕捉しています;`config_defaults`は`Manifest#to_h`/`#==`/`#hash`に参加しますが、キャッシュキーには決して参加しません。

### `Rigor::Plugin::TypeNodeResolver`（ADR-13）

RBS::Extendedの`%a{rigor:v1:…}`ペイロードに現れるカスタムな**名前的／ジェネリック型語彙**——RBS文法に組み込みのないTypeScriptユーティリティスタイルの型関数（`Pick[T, K]`・`Omit[T, K]`）をプラグインがRigorに教えられるようにするサーフェス——の、プラグイン提供のリゾルバのための基底クラスです。リゾルバはマニフェストの`type_node_resolvers:`スロット（インスタンスの`Array`）を通じて登録されます。

サブクラスは1つのメソッドをオーバーライドします:

```
#resolve(node, scope) -> Rigor::Type::Base | nil
```

- `node`はパーサが放出した`Rigor::TypeNode::Identifier`または`Rigor::TypeNode::Generic`——チェーンが尋ねている名前的型またはジェネリック型のヘッドです。
- `scope`は、RBS::Extendedディレクティブパーサが下へ通す、付随する`Rigor::TypeNode::NameScope`（リゾルバチェーン・クラスコンテキスト・型エイリアステーブルを担う）です。
- メソッドは、ノードがこのリゾルバがカバーする語彙に一致するとき`Rigor::Type::Base`を返さなければならず（MUST）、または次のリゾルバ（最終的には組み込み／RBSフォールバック）へ**フォールスルーするために`nil`**を返します。基底実装は`nil`を返すので、未実装のサブクラスは安全なno-opです。

エンジンは、ロードされたすべてのプラグインのリゾルバを——**プラグイン登録順**（`Registry#type_node_resolvers`。その兄弟である`compile_aggregates`が使用するのと同じ保護されたマニフェスト読み取りからレジストリ構築時にコンパイルされる）で——単一の`Rigor::TypeNode::ResolverChain`へ集約し、それは順番にそれらを参照して**最初の非`nil`**の答えを返します。チェーンは`Analysis::Runner.run`ごとに一度構成されます;どのプラグインもリゾルバを貢献しないとき、エンジンはショートサーキットする（`NameScope`は構築されません）ので、パーサはリゾルバなしのデフォルトとビット単位で同じように振る舞います。リゾルバはステートレスで再入可能であるべきです（SHOULD）——チェーンは同じノードに対してリゾルバを複数回参照してもよい（MAY）です。実装済みのコンシューマーは`rigor-typescript-utility-types`（`Pick` / `Omit`）です。

### `Rigor::Plugin::Services`

すべてのプラグインの`#initialize`・`#init`・`#prepare`に渡される凍結DIコンテナ：

| サービス | 型 |
| --- | --- |
| `reflection` | `Rigor::Reflection`（モジュール）。 |
| `type` | `Rigor::Type::Combinator`（モジュール）。 |
| `configuration` | `Rigor::Configuration`（読み取り専用のプロジェクトconfig）。 |
| `cache_store` | `Rigor::Cache::Store`または`nil`（スライス6がこれを通じてプラグイン側キャッシュプロデューサーを接続する）。 |
| `trust_policy` | `Rigor::Plugin::TrustPolicy`（スライス2;[`plugin-trust.md`](../plugin-trust/)を参照）。 |
| `fact_store` | `Rigor::Plugin::FactStore`（ADR-9 / v0.1.1）— 実行ごとのクロスプラグインファクトストア;`#prepare`が公開し、`#diagnostics_for_file` / `dynamic_return`ブロックが読む。 |

診断フォーマッタがプログレスチャンネルを持つようになったとき、ロガーサービスがこのリストに追加されます。

### `Rigor::Plugin::Registry`

単一の`Analysis::Runner.run`のためにロードされたプラグインの読み取り専用スナップショット。`Rigor::Plugin::Loader.load`によって返され、`Analysis::Runner#plugin_registry`として公開されます。

| メソッド | 返り値 |
| --- | --- |
| `#plugins` | 決定論的な順序でロードされた`Rigor::Plugin::Base`インスタンス。 |
| `#ids` | `#plugins`と並行したマニフェストidの`Array<String>`。 |
| `#find(id)` | idによるルックアップ；存在しない場合は`nil`。 |
| `#load_errors` | ロード中に収集された`Array<Rigor::Plugin::LoadError>`、およびレジストリ構築時のプラグインマニフェスト読み取りによって発生したエラー。 |
| `#empty?` / `#any_load_errors?` | 述語。 |

`Registry::EMPTY`はプラグインがロードされる前にランナーが使用するシングルトンの凍結空レジストリです。

### `Rigor::Plugin::LoadError`

プラグインエントリーが解決できない場合にローダー内で発生するパブリック例外。`plugin_ref`（問題のあるgem名またはプラグインid）・`cause_class`（該当する場合の基底例外クラス）・`resolved_path`（プラグインgemがロードされたファイル。`require`は成功したが後続の設定／インスタンス化ステップが失敗したときにローダーが刻む；まったく失敗した`require`ではnil）を持ちます。ランナーはそれぞれを`source_family: :plugin_loader`・`rule: "load-error"`を持つ`Rigor::Analysis::Diagnostic`に変換します。

## 内部サーフェス（パブリックではない）

- `Rigor::Plugin::Loader` — ローダーは内部インフラです。プラグイン作成者はそのプライベートヘルパーをサブクラス化したり依存したりすべきではありません；パブリックエントリーポイントは`Loader.load(configuration:, services:, requirer:, feature_resolver:)`です（後者の2つは素の`require`とバンドルされたフィーチャーリゾルバにデフォルトします;スペックは独自のものを渡します）。

## `.rigor.yml`のプラグインエントリー

設定の`plugins:`フィールドは短縮形と明示形の両方を受け入れます：

```yaml
plugins:
  - rigor-activerecord                  # bare gem name
  - gem: rigor-rspec
    id: rspec                           # only required when the gem registers > 1 plugin
    config:
      include_specs: true
  - gem: rigor-rbs-inline
    enabled: false                      # opts the entry out entirely (ADR-93 WD3)
```

`Configuration`はすべてのエントリーをその2つの形式のどちらかに正規化し、`Configuration#plugins`を通じて公開します。第4のキー`enabled:`はデフォルトで`true`です;明示的な`false`のみが無効化します——ローダーはgemをrequireせずにそのエントリーをスキップします。これは自動配線される`rigor-rbs-inline`デフォルトに対するプロジェクトレベルのオプトアウトですが、どのエントリーに対しても機能します。

## ロード順序

ローダーはユーザーが記述した順序で`.rigor.yml`の`plugins:`エントリーを処理します。複数の登録済みプラグインクラスに解決されるエントリー（1つのgemが1つ以上のプラグインを登録している場合）の場合、明示的な`id:`フィールドが曖昧さを解消します；なければローダーは推測するのではなく`LoadError`を発行します。エントリー間での重複するidはエラーであり、サイレントな重複排除ではありません。

## 同梱プラグインの解決（[ADR-93](../../adr/93-default-rbs-inline-ingestion/) WD5）

`gem`がエンジン自身の同梱するプラグインを指すエントリー——`<engine root>/plugins/<gem>/lib/<gem>.rb`が存在し、エンジンルートはローダー自身の位置からアンカーされる——は、gem名ではなく**その絶対パスで**`require`されます。エンジンとその同梱プラグインは一緒にバージョン管理されるため、たまたま勝ったインストールの`require_paths`に対する名前解決は定義上スキューを起こしやすいのです: 古いインストール済みの`rigortype` gemがさもなければエンジン自身のコピーをサイレントに置き換えかねません（[#194][i194]のハザード）。アンカーは代わりにエンジン自身のベンダー済みファイルをロードします。アンカーが固定するのはエントリーファイルのみです。バンドルされたプラグインは、兄弟のバンドルされたプラグインをgem名で`require`することもできるため（`rigor-ethon`、`rigor-sassc`、`rigor-ffi-rzmq`、および`rigor-rbnacl`からの`rigor-ffi`）、最初のバンドルされたプラグインがロードされる前に、ローダーはすべての`<engine root>/plugins/*/lib`を`$LOAD_PATH`の先頭に追加します。これはプロセス全体で冪等であり、エンジンのコピーが先頭に来るため、同じ名前のインストール済みgemが兄弟の`require`に勝つこともありません（[ADR-93](../../adr/93-default-rbs-inline-ingestion/) WD5: エンジンのコピーがインストール済みgemに勝つ）。`plugins/`ツリーを持たない切り詰めたパッケージングでは何も追加されません。アンカーされたファイルが存在**しない**とき——切り詰めたパッケージング、[ADR-27](../../adr/27-tool-distribution-model/)の単一バイナリターゲット——には、ローダーは素のgem名の`require`にフォールバックするので、どのインストールモードもリグレッションしません。この規則は自動配線される`rigor-rbs-inline`デフォルトとすべてのユーザー列挙エントリーで一様です。gem解決へ戻る名前レベルの脱出弁はありません；外部のコピーはサイレントな名前レースではなく、エントリーごとの明示的な`path:`キー（[ADR-99](../../adr/99-config-schema-authority/)）を得ることになります。`rigor doctor`は、依然としてエンジンツリーの外で解決された同梱プラグインをフラグします——フォールバックパスと、アンカーが見られない真に混在したインストールのためのガードです。

[i194]: https://github.com/rigortype/rigor/issues/194

## 障害の隔離（ADR-2 §「プラグイントラストとI/Oポリシー」に従う）

ロードはすべてのプラグインエントリーを独立して処理します；1つのエントリーの失敗は他のエントリーを中断しません。続いてレジストリ構築は、ロードされた各プラグインのマニフェストを、同じプラグインごとの隔離の背後で一度読み取ります: `#manifest`がraiseしたプラグインは構築時の集約（`type_node_resolvers`、`open_receivers`、`additional_initializers`）に何も寄与せず、そのraiseは追加の`LoadError`として収集されます ── ローダー自身のエラーの後に追加され、`manifest.id`こそが読み取れなかったものであるため、プラグインCLASSを参照します。オンデマンドではなくそこで集約することは重要（load-bearing）です: `Environment#build_name_scope`はEnvironment構築中に`Registry#type_node_resolvers`を要求し、これをrescueするものは何もないため、遅延読み取りは実行を縮退させるのではなく中断させてしまうからです。

各失敗は結果レジストリの`LoadError`として収集され、次に`Analysis::Runner#run`が以下を持つ`:error`の`Diagnostic`として表面化します：

- `path`: 作業ディレクトリに対する相対的な、読み込まれた設定ファイルのパス（ファイルが読み込まれなかった場合は`.rigor.yml` — #2742）
- `line`: `1`
- `column`: `1`
- `source_family`: `:plugin_loader`
- `rule`: `"load-error"`
- `message`: `LoadError`のメッセージ（失敗の種類に応じてgemパス/登録/configスキーマ/`#init`例外）。`require`は成功したが後続のステップが失敗したときは末尾に` (loaded from <path>)`が付く——設定/初期化の失敗はロード元となった正確なプラグインのコピーを名指しします；まったく失敗した`require`にはresolved pathがなく、メッセージは変わりません。

`rigor check`は解析を続行します；正常にロードされたプラグインは実行の残りに引き続き参加します。

## 並行性と値オブジェクトの共有可能性（ADR-15）

Rigorは並列ワーカーをまたいでファイルを解析します。出荷されているバックエンドは**forkされた永続ワーカー**プール（[ADR-15](../../adr/15-ractor-concurrency/)の修正;Ractorプールは延期されたターゲット）ですが、契約はそのターゲットが到達可能なままになるよう、より厳格なRactor境界に対して書かれています。したがってプラグインコードへの永続的な要求は次のとおりです:

- **マニフェストが担うすべての値オブジェクトは、構築時に深く凍結され、`Ractor.shareable?`でなければなりません（MUST）**。これは`Manifest`自体と、それが保持するすべてのネストされたキャリア（carrier）——`Macro::*`基板ティア（[`macro-substrate.md`](../macro-substrate/)）・`ProtocolContract`・`AdditionalInitializer`・`Consumption`、および作成者が提供するいかなる`TypeNodeResolver` / `source_rbs_synthesizer`呼び出し可能オブジェクト（作成者は呼び出し可能オブジェクトが捕捉した状態のスレッドセーフティを所有する）——をカバーします。本仕様全体にわたるクラスごとの「`#initialize`後に`Ractor.shareable?`がtrueを返す」という注記は、この単一のルールのインスタンスであり、別個の保証ではありません。
- **プラグインの*インスタンス*はワーカーごとに構築され、決して共有されません**。境界を越えるのは`Rigor::Plugin::Blueprint`キャリア（凍結済み、`Ractor.shareable?`）です: それはプラグインクラスの**定数パスString**（クラスオブジェクトではない——gemはいずれのワーカーがスポーンする前にメインRactor上で`require`されるので、各ワーカーは`Object.const_get`経由で同じ定数を解決する）に加えて、深くコピーされ共有可能にされた`config` Hashを保持します。各ワーカーは起動時に一度`Blueprint#materialize(services:)`を呼び——`const_get` → `klass.new(services:, config:)` → `#init(services)`で、`Loader#instantiate`を写し取る——、それからワーカーの生存期間にわたって自身のプラグインインスタンスとそれらの可変な実行ごとのアキュムレータを所有します。各`WorkerSession`はその後、構築時に、最初の`#analyze`の前に、自身の具体化されたインスタンスに対して`#prepare(services)`を実行するので、`#prepare`は実行ごとに一度ではなく、**プラグインインスタンスごと**（コーディネーターと各ワーカー）に一度呼ばれ、各ワーカーの`fact_store`は境界を越えて出荷されるのではなく再構築されます。したがって可変なプラグイン状態が境界を越えることは決してなく、凍結されたBlueprintだけが越えます。
- **文書化された例外:** `Environment::Reflection`（パブリックな`Rigor::Reflection`ファサードを支える内部の読み取り側キャリア）は凍結されていますが`Ractor.shareable?`では**ありません**——その背後のテーブルが共有可能でない`RBS::Location`オブジェクトを通すためです（[ADR-15](../../adr/15-ractor-concurrency/) WD6）。その結果、境界をまたいで共有されるのではなく、共有された`Cache::Store`からワーカーごとに再構築されます。これはエンジン内部のキャリアであり、プラグインサーフェスではありません（[`public-api.md`](../public-api/)を参照）。

## 各機能が着地した場所（歴史的スライスマップ）

v0.1.0のプラグイン契約は6つのスライスで出荷されました;以下はすべていまや整っており、それぞれ独自の仕様で文書化されています:

- **プラグイン貢献の発行**（`FlowContribution`バンドル、ケイパビリティ（capability）ロール、動的返却）。スタンドアロンの{Rigor::FlowContribution::Merger}（[`flow-contribution-merger.md`](../flow-contribution-merger/)）はスライス3で出荷;戻り値貢献ティアはスライス4で出荷され（当初は`#flow_contribution_for`、後にADR-37で`dynamic_return` / `narrowing_facts`へ分割され、その後`flow_contribution_for`はADR-52 WD3で除去）、v0.1.1のクロスプラグイン作業（ADR-9）で拡張されました。
- **プラグイン診断来歴**。スライス5はプラグインが発行した診断を`plugin.<id>.<rule>`プレフィックスを持つ`Diagnostic#source_family`を通じてルーティングします。
- **プラグイントラスト/I/Oポリシー執行**。スライス2は宣言的な{Rigor::Plugin::TrustPolicy} + {Rigor::Plugin::IoBoundary}サーフェスを出荷しました；[`plugin-trust.md`](../plugin-trust/)を参照。
- **プラグイン側キャッシュプロデューサー**。スライス6は`PluginEntry`ディスクリプタを通じてプラグインに`Store#fetch_or_validate`（ADR-60 WD3のレコードアンドバリデート）を接続します；[`plugin-cache-producers.md`](../plugin-cache-producers/)を参照。
- **クロスプラグインファクト + 事前パス**。`#prepare(services)` + `services.fact_store` + `manifest(produces:/consumes:)`がv0.1.1で出荷されました（ADR-9）。上記の`Manifest`テーブルの拡張フィールド（`signature_paths:`、`open_receivers:`、`protocol_contracts:`、`source_rbs_synthesizer:`、マクロ基板、HKT、`additional_initializers:`）は`0.1.x`サイクルを通じて堆積しました。
- **インターフェース分離**（[ADR-37](../../adr/37-plugin-interface-segregation/)、Accepted）。
  - *スライス1 / 1c / 1d* — `node_rule`クラスDSL + `#node_rule_diagnostics`（エンジン所有のウォーク） + `node_file_context`（2パスサポート） + `NodeContext`（レキシカル祖先） + `#diagnostic` / `Diagnostic.from_node` / `.from_location`作成者ヘルパー。これらは`#diagnostics_for_file`をファイル全体の脱出弁として再定義します;**同梱の診断発行プラグインはすべて`node_rule`へ移行されました**——`rigor-actionpack`（4フェーズ、名前空間修飾に敏感）が最後でした。
  - *スライス2* — `#flow_contribution_for`の、レシーバーゲートの`dynamic_return` + メソッドゲートの`narrowing_facts` DSL（上記で文書化）への分割;きれいに収まるコンシューマーは移行され、残りのコンシューマーは脱出弁に留まりました。**その後`flow_contribution_for`はADR-52 WD3（2026-06-11）で削除されました** ── 5つの脱出弁コンシューマーはすべて削除前に完全に移行されました。
  - *スライス3* — `FactProvider`命名 + 機械可読な`rigor plugins --capabilities`カタログ（プラグインごと: node_ruleノード型、dynamic_returnレシーバー、narrowing_factsメソッド、生成／消費ファクト）。
- **書き込み前読み込みnilゲート**。`additional_initializers:`（[ADR-38](../../adr/38-additional-initializers/)）は、プラグインが`ScopeIndexer`の`initialize`のみのivarシードゲートをフレームワークのライフサイクルメソッド（`setup`・`after_initialize`・DIセッター）へ拡張できるようにし、そこで設定され兄弟メソッドで読まれるivarが`nil`で拡幅されないようにします。
- **呼び出し単位クラス**。`per_invocation_classes:`（[ADR-125](../../adr/125-per-invocation-classes/)）は`def.ivar-write-mismatch`を絞り込みます;契約は下記にあります。
- **ターゲットライブラリの呼び出し**（[ADR-39](../../adr/39-plugin-target-library-invocation/)、Accepted）。プラグインは、信頼されたターゲットライブラリの純粋で許可リストに載ったメソッドを直接呼び出せます（実際の`ActiveSupport::Inflector`の上の`Plugin::Inflector`;Railsファミリー + factorybotのコンシューマーは手書きの語形変化から移行）。これは選択可能な分離戦略（`Plugin::Isolation`: `process`デフォルト / `none` / `ruby_box`;上記で文書化）のもとで行われます。ボイラープレート計画の作成者ヘルパー`Base.suggest`（§0c）とインフレクターが、残りの手書き重複項目をクローズします。
