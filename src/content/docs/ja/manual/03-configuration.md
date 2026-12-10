---
title: "設定"
description: "rigortype/rigor docs/manual/03-configuration.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/03-configuration.md"
sourcePath: "docs/manual/03-configuration.md"
sourceSha: "45c394cf461bc28b87134c82413f9d0f3d8061bd0b29dc2e3d57e5c23f0a6b18"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-11-10T22:04:43+09:00"
translationStatus: "translated"
sidebar:
  order: 9003
---

Rigorはプロジェクトルートから単一のYAML設定ファイルを読み込みます。`rigor init`でスターターファイルを生成できます。

## 探索と優先順位

`--config`フラグなしの場合、Rigorは以下の順に探索します:

1. `.rigor.yml`
2. `.rigor.dist.yml`

**最初に見つかったファイル**が優先されます。両者はマージされません。慣例として`.rigor.dist.yml`を共有プロジェクト設定としてコミットし、個々の開発者が（追跡されない）`.rigor.yml`をローカルで上書きするために配置します。

設定を置き換えではなく*継承*するには、設定ファイルで`includes:`（再帰的）を使ってベースを指定できます。`--config=PATH`は探索を完全にバイパスします。

設定ファイル内の相対パスは、そのファイル自身のディレクトリを基準に解決されますが、3つの例外があります: `bundler.bundle_path:`、`bundler.lockfile:`、`rbs_collection.lockfile:`は、`rigor`が実行された作業ディレクトリを基準に解決されます。これらが一致するのは、設定ファイルが存在するディレクトリから`rigor`を実行した場合（通常はこちら）のみです;他の場所から`--config path/to/.rigor.yml`を指定する場合は、これら3つを絶対パスで指定してください。パス設定における先頭の`~/`（または単体の`~`）はホームディレクトリに展開されます; `~name`は他のユーザーのホームではなく、`~name`という名前の通常のディレクトリです。これは`paths:`、`signature_paths:`、`core_root:`、`test_paths:`、`pre_eval:`、`plugins_io.allowed_paths:`、`includes:`、`bundler.bundle_path:`、`bundler.lockfile:`、`rbs_collection.lockfile:`を対象とします。`cache.path:`、`baseline:`、`effects.snapshot.path:`には適用されず、リテラルのまま作業ディレクトリに対する相対パスとして維持されます。

## エディタ検証

RigorはこのファイルのためのJSON Schemaを同梱しています。[`yaml-language-server`](https://github.com/redhat-developer/yaml-language-server)のマジックコメントを理解するエディタ（VS CodeのYAML拡張、IntelliJファミリー、Helix、`yaml-ls`を使うNeovim）では、入力しながらオートコンプリート、ホバードキュメント、構造検証が得られます:

```yaml
# yaml-language-server: $schema=https://github.com/rigortype/rigor/raw/master/schemas/rigor-config.schema.json
```

`rigor init`がその行を書き込みます。このスキーマはこのページのコピーではなく、それ自体が独立した信頼できる情報源であり、specによってローダーと歩調を合わせて保たれます。したがって、それが拒否するキーはRigorが受け付けないキーです。

## 最小限の設定

```yaml
target_ruby: "4.0"
paths:
  - lib
plugins: []
cache:
  path: .rigor/cache
```

## キーリファレンス

### ソースとターゲット

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `target_ruby` | String | `"4.0"` | **自分の**プロジェクトが動作する最低のRubyバージョン ── `"X.Y"`、`"X.Y.Z"`、または`"latest"`。Rigor自体が動作するRubyとは独立。すべての値がRigorのパースする構文を選択します。明示的に設定したバージョンは、そのバージョンのRuby非推奨ルールもオンにします（`"4.1"`以降の[`call.deprecated-ruby2-keywords`](../04-diagnostics/#rule-call-deprecated-ruby2-keywords)）;デフォルトおよび`"latest"`は決してオンにしないため、`rigor init`はこのキーをコメントアウトして出力します。 |
| `paths` | Array | `["lib"]` | 解析するディレクトリまたはファイル。 |
| `exclude` | Array | `[]` | スキップするglobパターン。相対パターンは、使用中の設定ファイルのディレクトリ（設定ファイルが使用されない場合は作業ディレクトリ）に対するファイルの相対パスと照合されるため、パスが`paths:`から来たかコマンドライン引数から来たかに関係なく同じファイルを除外します。また、そのベースより上のディレクトリには決してマッチしません（その外側のファイルは`../…`として見られるため、`../shared/lib/gen/**`は`paths:`が指名する隣接ディレクトリに到達します）。先頭の`./`は無視され、`.`で始まるパターン（`.*`など）はベースの外側にあるファイル（`../…`として現れる）にもマッチします。ファイルへのシンボリックリンクはそれ自体の名前のもとでのみ照合されます: realpathパスはディレクトリを解決し、ファイルは解決しません。`*`および`**`は`/`もまたぐため、`lib/*.rb`はネストされたファイルにもマッチします。絶対パターンは絶対パスと照合されます。`includes:`ファイルからのパターンは、インクルードされたファイルではなく、トップレベル設定のディレクトリを基準に解決されます。`vendor/bundle`、`.bundle`、`node_modules`は常に除外されます。 |
| `test_paths` | Array | `nil` | プロジェクトのテストルート: テストを保持するディレクトリ（またはファイル）。相対パスのエントリーは設定ファイルのディレクトリを基準に解決されます。未設定の場合は、設定ファイルのディレクトリに存在する`spec/`と`test/`のうち存在する方を自動検出し、設定ファイルのディレクトリにどちらも存在しない場合や設定ファイルが使用されない場合は作業ディレクトリから自動検出します。`[]`はなしを宣言します。`rigor sig-gen --params=observed`はパラメータを型付けするためにそこにある呼び出し箇所を読み取り、存在しない宣言されたルートがあればstderrに名前を出力します。テストルートは`paths:`にも記載されていない限り解析されず、変更してもキャッシュは無効化されません。 |
| `includes` | Array | `[]` | このファイルの下に継承する他の設定ファイル。 |
| `fold_platform_specific_paths` | Boolean | `false` | ソース探索時にRubyバージョン条件付きロードパスを解決する。 |
| `parameter_inference` | Boolean | `false` | `check`ウォークでのオプトインのコールサイトパラメータ型推論（[ADR-67](../../adr/67-parameter-type-inference/) WD6）。`true`のとき、宣言されていない`def` / `initialize` / セッターのパラメータは、解決されたコールサイト引数型のユニオンに型付けされ、下流のivar読み取り・畳み込み・保護カバレッジを精密化する。精度加算的のみ —— 否定的ルールは推論されたパラメータに対して決して発火しない。`--incremental`と合成可能: 再チェックごとに事前パスが再実行され、推論されたパラメータ型が変化した呼び出し先は再解析される（[ADR-67](../../adr/67-parameter-type-inference/) WD6c）。 |

### 型ソース

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `libraries` | Array | `[]` | バンドルされたRBSを読み込む標準ライブラリ/gem名。 |
| `signature_paths` | Array | `nil` | `.rbs`ファイルの追加ディレクトリ。相対パスのエントリーは設定ファイルのディレクトリを基準に解決されます。 |
| `core_root` | String | `nil` | `rbs` gem自身のcoreの**代わりに**読み込むcore `.rbs`ファイルのディレクトリ（古いCRuby向けに[rbs-shifter](https://github.com/rigortype/rbs-shifter)が生成したものなど）。相対パスは設定ファイルのディレクトリを基準に解決されます。`nil`はgemのcoreを読み込みます。[古いRuby向けの解析](#古いruby向けの解析)を参照してください。 |
| `pre_eval` | Array | `[]` | ファイルごとの解析前に走査するファイル（またはglob）。プロジェクトのモンキーパッチを登録し、そのトップレベル定数をプロジェクト全体に公開するために使用。ウォーカーは`require` / `require_relative`をたどらないため、ファイルをロード順にリストしてください: 2つのファイルで宣言されたメソッドは最後にリストされたものが採用され、より後ろにリストされたファイルをrequireしているファイルもリスト順に読み込まれます。`type-of`、`type-scan`、`trace`、`annotate`、`sig-gen`もこれらのパッチを読み込むため、`rigor check`と同様にパッチ適用後のメソッドを型付けします。 |
| `plugins` | Array | `[]` | 有効化するプラグイン。[プラグインの使い方](../07-plugins/)を参照。`rigor-rbs-inline`はインラインRBSリーダーが利用可能な場合（`rbs >= 4.1.0`では常に、または`rbs-inline` gem経由）、明示的に列挙されていない限り（例: `enabled: false`）、マジックコメント不要モードで自動配線されます。 |

#### 古いRuby向けの解析

RigorはRuby 4.0で動作し、バンドルされたcoreシグネチャはRuby 4.0を記述します。古いRubyで動作するプロジェクトでは、そのバージョンに存在しないメソッドを呼び出すことができ、Rigorはその呼び出しを受け入れてしまいます。古いAPIに対してチェックするには、`core_root:`にそのバージョン向けに書かれたcoreシグネチャディレクトリを指定します:

```yaml
target_ruby: "3.3"
core_root: vendor/rbs-shifter/3.3/core
```

`core_root:`はcoreを置き換えますが、`signature_paths:`は追加するだけです。シグネチャディレクトリが省略したメソッドはデフォルトのcoreによって宣言されたままになるため、`signature_paths:`で削除することはできません。上記のcoreを指定すると、`[1, 2].rfind { ... }`は`call.undefined-method`を報告し、`" text ".strip(" ")`は`call.wrong-arity`を報告します。プロジェクトシグネチャ、プラグイン、`libraries:`は引き続きその上にロードされます。`target_ruby:`はRigorがパースする構文を設定するものであり、coreを選択するものではありません。

存在しない、ディレクトリでない、`.rbs`ファイルを含まない、`signature_paths:`のいずれかの内部にある（またはそれを含む）、あるいはRBS環境を構築できない`core_root:`が指定された場合、終了コード64で使用法エラーとなり実行が停止します。core自体のファイルが原因で定義の構築に失敗したcoreクラスは、`rbs.coverage.definition-build-failed`エラーとして報告されます:

```
rigor: core_root: "/path/to/vendor/rbs-shifter/3.3/core" does not exist
```

キャッシュはディレクトリおよびそのファイルの内容をキーとするため、coreの切り替えや再生成を行うと、実行中の言語サーバーを含めてキャッシュされた結果が無効化されます。

### シグネチャ生成

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `sig_gen.inline_declared` | String | `"write"` | `# @rbs` / `#: `によってすでにインラインで宣言されているメソッドを`rigor sig-gen`がどう扱うか。`write`はインライン宣言を`sig/`にコピーするため、生成されたシグネチャはgemが出荷する完全な契約となり、後から`sig/`の宣言がインライン宣言と不一致になった場合は両者が一致するか`--overwrite`で置換されるまで拒絶（exit 1）します。`skip`はインラインリーダーが宣言するすべてのメソッドを`sig/`から除外します（`sig.skipped.inline-declared`）: Steepが同じアノテーションを読み込む場合（`signature "sig"`の横に`inline: true`）に設定してください。コピーすると各メソッドが二重に宣言されてしまいます（`DuplicatedMethodDefinition`）。`skip`の代償: 出荷された`sig/`のみを読み込む利用者はそれらのメソッドを決して見ることができず、それらに対するアノテーション（Rigorのリファインメントを含む）はソース自体が解析される場所でのみ有効になります。その他の値、または`sig_gen:`配下のその他のキーはロードエラーです。このキーを読み取るのは`rigor sig-gen`のみであり、変更してもキャッシュは無効化されません。[ハンドブック第11章](../../handbook/11-sig-gen/#インラインで宣言されたメソッド)を参照してください。 |

### 言語サーバー

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `lsp.inlay_hints.variable_types` | Boolean | `true` | `false`にすると、すべてのエディタで言語サーバーのローカル変数型ヒントをオフにします。 |
| `lsp.inlay_hints.block_parameter_types` | Boolean | `true` | `false`にすると、ブロックパラメータの型ヒントをオフにします。 |
| `lsp.inlay_hints.return_types` | Boolean | `true` | `false`にすると、`def`の戻り値型ヒントをオフにします。 |
| `lsp.inlay_hints.parameter_names` | Boolean | `true` | `false`にすると、パラメータ名ヒントをオフにします。 |

プロジェクトがオフにした種類はエディタで何を設定してもオフのままになり、`true`はその種類を各エディタ自身の設定に委ねます。`lsp:`や`lsp.inlay_hints:`配下のその他のキー、または`true`や`false`以外の値はロードエラーです。このブロックを読み取るのは`rigor lsp`のみであり、変更してもキャッシュは無効化されません。[第9章](../09-editor-integration/#inlay-hints)を参照してください。

### 設定検証の警告

`rigor check`は、設定された値が黙って何にも解決しないとき（タイポがシグネチャを1つも読み込まない（あるいは抑制を無効なままにする）のに、唯一の症状が下流で混乱を招くという種類の間違い）にSTDERRへ警告します。たとえば、欠落したRBSパスは、それが記述するはずだった型へのすべての呼び出しを高信頼の`call.undefined-method`に変えてしまうので、1文字の間違いが数百もの本物の型エラーのように見えることがあります。この監査は次をカバーします:

```
rigor: `excludee` is not a recognized configuration key; it has no effect. Did you mean `exclude`?
rigor: signature_paths: "/path/to/sig" does not exist (no signatures loaded from it)
rigor: signature_paths: "/path/to/sig" matched 0 signature files
rigor: libraries: "csb" is not an available RBS library (no signatures loaded from it)
rigor: disable: "call.undefined-methdo" is not a recognized rule id; the suppression has no effect
rigor: disable: "plugin_loader.load-error" names a run-level row, which `disable:` does not reach; use `severity_overrides:` or a baseline
rigor: disable: "plugin.shoulda-matchers.unknown-column" names no plugin `plugins:` configures; the suppression has no effect
rigor: severity_overrides: "flow.bogus" is not a recognized rule id; the override has no effect
rigor: severity_overrides: "undefined-method" is a legacy alias of `call.undefined-method`; the override has no effect, so write `call.undefined-method`
rigor: bundler.lockfile: "./missing/Gemfile.lock" does not exist
```

1つの警告は、その鏡像となるミス —— ロードはされるものの、求めていたものの半分しか得られないパス —— をカバーします。バンドル済みプラグインはRBS*および*それらのクラスのうちどれが部分的にのみ宣言されているかを記録するマニフェストを出荷します; `plugins:`は両方をロードしますが、`signature_paths:`でプラグインの`sig/`を指すとRBSのみがロードされるため、自身のコードが定義する呼び出しが未定義として報告されてしまいます:

```
rigor: signature_paths: "…/plugins/rigor-activerecord/sig" loads the signatures of the bundled plugin "rigor-activerecord", which `plugins:` does not name — … Add "rigor-activerecord" to `plugins:` instead of naming its `sig/` in `signature_paths:`.
```

未認識キーのチェックは**トップレベル**のキーを対象とし、他の実装のために予約された名前空間（下記参照）はスキップします。グループの*内側*でのタイポ（`cache: { pth: … }`）は、check時ではなく入力しながらJSONスキーマによって捕捉されます。

これらはエラーではなく警告です。部分的またはオプションのバンドルや、先を見越した設定は妥当なセットアップです。この監査は、明示的で、正常なセットアップに対して安全なシグナルでのみ発火します: 未設定のデフォルト（自動検出される`<root>/sig`、自動検出されるバンドル）が警告されることは決してなく、`severity_overrides:`または`disable:`内の`rbs_extended.…`、`rbs.…`、`dynamic.…`キーは放置されます。エンジンがそれらのIDをカタログ外で発行するためです。`disable:`と`severity_overrides:`はどちらも、到達可能な範囲が判明しているためより厳密にチェックされます: プラグインのルールは修飾された`plugin.<id>.<rule>`形式でのみカウントされるため、素のプラグインルール（`rspec.let-binding`）は警告されます。修飾されたトークンは、ロードせずにすべてのエントリーのプラグインIDが判明している場合（明示的な`id:`、またはバンドル済みプラグインのgem名から`rigor-`を除いたもの）にのみ`plugins:`と照合されます; `id:`なしでリストされた1つのサードパーティgemによってそのチェックはオフになります。`disable:`内の`rbs_extended.…`、`rbs.…`、`dynamic.…`配下のトークンは、フラグが立てられる予約された実行レベルの行（`rbs.coverage.…`、`dynamic.dependency-source.…`）を除き、そのまま放置されます; `severity_overrides:`ではそれらの行は意図されたキーであり決してフラグが立てられませんが、素のプラグインルール、`all`、または設定されていないプラグインに対する`plugin.`修飾キーにはフラグが立てられます。同じ所見は`--format=json`のペイロードでも`config_warnings`の下に（それぞれ`kind`タグ付きで）現れるので、CIはそれらに対してアサートできます。[言語サーバー](../09-editor-integration/)はそれぞれを`window/showMessage`警告として表示し、`config`引数を取るすべての[MCPツール](../10-mcp-server/#ツールリファレンス)はそれらの結果にこれらを含めます。

### 診断

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `disable` | Array | `[]` | プロジェクト全体で抑制するルールIDまたはファミリー; `all`はすべての組み込みチェックルールを抑制します。プラグインの診断は修飾されたID（`plugin.<id>.<rule>`、またはプラグイン全体に対する`plugin.<id>`）で指定され、素のIDや`all`はそれらには到達しません。実行レベルの`.rigor.yml`の行（`plugin_loader.*`、`dynamic.dependency-source.*`、`rbs.coverage.*`、`plugin_trust.*`、`pool-degraded`）はいかなる綴りでも到達できません;これらには`severity_overrides:`を使用してください。[診断](../04-diagnostics/#診断の抑制)を参照。 |
| `severity_profile` | String | `"balanced"` | `lenient`、`balanced`、または`strict`。[診断](../04-diagnostics/)を参照。 |
| `severity_overrides` | Hash | `{}` | ルール/ファミリーごとの重要度。例: `{ call: warning, flow.always-truthy-condition: off }`。プラグインの診断は修飾されたID（`plugin.<id>.<rule>`、またはプラグイン全体に対する`plugin.<id>`）で指定され、素のルールやファミリーはそれらには到達しません。プラグインローダー自身の行は`plugin_loader.load-error` / `plugin_loader.runtime-error`（または素の`load-error` / `runtime-error`）です。 |
| `baseline` | String / `false` | `nil` | `.rigor-baseline.yml`へのパス、または`false`で継承されたベースライン（baseline）を無効化。[ベースライン](../06-baseline/)を参照。 |
| `bleeding_edge` | Boolean / Array / Hash | `false` | 次のメジャーでキューに積まれた変更を前倒しで採用する（[ADR-50](../../adr/50-release-engineering-and-stability-strategy/) § WD2）。`false`は何も採用せず;`true`はオーバーレイ全体を採用し;feature idのリストはそれらのみを採用し;`{ all: true, except: [ids] }`は名指ししたもの以外すべてを採用する。`severity_profile`とは直交する。単一の実行に対しては[`rigor check --bleeding-edge[=ids]`](../02-cli-reference/#rigor-check) / `--no-bleeding-edge`で上書きする。[`rigor show-bleedingedge`](../02-cli-reference/#rigor-show-bleedingedge)で検査する。 |

キューに積まれたフィーチャーは2つの種別のいずれかであり、`bleeding_edge:`はどちらも同じやり方で選択します:

- **severity**フィーチャーは1つ以上のルールを昇格させます —— Rigorがすでに静かに報告している規律が、エラーまたは警告になります。その差分はルールidのリストで、`rigor show-bleedingedge`が出力します。
- **behaviour**フィーチャーは測定・アルゴリズム・デフォルトを変更するもので、どのルールの重大度も動かしません。読むべきルールidの差分がないため、`rigor show-bleedingedge`が出すサマリーが、それを採用すると何が起きるかの説明のすべてです。

名指ししたidをこのバージョンのRigorが知らない場合、拒否されるのではなく無視されます。そのため共有された`.rigor.yml`が、使用中の一部のバージョンでしかキューに積まれていないフィーチャーを名指ししても構いません。

### 依存関係RBS探索

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `bundler.auto_detect` | Boolean | `true` | Bundlerのインストールパスとlockfileを自動検出する。 |
| `bundler.bundle_path` | String | `nil` | 明示的なBundlerインストールルート。 |
| `bundler.lockfile` | String | `nil` | 明示的な`Gemfile.lock`パス。 |

`bundler.auto_detect`はまずプロジェクトローカルな場所（`<project>/.bundle/config`に記録された`path`、次に`<project>/vendor/bundle/`ディレクトリ）でBundlerのインストールルートを探し、プロジェクトにツリー内バンドルがない場合はユーザーグローバルな`bundle config set --global path …`（`~/.bundle/config`）にフォールバックします。

これはrigor自身の環境から`BUNDLE_PATH`を読み取ら**ない**よう意図的に作られており、*デフォルト*の共有場所（`path`が未設定のときの、アクティブなRubyの`GEM_HOME`）にインストールされたgemには到達できません。rigorはそれ自身の隔離されたRubyで動作し、あなたのプロジェクトをデータとして読み取るため（[ADR-27](../../adr/27-tool-distribution-model/)）、ツールチェーンを実行しないとプロジェクトRubyのgem homeを知ることができないのです。`rigor check`の`--stats`がRBSを見つけられなかったgemを表示する場合は、`bundler.bundle_path:`でバンドルを明示的に指し示すか、別の方法でシグネチャを供給してください。すなわち`rbs collection install`（自動探索される）か`dependencies.source_inference:`です。
| `rbs_collection.auto_detect` | Boolean | `true` | `rbs_collection.lock.yaml`を自動探索する。`source: { type: stdlib }`エントリーは`libraries:`と同様にその標準ライブラリを読み込む。`Gemfile.lock`が`paths:`エントリーのいずれかと一致するかその配下にあり、またはそれを含み、かつ`exclude:`で除外されていない`path:`ディレクトリから取得しているgem（Rigorが解析するコードであり、プロジェクトの`sig/`が宣言するもの）については、エントリーは読み込まれない。 |
| `rbs_collection.lockfile` | String | `nil` | 明示的な`rbs_collection.lock.yaml`パス。 |
| `dependencies.source_inference` | Array | `[]` | gem単位のソース推論モード（ADR-10）。 |
| `dependencies.budget_per_gem` | Integer | `5000` | gem単位のソースウォーク上限。時間ではなく**メソッド定義**の個数で数えます。ウォーカーはgemのカタログを収集する際、この個数の`def`に達するとそれ以上の収集を停止し、`dynamic.dependency-source.budget-exceeded`を発行して残りを`Dynamic[top]`に縮退させます。範囲は1250〜20000です。 |
| `dependencies.budget_overrun_strategy` | String | `"walker_cap"` | `budget_per_gem`に達したgemへの呼び出しに何が起きるか（ADR-10 § 5b）。`walker_cap`（デフォルト）は、上限を超えたメソッドをエンジンの通常のユーザークラス解決にフォールスルーさせます。`dependency_silence`は代わりに、予算超過したgemのクラスへのあらゆる呼び出しを`Dynamic[top]`に解決し、そのgemの記録されていないサーフェスにおける`call.undefined-method`を黙らせます。その箇所での静的チェックが弱くなる代償を伴います。 |

#### gem_rbs_collectionの`_test/`ディレクトリでのRigorの実行

[`ruby/gem_rbs_collection`](https://github.com/ruby/gem_rbs_collection)向けに書いているシグネチャをチェックするには、コレクション自身のテストセットアップの後に、gemの`gems/<name>/<version>/_test/`ディレクトリでRigorを実行します:

1. コレクションルートから`bin/test gems/<name>/<version>`を1回実行します。これにより`_test/`に`rbs_collection.yaml`および`rbs_collection.lock.yaml`が書き出され、作業ツリーが`local`ソースとしてリンクされた状態で、gemとその依存関係が`_test/.gem_rbs_collection/`にインストールされます。
2. `_test/`に`.rigor.yml`を配置します:

   ```yaml
   paths: ["."]
   signature_paths: ["."]
   ```

   これは`bin/test`が書き出す`Steepfile`の形状（`check "."`、`signature "."`）と同じです。Rigorはロックファイルを見つけてそこからgemとその依存関係をロードし、`signature_paths: ["."]`は`_test/`自身の`.rbs`ファイルをロードします。この行がない場合、それらのテストシグネチャが宣言する型が存在せず、そこへの呼び出しはチェックされません。

   `signature_paths: [".."]`も安全です。これは作業ツリーからgemをロードし、Rigorは同じgem・バージョンのロックファイル側のコピーをスキップするため、gemが2回ロードされることはありません。`rbs_collection.yaml`がコレクションの`gems/`ディレクトリではなく`git`ソースを指定している場合など、ロックファイルのコピーが自身の作業ツリーでない場合に使用してください。
3. `_test/`で`rigor check`を実行します。

Rigorは、`rbs`と同様に、別のgemの`_test/`フィクスチャなど、コレクションされたgem内の`_`プレフィックス付きのすべてのディレクトリをスキップします。Rigorは依存関係を見つけるために`manifest.yaml`やgemspecを読み取ることはありません。ロックファイルがない場合、Rigorは依存関係を一切ロードせず、`rbs.coverage.collection-not-installed`（`:info`）を報告します。これは`bin/test`セットアップを実行するか、`rbs_collection.yaml`が存在する場所で`rbs collection install`を実行するよう指示します。

### 実行

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `cache.path` | String | `.rigor/cache` | 永続キャッシュディレクトリ。[キャッシュ](../12-caching/)を参照。 |
| `cache.max_bytes` | Integerまたは`null` | `268435456`（256 MB） | キャッシュディレクトリのLRU退避の上限。`null`で退避を無効化する。[キャッシュ § サイズと退避](../12-caching/#サイズと退避)を参照。 |
| `cache.validation` | String | `"auto"` | キャッシュがファイルの未変更をどう確認するか: `auto`はCI環境が検出されたときは`digest`として、それ以外では`stat`として振る舞う;`stat`はサイズ＋ナノ秒単位のタイムスタンプ＋inodeを比較し、statが動いたファイルだけを再ハッシュする;`digest`は実行のたびに全ファイルの内容を再ハッシュする。どちらも内容ハッシュを変更判定の唯一の権威として保つ——`stat`はstatがファイルの未変更を証明できるときにハッシュ計算を省くだけである。[キャッシュ § ファイルの変更確認方法](../12-caching/#ファイルの変更確認方法)を参照。環境変数`RIGOR_STRICT_VALIDATION=1`は1回の実行に対して`digest`を強制し、このキーより優先する;`RIGOR_CI_DETECT=0`はCI検出を無効化する。 |
| `parallel.workers` | Integer | `0` | ファイルごとの解析用の並列ワーカープロセス（現在はfork方式のプール、ADR-15）。`0`は逐次処理。CLI `--workers`と`RIGOR_RACTOR_WORKERS`が優先される。フル実行と同様に`--incremental`の再チェックにも適用される。 |
| `plugins_isolation` | String | `null` | プラグインがターゲットライブラリを呼び出す際の隔離方法 —— `process`（デフォルト）または`none`。`RIGOR_PLUGIN_ISOLATION`が1回の呼び出しに対してオーバーライドします; `ruby_box`はその環境変数限定です。[プラグインの使用](../07-plugins/)を参照。 |
| `plugins_io.network` | String | `"disabled"` | プラグインネットワークポリシー。`disabled`または`allowlist`。 |
| `plugins_io.allowed_paths` | Array | `[]` | プラグインが読み取り可能なファイルシステムパス。 |
| `plugins_io.allowed_url_hosts` | Array | `[]` | `network: allowlist`のときプラグインがフェッチ可能なURLホスト。 |

### エフェクトラベル

キーのリファレンスは下記のとおりです;これらのキーが仕えるワークフロー —— ボキャブラリー、レポート、コミット対象のスナップショット、CIゲート —— は[エフェクトラベル](../19-effect-labels/)にあります。

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `effects` | Hashまたは`false` | `{}` | **エフェクトラベル（[ADR-103](../../adr/103-effect-labels/)）、v0.5.0以降はデフォルトでオン**。`effects:`キーを持たない設定は`effects: {}`として振る舞います: 収集、`rigor effects`レポート、エンベロープチェックがすべて各サブキーのデフォルト値で実行されます。オプトアウトするには`effects: false`と書いてください; `rigor check`は収集しない実行とバイト単位で同一になり、`rigor effects`は自身の呼び出しに対して引き続き暗黙の空ブロックの下で実行されます。収集をオンにするコストは、プラグインなしのプロジェクトで経過時間約+8%、ピークメモリ約+9%（MastodonでのCI計測値; ADR-103 § WD19）、ファイルごとの作業量が多いプラグインを使うプロジェクトではそれより小さくなります。エフェクトサマリーは固有のアイデンティティ（Rigorのエフェクトボキャブラリー、その組み込みカタログ、そしてこのブロック）の下でキャッシュされるので、同じジョブで`rigor check`の後に走る`rigor effects`はキャッシュヒット＋伝播で済み、このブロックのオン／オフはあなたの診断キャッシュを無効化しません。`rigor sig-gen`は、デフォルトで補完されるときではなく、あなた自身がブロックを書いたときにのみ`%a{pure}`を書き出します。サブキーは下記のとおりです。`views`はスキーマに宣言済みの予約キーで、受理はされますが**まだ読まれません**。[`rigor effects`](../02-cli-reference/#rigor-effects)を参照。 |
| `effects.check` | Boolean | `true` | あなたが宣言したエンベロープ —— RBSの`%a{pure}`と`%a{rigor:v1:effect …}`、および下記の`effects.envelopes:`スタンザ —— をRigorが証明したものと照合し、`effect.envelope-exceeded`と、ボキャブラリーが認識しないラベルについては`effect.unknown-label`を表面化させるかどうか。`false`にすると、レポートとスナップショットは保ったまま両方を黙らせます。`effects: false`の下では常にオフ。 |
| `effects.lsp` | Boolean | `false` | `rigor lsp`がエフェクトを収集するかどうか。デフォルトではオフなので、エディタはpublishごとの収集コストを払わず、`effect.*`診断も表示せず、`effects:`ブロックが書かれていないときは[シグネチャ書き出しコードアクション](../09-editor-integration/)も利用可能なままになります。エディタでも収集するには`true`に設定してください; `rigor check`と`rigor effects`はどちらでも影響を受けません。 |
| `effects.snapshot.path` | String | `.rigor-effects.yml` | `rigor effects update`がコミット対象の記録を書き出す場所。 |
| `effects.snapshot.reach` | Array | `[]` | スナップショットが`reach:`の下に**推移的**フットプリントを記録するエントリポイント。デフォルトが空なのは**意図的**です: Rigorはあなたのプラグインリストから`[rails]`を推測することもできますが、スナップショットはあなたが同意し、そのdiffをレビューする記録であり、プラグインリストが動いたからといって中身が動くような記録はより悪い成果物でしょう。`rigor effects update`はあなたのプラグインが登録したプリセットを名指しし、書き出したファイルにも同じヒントを残します。各エントリーはプロジェクト相対のファイルglob（`unused --entry-point`のセマンティクス —— ディレクトリ境界をまたぐ唯一の方法は`**`）か、プラグインが登録したエントリポイント**プリセット**の名前。Railsアプリでは`reach: [rails]`が求めるものです —— 下記参照。何も登録していない名前は、スナップショットの構築時にエラーになります（設定のロード時ではありません。プリセットを名付けるプラグインはその設定*から*ロードされるためです）;このエラーはあなたのプラグインが実際に登録したプリセットを列挙するので、直し方をそのまま名指しします。 |
| `effects.snapshot.gate` | String | `symmetric` | `rigor effects check`が何をドリフトとして扱うか。`symmetric`はあらゆる差異で失敗します —— エンキューを*やめた*ジョブもニュースです;`additions`は増加のみのラチェットです。 |
| `effects.labels` | Array | `[]` | **あなたのプロジェクト**が登録するエフェクトラベル。Rigorが出荷するボキャブラリーの上に重ねられます。プロジェクトは任意のルート（`acme.cache`）を開けます —— ここにラベルを列挙することが保証の行為です。いったん登録されれば、そのラベルは下記の他のすべてのキーで使えるようになり、未知として報告されなくなります。不正な綴りはロードエラーです。 |
| `effects.attribution` | Hash | `{}` | Rigorが見えないコードへの呼び出しが*何をするか*を、メソッドをキーにして記述: `{"Net::HTTP.get": [io.network.http], "Logger#info": [telemetry]}`。キーはメソッドキー —— `Owner#instance_method`または`Owner.singleton_method` —— で、それ以外はロードエラーです。ラベルは呼び出し元の**宣言**レーンに着地し、証明レーンには決して着地しないので、帰属によって診断が発火することはありえません;その呼び出しは引き続き未解決として数えられます。あなたがそのコードの振る舞いをRigorに教えただけで、Rigorが読んだわけではないからです。誰もプラグインを書いていないgemに使ってください。 |
| `effects.envelopes` | Array | `[]` | **規約による**エフェクトエンベロープ。アーキテクチャの層全体を、メソッドごとのアノテーションではなく1つのスタンザで制限します。各エントリーは`match:`（クラスが定義されているファイルに対するプロジェクト相対のパスglob）または`namespace:`（定数glob: `*`は1セグメント、`**`は1つ以上）のちょうど一方と、`effect:` —— 選択されたクラスが行ってよいラベル、純粋なら`[]` —— を指定します。最も近いものが勝ちます: メソッド単位のアノテーションはクラスレベルのものに勝ち、クラスレベルはスタンザに勝ちます;スタンザ同士では**最初**にマッチしたものが勝ちます。下記の例を参照。 |
| `effects.tolerated` | Array | `[]` | プロジェクトが対処しないと決めたラベル。境界や差異が**裁定される**ときに適用され、記録が書かれるときには決して適用されず、しかも**起点ごと**に適用されます: `Logger#info`は`io`と`telemetry`を一緒に運ぶので、`tolerated: [telemetry]`はロギングに伴ってきた`io`を免除し、同じメソッド内の`File.read`に由来する`io.files.read`はそのままの位置に残します。`rigor check --no-tolerated-effects`（および`rigor effects check`の同じフラグ）はリストが空であるかのように再裁定します —— このポリシーの監査スイッチです。 |

v0.5.0より前は収集がオプトインであり、`effects-on-by-default`ブリーディングエッジ機能が現在のデフォルトをプレビューしていました。この機能は卒業しました（[ADR-103](../../adr/103-effect-labels/) § WD15、§ WD18により移動）: これを名指しする`bleeding_edge:`リストは引き続き読み込まれますが、何も変更しません。

#### エントリポイントプリセット

`reach:`は「誰のフットプリントを記録が覆うべきか」を問い、フレームワーク上での正直な答えは、あなたのコードについてではなくフレームワークについての事実です。だから、それをモデル化するプラグインがその集合に名前を付け、あなたはそれを採用します:

```yaml
plugins:
  - rigor-railties
  - rigor-activerecord
  - rigor-actionpack

effects:
  snapshot:
    reach: [rails]
```

`rails` —— [`rigor-rails`](../plugins/rigor-rails/)という便宜的なまとめとは別のプラグインである`rigor-railties`が登録 —— は`app/controllers/**`・`app/jobs/**`・`app/mailers/**`・`app/channels/**`を表します: 外の世界がアプリケーションに入ってくるすべての経路です。コンポーネントプラグインは、4つ全部ではなく1つの層のフットプリントが欲しい場合に備えて、より狭い`rails-controllers`・`rails-jobs`・`rails-mailers`・`rails-channels`も登録します。プリセットはglobに付けた名前にすぎません;1つのリストで両者を混ぜても構いません。

プラグインを列挙することがそのプリセットを登録する行為なので、`plugins:`に`rigor-railties`がないまま`reach: [rails]`と書くと、その旨のエラーになります。

#### 規約によるエンベロープ

`envelopes:`リストは、RBSを1行も書く前の初日から元が取れるサーフェスです:

```yaml
effects:
  envelopes:
    - match: "app/presenters/**/*.rb"   # presenters render; they do not query
      effect: []
    - namespace: "Policies::*"          # Policies::Edit, not Policies::Admin::Edit
      effect: [reads-global]
    - match: "app/jobs/**/*.rb"
      effect: [io]
  tolerated: [telemetry]
```

スタンザは、選択したすべてのクラスのすべてのメソッドにその境界を付けます。クラスに書いたアノテーションとまったく同じです。それを超えるメソッドは、破ったスタンザを名指しする`effect.envelope-exceeded`を`def`の位置に1件受け取ります:

```
app/presenters/user_presenter.rb:14:1: warning: Method Presenters::User#render performs io.files.read
  (File.read), but is declared effect: [] at .rigor.yml effects.envelopes[0], so io.files.read exceeds
  the envelope. [effect.envelope-exceeded]
```

1つのメソッドが意図的な例外であるときは、そのメソッドにRBSでより狭いエンベロープを書いてください —— 最も近いものが勝つので、`except:`キーは要りません。ある*種類*のエフェクトがどこでも許容できるときは、すべてのスタンザを緩める代わりに`tolerated:`にそれを名指ししてください。

**1つのスタンザが数百件の警告を着地させることがあります**。（メソッド,ラベル）のペアごとに1件です —— 中規模のRailsアプリケーションでは、`effect: []`を付けた`match: "app/helpers/**/*.rb"`が18ファイルにまたがる343件を生みました。それは設定ミスではなく、その層が自分は何をしているかを教えてくれているのです。とはいえ作業リストでもありません;[エフェクトラベル § 規約によるエンベロープ](../19-effect-labels/)が、それを減らしていくレシピを順に示します。

スタンザは**証明された**ラベルに対してのみチェックされるので、Railsアプリケーションでは`io.db.*`・`cache.*`・`telemetry`・`email.send`・`job.enqueue`やあらゆる`rails.*`に対して発火できません: それらはRigorが読んでいないフレームワークをモデル化するプラグインに由来し、読んでいないコードについての主張があなたのビルドを失敗させられてはならないからです。その半分を強制する経路はコミット対象のスナップショットで、その`rigor effects check`は宣言レーンへの追加を`≤+`で標します —— [エフェクトラベル § 境界に見えるもの・見えないもの](../19-effect-labels/#what-a-bound-can-and-cannot-see)を、理由は[ADR-103](../../adr/103-effect-labels/) § WD17を参照してください。

ある層がまだ境界を持つ準備ができていないなら、`envelopes:`は書かずに、コミット対象のスナップショット（[`rigor effects update`](../02-cli-reference/#エフェクトスナップショット)）から始めてください —— それには宣言が一切要りません。スタンザは第2段階で、記録がその層の実際の振る舞いを教えてくれてから書くものです。

### 他の実装のために予約済み

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `rigor_rs` | Hash | — | **予約済み。この実装はスキップする**。別のRigor実装がこの名前空間の下のキーを読み取るため、1つの`.rigor.yml`で両方に対応できます。Rigorはその形をスキーマレベルでのみ検証し、値を決して読み取らず、無効な値もここでは実行時エラーになりません。それを読み取るツールが別の指示をしない限り、そのままにしておいてください。 |

## 設定例

```yaml
target_ruby: "3.4"
paths:
  - lib
  - app
exclude:
  - "**/*_pb.rb"
plugins:
  - rigor-activerecord
  - rigor-rspec
severity_profile: balanced
severity_overrides:
  flow.dead-assignment: warning
baseline: .rigor-baseline.yml
```
