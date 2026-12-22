---
title: "付録: mypy / Pyrightから来た場合"
description: "rigortype/rigor docs/handbook/appendix-mypy.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/handbook/appendix-mypy.md"
sourcePath: "docs/handbook/appendix-mypy.md"
sourceSha: "74ccbb9c6a862ed480cc4b6e676c8a024e5fe36c00ba7255b32f409bbc55be45"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:50:31+09:00"
translationStatus: "translated"
sidebar:
  order: 1050
  label: "mypy / Pyrightから来た場合"
---

静的型付けのベースラインがPythonのmypyやPyrightであれば、この付録はその語彙をRigorにマッピングする。両エコシステムは<ruby>漸進的型付け<rp>（</rp><rt>gradual typing</rt><rp>）</rp></ruby>、助言的な「ランタイムを壊さない」スタンス、独立した型スタブファイル（`.pyi`/`.rbs`）を共有する一方、アノテーションをどこに置くかと推論をどこまで積極的に行うかで異なる。

## 5秒ピッチ

| 問い | mypy / Pyright | Rigor |
| --- | --- | --- |
| アノテーションはどこに書くか？ | ソース内（`def f(x: int) -> str:`） | `.rb`の隣の`.rbs`ファイル |
| スタブ形式 | `.pyi`ファイル（`typeshed`） | `.rbs`ファイル（`rbs_collection`） |
| アノテートされていないコードのデフォルト | `Any`（mypy）/ 推論（Pyright） | 精密に推論、または`Dynamic[top]` |
| strictモード | `--strict`（mypy）/ `strict: true`（Pyright） | `severity_profile: strict` |
| 抑制 | `# type: ignore[error-code]` | `# rigor:disable <rule>` |
| 型の同一性 | 名前的 + 構造的（`Protocol`） | 名前的 + 構造的ファセット |
| ナローイング（narrowing） | フローセンシティブ（flow-sensitive）、`TypeGuard` / `TypeIs` | フローセンシティブ、述語 + `RBS::Extended` |

## 型語彙マッピング

| Pythonの型付け | Rigorの表現 | 備考 |
| --- | --- | --- |
| `int` | `Integer` | |
| `float` | `Float` | |
| `bool` | `bool`（`Constant<true> \| Constant<false>`） | |
| `str` / `bytes` | `String` | Rubyには独立した`bytes`型がない。 |
| `None` | `Constant<nil>` | `nil`はRubyの唯一の「値なし」。 |
| `Any` | `Dynamic[top]` | 「黙っていて」キャリア（carrier）。 |
| `object` | `Object`（または`Top`） | `Top`はRigorの普遍的なスーパータイプ。 |
| `Never` / `NoReturn` | `Bot` | 空の型。 |
| `Optional[T]` / `T \| None` | `T?`（`T \| nil`） | |
| `Union[A, B]` / `A \| B` | `A \| B` | 同じ表示。 |
| `Literal[42]` / `Literal["foo"]` | `Constant<42>` / `Constant<"foo">` | 直接対応。 |
| `LiteralString`（PEP 675） | `literal-string` | ソースのリテラルから構築されたことが証明可能。補間を通じて合成される。 |
| `Final[T]` | （対応なし） | Rigorはまだイミュータビリティを追跡しない。 |
| `tuple[int, str]` | `Tuple[Integer, String]` | 同じ位置ごとのモデル。 |
| `list[T]` / `dict[K, V]` / `set[T]` | `Array[T]` / `Hash[K, V]` / `Set[T]` | |
| `TypedDict` / `NotRequired[T]` | オプショナルキーを持つ`HashShape{...}` | |
| `Callable[[int], str]` | `^(Integer) -> String` | RBSのproc/block構文。 |
| `TypeVar('T')` / `Generic[T]` | RBSの`[T]` / `class Foo[T]` | |
| `Protocol`（PEP 544） | RBSの`interface _Foo` | 構造的型付け（structural typing、`runtime_checkable`なし）。 |
| `Self` / `ClassVar[T]` | RBSの`self` / `self.@var` | |
| `Annotated[T, "tag"]` | `RBS::Extended`の`%a{...}` | 型にメタデータを付与する。 |

## ナローイング — 親しみやすい部分

| Python | Rigor |
| --- | --- |
| `if x:` | `if x` — truthy側のエッジから`false` / `nil`を除去 |
| `if x is None:` / `is not None:` | `if x.nil?` / `unless x.nil?` |
| `isinstance(x, int)` | `x.is_a?(Integer)` |
| `match x: case ...`（PEP 634） | `case x; in ...` |
| `TypeGuard[T]`（PEP 647、片側） | `%a{rigor:v1:predicate-if-true x is T}`ディレクティブ |
| `TypeIs[T]`（PEP 742、両側） | 同じディレクティブ — Rigorはデフォルトでtruthy（`x is T`）とfalsey（`x is ~T`）の両方をナローイングする |
| `cast(int, x)` | `rigor-sorbet`経由の`T.cast(x, Integer)`、または`param:`ディレクティブ |

## スタブ ↔ RBS

Pythonの`.pyi`ファイルとRigorの`.rbs`ファイルはアノテートされていないライブラリの型を宣言する（`typeshed` ↔ `rbs_collection`、`mypy_path` ↔ `signature_paths:`）。同様に、`reveal_type(x)`とRigorの`dump_type(x)` / `assert_type("...", x)`は名前が異なるだけの同じプローブであり、どちらも推論された型を診断として出力し、ランタイムではno-opになる。

## Pyrightと「アノテーション不要」

Pyrightはmypyより精神的にRigorに近い: 両者ともアノテートされていないボディを辿って戻り値型（return type）を積極的に推論するのに対し、mypyの`--disallow-untyped-defs`はいたるところにアノテーションがあることを前提とする。Rigorはアノテーションを一切要求せず、`.rbs`なしの`classify(n)`から直接`Constant<:zero> | Constant<:positive> | Constant<:negative>`を推論する:

```python
def classify(n: int) -> Literal["zero", "positive", "negative"]:
    if n == 0: return "zero"
    if n > 0:  return "positive"
    return "negative"
```

```ruby
def classify(n)
  return :zero     if n.zero?
  return :positive if n.positive?
  :negative
end
```

境界を強制したり`def.return-type-mismatch`を発火させたりしたいとき、シグネチャは`.rb`ではなく`sig/<file>.rbs`に置く。

| Pyright / mypy | Rigor |
| --- | --- |
| `--strict` / `strict: true` | `severity_profile: strict` |
| `--strict-optional` / `--check-untyped-defs` | Rigorでは常にオン |
| `--disallow-untyped-defs` | （対応なし — アノテーションは要求されない） |
| `# type: ignore[code]` / `# pyright: ignore[code]` | `# rigor:disable <rule>` |
| `# mypy: ignore-errors` | `# rigor:disable-file all` |
| `mypy.ini` / `pyproject.toml` | `.rigor.yml` / `.rigor.dist.yml` |
| `T = TypeVar('T', bound=Comparable)` | `[T < Comparable]`（`ParamSpec` / `TypeVarTuple`に対応なし） |

## プロトコル ↔ RBSインターフェース

Pythonの`Protocol`（PEP 544）はRBSの`interface`にマッピングされる:

```python
class SupportsClose(Protocol):
    def close(self) -> None: ...
```

```ruby
interface _SupportsClose
  def close: () -> void
end
```

どちらも明示的な継承を要求しないが、Rigorのチェックはmypy / Pyrightより狭い:
- シグネチャではなくメソッド名を比較する（2つの引数を取る`close`でも`_SupportsClose`を満たす）。
- 引数のクラスはRBSで宣言されていなければならない（`rigor sig-gen --write`がそれを追加する）。また、そのメソッドを直接呼んだときに`call.undefined-method`を報告する場合にのみ報告する。
- プロジェクト定義の`sig/`インターフェースにのみ適用され（`_ToStr`のような単一オーバーロードのコアインターフェースには適用されない）、別のオーバーロードが引数のクラスを受け入れる場合は沈黙する。

注意: Rigorにおいて**プロトコル（protocol）**は構造的型付けを**意味しない** — プラグインが宣言するパススコープの振る舞い契約（contract）のために予約されている（[プロトコルと構造的型付け](../appendix-protocols-and-structural-typing/)）。

## 何が異なるか — そしてマイグレーションvignette

- **mypy / Pyrightにあるもの**: `TypeVar(..., covariant=True)`のオーサリング、`Final`イミュータビリティ追跡、パターンベースの`@overload`解決、デコレーター対応の変換、`Coroutine`非同期型付け。
- **Rigorにあるもの**: 純粋メソッドの定数folding、組み込みのリファインメントキャリア（refinement carrier、`non-empty-string`、`positive-int`、`Integer[1..9]`、`numeric-string`）、設定フラグなしで沈黙する`Dynamic[top]`、プラグインの`dynamic_return`フック。

mypyで厳格化したPythonモジュールを移植する:

```python
def shout(s: str) -> str:
    assert s, "expected non-empty"
    return s.upper()
```

```ruby
# lib/text_utils.rb
def shout(s)
  raise ArgumentError if s.empty?
  s.upcase
end
```

```ruby
# sig/text_utils.rbs
%a{rigor:v1:param: s is non-empty-string}
def shout: (String s) -> non-empty-string
```

`s.empty?`は組み込みのリファインメントナローワーなので、`shout`に`assert s`は不要だ。

## 次のステップ

- [第2章: 日常的に出会う型](../02-everyday-types/) — リファインメントキャリア。
- [第3章: ナローイング](../03-narrowing/) — フローセンシティブなルール。
- [第7章: RBSと`RBS::Extended`](../07-rbs-and-extended/) — `predicate-if-true`（`TypeGuard` / `TypeIs`の対応物）。

兄弟付録ページ: [TypeScript](../appendix-typescript/)、[PHPStan](../appendix-phpstan/)、[Steep](../appendix-steep/)、[TypeProf](../appendix-typeprof/)、[Java / C#](../appendix-java-csharp/)、[Rust](../appendix-rust/)、[Go](../appendix-go/)、[Elixir](../appendix-elixir/)。
