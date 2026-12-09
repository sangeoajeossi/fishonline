// 자리를 비운 동안의 로그를 물고기별 "중요한 사건 몇 개 + 반복 사건 횟수"로 요약한다.
import type { LogEvent, LogType, World } from './types';

/** 물고기 한 마리당 보여 줄 중요한 사건 수 */
const MAX_HIGHLIGHTS = 5;

// 사건 중요도. 높을수록 요약에 먼저 남는다. 0이면 횟수로만 센다.
const IMPORTANCE: Record<LogType, number> = {
  eaten: 100, adult: 90, laidEgg: 85, hatch: 80, rival: 75, escaped: 70, crossroad: 65, firstMeet: 60, stage: 55,
  forecastArrive: 72, forecastPass: 68, schoolJoin: 78, schoolSaved: 74, schoolLeft: 58, choice: 50, moved: 40, hunted: 0, chaseFailed: 0, dangerNear: 0,
  spectacle: 82, buddyJoin: 76, buddyLeft: 73, trait: 66, aftermath: 62, buddyDay: 45, lesson: 67, found: 52,
  play: 30, // 놀이는 큰 사건이 없을 때 빈 칸을 채운다
};

/** 물고기 한 마리 요약에 넣을 최대 장수(종류별). 놀이가 사진을 다 차지하지 않게 */
const TYPE_LIMIT: Partial<Record<LogType, number>> = { play: 2 };

export interface FishDigest {
  fishId: number;
  highlights: LogEvent[];
  /** 잡아먹은 종 id → 횟수 */
  hunts: Record<string, number>;
  escapes: number;
  /** 쫓았지만 놓친 사냥 */
  misses: number;
  dangers: number;
}

export interface Digest {
  fromTick: number;
  toTick: number;
  fish: FishDigest[];
}

/** fromTick 초과 ~ toTick 이하 사건을 요약 */
export function buildDigest(world: World, fromTick: number, toTick: number): Digest {
  const byFish = new Map<number, LogEvent[]>();
  for (const e of world.events) {
    if (e.tick <= fromTick || e.tick > toTick) continue;
    const list = byFish.get(e.fishId);
    if (list) list.push(e);
    else byFish.set(e.fishId, [e]);
  }

  const fish: FishDigest[] = [];
  for (const [fishId, events] of [...byFish.entries()].sort((a, b) => a[0] - b[0])) {
    const hunts: Record<string, number> = {};
    for (const e of events) {
      if (e.type === 'hunted' && e.other) hunts[e.other.speciesId] = (hunts[e.other.speciesId] ?? 0) + 1;
    }
    const taken: Partial<Record<LogType, number>> = {};
    const ranked = events.filter((e) => IMPORTANCE[e.type] > 0)
      .sort((a, b) => IMPORTANCE[b.type] - IMPORTANCE[a.type] || a.tick - b.tick)
      .filter((e) => { // 종류별 한도를 넘는 사건은 뺀다(TYPE_LIMIT)
        const n = (taken[e.type] ?? 0) + 1;
        taken[e.type] = n;
        return n <= (TYPE_LIMIT[e.type] ?? Infinity);
      })
      .slice(0, MAX_HIGHLIGHTS)
      .sort((a, b) => a.tick - b.tick);
    fish.push({
      fishId,
      highlights: ranked,
      hunts,
      escapes: events.filter((e) => e.type === 'escaped').length,
      misses: events.filter((e) => e.type === 'chaseFailed').length,
      dangers: events.filter((e) => e.type === 'dangerNear').length,
    });
  }
  return { fromTick, toTick, fish };
}
