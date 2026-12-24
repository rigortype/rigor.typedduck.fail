---
title: "エディタ外でのdefinitionとreferencesの駆動: 2プロジェクトにおけるコストと歩留まり"
description: "rigortype/rigor docs/notes/20261223-agent-navigation-cost-and-yield.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/notes/20261223-agent-navigation-cost-and-yield.md"
sourcePath: "docs/notes/20261223-agent-navigation-cost-and-yield.md"
sourceSha: "8534a3406ad3fcb9ba566ffc173f48631a93e625f8dbed4e1b165d7177c8aab1"
sourceCommit: "ddc8d375a3db70284858b7a5e58b502ae542842e"
sourceDate: "2026-12-23T18:40:43+09:00"
translationStatus: "translated"
sidebar:
  order: 20267223
---

Status: measured 2026-12-23 against `afde04ad5`. Feeds [ADR-142](../../adr/142-agent-navigation-commands/).

## 問い

`rigor lsp`は`textDocument/definition`と`textDocument/references`に応答する（[`language-server.md`](../../internal-spec/language-server/)）。これらの応答にコマンドラインを与える前に、2つのことを計測した:

1. 1つのコールドプロセスが1つのリクエストに応答するために支払うコストはいくらか;
2. referencesの応答のうち、エディタが表示する唯一の種類である`bound`行はどれだけの割合か。

## 手法

2つの使い捨てスクリプトが、対象の`.rigor.yml`から`LanguageServer::ProjectContext`を構築し、ディスクから1つのファイルを`BufferTable`に開き、`spec/rigor/language_server/references_provider_spec.rb`と同様に`RequestScope.run`内で`DefinitionProvider#provide`および`ReferencesProvider#provide`を呼び出した。プロトコルループは実行していない。

- **対象**。オーバーレイ設定を適用した2つの調査チェックアウトのプライベートコピー: `faraday`（`lib`配下35ファイル、プラグインなし）および`redmine`（1139個の`.rb`ファイル、6つのRailsプラグイン）。referencesのコーパスは`git ls-files`であり、ワークツリーのないコピーはRBSコレクションをプロジェクトテキストとして読み込んでしまうため、各コピーは`.gem_rbs_collection`と`.rigor`を除外した新規`git init`とした。
- **コスト**。実行ごとに1プロセス、各アーム2回実行。最初のdefinitionリクエストと最初のreferencesリクエストがコールド値であり、同じプロセス内で同じ2つのリクエストを繰り返したものがウォーム値である。referencesは2秒の型付けデッドライン（`ReferencesProvider::TYPING_DEADLINE`）ありと解除した状態の両方で実行した。
- **歩留まり**。対象ごとに40個のインスタンスメソッド`def`を、設定パス配下のすべての`def`から`srand(20261223)`で抽出した。それぞれについてデッドラインを解除した状態でreferencesを問い合わせた。`bound`行は応答からカウントし、未解決行はプロバイダが送信する`window/logMessage`行から理由別にカウントした。
- **対照**。プロバイダのスペックはそのフィクスチャ上で`bound`行を返すため、ここでのゼロは「yes」と言えないハーネスのせいではない; `faraday`では同じハーネスが16件の`bound`行を返した。

制約: コストについては対象ごとに1位置、歩留まりについては対象ごとに40個の`def`の1ドローのみ（ばらつきは§「再現」を参照）;行はメソッド名ごとにクラスタ化するため490行は490個の独立標本ではない;共有ホスト上のウォールタイム（各アームの2回の実行は0.4秒以内で一致し、アロケーション数は0.03%以内で一致した）;プロバイダが`foreign`、`inert`、`other_name`行およびスキャンで分類できなかったファイルを行としてログに出力しないため、それらは以下のどの件数にも含まれない; `redmine`では`check`下と同様に`IPAddr`のRBS定義ビルドが失敗した（rbsのstdlibとコレクションが生成したActiveSupportシグネチャの間で`as_json`が重複しているため）。

## コスト

ウォールタイムの秒数、括弧内はアロケーションされたオブジェクト数。`require`は`rigor/language_server`のロード時間。

| フェーズ | `faraday` | `redmine` |
| --- | --- | --- |
| `require` | 0.5 | 0.5–0.7 |
| 最初のdefinitionリクエスト（ワールドを構築） | 0.7 (1.78 M) | 4.8–5.0 (9.66 M) |
| 最初のreferencesリクエスト（デッドライン解除） | 0.9 (1.27 M) | 6.3 (10.28 M) |
| 最初のreferencesリクエスト（2秒デッドライン） | 未実行 | 2.7（5.52 M）、9ファイルが未型付けのまま（RBSコレクション除外前に実行） |
| 繰り返しのdefinitionリクエスト | 0.01 (15 k) | 0.05 (133 k) |
| 繰り返しのreferencesリクエスト（デッドライン解除） | 0.6 (457 k) | 5.8–5.9 (8.42 M) |
| プロセス全体（両リクエスト2回ずつ、デッドライン解除） | 2.7 | 17.6–17.9 |

したがって、`redmine`上で1つのreferencesの質問をするプロセスは約12秒（`require`、ワールド、1回のreferencesパス）を支払い、1つのdefinitionの質問をするプロセスは約5.5秒を支払う。ワールドが固定部分である: 繰り返しのdefinitionリクエストのコストは初回の約1%である。referencesは繰り返しても安くならない。その名前を綴るファイルの型付けがリクエスト間で保持されないためである。

## 歩留まり

| | `faraday` | `redmine` |
| --- | --- | --- |
| 問い合わせた`def`数 | 40 | 40 |
| 拒否（`null`） | 3 | 0 |
| 少なくとも1件の`bound`行を持つ`def`数 | 8 | 0 |
| `bound`行数 | 16 | 0 |
| 未解決の呼び出しおよび`super`行（`site.*`、`surface.*`） | 474 | 4361 |
| 未解決の定義行（`definer.*`） | 53 | 18 |
| Mention（`mention.*`） | 405 | 2484 |

最大の未解決理由は、`faraday`では`site.unknown-self`（213）と`site.untyped-receiver`（182）、`redmine`では`site.untyped-receiver`（1753）、`surface.open`（1593）、および`surface.incomplete-hierarchy`（657）であった。mentionの中では`mention.symbol`が両方で最多であり（240および1198）、`redmine`には638件の`mention.template`があった。

2つのdefinitionプローブはどちらも拒否された: `Faraday::Connection`内の`build_exclusive_url`への呼び出しは`site_unrecoverable`、`Issue`内の`@parent_issue.closed?`は`opaque_receiver`であった。

## 再現

[#4184](https://github.com/rigortype/rigor/pull/4184)のレビューでは、独自のスクリプトで歩留まり計測を再実行した。その数値（ここには再掲しない要約）は以下のとおり:

- **`faraday`はドローによってばらつく**。 40個の`def`の5回のドローでは、同じ分母で`bound`の割合が15.6%、2.4%、5.7%、3.1%、9.5%となった;全309個の`def`全体では4437件中249件（5.6%）であった。
- **`redmine`はばらつかない**。 2回目の40個のドローでは2337件中0件が`bound`であった。
- **`foreign`呼び出し行**は判定済みであり、上記の分母から除外されている: `faraday`全体で322件、`redmine`のドローで324件（呼び出し行の約12%）であった。
- **空およびほぼ空の台帳**。 `redmine`のドローでは、40メソッドのうち5件が自身の`def`以外に`bound`行も未解決行も持たなかった（そのうち2件は`foreign`または`other_name`行を持っていた）; 4件は計算された名前経由で生存している（`app/models/query.rb`の`respond_to?(method = "sql_for_#{…}_field")`、`app/helpers/my_helper.rb`の`send :"render_#{…}_block"`）。別の8件は呼び出し行なし・mention1件のみであり、その中には`before_action`のターゲットである`find_membership`と`find_avatar`が含まれていた。

## 解釈

- **これらの対象では、エディタの応答はほぼ空に近い**。このドローでは`bound`行はboundまたは未解決の呼び出し行のうち`faraday`で3.3%（490件中16件;ドロー間で2%〜16%）、`redmine`では4361件中0件である。これは台帳が[ADR-136](../../adr/136-references-and-rename/)の設計どおりに動作している結果である: 行が`bound`になるのはファミリーが閉じているときだけである。それ以外に台帳が保持しているのは、その名前のすべての出現を構文によって呼び出し、定義、シンボル、文字列、コメント、テンプレート、シグネチャに分類したものであり、それぞれに判定できなかった理由が付いている。
- **位置で尋ねたdefinitionの質問は、レシーバーの型に依存する**。名前で尋ねた質問（`Issue#closed?`）はクラスを名指しするが、それでもそのクラスの祖先に沿ったルックアップは必要とする。
- **行を持たない台帳は未使用メソッドの証拠にはならない**（§「再現」）。
- **コールドコストはワールドであり、プロセスごとに支払われる**。位置は決して永続化されず（[`language-server.md`](../../internal-spec/language-server/) § "Positions"）、台帳は名前インデックスを持たない（ADR-136 WD1）ため、単一のコマンドが書き出すもので次のコマンドを安くできるものはない。
