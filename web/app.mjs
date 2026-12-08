import {
  VENDOR_ID,
  PRODUCT_ID,
  K808_CONTROLS,
  CONTROL_BY_ID,
  WHEEL_ACTIONS,
  LIGHT_MODES,
  KEY_GROUPS,
  MACRO_CODES,
  K808Device,
  controlOffset,
  keyLabel,
  wheelValue,
  setWheel,
  decodeLight,
  setLight,
  decodeMacroSlot,
  formatMacroSummary,
  planMacroOnImage,
  toHex,
  fromHex,
  equalBytes,
} from './protocol.mjs';

const $ = id => document.getElementById(id);

const state = {
  dev: null,
  snapshot: null,      // { base, header, data, image? }
  draftData: null,     // Uint8Array(248)
  pendingMacros: new Map(), // controlId -> { events, mode, summary }
  decodedMacros: new Map(), // slot -> decoded
  selectedId: 'k1',
};

function log(msg) {
  const ts = new Date().toLocaleTimeString();
  const el = $('log-output');
  el.textContent += `[${ts}] ${msg}\n`;
  el.scrollTop = el.scrollHeight;
}

function setStatus(msg) {
  $('status-text').textContent = msg;
}

function setProgress(cur, total) {
  const wrap = $('progress-wrap');
  const bar = $('progress-bar');
  if (!total || cur >= total) {
    wrap.hidden = true;
    bar.style.width = '0%';
  } else {
    wrap.hidden = false;
    bar.style.width = `${Math.round((cur / total) * 100)}%`;
  }
}

function isDirty() {
  if (!state.snapshot || !state.draftData) return false;
  return !equalBytes(state.snapshot.data, state.draftData) || state.pendingMacros.size > 0;
}

function setConnectedUI(connected) {
  $('btn-connect').textContent = connected ? 'Ngắt kết nối' : 'Kết nối K808';
  for (const id of ['btn-reload', 'btn-factory', 'btn-backup', 'wheel-up', 'wheel-down', 'rgb-mode', 'rgb-brightness', 'rgb-speed', 'key-search', 'macro-key', 'macro-mode', 'btn-set-macro']) {
    $(id).disabled = !connected;
  }
  $('input-restore').disabled = !connected;
  $('lbl-restore').classList.toggle('disabled', !connected);
  updateActionButtons();
}

function updateActionButtons() {
  const dirty = isDirty();
  $('btn-apply').disabled = !state.dev || !dirty;
  $('btn-discard').disabled = !state.dev || !dirty;
}

function displayLabelForControl(ctrl) {
  if (state.pendingMacros.has(ctrl.id)) {
    return state.pendingMacros.get(ctrl.id).summary;
  }
  if (!state.draftData) return ctrl.label;
  const code = state.draftData[controlOffset(ctrl.id)];
  const slot = MACRO_CODES.indexOf(code);
  if (slot >= 0 && state.decodedMacros.has(slot)) {
    return formatMacroSummary(state.decodedMacros.get(slot));
  }
  return keyLabel(code);
}

function renderBoard() {
  const pad = $('pad-case');
  pad.innerHTML = '';
  for (const ctrl of K808_CONTROLS) {
    const btn = document.createElement('button');
    btn.className = `keycap accent-${ctrl.accent}`;
    btn.style.gridArea = ctrl.gridArea;
    if (state.selectedId === ctrl.id) btn.classList.add('selected');

    const off = controlOffset(ctrl.id);
    const dirty =
      state.pendingMacros.has(ctrl.id) ||
      (state.snapshot && state.draftData && state.snapshot.data[off] !== state.draftData[off]);
    if (dirty) btn.classList.add('dirty');

    const code = state.draftData ? state.draftData[off] : ctrl.defaultCode;
    const valText = displayLabelForControl(ctrl);
    btn.innerHTML = `
      <span class="key-phys">${ctrl.label}</span>
      <span class="key-val">${valText}</span>
      <span class="key-sub">c${ctrl.col} · 0x${code.toString(16).padStart(2, '0')}</span>
    `;
    btn.addEventListener('click', () => {
      state.selectedId = ctrl.id;
      renderBoard();
      renderEditor();
    });
    pad.appendChild(btn);
  }
}

function renderEditor() {
  const ctrl = CONTROL_BY_ID[state.selectedId];
  $('sel-title').textContent = `Phím ${ctrl.label} (col ${ctrl.col})`;
  if (!state.draftData) {
    $('sel-current').textContent = '—';
    return;
  }
  const code = state.draftData[controlOffset(ctrl.id)];
  $('sel-current').textContent = `${displayLabelForControl(ctrl)} (0x${code.toString(16).padStart(2, '0')})`;

  // Highlight active key in palette
  for (const el of document.querySelectorAll('.pkey')) {
    el.classList.toggle('active', Number(el.dataset.code) === code && !state.pendingMacros.has(ctrl.id));
  }

  // Sync wheel & RGB controls
  $('wheel-up').value = String(wheelValue(state.draftData, 'up'));
  $('wheel-down').value = String(wheelValue(state.draftData, 'down'));
  const light = decodeLight(state.draftData);
  if (LIGHT_MODES.some(([m]) => m === light.mode)) $('rgb-mode').value = light.mode;
  $('rgb-brightness').value = String(light.brightness);
  $('rgb-speed').value = String(light.speed);

  updateActionButtons();
}

function buildStaticControls() {
  // Wheel selects
  for (const selId of ['wheel-up', 'wheel-down']) {
    const sel = $(selId);
    sel.innerHTML = WHEEL_ACTIONS.map(a => `<option value="${a.value}">${a.label}</option>`).join('');
  }
  $('wheel-up').addEventListener('change', e => {
    if (!state.draftData) return;
    state.draftData = setWheel(state.draftData, 'up', Number(e.target.value));
    renderEditor();
  });
  $('wheel-down').addEventListener('change', e => {
    if (!state.draftData) return;
    state.draftData = setWheel(state.draftData, 'down', Number(e.target.value));
    renderEditor();
  });

  // RGB controls
  $('rgb-mode').innerHTML = LIGHT_MODES.map(([val, lbl]) => `<option value="${val}">${lbl}</option>`).join('');
  const onRgbChange = () => {
    if (!state.draftData) return;
    state.draftData = setLight(state.draftData, {
      mode: $('rgb-mode').value,
      brightness: Number($('rgb-brightness').value),
      speed: Number($('rgb-speed').value),
    });
    updateActionButtons();
  };
  $('rgb-mode').addEventListener('change', onRgbChange);
  $('rgb-brightness').addEventListener('input', onRgbChange);
  $('rgb-speed').addEventListener('input', onRgbChange);

  // Macro primary key dropdown (standard HID keys 4..115)
  const macroKeys = KEY_GROUPS.slice(0, 6).flatMap(([, items]) => items);
  $('macro-key').innerHTML = macroKeys.map(([c, lbl]) => `<option value="${c}">${lbl}</option>`).join('');

  // Tabs
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      for (const t of document.querySelectorAll('.tab')) t.classList.toggle('active', t === tab);
      $('tab-single').hidden = tab.dataset.tab !== 'single';
      $('tab-shortcut').hidden = tab.dataset.tab !== 'shortcut';
    });
  }

  // Key palette
  renderPalette('');
  $('key-search').addEventListener('input', e => renderPalette(e.target.value.trim().toLowerCase()));
}

function renderPalette(filter) {
  const container = $('key-palette');
  container.innerHTML = '';
  for (const [groupName, items] of KEY_GROUPS) {
    const matched = filter ? items.filter(([, lbl]) => lbl.toLowerCase().includes(filter)) : items;
    if (!matched.length) continue;
    const grp = document.createElement('div');
    grp.className = 'palette-group';
    grp.innerHTML = `<h4>${groupName}</h4>`;
    const list = document.createElement('div');
    list.className = 'palette-keys';
    for (const [code, label] of matched) {
      const b = document.createElement('button');
      b.className = 'pkey';
      b.textContent = label;
      b.dataset.code = String(code);
      b.addEventListener('click', () => {
        if (!state.draftData) return;
        state.pendingMacros.delete(state.selectedId);
        state.draftData[controlOffset(state.selectedId)] = code;
        renderBoard();
        renderEditor();
      });
      list.appendChild(b);
    }
    grp.appendChild(list);
    container.appendChild(grp);
  }
  if (state.draftData) renderEditor();
}

async function decodeExistingMacrosFromDevice() {
  // Read only the macro table + referenced macro payloads (fast, ~0.2s)
  if (!state.dev || !state.snapshot) return;
  const usedSlots = new Set();
  for (const ctrl of K808_CONTROLS) {
    const code = state.snapshot.data[controlOffset(ctrl.id)];
    const idx = MACRO_CODES.indexOf(code);
    if (idx >= 0) usedSlots.add(idx);
  }
  state.decodedMacros.clear();
  if (!usedSlots.size) return;

  await state.dev.exclusive(async () => {
    const table = state.snapshot.base + 0xf8;
    const tableBytes = await state.dev.readRange(table, 104);
    for (const slot of usedSlots) {
      const rec = tableBytes.slice(slot * 5, slot * 5 + 5);
      if (rec[0] !== 7) continue;
      const count = (rec[1] & 127) + (rec[4] << 7);
      const addr = rec[2] + ((rec[3] & 63) << 8);
      if (addr < table + 104 || count === 0 || count > 100) continue;
      const nbytes = ((2 + count * 2) + 7) & ~7;
      const payload = await state.dev.readRange(addr, Math.min(nbytes, 64));
      const events = [];
      for (let i = 0; i < count && 2 + i * 2 + 1 < payload.length; i++) {
        const t = payload[2 + i * 2];
        const code = payload[3 + i * 2];
        if (code !== 0) events.push({ type: (t & 0x80) ? 'down' : 'up', code, delayMs: (t & 0x7f) * 8 });
      }
      state.decodedMacros.set(slot, { slot, addr, count, events });
    }
  });
}

async function connectOrDisconnect() {
  if (state.dev) {
    try { await state.dev.device.close(); } catch {}
    state.dev = null;
    state.snapshot = null;
    state.draftData = null;
    state.pendingMacros.clear();
    state.decodedMacros.clear();
    setConnectedUI(false);
    setStatus('Đã ngắt kết nối.');
    log('Disconnected.');
    renderBoard();
    renderEditor();
    return;
  }

  if (!('hid' in navigator)) {
    setStatus('Trình duyệt không hỗ trợ WebHID. Hãy mở bằng Chrome / Chromium / Brave.');
    return;
  }

  try {
    const devices = await navigator.hid.requestDevice({
      filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID, usagePage: 0xff01, usage: 1 }],
    });
    const chosen = devices.find(K808Device.matches);
    if (!chosen) {
      setStatus('Không chọn được interface cấu hình 0xFF01 của K808.');
      return;
    }
    const dev = new K808Device(chosen, { onProgress: setProgress });
    await dev.open();
    state.dev = dev;
    log(`Connected: ${chosen.productName} (${VENDOR_ID.toString(16)}:${PRODUCT_ID.toString(16)})`);
    await reloadConfig();
    setConnectedUI(true);
  } catch (err) {
    setStatus(`Lỗi kết nối: ${err.message}`);
    log(`ERROR: ${err.message}`);
  }
}

async function reloadConfig() {
  if (!state.dev) return;
  setStatus('Đang đọc cấu hình EEPROM từ K808...');
  try {
    const snap = await state.dev.readConfigSnapshot();
    state.snapshot = snap;
    state.draftData = snap.data.slice();
    state.pendingMacros.clear();
    await decodeExistingMacrosFromDevice();
    setProgress(0, 0);
    setStatus(`Đã đọc cấu hình thành công (base=0x${snap.base.toString(16)}).`);
    log(`Loaded config: base=0x${snap.base.toString(16)}, wheel=0x${snap.data[0x20].toString(16).padStart(2, '0')}`);
    renderBoard();
    renderEditor();
  } catch (err) {
    setProgress(0, 0);
    setStatus(`Lỗi đọc EEPROM: ${err.message}`);
    log(`ERROR: ${err.message}`);
  }
}

async function applyChanges() {
  if (!state.dev || !state.snapshot || !state.draftData) return;
  try {
    if (state.pendingMacros.size > 0) {
      setStatus('Đang đọc toàn bộ EEPROM 8 KB để ghi macro an toàn...');
      log('Reading full 8 KB EEPROM before macro write...');
      const full = await state.dev.readFullSnapshot();
      let nextImage = full.image.slice();
      nextImage.set(state.draftData, full.base);
      for (const [ctrlId, spec] of state.pendingMacros.entries()) {
        const planned = planMacroOnImage(nextImage, full.base, ctrlId, spec.events, spec.mode);
        nextImage = planned.image;
        log(`Planned macro for ${ctrlId}: slot=${planned.slot} (0x${planned.code.toString(16)}) @ 0x${planned.address.toString(16)}`);
      }
      setStatus('Đang ghi macro & cấu hình xuống K808...');
      const verified = await state.dev.applyImageDiff(full.image, nextImage, full.base);
      state.snapshot = verified;
      state.draftData = verified.data.slice();
      state.pendingMacros.clear();
      await decodeExistingMacrosFromDevice();
    } else {
      setStatus('Đang ghi cấu hình xuống K808 và kiểm chứng...');
      const verified = await state.dev.applyConfig(state.snapshot, state.draftData);
      state.snapshot = verified;
      state.draftData = verified.data.slice();
    }
    setProgress(0, 0);
    setStatus('Đã lưu & xác minh thành công! Bạn có thể bấm thử phím ngay.');
    log('Write verified OK.');
    renderBoard();
    renderEditor();
  } catch (err) {
    setProgress(0, 0);
    setStatus(`Lỗi ghi EEPROM: ${err.message}`);
    log(`ERROR: ${err.message}`);
  }
}

function applyFactoryDefaultsToDraft() {
  if (!state.draftData) return;
  state.pendingMacros.clear();
  for (const ctrl of K808_CONTROLS) {
    state.draftData[controlOffset(ctrl.id)] = ctrl.defaultCode;
  }
  state.draftData = setWheel(state.draftData, 'up', 0);
  state.draftData = setWheel(state.draftData, 'down', 1);
  log('Loaded K808 factory defaults into draft (press "Lưu xuống K808" to write).');
  setStatus('Đã nạp keymap mặc định K808 vào bản nháp. Nhấn "Lưu xuống K808" để ghi.');
  renderBoard();
  renderEditor();
}

function downloadBackup() {
  if (!state.snapshot) return;
  const doc = {
    format: 'mkespn-k808-config-v1',
    created_utc: new Date().toISOString(),
    vendor_id: VENDOR_ID,
    product_id: PRODUCT_ID,
    base: state.snapshot.base,
    header_hex: toHex(state.snapshot.header),
    config_hex: toHex(state.snapshot.data),
  };
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `k808-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  log('Downloaded JSON backup.');
}

async function restoreBackupFile(file) {
  if (!file || !state.draftData) return;
  try {
    const doc = JSON.parse(await file.text());
    const hexStr = doc.config_hex ?? doc.data_hex;
    if (!hexStr) throw new Error('File JSON không chứa config_hex');
    const bytes = fromHex(hexStr);
    if (bytes.length !== 248) throw new Error(`Độ dài config phải là 248 bytes (nhận ${bytes.length})`);
    state.pendingMacros.clear();
    // Preserve current control block byte 0..7, restore keymap + wheel + lighting
    const next = state.draftData.slice();
    for (const ctrl of K808_CONTROLS) {
      const off = controlOffset(ctrl.id);
      next[off] = bytes[off];
    }
    next[0x20] = bytes[0x20];
    state.draftData = next;
    log(`Loaded backup from ${file.name} into draft.`);
    setStatus('Đã nạp file backup vào bản nháp. Nhấn "Lưu xuống K808" để ghi.');
    renderBoard();
    renderEditor();
  } catch (err) {
    setStatus(`Lỗi đọc file backup: ${err.message}`);
    log(`ERROR: ${err.message}`);
  }
}

function assignShortcutMacro() {
  if (!state.draftData) return;
  const mods = Array.from(document.querySelectorAll('.mod-chk:checked')).map(el => Number(el.value));
  const mainKey = Number($('macro-key').value);
  const mode = $('macro-mode').value;
  const events = [
    ...mods.map(code => ({ type: 'down', code, delayMs: 16 })),
    { type: 'down', code: mainKey, delayMs: 16 },
    { type: 'up', code: mainKey, delayMs: 16 },
    ...[...mods].reverse().map(code => ({ type: 'up', code, delayMs: 16 })),
  ];
  const summary = [...mods.map(keyLabel), keyLabel(mainKey)].join('+');
  state.pendingMacros.set(state.selectedId, { events, mode, summary });
  $('macro-preview').textContent = `Đã đặt nháp cho phím ${CONTROL_BY_ID[state.selectedId].label}: ${summary} (${mode})`;
  log(`Drafted shortcut macro for ${state.selectedId}: ${summary}`);
  renderBoard();
  renderEditor();
}

// Wire events
buildStaticControls();
renderBoard();
renderEditor();
setConnectedUI(false);

$('btn-connect').addEventListener('click', connectOrDisconnect);
$('btn-reload').addEventListener('click', reloadConfig);
$('btn-apply').addEventListener('click', applyChanges);
$('btn-discard').addEventListener('click', () => {
  if (!state.snapshot) return;
  state.draftData = state.snapshot.data.slice();
  state.pendingMacros.clear();
  setStatus('Đã hủy các thay đổi chưa lưu.');
  renderBoard();
  renderEditor();
});
$('btn-factory').addEventListener('click', applyFactoryDefaultsToDraft);
$('btn-backup').addEventListener('click', downloadBackup);
$('input-restore').addEventListener('change', e => {
  restoreBackupFile(e.target.files[0]);
  e.target.value = '';
});
$('btn-set-macro').addEventListener('click', assignShortcutMacro);
$('btn-clear-log').addEventListener('click', () => { $('log-output').textContent = ''; });
