// 밸런스 확인용: 종마다 유저 알을 여러 개 놓고 며칠을 돌려 생존율·성체가 되는 시간·사건 수를 본다.
import { stepWorld } from '../src/sim/simulation';
import { SPECIES } from '../src/sim/species';
import { addPlayerEgg, createWorld, moveToZone } from '../src/sim/world';
import { ZONES, fitsZone } from '../src/sim/zones';

const DAYS = Number(process.argv[2] ?? 5);
const TRIALS = 20;
const stats = new Map<string, { alive: number; adultAt: number[]; deaths: number }>();
const typeCount: Record<string, number> = {};

for (let t = 0; t < TRIALS; t++) {
 for (const sp of SPECIES) {
  // 종마다 따로: 그 종이 살 수 있는 구역들을 돌아가며 시작
  const fitting = ZONES.filter((z) => fitsZone(sp.depth, z));
  const world = createWorld(1000 + t);
  moveToZone(world, fitting[t % fitting.length].id);
  addPlayerEgg(world, sp.id, world.tick);
  const adultTick = new Map<number, number>();
  for (let i = 0; i < DAYS * 24; i++) {
    stepWorld(world);
    for (const f of world.fish) if (f.owner === 'player' && f.alive && f.growth >= 100 && !adultTick.has(f.id)) adultTick.set(f.id, world.tick - f.bornTick);
  }
  for (const e of world.events) typeCount[e.type] = (typeCount[e.type] ?? 0) + 1;
  const first = world.fish.filter((x) => x.owner === 'player').sort((a, b) => a.id - b.id)[0];
  if (first) {
    const s = stats.get(first.speciesId) ?? { alive: 0, adultAt: [], deaths: 0 };
    if (first.alive) s.alive++; else s.deaths++;
    const a = adultTick.get(first.id); if (a !== undefined) s.adultAt.push(a);
    stats.set(first.speciesId, s);
  }
 }
}
console.log(`days=${DAYS} trials=${TRIALS}`);
for (const [id, s] of stats) {
  const avg = s.adultAt.length ? (s.adultAt.reduce((a, b) => a + b, 0) / s.adultAt.length).toFixed(0) : '-';
  console.log(id.padEnd(12), 'alive', String(s.alive).padStart(3), 'dead', String(s.deaths).padStart(3), 'adults', String(s.adultAt.length).padStart(3), 'avgHoursToAdult', avg);
}
console.log('events per species-trial', Object.fromEntries(Object.entries(typeCount).map(([k, v]) => [k, (v / TRIALS / SPECIES.length).toFixed(1)])));
