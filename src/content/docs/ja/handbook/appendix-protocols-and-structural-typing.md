---
title: "付録: プロトコル、インターフェース、構造的型付け"
description: "rigortype/rigor docs/handbook/appendix-protocols-and-structural-typing.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-protocols-and-structural-typing.md"
sourcePath: "docs/handbook/appendix-protocols-and-structural-typing.md"
sourceSha: "e4276d1ebaf4b20c8fc812e4200d9441372d9bf3e7fbe60ae9a4b6ea9cc0e874"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "プロトコル、インターフェース、構造的型付け"
---

Pythonから来た読者にとって、「protocol」は`typing.Protocol`（PEP 544）── すなわち継承を必要とせず*適切なメソッドを持っていること*でクラスが適合する**構造的型付け**（structural typing）を意味します。

Rigorではその直感は正しいのですが、*言葉*が罠になります。Rigorの構造的型付け機能はRBSの**`interface`**です。一方で**「protocol」**（または**プロトコル契約（protocol contract）**）は別の機能、すなわちフレームワークプラグインのパススコープな*振る舞い的契約（contract）*を指します。この付録は正しい方を選べるよう、この二つを解きほぐします。

> **一行版**。 Rigorの`interface`は**構造的**です ── Goの`interface`やPythonの`Protocol`と同じです。クラスは*メソッドを持っていること*で適合し、**`implements`句はありません**。Rigorのドキュメントは初出時に**「構造的インターフェース」**または**「RBSインターフェース」**と限定し、Java／PHPの名前的（nominal）インターフェースと混同されないようにしています。

## 「protocol」と呼ばれる二つのもの

| あなたが言いたいのは… | Rigorでの言葉 | それは何か | どこに存在するか |
| --- | --- | --- | --- |
| 「静的なダックタイピング（duck typing）」── クラスがメソッドを持っていれば適合する（Pythonの`Protocol`） | **interface** | 型束における構造的な*型*。 | RBSの`interface _Foo`、`sig/`から読み込まれる |
| 「`app/actions/`配下のすべてのアクションは`#handle`を定義しなければならない」── ツールによって強制されるフレームワークの規約 | **protocol contract** | ファイルパスによってクラスに束縛される*振る舞い的契約*。プラグインが宣言する。 | プラグインの`protocol_contracts:`マニフェストフィールド |

手早い判別基準: **interface**はシグネチャ内で名前を挙げる*型*（`def f: (_Closable) -> void`）であり、言及される場所で検査されます。**protocol contract**は*シグネチャ内では一切言及されず*、プラグインがあるディレクトリ配下のクラスに暗黙的に適用します。

## 構造的型付け：RBSインターフェース

RBSは最初のリリースから構造的な`interface _Foo`を持っています。Rigorはそれらを`sig/`から読み込み、インターフェースパラメータに渡された引数を構造的に検査します:

```python
# Python (PEP 544)
class SupportsClose(Protocol):
    def close(self) -> None: ...
```

```ruby
# RBS — the same idea
interface _SupportsClose
  def close: () -> void
end
```

`close`を定義したクラスは、**`include`もスーパークラスも実行時マーカーもなしに**`_SupportsClose`を満たします。`def shut: (_SupportsClose x) -> void`に対して`shut(1)`は、`Integer`に`close`がないため`call.argument-type-mismatch`を報告します。

Rigorが現在検査するものには実用上の境界があります:

- シグネチャのパラメータ／戻り値全体ではなく、メソッド*名*が比較されます。
- 引数のクラスはRBSで宣言されていなければなりません（`rigor sig-gen --write`がRubyのみのクラスに宣言を生成します）。
- Rigorは直接の呼び出し（`call.undefined-method`）も失敗する箇所でのみ報告します ── `method_missing`を持つクラスやRBSから省かれたRuby定義のメソッドはフラグされません。
- ユニオン引数、`untyped`引数、およびクラスオブジェクトは検査されません。
- コア／stdlib／gemのインターフェースメソッドが複数のオーバーロードを持たない限り、自身の`sig/`（またはインラインRBS）で宣言されたインターフェースのみが検査されます。

Rigorは**境界**（RBSインターフェースへの渡し、推論されたオブジェクトシェイプ（shape）のインターフェースに対する検査、既知のシェイプへの直接送信、プラグインが追加したメンバー）で構造的マッチングを適用しつつ、通常の`Foo`/`Bar`クラスの互換性は**名前的**に保ちます。Rubyの`is_a?`とRBS宣言がクラスの同一性に依存しているためです。

### オブジェクトシェイプとケイパビリティロール

名前付きRBSインターフェースと並んで、Rigorは**無名**の構造的型（`HashShape`や`Tuple`などの*オブジェクトシェイプ*）を推論し、よくあるIO的な契約のための組み込み**ケイパビリティ（capability）ロール**（`_Reader`、`_Writer`、`_RewindableStream`、`_ClosableStream`、`_Callable`）を備えています。これにより`IO`と`StringIO`を名前的に区別したまま、メソッドが必要なケイパビリティを提供する任意のオブジェクトを受け取れるようになります。

## 言葉と意味論、言語をまたいで

Smalltalk（1970年代）は元々、オブジェクトが理解するメッセージの集合をその*protocol*と呼んでいました ── Rubyのダックタイピングの祖先です。後の言語は両方の言葉（「protocol」と「interface」）を両方の適合モデル（構造的／暗黙的vs名前的／明示的）で再利用したため、直感が衝突します:

| 言語 | 綴り | 適合性 | Rigorと同じか？ |
| --- | --- | --- | --- |
| Smalltalk | "protocol" | （動的、ダックタイピング） | この考えの祖先 |
| **Rigor / RBS** | **`interface`** | **構造的／暗黙的** | — |
| Python (PEP 544) | `Protocol` | 構造的／暗黙的 | ✅ 同じモデル、異なる言葉 |
| Go | `interface` | 構造的／暗黙的 | ✅ 同じモデル、同じ言葉 |
| Java / PHP | `interface` | 名前的／明示的な`implements` | ❌ 同じ言葉、正反対のモデル |
| Swift / Objective-C | `protocol` | 名前的／明示的な採用 | ❌ 異なる言葉*かつ*異なるモデル |

PythonまたはGoから来たなら、RBSの`interface`はすでにあなたの`Protocol` / `interface`です。Java、PHP、Swiftから来たなら、Rubyには`implements`や明示的なプロトコル採用句がなく、RBSの`interface`への適合は常に暗黙的であることを覚えておいてください。

## プロトコル契約

「`app/serializers/`配下のすべてのシリアライザは`String`を返す`#call(record)`を定義しなければならない」のようなフレームワークの規約は、アプリケーションのクラスがシグネチャ内でそのようなインターフェースを参照することがないため、RBSインターフェースでは表現できません。フレームワークプラグインはマニフェスト内の**プロトコル契約**を使ってこの隙間を埋めます:

```ruby
# inside a framework plugin's manifest — an illustrative serializer contract
protocol_contracts: [
  Rigor::Plugin::ProtocolContract.new(
    path_glob:        "app/serializers/**/*.rb", # which files
    method_name:      :call,                      # the method every class must define
    param_types:      [{ index: 0, type_name: "ActiveRecord::Base" }],
    return_type_name: "String",
    severity:         :error
  )
]
```

エンジンは**供給と検査（provide-and-check）**を実行します:

- **供給（provide）**: マッチするファイル内の`def call(record)`を束縛するとき、`param_types`が注釈のないパラメータに対する通常の`Dynamic[top]`を置き換えるため、本体内の誤り（`record.no_such_column`など）が`call.undefined-method`として表面化し、戻り値型（return type）が精密に推論されます。
- **検査（check）**: プラグインはマッチするすべてのクラスがそのメソッドを定義していること（さもなくば`missing-protocol-method`）と、その推論された戻り値が`return_type_name`に適合すること（さもなくば`protocol-return-mismatch`）を検証します。

アプリケーション開発者として`protocol_contracts:`を自分で書くことはありません ── 素のRubyメソッドを書けば、フレームワークプラグインが契約を供給し、それが破られたときにプラグイン名前空間付きの診断を発行します。実例は[`examples/rigor-web/`](https://github.com/rigortype/rigor/blob/master/examples/rigor-web)と[`plugins/rigor-hanami/`](../../manual/plugins/rigor-hanami/)にあります。

## インターフェース対プロトコル契約

| | RBSの`interface`（構造的型） | プロトコル契約（プラグイン規約） |
| --- | --- | --- |
| **それは何か** | 型束の中の型 | ツールによって強制される規約。型では*ない* |
| **言語をまたいだ対応物** | Pythonの`Protocol`、Goの`interface` | Smalltalkの「必要なメッセージ集合」、**ファイルパス**によって束縛 |
| **クラスがどうオプトインするか** | 構造的に ── ただメソッドを持てばよい | 暗黙的に ── `path_glob`配下に定義される |
| **どこで参照されるか** | シグネチャ内で名指される（`(_Closable) -> void`） | *どこでも*名指されない。ファイルパスによって束縛される |
| **検査がどこで発火するか** | インターフェースパラメータに引数を渡す呼び出し箇所で | 契約された`def`で（供給）＋クラスごとに（検査） |
| **パラメータ型を供給するか？** | しない | **する** ── 注釈のない`def`へ |
| **診断** | 引数位置での`call.argument-type-mismatch` | `missing-protocol-method`、`protocol-return-mismatch`（プラグイン） |

## 自分が欲しいのはどちら？

- **メソッドで`#close`を持つものなら何でも受け取る**: RBSの**`interface _Closable`**を宣言し、それに対して注釈を付けます（[第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/)を参照）。
- **ディレクトリ内のすべてのクラスがフレームワークメソッドを実装することを強制する**: プラグインで**プロトコル契約**を作成します（[第9章: プラグイン](../09-plugins/)および[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)を参照）。
- **既存のプラグインがあるフレームワークを使う**: どちらも明示的には行わず ── 慣用的なRubyを書き、プラグインにクラスを検査させます。

## 次のステップ

- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — RBSインターフェースの書き方。
- [第9章: プラグイン](../09-plugins/)と[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md) — プロトコル契約の作成。
- [付録: mypy / Pyright](../appendix-mypy/#プロトコル--rbsインターフェース) — Pythonの`Protocol`とRBSの`interface`の対応。
- [付録: 型理論との接点](../appendix-type-theory/) — より広い見取り図における名前的型付け対構造的型付け。
