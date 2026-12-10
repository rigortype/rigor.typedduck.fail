---
title: "Rigorのアップグレード: やるべきこと"
description: "rigortype/rigor docs/UPGRADE.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/UPGRADE.md"
sourcePath: "docs/UPGRADE.md"
sourceSha: "bf999b9b4d06e0d18ae7f905bd5f97eea43e6e97a8e133e7ff4e0fef99fe9321"
sourceCommit: "093cd73e92101b3c6a1ade861ff46ef45dacbe1c"
sourceDate: "2026-12-10T14:52:12+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

すでにRigorを使っている人とAIエージェント向けの手順書です。このページには現在の手順と習慣のみを記載しています。削除されたものはGit履歴に残ります。過去の版を読むには、GitHubでそのリリースのタグの`docs/UPGRADE.md`を開いてください。これが初版です。

バージョンをスキップしますか？ 新しい版では古い版にあった手順が省かれているため、現在のバージョンより後の各版と、それらのバージョンの**Upgrade note**エントリーもあわせて読んでください。`rigor docs upgrade`はインストールされているRigorの版を表示します。より新しい版はGitHubで参照してください。

エージェントへ: グローバル設定の変更、何かのアンインストール、またはプロジェクトが選択するRubyの変更を行う前に必ず確認してください。

## 一度だけ行うこと: プロジェクトがRigorをどう取得しているか確認する

プロジェクトの`Gemfile`、`mise.toml`、`.tool-versions`、CIワークフロー、`.github/rigor/`を確認し、`which -a rigor`を実行してください。

| 見つかったもの | やるべきこと |
| --- | --- |
| アプリケーションの`Gemfile`内の`rigortype` | プロジェクトのRubyの下で`bundle remove rigortype`を実行して`Gemfile.lock`からも削除し、その後ピン留め（下記）する。 |
| `gem:rigortype`行があり、プロジェクトのRubyが4.0ではない | その行を削除し、[ピン留めバンドル（pinned bundle）](../manual/01-installation/#secondary--a-pinned-bundle)を使う。 |
| グローバルインストールのみ（`mise use -g`、マシン上の`gem install`） | プロジェクトごとにピン留めし、ピンが動作することを確認してから、グローバルのものを削除する。 |
| リリースタグなしの`nix run`または`nix profile install` | バージョンを指定する: `nix run github:rigortype/rigor/v0.5.0#rigor -- check`。 |
| CIが`gem install rigortype`を実行している、またはバージョンなしのイメージタグを使っている | バージョンを指定する: `gem install rigortype -v 0.5.0`。 |
| `.github/rigor/Gemfile.lock`、またはRuby 4.0上のプロジェクトにおけるピン留め済み`gem:rigortype` | 変更不要。 |

ピン留めするには: Ruby 4.0とmiseを使うプロジェクトでは`mise use --pin gem:rigortype@0.5.0`を実行し、それ以外の場合は[ピン留めバンドル](../manual/01-installation/#secondary--a-pinned-bundle)を作成します。

## 次の習慣を改める

| 従来のやり方 | これからのやり方 |
| --- | --- |
| すべてのプロジェクト用にRigorを一度だけインストールする | 各プロジェクトの傍らにバージョンをコミットする。グローバルインストールはCIジョブとコンテナ向け。 |
| 別のRubyを使うプロジェクトで`mise use ruby@4.0`を実行する | プロジェクトのRubyには触れず、ピン留めバンドルを使う。 |
| ピン留めバンドルのあるプロジェクトで`rigor`と入力する | プロジェクトルートから下記のコマンドを実行する。 |
| エディタ、MCPクライアント、フック、スクリプトを素の`rigor`に向ける | プロジェクトのピン留め済みコマンドに向ける。 |
| バージョンを無指定のままにする（`latest`、素の`gem install`） | 使いたいバージョンを調べ、記録し、コミットの中で更新する。 |

## Rigorを実行する

ピン留めバンドルを使う場合、プロジェクトルートから次を実行します:

```sh
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle exec rigor check
```

新しいマシン上、または`mise prune`の後は、先にインストールします:

```sh
mise install ruby@4.0
BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle install
```

miseでピン留めされたRuby 4.0上のプロジェクトでは`rigor check`を実行します。多くのエージェントシェルのようにmiseが有効化されていない環境では、`mise exec -- rigor check`を実行します。

asdfまたはrbenvを使う場合は、このページのコマンド内の`mise exec ruby@4.0 --`の代わりに`ASDF_RUBY_VERSION=<a 4.0.x>`または`RBENV_VERSION=<a 4.0.x>`を書き、`mise install ruby@4.0`の代わりに`asdf install ruby <a 4.0.x>`または`rbenv install <a 4.0.x>`でそのRubyをインストールしてください。

## ピン留めされたバージョンをアップグレードする

1. 通過するすべてのバージョンについて、[changelog](https://github.com/rigortype/rigor/blob/master/CHANGELOG.md)の**Upgrade note**エントリーを読む。
2. ピンを更新する。自身の`Gemfile`を書いたピン留めバンドルの場合:

   ```sh
   BUNDLE_GEMFILE=.github/rigor/Gemfile mise exec ruby@4.0 -- bundle update rigortype
   ```

   [リリースの独自のlockfileから](../manual/01-installation/#from-the-releases-own-lockfile)インストールしたピン留めバンドル（`Gemfile`が`= X.Y.Z`で`rigortype`をピン留めしている）では、`bundle update rigortype`では更新されません。代わりに新しいバージョンでそのセクションのコマンドを繰り返してください: 新しいリリースの`Gemfile`、`Gemfile.lock`、および`SHA256SUMS`を取得して検証し、2つのファイルを置き換えて`BUNDLE_FROZEN=true`付きで`bundle install`を実行します。

   Ruby 4.0上のプロジェクトにおけるmiseピンの場合、`X.Y.Z`を新しいバージョンに置き換える:

   ```sh
   mise use --pin gem:rigortype@X.Y.Z
   ```

3. CI、イメージタグ、またはNixリリースタグが指定しているバージョンを一致するように変更する。
4. ピン留めコマンド経由で`rigor check`を実行し、ノートで求められた変更とともにピンをコミットする。

## 0.5.0への移行

ピンを移動した後、プロジェクトに以下がないか確認してください:

| プロジェクトにあるもの | やるべきこと |
| --- | --- |
| シグネチャ内の`%a{pure}`または`%a{rigor:v1:effect …}`、かつ`effects:`ブロックがない | エフェクトが既定でオンになったため、これらの境界がチェックされます。`rigor check`の報告内容を修正するか、ドキュメントとして残すために`.rigor.yml`に`effects: false`を記述してください。 |
| `.rigor.yml`またはシグネチャ内の0.4式の綴りのエフェクトラベル（`mutate.*`、`global.*`、`nondet*`、`io.fs*`、`io.net*`、…） | `effect.unknown-label`診断が名指しするとおりに各ラベルを書き換えてください。`rigor sig-gen --effect-envelopes`が書き出したエンベロープも含まれます（多くは`…, mutate.local`: `mutate.local`を削除してください）。その後、プロジェクトが`.rigor-effects.yml`をコミットしている場合は一度`rigor effects update`を実行してください。 |
| `rigor-rbs-inline`が読み取るインラインRBSのうち、`rbs-inline` gemのみが解釈する文法（`@rbs generic`、`@rbs!`、`@rbs inherits`、…） | `source-rbs-annotation-not-honoured`通知を確認してください。gemの解釈を維持するには、バンドルにgemを残したまま`reader: rbs-inline`を設定します（`plugins: [{ gem: rigor-rbs-inline, config: { reader: rbs-inline } }]`）。 |
| スクリプト内の`rigor plugin list`、`path`、`print`、または`root` | `rigor plugin --list`、`--path <name>`、`rigor plugin <name>`、および`--root`を使用してください。 |
| `Array#pop`から取得した値に対する`# rigor:disable` | `rigor check`が`suppression.unused`として報告したら削除してください。 |
