// 아래쪽 "바다 소식": 보고 있는 동안 생긴 내 물고기 사건을 최신순으로 보여 준다.
import type { GameSession } from '../game/session';
import type { LogType } from '../sim/types';
import { el, toast } from './overlay';
import { dayLabel, eventText, findFishRef } from './text';

const MAX_ROWS = 40;
/** 실시간으로 보고 있을 때 알림까지 띄울 큰 사건 */
const TOAST_TYPES: ReadonlySet<LogType> = new Set([
  'eaten', 'adult', 'hatch', 'laidEgg', 'rival', 'crossroad', 'forecastArrive', 'schoolLeft', 'schoolSaved',
  'trait', 'buddyJoin', 'buddyLeft', 'aftermath', 'spectacle', 'lesson', 'found',
]);

/** 덧붙인 기능의 탭(이웃 소식 등): 탭 이름과, 고르면 목록을 그리는 함수 */
export interface FeedTab {
  label(): string;
  render(host: HTMLElement): void;
}

export class NewsFeed {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  private lastShownTick: number;
  private readonly tabs: FeedTab[] = [];
  /** 고른 탭. -1이면 기본(내 물고기 소식) */
  private activeTab = -1;

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    this.lastShownTick = session.state.tick;
  }

  /** 탭을 더한다. 탭이 하나라도 있으면 제목 자리에 탭 줄이 뜬다 */
  addTab(tab: FeedTab): void {
    this.tabs.push(tab);
  }

  /** 제목 줄: 탭이 없으면 「바다 소식」, 있으면 「바다 소식 | 이웃 …」 탭 버튼 */
  private titleRow(): HTMLElement {
    if (this.tabs.length === 0) return el('h3', 'panel-title', '바다 소식');
    const row = el('div', 'feed-tabs');
    const names = ['바다 소식', ...this.tabs.map((t) => t.label())];
    names.forEach((name, i) => {
      const b = el('button', `chip${this.activeTab === i - 1 ? ' on' : ''}`, name);
      b.addEventListener('click', () => {
        this.activeTab = i - 1;
        this.render();
      });
      row.append(b);
    });
    return row;
  }

  render(): void {
    this.host.replaceChildren(this.titleRow());
    const tab = this.tabs[this.activeTab];
    if (tab) tab.render(this.host);
    else this.renderOwn();
    this.toastNew();
  }

  /** 기본 탭: 내 물고기 사건을 최신순으로 */
  private renderOwn(): void {
    const world = this.session.state;
    const rows = world.events.slice(-MAX_ROWS).reverse();
    for (const e of rows) {
      const ref = findFishRef(world, e.fishId);
      const row = el('div', `news-row ${e.type}`);
      row.append(el('span', 'time', dayLabel(e.tick)), el('b', '', ` ${ref?.name ?? ''} `), document.createTextNode(eventText(e, ref)));
      this.host.append(row);
    }
  }

  /** 실시간으로 보는 중이면 큰 사건을 알림으로 띄운다 */
  private toastNew(): void {
    const world = this.session.state;
    // 실시간으로 보는 중(1~2시간씩 넘어감)일 때만 큰 사건을 알림으로 띄운다. 한꺼번에 많이 넘어간 건 요약 창이 보여 줌
    const watching = world.tick - this.lastShownTick <= 2;
    for (const e of watching ? world.events : []) {
      if (e.tick <= this.lastShownTick || !TOAST_TYPES.has(e.type)) continue;
      const ref = findFishRef(world, e.fishId);
      if (ref) toast(`${ref.name}: ${eventText(e, ref)}`);
    }
    this.lastShownTick = world.tick;
  }

  /** 요약 창으로 이미 보여 준 사건은 알림으로 다시 띄우지 않는다 */
  markSeen(): void {
    this.lastShownTick = this.session.state.tick;
  }
}
