/**
 * ESC/POS command generator for thermal receipt printers.
 * Converts plain-text receipt lines into a binary ESC/POS buffer.
 *
 * Commands used:
 *   ESC @  (0x1B 0x40)        — Initialize printer
 *   ESC a n (0x1B 0x61 n)    — Alignment: 0=left, 1=center, 2=right
 *   ESC E n (0x1B 0x45 n)    — Bold: 1=on, 0=off
 *   GS ! n  (0x1D 0x21 n)    — Char size: 0x00=normal, 0x11=double-height
 *   GS V n  (0x1D 0x56 0x42 0x00) — Partial cut
 *   LF      (0x0A)            — Line feed
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const CMD = {
  INIT: [ESC, 0x40],
  ALIGN_LEFT: [ESC, 0x61, 0x00],
  ALIGN_CENTER: [ESC, 0x61, 0x01],
  BOLD_ON: [ESC, 0x45, 0x01],
  BOLD_OFF: [ESC, 0x45, 0x00],
  DOUBLE_HEIGHT_ON: [GS, 0x21, 0x11],
  DOUBLE_HEIGHT_OFF: [GS, 0x21, 0x00],
  CUT: [GS, 0x56, 0x42, 0x00],
};

function pushCmd(bytes, cmd) {
  for (const b of cmd) bytes.push(b);
}

/**
 * Build an ESC/POS byte buffer from an array of receipt lines.
 *
 * @param {string[]} lines - Receipt lines (from formatReceipt)
 * @param {object} options
 * @param {boolean} [options.cut=true] - Add paper cut at end
 * @param {number[]} [options.bold=[]] - Line indices to print bold
 * @param {number[]} [options.center=[]] - Line indices to print centered
 * @param {number[]} [options.doubleHeight=[]] - Line indices to print double-height
 * @returns {Uint8Array}
 */
export function buildEscPosBuffer(lines, {
  cut = true,
  bold = [],
  center = [],
  doubleHeight = [],
} = {}) {
  const boldSet = new Set(bold);
  const centerSet = new Set(center);
  const doubleSet = new Set(doubleHeight);

  const encoder = new TextEncoder();
  const bytes = [];

  // Initialize printer, default left alignment
  pushCmd(bytes, CMD.INIT);
  pushCmd(bytes, CMD.ALIGN_LEFT);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (centerSet.has(i)) pushCmd(bytes, CMD.ALIGN_CENTER);
    if (boldSet.has(i)) pushCmd(bytes, CMD.BOLD_ON);
    if (doubleSet.has(i)) pushCmd(bytes, CMD.DOUBLE_HEIGHT_ON);

    // Encode line as UTF-8 bytes
    const encoded = encoder.encode(line);
    for (const b of encoded) bytes.push(b);
    bytes.push(LF);

    // Reset formatting for this line
    if (doubleSet.has(i)) pushCmd(bytes, CMD.DOUBLE_HEIGHT_OFF);
    if (boldSet.has(i)) pushCmd(bytes, CMD.BOLD_OFF);
    if (centerSet.has(i)) pushCmd(bytes, CMD.ALIGN_LEFT);
  }

  // Feed a few blank lines before cutting
  for (let i = 0; i < 4; i++) bytes.push(LF);

  if (cut) pushCmd(bytes, CMD.CUT);

  return new Uint8Array(bytes);
}
