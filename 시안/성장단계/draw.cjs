// 물고기 20종의 성장 4단계(치어·유아기·성장기·성체)를 픽셀로 그린다.
// 시안: 종마다 4단계를 물색 배경에 4배 확대해 PNG 한 장으로 저장한다.
// 게임용(--game): 종·단계마다 원본 크기·투명 배경 PNG를 헤엄 2프레임(가로로 붙임)으로 저장한다.
// 사용: node draw.cjs <시안 출력 폴더> [--game <게임 그림 폴더>]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = process.argv[2];
const GAME_OUT = process.argv.indexOf('--game') > 0 ? process.argv[process.argv.indexOf('--game') + 1] : null;
const UPSCALE = 4;

// ---------- 색 ----------
const H2 = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const RGB = (r, g, b) => (Math.max(0, Math.min(255, Math.round(r))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(b)));
const sh = (c, f) => { const [r, g, b] = H2(c); return RGB(r * f, g * f, b * f); };
const mix = (a, b, t) => { const A = H2(a), B = H2(b); return RGB(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };

// ---------- 도화지 ----------
// 색(col)과 불투명도(alp)를 따로 들고 있다가, 시안은 물색 배경 위에 합치고 게임용은 투명 그대로 저장한다
let W = 0, HC = 0, col = null, alp = null, tag = null, T = 0, ALPHA = 1;
function canvas(w, h) {
  W = w; HC = h;
  col = new Int32Array(w * h); alp = new Float32Array(w * h); tag = new Int16Array(w * h).fill(-1);
}
/** 점 하나. ALPHA < 1이면 반투명(투명한 치어) — 아래에 이미 칠한 색과 섞인다 */
function put(x, y, c, a = ALPHA) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= HC) return;
  const i = y * W + x;
  if (alp[i] <= 0 || a >= 1) { col[i] = c; alp[i] = Math.max(a, a >= 1 ? 1 : 0); }
  else { col[i] = mix(col[i], c, a); alp[i] = alp[i] + a * (1 - alp[i]); }
  tag[i] = T;
}
const bez = (p0, p1, p2, n = 16) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; o.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]); } return o; };
const inside = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) r = !r; } return r; };
function fill(p, f) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) if (inside(p, x + 0.5, y + 0.5)) put(x, y, typeof f === 'function' ? f(x, y) : f);
}
const ell = (cx, cy, rx, ry, n = 36) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; };
const cel = (c, l) => (l > 0.75 ? mix(c, 0xffffff, 0.3) : l > 0.3 ? c : sh(c, 0.75));
/** tag가 t인 그림 둘레에 1칸 외곽선(그림 색보다 어둡게) */
function outline(t, f = 0.45, a = ALPHA) {
  const add = [];
  for (let y = 0; y < HC; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (tag[i] === t) continue;
    for (const [p, q] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (p < 0 || q < 0 || p >= W || q >= HC) continue;
      const j = q * W + p; if (tag[j] === t) { add.push([x, y, sh(col[j], f)]); break; }
    }
  }
  for (const [x, y, c] of add) { put(x, y, c, Math.min(1, a + 0.25)); tag[y * W + x] = 999; }
}
const shade = (cx, cy, rx, ry, f) => (x, y) => { const nx = (x - cx) / rx, ny = (y - cy) / ry; return cel(f(nx, ny, x, y), 0.62 - ny * 0.45 + nx * 0.1 - (nx * nx + ny * ny) * 0.25); };
function fishShape(cx, cy, rx, ry, snout, belly = 0.92) {
  const top = [], bot = [];
  for (let i = 0; i <= 40; i++) { const u = -1 + i / 20; let h = ry * Math.sqrt(Math.max(0, 1 - u * u)); if (u < 0) h *= 1 + u * 0.45; if (u > snout) h *= 1 - (u - snout) * 0.9; top.push([cx + u * rx, cy - h]); bot.unshift([cx + u * rx, cy + h * belly]); }
  return [...top, ...bot];
}
function hilite(cx, cy, rx, ry) { if (ry < 3) return; for (let x = Math.round(cx - rx * 0.4); x < cx + rx * 0.3; x++) put(x, Math.round(cy - ry * 0.72 + (Math.abs(x - cx) / rx) * ry * 0.3), 0xffffff, Math.min(1, ALPHA + 0.2)); }
/** 눈: 5·4는 홍채+동공+반짝이, 3은 홍채 테두리+동공, 2는 검은 2×2 */
function eye(ex, ey, size, iris) {
  ex = Math.round(ex); ey = Math.round(ey);
  const a = 1; // 눈은 투명한 치어도 또렷하게
  if (size === 5) {
    [[-1, 0, 1], [-2, -1, 0, 1, 2], [-2, -1, 0, 1, 2], [-2, -1, 0, 1, 2], [-1, 0, 1]].forEach((xs, ri) => xs.forEach((dx) => { const dy = ri - 2; put(ex + dx, ey + dy, Math.abs(dx) === 2 || Math.abs(dy) === 2 ? sh(iris, 0.55) : iris, a); }));
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([p, q]) => put(ex + p, ey + q, 0x0a0a0e, a)); put(ex - 1, ey - 1, 0xffffff, a);
  } else if (size === 4) {
    [[0, 1], [-1, 0, 1, 2], [-1, 0, 1, 2], [0, 1]].forEach((xs, ri) => xs.forEach((dx) => { const dy = ri - 1; put(ex + dx, ey + dy, dx === -1 || dx === 2 || dy === -1 || dy === 2 ? sh(iris, 0.55) : iris, a); }));
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([p, q]) => put(ex + p, ey + q, 0x0a0a0e, a)); put(ex, ey, 0xffffff, a);
  } else if (size === 3) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(ex + dx, ey + dy, Math.abs(dx) + Math.abs(dy) === 2 ? sh(iris, 0.5) : iris, a);
    put(ex, ey, 0x0a0a0e, a); put(ex + 1, ey, 0x0a0a0e, a);
  } else {
    put(ex, ey, 0x0a0a0e, a); put(ex + 1, ey, 0x0a0a0e, a); put(ex, ey + 1, 0x0a0a0e, a); put(ex + 1, ey + 1, 0x0a0a0e, a);
  }
}
function tail(x, cy, s, c, fork) {
  const p = fork
    ? [...bez([x, cy - s * 0.2], [x - s * 0.5, cy - s * 0.6], [x - s * 1.05, cy - s]), ...bez([x - s * 1.05, cy - s], [x - s * 0.55, cy - s * 0.1], [x - s * 0.5, cy]), ...bez([x - s * 0.5, cy], [x - s * 0.55, cy + s * 0.1], [x - s * 1.05, cy + s]), ...bez([x - s * 1.05, cy + s], [x - s * 0.5, cy + s * 0.6], [x, cy + s * 0.2])]
    : [...bez([x, cy - s * 0.25], [x - s * 0.6, cy - s], [x - s, cy - s * 0.7]), ...bez([x - s, cy - s * 0.7], [x - s * 0.85, cy], [x - s, cy + s * 0.7]), ...bez([x - s, cy + s * 0.7], [x - s * 0.6, cy + s], [x, cy + s * 0.25])];
  fill(p, (px, py) => (Math.abs(px - x) / s > 0.75 ? sh(c, 0.85) : Math.round(py) % 2 === 0 ? sh(c, 0.92) : c));
}
const mouth = (x, y) => { put(x, y, 0x402020, 1); put(x - 1, y, 0x402020, 1); };
/** 투명한 치어의 몸속(창자·등뼈)이 비쳐 보이게 */
function guts(cx, cy, rx, ry) {
  for (let x = Math.round(cx - rx * 0.6); x < cx + rx * 0.5; x++) put(x, Math.round(cy), 0xd8e4ec, 0.6);
  fill(ell(cx + rx * 0.15, cy + ry * 0.35, Math.max(1, rx * 0.2), Math.max(0.8, ry * 0.25), 12), 0x8a6a50);
}
const finPoly = (pts, c) => fill(pts, c);

// ---------- 일반 물고기 ----------
/**
 * o: rx, ry, snout, tailSize, fork, alpha, bodyCol(nx,ny,x,y), tailCol, eyeSize, iris, larva(창자 보임), fins(cx,cy,rx,ry), after(cx,cy,rx,ry)
 */
function genericFish(cx, cy, o, tg) {
  ALPHA = o.alpha ?? 1;
  T = tg;
  tail(cx - o.rx * 0.85, cy, o.tailSize, o.tailCol, o.fork);
  if (o.fins) o.fins(cx, cy, o.rx, o.ry);
  fill(fishShape(cx, cy, o.rx, o.ry, o.snout ?? 0.72), shade(cx, cy, o.rx, o.ry, o.bodyCol));
  if (o.larva) guts(cx, cy, o.rx, o.ry);
  else hilite(cx, cy, o.rx, o.ry);
  outline(tg);
  T = tg + 1;
  if (o.after) o.after(cx, cy, o.rx, o.ry);
  eye(cx + o.rx * (o.eyeX ?? 0.6), cy - o.ry * 0.25, o.eyeSize, o.iris);
  if (o.eyeSize >= 4) mouth(Math.round(cx + o.rx * 0.96), Math.round(cy + Math.max(1, o.ry * 0.25)));
  ALPHA = 1;
}

// ---------- 종별 4단계 ----------
const K = [0.4, 0.55, 0.75, 1]; // 단계별 크기 배율(기본)

// ---------- 과자물고기(초코칩 쿠키) 도우미 ----------
/** fill과 같지만 f가 null을 돌려주면 그 칸은 비워 둔다(한입 베어 문 자국) */
function fillIf(p, f) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    if (!inside(p, x + 0.5, y + 0.5)) continue;
    const c = f(x, y);
    if (c != null) put(x, y, c);
  }
}
let BT = -1; // 지금 그리는 몸의 tag — 장식은 몸 위에만 얹는다
/** 몸(꼬리·지느러미 포함) 위에만 칠하는 점 */
function deco(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= HC) return;
  const t = tag[y * W + x];
  if (t === BT || t === BT + 1) put(x, y, c, 1);
}
/** 몸 칸마다 f(x, y, nx, ny) — nx·ny는 몸 중심 기준 -1~1 */
function eachBody(cx, cy, rx, ry, f) {
  for (let y = Math.floor(cy - ry * 1.8); y <= cy + ry * 1.8; y++) for (let x = Math.floor(cx - rx * 2.4); x <= cx + rx * 1.3; x++) {
    if (x < 0 || y < 0 || x >= W || y >= HC || tag[y * W + x] !== BT) continue;
    f(x, y, (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
  }
}
const hash = (x, y) => ((Math.round(x) * 73856093) ^ (Math.round(y) * 19349663)) >>> 0;

/**
 * 과자 몸 물고기. genericFish와 같은 순서(꼬리 > 지느러미 > 몸 > 외곽선 > 장식 > 눈)에
 * bump(가장자리 오돌토돌), cut(베어 문 자리), gloss(반질반질), after(몸 위 장식), extra(몸 밖 부스러기), 볼터치를 더했다
 */
function cookieFish(cx, cy, o, tg) {
  ALPHA = 1; BT = tg; T = tg;
  tail(cx - o.rx * 0.85, cy, o.tailSize, o.tailCol, o.fork);
  if (o.fins) o.fins(cx, cy, o.rx, o.ry);
  let poly = fishShape(cx, cy, o.rx, o.ry, o.snout ?? 0.75, o.belly ?? 0.92);
  if (o.bump) poly = poly.map(([x, y], i) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
    const n = (Math.sin(i * 2.7) * 0.6 + Math.sin(i * 6.3 + 1) * 0.4) * o.bump;
    return [x + (dx / d) * n, y + (dy / d) * n];
  });
  const sf = shade(cx, cy, o.rx, o.ry, o.bodyCol);
  fillIf(poly, (x, y) => (o.cut && o.cut(x + 0.5, y + 0.5) ? null : sf(x, y)));
  if (o.gloss) hilite(cx, cy, o.rx, o.ry);
  outline(tg);
  T = tg + 1;
  if (o.after) o.after(cx, cy, o.rx, o.ry);
  const ex = cx + o.rx * 0.6, ey = cy - o.ry * 0.25;
  eye(ex, ey, o.eyeSize, o.iris);
  if (o.eyeSize >= 4) {
    mouth(Math.round(cx + o.rx * 0.96), Math.round(cy + Math.max(1, o.ry * 0.25)));
    // 볼터치
    const by = Math.round(ey + (o.eyeSize === 5 ? 3 : 2)), bx = Math.round(ex - 1);
    deco(bx, by, 0xff8fa8); deco(bx - 1, by, 0xff8fa8);
  }
  if (o.extra) { T = tg + 2; o.extra(cx, cy, o.rx, o.ry); }
  ALPHA = 1;
}
/** 몸 밖 부스러기 한 알(위는 과자색, 아래는 그늘) */
function crumb(x, y, c, big) {
  put(x, y, c, 1); put(x, y + 1, sh(c, 0.62), 1);
  if (big) { put(x + 1, y, mix(c, 0xffffff, 0.2), 1); put(x + 1, y + 1, sh(c, 0.62), 1); }
}

const SPECIES = {
  '01_흰동가리': {
    cell: [44, 30], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.42, 0.58, 0.78, 1][s];
      const rx = 12.75 * k, ry = 7.9 * k * (s === 0 ? 0.85 : 1);
      const bands = [[], [-0.05], [-0.05, 0.55], [-0.6, 0.0, 0.55]][s];
      const orange = [0xffd2a8, 0xff9a48, 0xff7e22, 0xff7418][s];
      genericFish(cx, cy, {
        rx, ry, tailSize: 16 * 0.375 * k * 1.6, fork: false, alpha: s === 0 ? 0.6 : 1, larva: s === 0,
        tailCol: s === 0 ? 0xffe0c0 : 0xff8a2c, eyeSize: [3, 4, 4, 5][s], iris: [0x6a5040, 0xd88a2a, 0xe0902a, 0xe0902a][s],
        bodyCol: (nx, ny) => { for (const b of bands) { const d = Math.abs(nx - b + ny * 0.12); const w = s === 1 ? 0.07 : 0.09; if (d < w) return 0xfffaf2; if (s >= 2 && d < w + 0.08) return 0x22222a; } return ny > 0.35 ? mix(orange, 0xffffff, 0.25) : orange; },
        fins: s === 0 ? null : (x, y, rx2, ry2) => {
          finPoly([...bez([x - rx2 * 0.55, y - ry2 * 0.7], [x - rx2 * 0.4, y - ry2 * 1.35], [x - rx2 * 0.05, y - ry2 * 1.15]), ...bez([x - rx2 * 0.05, y - ry2 * 1.15], [x + rx2 * 0.05, y - ry2], [x + rx2 * 0.35, y - ry2 * 0.85])], s >= 2 ? 0xff8a2c : 0xffa050);
          finPoly(bez([x - rx2 * 0.35, y + ry2 * 0.7], [x - rx2 * 0.15, y + ry2 * 1.35], [x + rx2 * 0.05, y + ry2 * 0.7]), s >= 2 ? 0xff8a2c : 0xffa050);
        },
      }, tg);
    },
  },
  '02_정어리': {
    cell: [40, 20], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.45, 0.6, 0.8, 1][s];
      const rx = 14 * k, ry = 5 * k * (s === 0 ? 0.7 : 1);
      genericFish(cx, cy, {
        rx, ry, tailSize: 7 * k, fork: true, alpha: s === 0 ? 0.5 : 1, larva: s === 0, snout: 0.75,
        tailCol: s === 0 ? 0xdde8f0 : 0x5a86ad, eyeSize: [2, 3, 4, 4][s], iris: 0x9ab0c0,
        bodyCol: (nx, ny) => (s === 0 ? 0xe8f0f6 : ny > 0.1 ? 0xdfe9f0 : [0, 0x6a98bf, 0x4a7ca8, 0x3e6f99][s]),
        fins: s === 0 ? null : (x, y, rx2, ry2) => finPoly(bez([x - rx2 * 0.1, y - ry2 * 0.8], [x + rx2 * 0.05, y - ry2 * 1.9], [x + rx2 * 0.25, y - ry2 * 0.8]), 0x4a78a2),
        after: (x, y, rx2) => { const n = [0, 0, 2, 4][s]; for (let i = 0; i < n; i++) put(x + rx2 * 0.35 - i * 4 * k, y + 1, 0x1f3a55); },
      }, tg);
    },
  },
  '03_샛비늘치': {
    cell: [32, 18], bg: [0x2f7fa8, 0x14365e],
    draw(cx, cy, s, tg) {
      const k = [0.5, 0.65, 0.82, 1][s];
      const rx = 11 * k, ry = 5 * k;
      genericFish(cx, cy, {
        rx, ry, tailSize: 6 * k, fork: true, alpha: s === 0 ? 0.5 : 1, larva: s === 0, snout: 0.7,
        tailCol: s === 0 ? 0xc0d8e8 : 0x2f5d88, eyeSize: [3, 4, 5, 5][s], iris: 0x5a8ab0, eyeX: 0.55,
        bodyCol: (nx, ny) => (s === 0 ? 0xd8e8f2 : ny > 0.35 ? 0x5d86a8 : [0, 0x3a6a96, 0x2e5a86, 0x274f78][s]),
        after: (x, y, rx2, ry2) => { const n = [0, 2, 4, 5][s]; for (let i = 0; i < n; i++) put(x + rx2 * 0.4 - i * 3 * k, y + ry2 * 0.75, 0x9ff3ff); },
      }, tg);
    },
  },
  '04_해마': {
    cell: [34, 54], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.4, 0.55, 0.75, 1][s];
      const c = [0x4a3628, 0x8a6a3a, 0xd09030, 0xf0b030][s];
      const ring = sh(c, 0.7), light = mix(c, 0xffffff, 0.35);
      const X = (v) => cx + v * k, Y = (v) => cy + v * k;
      T = tg;
      // 등지느러미(반투명, 살이 보임): 몸 뒤쪽
      if (s >= 1) { ALPHA = 0.7; fill([[X(-3.5), Y(-7)], [X(-8.5), Y(-4.5)], [X(-8), Y(-1)], [X(-3.5), Y(0.5)]], (x, y) => (Math.round(y) % 2 ? light : mix(c, 0xffffff, 0.15))); ALPHA = 1; }
      // 몸통 중심선: 목은 가늘고 배는 앞으로 볼록, 꼬리는 앞으로 말림
      const P = [[0, -17, 3.4], [-2.4, -12.6, 2.3], [-1.6, -8.2, 3.7], [0.4, -3.2, 4.8], [0.6, 1.8, 4.4], [-0.8, 6.4, 3.0], [-1, 10, 2.1], [0.4, 13.4, 1.6], [2.8, 15.8, 1.2], [5, 15, 1.0], [5, 12.8, 0.8]];
      for (let i = 1; i < P.length - 1; i++) for (let q = 0; q <= 6; q++) {
        const t = q / 6, [x1, y1, r1] = P[i], [x2, y2, r2] = P[i + 1], r = Math.max(0.6, (r1 + (r2 - r1) * t) * k), mx = X(x1 + (x2 - x1) * t), my = Y(y1 + (y2 - y1) * t);
        fill(ell(mx, my, r, r, 20), (x, y) => {
          const front = x > mx; // 배 쪽은 밝게
          const isRing = s >= 1 && (Math.round(y - cy) % 3 === 0); // 뼈 고리
          const dot = s >= 2 && !isRing && ((Math.round(x) * 7 + Math.round(y) * 11) % 13 === 0);
          return cel(dot ? 0xffffff : isRing ? ring : front ? light : c, 0.62 - ((x - mx) / (r + 0.1)) * -0.2);
        });
      }
      // 머리와 관 모양 주둥이
      fill(ell(X(0.4), Y(-17), 3.6 * k, 3.1 * k, 24), (x, y) => cel(c, 0.7 - (y - Y(-17)) / (6 * k)));
      fill([[X(2.2), Y(-18.3)], [X(10.2), Y(-17.2)], [X(10.2), Y(-15.6)], [X(2.6), Y(-15.2)]], (x) => (x > X(9.4) ? sh(c, 0.6) : c));
      // 머리 위 왕관 돌기(성장기부터 뾰족해짐)
      if (s >= 1) fill([[X(-1.6), Y(-19.4)], [X(-0.9), Y(s >= 2 ? -23.2 : -21.4)], [X(0.2), Y(-21)], [X(1.1), Y(s >= 2 ? -22.8 : -21.2)], [X(1.9), Y(-19.4)]], s >= 2 ? light : c);
      // 등 쪽 작은 돌기: 고리마다 한 점
      if (s >= 1) for (let i = 2; i < P.length - 2; i++) { const [px, py, pr] = P[i]; put(X(px) - pr * k - 1, Y(py), ring); }
      outline(tg, 0.45);
      T = tg + 1;
      // 가슴지느러미(목 뒤, 반투명)
      if (s >= 1) { ALPHA = 0.65; fill([[X(-1.2), Y(-14.2)], [X(-4), Y(-15.2)], [X(-3.6), Y(-12.6)]], light); ALPHA = 1; }
      eye(X(1.1), Y(-17.6), [2, 3, 4, 4][s], [0x806040, 0xa07030, 0x8a5a20, 0x8a5a20][s]);
      put(X(10.2), Y(-16.4), 0x402018);
    },
  },
  '05_고등어': {
    cell: [64, 24], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.4, 0.55, 0.75, 1][s];
      const rx = 22 * k, ry = 6.5 * k;
      genericFish(cx, cy, {
        rx, ry, tailSize: 9 * k, fork: true, alpha: s === 0 ? 0.5 : 1, larva: s === 0,
        tailCol: s === 0 ? 0xd8e8f0 : 0x2f7fa8, eyeSize: [3, 4, 4, 5][s], iris: 0x8ab0c8, eyeX: 0.62,
        bodyCol: (nx, ny, x, y) => {
          if (s === 0) return 0xe0ecf2;
          if (ny > 0.05) return 0xe8f0f4;
          if (s === 1) return Math.round(x) % 4 === 0 ? 0x5a8aa8 : 0x7aaac4; // 어릴 땐 세로 줄
          return Math.round(x + Math.sin(y * 1.4) * 1.5) % 4 === 0 ? 0x1a3a52 : s === 2 ? 0x3a90b0 : 0x2f8aa8;
        },
        fins: s === 0 ? null : (x, y, rx2, ry2) => finPoly(bez([x - rx2 * 0.05, y - ry2 * 0.85], [x + rx2 * 0.05, y - ry2 * 1.9], [x + rx2 * 0.22, y - ry2 * 0.85]), 0x2f7fa8),
        after: (x, y, rx2, ry2) => { if (s < 3) return; for (let i = 0; i < 4; i++) { put(x - rx2 * 0.55 - i * 2, y - ry2 * 0.75 + i * 0.6, 0xf0d040); put(x - rx2 * 0.55 - i * 2, y + ry2 * 0.7 - i * 0.6, 0xf0d040); } },
      }, tg);
    },
  },
  '06_쏠배감펭': {
    cell: [44, 50], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.4, 0.55, 0.75, 1][s];
      const rx = 13.5 * k, ry = 8.25 * k;
      const red = [0xe8a8a0, 0xd88a80, 0xc04a3c, 0xb8382c][s];
      const fins = (x, y) => {
        const n = [4, 6, 8, 8][s];
        for (let i = 0; i < n; i++) {
          const a = -2.2 + i * 0.12, len = ((26 + ((i * 5) % 3) * 4) * 0.375) * k * (s === 1 ? 1.25 : 1), bx = x - rx * 0.45 + i * rx * (0.9 / n), by = y - ry * 0.75, tip = [bx + Math.cos(a) * len * 0.45, by + Math.sin(a) * len];
          if (s >= 1 && i < n - 1) fill([[bx, by + 1], tip, [bx + rx * 0.13, by + 1]], s === 1 ? 0xf8e0d8 : 0xf4d8c8);
          bez([bx, by + 1], [bx - 1, by - len * 0.5], tip, 12).forEach(([px, py], q) => put(px, py, q % 3 < 1 ? red : 0xfff1e2));
        }
      };
      genericFish(cx, cy, {
        rx, ry, tailSize: 6 * k * 1.6, fork: false, alpha: s === 0 ? 0.55 : 1, larva: s === 0, snout: 0.75,
        tailCol: 0xffd8c8, eyeSize: [3, 4, 4, 5][s], iris: 0xc84030, eyeX: 0.55,
        bodyCol: (nx, ny, x) => { if (s === 0) return 0xfde8e0; const v = Math.sin((x * (s === 1 ? 0.6 : 0.9) + ny * 3) * 0.9); return v > (s === 1 ? 0.7 : 0.45) ? red : ny > 0.45 ? 0xfff6ec : 0xfff1e2; },
        fins,
        after: (x, y) => {
          if (s === 0) return;
          const m = [0, 3, 4, 4][s];
          for (let i = 0; i < m; i++) {
            const a = 0.9 + i * 0.32, bx = x + rx * 0.05, by = y + ry * 0.35, L = (s === 1 ? 1.25 : 1) * k, tip = [bx - Math.sin(a) * 34 * 0.375 * L, by + Math.cos(a) * 24 * 0.375 * L];
            fill([...bez([bx, by], [bx - Math.sin(a - 0.3) * 26 * 0.375 * L, by + Math.cos(a - 0.3) * 16 * 0.375 * L], tip), ...bez(tip, [bx - Math.sin(a + 0.3) * 14 * 0.375 * L, by + Math.cos(a + 0.3) * 14 * 0.375 * L], [bx + 1.5 * L, by])], 0xf4dccd);
            bez([bx, by], [bx - Math.sin(a) * 6 * L, by + Math.cos(a) * 4.5 * L], tip, 12).forEach(([px, py], q) => put(px, py, q % 3 < 1 ? red : 0xfff1e2));
          }
        },
      }, tg);
    },
  },
  '07_문어': {
    cell: [40, 40], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      const k = [0.4, 0.55, 0.75, 1][s];
      const c = [0xf0d8e0, 0xe8a8b8, 0xd06a84, 0xc8506e][s];
      const armLen = [0.45, 0.7, 0.9, 1][s];
      ALPHA = s === 0 ? 0.6 : 1; T = tg;
      for (let a = 0; a < 6; a++) {
        const bx = cx - 7 * k + a * 2.8 * k, by = cy + 3 * k, ang = -0.9 + a * 0.36, pts = [];
        for (let q = 0; q <= 14; q++) { const t = q / 14; pts.push([bx + Math.sin(ang) * t * 14 * k * armLen + Math.sin(t * 5 + a) * 2 * t * k, by + t * 14 * k * armLen - Math.max(0, t - 0.7) * 12 * k * armLen * (a % 2 ? 1 : -0.2)]); }
        pts.forEach(([px, py], q) => { const r = Math.max(0.6, (2.2 * (1 - q / pts.length) + 0.6) * k); fill(ell(px, py, r, r, 12), (x, y) => cel(c, 0.5 - (y - cy) / 40)); if (s >= 2 && q % 3 === 1) put(px + (a < 3 ? 1 : -1), py, 0xf3b8c8); });
      }
      const hr = s === 0 ? 1.3 : 1; // 유생은 머리가 크다
      fill(ell(cx - 2 * k, cy - 6 * k, 10 * k * hr, 9 * k * hr, 40), shade(cx - 2 * k, cy - 6 * k, 10 * k, 9 * k, (nx, ny, x, y) => ((x * 5 + y * 3) % (s === 0 ? 5 : 11) === 0 ? (s === 0 ? 0xc84040 : 0xe88aa0) : c)));
      outline(tg);
      T = tg + 1; ALPHA = 1;
      const ex = Math.round(cx + 5 * k), ey = Math.round(cy - 3 * k);
      if (s === 0) eye(ex, ey, 2, 0);
      else { for (let dx = -1; dx <= 2; dx++) put(ex + dx, ey, 0x0a0a0e); put(ex - 1, ey - 1, 0xe0b050); put(ex + 2, ey - 1, 0xe0b050); put(ex - 1, ey + 1, 0xe0b050); put(ex + 2, ey + 1, 0xe0b050); put(ex, ey - 1, 0xffffff); }
    },
  },
  '08_아귀': {
    cell: [52, 50], bg: [0x14365e, 0x050f22],
    draw(cx, cy, s, tg) {
      const k = [0.35, 0.5, 0.75, 1][s];
      const rx = 17 * k, ry = 12 * k;
      const c = [0xe0d0c0, 0x2a2420, 0x4a3c30, 0x6a5440][s];
      const belly = s >= 2 ? 0x8a7258 : sh(c, 1.15);
      ALPHA = s === 0 ? 0.55 : 1; T = tg;
      tail(cx - rx * 0.88, cy - ry * 0.05, 6.5 * k, sh(c, 0.85), false);
      if (s === 0) for (let i = 0; i < 3; i++) bez([cx - rx * 0.2 + i * 3 * k, cy - ry * 0.9], [cx - rx * 0.4 + i * 3 * k, cy - ry * 2.2], [cx - rx * 0.8 + i * 3 * k, cy - ry * 2.8], 10).forEach(([x, y]) => put(x, y, 0xf0e0d0));
      if (s >= 1) fill(bez([cx - rx * 0.55, cy - ry * 0.55], [cx - rx * 0.45, cy - ry * 1.15], [cx - rx * 0.2, cy - ry * 0.8]), sh(c, 0.9)); // 작은 등지느러미
      // 몸: 앞쪽 머리가 크고 뒤로 갈수록 가늘다. 아래턱이 위턱보다 앞으로 나온다(주걱턱)
      const body = [
        ...bez([cx - rx * 0.85, cy - ry * 0.2], [cx - rx * 0.2, cy - ry * 1.25], [cx + rx * 0.55, cy - ry * 0.85]),
        ...bez([cx + rx * 0.55, cy - ry * 0.85], [cx + rx * 0.95, cy - ry * 0.6], [cx + rx * 1.0, cy - ry * 0.05]),
        ...(s >= 1 ? [[cx + rx * 1.12, cy + ry * 0.12]] : []),
        ...bez([cx + rx * 1.08, cy + ry * 0.3], [cx + rx * 0.9, cy + ry * 0.95], [cx + rx * 0.1, cy + ry * 0.95]),
        ...bez([cx + rx * 0.1, cy + ry * 0.95], [cx - rx * 0.6, cy + ry * 0.8], [cx - rx * 0.85, cy + ry * 0.2]),
      ];
      fill(body, shade(cx, cy, rx, ry, (nx, ny, x, y) => (s >= 2 && (x * 3 + y * 7) % 9 === 0 ? sh(c, 1.25) : ny > 0.45 ? belly : c)));
      if (s === 0) guts(cx, cy, rx, ry);
      outline(tg, 0.5);
      T = tg + 1; ALPHA = 1;
      if (s >= 1) {
        // 다문 입: 위턱 선 + 아래턱에서 위로 솟은 송곳니
        const lip = bez([cx + rx * 1.06, cy + ry * 0.12], [cx + rx * 0.8, cy + ry * 0.3], [cx + rx * 0.42, cy + ry * 0.2], 12);
        lip.forEach(([x, y]) => put(x, y, 0x1a0e08));
        if (s >= 2) lip.forEach(([x, y], i) => { if (i % 3 === 1 && i < lip.length - 2) { put(x, y - 1, 0xf4f0e0); if (i % 6 === 1) put(x, y - 2, 0xf4f0e0); } });
        // 가슴지느러미
        fill(bez([cx - rx * 0.05, cy + ry * 0.35], [cx - rx * 0.35, cy + ry * 0.75], [cx - rx * 0.1, cy + ry * 0.7]), sh(c, 1.1));
        // 미끼: 이마에서 입 앞으로 휘어 나온 줄기 + 빛나는 끝
        const reach = [0, 0.55, 0.85, 1][s];
        const end = [cx + rx * (0.5 + 0.65 * reach), cy - ry * (0.95 + 0.55 * reach)];
        bez([cx + rx * 0.45, cy - ry * 0.9], [cx + rx * 0.55, cy - ry * (0.95 + 1.2 * reach)], end, 12).forEach(([x, y]) => put(x, y, sh(c, 1.35)));
        const lx = Math.round(end[0]), ly = Math.round(end[1]);
        if (s >= 2) { ALPHA = 0.45; fill(ell(lx, ly, 2.6, 2.6, 14), 0xd8f08a); ALPHA = 1; fill(ell(lx, ly, 1.3, 1.3, 10), 0xfff27a); put(lx, ly, 0xffffff); }
        else put(lx, ly, 0xd8d080);
      }
      eye(cx + rx * 0.6, cy - ry * 0.45, [2, 3, 3, 4][s], 0xd8c060);
    },
  },
  '09_개복치': {
    cell: [52, 84], bg: [0x2f7fa8, 0x14365e],
    draw(cx, cy, s, tg) {
      const k = [0.32, 0.5, 0.75, 1][s];
      const c = [0xd8dce8, 0xb8bccc, 0xa4a6b8, 0x9a9caa][s];
      ALPHA = 1; T = tg;
      if (s <= 2) {
        // 어린 개복치: 가시 돋친 공 → 동그란 몸(이전 시안 유지)
        const rx = 18 * k, ry = 15 * k;
        if (s <= 1) { const n = s === 0 ? 10 : 7, len = (s === 0 ? 0.7 : 0.4) * ry; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fill([[cx + Math.cos(a - 0.25) * rx * 0.9, cy + Math.sin(a - 0.25) * ry * 0.9], [cx + Math.cos(a) * (rx + len), cy + Math.sin(a) * (ry + len)], [cx + Math.cos(a + 0.25) * rx * 0.9, cy + Math.sin(a + 0.25) * ry * 0.9]], sh(c, 0.9)); } }
        else { fill([...bez([cx - rx * 0.35, cy - ry * 0.8], [cx - rx * 0.5, cy - ry * 1.4], [cx - rx * 0.2, cy - ry * 1.6]), ...bez([cx - rx * 0.2, cy - ry * 1.6], [cx + rx * 0.05, cy - ry * 1.2], [cx + rx * 0.05, cy - ry * 0.85])], sh(c, 0.9)); fill([...bez([cx - rx * 0.35, cy + ry * 0.8], [cx - rx * 0.5, cy + ry * 1.4], [cx - rx * 0.2, cy + ry * 1.6]), ...bez([cx - rx * 0.2, cy + ry * 1.6], [cx + rx * 0.05, cy + ry * 1.2], [cx + rx * 0.05, cy + ry * 0.85])], sh(c, 0.95)); }
        fill(ell(cx, cy, rx, ry, 48), shade(cx, cy, rx, ry, (nx, ny, x, y) => (ny > 0.3 ? 0xe4e4ee : (x + y) % 7 === 0 && s >= 2 ? sh(c, 0.9) : c)));
        hilite(cx, cy, rx, ry);
        outline(tg);
        T = tg + 1;
        eye(cx + rx * 0.5, cy - ry * 0.25, [3, 4, 5][s], 0x7a8090);
        return;
      }
      // 성체: 몸 뒤쪽이 잘린 듯 끝나는 납작한 몸. 위아래로 길고 뒤로 비스듬한 지느러미, 꼬리 대신 물결 모양 키부지느러미
      const rx = 19, ry = 17;
      const fin = (sign) => fill([
        ...bez([cx - rx * 0.28, cy + sign * ry * 0.78], [cx - rx * 0.4, cy + sign * ry * 1.7], [cx - rx * 0.82, cy + sign * ry * 2.15]),
        ...bez([cx - rx * 0.82, cy + sign * ry * 2.15], [cx - rx * 0.78, cy + sign * ry * 1.4], [cx - rx * 0.7, cy + sign * ry * 0.82]),
      ], (x, y) => cel(Math.round(x + y * 0.5) % 3 === 0 ? sh(c, 0.85) : sh(c, 0.95), 0.5));
      fin(-1); fin(1);
      // 키부지느러미: 몸 뒤 끝을 따라 물결 무늬
      const clavus = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = cy - ry * 0.85 + t * ry * 1.7; clavus.push([cx - rx * 0.78 - 2.5 - Math.abs(Math.sin(t * Math.PI * 5)) * 2.5, y]); }
      fill([[cx - rx * 0.72, cy - ry * 0.88], ...clavus, [cx - rx * 0.72, cy + ry * 0.88]], (x, y) => (Math.round(y) % 3 === 0 ? sh(c, 0.8) : mix(c, 0xffffff, 0.15)));
      // 몸통: 앞은 둥글고 등·배선은 거의 평평, 뒤는 세로로 끊긴다
      const body = [
        ...bez([cx - rx * 0.75, cy - ry * 0.9], [cx + rx * 0.2, cy - ry * 1.05], [cx + rx * 0.85, cy - ry * 0.45]),
        ...bez([cx + rx * 0.85, cy - ry * 0.45], [cx + rx * 1.08, cy - ry * 0.05], [cx + rx * 0.98, cy + ry * 0.25]),
        ...bez([cx + rx * 0.98, cy + ry * 0.25], [cx + rx * 0.7, cy + ry * 0.95], [cx - rx * 0.75, cy + ry * 0.9]),
      ];
      fill(body, shade(cx, cy, rx, ry, (nx, ny, x, y) => {
        const blotch = ((x * 13 + y * 7) % 23 === 0) || ((x * 5 + y * 17) % 29 === 0);
        if (ny > 0.35) return blotch ? 0xc8c8d2 : 0xdcdce6;
        return blotch ? mix(c, 0xffffff, 0.3) : c;
      }));
      for (let x = Math.round(cx - rx * 0.4); x < cx + rx * 0.4; x++) put(x, Math.round(cy - ry * 0.78 + Math.abs(x - cx) * 0.08), 0xffffff);
      outline(tg, 0.45);
      T = tg + 1;
      // 작은 가슴지느러미와 아가미 구멍
      ALPHA = 0.8; fill(bez([cx + rx * 0.2, cy - ry * 0.05], [cx - rx * 0.05, cy + ry * 0.12], [cx + rx * 0.18, cy + ry * 0.2]), sh(c, 0.9)); ALPHA = 1;
      put(cx + rx * 0.28, cy - ry * 0.02, 0x3a3a48); put(cx + rx * 0.28, cy + ry * 0.05, 0x3a3a48);
      eye(cx + rx * 0.62, cy - ry * 0.2, 4, 0x7a8090);
      // 부리 같은 작은 입
      put(cx + rx * 1.0, cy + ry * 0.08, 0x404050); put(cx + rx * 0.97, cy + ry * 0.12, 0x404050);
    },
  },
  '10_곰치': {
    cell: [80, 24], bg: [0x2f7fa8, 0x14365e],
    draw(cx, cy, s, tg) {
      T = tg;
      if (s === 0) {
        // 렙토세팔루스: 투명한 버들잎 모양 유생, 머리는 작고 몸은 납작하고 넓다
        ALPHA = 0.45;
        const L = 26, Hh = 6;
        const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push([cx - L / 2 + u * L, cy - Hh * Math.sin(Math.PI * Math.min(1, u * 1.1))]); }
        for (let i = 30; i >= 0; i--) { const u = i / 30; pts.push([cx - L / 2 + u * L, cy + Hh * Math.sin(Math.PI * Math.min(1, u * 1.1))]); }
        fill(pts, (x, y) => (Math.round(x) % 3 === 0 ? 0xe0eef4 : 0xf0f8fc));
        for (let x = cx - L / 2 + 2; x < cx + L / 2 - 2; x++) put(x, cy, 0xc8dce8, 0.7);
        outline(tg, 0.6, 0.4);
        T = tg + 1; ALPHA = 1;
        eye(cx + L / 2 - 2, cy - 1, 2, 0);
        return;
      }
      const k = [0, 0.6, 0.82, 1][s];
      const L = Math.round(70 * k), c = [0, 0xe8f0f0, 0xa8b468, 0x6f7d2e][s];
      ALPHA = s === 1 ? 0.5 : 1; // 실뱀장어처럼 아직 투명
      const pts = []; for (let i = 0; i <= L; i++) { const u = i / L; pts.push([cx - L / 2 + i, cy + Math.sin(u * Math.PI * 2.2) * 3 * k * (1 - u * 0.6)]); }
      const Hf = (u) => (u < 0.1 ? 1.5 + (u / 0.1) * 1.8 : u > 0.9 ? 3.3 - ((u - 0.9) / 0.1) * 0.8 : 3.3) * (s === 1 ? 0.6 : k);
      pts.forEach(([x, y], i) => {
        const u = i / L, h = Hf(u);
        for (let dy = -Math.ceil(h); dy <= Math.ceil(h); dy++) { const r = (dy + h) / (2 * h); const spot = s >= 2 && (Math.round(x) * 5 + dy * 3) % 7 === 0; put(x, y + dy, cel(spot ? sh(c, 0.6) : r > 0.65 ? mix(c, 0xffffff, 0.3) : c, 0.62 - (r * 2 - 1) * 0.45)); }
        if (s >= 2) put(x, y - Math.ceil(h) - 1, u > 0.15 ? sh(c, 1.1) : c);
      });
      outline(tg, 0.5);
      T = tg + 1; ALPHA = 1;
      const [hx, hy] = pts[L - 3];
      eye(hx - 2, hy - 1, [0, 3, 4, 4][s], 0xc8c050);
      if (s >= 2) { put(pts[L][0], pts[L][1] + 1, 0x2a1a10); put(pts[L - 1][0], pts[L - 1][1] + 1, 0x2a1a10); if (s === 3) put(pts[L - 1][0], pts[L - 1][1] + 2, 0xf4f0e0); }
    },
  },
  '11_참다랑어': {
    cell: [92, 36], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      const k = [0.3, 0.5, 0.75, 1][s];
      const rx = 32 * k, ry = 10 * k * (s === 0 ? 1.3 : 1); // 유생은 머리가 크다
      genericFish(cx, cy, {
        rx, ry, tailSize: 13 * k, fork: s >= 1, alpha: s === 0 ? 0.5 : 1, larva: s === 0, snout: s === 0 ? 0.45 : 0.62,
        tailCol: s === 0 ? 0xdae6ee : 0x1f3d70, eyeSize: [3, 4, 5, 5][s], iris: 0x6a7a90,
        bodyCol: (nx, ny, x) => {
          if (s === 0) return 0xe4eef4;
          if (ny > 0.05) return 0xdfe5ee;
          const back = ny > -0.15 ? 0x3a6ea0 : 0x1f3d70;
          if (s === 1) return Math.round(x) % 3 === 0 ? 0xd0dae6 : 0x4a80b0; // 어린 참다랑어의 세로 은빛 줄
          if (s === 2) return Math.round(x) % 4 === 0 && ny > -0.5 ? 0x9ab4cc : back;
          return back;
        },
        fins: s === 0 ? null : (x, y, rx2, ry2) => {
          finPoly(bez([x - rx2 * 0.15, y - ry2 * 0.85], [x - rx2 * 0.05, y - ry2 * 1.9], [x + rx2 * 0.12, y - ry2 * 0.85]), 0x1f3d70);
          if (s >= 2) { finPoly(bez([x - rx2 * 0.42, y - ry2 * 0.7], [x - rx2 * 0.38, y - ry2 * 1.5], [x - rx2 * 0.28, y - ry2 * 0.78]), 0xe0b030); finPoly(bez([x - rx2 * 0.42, y + ry2 * 0.7], [x - rx2 * 0.38, y + ry2 * 1.4], [x - rx2 * 0.28, y + ry2 * 0.72]), 0xe0b030); }
        },
        after: (x, y, rx2, ry2) => { if (s < 2) return; for (let i = 0; i < 6; i++) { put(x - rx2 * 0.5 - i * 2.4 * k, y - ry2 * 0.55 + i * 0.5, 0xf2c94c); put(x - rx2 * 0.5 - i * 2.4 * k, y + ry2 * 0.52 - i * 0.5, 0xf2c94c); } },
      }, tg);
    },
  },
  '12_청상아리': {
    cell: [110, 52], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      const k = [0.45, 0.6, 0.8, 1][s];
      const rx = 28 * k, ry = 8.6 * k * [1.12, 1.07, 1.02, 1][s];
      const back = [0x6a8cbf, 0x5a7fb4, 0x4a6fa8, 0x3a5f9a][s]; // 남색 금속빛(어릴수록 연함)
      const belly = 0xf2f6f8;
      ALPHA = 1; T = tg;
      // 초승달 꼬리(위아래 거의 같은 길이) + 꼬리자루
      const tx = cx - rx * 0.92;
      fill([[tx + 2, cy - ry * 0.35], [tx - rx * 0.16, cy - ry * 1.3], [tx - rx * 0.34, cy - ry * 2.4], [tx - rx * 0.24, cy - ry * 1.15], [tx - rx * 0.15, cy],
        [tx - rx * 0.23, cy + ry * 1.05], [tx - rx * 0.31, cy + ry * 2.0], [tx - rx * 0.14, cy + ry * 1.1], [tx + 2, cy + ry * 0.35]],
        (x, y) => cel(back, 0.55 - (y - cy) / (ry * 6)));
      // 큰 등지느러미: 뒤로 휘어 끝이 뾰족
      fill([...bez([cx - rx * 0.28, cy - ry * 0.85], [cx - rx * 0.2, cy - ry * 1.8], [cx - rx * 0.32, cy - ry * 2.6]), ...bez([cx - rx * 0.32, cy - ry * 2.6], [cx - rx * 0.02, cy - ry * 1.6], [cx + rx * 0.12, cy - ry * 0.9])], (x, y) => cel(back, 0.6 - (y - cy) / (ry * 8)));
      // 작은 2번째 등지느러미·뒷지느러미
      fill([[cx - rx * 0.72, cy - ry * 0.6], [cx - rx * 0.78, cy - ry * 1.15], [cx - rx * 0.64, cy - ry * 0.65]], back);
      fill([[cx - rx * 0.66, cy + ry * 0.6], [cx - rx * 0.72, cy + ry * 1.05], [cx - rx * 0.58, cy + ry * 0.62]], sh(back, 1.1));
      // 낫 모양 가슴지느러미(앞쪽, 아래로 길게)
      fill([[cx + rx * 0.32, cy + ry * 0.35], [cx + rx * 0.12, cy + ry * 1.3], [cx - rx * 0.1, cy + ry * 2.3], [cx - rx * 0.01, cy + ry * 1.3], [cx + rx * 0.14, cy + ry * 0.65]], (x, y) => cel(back, 0.6 - (y - cy) / (ry * 5)));
      // 몸: 원뿔 주둥이, 앞쪽이 두껍고 뒤로 매끈하게 가늘어짐
      const body = []; const bot = [];
      for (let i = 0; i <= 50; i++) {
        const u = -1 + i / 25;
        let h = ry * Math.sqrt(Math.max(0, 1 - u * u));
        if (u < 0) h *= 1 + u * 0.62; // 꼬리 쪽으로 가늘게
        if (u > 0.45) h *= 1 - Math.pow((u - 0.45) / 0.55, 1.6) * 0.85; // 뾰족한 원뿔 주둥이
        body.push([cx + u * rx, cy - h]);
        bot.unshift([cx + u * rx, cy + h * (u > 0.4 ? 0.8 : 0.95)]);
      }
      fill([...body, ...bot], (x, y) => {
        const u = (x - cx) / rx, line = cy + ry * (0.05 + Math.sin(u * 5) * 0.08);
        const top = y < line;
        const l = 0.62 - ((y - cy) / ry) * 0.45 + u * 0.1;
        return cel(top ? back : belly, top ? l : l + 0.2);
      });
      // 등의 금속빛 반사 줄
      for (let x = Math.round(cx - rx * 0.5); x < cx + rx * 0.35; x++) put(x, Math.round(cy - ry * 0.62 + Math.abs(x - cx) * 0.06), mix(back, 0xffffff, 0.55));
      outline(tg, 0.4);
      T = tg + 1;
      // 아가미 5줄
      const gn = s >= 2 ? 4 : 3; for (let g = 0; g < gn; g++) { const gx = Math.round(cx + rx * 0.36) - g * 2; bez([gx, cy - ry * 0.28], [gx - 1, cy + ry * 0.02], [gx, cy + ry * 0.32], 6).forEach(([x, y]) => put(x, y, sh(back, 0.6))); }
      // 아래턱 선과 이빨(성장기부터)
      const jaw = bez([cx + rx * 0.84, cy + ry * 0.22], [cx + rx * 0.72, cy + ry * 0.42], [cx + rx * 0.56, cy + ry * 0.4], 10);
      jaw.forEach(([x, y]) => put(x, y, 0x1a1e28));
      if (s >= 2) jaw.forEach(([x, y], i) => { if (i % 2 === 0 && i > 0 && i < jaw.length - 1) put(x, y + 1, 0xffffff); });
      // 눈: 검은 눈 + 작은 반짝이, 위에 눈썹 그늘
      const ex = Math.round(cx + rx * 0.62), ey = Math.round(cy - ry * 0.18);
      for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) put(ex + dx, ey + dy, 0x08080c);
      put(ex + 1, ey, 0xd8e0e8);
      for (let dx = -1; dx <= 2; dx++) put(ex + dx, ey - 1 - (dx >= 1 ? 1 : 0), sh(back, 0.5));
      put(cx + rx * 0.9, cy - ry * 0.02, 0x1a1e28); // 콧구멍
    },
  },
  // ── 아래 5종(2026-12 추가): 실제 성장 과정에 맞춘 4단계 ──
  // 대왕쥐가오리: 새끼 한 마리를 낳는 종이라 갓 태어나도 어미를 닮은 작은 쥐가오리(태어날 때 폭 약 1.2m, 다 크면 7m까지).
  // 위에서 비스듬히 본 모습: 뒤로 젖혀진 긴 날개(가슴지느러미), 머리 앞의 두 뿔(머리지느러미)과 그 사이 넓은 입, 등의 흰 어깨 무늬, 짧은 꼬리.
  // 색은 사용자 결정으로 파란색(실제 등은 거의 검정). 어릴수록 옅고, 어깨 무늬는 유아기부터 또렷해진다
  '13_대왕쥐가오리': {
    cell: [60, 56], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      const k = [0.42, 0.58, 0.78, 1][s];
      const rx = 15 * k, sy = 24 * k; // rx = 몸 앞뒤 반길이, sy = 날개 반폭
      const bx = cx + rx * 0.15, by = cy + sy * 0.12; // 먼 날개(위)가 원근으로 짧아서 아래로 조금 내린다
      const c = [0x6a9ae0, 0x4a84d4, 0x3570c4, 0x285fb4][s];
      const belly = 0xeef3f8;
      ALPHA = 1; T = tg;
      // 짧은 꼬리
      bez([bx - rx * 0.7, by], [bx - rx * 1.1, by + 1], [bx - rx * 1.5, by + 0.5], 12).forEach(([x, y]) => put(x, y, sh(c, 0.7)));
      // 배지느러미(꼬리 밑동 양옆 작은 잎)
      fill(ell(bx - rx * 0.62, by - sy * 0.06, Math.max(1, rx * 0.12), Math.max(1, sy * 0.06), 10), sh(c, 0.85));
      fill(ell(bx - rx * 0.62, by + sy * 0.08, Math.max(1, rx * 0.12), Math.max(1, sy * 0.07), 10), sh(c, 0.85));
      // 몸과 날개: 머리(오른쪽) → 먼 날개 끝(위, 뒤로 젖힘) → 꼬리 밑동 → 가까운 날개 끝(아래) → 머리
      const body = [
        [bx + rx * 0.95, by - sy * 0.1],
        ...bez([bx + rx * 0.7, by - sy * 0.18], [bx + rx * 0.35, by - sy * 0.62], [bx - rx * 0.25, by - sy * 0.75]),
        ...bez([bx - rx * 0.25, by - sy * 0.75], [bx - rx * 0.2, by - sy * 0.35], [bx - rx * 0.7, by - sy * 0.08]),
        [bx - rx * 0.78, by],
        ...bez([bx - rx * 0.7, by + sy * 0.1], [bx - rx * 0.2, by + sy * 0.45], [bx - rx * 0.3, by + sy]),
        ...bez([bx - rx * 0.3, by + sy], [bx + rx * 0.35, by + sy * 0.8], [bx + rx * 0.7, by + sy * 0.2]),
        [bx + rx * 0.95, by + sy * 0.1],
      ];
      fill(body, (x, y) => {
        const ny = (y - by) / sy;
        return cel(c, 0.66 - Math.abs(ny) * 0.5 + (x - bx) / (rx * 6));
      });
      // 머리 앞 두 뿔(머리지느러미): 어릴 땐 돌돌 말려 짧다
      const horn = [0.25, 0.32, 0.38, 0.42][s];
      for (const side of [-1, 1]) fill([[bx + rx * 0.82, by + side * sy * 0.05], [bx + rx * (0.9 + horn), by + side * sy * 0.13], [bx + rx * 0.82, by + side * sy * 0.19]], sh(c, 0.8));
      // 흰 어깨 무늬(등의 양쪽, 날개 뿌리에서 뒤로 뾰족한 삼각형)
      if (s >= 1) for (const side of [-1, 1]) fill([[bx + rx * 0.35, by + side * sy * 0.14], [bx - rx * 0.15, by + side * sy * 0.36], [bx - rx * 0.05, by + side * sy * 0.16]], mix(c, 0xffffff, s === 1 ? 0.45 : 0.7));
      // 등 가운데 줄
      for (let x = Math.round(bx - rx * 0.6); x < bx + rx * 0.6; x++) put(x, Math.round(by), mix(c, 0xffffff, 0.18));
      // 가까운 날개 뒤쪽 가장자리로 흰 배가 한 줄 보인다
      if (s >= 1) bez([bx - rx * 0.7, by + sy * 0.1], [bx - rx * 0.2, by + sy * 0.45], [bx - rx * 0.3, by + sy], 24).forEach(([x, y], i) => { if (i > 12) put(x + 1, y, mix(c, belly, 0.55)); });
      outline(tg, 0.5);
      T = tg + 1;
      // 넓은 입(두 뿔 사이)과 뿔 밑동 양쪽의 눈
      if (s >= 1) for (let dy = -1; dy <= 1; dy++) put(bx + rx * 0.97, by + dy, 0x101c30);
      for (const side of [-1, 1]) { const ex = Math.round(bx + rx * 0.78), ey = Math.round(by + side * sy * 0.2); put(ex, ey, 0x0a0a0e); put(ex + 1, ey, 0x0a0a0e); put(ex, ey - 1, 0xffffff); }
    },
  },
  // 넙치(광어): 알에서 나온 치어는 보통 물고기처럼 똑바로 헤엄치는 투명한 아기(긴 등지느러미 가시 하나). 자라면서 오른쪽 눈이 머리 위를 넘어오고,
  // 다 자라면 바닥에 납작 엎드린다(위에서 비스듬히 본 모습: 둘레를 감싼 지느러미, 한쪽 면에 모인 두 눈, 큰 입). 머리가 오른쪽이면 등 쪽이 화면 앞(좌광우도)
  '14_넙치': {
    cell: [56, 34], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      if (s <= 1) {
        const rx = s === 0 ? 7 : 11, ry = s === 0 ? 3.2 : 6;
        genericFish(cx, cy, {
          rx, ry, tailSize: s === 0 ? 3 : 4.5, fork: false, alpha: s === 0 ? 0.5 : 0.8, larva: s === 0, snout: 0.7,
          tailCol: s === 0 ? 0xe8eef2 : 0xd8c8ac, eyeSize: 3, iris: 0x9a8a70,
          bodyCol: (nx, ny, x, y) => (s === 0 ? 0xf0f4f6 : (x * 3 + y * 5) % 7 === 0 ? 0x9a7a58 : 0xe4d6bc),
          fins: (x, y, rx2, ry2) => {
            // 위아래로 길게 이어진 지느러미(치어는 막 모양)
            const a = ALPHA; ALPHA = s === 0 ? 0.3 : 0.6;
            fill([[x - rx2 * 0.75, y - ry2 * 0.7], [x - rx2 * 0.6, y - ry2 * 1.35], [x + rx2 * 0.4, y - ry2 * 1.3], [x + rx2 * 0.55, y - ry2 * 0.8]], s === 0 ? 0xe8f0f4 : 0xcab896);
            fill([[x - rx2 * 0.75, y + ry2 * 0.7], [x - rx2 * 0.6, y + ry2 * 1.3], [x + rx2 * 0.15, y + ry2 * 1.25], [x + rx2 * 0.25, y + ry2 * 0.8]], s === 0 ? 0xe8f0f4 : 0xcab896);
            ALPHA = a;
          },
          after: (x, y, rx2, ry2) => {
            // 치어의 길게 솟은 등지느러미 가시
            bez([x + rx2 * 0.35, y - ry2], [x + rx2 * 0.4, y - ry2 * 2.2], [x + rx2 * 0.1, y - ry2 * (s === 0 ? 3.2 : 2.2)], 10).forEach(([px, py]) => put(px, py, 0xe0c8a0, 1));
            if (s === 0) for (let i = 0; i < 3; i++) put(x - rx2 * 0.3 + i * 3, y + ry2 * 0.55, 0x5a4030, 1); // 검은 색소점
            else eye(x + rx2 * 0.52, y - ry2 * 0.95, 2, 0); // 머리 위로 넘어오는 중인 반대쪽 눈
          },
        }, tg);
        return;
      }
      const k = s === 2 ? 0.75 : 1;
      const rx = 20 * k, ry = 8 * k;
      const c = s === 2 ? 0x9a7c5a : 0x7a5e40;
      ALPHA = 1; T = tg;
      // 둥근 꼬리지느러미
      fill(ell(cx - rx * 1.02, cy, rx * 0.2, ry * 0.6, 20), (x, y) => (Math.round(y) % 2 ? sh(c, 0.82) : sh(c, 0.92)));
      // 몸 둘레를 감싼 등·뒷지느러미(머리 앞쪽은 없음)
      fill(ell(cx - rx * 0.08, cy, rx * 0.95, ry * 1.28, 48), (x) => (Math.round(x) % 2 ? sh(c, 0.78) : sh(c, 0.88)));
      // 몸: 얼룩무늬 + 흰 점(어른이 더 많다)
      fill(ell(cx, cy, rx * 0.92, ry * 0.95, 48), shade(cx, cy, rx, ry, (nx, ny, x, y) => {
        if ((x * 7 + y * 13) % 17 === 0 || (x * 5 + y * 3) % 19 === 0) return sh(c, 0.62);
        if ((x * 11 + y * 5) % (s === 3 ? 15 : 23) === 0) return mix(c, 0xffffff, 0.55);
        return c;
      }));
      // 가슴지느러미 위로 둥글게 휜 옆줄
      bez([cx - rx * 0.75, cy - ry * 0.05], [cx + rx * 0.15, cy - ry * 0.75], [cx + rx * 0.5, cy - ry * 0.2], 20).forEach(([x, y]) => put(x, y, mix(c, 0xffffff, 0.2)));
      outline(tg, 0.5);
      T = tg + 1;
      // 큰 입(화면 앞쪽으로 내려감)과 이빨
      const jaw = bez([cx + rx * 0.92, cy + ry * 0.05], [cx + rx * 0.85, cy + ry * 0.5], [cx + rx * 0.6, cy + ry * 0.55], 10);
      jaw.forEach(([x, y], i) => { put(x, y, 0x2a1a10); if (s === 3 && i % 3 === 1) put(x - 1, y, 0xf4f0e0); });
      // 한쪽 면에 모인 두 눈(머리가 오른쪽이면 등 쪽 = 화면 앞이라 아래쪽에)
      eye(cx + rx * 0.62, cy + ry * 0.08, 3, 0xc8a050);
      eye(cx + rx * 0.5, cy + ry * 0.48, 3, 0xc8a050);
    },
  },
  // 붕장어(바다 장어): 투명한 버들잎 유생(배 쪽에 점이 줄지어 있음) → 몸이 줄며 투명한 실장어 → 옆줄에 흰 점이 줄지은 회갈색 장어. 곰치와 달리 가슴지느러미가 있고 무늬가 없다
  '15_붕장어': {
    cell: [76, 24], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      T = tg;
      if (s === 0) {
        ALPHA = 0.45;
        const L = 24, Hh = 5.5;
        const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push([cx - L / 2 + u * L, cy - Hh * Math.sin(Math.PI * Math.min(1, u * 1.1))]); }
        for (let i = 30; i >= 0; i--) { const u = i / 30; pts.push([cx - L / 2 + u * L, cy + Hh * Math.sin(Math.PI * Math.min(1, u * 1.1))]); }
        fill(pts, (x) => (Math.round(x) % 3 === 0 ? 0xe0eef4 : 0xf0f8fc));
        outline(tg, 0.6, 0.4);
        T = tg + 1; ALPHA = 1;
        for (let x = cx - L / 2 + 3; x < cx + L / 2 - 4; x += 3) put(x, cy + Hh * Math.sin(Math.PI * Math.min(1, ((x - cx + L / 2) / L) * 1.1)) - 1, 0x4a4a5a, 0.85); // 배 쪽 점 줄
        eye(cx + L / 2 - 2, cy - 1, 2, 0);
        return;
      }
      const k = [0, 0.6, 0.82, 1][s];
      const L = Math.round(62 * k), c = [0, 0xe8f0f0, 0xb8b2a0, 0x8a7e66][s];
      ALPHA = s === 1 ? 0.5 : 1; // 실장어는 아직 투명
      const pts = []; for (let i = 0; i <= L; i++) { const u = i / L; pts.push([cx - L / 2 + i, cy + Math.sin(u * Math.PI * 2.2) * 2.5 * k * (1 - u * 0.6)]); }
      const Hf = (u) => (u < 0.1 ? 1.2 + (u / 0.1) * 1.6 : u > 0.9 ? 2.8 - ((u - 0.9) / 0.1) * 0.7 : 2.8) * (s === 1 ? 0.6 : k);
      pts.forEach(([x, y], i) => {
        const u = i / L, h = Hf(u);
        for (let dy = -Math.ceil(h); dy <= Math.ceil(h); dy++) { const r = (dy + h) / (2 * h); put(x, y + dy, cel(r > 0.6 ? mix(c, 0xffffff, 0.45) : c, 0.62 - (r * 2 - 1) * 0.45)); }
        if (s >= 2 && u > 0.22 && u < 0.97) put(x, y - Math.ceil(h) - 1, u % 0.02 < 0.01 ? sh(c, 0.5) : sh(c, 0.75)); // 가장자리가 검은 등지느러미
      });
      outline(tg, 0.5);
      T = tg + 1; ALPHA = 1;
      // 옆줄의 점 줄: 실장어는 검은 점, 커서는 흰 점
      for (let i = Math.round(L * 0.15); i < L * 0.85; i += 3) { const [x, y] = pts[i]; put(x, y - 1, s === 1 ? 0x5a6070 : 0xf4f4ec); }
      const [hx, hy] = pts[L - 4];
      // 가슴지느러미(곰치엔 없음)
      if (s >= 2) fill(ell(hx - 4, hy + 2, 1.6, 1.2, 10), sh(c, 0.9));
      eye(hx, hy - 1, [0, 3, 4, 4][s], 0xb8c070);
      if (s >= 2) { put(pts[L][0], pts[L][1] + 1, 0x2a1a10); put(pts[L - 1][0], pts[L - 1][1] + 1, 0x2a1a10); }
    },
  },
  // 조피볼락(우럭): 새끼를 낳는 종이라 투명한 아기로 태어난다(커다란 눈·노란 기름방울) → 떠다니는 해초 아래 사는 갈색 얼룩 치어 →
  // 다 크면 짙은 회흑색 몸, 눈 뒤로 비스듬한 검은 띠, 가시 돋친 등지느러미, 아래턱이 나온 큰 입
  '16_조피볼락': {
    cell: [52, 34], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      if (s <= 1) {
        const rx = s === 0 ? 7.5 : 10, ry = s === 0 ? 3.5 : 4.6;
        genericFish(cx, cy, {
          rx, ry, tailSize: s === 0 ? 3 : 4, fork: false, alpha: s === 0 ? 0.5 : 0.85, larva: s === 0, snout: 0.72,
          tailCol: s === 0 ? 0xe4ecf0 : 0x9a8a70, eyeSize: s === 0 ? 3 : 4, iris: 0x707880,
          bodyCol: (nx, ny, x, y) => (s === 0 ? 0xeef4f6 : (x * 5 + y * 7) % 6 === 0 ? 0x5a4a3a : ny > 0.4 ? 0xd8ccb4 : 0xb8a88a),
          fins: s === 0 ? null : (x, y, rx2, ry2) => finPoly([[x - rx2 * 0.5, y - ry2 * 0.8], [x - rx2 * 0.3, y - ry2 * 1.6], [x, y - ry2 * 1.4], [x + rx2 * 0.3, y - ry2 * 1.5], [x + rx2 * 0.4, y - ry2 * 0.8]], 0x8a7a60),
          after: (x, y, rx2, ry2) => {
            if (s !== 0) return;
            for (let i = 0; i < 4; i++) put(x - rx2 * 0.35 + i * 2, y - ry2 * 0.2, 0x4a3a30, 1); // 배 위 검은 색소점
            put(x + rx2 * 0.15, y + ry2 * 0.35, 0xf0d060, 1); // 노란 기름방울
          },
        }, tg);
        return;
      }
      const k = s === 2 ? 0.75 : 1;
      const rx = 17 * k, ry = 7.8 * k;
      const base = s === 2 ? 0x7a7468 : 0x4a4844, belly = s === 2 ? 0xb8b4a4 : 0x8a8a80;
      genericFish(cx, cy, {
        rx, ry, tailSize: 6 * k, fork: false, snout: 0.75, tailCol: sh(base, 0.85), eyeSize: s === 2 ? 4 : 5, iris: 0x9aa090, eyeX: 0.6,
        bodyCol: (nx, ny, x) => {
          if (ny > 0.45) return belly;
          const band = Math.sin(x * 0.45) > (s === 2 ? 0.55 : 0.75); // 몸의 어두운 세로 얼룩(어릴 때 더 뚜렷)
          return band ? sh(base, 0.7) : (x * 3) % 7 === 0 ? sh(base, 1.15) : base;
        },
        fins: (x, y, rx2, ry2) => {
          // 가시 돋친 등지느러미(앞쪽은 톱니, 뒤쪽은 부드럽게 둥글다)
          const top = []; const n = 10;
          for (let i = 0; i <= n; i++) top.push([x - rx2 * 0.45 + i * (rx2 * 0.62 / n), y - ry2 * (i % 2 ? 1.25 : 1.75 - i * 0.03)]);
          finPoly([[x - rx2 * 0.48, y - ry2 * 0.8], ...top, [x + rx2 * 0.2, y - ry2 * 0.85]], sh(base, 0.85));
          top.forEach(([px, py], i) => { if (i % 2 === 0) put(px, py, mix(base, 0xffffff, 0.35)); }); // 가시 끝
          finPoly(bez([x - rx2 * 0.75, y - ry2 * 0.6], [x - rx2 * 0.6, y - ry2 * 1.3], [x - rx2 * 0.4, y - ry2 * 0.8]), sh(base, 0.9));
          finPoly(bez([x - rx2 * 0.55, y + ry2 * 0.7], [x - rx2 * 0.45, y + ry2 * 1.35], [x - rx2 * 0.25, y + ry2 * 0.75]), sh(base, 0.9));
        },
        after: (x, y, rx2, ry2) => {
          // 눈 뒤로 비스듬히 내려가는 검은 띠 2줄
          const dark = s === 2 ? 0x2e2a24 : 0x16140f;
          bez([x + rx2 * 0.55, y - ry2 * 0.05], [x + rx2 * 0.42, y + ry2 * 0.2], [x + rx2 * 0.3, y + ry2 * 0.4], 8).forEach(([px, py]) => put(px, py, dark));
          bez([x + rx2 * 0.5, y - ry2 * 0.4], [x + rx2 * 0.35, y - ry2 * 0.3], [x + rx2 * 0.2, y - ry2 * 0.05], 8).forEach(([px, py]) => put(px, py, dark));
          // 큰 가슴지느러미
          finPoly([[x + rx2 * 0.2, y + ry2 * 0.05], [x - rx2 * 0.1, y + ry2 * 0.2], [x - rx2 * 0.12, y + ry2 * 0.55], [x + rx2 * 0.18, y + ry2 * 0.4]], sh(base, 1.2));
          // 아래턱이 위턱보다 나온다
          put(x + rx2 * 1.0, y + ry2 * 0.32, sh(base, 0.8)); put(x + rx2 * 0.98, y + ry2 * 0.4, sh(base, 0.8));
          if (s === 3) for (let i = 0; i < 3; i++) put(x + rx2 * (0.45 + i * 0.12), y - ry2 * 0.92 + i * 0.4, mix(base, 0xffffff, 0.4)); // 머리 가시
        },
      }, tg);
    },
  },
  // 살오징어: 갓 깬 아기는 몸이 통통한 투명 유생, 두 촉완이 하나로 붙은 코끼리 코 같은 관(주둥이)이 있다 → 관이 둘로 갈라지고 몸이 길어짐 →
  // 다 크면 길쭉한 몸통 끝에 마름모 지느러미, 붉은 갈색 색소 점, 등의 짙은 줄. 몸통 쪽으로 헤엄치므로 몸통 끝(지느러미)이 오른쪽
  '17_살오징어': {
    cell: [60, 30], bg: [0x2f7fa8, 0x14365e],
    draw(cx, cy, s, tg) {
      const ML = [9, 15, 21, 27][s], MH = [3.6, 3.0, 3.4, 4.0][s];
      const mx0 = cx - ML * 0.15, mx1 = mx0 + ML; // 몸통 앞(목) ~ 끝
      const hl = [3, 4, 5, 6][s]; // 머리 길이
      const armLen = [2.5, 6, 9, 12][s];
      const c = [0xf4e4dc, 0xf0d4c4, 0xe8b8a0, 0xd8906c][s];
      const dot = s === 0 ? 0xc85a4a : 0xa8423a;
      ALPHA = [0.55, 0.75, 1, 1][s]; T = tg;
      // 다리 8개(보이는 쪽 4개) + 긴 촉완 2개. 유생은 촉완이 붙은 관 하나
      const ax = mx0 - hl;
      for (let i = 0; i < 4; i++) {
        const oy = (i - 1.5) * (s === 0 ? 0.8 : 1.1), len = armLen * (1 - i * 0.08);
        bez([ax, cy + oy], [ax - len * 0.5, cy + oy * 1.6 + (i % 2 ? 1 : -1)], [ax - len, cy + oy * 2.2], 12).forEach(([x, y], q) => { put(x, y, q % 4 === 1 ? dot : c); if (s === 3 && q < 6) put(x, y + 1, sh(c, 0.85)); });
      }
      if (s === 0) bez([ax, cy - 0.5], [ax - 3, cy - 1.5], [ax - 6, cy - 0.5], 10).forEach(([x, y]) => put(x, y, mix(c, 0xd89080, 0.5))); // 촉완이 붙은 관(주둥이)
      else for (const side of [-1, 1]) {
        const tl = armLen * 1.5;
        const pts = bez([ax, cy + side * 0.6], [ax - tl * 0.5, cy + side * 2.5], [ax - tl, cy + side * 1.5], 16);
        pts.forEach(([x, y]) => put(x, y, c));
        const [ex, ey] = pts[pts.length - 1]; fill(ell(ex, ey, 1.3, 0.9, 10), dot); // 촉완 끝의 빨판 곤봉
      }
      // 머리
      fill(ell(mx0 - hl / 2, cy, hl / 2 + 0.6, MH * 0.85, 20), (x, y) => cel((x * 7 + y * 11) % 9 === 0 ? dot : c, 0.62 - (y - cy) / (MH * 2)));
      // 몸통: 목에서 끝으로 가늘어진다(유생은 통통한 통 모양)
      const top = [], bot = [];
      for (let i = 0; i <= 30; i++) { const u = i / 30; const h = MH * (s === 0 ? 1 - Math.pow(u, 4) * 0.8 : 1 - Math.pow(u, 2.2) * 0.92); top.push([mx0 + u * ML, cy - h]); bot.unshift([mx0 + u * ML, cy + h]); }
      fill([...top, ...bot], (x, y) => {
        if (s >= 2 && y < cy - MH * 0.55) return 0x8a3a2a; // 등의 짙은 줄
        return cel((x * 7 + y * 11) % (s === 0 ? 13 : 9) === 0 ? dot : c, 0.62 - (y - cy) / (MH * 2));
      });
      // 끝의 지느러미: 유생은 작은 귀 모양, 크면 마름모
      const fl = s === 0 ? 3 : ML * 0.38, fw = s === 0 ? 1.4 : 1.9;
      for (const side of [-1, 1]) fill([[mx1 - fl, cy + side * MH * 0.2], [mx1 - fl * 0.45, cy + side * MH * fw], [mx1 + 1, cy]], (x) => (Math.round(x) % 2 ? sh(c, 0.92) : c));
      outline(tg, 0.55);
      T = tg + 1; ALPHA = 1;
      // 큰 눈(은빛 테두리 + 검은 눈동자)
      const ex = Math.round(mx0 - hl * 0.45), ey = Math.round(cy - MH * 0.15);
      if (s <= 1) { put(ex, ey, 0x0a0a0e); put(ex + 1, ey, 0x0a0a0e); put(ex, ey - 1, 0xffffff); }
      else eye(ex, ey, s === 2 ? 3 : 4, 0x8a90a0);
    },
  },
  // 돌돔: 투명한 아기 → 떠다니는 해초 아래 사는 누런빛 치어(검은 세로 띠 7개) → 밝은 푸른 회색 몸에 아주 또렷한 검은 띠 7개(앞 4개는 넓고 뒤 3개는 좁음) →
  // 다 크면 몸이 회색빛으로 바뀌고 띠가 조금 흐려진다(사용자 결정: 띠가 또렷해야 돌돔 같음). 조개·성게를 깨 먹는 새 부리 같은 이빨
  '18_돌돔': {
    cell: [54, 40], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      if (s === 0) {
        genericFish(cx, cy, {
          rx: 7, ry: 3.6, tailSize: 3, fork: false, alpha: 0.5, larva: true, snout: 0.72,
          tailCol: 0xe4ecf0, eyeSize: 3, iris: 0x708090, bodyCol: () => 0xeef4f6,
          after: (x, y, rx2, ry2) => { for (let i = 0; i < 3; i++) put(x - rx2 * 0.4 + i * 2.5, y - ry2 * 0.15, 0x4a3a30, 1); }, // 검은 색소점
        }, tg);
        return;
      }
      const k = [0, 0.55, 0.78, 1][s];
      const rx = 17 * k, ry = 10.5 * k; // 몸이 위아래로 높다(띠 7개가 또렷이 들어갈 만큼)
      const base = [0, 0xe0cc80, 0xc4d2de, 0xa4aab0][s]; // 치어 누런빛 → 밝은 푸른 회색 → 회색(띠가 잘 보이게 바탕을 밝게)
      const bar = [0, 0x16140f, 0x101216, 0x50565e][s]; // 어릴 땐 새까맣게, 다 크면 조금 흐려진 회흑색
      // 띠 7개(머리 쪽부터): 첫 띠는 눈을 지나고, 앞 4개는 띠와 틈 너비가 비슷, 뒤 3개는 좁다. [가운데 nx, 반너비]
      const bars = [[0.58, 0.06], [0.36, 0.06], [0.14, 0.06], [-0.08, 0.06], [-0.3, 0.05], [-0.48, 0.05], [-0.66, 0.05]];
      genericFish(cx, cy, {
        rx, ry, tailSize: 6 * k, fork: false, snout: 0.7, alpha: s === 1 ? 0.9 : 1,
        tailCol: sh(base, 0.85), eyeSize: s === 1 ? 4 : 5, iris: 0x9aa0a8, eyeX: 0.58,
        bodyCol: (nx, ny) => {
          for (const [at, w] of bars) if (Math.abs(nx - at - ny * 0.05) < w) return bar;
          return ny > 0.5 ? mix(base, 0xffffff, 0.25) : base;
        },
        fins: (x, y, rx2, ry2) => {
          // 등지느러미가 길게 이어진다(앞은 가시, 뒤는 부드럽게 높아짐), 뒷지느러미도 높다
          finPoly([[x - rx2 * 0.6, y - ry2 * 0.7], [x - rx2 * 0.45, y - ry2 * 1.45], [x - rx2 * 0.1, y - ry2 * 1.25], [x + rx2 * 0.25, y - ry2 * 1.2], [x + rx2 * 0.4, y - ry2 * 0.8]], sh(base, 0.8));
          finPoly([[x - rx2 * 0.6, y + ry2 * 0.6], [x - rx2 * 0.45, y + ry2 * 1.3], [x - rx2 * 0.2, y + ry2 * 0.75]], sh(base, 0.8));
        },
        after: (x, y, rx2, ry2) => {
          // 새 부리 같은 이빨(성장기부터 하얗게 보임)
          if (s >= 2) { put(x + rx2 * 0.98, y + ry2 * 0.18, 0xe8e4d8); put(x + rx2 * 0.98, y + ry2 * 0.3, 0xe8e4d8); put(x + rx2 * 0.94, y + ry2 * 0.24, 0xd0ccc0); }
        },
      }, tg);
    },
  },
  // 보름달물해파리: 알에서 나온 아주 작은 타원형 유생(플라눌라) → 별 모양 아기 해파리(에피라, 팔 8개) → 갓이 차오르는 어린 해파리 → 다 크면
  // 투명한 넓은 갓, 갓 둘레의 가는 촉수, 비쳐 보이는 분홍 말굽 모양 생식소 4개, 늘어진 입팔. 바닥에 붙어 사는 폴립 단계는 헤엄치지 않아서 건너뜀
  // (폴립 없이 플라눌라가 바로 에피라가 되는 무리도 있음). 똑바로 선 모습이라 좌우가 뒤집혀도 같다
  '19_보름달물해파리': {
    cell: [40, 46], bg: [0x4fa8d0, 0x1a4f80],
    draw(cx, cy, s, tg) {
      const bell = 0xd8e8f6, rim = 0xa8c4e4, pink = 0xe8a0c8;
      T = tg;
      if (s === 0) {
        // 플라눌라: 섬모가 난 작은 타원
        ALPHA = 0.6;
        fill(ell(cx, cy, 3, 1.8, 14), bell);
        outline(tg, 0.6, 0.5);
        T = tg + 1; ALPHA = 0.8;
        for (const [dx, dy] of [[-4, 0], [4, 0], [0, -3], [0, 3], [-3, -2], [3, 2]]) put(cx + dx, cy + dy, 0xeef6ff);
        ALPHA = 1;
        return;
      }
      if (s === 1) {
        // 에피라: 비스듬히 본 납작한 별(팔 8개, 끝이 둘로 갈라짐)
        ALPHA = 0.7;
        fill(ell(cx, cy, 2.6, 1.6, 14), bell);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2, ex = cx + Math.cos(a) * 6.5, ey = cy + Math.sin(a) * 3.6;
          fill([[cx + Math.cos(a - 0.25) * 2, cy + Math.sin(a - 0.25) * 1.2], [ex + Math.cos(a - 0.6), ey + Math.sin(a - 0.6) * 0.6], [ex + Math.cos(a + 0.6), ey + Math.sin(a + 0.6) * 0.6], [cx + Math.cos(a + 0.25) * 2, cy + Math.sin(a + 0.25) * 1.2]], rim);
        }
        outline(tg, 0.6, 0.6);
        T = tg + 1; ALPHA = 1;
        put(cx, cy, pink); // 가운데 위
        return;
      }
      const k = s === 2 ? 0.6 : 1;
      const r = 13 * k, h = (s === 2 ? 5.5 : 8) * k; // 갓 반지름·높이
      const top = cy - h * 0.6;
      // 늘어진 입팔 4개(갓 아래, 주름)
      ALPHA = 0.4;
      for (let i = 0; i < (s === 2 ? 2 : 3); i++) {
        const ox = (i - (s === 2 ? 0.5 : 1)) * 2.6 * k, len = (s === 2 ? 6 : 11) * k;
        bez([cx + ox, top + h], [cx + ox * 1.4 + (i % 2 ? 2 : -2), top + h + len * 0.5], [cx + ox * 0.8, top + h + len], 14).forEach(([x, y]) => { put(x, y, bell); put(x + 1, y, rim); });
      }
      // 갓 둘레의 가는 촉수
      ALPHA = 0.35;
      for (let x = Math.round(cx - r + 1); x <= cx + r - 1; x += 2) {
        const len = (s === 2 ? 2 : 4) + ((x * 7) % 3);
        for (let q = 1; q <= len; q++) put(x + Math.round(Math.sin(q * 0.6 + x) * 0.6), top + h + q, rim);
      }
      // 갓: 납작한 반구, 가장자리는 진하고 안은 비친다
      ALPHA = 0.62;
      const dome = []; for (let i = 0; i <= 24; i++) { const a = Math.PI + (i / 24) * Math.PI; dome.push([cx + Math.cos(a) * r, top + h + Math.sin(a) * h * 1.4]); }
      dome.push([cx + r, top + h + 1]); dome.push([cx - r, top + h + 1]);
      fill(dome, (x, y) => (y > top + h - 1 ? rim : (y - top) < 1.5 ? 0xf2f8ff : bell));
      outline(tg, 0.65, 0.5);
      T = tg + 1;
      // 비쳐 보이는 분홍 말굽 생식소(옆에서 보면 둘)
      // 다 크면 말굽 4개가 갓 아래쪽에 나란히(얼굴처럼 보이지 않게 작게 넷)
      if (s === 3) { ALPHA = 0.8; for (const ox of [-6.5, -2.2, 2.2, 6.5]) bez([cx + ox - 1.4, top + h - 1], [cx + ox, top + h - 4], [cx + ox + 1.4, top + h - 1], 8).forEach(([x, y]) => put(x, y, pink)); }
      else { ALPHA = 0.7; put(cx - 2, top + h - 2, pink); put(cx + 2, top + h - 2, pink); }
      ALPHA = 1;
    },
  },
  // A: 굽는 중 → 다 구워짐 → 한입 베어 물림 → 초코 퐁당 + 화이트초코 드리즐 + 부스러기
  '20_과자물고기': {
    cell: [52, 34], bg: [0x6fd0f0, 0x2f8abf],
    draw(cx, cy, s, tg) {
      const k = [0.42, 0.6, 0.8, 1][s];
      const rx = 14 * k, ry = 9.4 * k;
      const dough = [0xf6e2bd, 0xeec68a, 0xe6ae62, 0xe4a656][s];
      const rim = sh(dough, 0.8);
      const choco = 0x4a2614, chocoHi = 0x8a5634, white = 0xfff3dc;
      // 초코칩 자리(nx, ny) — 자랄수록 늘어난다
      const chips = [
        [[0.15, -0.05], [-0.35, 0.25]],
        [[0.2, -0.25], [-0.2, 0.25], [-0.55, -0.2]],
        [[0.25, 0.3], [-0.15, 0.1], [-0.6, -0.15], [0.35, -0.25], [-0.45, 0.5]],
        [[0.2, 0.3], [-0.15, -0.1], [-0.5, 0.25], [0.15, -0.35], [-0.3, 0.6], [-0.7, -0.05], [0.4, -0.05]],
      ][s];
      // 등 위쪽을 한입 베어 문 자리(성장기부터)
      // 등 윗선의 높이(fishShape와 같은 식) 위에 작은 원 세 개를 걸쳐 "앙" 문 반달 자국 세 개
      const topAt = (u) => ry * Math.sqrt(1 - u * u) * (u < 0 ? 1 + u * 0.45 : 1);
      const br = ry * 0.3;
      const bite = s >= 2 ? [-0.5, -0.24, 0.02].map((u) => [cx + u * rx, cy - topAt(u) + br * 0.15, br]) : [];
      const tailX = cx - rx * 0.85, ts = 10 * k;
      cookieFish(cx, cy, {
        rx, ry, tailSize: ts, fork: false, snout: 0.78, eyeSize: [3, 4, 4, 5][s], iris: 0x3a2214,
        bump: s === 0 ? 0 : 0.45, gloss: s === 0, // 반죽일 땐 반질, 구워지면 오돌토돌
        tailCol: sh(dough, 0.86),
        cut: (x, y) => bite.some(([bx, by, r]) => Math.hypot(x - bx, (y - by) * 1.1) < r + Math.sin(x * 2.6) * 0.35),
        bodyCol: (nx, ny, x, y) => {
          if (s > 0 && nx * nx + ny * ny > 0.68) return rim; // 노릇하게 구운 가장자리
          if (s > 0 && hash(x, y) % 9 === 0) return sh(dough, 0.88); // 구운 결
          return dough;
        },
        fins: s === 0 ? null : (x, y, rx2, ry2) => {
          finPoly([...bez([x - rx2 * 0.15, y + ry2 * 0.75], [x - rx2 * 0.35, y + ry2 * 1.45], [x + rx2 * 0.3, y + ry2 * 0.85])], rim);
        },
        after: (x0, y0, rx2, ry2) => {
          // 베어 문 자리 둘레는 속살(밝은 반죽)이 드러나 보이게
          eachBody(x0, y0, rx2, ry2, (x, y) => {
            if (bite.some(([bx, by, r]) => Math.hypot(x + 0.5 - bx, (y + 0.5 - by) * 1.1) < r + 1.6)) deco(x, y, hash(x, y) % 4 === 0 ? sh(dough, 0.85) : mix(dough, 0xfff3d8, 0.45));
          });
          if (s === 3) {
            // 꼬리 끝을 초콜릿에 퐁당 — 흘러내린 방울 모양 경계
            eachBody(x0, y0, rx2, ry2, (x, y, nx) => {
              if (nx > -0.9) return;
              const edge = tailX - ts * 0.48 + (Math.round(y) % 3 === 0 ? 2 : Math.round(y) % 3 === 1 ? 1 : 0);
              if (x < edge - 1) deco(x, y, (x + y) % 5 === 0 ? chocoHi : choco);
              else if (x < edge) deco(x, y, chocoHi);
            });
          }
          for (const [j, [px, py]] of chips.entries()) {
            const X = Math.round(x0 + px * rx2), Y = Math.round(y0 + py * ry2);
            if (s === 0) { deco(X, Y, choco); continue; }
            // 다 크면 칩 사이사이 알록달록 캔디 초콜릿(흰 반짝이 한 점)
            const candy = s === 3 && j % 2 === 1 ? [0xff4a5a, 0x3fa8ff, 0xffd02e, 0x5fd06a][(j >> 1) % 4] : 0;
            if (candy) { deco(X - 1, Y, 0xffffff); deco(X, Y, candy); deco(X + 1, Y, candy); deco(X - 1, Y + 1, candy); deco(X, Y + 1, candy); deco(X + 1, Y + 1, sh(candy, 0.7)); continue; }
            if (s === 3) { deco(X - 1, Y, chocoHi); deco(X, Y, choco); deco(X + 1, Y, choco); deco(X - 1, Y + 1, choco); deco(X, Y + 1, choco); deco(X + 1, Y + 1, choco); deco(X, Y - 1, choco); continue; }
            deco(X, Y, chocoHi); deco(X + 1, Y, choco); deco(X, Y + 1, choco); deco(X + 1, Y + 1, choco);
            if (s >= 2) deco(X - 1, Y + 1, choco);
          }
          if (s === 3) {
            // 설탕 결정 몇 알
            for (const [px, py] of [[-0.3, -0.45], [0.15, -0.5], [-0.65, 0.05], [0.1, 0.25]]) deco(x0 + px * rx2, y0 + py * ry2, white);
          }
        },
        extra: s < 2 ? null : () => {
          // 베어 문 자리에서 떨어지는 부스러기, 꼬리 뒤로 흩어진 부스러기
          crumb(Math.round(cx - rx * 0.4), Math.round(cy - ry * 1.4), dough, s === 3);
          crumb(Math.round(tailX - ts - 2), Math.round(cy + ry * 0.55), dough, false);
          if (s === 3) { crumb(Math.round(tailX - ts - 5), Math.round(cy - ry * 0.2), dough, true); crumb(Math.round(cx - rx * 0.05), Math.round(cy - ry * 1.6), dough, false); }
        },
      }, tg);
    },
  },
};

// ---------- PNG ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function writePng(file, w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const [r, g, b] = H2(pixel(x, y)); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/** 투명 배경 PNG(RGBA) */
function writePngRGBA(file, w, h, pixel) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const [c, a] = pixel(x, y); const [r, g, b] = H2(c); const o = y * (w * 4 + 1) + 1 + x * 4; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255); } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// 시안 파일 이름 → 게임 종 id(sim/species.ts와 같음)와 헤엄 2프레임 만드는 방법(tail = 꼬리 쪽을 1칸 올림, bottom = 아래쪽을 1칸 옆으로)
const GAME = {
  '01_흰동가리': ['clownfish', 'tail'], '02_정어리': ['sardine', 'tail'], '03_샛비늘치': ['lanternfish', 'tail'], '04_해마': ['seahorse', 'bottom'],
  '05_고등어': ['mackerel', 'tail'], '06_쏠배감펭': ['lionfish', 'tail'], '07_문어': ['octopus', 'bottom'], '08_아귀': ['anglerfish', 'tail'],
  '09_개복치': ['sunfish', 'tail'], '10_곰치': ['moray', 'tail'], '11_참다랑어': ['tuna', 'tail'], '12_청상아리': ['shark', 'tail'],
  '13_대왕쥐가오리': ['manta', 'flap'], '14_넙치': ['flounder', 'tail'], '15_붕장어': ['conger', 'tail'], '16_조피볼락': ['rockfish', 'tail'], '17_살오징어': ['squid', 'tail'],
  '18_돌돔': ['knifejaw', 'tail'], '19_보름달물해파리': ['moonjelly', 'bottom'],
  '20_과자물고기': ['cookiefish', 'tail'],
};

/** 지금 도화지에서 칠해진 부분만 1칸 여백을 두고 잘라 낸다 */
function crop() {
  let x0 = W, x1 = -1, y0 = HC, y1 = -1;
  for (let y = 0; y < HC; y++) for (let x = 0; x < W; x++) if (alp[y * W + x] > 0.02) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 -= 1; y0 -= 1; x1 += 1; y1 += 1;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const get = (x, y) => { const sx = x + x0, sy = y + y0; if (sx < 0 || sy < 0 || sx >= W || sy >= HC) return [0, 0]; const i = sy * W + sx; return [col[i], alp[i]]; };
  return { w, h, get };
}

/** 헤엄 2번째 프레임: 꼬리 쪽(왼쪽 30%)을 1칸 위로, 아래쪽 30%를 1칸 옆으로, 또는 위아래 날개를 1칸 접는다 */
function wagged(f, mode) {
  return (x, y) => {
    if (mode === 'tail') return x < f.w * 0.3 ? f.get(x, y + 1) : f.get(x, y);
    // flap: 날갯짓(가오리) — 위쪽 30%는 1칸 아래로, 아래쪽 30%는 1칸 위로 접는다
    if (mode === 'flap') return y < f.h * 0.3 ? f.get(x, y - 1) : y > f.h * 0.7 ? f.get(x, y + 1) : f.get(x, y);
    return y > f.h * 0.7 ? f.get(x - 1, y) : f.get(x, y);
  };
}

// ---------- 그리기 ----------
fs.mkdirSync(OUT, { recursive: true });
for (const [name, sp] of Object.entries(SPECIES)) {
  const [cw, ch] = sp.cell;
  canvas(cw * 4, ch);
  for (let s = 0; s < 4; s++) sp.draw(cw * s + cw / 2, ch / 2, s, 10 + s * 10);
  // 물색 배경 위에 합치고, 단계 사이에 칸 나눔 선
  writePng(path.join(OUT, `${name}.png`), W * UPSCALE, HC * UPSCALE, (px, py) => {
    const x = Math.floor(px / UPSCALE), y = Math.floor(py / UPSCALE), i = y * W + x;
    let c = mix(mix(sp.bg[0], sp.bg[1], Math.round((y / HC) * 4) / 4), col[i], alp[i]);
    if (x > 0 && x % cw === 0) c = sh(c, 0.75);
    return c;
  });
  console.log('saved', name, `${W}x${HC} → x${UPSCALE}`);

  // 게임용: 단계마다 따로 그려 잘라 내고 헤엄 2프레임을 가로로 붙여 저장
  if (!GAME_OUT) continue;
  fs.mkdirSync(GAME_OUT, { recursive: true });
  const [id, wag] = GAME[name];
  for (let s = 0; s < 4; s++) {
    canvas(cw, ch);
    sp.draw(cw / 2, ch / 2, s, 10);
    const f = crop(), b = wagged(f, wag);
    writePngRGBA(path.join(GAME_OUT, `${id}_${s}.png`), f.w * 2, f.h, (x, y) => (x < f.w ? f.get(x, y) : b(x - f.w, y)));
  }
  console.log('  game sprites', id);
}
