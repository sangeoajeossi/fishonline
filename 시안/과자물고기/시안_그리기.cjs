// 과자물고기 시안 2차(더 화려하게): draw.cjs의 도구(fishShape·fill·put·outline·eye 등)를 그대로 쓰고,
// 과자 모양을 내는 도우미(cookieFish·deco·eachBody)만 여기서 더한다. 자랄수록 과자가 "완성"된다.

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
const BG = [0x6fd0f0, 0x2f8abf];
/** 작은 도트 그림(rows의 글자 = pal의 색)을 찍고 둘레에 1칸 진한 외곽선 */
function sprite(x0, y0, rows, pal, line) {
  const on = new Set();
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch] != null) { put(x0 + i, y0 + j, pal[ch], 1); on.add(`${x0 + i},${y0 + j}`); } }));
  const edge = new Set();
  for (const k of on) { const [x, y] = k.split(',').map(Number); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + p},${y + q}`; if (!on.has(n)) edge.add(n); } }
  for (const k of edge) { const [x, y] = k.split(',').map(Number); put(x, y, line, 1); }
}

const SPECIES = {
  // A: 굽는 중 → 다 구워짐 → 한입 베어 물림 → 초코 퐁당 + 화이트초코 드리즐 + 부스러기
  'A_초코칩쿠키': {
    cell: [52, 34], bg: BG,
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
  // B: 머랭 한 방울 → 껍질에 피에(오돌토돌 테) → 크림 샌드 → 딸기잼 + 금박 + 민트 마카롱 꼬리
  'B_마카롱': {
    cell: [52, 34], bg: BG,
    draw(cx, cy, s, tg) {
      const k = [0.42, 0.6, 0.8, 1][s];
      const rx = 13.5 * k, ry = 10 * k;
      const shell = [0xffe4ef, 0xffc9df, 0xffb3d2, 0xffa0c6][s];
      const cream = 0xfff6ea, feet = sh(shell, 0.84), mint = 0x8fe6c4, gold = 0xffc93a;
      const mid = 0.06, half = [0, 0.08, 0.17, 0.22][s]; // 크림 두께(ny)
      cookieFish(cx, cy, {
        rx, ry, tailSize: 9.5 * k, fork: s === 3, snout: 0.82, belly: 1, eyeSize: [3, 4, 4, 5][s], iris: 0x7a2a4a, gloss: true,
        tailCol: s === 3 ? mint : sh(shell, 0.92),
        bodyCol: (nx, ny, x) => {
          const a = Math.abs(ny - mid);
          if (s > 0 && a < half) return cream;
          if (s >= 2 && a < half + 0.12) return feet; // 피에(크림 위아래 오돌토돌 테)
          return shell;
        },
        fins: s === 0 ? null : (x, y, rx2, ry2) => {
          finPoly([...bez([x - rx2 * 0.45, y - ry2 * 0.75], [x - rx2 * 0.15, y - ry2 * 1.4], [x + rx2 * 0.3, y - ry2 * 0.82])], sh(shell, 0.92));
        },
        after: (x0, y0, rx2, ry2) => {
          eachBody(x0, y0, rx2, ry2, (x, y, nx, ny) => {
            // 꼬리도 작은 마카롱: 가운데 크림 한 줄
            if (s >= 2 && nx < -0.95 && Math.round(y) === Math.round(y0 + ry2 * mid)) deco(x, y, cream);
            // 윗껍질 금박 조각
            if (s === 3 && nx > -0.7 && nx < 0.4 && ny < -0.4 && hash(x, y) % 7 === 0) deco(x, y, gold);
          });
        },
        // 다 크면 머리 위에 딸기 하나
        extra: s < 3 ? null : () => sprite(Math.round(cx - rx * 0.05) - 2, Math.round(cy - ry * 1.05) - 4,
          [' gg ', 'gRRg', 'RRyRR', 'RyRRR', ' RRR', '  R '],
          { g: 0x4fbf5a, R: 0xf0405a, y: 0xffe27a }, 0x7a1a30),
      }, tg);
    },
  },
  // C: 맨 쿠키 → 테두리 짜기 → 보라 아이싱 + 진주 → 하트·무지개 스프링클·금 진주·줄무늬 꼬리
  'C_아이싱쿠키': {
    cell: [52, 34], bg: BG,
    draw(cx, cy, s, tg) {
      const k = [0.42, 0.6, 0.8, 1][s];
      const rx = 14 * k, ry = 9.4 * k;
      const dough = [0xf6e0b8, 0xf0d09c, 0xebc488, 0xe6bb7a][s];
      const flood = 0xc3a2ff, pipe = 0xffffff, pink = 0xff6fa8, gold = 0xffc93a;
      const sprinkle = [0xff5f7e, 0xffd23f, 0x4fc8ff, 0x6fdc6f, 0xffffff];
      const R = 0.6; // 아이싱 테두리(몸 기준 반지름²)
      const rr = (x, y) => { const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry; return nx * nx + ny * ny; };
      cookieFish(cx, cy, {
        rx, ry, tailSize: 10 * k, fork: true, snout: 0.76, eyeSize: [3, 4, 4, 5][s], iris: 0x4a2a7a, gloss: s >= 2,
        tailCol: s >= 2 ? flood : sh(dough, 0.9),
        bodyCol: (nx, ny) => (s >= 2 && nx * nx + ny * ny < R ? flood : dough),
        fins: s === 0 ? null : (x, y, rx2, ry2) => {
          finPoly([...bez([x - rx2 * 0.45, y - ry2 * 0.75], [x - rx2 * 0.2, y - ry2 * 1.4], [x + rx2 * 0.25, y - ry2 * 0.85])], s >= 2 ? flood : sh(dough, 0.9));
        },
        after: (x0, y0, rx2, ry2) => {
          if (s === 0) return;
          // 테두리 짜기: 안쪽 칸 중 바깥 칸과 맞닿은 1칸 선(유아기는 짜다 만 점선)
          eachBody(x0, y0, rx2, ry2, (x, y, nx) => {
            if (nx < -0.9 || rr(x, y) >= R) return;
            if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => rr(x + p, y + q) >= R)) return;
            if (s === 1 && (x + y) % 2) return;
            deco(x, y, s === 3 && hash(x, y) % 4 === 0 ? gold : pipe);
          });
          if (s >= 2) {
            // 꼬리 줄무늬 짜기
            eachBody(x0, y0, rx2, ry2, (x, y, nx) => { if (nx < -1.05 && x % 3 === 0) deco(x, y, s === 3 ? pink : pipe); });
            // 설탕 진주
            const pearls = s === 2 ? [[-0.35, -0.2], [0.15, 0.3], [-0.55, 0.3]] : [[0.3, -0.45], [-0.75, -0.05]];
            for (const [px, py] of pearls) deco(x0 + px * rx2, y0 + py * ry2, s === 3 ? gold : pipe);
          }
          if (s === 3) {
            // 가운데 분홍 하트
            const hx = Math.round(x0 - rx2 * 0.2), hy = Math.round(y0 - ry2 * 0.05);
            [' X X ', 'XXXXX', ' XXX ', '  X  '].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') deco(hx + i - 2, hy + j - 1, pink); }));
            deco(hx - 1, hy - 1, 0xffd0e4);
            // 무지개 스프링클(2칸짜리 막대)
            const sp = [[-0.6, -0.3, 0], [0.25, -0.35, 1], [-0.45, 0.45, 2], [0.2, 0.35, 3], [-0.85, 0.15, 1], [0.05, 0.6, 0], [-0.05, -0.55, 2], [0.45, 0.1, 4]];
            sp.forEach(([px, py, c], i) => {
              const X = Math.round(x0 + px * rx2), Y = Math.round(y0 + py * ry2);
              deco(X, Y, sprinkle[c]); deco(X + 1, Y + (i % 2 ? 1 : -1), sprinkle[c]); deco(X + 2, Y + (i % 2 ? 2 : -2), sprinkle[c]);
            });
          }
        },
      }, tg);
    },
  },
};
