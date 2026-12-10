// 놀이: 내 물고기가 같은 구역의 물고기와 가끔 노는 일. 게임 수치(성장·포만감·생존)엔 영향이 없고,
// 바다 소식엔 안 나오며 「자리를 비운 동안」 그림일기에서만 사진으로 보인다. 놀이마다 다른 건 이름·문장뿐이라 표로 둔다.
import { isEgg, refOf } from './body';
import { isAwake, logEvent, type TickContext } from './context';
import { canPrey } from './hunting';
import { chance, pick, pickWeighted } from './rng';
import { getSpecies } from './species';
import type { Fish } from './types';

export interface PlayDef {
  id: string;
  /** 뽑힐 무게 */
  weight: number;
}

/** 놀이 종류. 문장은 ui/diary.ts의 DIARY_PLAY, 바다 소식용 짧은 문장은 ui/text.ts의 PLAY_TEXT */
export const PLAYS: readonly PlayDef[] = [
  { id: 'hide', weight: 3 },    // 숨바꼭질
  { id: 'swim', weight: 4 },    // 같이 헤엄치기
  { id: 'bubbles', weight: 2 }, // 거품 불기
  { id: 'nap', weight: 2 },     // 같이 낮잠
];

/** 깨어 있는 한 시간에 놀이를 할 확률(낮밤 반씩 깨어 있으면 하루 2~3번쯤) */
const PLAY_CHANCE = 0.18;
/** 이 크기 비율 안이면 잡아먹을 수 있는 사이로 보고 놀이 상대에서 뺀다(사냥 판정보다 넉넉하게) */
const UNSAFE_RATIO = 1;

/** 서로 잡아먹을 수 없는 사이인지(둘 중 포식자가 상대를 덮칠 수 있으면 놀지 않는다) */
function safeTogether(a: Fish, b: Fish): boolean {
  const eats = (x: Fish, y: Fish) => getSpecies(x.speciesId).diet === 'predator' && canPrey(x, y, UNSAFE_RATIO);
  return !eats(a, b) && !eats(b, a);
}

/** 한 시간마다: 깨어 있는 내 물고기가 가끔 같은 구역의 안전한 물고기 하나와 논다 */
export function maybePlay(ctx: TickContext, fish: Fish): void {
  if (fish.owner !== 'player' || !fish.alive || isEgg(fish) || !isAwake(ctx, fish)) return;
  if (!chance(ctx.world, PLAY_CHANCE)) return;
  const mates = (ctx.fishByZone.get(fish.zoneId) ?? []).filter((o) => o.alive && o.id !== fish.id && !isEgg(o) && safeTogether(fish, o));
  const mate = pick(ctx.world, mates);
  if (!mate) return;
  const play = pickWeighted(ctx.world, PLAYS, (p) => p.weight);
  logEvent(ctx.world, fish, 'play', { other: refOf(mate), outcome: play.id });
}
