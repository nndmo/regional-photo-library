/**
 * 01_写真台帳 用のサムネイル確認サイドバー
 *
 * 特徴：
 * - A〜X 列の台帳構成を一切変えずに、スプレッドシート右側にサムネイル一覧を表示
 * - Drive API v3 の thumbnailLink を GAS サーバー側で取得して Data URI 化するため、
 *   「社内限定」のままの 00_オリジナル でも確実にサムネイル表示できる
 * - カードをクリックすると 01_写真台帳 の該当行（C列 title）へ即ジャンプ
 */

/**
 * メニューからサイドバーを開く
 */
function openPhotoPreviewSidebar() {
  const html = HtmlService.createHtmlOutput(buildPreviewSidebarHtml_())
    .setTitle('写真サムネイル確認')
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * 指定フォルダ内の fileId -> { thumbnailLink, webViewLink } マップを取得する
 */
function fetchFolderThumbnailMap_(folderId) {
  const map = {};
  if (!folderId) return map;

  let pageToken = null;
  const query = `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`;

  do {
    const res = Drive.Files.list({
      q: query,
      fields: 'nextPageToken, files(id, thumbnailLink, webViewLink)',
      pageSize: 200,
      pageToken: pageToken || undefined,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    if (res.files) {
      for (const f of res.files) {
        map[f.id] = {
          thumbnailLink: f.thumbnailLink || '',
          webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
        };
      }
    }
    pageToken = res.nextPageToken || null;
  } while (pageToken);

  return map;
}

/**
 * サイドバー初期表示用：01_写真台帳 の行一覧と thumbnailLink を返す
 */
function getPreviewSidebarItems() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) {
    throw new Error(`シート「${SHEET_NAMES.LEDGER}」が見つかりません。`);
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const config = getConfig_();
  const origMap = fetchFolderThumbnailMap_(config.origFolderId);
  const stdMap = fetchFolderThumbnailMap_(config.stdFolderId);

  const values = sheet.getRange(2, 1, lastRow - 1, TOTAL_LEDGER_COLS).getValues();
  const items = [];

  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    const id = String(r[COL.ID - 1] || '').trim();
    const status = String(r[COL.STATUS - 1] || '').trim();
    if (!id && !status) continue;

    const origFileId = String(r[COL.SYS_ORIG_FILE_ID - 1] || '').trim();
    const stdFileId = String(r[COL.SYS_STD_FILE_ID - 1] || '').trim();
    const meta = stdMap[stdFileId] || origMap[origFileId] || null;

    let thumbUrl = meta ? meta.thumbnailLink : '';
    if (thumbUrl) {
      // デフォルト s220 を少し見やすい s400 へ拡張
      thumbUrl = thumbUrl.replace(/=s\d+$/, '=s400');
    }

    items.push({
      rowNum: i + 2,
      id: id || '---',
      status: status || '下書き',
      title: String(r[COL.TITLE - 1] || '').trim(),
      area: String(r[COL.AREA - 1] || '').trim(),
      spot: String(r[COL.SPOT - 1] || '').trim(),
      width: Number(r[COL.WIDTH - 1]) || 0,
      height: Number(r[COL.HEIGHT - 1]) || 0,
      hasStd: Boolean(String(r[COL.DRIVE_NORMAL_URL - 1] || '').trim()),
      hasHigh: Boolean(String(r[COL.DRIVE_HIGH_URL - 1] || '').trim()),
      origFilename: String(r[COL.SYS_ORIG_FILENAME - 1] || '').trim(),
      thumbnailLink: thumbUrl,
      driveUrl:
        (meta && meta.webViewLink) ||
        String(r[COL.DRIVE_NORMAL_URL - 1] || '').trim() ||
        (origFileId ? `https://drive.google.com/file/d/${origFileId}/view` : ''),
    });
  }

  return items;
}

/**
 * サイドバーからバッチ呼び出し：サムネイル URL 群をサーバー側で並列取得し Data URI 化して返す
 * @param {Array<{rowNum: number, thumbnailLink: string}>} batch
 * @return {Object<string, string>}
 */
function fetchThumbnailsDataUriBatch(batch) {
  if (!Array.isArray(batch) || batch.length === 0) return {};

  const token = ScriptApp.getOAuthToken();
  const validEntries = batch.filter((item) => item && item.thumbnailLink);
  if (validEntries.length === 0) return {};

  const requests = validEntries.map((item) => ({
    url: item.thumbnailLink,
    method: 'get',
    muteHttpExceptions: true,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  }));

  const responses = UrlFetchApp.fetchAll(requests);
  const result = {};

  for (let i = 0; i < validEntries.length; i++) {
    const entry = validEntries[i];
    let res = responses[i];

    // 署名付きURL等で Authorization ヘッダを拒否された場合はヘッダなしで再試行
    if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
      try {
        res = UrlFetchApp.fetch(entry.thumbnailLink, { muteHttpExceptions: true });
      } catch (e) {
        continue;
      }
    }

    if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
      const blob = res.getBlob();
      const contentType = blob.getContentType() || 'image/jpeg';
      const base64 = Utilities.base64Encode(blob.getBytes());
      result[String(entry.rowNum)] = `data:${contentType};base64,${base64}`;
    }
  }

  return result;
}

/**
 * サイドバーのカードクリック時：01_写真台帳 の該当行（C列 title）へカーソル移動する
 * @param {number} rowNum
 */
function jumpToLedgerRow(rowNum) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.LEDGER);
  if (!sheet) return;
  const targetRow = Math.max(2, Number(rowNum) || 2);
  sheet.activate();
  sheet.setActiveRange(sheet.getRange(targetRow, COL.TITLE));
}

/**
 * サイドバー UI の HTML を生成する
 */
function buildPreviewSidebarHtml_() {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
      font-size: 12px;
      color: #1c1b19;
      background: #f6f5f2;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 10;
      background: #ffffff;
      border-bottom: 1px solid #e4e1da;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .topbar-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .count { font-weight: 600; color: #284b54; }
    .btn-reload {
      border: 1px solid #cfc9be;
      background: #fff;
      color: #1c1b19;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 11px;
      cursor: pointer;
    }
    .btn-reload:hover { background: #efede8; }
    .filters {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .filter-btn {
      border: 1px solid #e4e1da;
      background: #f6f5f2;
      color: #5c5952;
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      cursor: pointer;
    }
    .filter-btn.active {
      background: #284b54;
      border-color: #284b54;
      color: #fff;
    }
    .list {
      padding: 10px 12px 24px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e4e1da;
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .card:hover {
      border-color: #284b54;
      box-shadow: 0 4px 12px rgba(28, 27, 25, 0.08);
    }
    .card.selected {
      border-color: #284b54;
      box-shadow: 0 0 0 2px rgba(40, 75, 84, 0.2);
    }
    .thumb-wrap {
      width: 100%;
      height: 150px;
      background: #22211f;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }
    .thumb-img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      display: block;
    }
    .thumb-placeholder {
      color: #b5b0a6;
      font-size: 11px;
    }
    .id-badge {
      position: absolute;
      top: 6px;
      left: 6px;
      background: rgba(20, 19, 17, 0.78);
      color: #fff;
      font-family: ui-monospace, Menlo, monospace;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .status-badge {
      position: absolute;
      top: 6px;
      right: 6px;
      font-size: 10px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: #efede8;
      color: #5c5952;
    }
    .status-badge.pub { background: #e7f1ec; color: #1f543d; }
    .status-badge.warn { background: #f8f0df; color: #7c5412; }
    .meta {
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .title {
      font-weight: 600;
      font-size: 12px;
      line-height: 1.4;
      color: #1c1b19;
    }
    .title.empty {
      color: #9e6b24;
      font-style: italic;
    }
    .filename {
      font-family: ui-monospace, Menlo, monospace;
      font-size: 10px;
      color: #848077;
      word-break: break-all;
    }
    .footer-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-top: 2px;
    }
    .badges {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .mini-pill {
      font-size: 10px;
      padding: 1px 5px;
      border-radius: 3px;
      background: #efede8;
      color: #5c5952;
    }
    .mini-pill.ok { background: #e7eff1; color: #284b54; }
    .open-link {
      font-size: 11px;
      color: #284b54;
      text-decoration: none;
      font-weight: 600;
      flex-shrink: 0;
    }
    .open-link:hover { text-decoration: underline; }
    .state-msg {
      padding: 32px 16px;
      text-align: center;
      color: #5c5952;
    }
  </style>
</head>
<body>
  <div class="topbar">
    <div class="topbar-row">
      <span id="countLabel" class="count">読み込み中...</span>
      <div style="display:flex;gap:4px;">
        <button type="button" id="sortToggleBtn" class="btn-reload" title="並び順を切り替え">新着順</button>
        <button type="button" id="reloadBtn" class="btn-reload">再読込</button>
      </div>
    </div>
    <div class="filters">
      <button type="button" class="filter-btn active" data-filter="all">すべて</button>
      <button type="button" class="filter-btn" data-filter="untitled">タイトル未入力</button>
      <button type="button" class="filter-btn" data-filter="draft">下書き</button>
      <button type="button" class="filter-btn" data-filter="public">公開</button>
    </div>
  </div>
  <div id="list" class="list">
    <div class="state-msg">台帳を読み込んでいます...</div>
  </div>

  <script>
    let allItems = [];
    let activeFilter = 'all';
    let newestFirst = true;
    let thumbCache = {};

    const listEl = document.getElementById('list');
    const countEl = document.getElementById('countLabel');
    const sortToggleBtn = document.getElementById('sortToggleBtn');
    const reloadBtn = document.getElementById('reloadBtn');

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function getFilteredItems() {
      const filtered = allItems.filter((item) => {
        if (activeFilter === 'untitled') return !item.title;
        if (activeFilter === 'draft') return item.status === '下書き';
        if (activeFilter === 'public') return item.status === '公開';
        return true;
      });
      filtered.sort((a, b) => {
        const na = Number(a.id) || a.rowNum;
        const nb = Number(b.id) || b.rowNum;
        return newestFirst ? nb - na : na - nb;
      });
      return filtered;
    }

    function renderList() {
      const items = getFilteredItems();
      countEl.textContent = '表示 ' + items.length + ' / 全 ' + allItems.length + ' 件';

      if (items.length === 0) {
        listEl.innerHTML = '<div class="state-msg">該当する写真がありません</div>';
        return;
      }

      listEl.innerHTML = items.map((item) => {
        const statusCls = item.status === '公開' ? 'pub' : item.status === '要確認' ? 'warn' : '';
        const cached = thumbCache[String(item.rowNum)];
        const thumbHtml = cached
          ? '<img class="thumb-img" src="' + cached + '" alt="">'
          : '<span class="thumb-placeholder">' + (item.thumbnailLink ? '読込中...' : 'サムネイルなし') + '</span>';

        return (
          '<div class="card" data-row="' + item.rowNum + '">' +
            '<div class="thumb-wrap" id="thumb-' + item.rowNum + '">' +
              thumbHtml +
              '<span class="id-badge">#' + escapeHtml(item.id) + '（' + item.rowNum + '行目）</span>' +
              '<span class="status-badge ' + statusCls + '">' + escapeHtml(item.status) + '</span>' +
            '</div>' +
            '<div class="meta">' +
              '<div class="title ' + (item.title ? '' : 'empty') + '">' +
                escapeHtml(item.title || '（タイトル未入力 — クリックで行へ移動）') +
              '</div>' +
              (item.origFilename ? '<div class="filename">' + escapeHtml(item.origFilename) + '</div>' : '') +
              '<div class="footer-row">' +
                '<div class="badges">' +
                  (item.width && item.height ? '<span class="mini-pill">' + item.width + '×' + item.height + '</span>' : '') +
                  '<span class="mini-pill ' + (item.hasStd ? 'ok' : '') + '">std:' + (item.hasStd ? '済' : '未') + '</span>' +
                  '<span class="mini-pill ' + (item.hasHigh ? 'ok' : '') + '">hi:' + (item.hasHigh ? '済' : '未') + '</span>' +
                '</div>' +
                (item.driveUrl
                  ? '<a class="open-link" href="' + escapeHtml(item.driveUrl) + '" target="_blank" rel="noopener noreferrer">Driveで開く</a>'
                  : '') +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      listEl.querySelectorAll('.card').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('a')) return;
          listEl.querySelectorAll('.card.selected').forEach((c) => c.classList.remove('selected'));
          card.classList.add('selected');
          const rowNum = Number(card.dataset.row);
          google.script.run.jumpToLedgerRow(rowNum);
        });
      });

      loadMissingThumbnails(items);
    }

    function loadMissingThumbnails(items) {
      const pending = items
        .filter((it) => it.thumbnailLink && !thumbCache[String(it.rowNum)])
        .map((it) => ({ rowNum: it.rowNum, thumbnailLink: it.thumbnailLink }));

      const batchSize = 8;
      function nextBatch(startIdx) {
        if (startIdx >= pending.length) return;
        const chunk = pending.slice(startIdx, startIdx + batchSize);
        google.script.run
          .withSuccessHandler((map) => {
            Object.keys(map || {}).forEach((rowKey) => {
              thumbCache[rowKey] = map[rowKey];
              const wrap = document.getElementById('thumb-' + rowKey);
              if (wrap) {
                const ph = wrap.querySelector('.thumb-placeholder');
                if (ph) {
                  const img = document.createElement('img');
                  img.className = 'thumb-img';
                  img.src = map[rowKey];
                  ph.replaceWith(img);
                }
              }
            });
            nextBatch(startIdx + batchSize);
          })
          .withFailureHandler(() => {
            nextBatch(startIdx + batchSize);
          })
          .fetchThumbnailsDataUriBatch(chunk);
      }
      nextBatch(0);
    }

    function loadData() {
      countEl.textContent = '読み込み中...';
      listEl.innerHTML = '<div class="state-msg">台帳を読み込んでいます...</div>';
      thumbCache = {};
      google.script.run
        .withSuccessHandler((items) => {
          allItems = items || [];
          renderList();
        })
        .withFailureHandler((err) => {
          countEl.textContent = 'エラー';
          listEl.innerHTML = '<div class="state-msg">' + escapeHtml(err && err.message ? err.message : String(err)) + '</div>';
        })
        .getPreviewSidebarItems();
    }

    document.querySelectorAll('.filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.filter;
        renderList();
      });
    });

    sortToggleBtn.addEventListener('click', () => {
      newestFirst = !newestFirst;
      sortToggleBtn.textContent = newestFirst ? '新着順' : '001〜順';
      renderList();
    });

    reloadBtn.addEventListener('click', loadData);
    loadData();
  </script>
</body>
</html>`;
}
