/**
 * MKESPN K808 (VID 0x30FA, PID 0x2350 — Wuxi Instant K201 / IST83025B)
 * WebHID EEPROM protocol implementation.
 *
 * Key matrix mapping verified against K808 KBconfig.ini & live EEPROM dump.
 */

export const VENDOR_ID = 0x30fa;
export const PRODUCT_ID = 0x2350;
export const REPORT_ID = 7;
export const EEPROM_SIZE = 8192;
export const CONFIG_SIZE = 0xf8; // 248 bytes
export const KEYMAP_OFFSET = 0x48;
export const WHEEL_OFFSET = 0x20;
export const NORMAL_KEYMAP_ADDR = 0x0020; // Normal Mode keymap (160B, 20 cols x 8 rows)
export const NORMAL_KEYMAP_SIZE = 160;

export const MACRO_CODES = [
  ...Array.from({ length: 11 }, (_, i) => 0xa5 + i), // 0xA5..0xAF
  ...Array.from({ length: 9 }, (_, i) => 0xb8 + i),  // 0xB8..0xC0
];

/**
 * Physical K808 controls with verified EEPROM column indices and factory defaults.
 * Row 2 is wired right-to-left on the PCB (ENTER=5, 9=6, 8=7, 7=8, 6=9).
 */
export const K808_CONTROLS = [
  { id: 'k1',         label: '1',     col: 0,  defaultCode: 30,  normalDefaultCode: 0x59, gridArea: 'k1',    accent: 'green' },
  { id: 'k2',         label: '2',     col: 1,  defaultCode: 31,  normalDefaultCode: 0x5a, gridArea: 'k2',    accent: 'white' },
  { id: 'k3',         label: '3',     col: 2,  defaultCode: 32,  normalDefaultCode: 0x5b, gridArea: 'k3',    accent: 'white' },
  { id: 'k4',         label: '4',     col: 3,  defaultCode: 33,  normalDefaultCode: 0x5c, gridArea: 'k4',    accent: 'white' },
  { id: 'k5',         label: '5',     col: 4,  defaultCode: 34,  normalDefaultCode: 0x5d, gridArea: 'k5',    accent: 'white' },
  { id: 'k6',         label: '6',     col: 9,  defaultCode: 35,  normalDefaultCode: 0x5e, gridArea: 'k6',    accent: 'white' },
  { id: 'k7',         label: '7',     col: 8,  defaultCode: 36,  normalDefaultCode: 0x5f, gridArea: 'k7',    accent: 'white' },
  { id: 'k8',         label: '8',     col: 7,  defaultCode: 37,  normalDefaultCode: 0x60, gridArea: 'k8',    accent: 'white' },
  { id: 'k9',         label: '9',     col: 6,  defaultCode: 38,  normalDefaultCode: 0x61, gridArea: 'k9',    accent: 'white' },
  { id: 'kenter',     label: 'ENTER', col: 5,  defaultCode: 40,  normalDefaultCode: 0x58, gridArea: 'enter', accent: 'green' },
  { id: 'k0',         label: '0',     col: 10, defaultCode: 39,  normalDefaultCode: 0x62, gridArea: 'k0',    accent: 'yellow' },
  { id: 'kdot',       label: '.',     col: 11, defaultCode: 53,  normalDefaultCode: 0x63, gridArea: 'kdot',  accent: 'green' },
  { id: 'knob_press', label: 'KNOB',  col: 12, defaultCode: 244, normalDefaultCode: 0xf4, gridArea: 'knob',  accent: 'knob' },
];

export const CONTROL_BY_ID = Object.fromEntries(K808_CONTROLS.map(c => [c.id, c]));

export const WHEEL_ACTIONS = [
  { value: 0,  label: 'Volume Up' },
  { value: 1,  label: 'Volume Down' },
  { value: 2,  label: 'Scroll Up' },
  { value: 3,  label: 'Scroll Down' },
  { value: 7,  label: 'LED Speed Up' },
  { value: 8,  label: 'LED Speed Down' },
  { value: 9,  label: 'LED Brightness Up' },
  { value: 10, label: 'LED Brightness Down' },
];

export const LIGHT_MODES = [
  ['off', 'Backlight Off'],
  ['breathing', 'Breathing'],
  ['constant', 'Constant'],
  ['response', 'Response'],
  ['neon', 'Neon'],
  ['ambilight', 'Ambilight'],
  ['comet-tail', 'Comet Tail'],
  ['single-water', 'Single Water'],
  ['flow-water', 'Flow Water'],
  ['flashing', 'Flashing'],
  ['monochromatic-wave', 'Monochromatic Wave'],
  ['partition', 'Partition'],
  ['combination', 'Combination'],
];

export const KEY_GROUPS = [
  ['Letters', Array.from({ length: 26 }, (_, i) => [4 + i, String.fromCharCode(65 + i)])],
  ['Numbers', [...Array.from({ length: 9 }, (_, i) => [30 + i, String(i + 1)]), [39, '0']]],
  ['Function', Array.from({ length: 24 }, (_, i) => [i < 12 ? 58 + i : 92 + i, `F${i + 1}`])],
  ['Navigation & Editing', [
    [40, 'Enter'], [41, 'Esc'], [42, 'Backspace'], [43, 'Tab'], [44, 'Space'],
    [73, 'Insert'], [74, 'Home'], [75, 'PageUp'], [76, 'Delete'], [77, 'End'], [78, 'PageDown'],
    [82, 'Up'], [81, 'Down'], [80, 'Left'], [79, 'Right'],
    [57, 'CapsLock'], [70, 'PrintScreen'], [71, 'ScrollLock'], [72, 'Pause'],
  ]],
  ['Symbols', [
    [45, '-'], [46, '='], [47, '['], [48, ']'], [49, '\\'],
    [51, ';'], [52, "'"], [53, '`'], [54, ','], [55, '.'], [56, '/'],
  ]],
  ['Numpad', [
    [83, 'NumLock'], [84, 'KP /'], [85, 'KP *'], [86, 'KP -'], [87, 'KP +'], [88, 'KP Enter'],
    ...Array.from({ length: 9 }, (_, i) => [89 + i, `KP ${i + 1}`]), [98, 'KP 0'], [99, 'KP .'],
  ]],
  ['Modifiers', [
    [224, 'L-Ctrl'], [225, 'L-Shift'], [226, 'L-Alt'], [227, 'L-Super'],
    [228, 'R-Ctrl'], [229, 'R-Shift'], [230, 'R-Alt'], [231, 'R-Super'],
  ]],
  ['Media & Apps', [
    [0xc9, 'Play/Pause'], [0xca, 'Vol Down'], [0xcb, 'Vol Up'],
    [0xcc, 'Next Track'], [0xcd, 'Prev Track'], [0xd6, 'Mute'], [0xd8, 'Stop'],
    [0xce, 'Media Player'], [0xcf, 'Mail'], [0xd7, 'My Computer'], [0xd9, 'Calculator'],
    [0xd2, 'Browser Back'], [0xd0, 'Browser Fwd'], [0xd3, 'Refresh'],
    [0xd1, 'Browser Stop'], [0xd4, 'Search'], [0xd5, 'Favorites'], [0xda, 'Browser Home'],
  ]],
  ['Mouse & Special', [
    [0xf1, 'Mouse Left'], [0xf2, 'Mouse Middle'], [0xf3, 'Mouse Right'],
    [0xf4, 'KBD Mode'], [0x00, 'Disabled (None)'],
  ]],
  ['LED Controls', [
    [0xe8, 'LED Color'], [0xe9, 'LED Mode'], [0xea, 'LED Bright+'],
    [0xeb, 'LED Bright-'], [0xec, 'LED Speed+'], [0xed, 'LED Speed-'], [0xf0, 'LED Toggle'],
  ]],
];

const KEY_LABEL_MAP = new Map(KEY_GROUPS.flatMap(([, items]) => items));

export function keyLabel(code) {
  if (KEY_LABEL_MAP.has(code)) return KEY_LABEL_MAP.get(code);
  const macroIdx = MACRO_CODES.indexOf(code);
  if (macroIdx >= 0) return `Macro #${macroIdx + 1}`;
  return `0x${code.toString(16).padStart(2, '0').toUpperCase()}`;
}

export function wheelLabel(value) {
  return WHEEL_ACTIONS.find(a => a.value === value)?.label ?? `0x${value.toString(16)}`;
}

export function controlOffset(id) {
  const ctrl = CONTROL_BY_ID[id];
  if (!ctrl) throw new Error(`Unknown control: ${id}`);
  return KEYMAP_OFFSET + ctrl.col * 8;
}

export function normalControlOffset(id) {
  const ctrl = CONTROL_BY_ID[id];
  if (!ctrl) throw new Error(`Unknown control: ${id}`);
  return ctrl.col * 8;
}

export function wheelValue(data, dir) {
  return (data[WHEEL_OFFSET] >> (dir === 'up' ? 4 : 0)) & 0x0f;
}

export function setWheel(data, dir, val) {
  const next = data.slice();
  const shift = dir === 'up' ? 4 : 0;
  next[WHEEL_OFFSET] = (next[WHEEL_OFFSET] & (shift ? 0x0f : 0xf0)) | ((val & 0x0f) << shift);
  return next;
}

export function decodeLight(data) {
  const modeCode = data[25] & 0x0f;
  return {
    mode: LIGHT_MODES[modeCode]?.[0] ?? 'unknown',
    brightness: 6 - ((data[24] >> 3) & 7),
    speed: data[24] & 7,
  };
}

export function setLight(data, { mode, brightness, speed }) {
  const next = data.slice();
  if (mode !== undefined) {
    const idx = LIGHT_MODES.findIndex(([m]) => m === mode);
    if (idx >= 0) next[25] = (next[25] & 0xf0) | idx;
  }
  if (brightness !== undefined) {
    const inv = 6 - Math.max(0, Math.min(6, brightness));
    next[24] = (next[24] & ~0x38) | ((inv & 7) << 3);
  }
  if (speed !== undefined) {
    const s = Math.max(0, Math.min(6, speed));
    next[24] = (next[24] & ~0x07) | s;
  }
  return next;
}

export const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export const fromHex = str => Uint8Array.from(str.match(/../g) ?? [], x => parseInt(x, 16));
export const equalBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function packet(command = 0, index = 0, address = 0, value = 0, last = 0) {
  if (!Number.isInteger(address) || address < 0 || address >= EEPROM_SIZE) {
    throw new Error(`EEPROM address out of range: ${address}`);
  }
  return Uint8Array.of(REPORT_ID, 0x18, command, index, address & 0xff, address >> 8, value, last);
}

export function writePackets(address, data) {
  if (!data.length || data.length > 32 || address + data.length > EEPROM_SIZE) {
    throw new Error(`Invalid write block: addr=0x${address.toString(16)} len=${data.length}`);
  }
  return [
    ...Array.from(data, (b, i) => packet(3, i, address, b, data.length - 1)),
    packet(9, 0, address, 0, data.length - 1),
    packet(1, 0, address),
  ];
}

export function baseFromHeader(header) {
  if (header.length !== 8 || header[0] !== 0xe1 || header[1] !== 0x1e || header[4] !== 0xf0 || header[5] !== 0x0f) {
    throw new Error(`Invalid K808/K201 EEPROM header: ${toHex(header)}`);
  }
  const base = header[2] + 256 * header[3];
  if (base < 0xd8 || base % 8 || base + CONFIG_SIZE > EEPROM_SIZE) {
    throw new Error(`Unsupported config base: 0x${base.toString(16)}`);
  }
  return base;
}

/**
 * Compile a simple chord/sequence macro into K201 firmware format.
 * @param {Array<{type:'down'|'up', code:number, delayMs?:number}>} events
 * @param {'repeat'|'while-held'|'until-click'} mode
 * @param {number} repeat
 */
export function compileMacro(events, mode = 'repeat', repeat = 1) {
  if (!events.length || events.length > 200) throw new Error('Macro must have 1..200 events');
  const modeBits = { repeat: 0, 'until-click': 1, 'while-held': 2 }[mode] ?? 0;
  const rep = modeBits === 0 ? Math.max(1, Math.min(65535, repeat)) : 1;
  const out = [rep & 0xff, rep >> 8];
  let count = 0;
  for (const ev of events) {
    const ms = Math.max(8, Math.min(1000, ev.delayMs ?? 16));
    const ticks = Math.max(1, Math.min(127, Math.floor(ms / 8)));
    const flag = ev.type === 'down' ? 0x80 : 0x00;
    out.push(ticks | flag, ev.code & 0xff);
    count += 1;
  }
  while (out.length % 8 !== 0) out.push(0);
  return { payload: Uint8Array.from(out), count, modeBits };
}

export function encodeMacroEntry(address, count, modeBits) {
  return Uint8Array.of(
    7,
    (count & 127) | (modeBits === 2 ? 128 : 0),
    address & 0xff,
    ((address >> 8) & 63) | (modeBits === 1 ? 128 : 0),
    count >> 7,
  );
}

/**
 * Decode an existing macro from a full 8192-byte EEPROM image for display.
 */
export function decodeMacroSlot(image, base, slot) {
  const table = base + CONFIG_SIZE;
  const rec = image.slice(table + slot * 5, table + slot * 5 + 5);
  if (rec[0] !== 7) return null;
  const count = (rec[1] & 127) + (rec[4] << 7);
  const addr = rec[2] + ((rec[3] & 63) << 8);
  const mode = (rec[1] & 128) ? 'while-held' : (rec[3] & 128) ? 'until-click' : 'repeat';
  if (addr < table + 104 || addr + 2 + count * 2 > EEPROM_SIZE - 0x48 || count === 0 || count > 275) {
    return null;
  }
  const events = [];
  let pos = addr + 2;
  for (let i = 0; i < count && pos + 2 <= EEPROM_SIZE - 0x48; i++) {
    const t = image[pos];
    const code = image[pos + 1];
    const down = !!(t & 0x80);
    const delayMs = (t & 0x7f) * 8;
    if (code === 0xf6) { pos += 6; continue; }
    if (code === 0xf7 || code === 0xf9 || code === 0xfa) { pos += 4; continue; }
    if (code !== 0) events.push({ type: down ? 'down' : 'up', code, delayMs });
    pos += 2;
  }
  return { slot, addr, count, mode, events };
}

export function formatMacroSummary(decoded) {
  if (!decoded || !decoded.events.length) return 'Macro';
  const downs = decoded.events.filter(e => e.type === 'down').map(e => keyLabel(e.code));
  return downs.join('+');
}

/**
 * Plan writing a new macro into an unused slot & unused 0xFF region of a full EEPROM image.
 */
export function planMacroOnImage(image, base, controlId, events, mode = 'repeat') {
  const table = base + CONFIG_SIZE;
  const keymap = image.slice(base + KEYMAP_OFFSET, base + KEYMAP_OFFSET + 160);
  const usedSlots = new Set();
  for (const b of keymap) {
    const idx = MACRO_CODES.indexOf(b);
    if (idx >= 0) usedSlots.add(idx);
  }
  // If this control already points to a macro slot not used by any other key, reuse that slot
  const keyAddr = base + controlOffset(controlId);
  const currentCode = image[keyAddr];
  const currentSlot = MACRO_CODES.indexOf(currentCode);
  let slot = -1;
  if (currentSlot >= 0) {
    const othersUseIt = K808_CONTROLS.some(c => c.id !== controlId && image[base + KEYMAP_OFFSET + c.col * 8] === currentCode);
    if (!othersUseIt) slot = currentSlot;
  }
  if (slot < 0) {
    for (let s = 0; s < 20; s++) {
      if (!usedSlots.has(s)) { slot = s; break; }
    }
  }
  if (slot < 0) throw new Error('All 20 macro slots are in use');

  const { payload, count, modeBits } = compileMacro(events, mode, 1);

  // Collect protected ranges of all other referenced macros
  const protectedRanges = [];
  for (const s of usedSlots) {
    if (s === slot) continue;
    const dec = decodeMacroSlot(image, base, s);
    if (dec) {
      const end = ((dec.addr + 2 + dec.count * 2) + 7) & ~7;
      protectedRanges.push([dec.addr, end]);
    }
  }

  // Find an 8-byte-aligned region that does not overlap protected ranges
  const startMin = (table + 104 + 7) & ~7; // 0x240
  const endMax = EEPROM_SIZE - 0x48;
  let targetAddr = -1;
  // Prefer erased (0xFF) region first
  for (let a = startMin; a + payload.length <= endMax; a += 8) {
    const overlaps = protectedRanges.some(([s, e]) => a < e && a + payload.length > s);
    if (overlaps) continue;
    let allFF = true;
    for (let i = 0; i < payload.length; i++) {
      if (image[a + i] !== 0xff) { allFF = false; break; }
    }
    if (allFF) { targetAddr = a; break; }
  }
  // Fallback: any non-protected region
  if (targetAddr < 0) {
    for (let a = startMin; a + payload.length <= endMax; a += 8) {
      const overlaps = protectedRanges.some(([s, e]) => a < e && a + payload.length > s);
      if (!overlaps) { targetAddr = a; break; }
    }
  }
  if (targetAddr < 0) throw new Error('No free EEPROM space for macro');

  const next = image.slice();
  next.set(payload, targetAddr);
  next.set(encodeMacroEntry(targetAddr, count, modeBits), table + slot * 5);
  next[keyAddr] = MACRO_CODES[slot];
  return { image: next, slot, code: MACRO_CODES[slot], address: targetAddr };
}

export class K808Device {
  constructor(hidDevice, { onProgress = () => {} } = {}) {
    this.device = hidDevice;
    this.onProgress = onProgress;
    this.configActive = false;
    this.busy = false;
  }

  static matches(d) {
    return (
      d.vendorId === VENDOR_ID &&
      d.productId === PRODUCT_ID &&
      d.collections.some(c => c.usagePage === 0xff01 && c.usage === 1 && c.featureReports.some(r => r.reportId === REPORT_ID))
    );
  }

  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async open() {
    if (!K808Device.matches(this.device)) {
      throw new Error('Selected device does not expose the K808 0xFF01 config interface.');
    }
    if (!this.device.opened) await this.device.open();
  }

  async send(bytes) {
    if (bytes[1] === 0x18 || bytes[1] === 0x09) this.configActive = true;
    await this.device.sendFeatureReport(REPORT_ID, bytes.slice(1));
    if (bytes[1] === 0x20) this.configActive = false;
  }

  async finishConfiguration() {
    if (!this.configActive) return;
    await this.send(packet(0x11));
    await this.wait(10);
    await this.send(packet());
    await this.send(Uint8Array.of(REPORT_ID, 0x20, 0, 0, 0, 0, 0, 0));
    await this.wait(10);
  }

  async getByte() {
    const view = await this.device.receiveFeatureReport(REPORT_ID);
    if (view.byteLength !== 8 || view.getUint8(0) !== REPORT_ID) {
      throw new Error(`Unexpected feature report response (len=${view.byteLength})`);
    }
    return view.getUint8(1);
  }

  async readBlock(address, length) {
    try {
      for (let i = 0; i < length; i++) await this.send(packet(3, i, address, 0, length - 1));
      await this.wait(1);
      await this.send(packet(0, 0, address));
      await this.wait(1);
      const data = new Uint8Array(length);
      for (let i = 0; i < length; i++) {
        await this.send(packet(5, i, address, 0, length - 1));
        await this.wait(1);
        data[i] = await this.getByte();
      }
      return data;
    } finally {
      await this.wait(1);
      await this.send(packet(1));
    }
  }

  async readRange(address, length) {
    const out = new Uint8Array(length);
    for (let i = 0; i < length; i += 8) {
      const n = Math.min(8, length - i);
      out.set(await this.readBlock(address + i, n), i);
      this.onProgress(Math.min(i + n, length), length);
    }
    return out;
  }

  async exclusive(fn) {
    if (this.busy) throw new Error('Device communication already in progress');
    this.busy = true;
    try {
      return await fn();
    } finally {
      try {
        await this.finishConfiguration();
      } finally {
        this.busy = false;
      }
    }
  }

  async readConfigSnapshot() {
    return this.exclusive(async () => {
      const header = await this.readBlock(0xd0, 8);
      const base = baseFromHeader(header);
      const normalData = await this.readRange(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_SIZE);
      const data = await this.readRange(base, CONFIG_SIZE);
      if (new Set(data).size < 3) throw new Error('EEPROM config appears empty');
      return { base, header, data, normalData };
    });
  }

  async readFullSnapshot() {
    return this.exclusive(async () => {
      const image = await this.readRange(0, EEPROM_SIZE);
      const header = image.slice(0xd0, 0xd8);
      const base = baseFromHeader(header);
      const data = image.slice(base, base + CONFIG_SIZE);
      const normalData = image.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE);
      if (new Set(data).size < 3) throw new Error('EEPROM image appears empty');
      return { base, header, data, normalData, image };
    });
  }

  async writeBlocks(blocks) {
    // Safety guard: NEVER allow writes into factory header 0x0000..0x001F
    for (const { address } of blocks) {
      if (address < NORMAL_KEYMAP_ADDR) {
        throw new Error(`Refusing to write protected factory header address 0x${address.toString(16)}`);
      }
    }
    try {
      await this.send(Uint8Array.of(REPORT_ID, 0x09, 0x41, 0, 0, 0, 0, 0));
      await this.wait(200);
      for (let idx = 0; idx < blocks.length; idx++) {
        const { address, data } = blocks[idx];
        const reports = writePackets(address, data);
        for (const r of reports.slice(0, -2)) await this.send(r);
        await this.wait(2);
        await this.send(reports.at(-2));
        await this.wait(10);
        await this.send(reports.at(-1));
        this.onProgress(idx + 1, blocks.length);
      }
    } finally {
      await this.send(packet(0x11));
      await this.wait(10);
      await this.send(packet());
    }
  }

  /**
   * Apply config-only changes (Game keymap, Normal keymap, wheel, lighting) and verify
   * every written block (ignoring unrelated hardware-mutated bytes like live LED brightness).
   */
  async applyConfig(beforeSnap, afterData, afterNormalData = null) {
    return this.exclusive(async () => {
      const base = beforeSnap.base;
      // Read live control block first so we don't clobber physical mode toggles (Game/Normal)
      const liveCtrl = await this.readBlock(base, 8);
      // Always replay control block (base + 0..7) so firmware latches changes immediately
      const blocks = [{ address: base, data: liveCtrl, isReplay: true }];
      for (const off of [8, 24]) {
        if (!equalBytes(beforeSnap.data.slice(off, off + 8), afterData.slice(off, off + 8))) {
          blocks.push({ address: base + off, data: afterData.slice(off, off + 8) });
        }
      }
      if (beforeSnap.data[WHEEL_OFFSET] !== afterData[WHEEL_OFFSET]) {
        blocks.push({ address: base + WHEEL_OFFSET, data: afterData.slice(WHEEL_OFFSET, WHEEL_OFFSET + 1) });
      }
      for (let off = KEYMAP_OFFSET; off < KEYMAP_OFFSET + 160; off += 8) {
        if (!equalBytes(beforeSnap.data.slice(off, off + 8), afterData.slice(off, off + 8))) {
          blocks.push({ address: base + off, data: afterData.slice(off, off + 8) });
        }
      }
      if (afterNormalData && beforeSnap.normalData) {
        for (let off = 0; off < NORMAL_KEYMAP_SIZE; off += 8) {
          if (!equalBytes(beforeSnap.normalData.slice(off, off + 8), afterNormalData.slice(off, off + 8))) {
            blocks.push({ address: NORMAL_KEYMAP_ADDR + off, data: afterNormalData.slice(off, off + 8) });
          }
        }
      }
      await this.writeBlocks(blocks);
      const verifyHeader = await this.readBlock(0xd0, 8);
      const verifyNormal = await this.readRange(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_SIZE);
      const verifyData = await this.readRange(base, CONFIG_SIZE);

      // Verify every modified block specifically
      for (const b of blocks) {
        if (b.isReplay) continue;
        let actual;
        if (b.address >= NORMAL_KEYMAP_ADDR && b.address + b.data.length <= NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE) {
          const off = b.address - NORMAL_KEYMAP_ADDR;
          actual = verifyNormal.slice(off, off + b.data.length);
        } else if (b.address >= base && b.address + b.data.length <= base + CONFIG_SIZE) {
          const off = b.address - base;
          actual = verifyData.slice(off, off + b.data.length);
        } else {
          actual = await this.readBlock(b.address, b.data.length);
        }
        if (!equalBytes(actual, b.data)) {
          throw new Error(
            `Verification mismatch at 0x${b.address.toString(16)}: expected ${toHex(b.data)}, got ${toHex(actual)}`,
          );
        }
      }
      return { base, header: verifyHeader, data: verifyData, normalData: verifyNormal };
    });
  }

  /**
   * Apply full EEPROM image diff (needed when adding/editing macros).
   */
  async applyImageDiff(beforeImage, afterImage, base) {
    return this.exclusive(async () => {
      const blocks = [{ address: base, data: afterImage.slice(base, base + 8) }];
      const table = base + CONFIG_SIZE;
      const payloadStart = (table + 111) & ~7;

      const changedAddrs = [];
      for (let a = NORMAL_KEYMAP_ADDR; a < EEPROM_SIZE; a += 8) {
        if (a === base) continue;
        if (!equalBytes(beforeImage.slice(a, a + 8), afterImage.slice(a, a + 8))) {
          changedAddrs.push(a);
        }
      }
      // Write order: macro payloads first, then macro table, then keymap/config
      const ordered = [
        ...changedAddrs.filter(a => a >= payloadStart),
        ...changedAddrs.filter(a => a >= table && a < payloadStart),
        ...changedAddrs.filter(a => a < table),
      ];
      for (const a of ordered) {
        blocks.push({ address: a, data: afterImage.slice(a, a + 8) });
      }
      await this.writeBlocks(blocks);

      // Verify all written blocks
      for (const b of blocks) {
        const check = await this.readBlock(b.address, b.data.length);
        if (!equalBytes(check, b.data)) {
          throw new Error(`Verification failed at 0x${b.address.toString(16)}`);
        }
      }
      const data = afterImage.slice(base, base + CONFIG_SIZE);
      const normalData = afterImage.slice(NORMAL_KEYMAP_ADDR, NORMAL_KEYMAP_ADDR + NORMAL_KEYMAP_SIZE);
      return { base, header: afterImage.slice(0xd0, 0xd8), data, normalData, image: afterImage };
    });
  }
}
