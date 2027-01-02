---
title: "Rigorのインストール — AIエージェント向け手順"
description: "rigortype/rigor docs/install.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/install.md"
sourcePath: "docs/install.md"
sourceSha: "1f0f24eb6081ac7c83e4536610478c786543ed483c0a3561a878a71caf04df0d"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T02:34:12+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

この手順はAIコーディングエージェント向けに書かれています。各ステップを順番に実行してください。シェルコマンドはそのまま実行してください。ステップが失敗した場合は、続行する前に停止してエラーを報告してください。

目標はRigorをインストールし、`rigor skill describe`に引き渡すことです。`rigor skill describe`はプロジェクトの状態を報告し、適切な次ステップのスキル（Rigorを一度も実行したことがないプロジェクトでは`rigor-project-init`）へルーティングします。

**Rigorをプロジェクトの`Gemfile`に追加しないでください**——Rigorはライブラリではなく、スタンドアロンツールです。

プロジェクトやマシンですでにRigorを使用している場合は、まず[UPGRADE.md](../upgrade/)を読んでください。既存セットアップで変更すべき内容が記載されています。

**すでにマシン上にあるものではなく、最新リリースをインストールしてください**。すでにPATHにある`rigor`や、古いリリースに解決されるバージョンマネージャーは、途中で処理を切り上げる理由にはなりません。Rigorは急速に変化しており、このガイドが引き渡す各種スキルは最新リリース向けに記述されています。ステップ1で最新バージョンを調べ、ステップ2でインストールし、ステップ3で検証します。

---

## ステップ1 — 環境の検出

まず**プロジェクトが**使用するRubyを特定します。`.ruby-version`、`.tool-versions`、`mise.toml`（または`.mise.toml`）、`Gemfile`の`ruby`行、`.github/workflows/`内の`ruby-version:`を確認してください。これによりRigorのピン留め方法が決まります:

- **プロジェクトがすでにRuby 4.0を使用している** → 下のケースA、B、Cのいずれか。インストールするRigorが0.5.2以降である場合はRuby 4.1も同様であり、それらのケースでは`4.0`を`4.1`と読み替えてください。
- **プロジェクトがそれ以外のRubyを使用している** → ケースP。`mise use ruby@4.0`など、プロジェクトのRuby選択を変更するコマンドは一切実行しないでください。それでもユーザーが変更を望む場合は、どのバージョンを置き換えるかを先に伝えてください。
- **いずれのファイルにもRubyが指定されていない** → プロジェクトがどのRubyで動作しているかユーザーに尋ねてください。`ruby = "4.0"`を記録すると共同作業者全員が4.0に移行することになるため、ユーザーが同意した場合にのみケースAを使い、それ以外はケースPを使ってください。

`.github/rigor/Gemfile.lock`がすでに存在する場合は、Rigorはすでにピン留めされています。ケースPの「すでにピン留め済み」の段落にスキップしてください。

次に、以下のチェックを実行し、どのツールが利用可能かを確認してください。

```sh
which mise    # 推奨——ステップ2Aを参照
which asdf    # 代替——ステップ2Bを参照
ruby --version 2>/dev/null | head -1   # Ruby 4.0はすでにPATHにあるか？
which docker  # 最終手段——「最終手段 — Docker」を参照
rigor --version 2>/dev/null            # 既存のインストールがあれば確認
```

続いてRubyGems上の最新のRigorリリースを調べます。

```sh
curl -fsS https://rubygems.org/api/v1/versions/rigortype/latest.json
```

これは`{"version":"X.Y.Z"}`を出力します。以降、`<LATEST>`はこの`X.Y.Z`を表します。取得したバージョンに置き換え、決して`<LATEST>`をリテラルのまま入力しないでください。`curl`がない場合、Rubyが利用可能であれば`gem search --remote --exact rigortype`でも同じ結果が得られます。どちらも機能しない場合は、推測するのではなく最新バージョンを特定できなかった旨をユーザーに伝えてください。

`<LATEST>`より古い既存の`rigor`がある場合でも、ステップ2をそのまま進めてください。ユーザーに現在のバージョンとインストールするバージョンを伝えます。

その後、最初のチェックで案内された場合はケースPに進み、そうでなければ**最初に**一致するケースに進んでください。

---

## ステップ2 — Ruby 4.0とRigorのインストール

### ケースP — 独自のバンドルにRigorをピン留めする

**すでにピン留め済み**（`.github/rigor/Gemfile.lock`が存在する）場合: ファイルを再作成しないでください。下のコマンドを実行し、lockfileが指定するバージョンでステップ3へ進んでください。`<LATEST>`より古い場合はアップグレード（同じプレフィックスの下で`bundle update rigortype`）を提案してください。厳密なバージョンをピン留めする`Gemfile`（`gem "rigortype", "= X.Y.Z"`）はリリースから取得したものです。その場合は代わりに下記のように`<LATEST>`のファイルを取得してアップグレードしてください。

それ以外の場合は、`.github/rigor/`に独自のバンドルとしてRigorをピン留めします。これによりアプリケーションの`Gemfile`には一切入らず、プロジェクトのRubyにも手を触れずに済みます。

**`<LATEST>`リリースに独自のlockfileが同梱されている場合**（v0.5.0以降のリリース）、どのマシンでもそのリリースがインストールされたときと同じ依存バージョンを得られるよう、そこからインストールします。同梱されている場合、以下は0で終了します:

```sh
curl -fsIL -o /dev/null https://github.com/rigortype/rigor/releases/download/v<LATEST>/rigortype-<LATEST>.Gemfile.lock
```

続いてリリースの`Gemfile`、lockfile、チェックサムを取得して検証し、最初の2つを`.github/rigor/`に配置します。チェックで`OK`以外が報告された場合は停止して報告してください。

```sh
mkdir -p .github/rigor && cd .github/rigor
base=https://github.com/rigortype/rigor/releases/download/v<LATEST>
for f in Gemfile Gemfile.lock SHA256SUMS; do curl -fsSLO "$base/rigortype-<LATEST>.$f"; done
shasum -a 256 -c rigortype-<LATEST>.SHA256SUMS   # またはsha256sum -c
mv rigortype-<LATEST>.Gemfile Gemfile
mv rigortype-<LATEST>.Gemfile.lock Gemfile.lock
rm rigortype-<LATEST>.SHA256SUMS
cd -
```

下のコマンドの`bundle install`行の先頭に`BUNDLE_FROZEN=true`を付けてインストールしてください。

それ以外の場合は、`.github/rigor/Gemfile`を作成し、制約に`<LATEST>`の最初の2要素を記述します（正確なバージョンはlockfileに記録されます）:

```ruby
source "https://rubygems.org"
ruby ">= 4.0.0", "< 4.2"
gem "rigortype", "~> 0.5"
```

コマンドラインでRuby 4.0を選択してインストールします:

```sh
mise install ruby@4.0
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle install
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor --version
```

asdfを使う場合は、1行目の代わりに4.0.xをインストールし（`asdf install ruby latest:4.0`）、他の2行の`mise exec ruby@4.0 --`の代わりに`ASDF_RUBY_VERSION=<that version>`を先頭に付けてください。rbenvを使う場合は、1行目の代わりに`rbenv install -l`から4.0.xをインストールし、`RBENV_VERSION=<that version>`をプレフィックスとして使ってください。いずれもない場合はケースDに従ってmiseをインストールしてください。`Gemfile`と`Gemfile.lock`をコミットします。

代わりにプロジェクトのmise設定に`gem:rigortype`行でピン留めしないでください。その行はRubyを記録しないため、チームメイトの`mise install`がそれで失敗します。プロジェクトにすでにある場合はユーザーに伝え、このバンドルが動作した後に削除することを提案してください。miseでは、設定ファイルがRuby 4.0を選択していないため、`mise prune`がこのバンドルの使うRuby 4.0を削除することがあります。上の最初の2つのコマンドで元に戻せます。

**このガイドの残りの部分やRigorスキルで`rigor`と書かれている箇所では、`BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor`を実行してください**（またはasdf / rbenvの形式）。ユーザーにもこれが実行するコマンドであることを伝えてください。ステップ3へ進みます。

---

### ケースA — miseが利用可能（推奨）

**miseとは？**
[mise](https://mise.jdx.dev/)はランタイムとツールのバージョンマネージャーです——`rbenv`と`nvm`を合わせたようなもので、タスクランナーも兼ねています。Rubyランタイム（Ruby、Node、Pythonなど）とツールgem（`rigortype`など）をプロジェクトごとにインストール・管理し、バージョンを`mise.toml`に記録してコードと一緒にコミットできます。他の貢献者やCIは`mise install`を実行するだけで、`Gemfile`を変更せずにそれらのバージョンを再現できます。

まずmiseがどのRigorバージョンを選択するか確認します。

```sh
mise latest gem:rigortype
```

それが`<LATEST>`より古い場合、miseは新しいリリースを保留しています——通常は`minimum_release_age`隔離（quarantine）によるもので、公開後の一定期間リリースを隠します（このとき`mise ls-remote gem:rigortype`は標準エラー出力に`1 newer gem:rigortype release hidden by minimum_release_age`と警告します）。引数なしの`mise use gem:rigortype`はエラーなしで古いバージョンをインストールしてしまうため、ここでエージェントが意図せず古いRigorを使ってしまう原因になります。この隔離はサプライチェーンの保護機能であるため、独断で回避しないでください。ユーザーに双方のバージョンを伝え、どちらをインストールすべきか尋ねてください。`mise settings get minimum_release_age`を実行すると、それが誰の設定によるものかが分かります。エラー（"not set"）の場合はmiseの組み込みデフォルトが有効であり`<LATEST>`を推奨できます。値が返る場合はユーザー自身が設定したものであるため、それを尊重することを推奨してください。

次に、ユーザーが同意したバージョンを指定してプロジェクトルートで実行します（プロジェクトがすでにRuby 4.0を選択している場合、最初のコマンドはスキップしてください）:

```sh
mise use ruby@4.0
mise use --pin gem:rigortype@<LATEST>
```

プロジェクトにインラインRBSコメント（`# @rbs`、`#:`、`# @extrbs`）がある場合は、`mise exec ruby@4.0 -- gem install rbs`も実行してください: それらには`rbs` 4.1以降が必要であり、RigorをインストールしてもRubyに同梱されている古い`rbs`は置き換わりません。

`mise use`はツールをインストールし、一ステップでバージョンを`mise.toml`に書き込みます。バージョンを共有するために`mise.toml`をコミットしてください。上記のようにバージョンを明示的に指定してください。明示的なバージョン指定であれば、隔離によって`mise latest`から隠されている場合でもインストールされます。

`--pin`は正確なRigorバージョン（`"gem:rigortype" = "X.Y.Z"`）を記録します。これがないとmiseは`"gem:rigortype" = "latest"`と書き込み、各マシンが最初にインストールするときにそのとき最新のものへ再解決します——つまりコミットされた`latest`はチームに1つの共有バージョンを与えません。トレードオフとして、pinはひとりでに動かず、`mise outdated`はpinされたツールを遅れているとは報告できません。アップグレードは新しいバージョンを指定して`mise use --pin gem:rigortype@<version>`を再実行します。`mise upgrade --bump gem:rigortype`は素の`mise use`と同じ隔離を経由します。

`~/.config/mise/config.toml`にあるユーザー全体の`gem:rigortype`エントリーは、このプロジェクトの外部で引き続き適用されます。古いバージョンが指定されている場合は言及してください。ただしユーザーの同意なしにグローバル設定を編集しないでください。

`gem:rigortype`は`rbs`も`PATH`に配置します: miseはそのgemの依存関係がインストールするすべての実行ファイルをラップし、そのラッパーはrigortype専用の`GEM_HOME`で実行されます。プロジェクトのbundleに`rbs`が含まれており（`Gemfile.lock`に直接、あるいはSteepや`rbs_rails`経由でリストされている場合）、かつbundleがデフォルトのパスを使用しているとき、`bundle exec rbs`はプロジェクトの`rbs`ではなくこのラッパーを実行してしまいます。その結果、gitソースのgemはrigortypeの`GEM_HOME`下で`is not yet checked out`となって失敗します。`vendor/bundle`などの設定されたパス下にインストールされたbundleは、`bundle exec`がそのパスの`bin`を先頭に配置するため影響を受けません。`Gemfile.lock`に`rbs`がリストされている場合にのみ、`mise exec -- bundle exec which rbs`を実行してください（現在いるシェルがまだ新しいツールを取得していない可能性があるため、素の`bundle exec which rbs`では見逃すことがあります）。`installs/gem-rigortype/`下のパスが出力された場合はユーザーに伝え、その修正はこのチェックアウトにローカルなものであることを伝えてください: `bundle config set --local path vendor/bundle`を実行した後に`bundle install`を実行すると、追跡対象外の`.bundle/config`が書き込まれ（チームメイトやCIはデフォルトのパスを維持します）、bundleが`vendor/`に配置され、Rigorがバンドルされた各gemの同梱`sig/`を読み取るようになります（[ADR-27](../adr/27-tool-distribution-model/)）。これを提案してください。ユーザーの同意なしにbundleのパスを変更してはなりません。

確認してください。

```sh
rigor --version
```

`rigor`が見つからない場合、miseがまだシェルに組み込まれていない可能性があります。次のいずれかを実行してください。

```sh
# インタラクティブシェル（~/.zshrcや~/.bashrcに永続的に追加）:
eval "$(mise activate zsh)"   # またはbash / fish

# またはshimsディレクトリを直接使用:
export PATH="$HOME/.local/share/mise/shims:$PATH"
```

その後、`rigor --version`を再実行してください。それでも失敗する場合は、`mise exec gem:rigortype -- rigor --version`を一時的な確認として実行してください。

---

### ケースB — asdfが利用可能

asdfにはgemバックエンドがないため、プロジェクトの傍らにRigorバージョンを記録できません。ケースPのバンドル（asdf形式）を使ってピン留めしてください。

---

### ケースC — Ruby 4.0がすでにPATHにあり、バージョンマネージャーがない

開発マシンでは、`mise install`と`mise exec ruby@4.0 --`プレフィックスなしでケースPのバンドルを使ってRigorをピン留めしてください。この場合、以下の`rigor`は`BUNDLE_GEMFILE=.github/rigor/Gemfile bundle exec rigor`になります。

使い捨て環境（CIジョブ、一時コンテナ）では、バージョンを指定してgemをインストールしてください:

```sh
gem install rigortype -v <LATEST>
rigor --version
```

プロジェクトにインラインRBSコメント（`# @rbs`、`#:`、`# @extrbs`）がある場合は、`gem install rbs`も実行してください: それらには`rbs` 4.1以降が必要であり、Rubyに同梱されている古い`rbs`はRigorをインストールしても置き換わりません。

---

### ケースD — miseがまだインストールされていない（ruby、asdfもなし）

まず公式のはじめかたガイドに従ってmiseをインストールしてください。
<https://mise.jdx.dev/getting-started.html>

そのページの一行スクリプトは次のとおりです。

```sh
curl https://mise.run | sh
```

miseをインストールしてシェルで有効化した後、**ケースA**に戻ってください。プロジェクトが別のRubyを選択している場合は**ケースP**に進んでください。

---

### 最終手段 — Docker

上記のいずれも環境で実行できない場合は、Dockerコンテナ内でRigorを実行できます。

```sh
docker run --rm -v "$(pwd):/app" -w /app ghcr.io/rigortype/rigor:latest check
```

このアプローチはコンテナファイルシステム境界によるオーバーヘッドがあり、エディタLSPとの統合も良くありません。ホスト側のRuby 4.0が本当に利用できない場合（たとえばWSLのないWindows）にのみ使用してください。他のすべての環境ではケースA〜Dを優先してください。

DockerではホストのPATHに`rigor`が存在しないため、ステップ3では代わりにイメージを確認します: `docker run --rm ghcr.io/rigortype/rigor:latest --version`。イメージはRubyGemsより1リリース遅れることがあります。不一致を失敗として扱うのではなく、そのバージョンをユーザーに報告してください。

---

## ステップ3 — インストールの確認

```sh
rigor --version
```

報告されるバージョンはステップ2でインストールしたものであるべきです（通常は`<LATEST>`）。それより古い場合、いまインストールしたものとは異なる`rigor`が実行されています。miseを使用している場合は、まずプロジェクトが何に解決されているかを確認してください。

```sh
mise exec -- rigor --version
mise which rigor
```

`mise exec`が新しいバージョンを報告する場合、シェルのPATHが古くなっています（非インタラクティブシェルは`mise use`後にmiseのアクティベーションを再実行しません）。`eval "$(mise hook-env)"`を実行するか、残りのステップで`mise exec -- rigor`を使用してください。それ以外の場合は`which -a rigor`を実行して古いインストールを見つけてください。確認なしに何かをアンインストールして解決しようとせず、ユーザーに伝えないまま古いバージョンで続行しないでください。コマンドが見つからない場合は、お使いのケースに合わせてステップ2を見直してください。

---

## ステップ4 — Rigorに次に何をすべきか尋ねる

`rigor`がPATHにある状態で、このプロジェクトの次ステップをRigorに選ばせましょう:

```sh
rigor skill describe
```

これはプロジェクトの現在の状態（設定 / ベースライン（baseline）/ `sig/` / CI）を報告し、理由とともに次に実行すべきスキルを推奨し、すべてのスキルをその現在の説明とともに列挙します。出力される`## Recommended next step`に従ってください——まだ`.rigor.yml`がないプロジェクトでは、それは`rigor-project-init`です:

```sh
rigor skill rigor-project-init
```

`rigor skill <name>`はSKILL定義を出力します——ファイルパスを含むヘッダーに続いてSKILL本文です。上から下まで従ってください。project-initスキルはプロジェクトのスタックを検出し、プラグインを提案し、`.rigor.dist.yml`を書き込み、必要に応じてベースラインをスナップショットします。プロジェクトのセットアップが済んだら、その次のステップのために`rigor skill describe`を再実行してください。

`rigor skill describe`が認識されない場合、お使いのRigorのバージョンが古く、ステップ1で見つかったバージョンになっていません。ステップ3に戻ってください。ユーザーの合意のもとで古いバージョンのまま進める場合は、`rigor skill rigor-project-init`を直接実行してください。
