// Programmatic WebAssembly SIMD128 generator (V5) for exact makefun-diff 1.0.0.
// Ultra-compact (~8.5 KB) hot-path WASM module:
//   - Only JSON-mode hot functions + diffCore + wuSegment + emitPatch (no dead raw-scan bloat!)
//   - 1-instruction u16 (\n) and u32 (\r\n) escape dispatch in scanOldJson & scanNewJson
//   - 4-byte packed 256 KB hash table with full inline linear probing in scanOldJson
//   - Block-32 & Block-8 inline pure-SIMD128 lockstep with v128 copies (zero memory.copy builtin calls!)
//   - Unified bInfo[id] + snake-collapsed Fenwick LIS + Strict-Bridge Decomposition + Exact Wu O(NP)
//   - Inline v128 unaligned copy for <=64B lines in emitRange (zero memory.copy stub overhead!).

const I32 = 0x7f;
const I64 = 0x7e;
const V128 = 0x7b;
const VOID = 0x40;

const uleb = (out, v) => {
  v = v >>> 0;
  while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v >>>= 7; }
  out.push(v);
};

const sleb = (out, v) => {
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) more = false;
    else b |= 0x80;
    out.push(b);
  }
};

const sleb64 = (out, v) => {
  let x = BigInt.asIntN(64, v);
  let more = true;
  while (more) {
    let b = Number(x & 0x7fn);
    x >>= 7n;
    if ((x === 0n && (b & 0x40) === 0) || (x === -1n && (b & 0x40) !== 0)) more = false;
    else b |= 0x80;
    out.push(b);
  }
};

const section = (id, body) => {
  const res = [id];
  uleb(res, body.length);
  for (let i = 0; i < body.length; i++) res.push(body[i]);
  return res;
};

class Fn {
  constructor(params, results) {
    this.params = params;
    this.results = results;
    this.locals = [];
    this.code = [];
  }
  loc(t) { const i = this.params.length + this.locals.length; this.locals.push(t); return i; }
  i32c(v) { this.code.push(0x41); sleb(this.code, v | 0); }
  i64c(v) { this.code.push(0x42); sleb64(this.code, v); }
  get(l) { this.code.push(0x20); uleb(this.code, l); }
  set(l) { this.code.push(0x21); uleb(this.code, l); }
  tee(l) { this.code.push(0x22); uleb(this.code, l); }
  gget(g) { this.code.push(0x23); uleb(this.code, g); }
  gset(g) { this.code.push(0x24); uleb(this.code, g); }
  call(f) { this.code.push(0x10); uleb(this.code, f); }
  br(d) { this.code.push(0x0c); uleb(this.code, d); }
  brIf(d) { this.code.push(0x0d); uleb(this.code, d); }
  block(t = VOID) { this.code.push(0x02, t); }
  loop(t = VOID) { this.code.push(0x03, t); }
  if_(t = VOID) { this.code.push(0x04, t); }
  else_() { this.code.push(0x05); }
  end() { this.code.push(0x0b); }
  ret() { this.code.push(0x0f); }
  drop() { this.code.push(0x1a); }
  sel() { this.code.push(0x1b); }
  ld32(off = 0) { this.code.push(0x28, 0x00); uleb(this.code, off); }
  ld64(off = 0) { this.code.push(0x29, 0x00); uleb(this.code, off); }
  ld8u(off = 0) { this.code.push(0x2d, 0x00); uleb(this.code, off); }
  ld16u(off = 0) { this.code.push(0x2f, 0x00); uleb(this.code, off); }
  st32(off = 0) { this.code.push(0x36, 0x00); uleb(this.code, off); }
  st64(off = 0) { this.code.push(0x37, 0x00); uleb(this.code, off); }
  st8(off = 0) { this.code.push(0x3a, 0x00); uleb(this.code, off); }
  st16(off = 0) { this.code.push(0x3b, 0x00); uleb(this.code, off); }
  vld(off = 0) { this.code.push(0xfd, 0x00, 0x00); uleb(this.code, off); }
  vst(off = 0) { this.code.push(0xfd, 0x0b, 0x00); uleb(this.code, off); }
  memcpy() { this.code.push(0xfc, 0x0a, 0x00, 0x00); }
  memset() { this.code.push(0xfc, 0x0b, 0x00); }
  memSize() { this.code.push(0x3f, 0x00); }
  memGrow() { this.code.push(0x40, 0x00); }
  eqz() { this.code.push(0x45); }
  eq() { this.code.push(0x46); }
  ne() { this.code.push(0x47); }
  ltS() { this.code.push(0x48); }
  ltU() { this.code.push(0x49); }
  gtS() { this.code.push(0x4a); }
  gtU() { this.code.push(0x4b); }
  leS() { this.code.push(0x4c); }
  leU() { this.code.push(0x4d); }
  geS() { this.code.push(0x4e); }
  geU() { this.code.push(0x4f); }
  ctz() { this.code.push(0x68); }
  add() { this.code.push(0x6a); }
  sub() { this.code.push(0x6b); }
  mul() { this.code.push(0x6c); }
  divU() { this.code.push(0x6e); }
  remU() { this.code.push(0x70); }
  and() { this.code.push(0x71); }
  or() { this.code.push(0x72); }
  xor() { this.code.push(0x73); }
  shl() { this.code.push(0x74); }
  shrS() { this.code.push(0x75); }
  shrU() { this.code.push(0x76); }
  ne64() { this.code.push(0x52); }
  mul64() { this.code.push(0x7e); }
  and64() { this.code.push(0x83); }
  xor64() { this.code.push(0x85); }
  shrU64() { this.code.push(0x88); }
  wrap() { this.code.push(0xa7); }
  extU64() { this.code.push(0xad); }
  i8x16Splat() { this.code.push(0xfd, 0x0f); }
  i32x4Splat() { this.code.push(0xfd, 0x11); }
  i8x16Eq() { this.code.push(0xfd, 0x23); }
  vOr() { this.code.push(0xfd, 0x50); }
  vXor() { this.code.push(0xfd, 0x51); }
  vAnyTrue() { this.code.push(0xfd, 0x53); }
  i8x16Bitmask() { this.code.push(0xfd, 0x64); }
  i64x2Lane(lane) { this.code.push(0xfd, 0x1d, lane); }
  i32x4Add() { this.code.push(0xfd, 0xae, 0x01); }

  encode() {
    const groups = [];
    for (const t of this.locals) {
      if (groups.length && groups[groups.length - 1][1] === t) groups[groups.length - 1][0]++;
      else groups.push([1, t]);
    }
    const b = [];
    uleb(b, groups.length);
    for (const [c, t] of groups) { uleb(b, c); b.push(t); }
    for (let i = 0; i < this.code.length; i++) b.push(this.code[i]);
    b.push(0x0b);
    const res = [];
    uleb(res, b.length);
    for (let i = 0; i < b.length; i++) res.push(b[i]);
    return res;
  }
}

// Globals
const G_OLD_OFF   = 0;
const G_NEW_OFF   = 1;
const G_OLD_IDS   = 2;
const G_NEW_IDS   = 3;
const G_META      = 4; // 8 bytes per id: [cntA (off 0), repLine_then_bInfo (off 4)]
const G_CHANGES   = 5;
const G_WORK      = 6;
const G_FP        = 7;
const G_REV       = 8;
const G_TRACE     = 9;
const G_CAP_LINES = 10;
const G_HT_MASK   = 11;
const G_OUT_LIMIT = 12;
const G_OLD_END   = 13;
const G_OLD_BARE  = 14;
const G_NEW_END   = 15;
const G_NEW_BARE  = 16;
const G_NUM_IDS   = 17;
const G_NUM_CHG   = 18;
const G_CUR_O     = 19;
const G_CUR_P     = 20;
const G_TOT_DEL   = 21;
const G_TOT_INS   = 22;
const G_OLD_CNT   = 23;
const G_NEW_CNT   = 24;
const NUM_GLOBALS = 25;

// Functions (12 compact functions total!)
const FN_SET_LAYOUT    = 0;
const FN_EQ_SPAN       = 1;
const FN_LOOKUP_OLD    = 2;
const FN_SCAN_OLD_JSON = 3;
const FN_SCAN_NEW_JSON = 4;
const FN_PUSH_RUN      = 5;
const FN_WU_SEG        = 6;
const FN_DIFF_CORE     = 7;
const FN_WRITE_U32     = 8;
const FN_EMIT_RANGE    = 9;
const FN_EMIT_PATCH    = 10;
const FN_GET_GLOBAL    = 11;

const H_SEED = 0x9e3779b97f4a7c15n;
const H_M1   = 0x9e3779b185ebca87n;
const H_M2   = 0xc2b2ae3d27d4eb4fn;
const H_BARE = 0x5555555555555555n;

const TAG_MASK = -1048576; // 0xFFF00000
const ID_MASK  = 0x000fffff;

function emitRegHashTail(f, h, v, k, sh, kk) {
  f.get(k);
  f.if_();
    f.get(k); f.i32c(8); f.geU();
    f.if_();
      f.get(h); f.get(v); f.i64x2Lane(0); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
      f.get(k); f.i32c(8); f.sub(); f.tee(kk);
      f.if_();
        f.i32c(8); f.get(kk); f.sub(); f.i32c(3); f.shl(); f.extU64(); f.set(sh);
        f.get(h); f.get(v); f.i64x2Lane(1); f.i64c(-1n); f.get(sh); f.shrU64(); f.and64();
        f.xor64(); f.i64c(H_M2); f.mul64(); f.set(h);
      f.end();
    f.else_();
      f.i32c(8); f.get(k); f.sub(); f.i32c(3); f.shl(); f.extU64(); f.set(sh);
      f.get(h); f.get(v); f.i64x2Lane(0); f.i64c(-1n); f.get(sh); f.shrU64(); f.and64();
      f.xor64(); f.i64c(H_M2); f.mul64(); f.set(h);
    f.end();
  f.end();
}

function emitSimdEqGe16(f, p1, p2, len, eqA, eqB, eqEnd) {
  f.block(I32);
    f.get(p1); f.vld(); f.get(p2); f.vld(); f.vXor(); f.vAnyTrue();
    f.if_(); f.i32c(0); f.br(1); f.end();
    f.get(len); f.i32c(16); f.sub(); f.set(eqEnd);
    f.get(p1); f.get(eqEnd); f.add(); f.vld();
    f.get(p2); f.get(eqEnd); f.add(); f.vld();
    f.vXor(); f.vAnyTrue();
    f.if_(); f.i32c(0); f.br(1); f.end();
    f.get(len); f.i32c(32); f.gtU();
    f.if_();
      f.get(p1); f.i32c(16); f.add(); f.set(eqA);
      f.get(p2); f.i32c(16); f.add(); f.set(eqB);
      f.get(p1); f.get(eqEnd); f.add(); f.set(eqEnd);
      f.block();
      f.loop();
        f.get(eqA); f.i32c(64); f.add(); f.get(eqEnd); f.gtU(); f.brIf(1);
        f.get(eqA); f.vld(0); f.get(eqB); f.vld(0); f.vXor();
        f.get(eqA); f.vld(16); f.get(eqB); f.vld(16); f.vXor(); f.vOr();
        f.get(eqA); f.vld(32); f.get(eqB); f.vld(32); f.vXor(); f.vOr();
        f.get(eqA); f.vld(48); f.get(eqB); f.vld(48); f.vXor(); f.vOr();
        f.vAnyTrue();
        f.if_(); f.i32c(0); f.br(4); f.end();
        f.get(eqA); f.i32c(64); f.add(); f.set(eqA);
        f.get(eqB); f.i32c(64); f.add(); f.set(eqB);
        f.br(0);
      f.end();
      f.end();
      f.block();
      f.loop();
        f.get(eqA); f.get(eqEnd); f.geU(); f.brIf(1);
        f.get(eqA); f.vld(); f.get(eqB); f.vld(); f.vXor(); f.vAnyTrue();
        f.if_(); f.i32c(0); f.br(4); f.end();
        f.get(eqA); f.i32c(16); f.add(); f.set(eqA);
        f.get(eqB); f.i32c(16); f.add(); f.set(eqB);
        f.br(0);
      f.end();
      f.end();
    f.end();
    f.i32c(1);
  f.end();
}

function emitFastEqSpan(f, p1, p2, len, eqA, eqB, eqEnd) {
  f.block(I32);
    f.get(len); f.i32c(16); f.geU();
    f.if_(); emitSimdEqGe16(f, p1, p2, len, eqA, eqB, eqEnd); f.br(1); f.end();
    f.get(len); f.i32c(8); f.geU();
    f.if_();
      f.get(p1); f.ld64(); f.get(p2); f.ld64(); f.ne64();
      f.if_(); f.i32c(0); f.br(2); f.end();
      f.get(len); f.i32c(8); f.sub(); f.set(eqEnd);
      f.get(p1); f.get(eqEnd); f.add(); f.ld64();
      f.get(p2); f.get(eqEnd); f.add(); f.ld64(); f.ne64();
      f.if_(); f.i32c(0); f.br(2); f.end();
      f.i32c(1); f.br(1);
    f.end();
    f.get(len); f.i32c(4); f.geU();
    f.if_();
      f.get(p1); f.ld32(); f.get(p2); f.ld32(); f.ne();
      f.if_(); f.i32c(0); f.br(2); f.end();
      f.get(len); f.i32c(4); f.sub(); f.set(eqEnd);
      f.get(p1); f.get(eqEnd); f.add(); f.ld32();
      f.get(p2); f.get(eqEnd); f.add(); f.ld32(); f.ne();
      f.if_(); f.i32c(0); f.br(2); f.end();
      f.i32c(1); f.br(1);
    f.end();
    f.get(len); f.i32c(2); f.geU();
    f.if_();
      f.get(p1); f.ld16u(); f.get(p2); f.ld16u(); f.ne();
      f.if_(); f.i32c(0); f.br(2); f.end();
      f.get(len); f.i32c(3); f.eq();
      f.if_();
        f.get(p1); f.ld8u(2); f.get(p2); f.ld8u(2); f.ne();
        f.if_(); f.i32c(0); f.br(3); f.end();
      f.end();
      f.i32c(1); f.br(1);
    f.end();
    f.get(len);
    f.if_();
      f.get(p1); f.ld8u(); f.get(p2); f.ld8u(); f.ne();
      f.if_(); f.i32c(0); f.br(2); f.end();
    f.end();
    f.i32c(1);
  f.end();
}

export function buildWasmBytes() {
  const fns = [];

  // 0: setLayout
  {
    const f = new Fn(new Array(13).fill(I32), []);
    for (let i = 0; i < 13; i++) { f.get(i); f.gset(i); }
    fns.push(f);
  }

  // 1: eqSpan(p1, p2, len) -> i32
  {
    const f = new Fn([I32, I32, I32], [I32]);
    const eqA = f.loc(I32), eqB = f.loc(I32), eqEnd = f.loc(I32);
    emitFastEqSpan(f, 0, 1, 2, eqA, eqB, eqEnd);
    fns.push(f);
  }

  // 2: lookupOld(start, len, h32) -> i32
  {
    const f = new Fn([I32, I32, I32], [I32]);
    const start = 0, len = 1, h32 = 2;
    const mask = f.loc(I32), slot = f.loc(I32), addr = f.loc(I32), sv = f.loc(I32), tag = f.loc(I32);
    const id = f.loc(I32), repAddr = f.loc(I32), rStart = f.loc(I32);
    const htBase = f.loc(I32), oldOffBase = f.loc(I32), metaBase = f.loc(I32);
    f.gget(G_HT_MASK); f.set(mask);
    f.gget(G_WORK); f.set(htBase);
    f.gget(G_OLD_OFF); f.set(oldOffBase);
    f.gget(G_META); f.set(metaBase);
    f.get(h32); f.i32c(TAG_MASK); f.and(); f.set(tag);
    f.get(h32); f.get(mask); f.and(); f.set(slot);
    f.loop();
      f.get(htBase); f.get(slot); f.i32c(2); f.shl(); f.add(); f.tee(addr);
      f.ld32(); f.tee(sv);
      f.eqz();
      f.if_(); f.i32c(-1); f.ret(); f.end();
      f.get(sv); f.i32c(TAG_MASK); f.and(); f.get(tag); f.eq();
      f.if_();
        f.get(sv); f.i32c(ID_MASK); f.and(); f.i32c(1); f.sub(); f.set(id);
        f.get(oldOffBase); f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.ld32(4); f.i32c(2); f.shl(); f.add(); f.tee(repAddr);
        f.ld32(0); f.set(rStart);
        f.get(repAddr); f.ld32(4); f.get(rStart); f.sub(); f.get(len); f.eq();
        f.if_();
          f.get(start); f.get(rStart); f.get(len); f.call(FN_EQ_SPAN);
          f.if_(); f.get(id); f.ret(); f.end();
        f.end();
      f.end();
      f.get(slot); f.i32c(1); f.add(); f.get(mask); f.and(); f.set(slot);
      f.br(0);
    f.end();
    f.i32c(-1);
    fns.push(f);
  }

  // 3: scanOldJson(start, limit) -> oldCount
  // 1-instruction u16 (\n) & u32 (\r\n) dispatch + single shared inline linear-probing intern block + packed 8B meta[id]!
  {
    const f = new Fn([I32, I32], [I32]);
    const start = 0, limit = 1;
    const p = f.loc(I32), ls = f.loc(I32), cnt = f.loc(I32), cap = f.loc(I32);
    const m = f.loc(I32), k = f.loc(I32), pos = f.loc(I32), w16 = f.loc(I32);
    const le = f.loc(I32), h32 = f.loc(I32), id = f.loc(I32), kk = f.loc(I32);
    const offPtr = f.loc(I32), idsPtr = f.loc(I32), htBase = f.loc(I32), htMask = f.loc(I32);
    const metaBase = f.loc(I32), metaPtr = f.loc(I32), oldOffBase = f.loc(I32);
    const slot = f.loc(I32), slotAddr = f.loc(I32), sv = f.loc(I32), hTag = f.loc(I32);
    const numIds = f.loc(I32), maxLoad = f.loc(I32), llen = f.loc(I32), rStart = f.loc(I32), rAddr = f.loc(I32);
    const isBare = f.loc(I32), mAddr = f.loc(I32);
    const h = f.loc(I64), sh = f.loc(I64);
    const v = f.loc(V128), vBS = f.loc(V128), vQT = f.loc(V128);

    f.gget(G_WORK); f.set(htBase);
    f.gget(G_HT_MASK); f.set(htMask);
    f.get(htBase); f.i32c(0); f.get(htMask); f.i32c(1); f.add(); f.i32c(2); f.shl(); f.memset();
    f.get(htMask); f.i32c(3); f.mul(); f.i32c(2); f.shrU(); f.tee(maxLoad);
    f.i32c(0xffffe); f.gtU(); f.if_(); f.i32c(0xffffe); f.set(maxLoad); f.end();
    f.i32c(0); f.set(numIds);
    f.i32c(0); f.gset(G_NUM_IDS);
    f.i32c(0); f.gset(G_OLD_BARE);
    f.gget(G_CAP_LINES); f.set(cap);
    f.gget(G_OLD_OFF); f.tee(oldOffBase); f.set(offPtr);
    f.gget(G_OLD_IDS); f.set(idsPtr);
    f.gget(G_META); f.tee(metaBase); f.set(metaPtr);

    f.i32c(0x5c); f.i8x16Splat(); f.set(vBS);
    f.i32c(0x22); f.i8x16Splat(); f.set(vQT);
    f.get(start); f.tee(p); f.set(ls);
    f.i32c(0); f.set(cnt);
    f.i32c(0); f.set(isBare);
    f.i64c(H_SEED); f.set(h);

    f.block(); // break on string end
    f.loop();  // per-line loop
      f.block();
      f.loop();
        f.get(p); f.vld(); f.tee(v);
        f.get(vBS); f.i8x16Eq();
        f.get(v); f.get(vQT); f.i8x16Eq();
        f.vOr(); f.i8x16Bitmask(); f.tee(m);
        f.eqz();
        f.if_();
          f.get(h); f.get(v); f.i64x2Lane(0); f.xor64(); f.i64c(H_M1); f.mul64();
          f.get(v); f.i64x2Lane(1); f.xor64();
          f.set(h);
          f.get(p); f.i32c(16); f.add(); f.set(p);
          f.br(1);
        f.end();

        f.get(m); f.ctz(); f.set(k);
        f.get(p); f.get(k); f.add(); f.tee(pos);
        f.get(limit); f.geU();
        f.if_(); f.i32c(-1); f.ret(); f.end();

        emitRegHashTail(f, h, v, k, sh, kk);

        f.get(pos); f.ld16u(); f.tee(w16);
        f.i32c(0x6e5c); f.eq(); // \n
        f.if_();
          f.get(pos); f.i32c(2); f.add(); f.tee(le); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.br(2);
        f.end();

        f.get(pos); f.ld32(); f.i32c(0x6e5c725c); f.eq(); // \r\n
        f.if_();
          f.get(pos); f.i32c(4); f.add(); f.tee(le); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.get(h); f.i64c(0x725cn); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
          f.br(2);
        f.end();

        f.get(w16); f.i32c(0xff); f.and(); f.i32c(0x22); f.eq(); // '"'
        f.if_();
          f.get(pos); f.get(ls); f.gtU();
          f.if_();
            f.get(pos); f.set(le);
            f.get(h); f.i64c(H_BARE); f.xor64(); f.set(h);
            f.i32c(1); f.set(isBare);
            f.br(3);
          f.end();
          f.get(offPtr); f.get(pos); f.st32();
          f.get(numIds); f.gset(G_NUM_IDS);
          f.get(pos); f.gset(G_OLD_END);
          f.get(cnt); f.gset(G_OLD_CNT);
          f.br(4);
        f.end();

        f.get(w16); f.i32c(0x725c); f.eq(); // standalone \r
        f.if_();
          f.get(pos); f.i32c(2); f.add(); f.tee(p); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.get(h); f.i64c(0x725cn); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
          f.br(1);
        f.end();

        f.i32c(-1); f.ret();
      f.end();
      f.end();

      // Single shared inline intern for line [ls..le)!
      f.get(cnt); f.get(cap); f.geU();
      f.if_(); f.i32c(-2); f.ret(); f.end();
      f.get(le); f.get(ls); f.sub(); f.set(llen);
      f.get(h); f.get(llen); f.extU64(); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
      f.get(h); f.get(h); f.i64c(32n); f.shrU64(); f.xor64(); f.wrap(); f.set(h32);

      f.get(offPtr); f.get(ls); f.st32(0);
      f.get(h32); f.i32c(TAG_MASK); f.and(); f.set(hTag);
      f.get(h32); f.get(htMask); f.and(); f.set(slot);
      f.block();
      f.loop();
        f.get(htBase); f.get(slot); f.i32c(2); f.shl(); f.add(); f.tee(slotAddr);
        f.ld32(); f.tee(sv);
        f.eqz();
        f.if_();
          f.get(numIds); f.get(maxLoad); f.geU();
          f.if_(); f.i32c(-2); f.ret(); f.end();
          f.get(numIds); f.tee(id); f.i32c(1); f.add(); f.set(numIds);
          f.get(slotAddr); f.get(hTag); f.get(numIds); f.or(); f.st32();
          f.get(metaPtr); f.i32c(1); f.st32(0);
          f.get(metaPtr); f.get(cnt); f.st32(4);
          f.get(metaPtr); f.i32c(8); f.add(); f.set(metaPtr);
          f.br(2);
        f.end();
        f.get(sv); f.i32c(TAG_MASK); f.and(); f.get(hTag); f.eq();
        f.if_();
          f.get(sv); f.i32c(ID_MASK); f.and(); f.i32c(1); f.sub(); f.set(id);
          f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(mAddr);
          f.ld32(4); f.i32c(2); f.shl(); f.get(oldOffBase); f.add(); f.tee(rAddr);
          f.ld32(0); f.set(rStart);
          f.get(rAddr); f.ld32(4); f.get(rStart); f.sub(); f.get(llen); f.eq();
          f.if_();
            f.get(llen); f.i32c(8); f.leU();
            f.if_(I32);
              f.get(llen); f.i32c(2); f.eq();
              f.if_(I32); f.get(ls); f.ld16u(); f.get(rStart); f.ld16u(); f.eq();
              f.else_();
                f.get(llen); f.i32c(4); f.geU();
                f.if_(I32);
                  f.get(ls); f.ld32(); f.get(rStart); f.ld32(); f.eq();
                  f.get(ls); f.get(llen); f.add(); f.i32c(4); f.sub(); f.ld32();
                  f.get(rStart); f.get(llen); f.add(); f.i32c(4); f.sub(); f.ld32(); f.eq();
                  f.and();
                f.else_(); f.get(ls); f.get(rStart); f.get(llen); f.call(FN_EQ_SPAN); f.end();
              f.end();
            f.else_();
              f.get(llen); f.i32c(16); f.leU();
              f.if_(I32);
                f.get(ls); f.ld64(); f.get(rStart); f.ld64(); f.ne64(); f.eqz();
                f.get(ls); f.get(llen); f.add(); f.i32c(8); f.sub(); f.ld64();
                f.get(rStart); f.get(llen); f.add(); f.i32c(8); f.sub(); f.ld64(); f.ne64(); f.eqz();
                f.and();
              f.else_(); f.get(ls); f.get(rStart); f.get(llen); f.call(FN_EQ_SPAN); f.end();
            f.end();
            f.if_();
              f.get(mAddr); f.get(mAddr); f.ld32(0); f.i32c(1); f.add(); f.st32(0);
              f.br(4);
            f.end();
          f.end();
        f.end();
        f.get(slot); f.i32c(1); f.add(); f.get(htMask); f.and(); f.set(slot);
        f.br(0);
      f.end();
      f.end();

      f.get(idsPtr); f.get(id); f.st32();
      f.get(offPtr); f.i32c(4); f.add(); f.set(offPtr);
      f.get(idsPtr); f.i32c(4); f.add(); f.set(idsPtr);
      f.get(cnt); f.i32c(1); f.add(); f.set(cnt);

      f.get(isBare);
      f.if_();
        f.get(offPtr); f.get(le); f.st32(0);
        f.i32c(1); f.gset(G_OLD_BARE);
        f.get(numIds); f.gset(G_NUM_IDS);
        f.get(le); f.gset(G_OLD_END);
        f.get(cnt); f.gset(G_OLD_CNT);
        f.br(2);
      f.end();

      f.get(le); f.tee(p); f.set(ls);
      f.i64c(H_SEED); f.set(h);
      f.br(0);
    f.end();
    f.end();
    f.get(cnt);
    fns.push(f);
  }

  // 4: scanNewJson(start, limit) -> newCount
  // Block-32 & Block-8 with inline v128 copies (zero memory.copy!) + 1-inst u16/u32 escape dispatch + packed 8B meta[id]!
  {
    const f = new Fn([I32, I32], [I32]);
    const start = 0, limit = 1;
    const p = f.loc(I32), ls = f.loc(I32), cnt = f.loc(I32), cap = f.loc(I32);
    const curOld = f.loc(I32), safeOldLim = f.loc(I32), oStart = f.loc(I32), oLen = f.loc(I32);
    const id = f.loc(I32), m = f.loc(I32), k = f.loc(I32), pos = f.loc(I32);
    const w16 = f.loc(I32), le = f.loc(I32), h32 = f.loc(I32), kk = f.loc(I32), isBare = f.loc(I32);
    const oldOffBase = f.loc(I32), newOffBase = f.loc(I32), oldIdsBase = f.loc(I32), newIdsBase = f.loc(I32);
    const metaBase = f.loc(I32), oAddr = f.loc(I32);
    const eqA = f.loc(I32), eqB = f.loc(I32), eqEnd = f.loc(I32);
    const h = f.loc(I64), sh = f.loc(I64);
    const v = f.loc(V128), vBS = f.loc(V128), vQT = f.loc(V128), vDelta = f.loc(V128);

    f.i32c(0); f.gset(G_NEW_BARE);
    f.gget(G_CAP_LINES); f.set(cap);
    f.gget(G_OLD_CNT); f.gget(G_OLD_BARE); f.sub(); f.set(safeOldLim);
    f.gget(G_OLD_OFF); f.set(oldOffBase);
    f.gget(G_NEW_OFF); f.set(newOffBase);
    f.gget(G_OLD_IDS); f.set(oldIdsBase);
    f.gget(G_NEW_IDS); f.set(newIdsBase);
    f.gget(G_META); f.set(metaBase);

    f.i32c(0x5c); f.i8x16Splat(); f.set(vBS);
    f.i32c(0x22); f.i8x16Splat(); f.set(vQT);
    f.get(start); f.set(p);
    f.i32c(0); f.set(cnt);
    f.i32c(0); f.set(curOld);

    f.block();
    f.loop();
      f.get(p); f.get(limit); f.geU();
      f.if_(); f.i32c(-1); f.ret(); f.end();

      f.get(p); f.ld8u(); f.i32c(0x22); f.eq();
      f.if_();
        f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.get(p); f.st32();
        f.get(p); f.gset(G_NEW_END);
        f.get(cnt); f.gset(G_NEW_CNT);
        f.br(2);
      f.end();

      // Block-of-32 inline pure-SIMD128 lockstep (with 8x v128 copy instead of memory.copy!)
      f.get(curOld); f.i32c(32); f.add(); f.get(safeOldLim); f.leU();
      f.get(cnt); f.i32c(32); f.add(); f.get(cap); f.leU();
      f.and();
      f.if_();
        f.get(oldOffBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.tee(oAddr);
        f.ld32(0); f.set(oStart);
        f.get(oAddr); f.ld32(128); f.get(oStart); f.sub(); f.set(oLen);
        f.get(p); f.get(oLen); f.add(); f.get(limit); f.leU();
        f.if_();
          emitSimdEqGe16(f, p, oStart, oLen, eqA, eqB, eqEnd);
          f.if_();
            f.get(newIdsBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.set(eqA);
            f.get(oldIdsBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.set(eqB);
            for (let off = 0; off < 128; off += 16) {
              f.get(eqA); f.get(eqB); f.vld(off); f.vst(off);
            }
            f.get(p); f.get(oStart); f.sub(); f.i32x4Splat(); f.set(vDelta);
            f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.set(eqA);
            for (let off = 0; off < 128; off += 16) {
              f.get(eqA); f.get(oAddr); f.vld(off); f.get(vDelta); f.i32x4Add(); f.vst(off);
            }
            f.get(p); f.get(oLen); f.add(); f.set(p);
            f.get(cnt); f.i32c(32); f.add(); f.set(cnt);
            f.get(curOld); f.i32c(32); f.add(); f.set(curOld);
            f.br(3);
          f.end();
        f.end();
      f.end();

      // Block-of-8 inline pure-SIMD128 lockstep
      f.get(curOld); f.i32c(8); f.add(); f.get(safeOldLim); f.leU();
      f.get(cnt); f.i32c(8); f.add(); f.get(cap); f.leU();
      f.and();
      f.if_();
        f.get(oldOffBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.tee(oAddr);
        f.ld32(0); f.set(oStart);
        f.get(oAddr); f.ld32(32); f.get(oStart); f.sub(); f.set(oLen);
        f.get(p); f.get(oLen); f.add(); f.get(limit); f.leU();
        f.if_();
          emitSimdEqGe16(f, p, oStart, oLen, eqA, eqB, eqEnd);
          f.if_();
            f.get(newIdsBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.set(eqA);
            f.get(oldIdsBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.set(eqB);
            f.get(eqA); f.get(eqB); f.vld(0); f.vst(0);
            f.get(eqA); f.get(eqB); f.vld(16); f.vst(16);
            f.get(p); f.get(oStart); f.sub(); f.i32x4Splat(); f.set(vDelta);
            f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.set(eqA);
            f.get(eqA); f.get(oAddr); f.vld(0); f.get(vDelta); f.i32x4Add(); f.vst(0);
            f.get(eqA); f.get(oAddr); f.vld(16); f.get(vDelta); f.i32x4Add(); f.vst(16);
            f.get(p); f.get(oLen); f.add(); f.set(p);
            f.get(cnt); f.i32c(8); f.add(); f.set(cnt);
            f.get(curOld); f.i32c(8); f.add(); f.set(curOld);
            f.br(3);
          f.end();
        f.end();
      f.end();

      f.get(cnt); f.get(cap); f.geU();
      f.if_(); f.i32c(-2); f.ret(); f.end();

      // Single-line lockstep: curOld (inline) + curOld + 1 (call)
      f.get(curOld); f.get(safeOldLim); f.ltU();
      f.if_();
        f.get(oldOffBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.tee(oAddr);
        f.ld32(0); f.set(oStart);
        f.get(oAddr); f.ld32(4); f.get(oStart); f.sub(); f.set(oLen);
        f.get(p); f.get(oLen); f.add(); f.get(limit); f.leU();
        f.if_();
          emitFastEqSpan(f, p, oStart, oLen, eqA, eqB, eqEnd);
          f.if_();
            f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.get(p); f.st32();
            f.get(newIdsBase); f.get(cnt); f.i32c(2); f.shl(); f.add();
            f.get(oldIdsBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.ld32(); f.st32();
            f.get(p); f.get(oLen); f.add(); f.set(p);
            f.get(cnt); f.i32c(1); f.add(); f.set(cnt);
            f.get(curOld); f.i32c(1); f.add(); f.set(curOld);
            f.br(3);
          f.end();
        f.end();
        f.get(curOld); f.i32c(1); f.add(); f.get(safeOldLim); f.ltU();
        f.if_();
          f.get(oAddr); f.ld32(4); f.set(oStart);
          f.get(oAddr); f.ld32(8); f.get(oStart); f.sub(); f.set(oLen);
          f.get(p); f.get(oLen); f.add(); f.get(limit); f.leU();
          f.if_();
            f.get(p); f.get(oStart); f.get(oLen); f.call(FN_EQ_SPAN);
            f.if_();
              f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.get(p); f.st32();
              f.get(newIdsBase); f.get(cnt); f.i32c(2); f.shl(); f.add();
              f.get(oldIdsBase); f.get(curOld); f.i32c(2); f.shl(); f.add(); f.ld32(4); f.st32();
              f.get(p); f.get(oLen); f.add(); f.set(p);
              f.get(cnt); f.i32c(1); f.add(); f.set(cnt);
              f.get(curOld); f.i32c(2); f.add(); f.set(curOld);
              f.br(4);
            f.end();
          f.end();
        f.end();
      f.end();

      // Miss path: compact shared 1-line scan + lookupOld
      f.get(p); f.set(ls);
      f.i32c(0); f.set(isBare);
      f.i64c(H_SEED); f.set(h);
      f.block();
      f.loop();
        f.get(p); f.vld(); f.tee(v);
        f.get(vBS); f.i8x16Eq();
        f.get(v); f.get(vQT); f.i8x16Eq();
        f.vOr(); f.i8x16Bitmask(); f.tee(m);
        f.eqz();
        f.if_();
          f.get(h); f.get(v); f.i64x2Lane(0); f.xor64(); f.i64c(H_M1); f.mul64();
          f.get(v); f.i64x2Lane(1); f.xor64();
          f.set(h);
          f.get(p); f.i32c(16); f.add(); f.set(p);
          f.br(1);
        f.end();

        f.get(m); f.ctz(); f.set(k);
        f.get(p); f.get(k); f.add(); f.tee(pos);
        f.get(limit); f.geU();
        f.if_(); f.i32c(-1); f.ret(); f.end();
        emitRegHashTail(f, h, v, k, sh, kk);

        f.get(pos); f.ld16u(); f.tee(w16);
        f.i32c(0x6e5c); f.eq();
        f.if_();
          f.get(pos); f.i32c(2); f.add(); f.tee(le); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.br(2);
        f.end();
        f.get(pos); f.ld32(); f.i32c(0x6e5c725c); f.eq();
        f.if_();
          f.get(pos); f.i32c(4); f.add(); f.tee(le); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.get(h); f.i64c(0x725cn); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
          f.br(2);
        f.end();
        f.get(w16); f.i32c(0xff); f.and(); f.i32c(0x22); f.eq();
        f.if_();
          f.get(pos); f.set(le);
          f.get(h); f.i64c(H_BARE); f.xor64(); f.set(h);
          f.i32c(1); f.set(isBare);
          f.br(2);
        f.end();
        f.get(w16); f.i32c(0x725c); f.eq();
        f.if_();
          f.get(pos); f.i32c(2); f.add(); f.tee(p); f.get(limit); f.gtU();
          f.if_(); f.i32c(-1); f.ret(); f.end();
          f.get(h); f.i64c(0x725cn); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
          f.br(1);
        f.end();
        f.i32c(-1); f.ret();
      f.end();
      f.end();

      // Lookup in old's hash table
      f.get(h); f.get(le); f.get(ls); f.sub(); f.extU64(); f.xor64(); f.i64c(H_M1); f.mul64(); f.set(h);
      f.get(h); f.get(h); f.i64c(32n); f.shrU64(); f.xor64(); f.wrap(); f.set(h32);
      f.get(ls); f.get(le); f.get(ls); f.sub(); f.get(h32); f.call(FN_LOOKUP_OLD); f.set(id);
      f.get(newOffBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.tee(oAddr); f.get(ls); f.st32(0);
      f.get(newIdsBase); f.get(cnt); f.i32c(2); f.shl(); f.add(); f.get(id); f.st32();
      f.get(cnt); f.i32c(1); f.add(); f.set(cnt);
      f.get(isBare);
      f.if_();
        f.get(oAddr); f.get(le); f.st32(4);
        f.i32c(1); f.gset(G_NEW_BARE);
        f.get(le); f.gset(G_NEW_END);
        f.get(cnt); f.gset(G_NEW_CNT);
        f.br(2);
      f.end();
      f.get(id); f.i32c(0); f.geS();
      f.if_();
        f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(oAddr);
        f.ld32(0); f.i32c(1); f.eq();
        f.if_(); f.get(oAddr); f.ld32(4); f.i32c(1); f.add(); f.set(curOld);
        f.else_(); f.get(curOld); f.i32c(1); f.add(); f.set(curOld); f.end();
      f.else_(); f.get(curOld); f.i32c(1); f.add(); f.set(curOld); f.end();
      f.get(le); f.set(p);
      f.br(0);
    f.end();
    f.end();
    f.get(cnt);
    fns.push(f);
  }

  // 5: pushRun(kind, count)
  {
    const f = new Fn([I32, I32], []);
    const kind = 0, count = 1;
    const nc = f.loc(I32), ptr = f.loc(I32), o = f.loc(I32), p = f.loc(I32);
    f.get(count); f.eqz(); f.if_(); f.ret(); f.end();
    f.get(kind); f.eqz();
    f.if_();
      f.gget(G_CUR_O); f.get(count); f.add(); f.gset(G_CUR_O);
      f.gget(G_CUR_P); f.get(count); f.add(); f.gset(G_CUR_P);
      f.ret();
    f.end();
    f.gget(G_CUR_O); f.set(o);
    f.gget(G_CUR_P); f.set(p);
    f.gget(G_NUM_CHG); f.tee(nc);
    f.if_();
      f.gget(G_CHANGES); f.get(nc); f.i32c(1); f.sub(); f.i32c(4); f.shl(); f.add(); f.tee(ptr);
      f.ld32(0); f.get(ptr); f.ld32(8); f.add(); f.get(o); f.eq();
      f.get(ptr); f.ld32(4); f.get(ptr); f.ld32(12); f.add(); f.get(p); f.eq();
      f.and();
      f.if_();
        f.get(kind); f.i32c(1); f.eq();
        f.if_();
          f.get(ptr); f.get(ptr); f.ld32(8); f.get(count); f.add(); f.st32(8);
          f.get(o); f.get(count); f.add(); f.gset(G_CUR_O);
          f.gget(G_TOT_DEL); f.get(count); f.add(); f.gset(G_TOT_DEL);
        f.else_();
          f.get(ptr); f.get(ptr); f.ld32(12); f.get(count); f.add(); f.st32(12);
          f.get(p); f.get(count); f.add(); f.gset(G_CUR_P);
          f.gget(G_TOT_INS); f.get(count); f.add(); f.gset(G_TOT_INS);
        f.end();
        f.ret();
      f.end();
    f.end();
    f.gget(G_CHANGES); f.get(nc); f.i32c(4); f.shl(); f.add(); f.set(ptr);
    f.get(ptr); f.get(o); f.st32(0);
    f.get(ptr); f.get(p); f.st32(4);
    f.get(kind); f.i32c(1); f.eq();
    f.if_();
      f.get(ptr); f.get(count); f.st32(8);
      f.get(ptr); f.i32c(0); f.st32(12);
      f.get(o); f.get(count); f.add(); f.gset(G_CUR_O);
      f.gget(G_TOT_DEL); f.get(count); f.add(); f.gset(G_TOT_DEL);
    f.else_();
      f.get(ptr); f.i32c(0); f.st32(8);
      f.get(ptr); f.get(count); f.st32(12);
      f.get(p); f.get(count); f.add(); f.gset(G_CUR_P);
      f.gget(G_TOT_INS); f.get(count); f.add(); f.gset(G_TOT_INS);
    f.end();
    f.get(nc); f.i32c(1); f.add(); f.gset(G_NUM_CHG);
    fns.push(f);
  }

  // 6: wuSegment(a0, a1, b0, b1)
  {
    const f = new Fn([I32, I32, I32, I32], []);
    const a0 = 0, a1 = 1, b0 = 2, b1 = 3;
    const pref = f.loc(I32), N = f.loc(I32), M = f.loc(I32), delta = f.loc(I32);
    const baseA = f.loc(I32), baseB = f.loc(I32), absDelta = f.loc(I32);
    const fpBase = f.loc(I32), traceBase = f.loc(I32), revBase = f.loc(I32);
    const p = f.loc(I32), k = f.loc(I32), kLo = f.loc(I32), kHi = f.loc(I32), kOff = f.loc(I32);
    const prevDel = f.loc(I32), prevIns = f.loc(I32), byDel = f.loc(I32), byIns = f.loc(I32);
    const x = f.loc(I32), y = f.loc(I32), pFinal = f.loc(I32);
    const aa = f.loc(I32), bb = f.loc(I32), revLen = f.loc(I32), need = f.loc(I32), curBytes = f.loc(I32);
    const aPtr = f.loc(I32), bPtr = f.loc(I32), snake = f.loc(I32), pp = f.loc(I32);

    f.i32c(0); f.set(pref);
    f.gget(G_OLD_IDS); f.get(a0); f.i32c(2); f.shl(); f.add(); f.set(aPtr);
    f.gget(G_NEW_IDS); f.get(b0); f.i32c(2); f.shl(); f.add(); f.set(bPtr);
    f.get(a1); f.get(a0); f.sub(); f.set(N);
    f.get(b1); f.get(b0); f.sub(); f.set(M);
    f.block();
    f.loop();
      f.get(pref); f.get(N); f.geS(); f.brIf(1);
      f.get(pref); f.get(M); f.geS(); f.brIf(1);
      f.get(aPtr); f.get(pref); f.i32c(2); f.shl(); f.add(); f.ld32();
      f.get(bPtr); f.get(pref); f.i32c(2); f.shl(); f.add(); f.ld32();
      f.ne(); f.brIf(1);
      f.get(pref); f.i32c(1); f.add(); f.set(pref);
      f.br(0);
    f.end();
    f.end();

    f.get(pref);
    f.if_();
      f.gget(G_CUR_O); f.get(pref); f.add(); f.gset(G_CUR_O);
      f.gget(G_CUR_P); f.get(pref); f.add(); f.gset(G_CUR_P);
      f.get(N); f.get(pref); f.sub(); f.set(N);
      f.get(M); f.get(pref); f.sub(); f.set(M);
      f.get(aPtr); f.get(pref); f.i32c(2); f.shl(); f.add(); f.set(aPtr);
      f.get(bPtr); f.get(pref); f.i32c(2); f.shl(); f.add(); f.set(bPtr);
    f.end();

    f.get(N); f.eqz();
    f.if_(); f.get(M); f.if_(); f.i32c(2); f.get(M); f.call(FN_PUSH_RUN); f.end(); f.ret(); f.end();
    f.get(M); f.eqz();
    f.if_(); f.i32c(1); f.get(N); f.call(FN_PUSH_RUN); f.ret(); f.end();
    f.get(N); f.i32c(1); f.eq(); f.get(M); f.i32c(1); f.eq(); f.and();
    f.if_(); f.i32c(1); f.i32c(1); f.call(FN_PUSH_RUN); f.i32c(2); f.i32c(1); f.call(FN_PUSH_RUN); f.ret(); f.end();

    f.get(N); f.get(M); f.sub(); f.tee(delta);
    f.i32c(0); f.gtS();
    f.if_(); f.get(delta); f.set(baseA); f.i32c(0); f.set(baseB);
    f.else_(); f.i32c(0); f.set(baseA); f.i32c(0); f.get(delta); f.sub(); f.set(baseB); f.end();
    f.get(baseA); f.get(baseB); f.add(); f.set(absDelta);

    f.gget(G_FP); f.get(M); f.i32c(2); f.add(); f.i32c(2); f.shl(); f.add(); f.set(fpBase);
    f.gget(G_TRACE); f.set(traceBase);
    f.gget(G_REV); f.set(revBase);

    const ensureTrace = (pExpr) => {
      pExpr(); f.i32c(1); f.add(); f.tee(need);
      f.get(absDelta); f.get(need); f.add(); f.mul(); f.i32c(2); f.shl();
      f.get(traceBase); f.add(); f.set(need);
      f.memSize(); f.i32c(16); f.shl(); f.set(curBytes);
      f.get(need); f.get(curBytes); f.gtU();
      f.if_();
        f.get(need); f.get(curBytes); f.sub(); f.i32c(65535); f.add(); f.i32c(16); f.shrU();
        f.memGrow(); f.drop();
      f.end();
    };
    const emitSnake = (kVar) => {
      f.get(x); f.get(kVar); f.sub(); f.set(y);
      f.block();
      f.loop();
        f.get(x); f.get(N); f.geS(); f.brIf(1);
        f.get(y); f.get(M); f.geS(); f.brIf(1);
        f.get(aPtr); f.get(x); f.i32c(2); f.shl(); f.add(); f.ld32();
        f.get(bPtr); f.get(y); f.i32c(2); f.shl(); f.add(); f.ld32();
        f.ne(); f.brIf(1);
        f.get(x); f.i32c(1); f.add(); f.set(x);
        f.get(y); f.i32c(1); f.add(); f.set(y);
        f.br(0);
      f.end();
      f.end();
    };
    const fpAddr = (emitK) => { f.get(fpBase); emitK(); f.i32c(2); f.shl(); f.add(); };
    const trAddr = (emitIdx) => { f.get(traceBase); emitIdx(); f.i32c(2); f.shl(); f.add(); };

    ensureTrace(() => f.i32c(0));
    f.get(fpBase); f.i32c(0); f.st32();
    trAddr(() => f.get(baseB)); f.i32c(0); f.st32();

    f.get(delta); f.i32c(0); f.gtS();
    f.if_();
      f.i32c(1); f.set(k);
      f.loop();
        fpAddr(() => { f.get(k); f.i32c(1); f.sub(); }); f.ld32(); f.set(prevDel);
        f.i32c(-1); f.set(x);
        f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and();
        f.if_(); f.get(prevDel); f.i32c(1); f.add(); f.set(x); emitSnake(k); f.end();
        fpAddr(() => f.get(k)); f.get(x); f.st32();
        trAddr(() => { f.get(baseB); f.get(k); f.add(); }); f.get(x); f.st32();
        f.get(k); f.i32c(1); f.add(); f.tee(k); f.get(delta); f.leS(); f.brIf(0);
      f.end();
    f.else_();
      f.get(delta); f.i32c(0); f.ltS();
      f.if_();
        f.i32c(-1); f.set(k);
        f.loop();
          fpAddr(() => { f.get(k); f.i32c(1); f.add(); }); f.ld32(); f.set(prevIns);
          f.i32c(-1); f.set(x);
          f.get(prevIns); f.i32c(0); f.geS();
          f.get(prevIns); f.get(k); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and();
          f.if_(); f.get(prevIns); f.set(x); emitSnake(k); f.end();
          fpAddr(() => f.get(k)); f.get(x); f.st32();
          trAddr(() => { f.get(baseB); f.get(k); f.add(); }); f.get(x); f.st32();
          f.get(k); f.i32c(1); f.sub(); f.tee(k); f.get(delta); f.geS(); f.brIf(0);
        f.end();
      f.end();
    f.end();

    f.i32c(0); f.set(pFinal);
    fpAddr(() => f.get(delta)); f.ld32(); f.get(N); f.ltS();
    f.if_();
      f.i32c(1); f.set(p);
      f.block();
      f.loop();
        ensureTrace(() => f.get(p));
        f.get(p); f.get(absDelta); f.get(p); f.add(); f.mul(); f.get(baseB); f.add(); f.get(p); f.add(); f.set(kOff);
        f.get(baseA); f.get(p); f.add(); f.set(kHi);
        f.i32c(0); f.get(baseB); f.get(p); f.add(); f.sub(); f.set(kLo);

        fpAddr(() => { f.get(kHi); f.i32c(1); f.sub(); }); f.ld32(); f.set(prevDel);
        f.i32c(-1); f.set(x);
        f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and();
        f.if_(); f.get(prevDel); f.i32c(1); f.add(); f.set(x); emitSnake(kHi); f.end();
        fpAddr(() => f.get(kHi)); f.get(x); f.st32();
        trAddr(() => { f.get(kOff); f.get(kHi); f.add(); }); f.get(x); f.st32();

        f.get(kHi); f.i32c(1); f.sub(); f.set(k);
        f.block();
        f.loop();
          f.get(k); f.get(delta); f.leS(); f.brIf(1);
          fpAddr(() => { f.get(k); f.i32c(1); f.sub(); }); f.ld32(); f.set(prevDel);
          fpAddr(() => { f.get(k); f.i32c(1); f.add(); }); f.ld32(); f.set(prevIns);
          f.get(prevDel); f.i32c(1); f.add(); f.i32c(-1);
          f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and(); f.sel(); f.set(byDel);
          f.get(prevIns); f.i32c(-1);
          f.get(prevIns); f.i32c(0); f.geS(); f.get(prevIns); f.get(k); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and(); f.sel(); f.set(byIns);
          f.get(byDel); f.get(byIns); f.get(byDel); f.get(byIns); f.geS(); f.sel(); f.tee(x);
          f.i32c(0); f.geS(); f.if_(); emitSnake(k); f.end();
          fpAddr(() => f.get(k)); f.get(x); f.st32();
          trAddr(() => { f.get(kOff); f.get(k); f.add(); }); f.get(x); f.st32();
          f.get(k); f.i32c(1); f.sub(); f.set(k);
          f.br(0);
        f.end();
        f.end();

        fpAddr(() => { f.get(kLo); f.i32c(1); f.add(); }); f.ld32(); f.set(prevIns);
        f.i32c(-1); f.set(x);
        f.get(prevIns); f.i32c(0); f.geS(); f.get(prevIns); f.get(kLo); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and();
        f.if_(); f.get(prevIns); f.set(x); emitSnake(kLo); f.end();
        fpAddr(() => f.get(kLo)); f.get(x); f.st32();
        trAddr(() => { f.get(kOff); f.get(kLo); f.add(); }); f.get(x); f.st32();

        f.get(kLo); f.i32c(1); f.add(); f.set(k);
        f.block();
        f.loop();
          f.get(k); f.get(delta); f.geS(); f.brIf(1);
          fpAddr(() => { f.get(k); f.i32c(1); f.sub(); }); f.ld32(); f.set(prevDel);
          fpAddr(() => { f.get(k); f.i32c(1); f.add(); }); f.ld32(); f.set(prevIns);
          f.get(prevDel); f.i32c(1); f.add(); f.i32c(-1);
          f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and(); f.sel(); f.set(byDel);
          f.get(prevIns); f.i32c(-1);
          f.get(prevIns); f.i32c(0); f.geS(); f.get(prevIns); f.get(k); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and(); f.sel(); f.set(byIns);
          f.get(byDel); f.get(byIns); f.get(byDel); f.get(byIns); f.geS(); f.sel(); f.tee(x);
          f.i32c(0); f.geS(); f.if_(); emitSnake(k); f.end();
          fpAddr(() => f.get(k)); f.get(x); f.st32();
          trAddr(() => { f.get(kOff); f.get(k); f.add(); }); f.get(x); f.st32();
          f.get(k); f.i32c(1); f.add(); f.set(k);
          f.br(0);
        f.end();
        f.end();

        fpAddr(() => { f.get(delta); f.i32c(1); f.sub(); }); f.ld32(); f.set(prevDel);
        fpAddr(() => { f.get(delta); f.i32c(1); f.add(); }); f.ld32(); f.set(prevIns);
        f.get(prevDel); f.i32c(1); f.add(); f.i32c(-1);
        f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and(); f.sel(); f.set(byDel);
        f.get(prevIns); f.i32c(-1);
        f.get(prevIns); f.i32c(0); f.geS(); f.get(prevIns); f.get(delta); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and(); f.sel(); f.set(byIns);
        f.get(byDel); f.get(byIns); f.get(byDel); f.get(byIns); f.geS(); f.sel(); f.tee(x);
        f.i32c(0); f.geS(); f.if_(); emitSnake(delta); f.end();
        fpAddr(() => f.get(delta)); f.get(x); f.st32();
        trAddr(() => { f.get(kOff); f.get(delta); f.add(); }); f.get(x); f.st32();
        f.get(x); f.get(N); f.eq();
        f.if_(); f.get(p); f.set(pFinal); f.br(2); f.end();
        f.get(p); f.i32c(1); f.add(); f.set(p);
        f.br(0);
      f.end();
      f.end();
    f.end();

    f.get(baseA); f.get(pFinal); f.add(); f.set(aa);
    f.get(baseB); f.get(pFinal); f.add(); f.set(bb);
    f.get(N); f.set(x);
    f.i32c(0); f.set(revLen);

    const loadTrace = (emitA, emitB) => {
      emitA(); f.get(baseA); f.sub(); f.set(kLo);
      emitB(); f.get(baseB); f.sub(); f.set(kHi);
      f.get(kLo); f.get(kHi); f.get(kLo); f.get(kHi); f.gtS(); f.sel(); f.set(pp);
      f.get(pp); f.i32c(0); f.get(pp); f.i32c(0); f.gtS(); f.sel(); f.set(pp);
      trAddr(() => {
        f.get(pp); f.get(absDelta); f.get(pp); f.add(); f.mul();
        emitA(); emitB(); f.sub(); f.add(); f.get(baseB); f.add(); f.get(pp); f.add();
      });
      f.ld32();
    };

    f.block();
    f.loop();
      f.get(aa); f.get(bb); f.or(); f.eqz(); f.brIf(1);
      f.get(aa); f.get(bb); f.sub(); f.set(k);
      f.get(aa);
      f.if_(I32); loadTrace(() => { f.get(aa); f.i32c(1); f.sub(); }, () => f.get(bb));
      f.else_(); f.i32c(-1); f.end();
      f.set(prevDel);
      f.get(bb);
      f.if_(I32); loadTrace(() => f.get(aa), () => { f.get(bb); f.i32c(1); f.sub(); });
      f.else_(); f.i32c(-1); f.end();
      f.set(prevIns);

      f.get(prevDel); f.i32c(1); f.add(); f.i32c(-1);
      f.get(prevDel); f.i32c(0); f.geS(); f.get(prevDel); f.get(N); f.ltS(); f.and(); f.sel(); f.set(byDel);
      f.get(prevIns); f.i32c(-1);
      f.get(prevIns); f.i32c(0); f.geS(); f.get(prevIns); f.get(k); f.sub(); f.i32c(1); f.sub(); f.get(M); f.ltS(); f.and(); f.sel(); f.set(byIns);

      f.get(byDel); f.get(byIns); f.geS();
      f.if_();
        f.get(x); f.get(byDel); f.sub(); f.tee(snake);
        f.if_();
          f.get(revBase); f.get(revLen); f.i32c(2); f.shl(); f.add(); f.tee(kOff); f.i32c(0); f.st32(0);
          f.get(kOff); f.get(snake); f.st32(4);
          f.get(revLen); f.i32c(2); f.add(); f.set(revLen);
        f.end();
        f.get(revBase); f.get(revLen); f.i32c(2); f.shl(); f.add(); f.tee(kOff); f.i32c(1); f.st32(0);
        f.get(kOff); f.i32c(1); f.st32(4);
        f.get(revLen); f.i32c(2); f.add(); f.set(revLen);
        f.get(prevDel); f.set(x);
        f.get(aa); f.i32c(1); f.sub(); f.set(aa);
      f.else_();
        f.get(x); f.get(byIns); f.sub(); f.tee(snake);
        f.if_();
          f.get(revBase); f.get(revLen); f.i32c(2); f.shl(); f.add(); f.tee(kOff); f.i32c(0); f.st32(0);
          f.get(kOff); f.get(snake); f.st32(4);
          f.get(revLen); f.i32c(2); f.add(); f.set(revLen);
        f.end();
        f.get(revBase); f.get(revLen); f.i32c(2); f.shl(); f.add(); f.tee(kOff); f.i32c(2); f.st32(0);
        f.get(kOff); f.i32c(1); f.st32(4);
        f.get(revLen); f.i32c(2); f.add(); f.set(revLen);
        f.get(prevIns); f.set(x);
        f.get(bb); f.i32c(1); f.sub(); f.set(bb);
      f.end();
      f.br(0);
    f.end();
    f.end();

    f.block();
    f.loop();
      f.get(revLen); f.eqz(); f.brIf(1);
      f.get(revLen); f.i32c(2); f.sub(); f.set(revLen);
      f.get(revBase); f.get(revLen); f.i32c(2); f.shl(); f.add(); f.tee(kOff);
      f.ld32(0); f.get(kOff); f.ld32(4); f.call(FN_PUSH_RUN);
      f.br(0);
    f.end();
    f.end();
    fns.push(f);
  }

  // 7: diffCore(n, m, numIds) -> numChanges
  {
    const f = new Fn([I32, I32, I32], [I32]);
    const n = 0, m = 1, numIds = 2;
    const pref = f.loc(I32), suf = f.loc(I32), nn = f.loc(I32), mm = f.loc(I32);
    const oldIdsBase = f.loc(I32), newIdsBase = f.loc(I32), metaBase = f.loc(I32);
    const aMid = f.loc(I32), bMid = f.loc(I32), pa = f.loc(I32), pb = f.loc(I32), aCur = f.loc(I32);
    const i = f.loc(I32), j = f.loc(I32), id = f.loc(I32), ptr = f.loc(I32), bi = f.loc(I32);
    const arr4 = f.loc(I32), bitVal = f.loc(I32), bitIdx = f.loc(I32);
    const snakes = f.loc(I32), sPrev = f.loc(I32), blocks = f.loc(I32), sBefore = f.loc(I32), sufMax = f.loc(I32);
    const numSnk = f.loc(I32), numBlk = f.loc(I32), d = f.loc(I32), uCnt = f.loc(I32), lastU = f.loc(I32), dLim = f.loc(I32);
    const bestW = f.loc(I32), bestPrev = f.loc(I32), globBestW = f.loc(I32), globBestIdx = f.loc(I32), maxJ = f.loc(I32);
    const idx = f.loc(I32), w = f.loc(I32), cur = f.loc(I32), px = f.loc(I32), py = f.loc(I32), nx = f.loc(I32), ny = f.loc(I32);
    const gx0 = f.loc(I32), gy0 = f.loc(I32), gx1 = f.loc(I32), gy1 = f.loc(I32);
    const mn = f.loc(I32), bx = f.loc(I32), by = f.loc(I32), bl = f.loc(I32), bu = f.loc(I32);
    const sB = f.loc(I32), mNext = f.loc(I32), tFirst = f.loc(I32), tLast = f.loc(I32);
    const curX = f.loc(I32), curY = f.loc(I32), k = f.loc(I32), curS = f.loc(I32), curMn = f.loc(I32);

    f.gget(G_OLD_IDS); f.set(oldIdsBase);
    f.gget(G_NEW_IDS); f.set(newIdsBase);
    f.gget(G_META); f.set(metaBase);

    f.i32c(0); f.gset(G_NUM_CHG);
    f.i32c(0); f.gset(G_CUR_O);
    f.i32c(0); f.gset(G_CUR_P);
    f.i32c(0); f.gset(G_TOT_DEL);
    f.i32c(0); f.gset(G_TOT_INS);

    const ldBase = (base, lIdx) => { f.get(base); f.get(lIdx); f.i32c(2); f.shl(); f.add(); f.ld32(); };
    const stBase = (base, lIdx, emitV) => { f.get(base); f.get(lIdx); f.i32c(2); f.shl(); f.add(); emitV(); f.st32(); };

    f.i32c(0); f.set(pref);
    f.block();
    f.loop();
      f.get(pref); f.get(n); f.geS(); f.brIf(1);
      f.get(pref); f.get(m); f.geS(); f.brIf(1);
      ldBase(oldIdsBase, pref); ldBase(newIdsBase, pref); f.ne(); f.brIf(1);
      f.get(pref); f.i32c(1); f.add(); f.set(pref);
      f.br(0);
    f.end();
    f.end();

    f.i32c(0); f.set(suf);
    f.block();
    f.loop();
      f.get(pref); f.get(suf); f.add(); f.get(n); f.geS(); f.brIf(1);
      f.get(pref); f.get(suf); f.add(); f.get(m); f.geS(); f.brIf(1);
      f.get(oldIdsBase); f.get(n); f.i32c(1); f.sub(); f.get(suf); f.sub(); f.i32c(2); f.shl(); f.add(); f.ld32();
      f.get(newIdsBase); f.get(m); f.i32c(1); f.sub(); f.get(suf); f.sub(); f.i32c(2); f.shl(); f.add(); f.ld32();
      f.ne(); f.brIf(1);
      f.get(suf); f.i32c(1); f.add(); f.set(suf);
      f.br(0);
    f.end();
    f.end();

    f.get(pref); f.gset(G_CUR_O);
    f.get(pref); f.gset(G_CUR_P);

    f.get(n); f.get(pref); f.sub(); f.get(suf); f.sub(); f.set(nn);
    f.get(m); f.get(pref); f.sub(); f.get(suf); f.sub(); f.set(mm);

    f.get(nn); f.eqz(); f.get(mm); f.eqz(); f.and();
    f.if_(); f.i32c(0); f.ret(); f.end();

    f.get(nn); f.eqz();
    f.if_();
      f.i32c(2); f.get(mm); f.call(FN_PUSH_RUN);
      f.gget(G_CUR_O); f.get(suf); f.add(); f.gset(G_CUR_O);
      f.gget(G_CUR_P); f.get(suf); f.add(); f.gset(G_CUR_P);
      f.gget(G_NUM_CHG); f.ret();
    f.end();
    f.get(mm); f.eqz();
    f.if_();
      f.i32c(1); f.get(nn); f.call(FN_PUSH_RUN);
      f.gget(G_CUR_O); f.get(suf); f.add(); f.gset(G_CUR_O);
      f.gget(G_CUR_P); f.get(suf); f.add(); f.gset(G_CUR_P);
      f.gget(G_NUM_CHG); f.ret();
    f.end();

    f.i32c(0); f.set(i);
    f.block();
    f.loop();
      f.get(i); f.get(pref); f.geS(); f.brIf(1);
      ldBase(oldIdsBase, i); f.set(id);
      f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(ptr);
      f.get(ptr); f.ld32(0); f.i32c(1); f.sub(); f.st32(0);
      f.get(i); f.i32c(1); f.add(); f.set(i);
      f.br(0);
    f.end();
    f.end();
    f.get(n); f.get(suf); f.sub(); f.set(i);
    f.block();
    f.loop();
      f.get(i); f.get(n); f.geS(); f.brIf(1);
      ldBase(oldIdsBase, i); f.set(id);
      f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(ptr);
      f.get(ptr); f.ld32(0); f.i32c(1); f.sub(); f.st32(0);
      f.get(i); f.i32c(1); f.add(); f.set(i);
      f.br(0);
    f.end();
    f.end();

    // Clear bInfo slot (offset 4 of each 8-byte meta[id])
    f.get(numIds);
    f.if_();
      f.get(metaBase); f.set(ptr);
      f.get(metaBase); f.get(numIds); f.i32c(3); f.shl(); f.add(); f.set(k);
      f.loop();
        f.get(ptr); f.i32c(0); f.st32(4);
        f.get(ptr); f.i32c(8); f.add(); f.tee(ptr);
        f.get(k); f.ltU(); f.brIf(0);
      f.end();
    f.end();

    f.get(oldIdsBase); f.get(pref); f.i32c(2); f.shl(); f.add(); f.set(aMid);
    f.get(newIdsBase); f.get(pref); f.i32c(2); f.shl(); f.add(); f.set(bMid);

    f.i32c(0); f.set(j);
    f.get(bMid); f.set(ptr);
    f.block();
    f.loop();
      f.get(j); f.get(mm); f.geS(); f.brIf(1);
      f.get(ptr); f.ld32(); f.tee(id);
      f.i32c(0); f.geS();
      f.if_();
        f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(k);
        f.get(j); f.i32c(1); f.add(); f.i32c(-1); f.get(k); f.ld32(4); f.eqz(); f.sel();
        f.st32(4);
      f.end();
      f.get(ptr); f.i32c(4); f.add(); f.set(ptr);
      f.get(j); f.i32c(1); f.add(); f.set(j);
      f.br(0);
    f.end();
    f.end();

    f.gget(G_CAP_LINES); f.i32c(4); f.add(); f.i32c(2); f.shl(); f.set(arr4);
    f.gget(G_WORK); f.set(bitVal);
    f.get(bitVal); f.get(arr4); f.add(); f.set(bitIdx);
    f.get(bitIdx); f.get(arr4); f.add(); f.set(snakes);
    f.get(snakes); f.get(arr4); f.i32c(2); f.shl(); f.add(); f.set(sPrev);
    f.get(sPrev); f.get(arr4); f.add(); f.set(blocks);

    f.get(bitVal); f.i32c(0); f.get(mm); f.i32c(1); f.add(); f.i32c(2); f.shl(); f.memset();

    // Pointer-stepped snake collection + Fenwick LIS (single-cache-line meta[id] lookup!)
    f.i32c(0); f.set(numSnk);
    f.i32c(0); f.set(globBestW);
    f.i32c(-1); f.set(globBestIdx);
    f.i32c(-1); f.set(maxJ);
    f.i32c(0); f.set(i);
    f.get(aMid); f.set(aCur);
    f.block();
    f.loop();
      f.get(i); f.get(nn); f.geS(); f.brIf(1);
      f.get(aCur); f.ld32(); f.set(id);
      f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(ptr);
      f.ld32(0); f.i32c(1); f.eq();
      f.if_();
        f.get(ptr); f.ld32(4); f.tee(bi); f.i32c(0); f.gtS();
        f.if_();
          f.get(bi); f.i32c(1); f.sub(); f.set(j);
          f.get(nn); f.get(i); f.sub(); f.set(gx0);
          f.get(mm); f.get(j); f.sub(); f.set(gy0);
          f.get(gx0); f.get(gy0); f.get(gx0); f.get(gy0); f.ltS(); f.sel(); f.set(dLim);

          f.i32c(1); f.set(d);
          f.i32c(1); f.set(uCnt);
          f.i32c(1); f.set(lastU);
          f.get(aCur); f.i32c(4); f.add(); f.set(pa);
          f.get(bMid); f.get(j); f.i32c(1); f.add(); f.i32c(2); f.shl(); f.add(); f.set(pb);
          f.block();
          f.loop();
            f.get(d); f.get(dLim); f.geS(); f.brIf(1);
            f.get(pa); f.ld32(); f.tee(id);
            f.get(pb); f.ld32();
            f.ne(); f.brIf(1);
            f.get(d); f.i32c(1); f.add(); f.set(d);
            f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(ptr);
            f.ld32(0); f.i32c(1); f.eq();
            f.if_();
              f.get(ptr); f.ld32(4); f.i32c(0); f.gtS();
              f.if_();
                f.get(uCnt); f.i32c(1); f.add(); f.set(uCnt);
                f.get(d); f.set(lastU);
              f.end();
            f.end();
            f.get(pa); f.i32c(4); f.add(); f.set(pa);
            f.get(pb); f.i32c(4); f.add(); f.set(pb);
            f.br(0);
          f.end();
          f.end();

          f.get(snakes); f.get(numSnk); f.i32c(4); f.shl(); f.add(); f.tee(ptr);
          f.get(i); f.st32(0);
          f.get(ptr); f.get(j); f.st32(4);
          f.get(ptr); f.get(lastU); f.st32(8);
          f.get(ptr); f.get(uCnt); f.st32(12);

          f.get(j); f.get(maxJ); f.gtS();
          f.if_();
            f.get(globBestW); f.set(bestW);
            f.get(globBestIdx); f.set(bestPrev);
          f.else_();
            f.i32c(0); f.set(bestW);
            f.i32c(-1); f.set(bestPrev);
            f.get(j); f.set(idx);
            f.block();
            f.loop();
              f.get(idx); f.i32c(0); f.leS(); f.brIf(1);
              ldBase(bitVal, idx); f.tee(w); f.get(bestW); f.gtS();
              f.if_(); f.get(w); f.set(bestW); ldBase(bitIdx, idx); f.set(bestPrev); f.end();
              f.get(idx); f.get(idx); f.i32c(0); f.get(idx); f.sub(); f.and(); f.sub(); f.set(idx);
              f.br(0);
            f.end();
            f.end();
          f.end();

          stBase(sPrev, numSnk, () => f.get(bestPrev));
          f.get(bestW); f.get(uCnt); f.add(); f.set(w);
          f.get(w); f.get(globBestW); f.gtS();
          f.if_(); f.get(w); f.set(globBestW); f.get(numSnk); f.set(globBestIdx); f.end();
          f.get(j); f.get(maxJ); f.gtS();
          f.if_(); f.get(j); f.set(maxJ); f.end();

          f.get(j); f.i32c(1); f.add(); f.set(idx);
          f.block();
          f.loop();
            f.get(idx); f.get(mm); f.gtS(); f.brIf(1);
            ldBase(bitVal, idx); f.get(w); f.ltS();
            f.if_();
              stBase(bitVal, idx, () => f.get(w));
              stBase(bitIdx, idx, () => f.get(numSnk));
            f.end();
            f.get(idx); f.get(idx); f.i32c(0); f.get(idx); f.sub(); f.and(); f.add(); f.set(idx);
            f.br(0);
          f.end();
          f.end();

          f.get(numSnk); f.i32c(1); f.add(); f.set(numSnk);
          f.get(i); f.get(d); f.add(); f.set(i);
          f.get(pa); f.set(aCur);
          f.br(2);
        f.end();
      f.end();
      f.get(i); f.i32c(1); f.add(); f.set(i);
      f.get(aCur); f.i32c(4); f.add(); f.set(aCur);
      f.br(0);
    f.end();
    f.end();

    f.get(numSnk); f.eqz();
    f.if_();
      f.get(pref); f.get(pref); f.get(nn); f.add();
      f.get(pref); f.get(pref); f.get(mm); f.add();
      f.call(FN_WU_SEG);
      f.gget(G_CUR_O); f.get(suf); f.add(); f.gset(G_CUR_O);
      f.gget(G_CUR_P); f.get(suf); f.add(); f.gset(G_CUR_P);
      f.gget(G_NUM_CHG); f.ret();
    f.end();

    f.i32c(0); f.set(numBlk);
    f.get(globBestIdx); f.set(idx);
    f.block();
    f.loop();
      f.get(idx); f.i32c(0); f.ltS(); f.brIf(1);
      f.get(numBlk); f.i32c(1); f.add(); f.set(numBlk);
      ldBase(sPrev, idx); f.set(idx);
      f.br(0);
    f.end();
    f.end();

    f.get(globBestIdx); f.set(idx);
    f.get(numBlk); f.i32c(1); f.sub(); f.set(k);
    f.block();
    f.loop();
      f.get(k); f.i32c(0); f.ltS(); f.brIf(1);
      f.get(blocks); f.get(k); f.i32c(4); f.shl(); f.add();
      f.get(snakes); f.get(idx); f.i32c(4); f.shl(); f.add();
      f.vld(); f.vst();
      ldBase(sPrev, idx); f.set(idx);
      f.get(k); f.i32c(1); f.sub(); f.set(k);
      f.br(0);
    f.end();
    f.end();

    f.get(bitVal); f.set(sBefore);
    f.get(bitIdx); f.set(sufMax);

    f.i32c(0); f.set(cur);
    f.i32c(0); f.set(px);
    f.i32c(0); f.set(py);
    f.i32c(0); f.set(k);
    f.block();
    f.loop();
      f.get(k); f.get(numBlk); f.gtS(); f.brIf(1);
      f.get(k); f.get(numBlk); f.ltS();
      f.if_();
        f.get(blocks); f.get(k); f.i32c(4); f.shl(); f.add(); f.tee(ptr);
        f.ld32(0); f.set(nx);
        f.get(ptr); f.ld32(4); f.set(ny);
      f.else_();
        f.get(nn); f.set(nx);
        f.get(mm); f.set(ny);
      f.end();
      f.get(px); f.get(nx); f.ne(); f.get(py); f.get(ny); f.ne(); f.or();
      f.if_();
        f.get(px); f.set(gx0); f.get(py); f.set(gy0);
        f.get(nx); f.set(gx1); f.get(ny); f.set(gy1);
        f.block();
        f.loop();
          f.get(gx0); f.get(gx1); f.geS(); f.brIf(1);
          f.get(gy0); f.get(gy1); f.geS(); f.brIf(1);
          ldBase(aMid, gx0); ldBase(bMid, gy0); f.ne(); f.brIf(1);
          f.get(gx0); f.i32c(1); f.add(); f.set(gx0);
          f.get(gy0); f.i32c(1); f.add(); f.set(gy0);
          f.br(0);
        f.end();
        f.end();
        f.block();
        f.loop();
          f.get(gx1); f.get(gx0); f.leS(); f.brIf(1);
          f.get(gy1); f.get(gy0); f.leS(); f.brIf(1);
          f.get(aMid); f.get(gx1); f.i32c(1); f.sub(); f.i32c(2); f.shl(); f.add(); f.ld32();
          f.get(bMid); f.get(gy1); f.i32c(1); f.sub(); f.i32c(2); f.shl(); f.add(); f.ld32();
          f.ne(); f.brIf(1);
          f.get(gx1); f.i32c(1); f.sub(); f.set(gx1);
          f.get(gy1); f.i32c(1); f.sub(); f.set(gy1);
          f.br(0);
        f.end();
        f.end();
        f.get(gx0); f.set(i);
        f.block();
        f.loop();
          f.get(i); f.get(gx1); f.geS(); f.brIf(1);
          ldBase(aMid, i); f.set(id);
          f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.ld32(4); f.i32c(0); f.ne();
          f.if_(); f.get(cur); f.i32c(1); f.add(); f.set(cur); f.end();
          f.get(i); f.i32c(1); f.add(); f.set(i);
          f.br(0);
        f.end();
        f.end();
        f.get(gy0); f.set(j);
        f.block();
        f.loop();
          f.get(j); f.get(gy1); f.geS(); f.brIf(1);
          ldBase(bMid, j); f.tee(id);
          f.i32c(0); f.geS();
          f.if_();
            f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.ld32(0); f.i32c(0); f.gtS();
            f.if_(); f.get(cur); f.i32c(1); f.add(); f.set(cur); f.end();
          f.end();
          f.get(j); f.i32c(1); f.add(); f.set(j);
          f.br(0);
        f.end();
        f.end();
      f.end();
      stBase(sBefore, k, () => f.get(cur));
      f.get(k); f.get(numBlk); f.ltS();
      f.if_();
        f.get(ptr); f.ld32(8); f.set(bl);
        f.get(ptr); f.ld32(12); f.set(bu);
        f.get(cur); f.get(bu); f.i32c(1); f.shl(); f.sub(); f.set(cur);
        f.get(nx); f.get(bl); f.add(); f.set(px);
        f.get(ny); f.get(bl); f.add(); f.set(py);
      f.end();
      f.get(k); f.i32c(1); f.add(); f.set(k);
      f.br(0);
    f.end();
    f.end();

    stBase(sufMax, numBlk, () => ldBase(sBefore, numBlk));
    f.get(numBlk); f.i32c(1); f.sub(); f.set(k);
    f.block();
    f.loop();
      f.get(k); f.i32c(0); f.ltS(); f.brIf(1);
      ldBase(sBefore, k); f.set(gx0);
      f.get(sufMax); f.get(k); f.i32c(1); f.add(); f.i32c(2); f.shl(); f.add(); f.ld32(); f.set(gy0);
      stBase(sufMax, k, () => { f.get(gx0); f.get(gy0); f.get(gx0); f.get(gy0); f.gtS(); f.sel(); });
      f.get(k); f.i32c(1); f.sub(); f.set(k);
      f.br(0);
    f.end();
    f.end();

    f.i32c(0); f.set(mn);
    f.i32c(0); f.set(curX);
    f.i32c(0); f.set(curY);
    f.i32c(0); f.set(k);
    f.block();
    f.loop();
      f.get(k); f.get(numBlk); f.geS(); f.brIf(1);
      f.get(blocks); f.get(k); f.i32c(4); f.shl(); f.add(); f.tee(ptr);
      f.ld32(0); f.set(bx);
      f.get(ptr); f.ld32(4); f.set(by);
      f.get(ptr); f.ld32(8); f.set(bl);
      f.get(ptr); f.ld32(12); f.set(bu);
      ldBase(sBefore, k); f.set(sB);
      f.get(sufMax); f.get(k); f.i32c(1); f.add(); f.i32c(2); f.shl(); f.add(); f.ld32(); f.set(mNext);

      f.i32c(-1); f.set(tFirst);
      f.i32c(-1); f.set(tLast);

      f.get(mNext); f.get(mn); f.ltS();
      f.if_();
        f.get(bx); f.get(by); f.or();
        f.if_();
          f.get(sB); f.i32c(2); f.sub(); f.get(mn); f.ltS();
          f.if_(); f.i32c(0); f.set(tFirst); f.end();
        f.end();
        f.get(bx); f.get(bl); f.add(); f.get(nn); f.eq();
        f.get(by); f.get(bl); f.add(); f.get(mm); f.eq();
        f.and(); f.eqz();
        f.if_();
          f.get(sB); f.get(bu); f.i32c(1); f.shl(); f.sub(); f.i32c(2); f.add(); f.set(gx0);
          f.get(mn); f.get(gx0); f.get(mn); f.get(gx0); f.ltS(); f.sel();
          f.get(mNext); f.gtS();
          f.if_(); f.get(bl); f.set(tLast); f.end();
        f.end();

        f.get(tFirst); f.i32c(0); f.ltS(); f.get(tLast); f.i32c(0); f.ltS(); f.or();
        f.if_();
          f.get(sB); f.set(curS);
          f.get(mn); f.set(curMn);
          f.i32c(0); f.set(d);
          f.block();
          f.loop();
            f.get(d); f.get(bl); f.geS(); f.brIf(1);
            f.get(aMid); f.get(bx); f.get(d); f.add(); f.i32c(2); f.shl(); f.add(); f.ld32(); f.set(id);
            f.get(metaBase); f.get(id); f.i32c(3); f.shl(); f.add(); f.tee(ptr);
            f.ld32(0); f.i32c(1); f.eq();
            f.get(ptr); f.ld32(4); f.i32c(0); f.gtS();
            f.and();
            f.if_();
              f.get(bx); f.get(d); f.add(); f.get(by); f.get(d); f.add(); f.or();
              f.if_();
                f.get(curS); f.i32c(2); f.sub(); f.set(gx0);
                f.get(gx0); f.get(mNext); f.get(gx0); f.get(mNext); f.gtS(); f.sel();
                f.get(curMn); f.ltS();
                f.if_();
                  f.get(tFirst); f.i32c(0); f.ltS(); f.if_(); f.get(d); f.set(tFirst); f.end();
                  f.get(d); f.get(tLast); f.gtS(); f.if_(); f.get(d); f.set(tLast); f.end();
                f.end();
              f.end();
              f.get(curS); f.get(curMn); f.get(curS); f.get(curMn); f.ltS(); f.sel(); f.set(curMn);
              f.get(curS); f.i32c(2); f.sub(); f.set(curS);
              f.get(bx); f.get(d); f.add(); f.i32c(1); f.add(); f.get(nn); f.eq();
              f.get(by); f.get(d); f.add(); f.i32c(1); f.add(); f.get(mm); f.eq();
              f.and(); f.eqz();
              f.if_();
                f.get(d); f.i32c(1); f.add(); f.get(bl); f.eq();
                f.if_(I32); f.get(mNext);
                f.else_(); f.get(curS); f.get(mNext); f.get(curS); f.get(mNext); f.gtS(); f.sel(); f.end();
                f.get(curMn); f.ltS();
                f.if_();
                  f.get(d); f.i32c(1); f.add(); f.set(gx0);
                  f.get(tFirst); f.i32c(0); f.ltS(); f.if_(); f.get(gx0); f.set(tFirst); f.end();
                  f.get(gx0); f.get(tLast); f.gtS(); f.if_(); f.get(gx0); f.set(tLast); f.end();
                f.end();
              f.end();
            f.end();
            f.get(d); f.i32c(1); f.add(); f.set(d);
            f.br(0);
          f.end();
          f.end();
        f.end();

        f.get(tFirst); f.i32c(0); f.geS();
        f.if_();
          f.get(tLast); f.i32c(0); f.ltS(); f.if_(); f.get(tFirst); f.set(tLast); f.end();
          f.get(bx); f.get(tFirst); f.add(); f.set(nx);
          f.get(by); f.get(tFirst); f.add(); f.set(ny);
          f.get(curX); f.get(nx); f.ltS(); f.get(curY); f.get(ny); f.ltS(); f.or();
          f.if_();
            f.get(pref); f.get(curX); f.add();
            f.get(pref); f.get(nx); f.add();
            f.get(pref); f.get(curY); f.add();
            f.get(pref); f.get(ny); f.add();
            f.call(FN_WU_SEG);
          f.end();
          f.get(tLast); f.get(tFirst); f.sub(); f.tee(gx0);
          f.if_();
            f.gget(G_CUR_O); f.get(gx0); f.add(); f.gset(G_CUR_O);
            f.gget(G_CUR_P); f.get(gx0); f.add(); f.gset(G_CUR_P);
          f.end();
          f.get(bx); f.get(tLast); f.add(); f.set(curX);
          f.get(by); f.get(tLast); f.add(); f.set(curY);
        f.end();
      f.end();

      f.get(sB); f.get(bu); f.i32c(1); f.shl(); f.sub(); f.set(gx0);
      f.get(gx0); f.get(mn); f.get(gx0); f.get(mn); f.ltS(); f.sel(); f.set(mn);
      f.get(k); f.i32c(1); f.add(); f.set(k);
      f.br(0);
    f.end();
    f.end();

    f.get(curX); f.get(nn); f.ltS(); f.get(curY); f.get(mm); f.ltS(); f.or();
    f.if_();
      f.get(pref); f.get(curX); f.add();
      f.get(pref); f.get(nn); f.add();
      f.get(pref); f.get(curY); f.add();
      f.get(pref); f.get(mm); f.add();
      f.call(FN_WU_SEG);
    f.end();

    f.gget(G_CUR_O); f.get(suf); f.add(); f.gset(G_CUR_O);
    f.gget(G_CUR_P); f.get(suf); f.add(); f.gset(G_CUR_P);
    f.gget(G_NUM_CHG);
    fns.push(f);
  }

  // 8: writeU32(outPtr, val) -> newOutPtr
  {
    const f = new Fn([I32, I32], [I32]);
    const out = 0, val = 1;
    const p = f.loc(I32), q = f.loc(I32), t = f.loc(I32);
    f.get(val); f.i32c(10); f.ltU();
    f.if_();
      f.get(out); f.get(val); f.i32c(48); f.add(); f.st8();
      f.get(out); f.i32c(1); f.add(); f.ret();
    f.end();
    f.get(val); f.i32c(100); f.ltU();
    f.if_();
      f.get(out); f.get(val); f.i32c(10); f.divU(); f.i32c(48); f.add(); f.st8(0);
      f.get(out); f.get(val); f.i32c(10); f.remU(); f.i32c(48); f.add(); f.st8(1);
      f.get(out); f.i32c(2); f.add(); f.ret();
    f.end();
    f.get(out); f.set(p);
    f.loop();
      f.get(p); f.get(val); f.i32c(10); f.remU(); f.i32c(48); f.add(); f.st8();
      f.get(p); f.i32c(1); f.add(); f.set(p);
      f.get(val); f.i32c(10); f.divU(); f.tee(val); f.brIf(0);
    f.end();
    f.get(out); f.set(val);
    f.get(p); f.i32c(1); f.sub(); f.set(q);
    f.block();
    f.loop();
      f.get(val); f.get(q); f.geU(); f.brIf(1);
      f.get(val); f.ld8u(); f.set(t);
      f.get(val); f.get(q); f.ld8u(); f.st8();
      f.get(q); f.get(t); f.st8();
      f.get(val); f.i32c(1); f.add(); f.set(val);
      f.get(q); f.i32c(1); f.sub(); f.set(q);
      f.br(0);
    f.end();
    f.end();
    f.get(p);
    fns.push(f);
  }

  // 9: emitRange(out, opByte, offBase, lStart, lEnd, isBare, total, outLim) -> newOut (JSON mode, inline v128 copy <=64B!)
  {
    const f = new Fn([I32, I32, I32, I32, I32, I32, I32, I32], [I32]);
    const out = 0, opByte = 1, offBase = 2, lStart = 3, lEnd = 4, isBare = 5, total = 6, outLim = 7;
    const offPtr = f.loc(I32), j = f.loc(I32), ls = f.loc(I32), ll = f.loc(I32);
    f.get(lStart); f.get(lEnd); f.geS();
    f.if_(); f.get(out); f.ret(); f.end();
    f.get(offBase); f.get(lStart); f.i32c(2); f.shl(); f.add(); f.set(offPtr);
    f.get(lStart); f.set(j);
    f.loop();
      f.get(offPtr); f.ld32(0); f.set(ls);
      f.get(offPtr); f.ld32(4); f.get(ls); f.sub(); f.set(ll);
      f.get(out); f.get(ll); f.add(); f.i32c(64); f.add(); f.get(outLim); f.gtU();
      f.if_(); f.i32c(-1); f.ret(); f.end();
      f.get(out); f.get(opByte); f.st8();
      f.get(out); f.i32c(1); f.add(); f.set(out);
      // Inline v128 copy for <= 64B (zero memory.copy stub overhead on ~95% of all hunk lines!)
      f.get(ll); f.i32c(64); f.leU();
      f.if_();
        f.get(out); f.get(ls); f.vld(0); f.vst(0);
        f.get(ll); f.i32c(16); f.gtU();
        f.if_();
          f.get(out); f.get(ls); f.vld(16); f.vst(16);
          f.get(ll); f.i32c(32); f.gtU();
          f.if_();
            f.get(out); f.get(ls); f.vld(32); f.vst(32);
            f.get(ll); f.i32c(48); f.gtU();
            f.if_(); f.get(out); f.get(ls); f.vld(48); f.vst(48); f.end();
          f.end();
        f.end();
      f.else_();
        f.get(out); f.get(ls); f.get(ll); f.memcpy();
      f.end();
      f.get(out); f.get(ll); f.add(); f.set(out);
      f.get(isBare);
      f.if_();
        f.get(j); f.i32c(1); f.add(); f.get(total); f.eq();
        f.if_();
          f.get(out); f.i32c(0x5c256e5c); f.st32(0);
          f.get(out); f.i32c(0x6e); f.st8(4);
          f.get(out); f.i32c(5); f.add(); f.set(out);
        f.end();
      f.end();
      f.get(offPtr); f.i32c(4); f.add(); f.set(offPtr);
      f.get(j); f.i32c(1); f.add(); f.tee(j); f.get(lEnd); f.ltS(); f.brIf(0);
    f.end();
    f.get(out);
    fns.push(f);
  }

  // 10: emitPatchJson(outPtr) -> newOutPtr
  {
    const f = new Fn([I32], [I32]);
    const out = 0;
    const n = f.loc(I32), m = f.loc(I32), nc = f.loc(I32), hCnt = f.loc(I32);
    const i = f.loc(I32), ptr = f.loc(I32), prevPtr = f.loc(I32);
    const hStart = f.loc(I32), hEnd = f.loc(I32), firstPtr = f.loc(I32), lastPtr = f.loc(I32);
    const oldStart = f.loc(I32), newStart = f.loc(I32), oldEnd = f.loc(I32), newEnd = f.loc(I32);
    const at = f.loc(I32), cO = f.loc(I32), cP = f.loc(I32), cD = f.loc(I32), cI = f.loc(I32), j = f.loc(I32);
    const oldBare = f.loc(I32), newBare = f.loc(I32), outLim = f.loc(I32);
    const oldOffBase = f.loc(I32), newOffBase = f.loc(I32), chgBase = f.loc(I32);

    f.gget(G_OLD_CNT); f.set(n);
    f.gget(G_NEW_CNT); f.set(m);
    f.gget(G_NUM_CHG); f.set(nc);
    f.gget(G_OLD_BARE); f.set(oldBare);
    f.gget(G_NEW_BARE); f.set(newBare);
    f.gget(G_OUT_LIMIT); f.set(outLim);
    f.gget(G_OLD_OFF); f.set(oldOffBase);
    f.gget(G_NEW_OFF); f.set(newOffBase);
    f.gget(G_CHANGES); f.set(chgBase);

    f.i32c(0); f.set(hCnt);
    f.get(nc);
    f.if_();
      f.i32c(1); f.set(hCnt);
      f.i32c(1); f.set(i);
      f.get(chgBase); f.i32c(16); f.add(); f.set(ptr);
      f.block();
      f.loop();
        f.get(i); f.get(nc); f.geS(); f.brIf(1);
        f.get(ptr); f.i32c(16); f.sub(); f.set(prevPtr);
        f.get(ptr); f.ld32(0);
        f.get(prevPtr); f.ld32(0); f.get(prevPtr); f.ld32(8); f.add();
        f.sub(); f.i32c(6); f.gtS();
        f.if_(); f.get(hCnt); f.i32c(1); f.add(); f.set(hCnt); f.end();
        f.get(ptr); f.i32c(16); f.add(); f.set(ptr);
        f.get(i); f.i32c(1); f.add(); f.set(i);
        f.br(0);
      f.end();
      f.end();
    f.end();

    const writeBytes = (str) => {
      let off = 0;
      while (off + 8 <= str.length) {
        let v64 = 0n;
        for (let b = 0; b < 8; b++) v64 |= BigInt(str.charCodeAt(off + b)) << BigInt(b * 8);
        f.get(out); f.i64c(v64); f.st64(off);
        off += 8;
      }
      if (off + 4 <= str.length) {
        const v32 = str.charCodeAt(off) | (str.charCodeAt(off+1)<<8) | (str.charCodeAt(off+2)<<16) | (str.charCodeAt(off+3)<<24);
        f.get(out); f.i32c(v32); f.st32(off);
        off += 4;
      }
      if (off + 2 <= str.length) {
        const v16 = str.charCodeAt(off) | (str.charCodeAt(off+1)<<8);
        f.get(out); f.i32c(v16); f.st16(off);
        off += 2;
      }
      if (off < str.length) { f.get(out); f.i32c(str.charCodeAt(off)); f.st8(off); }
      f.get(out); f.i32c(str.length); f.add(); f.set(out);
    };
    const writeNL = () => { f.get(out); f.i32c(0x6e5c); f.st16(); f.get(out); f.i32c(2); f.add(); f.set(out); };
    const callEmit = (opByte, offBase, lS, lE, isB, tot) => {
      f.get(out); f.i32c(opByte); f.get(offBase); f.get(lS); f.get(lE); f.get(isB); f.get(tot); f.get(outLim);
      f.call(FN_EMIT_RANGE); f.tee(out);
      f.i32c(0); f.ltS(); f.if_(); f.i32c(-1); f.ret(); f.end();
    };

    f.get(out); f.i32c(128); f.add(); f.get(outLim); f.gtU();
    f.if_(); f.i32c(-1); f.ret(); f.end();
    writeBytes('"makefun-diff/1 old=');
    f.get(out); f.get(n); f.call(FN_WRITE_U32); f.set(out);
    writeBytes(' new=');
    f.get(out); f.get(m); f.call(FN_WRITE_U32); f.set(out);
    writeBytes(' hunks=');
    f.get(out); f.get(hCnt); f.call(FN_WRITE_U32); f.set(out);
    writeBytes(' deleted=');
    f.get(out); f.gget(G_TOT_DEL); f.call(FN_WRITE_U32); f.set(out);
    writeBytes(' inserted=');
    f.get(out); f.gget(G_TOT_INS); f.call(FN_WRITE_U32); f.set(out);
    writeNL();

    f.i32c(0); f.set(hStart);
    f.block();
    f.loop();
      f.get(hStart); f.get(nc); f.geS(); f.brIf(1);
      f.get(hStart); f.set(hEnd);
      f.get(chgBase); f.get(hStart); f.i32c(4); f.shl(); f.add(); f.tee(firstPtr); f.set(lastPtr);
      f.block();
      f.loop();
        f.get(hEnd); f.i32c(1); f.add(); f.get(nc); f.geS(); f.brIf(1);
        f.get(lastPtr); f.i32c(16); f.add(); f.set(ptr);
        f.get(ptr); f.ld32(0);
        f.get(lastPtr); f.ld32(0); f.get(lastPtr); f.ld32(8); f.add();
        f.sub(); f.i32c(6); f.gtS(); f.brIf(1);
        f.get(ptr); f.set(lastPtr);
        f.get(hEnd); f.i32c(1); f.add(); f.set(hEnd);
        f.br(0);
      f.end();
      f.end();

      f.get(firstPtr); f.ld32(0); f.i32c(3); f.sub(); f.set(oldStart);
      f.get(oldStart); f.i32c(0); f.ltS(); f.if_(); f.i32c(0); f.set(oldStart); f.end();
      f.get(firstPtr); f.ld32(4); f.get(firstPtr); f.ld32(0); f.get(oldStart); f.sub(); f.sub(); f.set(newStart);
      f.get(n); f.get(lastPtr); f.ld32(0); f.get(lastPtr); f.ld32(8); f.add(); f.sub(); f.set(j);
      f.get(j); f.i32c(3); f.gtS(); f.if_(); f.i32c(3); f.set(j); f.end();
      f.get(lastPtr); f.ld32(0); f.get(lastPtr); f.ld32(8); f.add(); f.get(j); f.add(); f.set(oldEnd);
      f.get(lastPtr); f.ld32(4); f.get(lastPtr); f.ld32(12); f.add(); f.get(j); f.add(); f.set(newEnd);

      f.get(out); f.i32c(64); f.add(); f.get(outLim); f.gtU();
      f.if_(); f.i32c(-1); f.ret(); f.end();
      writeBytes('@ ');
      f.get(out); f.get(oldStart); f.i32c(1); f.add(); f.call(FN_WRITE_U32); f.set(out);
      f.get(out); f.i32c(32); f.st8(); f.get(out); f.i32c(1); f.add(); f.set(out);
      f.get(out); f.get(oldEnd); f.get(oldStart); f.sub(); f.call(FN_WRITE_U32); f.set(out);
      f.get(out); f.i32c(32); f.st8(); f.get(out); f.i32c(1); f.add(); f.set(out);
      f.get(out); f.get(newStart); f.i32c(1); f.add(); f.call(FN_WRITE_U32); f.set(out);
      f.get(out); f.i32c(32); f.st8(); f.get(out); f.i32c(1); f.add(); f.set(out);
      f.get(out); f.get(newEnd); f.get(newStart); f.sub(); f.call(FN_WRITE_U32); f.set(out);
      writeNL();

      f.get(oldStart); f.set(at);
      f.get(hStart); f.set(i);
      f.get(firstPtr); f.set(ptr);
      f.block();
      f.loop();
        f.get(i); f.get(hEnd); f.gtS(); f.brIf(1);
        f.get(ptr); f.ld32(0); f.set(cO);
        f.get(ptr); f.ld32(4); f.set(cP);
        f.get(ptr); f.ld32(8); f.set(cD);
        f.get(ptr); f.ld32(12); f.set(cI);
        callEmit(0x3d, oldOffBase, at, cO, oldBare, n);
        f.get(cO); f.get(cD); f.add(); f.set(at);
        callEmit(0x2d, oldOffBase, cO, at, oldBare, n);
        f.get(cP); f.get(cI); f.add(); f.set(cD);
        callEmit(0x2b, newOffBase, cP, cD, newBare, m);
        f.get(ptr); f.i32c(16); f.add(); f.set(ptr);
        f.get(i); f.i32c(1); f.add(); f.set(i);
        f.br(0);
      f.end();
      f.end();

      callEmit(0x3d, oldOffBase, at, oldEnd, oldBare, n);
      f.get(hEnd); f.i32c(1); f.add(); f.set(hStart);
      f.br(0);
    f.end();
    f.end();

    f.get(out); f.i32c(1); f.add(); f.get(outLim); f.gtU();
    f.if_(); f.i32c(-1); f.ret(); f.end();
    f.get(out); f.i32c(0x22); f.st8(); f.get(out); f.i32c(1); f.add();
    fns.push(f);
  }

  // 11: getGlobal(idx) -> i32
  {
    const f = new Fn([I32], [I32]);
    const map = [G_OLD_END, G_NEW_END, G_NUM_IDS, G_OLD_BARE, G_NEW_BARE, G_TOT_DEL, G_TOT_INS];
    for (let i = 0; i < map.length; i++) {
      f.get(0); f.i32c(i); f.eq();
      f.if_(); f.gget(map[i]); f.ret(); f.end();
    }
    f.i32c(0);
    fns.push(f);
  }

  const sigs = [], sigMap = new Map(), fnTypeIdxs = [];
  for (const fn of fns) {
    const key = `${fn.params.join(',')}>${fn.results.join(',')}`;
    let tid = sigMap.get(key);
    if (tid === undefined) { tid = sigs.length; sigMap.set(key, tid); sigs.push([fn.params, fn.results]); }
    fnTypeIdxs.push(tid);
  }

  const pushStr = (arr, s) => { uleb(arr, s.length); for (let i = 0; i < s.length; i++) arr.push(s.charCodeAt(i)); };

  const typeSec = [];
  uleb(typeSec, sigs.length);
  for (const [params, results] of sigs) {
    typeSec.push(0x60);
    uleb(typeSec, params.length); for (const t of params) typeSec.push(t);
    uleb(typeSec, results.length); for (const t of results) typeSec.push(t);
  }

  const impSec = [];
  uleb(impSec, 1);
  pushStr(impSec, 'e'); pushStr(impSec, 'm');
  impSec.push(0x02, 0x00); uleb(impSec, 1);

  const fnSec = [];
  uleb(fnSec, fnTypeIdxs.length);
  for (const tid of fnTypeIdxs) uleb(fnSec, tid);

  const globSec = [];
  uleb(globSec, NUM_GLOBALS);
  for (let i = 0; i < NUM_GLOBALS; i++) globSec.push(I32, 0x01, 0x41, 0x00, 0x0b);

  const exportsList = [
    ['setLayout', FN_SET_LAYOUT],
    ['scanOldJson', FN_SCAN_OLD_JSON],
    ['scanNewJson', FN_SCAN_NEW_JSON],
    ['diffCore', FN_DIFF_CORE],
    ['emitPatchJson', FN_EMIT_PATCH],
    ['getGlobal', FN_GET_GLOBAL],
  ];
  const expSec = [];
  uleb(expSec, exportsList.length);
  for (const [name, idx] of exportsList) { pushStr(expSec, name); expSec.push(0x00); uleb(expSec, idx); }

  const codeSec = [];
  uleb(codeSec, fns.length);
  for (const fn of fns) { const eb = fn.encode(); for (let i = 0; i < eb.length; i++) codeSec.push(eb[i]); }

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, typeSec),
    ...section(2, impSec),
    ...section(3, fnSec),
    ...section(6, globSec),
    ...section(7, expSec),
    ...section(10, codeSec),
  ]);
}

if (process.argv[1]?.endsWith('wasm-gen.js')) {
  const bytes = buildWasmBytes();
  new WebAssembly.Module(bytes);
  console.log('Validated V5 WASM bytes:', bytes.length);
}
