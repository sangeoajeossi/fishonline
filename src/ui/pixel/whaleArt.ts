// 고래상어 그림을 코드로 픽셀을 찍어 만든다(구경거리 예보에만 나오는 손님이라 종 그림 파일이 따로 없다).
import { Texture } from 'pixi.js';
import { PixelCanvas } from './pixelCanvas';

const W = 124;
const H = 44;
/** 몸 가운데 높이 */
const CY = 22;
/** 꼬리자루가 시작하는 가로 위치(그 왼쪽은 꼬리지느러미) */
const BODY_X = 20;
const BACK = 0x4b6584;
const BACK_LIGHT = 0x6a86a6;
const BELLY = 0xd7e0e6;
const SPOT = 0xeef4f8;
const DARK = 0x16222e;

/** 몸통의 반 높이: 꼬리 쪽은 가늘고, 머리는 넓적하고 뭉툭하다. t = 0(꼬리자루)~1(주둥이) */
function halfHeight(t: number): number {
  return t < 0.72 ? 3 + 12 * Math.sin((t / 0.72) * Math.PI / 2) : 3 + 12 * Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.36);
}

function paint(pc: PixelCanvas): void {
  // 꼬리지느러미: 위아래로 벌어진 초승달
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    pc.rect(BODY_X - i, Math.round(CY - 1 - t * 18), 4, 3, BACK);
    pc.rect(BODY_X - Math.round(i * 0.7), Math.round(CY + 1 + t * 13), 4, 3, BACK);
  }
  // 몸통: 등은 푸른 회색, 배는 희고, 등에 흰 점과 세로 줄무늬
  for (let x = BODY_X; x < W - 2; x++) {
    const hh = halfHeight((x - BODY_X) / (W - 2 - BODY_X));
    for (let y = Math.round(CY - hh); y <= Math.round(CY + hh); y++) {
      const belly = y > CY + hh * 0.35;
      const spot = !belly && ((x * 5 + y * 9) % 13 === 0 || (x % 9 === 0 && y % 2 === 0));
      pc.set(x, y, belly ? BELLY : spot ? SPOT : y === Math.round(CY - hh) ? BACK_LIGHT : BACK);
    }
  }
  // 등지느러미와 가슴지느러미(세모)
  for (let i = 0; i < 10; i++) pc.rect(62 + i, Math.round(CY - halfHeight(0.45) - i * 0.9), 12 - i, 1, BACK);
  for (let i = 0; i < 9; i++) pc.rect(86 - i, Math.round(CY + halfHeight(0.65) * 0.4 + i), 10 - i, 1, BACK);
  // 눈과 넓은 입
  pc.rect(W - 12, CY - 2, 2, 2, DARK);
  pc.rect(W - 3, CY + 1, 1, 5, DARK);
}

let canvas: HTMLCanvasElement | null = null;
let texture: Texture | null = null;

/** 고래상어 그림(머리는 오른쪽). 사진처럼 2D 캔버스에 그릴 때 쓴다 */
export function whaleCanvas(): HTMLCanvasElement {
  if (canvas) return canvas;
  const pc = new PixelCanvas(W, H);
  paint(pc);
  canvas = pc.outlined(DARK).toCanvas();
  return canvas;
}

/** 어항에 띄울 고래상어 텍스처 */
export function whaleTexture(): Texture {
  texture ??= Texture.from(whaleCanvas());
  return texture;
}
