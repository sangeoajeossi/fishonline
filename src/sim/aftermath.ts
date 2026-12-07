// 그 뒤 소식: 내 물고기를 잡아먹은 다른 유저 물고기를 지켜보다가, 그 물고기에게 큰일이 생기면 소식을 남긴다.
import { ADULT_GROWTH, refOf } from './body';
import { logEvent } from './context';
import type { Fish, World } from './types';

/** 내 물고기를 잡아먹은 다른 유저 물고기를 지켜보기 시작한다 */
export function watchKiller(world: World, victim: Fish, killer: Fish): void {
  if (victim.owner !== 'player' || killer.owner !== 'other') return;
  world.watched.push({ killerId: killer.id, victimId: victim.id, adultTold: killer.growth >= ADULT_GROWTH });
}

function victimOf(world: World, victimId: number): Fish | undefined {
  return world.fish.find((f) => f.id === victimId);
}

/** 지켜보던 물고기가 다른 물고기에게 잡아먹혔다 */
export function tellEaten(world: World, eaten: Fish, eater: Fish): void {
  for (const w of world.watched.filter((x) => x.killerId === eaten.id)) {
    const victim = victimOf(world, w.victimId);
    if (victim) logEvent(world, victim, 'aftermath', { other: refOf(eaten), by: refOf(eater), news: 'eaten' });
  }
  world.watched = world.watched.filter((x) => x.killerId !== eaten.id);
}

/** 지켜보던 물고기가 바다를 떠났다(주인이 데려가거나 무리와 함께 떠남) */
export function tellLeft(world: World, leaver: Fish): void {
  for (const w of world.watched.filter((x) => x.killerId === leaver.id)) {
    const victim = victimOf(world, w.victimId);
    if (victim) logEvent(world, victim, 'aftermath', { other: refOf(leaver), news: 'left' });
  }
  world.watched = world.watched.filter((x) => x.killerId !== leaver.id);
}

/** 한 시간마다: 지켜보던 물고기가 성체가 됐으면 한 번 알린다 */
export function updateAftermath(world: World): void {
  for (const w of world.watched) {
    if (w.adultTold) continue;
    const killer = world.fish.find((f) => f.id === w.killerId && f.alive);
    if (!killer || killer.growth < ADULT_GROWTH) continue;
    w.adultTold = true;
    const victim = victimOf(world, w.victimId);
    if (victim) logEvent(world, victim, 'aftermath', { other: refOf(killer), news: 'adult' });
  }
}
