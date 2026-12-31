---
title: "設定"
description: "rigortype/rigor docs/manual/03-configuration.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/03-configuration.md"
sourcePath: "docs/manual/03-configuration.md"
sourceSha: "a2b5b0ee3505fe78751b20c3c8c42cf797251310726df59cbac7db1afbc69971"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-27T16:45:22+09:00"
translationStatus: "translated"
sidebar:
  order: 9003
---

Rigorはプロジェクトルートから単一のYAML設定ファイルを読み込みます。`rigor init`がスターターファイルを書き出します。

## 探索と優先順位

`--config=PATH`なしの場合、Rigorは最初に見つかったファイルを（マージせずに）読み込みます:

1. `.rigor.yml`（ローカルオーバーライド、通常は未追跡）
2. `.rigor.dist.yml`（共有プロジェクト設定）

設定を階層化するには`includes:`（再帰的）を使用します。相対パスは設定ファイルのディレクトリを基準に解決されますが、`bundler.bundle_path:`、`bundler.lockfile:`、`rbs_collection.lockfile:`は作業ディレクトリを基準に解決されます（別ディレクトリから`--config`を使う場合は絶対パスを渡してください）。先頭の`~/`（または`~`）はソース／RBS／プラグイン／バンドラーパスではホームディレクトリに展開されますが、`cache.path:`、`baseline:`、`effects.snapshot.path:`では展開されません。

## エディタ検証

Rigorはエディタのオートコンプリートと検証のためのJSON Schemaを同梱しています（`rigor init`によって自動的に追加されます）:

```yaml
# yaml-language-server: $schema=https://github.com/rigortype/rigor/raw/master/schemas/rigor-config.schema.json
```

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
| `target_ruby` | String | `"4.0"` | プロジェクトが動作する最低のRubyバージョン（`"X.Y"`、`"X.Y.Z"`、または`"latest"`）。パースされる構文を選択し、明示的な`"4.1"+`はRuby非推奨ルールも有効にします（[`call.deprecated-ruby2-keywords`](../04-diagnostics/#rule-call-deprecated-ruby2-keywords)、[`call.deprecated-string-crypt`](../04-diagnostics/#rule-call-deprecated-string-crypt)）。Rigorを実行しているRubyに従う`RUBY_VERSION`ガードには影響しないため（4.0と4.1のホストで結果が異なる場合があります）、同一の診断が必要な場合は一致するRuby上でRigorを実行し、CIでRigorのRubyをピン留めしてください（[CIでのRigor実行](../11-ci/)）。 |
| `paths` | Array | `["lib"]` | 解析するディレクトリまたはファイル。 |
| `exclude` | Array | `[]` | スキップするglobパターン。設定ファイルのディレクトリからの相対パスで照合されます（`*`と`**`は`/`をまたぐ; `vendor/bundle`、`.bundle`、`node_modules`は常に除外）。 |
| `test_paths` | Array | `nil` | `rigor sig-gen --params=observed`用のテストルート。未設定時は`spec/`と`test/`を自動検出、`[]`はなしを宣言。`paths:`にも含めない限り解析されません。 |
| `includes` | Array | `[]` | このファイルの下に階層化するベース設定ファイル。 |
| `fold_platform_specific_paths` | Boolean | `false` | ソース探索時にRubyバージョン条件付きロードパスを解決する。 |
| `parameter_inference` | Boolean | `false` | `check`ウォークでのオプトインのコールサイトパラメータ型推論（精度加算的のみ; `--incremental`と合成可能）。 |

### 型ソース

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `libraries` | Array | `[]` | バンドルされたRBSを読み込む標準ライブラリ／gem名。 |
| `signature_paths` | Array | `nil` | 追加の`.rbs`ディレクトリ（設定ディレクトリからの相対パス）。 |
| `core_root` | String | `nil` | `rbs` gemのcoreの**代わりに**読み込むcore `.rbs`ディレクトリ（[rbs-shifter](https://github.com/rigortype/rbs-shifter)など）。[古いRuby向けの解析](#古いruby向けの解析)を参照。 |
| `pre_eval` | Array | `[]` | ファイルごとの解析前にリスト順で走査するファイルまたはglob。プロジェクトのモンキーパッチとトップレベル定数を登録します（`type-of`、`type-scan`、`trace`、`annotate`、`sig-gen`でも読み込まれます）。 |
| `plugins` | Array | `[]` | 有効化するプラグイン（[プラグインの使い方](../07-plugins/)）。`rigor-rbs-inline`はインラインリーダーが利用可能な場合（`rbs >= 4.1.0`または`rbs-inline`）、明示的に列挙されていない限り（例: `enabled: false`）自動配線されます。 |

#### 古いRuby向けの解析

RigorのバンドルされたcoreシグネチャはRuby 4.0を記述します。古いRubyのcore APIに対してチェックするには、`core_root:`にそのバージョン用のcoreシグネチャディレクトリを指定します（`target_ruby:`はパースする構文のみを選択します）:

```yaml
target_ruby: "3.3"
core_root: vendor/rbs-shifter/3.3/core
```

`core_root:`はcoreを置き換え（欠落／空／無効なディレクトリは終了コード64、壊れたcore定義は`rbs.coverage.definition-build-failed`を報告）、その上に`signature_paths:`、`libraries:`、プラグインが重なります。キャッシュキーには`core_root:`とそのファイル内容が含まれます。

### シグネチャ生成

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `sig_gen.inline_declared` | String | `"write"` | インライン宣言されたメソッド（`# @rbs` / `#:`）を`rigor sig-gen`がどう扱うか: `"write"`は`sig/`にコピーし（`--overwrite`がない限り競合する`sig/`エントリーを拒否）、`"skip"`はそれらを省略します（`sig.skipped.inline-declared`、例: Steep向け）。[ハンドブック第11章](../../handbook/11-sig-gen/#インラインで宣言されたメソッド)を参照。 |

### 言語サーバー

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `lsp.inlay_hints.variable_types` | Boolean | `true` | `false`ですべてのエディタにおいてローカル変数のインレイヒントを無効化。 |
| `lsp.inlay_hints.block_parameter_types` | Boolean | `true` | `false`でブロックパラメーターのインレイヒントを無効化。 |
| `lsp.inlay_hints.return_types` | Boolean | `true` | `false`で`def`戻り値型のインレイヒントを無効化。 |
| `lsp.inlay_hints.parameter_names` | Boolean | `true` | `false`でパラメーター名のインレイヒントを無効化。 |

`lsp:`を読み取るのは`rigor lsp`のみです（配下の不明なキーや非ブール値はロードエラー）。[第9章](../09-editor-integration/#inlay-hints)を参照してください。

### 設定検証の警告

明示的な設定が黙って何にも解決しないとき、`rigor check`はSTDERR（および`--format=json`の`config_warnings`、LSPの`window/showMessage`、MCPツール結果）に警告を出します:

- 未認識のトップレベルキー（「did you mean」の提案付き; `rigor_rs:`はスキップ）。
- 存在しないまたは空の`signature_paths:`、存在しない`libraries:`や`bundler.lockfile:`、あるいは`plugins:`で有効化する代わりにバンドルプラグインの`sig/`を指している`signature_paths:`エントリー。
- 不明なルールID、レガシーエイリアス、素のプラグインルール（`plugin.<id>.<rule>`でなければならない）、または未設定のプラグイン（すべてのプラグインIDが静的に既知のとき）を名指しする`disable:`や`severity_overrides:`エントリー。
- 実行レベルの行（`plugin_loader.*`、`dynamic.dependency-source.*`、`rbs.coverage.*`）を名指しする`disable:`エントリー（これらは`severity_overrides:`またはベースライン（baseline）が必要）。

未設定のデフォルト（自動検出される`sig/`やバンドル）と`rbs_extended.*` / `rbs.*` / `dynamic.*`のオーバーライドは警告されません。ネストしたグループ内のタイポ（例: `cache: { pth: … }`）はJSONスキーマによって捕捉されます。

### 診断

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `disable` | Array | `[]` | プロジェクト全体で抑制するルールIDまたはファミリー（`all`はすべての組み込みチェックルールを抑制;プラグインは`plugin.<id>[.<rule>]`が必要）。実行レベルの`.rigor.yml`の行には到達しません。[診断](../04-diagnostics/#診断の抑制)を参照。 |
| `severity_profile` | String | `"balanced"` | `lenient`、`balanced`、または`strict`。[診断](../04-diagnostics/)を参照。 |
| `severity_overrides` | Hash | `{}` | ルール単位、ファミリー単位、または`plugin.<id>[.<rule>]`の深刻度（`error`、`warning`、`info`、`"off"`）。`plugin_loader.load-error` / `plugin_loader.runtime-error`（または素の`load-error` / `runtime-error`）にも到達します。 |
| `baseline` | String / `false` | `nil` | `.rigor-baseline.yml`へのパス、または継承されたベースラインを無効化する`false`。[ベースライン](../06-baseline/)を参照。 |
| `bleeding_edge` | Boolean / Array / Hash | `false` | 次のメジャーでキューに積まれた深刻度や挙動の変更を前倒しで採用（`false`、`true`、`[ids]`、または`{ all: true, except: [ids] }`）。不明なIDは無視されます。実行ごとに`--bleeding-edge[=ids]` / `--no-bleeding-edge`で上書き、[`rigor show-bleedingedge`](../02-cli-reference/#rigor-show-bleedingedge)で確認できます。 |

### 依存関係RBS探索

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `bundler.auto_detect` | Boolean | `true` | Bundlerインストールパス（`.bundle/config`、`vendor/bundle/`、`~/.bundle/config`）と`Gemfile.lock`を自動検出。`BUNDLE_PATH`や共有`GEM_HOME`は読み取らないため、`--stats`が欠落gemを報告する場合は`bundler.bundle_path:`を設定してください。 |
| `bundler.bundle_path` | String | `nil` | 明示的なBundlerインストールルート。 |
| `bundler.lockfile` | String | `nil` | 明示的な`Gemfile.lock`パス。 |
| `rbs_collection.auto_detect` | Boolean | `true` | `rbs_collection.lock.yaml`を自動探索（`paths:`でカバーされる`path:` gemはスキップ）。 |
| `rbs_collection.lockfile` | String | `nil` | 明示的な`rbs_collection.lock.yaml`パス。 |
| `dependencies.source_inference` | Array | `[]` | gem単位のソース推論モード。 |
| `dependencies.budget_per_gem` | Integer | `5000` | `def`数でのgem単位のソースウォーク上限（1250–20000）。超過時に`dynamic.dependency-source.budget-exceeded`を発行。 |
| `dependencies.budget_overrun_strategy` | String | `"walker_cap"` | `"walker_cap"`は上限を超えて通常解決へフォールスルー; `"dependency_silence"`は未記録のサーフェスを`Dynamic[top]`に縮退。 |

#### `gem_rbs_collection`の`_test/`ディレクトリでのRigorの実行

コレクションルートから`bin/test gems/<name>/<version>`を実行して`_test/rbs_collection.lock.yaml`を生成し、`_test/`に`paths: ["."]`と`signature_paths: ["."]`（ローカルの`gems/`ツリーではなく`git`ソースに対してテストする場合は`[".."]`）を指定した`.rigor.yml`を追加して、`_test/`で`rigor check`を実行します。

### 実行

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `cache.path` | String | `.rigor/cache` | 永続キャッシュディレクトリ。[キャッシング](../12-caching/)を参照。 |
| `cache.max_bytes` | Integerまたは`null` | `268435456`（256 MB） | 孤立キャッシュエントリーのLRU退避上限。`null`で退避を無効化。 |
| `cache.validation` | String | `"auto"` | `"auto"`（CIでは`digest`、ローカルでは`stat`）、`"stat"`、または`"digest"`。`RIGOR_STRICT_VALIDATION=1`は`digest`を強制;`RIGOR_CI_DETECT=0`はCI検出を無効化。 |
| `parallel.workers` | Integer | `0` | ファイルごとの解析用の並列ワーカープロセス（`0`は逐次）; `--workers`と`RIGOR_RACTOR_WORKERS`が優先されます。 |
| `plugins_isolation` | String | `null` | プラグイン隔離モード: `process`（デフォルト）または`none`（`RIGOR_PLUGIN_ISOLATION`が上書き; `ruby_box`は環境変数のみ）。[プラグインの使い方](../07-plugins/)を参照。 |
| `plugins_io.network` | String | `"disabled"` | プラグインネットワークポリシー（`disabled`または`allowlist`）。 |
| `plugins_io.allowed_paths` | Array | `[]` | プラグインが読み取り可能なファイルシステムパス。 |
| `plugins_io.allowed_url_hosts` | Array | `[]` | `network: allowlist`時にプラグインがフェッチ可能なURLホスト。 |

### エフェクトラベル

エフェクト収集とエンベロープチェックは**デフォルトでオン**です（オプトアウトするには`effects: false`と記述してください）。完全なワークフロー、エントリポイントプリセット（例: `reach: [rails]`）、および規約によるエンベロープのレシピについては[エフェクトラベル](../19-effect-labels/)を参照してください。

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `effects` | Hashまたは`false` | `{}` | エフェクトラベルの有効化／設定（`false`で完全オプトアウト; `views`は予約済み）。明示的な`effects:`ブロックを書くと`rigor sig-gen`の`%a{pure}`出力もオプトインされます。 |
| `effects.check` | Boolean | `true` | 宣言された`%a{pure}` / `%a{rigor:v1:effect …}`および`effects.envelopes:`境界をチェック（`effect.envelope-exceeded`、`effect.unknown-label`）。 |
| `effects.lsp` | Boolean | `false` | `rigor lsp`内でエフェクトを収集・診断する。 |
| `effects.snapshot.path` | String | `.rigor-effects.yml` | `rigor effects update`の出力パス。 |
| `effects.snapshot.reach` | Array | `[]` | コミット対象スナップショット用のエントリポイントglobまたはプラグインプリセット（例: `rigor-railties`の`[rails]`）。 |
| `effects.snapshot.gate` | String | `symmetric` | `rigor effects check`のドリフトモード: `symmetric`（あらゆる差分）または`additions`（増加のみ）。 |
| `effects.labels` | Array | `[]` | プロジェクト登録のカスタムエフェクトラベル（例: `acme.cache`）。 |
| `effects.attribution` | Hash | `{}` | 読み取られないgemメソッドの宣言エフェクト（`{"Owner#m": [io.network.http]}`）。 |
| `effects.envelopes` | Array | `[]` | 規約ベースのエンベロープ（`match:`パスglobまたは`namespace:`定数glob、加えて`effect: []`またはラベルリスト;最初のマッチが勝ち、メソッドごとのRBSが上書き）。 |
| `effects.tolerated` | Array | `[]` | 判定時に起点ごとに許容されるラベル（`--no-tolerated-effects`でバイパス）。 |

### 他の実装のための予約済みキー

| キー | 型 | デフォルト | 意味 |
| --- | --- | --- | --- |
| `rigor_rs` | Hash | — | 別のRigor実装用に予約;スキーマ検証のみ行われここではスキップされます。 |

## 具体例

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
