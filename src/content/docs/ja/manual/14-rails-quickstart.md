---
title: "Rails向けRigor: miseを使ったステップバイステップセットアップ"
description: "rigortype/rigor docs/manual/14-rails-quickstart.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/14-rails-quickstart.md"
sourcePath: "docs/manual/14-rails-quickstart.md"
sourceSha: "cb75a22805fb8dc9d350202f31675101d6ac6a2f332554a54a88aa58ffe6110f"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T02:04:38+09:00"
translationStatus: "translated"
sidebar:
  order: 9014
---

このウォークスルーでは、Railsプロジェクトをゼロから最初の`rigor check`実行まで導きます。[`mise`](https://mise.jdx.dev/)を使ってRuby 4.0と合わせてRigorをインストールし、プロジェクトの`Gemfile`には一切触れません。

| | アプローチ | 向いているケース |
| --- | --- | --- |
| **A** | [`rigor-project-init`スキル](#path-a-rigor-project-initスキル推奨) | ほとんどのプロジェクト——スタックを検出し、プラグインを提案し、設定を書き込みます。 |
| **B** | [手動のステップバイステップ](#path-b-手動のステップバイステップ) | 各決定を明示的に制御したい場合。 |

**迷ったらPath Aに従ってください**。

---

## 開始前の確認

既存のRailsプロジェクトと、インストール済みでシェルに組み込まれた`mise`（`eval "$(mise activate zsh)"`）が必要です。`asdf`、素の`gem install`、または`rigor`を`PATH`に追加する方法については[Rigorのインストール](../01-installation/)を参照してください。

---

## ステップ1: Ruby 4.0とRigorのインストール（両Pathに共通）

> **AIエージェントを使っていますか？** 機械読み取り可能なインストールガイドを指し示してください:
>
> ```
> Install Rigor in this project by following the instructions at
> https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
> ```
>
> 詳細は[Rigorのインストール § まず試す](../01-installation/#まず試す)を参照してください。

アプリケーションがどのRubyを選択しているか確認します（`.ruby-version`、`.tool-versions`、`mise.toml`、または`Gemfile`）。ほとんどのRailsアプリはRuby 3.xで動作しているため、そこでは`mise use ruby@4.0`を実行**しないでください**（アプリのRubyが置き換わってしまいます）。代わりに[ピン留めされたバンドル](../01-installation/#セカンダリ-ピン留めされたバンドル)をコミットし、以下のすべての`rigor`コマンドの前に`BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor`を付けてください。

何もコミットせずにRigorを試すには:

```sh
mise install ruby@4.0
MISE_RUBY_VERSION=4.0 mise x ruby@4.0 gem:rigortype@0.5.1 -- rigor check
```

アプリがすでにRuby 4.0で動作している場合は、プロジェクトルートで実行します:

```sh
mise use ruby@4.0               # プロジェクトがすでに4.0を選択している場合はスキップ
mise use --pin gem:rigortype
rigor --version
```

RailsプロジェクトがSteepや`rbs_rails`を使用している場合は、`bundle exec rbs`を実行する前に[インストールガイドの`rbs`シャドウに関する注記](../../install/#ケースa--miseが利用可能推奨)を参照してください。

すべてのプラグインは**`rigortype`内にバンドル**されており、`.rigor.dist.yml`で有効にするまで非アクティブです。

---

## Path A: rigor-project-initスキル（推奨）

`rigor-project-init`スキルは、ファイルを読んでシェルコマンドを実行できるあらゆるAIコーディングエージェントで動作します。`Gemfile.lock`からスタックを検出し、導入モードとプラグインの選択を支援し、`.rigor.dist.yml`を書き込み、`rigor sig-gen --write`と`rigor triage`を実行し、`.rigor-baseline.yml`（acknowledgeモードの場合）を生成して、バグの可能性が高い箇所を表面化させます。

エージェントに次のように頼んでください:

> "Set up Rigor in this project."（または明示的に: "`rigor skill rigor-project-init`を実行して、表示される手順に従ってください。"）

バンドルされたスキルの仕組みとその他のスキルコマンド（`rigor skill --list`、`rigor skill --path`）については、[提供スキル](../08-skills/)を参照してください。

---

## Path B: 手動のステップバイステップ

### ステップ2: 導入モードの選択

| モード | 適したケース | 動作 |
| --- | --- | --- |
| **Acknowledge** | 新規プロジェクトを含めすべてのプロジェクトで推奨 | 今日の診断をベースライン（baseline）に記録し、PRごとに新しいものだけを表示する。 |
| **Strict** | オプトイン（型理論とRBSに堪能なユーザー向け） | 未解決診断ゼロ;ベースラインなし。 |

新規プロジェクトであっても**acknowledge**から始めてください: Rigorの推論にはまだギャップがあるため、ゼロにすることはコードではなくシグネチャを修正することを意味します。`.rigor.dist.yml`では、acknowledgeモードはデフォルトの`balanced`プロファイル（`severity_profile:`を省略）または初期診断数が約100件を超える場合は`lenient`を使用し、strictモードでは`severity_profile: strict`を使用します。

### ステップ3: .rigor.dist.ymlの作成

共有設定として`.rigor.dist.yml`をコミットし、ローカルオーバーライド用に`.rigor.yml`をgitignoreします（`.rigor.yml`が優先されます）:

```yaml
# .rigor.dist.yml: Rigor設定（コミット対象; 共有）

target_ruby: "3.3"   # Railsアプリが対象とするRubyバージョン

paths:
  - app
  - lib

exclude:
  - "vendor/**"
  - "tmp/**"

plugins:
  # Rails core
  - rigor-activerecord
  - rigor-actionpack
  - rigor-rails-routes
  - rigor-rails-i18n
  - rigor-actionmailer
  - rigor-activejob
  # 任意 — ActiveSupportのcore_ext RBSは、activesupportがGemfile.lockに
  # あれば自動適用されます（ADR-72）。より充実したサーフェスが必要な場合のみ追加。
  - rigor-activesupport-core-ext
  # テスト — プロジェクトに合うものを残す
  - rigor-rspec
  - rigor-factorybot

# severity_profile: lenient   # 初期診断数が100件超の場合のみ; strictモードでは "strict"

# baseline: .rigor-baseline.yml   # ステップ5の後にコメントアウトを外す（acknowledgeモードのみ）
```

アプリに合わせて`target_ruby:`を調整し、使用するものだけに`plugins:`を絞ってください。

> **ActiveSupportのcore_extは自動的にカバーされます**。 `activesupport`が`Gemfile.lock`にありRBSが同梱されていない場合、Rigorはバンドルされたcore-extのRBSオーバーレイを自動ロードするため（[ADR-72](../../adr/72-gemfile-lock-gated-rbs-overlays/)）、`3.days`、`"x".squish`、`Time.current`のような呼び出しが設定ゼロで解決されます。より充実したオプトインのサーフェスが必要な場合にのみ`rigor-activesupport-core-ext`を追加してください。

検討すべきその他のスタックプラグイン:

| プラグイン | 使うケース |
| --- | --- |
| `rigor-activestorage` | `has_one_attached` / `has_many_attached` |
| `rigor-actioncable` | ActionCableチャンネル |
| `rigor-devise` | Devise認証 |
| `rigor-pundit` | Punditポリシー |
| `rigor-sidekiq` | Sidekiqワーカー |
| `rigor-rspec-rails` | RSpec HTTPステータスマッチャー |
| `rigor-shoulda-matchers` | shoulda-matchers |
| `rigor-minitest` | Minitest / Test::Unit |

フルカタログは[`plugins/README.md`](https://github.com/rigortype/rigor/blob/master/plugins/README.md)を参照してください。`.rigor/`を`.gitignore`に追加してください。

### ステップ4: 最初の実行とトリアージ

```sh
rigor check
rigor triage
```

初期診断数が多いのは正常です。`rigor triage`はルールIDで検出結果をグループ化し、ファイルごとのホットスポットを強調表示し、一般的なクラスタ（`rbs collection install`が役立つRBSの欠けたgemなど）を説明します。まず本物のバグに対処し、その後残りのクラスタをベースライン化してください。

> **Railsルートの診断**。 `rigor-rails-routes`はRubyを実行しないため、`concern :name do ... end`ブロック内のルートや`devise_for :users`のようなマクロで生成されるルートは`unknown-helper`の偽陽性を生むことがあります。acknowledgeモードでは、これらをベースラインに記録してください。

### ステップ5: ベースラインの生成（acknowledgeモード）

*strictモードではこのステップをスキップしてください。*まず`severity_profile:`を確定させてから、次を実行します:

```sh
rigor baseline generate
```

`.rigor.dist.yml`の`baseline: .rigor-baseline.yml`のコメントアウトを外します。以降の`rigor check`実行は既存のコードではクリーンに終了し、新しい診断のみを表示します。[ベースライン](../06-baseline/)を参照してください。

### ステップ6: コミット

```sh
git add mise.toml .rigor.dist.yml .gitignore
git add .rigor-baseline.yml   # ステップ5で生成した場合
git commit -m "Add Rigor type checker"
```

`mise.toml`はプロジェクトの`Gemfile`を変更することなく、貢献者向けにRuby 4.0とRigorのバージョンをピン留めします。

---

## 次のステップ

- **CI** — [CIでのRigor実行](../11-ci/)
- **エディタ** — [エディタ統合](../09-editor-integration/)
- **ベースラインの削減** — [ベースライン](../06-baseline/)（`rigor-baseline-reduce`スキル）
- **プラグイン** — [プラグインの使い方](../07-plugins/)と[`plugins/`](https://github.com/rigortype/rigor/blob/master/plugins/README.md)
