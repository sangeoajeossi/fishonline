// 이웃 소식(기능 7)·지켜보기(기능 8)가 같이 쓰는 문장: 다른 유저 물고기에게 생긴 일을 한국어 한 줄로, 그 물고기의 버릇·재주를 짧은 설명으로.
import { getLesson } from '../../sim/lessons';
import { getTrait } from '../../sim/traits';
import type { Fish, NeighborEvent, NeighborKind } from '../../sim/types';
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

/** 다른 유저 물고기의 버릇·배운 재주·배우는 중인 과목을 짧게. 아무것도 없으면 빈 문자열 */
export function neighborTraitsText(fish: Fish): string {
  const parts: string[] = [];
  const traits = fish.traits.map((id) => getTrait(id)?.name).filter(Boolean);
  if (traits.length > 0) parts.push(`🏷 ${traits.join(', ')}`);
  const taught = (fish.care?.taught ?? []).map((id) => getLesson(id)?.name).filter(Boolean);
  if (taught.length > 0) parts.push(`🎓 ${taught.join(', ')}`);
  const lesson = fish.care?.lesson ? getLesson(fish.care.lesson) : undefined;
  if (lesson) parts.push(`📚 ${lesson.name} 배우는 중 ${Math.round(fish.care?.progress[lesson.id] ?? 0)}%`);
  return parts.join(' · ');
}
