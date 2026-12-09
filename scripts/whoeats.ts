// 밸런스 확인용: 유저 물고기가 어떤 종에게 잡아먹혔는지 센다.
import { stepWorld } from '../src/sim/simulation';
import { SPECIES } from '../src/sim/species';
import { addPlayerEgg, createWorld, moveToZone } from '../src/sim/world';
import { ZONES, fitsZone } from '../src/sim/zones';

const counts: Record<string, Record<string, number>> = {};
const ageAtDeath: Record<string, number[]> = {};
for (let t = 0; t < 20; t++) {
 for (const sp of SPECIES) {
  const fitting = ZONES.filter((z) => fitsZone(sp.depth, z));
  const world = createWorld(1000 + t);
  moveToZone(world, fitting[t % fitting.length].id);
  addPlayerEgg(world, sp.id, world.tick);
  for (let i = 0; i < 120; i++) stepWorld(world);
  for (const e of world.events) {
    if (e.type !== 'eaten') continue;
    const victim = world.fish.find((f) => f.id === e.fishId)!;
    const by = e.other!.speciesId; (counts[victim.speciesId] ??= {})[by] = (counts[victim.speciesId]?.[by] ?? 0) + 1;
    (ageAtDeath[victim.speciesId] ??= []).push(e.tick - victim.bornTick);
  }
 }
}
for (const [k, v] of Object.entries(counts)) console.log(k.padEnd(12), JSON.stringify(v), 'ages', ageAtDeath[k].join(','));
