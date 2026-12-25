# Pterodactyl-ja

Pterodactyl Panel v2 向けの、日本語ローカライズ拡張です。Panel 本体のファイルは変更せず、公式の Extension SDK を使って画面上の安全な UI ラベルだけを翻訳します。

## 対応バージョン

- Pterodactyl Panel: `v2.0.0`
- `@pterodactyl/sdk`: `2.0.0`（`>=2.0.0 <3.0`）
- Node.js: `>=22.12`

## 翻訳対象

ログインなどの認証画面、アカウント画面、グローバルナビゲーション、ダッシュボード／サーバー一覧、サーバーコンソールとファイルマネージャーの UI ラベルを対象にしています。拡張マニフェストで SDK の view を宣言し、`views.override()` から元の view を保持したまま翻訳レイヤーを重ねます。

翻訳候補は `button`、フォームラベル、ナビゲーション、タブ、アクセシビリティ用の状態表示などに限定し、辞書に完全一致する英語だけを置き換えます。未登録の文言は元の英語のままです。ターミナル出力、コード／エディター、入力値、ユーザー名、サーバー名、ファイル名、ファイルパスは翻訳しません。画面構造に依存する説明文など、一部のテキストは英語のまま残ることがあります。管理画面や他のサーバー機能はまだ対象外です。

## ビルドとテスト

SDK 2.0.0 と npm 依存パッケージを取得できる環境で、リポジトリのルートから実行します。

```sh
npm install
npm test
npm run typecheck
npm run build
```

`npm run build` は公式の `@pterodactyl/sdk/vite` プリセットを使用し、Panel が読み込む `dist/client.js` を生成します。Panel v2 の開発チェックアウトでは、`php artisan p:extension:doctor <拡張ディレクトリ>` でマニフェストを検証し、`php artisan p:extension:pack <拡張ディレクトリ>` で `.pteroext` 配布アーカイブを作成できます。実環境への導入と有効化は Panel v2 の拡張管理手順に従ってください。Panel の実行環境がない場合、実画面での動作確認は別途必要です。

## インストールとアップグレード

1. 拡張ディレクトリで `npm install && npm run build` を実行します。
2. Panel v2 のチェックアウトで `php artisan p:extension:doctor <拡張ディレクトリ>` を実行して検証し、`php artisan p:extension:pack <拡張ディレクトリ>` で `.pteroext` アーカイブを作成します。
3. **Admin → Extensions** の Install 画面でアーカイブをアップロードし、有効化するか、CLI で `php artisan p:extension:install <アーカイブのパス> --enable` を実行します。
4. 更新時は同じ拡張 ID の新しいアーカイブを導入して置き換えます。CLI では `php artisan p:extension:install <アーカイブのパス> --replace` を実行してください。すでに有効な拡張は更新後も有効状態を維持します。

このリポジトリは Panel 本体のファイルを変更しません。Panel の `p:upgrade` や Docker イメージ更新では、本体ファイルへのパッチ適用は不要です。更新後は拡張管理で有効状態と互換性を確認してください。

## 翻訳キーの追加

日本語訳はすべて [`locales/ja.json`](locales/ja.json) に置きます。翻訳を追加する場合は次の手順で行います。

1. `locales/ja.json` に一意で説明的なキーと日本語訳を追加します。
2. [`src/client/source-keys.js`](src/client/source-keys.js) に完全一致する英語 UI 文言とキーの対応を追加します。
3. `npm test`、`npm run typecheck`、`npm run build` を実行します。
4. ターミナル出力、動的な値、入力値、名前、パスに一致するキーは登録しないでください。訳が見つからない文字列は英語のまま表示されます。

## ライブ環境での確認

このプロジェクトの自動テストは辞書・フォールバック・許可／除外ルールを検証します。Panel v2.0.0 の実行環境を用意できない場合、認証・ナビゲーション・コンソール・ファイルマネージャーの見た目や実際の view 登録は、導入先で確認してください。
