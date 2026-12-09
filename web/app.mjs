import {
  VENDOR_ID,
  PRODUCT_ID,
  CONFIG_SIZE,
  EEPROM_SIZE,
  KEYMAP_OFFSET,
  WHEEL_OFFSET,
  NORMAL_KEYMAP_ADDR,
  NORMAL_KEYMAP_SIZE,
  K808_CONTROLS,
  CONTROL_BY_ID,
  WHEEL_ACTIONS,
  LIGHT_MODES,
  KEY_GROUPS,
  MACRO_CODES,
  K808Device,
  controlOffset,
  normalControlOffset,
  keyLabel,
  wheelValue,
  setWheel,
  decodeLight,
  setLight,
  formatMacroSummary,
  planMacroOnImage,
  toHex,
  fromHex,
  equalBytes,
} from './protocol.mjs';

const $ = id => document.getElementById(id);

const CHECK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const WARN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
const KBD_MODE_CODE = 0xf4;

const CAP_CLASS = {
  green: 'cap-green',
  yellow: 'cap-amber',
  white: 'cap-white',
  knob: 'cap-knob',
};

const MOD_OPTIONS = [
  { code: 224, label: 'L-Ctrl', short: 'Ctrl' },
  { code: 225, label: 'L-Shift', short: 'Shift' },
  { code: 226, label: 'L-Alt', short: 'Alt' },
  { code: 227, label: 'L-Super', short: 'Super' },
  { code: 231, label: 'R-Super', short: 'R-Super' },
];

// Map protocol.mjs KEY_GROUPS into the 10 Vietnamese filter chips specified in design-handoff.md
const CATEGORY_DEFS = [
  { id: 'all',    label: 'Tất cả',           groups: null },
  { id: 'alnum',  label: 'Chữ & số',         groups: ['Letters', 'Numbers'] },
  { id: 'fkey',   label: 'F1–F24',           groups: ['Function'] },
  { id: 'nav',    label: 'Điều hướng',       groups: ['Navigation & Editing'] },
  { id: 'sym',    label: 'Ký tự',            groups: ['Symbols'] },
  { id: 'numpad', label: 'Numpad',           groups: ['Numpad'] },
  { id: 'mod',    label: 'Bổ trợ',           groups: ['Modifiers'] },
  { id: 'media',  label: 'Media',            groups: ['Media & Apps'] },
  { id: 'mouse',  label: 'Chuột & đặc biệt', groups: ['Mouse & Special'] },
  { id: 'led',    label: 'LED',              groups: ['LED Controls'] },
];

// KeyboardEvent.code -> USB HID Usage ID (for "Ghi từ bàn phím")
const DOM_CODE_TO_HID = (() => {
  const m = {};
  for (let i = 0; i < 26; i++) m[`Key${String.fromCharCode(65 + i)}`] = 4 + i;
  for (let i = 1; i <= 9; i++) m[`Digit${i}`] = 29 + i;
  m.Digit0 = 39;
  for (let i = 1; i <= 12; i++) m[`F${i}`] = 57 + i;
  for (let i = 13; i <= 24; i++) m[`F${i}`] = 91 + i;
  Object.assign(m, {
    Enter: 40, Escape: 41, Backspace: 42, Tab: 43, Space: 44,
    Minus: 45, Equal: 46, BracketLeft: 47, BracketRight: 48, Backslash: 49,
    Semicolon: 51, Quote: 52, Backquote: 53, Comma: 54, Period: 55, Slash: 56,
    CapsLock: 57, PrintScreen: 70, ScrollLock: 71, Pause: 72,
    Insert: 73, Home: 74, PageUp: 75, Delete: 76, End: 77, PageDown: 78,
    ArrowRight: 79, ArrowLeft: 80, ArrowDown: 81, ArrowUp: 82,
    NumLock: 83, NumpadDivide: 84, NumpadMultiply: 85, NumpadSubtract: 86,
    NumpadAdd: 87, NumpadEnter: 88, Numpad0: 98, NumpadDecimal: 99,
  });
  for (let i = 1; i <= 9; i++) m[`Numpad${i}`] = 88 + i;
  return m;
})();

const GRID_POS = {
  k1:         '1 / 1',
  k2:         '1 / 2',
  k3:         '1 / 3',
  k4:         '1 / 4',
  k5:         '1 / 5',
  k6:         '2 / 1',
  k7:         '2 / 2',
  k8:         '2 / 3',
  k9:         '2 / 4',
  kenter:     '2 / 5 / span 2 / span 1',
  knob_press: '3 / 1',
  k0:         '3 / 2 / span 1 / span 2',
  kdot:       '3 / 4',
};

const isDemoMode = new URLSearchParams(window.location.search).has('demo');

const state = {
  connState: 'disconnected', // disconnected | connecting | connected | lost
  dev: null,
  deviceState: null,        // { base, header, data, normalData, image? }
  draftData: null,          // Uint8Array(248) — Game Mode config
  draftNormalData: null,    // Uint8Array(160) — Normal Mode keymap (0x0020..0x00BF)
  activeLayer: 'game',      // 'game' | 'normal'
  pendingMacros: new Map(), // controlId -> { events, mode, mods, mainKey, summary } (Game Mode only)
  decodedMacros: new Map(), // slot -> { slot, addr, count, mode, events }
  selectedId: 'k1',
  activeTab: 'single',      // single | macro
  activeCategory: 'all',
  searchQuery: '',
  macroMods: new Set([224, 225]),
  macroMainKey: 23,         // T
  macroMode: 'repeat',
  recording: false,
  writing: false,
  logs: [],                 // { time, level: 'INFO'|'WARN'|'ERROR', msg }
  logFilter: 'all',         // all | warn
  toastTimer: null,
};

// ==================== LOGGING ====================
function addLog(msg, level = 'INFO') {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  state.logs.push({ time, level, msg });
  if (state.logs.length > 300) state.logs.shift();
  renderLogs();
}

function renderLogs() {
  const latest = state.logs[state.logs.length - 1];
  const latestEl = $('log-latest');
  if (latest) {
    latestEl.textContent = `${latest.time} · ${latest.msg}`;
    latestEl.classList.toggle('is-error', latest.level === 'ERROR');
  } else {
    latestEl.textContent = 'Chưa có nhật ký.';
    latestEl.classList.remove('is-error');
  }

  const list = $('log-list');
  const filtered = state.logFilter === 'warn'
    ? state.logs.filter(l => l.level === 'WARN' || l.level === 'ERROR')
    : state.logs;

  if (!filtered.length) {
    list.innerHTML = `<div class="log-row"><span class="log-time">—</span><span class="log-lvl">INFO</span><span class="log-msg">Không có mục nào.</span></div>`;
    return;
  }
  list.innerHTML = filtered.map(l => {
    const cls = l.level === 'ERROR' ? 'lvl-error' : l.level === 'WARN' ? 'lvl-warn' : '';
    return `<div class="log-row ${cls}"><span class="log-time">${l.time}</span><span class="log-lvl">${l.level}</span><span class="log-msg">${escapeHtml(l.msg)}</span></div>`;
  }).join('');
  list.scrollTop = list.scrollHeight;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ==================== TOAST & ERROR ALERT ====================
function showToast(title = 'Đã lưu & kiểm chứng thành công', sub = 'Bấm thử ngay trên K808.') {
  clearTimeout(state.toastTimer);
  $('toast-title').textContent = title;
  $('toast-sub').textContent = sub;
  $('toast').hidden = false;
  state.toastTimer = setTimeout(hideToast, 5000);
}

function hideToast() {
  clearTimeout(state.toastTimer);
  $('toast').hidden = true;
}

function showErrorAlert(title, body, { canRetrySave = false } = {}) {
  $('error-title').textContent = title;
  $('error-body').textContent = body;
  $('btn-retry-save').hidden = !canRetrySave;
  $('error-alert').hidden = false;
}

function hideErrorAlert() {
  $('error-alert').hidden = true;
}

// ==================== DIRTY CALCULATION ====================
function isControlDirty(id, layer = state.activeLayer) {
  if (!state.deviceState || !state.draftData) return false;
  if (layer === 'normal') {
    if (!state.deviceState.normalData || !state.draftNormalData) return false;
    const off = normalControlOffset(id);
    return state.deviceState.normalData[off] !== state.draftNormalData[off];
  }
  if (state.pendingMacros.has(id)) return true;
  const off = controlOffset(id);
  return state.deviceState.data[off] !== state.draftData[off];
}

function isLayerDirty(layer) {
  return K808_CONTROLS.some(ctrl => isControlDirty(ctrl.id, layer));
}

function isKnobDirty() {
  if (!state.deviceState || !state.draftData) return false;
  return state.deviceState.data[WHEEL_OFFSET] !== state.draftData[WHEEL_OFFSET];
}

function isRgbDirty() {
  if (!state.deviceState || !state.draftData) return false;
  const a = decodeLight(state.deviceState.data);
  const b = decodeLight(state.draftData);
  return a.mode !== b.mode || a.brightness !== b.brightness || a.speed !== b.speed;
}

function getDirtySummary() {
  const items = [];
  for (const ctrl of K808_CONTROLS) {
    if (isControlDirty(ctrl.id, 'game')) {
      items.push(ctrl.id === 'knob_press' ? 'Game: KNOB' : `Phím ${ctrl.label}`);
    }
  }
  for (const ctrl of K808_CONTROLS) {
    if (isControlDirty(ctrl.id, 'normal')) {
      items.push(ctrl.id === 'knob_press' ? 'Normal: KNOB' : `Normal: Phím ${ctrl.label}`);
    }
  }
  if (isKnobDirty()) items.push('Núm xoay');
  if (isRgbDirty()) items.push('Đèn nền RGB');
  return items;
}

/**
 * Validate KBD Mode (0xF4) layer-switch key presence across Game & Normal layers.
 * - Missing on either layer -> 'block' (prevents saving/writing)
 * - Present on both, but no overlapping key position -> 'warn' (soft warning, save allowed)
 * - Overlapping key position on both -> 'ok'
 */
function validateKbdMode() {
  if (!state.draftData || !state.draftNormalData) return { status: 'ok', message: '' };
  const gameIds = [];
  const normalIds = [];
  for (const ctrl of K808_CONTROLS) {
    const gameIsMacro = state.pendingMacros.has(ctrl.id);
    if (!gameIsMacro && state.draftData[controlOffset(ctrl.id)] === KBD_MODE_CODE) {
      gameIds.push(ctrl.id);
    }
    if (state.draftNormalData[normalControlOffset(ctrl.id)] === KBD_MODE_CODE) {
      normalIds.push(ctrl.id);
    }
  }

  const fmtList = ids => ids.map(id => id === 'knob_press' ? 'KNOB' : `Phím ${CONTROL_BY_ID[id].label}`).join(', ');

  if (gameIds.length === 0 || normalIds.length === 0) {
    const missing = [];
    if (gameIds.length === 0) missing.push('Game Mode');
    if (normalIds.length === 0) missing.push('Normal Mode');
    return {
      status: 'block',
      title: `Không thể lưu: thiếu nút KBD Mode ở ${missing.join(' và ')}`,
      message: 'Cần gán phím KBD Mode (Chuột & đặc biệt → KBD Mode) cho ít nhất 1 nút ở cả 2 layer để tránh bị kẹt không chuyển lại được.',
    };
  }

  const hasCommon = gameIds.some(id => normalIds.includes(id));
  if (!hasCommon) {
    return {
      status: 'warn',
      title: 'Vị trí nút KBD Mode không trùng nhau giữa 2 layer',
      message: `Game Mode: ${fmtList(gameIds)} · Normal Mode: ${fmtList(normalIds)}. Bạn vẫn có thể lưu, nhưng nên đặt cùng 1 vị trí để dễ bấm chuyển qua lại.`,
    };
  }

  return { status: 'ok', message: '' };
}

function countUsedMacroSlots() {
  if (!state.draftData) return 0;
  const used = new Set();
  for (const ctrl of K808_CONTROLS) {
    if (state.pendingMacros.has(ctrl.id)) continue;
    const code = state.draftData[controlOffset(ctrl.id)];
    const idx = MACRO_CODES.indexOf(code);
    if (idx >= 0) used.add(idx);
  }
  return Math.min(20, used.size + state.pendingMacros.size);
}

// ==================== DISPLAY HELPERS ====================
function getControlDisplay(ctrl, layer = state.activeLayer) {
  if (layer === 'normal') {
    const code = state.draftNormalData ? state.draftNormalData[normalControlOffset(ctrl.id)] : ctrl.normalDefaultCode;
    const lbl = keyLabel(code);
    return { text: lbl, isMacro: false, mods: [], main: lbl, code };
  }
  if (state.pendingMacros.has(ctrl.id)) {
    const pm = state.pendingMacros.get(ctrl.id);
    return {
      text: pm.summary,
      isMacro: true,
      mods: pm.mods.map(c => MOD_OPTIONS.find(m => m.code === c)?.short ?? keyLabel(c)),
      main: keyLabel(pm.mainKey),
      code: state.draftData ? state.draftData[controlOffset(ctrl.id)] : ctrl.defaultCode,
    };
  }
  const code = state.draftData ? state.draftData[controlOffset(ctrl.id)] : ctrl.defaultCode;
  const slot = MACRO_CODES.indexOf(code);
  if (slot >= 0 && state.decodedMacros.has(slot)) {
    const dec = state.decodedMacros.get(slot);
    const downs = dec.events.filter(e => e.type === 'down').map(e => e.code);
    const mods = downs.filter(c => c >= 224 && c <= 231).map(c => MOD_OPTIONS.find(m => m.code === c)?.short ?? keyLabel(c));
    const mains = downs.filter(c => c < 224 || c > 231);
    return {
      text: formatMacroSummary(dec),
      isMacro: true,
      mods,
      main: mains.length ? keyLabel(mains[0]) : 'Macro',
      code,
    };
  }
  const lbl = keyLabel(code);
  return { text: lbl, isMacro: slot >= 0, mods: [], main: lbl, code };
}

function formatKeyCapInner(ctrl, disp) {
  if (disp.isMacro && disp.mods.length && disp.main) {
    if (ctrl.id === 'k0') {
      return `<span class="key-fn is-wide-chord">${escapeHtml([...disp.mods, disp.main].join(' + '))}</span>`;
    }
    return `<span class="key-fn is-chord"><span class="key-fn-mods">${escapeHtml(disp.mods.join(' '))}</span><span class="key-fn-main">${escapeHtml(disp.main)}</span></span>`;
  }
  const formatted = disp.text === 'Play/Pause' ? 'Play / Pause' : disp.text;
  const isFkey = /^F\d+$/.test(formatted);
  return `<span class="key-fn${isFkey ? ' is-fkey' : ''}">${escapeHtml(formatted)}</span>`;
}

// ==================== RENDERING ====================
function renderConnectionChrome() {
  const badge = $('conn-badge');
  const badgeText = $('conn-badge-text');
  badge.dataset.state = state.connState;

  const badgeLabels = {
    disconnected: 'Chưa kết nối',
    connecting: 'Đang kết nối…',
    connected: isDemoMode ? 'Đã kết nối · K808 (Demo)' : 'Đã kết nối · K808',
    lost: 'Mất kết nối',
  };
  badgeText.textContent = badgeLabels[state.connState] ?? 'Chưa kết nối';

  const isConn = state.connState === 'connected';
  const hasDraft = Boolean(state.deviceState && state.draftData);
  const dirtyItems = getDirtySummary();
  const dirtyCount = dirtyItems.length;

  $('btn-disconnect').hidden = !isConn && state.connState !== 'lost';
  $('div-connected').hidden = !isConn && state.connState !== 'lost';
  $('btn-connect').hidden = isConn;
  $('div-disconnected').hidden = isConn;

  const webHidOk = 'hid' in navigator || isDemoMode;
  $('unsupported-banner').hidden = webHidOk;
  $('btn-connect').disabled = !webHidOk || state.connState === 'connecting';
  $('btn-connect-stage').disabled = !webHidOk || state.connState === 'connecting';

  const kbdCheck = validateKbdMode();
  const saveBlocked = kbdCheck.status === 'block';

  $('btn-discard').disabled = !hasDraft || dirtyCount === 0 || state.writing;
  $('btn-save').disabled = !isConn || dirtyCount === 0 || state.writing || saveBlocked;
  $('btn-save').title = saveBlocked ? kbdCheck.title : '';
  $('save-count').hidden = dirtyCount === 0;
  $('save-count').textContent = String(dirtyCount);

  // KBD Mode validation banner
  const noticeEl = $('kbd-mode-notice');
  if (hasDraft && kbdCheck.status !== 'ok') {
    noticeEl.hidden = false;
    noticeEl.className = `kbd-mode-notice ${kbdCheck.status === 'block' ? 'is-block' : 'is-warn'}`;
    noticeEl.setAttribute('role', kbdCheck.status === 'block' ? 'alert' : 'status');
    noticeEl.innerHTML = `${WARN_SVG}<div><strong>${escapeHtml(kbdCheck.title)}.</strong> ${escapeHtml(kbdCheck.message)}</div>`;
  } else {
    noticeEl.hidden = true;
    noticeEl.innerHTML = '';
  }

  // Menu items
  $('menu-reload').disabled = !isConn || state.writing;
  $('menu-factory').disabled = !hasDraft || state.writing;
  $('menu-backup').disabled = !hasDraft || state.writing;
  $('menu-restore').disabled = state.writing;

  // Disconnected vs Connected layout blocks
  $('disconnected-cta').hidden = hasDraft;
  $('draft-bar').hidden = !hasDraft;
  $('layer-switcher').hidden = !hasDraft;
  $('btn-layer-game').setAttribute('aria-pressed', String(state.activeLayer === 'game'));
  $('btn-layer-normal').setAttribute('aria-pressed', String(state.activeLayer === 'normal'));
  $('dot-layer-game').hidden = !isLayerDirty('game');
  $('dot-layer-normal').hidden = !isLayerDirty('normal');
  $('pad-subtitle').textContent = hasDraft
    ? (state.activeLayer === 'normal'
      ? 'Normal Mode (Layer 1 · phím đơn) · Nhấn KNOB trên máy để chuyển layer'
      : 'Game Mode (Layer 2 · phím đơn & Macro) · Nhấn KNOB trên máy để chuyển layer')
    : 'Xem trước bố cục MKESPN K808';

  $('card-knob').classList.toggle('is-waiting', !hasDraft);
  $('knob-waiting').hidden = hasDraft;
  $('knob-controls').hidden = !hasDraft;
  $('badge-knob-dirty').hidden = !isKnobDirty();

  $('card-rgb').classList.toggle('is-waiting', !hasDraft);
  $('rgb-waiting').hidden = hasDraft;
  $('rgb-controls').hidden = !hasDraft;
  $('badge-rgb-dirty').hidden = !isRgbDirty();

  $('inspector-disconnected').hidden = hasDraft;
  $('inspector-connected').hidden = !hasDraft;
}

function renderBoard() {
  const pad = $('pad-case');
  const hasDraft = Boolean(state.deviceState && state.draftData);

  if (!hasDraft) {
    pad.setAttribute('role', 'img');
    pad.setAttribute('aria-label', 'Xem trước bố cục bàn phím MKESPN K808 gồm 12 phím và 1 núm xoay');
  } else {
    pad.removeAttribute('role');
    pad.removeAttribute('aria-label');
  }

  pad.innerHTML = '';

  for (const ctrl of K808_CONTROLS) {
    const isKnob = ctrl.id === 'knob_press';
    const dirty = isControlDirty(ctrl.id);
    const selected = hasDraft && state.selectedId === ctrl.id;
    const disp = getControlDisplay(ctrl);

    const el = document.createElement(hasDraft ? 'button' : 'div');
    if (hasDraft) el.type = 'button';
    el.style.gridArea = GRID_POS[ctrl.id];

    if (isKnob) {
      el.className = `pad-knob${hasDraft ? '' : ' is-preview'}${dirty ? ' is-dirty' : ''}`;
      if (hasDraft) {
        el.setAttribute('aria-pressed', String(selected));
        el.setAttribute('aria-label', `Nút nhấn núm xoay: ${disp.text}${dirty ? ', chưa lưu' : ''}`);
        el.title = `c${ctrl.col} · 0x${disp.code.toString(16).padStart(2, '0').toUpperCase()}`;
      }
      el.innerHTML = `
        <span class="knob-dial">KNOB</span>
        <span class="knob-fn">${escapeHtml(hasDraft ? disp.text : 'KBD Mode')}</span>
      `;
    } else {
      const capCls = CAP_CLASS[ctrl.accent] ?? 'cap-white';
      el.className = `pad-key ${capCls}${ctrl.id === 'kenter' ? ' key-enter' : ''}${hasDraft ? '' : ' is-preview'}${dirty ? ' is-dirty' : ''}`;
      if (hasDraft) {
        el.setAttribute('aria-pressed', String(selected));
        el.setAttribute('aria-label', `Phím ${ctrl.label}: ${disp.text}${dirty ? ', chưa lưu' : ''}`);
        el.title = `c${ctrl.col} · 0x${disp.code.toString(16).padStart(2, '0').toUpperCase()}`;
        el.innerHTML = `
          <span class="key-pos">${escapeHtml(ctrl.label)}</span>
          ${formatKeyCapInner(ctrl, disp)}
        `;
      } else {
        el.innerHTML = `<span class="key-preview-glyph">${escapeHtml(ctrl.label)}</span>`;
      }
    }

    if (hasDraft) {
      el.addEventListener('click', () => selectControl(ctrl.id));
    }
    pad.appendChild(el);
  }

  // Draft bar under stage
  if (hasDraft) {
    const dirtyItems = getDirtySummary();
    const bar = $('draft-bar');
    const left = $('draft-bar-left');
    const right = $('draft-bar-right');
    if (dirtyItems.length > 0) {
      bar.className = 'draft-bar is-dirty';
      left.innerHTML = `<span class="draft-dot" aria-hidden="true"></span><span><strong>${dirtyItems.length} thay đổi chưa lưu</strong> — ${escapeHtml(dirtyItems.join(', '))}</span>`;
      right.innerHTML = `
        <span class="legend-item"><span class="legend-ring" aria-hidden="true"></span>Đang chọn</span>
        <span class="legend-item"><span class="legend-dot" aria-hidden="true"></span>Chưa lưu</span>
        <button id="btn-inline-undo" class="btn btn-secondary btn-sm" type="button">Hoàn tác</button>
      `;
      $('btn-inline-undo').addEventListener('click', discardDraft);
    } else {
      bar.className = 'draft-bar is-clean';
      left.innerHTML = `${CHECK_SVG}<span>Bản nháp khớp với keymap trên K808</span>`;
      right.innerHTML = `<span class="legend-item"><span class="legend-ring" aria-hidden="true"></span>Đang chọn</span>`;
    }
  }
}

function renderSettingsCards() {
  if (!state.draftData) return;
  $('wheel-up').value = String(wheelValue(state.draftData, 'up'));
  $('wheel-down').value = String(wheelValue(state.draftData, 'down'));

  const light = decodeLight(state.draftData);
  if (LIGHT_MODES.some(([m]) => m === light.mode)) $('rgb-mode').value = light.mode;
  $('rgb-brightness').value = String(light.brightness);
  $('rgb-brightness-val').textContent = `${light.brightness} / 6`;
  $('rgb-speed').value = String(light.speed);
  $('rgb-speed-val').textContent = `${light.speed} / 6`;
}

function renderInspector() {
  if (!state.draftData) return;
  const ctrl = CONTROL_BY_ID[state.selectedId];
  const disp = getControlDisplay(ctrl);
  const dirty = isControlDirty(ctrl.id);
  const isKnob = ctrl.id === 'knob_press';
  const layerTag = state.activeLayer === 'normal' ? 'Normal Mode' : 'Game Mode';

  const mini = $('insp-mini-cap');
  mini.className = `mini-cap ${CAP_CLASS[ctrl.accent] ?? 'cap-white'}`;
  mini.textContent = ctrl.label;

  $('insp-sub-text').textContent = isKnob
    ? `${layerTag} · Nút nhấn núm xoay`
    : `${layerTag} · Phím ${ctrl.label}`;
  $('insp-dirty-badge').hidden = !dirty;
  $('insp-main-title').textContent = isKnob && disp.code === 244 ? 'KBD Mode (mặc định)' : disp.text;
  $('insp-knob-note').hidden = !isKnob;

  // Tabs
  $('tab-btn-single').setAttribute('aria-selected', String(state.activeTab === 'single'));
  $('tab-btn-macro').setAttribute('aria-selected', String(state.activeTab === 'macro'));
  $('panel-single').hidden = state.activeTab !== 'single';
  $('panel-macro').hidden = state.activeTab !== 'macro';

  // Macro tab unavailable in Normal Mode
  const isNormal = state.activeLayer === 'normal';
  $('macro-normal-note').hidden = !isNormal;
  $('macro-editor-fields').hidden = isNormal;

  renderPalette();
  renderMacroTab();
}

function getFilteredKeys() {
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    const all = KEY_GROUPS.flatMap(([, items]) => items);
    return { items: all.filter(([, lbl]) => lbl.toLowerCase().includes(q)), searching: true };
  }
  const cat = CATEGORY_DEFS.find(c => c.id === state.activeCategory) ?? CATEGORY_DEFS[0];
  const groups = cat.groups ? KEY_GROUPS.filter(([name]) => cat.groups.includes(name)) : KEY_GROUPS;
  return { items: groups.flatMap(([, items]) => items), searching: false };
}

function renderPalette() {
  const ctrl = CONTROL_BY_ID[state.selectedId];
  const curCode = state.activeLayer === 'normal'
    ? (state.draftNormalData ? state.draftNormalData[normalControlOffset(ctrl.id)] : -1)
    : (state.draftData ? state.draftData[controlOffset(ctrl.id)] : -1);
  const hasPendingMacro = state.activeLayer === 'game' && state.pendingMacros.has(ctrl.id);

  // Category chips
  const chipsEl = $('cat-chips');
  const searching = state.searchQuery.trim().length > 0;
  chipsEl.innerHTML = '';
  for (const cat of CATEGORY_DEFS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-chip';
    btn.textContent = cat.label;
    btn.setAttribute('aria-pressed', String(!searching && state.activeCategory === cat.id));
    btn.addEventListener('click', () => {
      state.searchQuery = '';
      $('key-search').value = '';
      state.activeCategory = cat.id;
      renderPalette();
    });
    chipsEl.appendChild(btn);
  }

  const { items } = getFilteredKeys();
  $('palette-count').textContent = searching
    ? `${items.length} kết quả trên mọi nhóm`
    : `${items.length} phím trong nhóm`;
  $('palette-hint').textContent = ctrl.id === 'knob_press'
    ? 'Bấm để gán cho KNOB'
    : `Bấm để gán cho Phím ${ctrl.label}`;

  const grid = $('key-grid');
  grid.innerHTML = '';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-search';
    empty.innerHTML = `
      <span>Không có phím nào khớp "${escapeHtml(state.searchQuery.trim())}"</span>
      <button id="btn-clear-search" class="btn btn-secondary btn-sm" type="button">Xóa tìm kiếm</button>
    `;
    grid.appendChild(empty);
    $('btn-clear-search').addEventListener('click', () => {
      state.searchQuery = '';
      $('key-search').value = '';
      renderPalette();
    });
    return;
  }

  for (const [code, label] of items) {
    const active = !hasPendingMacro && curCode === code;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'key-tile';
    tile.setAttribute('aria-pressed', String(active));
    tile.innerHTML = active ? `${CHECK_SVG}<span>${escapeHtml(label)}</span>` : escapeHtml(label);
    tile.addEventListener('click', () => {
      if (!state.draftData) return;
      hideToast();
      if (state.activeLayer === 'normal') {
        if (!state.draftNormalData) return;
        state.draftNormalData[normalControlOffset(state.selectedId)] = code;
      } else {
        state.pendingMacros.delete(state.selectedId);
        state.draftData[controlOffset(state.selectedId)] = code;
      }
      renderAll();
    });
    grid.appendChild(tile);
  }
}

function renderMacroTab() {
  // Modifier chips
  const modsWrap = $('mod-chips');
  modsWrap.innerHTML = '';
  for (const m of MOD_OPTIONS) {
    const active = state.macroMods.has(m.code);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mod-chip';
    btn.setAttribute('aria-pressed', String(active));
    btn.innerHTML = active ? `${CHECK_SVG}<span>${m.label}</span>` : m.label;
    btn.addEventListener('click', () => {
      if (state.macroMods.has(m.code)) state.macroMods.delete(m.code);
      else state.macroMods.add(m.code);
      renderMacroTab();
    });
    modsWrap.appendChild(btn);
  }

  // Recording state
  $('macro-select-wrap').hidden = state.recording;
  $('rec-live-box').hidden = !state.recording;
  $('btn-record-text').textContent = state.recording ? 'Dừng · Esc' : 'Ghi từ bàn phím';
  $('macro-key').value = String(state.macroMainKey);

  // Repeat mode radios
  for (const label of document.querySelectorAll('#macro-mode-group .radio-card')) {
    const input = label.querySelector('input[type="radio"]');
    input.checked = input.value === state.macroMode;
    label.classList.toggle('is-checked', input.checked);
  }

  // Preview tray
  const parts = [
    ...MOD_OPTIONS.filter(m => state.macroMods.has(m.code)).map(m => m.short),
    keyLabel(state.macroMainKey),
  ];
  $('macro-preview-tray').innerHTML = parts
    .map(p => `<span class="preview-cap">${escapeHtml(p)}</span>`)
    .join('<span class="preview-plus" aria-hidden="true">+</span>');

  // Slot budget
  const usedSlots = countUsedMacroSlots();
  const alreadyMacro = state.pendingMacros.has(state.selectedId) ||
    (state.draftData && MACRO_CODES.includes(state.draftData[controlOffset(state.selectedId)]));
  const slotsFull = usedSlots >= 20 && !alreadyMacro;

  $('btn-apply-macro').disabled = slotsFull;
  const foot = $('macro-slot-foot');
  foot.classList.toggle('is-danger', slotsFull);
  foot.textContent = slotsFull
    ? 'Đã dùng đủ 20/20 macro slot. Hãy đổi bớt một phím macro khác sang phím đơn trước khi thêm mới.'
    : `Đang dùng ${usedSlots}/20 macro slot. Lưu macro cần đọc lại toàn bộ EEPROM 8 KB, mất vài giây.`;
}

function renderAll() {
  renderConnectionChrome();
  renderBoard();
  renderSettingsCards();
  renderInspector();
}

function selectControl(id) {
  stopRecording();
  state.selectedId = id;
  const disp = getControlDisplay(CONTROL_BY_ID[id]);
  if (disp.isMacro) {
    state.activeTab = 'macro';
    const pm = state.pendingMacros.get(id);
    if (pm) {
      state.macroMods = new Set(pm.mods);
      state.macroMainKey = pm.mainKey;
      state.macroMode = pm.mode;
    } else {
      const slot = MACRO_CODES.indexOf(disp.code);
      const dec = state.decodedMacros.get(slot);
      if (dec) {
        const downs = dec.events.filter(e => e.type === 'down').map(e => e.code);
        state.macroMods = new Set(downs.filter(c => MOD_OPTIONS.some(m => m.code === c)));
        const main = downs.find(c => c < 224 || c > 231);
        if (main) state.macroMainKey = main;
        state.macroMode = dec.mode ?? 'repeat';
      }
    }
  } else {
    state.activeTab = 'single';
  }
  renderBoard();
  renderInspector();
}

// ==================== RECORD CHORD FROM KEYBOARD ====================
function startRecording() {
  state.recording = true;
  renderMacroTab();
}

function stopRecording() {
  if (!state.recording) return;
  state.recording = false;
  renderMacroTab();
}

window.addEventListener('keydown', e => {
  if (!state.recording) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.code === 'Escape') {
    stopRecording();
    return;
  }
  // Wait for a non-modifier main key
  const hid = DOM_CODE_TO_HID[e.code];
  if (!hid) return;
  const mods = new Set();
  if (e.ctrlKey) mods.add(224);
  if (e.shiftKey) mods.add(225);
  if (e.altKey) mods.add(226);
  if (e.metaKey) mods.add(227);
  state.macroMods = mods;
  state.macroMainKey = hid;
  state.recording = false;
  addLog(`Đã ghi tổ hợp từ bàn phím: ${[...mods.values()].map(keyLabel).concat(keyLabel(hid)).join(' + ')}`);
  renderMacroTab();
});

// ==================== INLINE & MODAL PROGRESS ====================
function showInlineProgress(label, cur, total) {
  const pct = total ? Math.round((cur / total) * 100) : 0;
  $('inline-progress').hidden = false;
  $('inline-progress-label').textContent = label;
  $('inline-progress-meta').textContent = total ? `${pct}% · ${cur} / ${total} byte` : `${pct}%`;
  $('inline-progress-fill').style.width = `${pct}%`;
  $('inline-progress-bar-wrap').setAttribute('aria-valuenow', String(pct));
}

function hideInlineProgress() {
  $('inline-progress').hidden = true;
}

function renderWriteModal(steps, activeIndex, pct, stepText) {
  $('modal-writing').hidden = false;
  $('writing-step-label').textContent = stepText;
  $('writing-pct').textContent = `${pct}%`;
  $('writing-progress-fill').style.width = `${pct}%`;
  $('writing-progress-wrap').setAttribute('aria-valuenow', String(pct));

  $('writing-steps').innerHTML = steps.map((lbl, idx) => {
    const cls = idx < activeIndex ? 'is-done' : idx === activeIndex ? 'is-active' : '';
    const icon = idx < activeIndex ? CHECK_SVG : '';
    return `<li class="step-item ${cls}"><span class="step-icon" aria-hidden="true">${icon}</span><span>${escapeHtml(lbl)}</span></li>`;
  }).join('');
}

function hideWriteModal() {
  $('modal-writing').hidden = true;
}

function beforeUnloadGuard(e) {
  if (state.writing) {
    e.preventDefault();
    e.returnValue = '';
  }
}
window.addEventListener('beforeunload', beforeUnloadGuard);

// ==================== DEMO MOCK DEVICE (ONLY WITH ?demo=1) ====================
function createDemoDevice({ onProgress = () => {} } = {}) {
  const image = new Uint8Array(EEPROM_SIZE).fill(0xff);
  const base = 0x00e0;
  // Seed real K808 Factory Header (0x0000..0x001F) + Normal Mode keymap (0x0020..0x00BF)
  image.set(fromHex('b401b45023fa304b829b85108707101b0152514f5049151047460f01e0000100'), 0x00);
  const normalDefaults = [0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x58, 0x61, 0x60, 0x5f, 0x5e, 0x62, 0x63, 0xf4, 0xe9];
  normalDefaults.forEach((code, col) => { image[NORMAL_KEYMAP_ADDR + col * 8] = code; });
  image.set(fromHex('e11ee000f00f0000'), 0xd0);
  const cfg = fromHex(
    'c0f0bf0f1fff00f0700f00000f0000810101000000000000ca0bffff2801d801' +
    '0110325486ba8a00152c0e0310436558081a2c2810325400a007000000000000' +
    '0000000000000000' +
    'a5ffffffffffffff52ffffffffffffffebffffffffffffffeaffffffffffffff' +
    'a6fffffffffffffff1ffffffffffffffa7ffffffffffffff4fffffffffffffff' +
    '51ffffffffffffff50ffffffffffffffc9ffffffffffffffd6ffffffffffffff' +
    'f4ffffffffffffffe9ffffffffffffffffffffffffffffffffffffffffffffff' +
    'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff' +
    'ffffffffffffffffffffffffffffffffffffffffffffffff00000000'
  );
  image.set(cfg, base);
  // Seed 3 real macros matching K808 initial dump
  image.set(fromHex('07864002000706500200070660020000'), 0x1d8);
  image.set(fromHex('010089e08ae18d17071702e001e10000'), 0x240); // LCtrl+LShift+T
  image.set(fromHex('010082e782e1821b02e702e1021b0000'), 0x250); // RSuper+LShift+X
  image.set(fromHex('010082e782e18210021002e102e70000'), 0x260); // RSuper+LShift+M

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  return {
    device: { productName: 'INSTANT USB Keyboard (Demo)', close: async () => {} },
    onProgress,
    async open() {},
    async exclusive(fn) { return fn(); },
    async readRange(addr, len) {
      this.onProgress(len, len);
      return image.slice(addr, addr + len);
    },
    async readConfigSnapshot() {
      this.onProgress(120, CONFIG_SIZE);
      await sleep(80);
      this.onProgress(CONFIG_SIZE, CONFIG_SIZE);
      return {
        base,
        header: image.slice(0xd0, 0xd8),
        data: image.slice(base, base + CONFIG_SIZE),
        normalData: image.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE),
      };
    },
    async readFullSnapshot() {
      this.onProgress(4096, EEPROM_SIZE);
      await sleep(120);
      this.onProgress(EEPROM_SIZE, EEPROM_SIZE);
      return {
        base,
        header: image.slice(0xd0, 0xd8),
        data: image.slice(base, base + CONFIG_SIZE),
        normalData: image.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE),
        image: image.slice(),
      };
    },
    async applyConfig(beforeSnap, afterData, afterNormalData = null) {
      this.onProgress(1, 2);
      await sleep(120);
      image.set(afterData, beforeSnap.base);
      if (afterNormalData) image.set(afterNormalData, NORMAL_KEYMAP_ADDR);
      this.onProgress(2, 2);
      return {
        base,
        header: image.slice(0xd0, 0xd8),
        data: image.slice(base, base + CONFIG_SIZE),
        normalData: image.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE),
      };
    },
    async applyImageDiff(_beforeImg, afterImg, b) {
      this.onProgress(1, 2);
      await sleep(150);
      image.set(afterImg);
      this.onProgress(2, 2);
      return {
        base: b,
        header: image.slice(0xd0, 0xd8),
        data: image.slice(b, b + CONFIG_SIZE),
        normalData: image.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE),
        image: image.slice(),
      };
    },
  };
}

// ==================== DEVICE OPERATIONS ====================
async function decodeExistingMacrosFromDevice() {
  if (!state.dev || !state.deviceState) return;
  const usedSlots = new Set();
  for (const ctrl of K808_CONTROLS) {
    const code = state.deviceState.data[controlOffset(ctrl.id)];
    const idx = MACRO_CODES.indexOf(code);
    if (idx >= 0) usedSlots.add(idx);
  }
  state.decodedMacros.clear();
  if (!usedSlots.size) return;

  await state.dev.exclusive(async () => {
    const table = state.deviceState.base + CONFIG_SIZE;
    const tableBytes = await state.dev.readRange(table, 104);
    for (const slot of usedSlots) {
      const rec = tableBytes.slice(slot * 5, slot * 5 + 5);
      if (rec[0] !== 7) continue;
      const count = (rec[1] & 127) + (rec[4] << 7);
      const addr = rec[2] + ((rec[3] & 63) << 8);
      const mode = (rec[1] & 128) ? 'while-held' : (rec[3] & 128) ? 'until-click' : 'repeat';
      if (addr < table + 104 || count === 0 || count > 100) continue;
      const nbytes = ((2 + count * 2) + 7) & ~7;
      const payload = await state.dev.readRange(addr, Math.min(nbytes, 64));
      const events = [];
      for (let i = 0; i < count && 2 + i * 2 + 1 < payload.length; i++) {
        const t = payload[2 + i * 2];
        const code = payload[3 + i * 2];
        if (code !== 0) events.push({ type: (t & 0x80) ? 'down' : 'up', code, delayMs: (t & 0x7f) * 8 });
      }
      state.decodedMacros.set(slot, { slot, addr, count, mode, events });
    }
  });
}

async function connectDevice() {
  hideErrorAlert();
  if (!isDemoMode && !('hid' in navigator)) {
    addLog('Trình duyệt không hỗ trợ WebHID.', 'ERROR');
    renderAll();
    return;
  }

  state.connState = 'connecting';
  renderConnectionChrome();

  try {
    let dev;
    if (isDemoMode) {
      dev = createDemoDevice({
        onProgress: (cur, total) => showInlineProgress('Đang đọc EEPROM — đừng rút cáp USB', cur, total),
      });
      await dev.open();
    } else {
      const devices = await navigator.hid.requestDevice({
        filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID, usagePage: 0xff01, usage: 1 }],
      });
      const chosen = devices.find(K808Device.matches);
      if (!chosen) {
        state.connState = state.deviceState ? 'lost' : 'disconnected';
        addLog('Người dùng đã hủy chọn thiết bị hoặc thiết bị không có interface 0xFF01.', 'WARN');
        renderConnectionChrome();
        return;
      }
      dev = new K808Device(chosen, {
        onProgress: (cur, total) => showInlineProgress('Đang đọc EEPROM — đừng rút cáp USB', cur, total),
      });
      await dev.open();
    }

    state.dev = dev;
    addLog(`Đã mở thiết bị: ${dev.device.productName || 'INSTANT USB Keyboard'} (30FA:2350)`);
    await reloadFromDevice({ preserveDraft: false });
    state.connState = 'connected';
    selectControl('k1');
    renderAll();
  } catch (err) {
    hideInlineProgress();
    state.connState = state.deviceState ? 'lost' : 'disconnected';
    addLog(`Lỗi kết nối: ${err.message}`, 'ERROR');
    renderAll();

    // Auto-open Linux udev modal when device.open() fails on Linux desktop
    const isLinuxDesktop = /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
    if (isLinuxDesktop && /open|permission|denied|access/i.test(err.message)) {
      openModal('modal-udev');
    } else {
      showErrorAlert('Không thể kết nối K808', `${err.message}. Hãy kiểm tra cáp USB-C và thử kết nối lại.`);
    }
  }
}

async function reloadFromDevice({ preserveDraft = false } = {}) {
  if (!state.dev) return;
  hideErrorAlert();
  showInlineProgress('Đang đọc EEPROM — đừng rút cáp USB', 0, CONFIG_SIZE);
  try {
    const snap = await state.dev.readConfigSnapshot();
    state.deviceState = snap;
    if (!preserveDraft) {
      state.draftData = snap.data.slice();
      state.draftNormalData = snap.normalData ? snap.normalData.slice() : null;
      state.pendingMacros.clear();
    }
    await decodeExistingMacrosFromDevice();
    hideInlineProgress();
    addLog(`Đọc xong cấu hình (base=0x${snap.base.toString(16)}, wheel=0x${snap.data[WHEEL_OFFSET].toString(16).padStart(2, '0')}, ${state.decodedMacros.size} macro).`);
    renderAll();
  } catch (err) {
    hideInlineProgress();
    addLog(`Lỗi đọc EEPROM: ${err.message}`, 'ERROR');
    showErrorAlert('Không thể đọc cấu hình từ K808', err.message);
  }
}

async function saveToDevice() {
  if (!state.dev || !state.deviceState || !state.draftData || state.writing) return;
  const kbdCheck = validateKbdMode();
  if (kbdCheck.status === 'block') {
    addLog(`${kbdCheck.title}. Đã chặn thao tác ghi EEPROM.`, 'WARN');
    showErrorAlert(kbdCheck.title, kbdCheck.message);
    return;
  }
  hideErrorAlert();
  hideToast();
  state.writing = true;
  renderConnectionChrome();

  const hasMacros = state.pendingMacros.size > 0;
  const steps = hasMacros
    ? ['Đọc toàn bộ EEPROM 8 KB', 'Ghi macro vào EEPROM', 'Ghi keymap & cấu hình', 'Đọc lại để kiểm chứng']
    : ['Ghi keymap & cấu hình', 'Đọc lại để kiểm chứng'];

  try {
    if (hasMacros) {
      renderWriteModal(steps, 0, 10, 'Đang đọc toàn bộ EEPROM 8 KB…');
      state.dev.onProgress = (cur, total) => {
        const pct = Math.min(45, Math.round((cur / total) * 45));
        renderWriteModal(steps, 0, pct, `Đang đọc toàn bộ EEPROM (${cur}/${total} byte)…`);
      };
      const full = await state.dev.readFullSnapshot();
      let nextImage = full.image.slice();
      nextImage.set(state.draftData, full.base);
      if (state.draftNormalData) nextImage.set(state.draftNormalData, NORMAL_KEYMAP_ADDR);

      const plannedSlots = [];
      for (const [ctrlId, spec] of state.pendingMacros.entries()) {
        const planned = planMacroOnImage(nextImage, full.base, ctrlId, spec.events, spec.mode);
        nextImage = planned.image;
        plannedSlots.push(planned.slot + 1);
        addLog(`Đã phân bổ macro cho ${ctrlId}: slot ${planned.slot + 1} (0x${planned.code.toString(16)}) @ 0x${planned.address.toString(16)}`);
      }
      steps[1] = `Ghi macro (slot ${plannedSlots.join(', ')})`;

      renderWriteModal(steps, 1, 55, `Đang ghi macro và keymap xuống K808…`);
      state.dev.onProgress = (cur, total) => {
        const pct = 55 + Math.round((cur / Math.max(1, total)) * 35);
        renderWriteModal(steps, cur > total / 2 ? 2 : 1, Math.min(90, pct), `Đang ghi block ${cur}/${total}…`);
      };
      const verified = await state.dev.applyImageDiff(full.image, nextImage, full.base);
      renderWriteModal(steps, 3, 95, 'Đang đọc lại để kiểm chứng…');
      state.deviceState = verified;
      state.draftData = verified.data.slice();
      state.draftNormalData = verified.normalData ? verified.normalData.slice() : null;
      state.pendingMacros.clear();
      await decodeExistingMacrosFromDevice();
      renderWriteModal(steps, 4, 100, 'Hoàn tất kiểm chứng.');
    } else {
      renderWriteModal(steps, 0, 25, 'Đang ghi keymap & cấu hình…');
      state.dev.onProgress = (cur, total) => {
        const pct = 25 + Math.round((cur / Math.max(1, total)) * 55);
        renderWriteModal(steps, 0, Math.min(80, pct), `Đang ghi block ${cur}/${total}…`);
      };
      const verified = await state.dev.applyConfig(state.deviceState, state.draftData, state.draftNormalData);
      renderWriteModal(steps, 1, 95, 'Đang đọc lại để kiểm chứng…');
      state.deviceState = verified;
      state.draftData = verified.data.slice();
      state.draftNormalData = verified.normalData ? verified.normalData.slice() : null;
      renderWriteModal(steps, 2, 100, 'Hoàn tất kiểm chứng.');
    }

    state.dev.onProgress = (cur, total) => showInlineProgress('Đang đọc EEPROM — đừng rút cáp USB', cur, total);
    addLog('Đã lưu cấu hình và đọc lại kiểm chứng khớp 100%.');
    hideWriteModal();
    state.writing = false;
    renderAll();
    showToast('Đã lưu & kiểm chứng thành công', 'Bấm thử ngay trên K808.');
  } catch (err) {
    hideWriteModal();
    state.writing = false;
    if (state.dev) {
      state.dev.onProgress = (cur, total) => showInlineProgress('Đang đọc EEPROM — đừng rút cáp USB', cur, total);
    }
    addLog(`Lỗi khi ghi EEPROM: ${err.message}`, 'ERROR');
    renderAll();
    showErrorAlert(
      'Không thể lưu cấu hình xuống K808',
      `${err.message}. Bản nháp của bạn vẫn được giữ nguyên — bạn có thể thử lưu lại hoặc nạp từ file backup.`,
      { canRetrySave: true },
    );
  }
}

async function performDisconnect() {
  if (state.dev) {
    try { await state.dev.device.close(); } catch {}
  }
  state.dev = null;
  state.deviceState = null;
  state.draftData = null;
  state.draftNormalData = null;
  state.activeLayer = 'game';
  state.pendingMacros.clear();
  state.decodedMacros.clear();
  state.connState = 'disconnected';
  stopRecording();
  hideErrorAlert();
  hideToast();
  addLog('Đã ngắt kết nối K808.');
  renderAll();
}

function discardDraft() {
  if (!state.deviceState) return;
  state.draftData = state.deviceState.data.slice();
  state.draftNormalData = state.deviceState.normalData ? state.deviceState.normalData.slice() : null;
  state.pendingMacros.clear();
  hideToast();
  addLog('Đã hủy các thay đổi trong bản nháp.');
  renderAll();
}

function applyFactoryDefaults() {
  if (!state.draftData) return;
  hideToast();
  if (state.activeLayer === 'normal') {
    if (!state.draftNormalData) return;
    for (const ctrl of K808_CONTROLS) {
      state.draftNormalData[normalControlOffset(ctrl.id)] = ctrl.normalDefaultCode;
    }
    addLog('Đã nạp keymap mặc định Normal Mode (KP 1–9, KP 0, KP ., KP Enter, Knob=KBD Mode) vào bản nháp.');
  } else {
    state.pendingMacros.clear();
    for (const ctrl of K808_CONTROLS) {
      state.draftData[controlOffset(ctrl.id)] = ctrl.defaultCode;
    }
    state.draftData = setWheel(state.draftData, 'up', 0);
    state.draftData = setWheel(state.draftData, 'down', 1);
    addLog('Đã nạp keymap mặc định Game Mode vào bản nháp (bấm "Lưu xuống K808" để ghi).');
  }
  renderAll();
}

function downloadBackup() {
  if (!state.deviceState) return;
  const doc = {
    format: 'mkespn-k808-config-v1',
    created_utc: new Date().toISOString(),
    vendor_id: VENDOR_ID,
    product_id: PRODUCT_ID,
    base: state.deviceState.base,
    header_hex: toHex(state.deviceState.header),
    config_hex: toHex(state.deviceState.data),
  };
  if (state.deviceState.normalData) {
    doc.normal_keymap_hex = toHex(state.deviceState.normalData);
  }
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `k808-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  addLog('Đã tải file backup JSON (gồm cả Game Mode và Normal Mode).');
}

async function handleRestoreFile(file) {
  if (!file) return;
  try {
    const doc = JSON.parse(await file.text());
    const hexStr = doc.config_hex ?? doc.data_hex;
    if (!hexStr || typeof hexStr !== 'string') throw new Error('File không chứa trường config_hex hợp lệ.');
    const bytes = fromHex(hexStr);
    if (bytes.length !== CONFIG_SIZE) throw new Error(`Kích thước cấu hình phải là ${CONFIG_SIZE} byte (file có ${bytes.length} byte).`);

    if (!state.draftData) {
      throw new Error('Hãy kết nối K808 trước khi nạp file backup vào bản nháp.');
    }
    state.pendingMacros.clear();
    const next = state.draftData.slice();
    for (const ctrl of K808_CONTROLS) {
      const off = controlOffset(ctrl.id);
      next[off] = bytes[off];
    }
    next[WHEEL_OFFSET] = bytes[WHEEL_OFFSET];
    next[24] = bytes[24];
    next[25] = bytes[25];
    state.draftData = next;

    if (doc.normal_keymap_hex && state.draftNormalData) {
      const nbytes = fromHex(doc.normal_keymap_hex);
      if (nbytes.length === NORMAL_KEYMAP_SIZE) {
        const nextNorm = state.draftNormalData.slice();
        for (const ctrl of K808_CONTROLS) {
          const off = normalControlOffset(ctrl.id);
          nextNorm[off] = nbytes[off];
        }
        state.draftNormalData = nextNorm;
      }
    }
    hideErrorAlert();
    addLog(`Đã nạp cấu hình từ ${file.name} vào bản nháp (bấm "Lưu xuống K808" để ghi).`);
    renderAll();
  } catch (err) {
    addLog(`Lỗi nạp backup: ${err.message}`, 'ERROR');
    showErrorAlert('File backup không hợp lệ', err.message);
  }
}

function applyMacroToDraft() {
  if (!state.draftData) return;
  hideToast();
  const mods = MOD_OPTIONS.filter(m => state.macroMods.has(m.code)).map(m => m.code);
  const mainKey = state.macroMainKey;
  const mode = state.macroMode;
  const events = [
    ...mods.map(code => ({ type: 'down', code, delayMs: 16 })),
    { type: 'down', code: mainKey, delayMs: 16 },
    { type: 'up', code: mainKey, delayMs: 16 },
    ...[...mods].reverse().map(code => ({ type: 'up', code, delayMs: 16 })),
  ];
  const summary = [...mods.map(c => MOD_OPTIONS.find(m => m.code === c)?.short ?? keyLabel(c)), keyLabel(mainKey)].join('+');
  state.pendingMacros.set(state.selectedId, { events, mode, mods, mainKey, summary });
  addLog(`Đã gán nháp tổ hợp ${summary} (${mode}) cho ${CONTROL_BY_ID[state.selectedId].label}.`);
  renderAll();
}

// ==================== MODALS & MENU ====================
function openModal(id) {
  $(id).hidden = false;
  const firstBtn = $(id).querySelector('button');
  if (firstBtn) firstBtn.focus();
}

function closeModal(id) {
  $(id).hidden = true;
}

function toggleMenu(force) {
  const menu = $('more-menu');
  const btn = $('btn-menu');
  const open = force !== undefined ? force : menu.hidden;
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
}

// ==================== INIT STATIC CONTROLS & EVENTS ====================
function initControls() {
  for (const id of ['wheel-up', 'wheel-down']) {
    $(id).innerHTML = WHEEL_ACTIONS.map(a => `<option value="${a.value}">${a.label}</option>`).join('');
  }
  $('wheel-up').addEventListener('change', e => {
    if (!state.draftData) return;
    hideToast();
    state.draftData = setWheel(state.draftData, 'up', Number(e.target.value));
    renderAll();
  });
  $('wheel-down').addEventListener('change', e => {
    if (!state.draftData) return;
    hideToast();
    state.draftData = setWheel(state.draftData, 'down', Number(e.target.value));
    renderAll();
  });

  $('rgb-mode').innerHTML = LIGHT_MODES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const onRgb = () => {
    if (!state.draftData) return;
    hideToast();
    state.draftData = setLight(state.draftData, {
      mode: $('rgb-mode').value,
      brightness: Number($('rgb-brightness').value),
      speed: Number($('rgb-speed').value),
    });
    renderAll();
  };
  $('rgb-mode').addEventListener('change', onRgb);
  $('rgb-brightness').addEventListener('input', onRgb);
  $('rgb-speed').addEventListener('input', onRgb);

  const macroKeys = KEY_GROUPS.slice(0, 6).flatMap(([, items]) => items);
  $('macro-key').innerHTML = macroKeys.map(([c, l]) => `<option value="${c}">${escapeHtml(l)}</option>`).join('');
  $('macro-key').addEventListener('change', e => {
    state.macroMainKey = Number(e.target.value);
    renderMacroTab();
  });

  for (const input of document.querySelectorAll('input[name="macro-mode"]')) {
    input.addEventListener('change', e => {
      state.macroMode = e.target.value;
      renderMacroTab();
    });
  }

  // Layer switcher (Game Mode <-> Normal Mode)
  const switchLayer = layer => {
    if (state.activeLayer === layer) return;
    stopRecording();
    state.activeLayer = layer;
    if (layer === 'normal') state.activeTab = 'single';
    else selectControl(state.selectedId);
    renderAll();
  };
  $('btn-layer-game').addEventListener('click', () => switchLayer('game'));
  $('btn-layer-normal').addEventListener('click', () => switchLayer('normal'));
  $('btn-switch-to-game').addEventListener('click', () => {
    switchLayer('game');
    state.activeTab = 'macro';
    renderInspector();
  });

  // Tabs
  $('tab-btn-single').addEventListener('click', () => {
    stopRecording();
    state.activeTab = 'single';
    renderInspector();
  });
  $('tab-btn-macro').addEventListener('click', () => {
    state.activeTab = 'macro';
    renderInspector();
  });

  // Search
  $('key-search').addEventListener('input', e => {
    state.searchQuery = e.target.value;
    renderPalette();
  });

  // Macro actions
  $('btn-record-chord').addEventListener('click', () => {
    if (state.recording) stopRecording();
    else startRecording();
  });
  $('btn-apply-macro').addEventListener('click', applyMacroToDraft);

  // Topbar & Stage CTA
  $('btn-connect').addEventListener('click', connectDevice);
  $('btn-connect-stage').addEventListener('click', connectDevice);
  $('btn-disconnect').addEventListener('click', () => {
    if (getDirtySummary().length > 0) openModal('modal-confirm-disconnect');
    else performDisconnect();
  });
  $('btn-stay-connected').addEventListener('click', () => closeModal('modal-confirm-disconnect'));
  $('btn-confirm-disconnect').addEventListener('click', () => {
    closeModal('modal-confirm-disconnect');
    performDisconnect();
  });

  $('btn-discard').addEventListener('click', discardDraft);
  $('btn-save').addEventListener('click', saveToDevice);

  // Menu ⋯
  $('btn-menu').addEventListener('click', e => {
    e.stopPropagation();
    toggleMenu();
  });
  document.addEventListener('click', e => {
    if (!$('more-menu').hidden && !e.target.closest('.menu-wrap')) toggleMenu(false);
  });
  $('menu-reload').addEventListener('click', () => { toggleMenu(false); reloadFromDevice(); });
  $('menu-factory').addEventListener('click', () => { toggleMenu(false); applyFactoryDefaults(); });
  $('menu-backup').addEventListener('click', () => { toggleMenu(false); downloadBackup(); });
  $('menu-restore').addEventListener('click', () => { toggleMenu(false); $('input-restore').click(); });
  $('menu-udev').addEventListener('click', () => { toggleMenu(false); openModal('modal-udev'); });

  $('input-restore').addEventListener('change', e => {
    handleRestoreFile(e.target.files[0]);
    e.target.value = '';
  });

  // Error alert actions
  $('btn-close-error').addEventListener('click', hideErrorAlert);
  $('btn-retry-save').addEventListener('click', saveToDevice);
  $('btn-error-restore').addEventListener('click', () => $('input-restore').click());
  $('btn-error-log').addEventListener('click', () => {
    $('log-drawer').hidden = false;
    $('btn-toggle-log').setAttribute('aria-expanded', 'true');
    $('log-drawer').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Toast close
  $('btn-close-toast').addEventListener('click', hideToast);

  // Log drawer
  $('btn-toggle-log').addEventListener('click', () => {
    const open = $('log-drawer').hidden;
    $('log-drawer').hidden = !open;
    $('btn-toggle-log').setAttribute('aria-expanded', String(open));
  });
  $('log-filter-all').addEventListener('click', () => {
    state.logFilter = 'all';
    $('log-filter-all').setAttribute('aria-pressed', 'true');
    $('log-filter-warn').setAttribute('aria-pressed', 'false');
    renderLogs();
  });
  $('log-filter-warn').addEventListener('click', () => {
    state.logFilter = 'warn';
    $('log-filter-all').setAttribute('aria-pressed', 'false');
    $('log-filter-warn').setAttribute('aria-pressed', 'true');
    renderLogs();
  });
  $('btn-copy-log').addEventListener('click', async () => {
    const text = state.logs.map(l => `[${l.time}] ${l.level} ${l.msg}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép nhật ký', `${state.logs.length} dòng đã được chép vào clipboard.`);
    } catch {
      addLog('Không thể truy cập clipboard.', 'WARN');
    }
  });
  $('btn-clear-log').addEventListener('click', () => {
    state.logs = [];
    renderLogs();
  });

  // Linux udev modal
  $('btn-open-udev-link').addEventListener('click', () => openModal('modal-udev'));
  $('btn-close-udev').addEventListener('click', () => closeModal('modal-udev'));
  $('btn-udev-ok').addEventListener('click', () => closeModal('modal-udev'));
  $('btn-download-rules').addEventListener('click', () => {
    const rule = 'KERNEL=="hidraw*", ATTRS{idVendor}=="30fa", ATTRS{idProduct}=="2350", MODE="0660", TAG+="uaccess"\n';
    const blob = new Blob([rule], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '70-mkespn-k808.rules';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  for (const btn of document.querySelectorAll('.btn-copy-code')) {
    btn.addEventListener('click', async () => {
      const code = $(btn.dataset.copy).textContent;
      try {
        await navigator.clipboard.writeText(code);
        const orig = btn.textContent;
        btn.textContent = 'Đã chép';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      } catch {}
    });
  }

  // Escape key closes menu & non-blocking modals
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('more-menu').hidden) toggleMenu(false);
    if (!$('modal-udev').hidden) closeModal('modal-udev');
    if (!$('modal-confirm-disconnect').hidden) closeModal('modal-confirm-disconnect');
  });

  // Physical USB disconnect detection
  if ('hid' in navigator) {
    navigator.hid.addEventListener('disconnect', e => {
      if (state.dev && e.device === state.dev.device) {
        state.dev = null;
        state.connState = 'lost';
        addLog('Mất kết nối USB với K808. Bản nháp vẫn được giữ nguyên — cắm lại cáp rồi bấm Kết nối.', 'WARN');
        renderConnectionChrome();
      }
    });
  }
}

initControls();
addLog(isDemoMode ? 'Chế độ Demo (?demo=1) sẵn sàng kiểm thử giao diện.' : 'Sẵn sàng kết nối WebHID.');
renderAll();
