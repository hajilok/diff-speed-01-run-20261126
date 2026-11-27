// Exact drop-in replacement for makefun-diff 1.0.0 (CJS core loaded by main.ts and re-exported by ES module solve.js).
// Built from wasm-gen.js (run `node wasm-gen.js` to verify or regenerate WASM_B64).

const fs = process.getBuiltinModule('node:fs');

const WASM_B64 = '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';

let wasmModule = null;
let wasmMem = null;
let wasmExp = null;

function ensureWasm(minBytes) {
  const minPages = Math.max(256, Math.ceil(minBytes / 65536));
  if (wasmModule === null) {
    wasmModule = new WebAssembly.Module(Buffer.from(WASM_B64, 'base64'));
    wasmMem = new WebAssembly.Memory({ initial: minPages });
    wasmExp = new WebAssembly.Instance(wasmModule, { e: { m: wasmMem } }).exports;
  } else if (wasmMem.buffer.byteLength < minPages * 65536) {
    wasmMem.grow(minPages - (wasmMem.buffer.byteLength >>> 16));
  }
}

const align16 = (x) => (x + 15) & ~15;

function configureLayout(inEnd, outCap, capLines, htSlots) {
  const outBase = align16(inEnd + 64);
  const outLimit = outBase + outCap;
  let off = align16(outLimit + 64);
  const arr4 = (capLines + 4) * 4;
  const oldOff = off; off += arr4;
  const newOff = off; off += arr4;
  const oldIds = off; off += arr4;
  const newIds = off; off += arr4;
  const meta = off; off += arr4 * 2;
  const changes = off; off += (capLines + 4) * 16;
  const workSize = Math.max(htSlots * 4, 11 * arr4);
  const work = off; off += workSize;
  const fp = off; off += (2 * capLines + 16) * 4;
  const rev = off; off += (4 * capLines + 16) * 4;
  const trace = align16(off);
  ensureWasm(trace + 512 * 1024);
  wasmExp.setLayout(
    oldOff, newOff, oldIds, newIds, meta,
    changes, work, fp, rev, trace, capLines, htSlots - 1, outLimit
  );
  return { outBase, oldIds, newIds, meta, changes };
}

function tokenizeJs(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(`${parts[i]}\n`);
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

/** Exact drop-in for makefun-diff 1.0.0 diffPatch({ old, new }). */
function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldStr = input.old;
  const newStr = input.new;
  if (oldStr === newStr) {
    let lines = 0;
    for (let idx = oldStr.indexOf('\n'); idx !== -1; idx = oldStr.indexOf('\n', idx + 1)) lines++;
    if (oldStr.length > 0 && oldStr.charCodeAt(oldStr.length - 1) !== 10) lines++;
    return `makefun-diff/1 old=${lines} new=${lines} hunks=0 deleted=0 inserted=0\n`;
  }
  const a = tokenizeJs(oldStr);
  const b = tokenizeJs(newStr);
  const n = a.length;
  const m = b.length;
  const map = new Map();
  let nextId = 0;
  const capLines = Math.max(1024, n + 4, m + 4);
  const { oldIds, newIds, meta, changes } = configureLayout(0, 64, capLines, 16);
  const i32 = new Int32Array(wasmMem.buffer);
  const oBase = oldIds >>> 2;
  const nBase = newIds >>> 2;
  const mBase = meta >>> 2;
  for (let i = 0; i < n; i++) {
    let id = map.get(a[i]);
    if (id === undefined) { id = nextId++; map.set(a[i], id); i32[mBase + (id << 1)] = 0; }
    i32[oBase + i] = id;
    i32[mBase + (id << 1)]++;
  }
  for (let j = 0; j < m; j++) {
    const id = map.get(b[j]);
    i32[nBase + j] = id === undefined ? -1 : id;
  }
  const numChanges = wasmExp.diffCore(n, m, nextId);
  const c32 = new Int32Array(wasmMem.buffer, changes, numChanges * 4);
  const totDel = wasmExp.getGlobal(5);
  const totIns = wasmExp.getGlobal(6);

  const hunks = [];
  for (let i = 0; i < numChanges; i++) {
    const o = c32[i * 4];
    const p = c32[i * 4 + 1];
    const dels = c32[i * 4 + 2];
    const ins = c32[i * 4 + 3];
    const h = hunks[hunks.length - 1];
    const prev = h ? h[h.length - 1] : undefined;
    if (prev !== undefined && o - (prev.o + prev.dels) <= 6) h.push({ o, p, dels, ins });
    else hunks.push([{ o, p, dels, ins }]);
  }
  const written = (op, line) => (line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`);
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${totDel} inserted=${totIns}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}

function skipWs(u8, p, len) {
  while (p < len) {
    const c = u8[p];
    if (c === 32 || c === 10 || c === 13 || c === 9) p++;
    else break;
  }
  return p;
}

function skipJsonString(u8, p, len) {
  p++;
  while (p < len) {
    const c = u8[p++];
    if (c === 34) return p;
    if (c === 92) p++;
  }
  return -1;
}

function skipJsonValue(u8, p, len) {
  p = skipWs(u8, p, len);
  if (p >= len) return -1;
  const c = u8[p];
  if (c === 34) return skipJsonString(u8, p, len);
  if (c === 123 || c === 91) {
    let depth = 0;
    while (p < len) {
      const ch = u8[p];
      if (ch === 34) { p = skipJsonString(u8, p, len); if (p < 0) return -1; continue; }
      if (ch === 123 || ch === 91) depth++;
      else if (ch === 125 || ch === 93) { depth--; if (depth === 0) return p + 1; }
      p++;
    }
    return -1;
  }
  while (p < len) {
    const ch = u8[p];
    if (ch === 44 || ch === 125 || ch === 93 || ch === 32 || ch === 10 || ch === 13 || ch === 9) return p;
    p++;
  }
  return p;
}

function parseJsonStringKey(u8, p, len) {
  if (p >= len || u8[p] !== 34) return null;
  const s = p + 1;
  const e = skipJsonString(u8, p, len);
  if (e < 0) return null;
  const kLen = e - 1 - s;
  if (kLen === 3 && u8[s] === 111 && u8[s + 1] === 108 && u8[s + 2] === 100) return { key: 'old', next: e };
  if (kLen === 3 && u8[s] === 110 && u8[s + 1] === 101 && u8[s + 2] === 119) return { key: 'new', next: e };
  if (kLen === 5 && u8[s] === 105 && u8[s + 1] === 110 && u8[s + 2] === 112 && u8[s + 3] === 117 && u8[s + 4] === 116) return { key: 'input', next: e };
  return { key: null, next: e };
}

function writeAll(wfd, buf, off, len) {
  let w = 0;
  while (w < len) {
    const n = fs.writeSync(wfd, buf, off + w, len - w);
    if (n <= 0) break;
    w += n;
  }
}

function fallbackCasesFile(inputPath, outputPath, prevWfd) {
  if (prevWfd >= 0) fs.closeSync(prevWfd);
  const cases = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const answers = [];
  for (let i = 0; i < cases.length; i++) answers.push(run(cases[i].input));
  const outBuf = Buffer.from(JSON.stringify(answers), 'utf8');
  const wfd = fs.openSync(outputPath, 'w');
  writeAll(wfd, outBuf, 0, outBuf.length);
  fs.closeSync(wfd);
}

/** Reads /input/cases.json directly into WASM memory, answers each case independently, streams /output/answers.json reusing a hot output buffer. */
function runCasesFile(inputPath, outputPath) {
  const fd = fs.openSync(inputPath, 'r');
  const fileSize = fs.fstatSync(fd).size;

  let capLines = fileSize < 200_000 ? 8192 : fileSize > 14_000_000 ? 131072 : 43008;
  let htSlots = fileSize < 200_000 ? 8192 : fileSize > 14_000_000 ? 131072 : 65536;
  let outCap = Math.max(1024 * 1024, Math.ceil(fileSize * 0.25) + 262144);

  let { outBase } = configureLayout(fileSize, outCap, capLines, htSlots);

  let u8 = new Uint8Array(wasmMem.buffer);
  let bytesRead = 0;
  while (bytesRead < fileSize) {
    const r = fs.readSync(fd, u8, bytesRead, fileSize - bytesRead, null);
    if (r <= 0) break;
    bytesRead += r;
  }
  fs.closeSync(fd);
  // 64 zero pad bytes + quote sentinel at fileSize so inner SIMD scan loops need zero bounds checks
  u8.fill(0, fileSize, fileSize + 64);
  u8[fileSize] = 34;

  let p = skipWs(u8, 0, fileSize);
  if (p >= fileSize || u8[p] !== 91) { fallbackCasesFile(inputPath, outputPath, -1); return; }
  p = skipWs(u8, p + 1, fileSize);

  const wfd = fs.openSync(outputPath, 'w');
  let caseIdx = 0;

  while (p < fileSize && u8[p] !== 93) {
    if (caseIdx > 0) {
      if (u8[p] !== 44) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      p = skipWs(u8, p + 1, fileSize);
    }
    if (u8[p] !== 123) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
    p = skipWs(u8, p + 1, fileSize);

    let oldStart = -1;
    let newStart = -1;
    let scannedOldCnt = -1;
    let scannedNewCnt = -1;
    let oldFirst = true;

    while (p < fileSize && u8[p] !== 125) {
      const parsed = parseJsonStringKey(u8, p, fileSize);
      if (parsed === null) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      p = skipWs(u8, parsed.next, fileSize);
      if (p >= fileSize || u8[p] !== 58) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      p = skipWs(u8, p + 1, fileSize);
      if (parsed.key === 'input') {
        if (p >= fileSize || u8[p] !== 123) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
        p = skipWs(u8, p + 1, fileSize);
        let firstField = true;
        while (p < fileSize && u8[p] !== 125) {
          const ik = parseJsonStringKey(u8, p, fileSize);
          if (ik === null) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
          p = skipWs(u8, ik.next, fileSize);
          if (p >= fileSize || u8[p] !== 58) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
          p = skipWs(u8, p + 1, fileSize);
          if (ik.key === 'old' && u8[p] === 34) {
            oldStart = p + 1;
            if (firstField) oldFirst = true;
            if (oldFirst && newStart === -1) {
              let oldCnt = wasmExp.scanOldJson(oldStart, fileSize);
              while (oldCnt === -2) {
                if (capLines >= 1048576) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
                capLines *= 2;
                htSlots = Math.min(1 << 20, htSlots * 2);
                ({ outBase } = configureLayout(fileSize, outCap, capLines, htSlots));
                u8 = new Uint8Array(wasmMem.buffer);
                oldCnt = wasmExp.scanOldJson(oldStart, fileSize);
              }
              if (oldCnt >= 0) {
                scannedOldCnt = oldCnt;
                p = wasmExp.getGlobal(0) + 1;
                oldStart = -2;
              } else {
                fallbackCasesFile(inputPath, outputPath, wfd);
                return;
              }
            } else {
              p = skipJsonString(u8, p, fileSize);
              if (p < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
            }
          } else if (ik.key === 'new' && u8[p] === 34) {
            newStart = p + 1;
            if (firstField) oldFirst = false;
            if (oldStart === -2) {
              const newCnt = wasmExp.scanNewJson(newStart, fileSize);
              if (newCnt < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
              scannedNewCnt = newCnt;
              p = wasmExp.getGlobal(1) + 1;
              newStart = -2;
            } else {
              p = skipJsonString(u8, p, fileSize);
              if (p < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
            }
          } else {
            p = skipJsonValue(u8, p, fileSize);
            if (p < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
          }
          firstField = false;
          p = skipWs(u8, p, fileSize);
          if (p < fileSize && u8[p] === 44) p = skipWs(u8, p + 1, fileSize);
        }
        if (p >= fileSize || u8[p] !== 125) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
        p++;
      } else {
        p = skipJsonValue(u8, p, fileSize);
        if (p < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      }
      p = skipWs(u8, p, fileSize);
      if (p < fileSize && u8[p] === 44) p = skipWs(u8, p + 1, fileSize);
    }
    if (p >= fileSize || u8[p] !== 125) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
    p = skipWs(u8, p + 1, fileSize);

    if (oldStart >= 0 && newStart >= 0) {
      const oldCnt = wasmExp.scanOldJson(oldStart, fileSize);
      if (oldCnt < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      const newCnt = wasmExp.scanNewJson(newStart, fileSize);
      if (newCnt < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      scannedOldCnt = oldCnt;
      scannedNewCnt = newCnt;
      oldStart = -2;
      newStart = -2;
    }

    if (oldStart === -2 && newStart === -2) {
      wasmExp.diffCore(scannedOldCnt, scannedNewCnt, wasmExp.getGlobal(2));
      u8 = new Uint8Array(wasmMem.buffer);
      u8[outBase] = caseIdx === 0 ? 91 : 44;
      let nextOut = wasmExp.emitPatchJson(outBase + 1);
      u8 = new Uint8Array(wasmMem.buffer);
      if (nextOut < 0) { fallbackCasesFile(inputPath, outputPath, wfd); return; }
      if (p < fileSize && u8[p] === 93) u8[nextOut++] = 93;
      writeAll(wfd, u8, outBase, nextOut - outBase);
    } else {
      fallbackCasesFile(inputPath, outputPath, wfd);
      return;
    }
    caseIdx++;
  }

  if (caseIdx === 0) {
    u8[outBase] = 91; u8[outBase + 1] = 93;
    writeAll(wfd, u8, outBase, 2);
  }
  fs.closeSync(wfd);
}

module.exports = { run, runCasesFile };
