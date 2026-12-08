// 아래쪽 "바다 소식": 보고 있는 동안 생긴 내 물고기 사건을 최신순으로 보여 준다.
import type { GameSession } from '../game/session';
import type { LogEvent, LogType, World } from '../sim/types';
import { el, toast } from './overlay';
import { dayLabel, eventText, findFishRef } from './text';

const MAX_ROWS = 40;
/** 묶기 전에 훑어볼 최근 사건 수(묶이면 줄이 줄어서 MAX_ROWS보다 넉넉히 본다) */
const SCAN_EVENTS = 300;
/** 묶은 줄에 이름을 다 적을 마릿수. 넘으면 「나리·단풍 외 6마리」 */
const NAMES_SHOWN = 2;
/** 실시간으로 보고 있을 때 알림까지 띄울 큰 사건 */
const TOAST_TYPES: ReadonlySet<LogType> = new Set([
  'eaten', 'adult', 'hatch', 'laidEgg', 'rival', 'crossroad', 'forecastArrive', 'schoolLeft', 'schoolSaved',
  'trait', 'buddyJoin', 'buddyLeft', 'aftermath', 'spectacle', 'lesson', 'found',
]);

/** 소식 한 줄: 같은 시각에 같은 문장인 사건(무리가 지나감 등 물고기마다 하나씩 남는 것)은 이름만 모아 한 줄로 */
interface NewsLine {
  tick: number;
  type: LogType;
  names: string[];
  text: string;
}

/** 사건을 차례대로 보며, 같은 시각에 이미 같은 문장의 줄이 있으면 이름만 더한다 */
function groupEvents(world: Readonly<World>, events: readonly LogEvent[]): NewsLine[] {
  const lines: NewsLine[] = [];
  for (const e of events) {
    const ref = findFishRef(world, e.fishId);
    const text = eventText(e, ref);
    const name = ref?.name ?? '';
    let same: NewsLine | undefined;
    for (let i = lines.length - 1; i >= 0 && lines[i].tick === e.tick; i--) {
      if (lines[i].text === text) { same = lines[i]; break; }
    }
    if (same) same.names.push(name);
    else lines.push({ tick: e.tick, type: e.type, names: [name], text });
  }
  return lines;
}

/** 「나리」 / 「나리·단풍」 / 「나리·단풍 외 6마리」 */
function namesLabel(names: readonly string[]): string {
  const shown = names.slice(0, NAMES_SHOWN).join('·');
  return names.length > NAMES_SHOWN ? `${shown} 외 ${names.length - NAMES_SHOWN}마리` : shown;
}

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

  /** 기본 탭: 내 물고기 사건을 최신순으로(같은 시각·같은 문장은 한 줄로 묶음) */
  private renderOwn(): void {
    const world = this.session.state;
    const lines = groupEvents(world, world.events.slice(-SCAN_EVENTS)).slice(-MAX_ROWS).reverse();
    for (const line of lines) {
      const row = el('div', `news-row ${line.type}`);
      row.append(el('span', 'time', dayLabel(line.tick)), el('b', '', ` ${namesLabel(line.names)} `), document.createTextNode(line.text));
      this.host.append(row);
    }
  }

  /** 실시간으로 보는 중이면 큰 사건을 알림으로 띄운다 */
  private toastNew(): void {
    const world = this.session.state;
    // 실시간으로 보는 중(1~2시간씩 넘어감)일 때만 큰 사건을 알림으로 띄운다. 한꺼번에 많이 넘어간 건 요약 창이 보여 줌
    const watching = world.tick - this.lastShownTick <= 2;
    const fresh = watching ? world.events.filter((e) => e.tick > this.lastShownTick && TOAST_TYPES.has(e.type) && findFishRef(world, e.fishId)) : [];
    // 여러 마리가 같은 일을 겪으면 알림도 한 번만(묶은 줄 하나당 알림 하나)
    for (const line of groupEvents(world, fresh)) toast(`${namesLabel(line.names)}: ${line.text}`);
    this.lastShownTick = world.tick;
  }

  /** 요약 창으로 이미 보여 준 사건은 알림으로 다시 띄우지 않는다 */
  markSeen(): void {
    this.lastShownTick = this.session.state.tick;
  }
}
