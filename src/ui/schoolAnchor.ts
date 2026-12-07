// 무리의 중심점: 정해진 영역 안을 천천히 떠돌고, 무리 물고기들이 이 점을 따라 헤엄친다.
import type { Rect } from './fishSprite';

/** 무리 중심이 움직이는 속도(점/초) */
const SPEED = 6;
/** 대형 크기를 알기 전 기본 여백 */
const MARGIN = 18;

export class SchoolAnchor {
  private readonly area: Rect;
  private px: number;
  private py: number;
  private targetX = 0;
  private targetY = 0;
  /** 무리 대형의 반 너비·반 높이: 중심이 영역 가장자리에서 이만큼 안쪽으로만 다녀야 물고기가 밖으로 안 나감 */
  private halfW = MARGIN;
  private halfH = MARGIN * 0.6;

  constructor(area: Rect) {
    this.area = area;
    this.pickTarget();
    this.px = this.targetX;
    this.py = this.targetY;
    this.pickTarget();
  }

  get x(): number { return this.px; }
  get y(): number { return this.py; }

  /** 무리 대형 크기가 바뀌면 다닐 범위를 다시 잡고, 지금 위치·목표도 그 범위 안으로 당긴다 */
  setSpread(halfW: number, halfH: number): void {
    if (halfW === this.halfW && halfH === this.halfH) return;
    this.halfW = halfW;
    this.halfH = halfH;
    const b = this.bounds();
    this.px = Math.min(Math.max(this.px, b.left), b.right);
    this.py = Math.min(Math.max(this.py, b.top), b.bottom);
    this.pickTarget();
  }

  /** 중심이 다닐 수 있는 범위. 대형이 영역보다 크면 영역 가운데로 모인다 */
  private bounds(): { left: number; right: number; top: number; bottom: number } {
    const cx = this.area.x + this.area.w / 2, cy = this.area.y + this.area.h / 2;
    const left = Math.min(cx, this.area.x + this.halfW), right = Math.max(cx, this.area.x + this.area.w - this.halfW);
    const top = Math.min(cy, this.area.y + this.halfH), bottom = Math.max(cy, this.area.y + this.area.h - this.halfH);
    return { left, right, top, bottom };
  }

  private pickTarget(): void {
    const b = this.bounds();
    this.targetX = b.left + Math.random() * (b.right - b.left);
    this.targetY = b.top + Math.random() * (b.bottom - b.top);
  }

  /** 목표점으로 다가가고, 도착하면 새 목표를 고른다 */
  update(dtSec: number): void {
    const dx = this.targetX - this.px, dy = this.targetY - this.py;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) { this.pickTarget(); return; }
    const step = Math.min(dist, SPEED * dtSec);
    this.px += (dx / dist) * step;
    this.py += (dy / dist) * step;
  }
}
