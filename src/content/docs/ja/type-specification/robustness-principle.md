---
title: "ロバストネス原則（型のためのPostelの法則）"
description: "rigortype/rigor docs/type-specification/robustness-principle.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/type-specification/robustness-principle.md"
sourcePath: "docs/type-specification/robustness-principle.md"
sourceSha: "cf9335e1856c00f3d40eeb96c200bd83f6f10bffe75039fadd4b370a2eea5ddf"
sourceCommit: "b1e99ca95ebfd90e6e7e2def32cb678fe8b8b652"
sourceDate: "2026-12-30T18:35:52+09:00"
translationStatus: "translated"
sidebar:
  order: 2050
---

## ステータス

規範的（Normative）。

この文書は、Rigorが著作するすべての型 — 組み込みカタログエントリー、推論されたユーザーメソッドシグネチャ、または`RBS::Extended`ペイロード — が守らなければならないロバストネス（堅牢性、頑健性、Robustness）原則を定義します。設計の根拠と未解決事項は[`docs/adr/5-robustness-principle.md`](../../adr/5-robustness-principle/)にあります。

## 原則

> **戻り値は健全性（soundness）を損なわずに証明できる限り厳密であるべきです（SHOULD）。パラメータは本体の正しい動作が許す限り寛容であるべきです（SHOULD）**。

これは型システムにおけるPostelの法則（「ロバストネス原則」）の解釈です: *生み出すものについては保守的に、受け入れるものについては寛大に*。Rigorに限定すると:

1. **厳密な戻り値**は推論エンジンが下流に伝播できる事実の精度を最大化します。`non-negative-int`の戻り値は値に依存するすべての後続ナローイング（narrowing）チェーンを締め付けます;それを`Integer`に広げることはすべての消費者にとって情報を捨てることになります。
2. **寛容なパラメータ**は過度に厳格なシグネチャが呼び出し元に防衛的な型強制（`x.to_s`、`x || default`、`Array(x)`）をすべての呼び出し元に貼り付けることを強いるのを防ぎます。メソッド本体内部のナローイング層が実装が実際に必要とする精密な型を回復します。

両句はMUSTではなくSHOULDです: 原則は、複数の正確性を保持するキャリア（carrier）が利用可能なときのデフォルトの選択を指示します。正確性は常にどちらの句よりも優先します。

## 原則が適用される場所

原則はRigorが型を*著作*するすべての場所に拘束力を持ちます。すでに存在するRBSの著作をオーバーライドしません。

| 著作サーフェス（surface） | 原則の適用 | 注記 |
| --- | --- | --- |
| 組み込みカタログ（`data/builtins/ruby_core/*.yml`） | はい — 戻り値層のみ | カタログはRBSの*戻り値*プロジェクションをオーバーライドします; `RBS::Extended`アノテーションがない限り、パラメータプロジェクションはRBS駆動のままです。 |
| 推論されたユーザーメソッドシグネチャ | はい — 両方の層 | 呼び出し元で再型付けされます;推論された戻り値は本体の精密な格子値であり、推論されたパラメータは呼び出し元の型のユニオンです。 |
| ユーザーが著作する`RBS::Extended`アノテーション | はい — 両方の層 | `%a{rigor:v1:return-refinement: …}`は戻り値を締め付けられます（MAY）;ケイパビリティ（capability）ロール / `_ToFoo`パラメータアノテーションはパラメータを広げられます（MAY）。 |
| 手書きのRBSシグネチャ（ユーザー自身の`.rbs`ファイル、rbs-inlineアノテーション） | いいえ | RBSの著作が拘束します。原則はユーザーが提供したシグネチャを暗黙に書き換えてはなりません（MUST NOT）。 |
| `rbs` gemにバンドルされたベンダー済み / stdlib RBS | いいえ | 同様: それらのシグネチャは宣言された形状に拘束します。カタログ層はより厳密な戻り値をその上に重ねられますが、パラメータ型をオーバーライドしてはなりません（MUST NOT）。 |

## 厳密な戻り値: 第1句

Rigorの既存のキャリアは、原則が解析器に使うよう指示する精度のツールです。精度の高い順:

| キャリア | 優先するとき | 例 |
| --- | --- | --- |
| `Constant[v]` | 結果が静的に決定される | `1 + 2` → `Constant[3]` |
| `Tuple[T1, …, Tn]` | 固定アリティの異種コンテナ | `5.divmod(3)` → `Tuple[Constant[1], Constant[2]]` |
| `HashShape{k: T, …}` | 既知キーのシンボルキードレコード | `{name: "A", age: 30}` |
| `IntegerRange[a, b]` | 有界整数 | `Array#size` → `non-negative-int` |
| `Union[T1, …, Tn]` | 異なる可能性の有限で小さなセット | `n.even? ? :even : :odd` → `Constant[:even] \| Constant[:odd]` |
| `Nominal[Class[args]]` | 適用されたジェネリック引数を持つクラス | `Array#map { String }` → `Array[String]` |
| `Nominal[Class]` | 生の名前的型（nominal type、公称型とも） | `Object#dup` → `self`（依然として名前的型） |
| `Dynamic[T]` | 最終手段の漸進的（gradual）フォールバック | より具体的なものを証明できないとき |

第1句の候補は、実装が実際に返す値を誤って除外する場合には採用してはなりません（MUST NOT）。原則は「証明済みの限り厳密」であり、「想像できる限り厳密」ではありません。

### 具体的なパターン

- **コンテナクエリからの有界整数**。`Array#size`、`String#length`、`Hash#size`、`Set#size`、`Range#size`は`Nominal[Integer]`ではなく`non-negative-int`を返すべきです（SHOULD）。境界は構造的な真実（負のサイズはない）であり、すべての後続比較を通じて伝播します。`Range#size`は数え上げない範囲に対して`nil`を返すため、要素型が`Integer`、`Float`、`Rational`、`Complex`、または`Numeric`自身（`nil`は別として;`Numeric`のサブクラスは数え上げられない場合があります）でない限り、その境界を根拠にサイズに関する条件を常に真または常に偽として報告してはなりません（MUST NOT）。型自体は境界を保持します。
- **イテレータブロックパラメータ**。`Integer#times`、`Integer#upto`、`Integer#downto`、`Range#each`などは、コンテナの要素型だけではなく、反復ドメインの精密な`IntegerRange`にブロックのインデックスパラメータをバインドすべきです（SHOULD）。`Integer#step`（位置引数または`by:` / `to:`）は、リミットとステップもIntegerである場合（省略、または`nil`リミットも該当）にのみ`Integer`をバインドしなければなりません（MUST）: Floatのステップまたは有限のFloatリミットはブロックにFloatをyieldさせ、RationalのステップはRationalをyieldさせるため、非Integerのオペランドを持つ呼び出しはRBSの`Numeric`バインディングを保持します。型付けされていない（untyped）オペランドはどちらの可能性もあるため、パラメータは`Dynamic[Numeric]`にバインドされ、見つからないメソッドは報告されません（[#1783](https://github.com/rigortype/rigor/issues/1783)）。ブロックなし形式は、それが返す`Enumerator::ArithmeticSequence`の要素に対して同じ規則を適用しなければならず（MUST）、これは`Enumerator::ArithmeticSequence[Integer]`（または`[Dynamic[Numeric]]`）として運ばれ、シーケンスの`each`ブロックおよび`Enumerator` / `Enumerable`から継承するすべてのメソッド（`map`、`select`、`to_a`、`first`、`lazy`など）によって読み取られます。無限のFloatリミットを超えると2つの形式は分かれます: `1.step(Float::INFINITY, 2) { … }`はIntegerをyieldしますが、そのシーケンスはFloatをyieldし、いずれにせよFloatリミットは非Integerオペランドであるため、シーケンスはRBSの`Numeric`要素を保持します（[#1794](https://github.com/rigortype/rigor/issues/1794)）。
- **フォールドによる有界Float**（[ADR-109](../../adr/109-ruby-native-range-notation/)）。乱数の抽出、単調関数、およびclampはすべて呼び出しが指名する区間に着地し、その区間は`FloatRange` / `IntegerRange`となります: `rand(a..b)`および`Random.rand(a..b)`はリテラル範囲そのものを返すべきです（SHOULD。引数なしおよび`rand(n)`形式はRBSに任せられます。コーパスはそれらを未知値のオラクルとして読んでいるためです）;有界な引数に対する`Math.sqrt` / `exp` / `log`およびその他の単調関数はその境界の像の間の範囲を返すべきであり（SHOULD）、境界が関数の定義域を下回る場合は辞退しなければなりません（MUST decline。そこに達した値は例外を発生させるためです）;有界なレシーバーに対する`abs`、`clamp(lo, hi)`、および`clamp(range)`はブラケットへとナローイングすべきであり（SHOULD）、プレーンな`Integer` / `Float`レシーバーではブラケット全体を返すべきです（SHOULD）── レシーバーがどんな境界を持っていようと`clamp`はブラケットの内側に着地するため、`i.clamp(1, 9)`と`i.clamp(1..9)`は両方とも`Integer[1..9]`になります。ブラケットの終端はレシーバー自身のクラスのリテラルでなければなりません（MUST）: 混合ブラケット（`1.clamp(0.5, 2.5)`）はレシーバーまたは境界を返し、そのクラスはユニオンとなるため、辞退しなければなりません（MUST decline）。排他的終端（`clamp(1...9)`）および逆向きのブラケットは実行時に例外を発生させるため、あらゆるレシーバーで辞退しなければなりません（MUST decline）。有界なFloatは決して`NaN`を保持しないため、それに対する`nan?`は`false`となり、`finite?`はその境界によって決定されます; `floor` / `ceil` / `round` / `to_i`は有限の境界を`IntegerRange`へとマッピングし、無限の境界では辞退しなければなりません（MUST decline。そこに達した値に対して`FloatDomainError`を発生させるためです）。プレーンな`Float`レシーバーはそれ以外のどれも取りません: `NaN`である可能性があるためです。`clamp`は例外であり、健全（sound）です ── `NaN`レシーバーは比較の中で例外を発生させるため、リターンする呼び出しはブラケットの内側にあり、いかなる`FloatRange`もその中に`NaN`を保持しません。
- **タプル形状の戻り値**。 固定アリティの異種配列を返すメソッド（例: `Integer#divmod`）は、多重代入先で各スロットの型がローカル変数に流れるように`Tuple[…]`として公開すべきです（SHOULD）。
- **カタログ下の定数たたみ込み**。 レシーバーと引数が具体的な定数である`:leaf` / `:trivial` / `:leaf_when_numeric`として分類されたすべてのメソッドは`Constant`にたたみ込まれるべきです（SHOULD）。`MethodCatalog`層は最も広いメソッドサーフェスにわたって第1句を観察するツールチェーンです。

### プラットフォーム移植性

厳密な証明済みの包絡線は、ユーザーのデプロイターゲットが異なる可能性があるとき解析器ホストのプラットフォームに依存する定数を**除外**します。`File.basename`、`File.dirname`、`File.extname`、`File.join`、`File.split`、`File.absolute_path?`はすべて`File::SEPARATOR` / `File::ALT_SEPARATOR`を読み、WindowsとPOSIXホストで異なる答えを生成します。デフォルトのRigorモードは推論された型が移植可能なままになるようにそれらをたたみ込むことを拒否します。

設定によるオプトイン（`.rigor.yml`の`fold_platform_specific_paths: true`）は精度の利得のために移植性を犠牲にします。単一プラットフォームプロジェクト（ほとんどの内部ツール、サーバーオンリーデプロイメント）は有効にできます（MAY）;デフォルトはオフで、macOSの開発者マシンで実行する解析器がWindowsのCIでも実行するプロジェクトにPOSIX固有のパスセマンティクスを暗黙に焼き込まないようにします。

予約済みの`non-empty-string`リファインメント（refinement、篩型とも）（[imported-built-in-types.md](../imported-built-in-types/)参照）はパスメソッドの戻り値に対して計画されたプラットフォームに依存しない締め付けです。「結果は非空のString」を特定のセパレータにコミットせずに浮上させます。リファインメントインフラが出荷されるまで、パスメソッドはデフォルトモードで`Nominal[String]`に着地します。

### 第1句が譲歩するとき

- **契約（contract）はすべての呼び出し元のため**であり、現在の呼び出しサイトのためではありません。シグネチャはすべての呼び出し元へのメソッドの約束を記述します;第1句は特定の呼び出しのためにメソッドのシグネチャを締め付けることを許可しません。その作業は`ConstantFolding`と呼び出しサイトごとのディスパッチャー層に属します。
- **本体が実際により広い型を返す**。`Array#each`は`self`を返し、ブロックの戻り値型を返しません。`Object#tap`は`self`を返します。第1句は本体が一度も生成しない、より厳密な戻り値を宣伝することを許可しません。
- **ユーザーがRBSシグネチャを提供した**。 手書きまたはrbs-inlineで提供された戻り値型が拘束します;第1句はRigorがシグネチャを著作するときのみ動作します。

## 寛容なパラメータ: 第2句

パラメータの著作は最も広い正確性を保持するキャリアに手を伸ばします。寛容度の高い順:

| キャリア | 優先するとき | 例 |
| --- | --- | --- |
| ケイパビリティロール（`_ReadableStream`、`_ToS` …） | 本体がロールに挙げられたメソッドのみを使う | `def write(stream) = stream.write(...)` → `_Writable` |
| 構造的インターフェース（RBS `interface _Foo`） | 本体が小さな固定サーフェスを使う | `def each(enum)` → `_Each[T]` |
| `Union[T1, T2]` | 本体が各ケースを明示的に処理する | `def render(content) = content.nil? ? "" : content.to_s` → `String \| nil` |
| `Nominal[Superclass]` | 本体がスーパークラスのメソッドのみを使う | `def add(numeric)` → `Numeric`、`Integer`ではない |
| `Nominal[ExactClass]` | 本体が本当にこのクラスを必要とする | `def freeze_string(s)` → `String`のみ |

第2句の候補は、本体が正しく処理できない値が本体に到達することを許す場合には採用してはなりません（MUST NOT）。原則は「本体が許す限り寛容」であり、「想像できる限り寛容」ではありません。

### 具体的なパターン

- **名前的クラスよりもケイパビリティロール**。 メソッドが引数に対して`:write`のみを使う場合、パラメータ型は`IO`ではなく`_Writable`（構造的ロール）であるべきです（SHOULD）。これにより`StringIO`、`Tempfile`、カスタムモックオブジェクト、および将来のすべてのクラスが契約を満たせるようになります。
- **`RBS::Extended`による構造的インターフェース**。 メソッドの引数が少数のメソッドセットを公開する必要がある場合、RBSの`interface _Foo`宣言にパラメータへの`%a{rigor:v1:conforms-to _Foo}`アノテーションを加えることが、具体的なクラスのユニオンを列挙するよりも好まれます。
- **本体がチェックするときのnilableパラメータ**。 本体に`return if x.nil?`ガードまたは同等のナローイングがある場合、パラメータは`T`ではなく`T | nil`であるべきです（SHOULD）。ナローイング層は本体内で精密な非nil型を回復します。
- **数値スーパータイプ**。 引数に対して`+`、`-`、`*`、`<=>`のみを使うメソッドは、テストスイートがたまたま整数のみを渡す場合でも`Integer`ではなく`Numeric`でパラメータ型付けすべきです（SHOULD）。

### 回避策の増殖アンチパターン

メソッドのパラメータが過度に厳格な場合、呼び出し元はすべての呼び出し元で回避策を貼り付けます:

```ruby
# 過度に厳格: renderがStringのみを期待する
render(content || "")
render(other.to_s)
render(nullable_field.to_s)
```

回避策は荷重を担うようになります — 後で置き換えることが難しくなるのは意図を隠すからです。第2句はデザイン時に寛容性に傾けることでこれを防ぎます。メソッド境界でわずかに広いパラメータ型のコストは、コードベース全体に渡る回避策の複合コストよりもはるかに小さいです。

### 第2句が譲歩するとき

- **本体がより広い型を処理できない**。`arg.bit_length`を呼ぶメソッドは`Numeric`を受け入れられません。なぜなら`Float#bit_length`は存在しないからです。パラメータは`Integer`のままでなければなりません（MUST）。
- **より広い型がプログラマーエラーをマスクする**。 本体が`to_s`のみを使うために`Object`を受け入れることは、`nil.to_s`が本体に静かに到達することを許してしまいます;契約が「非nilの文字列的な」ものなら、`_ToS`（nilを除外するロール）が`Object`ではなく正しい広げ方です。
- **パラメータがユーザーが名前的として文書化した公開境界にある**。 ユーザーのRBSシグネチャがパラメータを特定のクラスに拘束している場合、原則はオーバーライドしません。

## 他のルールとの相互作用

- **RBSラウンドトリップ（[ADR-1](../../adr/1-types/)）**: RBS → Rigorは無損失のままです。Rigor → RBSは保守的な消去のままです。原則はRigorの著作の選択を指示しますが、境界契約を変更しません。
- **サブタイピング（subtyping）対漸進的一貫性（[relations-and-certainty.md](../relations-and-certainty/)）**: 第2句の広げ方はサブタイピングの動き（より寛容なパラメータはより厳格なものの上位型）です; `Dynamic[T]`を`top`に折り畳みません。
- **3値の確実性（[relations-and-certainty.md](../relations-and-certainty/)）**: 第1句の厳密な戻り値型は、精度がちょうど境界にある場合でも`maybe`の答えを生成できます。原則は`maybe`が正しい場所で`yes`/`no`の答えを強制しません。
- **ナローイング（[control-flow-analysis.md](../control-flow-analysis/)）**: 第2句の広げ方はナローイング層と意図的にペアになります。広いパラメータはナローイングで回復された精密な本体を供給します — これら2つは別々ではなく一緒に設計されています。
- **消去（[rbs-erasure.md](../rbs-erasure/)）**: 厳密な戻り値はエクスポート時により広いRBS形式に消去される場合があります（MAY）。第1句は*内部的に*厳密なキャリアを生成します;消去はエクスポートルールが要求するものを提示します。`rigor type-of`によるユーザーのビューは厳密な形式を示します。
- **推論バジェット（[inference-budgets.md](../inference-budgets/)）**: 第1句はエンジンの残りと同じバジェットで制限されます。無限計算を必要とする厳密な戻り値はバジェットに譲歩しなければなりません（MUST）;原則は無制限の推論を認可しません。
- **オーバーライドシグネチャチェック（[ADR-35](../../adr/35-override-signature-compatibility/)、v0.1.15で出荷）**: この原則が*推論された*シグネチャを置換可能性へ偏らせるのに対し、`def.override-*`ルールファミリーはプロジェクト定義の階層をまたいで*著作された*ものを検証します — `def.override-return-widened`は第1句の戻り値共変性の対応物、`def.override-param-narrowed`は第2句のパラメータ反変性の対応物です。これらのルールはオーバーライドと影にされた祖先の両方が著者提供のシグネチャを持つときにのみ発火し（どちらかの側が推論のみなら沈黙を保つので、原則の著作上の選択そのものが決してフラグされることはありません）、重大度は`severity_profile:`を通じてマップされます。コンストラクタとコピーフック（`initialize`、`initialize_copy`、`initialize_dup`、`initialize_clone`）は置換可能性の枠外です ── `Class#new`、`dup`、`clone`はレシーバー自身のクラス上でそれらに到達し、その戻り値を破棄するため、3つのルールのいずれもそれらには適用されません（[ADR-35 WD10](../../adr/35-override-signature-compatibility/#wd10--object-lifecycle-hooks-are-outside-the-substitutability-frame)）。

## 仕様レベルのまとめ

| 位置 | 方向 | キャリアを選ぶ |
| --- | --- | --- |
| 戻り値 | より厳密（第1句） | 最小の正確性を保持する値セット |
| パラメータ | より広い（第2句） | 最大の正確性を保持する値セット |

選択が曖昧な場合、解析器は候補を記録してカタログ著者またはルール著者がキュレーションできるようにすべきです（SHOULD）。選択が正確性を損なう場合、解析器は安全な（精度が低い / 寛容度が低い）オプションに譲歩しなければなりません（MUST）。
