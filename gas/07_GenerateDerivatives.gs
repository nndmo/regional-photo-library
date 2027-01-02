/**
 * 00_オリジナル から 01_標準サイズ（std）および 02_高解像度版（hi）を自動生成するモジュール
 *
 * 厳守事項：
 * - 00_オリジナル のファイルは読み取り専用扱いとし、リネーム・移動・上書き・削除を一切行わない
 * - 新規作成先は DRIVE_FOLDER_STD_ID（01_標準サイズ）および DRIVE_FOLDER_HIGH_ID（02_高解像度版）のみ
 * - ファイル名規則：{id}_{title}_{std|hi}.{ext}
 *   ・01_標準サイズ（std）：長辺 1800px の軽量 JPEG を自動生成（失敗時は安全にコピーへフォールバック）
 *   ・02_高解像度版（hi）：原本の長辺が 3000px 以上の場合のみ原本をサーバーサイドコピーで生成
 */

const STD_LONG_SIDE_PX = 1800;
const MAX_EXEC_MS_PER_RUN = 240000; // 4分で安全に中断し、残りは再実行で継続

/**
 * ファイル名から拡張子を抽出する（未取得時は jpg）
 */
function extractExtension_(filename, fallback) {
  const match = String(filename || '').match(/\.([a-zA-Z0-9]{2,5})$/);
  if (!match) return fallback || 'jpg';
  const ext = match[1].toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext;
}

/**
 * 00_オリジナル への誤書き込みを防ぐ安全ガード
 */
function assertNotOrigFolder_(targetFolderId, origFolderId) {
  if (!targetFolderId) {
    throw new Error('出力先フォルダIDが未設定です。');
  }
  if (targetFolderId === origFolderId) {
    throw new Error('安全装置作動: 00_オリジナル フォルダへの書き込みは禁止されています。');
  }
}

/**
 * 01_標準サイズ（長辺 1800px 相当の軽量 JPEG）を生成して 01_標準サイズ フォルダへ保存する
 */
function createStandardResizedFile_(origFile, stdFolderId, origFolderId, targetFilename) {
  assertNotOrigFolder_(stdFolderId, origFolderId);

  let resizedBlob = null;
  if (origFile.thumbnailLink) {
    const sizedUrl = origFile.thumbnailLink.replace(/=s\d+$/, `=s${STD_LONG_SIDE_PX}`);
    const token = ScriptApp.getOAuthToken();
    let res = UrlFetchApp.fetch(sizedUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
      res = UrlFetchApp.fetch(sizedUrl, { method: 'get', muteHttpExceptions: true });
    }

    if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
      const blob = res.getBlob();
      if (blob.getBytes().length > 1024) {
        resizedBlob = blob.setName(targetFilename);
      }
    }
  }

  // リサイズ画像を取得できた場合は新規作成（軽量 JPEG）、不可の場合は安全にサーバーサイドコピーへフォールバック
  if (resizedBlob) {
    const contentType = resizedBlob.getContentType() || 'image/jpeg';
    return Drive.Files.create(
      {
        name: targetFilename,
        parents: [stdFolderId],
        mimeType: contentType,
      },
      resizedBlob,
      {
        supportsAllDrives: true,
        fields: 'id, name, webViewLink, imageMediaMetadata(width, height)',
      }
    );
  }

  return Drive.Files.copy(
    {
      name: targetFilename,
      parents: [stdFolderId],
    },
    origFile.id,
    {
      supportsAllDrives: true,
      fields: 'id, name, webViewLink, imageMediaMetadata(width, height)',
    }
  );
}

/**
 * 02_高解像度版（原本コピー）を 02_高解像度版 フォルダへ保存する
 */
function createHighResCopyFile_(origFile, highFolderId, origFolderId, targetFilename) {
  assertNotOrigFolder_(highFolderId, origFolderId);

  return Drive.Files.copy(
    {
      name: targetFilename,
      parents: [highFolderId],
    },
    origFile.id,
    {
      supportsAllDrives: true,
      fields: 'id, name, webViewLink, imageMediaMetadata(width, height)',
    }
  );
}

/**
 * 配信用ファイル（01_標準サイズ / 02_高解像度版）一括自動生成の本体処理（ロック内で実行）
 */
function executeGenerateDerivatives_() {
  const config = getConfig_();
  if (!config.origFolderId || !config.stdFolderId) {
    throw new Error('DRIVE_FOLDER_ORIG_ID および DRIVE_FOLDER_STD_ID をスクリプトプロパティに設定してください。');
  }
  if (config.origFolderId === config.stdFolderId || config.origFolderId === config.highFolderId) {
    throw new Error('00_オリジナル と配信用フォルダに同じフォルダIDは設定できません。');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) {
    throw new Error(`シート「${SHEET_NAMES.LEDGER}」が見つかりません。`);
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { stdCreated: 0, highCreated: 0, skippedLowRes: 0, remaining: 0 };
  }

  // 原本メタデータ（thumbnailLink 含む）を一括取得
  const origFiles = [];
  let pageToken = null;
  do {
    const res = Drive.Files.list({
      q: `'${config.origFolderId}' in parents and trashed = false and mimeType contains 'image/'`,
      fields: 'nextPageToken, files(id, name, mimeType, thumbnailLink, webViewLink, imageMediaMetadata(width, height))',
      pageSize: 200,
      pageToken: pageToken || undefined,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    if (res.files) origFiles.push.apply(origFiles, res.files);
    pageToken = res.nextPageToken || null;
  } while (pageToken);

  const origById = new Map(origFiles.map((f) => [f.id, f]));
  const values = sheet.getRange(2, 1, lastRow - 1, TOTAL_LEDGER_COLS).getValues();

  const stats = {
    stdCreated: 0,
    highCreated: 0,
    skippedLowRes: 0,
    remaining: 0,
  };

  const startedAt = Date.now();
  const nowReadable = formatJstReadable_();
  let modified = false;

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const photoId = String(row[COL.ID - 1] || '').trim();
    const origFileId = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
    if (!photoId || !origFileId) continue;

    const origFile = origById.get(origFileId);
    if (!origFile) continue;

    const hasStd = Boolean(String(row[COL.SYS_STD_FILE_ID - 1] || '').trim() && String(row[COL.DRIVE_NORMAL_URL - 1] || '').trim());
    const hasHigh = Boolean(String(row[COL.SYS_HIGH_FILE_ID - 1] || '').trim() && String(row[COL.DRIVE_HIGH_URL - 1] || '').trim());

    const width = Number(row[COL.WIDTH - 1]) || Number(origFile.imageMediaMetadata && origFile.imageMediaMetadata.width) || 0;
    const height = Number(row[COL.HEIGHT - 1]) || Number(origFile.imageMediaMetadata && origFile.imageMediaMetadata.height) || 0;
    const isHighEligible = Boolean(config.highFolderId) && Math.max(width, height) >= 3000;

    const needStd = !hasStd;
    const needHigh = !hasHigh && isHighEligible;

    if (!needStd && !needHigh) continue;

    if (Date.now() - startedAt > MAX_EXEC_MS_PER_RUN) {
      stats.remaining++;
      continue;
    }

    const titleForName = String(row[COL.TITLE - 1] || '').trim() || String(row[COL.SPOT - 1] || '').trim();
    const origExt = extractExtension_(origFile.name, 'jpg');

    if (needStd) {
      const stdName = buildDerivativeFilename_(photoId, titleForName, 'std', 'jpg');
      const createdStd = createStandardResizedFile_(origFile, config.stdFolderId, config.origFolderId, stdName);
      row[COL.DRIVE_NORMAL_URL - 1] = toDriveFileUrl_(createdStd);
      row[COL.SYS_STD_FILE_ID - 1] = createdStd.id;
      row[COL.SYS_LAST_SYNCED_AT - 1] = nowReadable;
      stats.stdCreated++;
      modified = true;
    }

    if (needHigh) {
      const hiName = buildDerivativeFilename_(photoId, titleForName, 'hi', origExt);
      const createdHigh = createHighResCopyFile_(origFile, config.highFolderId, config.origFolderId, hiName);
      row[COL.DRIVE_HIGH_URL - 1] = toDriveFileUrl_(createdHigh);
      row[COL.SYS_HIGH_FILE_ID - 1] = createdHigh.id;
      row[COL.PRINT_READY - 1] = true;
      row[COL.SYS_LAST_SYNCED_AT - 1] = nowReadable;
      stats.highCreated++;
      modified = true;
    } else if (!hasHigh && config.highFolderId && !isHighEligible) {
      stats.skippedLowRes++;
    }
  }

  if (modified) {
    sheet.getRange(2, COL.ID, values.length, 1).setNumberFormat('@');
    sheet.getRange(2, COL.DATE, values.length, 1).setNumberFormat('@');
    sheet.getRange(2, 1, values.length, TOTAL_LEDGER_COLS).setValues(values);
    SpreadsheetApp.flush();
  }

  return stats;
}

/**
 * 既存の 01_標準サイズ / 02_高解像度版 ファイル名を {id}_{title}_{std|hi}.{ext} へ一括リネームする
 * （00_オリジナル のファイルは安全ガードにより絶対に変更しない）
 */
function executeRenameDerivatives_() {
  const config = getConfig_();
  if (!config.stdFolderId && !config.highFolderId) {
    throw new Error('DRIVE_FOLDER_STD_ID または DRIVE_FOLDER_HIGH_ID をスクリプトプロパティに設定してください。');
  }
  if (
    config.origFolderId &&
    (config.stdFolderId === config.origFolderId || config.highFolderId === config.origFolderId)
  ) {
    throw new Error('安全装置作動: 00_オリジナル と同じフォルダIDでは実行できません。');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) {
    throw new Error(`シート「${SHEET_NAMES.LEDGER}」が見つかりません。`);
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { stdRenamed: 0, highRenamed: 0, unchanged: 0, remaining: 0 };
  }

  const stdFiles = config.stdFolderId ? listImageFilesInFolder_(config.stdFolderId) : [];
  const highFiles = config.highFolderId ? listImageFilesInFolder_(config.highFolderId) : [];
  const stdById = new Map(stdFiles.map((f) => [f.id, f]));
  const highById = new Map(highFiles.map((f) => [f.id, f]));

  const values = sheet.getRange(2, 1, lastRow - 1, TOTAL_LEDGER_COLS).getValues();
  const stats = { stdRenamed: 0, highRenamed: 0, unchanged: 0, remaining: 0 };
  const startedAt = Date.now();

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const photoId = String(row[COL.ID - 1] || '').trim();
    const origFileId = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
    const titleForName = String(row[COL.TITLE - 1] || '').trim() || String(row[COL.SPOT - 1] || '').trim();
    if (!photoId || !titleForName) continue;

    if (Date.now() - startedAt > MAX_EXEC_MS_PER_RUN) {
      stats.remaining++;
      continue;
    }

    const stdFileId = String(row[COL.SYS_STD_FILE_ID - 1] || '').trim();
    if (stdFileId && stdFileId !== origFileId && stdById.has(stdFileId)) {
      const current = stdById.get(stdFileId);
      const ext = extractExtension_(current.name, 'jpg');
      const targetName = buildDerivativeFilename_(photoId, titleForName, 'std', ext);
      if (current.name !== targetName) {
        Drive.Files.update({ name: targetName }, stdFileId, null, { supportsAllDrives: true });
        stats.stdRenamed++;
      } else {
        stats.unchanged++;
      }
    }

    const highFileId = String(row[COL.SYS_HIGH_FILE_ID - 1] || '').trim();
    if (highFileId && highFileId !== origFileId && highById.has(highFileId)) {
      const current = highById.get(highFileId);
      const ext = extractExtension_(current.name, 'jpg');
      const targetName = buildDerivativeFilename_(photoId, titleForName, 'hi', ext);
      if (current.name !== targetName) {
        Drive.Files.update({ name: targetName }, highFileId, null, { supportsAllDrives: true });
        stats.highRenamed++;
      } else {
        stats.unchanged++;
      }
    }
  }

  return stats;
}
