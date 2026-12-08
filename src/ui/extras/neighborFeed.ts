// 이웃 소식(기능 7) 화면: 바다 소식에 「이웃」 탭을 달아, 같은 방 다른 유저 물고기에게 생긴 일을 최신순으로 보여 준다.
import { isOn } from '../../features';
import { t } from '../../i18n';
import { el } from '../overlay';
import { dayLabel } from '../text';
import type { ExtrasDeps } from './deps';
import { neighborText } from './neighborText';

/** 탭에 보여 줄 최대 줄 수 */
const MAX_ROWS = 40;
/** 탭 이름 옆 숫자: 최근 이만큼(시간) 동안의 소식 수 */
const RECENT_HOURS = 24;

export function mountNeighborFeed({ session, feed }: ExtrasDeps): void {
  feed.addTab({
    label: () => {
      const world = session.state;
      const recent = (world.neighborLog ?? []).filter((e) => e.tick > world.tick - RECENT_HOURS).length;
      return recent > 0 ? t(`이웃 ${recent}`, `Neighbours ${recent}`) : t('이웃', 'Neighbours');
    },
    render: (host) => {
      const world = session.state;
      const followed = isOn('follow') ? world.followed ?? [] : [];
      const rows = (world.neighborLog ?? []).slice(-MAX_ROWS).reverse();
      if (rows.length === 0) host.append(el('p', 'muted small', t('아직 이웃 소식이 없어요. 같은 방 물고기들이 자라고 배우고 떠나면 여기 남아요.', 'No news from the neighbours yet. When fish in your room grow, learn or leave, it shows up here.')));
      for (const e of rows) {
        const star = followed.includes(e.fish.id);
        const row = el('div', `news-row neighbor ${e.kind}${star ? ' followed' : ''}`);
        row.append(el('span', 'time', dayLabel(e.tick)), document.createTextNode(` ${star ? '☆ ' : ''}${neighborText(e)}`));
        host.append(row);
      }
    },
  });
}
