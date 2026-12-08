// 위쪽 막대: 포인트·바다 시각·사는 구역·다음 1시간까지 진행 막대와, 알 사기·시간 건너뛰기·이사·도감·아쿠아리움·앨범·일생 기록·상점·친구·알림 버튼.
import { PRICE_EGG, TEST_POINTS } from '../game/config';
import type { GameSession } from '../game/session';
import { el, toast } from './overlay';
import { getZone } from '../sim/zones';
import { dayLabel, dayNightIcon } from './text';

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

export class TopBar {
  private readonly session: GameSession;
  private readonly pointsEl = el('span', 'points');
  private readonly timeEl = el('span', 'clock');
  private readonly progressFill = el('div', 'fill');
  private readonly eggBtn = el('button', 'btn primary', `🥚 알 사기 ${PRICE_EGG}P`);
  private readonly right = el('div', 'bar-right');
  /** 덧붙인 기능의 버튼은 이 버튼(시험용 포인트) 앞에 들어간다 */
  private readonly testBtn: HTMLButtonElement;

  constructor(host: HTMLElement, session: GameSession, actions: TopBarActions) {
    this.session = session;
    const progress = el('div', 'hour-progress');
    progress.title = '다음 1시간까지';
    progress.append(this.progressFill);

    this.eggBtn.addEventListener('click', () => {
      if (this.session.buyEgg()) toast('새 알을 바다에 놓았어요. 무엇이 태어날까요?');
    });
    const skip8 = el('button', 'btn', '⏩ 8시간 비우기');
    skip8.title = '시험용: 8시간 자리를 비운 것처럼 바다를 돌립니다';
    skip8.addEventListener('click', () => this.session.skipHours(8));
    const skip24 = el('button', 'btn', '⏭ 하루 비우기');
    skip24.addEventListener('click', () => this.session.skipHours(24));
    const dex = el('button', 'btn', '📖 도감');
    dex.addEventListener('click', actions.openDex);
    const aq = el('button', 'btn', '🐠 아쿠아리움');
    aq.addEventListener('click', actions.openAquarium);
    const move = el('button', 'btn', '🏠 이사');
    move.addEventListener('click', actions.openMove);
    const life = el('button', 'btn', '📜 일생 기록');
    life.addEventListener('click', actions.openLifeCards);
    const album = el('button', 'btn', '📷 앨범');
    album.addEventListener('click', actions.openAlbum);
    const shop = el('button', 'btn', '🛒 상점');
    shop.addEventListener('click', actions.openShop);
    const friends = el('button', 'btn', '👥 친구');
    friends.addEventListener('click', actions.openFriends);
    const notifyLabel = (on: boolean) => (on ? '🔔 알림 켜짐' : '🔕 알림 꺼짐');
    const notify = el('button', 'btn ghost', notifyLabel(actions.notifyOn()));
    notify.title = '탭을 열어 둔 채 다른 일을 할 때, 예보 2시간 전과 알 부화를 알려 줍니다';
    notify.addEventListener('click', () => void actions.toggleNotify().then((on) => { notify.textContent = notifyLabel(on); }));
    const test = el('button', 'btn ghost', `🧪 +${TEST_POINTS}P`);
    this.testBtn = test;
    test.title = '시험용: 포인트를 바로 받습니다';
    test.addEventListener('click', () => this.session.addTestPoints(TEST_POINTS));
    const reset = el('button', 'btn ghost', '처음부터');
    reset.addEventListener('click', actions.reset);

    const left = el('div', 'bar-left');
    left.append(el('b', 'logo', 'FishOnline'), this.pointsEl, this.timeEl, progress);
    this.right.append(this.eggBtn, skip8, skip24, move, dex, aq, album, life, shop, friends, notify, test, reset);
    host.append(left, this.right);

    const loop = () => {
      this.progressFill.style.width = `${Math.round(this.session.hourProgress * 100)}%`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** 덧붙인 기능(src/ui/extras)의 버튼을 더한다 */
  addButton(button: HTMLElement): void {
    this.right.insertBefore(button, this.testBtn);
  }

  render(): void {
    const tick = this.session.state.tick;
    this.pointsEl.textContent = `💰 ${this.session.points}P`;
    this.timeEl.textContent = `${dayNightIcon(tick)} ${dayLabel(tick)} · 📍 ${getZone(this.session.state.zoneId).name}`;
    this.eggBtn.disabled = this.session.points < PRICE_EGG;
  }
}
