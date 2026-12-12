---
title: "プラグインの使用"
description: "rigortype/rigor docs/manual/07-plugins.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/07-plugins.md"
sourcePath: "docs/manual/07-plugins.md"
sourceSha: "85ca6ed232c66cbb66abebb05b37a70af93abbb1ce3bad65d37a8c764d80c738"
sourceCommit: "6b7e150f81a6c5522247d3e508691f04cc042122"
sourceDate: "2026-10-19T01:35:46+09:00"
translationStatus: "translated"
sidebar:
  order: 9007
---

プラグインはRigorにフレームワーク、gem、またはアプリケーションDSLについて教えます。Railsのルートヘルパー、RSpecの`let`バインディング、dry-rbのstruct属性など、通常の推論では見えないものです。このページはプラグインの*有効化*について説明します。プラグインの作成は[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)と[`rigor-plugin-author`スキル](../08-skills/)でカバーされており、既存プラグインのレビューと近代化は[`rigor-plugin-review`](../08-skills/)で行います。

## プラグインを有効化する

設定ファイルの`plugins:`キーの下にプラグインを列挙します:

```yaml
plugins:
  - rigor-activerecord
  - rigor-rspec
```

設定ファイルが存在しない場合、Rigorはプラグインなしで動作します。

各名前は`rigortype` gem内にバンドル済みのプラグインです。追加のインストールは不要です。`plugins:`の下に列挙するだけで有効化できます。設定が必要なプラグインはオブジェクト形式を使います:

```yaml
plugins:
  - gem: rigor-activerecord
    config:
      schema_file: db/schema.rb
```

### サードパーティプラグインgem

`rigortype`にバンドルされて**いない**プラグインgemは、`rigor`と同じRubyGems/Bundler環境にある必要があります。特に`mise`の`gem:`バックエンド（`mise use gem:rigortype`）では、各`gem:`ツールに独立した`GEM_HOME`が割り当てられるため、`mise use gem:<plugin>`で個別にインストールしたプラグインgemを`rigor`から読み込むことはできません。[ピン留めされたバンドル](../01-installation/#セカンダリ-ピン留めされたバンドル)（`.github/rigor/Gemfile`）を使って`rigortype`とサードパーティプラグインgemをまとめて固定し、`BUNDLE_GEMFILE=.github/rigor/Gemfile bundle exec rigor ...`でRigorを実行してください（プロジェクトが別のRubyで動作している場合は`mise exec ruby@4.0 --`の下で実行します）。

## 利用可能なプラグイン

Rigorは[`plugins/`](https://github.com/rigortype/rigor/blob/master/plugins/README.md)配下にプロダクションプラグインのカタログを同梱しています。リリース間でセットは増えます（現在のリストと各プラグインのオプションはそのディレクトリを参照してください）。現在のファミリーは以下のとおりです:

- **Rails**: `rigor-railties`、`rigor-activerecord`、`rigor-actionpack`、`rigor-rails-routes`、`rigor-rails-i18n`、`rigor-actionmailer`、`rigor-activejob`、`rigor-activestorage`、`rigor-actioncable`。使いたいものを`plugins:`の下に列挙してください — `rigor-rails`は`plugins:`が拒否する未配線の便宜上のメタgemであり、Railsセットをグループとしてまとめて有効化する包括的なエントリーではありません（[ADR-96](../../adr/96-plugin-target-gems/) WD3が1つ提案しています）。
- **Testing**: `rigor-rspec`、`rigor-rspec-rails`、`rigor-minitest`、`rigor-shoulda-matchers`、`rigor-factorybot`。
- **dry-rb**: `rigor-dry-types`、`rigor-dry-schema`、`rigor-dry-struct`、`rigor-dry-validation`、`rigor-dry-monads`。
- **FFI**: `rigor-ffi`およびサブプラグイン（`rigor-ffi-rzmq`、`rigor-rbnacl`、`rigor-sassc`、`rigor-ethon`）。プラグイン作者向けには、`rigor-ffi`はカスタムバインディング定義を認識するための`ffi_binding_recognizer`クラスDSLを`Rigor::Plugin::Base`上に提供します。
- **その他のエコシステム**: `rigor-sinatra`、`rigor-hanami`、`rigor-grape`、`rigor-devise`、`rigor-pundit`、`rigor-alba`、`rigor-active-model-serializers`、`rigor-typelizer`、`rigor-sidekiq`、`rigor-graphql`、`rigor-statesman`、`rigor-sorbet`、`rigor-mangrove`、`rigor-rbs-inline`、`rigor-typescript-utility-types`、`rigor-activesupport-core-ext`、`rigor-ac-library-rb`。

## `plugins/` vs `examples/`

[`plugins/`](https://github.com/rigortype/rigor/blob/master/plugins/README.md)は実際のgemとフレームワーク向けのプロダクションプラグイン（有効化するもの）を保持しています。[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)ツリーは意図的に単純化されたDSL上のチュートリアルプラグインを保持しています。プラグイン作者向けの読み物であり、実際のプロジェクトで有効化するためのものではありません。

## サンドボックス

プラグインはファイル（スキーマダンプ）を読み込んだりネットワークに接続したりしたい場合があります。それらは`plugins_io:`設定キーでゲートされています——ネットワークはデフォルトで`disabled`で、プラグインはリストしたパスのみ読み込めます。[設定](../03-configuration/)を参照してください。プラグインの読み取りが設定されたすべてのパスから外れた場合——読み取りルートが実パスを保持しているのに対してシンボリックリンクのエイリアス経由で指定されたパス（macOSの`/tmp`がその一例です）や、真にツリー外のファイルなど——Rigorはサイレントに失敗するのではなく、プラグイン名、拒否されたパス、および最も近い読み取りルートを名指しする`plugin_trust.read-refused` `:info`診断を表出します。診断の読み取りルートが表記している方法でパスを記述するか、`plugins_io.allowed_paths:`の下にそれを追加してください。

### 隔離戦略

いくつかのプラグインは、ターゲットライブラリを直接呼び出します（たとえば、ActiveSupportの実際のinflectorにクラス名の複数形化を尋ねるなど）。その呼び出しは**隔離戦略（isolation strategy）**のもとで実行され、`plugins_isolation:`設定キーまたは`RIGOR_PLUGIN_ISOLATION`環境変数で設定します:

| 値 | 振る舞い |
| --- | --- |
| `process`（デフォルト） | 呼び出しをフォークされたクラッシュ隔離ワーカーで実行し、ターゲットライブラリのモンキーパッチやあらゆるクラッシュがRigorを汚染しないようにします。`fork`が利用できない環境（Windows / JRuby）では`none`にフォールバックします。 |
| `none` | ライブラリをRigor自身のプロセスに読み込み、直接呼び出します。 |
| `ruby_box` | 実験的な`Ruby::Box`サンドボックス内で実行します。これには`RUBY_BOX=1`起動フラグが必要なので、この戦略を選ぶと`rigor`ランチャーはそのフラグを設定して自身を再実行（re-exec）します。また、[Ruby Bug #22260](https://bugs.ruby-lang.org/issues/22260)を修正したRubyが必要です（Ruby 4.0.xにはバックポートされていません）。ランチャーはまずこの修正の有無をチェックし、修正がない場合は警告を出力して設定済みのストラテジーを代わりに使用します。環境にすでに`RUBY_BOX=1`がある場合も同じチェックが実行されます: 修正がない場合、ランチャーは通知を出力して`RUBY_BOX`なしで自身を再起動するため、実行は完了しますがプラグインは隔離されません。チェック結果はRubyビルドごとに`$XDG_CACHE_HOME/rigor`（または`~/.cache/rigor`）配下にキャッシュされ、期限切れになることはありません。そのため、修正を適用してインプレースでRubyを再ビルドした場合は、`$XDG_CACHE_HOME/rigor/ruby-box-probe`（または`~/.cache/rigor/ruby-box-probe`）を削除してください。タイムアウトしたチェックはキャッシュされないため、毎回の実行で最大10秒のコストがかかります。**環境変数限定** ── 設定ファイルはRubyが起動したずっと後に読み取られるため、`plugins_isolation: ruby_box`は代わりに設定エラーとして報告されます。 |

環境変数は`plugins_isolation:`よりも優先されるため、コミットされたプロジェクトの選択を1回の呼び出しに対してオーバーライドできます。レガシーの`RIGOR_BOX`環境変数は、`RIGOR_PLUGIN_ISOLATION=ruby_box`への後方互換エイリアスです。デフォルト（`process`）はほぼすべての人にとって正しい選択です。この変数は、フォークが利用できない稀なプラットフォームや、より強い封じ込めが欲しい場合のために存在します。
