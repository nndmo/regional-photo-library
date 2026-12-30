/**
 * 地域フォトライブラリー GAS 共通設定・定数
 *
 * 機密情報（GITHUB_TOKEN）および環境固有ID（フォルダID・リポジトリ情報）は
 * コードに直書きせず「プロジェクトの設定 → スクリプト プロパティ」に設定する。
 */

const SHEET_NAMES = Object.freeze({
  LEDGER: '01_写真台帳',
  CHANGE_LOG: '02_差し替え・消失ログ',
  LOCK: '98_ロック制御',
  MASTER: '99_マスタ・選択肢',
});

/**
 * 01_写真台帳 列番号（1-based）
 * A〜X列：仕様定義の24項目
 * Y〜AD列：システム管理用内部列（非表示・シート保護推奨）
 */
const COL = Object.freeze({
  ID: 1,                  // A: 3桁ゼロ埋め固定ID（主キー）
  STATUS: 2,              // B: 公開 / 下書き / 非公開 / 要確認
  TITLE: 3,               // C: 写真タイトル
  GENRE: 4,               // D: ジャンル
  AREA: 5,                // E: エリア
  SPOT: 6,                // F: スポット名・施設名
  EVENT: 7,               // G: イベント名（任意）
  SEASON: 8,              // H: 春 / 夏 / 秋 / 冬 / 通年
  TAGS: 9,                // I: タグ（カンマ区切り）
  ALIASES: 10,            // J: 別名・通称（任意）
  CREDIT: 11,             // K: クレジット表記
  LICENSE_COMMERCIAL: 12, // L: 商用利用（可 / 不可 / 要確認）
  LICENSE_EDIT: 13,       // M: 加工（可 / 不可 / 要確認）
  LICENSE_CREDIT: 14,     // N: クレジット（可 / 不可 / 要確認）
  FEATURED_RANK: 15,      // O: おすすめ順（任意・数値）
  MEMO: 16,               // P: 内部メモ（※サイトには絶対に表示・出力しない）
  DATE: 17,               // Q: 撮影年月（自動反映 YYYY-MM）
  WIDTH: 18,              // R: 幅 px（自動反映）
  HEIGHT: 19,             // S: 高さ px（自動反映）
  ORIENTATION: 20,        // T: landscape / portrait / square（自動反映）
  PRINT_READY: 21,        // U: 印刷可 boolean（自動反映）
  DRIVE_NORMAL_URL: 22,   // V: 01_標準サイズ URL（自動反映）
  DRIVE_HIGH_URL: 23,     // W: 02_高解像度版 URL（自動反映）
  VERSION: 24,            // X: バージョン（v1, v2 ...）

  // システム管理用内部列（Y〜AD）
  SYS_ORIG_FILE_ID: 25,   // Y: 00_オリジナル ファイルID（正本キー）
  SYS_ORIG_FILENAME: 26,  // Z: 00_オリジナル 原本ファイル名（参照用）
  SYS_STD_FILE_ID: 27,    // AA: 01_標準サイズ ファイルID
  SYS_HIGH_FILE_ID: 28,   // AB: 02_高解像度版 ファイルID
  SYS_ORIG_CHECKSUM: 29,  // AC: 00_オリジナル md5Checksum / modifiedTime
  SYS_LAST_SYNCED_AT: 30, // AD: 最終同期日時
});

const TOTAL_LEDGER_COLS = 30;

const ALLOWED_VALUES = Object.freeze({
  STATUS: ['公開', '下書き', '非公開', '要確認'],
  GENRE: ['風景', '祭り・イベント', '食・グルメ', '建築・施設', '人物・暮らし'],
  AREA: ['七尾', '和倉温泉', '能登島', '中能登'],
  SEASON: ['春', '夏', '秋', '冬', '通年'],
  LICENSE: ['可', '不可', '要確認'],
  ORIENTATION: ['landscape', 'portrait', 'square'],
});

const PROP_KEYS = Object.freeze({
  DRIVE_FOLDER_ORIG_ID: 'DRIVE_FOLDER_ORIG_ID',
  DRIVE_FOLDER_STD_ID: 'DRIVE_FOLDER_STD_ID',
  DRIVE_FOLDER_HIGH_ID: 'DRIVE_FOLDER_HIGH_ID',
  GITHUB_OWNER: 'GITHUB_OWNER',
  GITHUB_REPO: 'GITHUB_REPO',
  GITHUB_BRANCH: 'GITHUB_BRANCH',
  GITHUB_FILE_PATH: 'GITHUB_FILE_PATH',
  GITHUB_TOKEN: 'GITHUB_TOKEN',
  LOCK_TTL_MINUTES: 'LOCK_TTL_MINUTES',
});

const AREA_SLUG_MAP = Object.freeze({
  和倉温泉: 'wakura-onsen',
  七尾: 'nanao',
  能登島: 'notojima',
  中能登: 'nakanoto',
});

const SPOT_SLUG_MAP = Object.freeze({
  和倉温泉お祭り会館: 'omatsuri-kaikan',
  和倉温泉湯っ足りパーク: 'yuttari-park',
  能登島大橋: 'notojima-ohashi',
  一本杉通り: 'ipponsugi-dori',
  能登食祭市場: 'noto-shokusai-ichiba',
  大地主神社周辺: 'ohtokonushi-jinja',
  ひょっこり温泉島の湯: 'shimanoyu',
  不動滝: 'fudo-taki',
  能登上布会館: 'noto-jofu-kaikan',
});

/**
 * 文字列を推奨ファイル名用の ASCII slug へ変換する
 */
function toAsciiSlug_(text, dictionary, customMap, fallback) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return fallback;
  if (customMap && customMap[trimmed]) return customMap[trimmed];
  if (dictionary && dictionary[trimmed]) return dictionary[trimmed];

  const ascii = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii || fallback;
}

/**
 * 推奨ファイル名規則 {id}_{area_slug}_{spot_slug}_{std|hi}.{ext} を生成する
 */
function buildDerivativeFilename_(photoId, area, spot, variant, ext, customSlugMap) {
  const areaSlug = toAsciiSlug_(area, AREA_SLUG_MAP, customSlugMap, 'area');
  const spotSlug = toAsciiSlug_(spot, SPOT_SLUG_MAP, customSlugMap, 'spot');
  const cleanExt = String(ext || 'jpg').toLowerCase().replace(/^\./, '') || 'jpg';
  return `${photoId}_${areaSlug}_${spotSlug}_${variant}.${cleanExt}`;
}

/**
 * スクリプトプロパティから設定を取得する
 */
function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    origFolderId: (props.getProperty(PROP_KEYS.DRIVE_FOLDER_ORIG_ID) || '').trim(),
    stdFolderId: (props.getProperty(PROP_KEYS.DRIVE_FOLDER_STD_ID) || '').trim(),
    highFolderId: (props.getProperty(PROP_KEYS.DRIVE_FOLDER_HIGH_ID) || '').trim(),
    githubOwner: (props.getProperty(PROP_KEYS.GITHUB_OWNER) || '').trim(),
    githubRepo: (props.getProperty(PROP_KEYS.GITHUB_REPO) || '').trim(),
    githubBranch: (props.getProperty(PROP_KEYS.GITHUB_BRANCH) || 'main').trim(),
    githubFilePath: (props.getProperty(PROP_KEYS.GITHUB_FILE_PATH) || 'data/photos.json').trim(),
    githubToken: (props.getProperty(PROP_KEYS.GITHUB_TOKEN) || '').trim(),
    lockTtlMinutes: Number(props.getProperty(PROP_KEYS.LOCK_TTL_MINUTES) || 15) || 15,
  };
}

/**
 * 日本時間（Asia/Tokyo）のタイムスタンプ文字列を返す
 */
function formatJstNow_() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', "yyyy-MM-dd'T'HH:mm:ss'+09:00'");
}

/**
 * 表示用の日本語日時文字列を返す
 */
function formatJstReadable_() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
}

/**
 * 撮影年月セル（文字列または Sheets が自動変換した Date 型）を YYYY-MM 文字列へ正規化する
 */
function formatYearMonthCell_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
      return Utilities.formatDate(value, 'Asia/Tokyo', 'yyyy-MM');
    }
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return String(value || '').trim();
}

/**
 * 3桁以上ゼロ埋めIDへ整形する
 */
function formatPhotoId_(num) {
  return String(num).padStart(3, '0');
}

/**
 * バージョン文字列をインクリメントする（例: v1 -> v2）
 */
function incrementVersion_(versionStr) {
  const match = String(versionStr || '').trim().match(/^v(\d+)$/i);
  if (!match) return 'v2';
  return 'v' + (Number(match[1]) + 1);
}

/**
 * 幅・高さから orientation を判定する
 */
function inferOrientation_(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w <= 0 || h <= 0) return 'landscape';
  if (Math.abs(w - h) / Math.max(w, h) < 0.05) return 'square';
  return w > h ? 'landscape' : 'portrait';
}

/**
 * Exif 撮影日時文字列（例: "2025:04:15 14:20:00"）から YYYY-MM と初期季節を算出する
 */
function parseExifDateAndSeason_(exifTimeStr) {
  const str = String(exifTimeStr || '').trim();
  const match = str.match(/^(\d{4})[:\-/](\d{2})/);
  if (!match) {
    return { date: '', season: '通年' };
  }
  const year = match[1];
  const month = Number(match[2]);
  let season = '通年';
  if (month >= 3 && month <= 5) {
    season = '春';
  } else if (month >= 6 && month <= 8) {
    season = '夏';
  } else if (month >= 9 && month <= 11) {
    season = '秋';
  } else if (month === 12 || month === 1 || month === 2) {
    season = '冬';
  }
  return {
    date: `${year}-${String(month).padStart(2, '0')}`,
    season,
  };
}

/**
 * UI が利用可能な場合のみアラート表示し、トリガー実行時は Logger に出力する
 */
function notifyUser_(title, message) {
  Logger.log(`[${title}] ${message}`);
  try {
    const ui = SpreadsheetApp.getUi();
    ui.alert(title, message, ui.ButtonSet.OK);
  } catch (e) {
    // 時間主導トリガー等 UI がないコンテキストでは何もしない
  }
}

/**
 * 02_差し替え・消失ログ シートへ監査ログを追記する
 */
function appendChangeLog_(ss, entry) {
  const sheet = ss.getSheetByName(SHEET_NAMES.CHANGE_LOG);
  if (!sheet) {
    Logger.log('警告: 02_差し替え・消失ログ シートが存在しません: ' + JSON.stringify(entry));
    return;
  }
  sheet.appendRow([
    formatJstReadable_(),
    entry.type || '',
    entry.photoId || '',
    entry.beforeValue || '',
    entry.afterValue || '',
    entry.oldFileId || '',
    entry.newFileId || '',
    entry.folder || '',
    entry.note || '',
    entry.handlingStatus || '未対応',
  ]);
}
