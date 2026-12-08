// 일생 카드: 끝난 물고기 한 마리의 삶(엄마와 대·버릇 포함)을 카드로 그리고(라이벌·무리 친구·단짝에게 조개 보내기, 그림으로 저장 포함), 카드 목록 창을 만든다.
import type { GameSession } from '../game/session';
import { shellSent } from '../game/social';
import { getSpecies } from '../sim/species';
import { getTrait } from '../sim/traits';
import type { FishRefData, LifeCard } from '../sim/types';
import { getZone } from '../sim/zones';
import { el, toast } from './overlay';
import { shareLifeCard } from './share';
import { dayLabel, displayName, fishKind, parentName } from './text';

/** 일생에 등장한 상대 한 줄: 이름 + (다른 유저의 물고기면) 조개 보내기 버튼 */
function relationRow(session: GameSession, card: LifeCard, label: string, ref: FishRefData, note: string): HTMLElement {
  const row = el('div', 'relation-row');
  row.append(el('span', '', `${label} ${displayName(ref)}${note}`));
  if (ref.owner !== 'other') return row;
  const key = `${card.fishId}:${ref.id}`;
  const btn = el('button', 'btn small-btn', '🐚 조개 보내기');
  const markDone = () => { btn.textContent = '🐚 보냈어요'; btn.disabled = true; };
  if (shellSent(session.profile, key)) markDone();
  btn.addEventListener('click', () => {
    if (!session.sendShell(key, ref.ownerName)) return;
    markDone();
    toast(`${ref.ownerName}님에게 조개를 보냈어요`);
  });
  row.append(btn);
  return row;
}

/** 카드 한 장 */
export function buildLifeCard(card: LifeCard, session: GameSession): HTMLElement {
  const sp = getSpecies(card.speciesId);
  const root = el('div', `life-card ${card.ending}`);
  const head = el('div', 'life-head');
  const swatch = el('span', 'swatch');
  swatch.style.background = `#${sp.color.toString(16).padStart(6, '0')}`;
  head.append(swatch, el('b', '', `${card.name}`), el('span', 'muted', ` · ${fishKind(card.speciesId, card.variant)}`));
  const save = el('button', 'btn small-btn ghost', '💾 그림으로 저장');
  save.addEventListener('click', () => void shareLifeCard(card));
  head.append(save);
  root.append(head);

  const hours = card.endTick - card.bornTick;
  const ending = card.ending === 'aquarium'
    ? '🐠 성체가 되어 아쿠아리움으로 왔어요'
    : `🕯 ${card.eatenBy ? displayName(card.eatenBy) : '누군가'}에게 잡아먹혔어요${card.reachedAdult ? ' (성체였어요)' : ''}`;
  root.append(el('div', 'life-ending', ending));

  const facts = el('ul', 'life-facts');
  const add = (text: string) => facts.append(el('li', '', text));
  add(`${dayLabel(card.bornTick)} ${getZone(card.birthZone).name}에서 태어나 ${hours}시간을 살았어요`);
  add(`살아 본 구역 ${card.zonesVisited}곳 · 사냥 ${card.stats.hunts}번 · 위기 ${card.stats.escapes}번 넘김${card.stats.eggs > 0 ? ` · 알 ${card.stats.eggs}개` : ''}`);
  if (card.parent) add(`${parentName(card.parent)}의 자식 · ${card.generation}대째`); // 남이 남긴 알이면 주인 이름까지
  const traitNames = card.traits.map((id) => getTrait(id)?.name).filter((n) => n !== undefined);
  if (traitNames.length > 0) add(`버릇: ${traitNames.join(', ')}`);
  root.append(facts);

  for (const r of card.rivals) root.append(relationRow(session, card, '⚔ 라이벌', r.ref, ` (${r.count}번)`));
  for (const f of card.friends) root.append(relationRow(session, card, '🐟 무리 친구', f, ''));
  for (const b of card.buddies) root.append(relationRow(session, card, '💕 단짝', b.ref, b.days > 0 ? ` (${b.days}일)` : ''));
  return root;
}

/** 모든 일생 카드(최신순) */
export function buildLifeCardList(session: GameSession): HTMLElement {
  const cards = session.state.lifeCards;
  const root = el('div');
  if (cards.length === 0) {
    root.append(el('p', 'muted', '아직 일생을 마친 물고기가 없어요.'));
    return root;
  }
  for (const card of [...cards].reverse()) root.append(buildLifeCard(card, session));
  return root;
}
