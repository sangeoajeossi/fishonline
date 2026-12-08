// 브라우저 알림: 탭을 열어 둔 채 다른 일을 하는 동안, 미리 알 수 있는 앞일(예보 2시간 전·알 부화)을 그 시각에 맞춰 알린다.
// 탭을 닫으면 알림은 오지 않는다(서버가 보내는 알림은 정식에서).
import { TICK_MS } from '../game/config';
import type { GameSession } from '../game/session';
import { t } from '../i18n';
import { isEgg } from '../sim/body';
import { forecastText } from './text';

/** 예보를 몇 시간 전에 알릴지 */
const FORECAST_LEAD = 2;

export class Notifier {
  private readonly session: GameSession;
  private timers: number[] = [];

  constructor(session: GameSession) {
    this.session = session;
    // 탭이 가려지면 앞일을 예약하고, 돌아오면 취소한다(돌아오면 화면이 직접 알려 주므로)
    document.addEventListener('visibilitychange', () => {
      this.cancel();
      if (document.visibilityState === 'hidden' && this.enabled) this.schedule();
    });
  }

  /** 이 브라우저가 알림을 지원하는지 */
  get supported(): boolean {
    return 'Notification' in window;
  }

  /** 알림을 켰고 브라우저 허락도 받았는지 */
  get enabled(): boolean {
    return this.supported && this.session.profile.notify && Notification.permission === 'granted';
  }

  /** 알림을 켠다: 브라우저에 허락을 구하고, 받으면 true */
  async turnOn(): Promise<boolean> {
    if (!this.supported) return false;
    const permission = await Notification.requestPermission();
    this.session.setNotify(permission === 'granted');
    return permission === 'granted';
  }

  turnOff(): void {
    this.cancel();
    this.session.setNotify(false);
  }

  private cancel(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
  }

  /** 바다 시각 tick이 되는 현실 시각에 알림 하나를 예약한다(이미 지났으면 건너뜀) */
  private at(tick: number, text: string): void {
    const ms = this.session.msUntilTick(tick);
    if (ms <= 0) return;
    this.timers.push(window.setTimeout(() => new Notification('FishOnline', { body: text }), ms));
  }

  private schedule(): void {
    const world = this.session.state;
    for (const f of world.forecasts) {
      if (!f.arrived) this.at(f.startTick - FORECAST_LEAD, forecastText(f, f.startTick - FORECAST_LEAD, FORECAST_LEAD * TICK_MS));
    }
    for (const fish of world.fish) {
      if (fish.owner === 'player' && fish.alive && isEgg(fish)) this.at(fish.hatchAt, t('내 알이 깨어났어요. 이름을 지어 주세요!', 'Your egg hatched. Give it a name!'));
    }
  }
}
