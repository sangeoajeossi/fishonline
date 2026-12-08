// 이웃 소식(기능 7)·지켜보기(기능 8)가 같이 쓰는 문장: 다른 유저 물고기에게 생긴 일을 한국어 한 줄로.
import { getLesson } from '../../sim/lessons';
import type { NeighborEvent, NeighborKind } from '../../sim/types';
import { displayName, josa, quoted } from '../text';

const NEIGHBOR_TEXT: Record<NeighborKind, (name: string, e: NeighborEvent) => string> = {
  arrive: (name) => `${josa(name, '이', '가')} 새로 들어왔어요`,
  adult: (name) => `${josa(name, '이', '가')} 다 자라 성체가 됐어요`,
  left: (name) => `${josa(name, '이', '가')} 주인 품으로 돌아갔어요`,
  eaten: (name, e) => `${josa(name, '이', '가')} ${e.by ? displayName(e.by) : '누군가'}에게 잡아먹혔어요`,
  lesson: (name, e) => `${josa(name, '이', '가')} 주인에게 ${quoted(getLesson(e.lessonId ?? '')?.name ?? '', '을', '를')} 배웠어요`,
};

/** 이웃 소식 한 줄 */
export function neighborText(e: NeighborEvent): string {
  return NEIGHBOR_TEXT[e.kind](displayName(e.fish), e);
}
