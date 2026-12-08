// 픽셀 물고기 한 마리: 꼬리 2프레임을 번갈아 보이며, 정해진 영역 안에서 이리저리(또는 무리 중심을 따라) 헤엄치는 장식 움직임.
import { Container, Rectangle, Sprite, type Texture } from 'pixi.js';

export interface Rect { x: number; y: number; w: number; h: number }
/** 따라갈 점(무리 중심) */
export interface SwimTarget { readonly x: number; readonly y: number }

/** 무리를 따라갈 때 최소 속도(무리 중심보다 빨라야 뒤처지지 않음) */
const FOLLOW_SPEED = 10;
/** 혼자 다닐 때: 가로로 이만큼(점) 넘게 떨어진 곳으로 갈 때만 몸을 돌린다 */
const WANDER_TURN_GAP = 0.5;
/** 따라갈 때: 제자리까지 이만큼(점) 넘게 떨어졌으면 그쪽으로 몸을 돌린다. 그보다 가까우면 대상이 가는 쪽을 본다 */
const FOLLOW_TURN_GAP = 2;
/** 대상이 한 프레임에 이보다 적게(점) 움직였으면 방향이 바뀐 걸로 치지 않는다(무리가 덜컹거리며 뒤집히지 않게) */
const LEADER_MOVE_MIN = 0.05;
/** 몸짓(콩콩 뛰기·빙글 돌기) 한 번의 길이(초) */
const EMOTE_SEC = 0.9;

/** 재주 몸짓: 콩콩 뛰기 / 빙글 돌기 */
export type Emote = 'hop' | 'spin';
/** 몸짓별로 몸 그림을 움직이는 방법(t = 시작한 뒤 지난 초) */
const EMOTES: Record<Emote, (sprite: Sprite, t: number) => void> = {
  hop: (sprite, t) => { sprite.y = -Math.round(Math.abs(Math.sin(t * Math.PI * 3)) * 4); },
  spin: (sprite, t) => { sprite.scale.x = Math.floor(t / 0.11) % 2 === 0 ? 1 : -1; },
};

export class FishSprite {
  private readonly root = new Container();
  private readonly sprite: Sprite;
  private frames: [Texture, Texture];
  private area: Rect;
  /** 픽셀이 뭉개지지 않게 화면엔 반올림해서 찍고, 실제 위치는 소수로 들고 있는다 */
  private px = 0;
  private py = 0;
  private targetX = 0;
  private targetY = 0;
  private readonly speed: number;
  private frameTime = 0;
  private frameIndex = 0;
  /** 무리 중심과, 그 중심에서 내 자리까지의 거리. 무리가 아니면 null */
  private leader: SwimTarget | null = null;
  private offsetX = 0;
  private offsetY = 0;
  /** 바라보는 쪽(1 = 오른쪽, -1 = 왼쪽). 옆으로는 이쪽으로만 헤엄친다 */
  private facing: 1 | -1 = 1;
  /** 따라가는 대상의 지난 프레임 가로 위치(대상이 가는 방향을 재려고). 없으면 null */
  private lastLeaderX: number | null = null;
  /** 하고 있는 몸짓과 남은 시간(초) */
  private emoteKind: Emote | null = null;
  private emoteLeft = 0;

  constructor(frames: [Texture, Texture], area: Rect, onTap?: () => void) {
    this.frames = frames;
    this.area = area;
    this.speed = 6 + Math.random() * 8;
    this.sprite = new Sprite(frames[0]);
    this.sprite.anchor.set(0.5);
    this.root.addChild(this.sprite);
    if (onTap) {
      // 작은 물고기도 누르기 쉽게 누르는 범위를 넉넉히(픽셀 단위)
      const w = Math.max(10, frames[0].width + 4);
      const h = Math.max(8, frames[0].height + 4);
      this.root.eventMode = 'static';
      this.root.cursor = 'pointer';
      this.root.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
      this.root.on('pointertap', onTap);
    }
    const start = this.randomPoint();
    this.px = start.x;
    this.py = start.y;
    this.pickTarget();
    this.place();
  }

  get view(): Container { return this.root; }
  get x(): number { return Math.round(this.px); }
  get y(): number { return Math.round(this.py); }
  get width(): number { return this.frames[0].width; }
  get height(): number { return this.frames[0].height; }

  /** 자라거나 라이벌이 되어 그림이 바뀌면 위치는 그대로 두고 그림만 바꾼다 */
  setFrames(frames: [Texture, Texture]): void {
    this.frames = frames;
    this.sprite.texture = frames[this.frameIndex];
  }

  /** 무리 중심을 따라 헤엄치게 한다. null이면 다시 혼자 돌아다닌다 */
  follow(leader: SwimTarget | null, offsetX = 0, offsetY = 0): void {
    if (this.leader && !leader) this.pickTarget();
    if (leader !== this.leader) this.lastLeaderX = null; // 대상이 바뀌면 방향 재기를 새로 시작
    this.leader = leader;
    this.offsetX = offsetX;
    this.offsetY = offsetY;
  }

  /** 영역 안의 아무 점. 큰 물고기도 어항 밖으로 잘리지 않게 몸 크기 절반만큼 안쪽에서 고른다 */
  private randomPoint(): { x: number; y: number } {
    const hw = this.frames[0].width / 2;
    const hh = this.frames[0].height / 2;
    const left = this.area.x + hw;
    const top = Math.max(this.area.y, hh + 2);
    const w = Math.max(0, this.area.w - hw * 2);
    const h = Math.max(0, this.area.y + this.area.h - top);
    return { x: left + Math.random() * w, y: top + Math.random() * h };
  }

  private pickTarget(): void {
    const p = this.randomPoint();
    this.targetX = p.x;
    this.targetY = p.y;
  }

  private place(): void {
    this.root.position.set(Math.round(this.px), Math.round(this.py));
  }

  /** 목표점으로 다가가고, 도착하면 잠깐 머물다 새 목표를 고른다. 가는 방향으로 몸을 돌리고 꼬리를 흔든다 */
  update(dtSec: number): void {
    if (this.leader) {
      this.targetX = this.leader.x + this.offsetX;
      this.targetY = this.leader.y + this.offsetY;
    }
    const dx = this.targetX - this.px;
    const dy = this.targetY - this.py;
    const dist = Math.hypot(dx, dy);
    this.chooseFacing(dx);
    if (dist < 1) {
      if (!this.leader && Math.random() < dtSec * 0.8) this.pickTarget();
    } else {
      const step = Math.min(dist, (this.leader ? Math.max(this.speed, FOLLOW_SPEED) : this.speed) * dtSec);
      const moveX = (dx / dist) * step;
      // 옆으로는 바라보는 쪽으로만 움직인다(물고기는 뒤로 헤엄치지 않음). 반대쪽 작은 어긋남은 위아래만 움직이며 무리가 다가오길 기다린다
      if (Math.sign(moveX) === this.facing) this.px += moveX;
      this.py += (dy / dist) * step * 0.6; // 위아래보다 옆으로 더 많이 헤엄친다
    }
    this.sprite.scale.x = this.facing;
    this.frameTime += dtSec * (dist < 1 ? 2 : 5);
    const next = Math.floor(this.frameTime) % 2;
    if (next !== this.frameIndex) {
      this.frameIndex = next;
      this.sprite.texture = this.frames[next];
    }
    this.place();
    this.updateEmote(dtSec);
  }

  /**
   * 바라볼 쪽을 정한다. 혼자 다니면 가는 쪽. 따라가면 제자리가 멀 땐 그쪽, 가까우면 대상(무리 중심·단짝)이 움직이는 쪽.
   * 무리 속에서 제자리 근처의 작은 어긋남으로 자꾸 뒤집히지 않게 하면서도, 무리가 방향을 틀면 같이 돈다.
   */
  private chooseFacing(dx: number): void {
    if (!this.leader) {
      this.lastLeaderX = null;
      if (Math.abs(dx) > WANDER_TURN_GAP) this.facing = dx > 0 ? 1 : -1;
      return;
    }
    const moved = this.lastLeaderX === null ? 0 : this.leader.x - this.lastLeaderX;
    this.lastLeaderX = this.leader.x;
    if (Math.abs(dx) > FOLLOW_TURN_GAP) this.facing = dx > 0 ? 1 : -1;
    else if (Math.abs(moved) > LEADER_MOVE_MIN) this.facing = moved > 0 ? 1 : -1;
  }

  /** 재주 몸짓을 한 번 한다(가르치기 기능 2·쓰다듬기 기능 3에서 부름) */
  emote(kind: Emote): void {
    this.emoteKind = kind;
    this.emoteLeft = EMOTE_SEC;
  }

  /** 몸짓 중이면 몸 그림만 들썩이거나 뒤집는다(헤엄 위치는 그대로) */
  private updateEmote(dtSec: number): void {
    if (!this.emoteKind) return;
    this.emoteLeft -= dtSec;
    const t = EMOTE_SEC - this.emoteLeft;
    if (this.emoteLeft <= 0) {
      this.sprite.y = 0;
      this.sprite.scale.x = this.facing; // 빙글 돌기가 끝나면 원래 바라보던 쪽으로
      this.emoteKind = null;
      return;
    }
    EMOTES[this.emoteKind](this.sprite, t);
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
