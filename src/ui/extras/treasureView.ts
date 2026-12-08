// 보물 서랍(기능 5) 화면: 위 막대 「🧺 보물 서랍」 버튼 → 구역별로 모은 보물과 개수, 아직 못 찾은 칸은 ?로 보여 준다.
import { TREASURES, type TreasureRarity } from '../../sim/treasures';
import { zoneName } from '../../sim/zones';
import { t } from '../../i18n';
import { el, openModal } from '../overlay';
import type { ExtrasDeps } from './deps';
import type { GameSession } from '../../game/session';

const RARITY_LABEL: Record<TreasureRarity, string> = {
  common: t('흔함', 'Common'),
  uncommon: t('가끔', 'Uncommon'),
  rare: t('귀함', 'Rare'),
};

export function mountTreasures({ session, topBar }: ExtrasDeps): void {
  const btn = el('button', 'btn', t('보물 서랍', 'Treasure Box'));
  btn.addEventListener('click', () => openModal(t('보물 서랍', 'Treasure Box'), buildTreasureContent(session)));
  topBar.addButton('records', btn); // 「기록」 탭
}

function buildTreasureContent(session: GameSession): HTMLElement {
  const box = session.state.treasures ?? {};
  const root = el('div', 'treasure-box');
  const kinds = TREASURES.filter((item) => (box[item.id] ?? 0) > 0).length;
  const total = Object.values(box).reduce((s, n) => s + n, 0);
  root.append(el('p', 'muted', t(
    `모은 보물 ${kinds}/${TREASURES.length}종 · 모두 ${total}개 — 물고기가 깨어 돌아다니다 주워 오거나, 바다 화면의 반짝이를 눌러 모아요`,
    `Treasures found ${kinds}/${TREASURES.length} kinds · ${total} in all — fish bring them back while out exploring, or tap sparkles in the sea view`,
  )));

  // 어디서나 나오는 것 → 구역 순서로 묶는다
  const groups = new Map<string, typeof TREASURES[number][]>();
  for (const item of TREASURES) {
    const key = item.zones.length === 0 ? t('어느 바다에서나', 'Any sea') : item.zones.map((z) => zoneName(z)).join('·');
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const [where, items] of groups) {
    root.append(el('h4', '', where));
    const grid = el('div', 'treasure-grid');
    for (const item of items) {
      const count = box[item.id] ?? 0;
      const card = el('div', `treasure${count > 0 ? '' : ' unknown'}`);
      card.append(el('div', 'icon', count > 0 ? item.icon : '❔'), el('div', 'name', count > 0 ? item.name : '???'));
      card.append(el('div', 'muted small', count > 0 ? `×${count} · ${RARITY_LABEL[item.rarity]}` : RARITY_LABEL[item.rarity]));
      grid.append(card);
    }
    root.append(grid);
  }
  return root;
}
