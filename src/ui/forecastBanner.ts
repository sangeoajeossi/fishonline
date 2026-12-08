// 오른쪽 위 예보 알림판: 다가오는·진행 중인 예보(포식자 무리·구경거리)와, 어떻게 하면 좋을지를 알려 준다.
import { isEgg } from '../sim/body';
import { isThreat, noticedForecasts } from '../sim/forecasts';
import type { GameSession } from '../game/session';
import type { Fish, Forecast } from '../sim/types';
import { t } from '../i18n';
import { el, toast } from './overlay';
import { forecastDueTick, forecastText, josa } from './text';

/** 예보 상자의 모양(CSS 이름): 포식자는 경고색, 구경거리는 반가운 색, 진행 중이면 더 진하게 */
export function forecastClass(f: Forecast, tick: number): string {
  return `forecast${isThreat(f) ? '' : ' good'}${tick >= f.startTick ? ' active' : ''}`;
}

/** 예보 아래 도움말: 포식자면 피하는 법, 구경거리면 맞으러 가는 법 */
function hintFor(f: Forecast, mine: Fish[], here: boolean): string {
  if (isThreat(f)) {
    return mine.length > 0
      ? t(
        `${josa(mine.map((x) => x.name).join(', '), '이', '가')} 거기 있어요. 목표를 「숨어 지내기」로 바꾸거나 이사로 피해 보세요`,
        `${mine.map((x) => x.name).join(', ')} ${mine.length > 1 ? 'are' : 'is'} there. Set the goal to "Stay hidden" or Move away`,
      )
      : t('지금 그 구역에 내 물고기는 없어요', 'None of my fish are in that area');
  }
  if (here) return t('내 구역이에요. 그때 여기 있으면 사진이 남아요', "It's my area. Stay here and you'll get a photo");
  return f.arrived
    ? t('다른 구역이에요. 끝나기 전에 이사하면 지금이라도 볼 수 있어요', "It's another area. Move there before it ends to still catch it")
    : t('다른 구역이에요. 보고 싶으면 끝나기 전에 이사하세요', "It's another area. To see it, Move there before it ends");
}

export class ForecastBanner {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  /** 이미 알림을 띄운 예보 id(처음 그릴 때 있던 예보는 요약 창이 알려 줌) */
  private readonly announced = new Set<number>();
  /** 지금 그린 예보 제목들(1초마다 타이머만 새로 고침) */
  private titles: { f: Forecast; node: HTMLElement }[] = [];

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    for (const f of noticedForecasts(session.state)) this.announced.add(f.id); // 공지 시각이 지난 것만(아직 안 보인 예보는 보일 때 알림)
    window.setInterval(() => this.tickTimers(), 1000); // 남은 시간 타이머를 1초마다 줄인다
  }

  /** 이 예보의 지금 문장(남은 현실 시간 타이머 포함) */
  private text(f: Forecast): string {
    const tick = this.session.state.tick;
    return forecastText(f, tick, this.session.msUntilTick(forecastDueTick(f, tick)));
  }

  /** 그려 둔 예보 제목의 타이머만 고친다(창 전체를 다시 그리지 않음) */
  private tickTimers(): void {
    for (const { f, node } of this.titles) node.textContent = this.text(f);
  }

  /** 위협 예보 아래: 그 구역 내 물고기의 목표를 한 번에 「숨어 지내기」로. 다 숨었으면 안내 문구만 */
  private hideAllRow(mine: Fish[]): HTMLElement {
    const row = el('div', 'action-row');
    if (mine.every((x) => x.goal === 'hide')) {
      row.append(el('span', 'small', t('모두 숨어 지내는 중이에요. 지나가면 목표를 다시 바꿔 주세요', "Everyone's hiding. Change the goal back once it passes")));
      return row;
    }
    const btn = el('button', 'btn small-btn', t('모두 숨어 지내기', 'Hide everyone'));
    btn.addEventListener('click', () => {
      for (const x of mine) this.session.setGoal(x.id, 'hide');
      toast(t(`${mine.length}마리가 숨어 지내기 시작했어요`, `${mine.length} fish started hiding`));
    });
    row.append(btn);
    return row;
  }

  render(): void {
    const world = this.session.state;
    this.host.replaceChildren();
    this.titles = [];
    for (const f of noticedForecasts(world)) { // 시작 6시간 전부터만 보인다
      const box = el('div', forecastClass(f, world.tick));
      const title = el('div', 'forecast-title', this.text(f));
      this.titles.push({ f, node: title });
      box.append(title);
      const mine = world.fish.filter((x) => x.owner === 'player' && x.alive && !isEgg(x) && x.zoneId === f.zoneId);
      box.append(el('div', 'small', hintFor(f, mine, f.zoneId === world.zoneId)));
      if (isThreat(f) && mine.length > 0) box.append(this.hideAllRow(mine));
      this.host.append(box);

      if (!this.announced.has(f.id)) {
        this.announced.add(f.id);
        toast(this.text(f));
      }
    }
  }
}
