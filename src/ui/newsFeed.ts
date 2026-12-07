// 아래쪽 "바다 소식": 보고 있는 동안 생긴 내 물고기 사건을 최신순으로 보여 준다.
import type { GameSession } from '../game/session';
import type { LogType } from '../sim/types';
import { el, toast } from './overlay';
import { dayLabel, eventText, findFishRef } from './text';

const MAX_ROWS = 40;
/** 실시간으로 보고 있을 때 알림까지 띄울 큰 사건 */
const TOAST_TYPES: ReadonlySet<LogType> = new Set([
  'eaten', 'adult', 'hatch', 'laidEgg', 'rival', 'crossroad', 'forecastArrive', 'schoolLeft', 'schoolSaved',
  'trait', 'buddyJoin', 'buddyLeft', 'aftermath', 'spectacle',
]);

export class NewsFeed {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  private lastShownTick: number;

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    this.lastShownTick = session.state.tick;
  }

  render(): void {
    const world = this.session.state;
    const rows = world.events.slice(-MAX_ROWS).reverse();
    this.host.replaceChildren(el('h3', 'panel-title', '바다 소식'));
    for (const e of rows) {
      const ref = findFishRef(world, e.fishId);
      const row = el('div', `news-row ${e.type}`);
      row.append(el('span', 'time', dayLabel(e.tick)), el('b', '', ` ${ref?.name ?? ''} `), document.createTextNode(eventText(e, ref)));
      this.host.append(row);
    }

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
