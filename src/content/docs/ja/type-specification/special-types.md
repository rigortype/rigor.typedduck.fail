---
title: "特殊型"
description: "rigortype/rigor docs/type-specification/special-types.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/type-specification/special-types.md"
sourcePath: "docs/type-specification/special-types.md"
sourceSha: "41418897876625fb037062ef196f9f0baf122162fa2e496b9c8eb696d5ca2f86"
sourceCommit: "0744d47e7e68ce87462faa1d56957d126ceb3c19"
translationStatus: "translated"
sidebar:
  order: 2050
---

Rigorは特定の意味論的役割を持ち、互換性がない複数の特殊型を区別します。これらが属する束は[value-lattice.md](../value-lattice/)で定義されています。

## `top`

`top`はあらゆるRuby値に対する最大型です。値は存在するがRigorにとって有用な静的構造がない場合に使われます。

`top`型の値の使用は依然としてチェックされます。`top`へのメソッド呼び出しは、メソッドがすべての可能な住民に対して利用可能であることが既知の場合、またはプラグインがより強い事実を提供する場合にのみ受け付けられなければなりません（MUST）。

`top`はTypeScriptの`unknown`の安全な頂点軸における役割を果たします: `top`型の値は任意のRuby値を保持できますが、解析器はガード、シグネチャ、またはプラグインの事実を必要とします。`top`に対するガードなしの呼び出しの診断は`static.*`ファミリーに属します（[diagnostic-policy.md](../diagnostic-policy/)参照） —— **これは現時点では実装された識別子を持たない予約済みファミリーです**。ガードなしの`top`呼び出しは今日のところ診断されません。

## `bot`

`bot`は空型です。到達不能なブランチ、常に例外を投げるメソッド、出口、失敗したパターンマッチ、矛盾するリファインメント（refinement、篩型とも）に現れます。

`bot`は制御フロー解析に有用です。なぜなら`bot`を実際のブランチとジョインしても実際のブランチが変わらないからです: `T | bot = T`。

戻り値契約（contract）について、`bot`は通常の値が生成されないのですべての結果契約を満たします。したがって、常に例外を投げる、終了する、または永遠にループするメソッド本体は`void`戻り値契約と互換性があります。逆は真ではありません: `void`の結果は非リターン制御フローの証明では**なく**、`bot`戻り値契約を満たし**ません**。

## `untyped`と`Dynamic[T]`

`untyped`は動的型です。すべての型と一貫しています:

```text
consistent(untyped, T)
consistent(T, untyped)
```

Rigorの内部表現はより精密です:

```text
untyped = Dynamic[top]
```

`Dynamic[T]`は2つの事実を組み合わせます:

- 値が漸進的（gradual）境界を越えたか、チェックされていない情報から来た
- 現在の制御フロー解析がまだ静的ファセット`T`を証明できる

したがって解析が取り下げたファクトはファセットとして保持されません。ADR-135のミュータブル値フロアは、保証できないコンテナ要素を`Dynamic[Integer]`ではなく`Dynamic[top]`として残します: ディスパッチとオーバーロード選択はそのファセットを読み取るため、そこに保持されたファセットが取り下げられたクラスをあらゆる派生値を通じて保証してしまっていたためです（[#4016](https://github.com/rigortype/rigor/issues/4016)）。シングルトンが開かれた値の結果は依然としてファセットを保持しており、未解決のバグです（[#4017](https://github.com/rigortype/rigor/issues/4017)）。

`Dynamic[T]`は**表面RBS構文ではなく**、通常のユーザーが著作する型として受け付けてはなりません（MUST NOT）。これは実装形式です。完全な代数（ジョイン、積、差、ジェネリックスロット保持）は[value-lattice.md](../value-lattice/)にあります。

### サブタイピング対一貫性

サブタイピング（subtyping）とメソッド利用可能性は、Rigorが静的ファセット`T`を持つとき、それに対してチェックされます。動的値が型付き境界を越えることを可能にするのは、サブタイピングではなく漸進的一貫性です。[relations-and-certainty.md](../relations-and-certainty/)を参照してください。

### 生の`Dynamic[top]`に対する操作

生の`Dynamic[top]`に対する操作は偽の精度を作り出してはなりません（MUST NOT）。生の`untyped`に対するメソッド呼び出しは、Rigorが明示的なリファインメント、シグネチャ、またはプラグイン提供のルールを持たない限り`Dynamic[top]`を返します。動的由来の値を精密な型に代入することは漸進的境界で許されますが、Rigorは値がチェックされていないコードを通過したことを説明できるだけのprovenanceを保持しなければなりません（MUST）。

### 動的由来のソース

Rigorは診断のために動的由来のソースを区別すべきです（SHOULD）、型関係はすべてで同じですが:

- RBS、rbs-inline、またはSteep互換のアノテーションでの明示的な`untyped`
- 外部シグネチャの欠落または暗黙の未知のライブラリ事実
- 解析器の制限、推論の失敗、またはプラグインが宣言した動的挙動;
- [ADR-10](../../adr/10-dependency-source-inference/)に従ったオプトイン依存関係ソース推論（解析器契約: [`docs/internal-spec/dependency-source-inference.md`](../../internal-spec/dependency-source-inference/)）: `dependencies.source_inference:`下にリストされたGemのRuby実装をRBSティアより下位のフォールバックとしてRigorが走査する場合。ラッパーはプルーフがGemの作者がコミットした契約ではなくサードパーティソースから来たという事実を保持します。このパスで発行される診断は`dynamic.dependency-source.*`プレフィックスファミリーを使用します（[diagnostic-policy.md](../diagnostic-policy/)参照）。

診断はこれらの区別を使って、`Dynamic[T]`が意図的な漸進的境界から来たのか、シグネチャの欠落から来たのか、オプトインGemソース走査から来たのかを説明できます（MAY）。

### ストリクトモード

ストリクト動的モードは、動的から精密な代入、引数、戻り値、`Array[Dynamic[top]]`のようなジェネリックスロットのリークを報告できます（MAY）。ストリクト静的モードはさらに、チェックされた静的事実ではなく動的由来の事実に安全性が依存するメソッド呼び出しやブランチ証明を報告できます（MAY）。

## `void`

> **ステータス —— 値コンテキスト診断は直接・推移的の両方で実装済み;区別された`void`の機構は未実装**。エンジンはRBSの`void`を**`top`**に変換します（[`rbs_type_translator.rb`](https://github.com/rigortype/rigor/blob/master/lib/rigor/inference/rbs_type_translator.rb)の`RBS::Types::Bases::Void => :translate_top`）。これはRBS自身の定義です —— 「型システムにとってこれらはすべて同等であり、すべて*top型*である」（`docs/syntax.md` §「`void`、`boolish`、`top`のどれか？」）。したがって本セクションの拡幅の側は成立します: 作者の`void`戻り値は本体の推論値として型付けされず、呼び出し側がそれに暗黙裡に依存することはできません。
>
> **値コンテキスト診断は現在存在します** —— 直接のケースについて: [ADR-100](../../adr/100-static-diagnostic-family-and-void-origins/)が`void_origins`サイドテーブル（`void → top`が拡幅する戻り値型付けの層で投入される）と`static.value-use.void`チェックルール（[diagnostic-policy.md](../diagnostic-policy/) §「識別子分類体系」の`static.value-use.*`）を追加しました。これは、**作者が宣言した`-> void`**戻り値から復元され、直接ディスパッチのパスで解決された`top`が、値コンテキスト（代入の右辺、呼び出しのレシーバー、または呼び出し引数）で使われ、下流の復元のために`top`として実体化されたときに発火します。新しい必須診断は[ADR-50](../../adr/50-release-engineering-and-stability-strategy/) WD1の互換性変更であるため、`use-of-void-value`の`bleeding_edge:`機能の背後で出荷されます。
>
> **推移的**なケース（自身のシグネチャが何も宣言しないメソッドを通じて返される値）は、ADR-100 WD4の追補に従って実装されています: `def`ごとの遅延したvoid末尾サマリーが、ディスパッチのチョークポイントで結果に依存せず参照され、作者の`-> void`リーフを起点として同じ`void_origins`エントリーを記録します —— `def`はvoid末尾が唯一の戻り経路であるときにのみ許容されるので、それ以外の何かを返しうるメソッドは決して発火しません。
>
> まだ**実装されていない**もの: `void`キャリア（carrier）がなく、ジェネリックスロットの保持がなく、`void | bot`の正規化がありません;兄弟であるガードなし`top`呼び出し診断（`static.value-use.top`、下の`top`セクション）はまだ実装なしです。意図は[ADR-1](../../adr/1-types/) §「特殊なRBS型…は場当たり的なエイリアスとしてではなく型理論的な明快さをもって扱われなければならない」に従って保持されます。

`void`はRigorでは通常の値型では**ありません**。戻り値を使うべきでない式の結果マーカーです。

RBSは多くの型システム目的で`void`、`boolish`、`top`を同等に扱います。Rigorは値の使用を診断できるように内部で`void`を区別して保持します:

```ruby
result = VoidBox.new.log("hello")
# `VoidBox#log` は `(String) -> void` と宣言されている; 値への代入やメソッド送信は疑わしい。
```

（本セクションの旧ドラフトで値コンテキストの例だった`Kernel#puts`は、RBSコアで`-> nil`と宣言されているため`nil`と推論され、この診断は決して発火しません。このルールのトリガーは、作者が`-> void`と書いたメソッドです。）

### 規則

- `void`はメソッドとprocの戻り値位置で有効です。
- `bot`の実装パスは`void`と互換性があります; `void`の実装パスは`bot`と互換性がありません。
- `void | bot`は結果サマリーで`void`に正規化されます。なぜなら`bot`パスは通常値を提供しないからです。
- `void`はジェネリック引数、ブロックパラメータ、またはコールバック戻り値として、既存のRBSシグネチャを保持する場合にのみ有効です。
- Rigorは通常のユニオン（union、合併型とも）、オプショナル、レコード、タプル、パラメータ型の内部で新しい`void`スロットを推論したり著作したりすべきではありません（SHOULD NOT）。
- インポートされたRBSが`void`をジェネリックスロットに置く場合、Rigorはそのスロットを保持しなければなりません（MUST）。そのスロットからの読み取りは`void`結果マーカーを生成し、その結果の使用は通常の`void`値コンテキストルールに従います。

### 文コンテキスト対値コンテキスト

- 文コンテキストでは、`void`の結果は受け付けられます。
- 値コンテキストでは、`void`の結果は「void値の使用」という一次診断を生成しなければならず（MUST）、下流のリカバリーのために`top`として具体化されます。
- `void`値からのリカバリーは、ユーザーがカスケード出力を要求していない限り、同じ式に対する「`top`上のメソッド」のような即時カスケード診断を抑制すべきです（SHOULD）。

リカバリールールは`void`値が`top`に到達することを意味します。より厳密でも緩くもない代替ではありません。RBSルールに加えてRigorが貢献するのは、値が`void`からのリカバリーによってその位置に到達したことを記録し、それを一次診断として浮上させることです。これにより解析器は`top`が現れた**理由**を説明でき、ユーザーは汎用的な`top`と共存することを学ぶのではなく、呼び出し元を修正できます。

## `nil`、`NilClass`、オプショナル型

`nil`はシングルトンnil値です。`T?`は内部的に`T | nil`に正規化されます（[normalization.md](../normalization/)参照）。

`NilClass`は名前的RBS型ですが、Rigorは正確な値を証明できる場合は常に内部でシングルトン`nil`を優先すべきです（SHOULD）。エクスポートはシングルトンnilに対して`nil`を優先し、明示的な外部シグネチャから来た場合にのみ`NilClass`を保持すべきです（SHOULD）。

ハッシュシェイプ（shape）でのオプショナルキーの不在は値型に`nil`を追加**しません**。不在は保存された値ではありません。ハッシュシェイプの消去規則は[rbs-erasure.md](../rbs-erasure/)にあります。

## `bool`、真偽性、`boolish`

`bool`は`true | false`です。

Rubyの条件式は任意の値を真偽値として受け付けます: `false`と`nil`だけが偽です。Rigorはこれを型に対するフローセンシティブ（flow-sensitive）な述語としてモデル化します（[control-flow-analysis.md](../control-flow-analysis/)参照）。すべての条件を`bool`に広げることはしません。

RBSの`boolish`は`top`のエイリアスです。Rigorは既存のRBSシグネチャと一致するとき、真偽性を受け付けるコールバック戻り値型を`boolish`に消去すべきですが（SHOULD）、内部的には可能な限り実際の戻り値型を保持すべきです（SHOULD）。
