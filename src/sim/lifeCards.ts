// 내 물고기의 삶이 끝날 때(잡아먹힘·아쿠아리움행) 일생을 카드 한 장으로 남긴다.
import { ADULT_GROWTH } from './body';
import { rivalList } from './rivals';
import type { Fish, FishRefData, LifeEnding, World } from './types';

export function recordLifeCard(world: World, fish: Fish, ending: LifeEnding, eatenBy?: FishRefData): void {
  if (fish.owner !== 'player') return;
  world.lifeCards.push({
    fishId: fish.id,
    name: fish.name,
    speciesId: fish.speciesId,
    bornTick: fish.bornTick,
    endTick: world.tick,
    ending,
    eatenBy,
    birthZone: fish.birthZone,
    zonesVisited: fish.visited.length,
    reachedAdult: fish.growth >= ADULT_GROWTH,
    stats: { ...fish.stats },
    rivals: rivalList(fish).map((r) => ({ ref: { ...r.ref }, count: r.count })),
    friends: fish.friends.map((f) => ({ ...f })),
    variant: fish.variant,
    traits: [...fish.traits],
    parent: fish.parent ? { ...fish.parent } : null,
    generation: fish.generation,
    // 지금 단짝까지 넣는다(삶이 끝났으니 같이 지낸 기록으로 남김)
    buddies: [...fish.pastBuddies, ...(fish.buddy ? [fish.buddy] : [])].map((b) => ({ ...b, ref: { ...b.ref } })),
  });
}
