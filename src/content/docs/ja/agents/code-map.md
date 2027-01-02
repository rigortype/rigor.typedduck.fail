---
title: "コードマップ"
description: "rigortype/rigor docs/agents/code-map.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/agents/code-map.md"
sourcePath: "docs/agents/code-map.md"
sourceSha: "22844311c686674dcf38137f0a2ab984d2706be34f3944a1fd27896441450fcc"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2026-12-31T17:01:51+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

変更を計画する際、どのファイルに触れどのスペックがそれを検査するかを予測するためにこれを読んでください。これは`lib/rigor/`をマッピングするものであり、振る舞いを言い直すものではありません（振る舞いは[`docs/internal-spec/`](../../internal-spec/)と[`docs/type-specification/`](../../type-specification/)にあります）。名前が中身を予測していない箇所はその旨を記しており、それを修正する計画は[ADR-116](../../adr/116-hot-file-restructuring/)にあります。`lib/rigor/`のディレクトリまたはトップレベルファイルにここの行がない場合、あるいはここに挙げられたパスが存在しない場合、`spec/docs/code_map_spec.rb`が失敗します。

## パイプライン

`rigor check`の実行は次のステージを経ます。変更は通常そのいずれかに属します。

1. **設定（Configure）**: `lib/rigor/configuration.rb`が`.rigor.yml`を読み込み、`lib/rigor/cli/`がコマンドラインをパースしてコマンドを選択します。
2. **環境構築（Build the environment）**: `lib/rigor/environment/`がRBS（コア、stdlib、gem、プロジェクトの`sig/`）およびプラグイン提供のシグネチャを読み込み、`lib/rigor/cache/`がそれを永続化します。
3. **発見（Discover）**: すべてのプロジェクトファイルに対する1回のパスで、宣言（クラス、メソッド、ミックスイン、定数、可視性）を`lib/rigor/scope/discovery_index.rb`のテーブルに収集します。コレクターとファイル横断フォールドは`lib/rigor/inference/scope_indexer.rb`にあります。
4. **型付け（Type）**: ファイルごとに`lib/rigor/inference/statement_evaluator.rb`が文をウォークして不変の`Scope`をスレッド化し、`lib/rigor/inference/expression_typer.rb`が`Scope#type_of(node)`に答えます。呼び出しは`lib/rigor/inference/method_dispatcher.rb`を通過します。
5. **検査（Check）**: `lib/rigor/analysis/check_rules.rb`と`lib/rigor/analysis/check_rules/`が型付けされたノードを診断に変換します。
6. **統括と報告（Orchestrate and report）**: `lib/rigor/analysis/runner.rb`がファイル集合に対してステージ2〜5を（プールまたはインクリメンタルに）駆動し、`lib/rigor/analysis/runner/`が行を集約します。

## ディレクトリ

| パス | 担当内容 | 読み始めの位置 | スペック |
| --- | --- | --- | --- |
| `lib/rigor/analysis/` | 1つの名前空間を共有する7つの要素: ルールエンジン、実行統括、インクリメンタル実行と実行キャッシュ、ADR-46依存グラフ、到達可能性、テンプレートユニット、および診断値型。[analysis/ の内部](#analysis-の内部)を参照。 | `lib/rigor/analysis/runner.rb` | `spec/rigor/analysis/` |
| `lib/rigor/ast/` | 合成（仮想）ノード用のマーカー。 | `lib/rigor/ast.rb` | `spec/rigor/ast/` |
| `lib/rigor/builtins/` | コアおよびstdlib向けのインポート済みリファインメントキャリアと静的戻り値リファインメント。生成されたカタログは`data/builtins/`にある。 | `lib/rigor/builtins/imported_refinements.rb` | `spec/rigor/builtins/` |
| `lib/rigor/cache/` | オンディスクキャッシュストア、キャッシュディスクリプタとダイジェスト、キャッシュされたRBS環境、およびインクリメンタルスナップショット。 | `lib/rigor/cache/store.rb` | `spec/rigor/cache/` |
| `lib/rigor/cli/` | コマンドごとに1クラス、および各コマンドのレポートとレンダラー。`init`、`describe`、`playground`は例外で、`lib/rigor/cli.rb`の内部にある。 | `lib/rigor/cli.rb` | `spec/rigor/cli/` |
| `lib/rigor/configuration/` | `Defaults`（`DEFAULTS`とキーを記述する定数）、`Coercion`（`coerce_*`バリデーター）、`Loader`（ファイル発見、`includes:`、YAML読み込み）、深刻度プロファイル、および依存関係設定。 | `lib/rigor/configuration.rb` | `spec/rigor/configuration/` |
| `lib/rigor/effects/` | エフェクトラベルとサマリー: ユニットのスキャン、伝播、エンベロープ、スナップショット。CLI側は`lib/rigor/cli/effects_command.rb`、実行時パスは`lib/rigor/analysis/runner/`にある。ADR-135のオブジェクトエフェクト表のリーダー（`object_effects.rb`、データは`data/effects/object_effects.yml`）でもある: 推論シームのmutator、reader、self-returnerリストはそのプロジェクションであるため、新しいリストや変更されたリストは`lib/`内のリテラルではなく、そこでのプロジェクションとなる。 | `lib/rigor/effects.rb` | `spec/rigor/effects/` |
| `lib/rigor/environment/` | RBSの読み込みとクエリ、シグネチャ発見（bundle、`rbs collection`、ベンダー済み）、およびクラスレジストリ。 | `lib/rigor/environment.rb` | `spec/rigor/environment/` |
| `lib/rigor/flow_contribution/` | プラグインが提供するフローファクトの値型とマージャー。 | `lib/rigor/flow_contribution.rb` | `spec/rigor/flow_contribution/` |
| `lib/rigor/hashing/` | キャッシュダイジェストが使用するXXH3実装。 | `lib/rigor/hashing/xxh3.rb` | `spec/rigor/hashing/` |
| `lib/rigor/inference/` | 型付けエンジンと宣言発見。[inference/ の内部](#inference-の内部)を参照。 | `lib/rigor/inference/statement_evaluator.rb` | `spec/rigor/inference/` |
| `lib/rigor/language_server/` | LSPサーバー: リクエスト種別ごとに1プロバイダ、バッファテーブル、パブリッシュ処理。 | `lib/rigor/language_server/server.rb` | `spec/rigor/language_server/` |
| `lib/rigor/lens/` | `rigor lens`: 型の由来と契約の主張を伴う、要求されたファイルの`lens/v0`宣言マップ。 | `lib/rigor/lens.rb` | `spec/rigor/lens/` |
| `lib/rigor/mcp/` | MCPサーバーループ、およびSkills拡張機能が提供する`skills/`の凍結スナップショットである`SkillCatalog`。 | `lib/rigor/mcp/server.rb` | `spec/rigor/mcp/` |
| `lib/rigor/navigation/` | エージェント向けのADR-142コマンド（`rigor definition`、`rigor references`、`rigor symbols`）: ターゲット文法、シンボルリゾルバ（`rigor lens SYMBOL`も共有予定）、言語サーバー（language server）のプロバイダをラップするディスクバックドアダプタ、回答モデル、参照一覧（グループ、バジェット、ページング）、およびフォールドの宣言に対するシンボル検索。公開インターフェイスにLSP型は含まない。 | `lib/rigor/navigation/project.rb` | `spec/rigor/navigation/`, `spec/rigor/cli/definition_command_spec.rb`, `spec/rigor/cli/references_command_spec.rb`, `spec/rigor/cli/symbols_command_spec.rb` |
| `lib/rigor/plugin/` | プラグインAPI: 基底クラス、マニフェスト、ローダー、レジストリ、信頼と分離、およびマクロ基盤。 | `lib/rigor/plugin/base.rb` | `spec/rigor/plugin/` |
| `lib/rigor/protection/` | ミューテーションによる型保護カバレッジ: ミューテーター、オラクル、およびミューテーションキャッシュ。そのスキャナは`lib/rigor/inference/protection_scanner.rb`、そのコマンドは`lib/rigor/cli/`の`coverage*`、`mutation*`、`protection*`ファイル。 | `lib/rigor/protection/mutation_scanner.rb` | `spec/rigor/protection/` |
| `lib/rigor/references/` | LSP型を持たないADR-136の名前台帳: `OccurrenceScan`（WD1ティア0〜1）は`Corpus`が列挙するコーパスを読み取り、`BoundaryScan`で識別子境界の一致数を数え、`ShapeWalk`（アームテーブルとクロージャテーブルは`ShapeWalk::Tables`）というPrismウォークで各一致のシェイプ（shape）を主張する。`BoundaryScan`はウォークとコードを共有しない（WD6）。`Ledger`（ティア2、単独でロードされる: エンジンを要する）はティア1が1つのファミリーに対して開いたままにしたすべての行を決定する: `ReverseAncestry`（すべてのプロジェクトチェーンを反転し、オープンなincluder集合`MixinScan`をコーパスから読み取る）上の`Family`（WD2）、`Reflection.method_definers`からの着地としての各呼び出しのルックアップ`Lookups`を`VerdictRules`で組み合わせたもの; `ReceiverReads`はルックアップの可視性とプロジェクトの子孫が呼び出しに先に応答しうるかどうかを答え、`ValueSources`はレシーバーの値が`self`またはそのような呼び出しから来うるかどうか（ローカル変数の書き込みは`LocalSources`から）を答える; `FileSites`はファイルごとのツリー読み取り、`ReceiverClasses`は型のクラスサイドである。 | `lib/rigor/references/occurrence_scan.rb` | `spec/rigor/references/` |
| `lib/rigor/read_audit/` | 読み取り監査のセンサス（ADR-134スライスS2）: シードバンドルのフォールド、どのファイルがエントリーに寄与するか、および提出された行をADR-46エッジと照合するレポート。スイッチ、ログ、フックは`lib/rigor/read_audit.rb`、ビューは`lib/rigor/scope/discovery_view.rb`。 | `lib/rigor/read_audit/report.rb` | `spec/rigor/read_audit/`, `spec/rigor/read_audit_spec.rb` |
| `lib/rigor/rbs_extended/` | `%a{rigor:…}`アノテーションのパースと検査。ディレクティブリーダーは`lib/rigor/rbs_extended.rb`にある。 | `lib/rigor/rbs_extended.rb` | `spec/rigor/rbs_extended/` |
| `lib/rigor/reflection/` | ツールおよびプラグイン向けの`Scope`と環境に対する読み取り専用クエリ: 宣言、定数、プロジェクトメソッド。RBSのみをクエリする`lib/rigor/environment/reflection.rb`ではない。 | `lib/rigor/reflection.rb` | `spec/rigor/`（`reflection_*_spec.rb`ファイル） |
| `lib/rigor/runtime/` | アナライザープロセスのJITセットアップ。 | `lib/rigor/runtime/jit.rb` | `spec/rigor/runtime/` |
| `lib/rigor/scope/` | `Scope`が運ぶ発見テーブル、およびそれらの上での祖先とメソッドオーナーの解決を行う`ResolutionChain`。 | `lib/rigor/scope/discovery_index.rb` | `spec/rigor/scope/` |
| `lib/rigor/sig_gen/` | `rigor sig-gen`: 呼び出しの観測、候補の選択、RBSのレンダリングと書き込み。 | `lib/rigor/sig_gen/generator.rb` | `spec/rigor/sig_gen/` |
| `lib/rigor/source/` | 型付けを伴わないPrismヘルパー: ノード位置、子ノードウォーク、リテラル、定数パス。 | `lib/rigor/source.rb` | `spec/rigor/source/` |
| `lib/rigor/triage/` | `rigor triage`: 診断のクラスタリングとヒントの付与。 | `lib/rigor/triage.rb` | `spec/rigor/triage_spec.rb` |
| `lib/rigor/type/` | 型オブジェクトとその代数。呼び出し元はクラス自身の`new`ではなく`lib/rigor/type/combinator.rb`を通じて型を構築する。 | `lib/rigor/type.rb` | `spec/rigor/type/` |
| `lib/rigor/type_node/` | 書かれた型の構文木、およびプラグインが拡張するリゾルバチェーン。型を運ぶ仮想ノードである`lib/rigor/ast/type_node.rb`ではない。 | `lib/rigor/type_node.rb` | `spec/rigor/type_node/` |
| `lib/rigor/type_of_memo/` | ファイルごとの`type_of`メモの提供と統計。テーブルは`lib/rigor/type_of_memo.rb`。 | `lib/rigor/type_of_memo.rb` | `spec/rigor/type_of_memo_spec.rb` |

## トップレベルファイル

| パス | 担当内容 |
| --- | --- |
| `lib/rigor/ast.rb` | `lib/rigor/ast/`を読み込む。 |
| `lib/rigor/bleeding_edge.rb` | `bleeding_edge`の背後に載る変更のキュー。 |
| `lib/rigor/ci_detector.rb` | 環境からCIプロバイダを検出する。 |
| `lib/rigor/cli.rb` | コマンドディスパッチ（`HANDLERS`）、終了コード、および独自のクラスを持たないコマンド（`init`、`describe`、`playground`）。 |
| `lib/rigor/config_audit.rb` | 設定自体に関する指摘事項（未知のキー、無効なパス）。 |
| `lib/rigor/config_path.rb` | 設定されたパスを基底ディレクトリに対して解決する。 |
| `lib/rigor/configuration.rb` | `Configuration`クラス: そのリーダー、`initialize`、`to_h`、`with_*`兄弟メソッド、およびインスタンス状態を書き込む強制変換。`Configuration.load`と他のクラスメソッドは`Loader`に委譲する。 |
| `lib/rigor/configuration_error.rb` | 不正な設定がraiseするエラー。 |
| `lib/rigor/effects.rb` | `lib/rigor/effects/`を読み込む。 |
| `lib/rigor/environment.rb` | `Environment`オブジェクト: エンジンがクラスやシグネチャについて尋ねる対象。 |
| `lib/rigor/flow_contribution.rb` | 貢献バンドルとその来歴。 |
| `lib/rigor/inline_rbs_reader.rb` | プロジェクトが解決するインラインRBSリーダー（組み込みパーサまたは`rbs-inline` gem、ADR-141 WD1）。 |
| `lib/rigor/json_text.rb` | ソーステキストを保持するドキュメント用のJSON: `JSON`が拒否したドキュメントをUTF-8として再レンダリングする。 |
| `lib/rigor/language_server.rb` | `lib/rigor/language_server/`を読み込む。 |
| `lib/rigor/lens.rb` | lensドキュメントのバージョンとスパン形状。 |
| `lib/rigor/library_probe.rb` | 設定されたどのライブラリ名を環境が読み込めるか。 |
| `lib/rigor/mcp.rb` | `lib/rigor/mcp/`を読み込む。 |
| `lib/rigor/navigation.rb` | `lib/rigor/navigation/`を読み込む。 |
| `lib/rigor/memo_audit.rb` | メモヒットと新規計算を比較するADR-129監査。 |
| `lib/rigor/plugin.rb` | gem名によるプラグイン登録。 |
| `lib/rigor/plugin_gap_advisory.rb` | プロジェクトが依存しているgemに対してバンドル済みプラグインの有効化を助言する。 |
| `lib/rigor/project_environment.rb` | `check`以外のコマンド向けにプラグイン対応環境を構築する。`check`ランナーとそのワーカーもそのヘルパーを呼び出す。 |
| `lib/rigor/rbs_extended.rb` | RBS宣言から`%a{rigor:…}`ディレクティブを読み取る。 |
| `lib/rigor/reflection.rb` | リフレクションファサードと定数ルックアップラダー。 |
| `lib/rigor/rooted_glob.rb` | ルートをリテラルとして扱う`Dir.glob`。 |
| `lib/rigor/run_scoped_slots.rb` | 実行終了時に実行スコープの`TypingState`スロットを空にする。 |
| `lib/rigor/scope.rb` | 不変の`Scope`: ローカル束縛、ナローイングファクト、および発見テーブルに対するリーダー。 |
| `lib/rigor/sig_gen.rb` | `lib/rigor/sig_gen/`を読み込む。 |
| `lib/rigor/signature_path_audit.rb` | バンドル済みプラグインに対して設定されたシグネチャパスを監査する。 |
| `lib/rigor/source.rb` | `lib/rigor/source/`を読み込む。 |
| `lib/rigor/testing.rb` | フィクスチャ用の`Rigor.dump_type`と`assert_type`。 |
| `lib/rigor/triage.rb` | トリアージクラスタ。 |
| `lib/rigor/trinary.rb` | Yes / no / maybe。 |
| `lib/rigor/type.rb` | `lib/rigor/type/`を読み込む。 |
| `lib/rigor/type_node.rb` | `lib/rigor/type_node/`を読み込む。 |
| `lib/rigor/type_of_memo.rb` | ファイルごとの`type_of`メモテーブル。 |
| `lib/rigor/typing_state.rb` | エンジンが使用するすべてのスレッドローカルスロット（その種類とともに1箇所で宣言）。 |
| `lib/rigor/value_semantics.rb` | 不変の値クラス用に`==`、`eql?`、`hash`を生成する。 |
| `lib/rigor/version.rb` | `Rigor::VERSION`。リリース準備のみが編集する。 |

## `inference/`の内部

約120個のファイルがディレクトリ直下に置かれています。そのうち3つがエントリーポイントであり、残りの大半はそれら3つから呼ばれる各機能です。

| 内容 | 場所 | 備考 |
| --- | --- | --- |
| 文のウォークとスコープのスレッディング | `lib/rigor/inference/statement_evaluator.rb` | エントリー: `evaluate`。代入、制御フロー、ループ、文位置のブロック、`def`およびクラス本体、パターンマッチ、rescueを担当する。ADR-116が切り出した3つのクラスタは`statement_evaluator/`配下のプレーンなモジュールであり、評価器と読み取る状態を引数として受け取る: `pattern_bindings.rb`（`PatternBindings`: `rescue`参照束縛、`case/in`、`=>`および`in`パターン、名前付きキャプチャ`=~`）と`def_arguments_and_assertions.rb`（`DefArgumentsAndAssertions`: 呼び出し引数としての`def`、RSpecマッチャーナローイング、RBS::Extendedおよびプラグインの戻り値後ファクト）、さらに`operand_proof.rb`（`OperandProof`: 他方のオペランドをドロップする前に`&&` / `\|\|`の左オペランドが自身を証明するかどうか）。これらは`StatementEvaluator#sub_eval`、`#widen_index_target`、`#widen_attribute_write`、`#eval_def`をコールバックし、そのためにpublicかつ`@api private`とマークされている。 |
| 式の型付け | `lib/rigor/inference/expression_typer.rb` | エントリー: `type_of`。ディスパッチテーブル、大半のノード別タイパー、ディスパッチ前後の呼び出し型付け、およびユーザーメソッド戻り値推論（`return_type_for`）を担当する。ADR-116が切り出したクラスタは`expression_typer/`配下のプレーンなモジュールであり、typerと読み取る状態を引数として受け取る: `composites.rb`（`Composites`: ハッシュ、配列、範囲、式展開、パススルーノード）と`writes.rb`（`Writes`: 値位置の代入と複合書き込み）── それぞれ`PRISM_DISPATCH`が名指しする同名の1行private委譲子を通じて到達 ── および`per_element_assemblers.rb`（`PerElementAssemblers`: 要素ごとのブロック畳み込みアセンブラとそのテーブル）。`missed_clause.rb`（`MissedClause`）はマーク付き`case`対象のミスが確実に取るアームに答える。`guard_signature.rb`（`GuardSignature`）は再帰ガードの`(receiver, method)`キーを綴り、`signed_return.rb`（`SignedReturn`）はsig-gen実行において呼び出しのフォールドより呼び出し先の宣言済み戻り値を選択する。`Composites`は`ExpressionTyper#type_of`をコールバックし、`Writes`は`#type_of`、`#dynamic_top`、`#resolve_constant_name`（後ろ2つはpublicかつ`@api private`）をコールバックする。 |
| 双方にある同一構文 | 両ファイル | 文位置の構文は`StatementEvaluator`によって、値位置の構文は`ExpressionTyper`によって評価される。両者は`Scope#evaluate`と`Scope#type_of`を通じて相互に再帰する。ブロックエントリーと複合書き込みは双方に存在する（ADR-116 WD6）。どちらかを変更する前に両方を確認すること。 |
| ナローイング | `lib/rigor/inference/narrowing.rb`, `lib/rigor/inference/narrowing/` | ステートレス。述語および型レベルのナローイング。より小さな機能は`lib/rigor/inference/indexed_narrowing.rb`などの兄弟ファイルにある。型の真偽性や網羅性から何かを結論づける読み手は、生の判定ではなく`CertaintyGate`（`lib/rigor/inference/certainty_gate.rb`）に尋ねる。ADR-116が切り出したリーフクラスタは`narrowing/`配下のモジュールであり、`Narrowing`が呼び出し、`Complements`（`narrow_not_refinement`）と`RegexMatch`（`narrow_nil`、`narrow_not_class`）からのみ`Narrowing`へコールバックする: `complements.rb`（補集合、有限ドメイン、整数範囲代数）、`presence_predicates.rb`（空判定とキー存在）、`class_dispatch.rb`（キャリアごとの`narrow_class`）、`regex_match.rb`（正規表現マッチ述語、キャプチャグループ）。 |
| 代入可能性（Assignability） | `lib/rigor/inference/acceptance.rb` | 「この型はあの型を受理するか」（理由付き）。 |
| メソッドディスパッチ | `lib/rigor/inference/method_dispatcher.rb`, `lib/rigor/inference/method_dispatcher/` | `resolve_site(context)`がティアラダーであり、nilレシーバーガードとオプショナル個数分割の背後でティアが尋ねられる順序として書かれている。2つのエントリーがそこに帰着する: `CallContext`を構築した呼び出し元向けの`dispatch_site(context)`（推移的void記録とトレースイベントを追加する）、および再度ディスパッチするティアのキーワードエントリーである`resolve`である。`dispatch`は1回の`CallContext.build`の背後にある`dispatch_site`である。すべてのティアは`try_dispatch(CallContext)`を持つモジュールである。精密バンド（`dispatch_precise_tiers`）とその手前の`BoundMethod`後方フォールドの外側では、`resolve_site`はティア配列を通じて、あるいは答えの後に何かを記録する箇所では呼び出しによってティアに尋ねる。ディスパッチャーは呼び出しラダーの1つのラング（次の行）である: ここのどのティアよりも前に答えるもの、またはそれらすべてが辞退した後にのみ答えるものは、`ExpressionTyper`のラングである。RBSティアである`method_dispatcher/rbs_dispatch.rb`は、ブロック付き呼び出しに対してオーバーロードを2回選択する: 戻り値パス（`dispatch_one`から`translate_return_type`）とブロックパラメータプローブ（`probe_block_param_types`）である。どちらも`RbsDispatch::MethodLookup`（`rbs_dispatch/method_lookup.rb`: `lookup_method`とそのブリッジ、3つのルックアップメモ、および`MethodParameterBinder`が尋ねる`def_declaration`）を通じて宣言を見つけるが、これはティアについて何も名指ししない。戻り値パスの消費者は`RbsDispatch::ReturnTranslation`（`rbs_dispatch/return_translation.rb`: `translate_return_type`、#521および分散結合、voidおよび楽観的nilフリー来歴記録、ならびに各呼び出し元が最初に読む`RBS::Extended`オーバーライドである`merged_return_type`;到達した各オーバーロードの戻り値を`LazyEnumeratorResult`、`method_dispatcher/lazy_enumerator_result.rb`へ渡し、遅延レシーバーが答えるEnumeratorを書き換える、#3800）である。ADR-140のペアオラクルである`ParamOverlap`（`method_dispatcher/param_overlap.rb`）は、`RbsLoader#descendants_within`から読み取る宣言済み子孫を用いて、RBSパラメータ型が引数型のどれだけの割合を受け入れるかを答えます;そしてその上のウォークが`OverloadReach`（`method_dispatcher/overload_reach.rb`および`overload_reach/`配下のファイル）です: `OverloadReach.reach(definition, args, call)`は凍結された`Reached`を返し、その`return_answer`と`block_answer`がADR-140 WD3の2列であり、事前確率（prior）が`Priors::ROWS`の行です;ブロックパラメータプローブは、引数が型付けされておらず、かつ呼び出しがキーワードハッシュもsplatも持たない場合にそれを読み取り、その選択が束縛したものを差し控えるためにのみ用います（#3790のS2）。一方のパスで変更された選択規則はもう一方でも変更されるか、その差異が理由またはissueとともに記録される（[ADR-116](../../adr/116-hot-file-restructuring/) WD14, #3487）。位置値がパラメータリストのどこに収まるかは`BlockParameterBinder`、`BlockAutoSplat`、`MultiTargetBinder`、`ForYieldSlots`、`OverloadSelector`、およびティアの型変数束縛によって個別に計算される; WD15はそれぞれを互いにではなくCRubyの規則に準拠させる。 |
| 呼び出し型付け順序 | `lib/rigor/inference/call_ladder.rb` | `CallLadder::RUNGS`は`ExpressionTyper`が呼び出しを型付けする順序を宣言する: ラングごとに1行（ディスパッチャーもその中の1つ）、それぞれそれを尋ねるエントリー（呼び出し、複合インデックス書き込みの読み取り、リテラル`send`のターゲット）を名指しする。`ENTRIES`は各エントリーが書かれているメソッド（typerのもの、またはラング内のシーケンスに対するラングモジュールのもの）を名指しし、`EXCEPTIONS`は行から逸脱するシーケンス（ドリフト、それぞれ修正が行を削除するissueに紐づく、および1つの設計）を名指しする。`PORT`は`call_ladder/`配下のラングモジュールが渡されたtyperに対して呼び出してよいもの、`REENTRY`はそのためにのみpublicなtyperメソッド、`PUBLIC_CALLBACKS`はすでにpublicだったもの（`type_of`）、`SECOND_ENTRIES`はラングモジュールが`try_call`の他に公開するもの、`DISPATCHER_INTERIOR`はtyperおよびラングモジュールが尋ねないディスパッチャーのエントリーである。エンジンはこのファイルをロードしない: `spec/rigor/inference/call_ladder_spec.rb`がPrismでtyperとラングモジュールを読み取り（`spec/support/call_ladder_pin.rb`）、コードとテーブルが食い違う場合に失敗し、`spec/rigor/inference/call_ladder/port_spec.rb`と`reentry_spec.rb`がポートを固定する（`spec/support/call_ladder_port.rb`）。規則は`docs/internal-spec/inference-engine.md` §「The call ladder」である。 |
| 宣言発見 | `lib/rigor/inference/scope_indexer.rb`, `lib/rigor/inference/scope_indexer/`, `lib/rigor/inference/declaration_walk.rb`, `lib/rigor/inference/declaration_walk/` | 名前に反して、`scope_indexer.rb`のうちノードごとのスコープインデックスはわずかである: `index`はここに留まり、評価器が訪問しなかったノードを埋めるウォークは`scope_indexer/node_propagation.rb`（`NodePropagation`; `ScopeIndexer.propagate`が委譲する）である。残りはプロジェクト全体の発見テーブルを構築し、ファイル間で畳み込み、シードバンドルをエンコードする。ADR-116 WD9が丸ごと切り出した5つのユニットは`scope_indexer/`配下のモジュールであり、それぞれ1つの関数の背後にあり、`scope_indexer.rb`にコールバックするものは1つもない: `declaration_signature.rb`（`DeclarationSignature.declaration_signature`、ファイルのADR-89宣言シグネチャ）、`program_globals.rb`（`ProgramGlobals.seed_program_globals`、`index`のプログラムグローバル事前パス）、`class_declarations.rb`（`ClassDeclarations.collect_class_decls`、1ファイルのファイル横断クラステーブル）、`literal_receiver_mutations.rb`（`LiteralReceiverMutations.collect_literal_receiver_mutations`、ファイルがインプレースでミューテートする定数とクラス変数の#540センサス）、および`published_constant_ivars.rb`（`PublishedConstantIvars.seed_published_constant_ivars`、公開された定数からシードされたインスタンス変数の#667センサス）。後ろ3つは各宣言コンテキストについて`DeclarationWalk::Rules`に尋ねる。6つ目の`class_cvar_census.rb`（`ClassCvarCensus.build_class_cvar_index`、`class_cvars`テーブルの背後にあるクラス変数センサス）は何もコールバックせず、`CensusScope.census_body_scope`（後述）に尋ねる: 共有ウォーク上のそのコレクター`class_cvars_collector.rb`はその関数のさらに3つ（`collect_def_cvar_writes`、`collect_body_cvar_writes`、`finished_cvar_census`）を呼び出し、そのコレクターが置き換えたウォーカーはシャドウオラクルとしてその中に残る。7つ目の`shared_walk_tables.rb`（`SharedWalkTables.declaration_walk_tables`、1つの共有ウォークが構築するスーパークラス・ヘッダーネスト・defネスト・メンバーレイアウトテーブル）は1つの関数（`ScopeIndexer.add_header_nesting`）をコールバックする: 共有ウォーク上のそのコレクター（`superclasses_collector.rb`、`member_layouts_collector.rb`、`def_nestings_collector.rb`）はその4つのレコーダーを呼び出し、`cvar_hierarchy.rb`はその`recorded_ancestor_name`を呼び出し、`scope_indexer.rb`はファクトリー呼び出しのメンバーリストの2つのリーダー（`meta_member_names`、`meta_members_open?`）を呼び出す;それらのコレクターが置き換えたウォーカーはシャドウオラクルとしてその中に残る。さらに3つの小さなものが続いた（[#3400](https://github.com/rigortype/rigor/issues/3400)）。`mutated_carrier_widening.rb`（`MutatedCarrierWidening`、ファイルがインプレースでミューテートする定数とクラス変数の#540拡大）は他ファイルが呼ぶ4つの関数（`scope_indexer.rb`からの`widen_mutated_constants`と`widen_mutated_cvars`（最初は`constant_ivar_value.rb`からも）および`mutated_element_census.rb`からの`census_mutated_type`と`census_unpinned_content`）を持ち、`factory_call_resolver.rb`（`FactoryCallResolver.resolve_meta_factory_call`、式が展開する先の`Data.define`または`Struct.new`呼び出し）は`scope_indexer.rb`と`shared_walk_tables.rb`から尋ねられ、どちらもコールバックしない。`singleton_class_sources.rb`（`SingletonClassSources.record_singleton_class_sources`、宣言せずにファイルがシングルトン側に書き込む定数）は2つの認識器（`ScopeIndexer.singleton_receiver_constant_name`と`surface_rewriting_call?`）をコールバックする。次に定数テーブル: `constant_tables.rb`（`ConstantTables`、型付きソース内定数テーブル、#644公開センサスと書き込みターゲットルールの双方が尋ねる）は他ファイルが呼ぶ4つの関数（`scope_indexer.rb`、`constant_ivar_value.rb`、`pre_eval_constants.rb`からの`build_in_source_constants`、`scope_indexer.rb`からの`constant_write_census`と`dynamic_target_key`、および`scope_indexer.rb`と`shared_walk_tables.rb`からの`rebound_block_self`）を持ち、何もコールバックせず、`CensusScope.census_body_scope`と`census_nesting`（後述）に尋ねる。次にそれぞれ1つの関数の背後にある2つのユニット: `alias_def_nodes.rb`（`AliasDefNodes.apply_alias_def_nodes`、各`alias`と`alias_method`の新しい名前にその旧名がalias時点で保持していた`def`ノードを与えるメソッドテーブルの後パス、それが埋める`AliasMap`を伴う）は`ScopeIndexer.build_methods_and_def_nodes`から1回呼ばれ、1つの関数`ScopeIndexer.follow_slot_writer`をコールバックする; `declaration_artifacts.rb`（`DeclarationArtifacts.build_declaration_artifacts`、ファイルの`class` / `module`ヘッダーとファイルが宣言するクラスの同一性テーブル）は`ScopeIndexer.index`（フォールドの`header_anchors`を伴う）と`pre_eval_constants.rb`から呼ばれ、ファイル横断フォールドの2つの関数（`ScopeIndexer.rename_compact_name`と`synthesize_namespace_prefixes`）をコールバックする。次に2つのモジュールとしてのミックスインテーブル: `mixin_effects.rb`（`MixinEffects`、includeウォークとextendウォークの双方がモジュールをmix-inするまたはしうる呼び出しについて尋ねるもの: それが再形成する祖先側、およびテーブルが保持できない呼び出しに対するオーナー側の汚染）は他ファイルが呼ぶ8つの関数（`program_statements`、`taint_unrecorded_mixin`、`taint_computed_mixin_send`、`mixin_effects`、`hook_def_params`、`taint_opaque_eval`、`prepend_call_receiver`、`meta_new_mixin_owner`、それぞれ`mixin_tables.rb`および`scope_indexer.rb`に残されたextendウォークから）を持ち、3つの認識器（`ScopeIndexer.opaque_mixin_argument?`、`mixin_call_view`、`lexical_self_receiver?`）をコールバックする; `mixin_tables.rb`（`MixinTables.mixin_tables`、順序がファクトではないエッジを伴う1ファイルのincludeおよびprependテーブル）は`ScopeIndexer.merge_mixin_tables`と`fold_file_mixin_tables`から呼ばれ、`MixinEffects`と`ConstantTables.rebound_block_self`に尋ね、それらの認識器のうち2つ（`ScopeIndexer.mixin_call_view`と`lexical_self_receiver?`）をコールバックする。クラスivarインデックスとそれが尋ねるセンサススコープ: `census_scope.rb`（`CensusScope`、センサス事前パスが本体の右辺値を型付けするスコープ）は`class_ivar_index.rb`、`class_cvar_census.rb`、`constant_tables.rb`から呼ばれる2つの関数（`census_body_scope`と`census_nesting`）を持ち、何もコールバックしない; `class_ivar_index.rb`（`ClassIvarIndex.build_class_ivar_index`、`class_ivars`の背後にあるクラスごとのインスタンス変数型テーブル、その確実代入サマリーの`MethodEffectResolver`、および`class_cvar_census.rb`も読む`IVAR_BARRIER_NODES`と`BindingTargets`を伴う）は`ScopeIndexer.index`から1回呼ばれ、4つの認識器（`ScopeIndexer.def_side`、`def_receiver_targets_lexical_self?`、`each_attr_macro_name`、`attr_macro`）をコールバックする。これはモジュールの本体の書き込みが結合しうるivarを`module_object_ivars.rb`（`ModuleObjectIvars.joinable`、issue [#3635](https://github.com/rigortype/rigor/issues/3635)）に尋ね、そのモジュールは`ModuleFunctionState`に尋ね、インデクサの何も尋ねない。`surface_writes.rb`（`SurfaceWrites.rows`、ADR-137スライスS1）は独自のフレームウォークで1ファイルのサーフェス書き込み行（`Scope::SurfaceWrite`）を記録し、`DeclarationWalk::Context`から接頭辞を受け取る; `ScopeIndexer.record_file_positions`から1回呼ばれ、1つの関数`ScopeIndexer.constant_receiver_candidates`をコールバックし、そのオペランドリーダーを`surface_writes/verbs.rb`、`operands.rb`、`locals.rb`へ分割する。宣言コンテキストルール ── `class` / `module`ヘッダー、`K = Class.new { … }`ファミリーの書き込み、およびevalファミリーのブロックが`self`とcrefをどう扱うか ── は`declaration_walk/rules.rb`（`DeclarationWalk::Rules`、ADR-116 WD9）である: ウォークの`Context`、`scope_indexer.rb`に残された手書きウォーカー、およびルールを尋ねる他のすべてのファイルがそれを`DeclarationWalk::Rules.x`として呼び出し、それは`ScopeIndexer`の何も名指ししない。外部から呼び出し可能なその関数とエクスポートされる定数は`spec/rigor/inference/declaration_walk/rules_spec.rb`によって増加しないリストとしてピン留めされている; 1つ追加することはADR-116の改訂となる。イベントが十分な箇所では新しいコレクターを共有`DeclarationWalk`に載せる（ADR-116 WD5）。 |
| ミューテーション・キャプチャ・フロア機能 | `lib/rigor/inference/mutation_widening.rb`、`lib/rigor/inference/captured_locals.rb`、`lib/rigor/inference/callee_write_census.rb`などの兄弟ファイル | 各ファイルは1つの機能のASTスキャンとルールを保持する。それがどこから呼ばれるかは`statement_evaluator.rb`にある: フックポイントがまだないため、この種の新しい機能はそのファイルも編集する（ADR-116 WD8）。 |
| 高階型（Higher-kinded types） | `lib/rigor/inference/hkt_reducer.rb`とその他の`hkt_*.rb`ファイル | |
| プロジェクトのモンキーパッチ | `lib/rigor/inference/project_patched_scanner.rb`とその他の`project_patched_*.rb`ファイル | |

## `analysis/`の内部

| グループ | ファイル |
| --- | --- |
| ルールエンジン | `lib/rigor/analysis/check_rules.rb`（オーケストレーションのみ: `diagnose`、ノードコレクターの構築と駆動、ノードごとのルールディスパッチ、および`filter_suppressed`委譲子）、`lib/rigor/analysis/check_rules/`（ノードコレクター、それぞれ独自のメッセージビルダー、ルールID、ガード、およびADR-116 WD1が切り出したモジュールを持つ: `suppression.rb`、`undefined_method.rb`、`unresolved_toplevel.rb`、`rigor_testing.rb`、`always_raises.rb`、`raise_non_exception.rb`、`special_global_write.rb`、`self_undefined_method.rb`、`visibility_mismatch.rb`、`override_visibility.rb`、`override_return_widened.rb`、`nil_receiver.rb`、`wrong_arity.rb`、`override_param_narrowed.rb`（3つのオーバーライドルールが共有する祖先ウォークとRBSヘルパーである`override_support.rb`を伴う）、`return_type.rb`、`unreachable_branch.rb`、`argument_type.rb`、および複数のルールが共有する述語である`receiver_predicates.rb`）、`lib/rigor/analysis/rule_catalog.rb` |
| 実行統括 | `lib/rigor/analysis/runner.rb`、`lib/rigor/analysis/runner/`（ADR-116が実行依存リーフレコードを`dependency_rows.rb`へ、ファイルごとのスコープシードの純粋な部分を`scope_seed.rb`へ、エフェクトサイドカーのキャッシュ読み書きを`effect_cache_entries.rb`へ移動した）、`lib/rigor/analysis/worker_session.rb` |
| インクリメンタル実行と実行キャッシュ | `lib/rigor/analysis/incremental_session.rb`、`lib/rigor/analysis/run_cache_key.rb`（キー）、`lib/rigor/analysis/runner/dependency_rows.rb`（キーが運ばない検証行） |
| 依存グラフ（ADR-46） | `lib/rigor/analysis/dependency_recorder.rb`、`lib/rigor/analysis/incremental.rb`。エンジンは`lib/rigor/inference/`および`lib/rigor/scope.rb`からレコーダーに記録するため、歴史的理由からここに置かれているエンジンサービスである。 |
| 到達可能性（`rigor unused`） | `lib/rigor/analysis/reachability/` |
| テンプレートユニット（ERBなど） | `lib/rigor/analysis/template_units.rb`とその他の`template_unit_*.rb`ファイル |
| 診断値 | `lib/rigor/analysis/diagnostic.rb`、`lib/rigor/analysis/result.rb`、`lib/rigor/analysis/baseline.rb` |
| フローファクト | `lib/rigor/analysis/fact_store.rb`: `Scope`が運ぶファクト。これもエンジンサービスである。 |

2つの名前が2回出現します。`Analysis::FactStore`はフローファクトを保持し、`Plugin::FactStore`（`lib/rigor/plugin/fact_store.rb`）はプラグイン公開のファクトを保持します。`lib/rigor/source/constant_path.rb`はPrismの定数パスを文字列としてレンダリングし、`lib/rigor/reflection/constant_path.rb`はセグメントごとに解決します。

## これらを追加するには、これらすべてを編集する

以下の各種別は複数のファイルに手書きで列挙されています。1つ見落とすと、通常はエラーではなく静かなギャップが生じます。ADR-116基準C1は各種別を1箇所で宣言することであり、ある種別についてそれが着地するまで、これがそのリストです。

| 追加対象 | 編集箇所 |
| --- | --- |
| チェックルール | `lib/rigor/analysis/check_rules/rule_ids.rb`、`lib/rigor/analysis/rule_catalog.rb`、`lib/rigor/configuration/severity_profile.rb`、`docs/manual/04-diagnostics.md`、およびそのファクトがある場所のルール自身: `lib/rigor/analysis/check_rules/`配下のルール自身のモジュール（`lib/rigor/analysis/check_rules.rb`の`call_node_diagnostics`（コールサイトルール）または`main_pass_node_diagnostics`（`def`および`if`ルール）から入る。`call.undefined-method`は`undefined_method.rb`、`call.unresolved-toplevel`は`unresolved_toplevel.rb`、`call.wrong-arity`は`wrong_arity.rb`、`call.possible-nil-receiver`は`nil_receiver.rb`、`call.argument-type-mismatch`は`argument_type.rb`、`def.return-type-mismatch`は`return_type.rb`、`flow.unreachable-branch`は`unreachable_branch.rb`）、`lib/rigor/analysis/check_rules/`配下のノードコレクター（`build_node_collectors`で配線され、コレクター自身の`diagnostics`としてのメッセージビルダーを持ち、`COLLECTOR_DIAGNOSTIC_BUILDERS`を通じて呼ばれる）、`lib/rigor/analysis/runner/`配下のパス内の実行レベルルール（`effect.*`ルール）、`lib/rigor/environment/member_consistency.rb`内のRBS整合性ルール。ルールのポリシーがそこに仕様化されている場合は`docs/type-specification/diagnostic-policy.md`（ルールIDの約半分が該当）。 |
| CLIコマンド | `lib/rigor/cli.rb`（`HANDLERS`とその`run_*`メソッド）、`lib/rigor/cli/`配下のコマンドクラス、`lib/rigor/cli/catalogue.rb`、`docs/manual/02-cli-reference.md` |
| 設定キー | `lib/rigor/configuration/defaults.rb`（`DEFAULTS`）、`lib/rigor/configuration/coercion.rb`（その`coerce_*`バリデーター）、`lib/rigor/configuration.rb`（`initialize`内の呼び出し、リーダー、および`to_h`）、`schemas/rigor-config.schema.json`、`docs/manual/03-configuration.md`。`to_h`は手書きであり実行キャッシュキーの入力である: 診断を変えるキーがそこに欠落していると陳腐化したキャッシュ結果が返され、それを検査するゲートはない。RBS環境を変えるキーは`lib/rigor/cache/rbs_descriptor.rb`にも入れる。 |
| プラグインフック | `lib/rigor/plugin/base.rb`上のメソッドと`sig/rigor/`配下のそのRBS、エンジンがそれを呼び出す箇所（同種の既存フックをgrepする: `narrowing_facts_for`は`lib/rigor/inference/statement_evaluator.rb`から、`declared_members`は`lib/rigor/sig_gen/generator.rb`から呼ばれる）、エンジンがレジストリ経由で到達する場合は`lib/rigor/plugin/registry.rb`、プラグインがマニフェストで宣言する場合は`lib/rigor/plugin/manifest.rb`、型を貢献する場合は`lib/rigor/analysis/plugin_fact_fingerprint.rb`、`docs/internal-spec/plugin.md`、`docs/internal-spec/public-api.md` |
| 発見テーブル | そのコレクター、`lib/rigor/scope/discovery_index.rb`、`lib/rigor/inference/scope_indexer.rb`内のマージ・フォールド・シードバンドルコード、`lib/rigor/inference/project_seed_tables.rb`、`lib/rigor/scope.rb`上のリーダー、`lib/rigor/analysis/runner.rb`、`lib/rigor/analysis/runner/project_pre_passes.rb`、`sig/rigor/scope.rbs`、およびキャッシュスキーマのバンプ（ADR-116 WD2） |
| ディスパッチティア | `try_dispatch`を持つ`lib/rigor/inference/method_dispatcher/`配下のモジュール、その`require_relative`および`lib/rigor/inference/method_dispatcher.rb`のティア配列内の位置（`resolve_site`内でその答えの後に何も続かない場合は`first_tier_answer`がウォークするティア配列;スコープまたはレポーターへの記録が続く場合は`resolve_site`内の呼び出し）、`sig/rigor/inference.rbs`内のその`try_dispatch`行、`docs/internal-spec/inference-engine.md` §「Dispatch tier contract」。RBSバックの答えより前に勝たなければならない、またはミス時にのみ実行されるティアは、ディスパッチティアではなく呼び出し型付けラング（次の行）である。 |
| 呼び出し型付けラング | `CallLadder::RUNGS`（`lib/rigor/inference/call_ladder.rb`）内のその行（順序内の位置にあり、それを尋ねるエントリーを名指しする）、`lib/rigor/inference/expression_typer.rb`またはラングモジュール（`CallLadder::ENTRIES`が名指しする）内の各エントリーのメソッドにおけるその位置での呼び出し、およびその本体: `call_ladder/`配下の`try_call(site, typer)`をエントリーとするモジュール（`refined.rb`、`literal_send.rb`、`top_level_def.rb`、`overriding_def.rb`、`user_method.rb`、`project_singleton.rb`）、またはtyperのprivateメソッド（行がその理由`in_typer_because`を述べる）。`spec/rigor/inference/call_ladder_spec.rb`は、行なしで尋ねられたラング、行の順序外のラング、またはその行が名指ししないエントリーによって尋ねられたラングで失敗し、そのメッセージはそれを確定させる編集を名指しする。エントリーが尋ねるべきだがまだ尋ねていないラングは、そのissueを名指しする`CallLadder::EXCEPTIONS`の行である。typerから外へ移動する本体（[ADR-116](../../adr/116-hot-file-restructuring/) §「2026-11-19改訂 — WD12のインターフェース」）はその行の`home`と`asked_as`（specが呼び出しの綴りを取得する場所）を変更し、以下を伴う: typer内のモジュールの`require_relative`; `sig/rigor/inference.rbs`内のその`self?.`行（`typer`は`ExpressionTyper`と宣言）; `spec/rigor/inference/call_ladder/`配下のそのスペック;それがコールバックする各typerメソッド（最大4つ、さもなければラングは留まる）: すでに`CallLadder::PUBLIC_CALLBACKS`で名指しされているpublicのもの1つ、typerの唯一の`public`文でpublic `@api private`にされ`CallLadder::REENTRY`で名指しされたその他のもの;およびそれが公開するその他のものに対する`CallLadder::SECOND_ENTRIES`行（改訂で名指しされている）。`spec/rigor/inference/call_ladder/port_spec.rb`は`CallLadder::PORT`外のtyper上の呼び出し、モジュールが別の方法で型付けするコード（自身のtyper、`typer.scope.type_of`、`const_get`）、およびどのテーブルも名指ししないエントリーで失敗し、`reentry_spec.rb`は他のどこかから呼ばれた再突入ポイントで失敗する。 |
| スレッドローカルまたはメモ | `lib/rigor/typing_state.rb`内の1つの宣言。`lib/rigor/`配下の他のどのファイルも`Thread.current[]`を呼ばない。2つのファイル（`lib/rigor/analysis/run_disclosure_credit.rb`、`lib/rigor/plugin/io_boundary.rb`）が`thread_variable_get`/`set`で帰属状態を保持しているが、エンジン状態のためにそれを真似てはならない。 |

## どのスペックスタイルを書くか

exampleあたりのコストは2桁異なるため、振る舞いを観測できる最も安価なスタイルを選んでください。2026-11-17計測、各1回実行: `spec/rigor/type/combinator_spec.rb`は161 exampleで0.03秒、`spec/rigor/inference/mutation_widening_spec.rb`は87 exampleで0.11秒、`spec/rigor/analysis/check_rules/special_global_write_spec.rb`は45 exampleで17.5秒。

| スタイル | exampleあたりのコスト | 用途 |
| --- | --- | --- |
| プレーンデータ: `Type::Combinator`で型を構築するか、`spec/support/call_context_helpers.rb`の`cc(...)`で`CallContext`を構築 | 1 ms未満 | 型代数、代入可能性、1つのディスパッチティア、ナローイングプリミティブ、`lib/rigor/source/`配下のあらゆるもの |
| スニペットをパースして`Scope.empty`に対して型付け | 1〜3 ms | 1つのエンジン機能: ナローイングルール、拡大、センサス |
| `spec/support/runner_helpers.rb`の`analyze(...)`によるフル実行（`type: :runner`メタデータでスペックに付与） | 200〜400 ms | ランナーを必要とする振る舞い: ファイル横断発見、ルール出力と抑制、プール、キャッシュ、インクリメンタル実行 |

その`lib/`ファイルにちなんで名付けられたスペックファイルが、そのファイルが変更されたときに`make verify-changed`が名前で選択するものです。issueにちなんで名付けられたスペックは、それ自身が編集されたか変更されたフィクスチャを名指ししているときにのみ選択されるため、リグレッションのexampleは修正を所有するモジュールのスペックに置いてください。

`not_to raise_error`や`status.success?`だけでなく、観測可能な振る舞い（診断、推論された型、出力されたRBSなど）をアサートしてください: スペックのコメントに診断が残存する、または`sig-gen`がシグネチャを出力すると書かれている場合は、それらの出力を直接アサートしてください。サブプロセスで1つのファイルを`require`するだけの独立した`*_cold_load_spec.rb`を追加してはなりません;モジュールの振る舞いは自身の`*_spec.rb`でテストしてください（あるいはrequire境界自体が契約（contract）である場合は体系的なロードパス衛生スペックを拡張してください）。
