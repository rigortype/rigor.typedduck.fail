---
title: "設定 — `.rigor.yml`のセマンティクス"
description: "rigortype/rigor docs/internal-spec/config.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/config.md"
sourcePath: "docs/internal-spec/config.md"
sourceSha: "c5646cecde25dea2fcdc32b89bb3d5d6f15e983a5e4275712396cabecacc785d"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T17:49:25+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

ステータス: **安定**。`.rigor.yml`の検証ティア、権威あるアーティファクト、パス解決、および予約名前空間を規定します（[ADR-99](../../adr/99-config-schema-authority/)。矛盾する場合はこのドキュメントが拘束します）。ユーザーリファレンス: [マニュアル第3章](../../manual/03-configuration/)。互換性サーフェス（surface）: [`docs/compatibility.md`](../../compatibility/)。

## 信頼できる情報源

- `Configuration::DEFAULTS`と強制変換器（coercer）（`lib/rigor/configuration/`）が既知のキー、デフォルト、および実行時の強制変換を定義します。
- [`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json)が予約名前空間を含むすべてのキーの権威あるシェイプ（shape）を定義します（`rigor-rs`でベンダリング）。`rigor init`の`$schema` URLとスキーマの`$id`は一致しなければなりません（MUST）。

## 検証ティア

| ティア | タイミング | 失敗時 |
| --- | --- | --- |
| **1. スキーマ** | 編集 / CI | エディタ警告。**ランタイムへの影響なし**。 |
| **2. ロード（`ConfigurationError`）** | 設定ロード | `rigor: <message>`（バックトレースなし。問題のキー／選択肢を名指し）で実行を中断し、終了コード`64`。 |
| **3. 監査（`ConfigAudit`）** | チェック時 | STDERR警告 + JSON / MCP / LSP（`window/showMessage`）の`config_warnings`。**終了コードは不変**。 |

- **ティア2の対象:**処理を進められない設定シェイプ（不正な形式の`dependencies.source_inference[]`、範囲外の`budget_per_gem`、無効な`effects.snapshot.gate` / ラベル / `attribution` / `envelopes[]`）、無効なYAML、YAMLエイリアス／タグ、読み取り不能／ディレクトリの設定または`includes:`、任意の深さのNULバイト、無効な`effects.snapshot.reach`プリセット（プラグインロード後に検証）、および`core_root:`の読み取り可能性 / 非空`.rbs` / `signature_paths:`との非重複（`CoreRootError`）。`core_root:`単独配下の遅延定義構築失敗は`rbs.coverage.definition-build-failed`を`:error`として出力します（プロジェクトファイルも名指しする失敗は`:warning`のまま）。CLIと`rigor mcp`はどちらもlibyaml経由で読み取ります（BOM許容）。`rigor mcp`はすべての設定、`includes:`、`baseline:`、および`signature_paths:`エントリーが通常ファイルであることを要求します。
- **ティア3の対象:**何にも解決しない整形式の値（欠落パス、未知ライブラリ、効果のない抑制、認識されないトップレベルキー、およびプラグインを有効化せずにバンドル済みプラグインの`sig/`を名指しする`signature_paths:`）。`test_paths:`とネストしたキーは除外します（ティア1に委譲）。

## パス値のキー

`Rigor::ConfigPath.absolute`は相対パスを宣言元ファイルのディレクトリ（ロード後のキーについてはプロジェクトルート）に`File.absolute_path`のセマンティクスで固定します:
- `~/x`と`~`は`Dir.home`経由で展開されます。`~name`はリテラルとして扱われます（`File.expand_path`のユーザー検索は決して行いません）。
- `paths:`、`signature_paths:`、`core_root:`、`test_paths:`、`pre_eval:`、`plugins_io.allowed_paths:`、`includes:`、`bundler.*`、および`rbs_collection.lockfile:`に適用されます。
- `cache.path:`、`baseline:`、`effects.snapshot.path:`（リテラルのcwd相対）、および実行時CLI／テンプレートユニットパスには適用されません。

## 予約名前空間と予約パイプライン

姉妹実装（`rigor_rs:`）のためにスキーマで宣言されたトップレベルキーはティア1のみで検証され、ここでは決して読み取り、強制変換、警告されません。新しい姉妹キーは以下に従います:

> 姉妹側で提案する → **このリポジトリのスキーマで予約する** → 姉妹側で実装する → ここでリリースする → 姉妹側をリリースする
