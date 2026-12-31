---
title: "Rigorのアップグレード: やるべきこと"
description: "rigortype/rigor docs/UPGRADE.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/UPGRADE.md"
sourcePath: "docs/UPGRADE.md"
sourceSha: "40630cb15388c92620eeb20037d9d71466f368480616871c0180b03be99f2298"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-27T20:43:50Z"
translationStatus: "translated"
sidebar:
  order: 9050
---

すでにRigorを使っている人とAIエージェント向けの手順書です。このページには現在の手順と習慣のみを記載しています。削除されたものはGit履歴に残ります。過去の版を読むには、GitHubでそのリリースのタグの`docs/UPGRADE.md`を開いてください。前の版は[v0.5.0版](https://github.com/rigortype/rigor/blob/v0.5.0/docs/UPGRADE.md)です。

バージョンをスキップしますか？ 新しい版では古い版にあった手順が省かれているため、現在のバージョンより後の各版と、それらのバージョンの**Upgrade note**エントリーもあわせて読んでください。`rigor docs upgrade`はインストールされているRigorの版を表示します。より新しい版はGitHubで参照してください。

エージェントへ: グローバル設定の変更、何かのアンインストール、またはプロジェクトが選択するRubyの変更を行う前に必ず確認してください。

## 一度だけ行うこと: プロジェクトがRigorをどう取得しているか確認する

プロジェクトの`Gemfile`、`mise.toml`、`.tool-versions`、CIワークフロー、`.github/rigor/`を確認し、`which -a rigor`を実行してください。

| 見つかったもの | やるべきこと |
| --- | --- |
| アプリケーションの`Gemfile`内の`rigortype` | プロジェクトのRubyの下で`bundle remove rigortype`を実行して`Gemfile.lock`からも削除し、その後ピン留め（下記）する。 |
| `gem:rigortype`行があり、プロジェクトのRubyが4.0または4.1ではない | その行を削除し、[ピン留めバンドル（pinned bundle）](../manual/01-installation/#secondary--a-pinned-bundle)を使う。 |
| グローバルインストールのみ（`mise use -g`、マシン上の`gem install`） | プロジェクトごとにピン留めし、ピンが動作することを確認してから、グローバルのものを削除する。 |
| リリースタグなしの`nix run`または`nix profile install` | バージョンを指定する: `nix run github:rigortype/rigor/v0.5.1#rigor -- check`。 |
| CIが`gem install rigortype`を実行している、またはバージョンなしのイメージタグを使っている | バージョンを指定する: `gem install rigortype -v 0.5.1`。 |
| `.github/rigor/Gemfile.lock`、またはRuby 4.0または4.1上のプロジェクトにおけるピン留め済み`gem:rigortype` | 変更不要。 |

miseでピン留めするには: **Ruby 4.0**では`mise use --pin gem:rigortype@0.5.1`を実行します。**Ruby 4.1**では、rigortype **0.5.2以降**のみをピン留めしてください（0.5.2+が公開されたら`mise use --pin gem:rigortype@X.Y.Z` ── `@0.5.1`は4.1ホスト上で動作しないため指定**しない**でください）。それ以外のRubyでは[ピン留めバンドル](../manual/01-installation/#secondary--a-pinned-bundle)を作成します。

## 次の習慣を改める

| 従来のやり方 | これからのやり方 |
| --- | --- |
| すべてのプロジェクト用にRigorを一度だけインストールする | 各プロジェクトの傍らにバージョンをコミットする。グローバルインストールはCIジョブとコンテナ向け。 |
| 別のRubyを使うプロジェクトで`mise use ruby@4.0`を実行する | プロジェクトのRubyには触れず、ピン留めバンドルを使う。 |
| ピン留めバンドルのあるプロジェクトで`rigor`と入力する | プロジェクトルートから下記のコマンドを実行する。 |
| エディタ、MCPクライアント、フック、スクリプトを素の`rigor`に向ける | プロジェクトのピン留め済みコマンドに向ける。 |
| バージョンを無指定のままにする（`latest`、素の`gem install`） | 使いたいバージョンを調べ、記録し、コミットの中で更新する。 |

## Rigorを実行する

現在のリリースにおけるRigorのホストRubyは4.0、またはrigortype 0.5.2以降における4.1です。以下のコードブロック内のコマンドは**Ruby 4.0**を使用しています。4.1では、`ruby@4.1`（または対応する`asdf` / `rbenv`のバージョン）と0.5.2+のgemピンを使用してください。

ピン留めバンドルを使う場合、プロジェクトルートから次を実行します:

```sh
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor check
```

新しいマシン上、または`mise prune`の後は、先にインストールします:

```sh
mise install ruby@4.0
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle install
```

miseでピン留めされた**Ruby 4.0**上のプロジェクトでは`rigor check`を実行します。多くのエージェントシェルのようにmiseが有効化されていない環境では、`mise exec -- rigor check`を実行します。**Ruby 4.1**では、0.5.2以降のrigortypeピンを指定して`mise exec ruby@4.1 --`の下で同じコマンドを実行してください。

Ruby 4.0でasdfまたはrbenvを使う場合は、上記のコードブロック内のコマンドの`mise exec ruby@4.0 --`の代わりに`ASDF_RUBY_VERSION=<a 4.0.x>`または`RBENV_VERSION=<a 4.0.x>`を書き、`mise install ruby@4.0`の代わりに`asdf install ruby <a 4.0.x>`または`rbenv install <a 4.0.x>`でそのRubyをインストールしてください。Ruby 4.1では、`4.1.x`と`mise exec ruby@4.1 --`に置き換えてください。

## ピン留めされたバージョンをアップグレードする

1. 通過するすべてのバージョンについて、[changelog](https://github.com/rigortype/rigor/blob/master/CHANGELOG.md)の**Upgrade note**エントリーを読む。
2. ピンを更新する。自身の`Gemfile`を書いたピン留めバンドルの場合:

   ```sh
   BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle update rigortype
   ```

   [リリースの独自のlockfileから](../manual/01-installation/#from-the-releases-own-lockfile)インストールしたピン留めバンドル（`Gemfile`が`= X.Y.Z`で`rigortype`をピン留めしている）では、`bundle update rigortype`では更新されません。代わりに新しいバージョンでそのセクションのコマンドを繰り返してください: 新しいリリースの`Gemfile`、`Gemfile.lock`、および`SHA256SUMS`を取得して検証し、2つのファイルを置き換えて`BUNDLE_FROZEN=true`付きで`bundle install`を実行します。

   **Ruby 4.0**におけるmiseピンの場合、`X.Y.Z`を新しいバージョンに置き換える:

   ```sh
   mise use --pin gem:rigortype@X.Y.Z
   ```

   **Ruby 4.1**では、アップグレード時もピンを**0.5.2以降**に保ってください（`mise use --pin gem:rigortype@X.Y.Z`）。

3. CI、イメージタグ、またはNixリリースタグが指定しているバージョンを一致するように変更する。
4. ピン留めコマンド経由で`rigor check`を実行し、ノートで求められた変更とともにピンをコミットする。
