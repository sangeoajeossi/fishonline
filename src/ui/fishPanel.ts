// 오른쪽 "내 물고기" 목록: 물고기마다 상태·엄마와 대·버릇·단짝·라이벌을 보여 주고 밥·성장 촉진·목표·성체 선택·갈림길 버튼을 단다.
import { PRICE_BOOST, PRICE_FEED } from '../game/config';
import type { GameSession } from '../game/session';
import { isAdultChoicePending, stageOf } from '../sim/body';
import { GOALS, GOAL_ORDER } from '../sim/goals';
import { getCrossroad } from '../sim/crossroads';
import { rivalList } from '../sim/rivals';
import { getSpecies } from '../sim/species';
import { getTrait } from '../sim/traits';
import type { Fish } from '../sim/types';
import { getZone } from '../sim/zones';
import { el, openModal, toast } from './overlay';
import { buildPhotoCard, pinButton } from './photoView';
import { ACTIVE_LABEL, DEPTH_LABEL, DIET_LABEL, RANGE_LABEL, STAGE_LABEL, displayName, josa, pendingPrompt, speciesLabel } from './text';

/** 덧붙인 기능이 물고기 카드에 끼워 넣을 줄(친밀도·가르치기 등). 없으면 null */
export type FishCardSection = (fish: Fish) => HTMLElement | null;

export class FishPanel {
  private readonly host: HTMLElement;
  private readonly session: GameSession;

  private readonly openLifeCard: (fishId: number) => void;
  private readonly sections: FishCardSection[] = [];
  /** 펼쳐 둔 카드의 물고기 id. 나머지 카드는 이름·성장·배고픔 한 줄만 보인다(여러 마리일 때 목록이 너무 길어지지 않게) */
  private readonly opened = new Set<number>();

  constructor(host: HTMLElement, session: GameSession, openLifeCard: (fishId: number) => void) {
    this.host = host;
    this.session = session;
    this.openLifeCard = openLifeCard;
  }

  /** 덧붙인 기능의 줄을 더한다(버릇·단짝 줄 아래, 목표 버튼 위) */
  addSection(section: FishCardSection): void {
    this.sections.push(section);
  }

  /** 목록 전체를 다시 그린다(시간이 넘어가거나 버튼을 누를 때만 불림) */
  render(): void {
    const world = this.session.state;
    const mine = world.fish.filter((f) => f.owner === 'player');
    const alive = mine.filter((f) => f.alive)
      .sort((a, b) => Number(isAdultChoicePending(b)) - Number(isAdultChoicePending(a)) || a.id - b.id);
    const dead = mine.filter((f) => !f.alive);

    const scroll = this.host.scrollTop;
    this.host.replaceChildren(el('h3', 'panel-title', `내 물고기 ${alive.length}마리`));
    if (alive.length === 0) this.host.append(el('p', 'empty', '바다에 내 물고기가 없어요. 위에서 알을 사 보세요.'));
    // 한 마리뿐이면 접을 이유가 없어 늘 펼친다
    for (const fish of alive) this.host.append(this.card(fish, alive.length <= 1 || this.opened.has(fish.id)));
    if (dead.length > 0) this.host.append(this.deadList(dead));
    this.host.scrollTop = scroll;
  }

  /** 물고기 카드. open이 false면 이름 줄과 성장·배고픔 한 줄만(이름 줄을 누르면 펼침) */
  private card(fish: Fish, open: boolean): HTMLElement {
    const card = el('div', 'fish-card');
    const stage = stageOf(fish);
    const head = el('div', 'fish-head');
    const swatch = el('span', 'swatch');
    swatch.style.background = stage === 'egg' ? '#fff4d6' : `#${getSpecies(fish.speciesId).color.toString(16).padStart(6, '0')}`;
    head.append(swatch, el('b', '', fish.name), el('span', 'muted', ` · ${speciesLabel(fish)}`), el('span', 'badge', STAGE_LABEL[stage]));
    card.append(head);

    if (stage === 'egg') {
      const from = fish.parent ? `${fish.parent.name}의 알 · ` : '';
      card.append(el('div', 'muted', `${from}부화까지 ${Math.max(0, fish.hatchAt - this.session.state.tick)}시간 · 무엇이 태어날까요?`));
      return card;
    }

    // 이름 줄을 누르면 접고 펼친다
    head.classList.add('toggle');
    head.append(el('span', 'fold-mark', open ? '▾' : '▸'));
    head.addEventListener('click', () => {
      if (!this.opened.delete(fish.id)) this.opened.add(fish.id);
      this.render();
    });
    const waiting = isAdultChoicePending(fish) || !!fish.pendingChoice;
    if (waiting) card.classList.add('pending');
    if (!open) {
      const summary = `성장 ${Math.round(fish.growth)} · 배고픔 ${Math.round(fish.hunger)}${waiting ? ' · ❗ 고를 것이 있어요' : ''}`;
      card.append(el('div', `muted small fold-summary${fish.hunger >= 60 ? ' hungry' : ''}`, summary));
      return card;
    }

    const sp = getSpecies(fish.speciesId);
    card.append(
      bar('성장', fish.growth, 'grow'),
      bar('배고픔', fish.hunger, 'hunger'),
      el('div', 'muted small', `📍 ${getZone(fish.zoneId).name} · ${DEPTH_LABEL[sp.depth]} · ${RANGE_LABEL[sp.range]} · ${DIET_LABEL[sp.diet]} · ${ACTIVE_LABEL[sp.active]}${sp.schooling ? ' · 무리 지음' : ''}`),
    );

    if (isAdultChoicePending(fish)) {
      const box = el('div', 'adult-choice');
      box.append(el('div', '', '🎉 성체가 됐어요! 어떻게 할까요?'));
      const toAq = el('button', 'btn primary', '아쿠아리움으로 데려오기');
      toAq.addEventListener('click', () => {
        this.session.decideAdult(fish.id, true);
        toast(`${josa(fish.name, '이', '가')} 아쿠아리움에 들어왔어요`);
      });
      const stay = el('button', 'btn', '바다에 남기기 (알을 낳지만 위험)');
      stay.addEventListener('click', () => this.session.decideAdult(fish.id, false));
      box.append(toAq, stay);
      card.append(box);
    } else if (fish.adultDecided) {
      card.append(el('div', 'note', '🌊 바다에 남은 성체 · 가끔 알을 낳아요'));
    }
    if (fish.pendingChoice) card.append(this.crossroadBox(fish));

    // 대물림: 엄마와 몇 대째인지
    if (fish.parent) card.append(el('div', 'lineage-line', `👪 엄마 ${fish.parent.name} · ${fish.generation}대째`));
    // 버릇: 이름과 효과
    for (const id of fish.traits) {
      const trait = getTrait(id);
      if (trait) card.append(el('div', 'trait-line', `🏷 ${trait.name} — ${trait.desc}`));
    }
    if (fish.buddy) card.append(el('div', 'buddy-line', `💕 단짝 ${displayName(fish.buddy.ref)}${fish.buddy.days > 0 ? ` (${fish.buddy.days}일째)` : ''}`));

    const rivals = rivalList(fish);
    if (rivals.length > 0) {
      const names = rivals.slice(0, 2).map((r) => `${displayName(r.ref)} (${r.count}번)`).join(', ');
      card.append(el('div', 'rival-line', `⚔ 라이벌: ${names}`));
    }

    for (const section of this.sections) {
      const node = section(fish);
      if (node) card.append(node);
    }

    const goals = el('div', 'goal-row');
    goals.append(el('span', 'muted small', '목표'));
    for (const g of GOAL_ORDER) {
      const b = el('button', `chip${fish.goal === g ? ' on' : ''}`, GOALS[g].label);
      b.addEventListener('click', () => this.session.setGoal(fish.id, g));
      goals.append(b);
    }
    card.append(goals);

    const actions = el('div', 'action-row');
    const feed = el('button', 'btn', `🍤 밥 주기 ${PRICE_FEED}P`);
    feed.disabled = this.session.points < PRICE_FEED;
    feed.addEventListener('click', () => this.session.feed(fish.id));
    const boost = el('button', 'btn', `✨ 성장 촉진 ${PRICE_BOOST}P`);
    boost.disabled = this.session.points < PRICE_BOOST || stage === 'adult';
    boost.addEventListener('click', () => this.session.boost(fish.id));
    actions.append(feed, boost);
    card.append(actions);
    return card;
  }

  /** 갈림길: 질문과 선택지 두 개. 누르면 결과가 바로 나온다 */
  private crossroadBox(fish: Fish): HTMLElement {
    const box = el('div', 'crossroad');
    box.append(el('div', '', `❓ ${pendingPrompt(this.session.state, fish)}`));
    const row = el('div', 'action-row');
    getCrossroad(fish.pendingChoice ?? '')?.options.forEach((opt, i) => {
      const b = el('button', 'btn', opt.label);
      b.addEventListener('click', () => {
        const result = this.session.chooseCrossroad(fish.id, i);
        // 고른 결과를 사진 한 장으로 보여 준다(앨범에 담기 버튼 포함). 단짝이 되는 등 다른 종류의 사건이어도 그 사진으로
        if (result) openModal(`${fish.name}의 선택`, buildPhotoCard(result, fish, pinButton(this.session, result)));
      });
      row.append(b);
    });
    box.append(row);
    return box;
  }

  /** 잡아먹혀 떠난 물고기 목록(접어 둠). 누르면 일생 카드 */
  private deadList(dead: Fish[]): HTMLElement {
    const box = el('details', 'dead-list');
    box.append(el('summary', '', `떠난 물고기 ${dead.length}마리`));
    const cards = this.session.state.lifeCards;
    for (const fish of dead) {
      const card = cards.find((c) => c.fishId === fish.id);
      const by = card?.eatenBy ? `${displayName(card.eatenBy)}에게 잡아먹힘` : '잡아먹힘';
      const row = el('button', 'link-row', `🕯 ${fish.name} (${getSpecies(fish.speciesId).name}) — ${by}`);
      row.addEventListener('click', () => this.openLifeCard(fish.id));
      box.append(row);
    }
    return box;
  }
}

function bar(label: string, value: number, kind: string): HTMLElement {
  const row = el('div', 'bar-row');
  const track = el('div', `bar ${kind}`);
  const fill = el('div', 'fill');
  fill.style.width = `${Math.round(value)}%`;
  track.append(fill);
  row.append(el('span', 'bar-label', label), track, el('span', 'bar-num', `${Math.round(value)}`));
  return row;
}
