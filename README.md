# Pterodactyl-ja

Pterodactyl Panel v2 向けの、日本語ローカライズ拡張です。Panel 本体のファイルは変更せず、公式の Extension SDK を使って画面上の安全な UI ラベルだけを翻訳します。

## 対応バージョン

- Pterodactyl Panel: `v2.0.0`
- `@pterodactyl/sdk`: `2.0.0`（`>=2.0.0 <3.0`）
- Node.js: `>=22.12`

## 翻訳対象

ログインなどの認証画面、アカウント画面、グローバルナビゲーション、ダッシュボード／サーバー一覧、サーバーコンソールとファイルマネージャーの UI ラベルを対象にしています。`layout.auth` と `layout.app` のみを override し、その配下の画面を1つの翻訳レイヤーで処理します。子 view ごとの override を重ねないことで、同じ DOM に対する MutationObserver の多重登録を避けています。ターミナル view 自体は override しません。

翻訳候補は `button`、フォームラベル、ナビゲーション、タブ、アクセシビリティ用の状態表示などに限定し、辞書に完全一致する英語だけを置き換えます。未登録の文言は元の英語のままです。ターミナル出力、コード／エディター、入力値、ユーザー名、サーバー名、ファイル名、ファイルパスは翻訳しません。画面構造に依存する説明文など、一部のテキストは英語のまま残ることがあります。管理画面や他のサーバー機能はまだ対象外です。

`locales/ja.json`、`src/client/source-keys.js` の英語 UI 文言、および `DENIED_CLASSES` のクラス名は、Panel v2.0.0 の実際に描画された DOM・Tailwind クラス名との照合が必要です。ライブ Panel で検証するまでは完全一致や網羅性を保証しません。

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

日本語訳はすべて [`locales/ja.json`](locales/ja.json) に置きます。翻訳を追加する場合は次の手順で行います。

1. `locales/ja.json` に一意で説明的なキーと日本語訳を追加します。
2. [`src/client/source-keys.js`](src/client/source-keys.js) に完全一致する英語 UI 文言とキーの対応を追加します。
3. `npm test`、`npm run typecheck`、`npm run build` を実行します。
4. ターミナル出力、動的な値、入力値、名前、パスに一致するキーは登録しないでください。訳が見つからない文字列は英語のまま表示されます。

## ライブ環境での確認

このプロジェクトの自動テストは辞書・フォールバック・許可／除外ルールを検証します。今回の検証環境では `npm install` が `@pterodactyl/sdk@2.0.0` の取得時に npm registry の 404 で失敗したため、型チェックと Vite build は未検証です。SDK の tarball または Panel チェックアウトの `file:` 依存を利用できる環境で再実行してください。Panel v2.0.0 の実行環境を用意できない場合、認証・ナビゲーション・コンソール・ファイルマネージャーの見た目、実際の view 登録、および翻訳キー／除外クラスの DOM との一致は、導入先で確認してください。
