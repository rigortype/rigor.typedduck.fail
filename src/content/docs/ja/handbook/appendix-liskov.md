---
title: "付録: リスコフの置換原則"
description: "rigortype/rigor docs/handbook/appendix-liskov.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-liskov.md"
sourcePath: "docs/handbook/appendix-liskov.md"
sourceSha: "c261b4f529585aeb959a70cd41003e04d5b973eaffc3bf34f89ed27b8231bb17"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "リスコフの置換原則"
---

**リスコフの置換原則（Liskov Substitution Principle、LSP）**（ある型が別の型を置換（substitution）するとは何を意味するかについての古典的な言明）と、Rigorの設計とを橋渡しするページである:

> Rigorのロバストネス原則（Postelの法則の型版: 戻り値に厳密でパラメータに寛容）**は**、反対方向から到達したLSPのシグネチャ規則（signature rule）そのものである。LSPは、より広いパラメータとより狭い戻り値という非対称性を、「置換可能性（substitutability）は正しさを保たねばならない」から*トップダウン*に導く。Rigorは同一の非対称性を、「呼び出しサイトの摩擦を最小化し、下流の精度を最大化すること」から*ボトムアップ*に導く。

型チェッカーが慣用的なコードと喧嘩するのではないかと心配するRubyプログラマーにとって、この収束は安心材料になる: RigorのデフォルトはSOLIDの「L」および慎重なダックタイピング（duck typing）の直感と一致している。

> **頭字語についての注**。このリポジトリのそれ以外のすべての場所では「LSP」は**Language Server Protocol**（`rigor lsp`）を意味する。*この*ページに限ってのみ、「LSP」は**リスコフの置換原則**を意味する。

このページは記述的であって規範的ではない。ここでの記述が[型仕様](../../type-specification/)と食い違う場合は、仕様が拘束する。

## 5秒ピッチ

| LSPの義務 | それをすでに尊重しているRubyのイディオム | Rigorのサーフェス（surface） |
| --- | --- | --- |
| 部分型（subtype）は、上位型が期待されるどこででも置換してよい | ダックタイピング — 「私が送るメッセージに応答するなら、それを使える」 | 名前的型（nominal type、公称型とも）優先 + 構造的ファセット + ケイパビリティ（capability）ロール |
| **シグネチャ規則** — パラメータは反変（contravariant）、戻り値は共変（covariant） | 「使える限り最も広いものを受け入れよ。約束できる限り最も具体的なものを返せ」 | **ロバストネス原則** — 寛容なパラメータ、厳密な戻り値 |
| **事前条件（precondition）は強化してはならない** | オーバーライド（override）は親が受け入れた入力を拒否すべきではない | パラメータを正しさを保つ最大のキャリア（carrier）に広げる |
| **事後条件（postcondition）は弱化してはならない** | オーバーライドは親が約束したものより具体性の低いものを返すべきではない | 戻り値を正しさを保つ最小のキャリアに絞る。`def.return-type-mismatch` |
| **不変条件（invariant）の保持**と**履歴制約（history constraint）** | 親の不変条件を壊す状態遷移を加えない。`freeze`を尊重する | ミューテーションのエフェクトモデル + ファクト（fact）の安定性 + イミュータブルな`Data.define`のfolding |
| 例外の互換性 — 驚くような新しい例外を投げない | 契約（contract）が文書化するものをrescueする | 内部の例外/非局所脱出エフェクト（オーバーライドをまたいではチェックしない） |

## LSPが述べること（そしてなぜRubyに当てはまるか）

Barbara Liskovの1987年の直感 — Liskov & Wing（1994）*A Behavioral Notion of Subtyping*で形式化された — は、`T`を用いて書かれた任意のプログラムにおいて`T`を`S`に置換しても振る舞いが変わらないなら、`S`は`T`の部分型であると述べる。振る舞い的部分型（behavioral subtyping）は2つの部分に分かれる:

1. **シグネチャ規則**: オーバーライドするメソッドは**反変なパラメータ**（少なくとも上位型が受け入れたものをすべて受け入れる）、**共変な戻り値**（多くとも上位型が約束したものを返す）、そして**新しい例外型を増やさないこと**を持たねばならない。
2. **振る舞い規則**: 事前条件は強化してはならず、事後条件は弱化してはならず、不変条件は保持されねばならず、上位型によって禁じられた状態遷移は引き続き禁じられる（**履歴制約**）。

RubyistはLSPが静的型付け言語だけのものだと思いがちだが、実際にはRubyのほうが*より*重要である: シグネチャを強制するコンパイラがないため、ダックタイピングされた呼び出し側は実行時に振る舞いの置換可能性が成り立つことに依存している。Rigorは完全な振る舞い的部分型を証明するわけではないが、LSPの世界観を共有し、Rubyで静的にチェック可能な部分を機械化している。

## シグネチャ規則とRigorのロバストネス原則

LSPのシグネチャ規則とRigorのロバストネス原則は、反対方向からまったく同じ非対称性に到達する:

| 位置 | LSPのシグネチャ規則 | Rigorのロバストネス原則 |
| --- | --- | --- |
| パラメータ | **反変** — 少なくとも上位型と同じだけ受け入れる | **寛容** — 正しさを保つ最も広いキャリア |
| 戻り値 | **共変** — 多くとも上位型が約束した範囲を返す | **厳密** — 正しさを保つ最も狭いキャリア |

- **LSP（トップダウン）**: `T`に対して書かれた呼び出し側は任意の`T`を渡す可能性があるため、`S`は少なくとも`T`を受け入れなければならない（パラメータは広げることしかできない）。呼び出し側は`T`が返ってくることを期待するため、`S`は多くとも`T`を返さなければならない（戻り値は狭めることしかできない）。
- **Rigor（ボトムアップ）**: 過度に厳格なパラメータは呼び出し側に防御的な`.to_s`や`Array(x)`による強制変換を散らかせるため、Rigorは（ケイパビリティロールと構造的インターフェースを使って）ボディが許す限り広くパラメータを推論する。過度に広い戻り値は下流で精度を捨ててしまうため、Rigorはボディが証明可能に生成する限り狭く戻り値型（return type）を推論する。

```ruby
# Clause 2 / contravariant parameters: the body uses only #upcase,
# so the parameter widens to "anything that responds to upcase",
# not the nominal String. An override that accepted String only
# would be *strengthening* the precondition — an LSP violation,
# and exactly the over-strict shape clause 2 steers away from.
def shout(thing)
  thing.upcase
end

# Clause 1 / covariant returns: the body provably returns the
# receiver, so #dup returns `self` (the receiver's own type, not the
# widened Object). Returning Object would *weaken* the postcondition.
# Shape preservation through `dup` (ADR-76 WD2) keeps the precise
# tuple here rather than degrading to the nominal `Array`.
copy = [1, 2, 3].dup
assert_type("[1, 2, 3]", copy)
```

この非対称性は[分散](../appendix-type-theory/#分散)や[self型](../appendix-type-theory/#f有界多相とself型)とも整合する:

- **ミュータブルなコンテナ（`Array`、`Hash`、`Set`）は不変（invariant）**。 `arr.push(1.5)`が要素型を反変位置で使う一方、`arr[]`は共変に使うため、`Array[Integer]`は`Array[Numeric]`の代わりに使えない。RBSはこれらのコンテナを不変と宣言しており、Rigorはそれに従う。
- **self型（`def dup: () -> self`）は戻り値を共変に保つ**。 `dup`を継承したサブクラスはそのサブクラスを返し、祖先に広げて戻すことは決してない。
- **ケイパビリティロールはダックタイピングされた事前条件をエンコードする**。ボディが`#write`しか呼ばない場合、Rigorは`IO`を要求するのではなくパラメータを`_Writable`に広げるため、`StringIO`、`Tempfile`、テストダブルのすべてが安全性を弱めることなく適合する。`Dynamic[T]` / `respond_to?`でナローイング（narrowing）されたレシーバーに対する[閉世界仮説と開世界仮説](../appendix-type-theory/#小さな接点のまとめ)のもとで、Rigorはランタイムが要求しない名前的な事前条件を捏造することも拒む。

## 実践における事前条件、事後条件、不変条件

単一メソッドレベルでは、Rigorは**`def.return-type-mismatch`**を通じて事後条件の半分をチェックする: メソッドにRBSで宣言された戻り値型があり、ボディの推論された戻り値がそれを証明可能に違反している場合（たとえば`-> User`に対して`User | nil`を返す場合）、Rigorは弱化された事後条件を指摘する。

**不変条件と履歴制約**に対するRigorのカバレッジは、階層全体ではなく局所的かつ操作的である:

- **ファクトの安定性（[エフェクトシステム](../appendix-type-theory/#エフェクトシステム)）**: 変数についてナローイングされたファクトはミューテーションを伴う呼び出しの後に無効化される。ミューテーションがナローイングの前提としていた性質を壊した可能性があるからだ。
- **イミュータブルな値オブジェクト**: `Data.define`とfrozenなリテラルは構成上履歴制約を満たしており、Rigorはその型を精密にモデル化する（[第6章](../06-classes/)参照）。

## 階層をまたいだオーバーライド互換性

Ruby自体は静的なオーバーライド<ruby>規律<rp>（</rp><rt>discipline</rt><rp>）</rp></ruby>を課さない — サブクラスはアリティ（arity）を変えたり、パラメータを狭めたり、戻り値を広げたりでき、呼び出しがそこに当たるまでRubyは文句を言わない。Rubyコードは意図的なオーバーライド（`method_missing`、テンプレートメソッド、DSL）も使うため、オーバーライド側とシャドウされる祖先側の両方が記述されたシグネチャ（手書きRBS、`rbs-inline`、または同梱RBS）を持たない限りRigorは沈黙する。

両側にシグネチャが書かれている場合、**`def.override-*`**ルールファミリーがスーパークラスおよびinclude/prependされたモジュールをまたいでLSPのシグネチャ規則を強制する:

- **`def.override-param-narrowed`** — パラメータの反変性: オーバーライドはパラメータ型を狭めてはならない。
- **`def.override-return-widened`** — 戻り値の共変性: オーバーライドは戻り値型を広げてはならない。
- **`def.override-visibility-reduced`** — オーバーライドは継承された可視性（visibility、`public` → `protected`/`private`）を下げてはならない。

証明された（`:no`）違反のみが発火し、深刻度は`severity_profile:`に従う（`lenient` → off、`balanced` → warning、`strict` → error）。コンストラクタとコピーフック（`initialize`、`initialize_copy`、`initialize_dup`、`initialize_clone`）は、親参照を通じて多態的にではなく`new`/`dup`/`clone`経由でレシーバー自身のクラス上で呼ばれるため免除される。

サブクラスが本当に狭いパラメータ型を必要とする場合は、**まずジェネリクス**（例: `interface _Consumer[T < Message]`と`include _Consumer[SendMailMessage]`）を優先するか、パラメータを広いまま保ってボディ内でoccurrence typingを使ってナローイングする。`# rigor:disable def.override-*`は最後の手段だ。

## Rigorがチェックしないこと

Rigorは意図的に以下のLSP義務を強制**しない**:

- **推論側のオーバーライド互換性**: `def.override-*`は両側の記述されたシグネチャでゲートする。推論vs記述のオーバーライド、RBSのみの祖先チェーン、およびシングルトン（`def self.`）のオーバーライドはチェックされない。
- **例外の互換性**: Rigorは制御フロー解析のために内部で例外を追跡するが、オーバーライドをまたいで`raise`集合を比較することはしない（RBSには標準の`raises`句がない）。
- **契約による設計（Design by Contract）の論理式**: Meyer流の`require` / `ensure`述語や階層全体の不変条件推論は、型レベルのリファインメント（refinement、篩型とも）と`RBS::Extended`の述語ディレクティブを超えるRigorサーフェスを持たない。
- **階層レベルの履歴制約**: クラスをまたぐサブタイピング（subtyping）規則として強制するのではなく、ファクトの安定性を通じて局所的に尊重する。

意図的な境界のより広い一覧については[Rigorがモデル化しないもの](../appendix-type-theory/#rigorがモデル化しないもの)を参照。

## 短い読書案内

- Liskov, B. "Data Abstraction and Hierarchy." *OOPSLA '87 Addendum*, 1988; and Liskov, B. & Wing, J.M. "A Behavioral Notion of Subtyping." *ACM TOPLAS*, 1994.（置換の直感と形式的な振る舞い的部分型規則。）
- Meyer, B. *Object-Oriented Software Construction*, 2nd ed. Prentice Hall, 1997.（契約による設計および`require` / `ensure` / `invariant`の継承規則。）
- Cardelli, L. & Wegner, P. "On Understanding Types, Data Abstraction, and Polymorphism." *ACM Computing Surveys*, 1985.（分散とサブタイピングの語彙。）
- Metz, S. *Practical Object-Oriented Design in Ruby* (POODR), 2nd ed. Addison-Wesley, 2018.（SOLIDの「L」に関するRubyコミュニティの解説。）

## 次のステップ

- [付録: 型理論との接点](../appendix-type-theory/) — 分散、漸進的保証、self型、および健全性vs完全性。
- [第6章: クラス](../06-classes/) — インスタンス側vsクラス側の型付け、`self`、および`Data.define`。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — `def.return-type-mismatch`や`def.override-*`が照合する契約の記述。
- [第8章: エラーの読み方](../08-understanding-errors/)と[マニュアル: 診断](../../manual/04-diagnostics/) — 診断の詳細と深刻度プロファイル。
- 兄弟比較: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[mypy / Pyright](../appendix-mypy/)、[Steep](../appendix-steep/)。
