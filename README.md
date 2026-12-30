# 地域フォトライブラリー（パンフレット制作・提案向け Web ポータル MVP）

制作会社・提案先向けの公式写真素材閲覧・選定・ダウンロードポータルです。  
ビルドツール不要の静的構成（HTML / CSS / Vanilla JS）のため、そのまま GitHub Pages で公開できます。

## 主な特徴

- **検索エンジン非公開前提**：`<meta name="robots" content="noindex,nofollow">` および `robots.txt` を設定済み
- **データフォールバック対応**：本番データ `data/photos.json` を優先読込し、未配置時は自動で `data/photos.sample.json` を表示
- **二重の非公開保護**：`status === "公開"` のみ表示し、内部メモ（`memo`）はビルド時・フロントエンド読込時の双方で完全除外
- **用途特化の検索・絞り込み**：
  - 複数語AND対応のインクリメンタル検索（`title`, `spot`, `event`, `area`, `genre`, `tags`, `aliases`, `id`）
  - 用途チップ（印刷可／横長／縦長／祭り・イベント／通年）
  - ドロップダウン絞り込み（ジャンル・エリア・季節・利用条件）＆並び替え（おすすめ順・撮影日新しい順・ID順）
- **自然なアスペクト比維持**：`landscape` / `portrait` / `square` に応じた自然な比率で一覧表示
- **制作実務向け詳細モーダル**：拡大プレビュー、解像度、クレジットワンクリックコピー、利用条件と注意点、標準(`std`)・高解像度(`hi`)DLリンク＆推奨ファイル名生成（`{id}_{area_slug}_{spot_slug}_{std|hi}.{ext}`）

## ディレクトリ構成

```text
regional-photo-library/
├── index.html                    # メインポータル画面
├── robots.txt                    # クローラー拒否設定
├── .nojekyll                     # GitHub Pages 静的配信設定
├── README.md                     # 本ファイル
├── css/
│   └── styles.css                # ミニマル・レスポンシブスタイル
├── js/
│   └── app.js                    # 検索・絞り込み・モーダル・コピー機能
├── data/
│   └── photos.sample.json        # MVP検証用サンプルデータ（和倉温泉お祭り会館 複数枚含む）
├── assets/
│   └── samples/                  # サンプル用プレビューSVG（001.svg〜012.svg）
├── docs/
│   ├── operations-spec.md        # 運用・同期設計仕様書
│   └── editor-manual.md          # 非エンジニア向けGoogleドキュメント用マニュアル原稿
├── gas/
│   ├── appsscript.json           # GAS マニフェスト（Drive API v3 / 最小権限）
│   ├── 00_Config.gs              # 列定義・共通ユーティリティ
│   ├── 01_Lock.gs                # 98_ロック制御による二重実行防止
│   ├── 02_DriveSync.gs           # 共有ドライブ同期・差し替え・消失検知
│   ├── 03_PublishGitHub.gs       # バリデーション・memo除外・GitHub公開
│   ├── 04_SetupSheets.gs         # 4シート初期構築
│   ├── 05_Main.gs                # カスタムメニュー・トリガー実行口
│   └── SETUP.md                  # GAS セットアップ手順
└── scripts/
    ├── sample-sync-notes.md      # 台帳→photos.json 変換・バリデーション仕様
    └── validate-photos.mjs       # バリデーション＆公開JSON生成スクリプト（Node.js）
```

## ローカル起動方法

`fetch()` で JSON を読み込むため、簡易ローカルサーバー経由で開いてください。

```bash
# Python 3 を使う場合
python -m http.server 8080

# または Node.js (npx) を使う場合
npx serve .
```

ブラウザで `http://localhost:8080` を開くと、`data/photos.sample.json` に自動フォールバックして動作確認できます。

## バリデーション・公開用 JSON 生成テスト

```bash
# サンプルデータのバリデーションチェック
node scripts/validate-photos.mjs data/photos.sample.json

# 公開行のみ抽出＆memo除外した data/photos.json を生成する場合
node scripts/validate-photos.mjs data/photos.sample.json --out data/photos.json
```

## GitHub Pages での公開方法

1. このディレクトリを GitHub リポジトリへ push します。
2. リポジトリの **Settings → Pages** を開き、Source に `Deploy from a branch`、対象ブランチの `/ (root)` を選択して保存します。
3. 発行された URL を制作会社・提案先へ共有します（限定公開運用のため、検索エンジン登録は行わないでください）。
