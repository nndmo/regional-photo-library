/**
 * 管理台帳スプレッドシート（01_PhotoLibrary_管理台帳）の4シートを一括初期構築するユーティリティ
 * 既に存在するシートは上書き削除せず、不足シート作成・ヘッダー整備・入力規則設定のみ安全に行う。
 */

function initializeSpreadsheetStructure() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  setupMasterSheet_(ss);
  setupLedgerSheet_(ss);
  setupChangeLogSheet_(ss);
  setupLockSheet_(ss);

  SpreadsheetApp.flush();
  notifyUser_(
    '台帳シート初期構築完了',
    '以下の4シートを整備しました：\n' +
      `・${SHEET_NAMES.LEDGER}（A〜X列＋システム管理列Y〜AD非表示）\n` +
      `・${SHEET_NAMES.CHANGE_LOG}\n` +
      `・${SHEET_NAMES.LOCK}\n` +
      `・${SHEET_NAMES.MASTER}`
  );
}

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function setupMasterSheet_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_NAMES.MASTER);
  if (sheet.getLastRow() > 0) return;

  const headers = ['ステータス', 'ジャンル', 'エリア', '季節', '利用条件'];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e7eff1');

  const maxLen = Math.max(
    ALLOWED_VALUES.STATUS.length,
    ALLOWED_VALUES.GENRE.length,
    ALLOWED_VALUES.AREA.length,
    ALLOWED_VALUES.SEASON.length,
    ALLOWED_VALUES.LICENSE.length
  );

  const rows = [];
  for (let i = 0; i < maxLen; i++) {
    rows.push([
      ALLOWED_VALUES.STATUS[i] || '',
      ALLOWED_VALUES.GENRE[i] || '',
      ALLOWED_VALUES.AREA[i] || '',
      ALLOWED_VALUES.SEASON[i] || '',
      ALLOWED_VALUES.LICENSE[i] || '',
    ]);
  }
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  sheet.setFrozenRows(1);
}

function setupLedgerSheet_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_NAMES.LEDGER);

  const headers = [
    'id',
    'status',
    'title',
    'genre',
    'area',
    'spot',
    'event',
    'season',
    'tags',
    'aliases',
    'credit',
    'license_commercial',
    'license_edit',
    'license_credit',
    'featuredRank',
    'memo（非公開）',
    'date',
    'width',
    'height',
    'orientation',
    'printReady',
    'driveNormalUrl',
    'driveHighUrl',
    'version',
    // Y〜AD: システム管理列
    'sys_orig_file_id',
    'sys_orig_filename',
    'sys_std_file_id',
    'sys_high_file_id',
    'sys_orig_checksum',
    'sys_last_synced_at',
  ];

  if (sheet.getMaxColumns() < TOTAL_LEDGER_COLS) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), TOTAL_LEDGER_COLS - sheet.getMaxColumns());
  }

  // ヘッダー行整備
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]).setFontWeight('bold').setFontColor('#1c1b19');
  sheet.getRange(1, 1, 1, 16).setBackground('#e7eff1');  // 手入力／選択系
  sheet.getRange(1, 16, 1, 1).setBackground('#f8f0df');  // memo（内部専用）
  sheet.getRange(1, 17, 1, 8).setBackground('#efede8');  // 自動反映系
  sheet.getRange(1, 25, 1, 6).setBackground('#dcd9d0');  // システム内部列

  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(3);

  // ID列の先頭ゼロ落ち・撮影年月列の勝手な日付変換を防止（@ テキスト書式）
  const maxRows = Math.max(sheet.getMaxRows(), 500);
  sheet.getRange(2, COL.ID, maxRows - 1, 1).setNumberFormat('@');
  sheet.getRange(2, COL.DATE, maxRows - 1, 1).setNumberFormat('@');

  // プルダウン入力規則
  const master = ss.getSheetByName(SHEET_NAMES.MASTER);
  if (master) {
    const applyRule = (colIdx, masterColLetter) => {
      const rule = SpreadsheetApp.newDataValidation()
        .requireValueInRange(master.getRange(`${masterColLetter}2:${masterColLetter}50`), true)
        .setAllowInvalid(false)
        .build();
      sheet.getRange(2, colIdx, maxRows - 1, 1).setDataValidation(rule);
    };

    applyRule(COL.STATUS, 'A');
    applyRule(COL.GENRE, 'B');
    applyRule(COL.AREA, 'C');
    applyRule(COL.SEASON, 'D');
    applyRule(COL.LICENSE_COMMERCIAL, 'E');
    applyRule(COL.LICENSE_EDIT, 'E');
    applyRule(COL.LICENSE_CREDIT, 'E');
  }

  // システム内部列（Y〜AD）は誤編集防止のため非表示
  sheet.hideColumns(COL.SYS_ORIG_FILE_ID, 6);
}

function setupChangeLogSheet_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_NAMES.CHANGE_LOG);
  if (sheet.getLastRow() > 0) return;

  const headers = [
    '発生日時',
    '種別',
    '写真ID',
    '変更前',
    '変更後',
    '旧ファイルID',
    '新ファイルID',
    '対象フォルダ',
    '備考',
    '対応状況',
  ];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#efede8');
  sheet.setFrozenRows(1);
}

function setupLockSheet_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_NAMES.LOCK);
  if (sheet.getLastRow() > 0) return;

  const rows = [
    ['項目', '値', '説明'],
    ['lock_status', 'IDLE', 'IDLE または RUNNING（システム自動管理）'],
    ['lock_owner', '', '現在の実行者またはトリガー名'],
    ['locked_at', '', 'ロック取得日時'],
    ['lock_token', '', '実行ごとの一意トークン（UUID）'],
    ['ttl_minutes', 15, '異常終了時にロックを自動回収するまでの分数'],
    ['last_result', '', '最終実行結果'],
  ];
  sheet.getRange(1, 1, rows.length, 3).setValues(rows);
  sheet.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#efede8');
  sheet.setColumnWidth(1, 140);
  sheet.setColumnWidth(2, 340);
  sheet.setColumnWidth(3, 360);
}
