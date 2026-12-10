---
title: "Rigorのインストール"
description: "rigortype/rigor docs/manual/01-installation.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/01-installation.md"
sourcePath: "docs/manual/01-installation.md"
sourceSha: "9aec260aaed810beb9cd837395d0aebaf31d2f177fc2d57913e8cdc14bb02b0d"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-11-07T17:28:44+09:00"
translationStatus: "translated"
sidebar:
  order: 9001
---

Rigorはライブラリではなくツールです。リンターやコンパイラと同様に、プロジェクトを解析しますがランタイムの一部ではありません。**アプリケーションの`Gemfile`に追加しないでください**。`Gemfile`に記述すると、プロジェクト全体がRigorのRubyバージョンに縛られ、Rigorの依存関係がアプリケーションの依存関係解決に混入します。Rigorは独立してインストールし、プロジェクトに向けて使用してください。

RigorはRuby 4.0で動作します。これは自分のコードが対象とするRubyとは独立しています: `target_ruby:`設定キーでRigorに**自分の**プロジェクトが実行するRubyを伝えますが、両者は一致している必要はありません。Rigorはプロジェクト（ソース、`Gemfile.lock`、gemの`.rbs`ファイル）をデータとして読み込み、プロジェクトのgemを自身のプロセスにロードすることはありません。独立してインストールしても何も失われません。

すでにRigorをお使いの場合は、[Rigorのアップグレード](../../upgrade/)にやるべきことと変えるべき習慣がまとまっています。

> **AIコーディングエージェントを使っていますか？** Rigorのインストールとプロジェクトの設定を代わりにやってくれます。次のプロンプトを渡してください:
>
> ```
> Install Rigor in this project by following the instructions at
> https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
> ```
>
> エージェントが環境（mise / asdf / 素のRuby）を検出し、適切なツールをインストールして、`rigor-project-init`スキルに引き渡します（[Railsクイックスタート](../14-rails-quickstart/)のPath Aを参照）。下記のチャンネルは手動のルートです。

> **VS CodeでRigorを試すだけですか？** [Rigor拡張機能](https://github.com/rigortype/rigor/blob/master/editors/vscode/README.md)は`rigor`が見つからない場合、マシン上にすでにあるRuby 4.0（または`mise install ruby@4.0`が提供するもの）を使って自身のストレージ内にインストールすることを提案します。そのインストールはエディタ専用であり、`rigortype`をピン留めしているプロジェクトには決して使用されません。コマンドラインやCIには、以下のチャンネルを使用してください。

### お使いの言語でセットアップ

上のプロンプトはただの自然言語です。どの言語で頼んでも、エージェントは同じリンク先の手順に従います。つまりセットアップの対話全体を母語で進められます。下のすぐ使えるプロンプトはそれぞれ、エージェントにその言語で対話しながらセットアップを一緒に進めるよう明示的に依頼します:

<details data-lang-details>
<summary>お使いの言語でセットアップ</summary>

<details lang="ja"><summary>[ja] 日本語</summary>

```
日本語で対話しながら、このプロジェクトに Rigor をインストールする作業を一緒に進めてください。次の手順に従ってください:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="zh-Hans"><summary>[zh-Hans] 简体中文</summary>

```
请用简体中文与我互动，在此项目中安装 Rigor。请按照以下地址的说明操作:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="zh-Hant"><summary>[zh-Hant] 繁體中文</summary>

```
請用繁體中文與我互動，在此專案中安裝 Rigor。請依照以下網址的說明操作:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="ko"><summary>[ko] 한국어</summary>

```
한국어로 대화하면서 이 프로젝트에 Rigor를 설치하는 작업을 함께 진행해 주세요. 다음 주소의 안내를 따라 주세요:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="pt-BR"><summary>[pt-BR] Português (Brasil)</summary>

```
Vamos trabalhar juntos de forma interativa, em português brasileiro, para instalar o Rigor neste projeto. Siga as instruções em:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="pt"><summary>[pt] Português</summary>

```
Vamos trabalhar juntos de forma interativa, em português de Portugal, para instalar o Rigor neste projeto. Segue as instruções em:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="es"><summary>[es] Español</summary>

```
Trabajemos juntos de forma interactiva, en español, para instalar Rigor en este proyecto. Sigue las instrucciones en:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="vi"><summary>[vi] Tiếng Việt</summary>

```
Hãy trao đổi với tôi bằng tiếng Việt và cùng nhau cài đặt Rigor vào dự án này. Làm theo hướng dẫn tại:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="fr"><summary>[fr] Français</summary>

```
Travaillons ensemble de manière interactive, en français, pour installer Rigor dans ce projet. Suivez les instructions à l'adresse :
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="de"><summary>[de] Deutsch</summary>

```
Lassen Sie uns interaktiv auf Deutsch zusammenarbeiten, um Rigor in diesem Projekt zu installieren. Folgen Sie den Anweisungen unter diesem Link:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="it"><summary>[it] Italiano</summary>

```
Lavoriamo insieme in modo interattivo, in italiano, per installare Rigor in questo progetto. Segui le istruzioni a questo link:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="th"><summary>[th] ภาษาไทย</summary>

```
มาทำงานร่วมกันแบบโต้ตอบเป็นภาษาไทย เพื่อติดตั้ง Rigor ในโปรเจกต์นี้ โปรดทำตามคำแนะนำที่ลิงก์ต่อไปนี้:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="id"><summary>[id] Bahasa Indonesia</summary>

```
Mari bekerja sama secara interaktif dalam bahasa Indonesia untuk memasang Rigor pada proyek ini. Ikuti instruksi pada tautan berikut:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="pl"><summary>[pl] Polski</summary>

```
Pracujmy razem po polsku, w trybie interaktywnym, aby zainstalować Rigor w tym projekcie. Postępuj zgodnie z instrukcjami pod adresem:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="uk"><summary>[uk] Українська</summary>

```
Працюймо разом українською мовою в інтерактивному режимі, щоб встановити Rigor у цьому проєкті. Дотримуйтеся інструкцій за посиланням:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="ru"><summary>[ru] Русский</summary>

```
Давайте работать вместе в интерактивном режиме на русском языке, чтобы установить Rigor в этом проекте. Следуйте инструкциям по ссылке:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="ro"><summary>[ro] Română</summary>

```
Haideți să lucrăm împreună în mod interactiv, în limba română, pentru a instala Rigor în acest proiect. Urmați instrucțiunile de la adresa:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="tr"><summary>[tr] Türkçe</summary>

```
Türkçe iletişim kurarak bu projeye Rigor'u birlikte kuralım. Şu adresteki talimatları izleyin:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="ar" dir="rtl"><summary>[ar] العربية</summary>

```
لنعمل معًا بشكل تفاعلي وباللغة العربية لتثبيت Rigor في هذا المشروع. اتبع التعليمات الموجودة في:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

<details lang="fa" dir="rtl"><summary>[fa] فارسی</summary>

```
بیایید به‌صورت تعاملی و به زبان فارسی با هم کار کنیم تا Rigor را در این پروژه نصب کنیم. دستورالعمل‌های موجود در این آدرس را دنبال کنید:
https://raw.githubusercontent.com/rigortype/rigor/refs/heads/master/docs/install.md
```

</details>

</details>

## まず試す

[`mise`](https://mise.jdx.dev/)がインストールされていれば、プロジェクトで以下を実行します:

```sh
mise install ruby@4.0
MISE_RUBY_VERSION=4.0 mise x ruby@4.0 gem:rigortype@0.5.0 -- rigor check
```

どちらのコマンドもプロジェクトのRubyやmise設定ファイルを変更しません。`rigor check`は`.rigor/`配下にキャッシュを作成します。`mise install ruby@4.0`はRuby 4.0をmise自身のストアに置きます: すでにmiseにRuby 4.0がある場合はスキップしてください（何も入っていないと2つ目のコマンドが`requires configured install dependency 'ruby@4.0'`で失敗することがあります）。初回の実行では`MISE_RUBY_VERSION=4.0`が重要です: これがないとmiseはプロジェクト自身のRubyでgemをインストールしようとし、RigorのRuby要件で失敗します。miseを使わない場合は[Nix](#nix)または[コンテナイメージ](../11-ci/#コンテナイメージ)を使用してください。

## どのセットアップを残すか

| プロジェクト | Rigorのピン留め方法 |
| --- | --- |
| すでにRuby 4.0で動作している（または4.0を選択する） | [ランタイムバージョンマネージャー](#推奨-ランタイムバージョンマネージャー) |
| それ以外のRubyで動作している | [ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル) |
| CIジョブまたはコンテナ | [ピン留めされた`gem install`](#シンプルな代替手段-gem-install)または[コンテナイメージ](../11-ci/#コンテナイメージ) |

RubyGemsからのインストールでは`prism`と`rbs`のネイティブ拡張がコンパイルされることがあるため、マシンにCコンパイラと`make`が必要です。

## 推奨: ランタイムバージョンマネージャー

このセットアップは、すでにRuby 4.0で動作しているプロジェクト、またはこれからRuby 4.0を選択するプロジェクト向けです。バージョンファイルがないプロジェクトでも何らかのRubyで動作しているため、まず貢献者やCIが何を使っているか確認してください。バージョンマネージャーはディレクトリごとに1つのRuby選択を保持するため、それ以外のプロジェクトで以下のコマンドを実行するとアプリケーションのRubyが置き換わってしまいます;その場合は[ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル)を使ってください。

そこに`gem:rigortype`行だけをコミットしても回避にはなりません。`MISE_RUBY_VERSION=4.0 mise use --pin gem:rigortype`はその行を書き込みプロジェクトのRubyをそのまま残しますが、ピンにRubyが記録されません: チームメイトの素の`mise install`はプロジェクトのRubyでRigorをインストールしようとして失敗し、そのディレクトリでの`mise exec -- ruby`も同様に失敗し、`mise prune`はRigorが動作するRuby 4.0を削除してしまいます。すでにそのような行があるプロジェクトについては、[トラブルシューティング](../13-troubleshooting/#別のrubyのプロジェクトでのgemrigortypeピン留め)を参照してください。

[`mise`](https://mise.jdx.dev/)はランタイム/ツールバージョンマネージャーです（`rbenv` + `nvm`にパッケージランナーを加えたものと考えてください）。Ruby 4.0とRigorをまとめてインストールし、`Gemfile`を使わずにプロジェクト単位でピン留めします。

### miseが初めての場合

[mise自体のインストール](https://mise.jdx.dev/getting-started.html)後、2つのコマンドでRigorをセットアップできます:

```sh
mise use ruby@4.0               # このディレクトリのRubyを設定。すでに4.0を選択している場合はスキップ
mise use --pin gem:rigortype
```

miseを使ったことがない場合に知っておくべきことをいくつか紹介します:

- **`mise use`はプロジェクトレベルで動作します**。選択したバージョンを記録した`mise.toml`を*カレントディレクトリ*に書き込み、同じコマンドでツールもインストールします。別途インストールステップは不要です。（miseはasdf形式の`.tool-versions`も読み込みます。）
- **バージョンを共有するためにconfigをコミットしてください**。生成された`mise.toml`をGitにコミットすれば、すべての貢献者とすべてのCIの実行が同じバージョンを解決します。Rigorについてそれを保証するのが`--pin`です: `mise use ruby@4.0`はあなたが求めた精度を保ち`ruby = "4.0"`（任意の4.0.x）と書き込みますが、素の`mise use gem:rigortype`は保つべき要求バージョンがなく`"gem:rigortype" = "latest"`と書き込みます——これは*各マシンで、そのマシンが最初にインストールするとき*に最新のものへ解決されます。`--pin`を付けると正確なバージョンが記録されます。そして[Rigorを最新に保つ](#rigorを最新に保つ)を読んでください。pinとは、あなたが動かすまで動かないバージョンのことです。
- **`-g`は使い捨て環境向けにとどめてください**。`mise use -g`はmiseのグローバルconfigに書き込み、プロジェクトの横に何も記録しないため、貢献者とCIで異なるRigorバージョンが使われてしまう可能性があり、`-g ruby@4.0`はデフォルトのRubyも変更してしまいます。

gemの名前は`rigortype`で、インストールされる実行ファイル（実際に使うコマンド）は`rigor`です。

プロジェクトのbundleに`rbs`がリストされている場合、`gem:rigortype`が`PATH`に配置する`rbs`がプロジェクト自身の`rbs`をシャドウする可能性があります; [インストールガイドの`rbs`シャドウに関する注記](../../install/#ケースa--miseが利用可能推奨)を参照してください。

### `rigor`を`PATH`に追加する

ツールをインストールするだけでは不十分です。miseが環境に組み込まれて初めて`rigor`が`PATH`に到達します。miseの[shimsガイド](https://mise.jdx.dev/dev-tools/shims.html)では2つのメカニズムを説明しています:

- **`mise activate`**: `eval "$(mise activate zsh)"`をシェルrc（`~/.zshrc`; bashとfishの同等物は[miseのドキュメント](https://mise.jdx.dev/getting-started.html)に記載）に追加します。プロジェクトに`cd`すると`rigor`が`PATH`に追加されます。インタラクティブシェルに最適です。
- **shims**: `~/.local/share/mise/shims`配下の固定実行ファイルです。そのディレクトリを`PATH`に追加します:

  ```sh
  export PATH="$HOME/.local/share/mise/shims:$PATH"
  ```

  または`mise activate <shell> --shims`を実行します。Shimsは`cd`フックが発火しない場所（`rigor lsp`を起動するエディタ、スクリプト、一部のCI）でも機能します。miseはインストール時に`rigor` shimを自動的に作成します。

どちらの方法でもmiseが組み込まれていない場合でも、`mise exec gem:rigortype -- rigor`で明示的にRigorを実行できます。エディタ側については[エディタ統合](../09-editor-integration/)を参照してください。

### Rigorを最新に保つ

Rigorは頻繁にリリースされます。どうアップグレードするかは、configが何を記録しているかに依存します——そして1つのケースでは、miseがアップグレードの存在を教えてくれないと知っているかどうかに依存します。

- **`"gem:rigortype" = "latest"`** —— 素の`mise use gem:rigortype`が書き込むものです。`mise upgrade gem:rigortype`で最新リリースに移動します。
- **正確なpin** —— `--pin`または`mise use gem:rigortype@X.Y.Z`による`"gem:rigortype" = "X.Y.Z"`です。この場合、`mise upgrade`は**それを動かさず、`mise outdated`もそれを報告しません**。どちらもインストール済みバージョンをconfigが要求する範囲と比較しますが、正確なpinは自分自身だけを含む範囲なので、pinされたRigorはどれほど後れを取っていても、いつまでも自分は最新だと報告します。`--bump`を使ってください。これは最新リリースをインストールし、*かつ*pinを書き換えます:

  ```sh
  mise upgrade --bump gem:rigortype
  ```

どちらも回避すべきバグではありません——何もしないpinは、機能しているpinです。しかしこれは、pinされたセットアップには新しいRigorが存在するという受動的なシグナルがないことを意味します: `--bump`は、見る方法であると同時に動かす方法でもあるのです。

**Rubyを変更した後**。miseの`gem:`バックエンドは各ツールをインストール時にアクティブだったRubyに対してインストールします。その[gemバックエンドのドキュメント](https://mise.jdx.dev/dev-tools/backends/gem.html)は、「gemパッケージが使うrubyバージョンが（miseまたはシステムのrubyによって）変わった場合、gemを再インストールする必要があるかもしれない」と述べています。Rigorがpinした`ruby@4.0`はこれを稀にします——4.0.x内のパッチアップグレードは自動的に追随されます——が、そのRubyを削除または置き換えた場合は再インストールしてください:

```sh
mise install -f gem:rigortype     # or, for every gem-backend tool:
mise install -f "gem:*"
```

素の`gem install`（下記）では、同等の操作は`gem update rigortype`です。

## asdf

`asdf`には汎用的なgemバックエンドがないため、Ruby 4.0を提供できてもRigorバージョンをプロジェクトの横に記録することはできません。[ピン留めされたバンドル](#セカンダリ-ピン留めされたバンドル)でRigorをピン留めし、コマンドごとにRubyを選択してください。これによりプロジェクトの選択をそのまま残せます:

```sh
asdf plugin add ruby        # once, if the ruby plugin isn't added yet
asdf install ruby latest:4.0
ASDF_RUBY_VERSION=<that version> BUNDLE_GEMFILE=.github/rigor/Gemfile bundle install
ASDF_RUBY_VERSION=<that version> BUNDLE_GEMFILE=.github/rigor/Gemfile bundle exec rigor check
```

## セカンダリ: ピン留めされたバンドル

これは4.0以外のRubyで動作するプロジェクト向けのセットアップです: プロジェクトの横にRigorをピン留めし、プロジェクトのRuby選択はそのまま残します。

本章冒頭のルールは、あなたの*アプリケーションの*`Gemfile`——Bundlerがアプリのgemに対して解決し、そのエントリーを`Bundler.require`が起動時にロードするもの——についてのものです。Bundlerに反対するルールではありません。Rigorだけを含み、別途解決して`BUNDLE_GEMFILE`で選択する`Gemfile`は、この禁止事項が守ろうとするすべての性質を保ちます: あなたのアプリケーションの依存関係グラフがRigorのそれと出会うことは決してなく、あなたのアプリケーションのRubyがRigorのそれによって制約されることも決してありません。

それを`Gemfile.lock`とともに、RigorのCIテンプレートが使用するパスである`.github/rigor/`にコミットしてください。VS Code拡張機能はそれを実行し（検出種別`pinned-bundle`、マネージドRigorと同様の方法で見つかるRuby下で実行され、ロックファイルの`RUBY VERSION`またはGemfileの`ruby`行に一致するものを優先; `rigor.server.bundleGemfile`で別の場所を指定可能）、ピン留めされている間は決して別のRigorを実行しません。`rigor doctor`はまだこれを認識しません（[#2751](https://github.com/rigortype/rigor/issues/2751)）:

```ruby
# .github/rigor/Gemfile
source "https://rubygems.org"
ruby ">= 4.0.0", "< 4.1"
gem "rigortype", "~> 0.5"
```

各コマンドは通常プロジェクトのRubyとは異なるRuby 4.0下で実行する必要があるため、コマンドラインでそれを選択します:

```sh
# miseの場合
mise install ruby@4.0
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle install
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor check
# rbenvの場合
BUNDLE_GEMFILE=.github/rigor/Gemfile RBENV_VERSION=4.0.5 bundle exec rigor check
```

miseでは、どの設定ファイルもそのRuby 4.0を選択していないため、`mise prune`がそのRubyとそこにインストールされたgemを削除することがあります;その場合は後から`mise install ruby@4.0`と`bundle install`を再実行してください。

`.github/rigor/`内の`.ruby-version`はそれを選択しません。Rigorはプロジェクトルートから実行されるためです。また、その`#!/usr/bin/env ruby`がプロジェクトのRubyを実行してしまうBundler binstubも同様です。

同じピン留めがローカル実行とCIの双方で機能し、Dependabotがそれを最新に保つことができ（CIの章の[Rigorバージョンのピン留め](../11-ci/#rigorバージョンのピン留め)を参照）、サードパーティのRigorプラグインgemを置く場所にもなります。それが**行わない**のはRubyの提供です: すべての`bundle exec`はすでにRuby 4.0下で実行されていなければならず、`ruby`行がそれをチェックします。上記の`Gemfile`では、ロックファイルはインストール時にBundlerが解決した依存関係バージョンを記録するため、別のマシンで新たに解決すると異なるバージョンになることがあります;下記のリリース自身のロックファイルを使うとそれらを固定できます。

すでにRuby 4.0で動作しているプロジェクトでは、`bundle exec`の要らない`mise use --pin gem:rigortype`よりも可動部が多くなります;チームがすでにすべてをBundler経由で実行している場合や、プラグインgemが必要な場合にそこで使ってください。同じ`BUNDLE_GEMFILE`とRuby 4.0の下で`bundle update rigortype`を実行してアップグレードし、新しいロックファイルをコミットしてください。

### リリース自身のlockfileから

v0.5.0以降の各リリースには、[GitHubリリース](https://github.com/rigortype/rigor/releases)に、そのリリースが解決・インストールされたときの`Gemfile`と`Gemfile.lock`、および両方の`SHA256SUMS`が添付されています。frozenでインストールすると、すべてのマシンで同じ依存関係バージョンになり、Bundlerはダウンロードする各gemをロックファイルの`CHECKSUMS`セクションにあるチェックサムと照合します。これらは上記の`Gemfile`を置き換えます; `v`に（これらを添付しているリリースの）バージョンを設定してください:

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

両方のファイルをコミットしてください。この`Gemfile`は`rigortype`を厳密にピン留めする（`= X.Y.Z`）ため、`bundle update rigortype`では動きません: 次のバージョンでコマンドを繰り返してアップグレードしてください。Dependabotの更新はピンを変更してロックファイルを自身で解決するため、最新には保たれますがリリース自身のロックファイルではなくなります。VS Code拡張機能のマネージドRigorはこれらのファイルから独自にインストールします（[エディタ統合](../09-editor-integration/)を参照）。

## シンプルな代替手段: gem install

CIジョブやコンテナなど、すでにRuby 4.0が動作している使い捨て環境では、バージョンを指定してgemをインストールします:

```sh
gem install rigortype -v 0.5.0
```

gemの名前は`rigortype`です（`rigor`はすでにRubyGemsで取得済みです）。インストールされる実行ファイルは`rigor`です。開発マシンでは上記のセットアップのいずれかを優先してください: これはプロジェクト単位で何も記録しないため、ローカルの実行とCIがずれることがあります。

またこの方法では、Rigorがあなたの作業と1つのRubyを共有したままになります。これがバージョンマネージャーを先に挙げている、より深い理由です。RubyGemsがインストールする実行ファイルは`#!/usr/bin/env ruby`で始まるため、*呼び出した瞬間に*`PATH`の先頭にある`ruby`の下で実行されます——そしてRigorはRuby 4.0を必要とする一方、あなたのプロジェクトはそれぞれ独自のバージョンをpinするため、Ruby 3.xのプロジェクト内で`rigor`を実行すると、起動する前に失敗します。一度インストールされれば、miseの`gem:`バックエンドからのツールにはこの失敗モードがありません: プライベートなgemディレクトリを持ち、実行ファイルはそれがインストールされたRuby上で動作します。

## Nix

Nixを使用している場合、RigorのflakeはRuby 4.0をクロージャに含むパッケージとして実行ファイルを公開しています。ホストに他のものをインストールする必要はありません:

```sh
# インストールせずに実行:
nix run github:rigortype/rigor/v0.5.0#rigor -- check

# またはプロファイルにインストール:
nix profile install github:rigortype/rigor/v0.5.0
```

## コンテナ内での開発

devコンテナ内で開発している場合、コンテナ内ではなく**ホストOS**にRigorをインストールしてください。コンテナのファイルシステムとプロセス境界をまたいで解析するとオーバーヘッドが生じます。ホスト側のRuby 4.0の提供が難しいWindowsでは、コンテナ内にRigorをインストールする方が良い選択です。

## 継続的インテグレーション

RigorをCIに組み込む方法は専用の章で説明しています。[CIでのRigor実行](../11-ci/)を参照してください。
