// 버릇: 내 물고기가 겪은 일로 붙는 성격. 버릇마다 다른 건 얻는 조건과 확률 배율뿐이라 표로 둔다.
import { t } from '../i18n';
import { logEvent, type TickContext } from './context';
import { pick } from './rng';
import type { Fish, World } from './types';

/** 버릇이 바꾸는 확률: 들킬 확률 / 사냥 성공 / 갈림길 빈도 / 무리 속 먹이 / 먹이 찾기 */
export type TraitEffect = 'detect' | 'hunt' | 'crossroad' | 'schoolEat' | 'eat';

export interface TraitDef {
  id: string;
  name: string;
  desc: string;
  /** 이 물고기가 이 버릇을 얻을 만큼 겪었는지 */
  earned(fish: Fish): boolean;
  /** 확률에 곱하는 배율 */
  effects: Partial<Record<TraitEffect, number>>;
}

/** 포만감이 이 이하면 굶주린 시간으로 센다 */
const STARVING_FULLNESS = 20;

export const TRAITS: readonly TraitDef[] = [
  { id: 'alert', name: t('눈치 빠름', 'Sharp-eyed'), desc: t('포식자에게 덜 들켜요', 'Gets spotted by predators less'), earned: (f) => f.stats.escapes >= 3, effects: { detect: 0.8 } },
  { id: 'hunter', name: t('사냥꾼', 'Hunter'), desc: t('사냥감을 더 잘 잡아요', 'Catches prey more easily'), earned: (f) => f.stats.hunts >= 5, effects: { hunt: 1.25 } },
  { id: 'bold', name: t('모험가', 'Adventurer'), desc: t('갈림길을 더 자주 만나요', 'Meets crossroads more often'), earned: (f) => f.stats.bolds >= 3, effects: { crossroad: 1.6 } },
  { id: 'schooler', name: t('무리 체질', 'School lover'), desc: t('무리 속에서도 먹이를 뺏기지 않아요', 'Keeps its food even in a school'), earned: (f) => f.stats.schoolHours >= 24, effects: { schoolEat: 1 / 0.85 } },
  { id: 'hearty', name: t('먹성 좋음', 'Big eater'), desc: t('먹이를 더 잘 찾아요', 'Finds food more easily'), earned: (f) => f.stats.hungryHours >= 10, effects: { eat: 1.15 } },
];

const byId = new Map(TRAITS.map((t) => [t.id, t]));

export function getTrait(id: string): TraitDef | undefined {
  return byId.get(id);
}

/** 이 물고기의 버릇들이 그 확률에 곱하는 배율(버릇이 없으면 1) */
export function traitMult(fish: Fish, effect: TraitEffect): number {
  let mult = 1;
  for (const id of fish.traits) mult *= byId.get(id)?.effects[effect] ?? 1;
  return mult;
}

/** 한 시간마다(내 물고기만): 무리·굶주림 시간을 세고, 조건을 채운 버릇을 붙인다 */
export function updateTraits(ctx: TickContext, fish: Fish): void {
  if (fish.owner !== 'player') return;
  if (fish.inSchool) fish.stats.schoolHours++;
  if (fish.fullness <= STARVING_FULLNESS) fish.stats.hungryHours++;
  for (const trait of TRAITS) {
    if (fish.traits.includes(trait.id) || !trait.earned(fish)) continue;
    fish.traits.push(trait.id);
    logEvent(ctx.world, fish, 'trait', { outcome: trait.id }); // 버릇 id(화면이 지금 언어로 이름을 찾음)
  }
}

/** 낳은 알이 물려받을 버릇: 엄마의 버릇 중 하나(없으면 빈 목록) */
export function inheritTrait(world: World, parent: Fish): string[] {
  const id = pick(world, parent.traits);
  return id ? [id] : [];
}
