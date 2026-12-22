---
title: "rigor-rspec"
description: "rigortype/rigor docs/manual/plugins/rigor-rspec.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-rspec.md"
sourcePath: "docs/manual/plugins/rigor-rspec.md"
sourceSha: "2292385942361f3de4d370e91016380d514cfffeae842f0800417bcfd0791442"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

RSpecのランタイム依存なしで、`describe` / `context`スコープごとにRSpecの`let` / `subject`宣言を検証し、`expect(x).to`マッチャーを通じてローカル変数をナローイングします。

`plugins:`の下で有効化してください（`rigortype`にバンドルされています）:

```yaml
plugins:
  - rigor-rspec
```

## 何をチェックするか

```ruby
RSpec.describe "User" do
  let(:user) { :alice }
  let(:user) { :bob }            # ← warning: duplicate `let(:user)`

  let(:tags) { tags.map(&:up) }  # ← error: self-referencing let

  context "when admin" do
    let(:user) { :admin }        # ← OK: different scope
  end
end
```

`plugins/rigor-rspec/demo/`からの出力:

```text
spec/errors_spec.rb:23:3: warning: duplicate `let(:user)` in this scope (first declared at line 22); the last declaration wins at runtime [plugin.rspec.duplicate-let]
spec/errors_spec.rb:27:3: error: `let(:tags)` references its own name `tags` — this will infinite-loop at runtime [plugin.rspec.self-reference]
```

`RSpec.describe … do`、ネストされた`describe` / `context … do`、`let(:name)` / `let!(:name)`、および`subject(:name)` / 素の`subject`を認識します。

## マッチャーによるナローイング

`expect(x).to MATCHER`はexample本体の残りの部分について素のローカル変数`x`をナローイングします:

```ruby
RSpec.describe "Counter" do
  it "narrows through the matcher" do
    count = rand(10) if rand(2).zero?  # countはInteger?
    expect(count).to eq(42)            # countはここ以降42
    count + 1                          # possible-nil-receiver警告なし
  end
end
```

| マッチャー | `x`への効果 |
| --- | --- |
| `eq(literal)` / `eql(literal)` | `Constant<literal>`とのmeet（下記参照） |
| `be_a(T)` / `be_kind_of(T)` / `be_instance_of(T)` / `be_an_instance_of(T)` | `T`とのmeet |
| `be_nil` | `Constant<nil>`へナローイング |
| `match(/regex/)` | `String` / `Symbol`を保持し、`Object` / `BasicObject` / モジュールを`String \| Symbol`として読み取り、`nil` / `true` / `false` / 数値を除去（それらに`match` / `to_str` / `==`が定義されている場合を除く）;他の何かが存在する可能性がある場合は変更なし |
| `not_to be_nil` / `to_not be_nil` | `nil`を除外 |
| `not_to be_a(T)` / `be_kind_of(T)` / `be_instance_of(T)` / `be_an_instance_of(T)` | `T`を除外 |
| `not_to eq(literal)` / `eql(literal)` / `match(/regex/)`（および`to_not`） | 変更なし |

`be_truthy`、ブロックのexpectation（`expect { ... }.to ...`）、およびローカル変数以外の引数（`expect(foo.bar)`）はナローイングしません。

### 等値性は置換ではなくmeetである

`x == literal`は`x`上でディスパッチされるため、`eq`と`eql`は9つの`EQUALITY_CORE_CLASSES`（`Integer`、`Float`、`Rational`、`Complex`、`String`、`Symbol`、`NilClass`、`TrueClass`、`FalseClass`）にわたって各ユニオンメンバーを個別にナローイングします:

- リテラルのクラスのメンバー（または`decimal-int-string?`のようなリファインメント）はリテラルにナローイングされます（`Integer?` + `eq(9)` → `9`; `Float` + `eq(0.0)`は`-0.0 == 0.0`のため`Float`を保持）。
- `eq`の下では他の数値メンバーは残り（`Integer | Float` + `eq(1)` → `1 | Float`）、`eql`の下ではドロップされます（`1`）。一致しないコアクラスはドロップされます。

次の場合、ローカル変数は完全な型を変更せずに保持します:

- いずれかのメンバーが`Dynamic`または`EQUALITY_CORE_CLASSES`外（ユーザークラス、`Numeric`、`Array`、`Hash`）である場合（リテラルが`nil` / `true` / Symbolのときを含む）;
- プロジェクトがリテラルのクラス上、またはメンバーの再オープンされたコア祖先（`Numeric`、`Object` — 他のメンバーがナローイングされる間そのメンバーをナローイングしないままにする）上に`==`（`eq`の場合）または`eql?`（`eql`の場合）を定義している場合;
- ローカル変数がアンバウンドであるか、スコープが存在しないか、生き残るメンバーがない場合（`nil` + `eq(9)`）。

## 設定

設定ノブはありません。`paths:`を走査し、`RSpec.describe`のないファイルをスキップします。

## 制限事項

- `it`本体内での**`let`タイポ検出はなし**、**モックターゲット検証はなし**（`receive(:nme)`）、および**共有コンテキスト解決はなし**（`include_context`、`it_behaves_like`）。
- **ブロック内自己参照のみ**（ヘルパー経由の間接的なサイクルはフラグされません）。
- 定数検証（`RSpec.describe SomeClass`）はコアエンジンの仕事です。
- **[`rigor unused`](../../02-cli-reference/#rigor-unused)向けのルートなし:** specの参照は、**テストコードからのみ到達可能**が正確なままになるようテストコードとしてタグ付けされたままでなければなりません。

## 関連プラグイン

`rigor-rspec-rails`と`rigor-shoulda-matchers`は振る舞い的なRails / Shouldaマッチャーを別個に扱います。

## プラグインの内部

[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-rspec/README.md)、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)、および[`rigor-plugin-author`](../../08-skills/)を参照してください。
