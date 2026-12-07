'use strict';

const REDIRECT_FLAG = 'ntp-redirected';
const CHROME_NTP = 'chrome://new-tab-page/';
const EDGE_NTP = 'edge://newtab/';
const EXPORT_FORMAT = 'custom-chromium-start-page';
const MAX_COLS = 14;
const MAX_ROWS = 60;
const DB_NAME = 'custom-chromium-start-page-assets';
const DB_VERSION = 1;
const ASSET_STORE = 'assets';
const BACKGROUND_ASSET_KEY = 'background';
const MAX_BACKGROUND_BYTES = 20 * 1024 * 1024;
const MAX_ICON_BYTES = 2 * 1024 * 1024;

const DEFAULT_SETTINGS = {
  alwaysNewTab: true,
  theme: 'dark', // 'dark' | 'light'
  bgType: 'color', // 'color' | 'image'
  bgColor: '#1f2937',
  bgImage: '', // URL o data URL (base64) si es un archivo local
  bgDim: 30, // intensidad de la capa de color sobre la imagen (0–100)
  bgDimColor: '#000000', // color de esa capa
  focusSearch: false, // mover el foco de la barra de direcciones al buscador
  gridCols: 8,
  gridRows: 4,
  openAppsInWindow: false,
  openLinksInNewTab: false, // abrir los accesos en una pestaña nueva o en la misma
  lockMode: false, // bloquea edición, ajustes y desplazamiento de iconos
  showLabels: true,
  labelColor: '#ffffff',
  labelShadowEnabled: false,
  labelShadowColor: '#000000',
  accentColor: '',
  language: 'en',
};

const DEFAULT_ITEMS = [
  { title: 'Gmail', url: 'https://mail.google.com/' },
  { title: 'YouTube', url: 'https://www.youtube.com/' },
  { title: 'Google Calendar', url: 'https://calendar.google.com/' },
];

const state = { items: [], settings: { ...DEFAULT_SETTINGS } };
let editingId = null;
let pendingCell = null; // casilla {r, c} elegida al pulsar un hueco vacío
let editMode = false; // false = acceso y ordenación, true = edición
let pendingIconFile = null;
let pendingIconClear = false;
const assetObjectUrls = new Map();

const $ = (selector) => document.querySelector(selector);
const grid = $('#grid');
const dlgItem = $('#dlg-item');
const dlgSettings = $('#dlg-settings');
const fTitle = $('#f-title');
const fUrl = $('#f-url');
const fIcon = $('#f-icon');

const saveItems = () => chrome.storage.local.set({ items: state.items });
const saveSettings = () => chrome.storage.local.set({ settings: state.settings });

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function openAssetDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSET_STORE)) db.createObjectStore(ASSET_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAsset(key) {
  const db = await openAssetDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(ASSET_STORE, 'readonly').objectStore(ASSET_STORE).get(key);
    request.onsuccess = () => resolve(request.result?.blob || null);
    request.onerror = () => reject(request.error);
  });
}

async function putAsset(key, blob) {
  const db = await openAssetDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ASSET_STORE, 'readwrite');
    transaction.objectStore(ASSET_STORE).put({ key, blob });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function deleteAsset(key) {
  const db = await openAssetDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ASSET_STORE, 'readwrite');
    transaction.objectStore(ASSET_STORE).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function listAssetKeys() {
  const db = await openAssetDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(ASSET_STORE, 'readonly').objectStore(ASSET_STORE).getAllKeys();
    request.onsuccess = () => resolve(request.result.map(String));
    request.onerror = () => reject(request.error);
  });
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(dataUrl)) return null;
  const response = await fetch(dataUrl);
  return response.blob();
}

async function loadAssetObjectUrl(key) {
  if (assetObjectUrls.has(key)) return assetObjectUrls.get(key);
  const blob = await getAsset(key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  assetObjectUrls.set(key, url);
  return url;
}

function revokeAssetObjectUrl(key) {
  const url = assetObjectUrls.get(key);
  if (url) URL.revokeObjectURL(url);
  assetObjectUrls.delete(key);
}

async function migrateLegacyAssets() {
  let changed = false;
  if (/^data:image\//i.test(state.settings.bgImage || '') && state.settings.bgType === 'image') {
    try {
      const blob = await dataUrlToBlob(state.settings.bgImage);
      if (blob) {
        await putAsset(BACKGROUND_ASSET_KEY, blob);
        state.settings.bgImage = '';
        changed = true;
      }
    } catch {}
  }
  for (const item of state.items) {
    if (!/^data:image\//i.test(item.icon || '')) continue;
    try {
      const blob = await dataUrlToBlob(item.icon);
      if (blob) {
        await putAsset(`icon:${item.id}`, blob);
        item.icon = '';
        item.iconAsset = true;
        changed = true;
      }
    } catch {}
  }
  if (changed) await Promise.all([saveSettings(), saveItems()]);
}

async function resizeImageFile(file, maxBytes, maxWidth, maxHeight, outputType = 'image/jpeg') {
  if (file.size > maxBytes) throw new Error('image-too-large');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('image-processing-failed')), outputType, 0.88);
  });
}

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */

init();

async function init() {
  const params = new URLSearchParams(location.search);
  const data = await chrome.storage.local.get(['items', 'settings']);
  state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };

  if (Array.isArray(data.items)) {
    state.items = data.items;
  } else {
    state.items = DEFAULT_ITEMS.map((item, i) => ({ id: crypto.randomUUID(), icon: '', r: 0, c: i, ...item }));
  }
  await migrateLegacyAssets();
  if (!Array.isArray(data.items)) await saveItems();

  // Si el usuario ha desactivado "usar como nueva pestaña", volvemos a la página normal del navegador
  // (salvo que la página se haya abierto a propósito con el icono de la extensión).
  if (!state.settings.alwaysNewTab && !params.has('force') && (await redirectToBrowserNtp())) return;
  sessionStorage.removeItem(REDIRECT_FLAG);

  // Foco en el buscador: Chrome/Edge dejan el cursor en la barra de direcciones cuando una extensión
  // sustituye la pestaña nueva, y solo lo pasan a la página si esta navega con location.replace().
  // Recargamos una vez (?focus=1); a cambio, la barra de direcciones muestra la dirección de la extensión.
  if (state.settings.focusSearch && !params.has('force') && !params.has('focus')) {
    location.replace(`${location.pathname}?focus=1`);
    return;
  }

  // Los iconos sin casilla (versiones anteriores) se colocan en orden.
  if (normalizePositions()) await saveItems();

  await discoverLocales();
  await loadLocale(state.settings.language);

  applyTheme();
  applyBackground();
  applyLabels();
  setLockMode(state.settings.lockMode, false);
  render();
  bindUI();
  document.body.classList.remove('loading');
  focusSearch();
}

function focusSearch() {
  if (document.querySelector('dialog[open]')) return;
  $('#q').focus({ preventScroll: true });
}

function browserNtpUrl() {
  const brands = navigator.userAgentData?.brands;
  const isEdge = brands?.some((brand) => brand.brand === 'Microsoft Edge')
    || /Edg(?:e|A|i)?\//.test(navigator.userAgent);
  return isEdge ? EDGE_NTP : CHROME_NTP;
}

async function redirectToBrowserNtp() {
  // La marca evita un bucle infinito si el navegador vuelve a aplicar el override.
  if (sessionStorage.getItem(REDIRECT_FLAG) === '1') return false;
  sessionStorage.setItem(REDIRECT_FLAG, '1');
  try {
    const tab = await chrome.tabs.getCurrent();
    if (!tab) return false;
    await chrome.tabs.update(tab.id, { url: browserNtpUrl() });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Tema y fondo                                                        */
/* ------------------------------------------------------------------ */

function hexRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme === 'light' ? 'light' : 'dark';
  const accent = state.settings.accentColor;
  if (/^#[0-9a-f]{6}$/i.test(accent || '')) {
    const { r, g, b } = hexRgb(accent);
    document.documentElement.style.setProperty('--accent', `rgba(${r}, ${g}, ${b}, .72)`);
    document.documentElement.style.setProperty('--accent-hover', `rgba(${r}, ${g}, ${b}, .88)`);
    document.documentElement.style.setProperty('--surface', `rgba(${r}, ${g}, ${b}, .18)`);
    document.documentElement.style.setProperty('--surface-focus', `rgba(${r}, ${g}, ${b}, .30)`);
    document.documentElement.style.setProperty('--surface-line', `rgba(${r}, ${g}, ${b}, .32)`);
    document.documentElement.style.setProperty('--surface-line-focus', `rgba(${r}, ${g}, ${b}, .72)`);
    document.documentElement.style.setProperty('--ui-hover', `rgba(${r}, ${g}, ${b}, .24)`);
    document.documentElement.style.setProperty('--surface-shadow', `0 8px 28px rgba(${r}, ${g}, ${b}, .22), 0 0 18px rgba(${r}, ${g}, ${b}, .12)`);
    document.documentElement.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, .24)`);
    document.documentElement.style.setProperty('--accent-shadow', `0 0 22px rgba(${r}, ${g}, ${b}, .42), 0 6px 20px rgba(${r}, ${g}, ${b}, .18)`);
  } else {
    for (const property of [
      '--accent', '--accent-hover', '--surface', '--surface-focus', '--surface-line',
      '--surface-line-focus', '--ui-hover', '--surface-shadow', '--accent-glow',
      '--accent-shadow',
    ]) document.documentElement.style.removeProperty(property);
  }
}

function applyBackground() {
  const { bgType, bgColor, bgImage, bgDim, bgDimColor } = state.settings;
  const useImage = bgType === 'image' && Boolean(bgImage);
  const bg = $('#bg');
  bg.style.backgroundColor = bgColor;
  if (useImage) {
    bg.style.backgroundImage = `url(${JSON.stringify(bgImage)})`;
  } else if (bgType === 'image') {
    loadAssetObjectUrl(BACKGROUND_ASSET_KEY).then((url) => {
      bg.style.backgroundImage = url ? `url(${JSON.stringify(url)})` : 'none';
    }).catch(() => { bg.style.backgroundImage = 'none'; });
  } else {
    bg.style.backgroundImage = 'none';
  }
  // Capa de color sobre la imagen
  const dim = $('#bg-dim');
  dim.style.backgroundColor = bgDimColor;
  dim.style.opacity = useImage ? String(bgDim / 100) : '0';
  // Fondo claro (color claro, o capa clara e intensa sobre la imagen): ajusta líneas, resaltados y el «+».
  // El color del texto de los iconos no cambia solo: lo elige el usuario (ver applyLabels).
  const lightBackground = useImage ? bgDim >= 55 && luminance(bgDimColor) > 0.6 : luminance(bgColor) > 0.6;
  document.body.classList.toggle('bg-light', lightBackground);
}

// Texto bajo los iconos: mostrar/ocultar, color y sombra
function applyLabels() {
  const { showLabels, labelColor, labelShadowEnabled, labelShadowColor } = state.settings;
  grid.classList.toggle('no-labels', !showLabels);
  document.body.style.setProperty('--label-color', labelColor);
  document.body.style.setProperty(
    '--label-shadow',
    showLabels && labelShadowEnabled
      ? `0 1px 3px ${labelShadowColor}`
      : 'none',
  );
}

function luminance(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return 0;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/* ------------------------------------------------------------------ */
/* Modos: acceso y ordenación / edición                                */
/* ------------------------------------------------------------------ */

function setLockMode(on, save = true) {
  state.settings.lockMode = on;
  if (on && editMode) setEditMode(false);

  document.body.classList.toggle('locked', on);
  const button = $('#btn-lock');
  const lockLabel = on ? t('deactivateLock') : t('activateLock');
  button.setAttribute('aria-label', lockLabel);
  button.title = lockLabel;

  for (const tile of grid.querySelectorAll('.tile')) tile.draggable = !on;
  if (dlgSettings.open) dlgSettings.close();
  if (on) dlgItem.close();

  if (save) saveSettings();
}

function setEditMode(on) {
  editMode = on;
  document.body.classList.toggle('editing', on);
  const button = $('#btn-edit');
  const label = on ? t('exitEditMode') : t('editMode');
  button.setAttribute('aria-pressed', String(on));
  button.setAttribute('aria-label', label);
  button.title = label;
}

/* ------------------------------------------------------------------ */
/* Cuadrícula por casillas                                             */
/* ------------------------------------------------------------------ */

const hasPos = (item) => Number.isInteger(item.r) && Number.isInteger(item.c) && item.r >= 0 && item.c >= 0;

// Columnas = las de ajustes (o más, si algún icono queda más a la derecha).
// Filas = las de ajustes, y siempre una fila libre bajo el último icono para poder seguir creciendo.
function gridSize() {
  let cols = state.settings.gridCols;
  let lastRow = -1;
  for (const item of state.items) {
    if (!hasPos(item)) continue;
    cols = Math.max(cols, item.c + 1);
    lastRow = Math.max(lastRow, item.r);
  }
  return { cols, rows: Math.max(state.settings.gridRows, lastRow + 2) };
}

function firstFreeCell() {
  const { cols } = gridSize();
  const taken = new Set(state.items.filter(hasPos).map((i) => `${i.r},${i.c}`));
  for (let r = 0; ; r++) {
    for (let c = 0; c < cols; c++) {
      if (!taken.has(`${r},${c}`)) return { r, c };
    }
  }
}

// Da casilla a los iconos que no la tienen (o que comparten casilla). Devuelve true si cambió algo.
function normalizePositions() {
  const seen = new Set();
  const loose = [];
  for (const item of state.items) {
    const key = `${item.r},${item.c}`;
    if (hasPos(item) && !seen.has(key)) seen.add(key);
    else loose.push(item);
  }
  for (const item of loose) {
    delete item.r;
    delete item.c;
  }
  for (const item of loose) Object.assign(item, firstFreeCell());
  return loose.length > 0;
}

function render() {
  const { cols, rows } = gridSize();
  grid.style.setProperty('--cols', String(cols));
  const byPos = new Map(state.items.filter(hasPos).map((i) => [`${i.r},${i.c}`, i]));

  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = el('div', { className: 'cell' });
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      const item = byPos.get(`${r},${c}`);
      cell.append(item ? createTile(item) : createEmptySlot(r, c));
      cells.push(cell);
    }
  }
  grid.replaceChildren(...cells);
}

function createTile(item) {
  const tile = el('div', { className: 'tile', draggable: !state.settings.lockMode });
  tile.dataset.id = item.id;

  const link = el('a', {
    className: 'link',
    href: item.url,
    target: '_self',
    rel: 'noopener',
    draggable: false,
    title: item.title,
  });
  link.addEventListener('click', (e) => {
    if (e.button !== 0) return;
    // Modo edición: el clic edita el acceso en lugar de abrirlo.
    if (editMode) {
      e.preventDefault();
      openItemDialog(item);
      return;
    }
    // La opción de pestaña nueva es explícita y prevalece sobre la apertura en ventana de app.
    if (state.settings.openLinksInNewTab) {
      e.preventDefault();
      chrome.tabs.create({ url: item.url });
      return;
    }
    // Si no se solicita una pestaña nueva, dejamos el clic nativo para que Chrome pueda
    // abrir la webapp en su ventana cuando esa app tenga activada la captura de enlaces.
    if (state.settings.openAppsInWindow && /^https?:/i.test(item.url)) return;
  });

  link.setAttribute('aria-label', item.title); // el nombre sigue disponible aunque el texto esté oculto

  link.addEventListener('keydown', async (e) => {
    if (!editMode || state.settings.lockMode) return;
    const directions = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const direction = directions[e.key];
    if (!direction) return;

    e.preventDefault();
    const r = item.r + direction[0];
    const c = item.c + direction[1];
    if (r < 0 || c < 0) return;
    const other = state.items.find((entry) => entry.r === r && entry.c === c);
    if (other) {
      other.r = item.r;
      other.c = item.c;
    }
    item.r = r;
    item.c = c;
    render();
    await saveItems();
    const movedTile = [...grid.querySelectorAll('.tile')].find((tile) => tile.dataset.id === item.id);
    movedTile?.querySelector('.link')?.focus();
  });

  // En modo edición tampoco se abre con el clic central
  link.addEventListener('auxclick', (e) => {
    if (editMode) e.preventDefault();
  });

  const icon = el('span', { className: 'icon' });
  fillIcon(icon, item);
  link.append(icon, el('span', { className: 'label', textContent: item.title }));

  const actions = el(
    'div',
    { className: 'actions' },
    actionButton('✎', t('itemHeadingEdit'), () => openItemDialog(item)),
    actionButton('✕', t('delete'), () => deleteItem(item)),
  );

  tile.append(link, actions);
  return tile;
}

function createEmptySlot(r, c) {
  const slot = el('button', { type: 'button', className: 'slot', textContent: '+', title: 'Añadir acceso aquí' });
  slot.setAttribute('aria-label', 'Añadir acceso en esta casilla');
  slot.addEventListener('click', () => openItemDialog(null, { r, c }));
  return slot;
}

function actionButton(glyph, label, onClick) {
  const button = el('button', { type: 'button', className: 'act', textContent: glyph, title: label });
  button.setAttribute('aria-label', label);
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return button;
}

function faviconUrl(pageUrl) {
  const url = new URL(chrome.runtime.getURL('/_favicon/'));
  url.searchParams.set('pageUrl', pageUrl);
  url.searchParams.set('size', '64');
  return url.toString();
}

function colorFor(text) {
  let hue = 0;
  for (const ch of text) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hue} 55% 45%)`;
}

// Icono personalizado → favicon del sitio → letra inicial
async function fillIcon(box, item) {
  let uploadedIcon = null;
  if (item.iconAsset) {
    try {
      uploadedIcon = await loadAssetObjectUrl(`icon:${item.id}`);
    } catch {}
  }
  const sources = [item.icon, uploadedIcon, faviconUrl(item.url)].filter(Boolean);
  let index = 0;
  const img = el('img', { alt: '', draggable: false });
  img.addEventListener('error', () => {
    index += 1;
    if (index < sources.length) {
      img.src = sources[index];
      return;
    }
    box.classList.add('letter');
    box.style.background = colorFor(item.title);
    box.textContent = (item.title.trim()[0] || '?').toUpperCase();
  });
  img.src = sources[0];
  box.append(img);
}

/* ------------------------------------------------------------------ */
/* Añadir / editar / eliminar                                          */
/* ------------------------------------------------------------------ */

function normalizeUrl(raw) {
  let value = raw.trim();
  if (!value) return null;
  if (!/^(https?|chrome):/i.test(value)) value = 'https://' + value;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'chrome:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function openItemDialog(item = null, cell = null) {
  editingId = item ? item.id : null;
  pendingCell = item ? null : cell;
  pendingIconFile = null;
  pendingIconClear = false;
  $('#f-icon-file').value = '';
  $('#item-heading').textContent = item ? 'Editar acceso' : 'Añadir acceso';
  fTitle.value = item ? item.title : '';
  fUrl.value = item ? item.url : '';
  fIcon.value = item ? item.icon || '' : '';
  fUrl.setCustomValidity('');
  dlgItem.showModal();
  (item ? fTitle : fUrl).focus();
}

async function deleteItem(item) {
  if (!confirm(t('deleteItem', { title: item.title }))) return;
  state.items = state.items.filter((i) => i.id !== item.id);
  await deleteAsset(`icon:${item.id}`);
  revokeAssetObjectUrl(`icon:${item.id}`);
  render();
  await saveItems();
}

function bindItemDialog() {
  fUrl.addEventListener('input', () => fUrl.setCustomValidity(''));
  $('#item-cancel').addEventListener('click', () => dlgItem.close());
  $('#f-icon-file').addEventListener('change', (e) => {
    pendingIconFile = e.target.files[0] || null;
    if (pendingIconFile) pendingIconClear = false;
  });
  $('#f-icon-clear').addEventListener('click', () => {
    pendingIconClear = true;
    pendingIconFile = null;
    $('#f-icon-file').value = '';
    fIcon.value = '';
  });

  $('#form-item').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = normalizeUrl(fUrl.value);
    if (!url) {
      fUrl.setCustomValidity(t('invalidUrl'));
      fUrl.reportValidity();
      return;
    }
    const title = fTitle.value.trim() || new URL(url).hostname.replace(/^www\./, '') || url;
    const icon = fIcon.value.trim();
    const itemId = editingId || crypto.randomUUID();

    try {
      if (pendingIconClear) {
        await deleteAsset(`icon:${itemId}`);
        revokeAssetObjectUrl(`icon:${itemId}`);
      } else if (pendingIconFile) {
        const blob = await resizeImageFile(pendingIconFile, MAX_ICON_BYTES, 128, 128);
        await deleteAsset(`icon:${itemId}`);
        await putAsset(`icon:${itemId}`, blob);
        revokeAssetObjectUrl(`icon:${itemId}`);
        pendingIconClear = false;
      } else if (icon) {
        await deleteAsset(`icon:${itemId}`);
        revokeAssetObjectUrl(`icon:${itemId}`);
      } else {
        await deleteAsset(`icon:${itemId}`);
        revokeAssetObjectUrl(`icon:${itemId}`);
      }
    } catch (error) {
      alert(error.message === 'image-too-large'
        ? 'Icon image exceeds the 2 MB limit.'
        : t('imageError'));
      return;
    }

    if (editingId) {
      const existing = state.items.find((i) => i.id === editingId);
      if (existing) {
        Object.assign(existing, { title, url });
        if (pendingIconClear) {
          existing.icon = '';
          existing.iconAsset = false;
        } else if (pendingIconFile) {
          existing.icon = '';
          existing.iconAsset = true;
        } else {
          existing.icon = icon;
          existing.iconAsset = false;
        }
      }
    } else {
      const newItem = { id: itemId, title, url, icon: pendingIconFile ? '' : icon, iconAsset: Boolean(pendingIconFile), ...(pendingCell || firstFreeCell()) };
      state.items.push(newItem);
    }
    render();
    dlgItem.close();
    pendingIconFile = null;
    pendingIconClear = false;
    $('#f-icon-file').value = '';
    await saveItems();
  });
}

/* ------------------------------------------------------------------ */
/* Arrastrar y soltar en casillas (vacías = mover, ocupadas = intercambiar) */
/* ------------------------------------------------------------------ */

function bindGrid() {
  let dragId = null;
  let overCell = null;

  const clearDrag = () => {
    dragId = null;
    overCell = null;
    grid.classList.remove('drag-active');
    grid.querySelectorAll('.over, .dragging').forEach((n) => n.classList.remove('over', 'dragging'));
  };

  grid.addEventListener('dragstart', (e) => {
    if (state.settings.lockMode) {
      e.preventDefault();
      return;
    }
    const tile = e.target.closest('.tile');
    if (!tile) return;
    dragId = tile.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    requestAnimationFrame(() => {
      tile.classList.add('dragging');
      grid.classList.add('drag-active');
    });
  });

  grid.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (cell !== overCell) {
      overCell?.classList.remove('over');
      cell.classList.add('over');
      overCell = cell;
    }
  });

  grid.addEventListener('drop', async (e) => {
    if (!dragId) return;
    e.preventDefault();
    const cell = e.target.closest('.cell');
    const moving = state.items.find((i) => i.id === dragId);
    let changed = false;

    if (cell && moving) {
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      if (moving.r !== r || moving.c !== c) {
        const other = state.items.find((i) => i !== moving && i.r === r && i.c === c);
        if (other) {
          other.r = moving.r;
          other.c = moving.c;
        }
        moving.r = r;
        moving.c = c;
        changed = true;
      }
    }
    clearDrag();
    if (changed) {
      render();
      await saveItems();
    }
  });

  grid.addEventListener('dragend', clearDrag);
}

/* ------------------------------------------------------------------ */
/* Exportar / importar configuración y marcadores (JSON)                            */
/* ------------------------------------------------------------------ */

function downloadJson(payload, namePrefix) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a', {
    href: url,
    download: `${namePrefix}-${new Date().toISOString().slice(0, 10)}.json`,
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportExtensionConfig() {
  const settings = { ...state.settings };
  delete settings.gridCols;
  delete settings.gridRows;
  let backgroundAsset = null;
  if (settings.bgType === 'image' && !settings.bgImage) {
    try {
      const blob = await getAsset(BACKGROUND_ASSET_KEY);
      if (blob) backgroundAsset = await blobToDataUrl(blob);
    } catch {}
  }
  downloadJson({
    format: `${EXPORT_FORMAT}-config`,
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    backgroundAsset,
  }, 'custom-start-page-config');
}

async function exportBookmarks() {
  const items = [];
  for (const item of state.items) {
    const exported = { ...item };
    if (item.iconAsset) {
      try {
        const blob = await getAsset(`icon:${item.id}`);
        exported.iconAsset = blob ? await blobToDataUrl(blob) : null;
      } catch {
        exported.iconAsset = null;
      }
      delete exported.icon;
    }
    items.push(exported);
  }
  downloadJson({
    format: `${EXPORT_FORMAT}-bookmarks`,
    version: 1,
    exportedAt: new Date().toISOString(),
    gridCols: state.settings.gridCols,
    gridRows: state.settings.gridRows,
    items,
  }, 'custom-start-page-bookmarks');
}

const isImageSource = (v) => typeof v === 'string' && (/^data:image\//i.test(v) || /^https?:\/\//i.test(v));

function clampNumber(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function sanitizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS };
  if (typeof raw.alwaysNewTab === 'boolean') s.alwaysNewTab = raw.alwaysNewTab;
  if (raw.theme === 'light' || raw.theme === 'dark') s.theme = raw.theme;
  if (raw.bgType === 'color' || raw.bgType === 'image') s.bgType = raw.bgType;
  if (typeof raw.bgColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.bgColor)) s.bgColor = raw.bgColor;
  if (isImageSource(raw.bgImage)) s.bgImage = raw.bgImage;
  s.bgDim = clampNumber(raw.bgDim, 0, 100, s.bgDim);
  if (typeof raw.bgDimColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.bgDimColor)) s.bgDimColor = raw.bgDimColor;
  if (typeof raw.focusSearch === 'boolean') s.focusSearch = raw.focusSearch;
  if (typeof raw.showLabels === 'boolean') s.showLabels = raw.showLabels;
  if (typeof raw.labelColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.labelColor)) s.labelColor = raw.labelColor;
  if (typeof raw.labelShadowEnabled === 'boolean') s.labelShadowEnabled = raw.labelShadowEnabled;
  if (typeof raw.labelShadowColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.labelShadowColor)) s.labelShadowColor = raw.labelShadowColor;
  if (typeof raw.accentColor === 'string' && (raw.accentColor === '' || /^#[0-9a-f]{6}$/i.test(raw.accentColor))) s.accentColor = raw.accentColor;
  s.gridCols = clampNumber(raw.gridCols, 3, MAX_COLS, s.gridCols);
  s.gridRows = clampNumber(raw.gridRows, 1, 12, s.gridRows);
  if (typeof raw.openAppsInWindow === 'boolean') s.openAppsInWindow = raw.openAppsInWindow;
  if (typeof raw.openLinksInNewTab === 'boolean') s.openLinksInNewTab = raw.openLinksInNewTab;
  if (typeof raw.lockMode === 'boolean') s.lockMode = raw.lockMode;
  if (typeof raw.language === 'string' && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(raw.language)) s.language = raw.language;
  return s;
}

async function sanitizeItems(raw) {
  const items = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const url = typeof entry.url === 'string' ? normalizeUrl(entry.url) : null;
    if (!url) continue;
    const title =
      (typeof entry.title === 'string' ? entry.title.trim().slice(0, 60) : '') ||
      new URL(url).hostname.replace(/^www\./, '') ||
      url;
    const item = { id: crypto.randomUUID(), title, url, icon: isImageSource(entry.icon) ? entry.icon : '', iconAsset: false };
    if (typeof entry.iconAsset === 'string') {
      try {
        const blob = await dataUrlToBlob(entry.iconAsset);
        if (blob) {
          await putAsset(`icon:${item.id}`, blob);
          item.icon = '';
          item.iconAsset = true;
        }
      } catch {}
    }
    if (Number.isInteger(entry.r) && Number.isInteger(entry.c) && entry.r >= 0 && entry.c >= 0 && entry.r < MAX_ROWS && entry.c < MAX_COLS) {
      item.r = entry.r;
      item.c = entry.c;
    }
    items.push(item);
  }
  return items;
}

async function readJsonFile(file) {
  try {
    return JSON.parse(await file.text());
  } catch {
    alert(t('invalidJson'));
    return null;
  }
}

async function importExtensionConfig(file) {
  const data = await readJsonFile(file);
  if (data?.format && data.format !== `${EXPORT_FORMAT}-config`) {
    alert(t('invalidConfig'));
    return;
  }
  if (!data || typeof data.settings !== 'object' || data.settings === null) {
    // Accept legacy combined exports.
    if (!data || typeof data.settings !== 'object' || data.settings === null) {
      alert(t('invalidConfig'));
      return;
    }
  }
  if (!confirm(t('replaceConfig', { summary: t('extensionConfig') }))) return;

  const gridCols = state.settings.gridCols;
  const gridRows = state.settings.gridRows;
  state.settings = sanitizeSettings(data.settings);
  state.settings.gridCols = gridCols;
  state.settings.gridRows = gridRows;
  if (typeof data.backgroundAsset === 'string') {
    try {
      const blob = await dataUrlToBlob(data.backgroundAsset);
      if (blob) {
        await deleteAsset(BACKGROUND_ASSET_KEY);
        await putAsset(BACKGROUND_ASSET_KEY, blob);
        revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
        state.settings.bgImage = '';
        state.settings.bgType = 'image';
      }
    } catch {
      alert(t('imageError'));
    }
  } else if (/^data:image\//i.test(state.settings.bgImage || '')) {
    try {
      const blob = await dataUrlToBlob(state.settings.bgImage);
      if (blob) {
        await deleteAsset(BACKGROUND_ASSET_KEY);
        await putAsset(BACKGROUND_ASSET_KEY, blob);
        revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
        state.settings.bgImage = '';
        state.settings.bgType = 'image';
      }
    } catch {
      alert(t('imageError'));
    }
  }
  if (state.settings.bgType !== 'image' || state.settings.bgImage
    || (!data.backgroundAsset && !/^data:image\//i.test(data.settings?.bgImage || ''))) {
    await deleteAsset(BACKGROUND_ASSET_KEY);
    revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
  }
  await loadLocale(state.settings.language);
  applyTheme();
  applyBackground();
  applyLabels();
  setLockMode(state.settings.lockMode, false);
  render();
  syncSettingsUI();
  await saveSettings();
}

async function importBookmarks(file) {
  const data = await readJsonFile(file);
  if (!data || !Array.isArray(data.items)) {
    alert(t('invalidBookmarks'));
    return;
  }
  const items = await sanitizeItems(data.items);
  if (!confirm(t('replaceConfig', { summary: `${items.length} ${t('bookmarks')}` }))) {
    try {
      const referencedKeys = new Set(state.items.filter((item) => item.iconAsset).map((item) => `icon:${item.id}`));
      for (const key of await listAssetKeys()) {
        if (key.startsWith('icon:') && !referencedKeys.has(key)) await deleteAsset(key);
      }
    } catch {}
    return;
  }

  state.items = items;
  state.settings.gridCols = clampNumber(data.gridCols, 3, MAX_COLS, state.settings.gridCols);
  state.settings.gridRows = clampNumber(data.gridRows, 1, 12, state.settings.gridRows);
  normalizePositions();
  try {
    const referencedKeys = new Set(items.filter((item) => item.iconAsset).map((item) => `icon:${item.id}`));
    for (const key of await listAssetKeys()) {
      if (key.startsWith('icon:') && !referencedKeys.has(key)) await deleteAsset(key);
    }
  } catch {}
  render();
  syncSettingsUI();
  await Promise.all([saveItems(), saveSettings()]);
}

/* ------------------------------------------------------------------ */
/* Ajustes                                                             */
/* ------------------------------------------------------------------ */

function syncSettingsUI() {
  const s = state.settings;
  $('#s-always').checked = s.alwaysNewTab;
  $('#s-focus').checked = s.focusSearch;
  document.querySelector(`input[name="theme"][value="${s.theme}"]`).checked = true;
  document.querySelector(`input[name="bgType"][value="${s.bgType}"]`).checked = true;
  $('#s-color').value = s.bgColor;
  $('#s-dim').value = s.bgDim;
  $('#s-dim-color').value = s.bgDimColor;
  $('#s-labels').checked = s.showLabels;
  $('#s-label-color').value = s.labelColor;
  $('#s-label-color').disabled = !s.showLabels;
  $('#s-label-shadow-enabled').checked = s.labelShadowEnabled;
  $('#s-label-shadow-color').value = s.labelShadowColor;
  $('#s-label-shadow-enabled').disabled = !s.showLabels;
  $('#s-label-shadow-color').disabled = !s.showLabels || !s.labelShadowEnabled;
  $('#s-imgurl').value = s.bgImage && !s.bgImage.startsWith('data:') ? s.bgImage : '';
  $('#grp-image').hidden = s.bgType !== 'image';
  $('#s-cols').value = s.gridCols;
  $('#s-rows').value = s.gridRows;
  $('#s-appwin').checked = s.openAppsInWindow;
  $('#s-links-newtab').checked = s.openLinksInNewTab;
  $('#s-language').value = s.language;
  $('#s-accent-color').value = /^#[0-9a-f]{6}$/i.test(s.accentColor) ? s.accentColor : '#404040';
}

function bindGridSizeInput(selector, key, min, max) {
  $(selector).addEventListener('change', async (e) => {
    const value = parseInt(e.target.value, 10);
    state.settings[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : DEFAULT_SETTINGS[key];
    e.target.value = String(state.settings[key]);
    render();
    await saveSettings();
  });
}

function bindSettings() {
  $('#btn-settings').addEventListener('click', () => {
    syncSettingsUI();
    $('#btn-settings').setAttribute('aria-pressed', 'true');
    dlgSettings.showModal();
  });
  $('#s-close').addEventListener('click', () => dlgSettings.close());
  dlgSettings.addEventListener('close', () => $('#btn-settings').setAttribute('aria-pressed', 'false'));

  $('#s-always').addEventListener('change', (e) => { state.settings.alwaysNewTab = e.target.checked; saveSettings(); });
  $('#s-focus').addEventListener('change', (e) => { state.settings.focusSearch = e.target.checked; saveSettings(); });

  document.querySelectorAll('input[name="theme"]').forEach((radio) =>
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.settings.theme = radio.value;
      applyTheme();
      saveSettings();
    }),
  );

  document.querySelectorAll('input[name="bgType"]').forEach((radio) =>
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.settings.bgType = radio.value;
      syncSettingsUI();
      applyBackground();
      saveSettings();
    }),
  );

  $('#s-color').addEventListener('input', (e) => { state.settings.bgColor = e.target.value; applyBackground(); });
  $('#s-color').addEventListener('change', () => saveSettings());
  $('#s-dim').addEventListener('input', (e) => { state.settings.bgDim = Number(e.target.value); applyBackground(); });
  $('#s-dim').addEventListener('change', () => saveSettings());
  $('#s-dim-color').addEventListener('input', (e) => { state.settings.bgDimColor = e.target.value; applyBackground(); });
  $('#s-dim-color').addEventListener('change', () => saveSettings());

  $('#s-labels').addEventListener('change', (e) => {
    state.settings.showLabels = e.target.checked;
    $('#s-label-color').disabled = !e.target.checked;
    $('#s-label-shadow-enabled').disabled = !e.target.checked;
    $('#s-label-shadow-color').disabled = !e.target.checked || !state.settings.labelShadowEnabled;
    applyLabels();
    saveSettings();
  });
  $('#s-label-color').addEventListener('input', (e) => { state.settings.labelColor = e.target.value; applyLabels(); });
  $('#s-label-color').addEventListener('change', () => saveSettings());
  $('#s-label-shadow-enabled').addEventListener('change', (e) => {
    state.settings.labelShadowEnabled = e.target.checked;
    $('#s-label-shadow-color').disabled = !e.target.checked;
    applyLabels();
    saveSettings();
  });
  $('#s-label-shadow-color').addEventListener('input', (e) => { state.settings.labelShadowColor = e.target.value; applyLabels(); });
  $('#s-label-shadow-color').addEventListener('change', () => saveSettings());

  $('#s-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await resizeImageFile(file, MAX_BACKGROUND_BYTES, 2560, 1600);
      await deleteAsset(BACKGROUND_ASSET_KEY);
      await putAsset(BACKGROUND_ASSET_KEY, blob);
      revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
      state.settings.bgImage = '';
      state.settings.bgType = 'image';
      applyBackground();
      syncSettingsUI();
      await saveSettings();
    } catch (error) {
      alert(error.message === 'image-too-large'
        ? 'Background image exceeds the 20 MB limit.'
        : t('imageError'));
    }
  });

  $('#s-imgurl').addEventListener('change', async (e) => {
    const value = e.target.value.trim();
    if (!value) return;
    await deleteAsset(BACKGROUND_ASSET_KEY);
    revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
    state.settings.bgImage = value;
    state.settings.bgType = 'image';
    applyBackground();
    syncSettingsUI();
    await saveSettings();
  });

  $('#s-clear').addEventListener('click', async () => {
    await deleteAsset(BACKGROUND_ASSET_KEY);
    revokeAssetObjectUrl(BACKGROUND_ASSET_KEY);
    state.settings.bgImage = '';
    state.settings.bgType = 'color';
    applyBackground();
    syncSettingsUI();
    await saveSettings();
  });

  bindGridSizeInput('#s-cols', 'gridCols', 3, MAX_COLS);
  bindGridSizeInput('#s-rows', 'gridRows', 1, 12);
  $('#s-appwin').addEventListener('change', (e) => { state.settings.openAppsInWindow = e.target.checked; saveSettings(); });
  $('#s-links-newtab').addEventListener('change', (e) => { state.settings.openLinksInNewTab = e.target.checked; saveSettings(); });

  $('#s-export-config').addEventListener('click', exportExtensionConfig);
  $('#s-import-config').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) await importExtensionConfig(file);
  });
  $('#s-export-bookmarks').addEventListener('click', exportBookmarks);
  $('#s-import-bookmarks').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) await importBookmarks(file);
  });

  $('#s-language').addEventListener('change', async (e) => {
    if (!availableLocales.includes(e.target.value)) return;
    state.settings.language = e.target.value;
    await loadLocale(state.settings.language);
    saveSettings();
  });

  $('#s-accent-color').addEventListener('input', (e) => {
    state.settings.accentColor = e.target.value;
    applyTheme();
  });
  $('#s-accent-color').addEventListener('change', () => saveSettings());
  $('#s-accent-clear').addEventListener('click', () => {
    state.settings.accentColor = '';
    applyTheme();
    syncSettingsUI();
    saveSettings();
  });
}

/* ------------------------------------------------------------------ */

function bindUI() {
  $('#search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#q').value.trim();
    if (text) chrome.search.query({ text, disposition: 'CURRENT_TAB' });
  });
  $('#btn-edit').addEventListener('click', () => setEditMode(!editMode));
  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) focusSearch();
  });
  bindGrid();
  bindItemDialog();
  bindSettings();
  $('#btn-lock').addEventListener('click', () => setLockMode(!state.settings.lockMode));
}

let translations = {};
let fallbackTranslations = {};

async function loadLocale(locale) {
  const safeLocale = availableLocales.includes(locale) ? locale : (availableLocales.includes('en') ? 'en' : availableLocales[0]);
  if (!safeLocale) return;
  const load = async (code) => {
    const url = chrome.runtime.getURL(`_locales/${code}/messages.json`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load locale ${code}`);
    const messages = await response.json();
    return Object.fromEntries(
      Object.entries(messages).map(([key, entry]) => [key, entry.message]),
    );
  };
  try {
    fallbackTranslations = await load('en').catch(() => ({}));
    translations = safeLocale === 'en' ? fallbackTranslations : await load(safeLocale).catch(() => fallbackTranslations);
  } catch {
    fallbackTranslations = {};
    translations = {};
  }
  applyLanguage();
}

let availableLocales = [];

async function discoverLocales() {
  const indexUrl = chrome.runtime.getURL('_locales/index.json');
  const response = await fetch(indexUrl);
  if (!response.ok) return;
  const codes = await response.json();
  const select = $('#s-language');
  select.replaceChildren();
  availableLocales = [];
  for (const code of codes) {
    try {
      const localeResponse = await fetch(chrome.runtime.getURL(`_locales/${code}/messages.json`));
      if (!localeResponse.ok) continue;
      const locale = await localeResponse.json();
      if (typeof locale.languageName?.message !== 'string') continue;
      const option = document.createElement('option');
      option.value = code;
      option.textContent = locale.languageName.message;
      select.append(option);
      availableLocales.push(code);
    } catch {}
  }
  if (!availableLocales.includes(state.settings.language)) {
    state.settings.language = availableLocales.includes('en') ? 'en' : availableLocales[0];
  }
  select.value = state.settings.language;
}

const t = (key, values = {}) => {
  let text = translations[key] ?? fallbackTranslations[key] ?? key;
  for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, value);
  return text;
};

function applyLanguage() {
  document.documentElement.lang = state.settings.language;
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((node) => { node.title = t(node.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria]').forEach((node) => { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => { node.placeholder = t(node.dataset.i18nPlaceholder); });
  $('#q').placeholder = t('searchPlaceholder');
  $('#q').setAttribute('aria-label', t('search'));
  $('#grid').setAttribute('aria-label', t('grid'));
  $('#item-heading').textContent = editingId ? t('itemHeadingEdit') : t('itemHeadingAdd');
  $('#dlg-settings h2').textContent = t('settings');
  $('#item-cancel').textContent = t('cancel');
  $('#form-item button[type="submit"]').textContent = t('save');
  $('#s-close').textContent = t('close');
  $('#f-title').placeholder = 'Gmail';
  $('#f-url').placeholder = 'https://mail.google.com';
  $('#f-icon').placeholder = t('iconPlaceholder');
}
