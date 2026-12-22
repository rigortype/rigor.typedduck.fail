---
title: "rigor-actionpack"
description: "rigortype/rigor docs/manual/plugins/rigor-actionpack.mdの翻訳です。"
editUrl: "https://github.com/rigortype/rigor/edit/master/docs/manual/plugins/rigor-actionpack.md"
sourcePath: "docs/manual/plugins/rigor-actionpack.md"
sourceSha: "f6f978a16f9ae4f3d7d96b7586c283a27c915f603d008ddcc6085b2d15f62629"
sourceCommit: "0956dfc9b5afc57c839a1dbdbc6346b4f5fe16ed"
sourceDate: "2026-12-23T01:54:02+09:00"
translationStatus: "translated"
sidebar:
  order: 9050
---

他のRailsプラグインのファクト（fact）を消費することで（ADR-9）、コントローラー側のAction Packコードを4つの領域にわたってチェックします:

- **ルートヘルパー呼び出し** — `redirect_to user_path(@user)`を[`rigor-rails-routes`](../rigor-rails-routes/)の`:helper_table`に対して照合。
- **フィルタチェーン** — `before_action :name`を定義済みのコントローラー／親メソッドに対して照合。
- **レンダーターゲット** — `render :show` / `render partial:`を`view_search_paths`下のテンプレートに対して照合。
- **ストロングパラメータ** — `params.require(:user).permit(:name, …)`のキーを[`rigor-activerecord`](../rigor-activerecord/)の`:model_index`経由でモデルカラムに対して照合。

どちらのアップストリーム依存も`optional`です — プロデューサーを省略するとその領域はno-opに縮退します。`rigortype`にバンドルされているものを有効化します:

```yaml
plugins:
  - rigor-rails-routes   # publishes :helper_table  (optional)
  - rigor-activerecord   # publishes :model_index   (optional)
  - rigor-actionpack
```

## 何をチェックするか

| ルール | 重大度 | 発火するとき |
| --- | --- | --- |
| `plugin.actionpack.helper-call` | info | `*_path` / `*_url`呼び出しがヘルパーテーブルに対して解決された |
| `plugin.actionpack.unknown-helper` | error | ヘルパー名がテーブルにない（「もしかして」付き） |
| `plugin.actionpack.wrong-helper-arity` | error | 位置引数の個数 ≠ 記録されたアリティ（arity） |
| `plugin.actionpack.filter-call` | info | フィルタ参照（`before_action :name`、…）が定義済みメソッドに解決された |
| `plugin.actionpack.unknown-filter-method` | error | フィルタ参照がコントローラーまたは親に定義されていないメソッドを指している（「もしかして」付き） |
| `plugin.actionpack.render-target` | info | 明示的な`render :symbol` / `"string"` / `partial:`がビューテンプレートに解決された |
| `plugin.actionpack.missing-template` | error | 明示的な`render`が`view_search_paths`下に存在しないパスに解決された |
| `plugin.actionpack.permit-call` | info | `params.require(:m).permit(:key, …)`が既知のモデルに解決された |
| `plugin.actionpack.unknown-permit-key` | error | リテラルの`permit(:key)`が実在するカラムの近傍ミス（編集距離 ≤ 2）（「もしかして」付き）;無関係な仮想属性は発火しない |

このプラグインはまた、`ActionController::Base`と`ActionController::API`をインスタンス単位（per-invocation）クラスとしてマークし（[ADR-125](../../../adr/125-per-invocation-classes/)）、コールバックマクロ（`before_action`など）と`helper_method`を非アクションマクロとしてリストします。その結果、`def.ivar-write-mismatch`は別々のアクション間では沈黙を保ちつつ、`initialize`、private/protectedヘルパー、同一アクション内の書き込み、同一ファイル内のコールバック／`helper_method`ターゲット、concern、および`ActionController::Metal`に関わる不一致は引き続き報告します。別ファイル／concernのマクロ、`rescue_from` / `layout`ハンドラ、ラムダコールバック、または他のアクションを呼ぶアクションによってのみ名指されるpublicメソッドは沈黙を保ちます。

フィルタとレンダーの解決はネストしたモジュールによるコントローラー修飾（`Admin::WidgetsController` → `admin/widgets/…`）を尊重し、見えないgem提供の親クラスについては沈黙します。

## 設定

```yaml
plugins:
  - gem: rigor-actionpack
    config:
      controller_search_paths: ["app/controllers"]  # default
      view_search_paths: ["app/views"]               # default
      view_type_checks: false                        # default
```

## 何を型付けするか

コントローラーの内側では、`params`、`request`、`session`、`flash`、`cookies`はそれぞれのAction Packクラスとして型付けされます:

```ruby
request.post?          # bool (also get?, put?, patch?, delete?, xhr?, ssl?, …)
flash.now              # ActionDispatch::Flash::FlashNow
flash.keep             # ActionDispatch::Flash::FlashHash
flash[:notice] = "hi"  # "hi"
```

Rigorはこれらのクラスに対して意図的に**シグネチャを出荷しません**: レシーバーは具体的になり（`rigor coverage --protection`がカウントします）、メソッドサーフェスは寛容なまま保たれるため、`request.headers`や`flash.now[:alert] = x`が誤った`call.undefined-method`エラーを引き起こすことはありません。述語は`bool`（`true | false`）として型付けされるため、条件が定数に畳み込まれることはありません。`request.format`は、`Mime::NullType`が実在するオブジェクトでありながら`nil?`に`true`と答えるため、型なしのままとなります。

## フレームワーク定数の解決

バンドルされたシグネチャは`ActionController`名前空間とよくrescueされるエラー（`ParameterMissing`、`UnpermittedParameters`、`RoutingError`、`BadRequest`、`UnknownFormat`、`InvalidAuthenticityToken`、…）を宣言するため、`rescue ActionController::ParameterMissing => e`は`e`を型付けします。`ActionController::Base`、`ActionController::API`、`ActionController::Parameters`、および`ActionDispatch`リーダーはコントローラーと`params`のサーフェスを寛容に保つため未宣言のままです。

## エフェクト単位としてのERBテンプレート

すべての`app/views/**/*.erb`はRubyにコンパイルされ（バンドルのErubiまたは標準ライブラリ`ERB`を使用;[ADR-90](../../../adr/90-target-library-resolution-from-project-bundle/)）、`view:users/show.html`（ハンドラ除去）をキーとする**エフェクト単位**として解析されます。行番号はテンプレートの行にマップされます（列は常に1）:

```
$ rigor effects
view:users/_card.html: [nondeterministic.time] ≤ [io.db.write] …?
view:users/show.html:  []                       ≤ [io.db.read]  …?
```

- **`self`**はオープンな`ActionView::Base`であるため、ヘルパー（`link_to`、`form_with`、`t`、`ApplicationHelper`、ルートヘルパー）は寛容なままです。
- **`@ivars`**はコントローラーアクション（暗黙的および明示的なrender）から、無条件・単一レコード・非nilの代入（`User.find(id)`、`Model.new` — `find_by`、複数idの`find`、条件付きパス／コールバックではないもの）についてのみシードされます。パーシャルは自身のディレクトリのassignを継承します。
- **`call.*`所見**はテンプレート内ではデフォルトでオフです（`view_type_checks: true`で有効化）;`flow.*`は通常どおり報告されます。

### レンダー箇所から来るlocals

レンダー箇所はすべての綴りにわたってパーシャルのlocalsを束縛します:

```erb
<%= render partial: "card", locals: { user: @user } %>
<%= render "card", user: @user %>          <%# ビューの末尾ハッシュはlocals %>
<%= render partial: "card", collection: @users, as: :row %>
<%= render partial: "card", object: @user %>
```

`collection:`は`row`、`row_counter`、`row_iteration`を束縛します;コントローラーの末尾ハッシュ（`render :show, status: :ok`）はオプションであり何も束縛しません。複数のレンダー箇所はローカル名をユニオンし（一致する型は伝播し、他は`Dynamic`になる）、`<%# locals: (...) %>`がある場合はそちらが勝ちます。パーシャル自身の`defined?(size)` / `local_assigns[:size]` / `local_assigns.key?(:size)`も`size`を束縛します（`app/helpers`で定義された名前はスキップ）。

### コントローラー → テンプレートのエッジ

コントローラーアクションには、レンダリングされたテンプレートおよびネストしたパーシャルのエフェクトが含まれます（`rigor effects explain`が経路を出力します）。アクションが自身で応答する場合（`redirect_to`、`head`、`send_data`、`send_file`）、暗黙のrenderはスキップされます。

パーシャルはレンダリングするテンプレートのフォーマットで解決され、`.js.erb`がない場合はAction Viewの`.js.erb` → `.html.erb`フォールバックを行います（`.js.haml`などの非ERBハンドラやパース不能な`.js.erb`が存在する場合は停止; Haml/Slim/Jbuilder/Builder/Rablは存在検出のためにのみクレームされます）。計算されたターゲット（`render params[:view]`）、欠落パーシャル、または非ERBテンプレートには`template-not-analysed`汚染が残ります;`render json:` / `plain:`はそのままにされます。

### ビューをエフェクト予算に収める

ビューも他のクラスと同様に`effects.envelopes:`ルールを持てますが、エンベロープは**証明**エフェクト（`puts`や`Time.now`など）のみを判定し、`User.find`上の`io.db.read`のようなプラグイン宣言（`≤`）ラベルは決して判定しません。宣言レーンのドリフト（`view:users/show.html ≤+ io.db.read`）を捕捉するには、`.rigor-effects.yml`とともに`rigor effects check`を使ってください。[エフェクトラベル](../../19-effect-labels/#証明-vs-宣言レーン)を参照してください。

## 制限事項

- **コントローラーのレイアウトはエッジで結ばれない**。ビュー内の明示的な`render layout:`はレイアウト単位に到達しますが、コントローラーの暗黙／宣言されたレイアウトはアクションに帰属しません。レイアウト内の`yield`は`String`として型付けされます。
- **未保存のレンダー箇所はエディタで読み取られない**。パーシャルのlocalsはディスク上の保存済みファイルから来ます。
- **`app/views`下のERBのみ**。 `template_globs:`は`view_search_paths:`を参照しません。Haml、Slim、Jbuilderはコンパイルされません。
- **暗黙のselfヘルパーのみ**。明示的なレシーバー（`Rails.application.routes.url_helpers.x_path`）は素通りします。
- **パスベースのコントローラーフィルタ**。 `controller_search_paths`下のすべてのファイルがクラス階層にかかわらずスキャンされます。
- **カバレッジはアップストリームのファクトに従う**。 `rigor-rails-routes`と`rigor-activerecord`がこのプラグインのチェック範囲を広げます。
- **`params[:key]`、`flash[:key]`、`session[:key]`:** `params`およびビルダーメソッド（`permit`、`slice`、`merge`、`except`、`compact_blank`、`deep_dup`、…）は`ActionController::Parameters`として型付けされます。`require` / `expect`は`Dynamic[ActionController::Parameters]`（`.permit`へ連鎖可能）を返し、添字読み取りは`Dynamic[ActionController::Parameters | nil]`を返すため`if params[:q]`を畳み込むことなく`params[:user][:name]`が動作します;下流の非連鎖呼び出し（`params[:q].to_s`）および`dig` / `fetch` / ブロックなし`select`は`Dynamic[top]` / 型なしとして読まれます。`flash[:key]`と`session[:key]`も同じ理由で型なしのままです。

## プラグインの内部

ファクト契約とデモについては[プラグインのREADME](https://github.com/rigortype/rigor/blob/master/plugins/rigor-actionpack/README.md)、[`examples/`](https://github.com/rigortype/rigor/blob/master/examples/README.md)、および[`rigor-plugin-author`](../../08-skills/)スキルを参照してください。
