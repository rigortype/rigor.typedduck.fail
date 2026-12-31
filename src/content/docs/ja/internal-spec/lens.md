---
title: "`rigor lens`出力: `lens/v0`、リビジョン1"
description: "rigortype/rigor docs/internal-spec/lens.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/lens.md"
sourcePath: "docs/internal-spec/lens.md"
sourceSha: "17c9ad9a21a7031c40963e5b2ce5de916ea43d97531370b8dc556b9decc1ac32"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-25T10:35:30+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **ドラフト、実験的**。`rigor lens`の拘束力のある仕様（[ADR-113](../../adr/113-rigor-lens/)）。`lens/v0`は凍結されていません: 破壊的変更は`revision`をバンプし、`lens/v1`が出荷されるまでこのコマンドとフラグは互換性保証の対象外です（[`docs/compatibility.md`](../../compatibility/)）。型文字列と診断の発火は契約の一部ではありません（ADR-50 § Decision 3）。

キーワードMUST、MUST NOT、SHOULD、およびMAYは[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)と同様に解釈されます。

## 計算

lensは対象に対する`rigor check`をマップとして表現したものです:

- セッションは`--incremental`であり、設定された`paths:`をルートとします（`rigor check --incremental`とスナップショットを共有）。
- 対象は解析対象セットに強制的に組み込まれ、lensプロセス内で解析されます;行は`check`ルールが読み取るのと同じシード済みスコープインデックスから計算されます。
- lensは各対象について、`rigor check --no-cache`が報告する診断（ベースラインフィルタ前）を報告しなければなりません（MUST）。宣言ファクト（サイト、メンバー、契約）は`check`と一致しなければなりません（MUST）。推論された型は`check`のものより狭くなります（§ Sites）。
- lensは実行結果スロットからは回答できません: コールドなlensはフル`check`のコストがかかり、ウォームなlensは対象の数に関わらず呼び出しごとに1回、エンジンのウォーム再チェック下限のコストがかかります。

## 呼び出し

```text
rigor lens [--format text|json] [--config FILE] [--workers N] FILE...
```

- 各`FILE`は作業ディレクトリに対して解決され、複数の対象は1回の実行を共有します。重複した対象（どの綴りであっても）は引数ごとに1つの`files`エントリーを生成します: 最初のものが答えを保持し、後続のものは`duplicate`となり、すべてのサイトキーを一意に保ちます。
- `--format json`は計算後に1つのJSONドキュメントをstdoutに書き出します;進捗とエラーはstderrに出力されます。textフォーマットのレイアウトはアンカートークン構文（§ Anchors）を除き契約ではありません。
- 終了ステータス（終了コード`2`はリビジョン1には存在しない曖昧なシンボルクエリ用に予約）:

  | ステータス | 意味 |
  | --- | --- |
  | `0` | 少なくとも1つの対象が`status: "ok"`。コードの診断が終了ステータスを変えることはない。 |
  | `1` | `status: "ok"`の対象がない。JSONドキュメントは引き続き書き出される。 |
  | `64` | 使用法エラー（対象なし、未知のフラグ、読み取れない設定）。ドキュメントは書き出されない。 |
  | `70` | 実行がクラッシュ（`CLI::FATAL_ERRORS`）。ドキュメントは書き出されない。単一対象の失敗は終了コード70ではなく`status: "failed"`を報告する。 |

## シリアライズ規約

- **ルート**。作業ディレクトリ。Rigorはそこで`sig/`、`Gemfile.lock`、`rbs_collection.lock.yaml`を自動検出し、設定されたパスはまず絶対パスに解決され、次にルートからの相対パスになります。
- **パス**は`/`セパレータを用いたルート相対です（ルート外のパスには`..`を使用）。パス、サイトキー、`context.digest`は作業ディレクトリに依存します: コンシューマーは別の作業ディレクトリのドキュメントを再利用してはなりません（MUST NOT）。計算された絶対パスがドキュメントに現れることはありません;`argument`は呼び出し元の入力をそのまま返します。
- **スパン**は`{start_line, start_column, end_line, end_column, start_offset, end_offset}`（Prismロケーション）です。行は1始まり;列とオフセットは改行正規化なしの0始まり・終端排他的**バイト**数です。
- **ダイジェスト**は正確なバイト列に対する`xxh3-64:<16 lowercase hex>`です。`context.digest`は不透明です（等価性比較のみ）。
- **フィールドの存在**。列挙されたすべてのフィールドはその種類のすべてのオブジェクトに存在します（空または非該当時は`null`または`[]`）。後のリビジョンで追加されるフィールドはここには存在しません;欠落したフィールドは空の答えではなくケイパビリティが利用不可であることを意味します。

## ドキュメント

```json
{
  "schema": "lens/v0",
  "revision": 1,
  "producer": { "name": "rigor", "version": "0.4.3", "engine_source": null },
  "context": { "...": "§ Context" },
  "capabilities": ["class", "module", "method", "attribute", "constant", "module_function", "builder", "alias", "body_return", "diagnostics", "inputs", "claims", "extrbs"],
  "files": [ { "...": "§ Files" } ],
  "members": [ { "...": "§ Members" } ],
  "claims": null
}
```

- `producer.engine_source`: チェックアウトから実行している場合はエンジンのソース識別子（`EngineSource.process_identity`）、インストール済みgemの場合は`null`、計算不能な場合は`"unknown"`。`version`が一致しても`engine_source`が異なるか`"unknown"`である場合は異なるエンジンを意味する可能性があります。
- `capabilities`: このリビジョンが出力する行の種類とオプションフィールド。コンシューマーは欠落したケイパビリティを空の答えとして扱ってはなりません（MUST NOT）。`extrbs`は`@extrbs`行がインライン契約の一部として読み取られることを示します（[#1073](https://github.com/rigortype/rigor/issues/1073)）;プロデューサー間で`contract`を比較するコンシューマーはその有無をコード変更として読み取ってはなりません（MUST NOT）。
- `claims`: `--claims`が渡されない限り`null`（[`lens-claims.md`](../lens-claims/)）。

## Context

| フィールド | 内容 |
| --- | --- |
| `config` | ルートからの相対的な設定ファイル、または`null`。 |
| `target_ruby` | パースされたRubyバージョン（設定された`target_ruby`または解決されたデフォルト）。 |
| `rbs_version` | ロードされた`rbs` gemバージョン（コア/stdlibシグネチャのソース）。 |
| `signature_roots` | ルート相対の有効なプロジェクトシグネチャルート。 |
| `signature_digest` | `signature_roots`配下のすべての`.rbs`ファイルに対するダイジェスト（相対パス順;読み取り不能ファイル—シンボリックリンクループ、ダングリングシンボリックリンク、ディレクトリ、読み取り権限なし—は`unreadable`を寄与）。 |
| `plugins` | マニフェストID別の`[{id, version}]`（`plugin:<id>`プロバナンスに一致）、`id`順でソート。バンドルプラグインはRigorのバージョンを報告;その他は定義gemのバージョンまたは`null`を報告。対象が読み込まれなかった場合は`[]`。 |
| `lockfiles` | 解決されたBundlerおよび`rbs collection`ロックファイルの`[{path, digest}]`（存在する場合）。 |
| `digest` | 他のすべての`context`フィールドに対するダイジェスト。 |

## Files

リクエストされた対象ごとにリクエスト順で1エントリー。

| フィールド | 内容 |
| --- | --- |
| `argument` | 呼び出し元が渡した対象。 |
| `path` | ルート相対パス、またはファイルに解決されない場合は`null`。 |
| `status` | `ok`、`not_found`（欠落または非通常ファイル）、`not_ruby`（`.rb`でない、ビューテンプレートを含む）、`outside_project`（`paths:`外または`exclude:`一致）、`duplicate`（先の引数と同じファイル、`reason`で名指し）、`parse_error`、または`failed`。 |
| `reason` | 人間が読めるメッセージ、または`ok`の場合は`null`。`failed`では読み取りエラーを名指し（`check`の答えやスナップショットは変えない）。 |
| `digest` | 読み取られた正確なバイト列に対するファイルダイジェスト（散文を含む）。`ok`または`parse_error`でない限り`null`。 |
| `complete` | `omissions`が空なら`true`、そうでなければ`false`。`ok`でない限り`null`。 |
| `omissions` | § Omissions。`ok`でない限り`null`。 |
| `sites` | ファイル順の§ Sites。`ok`でない限り`null`。 |
| `diagnostics` | `rigor check --format json`に一致する`[{rule, severity, message, line, column}]`（1始まりの`line`と`column`、`check`の順序）。`ok`および`parse_error`で存在し、それ以外は`null`。 |
| `inputs` | この対象がファクトを読み取った他のプロジェクトRubyファイルの`[{path, digest}]`（インクリメンタル依存関係レコードから取得）、`path`順;`ok`でない限り`null`。不完全（`context`がカバーするシグネチャ、gem、プラグインを除外）: 変化のない`inputs`リストを対象ファクトが変化していない証明として扱ってはなりません（MUST NOT）。 |

### リビジョン1の種類

宣言がフォールバックとして隣接するサイトに紐付けられることはありません。

- **サイト（`class`、`module`、`method`、`attribute`、`constant`、`builder`、`alias`、`module_function`）:**
  - `class`および`module`本体。
  - `method`: `def name`、`def self.name`、`class << self`内の`def`、およびトップレベル`def`（オーナー`Object`、スコープ`instance`、可視性`private`）。
  - `attribute`: クラス/モジュール本体に直接書かれた`attr_reader`、`attr_writer`、`attr_accessor`の各名前。「直接」には可視性ラッパー（`private def x`、`private attr_reader :x`）および`Struct.new(…)` / `Data.define(…)`クラスの本体が含まれます。
  - `constant`（ケイパビリティ`constant`）: 名前空間本体またはトップレベルに直接書かれた（ブロック、メソッド、ビルダーブロック、または`class << self`内ではない）`X = value`（`Foo::X =`や`::X =`ではなく素の定数名）。オーナーは囲む名前空間（トップレベルでは`Object`）;`value`はスロット（§ Sites）です。
  - `builder`（ケイパビリティ`builder`）: `Foo = Data.define(:a, …)`および`Foo = Struct.new(:a, …)`（オプションで末尾に`keyword_init:`のみ）、名前空間本体に直接（ブロック、メソッド、ビルダーブロック、または`class << self`内ではなく）通常の定数代入として書かれ、一意で有効なシンボルフィールド名（`=`で終わらない）を持つもの。代入をスパンとする`class`サイト（`builder: "data" | "struct"`）を出力します;各フィールドはその名前をスパンとする`attribute`サイト（`Data`なら`reader`、`Struct`なら`accessor`、`public`; `initialize_copy`などRubyが強制的にprivateにする名前は`Data`では`private`、ライターがpublicのままの`Struct`では`null`）であり、唯一の契約コメントは複数行呼び出しの独立した行に続く末尾の`#:`です（§ Anchors）。そのブロックはメソッドのためのクラス本体として読み取られます（`class_eval`）;ブロック内のクラス/モジュール/定数や`class << self`はRubyではレキシカル/特異クラスのままとなり省略になります。
  - `alias`（ケイパビリティ`alias`）: クラス、モジュール、またはビルダー本体の直接文としての2つのリテラル名を持つ`alias new old`または`alias_method :new, :old`（可視性でラップされておらず、制御フロー配下になく、ブロック/メソッド/`class << self`/トップレベルになく、裸の`module_function`が有効でない間）。`new`という名前の`method`サイト（`scope: "instance"`、`alias_of: "old"`）を出力します。
  - `module_function`（ケイパビリティ`module_function`）: モジュール本体内で裸の`module_function`の後に直接書かれた`def`（`module_function: true`）。
- **省略（Omissions）:**
  - `constant`: `||=`、`&&=`、演算子書き込み、多重代入、`for`/`rescue =>`ターゲット、パス書き込み（`Foo::X =`、`::X =`、`self::X =`）、またはブロック/メソッド/ビルダーブロック/`class << self`内の書き込み。
  - `data_class` / `struct_class`: 非モデル化の`Data.define`/`Struct.new`形式（複合書き込み、非シンボル/非リテラルフィールド、`Struct.new("Name", …)`、余分なkwargs、重複/拒否フィールド、`&block`、またはブロック/メソッド/ビルダー/`class << self`内へのネスト）およびそのブロック内のすべてのメンバー。
  - `alias`: 計算/式展開された名前、ブロック付き`alias_method`、可視性ラップ、制御フロー配下、またはブロック/メソッド/`class << self`/トップレベル/有効な`module_function`内。
  - `define_method`; `self`以外のレシーバーを持つ`def`;ブロック内の任意の宣言;`class << obj`（`self`を除く）;`refine`ブロックとその内部すべて;プラグインが合成したメンバー（`capabilities`に`plugin`なし）。
  - `module_function`: 裸の`private`/`public`/`protected`が後に続いた後の裸の`module_function`以降の`def`（Rubyはモードを終了するが`check`はしない）;モード有効中に制御フロー配下にある`def`;制御フロー内の裸の`module_function`以降または切り替え後の2つ目の裸の`module_function`以降のすべての`def`;モード有効中に可視性ラップされた`def`;クラス内のあらゆる`module_function`;および名前付き形式（`module_function :x`、`module_function %i[x]`、`module_function def x`、非リテラル引数）。名前付き形式は両側で`visibility: null`となり、プロジェクト定義として数えられるため、それらのメンバーは`contested`になります。

### Omissions

`[{kind, owner, scope, name, span, reason}]`。`owner`と`scope`が設定され`name: null`の省略（`module_function(*NAMES)`）は、その`(owner, scope)`のすべてのメンバーのプロジェクト定義として数えられます。

- `kind`: `class`、`module`、`method`、`attribute`（ブロック内の場合;`method`は非`self`レシーバーの場合も）、`singleton_class`（`class << obj`）、`constant`、`data_class`、`struct_class`、`alias`、`define_method`、`module_function`、`refine`。
- `owner`と`scope`: Rigorが対象メンバーを判別できる場合に設定（`class Foo`内の`alias_method :b, :a` → `Foo` / `instance` / `b`）、そうでなければ`null`。
- `reason`: `unsupported_kind`。

## Sites

リクエストされたファイル内の1つのソース宣言。

| フィールド | 内容 |
| --- | --- |
| `key` | `<path>:<start_offset>-<end_offset>:<ordinal>`。ドキュメント内で一意;編集をまたいで不安定。 |
| `kind` | `class`、`module`、`method`、`attribute`、または`constant`。 |
| `name` | `class`/`module`/`constant`では修飾名;`method`ではメソッド名;`attribute`では記述された属性名（`name=`ではなく`name`）。 |
| `owner` | `method`/`attribute`/`constant`の修飾オーナークラス/モジュール;`class`/`module`では`null`。 |
| `scope` | `method`/`attribute`では`instance`または`singleton`;それ以外は`null`。 |
| `attribute` | `attribute`では`reader`、`writer`、または`accessor`;それ以外は`null`。 |
| `members` | 定義されるメンバー名（`method`では`[name]`、`attribute`では`name`および/または`name=`）;それ以外は`[]`。 |
| `builder` | ビルダー`class`サイトでは`"data"`または`"struct"`;それ以外は`null`。 |
| `alias_of` | エイリアス`method`サイトでは記述された元の名前（`old`）;それ以外は`null`。 |
| `value` | `constant`ではスロット（§ Slots）;それ以外は`null`。下記のルールを参照。 |
| `module_function` | モジュール関数では`true`（`scope: "instance"`、`visibility: "private"`、instanceとsingleton両方のメンバー配下にリストされる）;それ以外は`false`。 |
| `ordinal` | 1つのスパンを共有するサイト間での0始まりインデックス（`attr_reader :a, :b` → `0`、`1`）;それ以外は`0`。 |
| `span` | 宣言ノードスパン。 |
| `contract_span` | 最初から最後の契約コメントまでのスパン（§ Anchorsステップ1–2）、または`null`。 |
| `anchor` | § Anchors。 |
| `visibility` | `public`、`protected`、`private`、または`null`。下記のルールを参照。 |
| `contract` | `"inline"`または`null`。下記のルールを参照。 |
| `params`, `block` | `method`では記述された通りのパラメータ/ブロック形状（すべての`type`は`null`）。エイリアスは、ファイル内でその上にあるちょうど1つのサイトが`owner`に対して`old`を定義し、それが`def`（またはコピーするエイリアス）であり、かつ`old`を名指す省略がない場合にのみ元のものをコピー;それ以外は`null`。他の種類では`null`。 |
| `body_return` | `method`では宣言済み/未知パラメータで`check`のシード済みインデックスに対して呼び出しを解決した本体戻り値のスロット（§ Slots）。本体なし`def`は`nil`を返し;`initialize`は`void`。エイリアスはどちらかの名前が`initialize`でない限り`params`ルールで元のものをコピー（`initialize`の場合は`unavailable`/`not_computed`）。それ以外は`unavailable`（`not_computed`）。他の種類では`null`。 |

**サイトフィールドのルール:**

- **`value`（定数）:**別ファイルからその定数に対して`check`が読み取る型（代入ごとではなく定数ごと;定義ファイルのリーダーはより狭いリテラルやミューテート時は`untyped`を見ることがある）:
  1. プロジェクトソースがその値を公開している場合、`check`はすべての書き込みをjoinし（ミューテートされていれば拡大）プロバナンス`inferred`で読み取ります（`10`、`["a", "b"]`、`dynamic`）。
  2. そうでなくRBS宣言がそれを名指している場合、宣言された型とプロバナンス（`sig`、`library`、またはサイトの唯一の契約コメントが代入上の末尾`#:`である場合は`inline`）。インライン宣言はそれを定義したファイルでのみ適用されます（2つ目のファイルのサイトは`unavailable`）。デフォルト化された`rbs-inline`定数宣言はリテラル型（推論された通りに綴られ、`[]` → `Array[untyped]`、非リテラル → `dynamic`）をプロバナンス`inferred`で読み取ります。
  3. それ以外は`not_computed`を伴う`unavailable`（`Class.new(…)` / `Module.new`書き込みや読み取り不能な宣言を含む）。
- **`visibility`:**
  - `method` / `attribute`: このファイルの可視性呼び出しから。エイリアスはエイリアス時点での元の可視性（その上で`old`を定義する最後のサイト、または該当なし・省略が`old`を名指す場合は`null`）を取ります;後の`private :new`は改訂し、`private :old`はしません。`initialize`、`initialize_copy`、`initialize_clone`、`initialize_dup`、または`respond_to_missing?`という名前のインスタンス`def`/エイリアスは、ラップするまたは後の`public`で改訂されない限り`private`です（そのようなメンバーを持つ属性は`null`）。それ以外は: ラップする`private def x`、なければ実行中のデフォルト（本体に直接書かれた`private`/`protected`/`public`）であり、直接の`private :x` / `private %i[x y]` / `private_class_method :x`で改訂されます。クラスのデフォルトは`def self.x`を無視します;トップレベル`def`は`private`です。次の場合は`null`: `if`/`begin`/ブロック配下の裸の切り替え;本体に直接書かれていない名前付き呼び出し;非リテラル引数（`private *NAMES`）;`private def self.x`;または名前付き呼び出しで部分的にしかカバーされない属性。
  - `constant`: `public`、または直接の`private_constant :X`の後は`private`（非直接または非リテラル引数なら`null`）。再代入は前の可視性を維持します。`class << self`やビルダーブロック内の`private_constant`はそのクラスを対象とし、これらの定数は対象外です。他のファイルは読み取られません。
  - `class` / `module`: `null`。
- **`contract`:**サイトが契約コメント（`@extrbs`を含む、[#1073](https://github.com/rigortype/rigor/issues/1073)）を持ち、**かつ**それが定義するメンバーがこのファイル由来のデフォルト化されていない（`inferred-signature`）インライン宣言を持つ場合は`"inline"`;それ以外は`null`。1つのファイル内のそのような複数サイトはすべて`"inline"`になります。`sig/`およびライブラリ契約はサイトではなくメンバーに属します。他の部分がデフォルト化された宣言上の注釈付きブロックはサイトを`"inline"`にはしません。

## Members

リクエストされたファイル内のサイトによって定義された1つの`(owner, scope, name)`で、`(owner, scope, name)`順にソートされます。`attr_accessor :a`は`a`と`a=`を定義し、`module_function`サイトは`(owner, instance, name)`と`(owner, singleton, name)`を定義します。シングルトンコピーでは、`visibility`は`public`（直接の`private_class_method :name`や`class << self`の`private :name`で改訂、非直接呼び出しでは`null`）、`return`は本体が`self`、`super`、ivar/cvarを読み取るかオーナーを名指す型を返す場合（その場合は`unavailable` / `not_computed`）を除き`body_return`です。

| フィールド | 内容 |
| --- | --- |
| `owner`, `scope`, `name` | `name`はRubyメソッド名（ライターでは`a=`）。 |
| `kind` | `method`または`attribute`。 |
| `visibility` | サイトの共通`visibility`、またはいずれかが`null`・異なる場合は`null`。 |
| `sites` | リクエストされたファイル内の定義サイトのキー。 |
| `also_defined_at` | リクエストされたファイル外の他のすべてのプロジェクト定義（あらゆる種類）の`[{path, line}]`、`path`順。発見が行を記録しなかった場合`line`は`null`（`attr_*`、`define_method`）;エイリアスではエイリアス元の`def`を指す。 |
| `basis` | `contract`、`single_site`、または`contested`（下記参照）。 |
| `overloads` | `[{rbs, params, block, return}]`（下記参照）。 |

**プロジェクト定義** = `sites` + リクエストされたファイル内の一致する省略 + `also_defined_at`（`Object` `instance`ではトップレベル`def`を含む）。

- **`basis`:**
  - `contract`: 自身のクラス用に宣言され（`sig/`、インライン、プラグインシグネチャ、またはライブラリ）、デフォルト化されたインライン宣言ではない。
  - `single_site`: 契約がなく、プロジェクト定義がちょうど1つ（それがサイトである）。
  - `contested`: 契約がなく、プロジェクト定義が2つ以上;推論されたスロットは`unavailable`（`contested`）となり、各サイトは自身の`body_return`を保持します。
- **デフォルト化されたインライン宣言**（マジックコメントではなく`rbs-inline`マークをキーとする）:
  - `rigor:v1:inferred-signature`: アノテーションなし（多くてもブロックのみ）;契約ではなく、`basis`はプロジェクト定義に従います。
  - `rigor:v1:inferred-return`: 著者記述のパラメータ、デフォルト化された戻り値。`basis`は`contract`; `untyped`パラメータは`unavailable`（`not_computed`）;戻り値は推論（`single_site`）または`unavailable`（`contested`）。
- **Overloads:**
  - `contract`は宣言されたメソッド型ごとに1つのオーバーロードを持ちます;`single_site`はサイトのパラメータから1つ持ちます;`contested`は`[]`です。
  - `single_site`エイリアスは、元のメンバーに契約がなくかつプロジェクト定義が1つ（エイリアスチェーンを通じて）である場合にのみ、エイリアス元`def`のオーバーロード/戻り値をコピーします;それ以外は`params: null`、`return: unavailable`（`not_computed`）。デフォルト化された宣言に対するRBS `alias`はマークを持たず`contract`になります。
  - `single_site` `attribute`は`unavailable`（`not_computed`）スロットを持つ1つのオーバーロードを持ちます（リーダー: 0パラメータ;ライター: 1つの無名`required`パラメータ）。
  - `params`: `[{name, kind, type}]`（`kind`: `required`、`optional`、`rest`、`post`、`keyreq`、`key`、`keyrest`;無名なら`name`は`null`; `type`はスロット）。未宣言パラメータ → `dynamic`（`provenance: "inferred"`、`cause: "inferred_return_untyped"`）。`...` / `(?)`または読み取り不能な契約では`null`（その`return`は`not_computed`または`definition_build_failed`を伴う`unavailable`）。
  - `block`: `{required, type}`（`type`は波括弧内のブロックのRBS関数型（例: `(::Integer) -> void`）を持つスロット）、または宣言・検出なしなら`null`（契約なしで`&blk`または非ネスト`yield` → `{required: false, type: <dynamic>}`）。アノテーション付きブロック（`# @rbs &block: …`）を持つ`inferred-signature`メンバーはその宣言されたブロック（`provenance: "inline"`）を取り、パラメータ/戻り値は推論のまま、サイト`contract: null`となります。デフォルト化された`?{ (?) -> untyped }`ブロックが宣言済みとして読まれることはありません。
  - `return`: スロット。
  - `rbs`: 先頭に著者記述の`%a{rigor:v1:…}`アノテーションを置いた`sig-gen`綴り、またはいずれかのスロットが`unavailable`なら`null`。

## Slots

| `state` | フィールド | 意味 |
| --- | --- | --- |
| `typed` | `type`, `provenance`, `path`, `from_site` | 解決された型。 |
| `dynamic` | `type: "untyped"`, `provenance`, `path`, `from_site`, `cause` | 実効的な型は`untyped`。`cause`はADR-75の原因（`explicit_untyped`、`inferred_return_untyped`、`external_gem_without_rbs`、`framework_dsl_boundary`、`analyzer_budget_cutoff`、`unsupported_syntax`、`untracked_loop_exit`）または`null`。 |
| `unavailable` | `reason` | `contested`、`not_computed`、または`definition_build_failed`。決して`untyped`とは綴られない。 |

- **綴り:**推論された`type`は`sig-gen` RBS（消去型、精緻化済み、エイリアス畳み込み済み）を使用します。契約`type`は絶対名（`::Integer`）を用いた環境綴りを使用します。リファインメントはその消去型として読まれます。
- **`provenance`:** `sig`（プロジェクトsigルート;`path`設定）、`inline`（`virtual:rbs-inline:…`または`@extrbs`）、`inferred`、`plugin:<id>`（その他の`virtual:<id>:…`またはプラグイン`signature_paths:`）、または`library`（gem、`rbs collection`、stdlib、コア）。分類不能なキャッシュ済みバッファ（`<cached>`、空）は`unavailable`（`not_computed`）になります。`extrbs`は予約済みであり出力されません。
- `path`は`sig`のときのみ設定されます（それ以外は`null`）。`from_site`は`inferred`メンバースロットに設定されます（`body_return`では`null`）。

共有フィクスチャ: `spec/integration/fixtures/lens/project/`および`spec/integration/fixtures/lens/expected.json`。

## Anchors

`anchor`は`<line>:<hash>`です: ハッシュ対象マテリアルの1始まりの最初の行と、4桁の小文字16進数としてのxxh3-64の下位16ビット（`Hashing::XXH3.anchor_hash`）。スパンを共有するサイトはアンカーを共有します（`ordinal`で区別）。トークン構文`<decimal line>:<4 hex>`はtextおよびJSONで安定しています。

**契約コメント**とは、`#:`、`#[`、または`#\s*@rbs\b` / `#\s*@extrbs\b`で始まるインラインコメント（`=begin`を除く）です（`#:nodoc:`のようなRDoc `#:word:`ディレクティブは除く）。

ファイルバイト列からのハッシュ対象マテリアル:

1. **先行する契約コメント:**宣言の1つ上の行からコメントのみの連続行を遡ります（空行/コード行で停止）。契約コメントに加えて、保持された`@rbs`/`@extrbs`行（またはその継続行）の直下にあり`#`以降のインデントがその`@rbs`/`@extrbs`行を超える継続行を保持します。散文やマジックコメントは無視します。
2. **末尾の契約コメント:**宣言の最終行で宣言終了後にある`#:`コメント（`contract_span`にカウントされます）。
3. **マテリアル:**ステップ1の各行の`#`から行末（`\n`/`\r\n`なし）+ `\n`、次に宣言バイト列`[start_offset, end_offset)`、次に（ステップ2が一致した場合）`\n` + 行末までの末尾コメント。

ビルダーフィールドは先行コメントを持たず（それらは定数に属する）、代入の最初の行にない場合にのみ末尾の`#:`をカウントします（最後のフィールド行の閉じ`)`の後の`#:`はRuby/`check`が無視してもそのフィールドのスパン/アンカーにカウントされます）。`class`/`module`/`def`では宣言バイト列が本体全体をカバーするため、本体散文の編集はアンカーを動かしますが、先行散文の編集は動かしません。いかなる編集でも`digest`が変化するため、コンシューマーは`digest`が変化するたびに現在のファイル上で再紐付けしなければなりません（MUST）。

## リビジョン1に含まれないもの

名前付き型参照、継承されたメンバー、シンボルクエリ、プラグインが合成したメンバー、独立した`@extrbs`プロバナンス、推論されたリファインメント、エフェクトラベル、ソース本体、および呼び出し元。ドキュメントの主張チェック（`--claims`）は[`lens-claims.md`](../lens-claims/)で仕様化されています。
