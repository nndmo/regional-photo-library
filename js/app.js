const PRIMARY_DATA_URL = './data/photos.json';
const FALLBACK_DATA_URL = './data/photos.sample.json';

const PAGE_SIZE = 12;
const SHELF_PREVIEW_COUNT = 4;
const STD_LONG_SIDE_PX = 1800;
const BULK_DOWNLOAD_INTERVAL_MS = 1100;
const HERO_SLIDE_MAX = 5;
const HERO_SLIDE_INTERVAL_MS = 5500;
const HERO_TAG_MAX = 6;

const THEME_STORAGE_KEY = 'regional-photo-library-theme';
const TERMS_STORAGE_KEY = 'regional-photo-library-terms-agreed';
const SAVED_STORAGE_KEY = 'regional-photo-library-saved-ids';
const THEME_LABELS = {
  default: '現行（オフホワイト）',
  marine: '案A：七尾湾マリン',
  neutral: '案B：ニュートラル',
  urushi: '案C：能登・漆（ダーク）',
};

const SEASON_ORDER = ['春', '夏', '秋', '冬', '通年'];
const GENRE_ORDER = ['風景', '祭り・イベント', '食・グルメ', '建築・施設', '人物・暮らし'];
const EARTHQUAKE_CUTOFF_YEAR = 2024;
const PERIOD_ORDER = ['after', 'before', 'unknown'];

const PERIOD_META = {
  after: {
    shortLabel: '震災後',
    filterLabel: '震災後（2024年1月〜）',
    groupTitle: '令和6年能登半島地震 以降（2024年1月〜）',
    modalBadge: '震災後撮影',
  },
  before: {
    shortLabel: '震災前',
    filterLabel: '震災前（〜2023年12月）',
    groupTitle: '令和6年能登半島地震 以前（〜2023年12月）',
    modalBadge: '震災前撮影',
  },
  unknown: {
    shortLabel: '時期不明',
    filterLabel: '撮影時期不明',
    groupTitle: '撮影時期不明（撮影日未登録）',
    modalBadge: '',
  },
};

const ORIENTATION_LABELS = {
  landscape: '横長',
  portrait: '縦長',
  square: '正方形',
};

const state = {
  allPublicPhotos: [],
  filteredPhotos: [],
  displayPhotos: [],
  isSampleFallback: false,
  generatedAt: '',
  query: '',
  chips: {
    printReady: false,
    landscape: false,
    portrait: false,
    festival: false,
    allSeason: false,
  },
  genre: '',
  area: '',
  season: '',
  period: '',
  license: '',
  sort: 'featured',
  viewMode: 'landing', // 'landing' | 'grid' | 'spot' | 'area' | 'season' | 'period' | 'saved'
  visibleLimit: PAGE_SIZE,
  contextLabel: '',
  activePhotoId: null,
  lastFocusedEl: null,
  termsAgreed: false,
  activeHasStdUrl: false,
  activeHasHighUrl: false,
  savedIds: [],
  sharedKeepIds: null,
  bulkDownloading: false,
  bulkCancelRequested: false,
  heroSlides: [],
  heroIndex: 0,
  heroPaused: false,
  advancedFiltersOpen: false,
};

const els = {
  siteHeader: document.getElementById('siteHeader'),
  dataSourceBadge: document.getElementById('dataSourceBadge'),
  heroShowcase: document.getElementById('heroShowcase'),
  heroSlides: document.getElementById('heroSlides'),
  heroTags: document.getElementById('heroTags'),
  heroDots: document.getElementById('heroDots'),
  heroPauseBtn: document.getElementById('heroPauseBtn'),
  heroCaptionBtn: document.getElementById('heroCaptionBtn'),
  heroCaptionText: document.getElementById('heroCaptionText'),
  themeSelect: document.getElementById('themeSelect'),
  headerSavedBtn: document.getElementById('headerSavedBtn'),
  headerSavedCount: document.getElementById('headerSavedCount'),
  toggleFiltersBtn: document.getElementById('toggleFiltersBtn'),
  filterBadgeCount: document.getElementById('filterBadgeCount'),
  advancedFiltersPanel: document.getElementById('advancedFiltersPanel'),
  savedPanel: document.getElementById('savedPanel'),
  savedPanelTitle: document.getElementById('savedPanelTitle'),
  savedPanelCount: document.getElementById('savedPanelCount'),
  importSharedSavedBtn: document.getElementById('importSharedSavedBtn'),
  exitSharedSavedBtn: document.getElementById('exitSharedSavedBtn'),
  copySavedUrlBtn: document.getElementById('copySavedUrlBtn'),
  copySavedListBtn: document.getElementById('copySavedListBtn'),
  clearSavedBtn: document.getElementById('clearSavedBtn'),
  savedTermsBox: document.getElementById('savedTermsBox'),
  savedTermsCheck: document.getElementById('savedTermsCheck'),
  savedTermsHint: document.getElementById('savedTermsHint'),
  savedBulkBar: document.getElementById('savedBulkBar'),
  bulkDownloadStdBtn: document.getElementById('bulkDownloadStdBtn'),
  bulkDownloadHighBtn: document.getElementById('bulkDownloadHighBtn'),
  bulkDownloadCancelBtn: document.getElementById('bulkDownloadCancelBtn'),
  bulkDownloadStatus: document.getElementById('bulkDownloadStatus'),
  savedEmptyState: document.getElementById('savedEmptyState'),
  savedBrowseBtn: document.getElementById('savedBrowseBtn'),
  modalSaveBtn: document.getElementById('modalSaveBtn'),
  visibleCount: document.getElementById('visibleCount'),
  totalCount: document.getElementById('totalCount'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  quickChips: document.getElementById('quickChips'),
  genreSelect: document.getElementById('genreSelect'),
  areaSelect: document.getElementById('areaSelect'),
  seasonSelect: document.getElementById('seasonSelect'),
  periodSelect: document.getElementById('periodSelect'),
  licenseSelect: document.getElementById('licenseSelect'),
  sortSelect: document.getElementById('sortSelect'),
  statusNotice: document.getElementById('statusNotice'),
  activeFiltersBar: document.getElementById('activeFiltersBar'),
  viewSwitchBtns: document.querySelectorAll('.view-switch-btn'),
  gridContextBar: document.getElementById('gridContextBar'),
  backToLandingBtn: document.getElementById('backToLandingBtn'),
  gridContextLabel: document.getElementById('gridContextLabel'),
  photoGrid: document.getElementById('photoGrid'),
  loadMoreWrap: document.getElementById('loadMoreWrap'),
  paginationStatus: document.getElementById('paginationStatus'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  groupedGallery: document.getElementById('groupedGallery'),
  emptyState: document.getElementById('emptyState'),
  footerUpdatedAt: document.getElementById('footerUpdatedAt'),

  modal: document.getElementById('photoModal'),
  modalId: document.getElementById('modalId'),
  modalVersion: document.getElementById('modalVersion'),
  modalPeriodBadge: document.getElementById('modalPeriodBadge'),
  modalPrintBadge: document.getElementById('modalPrintBadge'),
  modalPrevBtn: document.getElementById('modalPrevBtn'),
  modalNextBtn: document.getElementById('modalNextBtn'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  modalImage: document.getElementById('modalImage'),
  modalCategoryLine: document.getElementById('modalCategoryLine'),
  modalTitle: document.getElementById('modalTitle'),
  modalSpotLine: document.getElementById('modalSpotLine'),
  modalPeriodNotice: document.getElementById('modalPeriodNotice'),
  modalResolution: document.getElementById('modalResolution'),
  modalOrientation: document.getElementById('modalOrientation'),
  modalDate: document.getElementById('modalDate'),
  modalSeason: document.getElementById('modalSeason'),
  modalTagsWrap: document.getElementById('modalTagsWrap'),
  modalTags: document.getElementById('modalTags'),
  modalCredit: document.getElementById('modalCredit'),
  copyCreditBtn: document.getElementById('copyCreditBtn'),
  modalLicenseCommercial: document.getElementById('modalLicenseCommercial'),
  modalLicenseEdit: document.getElementById('modalLicenseEdit'),
  modalLicenseCredit: document.getElementById('modalLicenseCredit'),
  modalLicenseNotice: document.getElementById('modalLicenseNotice'),
  downloadTermsBox: document.getElementById('downloadTermsBox'),
  downloadTermsCheck: document.getElementById('downloadTermsCheck'),
  downloadTermsHint: document.getElementById('downloadTermsHint'),
  downloadStdLink: document.getElementById('downloadStdLink'),
  downloadHighLink: document.getElementById('downloadHighLink'),
  stdImageSize: document.getElementById('stdImageSize'),
  highSizeRow: document.getElementById('highSizeRow'),
  highImageSize: document.getElementById('highImageSize'),
  stdFilename: document.getElementById('stdFilename'),
  highFilename: document.getElementById('highFilename'),
  highFilenameRow: document.getElementById('highFilenameRow'),
  highUnavailableNotice: document.getElementById('highUnavailableNotice'),
  highUnavailableId: document.getElementById('highUnavailableId'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
let heroTimer = null;

function resolveInitialTheme() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('theme');
    if (fromUrl && fromUrl in THEME_LABELS) return fromUrl;
  } catch {
    // ignore URL parse errors
  }
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && saved in THEME_LABELS) return saved;
  } catch {
    // ignore storage errors
  }
  return 'default';
}

function applyTheme(themeName, { persist = true, updateUrl = false, announce = false } = {}) {
  const validTheme = themeName in THEME_LABELS ? themeName : 'default';

  if (validTheme === 'default') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = validTheme;
  }

  if (els.themeSelect && els.themeSelect.value !== validTheme) {
    els.themeSelect.value = validTheme;
  }

  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, validTheme);
    } catch {
      // ignore storage errors
    }
  }

  if (updateUrl && window.history && typeof window.history.replaceState === 'function') {
    try {
      const url = new URL(window.location.href);
      if (validTheme === 'default') {
        url.searchParams.delete('theme');
      } else {
        url.searchParams.set('theme', validTheme);
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }

  if (announce) {
    showToast(`配色を「${THEME_LABELS[validTheme]}」に切り替えました`);
  }
}

function loadTermsConsent() {
  try {
    return window.sessionStorage.getItem(TERMS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveTermsConsent(agreed) {
  try {
    if (agreed) {
      window.sessionStorage.setItem(TERMS_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(TERMS_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function loadSavedIds() {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.map((id) => String(id || '').trim().padStart(3, '0')).filter(Boolean)));
  } catch {
    return [];
  }
}

function saveSavedIds() {
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(state.savedIds));
  } catch {
    // ignore storage errors
  }
}

function parseKeepIdsFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const keep = params.get('keep');
    if (!keep) return null;
    const ids = keep
      .split(/[,、\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s))
      .map((s) => s.padStart(3, '0'));
    const unique = Array.from(new Set(ids));
    return unique.length > 0 ? unique : null;
  } catch {
    return null;
  }
}

function clearKeepParamFromUrl() {
  if (window.history && typeof window.history.replaceState === 'function') {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('keep');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }
}

function isPhotoSaved(photoId) {
  return state.savedIds.includes(photoId);
}

function getActiveSavedPhotos() {
  const targetIds = state.sharedKeepIds || state.savedIds;
  const byId = new Map(state.allPublicPhotos.map((p) => [p.id, p]));
  return targetIds.map((id) => byId.get(id)).filter(Boolean);
}

function syncSavedCountersUI() {
  const myCount = state.savedIds.length;
  const displayCount = state.sharedKeepIds ? getActiveSavedPhotos().length : myCount;

  if (els.headerSavedCount) {
    els.headerSavedCount.textContent = String(displayCount);
    els.headerSavedCount.classList.toggle('has-items', displayCount > 0);
  }
  if (els.headerSavedBtn) {
    els.headerSavedBtn.setAttribute('aria-pressed', String(state.viewMode === 'saved'));
  }

  // モーダル内の保存ボタンも同期
  if (els.modalSaveBtn && state.activePhotoId) {
    const saved = isPhotoSaved(state.activePhotoId);
    els.modalSaveBtn.setAttribute('aria-pressed', String(saved));
    els.modalSaveBtn.textContent = saved ? '★ 後で見る済' : '☆ 後で見る';
  }
}

function toggleSavedPhoto(photoId) {
  const idx = state.savedIds.indexOf(photoId);
  let added = false;
  if (idx === -1) {
    state.savedIds.push(photoId);
    added = true;
  } else {
    state.savedIds.splice(idx, 1);
  }
  saveSavedIds();
  syncSavedCountersUI();

  // 表示中のカードボタン状態を即時更新
  document.querySelectorAll(`.card-save-btn[data-photo-id="${photoId}"]`).forEach((btn) => {
    btn.setAttribute('aria-pressed', String(added));
    btn.textContent = added ? '★ 後で見る済' : '☆ 後で見る';
    btn.setAttribute('aria-label', added ? `写真 #${photoId} を後で見るから外す` : `写真 #${photoId} を後で見るに追加`);
  });

  if (state.viewMode === 'saved' && !state.sharedKeepIds) {
    renderGallery();
  }

  showToast(added ? `#${photoId} を「後で見る」に追加しました` : `#${photoId} を「後で見る」から外しました`);
}

function syncDownloadConsentUI() {
  if (els.downloadTermsCheck) {
    els.downloadTermsCheck.checked = state.termsAgreed;
  }
  if (els.downloadTermsHint) {
    els.downloadTermsHint.hidden = state.termsAgreed;
  }
  if (els.downloadTermsBox) {
    els.downloadTermsBox.classList.toggle('is-agreed', state.termsAgreed);
  }

  if (els.savedTermsCheck) {
    els.savedTermsCheck.checked = state.termsAgreed;
  }
  if (els.savedTermsHint) {
    els.savedTermsHint.hidden = state.termsAgreed;
  }
  if (els.savedTermsBox) {
    els.savedTermsBox.classList.toggle('is-agreed', state.termsAgreed);
  }

  if (state.termsAgreed && state.activeHasStdUrl) {
    els.downloadStdLink.removeAttribute('aria-disabled');
  } else {
    els.downloadStdLink.setAttribute('aria-disabled', 'true');
  }

  if (state.termsAgreed && state.activeHasHighUrl) {
    els.downloadHighLink.removeAttribute('aria-disabled');
  } else {
    els.downloadHighLink.setAttribute('aria-disabled', 'true');
  }

  // 後で見る一覧の個別DLボタンも即時同期
  document.querySelectorAll('.card-saved-dl-btn').forEach((link) => {
    const hasUrl = link.dataset.hasUrl === 'true';
    if (state.termsAgreed && hasUrl) {
      link.removeAttribute('aria-disabled');
    } else {
      link.setAttribute('aria-disabled', 'true');
    }
  });

  syncBulkDownloadControls();
}

function getSavedDownloadTargets(variant) {
  const photos = getActiveSavedPhotos();
  const targets = [];
  for (const photo of photos) {
    const rawUrl = variant === 'hi' ? photo.driveHighUrl : photo.driveNormalUrl;
    const dlUrl = resolveDownloadUrl(rawUrl);
    if (!dlUrl) continue;
    targets.push({
      id: photo.id,
      title: photo.title,
      url: dlUrl,
      rawUrl,
      filename: buildRecommendedFilename(photo, variant),
    });
  }
  return targets;
}

function syncBulkDownloadControls() {
  if (!els.savedBulkBar) return;

  const stdTargets = getSavedDownloadTargets('std');
  const highTargets = getSavedDownloadTargets('hi');

  if (els.bulkDownloadStdBtn) {
    els.bulkDownloadStdBtn.textContent = `標準サイズを順次ダウンロード（${stdTargets.length}件）`;
    const canRunStd = state.termsAgreed && stdTargets.length > 0 && !state.bulkDownloading;
    els.bulkDownloadStdBtn.disabled = !canRunStd;
  }

  if (els.bulkDownloadHighBtn) {
    els.bulkDownloadHighBtn.textContent = `高解像度版を順次ダウンロード（${highTargets.length}件）`;
    const canRunHigh = state.termsAgreed && highTargets.length > 0 && !state.bulkDownloading;
    els.bulkDownloadHighBtn.disabled = !canRunHigh;
  }

  if (els.bulkDownloadCancelBtn) {
    els.bulkDownloadCancelBtn.hidden = !state.bulkDownloading;
  }
}

function triggerSingleFileDownload(target) {
  // Google Drive 共有ファイルは隠し iframe で発火し、新規タブ乱立・ポップアップブロックを回避する
  if (extractDriveFileId(target.rawUrl)) {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.src = target.url;
    document.body.appendChild(iframe);
    setTimeout(() => {
      iframe.remove();
    }, 30000);
    return;
  }

  // 同一オリジン（サンプル画像等）は <a download> で確実に保存
  const a = document.createElement('a');
  a.href = target.url;
  a.download = target.filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSequentialBulkDownload(variant) {
  if (state.bulkDownloading) return;
  if (!state.termsAgreed) {
    showToast('ダウンロード前に上の利用条件チェックを入れてください');
    if (els.savedTermsCheck) els.savedTermsCheck.focus();
    return;
  }

  const targets = getSavedDownloadTargets(variant);
  if (targets.length === 0) {
    showToast(variant === 'hi' ? '高解像度版が登録されている素材がありません' : 'ダウンロード対象の素材がありません');
    return;
  }

  const label = variant === 'hi' ? '高解像度版' : '標準サイズ';
  state.bulkDownloading = true;
  state.bulkCancelRequested = false;
  syncBulkDownloadControls();

  if (els.bulkDownloadStatus) {
    els.bulkDownloadStatus.hidden = false;
  }

  let startedCount = 0;
  try {
    for (let i = 0; i < targets.length; i++) {
      if (state.bulkCancelRequested) break;
      const target = targets[i];
      if (els.bulkDownloadStatus) {
        els.bulkDownloadStatus.textContent = `${label}を順次ダウンロード中… ${i + 1} / ${targets.length} 件（#${target.id} ${target.title}）`;
      }
      triggerSingleFileDownload(target);
      startedCount++;
      if (i < targets.length - 1) {
        await waitMs(BULK_DOWNLOAD_INTERVAL_MS);
      }
    }

    if (els.bulkDownloadStatus) {
      if (state.bulkCancelRequested) {
        els.bulkDownloadStatus.textContent = `順次ダウンロードを中止しました（${startedCount} / ${targets.length} 件を開始済み）。`;
      } else {
        const extraNote =
          targets.length > 12
            ? ' 件数が多いため一部がブラウザで止まった場合は、下の各カードから個別ダウンロードしてください。'
            : '';
        els.bulkDownloadStatus.textContent = `${label} ${startedCount} 件のダウンロードを開始しました。${extraNote}`;
      }
    }
  } finally {
    state.bulkDownloading = false;
    state.bulkCancelRequested = false;
    syncBulkDownloadControls();
  }
}

/**
 * 文字列リスト（配列またはカンマ・読点区切り文字列）を正規化する
 */
function parseStringList(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? '').trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,、\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Google Drive URLからファイルIDを抽出（通常URLの場合は null）
 */
function extractDriveFileId(url) {
  if (!url || typeof url !== 'string') return null;
  const matchFile = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFile) return matchFile[1];
  const matchParam = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (matchParam) return matchParam[1];
  return null;
}

function resolvePreviewUrl(url) {
  const driveId = extractDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
  }
  return url || '';
}

function resolveHeroImageUrl(photo) {
  const sourceUrl = photo.driveHighUrl || photo.driveNormalUrl;
  const driveId = extractDriveFileId(sourceUrl);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w2400`;
  }
  return sourceUrl || '';
}

function resolveDownloadUrl(url) {
  const driveId = extractDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/uc?export=download&id=${driveId}`;
  }
  return url || '';
}

function inferExtension(url, fallback = 'jpg') {
  if (!url) return fallback;
  if (extractDriveFileId(url)) return fallback;
  const clean = url.split('?')[0].split('#')[0];
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : fallback;
}

function sanitizeFilenameSegment(text, fallback = 'photo') {
  const cleaned = String(text ?? '')
    .trim()
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '')
    .replace(/[\s　]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

function buildRecommendedFilename(photo, variant) {
  const titlePart = sanitizeFilenameSegment(photo.title || photo.spot, 'photo');
  const targetUrl = variant === 'hi' ? photo.driveHighUrl : photo.driveNormalUrl;
  const ext = photo.ext || inferExtension(targetUrl, 'jpg');
  return `${photo.id}_${titlePart}_${variant}.${ext}`;
}

function formatFileBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n >= 1024 * 1024) {
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(n / 1024)).toLocaleString()} KB`;
}

/**
 * 通常版（std）・高解像度版（hi）それぞれの画像サイズ表記を返す。
 * JSON に実測値（stdWidth/stdHeight 等）があれば優先し、未登録時は原本解像度と
 * GAS 派生生成ルール（長辺 1800px）から算出して表示する。
 */
function formatVariantImageSize(photo, variant) {
  if (variant === 'std') {
    let dimText = '';
    if (photo.stdWidth > 0 && photo.stdHeight > 0) {
      dimText = `${photo.stdWidth.toLocaleString()} × ${photo.stdHeight.toLocaleString()} px`;
    } else if (photo.width > 0 && photo.height > 0) {
      const longSide = Math.max(photo.width, photo.height);
      if (longSide > STD_LONG_SIDE_PX) {
        const scale = STD_LONG_SIDE_PX / longSide;
        const estW = Math.round(photo.width * scale);
        const estH = Math.round(photo.height * scale);
        dimText = `約 ${estW.toLocaleString()} × ${estH.toLocaleString()} px`;
      } else {
        dimText = `${photo.width.toLocaleString()} × ${photo.height.toLocaleString()} px`;
      }
    } else {
      dimText = `長辺 ${STD_LONG_SIDE_PX.toLocaleString()} px 相当`;
    }
    const bytesText = formatFileBytes(photo.stdBytes);
    return bytesText ? `${dimText}（${bytesText}）` : dimText;
  }

  const w = photo.highWidth > 0 ? photo.highWidth : photo.width;
  const h = photo.highHeight > 0 ? photo.highHeight : photo.height;
  const dimText = w > 0 && h > 0 ? `${w.toLocaleString()} × ${h.toLocaleString()} px` : '解像度未登録';
  const bytesText = formatFileBytes(photo.highBytes);
  return bytesText ? `${dimText}（${bytesText}）` : dimText;
}

/**
 * 撮影日（date: "YYYY-MM" / "YYYY-MM-DD" / "YYYY" 等）から
 * 令和6年能登半島地震（2024年1月1日）以前・以降を自動判定する。
 * @param {string} dateStr
 * @return {'after' | 'before' | 'unknown'}
 */
function classifyEarthquakePeriod(dateStr) {
  const raw = String(dateStr ?? '').trim();
  if (!raw) return 'unknown';

  const match = raw.match(/^(\d{4})(?:[-/.年](\d{1,2}))?(?:[-/.月](\d{1,2}))?/);
  if (!match) return 'unknown';

  const year = Number(match[1]);
  const month = match[2] !== undefined ? Number(match[2]) : null;
  const day = match[3] !== undefined ? Number(match[3]) : null;

  if (!Number.isFinite(year) || year < 1900 || year > 2100) return 'unknown';
  if (month !== null && (month < 1 || month > 12)) return 'unknown';
  if (day !== null && (day < 1 || day > 31)) return 'unknown';

  return year < EARTHQUAKE_CUTOFF_YEAR ? 'before' : 'after';
}

/**
 * 1レコードを正規化する。
 * 重要：status === "公開" 以外は除外し、memo（内部メモ）はここで完全に破棄する。
 */
function normalizePhotoRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (String(raw.status ?? '').trim() !== '公開') return null;

  const id = String(raw.id ?? '').trim().padStart(3, '0');
  const width = Number(raw.width) || 0;
  const height = Number(raw.height) || 0;

  let orientation = String(raw.orientation ?? '').trim();
  if (!['landscape', 'portrait', 'square'].includes(orientation)) {
    if (width > 0 && height > 0) {
      if (Math.abs(width - height) / Math.max(width, height) < 0.05) {
        orientation = 'square';
      } else {
        orientation = width > height ? 'landscape' : 'portrait';
      }
    } else {
      orientation = 'landscape';
    }
  }

  const driveNormalUrl = String(raw.driveNormalUrl ?? '').trim();
  const driveHighUrl = String(raw.driveHighUrl ?? '').trim();
  const longSide = Math.max(width, height);
  const printReady =
    typeof raw.printReady === 'boolean'
      ? raw.printReady && Boolean(driveHighUrl)
      : longSide >= 3000 && Boolean(driveHighUrl);

  const tags = parseStringList(raw.tags);
  const aliasesList = parseStringList(raw.aliases);

  const rankNum =
    raw.featuredRank === '' || raw.featuredRank === null || raw.featuredRank === undefined
      ? null
      : Number(raw.featuredRank);

  const date = String(raw.date ?? '').trim();
  const period = classifyEarthquakePeriod(date);

  // memo は意図的にコピーしない（DOM・検索対象・メモリ上の公開モデルから完全除外）
  const normalized = {
    id,
    title: String(raw.title ?? '').trim() || `写真 #${id}`,
    genre: String(raw.genre ?? '').trim(),
    area: String(raw.area ?? '').trim(),
    spot: String(raw.spot ?? '').trim(),
    event: String(raw.event ?? '').trim(),
    season: String(raw.season ?? '').trim() || '通年',
    tags,
    aliases: aliasesList,
    credit: String(raw.credit ?? '').trim(),
    license_commercial: String(raw.license_commercial ?? '要確認').trim(),
    license_edit: String(raw.license_edit ?? '要確認').trim(),
    license_credit: String(raw.license_credit ?? '要確認').trim(),
    featuredRank: Number.isFinite(rankNum) ? rankNum : null,
    date,
    period,
    width,
    height,
    stdWidth: Number(raw.stdWidth) || 0,
    stdHeight: Number(raw.stdHeight) || 0,
    stdBytes: Number(raw.stdBytes ?? raw.stdFileSize) || 0,
    highWidth: Number(raw.highWidth) || 0,
    highHeight: Number(raw.highHeight) || 0,
    highBytes: Number(raw.highBytes ?? raw.highFileSize) || 0,
    orientation,
    printReady,
    driveNormalUrl,
    driveHighUrl,
    version: String(raw.version ?? 'v1').trim() || 'v1',
    areaSlug: raw.areaSlug ? String(raw.areaSlug).trim() : '',
    spotSlug: raw.spotSlug ? String(raw.spotSlug).trim() : '',
    ext: raw.ext ? String(raw.ext).trim() : '',
  };

  // インクリメンタル検索用インデックス（memoは含めない）
  normalized._searchText = [
    normalized.id,
    `#${normalized.id}`,
    normalized.title,
    normalized.spot,
    normalized.event,
    normalized.area,
    normalized.genre,
    normalized.date,
    normalized.period !== 'unknown' ? PERIOD_META[normalized.period].shortLabel : '',
    ...normalized.tags,
    ...normalized.aliases,
  ]
    .join(' ')
    .toLowerCase();

  return normalized;
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function loadPhotosData() {
  try {
    const payload = await fetchJson(PRIMARY_DATA_URL);
    const list = Array.isArray(payload) ? payload : payload?.photos;
    if (Array.isArray(list) && list.length > 0) {
      return {
        photos: list,
        generatedAt: payload?.generatedAt || '',
        isSampleFallback: false,
      };
    }
    throw new Error('photos.json is empty');
  } catch {
    const samplePayload = await fetchJson(FALLBACK_DATA_URL);
    const sampleList = Array.isArray(samplePayload) ? samplePayload : samplePayload?.photos || [];
    return {
      photos: sampleList,
      generatedAt: samplePayload?.generatedAt || '',
      isSampleFallback: true,
    };
  }
}

function populateSelectOptions(selectEl, values, preferredOrder = []) {
  const unique = Array.from(new Set(values.filter(Boolean)));
  unique.sort((a, b) => {
    const ia = preferredOrder.indexOf(a);
    const ib = preferredOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, 'ja');
  });

  selectEl.innerHTML = '<option value="">すべて</option>';
  for (const val of unique) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = val;
    selectEl.appendChild(opt);
  }
}

function hasSearchOrFilter() {
  return (
    Boolean(state.query.trim()) ||
    Object.values(state.chips).some(Boolean) ||
    Boolean(state.genre) ||
    Boolean(state.area) ||
    Boolean(state.season) ||
    Boolean(state.period) ||
    Boolean(state.license)
  );
}

function hasActiveFilters() {
  return hasSearchOrFilter() || state.sort !== 'featured' || state.viewMode !== 'landing';
}

function compareIdDesc(a, b) {
  const na = Number(a.id);
  const nb = Number(b.id);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
    return nb - na;
  }
  return b.id.localeCompare(a.id);
}

function compareIdAsc(a, b) {
  return compareIdDesc(b, a);
}

function filterAndSortPhotos() {
  const tokens = state.query
    .trim()
    .toLowerCase()
    .split(/[\s　]+/)
    .filter(Boolean);

  const filtered = state.allPublicPhotos.filter((photo) => {
    if (tokens.length > 0 && !tokens.every((t) => photo._searchText.includes(t))) {
      return false;
    }

    if (state.chips.printReady && !photo.printReady) return false;
    if (state.chips.landscape && photo.orientation !== 'landscape') return false;
    if (state.chips.portrait && photo.orientation !== 'portrait') return false;
    if (state.chips.festival && photo.genre !== '祭り・イベント') return false;
    if (state.chips.allSeason && photo.season !== '通年') return false;

    if (state.genre && photo.genre !== state.genre) return false;
    if (state.area && photo.area !== state.area) return false;
    if (state.season && photo.season !== state.season) return false;
    if (state.period && photo.period !== state.period) return false;

    if (state.license === 'commercial_ok' && photo.license_commercial !== '可') {
      return false;
    }
    if (
      state.license === 'commercial_edit_ok' &&
      (photo.license_commercial !== '可' || photo.license_edit !== '可')
    ) {
      return false;
    }
    if (
      state.license === 'all_ok' &&
      (photo.license_commercial !== '可' ||
        photo.license_edit !== '可' ||
        photo.license_credit !== '可')
    ) {
      return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (state.sort === 'newest') {
      return compareIdDesc(a, b);
    }
    if (state.sort === 'date_desc') {
      const cmp = (b.date || '').localeCompare(a.date || '');
      return cmp !== 0 ? cmp : compareIdDesc(a, b);
    }
    if (state.sort === 'id_asc') {
      return compareIdAsc(a, b);
    }
    // featured: featuredRank 昇順（未設定は後ろ）、未設定同士・同順位は新着（ID 降順）が上
    const ra = a.featuredRank ?? Number.POSITIVE_INFINITY;
    const rb = b.featuredRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return compareIdDesc(a, b);
  });

  state.filteredPhotos = filtered;
}

function createPhotoCard(photo, { showDirectDownload = false } = {}) {
  const article = document.createElement('article');
  article.className = 'photo-card';
  article.dataset.photoId = photo.id;
  article.dataset.orientation = photo.orientation;

  const headVisual = document.createElement('div');
  headVisual.className = 'card-head-visual';

  const mediaTrigger = document.createElement('button');
  mediaTrigger.type = 'button';
  mediaTrigger.className = 'card-media-trigger';
  mediaTrigger.setAttribute('aria-label', `${photo.title}（ID ${photo.id}）の詳細を開く`);
  mediaTrigger.addEventListener('click', () => openModal(photo.id, mediaTrigger));

  const media = document.createElement('div');
  media.className = 'card-media';
  media.dataset.orientation = photo.orientation;

  const img = document.createElement('img');
  img.className = 'card-img';
  img.src = resolvePreviewUrl(photo.driveNormalUrl);
  img.alt = photo.title;
  img.loading = 'lazy';
  img.decoding = 'async';

  const overlay = document.createElement('div');
  overlay.className = 'card-overlay-badges';

  const idBadge = document.createElement('span');
  idBadge.className = 'card-id-badge';
  idBadge.textContent = `#${photo.id}`;
  overlay.appendChild(idBadge);

  const rightBadges = document.createElement('div');
  rightBadges.className = 'card-badge-stack';

  if (photo.featuredRank !== null && photo.featuredRank >= 1 && photo.featuredRank <= 4) {
    const pickBadge = document.createElement('span');
    pickBadge.className = 'pick-badge';
    pickBadge.textContent = `おすすめ #${photo.featuredRank}`;
    rightBadges.appendChild(pickBadge);
  }

  if (photo.printReady) {
    const printBadge = document.createElement('span');
    printBadge.className = 'print-badge';
    printBadge.textContent = '印刷可';
    rightBadges.appendChild(printBadge);
  }

  if (rightBadges.childElementCount > 0) {
    overlay.appendChild(rightBadges);
  }

  media.append(img, overlay);
  mediaTrigger.appendChild(media);

  const saved = isPhotoSaved(photo.id);
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'card-save-btn';
  saveBtn.dataset.photoId = photo.id;
  saveBtn.setAttribute('aria-pressed', String(saved));
  saveBtn.setAttribute('aria-label', saved ? `写真 #${photo.id} を後で見るから外す` : `写真 #${photo.id} を後で見るに追加`);
  saveBtn.textContent = saved ? '★ 後で見る済' : '☆ 後で見る';
  saveBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSavedPhoto(photo.id);
  });

  headVisual.append(mediaTrigger, saveBtn);

  const bodyTrigger = document.createElement('button');
  bodyTrigger.type = 'button';
  bodyTrigger.className = 'card-body-trigger';
  bodyTrigger.setAttribute('aria-label', `${photo.title}（ID ${photo.id}）の詳細を開く`);
  bodyTrigger.addEventListener('click', () => openModal(photo.id, bodyTrigger));

  const body = document.createElement('div');
  body.className = 'card-body';

  const tagsRow = document.createElement('div');
  tagsRow.className = 'card-tags-row';

  if (photo.area) {
    const areaPill = document.createElement('span');
    areaPill.className = 'meta-pill meta-pill-accent';
    areaPill.textContent = photo.area;
    tagsRow.appendChild(areaPill);
  }

  if (photo.season) {
    const seasonPill = document.createElement('span');
    seasonPill.className = 'meta-pill';
    seasonPill.textContent = photo.season;
    tagsRow.appendChild(seasonPill);
  }

  if (photo.genre) {
    const genrePill = document.createElement('span');
    genrePill.className = 'meta-pill';
    genrePill.textContent = photo.genre;
    tagsRow.appendChild(genrePill);
  }

  if (photo.period === 'after' || photo.period === 'before') {
    const periodPill = document.createElement('span');
    periodPill.className = `meta-pill meta-pill-period-${photo.period}`;
    periodPill.textContent = PERIOD_META[photo.period].shortLabel;
    tagsRow.appendChild(periodPill);
  }

  const titleEl = document.createElement('h2');
  titleEl.className = 'card-title';
  titleEl.textContent = photo.title;

  const subEl = document.createElement('p');
  subEl.className = 'card-sub';

  const spotSpan = document.createElement('span');
  spotSpan.className = 'card-spot';
  spotSpan.textContent = photo.spot || photo.event || '';

  const resSpan = document.createElement('span');
  resSpan.className = 'card-res';
  resSpan.textContent =
    photo.width && photo.height ? `${photo.width}×${photo.height}` : '';

  subEl.append(spotSpan, resSpan);
  body.append(tagsRow, titleEl, subEl);
  bodyTrigger.appendChild(body);
  article.append(headVisual, bodyTrigger);

  if (showDirectDownload) {
    const dlBox = document.createElement('div');
    dlBox.className = 'card-saved-dl';

    // 標準サイズ（std）行
    const stdUrl = resolveDownloadUrl(photo.driveNormalUrl);
    const stdName = buildRecommendedFilename(photo, 'std');
    const stdRow = document.createElement('div');
    stdRow.className = 'card-saved-dl-row';

    const stdMeta = document.createElement('div');
    stdMeta.className = 'card-saved-dl-meta';
    const stdTier = document.createElement('span');
    stdTier.className = 'card-saved-dl-tier';
    stdTier.textContent = '標準サイズ（std）';
    const stdSize = document.createElement('span');
    stdSize.className = 'card-saved-dl-size';
    stdSize.textContent = formatVariantImageSize(photo, 'std');
    stdMeta.append(stdTier, stdSize);

    const stdLink = document.createElement('a');
    stdLink.className = 'btn btn-secondary card-saved-dl-btn';
    stdLink.textContent = '標準 DL';
    stdLink.href = stdUrl || '#';
    stdLink.target = '_blank';
    stdLink.rel = 'noopener noreferrer';
    stdLink.dataset.hasUrl = String(Boolean(stdUrl));
    if (stdUrl) {
      stdLink.setAttribute('download', stdName);
    }
    if (!(state.termsAgreed && stdUrl)) {
      stdLink.setAttribute('aria-disabled', 'true');
    }
    stdLink.addEventListener('click', (e) => {
      if (!state.termsAgreed) {
        e.preventDefault();
        showToast('ダウンロード前に上の利用条件チェックを入れてください');
        if (els.savedTermsCheck) els.savedTermsCheck.focus();
      }
    });
    stdRow.append(stdMeta, stdLink);
    dlBox.appendChild(stdRow);

    // 高解像度版（hi）行
    const hiRow = document.createElement('div');
    hiRow.className = 'card-saved-dl-row';
    const hiMeta = document.createElement('div');
    hiMeta.className = 'card-saved-dl-meta';
    const hiTier = document.createElement('span');
    hiTier.className = 'card-saved-dl-tier';
    hiTier.textContent = '高解像度版（hi）';
    hiMeta.appendChild(hiTier);

    if (photo.driveHighUrl) {
      const hiUrl = resolveDownloadUrl(photo.driveHighUrl);
      const hiName = buildRecommendedFilename(photo, 'hi');
      const hiSize = document.createElement('span');
      hiSize.className = 'card-saved-dl-size';
      hiSize.textContent = formatVariantImageSize(photo, 'hi');
      hiMeta.appendChild(hiSize);

      const hiLink = document.createElement('a');
      hiLink.className = 'btn btn-primary card-saved-dl-btn';
      hiLink.textContent = '高解像度 DL';
      hiLink.href = hiUrl || '#';
      hiLink.target = '_blank';
      hiLink.rel = 'noopener noreferrer';
      hiLink.dataset.hasUrl = String(Boolean(hiUrl));
      if (hiUrl) {
        hiLink.setAttribute('download', hiName);
      }
      if (!(state.termsAgreed && hiUrl)) {
        hiLink.setAttribute('aria-disabled', 'true');
      }
      hiLink.addEventListener('click', (e) => {
        if (!state.termsAgreed) {
          e.preventDefault();
          showToast('ダウンロード前に上の利用条件チェックを入れてください');
          if (els.savedTermsCheck) els.savedTermsCheck.focus();
        }
      });
      hiRow.append(hiMeta, hiLink);
    } else {
      const unavail = document.createElement('span');
      unavail.className = 'card-saved-dl-unavail';
      unavail.textContent = '未登録';
      hiRow.append(hiMeta, unavail);
    }
    dlBox.appendChild(hiRow);

    article.appendChild(dlBox);
  }

  return article;
}

const CHIP_LABELS = {
  printReady: '印刷可（高解像度）',
  landscape: '横長',
  portrait: '縦長',
  festival: '祭り・イベント',
  allSeason: '通年',
};

const LICENSE_FILTER_LABELS = {
  commercial_ok: '商用利用：可',
  commercial_edit_ok: '商用・加工ともに可',
  all_ok: '商用・加工・クレジット全て可',
};

function syncChipButtons() {
  els.quickChips.querySelectorAll('.chip').forEach((btn) => {
    const k = btn.dataset.chip;
    btn.setAttribute('aria-pressed', String(Boolean(state.chips[k])));
  });
}

function renderActiveFilters() {
  const pills = [];
  if (state.query.trim()) {
    pills.push({
      label: `検索: ${state.query.trim()}`,
      clear: () => {
        state.query = '';
        els.searchInput.value = '';
      },
    });
  }
  for (const [key, active] of Object.entries(state.chips)) {
    if (active) {
      pills.push({
        label: CHIP_LABELS[key] || key,
        clear: () => {
          state.chips[key] = false;
          syncChipButtons();
        },
      });
    }
  }
  if (state.genre) {
    pills.push({
      label: `ジャンル: ${state.genre}`,
      clear: () => {
        state.genre = '';
        els.genreSelect.value = '';
      },
    });
  }
  if (state.area) {
    pills.push({
      label: `エリア: ${state.area}`,
      clear: () => {
        state.area = '';
        els.areaSelect.value = '';
      },
    });
  }
  if (state.season) {
    pills.push({
      label: `季節: ${state.season}`,
      clear: () => {
        state.season = '';
        els.seasonSelect.value = '';
      },
    });
  }
  if (state.period) {
    pills.push({
      label: `撮影時期: ${PERIOD_META[state.period]?.filterLabel || state.period}`,
      clear: () => {
        state.period = '';
        els.periodSelect.value = '';
      },
    });
  }
  if (state.license) {
    pills.push({
      label: LICENSE_FILTER_LABELS[state.license] || state.license,
      clear: () => {
        state.license = '';
        els.licenseSelect.value = '';
      },
    });
  }

  els.activeFiltersBar.innerHTML = '';
  if (pills.length === 0) {
    els.activeFiltersBar.hidden = true;
    return;
  }

  els.activeFiltersBar.hidden = false;
  const heading = document.createElement('span');
  heading.className = 'active-filters-label';
  heading.textContent = '適用中';
  els.activeFiltersBar.appendChild(heading);

  for (const pill of pills) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'active-filter-pill';
    btn.setAttribute('aria-label', `${pill.label} の絞り込みを解除`);
    btn.innerHTML = `<span></span><span class="active-filter-remove" aria-hidden="true">&times;</span>`;
    btn.firstChild.textContent = pill.label;
    btn.addEventListener('click', () => {
      pill.clear();
      renderGallery();
    });
    els.activeFiltersBar.appendChild(btn);
  }
}

function groupPhotosBy(photos, field, preferredOrder = []) {
  const map = new Map();
  for (const photo of photos) {
    const key = photo[field] || '未分類';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(photo);
  }
  const entries = Array.from(map.entries());
  entries.sort(([ka, la], [kb, lb]) => {
    const ia = preferredOrder.indexOf(ka);
    const ib = preferredOrder.indexOf(kb);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    if (lb.length !== la.length) return lb.length - la.length;
    return ka.localeCompare(kb, 'ja');
  });
  return entries;
}

function syncViewSwitchButtons() {
  els.viewSwitchBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === state.viewMode));
  });
  if (els.headerSavedBtn) {
    els.headerSavedBtn.setAttribute('aria-pressed', String(state.viewMode === 'saved'));
  }
}

/**
 * 各カテゴリのランディング1行棚用並び替え：
 * featuredRank が 1〜4 の推し写真を最優先（1→2→3→4）、残りは featuredRank 5以上→新着（ID降順）
 */
function sortForCategoryShelf(items) {
  return [...items].sort((a, b) => {
    const aPick = a.featuredRank !== null && a.featuredRank >= 1 && a.featuredRank <= 4 ? a.featuredRank : 999;
    const bPick = b.featuredRank !== null && b.featuredRank >= 1 && b.featuredRank <= 4 ? b.featuredRank : 999;
    if (aPick !== bPick) return aPick - bPick;
    const ra = a.featuredRank ?? Number.POSITIVE_INFINITY;
    const rb = b.featuredRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return compareIdDesc(a, b);
  });
}

function openCategoryList(mode, groupName) {
  if (mode === 'newest') {
    state.sort = 'newest';
    els.sortSelect.value = 'newest';
    state.contextLabel = '新着写真（すべて）';
  } else if (mode === 'area' && groupName !== '未分類') {
    state.area = groupName;
    els.areaSelect.value = groupName;
    state.contextLabel = `エリア：${groupName}`;
  } else if (mode === 'season' && groupName !== '未分類') {
    state.season = groupName;
    els.seasonSelect.value = groupName;
    state.contextLabel = `季節：${groupName}`;
  } else if (mode === 'period' && groupName in PERIOD_META) {
    state.period = groupName;
    els.periodSelect.value = groupName;
    state.contextLabel = `撮影時期：${PERIOD_META[groupName].groupTitle}`;
  } else if (mode === 'genre' && groupName !== '未分類') {
    state.genre = groupName;
    els.genreSelect.value = groupName;
    state.contextLabel = `ジャンル：${groupName}`;
  } else if (mode === 'spot' && groupName !== '未分類') {
    state.query = groupName;
    els.searchInput.value = groupName;
    state.contextLabel = `スポット：${groupName}`;
  } else {
    state.contextLabel = 'すべての写真';
  }

  state.viewMode = 'grid';
  state.visibleLimit = PAGE_SIZE;
  syncViewSwitchButtons();
  renderGallery();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function createShelfSection({ kicker, title, items, allCount, onViewAll }) {
  const section = document.createElement('section');
  section.className = 'group-section';

  const header = document.createElement('div');
  header.className = 'group-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'group-title-wrap';

  if (kicker) {
    const kickerEl = document.createElement('span');
    kickerEl.className = 'group-kicker';
    kickerEl.textContent = kicker;
    titleWrap.appendChild(kickerEl);
  }

  const h2 = document.createElement('h2');
  h2.className = 'group-title';
  h2.textContent = title;

  const count = document.createElement('span');
  count.className = 'group-count';
  count.textContent = `全 ${allCount} 件`;

  titleWrap.append(h2, count);

  const actions = document.createElement('div');
  actions.className = 'group-header-actions';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'group-all-btn';
  allBtn.textContent = `すべての写真を閲覧する（${allCount}件） →`;
  allBtn.addEventListener('click', onViewAll);
  actions.appendChild(allBtn);

  header.append(titleWrap, actions);

  const row = document.createElement('div');
  row.className = 'photo-shelf-row';
  const previewItems = items.slice(0, SHELF_PREVIEW_COUNT);
  for (const photo of previewItems) {
    row.appendChild(createPhotoCard(photo));
  }

  section.append(header, row);
  return { section, previewItems };
}

function countAdvancedFilters() {
  let count = 0;
  for (const active of Object.values(state.chips)) {
    if (active) count++;
  }
  if (state.genre) count++;
  if (state.area) count++;
  if (state.season) count++;
  if (state.period) count++;
  if (state.license) count++;
  return count;
}

function syncAdvancedFilterToggleUI() {
  const count = countAdvancedFilters();
  if (els.toggleFiltersBtn) {
    els.toggleFiltersBtn.setAttribute('aria-expanded', String(state.advancedFiltersOpen));
    els.toggleFiltersBtn.classList.toggle('has-active', count > 0);
  }
  if (els.filterBadgeCount) {
    els.filterBadgeCount.textContent = String(count);
    els.filterBadgeCount.hidden = count === 0;
  }
  if (els.advancedFiltersPanel) {
    els.advancedFiltersPanel.hidden = !state.advancedFiltersOpen;
  }
}

function renderGallery() {
  filterAndSortPhotos();
  renderActiveFilters();
  syncSavedCountersUI();
  syncAdvancedFilterToggleUI();
  updateHeroVisibility();

  els.totalCount.textContent = String(state.allPublicPhotos.length);
  const filtersActive = hasActiveFilters();
  els.resetFiltersBtn.hidden = !filtersActive;
  els.resetFiltersBtn.disabled = !filtersActive;
  els.clearSearchBtn.hidden = !state.query;

  els.photoGrid.innerHTML = '';
  els.groupedGallery.innerHTML = '';
  els.savedPanel.hidden = true;
  els.savedEmptyState.hidden = true;

  // 0. 後で見るリスト（候補比較＆一覧からの直接個別DL）
  if (state.viewMode === 'saved') {
    const savedPhotos = getActiveSavedPhotos();
    els.visibleCount.textContent = String(savedPhotos.length);
    els.emptyState.hidden = true;
    els.groupedGallery.hidden = true;
    els.loadMoreWrap.hidden = true;
    els.gridContextBar.hidden = true;

    const isShared = Boolean(state.sharedKeepIds);
    els.savedPanel.hidden = false;
    els.savedPanelTitle.textContent = isShared ? '共有された候補リスト' : '後で見るリスト';
    els.savedPanelCount.textContent = `${savedPhotos.length}件`;
    els.importSharedSavedBtn.hidden = !isShared || savedPhotos.length === 0;
    els.exitSharedSavedBtn.hidden = !isShared;
    els.clearSavedBtn.hidden = isShared || savedPhotos.length === 0;
    els.copySavedUrlBtn.disabled = savedPhotos.length === 0;
    els.copySavedListBtn.disabled = savedPhotos.length === 0;

    if (savedPhotos.length === 0) {
      state.displayPhotos = [];
      els.photoGrid.hidden = true;
      els.savedBulkBar.hidden = true;
      els.savedEmptyState.hidden = false;
      syncDownloadConsentUI();
      return;
    }

    els.savedBulkBar.hidden = false;
    state.displayPhotos = savedPhotos;
    els.photoGrid.hidden = false;
    const fragment = document.createDocumentFragment();
    for (const photo of savedPhotos) {
      fragment.appendChild(createPhotoCard(photo, { showDirectDownload: true }));
    }
    els.photoGrid.appendChild(fragment);
    syncDownloadConsentUI();
    return;
  }

  els.visibleCount.textContent = String(state.filteredPhotos.length);

  if (state.filteredPhotos.length === 0) {
    state.displayPhotos = [];
    els.emptyState.hidden = false;
    els.photoGrid.hidden = true;
    els.groupedGallery.hidden = true;
    els.loadMoreWrap.hidden = true;
    els.gridContextBar.hidden = true;
    return;
  }

  els.emptyState.hidden = true;

  // 1. ランディングページ（トップ：新着1行 + ジャンル別1行ずつ、各カテゴリ推し1〜4優先）
  if (state.viewMode === 'landing') {
    els.photoGrid.hidden = true;
    els.loadMoreWrap.hidden = true;
    els.gridContextBar.hidden = true;
    els.groupedGallery.hidden = false;

    const flatOrder = [];
    const seenInDisplay = new Set();
    const outerFrag = document.createDocumentFragment();

    // 先頭棚：新着写真（純粋なID降順で最新4枚）
    const newestSorted = [...state.filteredPhotos].sort(compareIdDesc);
    const newestShelf = createShelfSection({
      kicker: 'NEW',
      title: '新着写真',
      items: newestSorted,
      allCount: state.filteredPhotos.length,
      onViewAll: () => openCategoryList('newest', ''),
    });
    outerFrag.appendChild(newestShelf.section);
    for (const p of newestShelf.previewItems) {
      if (!seenInDisplay.has(p.id)) {
        seenInDisplay.add(p.id);
        flatOrder.push(p);
      }
    }

    // ジャンル別 1行棚（推し1〜4優先）
    const genreGroups = groupPhotosBy(state.filteredPhotos, 'genre', GENRE_ORDER);
    for (const [genreName, items] of genreGroups) {
      const curated = sortForCategoryShelf(items);
      const shelf = createShelfSection({
        kicker: 'ジャンル',
        title: genreName,
        items: curated,
        allCount: items.length,
        onViewAll: () => openCategoryList('genre', genreName),
      });
      outerFrag.appendChild(shelf.section);
      for (const p of shelf.previewItems) {
        if (!seenInDisplay.has(p.id)) {
          seenInDisplay.add(p.id);
          flatOrder.push(p);
        }
      }
    }

    // モーダル前後移動は全件巡回できるよう残りの公開写真も末尾へ追加
    for (const p of state.filteredPhotos) {
      if (!seenInDisplay.has(p.id)) {
        seenInDisplay.add(p.id);
        flatOrder.push(p);
      }
    }

    state.displayPhotos = flatOrder;
    els.groupedGallery.appendChild(outerFrag);
    return;
  }

  // 2. スポット別 / エリア別 / 季節別 / 撮影時期別 1行棚表示（推し1〜4優先 + 「すべての写真を閲覧する」）
  if (['spot', 'area', 'season', 'period'].includes(state.viewMode)) {
    els.photoGrid.hidden = true;
    els.loadMoreWrap.hidden = true;
    els.gridContextBar.hidden = true;
    els.groupedGallery.hidden = false;

    const kickerMap = { spot: 'スポット', area: 'エリア', season: '季節', period: '撮影時期' };
    const preferredOrder =
      state.viewMode === 'season'
        ? SEASON_ORDER
        : state.viewMode === 'period'
          ? PERIOD_ORDER
          : [];
    const groups = groupPhotosBy(state.filteredPhotos, state.viewMode, preferredOrder);

    const flatOrder = [];
    const seenInDisplay = new Set();
    const outerFrag = document.createDocumentFragment();

    for (const [groupName, items] of groups) {
      const curated = sortForCategoryShelf(items);
      const displayTitle =
        state.viewMode === 'period' ? PERIOD_META[groupName]?.groupTitle || groupName : groupName;
      const shelf = createShelfSection({
        kicker: kickerMap[state.viewMode],
        title: displayTitle,
        items: curated,
        allCount: items.length,
        onViewAll: () => openCategoryList(state.viewMode, groupName),
      });
      outerFrag.appendChild(shelf.section);
      for (const p of shelf.previewItems) {
        if (!seenInDisplay.has(p.id)) {
          seenInDisplay.add(p.id);
          flatOrder.push(p);
        }
      }
    }

    for (const p of state.filteredPhotos) {
      if (!seenInDisplay.has(p.id)) {
        seenInDisplay.add(p.id);
        flatOrder.push(p);
      }
    }

    state.displayPhotos = flatOrder;
    els.groupedGallery.appendChild(outerFrag);
    return;
  }

  // 3. すべての一覧（12件ずつ表示 + 「さらに12件を表示」）
  state.displayPhotos = state.filteredPhotos;
  els.photoGrid.hidden = false;
  els.groupedGallery.hidden = true;

  els.gridContextBar.hidden = false;
  els.gridContextLabel.textContent =
    state.contextLabel || (hasSearchOrFilter() ? '絞り込み結果' : 'すべての写真');

  const pagedItems = state.filteredPhotos.slice(0, state.visibleLimit);
  const fragment = document.createDocumentFragment();
  for (const photo of pagedItems) {
    fragment.appendChild(createPhotoCard(photo));
  }
  els.photoGrid.appendChild(fragment);

  const remaining = state.filteredPhotos.length - pagedItems.length;
  if (remaining > 0) {
    els.loadMoreWrap.hidden = false;
    els.paginationStatus.textContent = `${pagedItems.length} / ${state.filteredPhotos.length} 件を表示中`;
    els.loadMoreBtn.textContent = `さらに12件を表示（残り ${remaining} 件）`;
  } else if (state.filteredPhotos.length > PAGE_SIZE) {
    els.loadMoreWrap.hidden = false;
    els.paginationStatus.textContent = `全 ${state.filteredPhotos.length} 件を表示済み`;
    els.loadMoreBtn.hidden = true;
  } else {
    els.loadMoreWrap.hidden = true;
  }
  if (remaining > 0) {
    els.loadMoreBtn.hidden = false;
  }
}

function setLicensePill(el, value) {
  el.textContent = value || '要確認';
  if (value === '可') {
    el.dataset.state = 'ok';
  } else if (value === '不可') {
    el.dataset.state = 'ng';
  } else {
    el.dataset.state = 'warn';
  }
}

function buildLicenseNoticeText(photo) {
  const cautions = [];
  if (photo.license_commercial === '不可') {
    cautions.push('商用媒体への利用は不可です（非営利・広報用途のみ）。');
  } else if (photo.license_commercial !== '可') {
    cautions.push('商用利用の可否は担当者へ事前確認が必要です。');
  }

  if (photo.license_edit === '不可') {
    cautions.push('トリミング・色調変更などの加工は不可です。');
  } else if (photo.license_edit !== '可') {
    cautions.push('トリミング等の加工を行う場合は担当者へ事前確認が必要です。');
  }

  if (photo.license_credit === '不可') {
    cautions.push('クレジット表記の扱いに制約があるため担当者へご確認ください。');
  } else if (photo.license_credit !== '可') {
    cautions.push('クレジット表記の要否・記載方法については担当者へご確認ください。');
  }

  if (cautions.length === 0) {
    return {
      isCaution: false,
      text: '商用利用・加工・クレジット表記のいずれも利用可能です。掲載時は上記のクレジット表記をご利用ください。',
    };
  }
  return {
    isCaution: true,
    text: `【注意点】${cautions.join(' ')}`,
  };
}

function populateModal(photo) {
  els.modalId.textContent = `#${photo.id}`;
  els.modalVersion.textContent = photo.version;
  if (photo.period === 'after' || photo.period === 'before') {
    els.modalPeriodBadge.textContent = PERIOD_META[photo.period].modalBadge;
    els.modalPeriodBadge.dataset.period = photo.period;
    els.modalPeriodBadge.hidden = false;
  } else {
    els.modalPeriodBadge.hidden = true;
    delete els.modalPeriodBadge.dataset.period;
  }
  els.modalPrintBadge.hidden = !photo.printReady;

  els.modalImage.src = resolvePreviewUrl(photo.driveNormalUrl);
  els.modalImage.alt = photo.title;

  const categoryParts = [photo.area, photo.genre].filter(Boolean);
  els.modalCategoryLine.textContent = categoryParts.join(' / ');
  els.modalTitle.textContent = photo.title;

  const spotParts = [photo.spot, photo.event ? `イベント：${photo.event}` : ''].filter(Boolean);
  els.modalSpotLine.textContent = spotParts.join(' ・ ');

  if (photo.period === 'before') {
    els.modalPeriodNotice.textContent =
      '令和6年能登半島地震（2024年1月）以前に撮影された写真です。現在の景観・営業状況と異なる場合があります。';
    els.modalPeriodNotice.hidden = false;
  } else {
    els.modalPeriodNotice.textContent = '';
    els.modalPeriodNotice.hidden = true;
  }

  els.modalResolution.textContent =
    photo.width && photo.height ? `${photo.width.toLocaleString()} × ${photo.height.toLocaleString()} px` : '未登録';
  els.modalOrientation.textContent = ORIENTATION_LABELS[photo.orientation] || photo.orientation;
  els.modalDate.textContent = photo.date || '未登録';
  els.modalSeason.textContent = photo.season || '通年';

  // タグ（クリックで検索反映）
  els.modalTags.innerHTML = '';
  if (photo.tags.length > 0) {
    els.modalTagsWrap.hidden = false;
    for (const tag of photo.tags) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tag-btn';
      btn.textContent = `#${tag}`;
      btn.addEventListener('click', () => {
        closeModal();
        state.query = tag;
        els.searchInput.value = tag;
        enterFilteredGridMode();
        renderGallery();
      });
      els.modalTags.appendChild(btn);
    }
  } else {
    els.modalTagsWrap.hidden = true;
  }

  // クレジット
  els.modalCredit.textContent = photo.credit || '（クレジット記載なし）';
  els.copyCreditBtn.disabled = !photo.credit;

  // 利用条件
  setLicensePill(els.modalLicenseCommercial, photo.license_commercial);
  setLicensePill(els.modalLicenseEdit, photo.license_edit);
  setLicensePill(els.modalLicenseCredit, photo.license_credit);

  const notice = buildLicenseNoticeText(photo);
  els.modalLicenseNotice.textContent = notice.text;
  els.modalLicenseNotice.classList.toggle('is-caution', notice.isCaution);

  // 標準サイズ DL
  const stdName = buildRecommendedFilename(photo, 'std');
  const stdUrl = resolveDownloadUrl(photo.driveNormalUrl);
  state.activeHasStdUrl = Boolean(stdUrl);
  els.stdImageSize.textContent = formatVariantImageSize(photo, 'std');
  els.stdFilename.textContent = stdName;
  if (stdUrl) {
    els.downloadStdLink.href = stdUrl;
    els.downloadStdLink.setAttribute('download', stdName);
  } else {
    els.downloadStdLink.href = '#';
    els.downloadStdLink.removeAttribute('download');
  }

  // 高解像度版 DL
  if (photo.driveHighUrl) {
    const highName = buildRecommendedFilename(photo, 'hi');
    const highUrl = resolveDownloadUrl(photo.driveHighUrl);
    state.activeHasHighUrl = Boolean(highUrl);
    els.highSizeRow.hidden = false;
    els.highImageSize.textContent = formatVariantImageSize(photo, 'hi');
    els.downloadHighLink.hidden = false;
    els.downloadHighLink.href = highUrl;
    els.downloadHighLink.setAttribute('download', highName);
    els.highFilenameRow.hidden = false;
    els.highFilename.textContent = highName;
    els.highUnavailableNotice.hidden = true;
  } else {
    state.activeHasHighUrl = false;
    els.highSizeRow.hidden = true;
    els.downloadHighLink.hidden = true;
    els.downloadHighLink.href = '#';
    els.downloadHighLink.removeAttribute('download');
    els.highFilenameRow.hidden = true;
    els.highUnavailableNotice.hidden = false;
    els.highUnavailableId.textContent = `#${photo.id}`;
  }

  syncDownloadConsentUI();
  syncSavedCountersUI();

  // 前後ナビゲーション状態
  const navList = state.displayPhotos.length > 0 ? state.displayPhotos : state.filteredPhotos;
  const currentIdx = navList.findIndex((p) => p.id === photo.id);
  els.modalPrevBtn.disabled = currentIdx <= 0;
  els.modalNextBtn.disabled = currentIdx === -1 || currentIdx >= navList.length - 1;
}

function openModal(photoId, triggerEl = null) {
  const photo =
    state.filteredPhotos.find((p) => p.id === photoId) ||
    state.allPublicPhotos.find((p) => p.id === photoId);
  if (!photo) return;

  state.activePhotoId = photo.id;
  if (triggerEl) state.lastFocusedEl = triggerEl;

  populateModal(photo);
  els.modal.hidden = false;
  document.body.classList.add('modal-open');
  els.modalCloseBtn.focus();
}

function closeModal() {
  if (els.modal.hidden) return;
  els.modal.hidden = true;
  document.body.classList.remove('modal-open');
  state.activePhotoId = null;
  if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
    state.lastFocusedEl.focus();
  }
}

function navigateModal(offset) {
  if (!state.activePhotoId) return;
  const navList = state.displayPhotos.length > 0 ? state.displayPhotos : state.filteredPhotos;
  const idx = navList.findIndex((p) => p.id === state.activePhotoId);
  const next = navList[idx + offset];
  if (next) {
    state.activePhotoId = next.id;
    populateModal(next);
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2200);
}

async function copyText(text, successMessage) {
  if (!text) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    showToast(successMessage);
  } catch {
    showToast('コピーに失敗しました。手動で選択してコピーしてください。');
  }
}

function resetAllFilters() {
  state.query = '';
  state.genre = '';
  state.area = '';
  state.season = '';
  state.period = '';
  state.license = '';
  state.sort = 'featured';
  state.viewMode = 'landing';
  state.visibleLimit = PAGE_SIZE;
  state.contextLabel = '';
  if (state.sharedKeepIds) {
    state.sharedKeepIds = null;
    clearKeepParamFromUrl();
  }
  for (const key of Object.keys(state.chips)) {
    state.chips[key] = false;
  }

  els.searchInput.value = '';
  els.genreSelect.value = '';
  els.areaSelect.value = '';
  els.seasonSelect.value = '';
  els.periodSelect.value = '';
  els.licenseSelect.value = '';
  els.sortSelect.value = 'featured';

  syncChipButtons();
  syncViewSwitchButtons();
  renderGallery();
}

function enterFilteredGridMode() {
  state.visibleLimit = PAGE_SIZE;
  state.contextLabel = '';
  if ((state.viewMode === 'landing' || state.viewMode === 'saved') && hasSearchOrFilter()) {
    state.viewMode = 'grid';
    syncViewSwitchButtons();
  }
}

function bindEvents() {
  if (els.themeSelect) {
    els.themeSelect.addEventListener('change', (e) => {
      applyTheme(e.target.value, { persist: true, updateUrl: true, announce: true });
    });
  }

  els.searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    state.query = '';
    els.searchInput.value = '';
    els.searchInput.focus();
    state.visibleLimit = PAGE_SIZE;
    renderGallery();
  });

  els.quickChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const key = chip.dataset.chip;
    if (!(key in state.chips)) return;

    const nextVal = !state.chips[key];
    state.chips[key] = nextVal;

    // 横長と縦長は排他制御にして直感的に切り替えられるようにする
    if (key === 'landscape' && nextVal) state.chips.portrait = false;
    if (key === 'portrait' && nextVal) state.chips.landscape = false;

    syncChipButtons();
    enterFilteredGridMode();
    renderGallery();
  });

  els.genreSelect.addEventListener('change', (e) => {
    state.genre = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.areaSelect.addEventListener('change', (e) => {
    state.area = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.seasonSelect.addEventListener('change', (e) => {
    state.season = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.periodSelect.addEventListener('change', (e) => {
    state.period = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.licenseSelect.addEventListener('change', (e) => {
    state.license = e.target.value;
    enterFilteredGridMode();
    renderGallery();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    state.visibleLimit = PAGE_SIZE;
    renderGallery();
  });

  els.viewSwitchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.view;
      if (!mode || mode === state.viewMode) return;
      state.viewMode = mode;
      state.visibleLimit = PAGE_SIZE;
      state.contextLabel = '';
      syncViewSwitchButtons();
      renderGallery();
    });
  });

  els.backToLandingBtn.addEventListener('click', () => {
    resetAllFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  if (els.headerSavedBtn) {
    els.headerSavedBtn.addEventListener('click', () => {
      state.viewMode = state.viewMode === 'saved' ? 'landing' : 'saved';
      state.visibleLimit = PAGE_SIZE;
      state.contextLabel = '';
      syncViewSwitchButtons();
      renderGallery();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (els.savedBrowseBtn) {
    els.savedBrowseBtn.addEventListener('click', () => {
      state.sharedKeepIds = null;
      clearKeepParamFromUrl();
      state.viewMode = 'grid';
      state.visibleLimit = PAGE_SIZE;
      syncViewSwitchButtons();
      renderGallery();
    });
  }

  if (els.copySavedUrlBtn) {
    els.copySavedUrlBtn.addEventListener('click', () => {
      const photos = getActiveSavedPhotos();
      if (photos.length === 0) return;
      const url = new URL(window.location.href);
      url.searchParams.set('keep', photos.map((p) => p.id).join(','));
      copyText(url.toString(), `候補リストURL（${photos.length}件）をコピーしました`);
    });
  }

  if (els.copySavedListBtn) {
    els.copySavedListBtn.addEventListener('click', () => {
      const photos = getActiveSavedPhotos();
      if (photos.length === 0) return;
      const lines = photos.map(
        (p) => `#${p.id} ${p.title}（${p.area || 'エリア未指定'}） / ${p.credit || 'クレジット記載なし'}`
      );
      copyText(lines.join('\n'), `ID・クレジット一覧（${photos.length}件）をコピーしました`);
    });
  }

  if (els.importSharedSavedBtn) {
    els.importSharedSavedBtn.addEventListener('click', () => {
      const shared = getActiveSavedPhotos();
      let added = 0;
      for (const p of shared) {
        if (!state.savedIds.includes(p.id)) {
          state.savedIds.push(p.id);
          added++;
        }
      }
      saveSavedIds();
      state.sharedKeepIds = null;
      clearKeepParamFromUrl();
      syncSavedCountersUI();
      renderGallery();
      showToast(added > 0 ? `${added}件を自分の「後で見る」に取り込みました` : 'すべて自分の「後で見る」に登録済みです');
    });
  }

  if (els.exitSharedSavedBtn) {
    els.exitSharedSavedBtn.addEventListener('click', () => {
      state.sharedKeepIds = null;
      clearKeepParamFromUrl();
      syncSavedCountersUI();
      renderGallery();
    });
  }

  if (els.clearSavedBtn) {
    els.clearSavedBtn.addEventListener('click', () => {
      if (state.savedIds.length === 0) return;
      state.savedIds = [];
      saveSavedIds();
      syncSavedCountersUI();
      renderGallery();
      showToast('「後で見る」リストを空にしました');
    });
  }

  if (els.modalSaveBtn) {
    els.modalSaveBtn.addEventListener('click', () => {
      if (state.activePhotoId) {
        toggleSavedPhoto(state.activePhotoId);
      }
    });
  }

  if (els.savedTermsCheck) {
    els.savedTermsCheck.addEventListener('change', (e) => {
      state.termsAgreed = Boolean(e.target.checked);
      saveTermsConsent(state.termsAgreed);
      syncDownloadConsentUI();
      if (state.termsAgreed) {
        showToast('利用条件に同意しました。一覧から直接ダウンロードできます');
      }
    });
  }

  if (els.bulkDownloadStdBtn) {
    els.bulkDownloadStdBtn.addEventListener('click', () => {
      runSequentialBulkDownload('std');
    });
  }

  if (els.bulkDownloadHighBtn) {
    els.bulkDownloadHighBtn.addEventListener('click', () => {
      runSequentialBulkDownload('hi');
    });
  }

  if (els.bulkDownloadCancelBtn) {
    els.bulkDownloadCancelBtn.addEventListener('click', () => {
      if (state.bulkDownloading) {
        state.bulkCancelRequested = true;
      }
    });
  }

  els.loadMoreBtn.addEventListener('click', () => {
    state.visibleLimit += PAGE_SIZE;
    renderGallery();
  });

  els.resetFiltersBtn.addEventListener('click', resetAllFilters);
  els.emptyResetBtn.addEventListener('click', resetAllFilters);

  // Modal events
  els.modalCloseBtn.addEventListener('click', closeModal);
  els.modalPrevBtn.addEventListener('click', () => navigateModal(-1));
  els.modalNextBtn.addEventListener('click', () => navigateModal(1));

  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (els.modal.hidden) return;
    if (e.key === 'Escape') {
      closeModal();
    } else if (e.key === 'ArrowLeft') {
      navigateModal(-1);
    } else if (e.key === 'ArrowRight') {
      navigateModal(1);
    }
  });

  if (els.downloadTermsCheck) {
    els.downloadTermsCheck.addEventListener('change', (e) => {
      state.termsAgreed = Boolean(e.target.checked);
      saveTermsConsent(state.termsAgreed);
      syncDownloadConsentUI();
      if (state.termsAgreed) {
        showToast('利用条件に同意しました。ダウンロードできます');
      }
    });
  }

  const guardDownloadClick = (e) => {
    if (!state.termsAgreed) {
      e.preventDefault();
      showToast('ダウンロード前に利用条件への同意チェックを入れてください');
      if (els.downloadTermsCheck) els.downloadTermsCheck.focus();
    }
  };
  els.downloadStdLink.addEventListener('click', guardDownloadClick);
  els.downloadHighLink.addEventListener('click', guardDownloadClick);

  els.copyCreditBtn.addEventListener('click', () => {
    const photo = state.allPublicPhotos.find((p) => p.id === state.activePhotoId);
    if (photo?.credit) {
      copyText(photo.credit, 'クレジット表記をコピーしました');
    }
  });

  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.copyTarget;
      const targetEl = document.getElementById(targetId);
      if (targetEl?.textContent) {
        copyText(targetEl.textContent, '推奨ファイル名をコピーしました');
      }
    });
  });

  if (els.toggleFiltersBtn) {
    els.toggleFiltersBtn.addEventListener('click', () => {
      state.advancedFiltersOpen = !state.advancedFiltersOpen;
      syncAdvancedFilterToggleUI();
    });
  }

  if (els.heroPauseBtn) {
    els.heroPauseBtn.addEventListener('click', () => {
      state.heroPaused = !state.heroPaused;
      syncHeroPauseButton();
      if (state.heroPaused) {
        stopHeroTimer();
      } else {
        startHeroTimer();
      }
    });
  }

  if (els.heroCaptionBtn) {
    els.heroCaptionBtn.addEventListener('click', () => {
      const slide = state.heroSlides[state.heroIndex];
      if (slide) {
        openModal(slide.id, els.heroCaptionBtn);
      }
    });
  }
}

/* =========================================================
   Hero Showcase（代表写真クロスフェード＋フロートハッシュタグ）
   ========================================================= */
function pickHeroSlides(photos) {
  const landscapePool = photos.filter((p) => p.orientation === 'landscape' && p.driveNormalUrl);
  const pool = landscapePool.length > 0 ? landscapePool : photos.filter((p) => p.driveNormalUrl);
  if (pool.length === 0) return [];

  // featuredRank 優先、同順・未設定は新着（ID降順）
  const sorted = [...pool].sort((a, b) => {
    const ra = a.featuredRank ?? Number.POSITIVE_INFINITY;
    const rb = b.featuredRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return compareIdDesc(a, b);
  });

  // 1周目：同じ場所ばかり連続しないよう、タイトル（またはスポット）重複を避けて代表1枚ずつ選出
  const picked = [];
  const seenKeys = new Set();
  for (const photo of sorted) {
    const key = (photo.title || photo.spot || photo.id).trim();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    picked.push(photo);
    if (picked.length >= HERO_SLIDE_MAX) return picked;
  }

  // 2周目：最大枚数に満たなければ残りから補完
  const pickedIds = new Set(picked.map((p) => p.id));
  for (const photo of sorted) {
    if (pickedIds.has(photo.id)) continue;
    picked.push(photo);
    if (picked.length >= HERO_SLIDE_MAX) break;
  }

  return picked;
}

function pickHeroTags(photos) {
  const counts = new Map();
  const addWeight = (label, weight) => {
    const clean = String(label || '').trim();
    if (!clean || clean === '未指定' || clean === '通年' || clean.length > 14) return;
    counts.set(clean, (counts.get(clean) || 0) + weight);
  };

  for (const photo of photos) {
    addWeight(photo.area, 2);
    for (const tag of photo.tags) {
      addWeight(tag, 3);
    }
    if (photo.event) addWeight(photo.event, 4);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .slice(0, HERO_TAG_MAX)
    .map(([label]) => label);
}

function syncHeroPauseButton() {
  if (!els.heroPauseBtn) return;
  els.heroPauseBtn.setAttribute('aria-pressed', String(state.heroPaused));
  els.heroPauseBtn.setAttribute('aria-label', state.heroPaused ? 'スライドショーを再生' : 'スライドショーを一時停止');
  els.heroPauseBtn.innerHTML = `<span aria-hidden="true">${state.heroPaused ? '▶' : '⏸'}</span>`;
}

function renderHeroActiveSlide() {
  const slides = els.heroSlides?.querySelectorAll('.hero-slide') || [];
  slides.forEach((img, idx) => {
    img.classList.toggle('is-active', idx === state.heroIndex);
  });

  const dots = els.heroDots?.querySelectorAll('.hero-dot') || [];
  dots.forEach((dot, idx) => {
    dot.setAttribute('aria-selected', String(idx === state.heroIndex));
  });

  const active = state.heroSlides[state.heroIndex];
  if (active && els.heroCaptionBtn && els.heroCaptionText) {
    const areaPart = active.area && active.area !== '未指定' ? `（${active.area}）` : '';
    els.heroCaptionText.textContent = `#${active.id} ${active.title}${areaPart}`;
    els.heroCaptionBtn.hidden = false;
  } else if (els.heroCaptionBtn) {
    els.heroCaptionBtn.hidden = true;
  }
}

function stopHeroTimer() {
  if (heroTimer) {
    clearInterval(heroTimer);
    heroTimer = null;
  }
}

function startHeroTimer() {
  stopHeroTimer();
  if (state.heroPaused || state.heroSlides.length <= 1) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (els.heroShowcase?.hidden) return;

  heroTimer = setInterval(() => {
    state.heroIndex = (state.heroIndex + 1) % state.heroSlides.length;
    renderHeroActiveSlide();
  }, HERO_SLIDE_INTERVAL_MS);
}

function setupHeroShowcase() {
  if (!els.heroShowcase || !els.heroSlides || !els.heroDots || !els.heroTags) return;

  state.heroSlides = pickHeroSlides(state.allPublicPhotos);
  state.heroIndex = 0;

  els.heroSlides.innerHTML = '';
  els.heroDots.innerHTML = '';
  els.heroTags.innerHTML = '';

  state.heroSlides.forEach((photo, idx) => {
    const img = document.createElement('img');
    img.className = 'hero-slide' + (idx === 0 ? ' is-active' : '');
    img.src = resolveHeroImageUrl(photo);
    img.alt = photo.title;
    img.decoding = 'async';
    img.loading = idx === 0 ? 'eager' : 'lazy';
    if (photo.driveHighUrl && photo.driveNormalUrl) {
      img.addEventListener(
        'error',
        () => {
          img.src = resolvePreviewUrl(photo.driveNormalUrl);
        },
        { once: true }
      );
    }
    els.heroSlides.appendChild(img);

    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'hero-dot';
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-selected', String(idx === 0));
    dot.setAttribute('aria-label', `スライド ${idx + 1}：${photo.title}`);
    dot.addEventListener('click', () => {
      state.heroIndex = idx;
      renderHeroActiveSlide();
      startHeroTimer();
    });
    els.heroDots.appendChild(dot);
  });

  const heroTags = pickHeroTags(state.allPublicPhotos);
  for (const tag of heroTags) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hero-tag-pill';
    btn.textContent = `#${tag}`;
    btn.addEventListener('click', () => {
      state.query = tag;
      els.searchInput.value = tag;
      enterFilteredGridMode();
      renderGallery();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    els.heroTags.appendChild(btn);
  }

  if (els.toggleFiltersBtn) {
    els.toggleFiltersBtn.addEventListener('click', () => {
      state.advancedFiltersOpen = !state.advancedFiltersOpen;
      syncAdvancedFilterToggleUI();
    });
  }

  if (els.heroPauseBtn) {
    els.heroPauseBtn.hidden = state.heroSlides.length <= 1;
  }
  syncHeroPauseButton();
  renderHeroActiveSlide();
  updateHeroVisibility();
}

function updateHeroVisibility() {
  if (!els.heroShowcase) return;
  const shouldShow =
    state.heroSlides.length > 0 &&
    state.viewMode === 'landing' &&
    !hasSearchOrFilter();

  els.heroShowcase.hidden = !shouldShow;
  if (els.siteHeader) {
    els.siteHeader.classList.toggle('is-overlay', shouldShow);
  }
  if (shouldShow) {
    startHeroTimer();
  } else {
    stopHeroTimer();
  }
}

async function init() {
  applyTheme(resolveInitialTheme(), { persist: false, updateUrl: false, announce: false });
  state.termsAgreed = loadTermsConsent();
  state.savedIds = loadSavedIds();
  state.sharedKeepIds = parseKeepIdsFromUrl();
  if (state.sharedKeepIds) {
    state.viewMode = 'saved';
    syncViewSwitchButtons();
  }
  syncDownloadConsentUI();
  bindEvents();

  try {
    const { photos, generatedAt, isSampleFallback } = await loadPhotosData();
    state.isSampleFallback = isSampleFallback;
    state.generatedAt = generatedAt;

    // 公開レコードのみ抽出・正規化（memoは正規化段階で完全破棄）
    state.allPublicPhotos = photos
      .map(normalizePhotoRecord)
      .filter(Boolean);

    els.dataSourceBadge.hidden = !isSampleFallback;

    if (isSampleFallback) {
      els.statusNotice.textContent =
        '現在、検証用サンプルデータ（data/photos.sample.json）を表示しています。本番データ（data/photos.json）が配置されると自動で切り替わります。';
      els.statusNotice.hidden = false;
    }

    if (generatedAt) {
      const formatted = generatedAt.replace('T', ' ').replace(/\+.*/, '');
      els.footerUpdatedAt.textContent = `データ更新：${formatted}`;
    }

    populateSelectOptions(
      els.genreSelect,
      state.allPublicPhotos.map((p) => p.genre),
      GENRE_ORDER
    );
    populateSelectOptions(
      els.areaSelect,
      state.allPublicPhotos.map((p) => p.area)
    );
    populateSelectOptions(
      els.seasonSelect,
      state.allPublicPhotos.map((p) => p.season),
      SEASON_ORDER
    );

    setupHeroShowcase();
    renderGallery();
  } catch (err) {
    console.error(err);
    els.statusNotice.textContent =
      '写真データの読み込みに失敗しました。ローカル確認時は簡易Webサーバー経由（例：python -m http.server または npx serve）で開いてください。';
    els.statusNotice.hidden = false;
  }
}

init();
