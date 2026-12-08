// 이사 창의 내용: 구역 6개를 카드로 보여 주고, 갈 수 있는 곳은 포인트를 내고 옮기는 버튼을, 못 가는 곳은 이유를 단다.
import { PRICE_MOVE } from '../game/config';
import type { GameSession } from '../game/session';
import { speciesName } from '../sim/species';
import { zoneBlockers } from '../sim/world';
import { ZONES, zoneName } from '../sim/zones';
import { t } from '../i18n';
import { el, toast } from './overlay';
import { DEPTH_LABEL, josa } from './text';

/** 0~1 값을 ●○ 다섯 칸으로 */
function dots(v: number): string {
  const n = Math.round(v * 5);
  return '●'.repeat(n) + '○'.repeat(5 - n);
}

export function buildMoveContent(session: GameSession, close: () => void): HTMLElement {
  const world = session.state;
  const root = el('div');
  root.append(el('p', 'muted', t(
    `이사하면 내 물고기가 모두 함께 옮겨 가고, 그 구역의 다른 유저 물고기를 새로 만나요. 비용 ${PRICE_MOVE}P`,
    `When you Move, all my fish come along and meet other players' fish in the new area. Cost ${PRICE_MOVE}P`,
  )));
  const grid = el('div', 'move-grid');
  for (const zone of ZONES) {
    const card = el('div', `move-card${zone.id === world.zoneId ? ' here' : ''}`);
    card.append(el('b', '', zoneName(zone.id)), el('div', 'muted small', DEPTH_LABEL[zone.depth]));
    card.append(el('div', 'small', t(`숨을 곳 ${dots(zone.cover)}`, `Hiding spots ${dots(zone.cover)}`)),
      el('div', 'small', t(`플랑크톤 ${dots(zone.plankton)}`, `Plankton ${dots(zone.plankton)}`)),
      el('div', 'small', t(`작은 물고기 ${dots(zone.forage)}`, `Small fish ${dots(zone.forage)}`)),
    );

    if (zone.id === world.zoneId) {
      card.append(el('div', 'note', t('📍 지금 여기 살아요', '📍 Living here now')));
    } else {
      const blockers = zoneBlockers(world, zone.id);
      if (blockers.length > 0) {
        const who = blockers.slice(0, 2).map((f) => `${f.name}(${speciesName(f.speciesId)})`).join(', ');
        const onlyIn = DEPTH_LABEL[zone.depth === 'shallow' ? 'deep' : 'shallow'];
        card.append(el('div', 'blocked small', t(
          `${josa(who, '은', '는')} ${onlyIn}에서만 살아서 못 가요`,
          `Can't go: ${who} only lives in the ${onlyIn.toLowerCase()}`,
        )));
      } else {
        const btn = el('button', 'btn primary', t(`이사하기 ${PRICE_MOVE}P`, `Move ${PRICE_MOVE}P`));
        btn.disabled = session.points < PRICE_MOVE;
        btn.addEventListener('click', () => {
          if (!session.moveZone(zone.id)) return;
          toast(t(`${josa(zoneName(zone.id), '으로', '로')} 이사했어요`, `Moved to ${zoneName(zone.id)}`));
          close();
        });
        card.append(btn);
      }
    }
    grid.append(card);
  }
  root.append(grid);
  return root;
}
