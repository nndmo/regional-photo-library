# Google Apps Script（GAS）セットアップ手順

このフォルダ（`gas/`）には、Google 共有ドライブ（`10_PhotoLibrary`）および管理台帳スプレッドシート（`01_PhotoLibrary_管理台帳`）から、GitHub Pages 用の `data/photos.json` を自動同期・公開するための GAS 実装一式が含まれています。

---

## ファイル構成

| ファイル | 役割 |
|---|---|
| `appsscript.json` | マニフェスト（Drive API v3 有効化、`drive.readonly` 等の最小権限スコープ定義） |
| `00_Config.gs` | 列定義（A〜X＋システム列Y〜AD）、スクリプトプロパティ読込、Exif→季節判定、監査ログ追記 |
| `01_Lock.gs` | `98_ロック制御`＋`LockService` による二重実行防止と TTL 自動回収 |
| `02_DriveSync.gs` | 共有ドライブ突合、未登録追記（`下書き`＋3桁ID採番）、差し替え版更新、消失検知（`要確認`） |
| `03_PublishGitHub.gs` | バリデーション（ID重複・必須項目・`memo` 完全除外）＆ GitHub Contents API 更新 |
| `04_SetupSheets.gs` | 4シート（台帳・ログ・ロック・マスタ）の初期構築＆入力規則設定 |
| `05_Main.gs` | スプレッドシート独自メニューおよび定時トリガー実行エントリポイント |

---

## 1. スプレッドシートへ GAS を配置する

1. Google スプレッドシート **`01_PhotoLibrary_管理台帳`** を開きます。
2. メニューの **「拡張機能」→「Apps Script」** を開きます。
3. 左メニューの **「プロジェクトの設定」（歯車アイコン）** で **「「appsscript.json」マニフェスト ファイルをエディタで表示する」** をオンにします。
4. `gas/` 配下の以下ファイルを Apps Script エディタへ配置します（または `clasp push` を使用）：
   - `appsscript.json`（既存内容を上書き）
   - `00_Config.gs`
   - `01_Lock.gs`
   - `02_DriveSync.gs`
   - `03_PublishGitHub.gs`
   - `04_SetupSheets.gs`
   - `05_Main.gs`
5. 保存すると、左メニュー「サービス」に **Drive (v3)** が追加されていることを確認します（未追加の場合は「サービス ＋」→ **Google Drive API / v3 / 識別子: Drive** を追加）。

---

## 2. GitHub Fine-grained Personal Access Token の発行

1. GitHub の **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** を開きます。
2. 以下のように**最小権限**で作成します：
   - **Repository access**: `Only select repositories` → `nndmo/regional-photo-library` のみ選択
   - **Repository permissions → Contents**: `Read and write`（その他はすべて `No access`）
3. 生成されたトークン文字列を控えます（この画面を閉じると再表示されません）。

---

## 3. スクリプト プロパティを設定する

Apps Script エディタの **「プロジェクトの設定」→「スクリプト プロパティ」** に以下を登録します。

| プロパティ名 | 設定する値 | 必須 |
|---|---|---|
| `DRIVE_FOLDER_ORIG_ID` | `10_PhotoLibrary/00_オリジナル` のフォルダID（URL の `/folders/` 以降） | 必須 |
| `DRIVE_FOLDER_STD_ID` | `10_PhotoLibrary/01_標準サイズ` のフォルダID | 必須 |
| `DRIVE_FOLDER_HIGH_ID` | `10_PhotoLibrary/02_高解像度版` のフォルダID | 推奨 |
| `GITHUB_OWNER` | `nndmo` | 必須 |
| `GITHUB_REPO` | `regional-photo-library` | 必須 |
| `GITHUB_BRANCH` | `main` | 任意（既定: `main`） |
| `GITHUB_FILE_PATH` | `data/photos.json` | 任意（既定: `data/photos.json`） |
| `GITHUB_TOKEN` | 手順2で発行した Fine-grained PAT | 必須 |
| `LOCK_TTL_MINUTES` | `15` | 任意（既定: `15`） |

> **共有ドライブ上の配信ファイル公開範囲について**：  
> Web ポータルから画像をプレビュー／ダウンロードできるようにするため、`01_標準サイズ` および `02_高解像度版` フォルダの共有設定は **「リンクを知っている全員が閲覧可」** にしてください（`00_オリジナル` は社内限定のまま保持できます）。

---

## 4. 台帳シートの初期構築と初回実行

1. スプレッドシート `01_PhotoLibrary_管理台帳` を再読み込みします。
2. 上部メニューに **「フォトライブラリー管理」** が表示されます。
3. **「管理：台帳シート一式を初期構築」** を実行します（初回のみ Google 権限承認ダイアログが表示されます）。
   - `01_写真台帳`、`02_差し替え・消失ログ`、`98_ロック制御`、`99_マスタ・選択肢` の4シートが自動作成されます。
4. **「管理：スクリプトプロパティ設定確認」** で全項目が「設定済み」になっていることを確認します。
5. **「1. ドライブ同期」** を実行すると、`00_オリジナル` の未登録画像が `下書き` ＋3桁ID（`001`〜）で自動追記されます。
6. タイトル・エリア・利用条件等を入力し、ステータスを `公開` に変更してから **「2. サイトへ公開」** を実行すると、`data/photos.json` が GitHub へコミットされ、数分以内に GitHub Pages（`https://nndmo.github.io/regional-photo-library/`）へ自動反映されます。

---

## 5. 定時自動同期（トリガー）の設定（推奨）

Apps Script 左メニューの **「トリガー」（時計アイコン）→「トリガーを追加」** から以下を設定すると、担当者が手動ボタンを押さなくても定期反映されます。

- **実行する関数**：`scheduledSyncAndPublish`（同期のみ自動化する場合は `scheduledDriveSync`）
- **イベントのソース**：時間主導型
- **時間ベースのトリガーのタイプ**：時間タイマー（例：1時間おき、または1日2回）

> 二重実行防止（`98_ロック制御`）と「変更なし時のコミットスキップ」を実装しているため、定時トリガーと手動実行が重なっても安全です。
