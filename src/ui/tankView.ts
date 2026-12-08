// 어항 화면: 지금 구역 하나를 320×180 픽셀로 그리고 정수 배율로 키운다. 바다 데이터에 맞춰 물고기를 만들고·바꾸고·지우며,
// 무리 물고기는 한 덩어리로, 단짝은 곁을 따라 헤엄치게 하고, 거품·빛줄기·해초 흔들림·밤·예보 테두리·구경거리(고래상어·야광·대번식)와,
// 픽셀과 따로 선명한 글자(이름·이름표·예보 시간)를 그린다.
import { Application, Container, Graphics, Sprite, Text, TextureSource } from 'pixi.js';
import { isAdultChoicePending, isEgg, refOf, stageOf } from '../sim/body';
import { isThreat } from '../sim/forecasts';
import { isRival } from '../sim/rivals';
import { schoolOf } from '../sim/schools';
import { getSpecies } from '../sim/species';
import type { Fish, ForecastKindId, World } from '../sim/types';
import { getZone, isNightAt } from '../sim/zones';
import { FishSprite, type Emote, type Rect } from './fishSprite';
import { eggTexture, fishFrames, swimsLow, type Outline } from './pixel/fishArt';
import { FLOOR_Y, TANK_H, TANK_W, tankArt } from './pixel/tankArt';
import { whaleTexture } from './pixel/whaleArt';
import { SchoolAnchor } from './schoolAnchor';
import { DIET_LABEL, SPECTACLE, STAGE_LABEL, displayName, fishKind } from './text';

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

/** 이름표가 떠 있는 시간(ms) */
const TOOLTIP_MS = 4000;
/** 거품·바다눈 수 */
const PARTICLES = 26;
/** 어항 가장자리 여백 */
const EDGE = 12;
/** 친구의 물고기 머리 위 이름 색 */
const FRIEND_TAG_COLOR = 0xffe27a;
/** 구경거리 예보 문구 색 */
const SPECTACLE_COLOR = 0x8ff0c8;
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
  private readonly fishLayer = new Container();
  private readonly particles = new Graphics();
  private readonly night = new Graphics();
  private readonly border = new Graphics();
  /** 픽셀 배율과 따로 그리는 선명한 글자 */
  private readonly overlay = new Container();
  private readonly warningText = new Text({ text: '', style: { fontSize: 14, fill: 0xffffff, fontWeight: 'bold' } });
  private readonly tooltip = new Container();
  private readonly tooltipBg = new Graphics();
  private readonly tooltipText = new Text({ text: '', style: { fontSize: 13, fill: 0xffffff, fontWeight: 'bold' } });
  private readonly tracked = new Map<number, Tracked>();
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
  private tooltipFishId = -1;
  private tooltipUntil = 0;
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
   * 없으면 바라보는 쪽 앞으로. 그 물고기가 어항에 없으면 아무것도 안 한다
   */
  dash(fishId: number, targetId: number | null, away = false): void {
    const me = this.tracked.get(fishId)?.sprite;
    if (!me) return;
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
    me.dash(me.x + dirX * reach, me.y + dirY * reach);
  }
  /** 점 좌표 → 화면 좌표 */
  pointOnScreen(x: number, y: number): [number, number] { return this.toScreen(x, y); }

  async init(host: HTMLElement): Promise<void> {
    TextureSource.defaultOptions.scaleMode = 'nearest'; // 픽셀 그림이 흐려지지 않게 가장 가까운 점으로 확대
    await this.app.init({ resizeTo: host, background: 0x050b14, antialias: false, roundPixels: true });
    host.appendChild(this.app.canvas);

    this.whale.anchor.set(0.5);
    this.whale.visible = false;
    this.tank.addChild(this.background, this.rays, this.sway, this.whale, this.eggLayer, this.fishLayer, this.particles, this.night, this.border);
    this.tooltip.addChild(this.tooltipBg, this.tooltipText);
    this.tooltip.visible = false;
    this.overlay.addChild(this.warningText, this.tooltip);
    this.app.stage.addChild(this.tank, this.overlay);
    for (let i = 0; i < PARTICLES; i++) this.drops.push({ x: Math.random() * TANK_W, y: Math.random() * TANK_H, v: 4 + Math.random() * 8 });

    this.layout();
    // host 크기가 바뀌면(전체화면 ⛶ 등) 캔버스를 host 크기로 다시 맞추고 배율을 잡는다. Pixi의 resizeTo는 창 크기 변경만 따라가서 직접 부른다
    new ResizeObserver(() => requestAnimationFrame(() => { this.app.resize(); this.layout(); })).observe(host);
    this.app.ticker.add((t) => this.frame(t.deltaMS / 1000));
  }

  /** 화면에 꽉 차는 가장 큰 정수 배율로 키우고 가운데 놓는다 */
  private layout(): void {
    const { width, height } = this.app.screen;
    this.scale = Math.max(1, Math.floor(Math.min(width / TANK_W, height / TANK_H)));
    this.tank.scale.set(this.scale);
    this.tank.position.set(Math.round((width - TANK_W * this.scale) / 2), Math.round((height - TANK_H * this.scale) / 2));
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
      const outline: Outline = fish.owner === 'player' ? 'mine' : mine.some((m) => isRival(m, fish.id)) ? 'rival' : 'none';
      const look = `${stage}|${outline}`;
      const frames = fishFrames(fish.speciesId, stage, outline, fish.variant);
      const tr = this.tracked.get(fish.id);
      if (!tr) {
        const id = fish.id;
        const sprite = new FishSprite(frames, swimsLow(fish.speciesId) ? this.lowArea : this.openArea, () => this.showTooltip(id));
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
    for (const [id, tr] of this.tracked) {
      if (present.has(id)) continue;
      tr.sprite.destroy();
      tr.label?.destroy();
      this.tracked.delete(id);
    }
    this.drawEggs(world);
    this.drawStatic(world);
  }

  /** 머리 위 이름: 내 물고기는 이름(이름표 색, 고를 것이 떠 있으면 노란 「❓ 이름」), 그 밖엔 기능이 정한 이름(☆지켜보기 등)이 먼저, 없으면 친구 물고기는 ★주인 */
  private labelOf(fish: Fish, tagColor: number): FishLabel | null {
    if (fish.owner === 'player') {
      // 선택지가 떴다는 걸 어항에서 바로 알게 머리 위에 ❓
      const waiting = isAdultChoicePending(fish) || !!fish.pendingChoice;
      return waiting ? { text: `❓ ${fish.name}`, color: CHOICE_TAG_COLOR } : { text: fish.name, color: tagColor };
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

  /** 구역이 바뀌면 배경·흔들리는 장식을 갈고 물고기 그림을 모두 지운다(새 구역 물고기로 다시 만듦) */
  private changeZone(zoneId: number): void {
    this.zoneId = zoneId;
    const art = tankArt(zoneId);
    const x = EDGE + art.wallLeft;
    const w = TANK_W - x - EDGE - art.wallRight;
    this.openArea = { x, y: 16, w, h: FLOOR_Y - 36 };
    this.lowArea = { x, y: FLOOR_Y - 46, w, h: 38 };
    this.background.texture = art.background;
    this.sway.visible = art.sway !== null;
    if (art.sway) this.sway.texture = art.sway[0];
    for (const tr of this.tracked.values()) {
      tr.sprite.destroy();
      tr.label?.destroy();
    }
    this.tracked.clear();
    this.schools.clear();
  }

  /** 내 알을 바닥에 놓는다 */
  private drawEggs(world: Readonly<World>): void {
    this.eggLayer.removeChildren().forEach((c) => c.destroy());
    for (const fish of world.fish) {
      if (!fish.alive || !isEgg(fish) || fish.owner !== 'player') continue;
      const egg = new Sprite(eggTexture());
      egg.anchor.set(0.5, 1);
      egg.position.set(30 + ((fish.id * 53) % (TANK_W - 60)), FLOOR_Y + 3);
      this.eggLayer.addChild(egg);
    }
  }

  /** 밤 어둡기와 예보 테두리·문구, 진행 중인 구경거리. 시간이 넘어갈 때만 다시 그린다 */
  private drawStatic(world: Readonly<World>): void {
    const deep = tankArt(world.zoneId).particles === 'snow';
    this.night.clear();
    const dark = (isNightAt(world.tick) ? 0.38 : 0) + (deep ? 0.1 : 0);
    if (dark > 0) this.night.rect(0, 0, TANK_W, TANK_H).fill({ color: 0x000614, alpha: dark });

    // 이 구역에서 지금 벌어지는 구경거리: 고래상어는 손님으로, 대번식·야광은 물속 점 색으로 보인다
    const show = world.forecasts.find((x) => !isThreat(x) && x.arrived && x.zoneId === world.zoneId);
    this.spectacle = show?.kind ?? null;
    this.whale.visible = this.spectacle === 'whale';
    if (this.whale.visible) this.whale.texture = whaleTexture();

    this.border.clear();
    this.warningText.text = '';
    // 포식자 예보가 있으면 그걸 먼저(위험이 더 급함), 없으면 구경거리 예보를 알린다
    const threat = world.forecasts.find(isThreat);
    if (threat) {
      const active = world.tick >= threat.startTick;
      const color = active ? 0xff4a3d : 0xf2a33a;
      this.border.rect(1, 1, TANK_W - 2, TANK_H - 2).stroke({ width: 2, color, alpha: 0.9 });
      const name = getSpecies(threat.speciesId).name;
      this.warningText.text = active ? `🚨 ${name} 무리 출몰 중 (${threat.endTick - world.tick}시간)` : `⚠ ${threat.startTick - world.tick}시간 뒤 ${name} 무리`;
      this.warningText.style.fill = color;
      return;
    }
    const good = world.forecasts[0];
    if (!good) return;
    const where = good.zoneId === world.zoneId ? '' : `${getZone(good.zoneId).name}에 `;
    const name = SPECTACLE[good.kind].name;
    this.warningText.text = world.tick >= good.startTick ? `🌟 ${where}${name} (${good.endTick - world.tick}시간 남음)` : `✨ ${good.startTick - world.tick}시간 뒤 ${where}${name}`;
    this.warningText.style.fill = SPECTACLE_COLOR;
  }

  /** 매 프레임: 물고기 헤엄, 이름 위치, 고래상어, 거품, 빛줄기, 해초 흔들림, 이름표 */
  private frame(dt: number): void {
    this.time += dt;
    for (const anchor of this.schools.values()) anchor.update(dt);
    for (const tr of this.tracked.values()) {
      tr.sprite.update(dt);
      if (tr.label) tr.label.position.set(...this.toScreen(tr.sprite.x, tr.sprite.y - tr.sprite.height / 2 - 1));
    }
    if (this.whale.visible) this.moveWhale();
    const [wx, wy] = this.toScreen(TANK_W - 4, 4);
    this.warningText.anchor.set(1, 0);
    this.warningText.position.set(wx, wy);

    const art = this.zoneId >= 0 ? tankArt(this.zoneId) : null;
    if (art?.sway) this.sway.texture = art.sway[Math.floor(this.time * 1.5) % 2];
    this.drawParticles(dt, art?.particles ?? 'bubbles');
    this.drawRays(art?.lightRays ?? false);
    this.updateTooltip();
    for (const l of this.frameListeners) l(dt);
  }

  /** 고래상어가 어항 왼쪽 밖에서 오른쪽 밖으로 천천히 지나가기를 되풀이한다 */
  private moveWhale(): void {
    const span = TANK_W + this.whale.width * 2;
    const t = (this.time % WHALE_CROSS_SEC) / WHALE_CROSS_SEC;
    this.whale.position.set(Math.round(-this.whale.width + t * span), Math.round(58 + Math.sin(this.time * 0.5) * 6));
  }

  /** 얕은 바다는 올라가는 거품, 깊은 바다는 천천히 내려오는 바다눈. 대번식·야광 중엔 점이 그 색으로 빛난다 */
  private drawParticles(dt: number, kind: 'bubbles' | 'snow'): void {
    const g = this.particles;
    g.clear();
    const tint = this.spectacle ? PARTICLE_TINT[this.spectacle] : undefined;
    for (const d of this.drops) {
      if (kind === 'bubbles') {
        d.y -= d.v * dt;
        if (d.y < 0) { d.y = FLOOR_Y; d.x = Math.random() * TANK_W; }
        g.rect(Math.round(d.x + Math.sin(this.time * 2 + d.v) * 1), Math.round(d.y), 1, 1).fill(tint ?? { color: 0xdff6ff, alpha: 0.7 });
      } else {
        d.y += d.v * 0.25 * dt;
        if (d.y > FLOOR_Y) { d.y = 0; d.x = Math.random() * TANK_W; }
        g.rect(Math.round(d.x), Math.round(d.y), 1, 1).fill(tint ?? { color: 0xc8d6e8, alpha: 0.45 });
      }
    }
  }

  /** 수면에서 비스듬히 내려오는 빛줄기(천천히 흔들림) */
  private drawRays(on: boolean): void {
    const g = this.rays;
    g.clear();
    if (!on) return;
    for (let i = 0; i < 4; i++) {
      const x = 30 + i * 80 + Math.round(Math.sin(this.time * 0.3 + i) * 12);
      g.poly([x, 0, x + 14, 0, x + 54, FLOOR_Y, x + 32, FLOOR_Y]).fill({ color: 0xffffff, alpha: 0.06 });
    }
  }

  private toScreen(x: number, y: number): [number, number] {
    return [this.tank.x + x * this.scale, this.tank.y + y * this.scale];
  }

  /** 누른 물고기 위에 이름표를 띄운다. 다른 유저 물고기는 "주인의 별명종" */
  private showTooltip(fishId: number): void {
    const fish = this.lastWorld?.fish.find((f) => f.id === fishId);
    if (!fish) return;
    this.tooltipText.text = this.describe(fish);
    const w = this.tooltipText.width + 16;
    const h = this.tooltipText.height + 10;
    this.tooltipBg.clear().roundRect(0, 0, w, h, 6).fill({ color: 0x081a2c, alpha: 0.92 }).stroke({ width: 1, color: 0x6fd3ff });
    this.tooltipText.position.set(8, 5);
    this.tooltipFishId = fishId;
    this.tooltipUntil = performance.now() + TOOLTIP_MS;
    this.tooltip.visible = true;
    for (const l of this.tapListeners) l(fishId);
  }

  private describe(fish: Fish): string {
    const rival = this.lastWorld?.fish.some((m) => m.owner === 'player' && m.alive && isRival(m, fish.id)) ?? false;
    const sp = getSpecies(fish.speciesId);
    const parts = [displayName(refOf(fish)), STAGE_LABEL[stageOf(fish)], DIET_LABEL[sp.diet]];
    if (fish.owner === 'player') parts.splice(1, 0, fishKind(fish.speciesId, fish.variant));
    return `${rival ? '⚔ 라이벌 · ' : ''}${parts.join(' · ')}`;
  }

  /** 이름표가 물고기를 따라다니다 시간이 지나면 사라진다 */
  private updateTooltip(): void {
    if (!this.tooltip.visible) return;
    const tr = this.tracked.get(this.tooltipFishId);
    if (!tr || performance.now() > this.tooltipUntil) {
      this.tooltip.visible = false;
      return;
    }
    const [sx, sy] = this.toScreen(tr.sprite.x, tr.sprite.y - tr.sprite.height / 2);
    const { width } = this.app.screen;
    this.tooltip.position.set(
      Math.min(Math.max(4, sx - this.tooltip.width / 2), width - this.tooltip.width - 4),
      Math.max(4, sy - this.tooltip.height - 18),
    );
  }
}
