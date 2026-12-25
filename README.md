# Pterodactyl-ja

Pterodactyl Panel v2 向けの、日本語ローカライズ拡張です。Panel 本体のファイルは変更せず、公式の Extension SDK を使って画面上の安全な UI ラベルだけを翻訳します。

## 対応バージョン

- Pterodactyl Panel: `v2.0.0`
- `@pterodactyl/sdk`: `2.0.0`（`>=2.0.0 <3.0`）
- Node.js: `>=22.12`

## 翻訳対象

Pterodactyl Panel `v2.0.0` の英語 UI を upstream の `resources/scripts/**` と `resources/lang/en/**` から確認し、認証画面、ナビゲーション、アカウント設定と API／SSH キー、アクティビティ、サーバー一覧と、コンソール・ファイル・データベース・スケジュール・ユーザー・バックアップ・ネットワーク・起動設定・サーバー設定の画面ラベルを収録しています。参照した Panel tag の commit は `21303c33a5202a54a65ca01fdd13bbae56174805` です。`layout.app` と `layout.auth` のみを override し、その配下を1つの `MutationObserver` 翻訳レイヤーで処理します。子 view ごとの override を重ねず、ターミナル view 自体も override しません。

翻訳は locale 辞書の文言に対する trim 後の完全一致を基本とし、周囲の空白は維持します。表示範囲・ページ番号などは、数字と既知の単位だけに一致する限定パターンで値を保持して翻訳します。混在する子要素内のテキストも個別に判定します。ダイアログ／ツールチップは、レイアウト有効中に body 直下へ追加されたポータルだけを対象とし、既存の無関係なダイアログは翻訳しません。`Node` や `Size` のような一般語は、見出し・ラベル・表見出しなどの UI 文脈でのみ翻訳します。未登録の文言は英語のままです。ターミナル／xterm、CodeMirror／Monaco、コード、編集可能コンテンツ、フォーム値、名前付きの起動変数 placeholder、ネイティブ `<option>`、ユーザー名、サーバー名、ファイル名、ファイルパスは翻訳しません。ファイル一覧の行リンクやファイル画面のパス付きリンク（`/server/<id>/files...` の hash にパスを含むもの）も、ファイル名・ディレクトリ名を保つため除外します。

翻訳候補は Panel v2.0.0 の実際の view と英語 locale に照合しています。自動テストは DOM の許可／除外ルールを検証しますが、実際の Panel 上での描画・テーマ差分までは検証しません。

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
