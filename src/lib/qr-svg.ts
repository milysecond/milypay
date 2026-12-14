/**
 * Byte-mode QR Code, error correction M, versions 1–10.
 * No library. Enough for a short HTTPS till URL.
 */

const ECC_M: Array<[number, number, number, number, number]> = [
  [0, 0, 0, 0, 0],
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
];

const ALIGN: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const REMAINDER = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
}

function mul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a]! + LOG[b]!]!;
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]!;
      next[j + 1] ^= mul(poly[j]!, root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, degree: number): Uint8Array {
  const gen = rsGenerator(degree);
  const res = new Uint8Array(data.length + degree);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i]!;
    if (!coef) continue;
    for (let j = 0; j < gen.length; j++) res[i + j] ^= mul(gen[j]!, coef);
  }
  return res.slice(data.length);
}

function dataCapacity(version: number): number {
  const [, n1, k1, n2, k2] = ECC_M[version]!;
  return n1 * k1 + n2 * k2;
}

function encodeData(text: string, version: number): Uint8Array {
  const bytes = new TextEncoder().encode(text);
  const countBits = version < 10 ? 8 : 16;
  const bits: number[] = [];
  const push = (value: number, width: number) => {
    for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, countBits);
  for (const b of bytes) push(b, 8);
  const capacityBits = dataCapacity(version) * 8;
  for (let i = 0; i < 4 && bits.length < capacityBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | (bits[i + b] ?? 0);
    data.push(byte);
  }
  for (let i = 0; data.length < dataCapacity(version); i++) data.push(i % 2 === 0 ? 0xec : 0x11);
  return Uint8Array.from(data);
}

function interleave(version: number, data: Uint8Array): Uint8Array {
  const [ecc, n1, k1, n2, k2] = ECC_M[version]!;
  const blocks: Uint8Array[] = [];
  let off = 0;
  for (let i = 0; i < n1; i++) {
    blocks.push(data.subarray(off, off + k1));
    off += k1;
  }
  for (let i = 0; i < n2; i++) {
    blocks.push(data.subarray(off, off + k2));
    off += k2;
  }
  const eccs = blocks.map((block) => rsRemainder(block, ecc));
  const out: number[] = [];
  const maxData = Math.max(k1, k2);
  for (let i = 0; i < maxData; i++) {
    for (const block of blocks) if (i < block.length) out.push(block[i]!);
  }
  for (let i = 0; i < ecc; i++) {
    for (const block of eccs) out.push(block[i]!);
  }
  const bits: number[] = [];
  for (const byte of out) {
    for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
  }
  for (let i = 0; i < REMAINDER[version]!; i++) bits.push(0);
  return Uint8Array.from(bits);
}

function fits(text: string, version: number): boolean {
  const len = new TextEncoder().encode(text).length;
  const countBits = version < 10 ? 8 : 16;
  return 4 + countBits + len * 8 <= dataCapacity(version) * 8;
}

function pickVersion(text: string): number {
  for (let version = 1; version <= 10; version++) {
    if (fits(text, version)) return version;
  }
  throw new Error("QR payload is too long");
}

function maskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function formatBits(mask: number): number {
  const data = mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if (rem & (1 << i)) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function penalty(matrix: boolean[][]): number {
  const n = matrix.length;
  let score = 0;
  const run = (dark: boolean, length: number) => {
    if (length >= 5) score += 3 + (length - 5);
    return dark;
  };
  for (let r = 0; r < n; r++) {
    let dark = matrix[r]![0]!;
    let len = 1;
    for (let c = 1; c < n; c++) {
      if (matrix[r]![c] === dark) len++;
      else {
        run(dark, len);
        dark = matrix[r]![c]!;
        len = 1;
      }
    }
    run(dark, len);
  }
  for (let c = 0; c < n; c++) {
    let dark = matrix[0]![c]!;
    let len = 1;
    for (let r = 1; r < n; r++) {
      if (matrix[r]![c] === dark) len++;
      else {
        run(dark, len);
        dark = matrix[r]![c]!;
        len = 1;
      }
    }
    run(dark, len);
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = matrix[r]![c];
      if (v === matrix[r]![c + 1] && v === matrix[r + 1]![c] && v === matrix[r + 1]![c + 1]) score += 3;
    }
  }
  const pattern = (row: boolean[], at: number, bits: string) => {
    for (let i = 0; i < bits.length; i++) {
      if (row[at + i] !== (bits[i] === "1")) return false;
    }
    return true;
  };
  const scan = (line: boolean[]) => {
    for (let i = 0; i <= line.length - 11; i++) {
      if (pattern(line, i, "10111010000") || pattern(line, i, "00001011101")) score += 40;
    }
  };
  for (let r = 0; r < n; r++) scan(matrix[r]!);
  for (let c = 0; c < n; c++) scan(matrix.map((row) => row[c]!));
  let dark = 0;
  for (const row of matrix) for (const cell of row) if (cell) dark++;
  const ratio = Math.abs(dark / (n * n) * 100 - 50);
  score += Math.floor(ratio / 5) * 10;
  return score;
}

function blank(size: number): { matrix: boolean[][]; reserved: boolean[][] } {
  return {
    matrix: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
    reserved: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
  };
}

function set(matrix: boolean[][], reserved: boolean[][], row: number, col: number, dark: boolean) {
  matrix[row]![col] = dark;
  reserved[row]![col] = true;
}

function drawFunction(version: number): { matrix: boolean[][]; reserved: boolean[][] } {
  const size = version * 4 + 17;
  const { matrix, reserved } = blank(size);
  const finder = (row: number, col: number) => {
    for (let y = -1; y <= 7; y++) {
      for (let x = -1; x <= 7; x++) {
        const r = row + y;
        const c = col + x;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const on =
          y >= 0 &&
          y <= 6 &&
          x >= 0 &&
          x <= 6 &&
          (y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4));
        set(matrix, reserved, r, c, on);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 0; i < size; i++) {
    if (!reserved[6]![i]) set(matrix, reserved, 6, i, i % 2 === 0);
    if (!reserved[i]![6]) set(matrix, reserved, i, 6, i % 2 === 0);
  }
  const centers = ALIGN[version] || [];
  for (const r of centers) {
    for (const c of centers) {
      const inFinder =
        (r < 9 && c < 9) || (r < 9 && c > size - 10) || (r > size - 10 && c < 9);
      if (inFinder) continue;
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          const on = Math.max(Math.abs(x), Math.abs(y)) !== 1;
          set(matrix, reserved, r + y, c + x, on);
        }
      }
    }
  }
  set(matrix, reserved, version * 4 + 9, 8, true);
  for (let i = 0; i < 9; i++) {
    reserved[8]![i] = true;
    reserved[i]![8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8]![size - 1 - i] = true;
    reserved[size - 1 - i]![8] = true;
  }
  if (version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        reserved[size - 11 + j]![i] = true;
        reserved[i]![size - 11 + j] = true;
      }
    }
  }
  return { matrix, reserved };
}

function placeData(matrix: boolean[][], reserved: boolean[][], bits: Uint8Array) {
  const size = matrix.length;
  let i = 0;
  let col = size - 1;
  let upward = true;
  while (col > 0) {
    if (col === 6) col--;
    for (let vert = 0; vert < size; vert++) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = col - j;
        if (reserved[row]![c]) continue;
        matrix[row]![c] = bits[i] === 1;
        i++;
      }
    }
    upward = !upward;
    col -= 2;
  }
}

function applyMask(matrix: boolean[][], reserved: boolean[][], mask: number): boolean[][] {
  const size = matrix.length;
  return matrix.map((row, r) =>
    row.map((cell, c) => (reserved[r]![c] ? cell : cell !== maskBit(mask, r, c))),
  );
}

function writeFormat(matrix: boolean[][], mask: number) {
  const size = matrix.length;
  const bits = formatBits(mask);
  const positions: Array<[number, number]> = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  const copy: Array<[number, number]> = [];
  for (let i = 0; i < 7; i++) copy.push([size - 1 - i, 8]);
  for (let i = 0; i < 8; i++) copy.push([8, size - 8 + i]);
  for (let i = 0; i < 15; i++) {
    const dark = ((bits >> (14 - i)) & 1) === 1;
    const [r, c] = positions[i]!;
    matrix[r]![c] = dark;
    const [r2, c2] = copy[i]!;
    matrix[r2]![c2] = dark;
  }
}

function writeVersion(matrix: boolean[][], version: number) {
  if (version < 7) return;
  const size = matrix.length;
  const bits = versionBits(version);
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >> i) & 1) === 1;
    const row = size - 11 + (i % 3);
    const col = Math.floor(i / 3);
    matrix[row]![col] = dark;
    matrix[col]![row] = dark;
  }
}

/** Module matrix, true = dark. Includes the quiet zone of 4 modules. */
export function qrMatrix(text: string): boolean[][] {
  if (!text) throw new Error("QR payload is empty");
  const version = pickVersion(text);
  const { matrix, reserved } = drawFunction(version);
  placeData(matrix, reserved, interleave(version, encodeData(text, version)));
  let best = applyMask(matrix, reserved, 0);
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMask(matrix, reserved, mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
      bestMask = mask;
    }
  }
  writeFormat(best, bestMask);
  writeVersion(best, version);
  const quiet = 4;
  const size = best.length + quiet * 2;
  const out = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  for (let r = 0; r < best.length; r++) {
    for (let c = 0; c < best.length; c++) out[r + quiet]![c + quiet] = best[r]![c]!;
  }
  return out;
}

/** SVG markup for a QR of `text`. Dark modules on a light field. */
export function qrSvg(text: string): string {
  const matrix = qrMatrix(text);
  const n = matrix.length;
  let path = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r]![c]) path += `M${c} ${r}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img"><rect width="${n}" height="${n}" fill="#ffffff"/><path fill="#070a08" d="${path}"/></svg>`;
}
