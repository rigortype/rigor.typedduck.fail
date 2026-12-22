---
title: "ワーカーセッションプロトコル"
description: "rigortype/rigor docs/internal-spec/worker-session.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/internal-spec/worker-session.md"
sourcePath: "docs/internal-spec/worker-session.md"
sourceSha: "ff1a38f0f9647f49da059a89df087fd273f067dbc3cbd09ce31980dae30541f3"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:31:26+09:00"
translationStatus: "translated"
sidebar:
  order: 3050
---

`Rigor::Analysis::WorkerSession`は並列解析のためのワーカーごとの解析基盤です。本ページは共有可能な入力、所有権の境界、および等価性保証を固定します。根拠とfork対Ractorの決定は[ADR-15](../../adr/15-ractor-concurrency/)に、値オブジェクトの共有可能性ルールは[`plugin.md`](../plugin/#concurrency-and-value-object-shareability-adr-15)にあります。

## ステータス

出荷されている並列バックエンドは**forkされた永続ワーカー**プールです; Ractor隔離プールは先送りされた目標です。`WorkerSession`は`Ractor.shareable?`な入力を受け付けるため、同じ基盤が両方で動作します。

## 共有可能な入力

- `configuration`: `Rigor::Configuration`（`Ractor.shareable?`）。
- `cache_store`: `Rigor::Cache::Store`、またはキャッシングを無効化する`nil`（ワーカーは共有キャッシュルートディレクトリに自前の`Store`を構築してもよい（MAY））。
- `plugin_blueprints`: `Array<Rigor::Plugin::Blueprint>`（`Ractor.shareable?`）;ワーカーごとのプラグインインスタンスはこれらから具体化されます。
- `explain`: Boolean。
- `record_dependencies`: Boolean（デフォルト`false`）。`true`のとき、`#analyze`は各ファイルをADR-46 `DependencyRecorder`ウィンドウでラップし、`#drain_dependencies`経由で排出します。
- `synthetic_method_index`、`project_patched_methods`、`project_scope_seed`、`source_files`: オプション（`nil` / `{}`）。`Ractor.shareable?`ではないため（Prismのdefノードを運ぶ）、Ractorプールはこれらを省略し、一方pre-forkバックエンドはクロスファイル解決が逐次実行と一致するようランナーのプロジェクトスキャン結果（`Runner#project_scope_seed_tables`、`source_files`）を通します（`project_scope_seed`を省略すると偽の`call.undefined-method`診断が生じます）。
- `locked_gems`: オプション（`nil`）。`LockfileResolver.locked_gems`からの凍結され`Ractor.shareable?`なマップ。Bundlerのパーサが非メインRactorで禁止されたRubyGemsモジュール状態に触れるため、Ractorコーディネーターはこれを供給しなければなりません（MUST）;`nil`は`Environment.for_project`中に解決します（fork親では安全）。解決中の`Ractor::IsolationError`は不正な形式のロックファイルとしてではなく、そのエラーとして報告されなければなりません（MUST）。

### デフォルト値とRactor読み取りルール

非メインRactor内での構築/解析中に到達する省略引数のフォールバックや値は、Ractor隔離に従わなければなりません（MUST）:

- **シングルトンフォールバック**（`TemplateUnits.empty`、`Effects::Attribution.empty`）はロード時にメインRactor上で先行構築され`Ractor.shareable?`でなければなりません（MUST）（遅延`@empty ||= ...`はコンストラクタ内で`Ractor::IsolationError`を送出し実行全体をデグレードさせます、[#1055](https://github.com/rigortype/rigor/issues/1055)）。
- **ディレクトリウォークのメモ**（ソースRBSシンセサイザーが配線されているときに`Environment.for_project`経由で到達する`Cache::EngineSource.process_identity`）はプールをスポーンする前にメインRactor上で事前ウォームアップし凍結しなければなりません（MUST）。
- **肥大化するインターンキャッシュ**（例: `FactStore::Target.local`）は`Ractor.main?`で書き込みをガードし、非メインRactorではアロケーションのみのフォールバックを取らなければなりません（MUST）（オブジェクト同一性ではなく値の等値性が求められる箇所でのみ健全）。
- `Rigor`配下の**定数**（private、`class << self`、およびバンドルプラグイン定数を含む）は`Ractor.make_shareable` / `.freeze`経由で`Ractor.shareable?`でなければなりません（MUST）（ネストされたコンテナや計算されたString/Regexpに対する単なる`.freeze`では不十分）。意図的に共有不可とする定数（現在はワーカーが読まない`Plugin::Registry::EMPTY`のみ）は、理由とともに`spec/rigor/ractor_readiness_spec.rb`で許可リストに入れなければなりません（MUST）（[#1064](https://github.com/rigortype/rigor/issues/1064)）。

## 所有権の境界

各セッションは以下を**所有し、決して共有しません**:

- ワーカーごとの`Store`に束縛された`Rigor::Plugin::Services`;
- `plugin_blueprints`から具体化された`Rigor::Plugin::Registry`（プラグインインスタンスおよび実行ごとのアキュムレータを含む）;
- `RbsExtended::Reporter`および`BoundaryCrossReporter`（`#drain_reporters`と`#drain_dependencies`経由で排出されるワーカーごとのMutex保持インスタンス）;
- ワーカーごとのレポーターが通された`Rigor::Environment`（クラスごとの定義構築失敗が同じドレインに乗る`RbsLoader`を含む、[#696](https://github.com/rigortype/rigor/issues/696)）。

**ドレインルール:**

- **実行全体の構築条件:**遅延定義構築中にのみ観察可能な条件（例: `RbsLoader`構築失敗）は、ワーカーから排出してコーディネーター上でクラス名によってユニオン/重複排除しなければなりません（MUST）（ファイルを決して解析しないコーディネーターのローダーからは読み取らず、コールドキャッシュとウォームキャッシュで異なるキャッシュ事前ウォームからも表面化させない;[diagnostic-policy.md](../../type-specification/diagnostic-policy/)参照）。
- **Marshalと共有可能性:**すべての`#drain_reporters`値はMarshalクリーンかつ`Ractor.shareable?`でなければなりません（MUST）。ソース位置は`(path, line, column)`プリミティブとして運ばなければならず（MUST）、決して`RBS::Location`（`_dump`のないC拡張であり、`RBS::Buffer`同一性等値性がワーカー横断の重複排除を壊す; [#785](https://github.com/rigortype/rigor/issues/785)、[#805](https://github.com/rigortype/rigor/issues/805)）を使ってはなりません。
- **統合ペイロード:**レポーターは`#snapshot` / `#absorb`を実装し、`:analysis`実行レベルファクトは`Runner::RunLevelFacts`でマージ規則を宣言します（[ADR-116](../../adr/116-hot-file-restructuring/) WD3、[#1195](https://github.com/rigortype/rigor/issues/1195)）。ドレインは`Runner::WorkerPayload`でまとめて運ばれます。
- **プラグイン`#prepare`:**セッション構築時に1回実行されます;例外はワーカーを中断するのではなく`#prepare_diagnostics`に捕捉されます。
- **トラスト拒否（`#drain_trust_refusals`）:**プラグインごとに前回のドレイン以降の*新しい*`Plugin::IoBoundary`拒否のみを報告します（[#1900](https://github.com/rigortype/rigor/issues/1900)）。最初のドレインは`#init`後に始まります。forkバックエンドはfork前に`#prepare`の後で親をドレインし、その後各子プロセスがファイルごとにドレインします（死亡した子プロセスの再解析時は親がファイルごとにドレイン）; Ractorバックエンドは`#prepare`の後とファイルごとにドレインします。
- **コーディネーターフォールバック:**プールがディスパッチしないとき（`fork`なし、またはキャッシュストアなしのRactor）、コーディネーター側のレジストリは環境構築前に1回`#prepare`を実行し、それらの行をストリームの先頭に出力しなければなりません（MUST）（[#1900](https://github.com/rigortype/rigor/issues/1900)）。

## 等価性契約

同一の`(configuration, cache_store, plugin_blueprints)`が与えられたとき、`paths.flat_map { |p| session.analyze(p) }`からの診断の多重集合、`#prepare_diagnostics`、および排出されたレポーターエントリーは、`Rigor::Analysis::Runner#run`の対応する部分集合と等しくなければなりません（MUST）（呼び出し元側の深刻度プロファイル再スタンプを除く;[深刻度解決](../../type-specification/diagnostic-policy/#severity-resolution)参照）。

## Forkプールスライス

forkバックエンドは`File.size`の大きい順に（stat不能ファイルは0バイトとしてカウント）最もバイト数の少ないスライス（同点はファイル順）へ最大`--workers`個のスライスにファイルを割り当てます（[#3513](https://github.com/rigortype/rigor/issues/3513)）。スライスは連続していないため、各子プロセスはファイルごとの`Runner::ForkSlices::Marks`（`WorkerPayload#file_marks`: レポーターストリーム長、拒否ドレイン、先勝ちの`disclose_once`/`emit_once`登録）を記録します。死亡した子プロセスのファイルは親上でファイル順に再解析され、同様にマークされます。コーディネーターはファイル前エントリー、次に元のファイル順でファイルごとのエントリー/拒否/先勝ち登録、次に回収時の残余を再生し、パスをキーとするテーブル（依存関係、解析読み取り/開示、エフェクト）をファイル順にキー付けします。
