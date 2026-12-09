// 게임용 물고기 그림 파일(시안/성장단계/draw.cjs --game 으로 뽑음)을 불러와, 단계·테두리·색 변이별 헤엄 2프레임 텍스처로 잘라 준다.
// 그림을 바꾸려면 draw.cjs를 고치고 다시 뽑거나, public/sprites/fish/<종id>_<단계 0~3>.png 파일을 갈아 끼우면 된다.
import { Texture } from 'pixi.js';
import { SPECIES } from '../../sim/species';
import type { Stage, VariantId } from '../../sim/types';
import { PixelCanvas, mix } from './pixelCanvas';

export type Outline = 'none' | 'mine' | 'rival' | 'buddy';
type GrownStage = Exclude<Stage, 'egg'>;

/** 성장 단계 → 그림 파일 번호(치어 0 ~ 성체 3) */
const STAGE_INDEX: Record<GrownStage, number> = { fry: 0, infant: 1, juvenile: 2, adult: 3 };
const OUTLINE_COLOR: Record<Exclude<Outline, 'none'>, number> = { mine: 0xffffff, rival: 0xff4a3d, buddy: 0xff8fd0 }; // 단짝은 분홍
/** 색 변이별 색띠: 원래 그림의 밝기를 어두운 색~밝은 색 사이로 옮겨 칠한다 */
const VARIANT_RAMP: Record<Exclude<VariantId, ''>, { dark: number; light: number }> = {
  gold: { dark: 0x7a4a08, light: 0xffe27a },
  white: { dark: 0x8f9bb0, light: 0xffffff },
  night: { dark: 0x0a0c16, light: 0x5a6288 },
};
/** 이보다 어두운 점(눈동자·외곽선)은 색을 안 바꾼다 */
const KEEP_DARK = 50;
/** 바닥 가까이에서 지내는 종(어항 아래쪽에서만 헤엄침) */
const LOW_SPECIES = new Set(['clownfish', 'seahorse', 'lionfish', 'octopus', 'moray', 'anglerfish', 'flounder', 'conger', 'rockfish', 'knifejaw']);

/** 불러 둔 그림 파일의 점 정보. 키 = "종id_단계번호" */
const sheets = new Map<string, ImageData>();
const cache = new Map<string, [Texture, Texture]>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`그림 파일을 못 읽음: ${url}`));
    img.src = url;
  });
}

function toImageData(img: HTMLImageElement): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height);
}

/** 게임 시작 전에 모든 종 × 단계 4개 그림 파일을 불러 둔다 */
export async function loadFishSprites(): Promise<void> {
  const base = import.meta.env.BASE_URL;
  await Promise.all(SPECIES.flatMap((sp) => [0, 1, 2, 3].map(async (i) => {
    const img = await loadImage(`${base}sprites/fish/${sp.id}_${i}.png`);
    sheets.set(`${sp.id}_${i}`, toImageData(img));
  })));
}

/** 그림 파일(가로로 붙은 2프레임)에서 한 프레임을 점 도화지로 옮긴다 */
function frameCanvas(sheet: ImageData, frame: number): PixelCanvas {
  const w = sheet.width / 2;
  const pc = new PixelCanvas(w, sheet.height);
  for (let y = 0; y < sheet.height; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * sheet.width + x + frame * w) * 4;
      const a = sheet.data[i + 3];
      if (a > 0) pc.set(x, y, (sheet.data[i] << 16) | (sheet.data[i + 1] << 8) | sheet.data[i + 2], a);
    }
  }
  return pc;
}

/** 색 변이면 그림의 색만 바꾼다(모양은 그대로). 눈동자·외곽선 같은 어두운 점은 남긴다 */
function recolor(pc: PixelCanvas, variant: VariantId): PixelCanvas {
  if (variant === '') return pc;
  const ramp = VARIANT_RAMP[variant];
  return pc.recolored((color) => {
    const lum = ((color >> 16) & 0xff) * 0.3 + ((color >> 8) & 0xff) * 0.59 + (color & 0xff) * 0.11;
    return lum < KEEP_DARK ? color : mix(ramp.dark, ramp.light, (lum - KEEP_DARK) / (255 - KEEP_DARK));
  });
}

/** 테두리를 두를지에 따라 캔버스로 옮긴다 */
function finish(pc: PixelCanvas, outline: Outline): HTMLCanvasElement {
  return outline === 'none' ? pc.toCanvas() : pc.outlined(OUTLINE_COLOR[outline]).toCanvas();
}

/** 종·단계·테두리·색 변이별 헤엄 2프레임 텍스처. 머리는 오른쪽을 본다. 처음 쓸 때 만들어 저장해 둔다 */
export function fishFrames(speciesId: string, stage: GrownStage, outline: Outline, variant: VariantId): [Texture, Texture] {
  const key = `${speciesId}|${stage}|${outline}|${variant}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sheet = sheets.get(`${speciesId}_${STAGE_INDEX[stage]}`);
  if (!sheet) throw new Error(`불러오지 않은 그림: ${speciesId} ${stage}`);
  const frames = [0, 1].map((f) => Texture.from(finish(recolor(frameCanvas(sheet, f), variant), outline))) as [Texture, Texture];
  cache.set(key, frames);
  return frames;
}

const canvasCache = new Map<string, HTMLCanvasElement>();

/** 사진처럼 2D 캔버스에 그릴 때 쓰는 물고기 그림(헤엄 첫 프레임). 머리는 오른쪽을 본다 */
export function fishCanvas(speciesId: string, stage: GrownStage, outline: Outline, variant: VariantId): HTMLCanvasElement {
  const key = `${speciesId}|${stage}|${outline}|${variant}`;
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const sheet = sheets.get(`${speciesId}_${STAGE_INDEX[stage]}`);
  if (!sheet) throw new Error(`불러오지 않은 그림: ${speciesId} ${stage}`);
  const canvas = finish(recolor(frameCanvas(sheet, 0), variant), outline);
  canvasCache.set(key, canvas);
  return canvas;
}

/** 실루엣 색: 어두운 도감 칸 바탕에서도 모양이 보이게 바탕보다 조금 밝은 푸른 회색 */
const SILHOUETTE_COLOR = 0x35565a;

/** 아직 모르는 종(도감에서 못 연 종)의 성체 그림자: 모양만 남기고 한 색으로 칠한다 */
export function fishSilhouette(speciesId: string): HTMLCanvasElement {
  const key = `${speciesId}|silhouette`;
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const sheet = sheets.get(`${speciesId}_${STAGE_INDEX.adult}`);
  if (!sheet) throw new Error(`불러오지 않은 그림: ${speciesId} adult`);
  const canvas = frameCanvas(sheet, 0).recolored(() => SILHOUETTE_COLOR).toCanvas();
  canvasCache.set(key, canvas);
  return canvas;
}

/** 알 그림(작은 진주알)을 2D 캔버스로 */
export function eggCanvas(): HTMLCanvasElement {
  const hit = canvasCache.get('egg');
  if (hit) return hit;
  // 모래 바닥 위에서도 보이게: 7×9 진주알 + 진한 갈색 테두리(흰 테두리는 밝은 모래에 묻혔음), 왼쪽 위 반짝임·오른쪽 아래 그늘
  const pc = new PixelCanvas(7, 9);
  pc.ellipse(3, 4, 3, 4, (x, y) => (x <= 2 && y <= 2 ? 0xffffff : x + y >= 8 ? 0xf0b878 : 0xffe6c4));
  const canvas = pc.outlined(0x5a3410).toCanvas();
  canvasCache.set('egg', canvas);
  return canvas;
}

/** 알 그림(작은 진주알) */
export function eggTexture(): Texture {
  const hit = cache.get('egg');
  if (hit) return hit[0];
  const tex = Texture.from(eggCanvas());
  cache.set('egg', [tex, tex]);
  return tex;
}

/** 바닥 가까이에서 지내는 종인지 */
export function swimsLow(speciesId: string): boolean {
  return LOW_SPECIES.has(speciesId);
}
