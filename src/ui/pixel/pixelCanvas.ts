// 픽셀 그림을 점 하나씩 찍는 작은 도화지. 물고기·배경 그림이 같이 쓴다.

/** 0xRRGGBB 색을 f배 밝게/어둡게(1보다 크면 밝게) */
export function shade(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * f));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * f));
  const b = Math.min(255, Math.round((color & 0xff) * f));
  return (r << 16) | (g << 8) | b;
}

/** 두 색을 t(0~1) 비율로 섞는다 */
export function mix(a: number, b: number, t: number): number {
  const ch = (shift: number) => Math.round(((a >> shift) & 0xff) * (1 - t) + ((b >> shift) & 0xff) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export class PixelCanvas {
  readonly w: number;
  readonly h: number;
  private readonly rgba: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8ClampedArray(w * h * 4);
  }

  /** 점 하나. 범위 밖은 무시 */
  set(x: number, y: number, color: number, alpha = 255): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.rgba[i] = (color >> 16) & 0xff;
    this.rgba[i + 1] = (color >> 8) & 0xff;
    this.rgba[i + 2] = color & 0xff;
    this.rgba[i + 3] = alpha;
  }

  /** 그 점이 칠해져 있는지 */
  filled(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.rgba[(y * this.w + x) * 4 + 3] > 0;
  }

  rect(x: number, y: number, w: number, h: number, color: number, alpha = 255): void {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) this.set(x + xx, y + yy, color, alpha);
  }

  /** 꽉 찬 타원 */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: (x: number, y: number) => number): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / Math.max(0.5, rx);
        const dy = (y - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1) this.set(x, y, color(x, y));
      }
    }
  }

  /** 칠해진 그림 둘레에 1칸짜리 테두리를 두른 새 도화지(크기 +2) */
  outlined(color: number): PixelCanvas {
    const out = new PixelCanvas(this.w + 2, this.h + 2);
    for (let y = -1; y <= this.h; y++) {
      for (let x = -1; x <= this.w; x++) {
        if (this.filled(x, y)) continue;
        if (this.filled(x - 1, y) || this.filled(x + 1, y) || this.filled(x, y - 1) || this.filled(x, y + 1)) out.set(x + 1, y + 1, color);
      }
    }
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.rgba[i + 3] === 0) continue;
        out.set(x + 1, y + 1, (this.rgba[i] << 16) | (this.rgba[i + 1] << 8) | this.rgba[i + 2], this.rgba[i + 3]);
      }
    }
    return out;
  }

  /** 칠해진 점마다 색을 바꾼 새 도화지(투명도는 그대로) */
  recolored(change: (color: number) => number): PixelCanvas {
    const out = new PixelCanvas(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.rgba[i + 3] === 0) continue;
        out.set(x, y, change((this.rgba[i] << 16) | (this.rgba[i + 1] << 8) | this.rgba[i + 2]), this.rgba[i + 3]);
      }
    }
    return out;
  }

  /** 브라우저 캔버스로 옮긴다(텍스처로 쓰기 위해) */
  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(this.rgba), this.w, this.h), 0, 0);
    return canvas;
  }
}
