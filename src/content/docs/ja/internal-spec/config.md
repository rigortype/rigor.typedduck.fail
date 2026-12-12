---
title: "設定 — `.rigor.yml`のセマンティクス"
description: "rigortype/rigor docs/internal-spec/config.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/config.md"
sourcePath: "docs/internal-spec/config.md"
sourceSha: "aebde6075b130f84dc7bb7b440937bf45e6d93f232c8f29b6a496d0b0699e861"
sourceCommit: "6b7e150f81a6c5522247d3e508691f04cc042122"
sourceDate: "2026-10-31T17:53:36+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。このドキュメントは`.rigor.yml`がどのように検証されるかを規定します。すなわち3つの独立したティア、どのアーティファクトが何について権威を持つか、そしてこの実装が予約するが決して読み取らない名前空間（namespace）のルールです。根拠は[ADR-99](../../adr/99-config-schema-authority/)にあります。両者が矛盾する場合はこのドキュメントが拘束します。

ユーザー向けのキーリファレンスは[マニュアル第3章 — 設定](../../manual/03-configuration/)です。凍結サーフェス（surface）のコミットメントは[`docs/compatibility.md`](../../compatibility/)（[ADR-50](../../adr/50-release-engineering-and-stability-strategy/) WD1のサーフェス文書）にあります。

## 信頼できる情報源

`.rigor.yml`のサーフェスには**2つ**の対等な信頼できる情報源があり、一方への変更はもう一方なしには不完全です。

| アーティファクト | 所有するもの |
| --- | --- |
| [`lib/rigor/configuration/defaults.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/defaults.rb)、[`lib/rigor/configuration/coercion.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/coercion.rb) | `DEFAULTS` — どのキーが存在するか、それらのデフォルト — および各値にランタイムの意味を与える強制変換器（coercer）（`coerce_effects`、`coerce_effects_snapshot`、および`coerce_effects_policy`は`lib/rigor/configuration.rb`に残る）。 |
| [`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json) | すべてのキーの宣言された形状。この実装が決して読み取らないキー（§ 予約名前空間）も含みます。 |

スキーマは**ローダーのドキュメントではありません** ── それ自体が権威を持ち、`rigor-rs`ポートの設定スキーマでもあります。`rigor-rs`はこのリポジトリをサブモジュールとして取り込み、独自のものを保守するのではなくファイルをそのままベンダリングします。したがってキーの形状は、いかなる実装がそれを読み取るよりも前にここで確定します（§ 予約パイプライン）。

スキーマは`# yaml-language-server: $schema=`コメントを通じてエディタに届きます。`.rigor.dist.yml`は相対パスを運び、`rigor init`は絶対URLを書き込みます。そのURLとスキーマの`$id`は同じ場所をMUST指し示し、MUST解決します ── 読み込みに失敗するスキーマは、何も文句を言わないスキーマと区別がつかないため、ここでの静かな腐敗はいかなる兆候もなく検証を無効化してしまいます。

## 3つの検証ティア

`.rigor.yml`は3つの独立したティアで検証されます。**あるキーがどのティアに応答するかはその設計の一部であり、実装の詳細ではありません** ── キーは1つのティアに、あるいは3つすべてに位置しえます。

| ティア | チェッカー | タイミング | 失敗時 |
| --- | --- | --- | --- |
| **1. スキーマ** | エディタ / CI | 編集時 | エディタの波線。**ランタイムへの影響は一切ありません**。 |
| **2. `Configuration`のロード** | この実装 | ロード時 | `Rigor::ConfigurationError`（`ArgumentError`の一種） ── 実行が停止します。 |
| **3. 設定監査** | この実装 | チェック時 | STDERR警告、および`--format=json`ペイロード内の`config_warnings`下のタグ付きエントリー。**終了コードは変わりません**。言語サーバーは変更された警告セットごとに1回ずつそれぞれを`window/showMessage`警告として表示し、`config`引数を取るMCPツールは結果内の`config_warnings`としてそれらを運びます（[`mcp.md`](../mcp/) § Additional content blocks）。 |

ティア2は、ローダーが処理を進められない値のためのものです（不正な形式の`dependencies.source_inference[]`エントリー、範囲外の`budget_per_gem`、enumの外にある`effects.snapshot.gate`、登録されたエントリーポイントのプリセットを名指さない`effects.snapshot.reach`エントリー、整形式のエフェクトラベルでない`effects.tolerated` / `effects.labels` / `effects.attribution` / `effects.envelopes[].effect`のメンバー、メソッドキーでない`effects.attribution`のキー、`match:` / `namespace:`の両方または両方ともでないものを名指す`effects.envelopes[]`エントリー、あるいは`effect:`の境界をまったく運ばないもの）。ティア2は*意味*ではなく*形*に答えます: エフェクトレジストリが聞いたことのないラベルは、どこに現れても問題なくロードされます。未知のラベルはフェイルオープンし、`effect.unknown-label`の仕事だからです。

そもそもパース可能なYAMLでないファイルも、一歩手前で同じ形で失敗します。その際、位置はPsych自身のプレフィックス形式ではなく`path:line:column`として再レンダリングされます。Rigorが設定としてまったく読み取れないファイルも同様です（[#3432](https://github.com/rigortype/rigor/issues/3432)）: YAMLエイリアス、または`YAML.safe_load`が拒否するタグや値（`!ruby/object:…`、`:symbol`）は、Psychがどちらについても位置を与えないためファイル名のみを名指します;ファイルを指さない、ディレクトリである、または読み取り不能なファイルである`includes:`エントリーは、そのインクルードとそれを参照するファイルのディレクトリを名指します;そして自動検出された`.rigor.yml`または`.rigor.dist.yml`がディレクトリである場合は、次の候補へスキップするのではなく、明示的な`--config=<dir>`と同様にエラーとなります。設定ファイルの任意の文字列（任意の深さのキーまたは値）に含まれるNULバイトも同様に拒否されます: NULは設定において正当な用途を持たず、キーごとのリストではファイルシステムやgem名の呼び出しが読み取る次のキーを見逃してしまうため、メッセージはドット区切りのキーパス（`plugins[0]`、`effects.snapshot.path`）とファイル名を名指します（[#3471](https://github.com/rigortype/rigor/issues/3471)）。どちらの経路もlibyamlが読み取るのと同様にファイルを読み取るため、バイト順マーク（UTF-8またはUTF-16）はCLIと`rigor mcp`の双方で同じようにロードされます（[#3473](https://github.com/rigortype/rigor/issues/3473)）。CLIはファイルをブロッキングで開くため、名前付きFIFOはそのライターを待ちます;通常ファイルではない設定ファイル（`--config=<(…)`、`--config=/dev/null`）も求められたとおりに読み取ります。`rigor mcp`の下では、ツール呼び出しが読み取るすべての設定ファイルが通常ファイルでMUSTなければなりません（[`mcp.md`](../mcp/) § 設定）。設定が名指す`baseline:`および`signature_paths:`ファイルも同様でMUSTなければなりません（[#3472](https://github.com/rigortype/rigor/issues/3472)）。

**ティア2の失敗は、バックトレースではなく`rigor:`行としてユーザーに届かなければなりません（MUST）**。`Rigor::CLI#run`はすべてのコマンドについて`Rigor::ConfigurationError`をrescueし、`rigor: <message>`を出力して`64`で終了します ── 不正なフラグと同じ形です。`.rigor.yml`の誤りは同じ種類の出来事だからです。これがクラスを`ArgumentError`より狭くした理由です: このクラスは*ユーザーがファイルを誤った*ことと*Rigor自身が誤った*ことを切り分け、提示に値するのは前者だけです。`ArgumentError`のサブクラスであり続けるため、長年のティア2契約と、その名前でrescueするCLI外のすべての呼び出し元は影響を受けません。メッセージが診断のすべてです ── 問題のキーを名指さなければならず（MUST）、答えが知りうる場合はそれを運ばなければなりません（MUST）（`effects.snapshot.reach`の未登録プリセットエラーは、このプロジェクトのプラグインが実際に登録したプリセットを列挙します）。

`core_root:`（[#2517](https://github.com/rigortype/rigor/issues/2517)）は両半面ともティア2であり、ロード時にはその形状のみがチェックされます（空でないString）。ディレクトリ自体は環境が構築される箇所でチェックされます。すなわち、存在し、読み取り可能なディレクトリであり、少なくとも1つの`.rbs`を保持し、かつプロジェクトのシグネチャルートのいずれかの内部に位置したりそれらを含んだりしないこと（そうするとファイルが2回ロードされてしまうため）です（`Environment::CoreRoot.validate!`および`.reject_overlap!`）。そこから構築された環境もそこでチェックされます（`RbsLoader#verify_core_root!`）。これがロード時に行われないのは、言語サーバーのリロードなど設定を読み取るだけのコマンドが、まだ生成されていないコアで失敗してはならないためです。選択されたコアのクラスのうち環境は構築するが定義は構築しないものは例外を発生させません（定義は解析の途中で遅延構築されます）。その`rbs.coverage.definition-build-failed`行は、失敗が名指しするすべてのシグネチャファイルが選択されたコア配下にある場合、`:warning`の代わりに`:error`として作成されます。`sig/`の衝突などプロジェクトファイルも名指しする失敗は警告を維持するため、コアを選択してもすでに許容されている衝突が失敗するビルドに変わることはありません。重複テストは解決済みパスを比較します。プロジェクトシグネチャの走査はシンボリックリンクされたディレクトリを辿らないため、別の場所に保管されたコアへの`sig/`リンクは1回だけロードされ受け入れられます。どちらも`ConfigurationError`である`Rigor::Environment::CoreRootError`を発生させるため、実行は`rigor:`行と終了コード`64`で停止します。`signature_paths:`エントリーとは異なり、使用不可能な選択されたコアは決してティア3にはなりません。実行には誤りでないフォールバックが存在しないためです。デフォルトのコアは選択が除外するAPIを受け入れてしまい、失敗したビルドがそうでなければ縮退する空の環境はあらゆる呼び出しを受け入れてしまいます。

ティア2のチェックのうち1つだけはロード時に実行されません: `effects.snapshot.reach`の**プリセット名**は、スナップショットがそれを展開する場所で検証されます。プリセットはプラグインによって登録され、そのプラグインは検証中の設定*から*ロードされるからです。ロード時にはエントリーの形をチェックし、レジストリは解析が始まって初めて完全になります。その2つの半分が`Configuration::Coercion.coerce_effects_reach`と`Rigor::Effects::EntryPoints.resolve!`であり、CLIは両方を同じ形でレンダリングします。ティア3は、整形式でありながら**見た目どおりのことを行わない**値のためのものです —— 唯一の兆候が紛らわしく下流に現れるという類の誤りです。通常は欠落したシグネチャパス、未知のライブラリ名、効果のない抑制、認識されないトップレベルキーのように、何にも解決しません。ティア3は警告するのみで決してエラーにはなりません。部分的あるいは先取り的な設定は妥当なセットアップであり、未設定のデフォルトに対しては決して発火しないからです。

ティア3は解析が読み取るもののみを監査します。`test_paths:`はその対象外です: `rigor check`はテストルートを決して読み取らず、それらを正当に欠いているチェックアウト（sparse checkout、`spec/`のないコンテナイメージ）がさもなければ毎回の実行で警告を受け、正しい設定に対して`rigor doctor`を失敗させてしまうためです。それらの唯一のリーダーである`rigor sig-gen --params=observed`は、存在しない宣言されたルートを自身のSTDERRで名指しします。

1つのtier-3の所見は、「何にも解決しない」を見かけの*一部*に解決する値へと一歩拡大します: `plugins:`がそのプラグインを名指ししていない状態で、`signature_paths:`エントリーが**バンドル済みプラグイン自身の`sig/`**を名指ししている場合です。RBSはロードされマニフェストはロードされないため、そのマニフェストが保持するADR-26の`open_receivers:`メンバーシップは決して適用されず、プラグインの意図的に部分的な宣言が完全なものとして読み取られてしまいます。その症状はtier 3の典型的なもの —— 正常に動作するコードに対する高信頼の`call.undefined-method`のクラスタ —— であり、同じやり方で報告されるのはそのためです。これは報告されるだけであり、**修復はされません**: このルートを認識するようにチェックルールに教え込むことは、オープンレシーバー保護に4番目のパスを追加することになり、それこそが[#660](https://github.com/rigortype/rigor/issues/660)が解決のためにオープンになっている問いだからです。この所見はプラグインとそれを修正する1つの編集を名指しします;それが説明する診断は、修正されるまで発火し続けます。

ティア1と3は認識されない**トップレベル**キーで重なり合い、両方が必要です。すなわちティア1は入力された時点で誤りを捕捉しますが、エディタがスキーマを読み込むユーザーに限られます。一方ティア3は常に実行されます。`Configuration::KNOWN_KEYS`は、適合するファイルが運びうる完全な集合です（`DEFAULTS`のキー + `includes:` + 予約名前空間）。それ以外はすべて`Configuration#unknown_keys`に記録されます ── ローダーは自身が所有する各キーを取得し、残りを決して列挙しないため、その記録がなければキーは監査がConfigurationを見る前に失われてしまいます。

**ティア3はトップレベルキーのみを対象とします**。ネストしたチェックには各グループの既知キー集合が必要ですが、`DEFAULTS`はそれを供給できません。すなわち`DEFAULTS["dependencies"]`は`budget_overrun_strategy`を省いており、これは実在し、文書化され、スキーマで宣言されています ── `DEFAULTS`をキーとするネストしたチェックは動作している設定にフラグを立ててしまうでしょう。加えて`severity_overrides:`はルールIDのオープンなマップです。ネストした未知のキーはティア1の仕事です。すなわちスキーマ内のすべてのネストしたオブジェクトは`additionalProperties: false`であり、下記のゲートがそれを完全に保ちます。

## パス値のキー

パス値の設定は`.rigor.yml`（または`BUNDLE_PATH`についてはBundler自身の設定）内のファイルまたはディレクトリを指名します。これは`Rigor::ConfigPath.absolute`によって解決され、相対値はそれを指名したファイルのディレクトリ（ロード後に解決されるキーについてはプロジェクトルート）に固定され、`File.absolute_path`のセマンティクスで正規化されます: `.`と`..`のみが解決され、それ以外は解決されません。

ホームディレクトリの表記は、厳密に2つの形式について`File.expand_path`に従います:

- `~/x`は`<home>/x`へ展開され、単体の`~`は`<home>`へ展開されます。ここで`<home>`は`Dir.home`です。これはBundlerが`BUNDLE_PATH: "~/gems"`で行う動作であり、`.rigor.yml`の作成者が`~/projects/app`と記述した場合の意図でもあります。
- `~name`はリテラルのディレクトリ名です。`~name/x`は`<config dir>/~name/x`へ解決されます。ローダーはここでは`File.expand_path`を使用しません。`~name`を`name`という名前のユーザーのホームとして読み取り、そのユーザーが存在しない場合に`ArgumentError`を発生させてしまい、`~drafts`という名前のプロジェクトディレクトリで`rigor check`がクラッシュしたためです（#1510）。解決処理が`~`で例外を発生させることは決してありません。

このルールは`paths:`、`signature_paths:`、`core_root:`、`test_paths:`、`pre_eval:`、ネストされた`plugins_io.allowed_paths:`、各`includes:`エントリー、`bundler.bundle_path:`、`bundler.lockfile:`、`rbs_collection.lockfile:`、および`.bundle/config`（プロジェクトまたはユーザーグローバル）から読み取られた`BUNDLE_PATH`値をカバーします。`cache.path:`、`baseline:`、`effects.snapshot.path:`はカバーせず、これらはリテラルのまま作業ディレクトリに対する相対パスとして維持されます。

Bundler自身は`BUNDLE_PATH`において`~user/`を展開しますが、Rigorは`~name`をリテラルとして維持するため、`BUNDLE_PATH: "~deploy/gems"`は追跡されません。

実行およびインクリメンタル書き込みガードは、リゾルバごとの同じヘルパー（`LockfileResolver.configured_lockfile_path`、`RbsCollectionDiscovery.configured_lockfile_path`）を通じてロックファイル設定を展開するため、ガードは実行が読み取るロックファイルを監視します。`ConfigAudit`は`ConfigPath.absolute`を直接呼び出し、同一の結果を得ます。

実行時にRigorが*解析*を求められるパス（CLIのパス引数、テンプレートユニットのパス、またはランナーのファイルセット）はカバーしません。シェルはRigorが引数を確認する時点ですでに引数内の`~`を展開しているため、残っている`~`はディレクトリ名であり、それらの箇所では`File.absolute_path`を直接使用します。テンプレートユニットのパス演算（`Analysis::TemplateUnitPaths.relative`）はそのルールに従います。

## 予約名前空間

**予約名前空間**とは、この実装がスキーマで宣言し、決して読み取らないトップレベルキーです。これは、単一の`.rigor.yml`が両方に供給し続けられる一方で、姉妹実装（sibling implementation）がこの実装には存在しない概念のキーを運べるように存在します。

予約名前空間は**ティア1にのみ**応答します。

- スキーマで宣言され、その形状は制約されます ── その内部の未宣言のキーはエラーです。予約は、他方の実装がたまたま出荷するものの鏡ではなく、権威的だからです（ADR-99 WD2）。
- この実装はそれを**決して読み取らず、検証せず、強制変換しません**。またその値がどれほど不正であっても**決してエラーにしません**。それは`Configuration`に到達せず、設定監査もそれについて何の指摘も生成しません。スキーマ自体が拒否するであろう値でも、依然としてロードされクリーンにチェックを通ります。

予約名前空間は`Rigor::Configuration`に列挙されています。`rigor_rs:`（`rigor-rs`ポート）が今日唯一のものです。

## 予約パイプライン

姉妹実装に属するキーは固定された順序に従います。

> 姉妹側で提案する → **このリポジトリのスキーマで予約する** → 姉妹側で実装する → ここでリリースする → 姉妹側をリリースする

実装*より前に*予約することが、新しく更新された姉妹実装が要求し始めたばかりのキーを、ユーザーのエディタがフラグ付けするのを防ぎます。したがって姉妹側のキーは、このリポジトリのリリースサイクルより速く出荷することはできません。そのコストはこの順序付けの代償であり、意図的に受け入れられています（ADR-99）。

## ゲート

両方の信頼できる情報源が固定されており、2つの軸は一方が他方に到達できないため別々です。

- **`DEFAULTS` → スキーマ、ネスト**。`Configuration::DEFAULTS`内のすべてのキーは、あらゆる深さで、一致する形状のスキーマエントリーを持ちます（`spec/rigor/config_schema_spec.rb`）。列挙値のキーはランタイムの`VALID_*`定数に対して固定されます。
- **予約名前空間 → スキーマ**。別の軸です。すなわち予約名前空間は**定義上`DEFAULTS`キーではない**ため、上記の軸は決してそれに到達できません。すべての予約名前空間はスキーマエントリーを持ち、スキーマで宣言されたすべての予約は予約リストに含まれます。
- **`$id` ↔ initが書き込むURL**。1つの定数から読み取られるため、両者が矛盾することはありません。

マニュアルに現れるすべての設定はスキーマに対して検証されます。
