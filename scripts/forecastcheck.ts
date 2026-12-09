// 확인용: 예보가 며칠에 몇 번 생기고, 예보 무리가 실제로 그 구역에 머무는지 본다.
import { stepWorld } from '../src/sim/simulation';
import { addPlayerEgg, createWorld } from '../src/sim/world';

const world = createWorld(42);
addPlayerEgg(world, 'sardine', world.tick);
const seen = new Set<number>();
let packTicks = 0, packOutside = 0;
for (let i = 0; i < 24 * 5; i++) {
  stepWorld(world);
  for (const f of world.forecasts) {
    if (!seen.has(f.id)) { seen.add(f.id); console.log(`tick ${world.tick} 예보: ${f.speciesId} zone${f.zoneId} ${f.startTick}~${f.endTick} x${f.packSize}`); }
  }
  for (const fish of world.fish.filter((x) => x.leaveAt >= 0)) {
    packTicks++;
    const f = world.forecasts.find((x) => x.endTick === fish.leaveAt);
    if (!f || f.zoneId !== fish.zoneId) packOutside++;
  }
}
console.log({ forecasts: seen.size, packTicks, packOutside, leftover: world.fish.filter((x) => x.leaveAt >= 0 && world.tick >= x.leaveAt).length });
