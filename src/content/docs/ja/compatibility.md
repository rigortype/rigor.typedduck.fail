---
title: "互換性と公開サーフェス"
description: "rigortype/rigor docs/compatibility.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/compatibility.md"
sourcePath: "docs/compatibility.md"
sourceSha: "8a55e65a729cfa48a406a3fca996e48951bf75f2013efa927bd29fdc096868dc"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T02:04:38+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

ステータス: **トライアル（`0.x`評価ライン。以下に列挙されたサーフェスは、マイナー非破壊の<ruby>規律<rp>（</rp><rt>discipline</rt><rp>）</rp></ruby>としてコミットされる —— v1.0.0凍結のリハーサルである）**。

これは[ADR-50](../adr/50-release-engineering-and-stability-strategy/)（リリースエンジニアリングと安定性戦略）の人間が読める併走ドキュメントです。リリースが公開することで、ユーザーが一箇所で**Rigorが安定維持を約束するサーフェス（surface）、意図的に変更の自由を残すサーフェス、そして各保証がどのリリースから拘束力を持つのか**を見渡せるようにするための文書です。権威はADR-50にあります。このファイルがADRと食い違う場合は、ADRが拘束力を持ち、このファイルが古いということです。このサーフェスのうち機械的に強制される部分集合は[`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)によって固定されています（[§機械的強制](#machine-enforcement)を参照）。固定された名前空間をプラグイン作者の視点から見るには、[`docs/internal-spec/public-api.md`](../internal-spec/public-api/)を参照してください。

## 経路上の現在地

Rigorは**トライアルしてから凍結する**経路をたどります（ADR-50 § Decision 1）。

| ライン | ここでの安定性の意味 |
| --- | --- |
| **`0.1.x` — プレビュー** | サーフェスはまだ*拡張中*で、ライン内での破壊的変更が許容されていました。この文書はサーフェスを**列挙**して凍結に標的を与えましたが、まだ拘束力は持ちませんでした。（例えば[ADR-60](../adr/60-pre-freeze-plugin-contract-consolidation/)は、このラインで最後の機会となるプラグイン契約の後方互換性破壊を意図的に取り込みました。） |
| **`v0.2.0+`（`0.x`） — 評価トライアル（現行）** | **列挙されたサーフェスでのマイナー非破壊を約束する**評価ラインであり、運用上の規律として位置づけられます。推論エンジンがまだ進化を続ける中で実施される、v1.0.0契約のリハーサルです。サーフェスは列挙され、トライアルとしてコミットされますが、凍結はされません。 |
| **`v1.0.0` — ハード凍結** | 以下に列挙されたサーフェスが互換性ポリシーのもとで**拘束力を持つ**ようになります。適合ユーザーの設定・プラグイン・抑制を無効化する変更は破壊的変更となり、これ以降はメジャーバージョンでのみ許されます。 |

つまり今日（`0.x`評価ライン）これは**コミットされたトライアル**です。以下に列挙されたサーフェスは、Rigorがマイナー非破壊を保つと約束する規律であり、v1.0.0がそれを凍結します。エンジンがトライアルを通じてまだ進化を続ける間は、特定のRigorバージョンを固定してください。

## 互換性モデル

2つの原則が、拘束力を持つものと自由なままに留まるものの境界線を引きます（ADR-50 § Decisions 2 and 3）。

1. **公開サーフェスは凍結、エンジン内部は自由**。変更が*破壊的*であるのは、列挙された公開サーフェス（下記）を、適合ユーザーの設定・プラグイン・抑制を無効化する形で変更したときだけです。推論エンジン── `Rigor::Inference::*`、`Rigor::Scope`の内部機構、`Rigor::Type::*`のキャリア（carrier）、ディスパッチ階層──は**明示的に非公開**であり、どのリリースでも変更されうります。（同じ内部／公開の分離は、[ADR-19](../adr/19-language-server-packaging/)が言語サーバー（language server）向けにすでに依拠しているものです。）

2. **診断出力は契約ではないが、診断の*語彙*は契約である**。あるファイルで*どの*診断が発火するかは互換性契約の一部では**ありません**。ルールを強化して以前は見逃していた本物のエラーを報告するようになることはマイナーで許容され、[ベースライン](../manual/06-baseline/)が常設の吸収体となります。契約**である**のは、ユーザーの設定と抑制が依拠する安定した**語彙**です。すなわちルール識別子、抑制マーカー、ベースライン形式、そして`severity_overrides:`のキーです。これらは発火が変わってもアップグレードをまたいで動き続けます。ユーザーに**以前は課されていなかった新しい記述の規律への準拠を強制する**変更は破壊的とみなされ、メジャーでオンになるまで`bleeding_edge:`オプトインの背後でデフォルト無効として着地します（ADR-50 § WD2/WD3）。オプトイン機構は配線済みです（`bleeding_edge:`設定＋`rigor show-bleedingedge`インスペクター）。オーバーレイに最初にキューされた規律は`reject-unparseable-signatures`です。

## 列挙された公開サーフェス

各行は、**権威ある列挙**（信頼できる情報源。この文書はドリフトしないよう複製しません）と、**ユーザー向けリファレンス**を指し示します。「Contract」列は、その行がいつ拘束力を持つか、そして保証が何であるかを述べます。

| Surface | Authoritative enumeration | User reference | Contract |
| --- | --- | --- | --- |
| **CLIコマンド＋フラグ**（`check`、`triage`、`baseline`、`sig-gen`、`lsp`、`mcp`、`annotate`、`type-of`、`coverage`、`plugins`、`plugin`、`skill`、…;実験段階の`lens`を除く） | [`lib/rigor/cli.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/cli.rb)と`lib/rigor/cli/`内の`CLI::HANDLERS`＋コマンドごとの`OptionParser` | [Manual ch. 2 — CLI reference](../manual/02-cli-reference/) | **yes** ── 文書化されたコマンド／フラグは名前と意味を保つ。削除／改名は破壊的 |
| **`.rigor.yml`のキー＋値の文法** | **2つの対等な情報源:** [`lib/rigor/configuration/defaults.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/defaults.rb)および[`lib/rigor/configuration/coercion.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/configuration/coercion.rb)内の`Configuration::DEFAULTS`＋強制変換器（`coerce_effects`、`coerce_effects_snapshot`、および`coerce_effects_policy`は`lib/rigor/configuration.rb`に残る）（どのキーが存在し何を意味するか）、**および**[`schemas/rigor-config.schema.json`](https://github.com/rigortype/rigor/blob/master/schemas/rigor-config.schema.json)（宣言された形。姉妹実装のために予約されここでは決して読まれない名前空間を含む）。意味論: [`docs/internal-spec/config.md`](../internal-spec/config/)（[ADR-99](../adr/99-config-schema-authority/)） | [Manual ch. 3 — Configuration](../manual/03-configuration/) | **yes** ── 文書化されたキーは名前・形・デフォルト意味論を保つ |
| **プラグイン契約** ── `Plugin::Base`のフック＋マニフェストフィールド（[ADR-37](../adr/37-plugin-interface-segregation/)のナロープロトコル`node_rule` / `dynamic_return` / `narrowing_facts`（ADR-80で`type_specifier`から改名;旧動詞・そのリーダー・そのエンジン消費者・`rigor plugins --capabilities`キーはすべて0.3.0で削除された）＋宣言的フィールド）と読み取り側の名前空間（`Scope`、`Type`、`Reflection`、`Environment`、…） | [`docs/internal-spec/public-api.md`](../internal-spec/public-api/)、[`public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)が固定 | [ADR-2](../adr/2-extension-api/)＋[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)配下のプラグイン例 | **yes** ── ADR-37のナロープロトコル（非推奨のファットフックは1.0前に削除。例: ADR-52 slice 5b / ADR-60） |
| **診断識別子**（`flow.always-truthy-condition`、`call.unresolved-toplevel`、…）＋**抑制マーカー**（`# rigor:disable <id>` / `# rigor:disable-file <id>`）＋**`severity_overrides:`のキー** | [`lib/rigor/analysis/check_rules.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/check_rules.rb)内のルールID（`ALL_RULES`、`LEGACY_RULE_ALIASES`）、[`lib/rigor/analysis/rule_catalog.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/rule_catalog.rb)内のメタデータ | [Manual ch. 4 — Diagnostics](../manual/04-diagnostics/)、`rigor explain <rule>` | **yes ── 語彙であって発火集合ではない**（§ compatibility model 2） |
| **ベースラインファイル形式**（`.rigor-baseline.yml`） | [`lib/rigor/analysis/baseline.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/analysis/baseline.rb)内の`Baseline::CURRENT_VERSION`（現在`1`） | [Manual ch. 6 — Baselines](../manual/06-baseline/) | **yes** ── オンディスク形式。バージョンの引き上げは無効化するが、決して誤読しない |
| **キャッシュスキーマバージョン** | [`lib/rigor/cache/`](https://github.com/rigortype/rigor/tree/master/lib/rigor/cache/)内の`Store::PAYLOAD_ABI_VERSION`（= `Rigor::VERSION`）＋`Descriptor::SCHEMA_VERSION`＋`Store::FORMAT_VERSION`（マーカー`<version>.23.5`） | [Manual ch. 12 — Caching](../manual/12-caching/) | **yes** ── スキーマ／形式の引き上げはキャッシュを無効化するが、決して静かに誤読しない |
| **`RBS::Extended`注釈文法**（`%a{rigor:v1:…}` ── 述語／表明／戻り値オーバーライド／`conforms-to`） | [`lib/rigor/rbs_extended.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/rbs_extended.rb) | [Spec — rbs-extended.md](../type-specification/rbs-extended/)（規範的） | **yes** ── `rigor:v1:`ディレクティブ文法 |

## 明示的に契約で*ない*もの

これらはどのリリースでも変更されうり、依拠することはサポートされません。

- **エンジン内部** ── `Rigor::Inference::*`、`Rigor::Scope`の内部、`Rigor::Type::*`のキャリア、ディスパッチ階層、合成された`Rigor::AST::*`ノード、そして`Rigor::Analysis::{Runner,CheckRules,FactStore}`。[`docs/internal-spec/public-api.md` § Internal surfaces](../internal-spec/public-api/)を参照。
- **あるファイルでどの診断が発火するか** ── 精度とバグ捕捉はマイナー内で自由に向上します（§ compatibility model 2）。[ベースライン](../manual/06-baseline/)がそのチャーンを吸収します。
- **`rigor lens`とその`lens/v0`出力** ── `lens/v1`がリリースで出荷されるまで実験段階（[ADR-113](../adr/113-rigor-lens/) § Amendment、[`docs/internal-spec/lens.md`](../internal-spec/lens/)）。破壊的変更はドキュメントの`revision`を引き上げます。
- **`rigor sig-gen`の出力精度** ── *推論されるシェイプ*は時間とともに先鋭化します。コマンド・フラグ・RBSとしての妥当性は契約ですが、出力するものの精度は契約ではありません。

## 形式とスキーマのバージョン

ツールやCIパイプラインが鍵にできる形式／バージョンのマーカーです。すべての引き上げは**無効化はするが誤読は決してしない**イベントです。新しいRigorが古いアーティファクトを読むとき、それを欠落／陳腐として扱い、決して静かに誤ったデータとしては扱いません。

| Artifact | Constant | Current value |
| --- | --- | --- |
| ベースラインファイル | `Rigor::Analysis::Baseline::CURRENT_VERSION` | `1` |
| 永続キャッシュ | `Cache::Store::PAYLOAD_ABI_VERSION`.`Cache::Descriptor::SCHEMA_VERSION`.`Cache::Store::FORMAT_VERSION`（`schema_version.txt`マーカー） | `<Rigor::VERSION>.23.5` |
| `RBS::Extended`ディレクティブ | `rigor:v1:`名前空間タグ | `v1` |

## 機械的強制

公開サーフェスのうち固定された部分集合は、機械的に強制されます。

- [`spec/rigor/public_api_drift_spec.rb`](https://github.com/rigortype/rigor/blob/master/spec/rigor/public_api_drift_spec.rb)は、固定されたすべての名前空間（`Scope`、`Environment`、`Type::Combinator`、`Reflection`、`Plugin::*`の契約サーフェス、`Source::Literals`、`FlowContribution`、…）のインスタンス／シングルトンのメソッド集合をスナップショットします。シグネチャ変更は同じコミット内で対応するスナップショットを更新しなければならず、偶発的なドリフトは静かな破壊ではなくテストの失敗となります。
- [リリース受け入れゲート](../adr/50-release-engineering-and-stability-strategy/)（ADR-50 § WD6）は、リリースをカットする前に、このドリフトspecがグリーンであること、加えてコーパスの偽陽性スイープ、`make check-incremental`、そして`make bench-perf`の性能ゲートを要求します。

## 経路の要約

ADR-50（これらすべての権威）から要約します。

- **v0.2.0**はリリースエンジニアリングの機構を出荷し、上記のサーフェスでのマイナー非破壊をトライアルの規律として約束します。
- **v1.0.0**はサーフェスを凍結します。それを破ることはメジャーバージョンでのみ可能になります。
- **バージョニングモデル**（ADR-50 § WD5）: 1.0後のRigorは、厳密なsemverではなく、エディション方式の周期に従います。**パッチ**は修正のみです。**マイナー**は機能や診断を追加しうりますが、それらは`bleeding_edge:`の背後でデフォルト無効として到着するか、あなたのベースラインに吸収されるので、マイナーアップグレードは常に可能です（せいぜいベースラインの更新で済みます）── *ソフト*なブレイクです。**メジャー**は*ハード*なブレイクであり、凍結されたサーフェスが変更されうり、bleeding-edgeの規律がデフォルトでオンになり、非推奨の形式が削除されます。（PHPの`8.4`/`8.5`対`8.0`/`9.0`;PHPStanの`bleedingEdge`。）
- **サポート**（ADR-50 § WD5）は2つの別々のものです。質問への回答とトラブルシューティングは、走らせているバージョンが何であれ常時提供されます。*メンテナンスライン*── セキュリティと正しさのバックポートであって、機能や新しい診断は決して含まず、そのライン自身のRubyピンを保ちます ── は、直近の*ハード*なブレイクの一つ前のリリースにのみ存在します: 1.0前は1つ前のマイナー（`0.y-1`）、1.0後は1つ前のメジャー（`(N+1).0`の後の`(N).x`）です。メジャー内でのマイナーごとのメンテナンスはありません ── マイナーアップグレードはソフトだからです。バックポートは**オンデマンドであり保証されません** ── ブレイクを越えられないユーザーが修正を必要とするとき、古いラインにパッチが当てられ、次のラインがデフォルトになると先細りします;決まったサポート期間は約束されません。機構的には、開発は単一トランク（`master`）です。メンテナンスブランチは、そのような修正が実際に必要になったときにのみ、一つ前のラインのリリースタグから切られ、常設ではありません。
- **新しい規律**（以前は慣用的だったコードに記述の変更を要求するルール）は、`bleeding_edge:`オプトインの背後でデフォルト無効として着地し、メジャーでのみオンになります（ADR-50 § WD2/WD3/WD7）。オプトインの土台は出荷済みです ── `bleeding_edge:`設定（`true` / 機能IDのリスト / `{ all:, except: }`）＋`rigor show-bleedingedge`インスペクターであり、あなた自身の`severity_overrides:`の下位でのseverity解決に組み込まれます。最初の規律`reject-unparseable-signatures`は、オーバーレイにキュー済みです。

## 関連項目

- [ADR-50](../adr/50-release-engineering-and-stability-strategy/) ── 統治するリリースエンジニアリングと安定性戦略（権威）。
- [`docs/internal-spec/public-api.md`](../internal-spec/public-api/) ── 固定された名前空間とプロモーション経路をプラグイン作者の視点から見たもの。
- [Manual ch. 11 — Running Rigor in CI](../manual/11-ci/) § version pinning ── パイプラインでRigorバージョンを固定する方法。
- [ADR-50](../adr/50-release-engineering-and-stability-strategy/) ── リリース戦略（v1.0.0への道）。リリース計画はGitHub Milestonesのサーフェスである。
