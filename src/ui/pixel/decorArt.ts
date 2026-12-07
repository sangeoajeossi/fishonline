// 아쿠아리움 장식 그림을 코드로 픽셀을 찍어 만든다. 장식마다 모양이 달라 장식별 그리기 함수를 표로 고른다.
import { Texture } from 'pixi.js';
import { PixelCanvas, shade } from './pixelCanvas';

export interface DecorArt {
  texture: Texture;
  /** 수조에서 놓일 가로 위치(장식 가운데) */
  x: number;
}

interface DecorDef {
  w: number;
  h: number;
  x: number;
  paint(pc: PixelCanvas): void;
}

const WOOD = 0x8a5a3a;
const STONE = 0x7d8794;

// 장식 id(game/config.ts의 SHOP_ITEMS와 같음)별 크기·자리·그리기
const DECOR: Record<string, DecorDef> = {
  // 난파선: 기울어진 선체와 부러진 돛대
  wreck: {
    w: 56, h: 34, x: 62,
    paint: (pc) => {
      for (let x = 2; x < 54; x++) {
        const t = x / 54, top = Math.round(20 - Math.sin(t * Math.PI) * 3 + t * 4), bottom = Math.round(31 - Math.abs(t - 0.5) * 6);
        for (let y = top; y <= bottom; y++) pc.set(x, y, (x + y * 2) % 7 === 0 ? shade(WOOD, 0.7) : y === top ? shade(WOOD, 1.25) : WOOD);
      }
      for (let y = 4; y < 22; y++) { pc.set(22, y, shade(WOOD, 0.8)); pc.set(23, y, WOOD); } // 돛대
      for (let x = 16; x < 30; x++) pc.set(x, 8, shade(WOOD, 0.9)); // 가로대
      for (let y = 9; y < 15; y++) for (let x = 24; x < 30 - (y - 9); x++) pc.set(x, y, 0xd8d0b8, 200); // 찢어진 돛
      pc.ellipse(38, 25, 2.5, 2.5, () => 0x1c2630); // 선창 구멍
      pc.ellipse(12, 26, 2, 2, () => 0x1c2630);
    },
  },
  // 돌 아치
  arch: {
    w: 36, h: 30, x: 252,
    paint: (pc) => {
      pc.ellipse(18, 30, 17, 28, (x, y) => ((x * 3 + y) % 9 === 0 ? shade(STONE, 0.75) : y < 8 ? shade(STONE, 1.2) : STONE));
      pc.ellipse(18, 32, 9, 20, () => 0x000000);
      // 안쪽을 비운다(검게 칠한 곳을 지움)
      for (let y = 0; y < 30; y++) for (let x = 0; x < 36; x++) {
        const dx = (x - 18) / 9, dy = (y - 32) / 20;
        if (dx * dx + dy * dy <= 1) pc.set(x, y, 0, 0);
      }
      for (let i = 0; i < 5; i++) pc.set(6 + i * 6, 3 + ((i * 5) % 4), 0x5aa83c); // 이끼
    },
  },
  // 보물상자: 뚜껑이 열려 금화가 보인다
  chest: {
    w: 18, h: 16, x: 160,
    paint: (pc) => {
      pc.rect(2, 8, 14, 7, WOOD);
      pc.rect(2, 8, 14, 1, shade(WOOD, 1.3));
      pc.rect(2, 11, 14, 1, 0xd8b23a);
      pc.rect(8, 10, 2, 3, 0xf2d04b);
      for (let x = 3; x < 15; x++) pc.set(x, 7 - Math.round(Math.sin(((x - 3) / 11) * Math.PI) * 1.5), 0xf2d04b); // 금화 더미
      for (let x = 2; x < 16; x++) for (let y = 1; y < 4; y++) pc.set(x, y, y === 1 ? shade(WOOD, 1.2) : shade(WOOD, 0.8)); // 열린 뚜껑
      pc.set(6, 5, 0xffffff); pc.set(11, 4, 0xffffff);
    },
  },
  // 큰 조개: 벌어진 껍데기 안에 진주
  clam: {
    w: 20, h: 14, x: 118,
    paint: (pc) => {
      pc.ellipse(10, 12, 9, 4, (x) => (x % 3 === 0 ? 0xc9a0b8 : 0xe8c4d8));
      pc.ellipse(10, 5, 9, 5, (x, y) => (x % 3 === 0 ? 0xb88aa4 : y < 3 ? 0xf4d8e6 : 0xe0b4cc));
      pc.ellipse(10, 9, 7, 2, () => 0x4a2a3a);
      pc.ellipse(10, 9, 2, 2, (x, y) => (x <= 9 && y <= 8 ? 0xffffff : 0xf0f0f8));
    },
  },
  // 해초 화분
  pot: {
    w: 14, h: 26, x: 206,
    paint: (pc) => {
      for (let i = 0; i < 4; i++) for (let y = 0; y < 16; y++) pc.set(3 + i * 3 + Math.round(Math.sin(y / 3 + i) * 1.5), 16 - y, i % 2 ? 0x3e8e3a : 0x5aa83c);
      for (let y = 17; y < 26; y++) { const w = 5 - Math.round((y - 17) / 4); pc.rect(7 - w, y, w * 2, 1, y === 17 ? 0xd8845a : 0xb8643e); }
    },
  },
};

const cache = new Map<string, DecorArt>();

/** 장식 그림. 모르는 id면 undefined */
export function decorArt(id: string): DecorArt | undefined {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = DECOR[id];
  if (!def) return undefined;
  const pc = new PixelCanvas(def.w, def.h);
  def.paint(pc);
  const art = { texture: Texture.from(pc.outlined(0x1a2430).toCanvas()), x: def.x };
  cache.set(id, art);
  return art;
}
