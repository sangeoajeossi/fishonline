// 보물 서랍(기능 5) 화면: 위 막대 「🧺 보물 서랍」 버튼 → 구역별로 모은 보물과 개수, 아직 못 찾은 칸은 ?로 보여 준다.
import { TREASURES, type TreasureRarity } from '../../sim/treasures';
import { getZone } from '../../sim/zones';
import { el, openModal } from '../overlay';
import type { ExtrasDeps } from './deps';
import type { GameSession } from '../../game/session';

const RARITY_LABEL: Record<TreasureRarity, string> = { common: '흔함', uncommon: '가끔', rare: '귀함' };

export function mountTreasures({ session, topBar }: ExtrasDeps): void {
  const btn = el('button', 'btn', '보물 서랍');
  btn.addEventListener('click', () => openModal('보물 서랍', buildTreasureContent(session)));
  topBar.addButton('records', btn); // 「기록」 탭
}

function buildTreasureContent(session: GameSession): HTMLElement {
  const box = session.state.treasures ?? {};
  const root = el('div', 'treasure-box');
  const kinds = TREASURES.filter((t) => (box[t.id] ?? 0) > 0).length;
  const total = Object.values(box).reduce((s, n) => s + n, 0);
  root.append(el('p', 'muted', `모은 보물 ${kinds}/${TREASURES.length}종 · 모두 ${total}개 — 물고기가 깨어 돌아다니다 주워 오거나, 바다 화면의 반짝이를 눌러 모아요`));

  // 어디서나 나오는 것 → 구역 순서로 묶는다
  const groups = new Map<string, typeof TREASURES[number][]>();
  for (const t of TREASURES) {
    const key = t.zones.length === 0 ? '어느 바다에서나' : t.zones.map((z) => getZone(z).name).join('·');
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  for (const [where, items] of groups) {
    root.append(el('h4', '', where));
    const grid = el('div', 'treasure-grid');
    for (const t of items) {
      const count = box[t.id] ?? 0;
      const card = el('div', `treasure${count > 0 ? '' : ' unknown'}`);
      card.append(el('div', 'icon', count > 0 ? t.icon : '❔'), el('div', 'name', count > 0 ? t.name : '???'));
      card.append(el('div', 'muted small', count > 0 ? `×${count} · ${RARITY_LABEL[t.rarity]}` : RARITY_LABEL[t.rarity]));
      grid.append(card);
    }
    root.append(grid);
  }
  return root;
}
