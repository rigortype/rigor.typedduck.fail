---
title: "診断"
description: "rigortype/rigor docs/manual/04-diagnostics.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/04-diagnostics.md"
sourcePath: "docs/manual/04-diagnostics.md"
sourceSha: "c07d8180e8f6fe2f3d09a2d56f2cec3c5651dd547e38bbb5c8415f4f36ecfac8"
sourceCommit: "0744d47e7e68ce87462faa1d56957d126ceb3c19"
sourceDate: "2026-12-13T16:53:15+09:00"
translationStatus: "translated"
sidebar:
  order: 9004
---

`rigor check`が問題を見つけると**診断**を報告します: ファイル、行と列、重要度、ルールID、メッセージ。このページはルールカタログ、重要度モデル、抑制のリファレンスです。各ルールの*根拠*については[ハンドブック第8章](../../handbook/08-understanding-errors/)を参照してください。

## ルールID

すべてのルールは`family.rule`という2セグメントの識別子を持ちます:

| ファミリー | 対象 |
| --- | --- |
| `call` | コールサイト: 未定義メソッド、引数の数、引数の型、nilレシーバー。 |
| `flow` | 制御フロープルーフ: 常に例外、デッドブランチ、定数条件。 |
| `def` | メソッド定義: 戻り値型、ivar書き込み、可視性。 |
| `assert` | `assert_type`チェック。 |
| `dump` | `dump_type`通知。 |
| `suppression` | 未使用・不明・空の`# rigor:disable`マーカー。 |
| `static` | 未使用の戻り値（`static.value-use.void`）。 |
| `effect` | エフェクトエンベロープ超過、リスコフの拡張、不明なラベル。 |
| `rbs` / `rbs_extended` | 矛盾するRBSシグネチャおよび`RBS::Extended`の準拠。 |
| `plugin` | プラグインAPIサーフェス通知（`plugin.api-surface`）。 |

すべての診断は行末の角括弧の中に自身の識別子を運ぶので、`# rigor:disable`・`disable:`・`severity_profile:`に必要なIDは、すでに目にしているそれです:

```text
app/user.rb:11:3: error: undefined method `lenght' for "hello" [call.undefined-method]
```

どのルールも生成しなかった診断——パースエラー、パスのエラー、アナライザーの内部エラー——には抑制するものがなく、角括弧も運びません。

`rigor explain <rule>`は任意の組み込みルールIDのカタログエントリー全体を表示します。引数なしの`rigor explain`はすべてを一覧表示します。

### カタログ

各組み込みルールはこのページ上に安定したルール単位のアンカー（`#rule-<family>-<name>`、ドットはダッシュで書く）を持ちます。`--format json`の`documentation_url`フィールドと`rigor explain`の`Documentation:`行はどちらもここ —— この章の<https://rigor.typedduck.fail/manual/04-diagnostics/>にある公開版 —— を指します。`Evidence`列は、発火が真陽性であることへのRigorの確信度です（下記の[エビデンスティア](#エビデンスティア)を参照）。唯一の例外は`rbs_extended.unsatisfied-conformance`で、これは組み込みルールではなく`rbs_extended`ファミリーのルールです: `rigor explain`はこれを解決せず、`documentation_url`も持ちません。

| ルール | 発火条件 | Evidence |
| --- | --- | --- |
| <a id="rule-call-undefined-method"></a>`call.undefined-method` | メソッドが受信側の静的に既知のクラスで定義されていない。 | high |
| <a id="rule-call-self-undefined-method"></a>`call.self-undefined-method` | レシーバーのない暗黙的self呼び出しが、確実にクローズドな単独クラス上のどのメソッドにも解決されない。`:off`で出荷;`severity_overrides`でオプトインする。 | low |
| <a id="rule-call-wrong-arity"></a>`call.wrong-arity` | 位置引数の数がどのシグネチャとも一致しない。 | high |
| <a id="rule-call-argument-type-mismatch"></a>`call.argument-type-mismatch` | 引数の型がパラメータ契約（contract）に違反することが証明できる。 | high |
| <a id="rule-call-possible-nil-receiver"></a>`call.possible-nil-receiver` | 受信側が`T \| nil`で、メソッドが`NilClass`で定義されていない。 | high |
| <a id="rule-call-raise-non-exception"></a>`call.raise-non-exception` | `raise` / `fail`の引数の具体型が、Exceptionクラス、Exceptionインスタンス、String、`#exception`を定義するオブジェクトのいずれでもないと証明される。実行時の`TypeError`。 | high |
| <a id="rule-call-deprecated-ruby2-keywords"></a>`call.deprecated-ruby2-keywords` | Ruby 4.1で非推奨となった`ruby2_keywords`ファミリーの呼び出し: `Module#ruby2_keywords`、トップレベルの`ruby2_keywords`、および`Proc#ruby2_keywords`（Ruby 4.4で削除）、または`Hash.ruby2_keywords_hash?`および`Hash.ruby2_keywords_hash`（Ruby 4.5で削除）への直接の呼び出し、またはリテラルSymbolを伴う`send`経由の呼び出し。`.rigor.yml`が`target_ruby`を明示的に`"4.1"`以降に設定している場合にのみ実行される: デフォルト、古いバージョン、および`"latest"`は何も報告しない（Ruby 4.0ではその呼び出しは正しいため）。プロジェクトまたは`pre_eval:`ファイルが同名のメソッドを定義している場合、トップレベルのブロック内、`instance_eval` / `instance_exec`ブロック内、クラスやモジュールのインスタンスメソッド内、あるいは`RUBY_VERSION`ガードが指定されたRubyで呼び出しを除外しているか判定不能な場合は報告されない。`lenient`では`info`、`balanced`では`warning`、`strict`では`error`。 | high |
| <a id="rule-call-unresolved-toplevel"></a>`call.unresolved-toplevel` | トップレベルの暗黙的self呼び出しが、同一ファイルの`def`、`pre_eval:`パッチ、`Kernel` / `Object`メソッドのいずれにも解決されない。 | low |
| <a id="rule-flow-always-raises"></a>`flow.always-raises` | 式が到達可能なすべてのパスで例外を投げることが証明できる。 | high |
| <a id="rule-flow-unreachable-branch"></a>`flow.unreachable-branch` | `if` / `unless` / 三項演算子のブランチが静的に到達不能。 | high |
| <a id="rule-flow-always-truthy-condition"></a>`flow.always-truthy-condition` | 条件が証明可能に常に真または常に偽。 | medium |
| <a id="rule-flow-dead-assignment"></a>`flow.dead-assignment` | ローカル変数が同じメソッド内で書かれるが読まれない。 | medium |
| <a id="rule-flow-unreachable-clause"></a>`flow.unreachable-clause` | `case`/`when`または`case`/`in`の節が静的に到達不能。すなわちその対象の型がパターンと素であるか、先行する節がすでに対象を網羅している。 | medium |
| <a id="rule-flow-duplicate-hash-key"></a>`flow.duplicate-hash-key` | Hashリテラルがリテラルキー（シンボル、素の文字列、整数、浮動小数点数、`true`/`false`/`nil`）を繰り返す。実行時には最後のエントリーが先行するものを静かに上書きする。リテラルキーのみが対象。シンボルと文字列、`1`と`1.0`は衝突せず、補間・定数・計算されたキーは決して比較されない。2つの同一リテラルキーの間に`**splat`があってもそのペアは救済されない。 | high |
| <a id="rule-flow-return-in-ensure"></a>`flow.return-in-ensure` | `ensure`節内の明示的な`return`。メソッドの実行中の戻り値を上書きし、実行中の例外を静かに握りつぶす。`ensure`内のネストした`def`、ラムダ（`self.lambda`、`Kernel.lambda`、および任意のレシーバーに対するリテラル名を伴う`send(:lambda, …)` / `__send__(:lambda, …)`も同様）、またはメソッド定義ブロック（任意のレシーバーに対する`define_method` / `define_singleton_method`、およびリテラル名を伴う`send(:define_method, …)`も同様）内の`return`は発火しない（それは内側のフレームを抜けるだけ）。 | high |
| <a id="rule-flow-shadowed-rescue-clause"></a>`flow.shadowed-rescue-clause` | 同じチェーンの先行する節が、この節の挙げるすべての例外クラスのスーパークラス（または同一クラス）をすでに捕捉するため、この`rescue`節が決して実行されない。 | high |
| <a id="rule-def-return-type-mismatch"></a>`def.return-type-mismatch` | メソッドボディの結果が宣言されたRBSの戻り値型に違反する。 | medium |
| <a id="rule-def-ivar-write-mismatch"></a>`def.ivar-write-mismatch` | そのRBS宣言（`@x: T`または`attr_*`メンバー）が両方の書き込みを許容している場合を除き、インスタンス変数が最初の書き込みと異なる型で書かれる。`self`が証明可能に別のオブジェクトであるブロック内での書き込み（`Other.new.instance_eval { @x = 1 }`、`Class.new { … }`、`X.class_eval { … }`、`class << obj`本体）は、そのオブジェクトの変数を設定するため、比較されません。`rigor-actionpack`または`rigor-actionmailer`が読み込まれている場合、Railsはインスタンスごとに1つのアクションを実行するため、コントローラーまたはメーラーの異なる2つのアクションでの書き込みは比較されません。privateやprotectedのヘルパー、`initialize`、または同一アクション内での書き込みは引き続き比較され、同一ファイル内のマクロが指定するコールバック対象や`helper_method`での書き込みも同様です。別ファイルまたはConcern内のマクロからのみ指定されているpublicメソッドや、ラムダコールバックを通じて到達するpublicメソッドはアクションとして扱われ、別のアクションが呼び出すアクションも同様です。 | high |
| <a id="rule-def-method-visibility-mismatch"></a>`def.method-visibility-mismatch` | 明示的レシーバーの呼び出しがprivateメソッドに到達する。 | high |
| <a id="rule-def-override-visibility-reduced"></a>`def.override-visibility-reduced` | オーバーライドが、プロジェクト定義の祖先から継承した可視性を下げる。 | high |
| <a id="rule-def-override-return-widened"></a>`def.override-return-widened` | オーバーライドの宣言された戻り値型が、継承した戻り値型を広げる（共変性）。 | high |
| <a id="rule-def-override-param-narrowed"></a>`def.override-param-narrowed` | オーバーライドが、継承したパラメータ型を狭める（反変性）。 | high |
| <a id="rule-global-write-type-mismatch"></a>`global.write-type-mismatch` | 特殊なグローバル変数に、そのセッターが拒絶するリテラルが代入されており、実行されるたびに必ず`TypeError`が発生する。`$/`、`$-0`、`$,`、`$\`はStringまたはnilのみを受け付ける（`$/ = 1`や`$/ = /x/`が報告される）。`$;`と`$-F`はString、Regexp、nil、または`to_str`を持つオブジェクトを受け付ける。`$~`はMatchDataまたはnilを受け付ける。`$0`と`$PROGRAM_NAME`はStringまたは`to_str`を持つオブジェクトを受け付けるため、`$0 = nil`や`$0 = :name`が報告される。`$.`はInteger、Float、または`to_int`を持つオブジェクトを受け付けるため、`$. = "3"`は報告され、`$. = 3r`は報告されない。`$-i`はString、nil、false、または`to_str`を持つオブジェクトを受け付ける。`$stdout`、`$>`、`$stderr`は`write`に応答する任意のオブジェクトを受け付ける: `$stdout = 1`は報告され、`$stdout = StringIO.new`は報告されない。グローバル変数のRBS型ではなく、Rubyのセッターが決定する。リテラルとして書かれた値のみが判定される ── 数値、文字列、シンボル、配列、ハッシュ、正規表現リテラル（補間の有無を問わず）、または`nil`、`true`、`false` ── そのため、変数、メソッド呼び出し、定数はその型に関わらず決して報告されない。プログラムがセッターが要求するメソッド（`write`、`to_str`、`to_int`）または`method_missing` / `respond_to_missing?` / `respond_to?`を任意の場所、任意の綴り、任意のクラスで定義している場合 ── Rigorはそのような定義がどのオブジェクトに到達するかを常に判断できるわけではないため、判断を試みない ── またはトップレベルの`include` / `extend`や祖先の`include`がRigorの持たないRBSのモジュールを名指している場合、リテラルは沈黙を保つ。`$stdout`、`$>`、`$stderr`については、`write`を追加する可能性のあるリファインメントに対して`using`が有効な場合も沈黙を保つ。`$/`、`$-0`、`$,`、`$\`、`$~`は自身のクラスのみを受け付けるため、それらによって沈黙することはない。`$stdin`への書き込みは決してチェックされず、任意のファイルがエイリアスしている特殊変数（`pre_eval:`ファイルを含む`alias $stdout $out`）は免除される。`lenient`では`warning`。 | high |
| <a id="rule-global-readonly-write"></a>`global.readonly-write` | 読み取り専用の特殊グローバル変数が書き込まれている ── `$!`、`$$`、`$?`、`$<`、`$FILENAME`、`$*`、`$:` / `$LOAD_PATH` / `$-I`、`$"` / `$LOADED_FEATURES`、`$-W`、`$-p`、`$-l`、`$-a` ── これらは値に関わらず`NameError`を発生させる。`$g = value`、`$g += value`、多重代入のターゲットをカバーする。`$LOAD_PATH \|\|= []`は決して書き込まず、`$LOAD_PATH << dir`はメソッド呼び出しであるため、どちらも発火しない。任意のファイルがエイリアスしている特殊変数（`alias $! $err`）は免除される。すべてのプロファイルでエラー。 | high |
| <a id="rule-static-value-use-void"></a>`static.value-use.void` | 作者が宣言した`-> void`の戻り値から復元した値が、値コンテキスト（代入の右辺、呼び出しのレシーバー、または呼び出し引数）で使われている。既定ではオフで、`use-of-void-value`のbleeding-edge機能（ADR-100）を通じてのみ実行に到達する。素の文としての`void`呼び出しと、正当な`top`値はどちらも沈黙のまま。 | high |
| <a id="rule-plugin-api-surface"></a>`plugin.api-surface` | プラグインコード（`Rigor::Plugin::Base`を継承するクラス内）が、`Rigor::Plugin`インターフェイス（`_Scope`、`_Environment`、`_Services`、`_FactStore`、`_Configuration`）が型付ける値（フックの`scope`、`scope.environment`など）に対して、そのインターフェイスが宣言していないメンバーを呼び出した。エンジンオブジェクトは現在その呼び出しに応答するが、これはRigorが維持を約束するプラグインAPIの対象外であるため、代わりにインターフェイスが宣言するメンバー（`sig/rigor/plugin/interfaces.rbs`）またはパブリックな名前空間を呼び出すこと。デフォルトではオフ; `plugin-api-surface` bleeding-edge機能（ADR-128）、または`plugin.api-surface`自身を指定する`severity_overrides:`キーによってのみ実行に達する（単なる`plugin`キーでは到達しない）。すべてのオブジェクトが持つメンバーの呼び出し（`nil?`、`respond_to?`）や、インターフェイス型を失った値（シグネチャのないヘルパーパラメータ、型なし値とのjoin）は沈黙を保つ; `respond_to?`ガードで保護された呼び出しは引き続き報告される。 | high |
| <a id="rule-effect-envelope-exceeded"></a>`effect.envelope-exceeded` | メソッドが、宣言されたエンベロープが認めないエフェクトを行っている——その証明済みエフェクトラベル（自身の本体と、それが呼ぶすべて）が、そのメソッドまたはそのクラスに書かれた`%a{pure}`または`%a{rigor:v1:effect …}`の境界にカバーされない。あなたが書いたエンベロープとエフェクト収集が必要で、収集はv0.5.0以降はデフォルトでオンである（`effects: false`で両方オフになる）。Rubyの`def`に位置づけられます。証明されていない（「そしておそらくそれ以上」）エフェクトは決して発火せず、メソッド自身が割り当てたオブジェクトへの書き込みはラベルを持たないため、どのエンベロープもそれを拒絶しません。 | high |
| <a id="rule-effect-liskov-widened"></a>`effect.liskov-widened` | オーバーライドが、それがオーバーライドするメソッドに書かれたエンベロープから逃れている。`PgRepo`は`Repo`が使えるどこでも使えるので、`Repo#find`上の`%a{rigor:v1:effect io.db}`は`PgRepo#find`も束縛します: 実装は継承する境界より純粋であってよく、決して純粋でなくてはなりません。オーバーライドが*行うこと*が継承した境界を超えているか、オーバーライドが*自身のために宣言する*エンベロープがそれより広いかのどちらかです。両側が作者によるものでなければなりません——誰かが祖先にエンベロープを書かない限り何も発火しません——そしてサブクラス化だけが数えられ、`include`は数えられません。オーバーライドの`def`に位置づけられます。`effects: false`の下では沈黙します。 | high |
| <a id="rule-effect-unknown-label"></a>`effect.unknown-label` | エフェクト宣言がレジストリの知らないラベルを名指している——エンベロープ内のタイポ（`%a{rigor:v1:effect io.bd}`）、または`effects.tolerated:`のメンバー。タグ全体はそのとき無制限として読まれるので、宣言は黙って何もしなくなります;これがそう述べます。宣言に位置づけられます: `.rbs`の行、rbs-inlineアノテーションなら`.rb`の行、設定値なら読み込まれた設定ファイル（何も読み込まれなかった場合は`.rigor.yml`）。`# rigor:disable`コメントは`.rbs`や`.rigor.yml`からは読まれないので、そこでは`disable:`かベースラインを使ってください。綴りが明らかにラベルのつもりである場所（既知のものに近い、既知のものの隣、ドット付き、または引退済み）でのみ発火します——何にも似ていない語は沈黙のままです。あなたが自身の語彙を開いているかもしれないからです。`effects: false`の下では沈黙します。 | high |
| <a id="rule-effect-annotations-unchecked"></a>`effect.annotations-unchecked` | **v0.5.0で引退;決して発火しない**。v0.5.0より前は、`.rigor.yml`に`effects:`ブロックがないために何もチェックされないまま`%a{pure}` / `%a{rigor:v1:effect …}`を持つシグネチャを報告していた。現在はエフェクト収集がデフォルトでオンになったため、それらのアノテーションはチェックされ（`effect.envelope-exceeded`）、`effects: false`が意図的なオプトアウトとなっている。ID自体は既知のまま残るため、これを指定する`disable:`エントリー、`severity_overrides:`キー、または`# rigor:disable`トークンは引き続き読み込まれ、削除できる。 | — |
| <a id="rule-rbs-contradicting-signature"></a>`rbs.contradicting-signature` | メソッドが`sig/`とインラインの`# @rbs` / `#:`アノテーションの両方で宣言されており、両者が証明可能に矛盾している ── どの値や呼び出しも両方を満たさない: 戻り値またはすべての呼び出しが渡さなければならないパラメータにおいて、2つの型が値を共有しない（`::Integer`に対する`::String`）。絶対パスで書かれたRubyコアまたはstdlibのクラスのみが考慮される: `Comparable`のようなモジュール、プロジェクトが宣言するクラス、gemのクラス、素の`String`のような相対名は決して考慮されない。あるいはキーワードのない2つの宣言が一致し得ない位置引数の個数を受け付けるか、一方が他方がいかなる形式でも受け取れないキーワードを要求している。オーバーロードは順序ではなく対応関係によってペアリングされる。また、メンバーレベルの`%a{rigor:v1:return: …}` / `%a{rigor:v1:param: …}`リファインメントが自身のメンバーの宣言する型と値を共有しない場合にも発火する。`.rbs`メンバーに位置づけられ、Rigorはその宣言を読み取る。生成されたシグネチャが古いことが通常の原因である: 再生成するか、アノテーションを修正する。一方が他方をリファインする2つの宣言は、何も言わずに精密な方へとマージされ、Rigorが順位付けできないペアは代わりに`source-rbs-annotation-not-honoured`の`:info`を伴ってインライン側を破棄する（[優先順位](../plugins/rigor-rbs-inline/#優先順位)）。すべてのプロファイルでエラー。 | high |
| <a id="rule-suppression-unknown-rule"></a>`suppression.unknown-rule` | `# rigor:disable[-file]`コメントが存在しないルール（多くはタイポ）を挙げているため、抑制が静かに何もしない。`plugin.`接頭辞付きのトークンは決してフラグされない。 | high |
| <a id="rule-suppression-empty"></a>`suppression.empty` | `# rigor:disable[-file]`コメントがルールを1つも挙げていないため、何も抑制しない。 | high |
| <a id="rule-suppression-unknown-marker"></a>`suppression.unknown-marker` | コメントがRigorの認識しない抑制マーカーを使っている。典型的にはRuboCopの反射で`# rigor:disable-next-line <rule>`や`# rigor:enable <rule>`。Rigorのマーカーは`# rigor:disable <rules>`（その行で抑制）と`# rigor:disable-file <rules>`だけなので、このコメントは何も抑制しない。 | high |
| <a id="rule-suppression-unused"></a>`suppression.unused` | `# rigor:disable[-file]`コメント、またはその中の1つのルールが、この実行で何も抑制しなかった。その場所でこの実行が報告し得たルールだけが判定される: 無効または`off`のルール、`all`、`plugin.`または`pre-eval`トークン、ファイルごとの解析の後に報告されるルール（`effect.*`、`rbs.contradicting-signature`）、および`call.self-undefined-method`（あらゆる実行形状が一致するかの確認待ちで、当面は除外）は沈黙したままとなる。`suppression.unused`自身を挙げたマーカーだけがそれを黙らせる。 | high |
| <a id="rule-rbs_extended-unsatisfied-conformance"></a>`rbs_extended.unsatisfied-conformance` | クラスがRBSで`%a{rigor:v1:conforms-to _Interface}`を宣言しているが、インターフェースが要求するメソッドを欠いている。存在ベース: 明確に欠落している必須メソッドのみが発火する。 | — |
| <a id="rule-assert-type-mismatch"></a>`assert.type-mismatch` | `assert_type`の期待値が推論型と一致しない。 | high |
| <a id="rule-dump-type"></a>`dump.type` | `dump_type`呼び出し。情報として推論型を出力する。 | — |

プラグインはさらにファミリーとルールを追加できます。`rigor explain`はアクティブな設定が読み込んだものをすべて一覧表示します。

`flow.unreachable-branch`と`flow.always-truthy-condition`は、バージョンガード ── `RUBY_VERSION` / `RUBY_ENGINE`の比較、および実行中のRubyのデフォルトgemについての`X::VERSION` ── を、`target_ruby`ではなく`rigor`を実行しているRubyインタプリタに対して畳み込みます。そのため、診断セットはホスト依存です: 同じファイルであってもRuby 3.3上とRuby 4.0上とで異なるアームが畳み込まれる可能性があり、ワークステーションとは異なるRubyをCIで固定しているプロジェクトは、あなたのワークステーションの結果ではなくCI実行の結果を予期すべきです。正確な畳み込み可能なセットについては、[バージョンガード条件の畳み込み](../../type-specification/control-flow-analysis/#バージョンガード条件の畳み込み)を参照してください。

## エビデンスティア

上記カタログのすべてのルールは**エビデンスティア（evidence tier）**を持ちます。発火が*真陽性*であることへのRigor自身の確信度で、そのルールの発火ゲートから導かれます。これは重要度（影響度）とも重要度プロファイルとも直交しています。ティアが診断を表に出すかどうかを変えることは決してなく、注意の振り向け先を決めるだけです。

| ティア | 意味 |
| --- | --- |
| `high` | 具象的で静的に既知の型に対し、メタプログラミングによる抜け道がない場合にのみ発火する。Rigorの偽陽性の規律がすでに不確かなケースを濾過済みなので、発火はほぼ常に実際の問題である。コンシューマーは別のツールと突き合わせることなくそれに基づいて行動できる（あるいは下流の分類器がそれを信頼できる）。 |
| `medium` | フローレベルまたは推論レベルの証明に依拠しており、文書化された偽陽性のエンベロープ（ループ / 変異 / RBSの厳格さのモデル化のギャップで、ルールの*発火しない条件*リストによって絞り込まれる）を継承する。たいてい正しいが、文字どおりに証明可能ではない。 |
| `low` | 解決またはカバレッジのギャップのシグナル: 発火は確定的なバグというより、アナライザーが見られないコンテキスト（未解析のファイル、メタプログラミングのパッチ）を反映していることが多い。「これをレビューせよ」として扱う。例えば`call.unresolved-toplevel`を`pre_eval:`の判断へ振り向ける。 |

情報用のルール（`dump.type`）はティアを持ちません。ルール単位のティアはルールカタログにおける唯一の信頼できる情報源です。`rigor explain <rule>`または`rigor explain --format json`で読み、`rigor check --format json`（後述）の各診断にもエコーされます。

## 重要度プロファイル

各ルールは作成時の重要度で発行され、その後**プロファイル**が実行時に再スタンプします。`severity_profile:`設定キーで設定する3つのプロファイルがあります:

| プロファイル | スタンス |
| --- | --- |
| `lenient` | 証明された診断のみがエラー。不確かなものは`warning` / `info`に下がる。レガシーコードへの段階的導入向け。 |
| `balanced` *（デフォルト）* | ほとんどのルールが`error`。`dump.type`は`info`。不確かなルールは`warning`。 |
| `strict` | ほぼすべてのルールが`error`。例外は次のとおり: `call.self-undefined-method`、`static.value-use.void`、および`plugin.api-surface`は`off`のまま（3つともオプトインのみ）、`flow.unreachable-clause`は偽陽性ゲート待ちで`warning`のまま、`effect.unknown-label`と4つの`suppression.*`ルールは`warning`のまま、そして引退した`effect.annotations-unchecked`ルールは`info`のまま。CIに適している。 |

`balanced`では、`error`として発行され**ない**ルールは次のとおりです:

| 重要度 | ルール |
| --- | --- |
| `warning` | `call.unresolved-toplevel`、`call.deprecated-ruby2-keywords`、`def.ivar-write-mismatch`、`def.return-type-mismatch`、`def.override-visibility-reduced`、`def.override-return-widened`、`def.override-param-narrowed`、`flow.unreachable-branch`、`flow.always-truthy-condition`、`flow.dead-assignment`、`flow.duplicate-hash-key`、`flow.return-in-ensure`、`flow.shadowed-rescue-clause`、`suppression.unknown-rule`、`suppression.empty`、`suppression.unknown-marker`、`rbs_extended.unsatisfied-conformance`、`effect.envelope-exceeded`、`effect.liskov-widened` |
| `info` | `flow.unreachable-clause`、`dump.type`、`suppression.unused`、`effect.unknown-label`、`effect.annotations-unchecked` |
| `off` | `call.self-undefined-method`、`static.value-use.void`、`plugin.api-surface` |

それ以外はすべて`error`として発行されます。任意の1つのルールについて、3つのプロファイルすべてにわたり、`rigor explain <rule>`は`Authored severity:`と`Severity by profile:`を表示します —— この出力はルールカタログ自体から生成されるため、ルール単位の真実の情報源です。

より細かい制御のために、`severity_overrides:`はルールIDまたはファミリーを`error`、`warning`、`info`、または`off`のいずれかにマッピングします:

```yaml
severity_profile: balanced
severity_overrides:
  flow.always-truthy-condition: off
  call: warning
```

ルール固有のオーバーライドはファミリーオーバーライドより優先されます。`off`は診断を結果から完全に除去するため、`severity_overrides:`は下記の`disable:`のより軽いタッチの兄弟になります —— どちらもルールを黙らせますが、オーバーライドはプロファイルの残りと並んで「この1つのルールを、この重要度で」と読めます。

プラグインの診断は、`disable:`と同様に修飾されたIDで指定されます: 1つのルールに対しては`plugin.<id>.<rule>`（`plugin.rails-i18n.load-error: off`）、そのプラグインのすべての行に対しては`plugin.<id>`です。素のルールやファミリーは決してプラグインの行には到達しないため、`load-error: off`は各プラグイン自身の`load-error`をそのまま残します。プラグインローダーの行は`plugin_loader.load-error`および`plugin_loader.runtime-error`であり、これらは素の`load-error` / `runtime-error`にも応答します。`rigor check`は、どの行にも到達しないと判断できるキーについて警告します。

YAMLはベアワードの`off`をブール値として予約しています。それを指定するオーバーライドが適用されないように見える場合は、`"off"`と引用符で囲んでください —— `on`も同様です。

## 機械可読な出力（`--format json`）

`rigor check --format json`は、エディタ、CI、AIエージェント向けに診断をJSONドキュメントとして出力します。各診断は**安定した構造化フィールド**を持つオブジェクトです。だからコンシューマーはそれらを直接フィルタ・グループ化し、**人間可読な`message`を決して解析しません**（その文面はプレゼンテーションであって契約ではなく、マイナーリリースで書き換わる可能性があります）:

| フィールド | 存在 | 意味 |
| --- | --- | --- |
| `path` / `line` / `column` | 常時 | 位置（1始まりの行と列）。 |
| `severity` | 常時 | `error` / `warning` / `info`。 |
| `rule` | 常時（パース / 内部エラーでは`null`） | `family.rule`ID。 |
| `source_family` | 常時 | `builtin`、`rbs_extended`、`generated.*`、または`plugin.<id>`。 |
| `message` | 常時 | 人間可読なテキスト: *プレゼンテーションであって契約ではない*。 |
| `receiver_type` | ルールにレシーバーがあるとき | 呼ばれたレシーバーの表示型（`String`、`Array[User]`、…）。 |
| `method_name` | ルールにメソッドがあるとき | 呼ばれた / 定義されたメソッド名。 |
| `project_definition_site` | `call.undefined-method`のモンキーパッチケース | プロジェクト自身がそのメソッドを定義している`path:line`（ADR-17）。 |
| `evidence_tier` | ティアを持つ組み込みルール | `high` / `medium` / `low`: 発火が真陽性であることへのRigorの確信度（[エビデンスティア](#エビデンスティア)）。 |
| `documentation_url` | 組み込みルール | このカタログ内のそのルールのエントリーへの安定したURL。 |

`evidence_tier`はコンシューマーが確信度を再導出することなく優先順位を付けられるようにします。例えば厳格なCIゲートで`high`の発火だけを表に出したり、`low`の発火を人間のレビューキューへ振り向けたりできます:

```sh
# only the high-confidence diagnostics
rigor check --format json \
  | jq '[.diagnostics[] | select(.evidence_tier == "high")]'
```

### カバレッジブロック（`--coverage`）

`rigor check --coverage`はトップレベルの`coverage`オブジェクトを追加し、1回の実行で*何が発火したか*と*解析されたサーフェスのうちどれだけをRigorが型付けできたか*の両方を報告できるようにします。診断件数が多いときに「全ファイルを解析したのか、それとも一部だけか？」という疑問が生じる場合に役立ちます。このブロックは`rigor check`の兄弟である[`rigor coverage`](../02-cli-reference/#rigor-coverage)の`summary`を映したもので（同じ精度ティアの語彙）、加えて`scan_files`を持ちます:

```jsonc
"coverage": {
  "scan_files":            203,
  "parse_errors":          0,
  "expressions_typed":     18394,
  "precise_count":         9847,
  "precise_ratio":         0.535,
  "dynamic_opaque_count":  8547,
  "dynamic_opaque_ratio":  0.465
}
```

これは**デフォルトではオフ**です（その計算は解析対象ファイルに対する2度目の精度パスだからです）。なので、デフォルトのチェックパスのコストは変わりません。テキストモードでは`--coverage`は代わりに1行のサマリーを表示します。ファイル単位 / ティア単位の完全な内訳には、`rigor coverage`を直接実行してください。

`receiver_type` / `method_name`のペアはcallファミリーのルールとメソッドレベルの`def.*`ルールが埋めます。メッセージ解析なしで、`jq`を使って呼ばれたクラスとメソッドで実行をグループ化できます:

```sh
# every diagnostic that names a method, as {receiver, method, rule}
rigor check --format json \
  | jq '[.diagnostics[] | select(.method_name) | {receiver: .receiver_type, method: .method_name, rule}]'
```

`check`ストリームは**サイトごとに忠実**です。リテラルレシーバーはそのリテラル型（`"hi"`、`42`）を報告します。**集約**ビュー（実行全体にわたるクラス／メソッドごとのカウントで、リテラルレシーバーはそのクラスに畳み込まれる）には、[`rigor triage`](../02-cli-reference/)の`selectors`セクションを使ってください。

## 診断の抑制

最も狭い範囲から広い範囲まで3つのレイヤーがあります。

**ソース内、1行**。末尾コメントでその行の指定したルールを抑制します:

```ruby
config.merge(extra)  # rigor:disable call.undefined-method
```

修飾ID、ファミリーワイルドカード（`call`、`flow`、`def`、`assert`、`dump`、`global`、`suppression`、`static`、`effect`、`pre-eval`）、カンマまたはスペース区切りのリスト、または`all`を受け付けます。プラグインの診断は、角括弧内に印字される修飾ID（`plugin.shoulda-matchers.unknown-column`）またはプラグイン全体のファミリー（`plugin.shoulda-matchers`）でのみ到達できます;複数のプラグインが素のルールを共有するため、その素のルール（`unknown-column`）や`all`では対象外となります。コメントは診断が指す行に置かなければなりません。`disable-block`形式はないため、複数行にまたがる式では、発火する各行にコメントが必要です。

このマーカーは**コメントの先頭**になければなりません——行全体の`# rigor:disable …`か、末尾の`expr  # rigor:disable …`です。このマニュアルが随所でそうしているように、構文を単に引用しているだけのコメントは普通の散文です: それは何も抑制せず、何も警告しません。二重にした`## rigor:disable …`や、`=begin` / `=end`ブロックの中に書かれたマーカーについても同様です——どちらも作動しません。

機能し得ないマーカーは、静かに無視されるのではなくフラグされます。既知のルールを1つも指さないトークン（`call.undefined-metod`のようなタイポ）は[`suppression.unknown-rule`](#rule-suppression-unknown-rule)を、ルールをまったく持たない素のマーカーは[`suppression.empty`](#rule-suppression-empty)を、Rigorの文法の外にあるマーカー語（RuboCopの反射である`# rigor:disable-next-line <rule>`や`# rigor:enable`）は[`suppression.unknown-marker`](#rule-suppression-unknown-marker)を発火します。いずれもすべてのプロファイルで`:warning`です。`plugin.`接頭辞のトークンは決してフラグされず（プラグインのルール語彙は動的にロードされるため）、これらの抑制診断はいずれも他のルールと同様にそれ自体を抑制できます。

かつて機能していたがもはや何も抑制しなくなったマーカーは[`suppression.unused`](#rule-suppression-unused)（`info`、`strict`では`warning`）を発火します: その行でルールが何も報告しなかった行マーカー、またはファイル内でルールが何も報告しなかったファイルマーカーです。マーカー内のいくつかのルールが依然として必要な場合、遊休状態のものだけがそれぞれの列で報告されます。判定されるのはその実行が報告し得たものだけです: `disable:`や重要度プロファイルでオフにされたルール、`all`、`plugin.`トークン、ファイルごとの解析の後に報告されるルール（`effect.*`、`rbs.contradicting-signature`）、`call.self-undefined-method`（あらゆる実行形状が一致するかの確認待ちで、当面は除外）、およびそのようなメンバーを含むファミリーは沈黙したままとなります。`all`と`suppression`ファミリーはそれを黙らせません —— 意図的に遊休状態のものを残すには、マーカーに`suppression.unused`を挙げてください。

**ソース内、ファイル全体**。ファイル内のどこかに`# rigor:disable-file <rules>`を記述すると、すべての行でそれらのルールが抑制されます。`# rigor:disable-file all`でファイル内のすべての組み込みルールを黙らせます（プラグインの診断には上記と同様に修飾IDが必要です）。慣例では先頭付近に置きます —— 典型的には生成ファイル、フィクスチャ、またはベンダリングされたスニペットで —— が、ファイル内のすべてのコメントがスキャンされるため、どこに置いても機能します。

3つのレイヤーは**合成されます**: ファイルスコープのマーカーは行スコープのものを打ち消さず、プロジェクト全体の`disable:`はどちらも持たないファイルにも依然として適用されます。

**プロジェクト全体**。`disable:`設定キーで実行全体のルールをオフにします:

```yaml
disable:
  - flow.dead-assignment
```

`disable: [all]`は、ファイルの解析後に裁定される`effect.*`の行を含め、すべての組み込みチェックルールをオフにします。

プラグイン自身の診断は、その修飾IDによってオフにします ── 1つのルールに対しては`plugin.<id>.<rule>`、そのプラグインのすべてのルールに対しては`plugin.<id>`です:

```yaml
disable:
  - plugin.shoulda-matchers.unknown-column
  - plugin.rails-i18n
```

素のルール（`unknown-column`、`load-error`）や`all`はそれらには到達しないため、あるプラグインの抑制が同じ名前を持つ別のプラグインの所見を隠してしまうことは決してありません。

このリストは、`.rigor.yml`で報告される実行レベルの行（ロードに失敗した、あるいは`prepare`で例外を発生させたプラグイン（`plugin_loader.*`）、解決しなかった`dependencies.source_inference:`のgem（`dynamic.dependency-source.*`）、`rbs.coverage.*`の通知、`plugin_trust.*`、`pool-degraded`）には、`plugin_loader.load-error`を含め、いかなる綴りでも到達しません。これらをオフにするには、[`severity_overrides:`](#重要度プロファイル)を`off`に設定するか、[ベースライン](../06-baseline/)に記録してください。`severity_overrides:`では、プラグインローダーの行は`plugin_loader.load-error`および`plugin_loader.runtime-error`、または素の`load-error` / `runtime-error`です（両方が設定されている場合は修飾されたキーが勝利します）;素のキーは同じ名前のプラグイン自身の行（`plugin.<id>.load-error`）には到達しません。`disable:`エントリーがこれらの行のいずれかを名指ししている、いかなるルールも名指ししていない、または`plugins:`が設定していないプラグインを名指ししている場合、`rigor check`は警告します（[設定検証の警告](../03-configuration/#設定検証の警告)を参照）。ルールIDを持たないパスエラーやパースエラーは、常に報告されます。

表示は維持したいが失敗させたくない*既知のバックログ*には、`disable:`の一括設定より[ベースライン](../06-baseline/)を使用してください。`disable:`は新しい発生も隠してしまいます。
