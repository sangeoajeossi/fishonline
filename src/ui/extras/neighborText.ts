// 이웃 소식(기능 7)·지켜보기(기능 8)가 같이 쓰는 문장: 다른 유저 물고기에게 생긴 일을 한국어 한 줄로.
import { t } from '../../i18n';
import { getLesson } from '../../sim/lessons';
import type { NeighborEvent, NeighborKind } from '../../sim/types';
import { displayName, josa, quoted } from '../text';

const NEIGHBOR_TEXT: Record<NeighborKind, (name: string, e: NeighborEvent) => string> = {
  arrive: (name) => t(`${josa(name, '이', '가')} 새로 들어왔어요`, `${name} just arrived`),
  adult: (name) => t(`${josa(name, '이', '가')} 다 자라 성체가 됐어요`, `${name} grew up into an adult`),
  left: (name) => t(`${josa(name, '이', '가')} 주인 품으로 돌아갔어요`, `${name} went home to its owner`),
  eaten: (name, e) => {
    const by = e.by ? displayName(e.by) : t('누군가', 'someone');
    return t(`${josa(name, '이', '가')} ${by}에게 잡아먹혔어요`, `${name} was eaten by ${by}`);
  },
  lesson: (name, e) => {
    const lesson = getLesson(e.lessonId ?? '')?.name ?? '';
    return t(`${josa(name, '이', '가')} 주인에게 ${quoted(lesson, '을', '를')} 배웠어요`, `${name} learned "${lesson}" from its owner`);
  },
};

/** 이웃 소식 한 줄 */
export function neighborText(e: NeighborEvent): string {
  return NEIGHBOR_TEXT[e.kind](displayName(e.fish), e);
}
