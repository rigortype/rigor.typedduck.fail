---
title: "`rigor`ランチャー — #3632の設計方針"
description: "rigortype/rigor docs/notes/20261203-rigor-launcher-design.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261203-rigor-launcher-design.md"
sourcePath: "docs/notes/20261203-rigor-launcher-design.md"
sourceSha: "b83f9830b7bb02dad4a9486f7090edd1ade63b3ff082310af9ad54c952aa7c36"
sourceCommit: "386dbefb78394afe8be1bc8af033dce7b64106ba"
translationStatus: "translated"
sidebar:
  order: 20267203
---

日付: 2026-12-03。

ステータス: **設計ドラフト**（Rigor 0.4.9時点）。メンテナーは「決定事項」の3点を選択した。それ以外はまだどのADRでも批准されていない提案である。ADR-27が引き続き拘束力を持つ。

根拠: [ADR-27](../../adr/27-tool-distribution-model/)、[ADR-95](../../adr/95-homebrew-tap-deferral/)、[インストールチャネルの評価](../20260717-install-channel-evaluation/)、および2026-12-03に実施した2つの独立した設計コンサルテーション（Claude Opus 5.5およびClaude Fable 5.2）。

## 問題

Rigorを実行するには3つの作業が必要となる。プロジェクトの傍らにバージョンをピン留め（pin）すること、そのバージョンが必要とするRubyを提供すること、そして互いの環境を他方に漏らさずに起動することである。Rigor以外のRubyを使うプロジェクトに対してこれら3つをすべてこなすコマンドラインチャネルは存在しないため、ユーザーは手作業で組み合わせている（[#3632](https://github.com/rigortype/rigor/issues/3632)）。ADR-27 WD2はすでにRigorのRubyを実行しているプロジェクトにしか成り立たない。

## 決定事項（メンテナー、2026-12-03）

1. ランチャーはネイティブバイナリではなく、**POSIX `sh`プリアンブル（preamble）を先頭に置いた単一のRubyファイル**とする。
2. プロジェクト内（コミットされた`bin/rigor`）とユーザー単位（試行、およびユーザーがコミットできないリポジトリ向け）の**両方**に配置する。プロジェクトのピン留めが常に優先される。
3. Rubyのプロビジョニングは**段階的にダウンロードまで拡張する**: ステージ1はローカルのRuby 4.xを探し、見つからなければ入手方法を説明する。ステージ2はビルド済みRubyをダウンロードして検証する。

代替案であるRubyを同梱した自己完結型アーカイブ（Fableコンサルテーションの推奨）は採用されなかった。#926はその評価の場として残し、ステージ2でその結果を取り込む可能性がある。

## 提案された挙動

| ステップ | 挙動 |
| --- | --- |
| プリアンブル | `RUBYOPT` / `RUBYLIB`を退避してunsetし、ブートストラップRubyを選んでRuby部分を実行する。 |
| ピンの探索 | 作業ディレクトリから上位へ`.github/rigor/Gemfile.lock`を探す。`RIGOR_VERSION`で上書きできる。ピンがない場合はユーザー単位のデフォルトを使い、その旨をstderrに出力する。 |
| Rubyの探索 | ピン留めされた`rigortype`から要件を取得し、lockの`RUBY VERSION`のマイナーバージョンを優先する。バージョンマネージャーのインストールディレクトリを読み取り、バージョンマネージャー自体は決して実行しない。 |
| インストール | lockfileのダイジェストをキーとするユーザー単位のストアへ、`bundle install`をfrozenで実行する。プロジェクト内には何も書き込まない。 |
| 起動 | `GEM_HOME`、`GEM_PATH`、`BUNDLE_*`を消去（ミラーと認証情報は保持）したうえでRubyを絶対パスでexecする。RigorのRubyを`PATH`の先頭に追加しない。子プロセス用に元の値を保持する。 |
| 子プロセス | Rigorがプロジェクト自身のコマンドを実行するときは元の環境を復元する（見つかった該当箇所は`Protection::TestSuiteOracle`の1か所のみ）。 |
| ピン留め | 明示的な`rigor pin [VERSION]`のみがGemfileとlockfileを書き込む。 |
| エディタ | `rigor runtime resolve --json`をランチャーが応答し、VS Code拡張機能にそのためのkindを追加する。これによりADR-27 WD10の`rigor runtime`ヘルパーがgemの外へ移る。 |

ランチャーのソースは`rigortype`の内部に同梱して配布されるため、その保守はリリースのケイデンスに従う（ADR-95の基準）。コミットされたコピーが古くなることはあり得るため、`rigor doctor`がそれを報告すべきである。

## 2026-12-03の計測結果（macOS、arm64）

- `/usr/bin/ruby`は2.6.10である。
- 満たせない`Gemfile`があるディレクトリで`RUBYOPT=-rbundler/setup`を付けて素のRubyスクリプトを実行すると、1行目の前に`Bundler::GemNotFound`で失敗する。これがプリアンブルを必要とする理由である。
- プロトタイプのプリアンブル（`#!/bin/sh`、`unset RUBYOPT RUBYLIB`、`exec ruby --disable-gems -x "$0" "$@"`、続けて`#!ruby`）は同じ干渉する`RUBYOPT`の下で動作し、スペースを含む引数も保持し、退避した値をそのまま渡した。
- `/usr/bin/ruby file`および`/usr/bin/ruby -x file`はプリアンブルを実行せずにRuby部分を実行したため、その経路では`RUBYOPT`の保護が効かない。Windowsは未計測。
- `Bundler.with_unbundled_env`は`GEM_HOME`を保持する（Ruby 4.0.5で確認）。

## 2026-12-04の計測結果: `mise`単独でのピン留め

mise 2026.10.9、macOS arm64、rigortype 0.4.9、`ruby = "3.3"`のプロジェクト。メンテナーは使い捨てのmiseのdata、config、state、cacheディレクトリ上で、空の環境に`MISE_YES=1`、`MISE_RUBY_COMPILE=false`（第2ラウンドからはさらに`MISE_FETCH_REMOTE_VERSIONS_TIMEOUT=30s`）を加えた状態から3ラウンドのプローブスクリプトを実行した。

miseがインストールするRubyは`gem install`のたびに`mise reshim`を実行するが、最初の2ラウンドでは`mise`が`PATH`になかったため、Ruby 4.0へのインストールは完了できなかった。`install_env`、2つのRuby、タスクレベルの行はそのラウンドに由来し、いずれもより早い段階の`required_ruby_version`で失敗した。それ以外の行は`mise`を`PATH`に置いた第3ラウンドに由来する。mise v2026.10.9のソースでは、gemバックエンドは設定のツール要求からRubyを取得しており、`install_env`やタスクレベルのツールはそこに入らない。

| ケース | 結果 |
| --- | --- |
| 試行コマンド、Ruby 4.0未インストール（3回実行） | 失敗: `requires configured install dependency 'ruby@4.0'`。各実行はまず`ruby@4.0`の解決が3.00秒でタイムアウトしたと警告した（miseの設定リファレンスでは`mise exec`によるルックアップをリトライなしで3秒に制限している）。これが原因かどうかは未確定 |
| `mise install ruby@4.0`の後、試行コマンド | 実行成功。`mise.toml`は変更なし |
| 同上、続けて`MISE_RUBY_VERSION=4.0 mise use --pin gem:rigortype@0.4.9` | gem行のみが書き込まれ、プロジェクトは3.3のまま`rigor`が動作した |
| チームメイト: `mise install ruby@4.0`、`MISE_RUBY_VERSION=4.0 mise install`、`mise install` | 実行成功 |
| チームメイト: `mise install`単独 | `required_ruby_version`で失敗。続けて`mise exec -- ruby`も失敗 |
| ツールに対する`install_env = { MISE_RUBY_VERSION = "4.0" }` | 3.3でインストールされ失敗 |
| `ruby = ["3.3", "4.0"]` | 3.3でインストールされ失敗 |
| タスクレベルの`tools`としてのRuby 4.0とgem | 3.3でインストールされ失敗 |
| ピン留め成功後の`mise prune` | Ruby 4.0が削除され、その後`rigor`は3.3の下で実行されて`Checked in 'GEM_PATH=…'`で失敗した |

未実行: 削除されたインストールの修復、壊れたプロジェクトからのgem行の削除、およびピン留めされたバンドル（bundle）やその後の復旧に対する`mise prune`。miseの`prune`のヘルプには、`mise exec <TOOL>@<VERSION>`または`MISE_<TOOL>_VERSION`経由でのみインストールされたバージョンは削除されると書かれている。

したがって、`mise`単独ではそのようなプロジェクトにコミット可能なピン留めを提供できない。ランチャー側の教訓としては、バージョンマネージャーから借りるRubyは消える可能性があるため、起動のたびに存在を確認しなければならない。

## 未計測

- Linux上、未インストールのRubyを指すrbenvやmiseのshimの下、およびWindows上でのプリアンブル。
- ランチャーがサポートすべき最も低いブートストラップRuby（macOS向けには2.6が候補）。
- あるプラットフォームで作成したlockfileが他のプラットフォームでfrozenインストールできるか、またRubyの下限バージョン変更をまたいでDependabotが`.github/rigor/`を更新できるか（[#1693](https://github.com/rigortype/rigor/issues/1693)）。
- 漏洩した環境下での`coverage --mutation --with-tests`のエンドツーエンド実行。
- Linux上の`mise`、および2026.10.9以外のリリース。

## ステージ

0. **#3632で完了:**ドキュメント化されたレシピ、CIテンプレートでのバージョンピン留め、Cコンパイラの前提条件、およびWD2とWD6に対するADR-27の改定。
1. ローカルのRubyを見つけてピン留めをインストールするランチャー。Rigor内での環境復元。`doctor`での報告。VS Codeのランチャーkind。
2. リリースが生成するlockfile（[#2754](https://github.com/rigortype/rigor/issues/2754)）、続けて検証済みのビルド済みRubyダウンロード。

## 未決事項

- ダウンロードするRubyの提供元: ダイジェストでピン留めされたサードパーティビルドか、自前ビルドか（ADR-31）。
- GitHub以外でホストされているプロジェクトでもピン留めパスを`.github/rigor/`のままにするか。
- ユーザー単位の`rigor`とgemのbinstubの両方が`PATH`にある場合の命名。
- ランチャーが存在するようになった後、グローバルインストールを使い捨て環境に限定するADR-27 WD6の制限が変わるか。
- 新しいADRにするか、ADR-27の改定にするか。

## リスク

- Ruby 4.xもCコンパイラも持たないユーザーは、ステージ2まで状況が改善しない。
- ストア、ロック、ミラー、プロキシが第2のパッケージマネージャーへと肥大化する恐れがある。VS Code拡張機能のランタイムコードは約2,100行ある。機能リストは閉じたままに保つこと。
- 古いレシピを見出しから外さない限り、ランチャーが単にもう1つのチャネルを増やすだけになる。
