---
title: "rigor-activesupport-core-ext"
description: "rigortype/rigor docs/manual/plugins/rigor-activesupport-core-ext.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-activesupport-core-ext.md"
sourcePath: "docs/manual/plugins/rigor-activesupport-core-ext.md"
sourceSha: "d7529341edc2f2e8973b6036ac635e726d3e4df708acbd1c11d3b271a80ab8aa"
sourceCommit: "3408f561468c4335d2af36ee5e571b86d2f6310e"
sourceDate: "2027-01-02T04:51:09+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

Railsコードで最もよく使われるActiveSupportの`core_ext`メソッド（`Time.current`、`3.days`、`Array.wrap`、`"x".squish`、`obj.blank?`）向けの、オプトインの**RBSバンドル**（および`ActiveSupport::Duration`の型付け）です。diagnosticは一切出さず、`call.undefined-method`の偽陽性を抑制するために存在します。

`plugins:`の下で有効化します（`rigortype`にバンドルされています）:

```yaml
plugins:
  - rigor-activesupport-core-ext
```

> **このプラグインは必要ないかもしれません**。`activesupport`がRBSを同梱せずに`Gemfile.lock`にあるときはいつでも、Rigorはバンドルされたcore-ext RBSオーバーレイを自動ロードします（[ADR-72](../../../adr/72-gemfile-lock-gated-rbs-overlays/)）。**より充実したサーフェス**が欲しいときにこのプラグインをロードしてください（ロードされると、自動オーバーレイは身を引きます）。

`rbs collection install`も`activesupport`を提供している場合、Rigorはプラグインのシグネチャを最初に試行し、コレクションのものにフォールバックします。あなた自身の`sig/`またはインラインRBSが優先され、プラグインの一致するメソッドは1行の`rbs.coverage.plugin-signature-stood-down` info行とともに身を引きます。

## カバー範囲

おおよそ上位40程度のセレクタとその近隣:

- **Object:** `#blank?`、`#present?`、`#presence`、`#presence_in`、`#try`、`#try!`、`#acts_like?`、`#deep_dup`、`#with`、`#with_options`、`#html_safe?`、`Kernel#class_eval`（+ `NilClass` / `TrueClass` / `FalseClass`）。
- **Integer / Float / BigDecimal:** Duration（`#days`、`#hours`、…）およびBytes（`#megabytes`、…）乗数;`#to_fs` / `#to_formatted_s`。
- **String / Symbol:**語形変化（`#underscore`、`#camelize`、`#classify`、`#constantize`、`#pluralize`、…）、`#squish`、`#truncate`、`#html_safe`、`#starts_with?` / `#ends_with?`（`Symbol`も）、`#in_time_zone`。
- **Time / Date / DateTime:** `.current`、`.zone`、`#yesterday`、`#tomorrow`、`#beginning_of_*` / `#end_of_*`、`#ago`、`#since`（`Time`はRailsインスタンスサーフェス全体を担います;後述）。
- **Array:** `.wrap`、`#to_sentence`、`#in_groups_of`、`#second` … `#fifth`、`#compact_blank`、`#exclude?`。
- **Hash:** `#symbolize_keys` / `#stringify_keys` / `#to_options`（+ deep / bang）、`#deep_merge`、`#reverse_merge` / `#with_defaults`（+ bang）、`#with_indifferent_access`、`#except!`、`#extract!`。`#symbolize_keys` / `#to_options`は`String` / `Symbol`キーを`Symbol`に、他のキーを`untyped`にマップします（`Hash[String, Integer]` → `Hash[Symbol, Integer]`、`Hash[Integer, Integer]` → `Hash[untyped, Integer]`）。
- **Range / Enumerable:** `#overlaps?`、`#to_fs` / `#to_formatted_s`; `#index_by`、`#index_with`、`#pluck`、`#exclude?`。

```ruby
3.days           # バンドルなし: call.undefined-method Integer#days
"  x  ".squish   # バンドルなし: call.undefined-method String#squish
Time.current     # バンドルなし: call.undefined-method Time.current
```

## Durationは型付けされる

数値乗数（`1.day`、`2.5.hours`、証明された数値レシーバー上のみ）は`ActiveSupport::Duration`として型付けされます:

```ruby
1.day                     # ActiveSupport::Duration
Time.current - 30.minutes # Time
2 * 1.day                 # ActiveSupport::Duration
1.day + 1.hour            # ActiveSupport::Duration
Date.today - 1.week       # Date | Time
```

`ActiveSupport::Duration`はリーダーメソッド（`#to_i`、`#in_seconds`、`#to_f`、`#in_minutes` … `#in_years`、`#iso8601`、`#parts`）向けの**部分的な**シグネチャを持ち、`open_receivers:`の下に列挙されているため、`method_missing`で転送される呼び出しは`rigor coverage --protection`のためにレシーバーを具体的に保ちつつ、誤った`call.undefined-method`エラーなしに解決されます。（`Duration`上の`#ago` / `#since`などはまだ型付けされていません。）

## Railsの`Time`インスタンスサーフェスはサンプリングではなく宣言される

`Time`は閉じられたコアクラスであるため、省略されたメソッドは誤った`call.undefined-method`エラーを引き起こします。このバンドルは12個の`:nodoc:`内部エイリアスチェーンメソッド（`plus_with_duration`など）のみを除き、Railsの`Time`サーフェスを網羅的に宣言します（述語`#past?` / `#today?` / …、`#days_ago` / `#months_since` / …、`#all_week` / …、`#to_fs` / `#formatted_offset` / `#rfc3339`、`untyped`としての`#in_time_zone`、およびシングルトン`.days_in_month`、`.use_zone`、`.find_zone`など）。

```ruby
Time.current.to_fs(:db)             # String
Time.current.days_ago(3).all_week   # Range[Time]
Time.current.in_time_zone("Hawaii") # untyped
Time.current.definitely_not_here    # call.undefined-method
```

`ActiveSupport::TimeWithZone`は`Time`のサブクラスとしてモデル化されています（`Time.current`および`1.hour.ago`が返すもの）:

```ruby
Time.current.time_zone       # untyped
Time.current.comparable_time # Time
Time.current.to_fs(:db)      # String（Timeから継承）
Time.now.time_zone           # call.undefined-method
```

`Date`と`DateTime`はまだこの完全なインスタンスサーフェスを担っていません。

## `ActiveSupport::Concern`の解決

`ActiveSupport::Concern`とその`included`、`prepended`、`class_methods`フックは、他のメソッドを寛容に保ちつつ解決されます。

## diagnosticなし、設定なし

このプラグインはdiagnosticを一切出さず、設定オプションもありません。

## 制限事項

- **保守的な戻り値型:** `#try` / `#try!`は`untyped`を返します。`#html_safe`は`String`を返しますが、いずれかのシグネチャ（`sig/`、インラインRBS、gemまたは他のプラグインのシグネチャ）がそのクラスを`String`配下で宣言している場合は`ActiveSupport::SafeBuffer`を返します。
- **`duration / x`は型付けされない**（`1.day / 2` vs `1.day / 1.hour`はオペランドに依存します）。
- **`duration + Time`は型付けされない**（`30.minutes + Time.now`は実行時にraiseします;`Time.now + 30.minutes`は`Time`です）。
- **プロジェクト固有のモンキーパッチ**はカバーされません;`pre_eval:`を使ってください（[ADR-17](../../../adr/17-monkey-patch-pre-evaluation/)）。
- `Time`以外の**上位40程度のセレクタ**（ActiveSupport全体にわたって網羅的ではありません）。

## プラグインの内部

[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-activesupport-core-ext/README.md)、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)、および[`rigor-plugin-author`](../../08-skills/)を参照してください。
