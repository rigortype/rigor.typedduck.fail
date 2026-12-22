---
title: "設定 — `.rigor.yml`のセマンティクス"
description: "rigortype/rigor docs/internal-spec/config.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/config.md"
sourcePath: "docs/internal-spec/config.md"
sourceSha: "496d0fe41503c9e5001dbca3dedc7fc462e3ffbe60a71f1531b1602c35863b41"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。`.rigor.yml`の検証ティア、権威あるアーティファクト、パス解決、および予約名前空間を規定します（[ADR-99](../../adr/99-config-schema-authority/)。矛盾する場合はこのドキュメントが拘束します）。ユーザー向けキーリファレンス: [マニュアル第3章](../../manual/03-configuration/)。互換性サーフェス（surface）: [`docs/compatibility.md`](../../compatibility/)。

## 信頼できる情報源

| アーティファクト | 所有するもの |
| --- | --- |
| [`lib/rigor/configuration/defaults.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/defaults.rb)、[`lib/rigor/configuration/coercion.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/coercion.rb) | `DEFAULTS`（キーとデフォルト）および強制変換器（coercer）（`coerce_effects`、`coerce_effects_snapshot`、`coerce_effects_policy`は`lib/rigor/configuration.rb`に存在）。 |
| [`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json) | § 予約名前空間を含むすべてのキーの権威ある宣言シェイプ（shape）（`rigor-rs`でもそのままベンダリング）。 |

`rigor init`の`# yaml-language-server: $schema=` URLとスキーマの`$id`は一致し、かつ解決しなければなりません（MUST）（壊れたURLはエディタ検証を無言で無効化します）。

## 3つの検証ティア

| ティア | チェッカー | タイミング | 失敗時 |
| --- | --- | --- | --- |
| **1. スキーマ** | エディタ / CI | 編集時 | エディタの波線。**ランタイムへの影響なし**。 |
| **2. `Configuration`のロード** | この実装 | ロード時 | `Rigor::ConfigurationError`（`ArgumentError`）— 実行停止（`rigor: <message>`、終了コード`64`）。 |
| **3. 設定監査** | この実装 | チェック時 | STDERR警告 + `--format=json`の`config_warnings`（**終了コードは不変**）。言語サーバー（language server）は変更されたセットごとに1回`window/showMessage`を表示し、`config`を取るMCPツールは`config_warnings`を添付します（[`mcp.md`](../mcp/#additional-content-blocks)）。 |

**ティア2の詳細:**
- 処理を進められないシェイプを対象とします: 不正な形式の`dependencies.source_inference[]`、範囲外の`budget_per_gem`、無効な`effects.snapshot.gate`、`effects.*`内の不正なエフェクトラベル、メソッドでない`effects.attribution`キー、`match:` / `namespace:`の両方または両方ともない、あるいは`effect:`のない`effects.envelopes[]`。未知の*意味*（例: 未知のエフェクトラベル）は`effect.unknown-label`のためにオープンでロードされます。
- 読み取り不能な設定を対象とします（[#3432](https://github.com/rigortype/rigor/issues/3432)）: 無効なYAML（`path:line:column`でレンダリング）、YAMLエイリアス／拒否されるタグ（`!ruby/object:…`、`:symbol`、ファイルのみ）、欠落／ディレクトリ／読み取り不能な`includes:`、ディレクトリである`.rigor.yml` / `.rigor.dist.yml`、および任意の深さの任意のキー／値内のNULバイト（ドット区切りキーパス + ファイルを名指し、[#3471](https://github.com/rigortype/rigor/issues/3471)）。
- CLIと`rigor mcp`はどちらもlibyaml経由で読み取ります（UTF-8/UTF-16 BOMは同一にロード、[#3473](https://github.com/rigortype/rigor/issues/3473)）。CLIはブロッキングで開きます（FIFO/デバイスが動作）。`rigor mcp`ではすべての設定、`includes:`、`baseline:`、および`signature_paths:`ファイルが通常ファイルである必要があります（[`mcp.md`](../mcp/#configuration)、[#3472](https://github.com/rigortype/rigor/issues/3472)）。
- `Rigor::CLI#run`は`ConfigurationError`をrescueし、`rigor: <message>`を出力して（バックトレースは出さない。問題のキーを名指しし、知りうる場合は有効な選択肢を列挙しなければならない（MUST））終了コード`64`で終了します。
- `effects.snapshot.reach`プリセット名は、プラグインのロード後にスナップショット展開時（`Rigor::Effects::EntryPoints.resolve!`）に検証され、同じティア2エラーをレンダリングします。
- `core_root:`（[#2517](https://github.com/rigortype/rigor/issues/2517)）はロード時に文字列シェイプをチェックし、その後ディレクトリの読み取り可能性、非空の`.rbs`の存在、`signature_paths:`との非重複（解決済みパスによる。コアへのシンボリックリンク`sig/`は1回ロード）、および環境構築（`Environment::CoreRoot.validate!`、`.reject_overlap!`、`RbsLoader#verify_core_root!`）を検証し、`Rigor::Environment::CoreRootError`（`ConfigurationError`、終了コード`64`）を発生させます。`core_root:`配下の遅延定義構築の失敗は`rbs.coverage.definition-build-failed`を`:error`として出力します（プロジェクトファイルも名指しされる場合は`:warning`のまま）。

**ティア3の詳細:**
- 何にも解決しない整形式の値を対象とします（欠落したシグネチャパス、未知のライブラリ、効果のない抑制、認識されないトップレベルキー）。決してエラーにならず、未設定のデフォルトに対しては発火せず、`test_paths:`は除外されます（`rigor sig-gen --params=observed`がstderrに報告）。
- `plugins:`でプラグインを有効化せずに`signature_paths:`がバンドル済みプラグインの`sig/`を名指ししている場合に警告します（修復はしない、`open_receivers:`保護が欠落、[#660](https://github.com/rigortype/rigor/issues/660)）。
- **トップレベルキーのみ:** `Configuration::KNOWN_KEYS`（`DEFAULTS` + `includes:` + 予約名前空間）が`Configuration#unknown_keys`を設定します。ネストした未知のキーはティア1の仕事です（`additionalProperties: false`。ただし`severity_overrides:`のようなオープンマップや`dependencies.budget_overrun_strategy`のような`DEFAULTS`から省略されたキーを除く）。

## パス値のキー

`Rigor::ConfigPath.absolute`は相対パスを宣言元ファイルのディレクトリ（ロード後のキーについてはプロジェクトルート）に固定し、`File.absolute_path`のセマンティクスで解決します（`.`と`..`を解決）。
- `~/x`と`~`は`Dir.home`経由で展開されます。`~name`はリテラルのディレクトリ名として扱われます（`File.expand_path`のユーザー検索は決して行わず、`~drafts`のようなディレクトリでの`ArgumentError`クラッシュを防止、[#1510](https://github.com/rigortype/rigor/issues/1510)）。
- `paths:`、`signature_paths:`、`core_root:`、`test_paths:`、`pre_eval:`、`plugins_io.allowed_paths:`、`includes:`、`bundler.bundle_path:`、`bundler.lockfile:`、`rbs_collection.lockfile:`、および`.bundle/config`の`BUNDLE_PATH`を対象とします。`cache.path:`、`baseline:`、`effects.snapshot.path:`（リテラルのcwd相対）および実行時CLI／テンプレートユニットパス（`File.absolute_path`）は対象外です。
- ロックファイルリゾルバ（`LockfileResolver.configured_lockfile_path`、`RbsCollectionDiscovery.configured_lockfile_path`）と`ConfigAudit`はこのヘルパーを共有します。

## 予約名前空間

姉妹実装（現在は`rigor_rs:`）のためにスキーマで宣言されたトップレベルキーであり、この実装によって読み取り、検証、強制変換、警告されることは決してありません（ティア1のみ）。

## 予約パイプライン

> 姉妹側で提案する → **このリポジトリのスキーマで予約する** → 姉妹側で実装する → ここでリリースする → 姉妹側をリリースする

先に予約しておくことで、新しくリリースされた姉妹実装が要求するキーにエディタがフラグを立てるのを防ぎます（ADR-99）。

## ゲート

- `DEFAULTS` → スキーマ（`spec/rigor/config_schema_spec.rb`）: すべての深さのすべてのキーがスキーマシェイプに一致し、列挙値は`VALID_*`定数に一致。
- 予約名前空間 → スキーマ: すべての予約名前空間がスキーマエントリーを持ち、その逆も成り立つ。
- `$id` ↔ `rigor init` URL: 単一の定数から読み取り。
- すべてのマニュアル設定例がスキーマに対して検証される。
