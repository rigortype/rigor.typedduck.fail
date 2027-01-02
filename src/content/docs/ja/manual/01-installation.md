---
title: "Rigorのインストール"
description: "rigortype/rigor docs/manual/01-installation.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/01-installation.md"
sourcePath: "docs/manual/01-installation.md"
sourceSha: "7f54c7228c43e79099fd6616bec98346cf22cc2f0ea4ce3b74c1000e2f01edd7"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T02:34:12+09:00"
translationStatus: "translated"
sidebar:
  order: 9001
---

Rigorはライブラリではなくツールです。リンターやコンパイラと同様に、プロジェクトをランタイムに組み込むことなく解析します。**アプリケーションの`Gemfile`に追加しないでください**——追加すると、プロジェクトがRigorのRubyバージョンに縛られ、Rigorの依存関係がアプリのバンドルに引き込まれます。Rigorは独立してインストールし、プロジェクトに向けて使用してください。

RigorはRuby 4.0で動作し、バージョン0.5.2以降はRuby 4.1でも動作します。自分のコードが対象とするRuby（`.rigor.yml`の`target_ruby:`）とは独立しています。Rigorはソース、`Gemfile.lock`、gemの`.rbs`ファイルをデータとして読み込み、プロジェクトのgemを自身のプロセスにロードすることはありません。

すでにRigorをお使いの場合は、[Rigorのアップグレード](../../upgrade/)を参照してください。

> **AIコーディングエージェントを使っていますか？** 次のプロンプトを渡せば、Rigorのインストールと設定を代行してくれます:
>
> ```
> Install Rigor in this project by following the instructions at
> https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
> ```
>
> エージェントが環境（`mise` / `asdf` / 素のRuby）を検出し、適切なツールをインストールして、`rigor-project-init`に引き渡します（[Railsクイックスタート](../14-rails-quickstart/)のPath Aを参照）。プロンプトは平易な自然言語でありどの言語でも動作します——エージェントに希望の言語でセットアップを進めるよう頼んでください。

> **VS CodeでRigorを試すだけですか？** [Rigor拡張機能](https://github.com/rigortype/rigor/blob/master/editors/vscode/README.md)は`rigor`が見つからない場合、マシン上のRuby 4.0（または`mise install ruby@4.0`）を使って自身のストレージ内にマネージドコピーをインストールすることを提案します。そのインストールはエディタ専用であり、`rigortype`をピン留めしているプロジェクトには決して使用されません。

## まず試す

[mise](https://mise.jdx.dev/)がインストールされていれば、プロジェクトで以下を実行します:

```sh
mise install ruby@4.0
MISE_RUBY_VERSION=4.0 mise x ruby@4.0 gem:rigortype@0.5.1 -- rigor check
```

どちらのコマンドもプロジェクトのRubyやmise設定ファイルを変更しません。`rigor check`は`.rigor/`配下にキャッシュを作成します。初回の実行では、miseがプロジェクトのRubyではなくRuby 4.0で`rigortype`をインストールするよう`MISE_RUBY_VERSION=4.0`が必要です。miseを使わない場合は[Nix](#nix)または[コンテナイメージ](../11-ci/#コンテナイメージ)を使用してください。

## どのセットアップを残すか

| プロジェクト | Rigorのピン留め方法 |
| --- | --- |
| すでにRuby 4.0で動作している、またはRigor 0.5.2以降でRuby 4.1を使用している（またはそれらのいずれかを選択する） | [ランタイムバージョンマネージャー](#推奨-ランタイムバージョンマネージャー) |
| それ以外のRubyで動作している | [ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル) |
| CIジョブまたはコンテナ | [ピン留めされた`gem install`](#シンプルな代替手段-gem-install)または[コンテナイメージ](../11-ci/#コンテナイメージ) |

RubyGemsからのインストールでは`prism`と`rbs`のネイティブ拡張がコンパイルされることがあるため、Cコンパイラと`make`が必要です。

## 推奨: ランタイムバージョンマネージャー

プロジェクトがすでにRuby 4.0で動作している場合に使います（まず貢献者やCIが何を使っているか確認してください）。バージョンマネージャーはディレクトリごとに1つのRuby選択を保持するため、Ruby 3.xのプロジェクトでこれらのコマンドを実行するとアプリのRubyが置き換わってしまいます——代わりに[ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル)を使ってください。

4.0以外のプロジェクトで`mise.toml`に裸の`gem:rigortype`行をコミットしないでください: Ruby 4.0が並んで記録されていないと、チームメイトの`mise install`が失敗し、`mise prune`がRigorに必要なRuby 4.0を削除してしまいます（[トラブルシューティング](../13-troubleshooting/#別のrubyのプロジェクトでのgemrigortypeピン留め)を参照）。

[`mise`](https://mise.jdx.dev/)はRuby 4.0とRigorをまとめてインストールし、`Gemfile`に触れることなくプロジェクト単位でピン留めします。

### miseが初めての場合

[miseをインストール](https://mise.jdx.dev/getting-started.html)した後、以下を実行します:

```sh
mise use ruby@4.0               # このディレクトリのRubyを設定; すでに4.0ならスキップ
mise use --pin gem:rigortype
```

- **`mise use`はプロジェクトレベルです**。カレントディレクトリに`mise.toml`を書き込み、すぐにツールをインストールします。
- **`mise.toml`をコミットしてください**。`--pin`は正確な`rigortype`バージョン（`"gem:rigortype" = "X.Y.Z"`）を記録するため、貢献者とCIが同じバージョンを解決します。`--pin`なしでは、miseは`"latest"`を書き込みます。
- **インラインRBSコメントには新しい`rbs`が必要です**。コードにインラインRBSコメント（`# @rbs`、`#:`、`# @extrbs`）が含まれる場合は、`mise exec ruby@4.0 -- gem install rbs`も実行してください。[下記の注記](#シンプルな代替手段-gem-install)を参照してください。
- **プロジェクトのツールには`-g`を避けてください**。`mise use -g`はグローバル設定に書き込み、リポジトリに何も記録せず、`-g ruby@4.0`はデフォルトのRubyを変更してしまいます。

gemは`rigortype`、インストールされる実行ファイルは`rigor`です。プロジェクトのバンドルに`rbs`が含まれている場合、`PATH`上の`gem:rigortype`の`rbs`がそれをシャドウする可能性があります。[インストールガイドの`rbs`シャドウに関する注記](../../install/#ケースa--miseが利用可能推奨)を参照してください。

### `rigor`を`PATH`に追加する

[miseのメカニズム](https://mise.jdx.dev/dev-tools/shims.html)のいずれかを使ってmiseを環境に組み込みます:

- **`mise activate`** — `eval "$(mise activate zsh)"`（またはbash/fish相当）をシェルrcに追加し、`cd`によって`rigor`が`PATH`に入るようにします。インタラクティブシェルに最適です。
- **Shims** — `~/.local/share/mise/shims`を`PATH`に追加します（または`mise activate <shell> --shims`を実行します）:

  ```sh
  export PATH="$HOME/.local/share/mise/shims:$PATH"
  ```

  Shimsは`cd`フックが発火しない場所（`rigor lsp`を起動するGUIエディタ、スクリプト、一部のCI）で機能します。

組み込むまでは`mise exec gem:rigortype -- rigor`を実行します。エディタ設定は[エディタ統合](../09-editor-integration/)を参照してください。

### Rigorを最新に保つ

- **`"gem:rigortype" = "latest"`**: `mise upgrade gem:rigortype`を実行します。
- **正確なピン（`"X.Y.Z"`）**: `mise upgrade`および`mise outdated`は正確なピンを移動**せず**、報告もしません。最新リリースをインストールして`mise.toml`を更新するには`--bump`を使います:

  ```sh
  mise upgrade --bump gem:rigortype
  ```

`gem:rigortype`がインストールされた先のRuby 4.0を削除または置き換えた場合は、再インストールします:

```sh
mise install -f gem:rigortype
```

素の`gem install`では`gem update rigortype`を使います。

## asdf

`asdf`には汎用的なgemバックエンドがないため、[ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル)と併用してRuby 4.0を提供します:

```sh
asdf plugin add ruby        # 必要なら一度だけ
asdf install ruby latest:4.0
ASDF_RUBY_VERSION=<version> BUNDLE_GEMFILE=.github/rigor/Gemfile bundle install
ASDF_RUBY_VERSION=<version> BUNDLE_GEMFILE=.github/rigor/Gemfile bundle exec rigor check
```

## セカンダリ: ピン留めされたバンドル

4.0以外のRubyで動作するプロジェクトでは、Rigorを`.github/rigor/`配下の別の`Gemfile`（および`Gemfile.lock`）に保持し、`BUNDLE_GEMFILE`で選択します。これにより、アプリケーションの依存関係グラフとRubyバージョンがRigorから完全に分離されます。

VS Code拡張機能はこのセットアップ（`pinned-bundle`、または別のパスには`rigor.server.bundleGemfile`）を発見し、これが存在する間は別のRigorにフォールバックすることはありません。（`rigor doctor`はまだこれを認識しません: [#2751](https://github.com/rigortype/rigor/issues/2751)。）

```ruby
# .github/rigor/Gemfile
source "https://rubygems.org"
ruby ">= 4.0.0", "< 4.2"
gem "rigortype", "~> 0.5"
```

各コマンドはRuby 4.0下で実行します:

```sh
# miseの場合
mise install ruby@4.0
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle install
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor check
# rbenvの場合
BUNDLE_GEMFILE=.github/rigor/Gemfile RBENV_VERSION=4.0.5 bundle exec rigor check
```

miseでは、設定ファイルがそのRuby 4.0を選択しないため、`mise prune`がそれを削除することがあります。その場合は`mise install ruby@4.0`と`bundle install`を再実行してください。Rigorはプロジェクトルートから実行されるため、`.github/rigor/`内の`.ruby-version`やBundler binstubはRuby 4.0を選択しません。

このピン留めはローカル実行とCIの両方で機能し、Dependabotでも動作し（[Rigorバージョンのピン留め](../11-ci/#rigorバージョンのピン留め)を参照）、サードパーティのRigorプラグインgemの置き場にもなります。`BUNDLE_GEMFILE`とRuby 4.0の下で`bundle update rigortype`を実行してアップグレードし、ロックファイルをコミットしてください。

### リリース自身のlockfileから

v0.5.0以降の各リリースには、再現可能でチェックサム検証済みのインストールのために、`Gemfile`、`Gemfile.lock`（`CHECKSUMS`付き）、および`SHA256SUMS`が[GitHubリリース](https://github.com/rigortype/rigor/releases)に添付されています:

```sh
v=X.Y.Z
base="https://github.com/rigortype/rigor/releases/download/v$v"
mkdir -p .github/rigor && cd .github/rigor
for f in Gemfile Gemfile.lock SHA256SUMS; do curl -fsSLO "$base/rigortype-$v.$f"; done
shasum -a 256 -c "rigortype-$v.SHA256SUMS"   # or sha256sum -c
mv "rigortype-$v.Gemfile" Gemfile
mv "rigortype-$v.Gemfile.lock" Gemfile.lock
rm "rigortype-$v.SHA256SUMS"
cd -
BUNDLE_GEMFILE=.github/rigor/Gemfile BUNDLE_FROZEN=true mise exec ruby@4.0 -- bundle install
```

両方のファイルをコミットしてください。この`Gemfile`は`= X.Y.Z`をピン留めするため、次のバージョンで手順を繰り返す（またはDependabotにピンを更新させる）ことでアップグレードします。

## シンプルな代替手段: gem install

すでにRuby 4.0上にある使い捨て環境（CIジョブやコンテナ）では:

```sh
gem install rigortype -v 0.5.1
```

コードにインラインRBSコメント（`# @rbs`、`#:`、`# @extrbs`）が含まれる場合は、`gem install rbs`も実行してください。Rigorは`rbs` 4.1以降のパーサーでそれらを読み取りますが、すでに古い`rbs`をバンドルしているRubyはそのまま古いバージョンを使い続けます。

gemは`rigortype`、実行ファイルは`rigor`です。開発マシンではこれを避けてください: プロジェクトごとに何も記録されず、その`#!/usr/bin/env ruby`シバンは`PATH`が4.0より古いRubyを解決する任意のディレクトリで失敗します（インストール時のRubyに各ツールを紐付けるmiseの`gem:`バックエンドとは異なります）。

## Nix

RigorのflakeはクロージャにRuby 4.0を含めて実行ファイルを公開しています:

```sh
# インストールせずに実行:
nix run github:rigortype/rigor/v0.5.1#rigor -- check

# またはプロファイルにインストール:
nix profile install github:rigortype/rigor/v0.5.1
```

## コンテナ内での開発

ファイルシステムとプロセス境界のオーバーヘッドを避けるため、devコンテナ内ではなく**ホストOS**にRigorをインストールしてください。ホスト側のRuby 4.0の提供が難しいWindowsでは、コンテナ内にインストールする方が良い選択です。

## 継続的インテグレーション

[CIでのRigor実行](../11-ci/)を参照してください。
