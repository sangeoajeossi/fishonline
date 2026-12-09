// 위 줄: 포인트·바다 시각·사는 구역·하루(낮·밤) 게이지·지금 알릴 사건(예보) 다음에 알 찾기·카테고리 탭(바다·기록·아쿠아리움·친구·시험용, 누르면 목록이 펼쳐짐).
import { TEST_POINTS } from '../game/config';
import type { GameSession } from '../game/session';
import { lang, locale, saveLang, t } from '../i18n';
import { el, toast } from './overlay';
import { isThreat, noticedForecasts } from '../sim/forecasts';
import type { Forecast } from '../sim/types';
import { isNightAt, zoneName } from '../sim/zones';
import { dayLabel, forecastDueTick, forecastText } from './text';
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
const TAB_LABEL: Record<MenuTab, string> = {
  sea: t('바다', 'Sea'),
  records: t('기록', 'Records'),
  aquarium: t('아쿠아리움·친구', 'Aquarium'),
  test: t('시험용', 'Test'),
};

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
  /** 해/달 옆 사건 알림: 포식자 예보가 있으면 그것(더 급함), 없으면 구경거리 예보. 없으면 숨김 */
  private readonly noticeEl = el('span', 'bar-notice');
  /** 알림이 가리키는 예보(남은 시간을 1초마다 새로 씀). 없으면 null */
  private notice: Forecast | null = null;
  /** 알 찾기(무료): 키우는 물고기가 없을 때만 보인다(한 번에 한 마리) */
  private readonly eggBtn = el('button', 'btn primary', t('알 찾기', 'Find an Egg'));
  /** 탭마다 탭 버튼과 펼쳐지는 목록 */
  private readonly tabs = new Map<MenuTab, { btn: HTMLButtonElement; list: HTMLElement }>();

  constructor(host: HTMLElement, session: GameSession, actions: TopBarActions) {
    this.session = session;

    this.eggBtn.addEventListener('click', () => {
      const egg = this.session.findEgg();
      if (!egg) return;
      // 누가 남긴 알인지는 부화할 때 알려 준다(알일 땐 아무 정보도 주지 않음)
      toast(t(
        `${zoneName(this.session.state.zoneId)}에서 알을 찾았어요! 무엇이 태어날까요?`,
        `Found an egg in ${zoneName(this.session.state.zoneId)}! What will hatch?`,
      ));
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
    const notifyLabel = (on: boolean) => (on ? t('알림 끄기', 'Notifications off') : t('알림 켜기', 'Notifications on'));
    const notify = item(notifyLabel(actions.notifyOn()), () => void actions.toggleNotify().then((on) => { notify.textContent = notifyLabel(on); }),
      t('탭을 열어 둔 채 다른 일을 할 때, 예보와 알 부화를 알려 줍니다', 'While this tab stays open, get alerts for forecasts and hatching eggs'));
    this.addButton('sea', item(t('이사', 'Move'), actions.openMove));
    this.addButton('sea', notify);
    this.addButton('records', item(t('도감', 'Field Guide'), actions.openDex));
    this.addButton('records', item(t('앨범', 'Album'), actions.openAlbum));
    this.addButton('records', item(t('일생 기록', 'Life Stories'), actions.openLifeCards, t('떠난 물고기들의 일생 카드', 'Life cards of fish that have passed on')));
    this.addButton('aquarium', item(t('내 아쿠아리움', 'My Aquarium'), actions.openAquarium));
    this.addButton('aquarium', item(t('상점', 'Shop'), actions.openShop));
    this.addButton('aquarium', item(t('친구', 'Friends'), actions.openFriends));
    this.addButton('test', item(t('8시간 비우기', 'Skip 8 hours'), () => this.session.skipHours(8), t('시험용: 8시간 자리를 비운 것처럼 바다를 돌립니다', 'Test: run the sea as if you were away for 8 hours')));
    this.addButton('test', item(t('하루 비우기', 'Skip a day'), () => this.session.skipHours(24)));
    this.addButton('test', item(`+${TEST_POINTS}P`, () => this.session.addTestPoints(TEST_POINTS), t('시험용: 포인트를 바로 받습니다', 'Test: get points right away')));
    this.addButton('test', item(t('처음부터', 'Start over'), actions.reset));

    // 하루 게이지: 지금 바다 시각(시 + 다음 시까지 지난 정도)을 하루 24시간 위의 위치로
    const gauge = el('div', 'day-gauge');
    gauge.title = t('바다의 하루: 밝은 칸이 낮(6~18시), 어두운 칸이 밤. 표시가 지금 시각이에요', "The sea's day: light is day (6:00-18:00), dark is night. The marker shows the time now");
    gauge.append(this.dayMarker);

    const left = el('div', 'bar-left');
    // 메뉴(알 찾기·탭)는 사건 칸 바로 다음에 둔다(오른쪽 끝에 몰려 있어 보기 힘들었음 — 사용자 지적). 오른쪽 끝엔 언어 버튼만
    left.append(el('b', 'logo', 'FishOnline'), this.pointsEl, this.timeEl, this.zoneEl, gauge, this.dayIcon, this.noticeEl, this.eggBtn, nav);
    this.noticeEl.hidden = true;
    window.setInterval(() => this.updateNotice(), 1000); // 남은 시간 타이머를 1초마다 줄인다
    // 언어 바꾸기: 지금 상태를 저장하고 화면을 새로 띄워 모든 글을 그 언어로 다시 그린다
    const langBtn = el('button', 'btn lang-btn', lang() === 'ko' ? 'EN' : '한국어');
    langBtn.title = lang() === 'ko' ? 'Switch to English' : '한국어로 바꾸기';
    langBtn.lang = lang() === 'ko' ? 'en' : 'ko';
    langBtn.addEventListener('click', () => {
      this.session.saveNow();
      saveLang(lang() === 'ko' ? 'en' : 'ko');
      location.reload();
    });
    const right = el('div', 'bar-right');
    right.append(langBtn);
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
    this.pointsEl.textContent = `${this.session.points.toLocaleString(locale())}P`;
    this.timeEl.textContent = dayLabel(tick);
    this.zoneEl.textContent = zoneName(this.session.state.zoneId);
    const night = isNightAt(tick);
    const src = night ? this.moon : this.sun;
    if (this.dayIcon.getAttribute('src') !== src) this.dayIcon.src = src; // 바뀔 때만 갈아 끼운다
    this.dayIcon.alt = night ? t('밤', 'Night') : t('낮', 'Day');
    this.dayIcon.title = this.dayIcon.alt;
    this.eggBtn.hidden = this.session.hasFish;
    // 시작 6시간 전부터 보이는 예보 중 포식자를 먼저(위험이 더 급함)
    const notices = noticedForecasts(this.session.state);
    this.notice = notices.find(isThreat) ?? notices[0] ?? null;
    this.updateNotice();
  }

  /** 사건 알림의 문장(남은 현실 시간 포함)과 색(포식자 주황·와 있으면 빨강, 구경거리 초록) */
  private updateNotice(): void {
    const f = this.notice;
    this.noticeEl.hidden = !f;
    if (!f) return;
    const tick = this.session.state.tick;
    this.noticeEl.className = `bar-notice${isThreat(f) ? '' : ' good'}${tick >= f.startTick ? ' active' : ''}`;
    this.noticeEl.textContent = forecastText(f, tick, this.session.msUntilTick(forecastDueTick(f, tick)));
  }
}
