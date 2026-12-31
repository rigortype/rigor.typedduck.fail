---
title: "診断"
description: "rigortype/rigor docs/manual/04-diagnostics.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/04-diagnostics.md"
sourcePath: "docs/manual/04-diagnostics.md"
sourceSha: "d3f5cbc49389278820d411f34bfd88d66f83141a5361edecf08f389a624ea9ee"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-27T16:45:22+09:00"
translationStatus: "translated"
sidebar:
  order: 9004
---

`rigor check`が問題を見つけると**診断**を報告します: ファイル、行、列、重要度、ルールID、メッセージ。このページはルールカタログ、重要度モデル、抑制のリファレンスです。各ルールの根拠については[ハンドブック第8章](../../handbook/08-understanding-errors/)を参照してください。

## ルールID

すべてのルールは`family.rule`という2セグメントの識別子を持ちます:

| ファミリー | 対象 |
| --- | --- |
| `call` | コールサイト — 未定義メソッド、アリティ（arity）、引数の型、nilレシーバー。 |
| `flow` | 制御フロープルーフ — 常に例外、デッドブランチ、定数条件。 |
| `def` | メソッド定義 — 戻り値型、ivar書き込み、可視性。 |
| `global` | 特殊なグローバル変数への書き込み — 拒絶される値、読み取り専用変数。 |
| `assert` | `assert_type`チェック。 |
| `dump` | `dump_type`通知。 |
| `suppression` | 未使用・不明・空の`# rigor:disable`マーカー。 |
| `static` | 未使用の戻り値（`static.value-use.void`）。 |
| `effect` | エフェクトエンベロープ超過、リスコフ拡張、不明なラベル。 |
| `rbs` / `rbs_extended` | 矛盾するRBSシグネチャおよび`RBS::Extended`の準拠。 |
| `plugin` | プラグインAPIサーフェス通知（`plugin.api-surface`）。 |

すべての診断は角括弧内にIDを表示します（`[call.undefined-method]`）。ルール以外の診断（パース、パス、または内部エラー）は角括弧を持たず、抑制できません。完全なカタログエントリーを見るには`rigor explain <rule>`を実行してください（すべての有効なルールを一覧表示するには`rigor explain`）。

### カタログ

各組み込みルールは、`--format json`の`documentation_url`と`rigor explain`が使用する安定したアンカー（`#rule-<family>-<name>`、ドットはダッシュ）を持ちます。`Evidence`列は、発火が真陽性であることへのRigorの確信度です（[エビデンスティア](#エビデンスティア)）。`rbs_extended.unsatisfied-conformance`は組み込みではなく`rbs_extended`ファミリーのルールです（`rigor explain`では解決されず、`documentation_url`も持ちません）。

| ルール | 発火条件 | Evidence |
| --- | --- | --- |
| <a id="rule-call-undefined-method"></a>`call.undefined-method` | メソッドがレシーバーの静的に既知のクラスで定義されていない。 | high |
| <a id="rule-call-self-undefined-method"></a>`call.self-undefined-method` | 暗黙的self呼び出しが、クローズドな単独クラス上のどのメソッドにも解決されない。`off`で出荷;`severity_overrides`でオプトイン。 | low |
| <a id="rule-call-wrong-arity"></a>`call.wrong-arity` | 位置引数の数がどのシグネチャとも一致しない。 | high |
| <a id="rule-call-block-not-accepted"></a>`call.block-not-accepted` | `def`で`&nil`を宣言しているメソッド（Ruby 4.1）にブロックが渡されており、`ArgumentError`が発生する。 | high |
| <a id="rule-call-argument-type-mismatch"></a>`call.argument-type-mismatch` | 引数の型がパラメータ契約（contract）に違反することが証明できる。 | high |
| <a id="rule-call-possible-nil-receiver"></a>`call.possible-nil-receiver` | レシーバーが`T \| nil`で、メソッドが`NilClass`で定義されていない。 | high |
| <a id="rule-call-raise-non-exception"></a>`call.raise-non-exception` | `raise` / `fail`の引数の具体型が、Exceptionクラス／インスタンス、String、または`#exception`オブジェクトではないことが証明できる。 | high |
| <a id="rule-call-deprecated-ruby2-keywords"></a>`call.deprecated-ruby2-keywords` | `target_ruby`が明示的に`"4.1"`以降のときに、Ruby 4.1で非推奨となった`ruby2_keywords`ヘルパーを呼び出している（`lenient`では`info`、`balanced`では`warning`、`strict`では`error`）。 | high |
| <a id="rule-call-deprecated-string-crypt"></a>`call.deprecated-string-crypt` | `target_ruby`が明示的に`"4.1"`以降のときに、Ruby 4.1で非推奨となった`String#crypt`（Ruby 4.2で削除）を呼び出している（`lenient`では`info`、`balanced`では`warning`、`strict`では`error`）。 | high |
| <a id="rule-call-unresolved-toplevel"></a>`call.unresolved-toplevel` | トップレベルの暗黙的self呼び出しが、同一ファイルの`def`、`pre_eval:`パッチ、`Kernel` / `Object`メソッドのいずれにも解決されない。 | low |
| <a id="rule-flow-always-raises"></a>`flow.always-raises` | 式が到達可能なすべてのパスで例外を投げることが証明できる。 | high |
| <a id="rule-flow-unreachable-branch"></a>`flow.unreachable-branch` | `if` / `unless` / 三項演算子のブランチが静的にデッドである。 | high |
| <a id="rule-flow-always-truthy-condition"></a>`flow.always-truthy-condition` | 条件が証明可能に常に真または常に偽である。 | medium |
| <a id="rule-flow-dead-assignment"></a>`flow.dead-assignment` | ローカル変数が同じメソッド内で書かれるが一度も読まれない。 | medium |
| <a id="rule-flow-unreachable-clause"></a>`flow.unreachable-clause` | `case`/`when`または`case`/`in`の節が静的にデッドである（対象の型が素、またはすでに網羅済み）。 | medium |
| <a id="rule-flow-duplicate-hash-key"></a>`flow.duplicate-hash-key` | Hashリテラルがリテラルキー（シンボル、素の文字列、整数、浮動小数点数、`true`/`false`/`nil`）を繰り返し、先行するエントリーを静かに上書きする。 | high |
| <a id="rule-flow-return-in-ensure"></a>`flow.return-in-ensure` | `ensure`節内に明示的な`return`がある（ネストした`def`、ラムダ、`define_method`ブロックは除く）。 | high |
| <a id="rule-flow-shadowed-rescue-clause"></a>`flow.shadowed-rescue-clause` | 先行する節がスーパークラスまたは同一クラスを捕捉するため、`rescue`節が決して実行されない。 | high |
| <a id="rule-def-return-type-mismatch"></a>`def.return-type-mismatch` | メソッドボディの結果が宣言されたRBSの戻り値型に違反する。 | medium |
| <a id="rule-def-ivar-write-mismatch"></a>`def.ivar-write-mismatch` | インスタンス変数の書き込みが最初の書き込みと食い違い、RBSの`@x: T` / `attr_*`宣言によって認められていない（Railsアクションはアクションごとに分離）。 | high |
| <a id="rule-def-method-visibility-mismatch"></a>`def.method-visibility-mismatch` | 明示的レシーバーの呼び出しがprivateメソッドに到達する。 | high |
| <a id="rule-def-override-visibility-reduced"></a>`def.override-visibility-reduced` | オーバーライド（override）がプロジェクト定義の祖先から継承した可視性（visibility）を下げる。 | high |
| <a id="rule-def-override-return-widened"></a>`def.override-return-widened` | オーバーライドの宣言された戻り値型が継承した戻り値型を広げる（共変性）。 | high |
| <a id="rule-def-override-param-narrowed"></a>`def.override-param-narrowed` | オーバーライドが継承したパラメータ型を狭める（反変性）。 | high |
| <a id="rule-global-write-type-mismatch"></a>`global.write-type-mismatch` | 特殊なグローバル変数（`$/`、`$;`、`$~`、`$0`、`$.`、`$stdout`など）に、そのセッターが拒絶するリテラルが代入されている（`lenient`では`warning`）。 | high |
| <a id="rule-global-readonly-write"></a>`global.readonly-write` | 読み取り専用の特殊グローバル変数（`$!`、`$$`、`$?`、`$:`、`$LOAD_PATH`など）に書き込まれ、`NameError`が発生する。すべてのプロファイルでエラー。 | high |
| <a id="rule-static-value-use-void"></a>`static.value-use.void` | `-> void`の戻り値が値コンテキストで使われている。デフォルトではオフ;`use-of-void-value` bleeding-edge機能で有効化。 | high |
| <a id="rule-plugin-api-surface"></a>`plugin.api-surface` | プラグインコード（`Rigor::Plugin::Base`）が`Rigor::Plugin`インターフェイス型の値に対して非インターフェイスメンバーを呼び出している。デフォルトではオフ;`plugin-api-surface`または`severity_overrides`で有効化。 | high |
| <a id="rule-effect-envelope-exceeded"></a>`effect.envelope-exceeded` | メソッドの証明済みエフェクトラベルが宣言された`%a{pure}`または`%a{rigor:v1:effect …}`エンベロープを超過している。 | high |
| <a id="rule-effect-liskov-widened"></a>`effect.liskov-widened` | オーバーライドの振る舞いまたは宣言されたエンベロープが、オーバーライドする祖先メソッドのエンベロープより広い。 | high |
| <a id="rule-effect-unknown-label"></a>`effect.unknown-label` | エフェクトエンベロープまたは`effects.tolerated:`リストがタイポまたは不明なラベルを名指しており、タグが無制限として読まれる。 | high |
| <a id="rule-effect-annotations-unchecked"></a>`effect.annotations-unchecked` | **v0.5.0で引退;決して発火しない**。既存の設定／抑制トークンが引き続き読み込めるよう既知のIDとして保持。 | — |
| <a id="rule-rbs-contradicting-signature"></a>`rbs.contradicting-signature` | メソッドの`sig/` RBSとインライン`# @rbs` / `#:`アノテーション（またはメンバーレベルのリファインメント（refinement、篩型とも））が証明可能に矛盾する。すべてのプロファイルでエラー。 | high |
| <a id="rule-suppression-unknown-rule"></a>`suppression.unknown-rule` | `# rigor:disable[-file]`コメントが不明なルールを名指している（`plugin.`トークンは免除）。 | high |
| <a id="rule-suppression-empty"></a>`suppression.empty` | `# rigor:disable[-file]`コメントがルールを1つも挙げていない。 | high |
| <a id="rule-suppression-unknown-marker"></a>`suppression.unknown-marker` | コメントが`# rigor:disable-next-line`や`# rigor:enable`のような未認識のマーカーを使っている。 | high |
| <a id="rule-suppression-unused"></a>`suppression.unused` | `# rigor:disable[-file]`コメントまたはルールが、その場所で発火し得たものを何も抑制しなかった。 | high |
| <a id="rule-rbs_extended-unsatisfied-conformance"></a>`rbs_extended.unsatisfied-conformance` | クラスがRBSで`%a{rigor:v1:conforms-to _Interface}`を宣言しているが、必須メソッドが欠けている。 | — |
| <a id="rule-assert-type-mismatch"></a>`assert.type-mismatch` | `assert_type`の期待値が推論型と一致しない。 | high |
| <a id="rule-dump-type"></a>`dump.type` | `dump_type`呼び出し — 情報として推論型を出力する。 | — |

完全な発火条件と免除については`rigor explain <rule>`を実行してください。`RUBY_VERSION` / `RUBY_ENGINE` / デフォルトgemの`X::VERSION`ガードは、`target_ruby`ではなく**実行中の**Rubyインタプリタに対して畳み込まれます（[`call.deprecated-ruby2-keywords`](#rule-call-deprecated-ruby2-keywords)のような明示的な`target_ruby`を読むRuby非推奨ルールを除く）。デッドアームは`flow.unreachable-branch`や`flow.always-truthy-condition`を発火させずに除去されます（[バージョンガード条件の畳み込み](../../type-specification/control-flow-analysis/#バージョンガード条件の畳み込み)を参照）。したがってRuby 4.0と4.1のホストでは`RUBY_VERSION`ガードの結果が異なる場合があるため、同一の診断が必要な場合は一致するRuby上でRigorを実行し、CIでRigorのRubyをピン留めしてください（[CIでのRigor実行](../11-ci/)）。

## エビデンスティア

各ルールには、発火が真陽性であることへのRigorの確信度を反映する**エビデンスティア（evidence tier）**があります（重要度およびプロファイルとは直交;`rigor explain <rule>`または`--format json`で取得）:

| ティア | 意味 |
| --- | --- |
| `high` | メタプログラミングの抜け道のない、具象的で静的に既知の型でのみ発火する;ほぼ常に実際の問題。 |
| `medium` | 文書化された偽陽性エンベロープを伴うフローまたは推論レベルの証明に基づく。 |
| `low` | 欠落コンテキスト（例: 未解析ファイルや`pre_eval:`の必要性）を反映することが多い解決／カバレッジギャップのシグナル。 |

## 重要度プロファイル

各ルールには`severity_profile:`によって再スタンプされる作成時重要度があります:

| プロファイル | スタンス |
| --- | --- |
| `lenient` | 証明された診断のみが`error`;不確かなものは`warning` / `info`に下がる。 |
| `balanced` *（デフォルト）* | ほとんどのルールが`error`; `dump.type`は`info`;不確かなルールは`warning`。 |
| `strict` | ほぼすべてのルールが`error`（オプトインの`off`ルール、`flow.unreachable-clause`、`effect.unknown-label`、`warning`としての`suppression.*`、および`info`としての`effect.annotations-unchecked`を除く）。 |

`balanced`では、`error`以外のルールは次のとおりです:

| 重要度 | ルール |
| --- | --- |
| `warning` | `call.unresolved-toplevel`、`call.deprecated-ruby2-keywords`、`call.deprecated-string-crypt`、`def.ivar-write-mismatch`、`def.return-type-mismatch`、`def.override-visibility-reduced`、`def.override-return-widened`、`def.override-param-narrowed`、`flow.unreachable-branch`、`flow.always-truthy-condition`、`flow.dead-assignment`、`flow.duplicate-hash-key`、`flow.return-in-ensure`、`flow.shadowed-rescue-clause`、`suppression.unknown-rule`、`suppression.empty`、`suppression.unknown-marker`、`rbs_extended.unsatisfied-conformance`、`effect.envelope-exceeded`、`effect.liskov-widened` |
| `info` | `flow.unreachable-clause`、`dump.type`、`suppression.unused`、`effect.unknown-label`、`effect.annotations-unchecked` |
| `off` | `call.self-undefined-method`、`static.value-use.void`、`plugin.api-surface` |

より細かい制御のために、`severity_overrides:`はルールID、ファミリー、または`plugin.<id>[.<rule>]`を`error`、`warning`、`info`、または`"off"`にマッピングします（YAMLのベアワード`off` / `on`は引用符で囲みます）。ルール単位のオーバーライドはファミリーのオーバーライドに勝ち、`plugin_loader.load-error` / `plugin_loader.runtime-error`は素の`load-error` / `runtime-error`にも応答します。

```yaml
severity_profile: balanced
severity_overrides:
  flow.always-truthy-condition: "off"
  call: warning
```

## 機械可読な出力（`--format json`）

`rigor check --format json`は構造化された診断を出力するため、コンシューマーは`message`をパースする代わりにフィールドで直接フィルタできます:

| フィールド | 存在 | 意味 |
| --- | --- | --- |
| `path` / `line` / `column` | 常時 | 位置（1始まり）。 |
| `severity` | 常時 | `error` / `warning` / `info`。 |
| `rule` | 常時（パース / 内部エラーでは`null`） | `family.rule` ID。 |
| `source_family` | 常時 | `builtin`、`rbs_extended`、`generated.*`、または`plugin.<id>`。 |
| `message` | 常時 | 人間可読なテキスト（プレゼンテーションであり契約（contract）ではない）。 |
| `receiver_type` | 該当するとき | 呼ばれたレシーバーの表示型。 |
| `method_name` | 該当するとき | 呼ばれた／定義されたメソッド名。 |
| `project_definition_site` | `call.undefined-method`モンキーパッチ | プロジェクト定義の`path:line`。 |
| `evidence_tier` | ティアを持つ組み込みルール | `high` / `medium` / `low`。 |
| `documentation_url` | 組み込みルール | このカタログへの安定したURL。 |

### カバレッジブロック（`--coverage`）

`rigor check --coverage`は、[`rigor coverage`](../02-cli-reference/#rigor-coverage)の`summary`に加えて`scan_files`（`precise_count`、`precise_ratio`、`dynamic_opaque_count`、`dynamic_opaque_ratio`、`expressions_typed`、`parse_errors`）を映したトップレベルの`coverage`オブジェクトを追加します（デフォルトではオフ; 2度目の精度パスを実行します）。テキストモードでは1行のサマリーを出力します。

クラス／メソッドごとの呼び出しの集約ビュー（リテラルレシーバーをそのクラスに畳み込んだもの）には、[`rigor triage`](../02-cli-reference/)を使用してください。

## 診断の抑制

最も狭いものから広いものまで、合成可能な3つのレイヤー:

1. **ソース内、1行:**末尾または行全体のコメントの最初の項目として`# rigor:disable <rules>`（`## rigor:disable`と`=begin`/`=end`ブロックは無視）。修飾ID、ファミリーワイルドカード（`call`、`flow`、`def`、`assert`、`dump`、`global`、`suppression`、`static`、`effect`、`pre-eval`）、`all`（組み込みのみ）、または`plugin.<id>[.<rule>]`（素のプラグインルール名は不可）を受け付けます。無効または遊休状態のマーカーは`suppression.unknown-rule`、`suppression.empty`、`suppression.unknown-marker`、または`suppression.unused`を発火します。
2. **ソース内、ファイル全体:**ファイル内の任意の場所に`# rigor:disable-file <rules>`（`all`ですべての組み込みルールを黙らせます）。
3. **プロジェクト全体（`disable:`）:**

```yaml
disable:
  - flow.dead-assignment
  - plugin.shoulda-matchers.unknown-column
  - plugin.rails-i18n
```

`disable: [all]`はすべての組み込みチェックルール（`effect.*`を含む）をオフにしますが、プラグイン診断や実行レベルの`.rigor.yml`行（`plugin_loader.*`、`dynamic.dependency-source.*`、`rbs.coverage.*`、`plugin_trust.*`、`pool-degraded`）には到達しません——これらは`"off"`に設定した`severity_overrides:`または[ベースライン](../06-baseline/)（baseline）で黙らせてください。パスエラーとパースエラーは抑制できません。既知のバックログには新しい発生が引き続き表面化するよう[ベースライン](../06-baseline/)を優先してください。
