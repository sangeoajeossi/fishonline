// 위 줄: 포인트·바다 시각·사는 구역·하루(낮·밤) 게이지와, 알 찾기·카테고리 탭(바다·기록·아쿠아리움·친구·시험용, 누르면 목록이 펼쳐짐).
import { TEST_POINTS } from '../game/config';
import type { GameSession } from '../game/session';
import { el, toast } from './overlay';
import { getZone, isNightAt } from '../sim/zones';
import { dayLabel } from './text';
import { PixelCanvas } from './pixel/pixelCanvas';

export interface TopBarActions {
  openDex(): void;
  openAquarium(): void;
  openLifeCards(): void;
  openMove(): void;
  openAlbum(): void;
  openShop(): void;
  openFriends(): void;
  /** 알림을 켜거나 끈다. 바뀐 뒤 켜져 있으면 true */
  toggleNotify(): Promise<boolean>;
  /** 지금 알림이 켜져 있는지 */
  notifyOn(): boolean;
  reset(): void;
}

/** 낮 표시: 11×11 픽셀 해(노란 동그라미 + 주황 빛살 8개) */
function sunIcon(): string {
  const pc = new PixelCanvas(11, 11);
  pc.ellipse(5, 5, 3, 3, (x, y) => (x <= 4 && y <= 4 ? 0xfff1a0 : 0xffcf3d));
  for (const [x, y] of [[5, 0], [5, 10], [0, 5], [10, 5], [1, 1], [9, 1], [1, 9], [9, 9]]) pc.set(x, y, 0xffa23a);
  return pc.toCanvas().toDataURL();
}

/** 밤 표시: 11×11 픽셀 초승달(밝은 원에서 오른쪽 위 원을 파낸 모양) */
function moonIcon(): string {
  const pc = new PixelCanvas(11, 11);
  for (let y = 0; y < 11; y++) {
    for (let x = 0; x < 11; x++) {
      const inMoon = (x - 5) ** 2 + (y - 5) ** 2 <= 20;
      const inBite = (x - 8) ** 2 + (y - 3) ** 2 <= 16;
      if (inMoon && !inBite) pc.set(x, y, x + y < 8 ? 0xffffff : 0xdfe6ff);
    }
  }
  return pc.toCanvas().toDataURL();
}

/** 위 줄 탭(카테고리). 탭을 누르면 그 탭의 목록이 아래로 펼쳐진다. 덧붙인 기능의 버튼도 이 중 한 탭에 들어간다 */
export type MenuTab = 'sea' | 'records' | 'aquarium' | 'test';
const TAB_ORDER: readonly MenuTab[] = ['sea', 'records', 'aquarium', 'test'];
const TAB_LABEL: Record<MenuTab, string> = { sea: '바다', records: '기록', aquarium: '아쿠아리움·친구', test: '시험용' };

export class TopBar {
  private readonly session: GameSession;
  private readonly pointsEl = el('span', 'points');
  private readonly timeEl = el('span', 'clock');
  private readonly zoneEl = el('span', 'zone');
  /** 바다의 하루 게이지: 밝은 칸이 낮(6~18시), 어두운 칸이 밤. 표시가 지금 시각에 있다 */
  private readonly dayMarker = el('div', 'day-marker');
  /** 지금 낮이면 해, 밤이면 달 픽셀 그림 */
  private readonly dayIcon = el('img', 'day-icon');
  private readonly sun = sunIcon();
  private readonly moon = moonIcon();
  /** 알 찾기(무료): 키우는 물고기가 없을 때만 보인다(한 번에 한 마리) */
  private readonly eggBtn = el('button', 'btn primary', '알 찾기');
  /** 탭마다 탭 버튼과 펼쳐지는 목록 */
  private readonly tabs = new Map<MenuTab, { btn: HTMLButtonElement; list: HTMLElement }>();

  constructor(host: HTMLElement, session: GameSession, actions: TopBarActions) {
    this.session = session;

    this.eggBtn.addEventListener('click', () => {
      const egg = this.session.findEgg();
      if (!egg) return;
      // 누가 남긴 알인지는 부화할 때 알려 준다(알일 땐 아무 정보도 주지 않음)
      toast(`${getZone(this.session.state.zoneId).name}에서 알을 찾았어요! 무엇이 태어날까요?`);
    });

    // 카테고리 탭: 누르면 그 탭 목록이 펼쳐지고(다른 탭은 닫힘), 항목을 누르거나 바깥을 누르면 닫힌다
    const nav = el('nav', 'menu-tabs');
    for (const tab of TAB_ORDER) {
      const wrap = el('div', 'menu-tab');
      const btn = el('button', 'btn tab-btn', TAB_LABEL[tab]);
      btn.setAttribute('aria-expanded', 'false');
      const list = el('div', 'menu-list');
      btn.addEventListener('click', () => this.openTab(list.classList.contains('open') ? null : tab));
      list.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.btn')) this.openTab(null); });
      wrap.append(btn, list);
      nav.append(wrap);
      this.tabs.set(tab, { btn, list });
    }
    document.addEventListener('pointerdown', (e) => {
      if (!nav.contains(e.target as Node)) this.openTab(null);
    }, true);

    const item = (label: string, onClick: () => void, title = '') => {
      const b = el('button', 'btn', label);
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };
    const notifyLabel = (on: boolean) => (on ? '알림 끄기' : '알림 켜기');
    const notify = item(notifyLabel(actions.notifyOn()), () => void actions.toggleNotify().then((on) => { notify.textContent = notifyLabel(on); }),
      '탭을 열어 둔 채 다른 일을 할 때, 예보와 알 부화를 알려 줍니다');
    this.addButton('sea', item('이사', actions.openMove));
    this.addButton('sea', notify);
    this.addButton('records', item('도감', actions.openDex));
    this.addButton('records', item('앨범', actions.openAlbum));
    this.addButton('records', item('일생 기록', actions.openLifeCards, '떠난 물고기들의 일생 카드'));
    this.addButton('aquarium', item('내 아쿠아리움', actions.openAquarium));
    this.addButton('aquarium', item('상점', actions.openShop));
    this.addButton('aquarium', item('친구', actions.openFriends));
    this.addButton('test', item('8시간 비우기', () => this.session.skipHours(8), '시험용: 8시간 자리를 비운 것처럼 바다를 돌립니다'));
    this.addButton('test', item('하루 비우기', () => this.session.skipHours(24)));
    this.addButton('test', item(`+${TEST_POINTS}P`, () => this.session.addTestPoints(TEST_POINTS), '시험용: 포인트를 바로 받습니다'));
    this.addButton('test', item('처음부터', actions.reset));

    // 하루 게이지: 지금 바다 시각(시 + 다음 시까지 지난 정도)을 하루 24시간 위의 위치로
    const gauge = el('div', 'day-gauge');
    gauge.title = '바다의 하루: 밝은 칸이 낮(6~18시), 어두운 칸이 밤. 표시가 지금 시각이에요';
    gauge.append(this.dayMarker);

    const left = el('div', 'bar-left');
    left.append(el('b', 'logo', 'FishOnline'), this.pointsEl, this.timeEl, this.zoneEl, gauge, this.dayIcon);
    const right = el('div', 'bar-right');
    right.append(this.eggBtn, nav);
    host.append(left, right);

    const loop = () => {
      const hour = (this.session.state.tick % 24) + this.session.hourProgress;
      this.dayMarker.style.left = `${(hour / 24) * 100}%`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** 그 탭 목록만 펼친다(null이면 모두 닫음) */
  private openTab(open: MenuTab | null): void {
    for (const [tab, { btn, list }] of this.tabs) {
      const on = tab === open;
      list.classList.toggle('open', on);
      btn.classList.toggle('open', on);
      btn.setAttribute('aria-expanded', String(on));
    }
  }

  /** 그 탭 목록에 버튼을 더한다(덧붙인 기능 src/ui/extras도 이걸로 넣는다) */
  addButton(tab: MenuTab, button: HTMLElement): void {
    this.tabs.get(tab)?.list.append(button);
  }

  render(): void {
    const tick = this.session.state.tick;
    this.pointsEl.textContent = `${this.session.points.toLocaleString('ko-KR')}P`;
    this.timeEl.textContent = dayLabel(tick);
    this.zoneEl.textContent = getZone(this.session.state.zoneId).name;
    const night = isNightAt(tick);
    const src = night ? this.moon : this.sun;
    if (this.dayIcon.getAttribute('src') !== src) this.dayIcon.src = src; // 바뀔 때만 갈아 끼운다
    this.dayIcon.alt = night ? '밤' : '낮';
    this.dayIcon.title = night ? '밤' : '낮';
    this.eggBtn.hidden = this.session.hasFish;
  }
}
