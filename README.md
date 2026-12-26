# Pterodactyl-ja

[![Pterodactyl Panel v2.0.0](https://img.shields.io/badge/Pterodactyl%20Panel-v2.0.0-0ea5e9?style=flat-square)](https://github.com/pterodactyl/panel/tree/v2.0.0)
[![Latest Release](https://img.shields.io/github/v/release/yuushi-labs/Pterodactyl-ja?style=flat-square)](https://github.com/yuushi-labs/Pterodactyl-ja/releases/latest)
[![Node.js >= 22.12](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?style=flat-square)](package.json)
[![Translation keys](https://img.shields.io/badge/translation%20keys-1%2C779-brightgreen?style=flat-square)](locales/ja.json)

Pterodactyl Panel v2 の管理画面を日本語にする拡張機能（拡張パッケージ）です。Panel 本体のファイルは変更せず、公式の Extension SDK だけで画面のラベルやメッセージを翻訳します。

## 特徴

- **Panel 本体を改造しない** — 公式の拡張パッケージ（`.pteroext`）として動くので、`p:upgrade` や Docker イメージ更新でも消えません。
- **主要画面をひととおり網羅** — ログイン・2要素認証・パスワード再設定のゲスト画面から、ナビゲーション、アカウント設定、サーバー管理（コンソール／ファイル／データベース／スケジュール／ユーザー／バックアップ／ネットワーク／起動設定）、管理者画面（Nodes・Servers・Eggs・Users・Extensions・Settings など）まで。
- **1,779 キーの日本語訳** — Panel v2.0.0 の英語 UI（1,600 文言）に照合して作成しています。
- **安全な範囲だけ翻訳** — ターミナル出力、コード、入力値、サーバー名・ユーザー名・ファイル名・パス、動的に差し込まれる値は翻訳しません。
- **GitHub Releases 連携の自動アップデート** — 管理画面 `/panel/pterodactyl-ja` から最新バージョンを確認し、SHA-256 を検証してからワンクリックで更新。既定は OFF（通知のみ）で、管理者が ON にすると毎日1回自動で更新します。
- **フッターに `Yuushi-Labs 2026` 表記** — Pterodactyl の著作権表示の下に、サーバー時刻に応じて `Yuushi-Labs 2026`（2026年以下）または `Yuushi-Labs 2026-<年>`（2027年以降）を控えめに表示します。

## 対応環境

| 項目 | バージョン |
|---|---|
| Pterodactyl Panel | `v2.0.0`（確認した commit: `21303c33a5202a54a65ca01fdd13bbae56174805`） |
| `@pterodactyl/sdk` | `2.0.0`（`>=2.0.0 <3.0`） |
| PHP | `^8.3`（拡張のプロバイダー・管理 API・自動アップデート用） |
| Node.js（ビルド時のみ） | `>=22.12` |
| 拡張 ID | `pterodactyl-ja` |
| 管理画面パス | `/panel/pterodactyl-ja`（root 管理者のみ） |

## インストール（Release から。いちばん簡単）

1. [Releases](https://github.com/yuushi-labs/Pterodactyl-ja/releases/latest) から **`pterodactyl-ja.pteroext`** をダウンロードします。
2. 次のどちらかでインストールします。
   - **管理画面から**: **Admin → Extensions** で `pterodactyl-ja.pteroext` をアップロードし、有効化します。
   - **CLI から**:

     ```sh
     php artisan p:extension:install pterodactyl-ja.pteroext --enable
     ```

     Docker Compose で動かしている場合は、先頭に `docker compose exec panel` を付けます。

     ```sh
     docker compose exec panel php artisan p:extension:install pterodactyl-ja.pteroext --enable
     ```
3. ブラウザを再読み込みすると日本語で表示されます。

インストールされたか確認するには `php artisan p:extension:list` を実行します。

## 更新・アンインストール

### 管理画面からの自動アップデート（v1.1.0 で追加）

管理画面（root 管理者）のサイドバーに **「日本語化アップデート」**（`/panel/pterodactyl-ja`）が追加されます。

- **既定は OFF（安全側）**: 「今すぐ確認」ボタン、または毎日1回の定期チェックで GitHub Releases の最新バージョンを確認し、新しければ画面と管理画面（概要・Extensions ページのバナー）に通知と **「vX.Y.Z に更新」** ボタンを表示します。
- **自動アップデートを有効にする** Switch を ON にすると、毎日1回の定期チェックで新バージョンを自動取得・検証・上書き更新します（既定: OFF）。
- 画面には現在のバージョン・最新バージョン・最終チェック日時・前回の更新結果・リリースページへのリンクを表示します。

#### 安全要件

- 取得元は `https://api.github.com/repos/yuushi-labs/Pterodactyl-ja/releases/latest` と `https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/...` のみ厳格に許可（https・ポート 443・認証情報なし）。ダウンロードはリダイレクトを自動追従せず、各ホップ（`github.com` の該当アセット URL、GitHub のアセットストレージ `objects.githubusercontent.com` / `release-assets.githubusercontent.com`）を再検証します。
- パッケージ（`pterodactyl-ja-v<ver>.pteroext` または `pterodactyl-ja.pteroext`）と **`SHA256SUMS.txt`** の両方をダウンロードし、**SHA-256 を `hash_equals()` で照合**して完全一致した場合だけ、同梱の `extension.json` の id/version も確認したうえで Panel v2.0.0 の `Pterodactyl\Contracts\Extensions\InstallsExtensions::install($source, enable: true, replace: true)` を呼びます。一致しなければ `install()` は呼びません。
- 下書き・プレリリース・`vX.Y.Z` 形式でないタグは除外し、現在のバージョンより新しい SemVer のときだけ更新します。
- ダウンロードは 30 秒（接続 10 秒）タイムアウト、パッケージ上限 20 MiB、`SHA256SUMS.txt` 上限 64 KiB。一時ファイルは `finally` で削除します。
- 管理 API（`GET /api/admin/extensions/pterodactyl-ja/status`、`POST …/check`、`POST …/update`）は `RequireSessionAuthentication`（API キー不可のセッション認証）＋ `root_admin` 再確認（403）。設定（`auto_update_enabled`）は Panel 標準の `PATCH /api/admin/extensions/pterodactyl-ja/settings` で保存します（`/settings`・`/icon`・`/enable`・`/disable`・`/forms` は Panel 予約パスのため、拡張側のルートでは使いません）。
- 更新実行中は `Cache::lock` で二重実行を防止。スケジュール（`ServiceProvider` の `registerSchedule` で毎日1回）は拡張が有効な間だけ動き、通信エラー等は拡張の失敗として記録せず画面の最終チェック結果に残します。

### 手動で更新する

新しいバージョンの `pterodactyl-ja.pteroext` を、同じ手順で置き換えます。有効状態はそのまま維持されます。

```sh
php artisan p:extension:install pterodactyl-ja.pteroext --replace
```

管理画面からは **Admin → Extensions** で新しい `.pteroext` をインストールすると置き換わります。

### 無効化・アンインストール

```sh
php artisan p:extension:disable pterodactyl-ja   # 一時的に無効化（ファイルと設定は残る）
php artisan p:extension:remove pterodactyl-ja    # 完全に削除（ファイル・公開アセット・設定）
```

管理画面の **Admin → Extensions** からも無効化・削除できます。

## ソースからビルドする

`@pterodactyl/sdk` はまだ npm に公開されていないため、Panel v2.0.0 に同梱の SDK を使います。以下のコマンドはリポジトリのルートで実行してください。

```sh
# 1. Panel v2.0.0 の packages/sdk だけを取得
git clone --depth 1 --filter=blob:none --sparse --branch v2.0.0 https://github.com/pterodactyl/panel.git .panel
git -C .panel sparse-checkout set packages/sdk

# 2. SDK と開発依存をインストール（package.json と lockfile は変更しない）
npm install --no-save --no-package-lock @pterodactyl/sdk@file:./.panel/packages/sdk

# 3. テスト・型チェック・ビルド
npm test
npm run typecheck
npm run build
```

`npm run build` は公式の `@pterodactyl/sdk/vite` プリセットを使い、Panel が読み込む `dist/client.js` と分割チャンクを生成します。

すでに Panel v2.0.0 のチェックアウトがある場合は、`.panel` の代わりにその `packages/sdk` を指定できます（`file:<path-to-panel>/packages/sdk`）。`tsconfig.json` の `preserveSymlinks: true` は SDK の peer dependency を拡張側と共有するための設定なので消さないでください。`react` や `@tanstack/react-query`、`lucide-react` への `paths` エイリアスも追加しないでください。

### `.pteroext` を作る

Panel の実行環境がある場合は、公式コマンドで検証・パッケージ化できます。

```sh
php artisan p:extension:doctor .
php artisan p:extension:pack . --output pterodactyl-ja.pteroext --force
```

- `p:extension:doctor` はマニフェスト・互換性・ビルド結果を検証します。
- `p:extension:pack` は実行に必要なファイルだけをまとめた `.pteroext`（ZIP）を作ります。既定では `*.map` を除外します（同梱する場合は `--sourcemaps`）。
- 出力先に同名ファイルがあると上書きを拒否するので、`--force` を付けます。

PHP の無い環境や CI では、付属の Node.js スクリプトで同じ構成のアーカイブを作れます。

```sh
npm run pack
# release/pterodactyl-ja.pteroext
# release/pterodactyl-ja-v1.1.0.pteroext
```

`scripts/pack-pteroext.mjs` は `p:extension:pack` と同じファイル構成（`extension.json` と `dist/*.js`、`*.map` は除外）の ZIP を生成します。

## Release の自動化

`v*` 形式のタグを push すると [`.github/workflows/release.yml`](.github/workflows/release.yml) が動き、次の処理を自動で行います。

1. Panel v2.0.0（commit `21303c33…`）の `packages/sdk` を取得して依存をインストール
2. `npm test` → `npm run typecheck` → `npm run build`
3. `pterodactyl-ja.pteroext`、バージョン付きの `pterodactyl-ja-vX.Y.Z.pteroext`、`SHA256SUMS.txt` を生成
4. GitHub Release を作成して添付（GitHub Actions の「Release」ワークフローから手動実行も可能）

配布ファイルのチェックサムは次のコマンドで確認できます。

```sh
sha256sum -c SHA256SUMS.txt
```

## 翻訳の範囲と仕組み

### 仕組み

- `layout.app` と `layout.auth` を override し、その配下を1つの `MutationObserver` 翻訳レイヤーで処理します。管理者画面の `layout.admin` は `layout.app` の子レイアウトなので、`layout.app` のレイヤーがそのまま覆います。子 view ごとの override を重ねず、ターミナル view 自体も override しません。
- **ゲスト画面（ログイン・2要素認証チェックポイント・パスワード再設定）**: Panel v2.0.0 の `ExtensionRepository::frontendPayload()` は、サインイン済みのユーザーにだけ拡張の `views` を返します。ゲストのページでも拡張バンドル自体は読み込まれて `setup()` が動きますが、`entry.views` が無いため `views.override()` は何も登録せず、`layout.auth` のレイヤーがマウントされません。そこで、自拡張エントリに `views` が無く、かつ `window.PterodactylUser` も無いとき（＝ゲストのページ）は、ビューの override に頼らず `guest-layer.js` が `document.body` 全体を観測して翻訳します。サインイン後のページは従来どおり `layout.app`／`layout.auth` のレイヤーが担当し、レイヤーがマウントされると `stopGuestTranslation()` でゲスト層を停止します。
- 翻訳は locale 辞書の文言に対する trim 後の完全一致を基本とし、周囲の空白は維持します。表示範囲・ページ番号・バリデーションメッセージ（`resources/lang/en/validation.php` の定型を含む）・ソートや編集／削除などのアクセシブルラベル・件数や名前を含む通知テンプレートは、数字や識別子の値を保つ限定パターンで値を保ったまま翻訳します。混在する子要素内のテキストも個別に判定し、空状態・アラート・トーストのようにテキストを直接含む `div` も翻訳します。ダイアログ／ツールチップ／メニュー／コンボボックスの一覧は、レイアウト有効中に body 直下へ追加されたポータルだけを対象とし、既存の無関係なダイアログは翻訳しません。ページのオーバーレイ層 `#modal-portal` とトースト容器 `[data-sonner-toaster]` はマウント時に取り込みます。`Node` や `Size` のような一般語は、見出し・ラベル・表見出しなどの UI 文脈でのみ翻訳します。未登録の文言は英語のままです。
- 翻訳候補は Panel v2.0.0 の実際の view と英語 locale に照合しています（`src/client/source-keys.js` 1,600 語、`locales/ja.json` 1,779 キー）。自動テスト（69件）は DOM の許可／除外ルール、アップデートの SemVer 比較・SHA-256 検証・ホスト検証、フッター表示（年表記・担当拡張の連携・重複防止）を検証しますが、実際の Panel 上での描画・テーマ差分までは検証しません。

### フッターの `Yuushi-Labs 2026` 表記

全ページ（ログイン済みの `layout.app` とゲスト画面の `layout.auth` の両方）の一番下、Pterodactyl の `© 2015 - <年>` 表記の直下に控えめに表示します。

- サーバー年が `2026` 以下 → `Yuushi-Labs 2026`、`2027` 以降 → `Yuushi-Labs 2026-<サーバー年>`（例: `Yuushi-Labs 2026-2027`）
- サーバー年は同一オリジンへの `HEAD` リクエストの `Date` レスポンスヘッダーから取得し、取得できない場合だけ端末時刻（`new Date().getFullYear()`）を使います。ゲスト画面でも認証不要で動きます。
- 同じフッター連携モジュール（`src/client/footer-brand.js`）を `discord-auth`・`self-serve` にも同梱しており、3拡張が入っていても1つだけが担当します。
  - グローバル担当フラグ: `window.__yuushiLabsFooterOwner`（値は担当拡張の ID。この拡張では `"pterodactyl-ja"`）
  - DOM 重複防止属性: `data-yuushi-labs-footer="1"` と `data-owner="<拡張ID>"`
  - すでに他拡張が担当宣言済みで `[data-yuushi-labs-footer="1"]` が存在すれば何もしません。未担当なら自分が担当を宣言し、挿入直前にも再確認して二重挿入しません。

### 翻訳しないもの（安全除外）

- ターミナル／xterm、CodeMirror／Monaco、コード、編集可能コンテンツ、フォームの値
- 名前付きの起動変数 placeholder、ネイティブ `<option>`
- `font-mono` で表示される識別子（ユーザー名・ID・IP アドレス・FQDN など）
- 表示テキストをそのまま繰り返す `title`／`aria-label` 属性を持つ要素（ノード名・サーバー名・ユーザー名などの識別リンク）
- `<strong>`／`<b>` に埋め込まれた名前などの動的な値（削除確認の対象名やアクティビティの値。Panel の JSX に直接書かれた静的な強調文言のみ辞書で翻訳）
- ユーザー名、サーバー名、ファイル名、ファイルパス、Docker イメージ名や環境変数名などのコード値
- ファイル一覧の行リンクやファイル画面のパス付きリンク（`/server/<id>/files...` の hash にパスを含むもの）、サーバートップへのリンク
- 名前を含むアクションラベル（`Edit …`、`Delete …` など）はアクセシブルラベルとアクションボタンにだけ適用し、通常の本文や見えるテキストには適用しません

### 拡張の範囲外で英語のまま残るもの

Pterodactyl の拡張機能は Panel 本体の PHP を変更できないため、次の英語は画面にそのまま残ります。

- サーバー側だけで完結する PHP の文言: `resources/lang/en/exceptions.php`、`resources/lang/en/command/messages.php`（Artisan コマンド）、`resources/lang/en/pagination.php`、`resources/lang/en/passwords.php`、通知メール（`resources/views/vendor/notifications/email*.blade.php`）やエラーページなど、DOM に英語のまま届くとは限らない、または画面に出ない文言
- アクティビティログの説明文: 画面は Panel の i18next（`activity` 名前空間、`/locales/locale.json` 経由で `resources/lang/en/activity.php` を配信）から描画し、値が `<strong>` に分割されます。プレースホルダーの無い一部のイベント名は辞書と一致して翻訳されますが、値の埋め込まれた説明文（`Created a new user :email` など）は `resources/lang/en/activity.php` 由来のサーバー配信のため英語のまま残ります
- サーバーが返すエラーメッセージのうち、上記の限定パターンに当てはまらない文（例外メッセージや管理者通知の長文など）
- テーマ／拡張機能が独自に描画する文言、および Blade テンプレートが直接出力するテキスト

## トラブルシューティング

### `Archive exists; pass --force to overwrite it.` と出る

`p:extension:pack` の出力先に前回の `.pteroext` が残っています。`--force` を付けるか、`--output` で別名を指定してください。

```sh
php artisan p:extension:pack . --force
```

### 古いパッケージが入ってしまった／バージョンを確認したい

複数の `.pteroext` が残っていると、古い方をアップロードしてしまうことがあります。インストール済みのバージョンは `php artisan p:extension:list` で確認できます。リリースには常に最新を指す `pterodactyl-ja.pteroext` と、バージョン固定の `pterodactyl-ja-vX.Y.Z.pteroext` があります。ビルドのたびに `npm run pack` で `release/` に作り直してください。

### `Extension "pterodactyl-ja" is already installed... Pass --replace to replace it.` と出る

同じ ID の拡張がすでにインストールされています。更新する場合は `--replace` を付けます。

```sh
php artisan p:extension:install pterodactyl-ja.pteroext --replace
```

### ログイン画面だけ英語のまま

v1.0.0 でゲスト画面用の翻訳レイヤーを追加済みです。古いバージョンが入っている場合は更新してください。仕組みは「翻訳の範囲と仕組み」を参照してください。

### 自動アップデートが失敗する・「最新バージョンの確認に失敗しました」と出る

- パネル（web コンテナ）から `api.github.com` と `github.com` / `objects.githubusercontent.com` / `release-assets.githubusercontent.com` への HTTPS 通信（443）ができるか確認してください。
- 自動アップデートは既定 OFF です。有効にするには `/panel/pterodactyl-ja` の「自動アップデートを有効にする」を ON にするか、`Admin → Extensions → Pterodactyl Japanese` の設定で切り替えます。
- スケジューラが動いているか（`php artisan schedule:run` を毎分実行する cron があるか）確認してください。
- 更新に失敗しても、インストール済みのバージョンとファイルは変更されません。画面の「前回の更新」に理由が表示されます。

### `npm install` で `@pterodactyl/sdk` が見つからない（404）

SDK はまだ npm に公開されていません。Panel v2.0.0 の `packages/sdk` を `file:` で指定してインストールします。

```sh
npm install --no-save --no-package-lock @pterodactyl/sdk@file:./.panel/packages/sdk
```

### 翻訳されない文言がある

未登録の文言は英語のまま表示されます。追加方法は下の「翻訳キーの追加」を参照してください。

## 貢献方法

### 翻訳キーの追加

日本語訳はすべて [`locales/ja.json`](locales/ja.json) に置きます。英語 UI のキーは [`src/client/source-keys.js`](src/client/source-keys.js) に置きます。翻訳を追加する場合は次の手順で行います。

1. `locales/ja.json` に一意で説明的なキーと日本語訳を追加します。
2. [`src/client/source-keys.js`](src/client/source-keys.js) に完全一致する英語 UI 文言とキーの対応を追加します。
3. `npm test`、`npm run typecheck`、`npm run build` を実行します。
4. upstream の実際の UI 文言を確認してから登録してください。ターミナル出力、動的な値、入力値、名前、パスに一致するキーは登録しないでください。訳が見つからない文字列は英語のまま表示されます。

## 関連リンク

- [Pterodactyl Panel](https://github.com/pterodactyl/panel) / [v2.0.0](https://github.com/pterodactyl/panel/tree/v2.0.0)
- [Pterodactyl Extension SDK README](https://github.com/pterodactyl/panel/blob/v2.0.0/packages/sdk/README.md)
- [拡張機能のサンプル（pterodactyl/extensions）](https://github.com/pterodactyl/extensions)
- [Pterodactyl-ja の Releases](https://github.com/yuushi-labs/Pterodactyl-ja/releases)
- [Issue・要望](https://github.com/yuushi-labs/Pterodactyl-ja/issues)

---

## ライセンス

[LICENSE](LICENSE) の **カスタム非商用ライセンス（yuushi-labs Non-Commercial License 1.0）** です（MIT ではありません）。英語正文と日本語参考訳を収録しており、相違がある場合は英語正文が優先されます。

- **許可**: 個人・非商用目的での利用・閲覧・複製・学習・改変。著作権表示・作者名 `yuushi-labs`・本ライセンス表示を複製物にも保持し、改変した場合は改変した旨を明示することが条件です。
- **禁止**（著作権者の事前の書面による許可なし）:
  1. 商用利用（販売・収益化・有料サービス／有料ホスティング等への組み込みを含む）
  2. 売買・取引・有償での譲渡／再配布
  3. 自作発言（著作権表示・作者名 `yuushi-labs` の削除／改変、自身が作成したと偽る行為）
- **無保証・免責**: 本ソフトウェアは「現状のまま（AS IS）」提供され、明示・黙示を問わずいかなる保証もありません。
- マニフェスト上の表記: `package.json` の `license` は `SEE LICENSE IN LICENSE`、`composer.json` の `license` は Composer の慣例に従い `proprietary`（カスタムライセンスには SPDX 識別子がないため）。実体は常に `LICENSE` です。
