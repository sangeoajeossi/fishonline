// 어항 화면: 지금 구역 하나를 320×180 픽셀로 그리고 정수 배율로 키운다. 바다 데이터에 맞춰 물고기를 만들고·바꾸고·지우며,
// 무리 물고기는 한 덩어리로, 단짝은 곁을 따라 헤엄치게 하고, 거품·빛줄기·해초 흔들림·밤·예보 테두리·구경거리(고래상어·야광·대번식)와,
// 픽셀과 따로 선명한 글자(이름·이름표)를 그린다. 예보 문구는 위 줄(topBar.ts)에 있다.
import { Application, Container, Graphics, Sprite, Text, TextureSource } from 'pixi.js';
import { t } from '../i18n';
import { isEgg, stageOf } from '../sim/body';
import { isThreat, noticedForecasts } from '../sim/forecasts';
import { isRival } from '../sim/rivals';
import { schoolOf } from '../sim/schools';
import type { Fish, ForecastKindId, World } from '../sim/types';
import { isNightAt } from '../sim/zones';
import { FishSprite, type Emote, type Rect } from './fishSprite';
import { followTurnedScreen } from './fullscreen';
import { eggTexture, fishFrames, swimsLow, type Outline } from './pixel/fishArt';
import { ART_SIDE, FLOOR_Y, TANK_H, TANK_W, tankArt } from './pixel/tankArt';
import { whaleTexture } from './pixel/whaleArt';
import { mix } from './pixel/pixelCanvas';
import { SchoolAnchor } from './schoolAnchor';

/** 머리 위에 띄울 이름과 색 */
export interface FishLabel {
  text: string;
  color: number;
}

interface Tracked {
  sprite: FishSprite;
  /** 지금 그림의 단계·테두리(바뀌면 그림만 바꿈) */
  look: string;
  label: Text | null;
}

/** 거품·바다눈 수 */
const PARTICLES = 26;
/** 구경거리 연출 알갱이 수 */
const SPECTACLE_MOTES = 90;
/** 어항 가장자리 여백 */
const EDGE = 12;
/** 친구의 물고기 머리 위 이름 색 */
const FRIEND_TAG_COLOR = 0xffe27a;
/** 고래상어가 어항을 한 번 가로지르는 데 걸리는 시간(초) */
const WHALE_CROSS_SEC = 36;
/** 진행 중인 구경거리가 거품·바다눈에 입히는 색(없는 종류는 원래 색) */
const PARTICLE_TINT: Partial<Record<ForecastKindId, { color: number; alpha: number }>> = {
  bloom: { color: 0xc6f59a, alpha: 0.9 },
  glow: { color: 0x7df9ff, alpha: 1 },
};
/** 무리 안 옆자리 간격 = 몸 너비 × 이 값(코끝과 앞 물고기 꼬리 사이가 조금 떨어지게) */
const SCHOOL_GAP_X = 1.3;
/** 무리 안 윗줄·아랫줄 간격 = 몸 높이 × 이 값(위아래 줄이 겹치지 않게) */
const SCHOOL_GAP_Y = 1.1;
/** 돌진할 상대가 없거나 달아날 때 가는 거리(점) */
const DASH_REACH = 26;
/** 고를 것(성체 선택·갈림길)이 떠 있는 내 물고기 이름표 색 */
const CHOICE_TAG_COLOR = 0xf2d04b;
/** 단짝 뒤 자리: 두 몸 너비 합 × 이 값만큼 꼬리 쪽 뒤에 */
const BUDDY_GAP = 0.6;

/** 하루 중 바다 빛: 낮 / 해질녘(17시) / 밤(18~4시) / 새벽(5시) */
type DayPhase = 'day' | 'dusk' | 'night' | 'dawn';
/**
 * 때마다 물 위에 곱하기로 덮는 색(곱하기라 밝은 곳·어두운 곳이 함께 푸르게 가라앉는다 — 검은 막을 한 장 덮으면 모니터만 어두워진 느낌이라 사용자 지적).
 * top = 수면 쪽, bottom = 바닥 쪽(깊을수록 짙게), edge = 좌우 끝에 한 번 더 곱하는 색(달빛이 가운데만 닿는 느낌)
 */
const PHASE_LOOK: Record<Exclude<DayPhase, 'day'>, { top: number; bottom: number; edge: number }> = {
  dusk: { top: 0xffc49a, bottom: 0x9a86a8, edge: 0xf4eeee },
  night: { top: 0x5a72c0, bottom: 0x141e52, edge: 0xe4e8f2 },
  dawn: { top: 0xf2c4dc, bottom: 0x6a78b0, edge: 0xeeecf4 },
};
/** 깊은 바다는 낮에도 한 번 더 곱해 조금 어둡게 */
const DEEP_TINT = 0xd8dce8;
/** 어둡기 띠 하나의 높이(점). 픽셀 그림처럼 계단진 그러데이션 */
const NIGHT_BAND = 6;
/** 밤에 떠다니며 깜빡이는 발광 플랑크톤 수(얕은 바다 / 깊은 바다 — 깊은 바다가 더 많다) */
const NIGHT_SPECKS = { shallow: 14, deep: 26 };

/** 두 색을 곱한다(채널마다 a×b/255) */
function multiply(a: number, b: number): number {
  const ch = (shift: number) => Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** 바다 시각의 때 */
function phaseAt(tick: number): DayPhase {
  const h = tick % 24;
  if (h === 17) return 'dusk';
  if (h === 5) return 'dawn';
  return isNightAt(tick) ? 'night' : 'day';
}

interface Formation {
  /** 무리 중심에서 각 자리까지의 거리(물고기 id 순서) */
  slots: { x: number; y: number }[];
  /** 대형 전체의 반 너비·반 높이(몸 크기 포함) */
  halfW: number;
  halfH: number;
}

/** count마리를 가로로 긴 엇갈린 줄로 세운다: 줄마다 반 칸씩 밀어서 물고기 떼처럼 보이게, 간격은 몸 크기에 맞춘다 */
function schoolFormation(count: number, bodyW: number, bodyH: number): Formation {
  const gapX = bodyW * SCHOOL_GAP_X;
  const gapY = bodyH * SCHOOL_GAP_Y;
  const cols = Math.max(1, Math.ceil(Math.sqrt(count * 2)));
  const raw = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    return { x: (i % cols) * gapX + (row % 2 ? gapX / 2 : 0), y: row * gapY };
  });
  const minX = Math.min(...raw.map((p) => p.x)), maxX = Math.max(...raw.map((p) => p.x));
  const minY = Math.min(...raw.map((p) => p.y)), maxY = Math.max(...raw.map((p) => p.y));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return {
    slots: raw.map((p) => ({ x: p.x - cx, y: p.y - cy })),
    halfW: (maxX - minX + bodyW) / 2,
    halfH: (maxY - minY + bodyH) / 2,
  };
}

export class TankView {
  private readonly app = new Application();
  /** 픽셀 세상(정수 배율로 키움) */
  private readonly tank = new Container();
  private readonly background = new Sprite();
  private readonly rays = new Graphics();
  private readonly sway = new Sprite();
  /** 고래상어 구경거리가 진행 중일 때만 보이는 손님 */
  private readonly whale = new Sprite();
  private readonly eggLayer = new Container();
  /** 바닥의 내 알들과 그 위 이름표(알이 잘 보이게 「🥚 이름」, 살짝 들썩임) */
  private eggs: { sprite: Sprite; label: Text; baseY: number }[] = [];
  private readonly fishLayer = new Container();
  private readonly particles = new Graphics();
  /** 구경거리 연출(대번식의 연두 안개·플랑크톤 알갱이, 야광 바다의 빛점) */
  private readonly spectacleFx = new Graphics();
  /** 구경거리 연출용 떠다니는 알갱이 */
  private readonly motes: { x: number; y: number; v: number; p: number }[] = [];
  /** 때(해질녘·밤·새벽)마다 물 위에 덮는 색: 위는 옅고 바닥으로 갈수록 짙은 계단 그러데이션 */
  private readonly night = new Graphics();
  /** 밤에만: 어둠 위에서 빛나는 것들(수면의 달빛 물결·옅은 달빛 줄기·발광 플랑크톤). 어둠 층 위라 어두워지지 않는다 */
  private readonly nightGlow = new Graphics();
  /** 지금 때(시간이 넘어갈 때 정함) */
  private phase: DayPhase = 'day';
  /** 발광 플랑크톤: 자리·깜빡임 박자 */
  private readonly specks: { x: number; y: number; p: number }[] = [];
  /** 그림(320×180) 밖으로 남는 위·아래를 물빛·모래로 이어 칠하는 층(검은 빈 곳 대신) */
  private readonly extension = new Graphics();
  /** 지금 화면에 보이는 영역(그림 좌표): 그림보다 넓으면 음수·TANK 밖까지 */
  private view = { x: 0, y: 0, w: TANK_W, h: TANK_H };
  private readonly border = new Graphics();
  /** 픽셀 배율과 따로 그리는 선명한 글자 */
  private readonly overlay = new Container();
  private readonly tracked = new Map<number, Tracked>();
  /** 바다에서 빠져 사라지는 중인 물고기 그림(잡아먹힘·떠남). 다 사라지면 지운다 */
  private leaving: FishSprite[] = [];
  /** 정보 창으로 고른 물고기 id(없으면 -1)와, 그 물고기 머리 위에 뜨는 ▼ 표시 */
  private selectedId = -1;
  private readonly selectMark = new Text({ text: '▼', style: { fontSize: 14, fill: 0xffe27a, fontWeight: 'bold', stroke: { color: 0x081a2c, width: 3 } } });
  /** 사냥 연출을 이미 한 바다 시각과 그 시각에 보여 준 사냥 수(다시 그릴 때 같은 사냥을 또 보여 주지 않고, 갈림길 덫처럼 시간 중간에 생긴 사냥만 더 보여 줌) */
  private huntTick = -1;
  private huntsPlayed = 0;
  /** 종 id → 그 종 무리의 중심점 */
  private readonly schools = new Map<string, SchoolAnchor>();
  /** 물고기를 눌렀을 때 알릴 곳(정보 줄 띄우기·쓰다듬기 등) */
  private readonly tapListeners: ((fishId: number) => void)[] = [];
  /** 매 프레임 불러 줄 곳(반짝이·혼잣말 등 덧붙인 기능) */
  private readonly frameListeners: ((dt: number) => void)[] = [];
  /** 내 물고기·친구 물고기가 아닌 물고기의 머리 위 이름을 정하는 곳(☆지켜보기 등) */
  private readonly labelProviders: ((fish: Fish) => FishLabel | null)[] = [];
  private readonly drops: { x: number; y: number; v: number }[] = [];
  private scale = 1;
  private zoneId = -1;
  private time = 0;
  private lastWorld: Readonly<World> | null = null;
  /** 지금 이 구역에서 진행 중인 구경거리(없으면 null) */
  private spectacle: ForecastKindId | null = null;
  /** 지금 구역에서 헤엄칠 영역: 어디서나 헤엄치는 종 / 바닥 근처 종(바위벽은 뺌) */
  private openArea: Rect = { x: EDGE, y: 16, w: TANK_W - EDGE * 2, h: FLOOR_Y - 36 };
  private lowArea: Rect = { x: EDGE, y: FLOOR_Y - 46, w: TANK_W - EDGE * 2, h: 38 };

  constructor(onSelect: (fishId: number) => void) {
    this.tapListeners.push(onSelect);
  }

  // ── 덧붙인 기능(src/ui/extras)이 어항에 끼어드는 자리 ──
  /** 물고기를 누를 때마다 불린다 */
  onTap(listener: (fishId: number) => void): void { this.tapListeners.push(listener); }
  /** 매 프레임 불린다(dt = 초) */
  onFrame(listener: (dt: number) => void): void { this.frameListeners.push(listener); }
  /** 머리 위 이름을 정하는 곳을 더한다. 마지막으로 바다를 다시 그릴 때부터 반영된다 */
  addLabelProvider(provider: (fish: Fish) => FishLabel | null): void { this.labelProviders.push(provider); }
  /** 픽셀 세상(320×180 점 좌표)에 무언가 얹을 층 */
  get pixelLayer(): Container { return this.tank; }
  /** 화면 좌표로 선명한 글자·말풍선을 얹을 층 */
  get screenLayer(): Container { return this.overlay; }
  /** 지금 그린 바다(아직 없으면 null) */
  get world(): Readonly<World> | null { return this.lastWorld; }
  /** 어항에 지금 헤엄치는 물고기 id */
  visibleFishIds(): number[] { return [...this.tracked.keys()]; }
  /** 그 물고기의 머리 위 한가운데(화면 좌표). 없으면 null */
  fishHeadOnScreen(fishId: number): [number, number] | null {
    const tr = this.tracked.get(fishId);
    return tr ? this.toScreen(tr.sprite.x, tr.sprite.y - tr.sprite.height / 2) : null;
  }
  /** 그 물고기의 몸 한가운데(점 좌표). 없으면 null */
  fishCenter(fishId: number): [number, number] | null {
    const tr = this.tracked.get(fishId);
    return tr ? [tr.sprite.x, tr.sprite.y] : null;
  }
  /** 그 물고기가 재주 몸짓을 한 번 한다 */
  emote(fishId: number, kind: Emote): void { this.tracked.get(fishId)?.sprite.emote(kind); }
  /**
   * 그 물고기가 짧게 돌진한다(행동 연출 기능 11). target이 있으면 그 물고기 쪽으로(away면 그 반대쪽으로),
   * 없으면 바라보는 쪽 앞으로. 그 물고기가 바다 화면에 없으면 아무것도 안 한다. 닿기까지 걸릴 시간(초)을 돌려준다
   */
  dash(fishId: number, targetId: number | null, away = false): number {
    const me = this.tracked.get(fishId)?.sprite;
    if (!me) return 0;
    const other = targetId === null ? undefined : this.tracked.get(targetId)?.sprite;
    let dirX = me.heading as number;
    let dirY = 0;
    if (other) {
      const len = Math.hypot(other.x - me.x, other.y - me.y) || 1;
      dirX = (other.x - me.x) / len;
      dirY = (other.y - me.y) / len;
    }
    if (away) { dirX = -dirX; dirY = -dirY; }
    // 상대 쪽으로 갈 땐 상대 몸 바로 앞까지만, 그 밖엔 일정 거리만
    const reach = other && !away ? Math.max(4, Math.hypot(other.x - me.x, other.y - me.y) - other.width / 2) : DASH_REACH;
    return me.dash(me.x + dirX * reach, me.y + dirY * reach);
  }

  /** 정보 창으로 고른 물고기를 머리 위 ▼로 표시한다. null이면 표시를 지운다 */
  select(fishId: number | null): void {
    this.selectedId = fishId ?? -1;
    this.updateSelectMark();
  }

  /** 고른 물고기 머리 위에서 ▼가 살짝 위아래로 흔들리며 따라간다(그 물고기가 없으면 숨김) */
  private updateSelectMark(): void {
    const head = this.selectedId >= 0 ? this.fishHeadOnScreen(this.selectedId) : null;
    this.selectMark.visible = head !== null;
    if (head) this.selectMark.position.set(head[0], head[1] - 16 - Math.round((Math.sin(this.time * 5) + 1) * 2));
  }
  /** 점 좌표 → 화면 좌표 */
  pointOnScreen(x: number, y: number): [number, number] { return this.toScreen(x, y); }

  async init(host: HTMLElement): Promise<void> {
    TextureSource.defaultOptions.scaleMode = 'nearest'; // 픽셀 그림이 흐려지지 않게 가장 가까운 점으로 확대
    await this.app.init({ resizeTo: host, background: 0x050b14, antialias: false, roundPixels: true });
    host.appendChild(this.app.canvas);
    followTurnedScreen(this.app); // 폰 전체화면에서 바다를 90° 돌려도 누른 물고기가 맞게

    this.background.x = this.sway.x = -ART_SIDE; // 배경은 옆 여백까지 그려져 있어 그만큼 왼쪽에 놓는다
    this.whale.anchor.set(0.5);
    this.whale.visible = false;
    this.tank.addChild(this.extension, this.background, this.rays, this.sway, this.whale, this.eggLayer, this.fishLayer, this.particles, this.night, this.nightGlow, this.spectacleFx, this.border); // 구경거리(야광 등)는 빛이라 어둠 위에
    this.night.blendMode = 'multiply'; // 때의 색을 곱해서 덮는다(drawNight)
    this.selectMark.anchor.set(0.5, 1);
    this.selectMark.visible = false;
    this.overlay.addChild(this.selectMark);
    this.app.stage.addChild(this.tank, this.overlay);
    this.layout();
    for (let i = 0; i < PARTICLES; i++) this.drops.push({ x: this.randomSeaX(), y: Math.random() * TANK_H, v: 4 + Math.random() * 8 });
    // host 크기가 바뀌면(전체화면 ⛶ 등) 캔버스를 host 크기로 다시 맞추고 배율을 잡는다. Pixi의 resizeTo는 창 크기 변경만 따라가서 직접 부른다
    new ResizeObserver(() => requestAnimationFrame(() => { this.app.resize(); this.layout(); })).observe(host);
    this.app.ticker.add((t) => this.frame(t.deltaMS / 1000));
  }

  /** 화면에 꽉 차는 가장 큰 정수 배율로 키우고 가운데 놓는다 */
  /**
   * 바다 그림을 칸에 꽉 맞춰 키운다(정수 배율만 쓰면 칸이 조금만 모자라도 한 단계 작아져 검은 빈 곳이 컸음 — 사용자 지적).
   * 그래도 칸이 그림보다 길면 그림을 칸 아래(모래 바닥)에 붙이고, 남는 위쪽은 물빛으로 이어 칠한다(물기둥이 더 높아 보이게. 위쪽 질문 창도 물고기를 덜 가림)
   */
  private layout(): void {
    const { width, height } = this.app.screen;
    this.scale = Math.max(1, Math.min(width / TANK_W, height / TANK_H));
    this.tank.scale.set(this.scale);
    this.tank.position.set(Math.round((width - TANK_W * this.scale) / 2), Math.round(height - TANK_H * this.scale));
    const w = width / this.scale, h = height / this.scale;
    this.view = { x: -(w - TANK_W) / 2, y: -(h - TANK_H), w, h };
    this.stretchOpenArea();
    this.fitSwimWidth();
    this.drawExtension();
    this.drawNight(); // 보이는 영역이 바뀌면 어둠도 다시 덮는다
  }

  /** 화면에 보이는 바다 그림의 왼쪽·오른쪽 끝(점 좌표). 16:9보다 긴 화면은 옆 여백(ART_SIDE)까지, 그보다 더 길면 그림 끝까지 */
  private seaSpan(): [number, number] {
    return [Math.max(this.view.x, -ART_SIDE), Math.min(this.view.x + this.view.w, TANK_W + ART_SIDE)];
  }

  /** 보이는 바다 폭 안의 아무 x(거품·플랑크톤이 옆 여백에도 떠다니게) */
  private randomSeaX(): number {
    const [left, right] = this.seaSpan();
    return left + Math.random() * (right - left);
  }

  /**
   * 헤엄칠 영역의 좌우를 보이는 바다 폭에 맞춘다(긴 화면은 옆 여백까지 헤엄침, 16:9면 예전처럼 가운데만 — 안 보이는 곳으로 나가지 않게).
   * 바위벽이 있는 쪽은 벽 앞까지. 물고기·무리 중심이 같은 영역 객체를 보므로 값만 바꾼다
   */
  private fitSwimWidth(): void {
    if (this.zoneId < 0) return;
    const art = tankArt(this.zoneId);
    const [left, right] = this.seaSpan();
    const x = art.wallLeft > 0 ? EDGE + art.wallLeft : Math.round(left) + EDGE;
    const end = art.wallRight > 0 ? TANK_W - EDGE - art.wallRight : Math.round(right) - EDGE;
    for (const area of [this.openArea, this.lowArea]) {
      area.x = x;
      area.w = end - x;
    }
  }

  /** 어디서나 헤엄치는 종의 영역을 위로 이어 칠한 물까지 넓힌다(바닥 쪽 끝은 그대로). 물고기·무리 중심이 같은 영역 객체를 보므로 값만 바꾼다 */
  private stretchOpenArea(): void {
    const bottom = FLOOR_Y - 20;
    this.openArea.y = Math.round(this.view.y) + 16;
    this.openArea.h = bottom - this.openArea.y;
  }

  /** 그림 밖 위쪽을 물 맨 위 색으로 칠한다(구역이 바뀌거나 크기가 바뀔 때) */
  private drawExtension(): void {
    const g = this.extension;
    g.clear();
    if (this.zoneId < 0) return;
    const art = tankArt(this.zoneId);
    const v = this.view;
    const [left, right] = this.seaSpan(); // 그림이 있는 폭만(그 밖은 검게 둔다)
    if (v.y < 0) g.rect(left, v.y, right - left, -v.y + 1).fill(art.waterTop);
    // 옆으로 넓은 화면에서 좌우가 남는 건 그대로 둔다(억지로 칠하면 모래·물 무늬가 끊겨 더 어색함)
  }

  /** 바다 데이터에 맞춘다: 구역이 바뀌면 배경을 갈고, 물고기를 만들고·그림을 바꾸고·지운다. 내 물고기와 친구의 물고기엔 머리 위 이름을 단다. tagColor = 내 물고기 이름 색 */
  sync(world: Readonly<World>, tagColor: number): void {
    this.lastWorld = world;
    if (world.zoneId !== this.zoneId) this.changeZone(world.zoneId);

    const mine = world.fish.filter((f) => f.owner === 'player' && f.alive);
    const present = new Set<number>();
    for (const fish of world.fish) {
      if (!fish.alive || isEgg(fish)) continue;
      present.add(fish.id);
      const stage = stageOf(fish) as Exclude<ReturnType<typeof stageOf>, 'egg'>;
      // 테두리: 내 물고기 흰색, 라이벌 빨강, 단짝 분홍
      const outline: Outline = fish.owner === 'player' ? 'mine' : mine.some((m) => isRival(m, fish.id)) ? 'rival' : mine.some((m) => m.buddy?.ref.id === fish.id) ? 'buddy' : 'none';
      const look = `${stage}|${outline}`;
      const frames = fishFrames(fish.speciesId, stage, outline, fish.variant);
      const tr = this.tracked.get(fish.id);
      if (!tr) {
        const id = fish.id;
        const sprite = new FishSprite(frames, swimsLow(fish.speciesId) ? this.lowArea : this.openArea, () => this.tapFish(id));
        this.fishLayer.addChild(sprite.view);
        this.tracked.set(fish.id, { sprite, look, label: null });
      } else if (tr.look !== look) {
        tr.sprite.setFrames(frames);
        tr.look = look;
      }
      const now = this.tracked.get(fish.id)!;
      this.syncLabel(now, this.labelOf(fish, tagColor));
      this.syncSchool(world, fish, now.sprite);
    }
    this.syncBuddies(world);
    for (const speciesId of this.schools.keys()) {
      if (!world.fish.some((f) => f.alive && f.speciesId === speciesId && schoolOf(world, f).length > 0)) this.schools.delete(speciesId);
    }
    if (world.tick !== this.huntTick) {
      this.huntTick = world.tick;
      this.huntsPlayed = 0;
    }
    this.playHunts(world);
    // 바다에서 빠진 물고기는 바로 지우지 않고 흐려지며 사라지게(잡아먹힌 건 playHunts가 이미 번쩍이며 사라지게 함)
    for (const id of [...this.tracked.keys()]) {
      if (!present.has(id)) this.letGo(id, 0, false);
    }
    this.drawEggs(world, tagColor);
    this.drawStatic(world);
  }

  /** 머리 위 이름: 내 물고기는 이름(이름표 색, 고를 것이 떠 있으면 노란 「❓ 이름」), 그 밖엔 기능이 정한 이름(☆지켜보기 등)이 먼저, 없으면 친구 물고기는 ★주인 */
  private labelOf(fish: Fish, tagColor: number): FishLabel | null {
    if (fish.owner === 'player') {
      // 선택지가 떴다는 걸 어항에서 바로 알게 머리 위에 ❓
      const waiting = !!fish.pendingChoice || !!fish.eggPending || !!fish.unnamed;
      const name = fish.unnamed ? t('이름을 지어 주세요', 'Name me!') : fish.name;
      return waiting ? { text: `❓ ${name}`, color: CHOICE_TAG_COLOR } : { text: name, color: tagColor };
    }
    for (const provider of this.labelProviders) {
      const label = provider(fish);
      if (label) return label;
    }
    return fish.friend ? { text: `★${fish.ownerName}`, color: FRIEND_TAG_COLOR } : null;
  }

  /** 이름 글자를 원하는 모양에 맞춰 만들거나·바꾸거나·지운다 */
  private syncLabel(tr: Tracked, want: FishLabel | null): void {
    if (!want) {
      tr.label?.destroy();
      tr.label = null;
      return;
    }
    if (!tr.label) {
      tr.label = new Text({ text: want.text, style: { fontSize: 12, fill: want.color, fontWeight: 'bold' } });
      tr.label.anchor.set(0.5, 1);
      this.overlay.addChildAt(tr.label, 0);
    }
    if (tr.label.text !== want.text) tr.label.text = want.text;
    tr.label.style.fill = want.color;
  }

  /** 무리에 있는 물고기는 그 종 무리의 중심점을 따라가게 하고, 아니면 혼자 돌아다니게 한다 */
  private syncSchool(world: Readonly<World>, fish: Fish, sprite: FishSprite): void {
    const members = schoolOf(world, fish);
    if (members.length === 0) {
      sprite.follow(null);
      return;
    }
    let anchor = this.schools.get(fish.speciesId);
    if (!anchor) {
      anchor = new SchoolAnchor(swimsLow(fish.speciesId) ? this.lowArea : this.openArea);
      this.schools.set(fish.speciesId, anchor);
    }
    // 무리 안 자리: id 순서로 엇갈린 줄에 세우고, 간격은 무리에서 가장 큰 몸에 맞춰 서로 포개지지 않게 한다
    const sorted = [...members].sort((a, b) => a.id - b.id);
    const bodies = sorted.map((m) => fishFrames(m.speciesId, stageOf(m) as Exclude<ReturnType<typeof stageOf>, 'egg'>, 'none', m.variant)[0]);
    const form = schoolFormation(sorted.length, Math.max(...bodies.map((t) => t.width)), Math.max(...bodies.map((t) => t.height)));
    anchor.setSpread(form.halfW, form.halfH); // 대형이 커진 만큼 무리 중심이 어항 안쪽으로만 다니게
    const slot = form.slots[sorted.findIndex((m) => m.id === fish.id)];
    sprite.follow(anchor, slot.x, slot.y);
  }

  /** 단짝이 있는 내 물고기는(무리에 낀 게 아니면) 단짝의 꼬리 쪽 뒤 아래에서 따라다니게 한다(단짝이 돌면 자리도 꼬리 쪽으로 뒤집힘) */
  private syncBuddies(world: Readonly<World>): void {
    for (const fish of world.fish) {
      if (fish.owner !== 'player' || !fish.alive || !fish.buddy || schoolOf(world, fish).length > 0) continue;
      const me = this.tracked.get(fish.id);
      const partner = this.tracked.get(fish.buddy.ref.id);
      if (!me || !partner) continue;
      me.sprite.follow(partner.sprite, -(partner.sprite.width + me.sprite.width) * BUDDY_GAP, partner.sprite.height / 2 + 2);
    }
  }

  /**
   * 방금 한 시간의 사냥을 보여 준다: 포식자가 덮치고, 잡혔으면 먹잇감이 번쩍이며 작아져 사라지고, 놓쳤으면 먹잇감이 달아난다.
   * 다른 유저 물고기끼리의 사냥도 똑같이 보인다
   */
  private playHunts(world: Readonly<World>): void {
    const hunts = world.lastHunts ?? [];
    const fresh = hunts.slice(this.huntsPlayed);
    this.huntsPlayed = hunts.length;
    for (const hunt of fresh) {
      if (!this.tracked.has(hunt.predatorId) || !this.tracked.has(hunt.preyId)) continue;
      const arrive = this.dash(hunt.predatorId, hunt.preyId);
      if (hunt.caught) this.letGo(hunt.preyId, arrive, true); // 포식자가 닿는 순간 번쩍이며 사라진다
      else this.dash(hunt.preyId, hunt.predatorId, true);
    }
  }

  /** 그 물고기를 목록에서 빼서 사라지게 한다(이름표는 바로 지움). caught면 delay 뒤 번쩍이며 작아진다 */
  private letGo(fishId: number, delaySec: number, caught: boolean): void {
    const tr = this.tracked.get(fishId);
    if (!tr) return;
    tr.label?.destroy();
    tr.sprite.vanish(delaySec, caught);
    this.leaving.push(tr.sprite);
    this.tracked.delete(fishId);
  }

  /** 구역이 바뀌면 배경·흔들리는 장식을 갈고 물고기 그림을 모두 지운다(새 구역 물고기로 다시 만듦) */
  private changeZone(zoneId: number): void {
    this.zoneId = zoneId;
    const art = tankArt(zoneId);
    this.openArea = { x: 0, y: 16, w: TANK_W, h: FLOOR_Y - 36 };
    this.lowArea = { x: 0, y: FLOOR_Y - 46, w: TANK_W, h: 38 };
    this.stretchOpenArea(); // 위로 이어 칠한 물까지 헤엄치게
    this.fitSwimWidth(); // 좌우는 보이는 바다 폭(바위벽 앞까지)
    this.background.texture = art.background;
    this.drawExtension(); // 새 구역의 물빛·모래로 위아래를 다시 칠한다
    this.sway.visible = art.sway !== null;
    if (art.sway) this.sway.texture = art.sway[0];
    for (const tr of this.tracked.values()) {
      tr.sprite.destroy();
      tr.label?.destroy();
    }
    this.tracked.clear();
    for (const sprite of this.leaving) sprite.destroy();
    this.leaving = [];
    this.schools.clear();
  }

  /** 내 알을 바닥에 놓는다 */
  /** 내 알을 모래 바닥 위에 놓고, 머리 위에 「🥚 이름」(내 물고기 이름표 색)을 단다 */
  private drawEggs(world: Readonly<World>, tagColor: number): void {
    this.eggLayer.removeChildren().forEach((c) => c.destroy());
    for (const egg of this.eggs) egg.label.destroy();
    this.eggs = [];
    for (const fish of world.fish) {
      if (!fish.alive || !isEgg(fish) || fish.owner !== 'player') continue;
      const sprite = new Sprite(eggTexture());
      sprite.anchor.set(0.5, 1);
      const baseY = FLOOR_Y + 1; // 모래에 묻히지 않고 바닥 위에 얹히게
      sprite.position.set(30 + ((fish.id * 53) % (TANK_W - 60)), baseY);
      this.eggLayer.addChild(sprite);
      const label = new Text({ text: t('🥚 내 알', '🥚 My egg'), style: { fontSize: 11, fill: tagColor, fontWeight: 'bold' } });
      label.anchor.set(0.5, 1);
      this.overlay.addChildAt(label, 0);
      this.eggs.push({ sprite, label, baseY });
    }
  }

  /** 알이 살짝 들썩이고(눈에 띄게), 이름표가 알을 따라간다 */
  private updateEggs(): void {
    this.eggs.forEach((egg, i) => {
      egg.sprite.y = egg.baseY - Math.round((Math.sin(this.time * 2 + i * 1.7) + 1) / 2);
      egg.label.position.set(...this.toScreen(egg.sprite.x, egg.sprite.y - egg.sprite.height - 1));
    });
  }

  /** 밤 어둡기와 예보 테두리·문구, 진행 중인 구경거리. 시간이 넘어갈 때만 다시 그린다 */
  private drawStatic(world: Readonly<World>): void {
    this.phase = phaseAt(world.tick);
    this.drawNight();

    // 이 구역에서 지금 벌어지는 구경거리: 고래상어는 손님으로, 대번식·야광은 물속 점 색으로 보인다
    const show = world.forecasts.find((x) => !isThreat(x) && x.arrived && x.zoneId === world.zoneId);
    this.spectacle = show?.kind ?? null;
    this.whale.visible = this.spectacle === 'whale';
    if (this.whale.visible) this.whale.texture = whaleTexture();

    this.border.clear();
    // 포식자 예보가 있으면 바다 화면 테두리로 알린다(다가오는 중 주황, 와 있으면 빨강). 예보 문구는 위 줄 해/달 옆(topBar.ts)에
    const threat = noticedForecasts(world).find(isThreat); // 시작 6시간 전부터만
    if (!threat) return;
    const color = world.tick >= threat.startTick ? 0xff4a3d : 0xf2a33a;
    this.border.rect(this.view.x + 1, this.view.y + 1, this.view.w - 2, this.view.h - 2).stroke({ width: 2, color, alpha: 0.9 });
  }

  /** 때에 맞춰 물 위에 색을 곱한다: 수면→바닥으로 짙어지는 계단 띠 + 좌우 끝 그늘. 깊은 바다는 낮에도 조금 어둡다 */
  private drawNight(): void {
    const g = this.night;
    g.clear();
    if (this.zoneId < 0) return;
    const deep = tankArt(this.zoneId).particles === 'snow';
    const look = this.phase === 'day' ? null : PHASE_LOOK[this.phase];
    if (!look && !deep) return;
    const v = this.view;
    for (let y = Math.floor(v.y); y < v.y + v.h; y += NIGHT_BAND) {
      const t = Math.min(1, Math.max(0, (y - v.y) / v.h));
      let color = look ? mix(look.top, look.bottom, t) : 0xffffff;
      if (deep) color = multiply(color, DEEP_TINT);
      g.rect(v.x, y, v.w, NIGHT_BAND).fill(color);
    }
    if (!look) return;
    // 좌우 끝 그늘 5단(곱하기라 겹친 바깥 칸일수록 어두워진다. 단이 적으면 세로 줄무늬처럼 보임)
    for (let i = 0; i < 5; i++) {
      const w = 6 + i * 6;
      g.rect(v.x, v.y, w, v.h).fill(look.edge);
      g.rect(v.x + v.w - w, v.y, w, v.h).fill(look.edge);
    }
  }

  /** 밤에만 매 프레임: 얕은 바다는 수면 달빛 물결과 옅은 달빛 줄기, 어디서나 발광 플랑크톤이 천천히 떠다니며 깜빡인다 */
  private drawNightGlow(dt: number): void {
    const g = this.nightGlow;
    g.clear();
    if (this.phase !== 'night' || this.zoneId < 0) return;
    const deep = tankArt(this.zoneId).particles === 'snow';
    const v = this.view;
    if (!deep) {
      // 달빛 줄기 2개(낮 햇빛보다 가늘고 푸르게, 아주 천천히 흔들림)
      for (let i = 0; i < 2; i++) {
        const x = 90 + i * 140 + Math.round(Math.sin(this.time * 0.15 + i * 2) * 10);
        g.poly([x, v.y, x + 10, v.y, x + 44, FLOOR_Y, x + 26, FLOOR_Y]).fill({ color: 0xa8c4ff, alpha: 0.05 });
      }
      // 수면의 달빛 물결: 짧은 빛 조각이 좌우로 일렁이며 반짝인다
      for (let i = 0; i < 22; i++) {
        const a = Math.max(0, Math.sin(this.time * 1.4 + i * 1.9));
        if (a < 0.05) continue;
        const x = v.x + ((i * 61) % Math.max(1, Math.round(v.w))) + Math.round(Math.sin(this.time * 0.5 + i) * 3);
        g.rect(x, Math.round(v.y) + 2 + (i % 4) * 3, 2 + (i % 3) * 2, 1).fill({ color: 0xdce8ff, alpha: a * 0.55 });
      }
    }
    // 발광 플랑크톤
    const count = deep ? NIGHT_SPECKS.deep : NIGHT_SPECKS.shallow;
    while (this.specks.length < count) this.specks.push({ x: this.randomSeaX(), y: v.y + Math.random() * (FLOOR_Y - v.y), p: Math.random() * 7 });
    this.specks.length = count;
    for (const sp of this.specks) {
      sp.x += Math.sin(this.time * 0.4 + sp.p) * dt * 2;
      sp.y -= dt * 0.8;
      if (sp.y < v.y) { sp.y = FLOOR_Y - 4; sp.x = this.randomSeaX(); }
      const a = Math.max(0, Math.sin(this.time * 0.9 + sp.p)) ** 2;
      if (a < 0.05) continue;
      g.rect(Math.round(sp.x), Math.round(sp.y), 1, 1).fill({ color: 0x8ff7ff, alpha: a * 0.9 });
    }
  }

  /** 매 프레임: 물고기 헤엄, 이름 위치, 고래상어, 거품, 빛줄기, 해초 흔들림, 이름표 */
  private frame(dt: number): void {
    this.time += dt;
    for (const anchor of this.schools.values()) anchor.update(dt);
    for (const tr of this.tracked.values()) {
      tr.sprite.update(dt);
      if (tr.label) tr.label.position.set(...this.toScreen(tr.sprite.x, tr.sprite.y - tr.sprite.height / 2 - 1));
    }
    // 사라지는 중인 물고기: 다 사라지면 지운다
    for (const sprite of this.leaving) sprite.update(dt);
    this.leaving = this.leaving.filter((sprite) => {
      if (sprite.gone) sprite.destroy();
      return !sprite.gone;
    });
    this.updateEggs();
    this.updateSelectMark();
    if (this.whale.visible) this.moveWhale();

    const art = this.zoneId >= 0 ? tankArt(this.zoneId) : null;
    if (art?.sway) this.sway.texture = art.sway[Math.floor(this.time * 1.5) % 2];
    this.drawParticles(dt, art?.particles ?? 'bubbles');
    this.drawSpectacle(dt);
    this.drawRays((art?.lightRays ?? false) && this.phase !== 'night'); // 밤엔 햇빛 줄기 대신 달빛(drawNightGlow)
    this.drawNightGlow(dt);
    for (const l of this.frameListeners) l(dt);
  }

  /** 고래상어가 어항 왼쪽 밖에서 오른쪽 밖으로 천천히 지나가기를 되풀이한다 */
  private moveWhale(): void {
    const [left, right] = this.seaSpan(); // 보이는 바다 왼쪽 밖에서 오른쪽 밖까지
    const span = right - left + this.whale.width * 2;
    const t = (this.time % WHALE_CROSS_SEC) / WHALE_CROSS_SEC;
    this.whale.position.set(Math.round(left - this.whale.width + t * span), Math.round(58 + Math.sin(this.time * 0.5) * 6));
  }

  /** 얕은 바다는 올라가는 거품, 깊은 바다는 천천히 내려오는 바다눈. 대번식·야광 중엔 점이 그 색으로 빛난다 */
  /**
   * 진행 중인 구경거리를 눈에 띄게: 대번식은 물 전체에 옅은 연두 안개가 일렁이고 2점 크기 플랑크톤 알갱이가 많이 떠다닌다.
   * 야광 바다는 청록 빛점이 깜빡이고, 헤엄치는 물고기 둘레가 반짝인다(전엔 1점 거품 색만 바뀌어 티가 안 났음 — 사용자 지적)
   */
  private drawSpectacle(dt: number): void {
    const g = this.spectacleFx;
    g.clear();
    const kind = this.spectacle;
    if (kind !== 'bloom' && kind !== 'glow') return;
    if (this.motes.length === 0) {
      for (let i = 0; i < SPECTACLE_MOTES; i++) this.motes.push({ x: this.randomSeaX(), y: Math.random() * FLOOR_Y, v: 2 + Math.random() * 4, p: Math.random() * 6 });
    }
    if (kind === 'bloom') {
      const dim = this.phase === 'night' ? 0.5 : 1; // 대번식은 빛나는 게 아니라서, 어둠 위에 그려도 밤엔 옅게
      const [left, right] = this.seaSpan(); // 안개는 보이는 바다 폭 전체에
      g.rect(left, 0, right - left, FLOOR_Y).fill({ color: 0x9be37a, alpha: (0.12 + Math.sin(this.time * 0.8) * 0.03) * dim });
      for (const m of this.motes) {
        m.x += Math.sin(this.time * 0.7 + m.p) * dt * 3;
        m.y += m.v * 0.3 * dt;
        if (m.y > FLOOR_Y) { m.y = 0; m.x = this.randomSeaX(); }
        g.rect(Math.round(m.x), Math.round(m.y), 2, 2).fill({ color: m.p > 3 ? 0xd8ff9a : 0x8fe36a, alpha: 0.75 * dim });
      }
      return;
    }
    for (const m of this.motes) {
      const a = Math.max(0, Math.sin(this.time * 2 + m.p * 3));
      g.rect(Math.round(m.x), Math.round(m.y), 1, 1).fill({ color: 0x7df9ff, alpha: a });
    }
    for (const tr of this.tracked.values()) {
      for (let i = 0; i < 3; i++) {
        const a = Math.max(0, Math.sin(this.time * 4 + i * 2 + tr.sprite.x * 0.1));
        g.rect(tr.sprite.x + Math.round(Math.sin(i * 2.1 + this.time) * tr.sprite.width * 0.6), tr.sprite.y + Math.round(Math.cos(i * 1.7 + this.time) * 4), 1, 1).fill({ color: 0xbffcff, alpha: a });
      }
    }
  }

  private drawParticles(dt: number, kind: 'bubbles' | 'snow'): void {
    const g = this.particles;
    g.clear();
    const tint = this.spectacle ? PARTICLE_TINT[this.spectacle] : undefined;
    for (const d of this.drops) {
      if (kind === 'bubbles') {
        d.y -= d.v * dt;
        if (d.y < 0) { d.y = FLOOR_Y; d.x = this.randomSeaX(); }
        g.rect(Math.round(d.x + Math.sin(this.time * 2 + d.v) * 1), Math.round(d.y), 1, 1).fill(tint ?? { color: 0xdff6ff, alpha: 0.7 });
      } else {
        d.y += d.v * 0.25 * dt;
        if (d.y > FLOOR_Y) { d.y = 0; d.x = this.randomSeaX(); }
        g.rect(Math.round(d.x), Math.round(d.y), 1, 1).fill(tint ?? { color: 0xc8d6e8, alpha: 0.45 });
      }
    }
  }

  /** 수면에서 비스듬히 내려오는 빛줄기(천천히 흔들림) */
  private drawRays(on: boolean): void {
    const g = this.rays;
    g.clear();
    if (!on) return;
    for (let i = -1; i < 5; i++) { // 0~3은 가운데, -1·4는 옆 여백(긴 화면에서만 보임)
      const x = 30 + i * 80 + Math.round(Math.sin(this.time * 0.3 + i) * 12);
      g.poly([x, 0, x + 14, 0, x + 54, FLOOR_Y, x + 32, FLOOR_Y]).fill({ color: 0xffffff, alpha: this.phase === 'day' ? 0.06 : 0.03 }); // 해질녘·새벽엔 옅게
    }
  }

  private toScreen(x: number, y: number): [number, number] {
    return [this.tank.x + x * this.scale, this.tank.y + y * this.scale];
  }

  /** 물고기를 누르면 알린다(다른 유저 물고기는 정보 창, 내 물고기는 쓰다듬기 — 화면 위 말풍선은 정보 창으로 옮김) */
  private tapFish(fishId: number): void {
    for (const l of this.tapListeners) l(fishId);
  }
}
