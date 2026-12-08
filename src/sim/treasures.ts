// 보물 서랍(기능 5): 내 물고기가 깨어 돌아다니다 가끔 그 구역의 보물을 주워 온다. 보물마다 다른 건 이름·나오는 구역·흔한 정도뿐이라 표로 둔다.
// 반짝이 줍기(기능 4)도 이 표에서 보물을 고른다.
import { isOn } from '../features';
import { t } from '../i18n';
import { isEgg } from './body';
import { isAwake, logEvent, type TickContext } from './context';
import { chance, pickWeighted } from './rng';
import { traitMult } from './traits';
import type { Fish, World } from './types';
import { hourOfDay } from './zones';

export type TreasureRarity = 'common' | 'uncommon' | 'rare';

export interface TreasureDef {
  id: string;
  name: string;
  icon: string;
  /** 나오는 구역 id. 빈 목록이면 어느 구역에서나 */
  zones: readonly number[];
  rarity: TreasureRarity;
}

const ANY: readonly number[] = [];

export const TREASURES: readonly TreasureDef[] = [
  { id: 'snail', name: t('작은 소라껍데기', 'Tiny conch shell'), icon: '🐚', zones: ANY, rarity: 'common' },
  { id: 'pebble', name: t('동글 조약돌', 'Round pebble'), icon: '🪨', zones: ANY, rarity: 'common' },
  { id: 'marble', name: t('유리구슬', 'Glass marble'), icon: '🔮', zones: ANY, rarity: 'uncommon' },
  { id: 'button', name: t('누가 잃어버린 단추', "Someone's lost button"), icon: '🔘', zones: ANY, rarity: 'uncommon' },
  { id: 'coral', name: t('분홍 산호 조각', 'Pink coral bit'), icon: '🪸', zones: [0], rarity: 'common' },
  { id: 'clamshell', name: t('알록달록 조개', 'Colorful shell'), icon: '🐚', zones: [0], rarity: 'uncommon' },
  { id: 'pearl', name: t('작은 진주', 'Little pearl'), icon: '⚪', zones: [0], rarity: 'rare' },
  { id: 'feather', name: t('떠다니는 깃털', 'Drifting feather'), icon: '🪶', zones: [1], rarity: 'common' },
  { id: 'bottle', name: t('편지 든 유리병', 'Message in a bottle'), icon: '🍾', zones: [1], rarity: 'rare' },
  { id: 'jelly', name: t('해파리 모양 돌', 'Jellyfish-shaped stone'), icon: '🎐', zones: [1], rarity: 'uncommon' },
  { id: 'ribbon', name: t('해초 리본', 'Seaweed ribbon'), icon: '🎀', zones: [2], rarity: 'common' },
  { id: 'urchin', name: t('빈 성게 껍데기', 'Empty urchin shell'), icon: '🌰', zones: [2], rarity: 'uncommon' },
  { id: 'leafgem', name: t('초록 바다유리', 'Green sea glass'), icon: '💚', zones: [2], rarity: 'rare' },
  { id: 'moss', name: t('이끼 낀 돌', 'Mossy stone'), icon: '🟢', zones: [3], rarity: 'common' },
  { id: 'crystal', name: t('반짝 수정', 'Shiny crystal'), icon: '💎', zones: [3], rarity: 'uncommon' },
  { id: 'key', name: t('오래된 열쇠', 'Old key'), icon: '🗝️', zones: [3], rarity: 'rare' },
  { id: 'glowbead', name: t('빛나는 구슬', 'Glowing bead'), icon: '✨', zones: [4], rarity: 'uncommon' },
  { id: 'bone', name: t('고래 뼈 조각', 'Whale bone bit'), icon: '🦴', zones: [4], rarity: 'common' },
  { id: 'star', name: t('심해 불가사리', 'Deep-sea starfish'), icon: '⭐', zones: [4], rarity: 'rare' },
  { id: 'obsidian', name: t('화산 유리 조각', 'Volcanic glass shard'), icon: '⬛', zones: [5], rarity: 'common' },
  { id: 'anchor', name: t('녹슨 작은 닻', 'Rusty little anchor'), icon: '⚓', zones: [5], rarity: 'uncommon' },
  { id: 'blackpearl', name: t('흑진주', 'Black pearl'), icon: '⚫', zones: [5], rarity: 'rare' },
];

const RARITY_WEIGHT: Record<TreasureRarity, number> = { common: 10, uncommon: 4, rare: 1 };
/** 깨어 있는 내 물고기 한 마리가 한 시간에 보물을 주울 확률(하루 깨어 있는 12시간이면 약 2번에 1번) */
const FIND_CHANCE = 0.05;
/** 바다의 하루에 내 물고기들이 다 합쳐 주워 올 수 있는 보물 수. 이유: 마릿수가 늘어도 소식이 보물로 도배되지 않게 */
const MAX_FINDS_PER_DAY = 2;

const byId = new Map(TREASURES.map((t) => [t.id, t]));

export function getTreasure(id: string): TreasureDef | undefined {
  return byId.get(id);
}

/** 그 구역에서 나오는 보물들 */
export function treasuresOfZone(zoneId: number): TreasureDef[] {
  return TREASURES.filter((t) => t.zones.length === 0 || t.zones.includes(zoneId));
}

/** 그 구역에서 보물 하나를 흔한 정도에 따라 고른다(rnd = 0~1 난수: 바다 계산은 바다 난수, 화면은 Math.random) */
export function rollTreasure(zoneId: number, rnd: () => number): TreasureDef {
  const pool = treasuresOfZone(zoneId);
  const total = pool.reduce((s, t) => s + RARITY_WEIGHT[t.rarity], 0);
  let r = rnd() * total;
  for (const t of pool) {
    r -= RARITY_WEIGHT[t.rarity];
    if (r < 0) return t;
  }
  return pool[pool.length - 1];
}

/** 서랍에 보물 하나를 넣는다 */
export function addTreasure(world: World, id: string): void {
  const box = (world.treasures ??= {});
  box[id] = (box[id] ?? 0) + 1;
}

/** 오늘(바다의 하루) 내 물고기들이 이미 주워 온 보물 수. 최근 사건부터 오늘 0시까지만 거꾸로 센다 */
function foundToday(world: Readonly<World>): number {
  const dayStart = world.tick - hourOfDay(world.tick);
  let count = 0;
  for (let i = world.events.length - 1; i >= 0 && world.events[i].tick >= dayStart; i--) {
    if (world.events[i].type === 'found') count++;
  }
  return count;
}

/** 한 시간마다(내 물고기만): 깨어 있으면 가끔 그 구역 보물을 주워 온다. 모험가 버릇이면 더 자주. 오늘 몫(MAX_FINDS_PER_DAY)을 다 주웠으면 쉰다 */
export function maybeFindTreasure(ctx: TickContext, fish: Fish): void {
  if (!isOn('treasures') || fish.owner !== 'player' || isEgg(fish) || !isAwake(ctx, fish)) return;
  if (foundToday(ctx.world) >= MAX_FINDS_PER_DAY) return;
  if (!chance(ctx.world, FIND_CHANCE * traitMult(fish, 'crossroad'))) return;
  const pool = treasuresOfZone(fish.zoneId);
  const found = pickWeighted(ctx.world, pool, (t) => RARITY_WEIGHT[t.rarity]);
  addTreasure(ctx.world, found.id);
  logEvent(ctx.world, fish, 'found', { outcome: found.id });
}
