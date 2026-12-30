# 台帳 → `data/photos.json` 変換・バリデーション仕様（GAS / Node.js 共通）

`01_PhotoLibrary_管理台帳` の `01_写真台帳` シートから、GitHub Pages で配信する `data/photos.json` を生成する際の変換ルールとバリデーション仕様です。

ローカルでの検証やビルドテスト用に、同仕様を実装した実行可能スクリプト [validate-photos.mjs](./validate-photos.mjs) を同梱しています。

---

## 1. 変換フロー概要

```text
[01_写真台帳 (A〜X列)]
   │
   ├─ 1. 98_ロック制御 チェック・取得
   ├─ 2. 全行読み込み（全行対象で ID 形式・ID 重複チェック）
   ├─ 3. status === "公開" の行のみ抽出
   ├─ 4. 各行の必須項目・許可値・URL・数値バリデーション
   ├─ 5. 型変換・正規化（tags配列化、printReady再計算、memo完全除外）
   ├─ 6. 出力JSONの最終サニタイズ検証（memoキー混入ゼロ保証）
   └─ 7. data/photos.json へ出力（GitHub API / Actions 経由でコミット＆デプロイ）
```

> **重要**：バリデーションで 1 件でも致命的エラー（Fatal）が出た場合は、**`data/photos.json` を上書きせず公開処理を中断**し、管理者へエラー行番号とIDを通知します。

---

## 2. バリデーションルール一覧

### 2.1 全行対象（非公開行も含めて検査）
| チェック項目 | ルール | 違反時の扱い |
|---|---|---|
| ID 形式 | 3桁以上のゼロ埋め半角数字（`/^\d{3,}$/`） | **エラー（処理中断）** |
| ID 重複 | 台帳全体（`下書き` / `非公開` / `要確認` 含む）で重複がないこと | **エラー（処理中断）** |
| ステータス値 | `公開` / `下書き` / `非公開` / `要確認` のいずれか | **エラー（処理中断）** |

### 2.2 公開行（`status === "公開"`）対象
| チェック項目 | ルール | 違反時の扱い |
|---|---|---|
| 必須項目 | `id`, `title`, `genre`, `area`, `spot`, `season`, `credit`, `license_commercial`, `license_edit`, `license_credit`, `driveNormalUrl` が空でないこと | **エラー（処理中断）** |
| 季節の許可値 | `春` / `夏` / `秋` / `冬` / `通年` | **エラー（処理中断）** |
| 利用条件の許可値 | `license_commercial`, `license_edit`, `license_credit` がそれぞれ `可` / `不可` / `要確認` | **エラー（処理中断）** |
| URL 妥当性 | `driveNormalUrl`（および設定時の `driveHighUrl`）が `https://` または `./` で始まること | **エラー（処理中断）** |
| 解像度チェック | `width`, `height` が正の整数であること | **警告**（0 の場合は `printReady: false` 扱い） |
| 向き整合 | `orientation` が `landscape` / `portrait` / `square`。空欄時は `width` / `height` から自動算出 | 自動補正＋警告 |
| `printReady` 整合 | `Math.max(width, height) >= 3000 && Boolean(driveHighUrl)` で再計算 | 自動再計算（台帳と差異があれば警告） |
| `featuredRank` | 空欄または正の数値（整数） | 不正文字列はエラー |
| `version` | 空欄時は `v1` を補完（形式例：`/^v\d+$/`） | 形式外は警告 |
| `memo` 除外確認 | 出力オブジェクトに `memo` キーが存在しないこと | **エラー（絶対に出力しない）** |

---

## 3. GAS 実装ひな形（公開JSON生成部分の骨格）

```javascript
/**
 * 01_写真台帳 から公開用 photos.json オブジェクトを構築する（GAS ひな形）
 * ※実行前に 98_ロック制御 の取得・finally での解放を必ず行うこと
 */
function buildPublicPhotosPayload() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('01_写真台帳');
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) throw new Error('台帳にデータ行がありません');

  const seenIds = new Set();
  const errors = [];
  const publicPhotos = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 1;
    const id = String(r[0] || '').trim();
    const status = String(r[1] || '').trim();

    if (!id && !status) continue; // 完全空行はスキップ

    if (!/^\d{3,}$/.test(id)) {
      errors.push(`行${rowNum}: ID形式不正 ("${id}")`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`行${rowNum}: ID重複 ("${id}")`);
      continue;
    }
    seenIds.add(id);

    if (status !== '公開') continue;

    const title = String(r[2] || '').trim();
    const genre = String(r[3] || '').trim();
    const area = String(r[4] || '').trim();
    const spot = String(r[5] || '').trim();
    const event = String(r[6] || '').trim();
    const season = String(r[7] || '').trim();
    const tags = String(r[8] || '').split(/[,、]/).map(s => s.trim()).filter(Boolean);
    const aliases = String(r[9] || '').trim();
    const credit = String(r[10] || '').trim();
    const license_commercial = String(r[11] || '').trim();
    const license_edit = String(r[12] || '').trim();
    const license_credit = String(r[13] || '').trim();
    const featuredRankRaw = r[14];
    // r[15] は memo（内部メモ）のため絶対に読み込まない・出力しない
    const date = String(r[16] || '').trim();
    const width = Number(r[17]) || 0;
    const height = Number(r[18]) || 0;
    const orientation = String(r[19] || '').trim() || inferOrientation_(width, height);
    const driveNormalUrl = String(r[21] || '').trim();
    const driveHighUrl = String(r[22] || '').trim();
    const version = String(r[23] || 'v1').trim() || 'v1';

    const required = { title, genre, area, spot, season, credit, license_commercial, license_edit, license_credit, driveNormalUrl };
    Object.entries(required).forEach(([k, v]) => {
      if (!v) errors.push(`行${rowNum} (ID:${id}): 必須項目 ${k} が未入力`);
    });

    const printReady = Math.max(width, height) >= 3000 && Boolean(driveHighUrl);
    const featuredRank = featuredRankRaw === '' || featuredRankRaw === null ? null : Number(featuredRankRaw);

    publicPhotos.push({
      id,
      status: '公開',
      title,
      genre,
      area,
      spot,
      event,
      season,
      tags,
      aliases,
      credit,
      license_commercial,
      license_edit,
      license_credit,
      featuredRank: Number.isFinite(featuredRank) ? featuredRank : null,
      date,
      width,
      height,
      orientation,
      printReady,
      driveNormalUrl,
      driveHighUrl,
      version,
    });
  }

  if (errors.length > 0) {
    throw new Error('バリデーションエラー:\n' + errors.join('\n'));
  }

  return {
    generatedAt: Utilities.formatDate(new Date(), 'Asia/Tokyo', "yyyy-MM-dd'T'HH:mm:ss'+09:00'"),
    source: '01_PhotoLibrary_管理台帳',
    photos: publicPhotos,
  };
}

function inferOrientation_(w, h) {
  if (!w || !h) return 'landscape';
  if (Math.abs(w - h) / Math.max(w, h) < 0.05) return 'square';
  return w > h ? 'landscape' : 'portrait';
}
```

---

## 4. ローカル検証スクリプトの使い方（Node.js）

```bash
# サンプルデータのバリデーションのみ実行
node scripts/validate-photos.mjs data/photos.sample.json

# 検証＋公開用クリーンJSON（memo除外・公開行のみ）を出力
node scripts/validate-photos.mjs data/photos.sample.json --out data/photos.json
```
