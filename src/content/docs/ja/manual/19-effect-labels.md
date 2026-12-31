---
title: "エフェクトラベル — コードが何を「する」か"
description: "rigortype/rigor docs/manual/19-effect-labels.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/19-effect-labels.md"
sourcePath: "docs/manual/19-effect-labels.md"
sourceSha: "9b6a80e9d4016eb983c2379c9c253b84dfc2097fc4a1c2441e8e4beea75b399d"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-31T04:54:05+09:00"
translationStatus: "translated"
sidebar:
  order: 9019
---

Rigorの通常の問いは、メソッドが何を**返す**かです。エフェクトラベル（effect label）は、メソッドが何を**する**か——ソケットを開くか、時計を読むか、データベースに書き込むか——に答えます。

コマンドリファレンスは[CLIリファレンス](../02-cli-reference/#rigor-effects)に、設定キーは[設定 § エフェクトラベル](../03-configuration/#effect-labels)にあります。この章ではワークフロー——ラベルとは何か、出力の読み方、そして3つのサーフェスを採用する順序——を扱います。

## 3つのサーフェス、1回の収集パス

Rigorはエフェクトを実行ごとに一度収集し、3つの方法で公開します:

| サーフェス | コマンド | 答える問い | 失敗しうるか？ |
| --- | --- | --- | --- |
| **レポート** | `rigor effects` | 「すべてのメソッドは、いま何をするか？」 | 見つけた内容では決して失敗しない — サポートされていない`target_ruby`では1で終了 |
| **スナップショット** | `rigor effects update` / `check` / `diff` / `explain` | 「最後に合意してから何が変わったか？」 | `check`は**あらゆる**ドリフトで1で終了 |
| **宣言された境界** | `.rigor.yml`の`effects.envelopes:`、シグネチャ内の`%a{pure}` / `%a{rigor:v1:effect …}` | 「このメソッド自身のコードは、してよいと述べたことを超えたか？」 | `rigor check`の診断、**証明済み**ラベルに対してのみ |

レポートは読むためのもの、スナップショットはレビューするためのもの（`db/schema.rb`のように、差分がアーティファクトになるコミット済みファイル）、そして宣言された境界は`rigor check`によって強制される契約（contract）です。この順序で採用してください;それぞれは次がなくても有用です。

## ラベルの語彙

ラベルは小文字のセグメントのドットパスです（`io`、`io.network.http`、`writes-this.memo`）。境界は名指されたラベルの**下**にあるすべてを認め（`io`は`io.db.read`をカバーし、逆は不可）、セグメント全体で判定します（`io`が`iota`をカバーすることはありません）。引退したv1の綴り（`mutate.*`、`nondet.*`、`global.*`、`io.fs.*`、`io.net.*`）は代替とともに`effect.unknown-label`をトリガーします; [`effect-labels.md` § Vocabulary evolution](../../type-specification/effect-labels/#vocabulary-evolution)を参照してください。

| ルート | ラベル | 意味 |
| --- | --- | --- |
| `io` | `io`, `io.db`, `io.db.read`, `io.db.write`, `io.db.transaction`, `io.files`, `io.files.read`, `io.files.write`, `io.network`, `io.network.http`, `io.input`, `io.output`, `io.output.stdout`, `io.output.stderr`, `io.output.buffer`, `io.process.ipc`, `io.process`, `io.process.signal` | プロセスの外にある何かとやり取りする |
| `writes-this` | `writes-this`, `writes-this.memo` | `self`のivarまたは属性ライターを変更する（`.memo`は`@x \|\|= …`） |
| `writes-args` | `writes-args` | 引数として渡されたオブジェクトを変更する |
| `writes-global` | `writes-global`, `writes-global.headers`, `writes-global.cwd`, `writes-global.encoding`, `writes-global.env`, `writes-global.locale`, `writes-global.session`, `writes-global.timezone` | クラスレベル、プロセス全体、またはリクエストスコープの状態を変更する |
| `reads-global` | `reads-global`, `reads-global.cwd`, `reads-global.encoding`, `reads-global.env`, `reads-global.locale`, `reads-global.session`, `reads-global.timezone` | その状態を読む（`ENV`、`Dir.pwd`、クラス変数など） |
| `nondeterministic` | `nondeterministic`, `nondeterministic.random`, `nondeterministic.time` | 同一の実行間で異なるものを読む |
| `sleep` | `sleep` | スレッドを一時停止する（`Kernel#sleep`） |
| `exit` | `exit` | プロセスを終了させうる（`exit`、`abort`） |
| `ffi` | `ffi` | FFI境界を通じて外へ呼び出す |
| 意味 | `telemetry`, `email.send`, `job.enqueue`, `cache.read`, `cache.write` | トランスポートではなくアプリケーションレベルの意味 |
| `failure` | `failure`, `failure.environment`, `failure.input`, `failure.resource` | [Steins](https://github.com/rigortype/steins)ポリシー向けの互換ラベル（Rigorでは空虚に満たされる） |

主なルール:

- **フレーム所有の書き込みはラベルを持ちません**。同じメソッド内で確保され決して外に出ないオブジェクトを変更しても（`Foo.new`の`initialize`内の`@x = …`を含む）、ラベルは生成されません。
- **メモ化リーダーはエンベロープの下で純粋のまま保たれます**。`@x ||= expr`（または`@x = expr unless @x`）は`writes-this.memo`を生成し、`@x`が他の場所で変更されたり状態フラグ（`@closed ||= true`）であったりしない限り、`%a{pure}`を含むすべてのエンベロープがこれを許容します。`expr`自体のエフェクトは引き続き数えられます。
- **プラグインと設定はルートを追加します**。Railsプラグインは`rails.*`を登録します;プロジェクトは[`effects.labels:`](../03-configuration/#effect-labels)でカスタムルートを追加できます。

`rigor effects --list-labels`を実行すると、コードを解析せずに登録済みのすべてのラベルを即座に出力できます。規範的な仕様は <https://rigor.typedduck.fail/type-specification/effect-labels/> にあります。

## オンにする

**v0.5.0**以降、エフェクト収集は既定でオンです（`effects: {}`）。収集は観測的（observational）であり、通常の`rigor check`診断を変更することはありません;あなたが宣言した境界のみが指摘を生みます。プラグインのないプロジェクトでは、実時間が約8%、ピークメモリが約9%増えます（Mastodon CI測定; ADR-103 § WD19）。オプトアウトするには:

```yaml
effects: false
```

オプトアウトしても、`rigor effects`は暗黙の空ブロックの下で引き続き実行されます。LSPは`effects: { lsp: true }`が設定されない限りエフェクトを収集しません。

## 証明vs宣言（`≤`）レーン

Rigorは**証明した**ものと、プラグインや設定が**宣言した**ものを分離します:

- **証明レーン**（`≤`の左）: Rigorがあなたのコードと呼び出しグラフを読んで確立したエフェクト（`writes-*`、`reads-global`、`io.files.*`、`io.network`、`nondeterministic.*`、`exit`）。**宣言された境界を失敗させられるのは証明ラベルのみ**です（`rigor check`の診断）。
- **宣言レーン**（`≤ [...]`）: Rigorが読まずに信頼するソースからの主張 — バンドル済みプラグイン（`io.db.*`、`cache.*`、`telemetry`、`email.send`、`job.enqueue`、`rails.*`）およびあなたの[`effects.attribution:`](../03-configuration/#effect-labels)表。どちらのレーンも呼び出しエッジに沿って推移的に伝播しますが、宣言ラベルが境界を失敗させることはありません（プラグインのアップグレードでビルド失敗が製造されないようにするため）。

この分割により、各ポリシーをどこで強制するかが決まります:

| ポリシー | 強制手段 | 理由 |
| --- | --- | --- |
| 「このメソッドは計算のみ行う」（`writes-*`、`io.files.*`、`nondeterministic.*`、`exit`） | 宣言された境界（`effects.envelopes:` / `%a{pure}`） | あなた自身のコードから証明されるため、境界が発火する |
| 「この層はDB／キャッシュ／メーラー／キューに触れてはならない」 | コミットされたスナップショット + `rigor effects check` | プラグインが宣言したラベルは`≤`レーンに置かれ、`≤+`スナップショットドリフトとして強制される |

設計の根拠については[ADR-103](../../adr/103-effect-labels/) § WD17を参照してください。

## レポート

```sh
rigor effects
```

Railsアプリケーション（6つのRailsプラグインを有効にしたRedmineなど）では、動的ディスパッチにより未解決の呼び出しが残るため、出力行のほとんど（約90%）が` …?`で終わります;それは正常です。

```
IssuesController#create: [io, reads-global, writes-args, writes-global, writes-this] ≤ [email.send, io.output.buffer, job.enqueue, rails.flash.write, rails.i18n.translate, rails.response.write, reads-global.locale, writes-global.headers, writes-global.session] …? (21 reasons, --why)
──
2730 of 4683 units printed; 1953 omitted (--full)
2183 carry a proven label · 1555 carry a declared (≤) one · 262 are exhaustive
```

- **キー:** `Owner#instance_method`または`Owner.singleton_method`（ソート済み）。
- **証明レーン & `≤`宣言レーン:** [証明vs宣言（`≤`）レーン](#証明-vs-宣言レーン)を参照。
- **` …?`:**未解決の呼び出しが存在する;`--why`は理由とプラグイン帰属行を展開する。
- **省略される行:**どちらのレーンにもラベルを持たないメソッドは既定で省略される（`--full`で含める）。

`rigor effects --pure`を実行すると、ラベルを証明せず`≤`の主張も持たないメソッド——あなたの`%a{pure}`候補——を一覧表示します。`.rigor.yml`に明示的な`effects:`ブロックがあれば、`rigor sig-gen`はクリーンで網羅的なメソッドに`%a{pure}`（および`--effect-envelopes`ラベル）を出力できます;[ハンドブック第11章](../../handbook/11-sig-gen/#エフェクトアノテーションの出力)を参照してください。

### レポートをフィルタする

- **ラベルで:** `rigor effects --label io.network`は、両方のレーンにわたってラベルとその子を選択します。
- **パスで:** `rigor effects app/controllers/issues_controller.rb`は、プロジェクト全体の推移的解析の後に出力をフィルタします（stderrに注記を出力）。
- **件数 / JSONで:** `--limit N`は行数を制限し、`--format=json`は構造化された出力を返します。

## 直接と推移的

スナップショットは各メソッドを2つのビューに分割します:

```yaml
methods:
  "IssuesController#create":
    effects: []
    declared: ["io.output.buffer", "rails.flash.write", "rails.response.write", "writes-global.headers", "writes-global.session"]
    exhaustive: false

reach:
  "IssuesController#create":
    effects: ["reads-global", "writes-global", "writes-this"]
    declared: ["io.output.buffer", "rails.flash.write", "rails.i18n.translate", "rails.response.write", "reads-global.locale", "writes-global.headers", "writes-global.session"]
    exhaustive: false
```

- `methods:`は**直接**の本体サマリー（ブロックリテラルとカタログ化された呼び出しを含み、呼び出し先は除く）——その差分はそれを変更したPRを直接指します。
- `reach:`は**推移的**なフットプリント（`rigor effects`に一致）——エントリーポイントでの影響範囲を示します。

## スナップショット

```sh
rigor effects update
```

`.rigor-effects.yml`をコミットしてください。ヘッダーが`schema`、`rigor`、`vocabulary`、および`config_digest`を固定するため、アップグレードやポリシーの編集は明示的な再生成差分として現れます:

```yaml
# .rigor-effects.yml — generated by `rigor effects update`. Commit it; review its diff.
schema: 2
rigor: "0.3.5"
vocabulary: 2
config_digest: "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a"
methods:
  "Change#init_path":
    effects: ["writes-this"]
```

`unresolved:`はカウントのみを記録します（アップグレードで揺れる原因は記録しません）;原因を調べるには`rigor effects explain`を実行してください。自明なエントリーや合成されたエントリーを含めるには`--full`を渡します。

### `reach:`とエントリーポイントのプリセット

`effects.snapshot.reach:`は空から始まるため、プラグインの変更時にスナップショットが暗黙にずれることはありません。globまたはプラグインが登録したプリセットを設定してください:

```yaml
effects:
  snapshot:
    reach: [rails-controllers]
```

| プリセット | 登録するプラグイン | カバー範囲 |
| --- | --- | --- |
| `rails` | `rigor-railties` | `app/controllers/**`, `app/jobs/**`, `app/mailers/**`, `app/channels/**` |
| `rails-controllers` | `rigor-actionpack` | `app/controllers/**/*.rb` |
| `rails-jobs` | `rigor-activejob` | `app/jobs/**/*.rb` |
| `rails-mailers` | `rigor-actionmailer` | `app/mailers/**/*.rb` |
| `rails-channels` | `rigor-actioncable` | `app/channels/**/*.rb` |

## レビューループ

変更によって新しいエフェクト（例: モデルでの監査ログ書き込み）が導入されると、`rigor effects check`は`1`で終了します:

```
Effect drift against .rigor-effects.yml:

methods:
  Change#init_path  + io.files.write  (app/models/change.rb:41)
  Change#init_path  + nondeterministic.time  (app/models/change.rb:41)
  Change#init_path  exhaustive → not  (app/models/change.rb:41)

Run `rigor effects explain` to see what caused this, and `rigor effects update` to accept it.
```

`+`/`-`は証明レーンの変更、`≤+`/`≤-`は宣言レーンの変更、`materialised`は宣言ラベルが証明済みになったこと、`exhaustive → not`はメソッドがRigorの解決できない、または評価しなかった呼び出しを持つようになったこと、`+symbol`/`-symbol`は追加／削除されたメソッドを示します。

`rigor effects explain`（またはリーチと直接の原因を見るには`--symbol KEY`）を実行してから、`rigor effects update`を実行し、更新されたスナップショットをコード変更と一緒にコミットしてください。`rigor effects diff`は同じ比較を出力し、それでゲートすることは決してありません: 何を見つけても`0`で終了し、`1`になるのはサポートされていない`target_ruby`のときだけです。

## CIでは

[Rigor CIジョブ](../11-ci/)の`rigor check`の後に`rigor effects check`を追加します:

```yaml
# .github/workflows/rigor.yml
      - run: gem install rigortype -v 0.5.1
      - run: rigor check
      - run: rigor effects check
```

| 状況 | `effects check`の終了コード |
| --- | --- |
| スナップショットが一致 | `0` |
| `gate: symmetric`（既定）の下でのあらゆるドリフト | `1` |
| `gate: additions`の下での増加のみ | 追加時は`1`、削除時は`0` |
| 差分が`effects.tolerated:`内に限定 | `0`（`--strict-tolerated`では`1`） |
| `.rigor-effects.yml`が欠落 | `1` |

ブランチレベルのドリフトを報告するには`rigor effects diff --baseline <(git show origin/main:.rigor-effects.yml)`を、許容されたラベルを監査するにはスケジュールされた非ゲートジョブで`--no-tolerated-effects`を使用してください。

## メソッドが何をしてよいかを宣言する

宣言された境界は、`rigor check`の診断を生成する唯一のサーフェスです。`rigor effects`を読んだ後で採用してください。

### 規約によるエンベロープ

`.rigor.yml`で`match:`（ファイルパスglob）または`namespace:`（定数glob）を使って層全体を束縛します:

```yaml
effects:
  envelopes:
    - match: "app/helpers/**/*.rb"
      effect: []
```

最近接が勝ちます: メソッド単位のアノテーション > クラスレベルのアノテーション > 最初に一致したスタンザ。違反は呼び出し経路とともに`(method, label)`ペアごとに1つの警告を報告します。まず`rigor effects <dir>`で実際のエフェクトを確認し、`tolerated:`を使って起点ごと解消し（解消は起点ごとに機能するため、`tolerated: [telemetry]`は`Logger#info`からの`io`も解消しつつ、別の`File.read`の`io.files.read`は残します）、`except:`を探すのではなくスタンザを狭めるか特定のメソッドを上書きしてください。

### 1つのメソッドへのアノテーション

メソッド、`class`、または`module`に`%a{pure}`または`%a{rigor:v1:effect <labels>}`を使います — 完全な構文は[RBS::Extendedアノテーション](../16-rbs-extended-annotations/#エフェクトエンベロープ--メソッドが何をするかを制限する)を参照してください。

- `.rbs`でメソッドにアノテーションを付けるには完全なシグネチャ（`def init_path: () -> untyped`）を書く必要があります;境界だけが欲しいときはインラインRBS（`#: %a{pure} () -> untyped`または`# @rbs %a{pure}`）でそれを避けられます。
- ラベルの綴りを間違えると`effect.unknown-label`がトリガーされ、タイポが指摘を製造しないようアノテーションが無制限になります。
- 境界は**証明**レーンのみをチェックすることを覚えておいてください（[証明vs宣言（`≤`）レーン](#証明-vs-宣言レーン)を参照）。

### プラグインのないgemのための`attribution:`

```yaml
effects:
  attribution:
    "Acme::Http.get": [io.network.http]
    "Acme::Metrics.count": [telemetry]
```

キーは`Owner#instance_method`または`Owner.singleton_method`でなければなりません。帰属されたラベルは`≤`宣言レーンに入り（境界ではなくスナップショットドリフト経由で強制される）、呼び出しは未解決のままです。利用可能な場合はバンドル済みプラグインを優先してください。

## 診断

3つのルールが存在します（`effects: false`または`effects.check: false`の下ではすべて沈黙;`effect.annotations-unchecked`は引退しました）:

| ルール | 発火するとき | 重大度 |
| --- | --- | --- |
| [`effect.envelope-exceeded`](../04-diagnostics/#rule-effect-envelope-exceeded) | メソッドの証明ラベルが宣言されたエンベロープを超えた | `warning` |
| [`effect.liskov-widened`](../04-diagnostics/#rule-effect-liskov-widened) | オーバーライドがオーバーライド対象メソッドのエンベロープを逸脱した | `warning` |
| [`effect.unknown-label`](../04-diagnostics/#rule-effect-unknown-label) | 宣言が未知のラベルを名指している（タグを無制限にする） | `info` |

3つとも`disable:`と`severity_overrides:`に従います（[診断](../04-diagnostics/)）;`.rbs`または`.rigor.yml`の宣言箇所には、`# rigor:disable`ではなく`disable:`またはベースラインを使用してください。未証明（` …?`）および宣言（`≤`）ラベルがこれらのルールを発火させることはありません。
