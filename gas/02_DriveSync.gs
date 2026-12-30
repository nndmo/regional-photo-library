/**
 * Google 共有ドライブ（10_PhotoLibrary）と 01_写真台帳 の同期モジュール
 *
 * 運用ルール厳守：
 * 1. 00_オリジナル のファイルはリネーム・移動・削除を一切行わない（OAuth スコープも readonly）
 * 2. Drive のファイルID（sys_orig_file_id）を正本とし、未登録分のみ「下書き」＋3桁ID採番で追記
 * 3. 差し替え時は id を維持し、version を更新して 02_差し替え・消失ログ へ記録
 * 4. 消失時は台帳行を自動削除せず、status を「要確認」へ倒して 02_差し替え・消失ログ へ記録
 */

/**
 * 指定フォルダ直下の画像ファイル一覧を Drive API v3（共有ドライブ対応）で取得する
 * @param {string} folderId
 * @return {Array<Object>}
 */
function listImageFilesInFolder_(folderId) {
  if (!folderId) return [];

  const files = [];
  let pageToken = null;
  const query = `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`;

  do {
    const response = Drive.Files.list({
      q: query,
      fields:
        'nextPageToken, files(id, name, mimeType, md5Checksum, modifiedTime, webViewLink, imageMediaMetadata(width, height, time))',
      pageSize: 200,
      pageToken: pageToken || undefined,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      orderBy: 'createdTime asc',
    });

    if (response.files && response.files.length > 0) {
      files.push.apply(files, response.files);
    }
    pageToken = response.nextPageToken || null;
  } while (pageToken);

  return files;
}

/**
 * ファイル名から拡張子および末尾の _std / _hi サフィックスを除いた stem を返す
 */
function extractFileStem_(filename) {
  const noExt = String(filename || '').replace(/\.[^.]+$/, '');
  return noExt.replace(/(_std|_hi)$/i, '').toLowerCase();
}

/**
 * 派生フォルダ（01_標準サイズ / 02_高解像度版）用の高速検索インデックスを構築する
 */
function buildDerivativeIndex_(files) {
  const byId = new Map();
  const byPhotoIdPrefix = new Map();
  const byStem = new Map();

  for (const file of files) {
    byId.set(file.id, file);

    // 命名規則 {id}_... （例: 001_wakura-onsen_omatsuri-kaikan_std.jpg）で照合
    const prefixMatch = String(file.name || '').match(/^(\d{3,})_/);
    if (prefixMatch && !byPhotoIdPrefix.has(prefixMatch[1])) {
      byPhotoIdPrefix.set(prefixMatch[1], file);
    }

    // 原本ファイル名と同一 stem（例: IMG_1234.jpg / IMG_1234_std.jpg）で照合
    const stem = extractFileStem_(file.name);
    if (stem && !byStem.has(stem)) {
      byStem.set(stem, file);
    }
  }

  return { byId, byPhotoIdPrefix, byStem };
}

/**
 * 写真レコードに対応する標準サイズ／高解像度版ファイルを探索する
 * 優先順位：1) 登録済みファイルID -> 2) {id}_ プレフィックス -> 3) 原本ファイル名 stem 一致
 */
function matchDerivativeFile_(index, existingFileId, photoId, origFilename) {
  if (existingFileId && index.byId.has(existingFileId)) {
    return index.byId.get(existingFileId);
  }
  if (photoId && index.byPhotoIdPrefix.has(photoId)) {
    return index.byPhotoIdPrefix.get(photoId);
  }
  const origStem = extractFileStem_(origFilename);
  if (origStem && index.byStem.has(origStem)) {
    return index.byStem.get(origStem);
  }
  return null;
}

/**
 * ファイルの共有閲覧URLを生成する
 */
function toDriveFileUrl_(file) {
  if (!file || !file.id) return '';
  return file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`;
}

/**
 * ファイル名から日付（YYYYMMDD / YYYY-MM-DD / YYYY_MM_DD）を抽出して YYYY-MM を返す
 */
function parseDateFromFilename_(filename) {
  const str = String(filename || '');
  const match = str.match(/(?:^|[^0-9])(19\d{2}|20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (!match) return '';
  return `${match[1]}-${match[2]}`;
}

/**
 * 符号付きバイト配列（GAS Blob/HTTP 応答）から ASCII 文字列を切り出す
 */
function readAsciiFromBytes_(bytes, start, length) {
  let out = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) {
    const code = bytes[i] & 0xff;
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function readUint16_(bytes, offset, littleEndian) {
  const b0 = bytes[offset] & 0xff;
  const b1 = bytes[offset + 1] & 0xff;
  return littleEndian ? b0 | (b1 << 8) : (b0 << 8) | b1;
}

function readUint32_(bytes, offset, littleEndian) {
  const b0 = bytes[offset] & 0xff;
  const b1 = bytes[offset + 1] & 0xff;
  const b2 = bytes[offset + 2] & 0xff;
  const b3 = bytes[offset + 3] & 0xff;
  return littleEndian
    ? (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0
    : ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

/**
 * JPEG 先頭バイト列から EXIF（DateTimeOriginal 等）または XMP（Lightroom/Photoshop 日時）を直接解析する
 * @param {Array<number>} bytes
 * @return {string} Exif/XMP 日時文字列（見つからない場合は空文字）
 */
function extractDateFromJpegHeaderBytes_(bytes) {
  if (!bytes || bytes.length < 16) return '';

  // 1. EXIF APP1 バイナリ解析（"Exif\0\0" を探索）
  for (let i = 0; i < bytes.length - 16; i++) {
    if (
      (bytes[i] & 0xff) === 0x45 && // E
      (bytes[i + 1] & 0xff) === 0x78 && // x
      (bytes[i + 2] & 0xff) === 0x69 && // i
      (bytes[i + 3] & 0xff) === 0x66 && // f
      (bytes[i + 4] & 0xff) === 0x00 &&
      (bytes[i + 5] & 0xff) === 0x00
    ) {
      const tiffStart = i + 6;
      const byteOrder = readAsciiFromBytes_(bytes, tiffStart, 2);
      if (byteOrder !== 'II' && byteOrder !== 'MM') continue;
      const le = byteOrder === 'II';
      const ifd0Offset = readUint32_(bytes, tiffStart + 4, le);
      const ifd0Pos = tiffStart + ifd0Offset;
      if (ifd0Pos + 2 > bytes.length) continue;

      let exifIfdOffset = 0;
      let fallbackDateTime = '';

      const readIfdDate = (ifdPos, targetTags) => {
        if (ifdPos + 2 > bytes.length) return {};
        const count = readUint16_(bytes, ifdPos, le);
        const found = {};
        for (let e = 0; e < count; e++) {
          const entryPos = ifdPos + 2 + e * 12;
          if (entryPos + 12 > bytes.length) break;
          const tag = readUint16_(bytes, entryPos, le);
          const valCount = readUint32_(bytes, entryPos + 4, le);
          const valOrOffset = readUint32_(bytes, entryPos + 8, le);

          if (tag === 0x8769) {
            found.exifIfdOffset = valOrOffset;
          } else if (targetTags.indexOf(tag) !== -1 && valCount >= 7) {
            const strPos = tiffStart + valOrOffset;
            if (strPos + 7 <= bytes.length) {
              const s = readAsciiFromBytes_(bytes, strPos, Math.min(valCount, 32));
              if (/^\d{4}[:\-/]\d{2}/.test(s)) {
                found[tag] = s;
              }
            }
          }
        }
        return found;
      };

      const ifd0Res = readIfdDate(ifd0Pos, [0x0132]);
      if (ifd0Res.exifIfdOffset) exifIfdOffset = ifd0Res.exifIfdOffset;
      if (ifd0Res[0x0132]) fallbackDateTime = ifd0Res[0x0132];

      if (exifIfdOffset > 0) {
        const exifRes = readIfdDate(tiffStart + exifIfdOffset, [0x9003, 0x9004]);
        if (exifRes[0x9003]) return exifRes[0x9003]; // DateTimeOriginal
        if (exifRes[0x9004]) return exifRes[0x9004]; // DateTimeDigitized
      }
      if (fallbackDateTime) return fallbackDateTime;
    }
  }

  // 2. XMP XML ブロック解析（Lightroom / Photoshop の DateTimeOriginal / DateCreated / CreateDate）
  let textChunk = '';
  const limit = Math.min(bytes.length, 65536);
  for (let i = 0; i < limit; i++) {
    const c = bytes[i] & 0xff;
    textChunk += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
  }

  const xmpPatterns = [
    /exif:DateTimeOriginal[="\s>]+(\d{4}[:\-]\d{2}[:\-]\d{2})/i,
    /photoshop:DateCreated[="\s>]+(\d{4}[:\-]\d{2}[:\-]\d{2})/i,
    /xmp:CreateDate[="\s>]+(\d{4}[:\-]\d{2}[:\-]\d{2})/i,
    /DateTimeOriginal[^0-9]{1,20}(\d{4}[:\-]\d{2}[:\-]\d{2})/i,
  ];
  for (const re of xmpPatterns) {
    const m = textChunk.match(re);
    if (m) return m[1];
  }

  return '';
}

/**
 * Drive API の imageMediaMetadata.time が空のファイル群について、先頭 64KB を並列取得し EXIF/XMP から撮影日時を補完する
 * @param {Array<Object>} files
 * @return {Object<string, string>} fileId -> rawDateTimeStr
 */
function fetchHeaderExifDatesBatch_(files) {
  const result = {};
  if (!files || files.length === 0) return result;

  const token = ScriptApp.getOAuthToken();
  const batchSize = 8;

  for (let start = 0; start < files.length; start += batchSize) {
    const chunk = files.slice(start, start + batchSize);
    const requests = chunk.map((f) => ({
      url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media&supportsAllDrives=true`,
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        Authorization: `Bearer ${token}`,
        Range: 'bytes=0-65535',
      },
    }));

    const responses = UrlFetchApp.fetchAll(requests);
    for (let i = 0; i < chunk.length; i++) {
      const code = responses[i].getResponseCode();
      if (code === 200 || code === 206) {
        const bytes = responses[i].getContent();
        const found = extractDateFromJpegHeaderBytes_(bytes);
        if (found) {
          result[chunk[i].id] = found;
        }
      }
    }
  }

  return result;
}

/**
 * 画像メタデータから解像度・向き・印刷可否・撮影年月を算出する
 */
function computeImageSpecs_(origFile, highFile, headerDateStr) {
  // 高解像度版がある場合は高解像度版の実寸を優先、なければ原本の実寸を採用
  const metaSource = (highFile && highFile.imageMediaMetadata) || (origFile && origFile.imageMediaMetadata) || {};
  const width = Number(metaSource.width) || 0;
  const height = Number(metaSource.height) || 0;
  const orientation = inferOrientation_(width, height);
  const printReady = Math.max(width, height) >= 3000 && Boolean(highFile && highFile.id);

  const rawDateTime =
    (origFile && origFile.imageMediaMetadata && origFile.imageMediaMetadata.time) ||
    metaSource.time ||
    headerDateStr ||
    parseDateFromFilename_(origFile && origFile.name) ||
    '';

  const exif = parseExifDateAndSeason_(rawDateTime);

  return {
    width,
    height,
    orientation,
    printReady,
    date: exif.date,
    initialSeason: exif.season,
  };
}

/**
 * ドライブ同期の本体処理（ロック内で呼ばれる）
 */
function executeDriveSync_() {
  const config = getConfig_();
  if (!config.origFolderId || !config.stdFolderId) {
    throw new Error(
      'スクリプトプロパティに DRIVE_FOLDER_ORIG_ID および DRIVE_FOLDER_STD_ID を設定してください。'
    );
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) {
    throw new Error(`シート「${SHEET_NAMES.LEDGER}」が見つかりません。先に初期構築を実行してください。`);
  }

  const origFiles = listImageFilesInFolder_(config.origFolderId);
  const stdFiles = listImageFilesInFolder_(config.stdFolderId);
  const highFiles = config.highFolderId ? listImageFilesInFolder_(config.highFolderId) : [];

  const origById = new Map(origFiles.map((f) => [f.id, f]));
  const stdIndex = buildDerivativeIndex_(stdFiles);
  const highIndex = buildDerivativeIndex_(highFiles);

  const lastRow = sheet.getLastRow();
  const existingValues = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, TOTAL_LEDGER_COLS).getValues() : [];

  const registeredOrigIds = new Set();
  let maxIdNum = 0;

  for (const row of existingValues) {
    const idStr = String(row[COL.ID - 1] || '').trim();
    if (/^\d+$/.test(idStr)) {
      maxIdNum = Math.max(maxIdNum, Number(idStr));
    }
    const origId = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
    if (origId) registeredOrigIds.add(origId);
  }

  const stats = {
    added: 0,
    updated: 0,
    replaced: 0,
    missing: 0,
    datesFilled: 0,
    datesMissing: 0,
  };

  // Drive API の imageMediaMetadata.time が空かつ台帳でも date 未取得の原本だけ、先頭 64KB から EXIF/XMP を補完解析
  const existingDateByOrigId = new Map();
  for (const row of existingValues) {
    const oid = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
    const d = formatYearMonthCell_(row[COL.DATE - 1]);
    if (oid && d) existingDateByOrigId.set(oid, d);
  }
  const filesNeedingHeaderScan = origFiles.filter((f) => {
    const hasApiTime = Boolean(f.imageMediaMetadata && f.imageMediaMetadata.time);
    const hasSheetDate = existingDateByOrigId.has(f.id);
    const hasFilenameDate = Boolean(parseDateFromFilename_(f.name));
    return !hasApiTime && !hasSheetDate && !hasFilenameDate;
  });
  const headerDatesById = fetchHeaderExifDatesBatch_(filesNeedingHeaderScan);

  const nowReadable = formatJstReadable_();
  let modifiedExisting = false;

  // 1. 既存行の突合（消失検知・差し替え検知・メタデータ同期）
  for (let i = 0; i < existingValues.length; i++) {
    const row = existingValues[i];
    const photoId = String(row[COL.ID - 1] || '').trim();
    const status = String(row[COL.STATUS - 1] || '').trim();
    const origFileId = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();

    if (!photoId && !origFileId) continue;
    if (!origFileId) continue; // 手動登録行など原本ID未紐付けは触らない

    const origFile = origById.get(origFileId);

    // 1-A. 原本ファイル消失検知（自動削除せず「要確認」へ倒す）
    if (!origFile) {
      if (status !== '要確認') {
        row[COL.STATUS - 1] = '要確認';
        row[COL.SYS_LAST_SYNCED_AT - 1] = nowReadable;
        modifiedExisting = true;
        stats.missing++;

        appendChangeLog_(ss, {
          type: '消失検知',
          photoId,
          beforeValue: status,
          afterValue: '要確認',
          oldFileId: origFileId,
          newFileId: '',
          folder: '00_オリジナル',
          note: `原本ファイルが見つかりません（旧ファイル名: ${row[COL.SYS_ORIG_FILENAME - 1] || '不明'}）。自動削除せず要確認へ変更しました。`,
          handlingStatus: '未対応',
        });
      }
      continue;
    }

    // 1-B. 派生ファイル（std / hi）の突合
    const prevStdId = String(row[COL.SYS_STD_FILE_ID - 1] || '').trim();
    const prevHighId = String(row[COL.SYS_HIGH_FILE_ID - 1] || '').trim();
    const stdFile = matchDerivativeFile_(stdIndex, prevStdId, photoId, origFile.name);
    const highFile = matchDerivativeFile_(highIndex, prevHighId, photoId, origFile.name);

    // 標準サイズ（公開配信用）が登録済みだったのに消失した場合は安全のため「要確認」へ
    if (prevStdId && !stdFile) {
      if (status === '公開') {
        row[COL.STATUS - 1] = '要確認';
        stats.missing++;
      }
      row[COL.DRIVE_NORMAL_URL - 1] = '';
      row[COL.SYS_STD_FILE_ID - 1] = '';
      modifiedExisting = true;

      appendChangeLog_(ss, {
        type: '消失検知',
        photoId,
        beforeValue: status,
        afterValue: row[COL.STATUS - 1],
        oldFileId: prevStdId,
        newFileId: '',
        folder: '01_標準サイズ',
        note: '01_標準サイズ のファイルが消失しました。公開リンク切れ防止のためステータスを確認してください。',
        handlingStatus: '未対応',
      });
    }

    // 高解像度版が消失した場合はURLをクリアし printReady を false にしてログ記録
    if (prevHighId && !highFile) {
      row[COL.DRIVE_HIGH_URL - 1] = '';
      row[COL.SYS_HIGH_FILE_ID - 1] = '';
      modifiedExisting = true;

      appendChangeLog_(ss, {
        type: '消失検知',
        photoId,
        beforeValue: '高解像度版あり',
        afterValue: '高解像度版なし',
        oldFileId: prevHighId,
        newFileId: '',
        folder: '02_高解像度版',
        note: '02_高解像度版 のファイルが消失しました（printReady を false へ更新）。',
        handlingStatus: '未対応',
      });
    }

    // 1-C. 同IDファイル上書き（Google Drive 版更新等）または派生ファイルID変更による差し替え検知
    const prevChecksum = String(row[COL.SYS_ORIG_CHECKSUM - 1] || '').trim();
    const currentChecksum = origFile.md5Checksum || origFile.modifiedTime || '';
    const origContentChanged = Boolean(prevChecksum && currentChecksum && prevChecksum !== currentChecksum);
    const stdReplaced = Boolean(prevStdId && stdFile && stdFile.id !== prevStdId);
    const highReplaced = Boolean(prevHighId && highFile && highFile.id !== prevHighId);

    const prevVersion = String(row[COL.VERSION - 1] || 'v1').trim() || 'v1';
    if (origContentChanged || stdReplaced || highReplaced) {
      const nextVersion = incrementVersion_(prevVersion);
      row[COL.VERSION - 1] = nextVersion;
      stats.replaced++;
      modifiedExisting = true;

      const changedTargets = [];
      if (origContentChanged) changedTargets.push('00_オリジナル');
      if (stdReplaced) changedTargets.push('01_標準サイズ');
      if (highReplaced) changedTargets.push('02_高解像度版');

      appendChangeLog_(ss, {
        type: '差し替え',
        photoId,
        beforeValue: prevVersion,
        afterValue: nextVersion,
        oldFileId: stdReplaced ? prevStdId : highReplaced ? prevHighId : origFileId,
        newFileId: stdReplaced ? stdFile.id : highReplaced ? highFile.id : origFile.id,
        folder: changedTargets.join(', '),
        note: 'ファイル内容または派生ファイルの差し替えを自動検知し、ID維持でバージョンを更新しました。',
        handlingStatus: '完了',
      });
    }

    // 1-D. 自動反映列の同期（既存行の season 手動補正は絶対に上書きしない）
    const specs = computeImageSpecs_(origFile, highFile, headerDatesById[origFile.id] || '');
    const prevDate = formatYearMonthCell_(row[COL.DATE - 1]);
    const resolvedDate = prevDate || specs.date;
    if (!prevDate && specs.date) {
      stats.datesFilled++;
    } else if (!resolvedDate) {
      stats.datesMissing++;
    }
    const nextStdUrl = stdFile ? toDriveFileUrl_(stdFile) : '';
    const nextHighUrl = highFile ? toDriveFileUrl_(highFile) : '';

    const updates = [
      [COL.DATE, resolvedDate],
      [COL.WIDTH, specs.width || row[COL.WIDTH - 1]],
      [COL.HEIGHT, specs.height || row[COL.HEIGHT - 1]],
      [COL.ORIENTATION, specs.orientation],
      [COL.PRINT_READY, specs.printReady],
      [COL.DRIVE_NORMAL_URL, nextStdUrl],
      [COL.DRIVE_HIGH_URL, nextHighUrl],
      [COL.SYS_ORIG_FILENAME, origFile.name],
      [COL.SYS_STD_FILE_ID, stdFile ? stdFile.id : ''],
      [COL.SYS_HIGH_FILE_ID, highFile ? highFile.id : ''],
      [COL.SYS_ORIG_CHECKSUM, currentChecksum],
    ];

    let rowChanged = false;
    for (const [colIdx, val] of updates) {
      if (row[colIdx - 1] !== val) {
        row[colIdx - 1] = val;
        rowChanged = true;
      }
    }

    // season が空欄だった場合のみ初期自動判定を補完
    if (!String(row[COL.SEASON - 1] || '').trim()) {
      row[COL.SEASON - 1] = specs.initialSeason;
      rowChanged = true;
    }

    if (rowChanged) {
      row[COL.SYS_LAST_SYNCED_AT - 1] = nowReadable;
      modifiedExisting = true;
      stats.updated++;
    }
  }

  if (modifiedExisting && existingValues.length > 0) {
    sheet.getRange(2, COL.ID, existingValues.length, 1).setNumberFormat('@');
    sheet.getRange(2, COL.DATE, existingValues.length, 1).setNumberFormat('@');
    sheet.getRange(2, 1, existingValues.length, TOTAL_LEDGER_COLS).setValues(existingValues);
  }

  // 2. 未登録の 00_オリジナル ファイルを「下書き」＋3桁ゼロ埋めID採番で末尾追記
  const newRows = [];
  for (const origFile of origFiles) {
    if (registeredOrigIds.has(origFile.id)) continue;

    maxIdNum += 1;
    const newId = formatPhotoId_(maxIdNum);
    const stdFile = matchDerivativeFile_(stdIndex, '', newId, origFile.name);
    const highFile = matchDerivativeFile_(highIndex, '', newId, origFile.name);
    const specs = computeImageSpecs_(origFile, highFile, headerDatesById[origFile.id] || '');
    if (specs.date) {
      stats.datesFilled++;
    } else {
      stats.datesMissing++;
    }

    const row = new Array(TOTAL_LEDGER_COLS).fill('');
    row[COL.ID - 1] = newId;
    row[COL.STATUS - 1] = '下書き'; // 人の確認なしに自動公開しない
    row[COL.TITLE - 1] = '';
    row[COL.GENRE - 1] = '';
    row[COL.AREA - 1] = '';
    row[COL.SPOT - 1] = '';
    row[COL.EVENT - 1] = '';
    row[COL.SEASON - 1] = specs.initialSeason;
    row[COL.TAGS - 1] = '';
    row[COL.ALIASES - 1] = '';
    row[COL.CREDIT - 1] = '';
    row[COL.LICENSE_COMMERCIAL - 1] = '要確認';
    row[COL.LICENSE_EDIT - 1] = '要確認';
    row[COL.LICENSE_CREDIT - 1] = '要確認';
    row[COL.FEATURED_RANK - 1] = '';
    row[COL.MEMO - 1] = '';
    row[COL.DATE - 1] = specs.date;
    row[COL.WIDTH - 1] = specs.width;
    row[COL.HEIGHT - 1] = specs.height;
    row[COL.ORIENTATION - 1] = specs.orientation;
    row[COL.PRINT_READY - 1] = specs.printReady;
    row[COL.DRIVE_NORMAL_URL - 1] = stdFile ? toDriveFileUrl_(stdFile) : '';
    row[COL.DRIVE_HIGH_URL - 1] = highFile ? toDriveFileUrl_(highFile) : '';
    row[COL.VERSION - 1] = 'v1';

    row[COL.SYS_ORIG_FILE_ID - 1] = origFile.id;
    row[COL.SYS_ORIG_FILENAME - 1] = origFile.name;
    row[COL.SYS_STD_FILE_ID - 1] = stdFile ? stdFile.id : '';
    row[COL.SYS_HIGH_FILE_ID - 1] = highFile ? highFile.id : '';
    row[COL.SYS_ORIG_CHECKSUM - 1] = origFile.md5Checksum || origFile.modifiedTime || '';
    row[COL.SYS_LAST_SYNCED_AT - 1] = nowReadable;

    newRows.push(row);
    registeredOrigIds.add(origFile.id);
    stats.added++;
  }

  if (newRows.length > 0) {
    const startRow = sheet.getLastRow() + 1;
    // ID 列と撮影年月列が数値/日付へ自動変換されないようテキスト書式を保証
    sheet.getRange(startRow, COL.ID, newRows.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, COL.DATE, newRows.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 1, newRows.length, TOTAL_LEDGER_COLS).setValues(newRows);
  }

  SpreadsheetApp.flush();
  return stats;
}

/**
 * 担当者向け：選択行の写真を新しい 00_オリジナル ファイルへ差し替える（ID維持＋version更新＋ログ記録）
 */
function executeReplaceSelectedRowPhoto_() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();

  if (sheet.getName() !== SHEET_NAMES.LEDGER) {
    ui.alert('操作対象エラー', `「${SHEET_NAMES.LEDGER}」シート上で差し替え対象の行を選択してから実行してください。`, ui.ButtonSet.OK);
    return;
  }

  const rowNum = sheet.getActiveRange().getRow();
  if (rowNum < 2) {
    ui.alert('操作対象エラー', '2行目以降の写真データ行を選択してください。', ui.ButtonSet.OK);
    return;
  }

  const row = sheet.getRange(rowNum, 1, 1, TOTAL_LEDGER_COLS).getValues()[0];
  const photoId = String(row[COL.ID - 1] || '').trim();
  const oldOrigId = String(row[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
  const oldVersion = String(row[COL.VERSION - 1] || 'v1').trim() || 'v1';

  if (!photoId) {
    ui.alert('操作対象エラー', '選択行に写真IDが設定されていません。', ui.ButtonSet.OK);
    return;
  }

  const prompt = ui.prompt(
    `写真差し替え（ID: #${photoId} を維持）`,
    `差し替え後の新しい 00_オリジナル ファイルの Google Drive URL またはファイルIDを入力してください。\n（現在バージョン: ${oldVersion}）`,
    ui.ButtonSet.OK_CANCEL
  );
  if (prompt.getSelectedButton() !== ui.Button.OK) return;

  const input = prompt.getResponseText().trim();
  const idMatch = input.match(/\/d\/([a-zA-Z0-9_-]+)/) || input.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  const newOrigId = idMatch ? idMatch[1] : input;

  if (!newOrigId || !/^[a-zA-Z0-9_-]{10,}$/.test(newOrigId)) {
    ui.alert('入力エラー', '有効な Google Drive のファイルIDまたはURLを入力してください。', ui.ButtonSet.OK);
    return;
  }

  const newOrigFile = Drive.Files.get(newOrigId, {
    fields: 'id, name, mimeType, md5Checksum, modifiedTime, webViewLink, imageMediaMetadata(width, height, time)',
    supportsAllDrives: true,
  });

  const config = getConfig_();
  const stdIndex = buildDerivativeIndex_(listImageFilesInFolder_(config.stdFolderId));
  const highIndex = buildDerivativeIndex_(config.highFolderId ? listImageFilesInFolder_(config.highFolderId) : []);

  const stdFile = matchDerivativeFile_(stdIndex, '', photoId, newOrigFile.name);
  const highFile = matchDerivativeFile_(highIndex, '', photoId, newOrigFile.name);
  const specs = computeImageSpecs_(newOrigFile, highFile);
  const nextVersion = incrementVersion_(oldVersion);

  row[COL.VERSION - 1] = nextVersion;
  if (specs.date) row[COL.DATE - 1] = specs.date;
  row[COL.WIDTH - 1] = specs.width;
  row[COL.HEIGHT - 1] = specs.height;
  row[COL.ORIENTATION - 1] = specs.orientation;
  row[COL.PRINT_READY - 1] = specs.printReady;
  row[COL.DRIVE_NORMAL_URL - 1] = stdFile ? toDriveFileUrl_(stdFile) : row[COL.DRIVE_NORMAL_URL - 1];
  row[COL.DRIVE_HIGH_URL - 1] = highFile ? toDriveFileUrl_(highFile) : '';
  row[COL.SYS_ORIG_FILE_ID - 1] = newOrigFile.id;
  row[COL.SYS_ORIG_FILENAME - 1] = newOrigFile.name;
  row[COL.SYS_STD_FILE_ID - 1] = stdFile ? stdFile.id : row[COL.SYS_STD_FILE_ID - 1];
  row[COL.SYS_HIGH_FILE_ID - 1] = highFile ? highFile.id : '';
  row[COL.SYS_ORIG_CHECKSUM - 1] = newOrigFile.md5Checksum || newOrigFile.modifiedTime || '';
  row[COL.SYS_LAST_SYNCED_AT - 1] = formatJstReadable_();

  sheet.getRange(rowNum, 1, 1, TOTAL_LEDGER_COLS).setValues([row]);

  appendChangeLog_(ss, {
    type: '差し替え（手動指定）',
    photoId,
    beforeValue: oldVersion,
    afterValue: nextVersion,
    oldFileId: oldOrigId,
    newFileId: newOrigFile.id,
    folder: '00_オリジナル',
    note: `新ファイル: ${newOrigFile.name}`,
    handlingStatus: '完了',
  });

  SpreadsheetApp.flush();
  ui.alert(
    '差し替え完了',
    `写真ID #${photoId} を維持したままバージョンを ${oldVersion} → ${nextVersion} へ更新し、02_差し替え・消失ログ に記録しました。`,
    ui.ButtonSet.OK
  );
}
