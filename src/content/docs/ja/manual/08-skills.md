---
title: "提供スキル"
description: "rigortype/rigor docs/manual/08-skills.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/08-skills.md"
sourcePath: "docs/manual/08-skills.md"
sourceSha: "dff93359c4b50fc1878ddf31d7d85961579855edf95ef2c9038dcfe24d230ff2"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-25T06:18:57+09:00"
translationStatus: "translated"
sidebar:
  order: 9008
---

Rigorは一連の**エージェントスキル**をバンドルしています。AIコーディングエージェント（Claude Codeと互換ツール）があなたの代わりに実行できる構造化ワークフローです。[`skills/`](https://github.com/rigortype/rigor/tree/master/skills/)に格納されており、Rigorが利用可能なプロジェクト内でエージェントが作業するときに自動的に発見されます。

スキルはオプションです。スキルが行うことはすべて、このマニュアルのコマンドで手動で実行できます。スキルはワークフローをエンドツーエンドで進めるだけです。

## ここから始める: 覚えるべき3つのスキル

覚えておく必要があるのは3つのスキルだけで、残りはこの3つを通じて到達します。

- **`rigor-next-steps`**: *「次に何をすべきか？」*唯一のエントリポイントです。エージェントに手渡せば、`rigor`コマンドを解決し（不足していればインストールし）、未設定のプロジェクトをオンボードし、次に何をすべきかを`rigor skill describe`に尋ねて、以下のカタログにある該当するスキルへルーティングします。これが進めるエンドツーエンドのワークフローが[`rigor-next-steps`によるプロジェクト改善の推進](../17-driving-improvement/)です。
- **`rigor-ask`**: *「Rigorについてのこの問いに答える」*平易な言葉で何でも尋ねてください。診断がなぜ発火したのか・それが偽陽性なのか、ナローイング（narrowing）／リファインメント／シェイプはどう動くのか、フラグや設定キーが何をするのか、RigorがSorbet／Steep／mypy／PHPStanとどう比較されるか、特定のgemやフレームワークに対応しているか、型付けの仕組みはどうなっているか、編集予定がないときに誰がメソッドを呼んでいるか。Rigorはニッチでバージョン依存が強いため、エージェントは記憶から答えるのではなく**調査**します。バンドルされたハンドブックとマニュアルを[`rigor docs`](../02-cli-reference/#rigor-docs)経由で**オフラインで**読み（診断idの場合は加えて`rigor explain`）、*かつ*あなたのコードについての質問では`rigor check` / `annotate` / `type-of`を実行して、ページまたは推論された型から回答します。コマンドを覚える必要はなく、問いだけでよいのです。いつでも利用できます。
- **`rigor-type-oracle`**: *「型を書く前に、Rigorに尋ねる」*計画時ではなく**書いている最中**に覚えておくべきスキルです。型が書かれよう、あるいは主張されようとしているときはいつでも ── `sig/`下のRBS、インラインの`#:` / `# @rbs`アノテーション、Sorbetの`sig`、YARDの`@param` / `@return`、ドキュメントの文やレビューコメントで言及される型、「これは`X`であるべきだ」によって正当化されるnilチェック ── 型はコードを読むことからではなく、[`rigor type-of`](../02-cli-reference/#rigor-type-of) / [`annotate`](../02-cli-reference/#rigor-annotate) / [`sig-gen`](../02-cli-reference/#rigor-sig-gen)から取得します。誰もRigorから取得しなかった型は推測にすぎず、Rigorが答えを持たない箇所（`Dynamic[top]`、`untyped`、スキップされたメソッド）では、ギャップは埋められるのではなく報告されます。また、あなたの`AGENTS.md` / `CLAUDE.md`に保持しておくための段落も提供するため、スキルが発火したときだけでなくすべてのエージェントセッションでこのルールが有効になります。

どのスキルが必要か分からない場合は、まず`rigor-next-steps`から始めてください。

## カタログ

以下の各スキルは、`rigor-next-steps`が（`rigor skill describe`を介して）あなたをルーティングできる行き先です。（上記の`rigor-ask`は、ルーティングされる行き先ではなく常時利用可能な質問スキルなので、ここでは繰り返しません。）

### オンボーディングと基盤

- **`rigor-project-init`**: コールドスタートからプロジェクトをオンボードします。スタック（Rails、RSpec、dry-rb、…）を検出し、対応する[プラグイン](../07-plugins/)を提案し、採用モード（新規プロジェクトを含めデフォルトである[ベースライン](../06-baseline/)（baseline）スナップショット、または型理論とRBSに堪能なユーザー向けのオプトインであるゼロ診断ゲート）を選択し、`.rigor.dist.yml`を書き出して最初のベースラインを生成します。初めてRigorをセットアップするときに使ってください。
- **`rigor-rbs-setup`**: gem向けのコミュニティRBSをインストール（`rbs collection install`）して、RBSのない依存関係が`Dynamic`として型付けされるのをやめさせます。Rigorは生成された`rbs_collection.lock.yaml`を自動検出します。
- **`rigor-plugin-tune`**: `Gemfile.lock`をバンドルされたプラグインカタログに再マッチングし、現在のスタック向けにプラグインを有効化します（`rigor plugins --strict`で検証）。gemを追加した後や、Railsプラグインがまだ有効化されていないRailsアプリで使ってください。

### 改善と削減

- **`rigor-protection-uplift`**: `rigor coverage --protection`が表面化させる型保護の穴を塞ぎます。まずsig-gen、次に最小限の手書きRBSの残余を、二重ゲート（サイトが保護される*かつ*`rigor check`が新たな診断を獲得しない）のもとで行います。[型保護カバレッジ](../15-type-protection-coverage/)を参照してください。
- **`rigor-rbs-contract`**: RBS宣言を*契約（contract）*として監査、修復、拡張します: gem自身の`sig/`、アプリケーションの`sig/`、あるいは`ruby/gem_rbs_collection`にコントリビュートされたエントリーです。宣言とコードが食い違っている箇所を見つけ（`rigor check`の`def.return-type-mismatch`、`rigor sig-gen --diff`、使用箇所のチェック、ライブラリのドキュメント）、引用された証拠に基づいてのみ宣言を変更し、ライブラリが値を文書化していない限り宣言された`void`を維持し、使用箇所テストによって各変更を証明します。自身のコードに対しては証拠が残した契約上の疑問をあなたに尋ね、自身が所有していないgemに対してはgemのドキュメントが判断します。[ADR-131](../../adr/131-declarations-are-contracts/)を参照してください。
- **`rigor-baseline-reduce`**: 既存の`.rigor-baseline.yml`をルールごとに削減します。`rigor triage`で優先順位を付け、各サイトを実際のバグ／安全なスタイル上の発見／偽陽性として分類し、ベースラインを再生成します。バックログを少しずつ減らすために使ってください。
- **`rigor-monkeypatch-resolve`**: 実際にはプロジェクト自身のモンキーパッチである`undefined-method`のクラスタを、定義ファイルを`pre_eval:`に配線することで解決します。
- **`rigor-unused-adjudicate`**: デッドコードの削除を提案する前に、フレームワークのルートや偽陽性のパターンをチェックして、`rigor unused`レポートを安全に判定します。[`rigor unused`でデッドコードを取り除く](../18-removing-dead-code/)を参照してください。
- **`rigor-type-oracle`**: エージェントが書くあらゆる型をコードを読むことからではなくRigor（`type-of` / `annotate` / `sig-gen`）から調達し、ギャップを埋めるのではなく報告します。型が書かれようとしている*イベント*によってトリガーされるため、`rigor skill describe`はこれをリストしますがルーティングすることは決してありません ── エージェントがあなたのコードを文書化またはアノテーションする際にはいつでもこれを活用してください（またはその`AGENTS.md`の段落を導入してください）。上記の「ここから始める」で導入されています。
- **`rigor-navigate`**: メソッドやクラスの名前を定義している箇所と綴っている箇所をエージェントに調べさせ（[`rigor definition` / `references` / `symbols`](../20-navigating-code/)、実験段階）、名前変更・削除・シグネチャ変更の前に確認させるとともに、空の回答をもとに削除することがないようにします。`rigor-type-oracle`と同様にイベントによってトリガーされるため、`rigor skill describe`はこれをリストしますがルーティングすることは決してありません。

### 統合と運用

- **`rigor-ci-setup`**: インラインのPR/MR診断（SARIF / GitHub Actions / GitLab Code Quality / reviewdog）とともにRigorをCIに配線します。[CIでRigorを実行する](../11-ci/)を参照してください。
- **`rigor-editor-setup`**: バンドルされた`rigor lsp`言語サーバーをエディタ（Neovim、VS Code、Helix、Emacs）に配線します。[エディタ統合](../09-editor-integration/)を参照してください。
- **`rigor-mcp-setup`**: バンドルされた`rigor mcp`サーバーをAIコーディングエージェント（Claude Code、Cursor、Cline、…）に配線します。[MCPサーバー](../10-mcp-server/)を参照してください。

### メンテナンスとオーサリング

- **`rigor-upgrade`**: 新しいRigorバージョンをクリーンに採用します。ベースラインとの差分を取り、本物の新規キャッチをsig品質の偽陽性から仕分けし、再生成します。
- **`rigor-doctor`**: セットアップが健全であること（設定が解決し、プラグインがロードされ、ベースラインが新鮮で、RBS環境が壊れていないこと）を検証します。[トラブルシューティング](../13-troubleshooting/)を参照してください。
- **`rigor-plugin-author`**: 自分のリポジトリに新しいRigorプラグインをスキャフォールドして、Rigorが推論できないアプリケーションDSLやメタプログラミングパターンについて教えます。バンドルされたプラグインがプロジェクトの依存するフレームワークやDSLをカバーしていないときに使ってください。
- **`rigor-plugin-review`**: 現在のオーサリング契約に照らして既存のRigorプラグインを監査し、優先順位付けされたアップグレードパスを生成します。`rigor-plugin-author`に対するレビュー／アップグレードの対応物です。

## CLIからスキルを発見する

これらのスキルは`rigortype` gemの内部に出荷されているので、Rigorが`mise` / `gem install`でプロジェクト側のソースチェックアウトなしにインストールされていても到達できます。`rigor skill`コマンドがそれらを表面化させます:

```sh
rigor skill describe        # probe the project + recommend the next skill (alias: rigor describe)
rigor skill describe --deep # same, but run `rigor check` first and route on its result
rigor skill --list            # name + absolute path for each bundled skill
rigor skill <name>    # print the SKILL.md body (with a references/ header)
rigor skill --full <name>   # the body + every references/*.md inline (complete procedure)
rigor skill --path  <name>    # one-line absolute SKILL.md path, for a file-reading tool
```

`rigor skill describe`は`rigor-next-steps`が駆動するレコメンデーションエンジンです。既定では存在の有無のみのプローブ——安価で副作用がありません。推奨を実際の解析から得たいときは`--deep`を付けてください（[CLIリファレンス](../02-cli-reference/#rigor-skill)）。`rigor skill rigor-project-init`は、リポジトリを指し示すことなくエージェントにオンボーディングワークフローを手渡す正規の方法です。`list` / `print` / `path`という動詞表記は非推奨です（v0.3.0で削除）。[CLIリファレンス](../02-cli-reference/#rigor-skill)を参照してください。

## スキルをプロジェクトにインストールする

gemに加えて、ユーザー向けのスキルは[vercel-labs/skills](https://github.com/vercel-labs/skills)経由でインストール可能です。Rigorをインストールする*前*にエントリポイントをプロジェクトに投入するのに便利です:

```sh
# Just the entry point (recommended):
npx skills add https://github.com/rigortype/rigor/tree/master/skills/rigor-next-steps
# Or the whole user-facing set:
npx skills add rigortype/rigor
```

（`.claude/skills/`配下の貢献者専用スキルは内部用としてマークされており、一括の`npx skills add`ではインストールされません。）

### インストール済みスキルを最新に保つ

この方法でプロジェクトにコピーされたスキルは**インストール時点で凍結**されますが、Rigorは進化し続けます——フラグ、設定キー、ルールIDはリリースごとに動きます。それが陳腐化しないように、すべてのスキルは**「まず: バージョン最新のコピーを読み込む」**ディレクティブで始まります: 手順に従う前に、エージェントは*インストール済み*のRigorから正典となる本体を再取得します——

```sh
rigor skill --full <name>   # the current body + all its references/, in one call
```

ベンダリングされたコピーはインストール時点で固定される一方`rigor skill`は常にgemを読むため、アップグレードにつれて両者は乖離し、ディレクティブはエージェントにgemの現行バージョンを優先させます。したがってRigorをアップグレードした後にスキルを再インストールする必要は**ありません**——Rigorが存在する前に動く必要があるのは薄いエントリポイント（`rigor-next-steps`）だけで、バージョン固有のものはすべてインストール済みバイナリがライブで提供します。

## スキルを実行する

エージェントスキルをサポートするエージェントでは、名前でスキルを呼び出します（Claude Codeでは`/rigor-next-steps`）。エージェントは（ソースチェックアウトの`skills/`から、またはそうでなければ`rigor skill <name>`を通じて）スキル定義を読み込み、それに従います。ツールがスキルをサポートしていない場合、各スキルの`SKILL.md`は自分でフォローできるプレーンなチェックリストとして読めます。
