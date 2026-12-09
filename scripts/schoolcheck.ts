// 확인용: 정어리가 무리 갈림길에서 "합류"만 고를 때와 "혼자"만 고를 때의 5일 생존율과 무리 사건 수를 본다.
import { stepWorld } from '../src/sim/simulation';
import { addPlayerEgg, chooseCrossroad, createWorld } from '../src/sim/world';

function run(join: boolean): Record<string, number> {
  const out: Record<string, number> = { alive: 0, offered: 0, schoolJoin: 0, schoolLeft: 0, schoolSaved: 0 };
  for (let t = 0; t < 150; t++) {
    const world = createWorld(3000 + t);
    const egg = addPlayerEgg(world, 'sardine', world.tick);
    for (let i = 0; i < 120; i++) {
      stepWorld(world);
      const fish = world.fish.find((f) => f.id === egg.id);
      if (fish?.alive && fish.pendingChoice) {
        if (fish.pendingChoice === 'school') out.offered++;
        chooseCrossroad(world, fish.id, fish.pendingChoice === 'school' ? (join ? 0 : 1) : 1);
      }
    }
    if (world.fish.find((f) => f.id === egg.id)?.alive) out.alive++;
    for (const e of world.events) if (e.fishId === egg.id && e.type in out) out[e.type]++;
  }
  return out;
}
console.log('합류', run(true));
console.log('혼자', run(false));
