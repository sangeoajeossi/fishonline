// 내 물고기와 다른 유저 물고기가 쫓고 쫓긴 횟수를 세고, 정해진 횟수가 되면 라이벌로 만든다.
import { refOf } from './body';
import { logEvent } from './context';
import type { Fish, RivalRecord, World } from './types';

/** 이만큼 쫓고 쫓기면 라이벌 */
export const RIVAL_THRESHOLD = 3;

/** 내 물고기와 상대가 한 번 더 얽혔다. 늘어난 횟수를 돌려준다. 내 물고기끼리는 세지 않는다 */
export function addRivalry(world: World, mine: Fish, other: Fish): number {
  if (mine.owner !== 'player' || other.owner !== 'other') return 0;
  const record = mine.rivals[other.id] ?? { ref: refOf(other), count: 0 };
  record.ref = refOf(other); // 자라서 이름 표시가 바뀌어도 최신 모습으로
  record.count++;
  mine.rivals[other.id] = record;
  if (record.count === RIVAL_THRESHOLD) logEvent(world, mine, 'rival', { other: refOf(other), count: record.count });
  return record.count;
}

export function isRival(mine: Fish, otherId: number): boolean {
  return (mine.rivals[otherId]?.count ?? 0) >= RIVAL_THRESHOLD;
}

/** 라이벌만 골라 많이 얽힌 순으로 */
export function rivalList(fish: Fish): RivalRecord[] {
  return Object.values(fish.rivals).filter((r) => r.count >= RIVAL_THRESHOLD).sort((a, b) => b.count - a.count);
}
