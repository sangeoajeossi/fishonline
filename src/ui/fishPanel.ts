// "내 물고기" 창: 상태·엄마와 대·버릇·단짝·라이벌을 보여 주고 밥·목표·아쿠아리움 보내기 버튼을 단다(갈림길·이름 짓기는 가운데 선택 창).
import { PRICE_FEED } from '../game/config';
import type { GameSession } from '../game/session';
import { HUNGRY_FULLNESS, stageOf } from '../sim/body';
import { GOALS, GOAL_ORDER } from '../sim/goals';
import { rivalList } from '../sim/rivals';
import { getSpecies } from '../sim/species';
import { getTrait } from '../sim/traits';
import type { Fish, Goal } from '../sim/types';
import { tooFullToFeed } from '../sim/world';
import { zoneName } from '../sim/zones';
import { t } from '../i18n';
import { el, toast } from './overlay';
import { infoRow } from './fishInfoPanel';
import { STAGE_LABEL, displayName, formatCountdown, habitRows, josa, parentRows, speciesLabel, rareMark } from './text';
import { isGuardBuddy } from '../sim/buddies';

/** 덧붙인 기능이 물고기 카드에 끼워 넣을 줄(친밀도·가르치기 등). 없으면 null */
export type FishCardSection = (fish: Fish) => HTMLElement | null;

export class FishPanel {
  private readonly host: HTMLElement;
  private readonly session: GameSession;

  private readonly sections: FishCardSection[] = [];
  /** 펼쳐 둔 카드의 물고기 id. 나머지 카드는 이름·성장·포만감 한 줄만 보인다(여러 마리일 때 목록이 너무 길어지지 않게) */
  private readonly opened = new Set<number>();
  /** 알 카드의 부화 타이머 글자와 그 알(없으면 null). 1초마다 글자만 갈아 쓴다(카드 전체를 다시 그리지 않음) */
  private hatchTimer: { text: HTMLElement; fish: Fish } | null = null;

  /** 떠난 물고기 목록은 두지 않는다(메뉴의 「일생 기록」에 다 남아 있음 — 사용자 결정) */
  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    window.setInterval(() => this.updateHatchTimer(), 1000);
  }

  /** 알이 깨어날 때까지 남은 현실 시간을 「부화까지 0:30」처럼 쓴다 */
  private updateHatchTimer(): void {
    const timer = this.hatchTimer;
    if (!timer || !timer.text.isConnected) return;
    const left = formatCountdown(this.session.msUntilTick(timer.fish.hatchAt));
    timer.text.textContent = t(`부화까지 ${left} · 무엇이 태어날까요?`, `Hatches in ${left} · What will it be?`);
  }

  /** 덧붙인 기능의 줄을 더한다(버릇·단짝 줄 아래, 목표 버튼 위) */
  addSection(section: FishCardSection): void {
    this.sections.push(section);
  }

  /** 목록 전체를 다시 그린다(시간이 넘어가거나 버튼을 누를 때만 불림) */
  render(): void {
    const world = this.session.state;
    const mine = world.fish.filter((f) => f.owner === 'player');
    const alive = mine.filter((f) => f.alive).sort((a, b) => a.id - b.id);

    const scroll = this.host.scrollTop;
    this.host.replaceChildren(el('h3', 'panel-title', t(`내 물고기 ${alive.length}마리`, `My Fish (${alive.length})`)));
    if (alive.length === 0) this.host.append(el('p', 'empty', t('바다에 내 물고기가 없어요. 위의 「🥚 알 찾기」를 눌러 보세요(무료).', 'No fish of mine in the sea yet. Tap "Find an Egg" above (free).')));
    // 한 마리뿐이면 접을 이유가 없어 늘 펼친다
    for (const fish of alive) this.host.append(this.card(fish, alive.length <= 1 || this.opened.has(fish.id)));
    this.host.scrollTop = scroll;
  }

  /** 물고기 카드. open이 false면 이름 줄과 성장·포만감 한 줄만(이름 줄을 누르면 펼침) */
  private card(fish: Fish, open: boolean): HTMLElement {
    const card = el('div', 'fish-card');
    const stage = stageOf(fish);
    const head = el('div', 'fish-head');
    const swatch = el('span', 'swatch');
    swatch.style.background = stage === 'egg' ? '#fff4d6' : `#${getSpecies(fish.speciesId).color.toString(16).padStart(6, '0')}`;
    const kind = el('span', 'muted', ` · ${speciesLabel(fish)}`);
    const mark = stage === 'egg' ? null : rareMark(fish.variant); // 희귀 색이면 종 이름 옆에 ✨(알일 땐 모름)
    if (mark) kind.append(' ', mark);
    // 알이거나 아직 이름을 안 지었으면 이름 대신 「알」·「새로 태어난 물고기」
    const shownName = stage === 'egg' ? t('알', 'Egg') : fish.unnamed ? t('새로 태어난 물고기', 'Newborn fish') : fish.name;
    head.append(swatch, el('b', '', shownName), ...(stage === 'egg' ? [] : [kind]), el('span', 'badge', STAGE_LABEL[stage])); // 알이면 「· 알」을 겹쳐 쓰지 않음
    card.append(head);

    if (stage === 'egg') {
      // 알일 땐 아무 정보도 주지 않는다(엄마·종은 부화해야 알 수 있음)
      // 부화는 1시간보다 짧아(바다 1분) 남은 현실 시간을 타이머로 보여 준다
      this.hatchTimer = { text: el('div', 'muted'), fish };
      this.updateHatchTimer();
      card.append(this.hatchTimer.text);
      return card;
    }

    // 이름 줄을 누르면 접고 펼친다
    head.classList.add('toggle');
    head.append(el('span', 'fold-mark', open ? '▾' : '▸'));
    head.addEventListener('click', () => {
      if (!this.opened.delete(fish.id)) this.opened.add(fish.id);
      this.render();
    });
    const waiting = !!fish.pendingChoice || !!fish.eggPending || !!fish.unnamed;
    if (waiting) card.classList.add('pending');
    if (!open) {
      const summary = t(
        `성장 ${Math.round(fish.growth)} · 포만감 ${Math.round(fish.fullness)}${waiting ? ' · ❗ 고를 것이 있어요' : ''}`,
        `Growth ${Math.round(fish.growth)} · Fullness ${Math.round(fish.fullness)}${waiting ? ' · ❗ Needs a choice' : ''}`,
      );
      card.append(el('div', `muted small fold-summary${fish.fullness <= HUNGRY_FULLNESS ? ' hungry' : ''}`, summary));
      return card;
    }

    card.append(
      bar(t('성장', 'Growth'), fish.growth, 'grow'),
      bar(t('포만감', 'Fullness'), fish.fullness, 'fullness'), // 차오를수록 배부름
      // 사는 곳과 습성: 정보 창과 같은 「항목: 값」 줄
      infoRow(t('지금', 'Now in'), zoneName(fish.zoneId)),
      ...habitRows(fish.speciesId).map(([label, value]) => infoRow(label, value)),
    );

    // 성체: 바다에서 그대로 지내며 가끔 알을 낳는다. 원할 때 아쿠아리움으로 보낼 수 있다(되돌릴 수 없어 확인 창)
    if (stage === 'adult' && !fish.eggPending) {
      const row = el('div', 'note');
      row.append(el('span', '', t('다 자란 성체예요. 가끔 알을 낳아요 ', 'All grown up! Lays an egg now and then ')));
      const send = el('button', 'btn small-btn', t('아쿠아리움으로 보내기', 'Send to Aquarium'));
      send.addEventListener('click', () => {
        if (!window.confirm(t(
          `${josa(fish.name, '을', '를')} 아쿠아리움으로 보낼까요?\n보내면 바다에서 빠지고, 알 찾기로 새 물고기를 키워요.`,
          `Send "${fish.name}" to the Aquarium?\nIt leaves the sea, and you can raise a new fish with Find an Egg.`,
        ))) return;
        this.session.sendToAquarium(fish.id);
        toast(t(`${josa(fish.name, '이', '가')} 아쿠아리움에 들어왔어요`, `${fish.name} moved into the Aquarium`));
      });
      row.append(send);
      card.append(row);
    }
    // 이름 짓기·알 선택·갈림길은 바다 화면 위쪽 질문(promptView)이 묻는다. 카드엔 안내 한 줄만
    if (fish.unnamed || fish.eggPending || fish.pendingChoice) card.append(el('div', 'note waiting-note', t('바다 화면 위쪽 질문에 답해 주세요', 'Please answer the question at the top of the sea view')));

    // 대물림: 엄마와 몇 대째인지(남이 남긴 알이면 엄마의 주인·버릇·재주까지)
    // 엄마·버릇·단짝·라이벌도 「항목: 값」 줄로(이모지·가운뎃점으로 잇지 않음)
    if (fish.parent) for (const [label, value] of parentRows(fish.parent, fish.generation)) card.append(infoRow(label, value));
    for (const id of fish.traits) {
      const trait = getTrait(id);
      if (trait) card.append(infoRow(t('버릇', 'Quirk'), `${trait.name} (${trait.desc})`));
    }
    if (fish.buddy) {
      const days = fish.buddy.days;
      card.append(infoRow(t('단짝', 'Buddy'), `${displayName(fish.buddy.ref)}${days > 0 ? t(` (${days}일째)`, ` (day ${days})`) : ''}`));
      // 단짝이 주는 이점: 큰 사냥꾼 단짝은 경호원처럼 훨씬 덜 들키게 해 준다
      card.append(infoRow(t('단짝 덕분', 'Buddy perk'), isGuardBuddy(fish)
        ? t('든든한 경호원이라 훨씬 덜 들키고, 먹이를 나눠 더 잘 자라요', 'A sturdy bodyguard: much harder to spot, and sharing food helps it grow')
        : t('서로 망을 봐서 덜 들키고, 먹이를 나눠 더 잘 자라요', 'They keep watch for each other and share food, so it grows better')));
    }
    const rivals = rivalList(fish);
    if (rivals.length > 0) card.append(infoRow(t('라이벌', 'Rival'), rivals.slice(0, 2).map((r) => `${displayName(r.ref)} ${t(`(${r.count}번)`, `(×${r.count})`)}`).join(', ')));

    for (const section of this.sections) {
      const node = section(fish);
      if (node) card.append(node);
    }

    const goals = el('div', 'goal-row');
    goals.append(el('span', 'muted small', t('목표', 'Goal')));
    for (const g of GOAL_ORDER) {
      const b = el('button', `chip${fish.goal === g ? ' on' : ''}`, GOALS[g].label);
      b.addEventListener('click', () => this.session.setGoal(fish.id, g));
      goals.append(b);
    }
    goals.append(el('div', 'goal-desc muted small', goalDesc(fish.goal))); // 고른 목표가 무엇을 바꾸는지 한 줄
    card.append(goals);

    const actions = el('div', 'action-row');
    // 밥 주기: 배부르면(포만감이 높으면) 「배불러요」로 꺼진다 — 꽉 찬 포만감이 성장 속도를 조절한다
    const full = tooFullToFeed(fish);
    const feed = el('button', 'btn', full ? t('배불러요', 'Too full') : t(`밥 주기 ${PRICE_FEED}P`, `Feed ${PRICE_FEED}P`));
    feed.disabled = full || this.session.points < PRICE_FEED;
    feed.title = t('밥을 주면 포만감이 차올라 빨리 자라요', 'Food fills them up so they grow faster');
    feed.addEventListener('click', () => this.session.feed(fish.id));
    actions.append(feed);
    card.append(actions);
    return card;
  }




}

/** 목표 설명: 「자유롭게」와 비교해 먹이 찾기·숨는 정도가 어떻게 다른지(수치는 sim/goals.ts의 GOALS 표에서 읽음) */
function goalDesc(goal: Goal): string {
  const g = GOALS[goal], base = GOALS.free;
  if (goal === 'free') return t('먹이 찾기도 숨기도 보통이에요', 'Average at finding food and hiding');
  const eat = Math.round((g.eat - 1) * 100);
  const food = eat >= 0 ? t(`먹이를 ${eat}% 더 잘 찾지만`, `Finds ${eat}% more food but`) : t(`먹이를 ${-eat}% 덜 찾지만`, `Finds ${-eat}% less food but`);
  const hide = g.hide > base.hide ? t('깨어 있어도 잘 숨어요', 'hides well even when awake') : t('깨어 있을 때 더 잘 들켜요', 'is easier to spot when awake');
  return `${food} ${hide}`;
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
