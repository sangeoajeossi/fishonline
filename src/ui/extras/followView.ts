// 지켜보기(기능 8) 화면: 다른 유저 물고기를 누르면 「☆ 지켜보기」 버튼, 어항에선 머리 위에 ☆이름,
// 보고 있는 동안 그 물고기 소식은 알림으로, 자리를 비운 동안의 소식은 요약 창에 따로 모아 보여 준다.
import { isFollowed, MAX_FOLLOW } from '../../game/follow';
import { neighborEventsBetween } from '../../sim/neighbors';
import { addDigestSection } from '../digestView';
import { el, toast } from '../overlay';
import { t } from '../../i18n';
import { dayLabel } from '../text';
import type { ExtrasDeps } from './deps';
import { neighborText } from './neighborText';

/** 어항에서 지켜보는 물고기 이름 색 */
const FOLLOW_COLOR = 0x9fe7ff;

export function mountFollow({ session, tank, infoPanel }: ExtrasDeps): void {
  infoPanel.addPart((fish) => {
    const on = isFollowed(session.state, fish.id);
    const btn = el('button', `btn${on ? ' on' : ''}`, on ? t('★ 지켜보는 중', '★ Following') : t('☆ 지켜보기', '☆ Follow'));
    btn.title = t(`이 물고기 소식을 챙겨 봐요(${MAX_FOLLOW}마리까지)`, `Keep up with this fish (up to ${MAX_FOLLOW})`);
    btn.addEventListener('click', () => {
      const result = session.toggleFollow(fish.id);
      if (result === 'full') toast(t(`지켜보기는 ${MAX_FOLLOW}마리까지예요. 다른 물고기를 먼저 풀어 주세요`, `You can follow up to ${MAX_FOLLOW} fish. Unfollow one first`));
      else toast(result === 'on' ? t(`☆ ${fish.name} 소식을 챙겨 볼게요`, `☆ Following ${fish.name}`) : t('지켜보기를 그만뒀어요', 'Stopped following'));
      infoPanel.show(fish.id); // 버튼 모양을 바로 바꾼다
    });
    return btn;
  });

  // 친구 물고기면 ★주인 표시도 같이 남긴다
  tank.addLabelProvider((fish) => (isFollowed(session.state, fish.id) ? { text: `☆${fish.friend ? `★${fish.ownerName} ` : ''}${fish.name}`, color: FOLLOW_COLOR } : null));

  // 보고 있는 동안 생긴 지켜보는 물고기 소식은 알림으로
  let seenTick = session.state.tick;
  session.onChange(() => {
    const world = session.state;
    if (world.tick === seenTick) return;
    if (world.tick - seenTick <= 2) {
      for (const e of neighborEventsBetween(world, seenTick, world.tick)) {
        if (isFollowed(world, e.fish.id)) toast(`☆ ${neighborText(e)}`);
      }
    }
    seenTick = world.tick;
  });

  addDigestSection((s, digest) => {
    const events = neighborEventsBetween(s.state, digest.fromTick, digest.toTick).filter((e) => isFollowed(s.state, e.fish.id));
    if (events.length === 0) return null;
    const box = el('div', 'digest-follow');
    box.append(el('h4', '', t('☆ 지켜보는 물고기 소식', '☆ News from followed fish')));
    for (const e of events) box.append(el('div', '', `${dayLabel(e.tick)} ${neighborText(e)}`));
    return box;
  });
}
