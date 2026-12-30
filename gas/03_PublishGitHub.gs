/**
 * 01_写真台帳 バリデーション・公開用 photos.json 生成・GitHub API 公開モジュール
 *
 * 厳守事項：
 * - サイト公開対象は status === "公開" のみ
 * - 全行対象で ID 形式・ID 重複チェックを実施
 * - 必須項目・許可値・URL 形式に 1 件でもエラーがあれば公開を中断（既存 JSON は壊さない）
 * - memo（P列）およびシステム管理列（Y列以降）は公開 JSON へ絶対に出力しない
 */

const REQUIRED_PUBLIC_KEYS = Object.freeze([
  'id',
  'title',
  'genre',
  'area',
  'spot',
  'season',
  'credit',
  'license_commercial',
  'license_edit',
  'license_credit',
  'driveNormalUrl',
]);

/**
 * カンマ・読点・改行区切り文字列を配列へ正規化する
 */
function splitTags_(raw) {
  return String(raw || '')
    .split(/[,、\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 2次元配列（ヘッダー行除く）から公開用 photos 配列を検証・構築する（純粋関数・テスト可能）
 * @param {Array<Array<*>>} dataRows 2行目以降のシート値
 * @return {{errors: string[], warnings: string[], photos: Object[], totalRows: number}}
 */
function validateAndBuildPublicPhotos_(dataRows) {
  const errors = [];
  const warnings = [];
  const seenIds = new Set();
  const photos = [];
  let totalRows = 0;

  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    const rowNum = i + 2;
    const id = String(r[COL.ID - 1] || '').trim();
    const status = String(r[COL.STATUS - 1] || '').trim();

    if (!id && !status) continue; // 完全空行スキップ
    totalRows++;

    // 全行対象：ID形式・重複・ステータス値チェック
    if (!/^\d{3,}$/.test(id)) {
      errors.push(`行${rowNum}: ID は3桁以上のゼロ埋め半角数字にしてください（現在値: "${id}"）`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`行${rowNum} (ID:${id}): ID が重複しています`);
      continue;
    }
    seenIds.add(id);

    if (ALLOWED_VALUES.STATUS.indexOf(status) === -1) {
      errors.push(`行${rowNum} (ID:${id}): ステータスが許可値外です（現在値: "${status}"）`);
      continue;
    }

    if (status !== '公開') continue;

    // 公開行の読み込み（※COL.MEMO は意図的に読み込まない）
    const title = String(r[COL.TITLE - 1] || '').trim();
    const genre = String(r[COL.GENRE - 1] || '').trim();
    const area = String(r[COL.AREA - 1] || '').trim();
    const spot = String(r[COL.SPOT - 1] || '').trim();
    const event = String(r[COL.EVENT - 1] || '').trim();
    const season = String(r[COL.SEASON - 1] || '').trim();
    const tags = splitTags_(r[COL.TAGS - 1]);
    const aliases = String(r[COL.ALIASES - 1] || '').trim();
    const credit = String(r[COL.CREDIT - 1] || '').trim();
    const license_commercial = String(r[COL.LICENSE_COMMERCIAL - 1] || '').trim();
    const license_edit = String(r[COL.LICENSE_EDIT - 1] || '').trim();
    const license_credit = String(r[COL.LICENSE_CREDIT - 1] || '').trim();
    const featuredRankRaw = r[COL.FEATURED_RANK - 1];
    const date = formatYearMonthCell_(r[COL.DATE - 1]);
    const width = Number(r[COL.WIDTH - 1]) || 0;
    const height = Number(r[COL.HEIGHT - 1]) || 0;
    const orientationRaw = String(r[COL.ORIENTATION - 1] || '').trim();
    const driveNormalUrl = String(r[COL.DRIVE_NORMAL_URL - 1] || '').trim();
    const driveHighUrl = String(r[COL.DRIVE_HIGH_URL - 1] || '').trim();
    const version = String(r[COL.VERSION - 1] || 'v1').trim() || 'v1';

    const recordForCheck = {
      id,
      title,
      genre,
      area,
      spot,
      season,
      credit,
      license_commercial,
      license_edit,
      license_credit,
      driveNormalUrl,
    };

    for (const key of REQUIRED_PUBLIC_KEYS) {
      if (!recordForCheck[key]) {
        errors.push(`行${rowNum} (ID:${id}): 必須項目 "${key}" が未入力です`);
      }
    }

    if (season && ALLOWED_VALUES.SEASON.indexOf(season) === -1) {
      errors.push(`行${rowNum} (ID:${id}): season が許可値外です（"${season}"）`);
    }

    const licenseEntries = [
      ['license_commercial', license_commercial],
      ['license_edit', license_edit],
      ['license_credit', license_credit],
    ];
    for (const [key, val] of licenseEntries) {
      if (val && ALLOWED_VALUES.LICENSE.indexOf(val) === -1) {
        errors.push(`行${rowNum} (ID:${id}): ${key} が許可値外です（"${val}"）`);
      }
    }

    if (driveNormalUrl && !/^https:\/\//.test(driveNormalUrl)) {
      errors.push(`行${rowNum} (ID:${id}): driveNormalUrl は https:// 形式である必要があります`);
    }
    if (driveHighUrl && !/^https:\/\//.test(driveHighUrl)) {
      errors.push(`行${rowNum} (ID:${id}): driveHighUrl は https:// 形式である必要があります`);
    }

    let featuredRank = null;
    if (featuredRankRaw !== '' && featuredRankRaw !== null && featuredRankRaw !== undefined) {
      const num = Number(featuredRankRaw);
      if (!Number.isFinite(num)) {
        errors.push(`行${rowNum} (ID:${id}): featuredRank は半角数値で入力してください`);
      } else {
        featuredRank = num;
      }
    }

    if (width <= 0 || height <= 0) {
      warnings.push(`行${rowNum} (ID:${id}): 解像度（width/height）が未取得です`);
    }

    const orientation =
      ALLOWED_VALUES.ORIENTATION.indexOf(orientationRaw) !== -1
        ? orientationRaw
        : inferOrientation_(width, height);

    const printReady = Math.max(width, height) >= 3000 && Boolean(driveHighUrl);

    photos.push({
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
      featuredRank,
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

  // 最終防御：memo キー混入ゼロを保証
  for (const p of photos) {
    if (Object.prototype.hasOwnProperty.call(p, 'memo')) {
      errors.push(`致命的エラー (ID:${p.id}): 内部メモ (memo) が公開JSONに含まれました`);
    }
  }

  return { errors, warnings, photos, totalRows };
}

/**
 * GitHub Contents API から現在の data/photos.json の sha と内容を取得する
 */
function fetchExistingGitHubFile_(config) {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.githubOwner)}/${encodeURIComponent(
    config.githubRepo
  )}/contents/${config.githubFilePath}?ref=${encodeURIComponent(config.githubBranch)}`;

  const res = UrlFetchApp.fetch(url, {
    method: 'get',
    muteHttpExceptions: true,
    headers: {
      Authorization: `Bearer ${config.githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  const code = res.getResponseCode();
  if (code === 404) {
    return { exists: false, sha: null, contentText: '' };
  }
  if (code < 200 || code >= 300) {
    throw new Error(`GitHub ファイル取得失敗 (HTTP ${code}): ${res.getContentText()}`);
  }

  const body = JSON.parse(res.getContentText());
  const rawBase64 = String(body.content || '').replace(/\n/g, '');
  const decodedBytes = Utilities.base64Decode(rawBase64);
  const contentText = Utilities.newBlob(decodedBytes).getDataAsString('UTF-8');

  return {
    exists: true,
    sha: body.sha,
    contentText,
  };
}

/**
 * 既存 JSON と今回生成した photos 配列に実質の差分があるか判定する（generatedAt の差は無視）
 */
function hasPhotosDiff_(existingContentText, nextPhotos) {
  if (!existingContentText) return true;
  try {
    const parsed = JSON.parse(existingContentText);
    const prevPhotos = Array.isArray(parsed) ? parsed : parsed && parsed.photos;
    return JSON.stringify(prevPhotos || []) !== JSON.stringify(nextPhotos);
  } catch (e) {
    return true;
  }
}

/**
 * GitHub Contents API で data/photos.json を作成・更新する
 */
function pushPhotosJsonToGitHub_(config, payload, existingSha) {
  const jsonText = JSON.stringify(payload, null, 2) + '\n';
  const encoded = Utilities.base64Encode(Utilities.newBlob(jsonText, 'application/json', 'photos.json').getBytes());

  const url = `https://api.github.com/repos/${encodeURIComponent(config.githubOwner)}/${encodeURIComponent(
    config.githubRepo
  )}/contents/${config.githubFilePath}`;

  const body = {
    message: `chore(data): update photos.json (${payload.photos.length} public photos)`,
    content: encoded,
    branch: config.githubBranch,
  };
  if (existingSha) {
    body.sha = existingSha;
  }

  const res = UrlFetchApp.fetch(url, {
    method: 'put',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      Authorization: `Bearer ${config.githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    payload: JSON.stringify(body),
  });

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error(`GitHub 更新失敗 (HTTP ${code}): ${res.getContentText()}`);
  }

  const result = JSON.parse(res.getContentText());
  return {
    commitSha: result.commit && result.commit.sha ? result.commit.sha.slice(0, 7) : '',
    commitUrl: result.commit && result.commit.html_url ? result.commit.html_url : '',
  };
}

/**
 * バリデーション＆GitHub 公開の本体処理（ロック内で呼ばれる）
 */
function executePublishToGitHub_() {
  const config = getConfig_();
  if (!config.githubOwner || !config.githubRepo || !config.githubToken) {
    throw new Error(
      'スクリプトプロパティに GITHUB_OWNER / GITHUB_REPO / GITHUB_TOKEN を設定してください。'
    );
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) {
    throw new Error(`シート「${SHEET_NAMES.LEDGER}」が見つかりません。`);
  }

  const lastRow = sheet.getLastRow();
  const dataRows = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, TOTAL_LEDGER_COLS).getValues() : [];

  const result = validateAndBuildPublicPhotos_(dataRows);
  if (result.errors.length > 0) {
    const preview = result.errors.slice(0, 15).join('\n');
    const extra = result.errors.length > 15 ? `\n...ほか ${result.errors.length - 15} 件` : '';
    throw new Error(`バリデーションエラーのため公開を中断しました：\n\n${preview}${extra}`);
  }

  const existing = fetchExistingGitHubFile_(config);
  if (!hasPhotosDiff_(existing.contentText, result.photos)) {
    return {
      skipped: true,
      publicCount: result.photos.length,
      totalRows: result.totalRows,
      warnings: result.warnings,
    };
  }

  const payload = {
    generatedAt: formatJstNow_(),
    source: '01_PhotoLibrary_管理台帳',
    photos: result.photos,
  };

  const commitInfo = pushPhotosJsonToGitHub_(config, payload, existing.sha);
  return {
    skipped: false,
    publicCount: result.photos.length,
    totalRows: result.totalRows,
    warnings: result.warnings,
    commitSha: commitInfo.commitSha,
    commitUrl: commitInfo.commitUrl,
  };
}
