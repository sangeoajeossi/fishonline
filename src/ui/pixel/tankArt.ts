// 구역별 픽셀 어항 배경을 코드로 그린다: 물빛 그라데이션, 바닥 모래, 구역마다 다른 장식(산호·해초·바위·협곡).
// 해초처럼 흔들리는 장식은 2프레임 텍스처로 따로 만든다. 구역마다 한 번만 만들어 저장해 둔다.
import { Texture } from 'pixi.js';
import { getZone } from '../../sim/zones';
import { PixelCanvas, mix, shade } from './pixelCanvas';

export const TANK_W = 320;
export const TANK_H = 180;
/** 모래 바닥이 시작하는 높이 */
export const FLOOR_Y = 160;

export interface TankArt {
  background: Texture;
  /** 사진처럼 2D 캔버스에 그릴 때 쓰는 배경과 흔들리는 장식(첫 프레임) */
  canvas: HTMLCanvasElement;
  swayCanvas: HTMLCanvasElement | null;
  /** 흔들리는 장식(해초 등) 2프레임. 없으면 null */
  sway: [Texture, Texture] | null;
  /** 위에서 내려오는 빛줄기를 그릴지(얕은 바다) */
  lightRays: boolean;
  /** 떠다니는 입자: 얕은 바다는 거품, 깊은 바다는 바다눈 */
  particles: 'bubbles' | 'snow';
  /** 바위벽 때문에 헤엄칠 수 없는 왼쪽·오른쪽 폭 */
  wallLeft: number;
  wallRight: number;
  /** 바다 화면 칸이 그림보다 길 때 위쪽 남는 곳을 이어 칠할 물 맨 위 색 */
  waterTop: number;
}

/** 구역마다 같은 모양이 나오게 하는 작은 난수 */
function seeded(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

// 2×2 디더링 표: 두 색 사이를 점 무늬로 섞어 픽셀 느낌의 그라데이션을 만든다
const BAYER = [[0, 0.5], [0.75, 0.25]];

function drawWater(pc: PixelCanvas, top: number, bottom: number): void {
  for (let y = 0; y < TANK_H; y++) {
    const t = y / TANK_H;
    const band = Math.floor(t * 8) / 8;
    const next = Math.min(1, band + 1 / 8);
    const local = (t - band) * 8;
    for (let x = 0; x < TANK_W; x++) {
      const pickNext = local > BAYER[y % 2][x % 2] + 0.25;
      pc.set(x, y, mix(top, bottom, pickNext ? next : band));
    }
  }
}

function drawSand(pc: PixelCanvas, rnd: () => number, color: number): void {
  for (let y = FLOOR_Y; y < TANK_H; y++) {
    for (let x = 0; x < TANK_W; x++) {
      const wave = Math.round(Math.sin(x / 17) * 1.5);
      if (y < FLOOR_Y + wave) continue;
      const n = rnd();
      pc.set(x, y, n < 0.08 ? shade(color, 0.8) : n > 0.95 ? shade(color, 1.15) : y < FLOOR_Y + 3 + wave ? shade(color, 1.08) : color);
    }
  }
}

/** 가지 산호: 줄기에서 좌우로 가지가 뻗는다 */
function branchCoral(pc: PixelCanvas, rnd: () => number, x: number, h: number, color: number): void {
  const grow = (sx: number, sy: number, len: number, dir: number) => {
    let cx = sx;
    for (let i = 0; i < len; i++) {
      const y = sy - i;
      if (i % 3 === 2) cx += dir;
      pc.set(cx, y, i > len - 2 ? shade(color, 1.25) : color);
      pc.set(cx + 1, y, shade(color, 0.8));
      if (len > 6 && i === Math.floor(len / 2) && rnd() < 0.8) grow(cx, y, Math.floor(len * 0.6), dir * -1 || 1);
    }
  };
  grow(x, FLOOR_Y + 2, h, rnd() < 0.5 ? -1 : 1);
  grow(x + 2, FLOOR_Y + 2, Math.floor(h * 0.7), 1);
}

/** 뇌 산호: 둥근 덩어리에 홈 무늬 */
function brainCoral(pc: PixelCanvas, x: number, r: number, color: number): void {
  pc.ellipse(x, FLOOR_Y + 1, r, r * 0.7, (px, py) => ((px + py) % 4 === 0 ? shade(color, 0.75) : py < FLOOR_Y - r * 0.3 ? shade(color, 1.15) : color));
}

/** 말미잘: 짧은 촉수 다발(흰동가리 집) */
function anemone(pc: PixelCanvas, x: number, color: number): void {
  for (let i = -5; i <= 5; i++) {
    const h = 6 + Math.round(Math.cos(i / 3) * 3);
    for (let j = 0; j < h; j++) pc.set(x + i + Math.round(Math.sin(j / 2 + i) * 0.8), FLOOR_Y - j, j > h - 2 ? shade(color, 1.3) : color);
  }
  pc.rect(x - 4, FLOOR_Y, 9, 2, shade(color, 0.6));
}

/** 바위 덩어리 */
function rock(pc: PixelCanvas, x: number, y: number, rx: number, ry: number, color: number): void {
  pc.ellipse(x, y, rx, ry, (px, py) => (py < y - ry * 0.4 ? shade(color, 1.2) : (px * 3 + py) % 7 === 0 ? shade(color, 0.8) : color));
}

/** 절벽·협곡 벽: 한쪽 가장자리를 들쭉날쭉한 바위 벽으로 채운다 */
function wall(pc: PixelCanvas, rnd: () => number, fromLeft: boolean, width: number, color: number): void {
  let w = width;
  for (let y = 0; y < TANK_H; y++) {
    if (y % 6 === 0) w = Math.max(8, width + Math.round((rnd() - 0.5) * 16));
    for (let i = 0; i < w; i++) {
      const x = fromLeft ? i : TANK_W - 1 - i;
      const edge = i > w - 3;
      pc.set(x, y, edge ? shade(color, 1.25) : (x * 5 + y * 3) % 11 === 0 ? shade(color, 0.75) : color);
    }
  }
}

/** 해초 한 줄기: frame에 따라 끝이 좌우로 흔들림 */
function kelp(pc: PixelCanvas, x: number, h: number, frame: number, color: number): void {
  for (let i = 0; i < h; i++) {
    const t = i / h;
    const sx = x + Math.round(Math.sin(t * 3 + frame * Math.PI) * t * 4);
    const y = FLOOR_Y + 1 - i;
    pc.set(sx, y, color);
    pc.set(sx + 1, y, shade(color, 0.8));
    if (i % 6 === 3) { pc.set(sx + 2, y, shade(color, 1.2)); pc.set(sx + 3, y - 1, shade(color, 1.2)); } // 잎
    if (i % 6 === 0) { pc.set(sx - 1, y, shade(color, 1.1)); pc.set(sx - 2, y - 1, shade(color, 1.1)); }
  }
}

interface ZonePainter {
  water: [number, number];
  /** 바위벽 폭(물고기가 벽 위로 헤엄치지 않게) */
  walls?: [number, number];
  sand: number;
  /** 움직이지 않는 장식 */
  paint(pc: PixelCanvas, rnd: () => number): void;
  /** 흔들리는 장식. frame 0·1 */
  sway?(pc: PixelCanvas, frame: number): void;
}

// 구역 id별 배경 그리기. 구역마다 장식이 달라 구역별 함수를 표로 고른다
const PAINTERS: Record<number, ZonePainter> = {
  0: { // 산호초
    water: [0x4fb8e0, 0x1e6a9a], sand: 0xe6d3a0,
    paint: (pc, rnd) => {
      const colors = [0xff6f91, 0xff9f43, 0xb46cff, 0xffd166, 0xff5e5e];
      for (let i = 0; i < 9; i++) branchCoral(pc, rnd, 12 + i * 34 + Math.round(rnd() * 10), 12 + Math.round(rnd() * 16), colors[i % colors.length]);
      for (let i = 0; i < 5; i++) brainCoral(pc, 30 + i * 62 + Math.round(rnd() * 12), 7 + Math.round(rnd() * 5), [0xc9a26b, 0x9bd17a, 0xe58f6b][i % 3]);
      anemone(pc, 160, 0xf7a6c8);
    },
  },
  1: { // 열린 바다
    water: [0x5cc4ee, 0x1a5f96], sand: 0xd9c690,
    paint: (pc, rnd) => {
      for (let i = 0; i < 4; i++) rock(pc, 40 + i * 80 + Math.round(rnd() * 20), FLOOR_Y + 2, 6, 3, 0x8a8f7a);
    },
  },
  2: { // 해초숲
    water: [0x3fa58a, 0x14504a], sand: 0xcab988,
    paint: (pc, rnd) => {
      for (let i = 0; i < 6; i++) rock(pc, 20 + i * 55 + Math.round(rnd() * 15), FLOOR_Y + 2, 7, 4, 0x6f7564);
    },
    sway: (pc, frame) => {
      const greens = [0x3e8e3a, 0x5aa83c, 0x2f7a3a];
      for (let i = 0; i < 14; i++) kelp(pc, 8 + i * 23, 60 + ((i * 37) % 70), (frame + i) % 2, greens[i % 3]);
    },
  },
  3: { // 암초 절벽
    water: [0x1c4f7a, 0x071a33], sand: 0x5c5a58, walls: [78, 0],
    paint: (pc, rnd) => {
      wall(pc, rnd, true, 70, 0x3c4654);
      for (let i = 0; i < 5; i++) rock(pc, 110 + i * 45 + Math.round(rnd() * 15), FLOOR_Y + 1, 8, 5, 0x4a5462);
      for (let i = 0; i < 4; i++) brainCoral(pc, 130 + i * 50, 4, 0x7a6aa8);
    },
  },
  4: { // 심해 평원
    water: [0x0d2547, 0x030a18], sand: 0x3a3c46,
    paint: (pc, rnd) => {
      for (let i = 0; i < 6; i++) rock(pc, 15 + i * 55 + Math.round(rnd() * 20), FLOOR_Y + 2, 4, 2, 0x2c2e38);
    },
  },
  5: { // 해저 협곡
    water: [0x14365e, 0x040d1e], sand: 0x4a4440, walls: [58, 58],
    paint: (pc, rnd) => {
      wall(pc, rnd, true, 50, 0x34303a);
      wall(pc, rnd, false, 50, 0x34303a);
      for (let i = 0; i < 3; i++) rock(pc, 120 + i * 40, FLOOR_Y + 1, 6, 4, 0x403a44);
    },
  },
};

const cache = new Map<number, TankArt>();

/** 구역 배경. 처음 부를 때 그려서 저장해 둔다 */
export function tankArt(zoneId: number): TankArt {
  const hit = cache.get(zoneId);
  if (hit) return hit;
  const painter = PAINTERS[zoneId];
  const pc = new PixelCanvas(TANK_W, TANK_H);
  drawWater(pc, painter.water[0], painter.water[1]);
  const rnd = seeded(zoneId + 1);
  painter.paint(pc, rnd);
  drawSand(pc, rnd, painter.sand);

  let sway: [Texture, Texture] | null = null;
  let swayCanvas: HTMLCanvasElement | null = null;
  if (painter.sway) {
    const canvases = [0, 1].map((f) => {
      const layer = new PixelCanvas(TANK_W, TANK_H);
      painter.sway!(layer, f);
      return layer.toCanvas();
    });
    swayCanvas = canvases[0];
    sway = [Texture.from(canvases[0]), Texture.from(canvases[1])];
  }
  const canvas = pc.toCanvas();
  const shallow = getZone(zoneId).depth === 'shallow';
  const [wallLeft, wallRight] = painter.walls ?? [0, 0];
  const art: TankArt = {
    background: Texture.from(canvas), canvas, swayCanvas, sway, lightRays: shallow, particles: shallow ? 'bubbles' : 'snow', wallLeft, wallRight,
    waterTop: painter.water[0],
  };
  cache.set(zoneId, art);
  return art;
}
