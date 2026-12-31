---
title: "エフェクトサマリー — 収集と伝播"
description: "rigortype/rigor docs/internal-spec/effect-summaries.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/effect-summaries.md"
sourcePath: "docs/internal-spec/effect-summaries.md"
sourceSha: "158b430d9a6356e886d695ee6436369b853b01c33ab9937260d588b0eef06ed1"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-30T23:16:45Z"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト**。Rigorがエフェクトサマリーをどう*生成する*かを規定します: 収集、ファイルごとのマージ、プロジェクト全体の伝播、エンベロープ、スナップショット、キャッシング、および障害分離。ラベル言語、包摂、レジストリ、レーン、汚染原因のenumは[`effect-labels.md`](../../type-specification/effect-labels/)で規範的です（[ADR-103](../../adr/103-effect-labels/)）。

「エフェクトラベル」「エフェクトサマリー」「エフェクトエンベロープ」は罠のある複合語です（[`CONTEXT.md`](https://github.com/rigortype/rigor/blob/master/CONTEXT.md)）。素の「エフェクト」は`Rigor::FlowContribution`のフローエフェクトのバンドルを名指します。

## 弁別的な性質

収集は**観測的**です: タイパーがいずれにせよ行う決定を記録し、オンデマンドのメソッド走査を引き起こしたり、ディスパッチャーが辞退した呼び出しを解決したり、`Scope`を変更したり、後の`type_of`が読み返せるものを書いたりしてはなりません（MUST NOT）。ゲートは、収集オフとオンで**バイト同一の診断ストリーム**であることです。

## 有効化

収集は、ロードされた設定に`effects: false`と書かれていない限り走ります——**真偽値ではなく存在**であり、v0.5.0以降はキーが不在の場合`effects: {}`として読まれます（[ADR-103](../../adr/103-effect-labels/) WD15、WD18；`Configuration#effects_written?`がデフォルトと明示を区別します）。`effects: {}`も素の`effects:`もどちらも有効にします。`rigor lsp`は`Configuration#for_editor`を使用します（`lsp: true`でない限りオフ）。`rigor effects`は`effects: false`の下でも有効にします（`Configuration#with_effects_enabled`）。

それ以外の何も収集を有効化しません: RBS内の`%a{rigor:v1:effect …}`や`%a{pure}`アノテーションは、`effects: false`の下で収集を有効にしてはなりません（MUST NOT）。`Runner`、`WorkerSession`、`PoolCoordinator`はすべて設定から有効化を導出します。

### オフのときのコスト

`Analysis::DependencyRecorder`に従います: モジュールレベルの有効化カウント（`Effects::Collector.active?`は素の整数読み取り）とスレッドごとのアキュムレータを持ちます。

| サイト | 記録するもの | ガード |
| --- | --- | --- |
| `ExpressionTyper#call_type_for`（レシーバー型の後） | レシーバーのクラス射影、`Dynamic`フラグ、`DynamicOrigin`原因 | `Collector.active?` |
| `ExpressionTyper#unresolved_call_result` | すべてのディスパッチティアが辞退したこと | `Collector.active?` |
| `Runner#analyze_file_body` / `WorkerSession#analyze_body` | ファイルのASTルート（パース成功後） | レコーダー内側（ファイルごと） |

呼び出しサイトの最初の記録が保持されますが、`ScopeIndexer.index`の事前パスによる記録は暫定的なものである点が例外です: これは、後から型付けされたものが何も記録しなかったサイトに対してのみ有効です。事前パスは、ローカル変数が束縛されていない状態でインスタンス変数、クラス変数、グローバル変数、定数に書き込まれる値を型付けするため、主評価ではレシーバーが判明する箇所でも事前パスでは未知となる場合があります（#4431）。その記録を落としてしまうと、畳み込まれる分岐内のグローバル変数の値など、主評価が決して入らないサイトが失われます。記録がまったくないサイトも、本体がそれを含んでいるため引き続きスキャンされます: 構文で確定するカタログ行は引き続き色を付け、記録から何も言えないものは`unevaluated-call`を汚染します（#4441）。

## 同一性

| 単位 | キー |
| --- | --- |
| インスタンスメソッド | `Class#method` |
| シングルトンメソッド（`def self.x`、`class << self`内の`def`など） | `Class.method` |
| クラス本体の外の`def` | `<toplevel>#method`（`ScopeIndexer::TOP_LEVEL_DEF_KEY`） |
| `define_method(:literal) { … }` | `Class#literal`（`self`がシングルトンのときは`Class.literal`）。ブロックが本体 |
| `attr_reader` / `attr_accessor`のリーダー | `Class#name`（シングルトンでは`Class.name`）、合成された`∅` |
| `attr_writer` / `attr_accessor`のライター | `Class#name=`（シングルトンでは`Class.name=`）、合成された`writes-this`（シングルトンでは`writes-this` + `writes-global`） |
| テンプレート単位（#392） | `view:<logical_name>` — コンパイルされたファイル全体を1つの単位として |

再オープンは**和**を取ります: 複数のファイルにわたる1つのキーのすべての`def`が1つのサマリーに結合されます。

### 定義がどちらの側に配置されるか

`Effects::DefinitionContext`は**デフォルトのdefinee**と**`self`**を別々に追跡します（[`macro-substrate.md`](../macro-substrate/)の`ScopeIndexer`ルールに一致し、ネストされた`def`とリテラルの`define_method`に拡張）。

- **レシーバーなしの`def`**はデフォルトのdefinee（囲むクラス、または`class << self`内のそのシングルトン）に配置されます。メソッド本体と通常のブロックはそれを動かしません（`def self.outer`内の`def inner`は`Class#inner`を定義）。
- **`define_method`と`attr_*`**は`self`への呼び出しです: `def self.setup`（`self`＝クラス）内では`Class#x`を定義し、`class << self`（`self`＝シングルトン）内では`Class.x`を定義します。`define_method`ブロックはクロージャとして取り込んだデフォルトのdefineeを保持します。`attr_*`はクラス本体内でのみ合成されます。
- **ネストされた単位**は囲む単位のシングルトンビットではなく、自身の定義コンテキストから側を読み取ります。
- **`self` / defineeを動かす構文:**クラス上の`class << self`、およびレシーバーが`self`または`singleton_class`の`class_eval` / `instance_eval`（および`class_exec`、`module_eval`、`module_exec`、`instance_exec`）。`class_eval`は`self`とdefineeの両方を設定し、`instance_eval`は`self`をレシーバーに、defineeをレシーバーのシングルトンに設定します（`def` -> `Class.x`、`define_method` -> `Class#x`。`singleton_class.instance_eval`内では`define_method`/`attr_*` -> `Class.x`）。

**未配置の定義（単位ではない）:**

- `Class.new`、`Module.new`、`Struct.new`、`Data.define`のブロック。
- 他のレシーバー上のeval（`Other.class_eval`、`base.class_eval`、`obj.instance_eval`）、およびクラス上の`expr` ≠ `self`に対する`class << expr`（`class W`内の過剰にドロップされた`W.class_eval` / `class << W`、インスタンスメソッド内の`self.class.class_eval`を含む）。
- レシーバーが`self`でも定数でもない`def obj.x`（`def Const.x`は囲むクラスにキー付け）。
- インスタンスメソッド内またはトップレベル（`main`）の`def self.x`、`class << self`、`instance_eval`。
- シングルトン自身のシングルトン上の`def`（`class << self`内の`def self.x`、`singleton_class.instance_eval`内の`def`）。
- `self`がクラスでない場所の`define_method` / `attr_*`（トップレベル`Object`を含む）。

未配置の定義の内部にネストされたものはすべて未配置になります（字句スコープの下で新たに開く`class` / `module`本体を除く）。単位のドロップがラベルを追加することは決してなく、呼び出し元がエッジを失います。

**`view:`キー:**意図的に`MethodKey`シェイプ（shape）を持ちません（オーナーとなるクラスもセレクタもないため）。`MethodKey.envelope_owner`は`view:`キー自身を返すため（`MethodKey.split`がフォーマットのドットで分割するのを回避）、`effects.envelopes:`の`match:`エントリーは`Runner#effect_sources`経由でビューを選択し（`EffectEnvelopePass`は所見をテンプレートに配置）、`namespace:`は決して選択しません。

## 単位のスキャンが記録するもの

2つの規則がメソッド本体の走査を形作ります:

- **封じ込め:**ブロックリテラルは常に囲む単位のサマリーに結合されます。走査はネストされた`def`またはリテラル名の`define_method`でのみ止まります。
- **観測:**レシーバーの知識は、タイパーが各呼び出しノードで記録したもののみに由来します。

起点バンドル、祖先関係、汚染に加えて、スキャンは**未宣言（unclaimed）**ビットを記録します（#391）: カタログ、プラグイン行、またはインポートされたエンベロープが呼び出しサイトを境界付けるとき、そのサイトは*宣言済み（claimed）*となります。未宣言ステータスは`FileCollection::Edge#unclaimed`上を伝播します（エッジをキー付けするレシーバークラスがない場合にのみ単位に直接記録）。これは汚染ではなく、`causes`に入らず、`exhaustive`も動かさず、`rigor sig-gen`によってのみ読み取られます。

### 起点

バンドルは**起点**（origin）でキー付けされます: `(what, source)`。ここでsourceは`:catalogue`または`:construct`（証明レーン）、あるいは`:attribution`または`:envelope`（宣言レーン）です。起点は**行を持たない**ため、サマリーは行の移動の下で安定します。

| 構文 | 起点 | ラベル |
| --- | --- | --- |
| `` `cmd` ``、`%x(cmd)` | `xstring` | `io.process` |
| `$g`読み取り（`$~`、`$_`、`$!`、`$@`を除く） | `gvar-read` | `reads-global` |
| `$g = …`、演算子書き込み、多重代入 / `for` / `rescue =>`ターゲット（`define_method`外の`$~`、`$_`を除く） | `gvar-write` | `writes-global` |
| `@@cv`読み取り / 書き込み | `cvar-read` / `cvar-write` | `reads-global` / `writes-global` |
| インスタンス本体内の`@iv`書き込み | `ivar-write` | `writes-this` |
| メソッド内の`@iv`へのすべての書き込みが`Effects::MemoShape`に一致するときの`@iv`書き込み（`@iv \|\|= …`、`@iv = … unless @iv` / `unless defined?(@iv)`、同じ文リスト内の`return @iv if @iv`の後の`@iv = …`、文の位置、非リテラル`true`/`false`/`nil`、`instance_variable_set(:@iv, …)`も書き込みとして数える、ADR-103 WD20） | `ivar-write` | `writes-this.memo` |
| クラス側本体内の`@iv`書き込み | `ivar-write` | `writes-global` |
| `alias` / `undef` | `alias` / `undef` | `writes-global` |
| `define_method` | `define-method` | `writes-global` |
| 変更呼び出し（レシーバーの所有権による） | `receiver-mutation` | `writes-this` / `writes-args` / `writes-global`、またはなし（フレーム所有） |
| `attr_writer`の合成された本体 | `attr-writer` | `writes-this`（シングルトンでは`writes-global`） |

カタログ化された起点は呼び出し先でキー付けされます（`catalogue:Kernel#puts`、`catalogue:Time.now`）。

### 特殊変数

[`global-variables.md`](../../type-specification/global-variables/#special-variable-slots)および[`control-flow-analysis.md`](../../type-specification/control-flow-analysis/)に従います（#1363）:

- **`$~`と`$_`:**フレームローカル（`Thread.new`、`Fiber.new`、`Ractor.new`のルートブロックを除くブロックと共有、`def`は独自のスロットを取得）。読み取りと書き込みはラベルを獲得しませんが、`define_method`単位内の書き込み（`UnitScan` `shared_slot:`）は囲む本体のスロットを共有するため`gvar-write` / `writes-global`のままとなります（読み取りはラベルなしのまま）。後方／番号付き参照（`$&`、`` $` ``、`$'`、`$+`、`$1`…）はラベルなし・代入不可です。
- **`$!`と`$@`:** `$!`は動的に囲むrescue例外を読み取ります（暗黙の引数、ラベルなし。書き込みは`NameError`）。`$@`はそのバックトレースを読み取ります（ラベルなし）。`$@ = bt`はrescueするフレームが観測する例外オブジェクトを変更します（`writes-global`）。
- **`$?`:**スレッドローカルな子プロセスステータス。読み取りは`reads-global`のままとなります。

### 所有権

変更呼び出しは、セレクタがそれを確定するときにのみ主張されます: 任意のレシーバー上の`[]=`と属性ライター、およびタイパーがレシーバーのクラスを名指したときの`MutationWidening::ARRAY_MUTATORS` / `Effects::MutationClassifier::HASH_MUTATORS` / `StringMutation::MUTATORS` / `SetMutation::MUTATORS`（名前のないクラス上の`<<`は主張されません）。`Effects::MutationClassifier::HASH_MUTATORS`は`MutationWidening::HASH_MUTATORS`、`HashLookupMutation::MUTATORS`（`compare_by_identity`、`default=`、`default_proc=`）、および`rehash`をユニオン（union）し、フリーズされたレシーバー上で`FrozenError`を発生させる公開`Hash`メソッドに一致します。

| レシーバー | ラベル |
| --- | --- |
| `self`、`@ivar`、または暗黙のレシーバー | `writes-this`（シングルトンコンテキストでは`writes-global`） |
| `@@cvar` | `writes-global` |
| まだ露出していない`*rest` / `**opts`コンテナ以外のパラメータ | `writes-args` |
| フレーム所有のローカル（すべての代入が確保であり本体から決して逃げない）、またはまだ露出していない`*rest` / `**opts`コンテナ | **ラベルなし** |
| 確保式そのもの（`{}.compare_by_identity`、`[].push(x)`、`raw.dup.force_encoding(e)`） | **ラベルなし** |
| それ以外 | **なし** + `unknown-ownership`の汚染 |

- **フレーム所有のローカル:**確保の証人は`[]`、`{}`、`""`、`+""`、`.dup`、`.clone`（[ADR-76](../../adr/76-effect-modeling-freeze-dup-shape-preservation/)）、ラムダ、およびクラスオブジェクト構文上の`new`（`LocalOwnership.constructor?`: 定数パス`Foo.new`、`.class.new`、またはクラス側本体の`self`）です。エスケープ解析はフローインセンシティブで本体全体を対象とします（保守的、[ADR-5](../../adr/5-robustness-principle/)）。
- **splatコンテナ:**（`Effects::SplatContainers`、#4440）Rubyは`def`の`*rest`の`Array`と`**opts`の`Hash`を呼び出しごとに新しく構築するため、コンテナが露出するまではそこへの書き込みにラベルは付きません。露出するのは、呼び出しやインデックス／属性書き込みのレシーバーでもsplat（コピーする）のオペランドでもない読み取り、確保しない代入、または同名のブロックパラメータ（別のsplatを除く）によってです。別のパラメータのデフォルト値を含め、どこかで一度露出すると、ソース上で露出より前に終わりクロージャが保持しない書き込みのみが「より前」として数えられます。ループ、後置`if` / `unless`、ヒアドキュメント、または`retry`する`begin`内の露出は、その構文の先頭から数えられます。コンテナ上の呼び出しが返すものやyieldするものは追跡されません。より前でない書き込みは、他のパラメータと同様に`writes-args`のままになります; `unknown-ownership`にはなりません。なぜなら、その汚染はメモの許容を取り消し、所見がなかったメソッドに所見を追加してしまうためです。要素自体は呼び出し元のオブジェクトのままです。
- **`new`の制限:** `user.posts.new`（および`klass.new`、インスタンスメソッド内の`self`）はフレーム所有ではなく`unknown-ownership`であり、関連プロキシの書き込みが黙って自明／pureとして扱われないようにします。
- **不変条件:**証明不能な所有権は、証明された書き込みラベルやフレーム所有の読みを捏造するのではなく、汚染しなければなりません（MUST）。

### `super`

すべての`super`形式（`super`、`super()`、`super(args)`、ブロック／rescue内を含む）は、囲む単位のクラスとセレクタでキー付けされた`super_call:`付きのエッジを出力します。解決は[伝播](#伝播)で行われます。`UnitScan#delegates_upward?`はフレームワーク単位の置換のために同じノードを個別に読み取ります。

### レシーバーのクラス射影

トレーサーは呼び出しサイトごとに1つのレシーバークラスを射影します: `Nominal`/`Singleton`（自身）、`Tuple`（`Array`）、`HashShape`（`Hash`）、`Constant`（値のクラス）、`Dynamic`（静的ファセットの射影）。**ユニオン**はすべての非`nil`アームが同じクラスに射影するときに限り射影し、食い違うアームは何にも射影せず、`Dynamic`アームを含むユニオンは`dynamic-receiver`を汚染します。

### 汚染

汚染は決して所見を生成しません。非網羅的なサマリーは「これらのエフェクト、そしておそらくそれ以上」と読めます。

| 原因 | 記録されるとき |
| --- | --- |
| `dynamic-receiver` | レシーバーが`Dynamic`（または`Dynamic`を含むユニオン）であり、どのエンベロープ／免責プラグインもその静的ファセットクラスを境界付けない（詳細: `DynamicOrigin`原因） |
| `dynamic-send` | 非リテラルのセレクタを伴う`send` / `public_send` / `__send__` |
| `opaque-callable` | クラスが未知または`Proc`/`Method`である非ラムダ／非ブロックパラメータ上の`.call`、またはシンボルでもブロックパラメータでもない`&expr` |
| `unresolved-self-call` | 単位のクラス上にエンベロープがない状態で、すべてのディスパッチティアが辞退した暗黙的self呼び出し（詳細: セレクタ） |
| `unresolved-super` | ターゲットのプロジェクト祖先が定義しない`super`（伝播器が記録、詳細: セレクタ） |
| `unevaluated-call` | プロジェクトメソッドに到達しうる、タイパーの記録がない呼び出し: 何も主張しない明示的レシーバー付きのもの、リテラル`send`、またはプロジェクトエッジを保持しつつカタログが主張するもの（詳細: セレクタ）。何も主張しない暗黙的self呼び出し（`unresolved-self-call`）、エンベロープやプラグイン行が境界付ける呼び出し、またはRubyが実行しない`defined?`のオペランド内の呼び出しは該当しない（`defined?`は呼び出しのレシーバー、定数パスの親、および各引数と要素の同じ部分を実行する） |
| `unknown-ownership` | 分類不能なレシーバー所有権を伴う変更呼び出し |
| `collector-error` | 単位スキャンが例外を送出 |
| `plugin-attribution` | サイト上の非免責プラグインまたは`effects.attribution:`行 |
| `template-not-analysed` | `callee:`が辞退したとき、またはエッジが何にも解決しなかったときの`taint:`付きプラグイン行 |
| `method-missing` / `budget` | enum内に存在するがアクティブなプロデューサーなし |

### 既知の境界

- 暗黙的self呼び出しに対する楽観的なユーザークラス祖先フォールバックは汚染しません（`call.self-undefined-method`、[ADR-24](../../adr/24-self-method-call-resolution/)によりデフォルトオフ）。
- リスト外のクラス上のカタログにない呼び出しは、タイパーがそれを評価したときには何も寄与せず、汚染もしません。
- タイパーの記録がなくプラグイン行が境界付ける呼び出しは、フレームワークのものをオーバーライドするプロジェクトメソッドへのエッジを失い、汚染しません（#4448）。
- クラス本体はエフェクト単位ではありません（ロード時のエフェクトは未モデル化）。

## カタログ

`Rigor::Effects::Catalog`は`data/effects/core.yml`をロードします（プロセスごとにメモ化、forkを越えて継承）。欠落／読み取り不能は空へ劣化し、不正な形式は例外を送出します。行は**上界**であり（`IO#write`は`io.files.write`ではなく`io`）、`why:`文字列を要求し、明示的な`∅`であってかまいません（MAY）（例: `Thread.new`はブロックのみが封じ込めにより結合される）。

### 姿勢

カタログ化されたクラス上のリストにないメソッドは、その`defaults:`姿勢（posture）にフォールバックします:

| クラス | カタログにないメソッドの読み |
| --- | --- |
| リスト済み、`posture: value` | `∅` |
| リスト済み、世界に向いた姿勢（`world`→`io`、`fs`、`net`、`http`、`ipc`、`process`、`signal`、`global`→`[reads-global, writes-global]`、`env`→`[reads-global.env, writes-global.env]`、`nondet`→`[nondeterministic]`、標準ストリーム） | その姿勢のラベル |
| **リスト外** | なし、汚染もなし |

精緻化:
- **普遍セレクタリスト**（`class`、`respond_to?`、`frozen?`、`inspect`、`to_s`、`hash`、`tap`、…）はクラスの行の後、姿勢の前にチェックされます。
- クラスは`singleton_posture:`を指定してもかまいません（MAY）（例: `Kernel`インスタンスは`world`、シングルトンは`value`）。
- **姿勢は以下の場合には答えてはなりません（MUST NOT）:**（1）暗黙的self / `self.`呼び出し、（2）構文がそのクラスを名指さなかった`Dynamic`レシーバー（`Net::IMAP.new`のような定数パスは姿勢を使用して免責*します*、#463）、（3）`send` / `public_send` / `__send__` / `call`（`Fiddle::Function#call`のような明示的な行は引き続き勝ちます）。

### 行、姿勢、プロジェクトエッジ

- 行が権威的であり、`mutates: receiver`はその上に所有権判定をオプトインします。姿勢はカタログにない変更ルールを適用します。
- 暗黙的self呼び出しと姿勢で回答された呼び出しは引き続き**プロジェクトエッジ**を出力し、存在すればカタログ + プロジェクトオーバーライドをユニオンします。タイパーの記録がない場合はキー付けするレシーバークラスが存在せず、呼び出しは代わりに`unevaluated-call`を汚染します。

### ミューテータ集合、参照による

`core.yml`の`mutators: array | hash | string | set`はエンジンの`ARRAY_MUTATORS` / `HASH_MUTATORS` / `StringMutation::MUTATORS` / `SetMutation::MUTATORS`（`ObjectEffects`由来）に解決され、YAMLに重複して書かれることは決してありません（ADR-135 I11）。

## オブジェクトエフェクトテーブル

`Rigor::Effects::ObjectEffects`はrequire時に`data/effects/object_effects.yml`をロードします（ADR-135 WD3。`data/builtins`は決して開かず、欠落／不正形式時は例外を送出）。

- **行:** `ancestry:`経由の最も近いもの優先で`(owner, selector)`によりキー付けされ、別個のシングルトンテーブルを持ちます。ファセットはすべての形式にわたって結合されます。`Enumerator::Lazy`はすべての`Enumerator::Lazy.public_instance_methods(false)`に対する行を持ち（#3752）、先行評価の`Enumerable`/`Enumerator`行がlazyレシーバーに対して答えないようにしています。
- **射影:** `lib/rigor/inference/`および`lib/rigor/effects/`内のレガシーセレクタ定数は`ObjectEffects.projection(name)`（`except:`/`plus:`付きの`exact`クエリ、または`curated`の`names:`/`violations:`）経由で定義され、`spec/fixtures/object_effects/legacy_constants.yml`および`corrections.yml`に対して固定されています（135-S2 #3719、`COPYING_CALLS` #3493、`LAZY_NON_ESCAPING` #3752）。
- **オラクルとラチェット:** `object_effects_oracle_spec.rb`は無効な`reads`/`fresh`/`borrowed`/`immediate`/`holds_self`/`rebinds_self`の主張を反証し、`closure_escape_timing_oracle_spec.rb`（ADR-138 G3）は無効な`:non_escaping` / `MIXIN_NON_ESCAPING`行を反証し、`object_effects_ratchet_spec.rb`（ADR-135 I3）は`lib/`内の新しい複数セレクタリストを禁止します。
- **行コンシューマー:** `Inference::ChainReadStability.core_reader?`は`receiver: [reads]`を読み取ります（#3807）。

### 引数依存のナローイング

`narrow:`は**呼び出しの引数リテラルのみ**（および`path_resolution`用のリテラル`Pathname.new(...)`レシーバー）を読み取る`Rigor::Effects::Narrowing`ハンドラを名指し、行の`effects:`上界に縮退します:

| ハンドラ | 読み取るもの | 行 |
| --- | --- | --- |
| `kernel_open` | 先頭のリテラル`\|`（サブプロセス）またはパス + モードリテラル | `Kernel#open` |
| `file_open` | 引数1または`mode:`のモードリテラル | `File.open` |
| `pathname_open` | 引数0または`mode:`のモードリテラル（レシーバーはパス） | `Pathname#open` |
| `time_new` | 位置アリティ（0 = `Time.now`、>0 = 構築） | `Time.new` |
| `random_new` | 位置アリティ（シード＝再現可能） | `Random.new` |
| `uri_open` | スキームリテラル（`http(s)://`、`file://`、素のパス） | `URI.open`、`OpenURI.open_uri` |
| `sql_verb` | 先頭のSQL動詞（`SELECT`、`INSERT`/`UPDATE`/DDL、`BEGIN`/`COMMIT`） | プラグイン`connection.execute` / `exec_query` / `select_all`（#387） |
| `path_resolution` | パス引数およびリテラル`Pathname.new(...)`レシーバー（絶対パス/`__dir__`はCWDを回避、`~`または未証明は`$HOME`を保持） | `File.expand_path`/`absolute_path`/`realpath`/`realdirpath`、`Pathname#expand_path`/`realpath`/`realdirpath`（#3908） |

**不在**のモード引数はデフォルトで`"r"`（読み取り）となり、ターゲットテストは式展開文字列のリテラル先頭（`"|#{cmd}"`）を読み取ります。

### 意図的に行としないもの

位置引数`eval` / `instance_eval` / `class_eval` / `module_eval`および素の`binding`は`opaque-callable`で汚染します。それらのブロック形式は封じ込めを使用します。

### `purity:`の禁止

`data/builtins/ruby_core/*.yml`の`purity:`（Cディスパッチのフォールド安全性）をエフェクトソースとして読み取ってはならず（MUST NOT）、エフェクトローダーが`data/builtins`を開いてはなりません（MUST NOT）（ADR-103 WD3）。

## ファイルごとのシェイプとマージ

各ファイルはMarshalクリーンな`FileCollection`（直接サマリー、未解決エッジ、`superclasses`、`includes`）を返します。マージは結合的かつ可換であり、`Runner`はペアごとの`#merge`ではなく1パスの`FileCollection.merge_all`で畳み込まなければなりません（MUST）（O（files × methods）ではなくO（files + methods））。

- **祖先:** `superclasses`は書かれたままの名前を記録し、伝播器が最も修飾されたプロジェクト定義候補に解決します。
- **`includes`:** `self`が開かれたクラス（または`main`）である箇所でのみインスタンス側の`include`/`prepend`を記録します。`class << self`、`singleton_class` eval、および未配置ブロック（`Class.new`、`Other.class_eval`、`class W`内の`W.class_eval` #1322）は記録されません。

## 伝播

収集が実行されたとき、`Runner#assemble_run_diagnostics`で実行されます:

1. **エッジ解決:** `(receiver_class, kind, selector)`に対して:
   - *ステップ1:*レシーバーのクラス、`includes`、スーパークラスチェーンを辿る（循環ガード付き）。
   - *ステップ2:*プロジェクトサブクラス内のプロジェクト既知のすべてのオーバーライドを結合する（閉世界、ADR-103 WD4）。
   - どのプロジェクト定義にも到達しないエッジは**ドロップ**されます（汚染しません）。
   - **未宣言ビット（#391）:** **ステップ1のみ**で確定します（`Propagator::Index#owner_resolved?`）。ステップ1が何も答えない未宣言の非`super`エッジは、ステップ2がサブクラスのオーバーライドを見つけても呼び出し元を未宣言としてマークします。

2. **`new`ルール（#1039）:**シングルトン`new`エッジはステップ1経由でインスタンス`#initialize`に解決します:
   - プロジェクトの`def self.new`（シングルトン祖先経由）が勝ちます。
   - レシーバーはプロジェクト定義でなければならず、`Class`、`Module`、`Struct`、`Data`は除外されます。
   - 書かれた定数レシーバー（`FileCollection::Edge#constant_receiver`）はステップ2のサブクラス結合をドロップし、非定数レシーバー（`self.class.new`、ローカル、素の`new`）はそれを保持します。
   - `FileCollection::OPAQUE_ANCESTOR`（`"<opaque>"`）は即座に辞退し、再オープン／ファイルをまたいで**粘着**します。`Effects::AncestryRecorder`が非定数パススーパークラス（`< Struct.new(:a)`、`< Data.define(:a)`、`< DelegateClass(X)`、`< Sequel::Model(:t)`）、呼び出し値定数代入（`Anon = Class.new(Base)`、`Point = Struct.new(:x)`、`Rec = Data.define(:x)` — サブクラスインデックス化のために`Base`をスーパークラスとして保持）、およびエイリアスされたインスタンス`initialize`（`alias initialize setup`、`alias_method :initialize, :setup`）に対して記録します。常に上向きにチェックされ、サブクラス結合適用時は下向きにもチェックされます。
   - **局所化（#409）:** `Propagator.localize`は`foreign_self`が設定されていない限り、`new`のみのエッジに沿って`#initialize`の`writes-this`をドロップします（直接の`writes-this`が非`ivar-write`起点から来たとき、または非コンストラクタ／非self呼び出しから伝播したときにシードされます）。`unknown-ownership`を持つキーは呼び出し先の`writes-this.memo`を`writes-this`に変換します（`Propagator.unmemo`）。
   - **閉じたプロジェクトの`BasicObject#initialize`:** `#initialize`が見つからず、`Object`/`BasicObject`までのすべてのスーパークラスがプロジェクト定義であり、記録された`include`がない場合、エッジは何にも解決せず（合成行は作られない）、呼び出し元は**宣言済み**になります。境界: 部分的な`paths:`は未解析の`#initialize`を空と誤分類する可能性があり、`extend` / シングルトン`include`は不可視であり（#1325）、未配置の`include`/`alias`は見逃されます（#1322）。

3. **`super`エッジ:**囲むクラスの*上*から開始し（インスタンス`includes`、次にスーパークラス）、閉世界サブクラス結合を**決して**適用せず、未解決のときは不動点シード上で`unresolved-super`を汚染します。

4. **メモ化:**エッジ解決は`(receiver_class, kind, selector, super?, constant_receiver?)`でメモ化し、サブクラス閉包はクラス名でメモ化します。

5. **不動点:**有限単調束上のソート済みワークリスト（再帰上限なし）:
   - `proven(m) = direct(m) ∪ ⋃ proven(callee)`
   - `undischarged(m) = undischarged_direct(m) ∪ ⋃ undischarged(callee)`（`effects.tolerated:`で免責されない直接起点）
   - `declared(m) = declared_direct(m) ∪ ⋃ declared(callee)`（`proven`には決して結合しない）
   - `exhaustive(m) = direct_exhaustive(m) ∧ ⋀ exhaustive(callee)`
   - `causes(m) = direct_causes(m) ∪ ⋃ causes(callee)`
   - `unclaimed(m) = direct_unclaimed(m) ∨ ⋁ unclaimed(callee)`
   - レーンは生の集合を格納します（`LabelSet`結合は不変時に何も確保しません）。レンダリング時はすでに`proven`にある`declared`ラベルをドロップします（`EffectTable::Entry#rendered_declared`、`Snapshot.entry_for`）。出力は`Runner#effect_table`（`Rigor::Effects::EffectTable`）および`Runner#effect_collection`です（診断ではありません）。

## エンベロープ: 読み取りとチェック

規範的セマンティクスは[`effect-labels.md`](../../type-specification/effect-labels/) § Effect envelopesにあります。

### プロジェクト側リーダー（`RbsExtended::EnvelopeScanner`）

`RbsLoader`が構築した環境を読むのではなく、プロジェクトの`.rbs`ファイル（`signature_paths:`）と`virtual_rbs`バッファを直接パースします。理由: （1）環境キャッシュが`RBS::Location`を`<cached>`に置き換えるため、（2）プロジェクトソースのみをパースすることでgem/コアRBSがプロジェクトメソッドを境界付けるのを構造的に防ぐため（ADR-103 WD6）。

- **`rbs-inline`アンカリング（#432、#452）:** `Effects::InlineAnchor` / `RbsExtended.render_annotation_location`はアノテーション綴りの出現順により`virtual:rbs-inline:…rb`行を`.rb`コメントへ逆マップします。`rigor-rbs-inline`はバッファを渡す前にエコーされた`# @rbs %a{…}`宣言コメントを再添付します。
- **フェイルソフト:**パース不能なシグネチャはローダーによって隔離されます。不正なペイロードと`pure`/`effect`矛盾は`RbsExtended::Reporter`に記録され、未認識ラベルは`#declared_labels`とともに`Effects::Envelope#unknown_labels`に格納されます。

### 未知のラベルと廃止された残余

- **`effect.unknown-label`:** `effects.check`配下で`EnvelopePass`に相乗りします。`Effects::LabelIntent.evident?` FPゲート、`Effects::UnknownLabelCheck`、`Effects::UnknownLabelReport`を使用します。`[location, spelling, token]`で重複排除され、`Runner::DeclarationPosition`経由で位置付けられ（設定サーフェス（surface）は`1:1`にフォールバック）、`# rigor:disable`コメントは`.rb`ファイルからのみ読み取られます。
- **`effect.annotations-unchecked`:** v0.5.0で廃止（#409）。識別子は設定／抑制の互換性のために`CheckRules::ALL_RULES`に残ります。

### `.rigor.yml`に書かれたエンベロープ

`Effects::ConfigEnvelopes`が`effects.envelopes:`を所有します（RBSから独立）:

- `.build`はレジストリに対して`effect:`リストを解決します（未知のラベルでは`LabelSet::TOP`となり、`unknown_labels`を記録）。
- `.for_classes`は`Runner#effect_sources`に対して`namespace:`をセグメントごとに、または`match:`を（`File.fnmatch?` + `FNM_PATHNAME`で）照合します。**最初の一致が勝ちます**。
- `Effects::EnvelopeCheck.distribute`の優先順位: メソッドごとのアノテーション > クラスレベルのアノテーション > 設定エントリー（設定エントリーは自身のスタンザ`#rebind` `source`を保持）。

### ポリシーによる免責

`Effects::Discharge`は起点ごとに`effects.tolerated:`を適用します: バンドルのいずれかのラベルが許容されているとき、そのバンドルは免責されます。
- `EnvelopeCheck`は`undischarged`レーンを読み取ります（`--no-tolerated-effects` / `apply_tolerated: false`のときは`proven`）。
- `SnapshotDiff`は追加に対して`Snapshot.undischarged_index`を使用し（インデックスがない場合はラベルレベルにフォールバック）、削除はラベルで判定します。

### 呼び出しサイトでの宣言レーン: `EnvelopeIndex`

`Effects::EnvelopeIndex`は`RbsExtended::EnvelopeScanner.from_loader`経由で`RbsLoader#each_annotated_method_member`を読み取ります（`EnvelopeCheck`/`LiskovCheck`には決して供給せず、`location`を持たず、ADR-103 WD6に従い未解析のgem契約（contract）をモデル化するため安全。クラスレベルのアノテーションは構築済み環境から読み取られません）。プロセスごとに1回構築されます（`Runner#effect_envelope_index`、`WorkerSession#effect_envelope_index`）。

- `UnitScan#import_envelope`は`:envelope`バンドルを`Summary#declared_bundles`に記録します（暗黙的self呼び出しには`owner_class:`を使用）。
- **免責（ADR-103 WD6）:** `dynamic-receiver`（静的ファセットクラスがエンベロープを持つとき。プロジェクトエッジは引き続き出力）と`unresolved-self-call`（単位のクラスがセレクタに対するエンベロープを持つとき）を抑制します。`⊤`エンベロープは`EnvelopeIndex#[]`から`nil`を返し、インポートも免責も行いません。

### リスコフ包摂: `LiskovCheck`

`Effects::LiskovCheck`は生のメソッドごとのアノテーション（`.rbs`のみの抽象基底メソッドを保持）、`FileCollection#superclasses`（最も修飾された形に解決済み）、および`EnvelopeCheck::Positions#for`に対して`EnvelopeCheck.distribute`を使用し、`EffectEnvelopePass`内で`effect.liskov-widened`を発行します。

### プラグイン層

`Effects::PluginFacts`は`configuration.effects_enabled?`のとき、プロセスごとに1回、プラグインマニフェストの`effect_labels:`、`effect_attributions:`、`effect_edges:`、`effect_entry_points:`をコンパイルします（`Plugin::Registry#effect_contributions`は遅延）。

#### 帰属

`UnitScan#attribute_plugin`は一致するすべてのレシーバーシェイプ（最も近い構文優先）を試します: クラス祖先（`discovered_superclasses` + `discovered_includes`、`ANCESTRY_CAP`で上限）、書かれたレシーバーパス、`within:`スコープの`self`パス、および推移的`on_result:`プロデューサークラス。バンドル済みプラグインの`effect_ancestry:`主張はgem境界を越えてチェーンを延長します（プロジェクトのスーパークラスの後に辿られる。非バンドルの主張は警告され拒否されます）。

| 寄与者 | 汚染 | 解釈 |
| --- | --- | --- |
| ファーストパーティのバンドル済みプラグイン、`discharge: true` | なし | 受け入れ済み契約（ADR-103 WD6）。`dynamic-receiver`、`unresolved-self-call`、レシーバー変更所有権を境界付ける（明示的`taint:`が設定されていない限り） |
| それ以外 | `plugin-attribution` | 宣言された主張、`effects.attribution:`と同じ |

#### 呼び出し先ルール（`Effects::CalleeRule`）

- **呼び出しサイトの`callee:`（#1048、#1065）:**引数リテラル、`owner_class:`、`method_name:`を読み取る閉じた`case`ディスパッチ。`taint_if_unresolved`付きのエッジ（全候補が失敗したときのみ伝播器が汚染をシード）および任意の`callee_fallbacks:`（`FileCollection::Edge#fallback_selectors`、順に試行し最初の非空ターゲットを採用して`Analysis::TemplateUnits#declined_unit_keys`で停止、`schema:5`）を生成します。`nil`を返すと従来どおりサイトが汚染されます。
- **`CalleeRule::UNIT_RULES`（`UnitScan#apply_unit_callees`）:**次のときにエッジのみ（ラベル／汚染なし）の暗黙的レンダリングリンクを出力します: （1）所有者がレシーバーに到達、（2）分岐深度0（`If`/`Unless`/`Case`/ループ/`And`/`Or`/`Rescue`節/`BlockNode`/`LambdaNode`。`respond_to`/`respond_with`ラッパーブロックは除外）で`responds:`行が発火しなかった、（3）単位がpublic（`Effects::Visibility.non_public_names`から`public :foo`を差し引く）、（4）単位がネストされた`def`でもシングルトンでもない。

#### エッジ（`Effects::FrameworkUnits`）

| 戦略 | 一致するプロジェクトクラス上で合成されるもの |
| --- | --- |
| `:activerecord_callbacks` | `Klass#save`/`save!`/`update`/`touch`/`.create`/`.create!`をコールバックへ、`Klass#destroy`をdestroyコールバックへ、`Klass#valid?`をバリデーションへエッジ接続。`uniqueness: true`は`io.db.read`を追加（コールバック／uniquenessがなければスキップ） |
| `:perform_now` | `Klass.perform_now`を`Klass#perform`へエッジ接続（`:perform_later`は`queue_adapter = :inline`のときのみ） |
| `:mailer_body` | インスタンスメソッドごとに`Klass.<action>`を`Klass#<action>`へエッジ接続 |

合成された単位は一致するプラグインの`class_row`帰属でエンリッチされます（`narrow:`はスキップ）。クラスが`super`に到達せずにセレクタを定義している場合（`UnitScan#delegates_upward?`がfalse）、そのセレクタに対するフレームワークの主張はドロップされます。

#### エントリーポイントプリセット

`effect_entry_points:`は`Effects::EntryPoints`に`effects.snapshot.reach:`プリセットを登録します（`Configuration`がシェイプを検証し、`Snapshot.expand_reach`が存在をチェック）。

### 設定による帰属（`effects.attribution:`）

カタログと並んで`UnitScan`で参照されます（呼び出しを主張することは決してありません）: `Summary#declared_bundles`に`:attribution`バンドルを追加し、`plugin-attribution`汚染を追加します。実行ごとに1回構築され、`Collector.collect_for(path, attribution:)`経由で渡されます。

### チェックが実行される場所

`Runner::EffectEnvelopePass`は`#compute_run_diagnostics`の**外側**の`#run_analysis`で実行されます（ADR-103 WD12: 毎回の実行で再計算され、キーから`effects:`を除外する`analysis.run-diagnostics`には決して保存されません）。エンベロープが存在しないときはディスカバリテーブルをスキップし、`apply_severity_profile`の前に`CheckRules.filter_suppressed`経由でファイルごとにフィルタします。

## スナップショットドキュメント

### レイアウト

**JSON互換YAMLサブセット**で手書きされます（文字列キー、JSONスカラー、フローシーケンス、アンカー／タグ／タイムスタンプなし）。行ごとのフィールド: `effects:`（証明済み）、`declared:`（残存`≤`レーン）、`exhaustive:`（`true`のときは省略）、`unresolved:`（スキーマ2では汚染原因の**件数**、#434。スキーマ1の原因配列も長さとしてロード）。

### 直接と到達範囲

| テーブル | サマリー | メンバーシップ |
| --- | --- | --- |
| `methods:` | **直接**（本体、ブロックリテラル、カタログ済み／帰属済み呼び出し先） | 収集されたすべての単位 |
| `reach:` | **推移的**閉包 | `effects.snapshot.reach:`グロブ（`File::FNM_PATHNAME`）または登録済み`EntryPoints`プリセットに一致するファイル内の単位 |

### 省略

`--full`はすべての行を書き出します。それ以外の場合、行は次のときに省略されます: (1) `trivial?`（網羅的、空の証明済み、空のレンダリング済み宣言）、（2）汚染のみ（どちらのレーンにもラベルなし）、または（3）すべての直接起点が合成されたデフォルト（`construct:attr-writer`）。

### ヘッダーと決定論

ヘッダーは`schema`、`rigor`、`vocabulary`、および`config_digest`（`effects.lsp`を除く正規化された`effects:`ブロックのSHA-256）を運びます。ヘッダーの不一致はすべて**再生成イベント**となります。出力はソートされ、実行間およびプール対逐次で決定論的です。

### 判定

`Effects::SnapshotDiff`は`effects.tolerated:`を適用してゲートします:

- **イベント:** `label-added`/`removed`、`declared-added`/`removed`、`materialised`（宣言 → 証明）、`exhaustive-lost`/`gained`、`symbol-added`/`removed`、`regeneration`、`missing-snapshot`。非網羅的な現在側の削除はヘッジされます。
- **ゲート:** `symmetric`（デフォルト）は任意のイベントで失敗し、`additions`は`symbol-added`、`label-added`、`declared-added`、`exhaustive-lost`、`regeneration`、`missing-snapshot`で失敗します。許容イベント（`undischarged_index`が存在する場合、追加については起点ごと）は`--strict-tolerated`でない限り通過します。`--no-tolerated-effects`は許容を無効にします。
- **`rigor effects explain`:** `EffectTable::Entry#edges`上の`Rigor::Effects::PathFinder`最短パスBFS。

### ドリフト行上の位置

ファイルは`Runner#effect_sources`から来ます。行はドリフトファイル上でのみ`Effects::DefinitionLines`経由で遅延パースされます（`--format json`は`sources: [{path, line}]`を出力）。合成アクセサ、特定不能な定数ネスト、パース不能ファイル、`symbol-removed`行では行が省略されます。

## 障害分離

| レベル | 例外発生時 |
| --- | --- |
| 単位スキャン | 単位は`collector-error`付きで非網羅的として記録。兄弟単位には影響なし |
| ファイルスキャン | ファイルは`failed?`マーク付きの空コレクションを寄与。他ファイルには影響なし |
| 伝播 | テーブルは空 |

## キャッシング

1つのキャッシュ、2つの独立した同一性（`effects:`は`Configuration#to_h`に不在、ADR-103 WD13）:

- **診断の同一性:**標準キー。収集のオフ／オンは交換可能。
- **エフェクトの同一性（`Rigor::Effects::Identity.digest` / `.descriptor`）:**診断の同一性 + `schema:5` + `Registry#vocabulary_version` + `Catalog#identity` + `effects:`ダイジェスト（`Snapshot.config_digest`）+ `PluginFacts#digest`。

| ストア | スロット | キー |
| --- | --- | --- |
| ADR-45実行全体キャッシュ | `analysis.run-effects-table`（伝播済みテーブル、ソース、スーパークラス。フェイルソフトで空のときは省略） | `Effects::Identity.descriptor` |
| ADR-45実行全体キャッシュ | `analysis.run-effects`（ファイルごとの`FileCollection`、`Runner#effect_collections_by_path`経由で遅延） | `Effects::Identity.descriptor` |
| ADR-46インクリメンタルスナップショット | `Payload#effect_collections` + `Payload#effects_identity`（`SCHEMA` 12） | グローバルフィンガープリント、次に同一性チェック |

### ブートスリムプローブとインクリメンタル再チェック

- **ADR-87 `rigor check`プローブ:**シグネチャツリー内の`effects:`ポリシーリストまたは`ANNOTATION_HINT`一致が`effect.envelope-exceeded`、`effect.liskov-widened`、または`effect.unknown-label`を生成しうる場合は常に実行全体を辞退します（#428）。
- **ADR-104 `Analysis::EffectsCacheProbe`:** `rigor effects`およびスナップショット動詞はエンジンをロードせずに`analysis.run-effects-table`から直接提供します（`PluginFacts#digest`は`#prepare`の前に計算可能）。
- **`--incremental`:** `effects_identity`はプラグインを認識しません（`IncrementalSession#current_effects_identity`）。`effect_plugin_digest`はプラグインロード後にチェックされ、不一致時は`rebaseline_recheck`をトリガーします。再チェックは不動点と`EffectEnvelopePass`がプロジェクト全体を判定するよう`served_effect_collections:`を`Runner`に渡します（#1898）。
- **`BleedingEdge`機能:**解析キャッシュキー内の自身のIDでエフェクトの同一性をフォークします。

## 並列性

収集を行う実行は、利用可能な場合は`fork`バックエンドに固定され（`FileCollection`サイドテーブルを診断とともにマーシャリングして戻す）、そうでない場合は逐次`analyze_file`にフォールバックします。
