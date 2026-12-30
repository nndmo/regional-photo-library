const PRIMARY_DATA_URL = './data/photos.json';
const FALLBACK_DATA_URL = './data/photos.sample.json';

const SEASON_ORDER = ['春', '夏', '秋', '冬', '通年'];
const GENRE_ORDER = ['風景', '祭り・イベント', '食・グルメ', '建築・施設', '人物・暮らし'];

const ORIENTATION_LABELS = {
  landscape: '横長',
  portrait: '縦長',
  square: '正方形',
};

const AREA_SLUG_MAP = {
  和倉温泉: 'wakura-onsen',
  七尾: 'nanao',
  能登島: 'notojima',
  中能登: 'nakanoto',
};

const SPOT_SLUG_MAP = {
  和倉温泉お祭り会館: 'omatsuri-kaikan',
  和倉温泉湯っ足りパーク: 'yuttari-park',
  能登島大橋: 'notojima-ohashi',
  一本杉通り: 'ipponsugi-dori',
  能登食祭市場: 'noto-shokusai-ichiba',
  大地主神社周辺: 'ohtokonushi-jinja',
  ひょっこり温泉島の湯: 'shimanoyu',
  不動滝: 'fudo-taki',
  能登上布会館: 'noto-jofu-kaikan',
};

const state = {
  allPublicPhotos: [],
  filteredPhotos: [],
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
  license: '',
  sort: 'featured',
  activePhotoId: null,
  lastFocusedEl: null,
};

const els = {
  dataSourceBadge: document.getElementById('dataSourceBadge'),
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
  licenseSelect: document.getElementById('licenseSelect'),
  sortSelect: document.getElementById('sortSelect'),
  statusNotice: document.getElementById('statusNotice'),
  photoGrid: document.getElementById('photoGrid'),
  emptyState: document.getElementById('emptyState'),
  footerUpdatedAt: document.getElementById('footerUpdatedAt'),

  modal: document.getElementById('photoModal'),
  modalId: document.getElementById('modalId'),
  modalVersion: document.getElementById('modalVersion'),
  modalPrintBadge: document.getElementById('modalPrintBadge'),
  modalPrevBtn: document.getElementById('modalPrevBtn'),
  modalNextBtn: document.getElementById('modalNextBtn'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  modalImage: document.getElementById('modalImage'),
  modalCategoryLine: document.getElementById('modalCategoryLine'),
  modalTitle: document.getElementById('modalTitle'),
  modalSpotLine: document.getElementById('modalSpotLine'),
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
  downloadStdLink: document.getElementById('downloadStdLink'),
  downloadHighLink: document.getElementById('downloadHighLink'),
  stdFilename: document.getElementById('stdFilename'),
  highFilename: document.getElementById('highFilename'),
  highFilenameRow: document.getElementById('highFilenameRow'),
  highUnavailableNotice: document.getElementById('highUnavailableNotice'),
  highUnavailableId: document.getElementById('highUnavailableId'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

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

function toAsciiSlug(text, dictionary, fallbackPrefix) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return fallbackPrefix;
  if (dictionary[trimmed]) return dictionary[trimmed];

  const ascii = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii || fallbackPrefix;
}

function buildRecommendedFilename(photo, variant) {
  const areaSlug = photo.areaSlug || toAsciiSlug(photo.area, AREA_SLUG_MAP, 'area');
  const spotSlug = photo.spotSlug || toAsciiSlug(photo.spot, SPOT_SLUG_MAP, 'spot');
  const targetUrl = variant === 'hi' ? photo.driveHighUrl : photo.driveNormalUrl;
  const ext = photo.ext || inferExtension(targetUrl, 'jpg');
  return `${photo.id}_${areaSlug}_${spotSlug}_${variant}.${ext}`;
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
    date: String(raw.date ?? '').trim(),
    width,
    height,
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

function hasActiveFilters() {
  return (
    Boolean(state.query.trim()) ||
    Object.values(state.chips).some(Boolean) ||
    Boolean(state.genre) ||
    Boolean(state.area) ||
    Boolean(state.season) ||
    Boolean(state.license) ||
    state.sort !== 'featured'
  );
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
    if (state.sort === 'date_desc') {
      const cmp = (b.date || '').localeCompare(a.date || '');
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    }
    if (state.sort === 'id_asc') {
      return a.id.localeCompare(b.id);
    }
    // featured: featuredRank 昇順（未設定は末尾）、同順位は ID 昇順
    const ra = a.featuredRank ?? Number.POSITIVE_INFINITY;
    const rb = b.featuredRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return a.id.localeCompare(b.id);
  });

  state.filteredPhotos = filtered;
}

function getCardAspectRatio(photo) {
  if (photo.width > 0 && photo.height > 0) {
    const ratio = photo.width / photo.height;
    // 極端な縦長・パノラマのみ穏やかにクランプして自然な比率を維持
    const clamped = Math.max(0.62, Math.min(1.85, ratio));
    return `${clamped.toFixed(4)}`;
  }
  if (photo.orientation === 'portrait') return '0.75';
  if (photo.orientation === 'square') return '1';
  return '1.5';
}

function layoutMasonry() {
  const grid = els.photoGrid;
  if (!grid) return;

  const isMobileStack = window.matchMedia('(max-width: 480px)').matches;
  const cards = grid.querySelectorAll('.photo-card');
  if (isMobileStack) {
    cards.forEach((card) => {
      card.style.gridRowEnd = '';
    });
    return;
  }

  const rowHeight = 8;
  cards.forEach((card) => {
    card.style.gridRowEnd = '';
    const marginBottom = parseFloat(getComputedStyle(card).marginBottom) || 20;
    const height = card.getBoundingClientRect().height;
    const span = Math.ceil((height + marginBottom) / rowHeight);
    card.style.gridRowEnd = `span ${span}`;
  });
}

function createPhotoCard(photo) {
  const article = document.createElement('article');
  article.className = 'photo-card';
  article.dataset.photoId = photo.id;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'photo-card-trigger';
  btn.setAttribute('aria-label', `${photo.title}（ID ${photo.id}）の詳細を開く`);
  btn.addEventListener('click', () => openModal(photo.id, btn));

  const media = document.createElement('div');
  media.className = 'card-media';
  media.dataset.orientation = photo.orientation;
  media.style.aspectRatio = getCardAspectRatio(photo);

  const img = document.createElement('img');
  img.className = 'card-img';
  img.src = resolvePreviewUrl(photo.driveNormalUrl);
  img.alt = photo.title;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.addEventListener('load', layoutMasonry);

  const overlay = document.createElement('div');
  overlay.className = 'card-overlay-badges';

  const idBadge = document.createElement('span');
  idBadge.className = 'card-id-badge';
  idBadge.textContent = `#${photo.id}`;
  overlay.appendChild(idBadge);

  if (photo.printReady) {
    const printBadge = document.createElement('span');
    printBadge.className = 'print-badge';
    printBadge.textContent = '印刷可';
    overlay.appendChild(printBadge);
  }

  media.append(img, overlay);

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
  btn.append(media, body);
  article.appendChild(btn);

  return article;
}

function renderGallery() {
  filterAndSortPhotos();

  els.visibleCount.textContent = String(state.filteredPhotos.length);
  els.totalCount.textContent = String(state.allPublicPhotos.length);
  els.resetFiltersBtn.disabled = !hasActiveFilters();
  els.clearSearchBtn.hidden = !state.query;

  els.photoGrid.innerHTML = '';

  if (state.filteredPhotos.length === 0) {
    els.emptyState.hidden = false;
    els.photoGrid.hidden = true;
    return;
  }

  els.emptyState.hidden = true;
  els.photoGrid.hidden = false;

  const fragment = document.createDocumentFragment();
  for (const photo of state.filteredPhotos) {
    fragment.appendChild(createPhotoCard(photo));
  }
  els.photoGrid.appendChild(fragment);

  requestAnimationFrame(layoutMasonry);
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
  els.modalPrintBadge.hidden = !photo.printReady;

  els.modalImage.src = resolvePreviewUrl(photo.driveNormalUrl);
  els.modalImage.alt = photo.title;

  const categoryParts = [photo.area, photo.genre].filter(Boolean);
  els.modalCategoryLine.textContent = categoryParts.join(' / ');
  els.modalTitle.textContent = photo.title;

  const spotParts = [photo.spot, photo.event ? `イベント：${photo.event}` : ''].filter(Boolean);
  els.modalSpotLine.textContent = spotParts.join(' ・ ');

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
  els.stdFilename.textContent = stdName;
  if (stdUrl) {
    els.downloadStdLink.href = stdUrl;
    els.downloadStdLink.setAttribute('download', stdName);
    els.downloadStdLink.removeAttribute('aria-disabled');
  } else {
    els.downloadStdLink.href = '#';
    els.downloadStdLink.removeAttribute('download');
    els.downloadStdLink.setAttribute('aria-disabled', 'true');
  }

  // 高解像度版 DL
  if (photo.driveHighUrl) {
    const highName = buildRecommendedFilename(photo, 'hi');
    const highUrl = resolveDownloadUrl(photo.driveHighUrl);
    els.downloadHighLink.hidden = false;
    els.downloadHighLink.href = highUrl;
    els.downloadHighLink.setAttribute('download', highName);
    els.highFilenameRow.hidden = false;
    els.highFilename.textContent = highName;
    els.highUnavailableNotice.hidden = true;
  } else {
    els.downloadHighLink.hidden = true;
    els.highFilenameRow.hidden = true;
    els.highUnavailableNotice.hidden = false;
    els.highUnavailableId.textContent = `#${photo.id}`;
  }

  // 前後ナビゲーション状態
  const currentIdx = state.filteredPhotos.findIndex((p) => p.id === photo.id);
  els.modalPrevBtn.disabled = currentIdx <= 0;
  els.modalNextBtn.disabled = currentIdx === -1 || currentIdx >= state.filteredPhotos.length - 1;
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
  const idx = state.filteredPhotos.findIndex((p) => p.id === state.activePhotoId);
  const next = state.filteredPhotos[idx + offset];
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
  state.license = '';
  state.sort = 'featured';
  for (const key of Object.keys(state.chips)) {
    state.chips[key] = false;
  }

  els.searchInput.value = '';
  els.genreSelect.value = '';
  els.areaSelect.value = '';
  els.seasonSelect.value = '';
  els.licenseSelect.value = '';
  els.sortSelect.value = 'featured';

  els.quickChips.querySelectorAll('.chip').forEach((chip) => {
    chip.setAttribute('aria-pressed', 'false');
  });

  renderGallery();
}

function bindEvents() {
  els.searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    renderGallery();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    state.query = '';
    els.searchInput.value = '';
    els.searchInput.focus();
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

    els.quickChips.querySelectorAll('.chip').forEach((btn) => {
      const k = btn.dataset.chip;
      btn.setAttribute('aria-pressed', String(Boolean(state.chips[k])));
    });

    renderGallery();
  });

  els.genreSelect.addEventListener('change', (e) => {
    state.genre = e.target.value;
    renderGallery();
  });

  els.areaSelect.addEventListener('change', (e) => {
    state.area = e.target.value;
    renderGallery();
  });

  els.seasonSelect.addEventListener('change', (e) => {
    state.season = e.target.value;
    renderGallery();
  });

  els.licenseSelect.addEventListener('change', (e) => {
    state.license = e.target.value;
    renderGallery();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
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

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layoutMasonry, 100);
  });
}

async function init() {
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

    renderGallery();
  } catch (err) {
    console.error(err);
    els.statusNotice.textContent =
      '写真データの読み込みに失敗しました。ローカル確認時は簡易Webサーバー経由（例：python -m http.server または npx serve）で開いてください。';
    els.statusNotice.hidden = false;
  }
}

init();
