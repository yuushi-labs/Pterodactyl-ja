# Pterodactyl-ja

Pterodactyl Panel v2 向けの、日本語ローカライズ拡張です。Panel 本体のファイルは変更せず、公式の Extension SDK を使って画面上の安全な UI ラベルだけを翻訳します。

## 対応バージョン

- Pterodactyl Panel: `v2.0.0`
- `@pterodactyl/sdk`: `2.0.0`（`>=2.0.0 <3.0`）
- Node.js: `>=22.12`

## 翻訳対象

Pterodactyl Panel `v2.0.0` の英語 UI を upstream の `resources/scripts/**` と `resources/lang/en/**` から確認し、認証画面、ナビゲーション、アカウント設定と API／SSH キー、アクティビティ、サーバー一覧と、コンソール・ファイル・データベース・スケジュール・ユーザー・バックアップ・ネットワーク・起動設定・サーバー設定、および管理者画面（概要、Nodes、Locations、Servers、Users、Eggs／Egg カタログ、Mounts、Database Hosts、Tags、Themes、Extensions、Settings、Application API、Activity）の画面ラベルを収録しています。参照した Panel tag の commit は `21303c33a5202a54a65ca01fdd13bbae56174805` です。

`layout.app` と `layout.auth` を override し、その配下を1つの `MutationObserver` 翻訳レイヤーで処理します。管理者画面の `layout.admin` は `layout.app` の子レイアウトなので、`layout.app` のレイヤーがそのまま覆います。子 view ごとの override を重ねず、ターミナル view 自体も override しません。

### ログイン画面が翻訳されなかった原因と対応

Panel `v2.0.0` の `ExtensionRepository::frontendPayload()` は、サインイン済みのユーザーにだけ拡張の `views`（`ui.views`）を返します。ゲストのページでも拡張バンドル自体は読み込まれて `setup()` が動きますが、`entry.views` が無いため `views.override()` は何も登録せず、`layout.auth` のレイヤーがマウントされません。これがログイン画面（および2要素認証チェックポイント、パスワード再設定）が翻訳されなかった根本原因です。

そこで、ブートストラップの拡張エントリに `views` が無く、かつ `window.PterodactylUser` も無いとき（＝ゲストのページ）は、ビューの override に頼らず `guest-layer.js` が `document.body` 全体を観測して翻訳します。サインイン後のページは従来どおり `layout.app`／`layout.auth` のレイヤーが担当します。

### 翻訳の仕組みと安全除外

翻訳は locale 辞書の文言に対する trim 後の完全一致を基本とし、周囲の空白は維持します。表示範囲・ページ番号・バリデーションメッセージ（`resources/lang/en/validation.php` の定型を含む）・ソートや編集／削除などのアクセシブルラベル・件数や名前を含む通知テンプレートは、数字や識別子の値を保持する限定パターンで値を保ったまま翻訳します。混在する子要素内のテキストも個別に判定し、空状態・アラート・トーストのようにテキストを直接含む `div` も翻訳します。ダイアログ／ツールチップ／メニュー／コンボボックスの一覧は、レイアウト有効中に body 直下へ追加されたポータルだけを対象とし、既存の無関係なダイアログは翻訳しません。ページのオーバーレイ層 `#modal-portal` とトースト容器 `[data-sonner-toaster]` はマウント時に取り込みます。`Node` や `Size` のような一般語は、見出し・ラベル・表見出しなどの UI 文脈でのみ翻訳します。未登録の文言は英語のままです。

次の値は翻訳しません: ターミナル／xterm、CodeMirror／Monaco、コード、編集可能コンテンツ、フォームの値、名前付きの起動変数 placeholder、ネイティブ `<option>`、`font-mono` で表示される識別子（ユーザー名・ID・IP アドレス・FQDN など）、表示テキストをそのまま繰り返す `title`／`aria-label` 属性を持つ要素（ノード名・サーバー名・ユーザー名などの識別リンク）、`<strong>`／`<b>` に埋め込まれた名前などの動的な値（削除確認の対象名やアクティビティの値。Panel の JSX に直接書かれた静的な強調文言のみ辞書で翻訳）、ユーザー名、サーバー名、ファイル名、ファイルパス、Docker イメージ名や環境変数名などのコード値。ファイル一覧の行リンクやファイル画面のパス付きリンク（`/server/<id>/files...` の hash にパスを含むもの）とサーバートップへのリンクも、ファイル名・ディレクトリ名・サーバー名を保つため除外します。名前を含むアクションラベル（`Edit …`、`Delete …` など）はアクセシブルラベルとアクションボタンにだけ適用し、通常の本文や見えるテキストには適用しません。

ゲスト層は `guest-detect.js` がブートストラップの自拡張エントリに空でない `views` を確認できるまで動作し、レイアウト層（`layout.app`／`layout.auth`）がマウントされると `stopGuestTranslation()` で停止します。

翻訳候補は Panel v2.0.0 の実際の view と英語 locale に照合しています（`src/client/source-keys.js` 1600 語、`locales/ja.json` 1779 キー）。自動テストは DOM の許可／除外ルールを検証しますが、実際の Panel 上での描画・テーマ差分までは検証しません。

### 拡張機能の範囲外で残るもの

Pterodactyl の拡張機能は Panel 本体の PHP を変更できないため、次の英語は画面にそのまま残ります。

- サーバー側だけで完結する PHP の文言: `resources/lang/en/exceptions.php`、`resources/lang/en/command/messages.php`（Artisan コマンド）、`resources/lang/en/pagination.php`、`resources/lang/en/passwords.php`、通知メール（`resources/views/vendor/notifications/email*.blade.php`）やエラーページなど、DOM に英語のまま届くとは限らない、または画面に出ない文言。
- アクティビティログの説明文: 画面は Panel の i18next（`activity` 名前空間、`/locales/locale.json` 経由で `resources/lang/en/activity.php` を配信）から描画し、値が `<strong>` に分割されます。プレースホルダーの無い一部のイベント名は辞書と一致して翻訳されますが、値の埋め込まれた説明文（`Created a new user :email` など）は `resources/lang/en/activity.php` 由来のサーバー配信のため英語のまま残ります。
- サーバーが返すエラーメッセージのうち、上記の限定パターンに当てはまらない文（例外メッセージや管理者通知の長文など）。
- テーマ／拡張機能が独自に描画する文言、および Blade テンプレートが直接出力するテキスト。

## ビルドとテスト

SDK 2.0.0 と npm 依存パッケージを取得できる環境で、リポジトリのルートから実行します。SDK が npm レジストリで利用可能な場合は `package.json` の固定バージョンを使います。Panel v2.0.0 の SDK は現状 npm から取得できない場合があるため、その場合は次のいずれかで SDK を用意してから install/build してください。

```sh
# レジストリ公開後、または SDK の配布 tarball を使う場合
npm install --save-dev @pterodactyl/sdk@2.0.0
# tarball を取得している場合は、上記の代わりにそのパスを指定
npm install --save-dev ./pterodactyl-sdk-2.0.0.tgz

# Panel v2.0.0 のチェックアウトから SDK を参照する場合
npm install --save-dev @pterodactyl/sdk@file:<path-to-panel>/packages/sdk
```

Panel チェックアウトの SDK を `file:` 依存にする際は、`tsconfig.json` の `preserveSymlinks: true` を維持してください。SDK の peer dependency を Panel 側と拡張側で別解決しないための設定です。`react`、`@tanstack/react-query`、`lucide-react` に `paths` alias を追加しないでください。レジストリまたは tarball から SDK を導入する場合、この `file:` 用の symlink 設定は不要ですが、リポジトリの設定にはそのまま含めています。

```sh
npm install
npm test
npm run typecheck
npm run build
```

`npm run build` は公式の `@pterodactyl/sdk/vite` プリセットを使用し、Panel が読み込む `dist/client.js` を生成します。Panel v2 の開発チェックアウトでは、`php artisan p:extension:doctor <拡張ディレクトリ>` でマニフェストを検証し、`php artisan p:extension:pack <拡張ディレクトリ>` で `.pteroext` 配布アーカイブを作成できます。実環境への導入と有効化は Panel v2 の拡張管理手順に従ってください。Panel の実行環境がない場合、実画面での動作確認は別途必要です。

## インストールとアップグレード

1. 上記いずれかの方法で SDK を用意し、拡張ディレクトリで `npm install && npm run build` を実行します。
2. Panel v2 のチェックアウトで `php artisan p:extension:doctor <拡張ディレクトリ>` を実行して検証し、`php artisan p:extension:pack <拡張ディレクトリ>` で `.pteroext` アーカイブを作成します。
3. **Admin → Extensions** の Install 画面でアーカイブをアップロードし、有効化するか、CLI で `php artisan p:extension:install <アーカイブのパス> --enable` を実行します。
4. 更新時は同じ拡張 ID の新しいアーカイブを導入して置き換えます。CLI では `php artisan p:extension:install <アーカイブのパス> --replace` を実行してください。すでに有効な拡張は更新後も有効状態を維持します。

このリポジトリは Panel 本体のファイルを変更しません。Panel の `p:upgrade` や Docker イメージ更新では、本体ファイルへのパッチ適用は不要です。更新後は拡張管理で有効状態と互換性を確認してください。

## 翻訳キーの追加

日本語訳はすべて [`locales/ja.json`](locales/ja.json) に置きます。英語 UI のキーは [`src/client/source-keys.js`](src/client/source-keys.js) に置きます。翻訳を追加する場合は次の手順で行います。

1. `locales/ja.json` に一意で説明的なキーと日本語訳を追加します。
2. [`src/client/source-keys.js`](src/client/source-keys.js) に完全一致する英語 UI 文言とキーの対応を追加します。
3. `npm test`、`npm run typecheck`、`npm run build` を実行します。
4. upstream の実際の UI 文言を確認してから登録してください。ターミナル出力、動的な値、入力値、名前、パスに一致するキーは登録しないでください。訳が見つからない文字列は英語のまま表示されます。

## ライブ環境での確認

このプロジェクトの自動テストは辞書・フォールバック・属性・動的パターン・許可／除外ルールを検証します。`@pterodactyl/sdk@2.0.0` が npm registry から取得できない場合は、Panel v2.0.0 のチェックアウトに含まれる SDK を `file:` 依存として使用してください。ビルドチェックだけなら `npm install --no-save --package-lock=false @pterodactyl/sdk@file:<path-to-panel>/packages/sdk` でローカル SDK を使えます。実際の画面・テーマ・拡張の有効化確認は、導入先の Panel で行ってください。
