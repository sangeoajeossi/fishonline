// 오른쪽 위 예보 알림판: 다가오는·진행 중인 예보(포식자 무리·구경거리)와, 어떻게 하면 좋을지를 알려 준다.
import { isEgg } from '../sim/body';
import { isThreat, noticedForecasts } from '../sim/forecasts';
import type { GameSession } from '../game/session';
import type { Fish, Forecast } from '../sim/types';
import { el, toast } from './overlay';
import { forecastText, josa } from './text';

/** 예보 상자의 모양(CSS 이름): 포식자는 경고색, 구경거리는 반가운 색, 진행 중이면 더 진하게 */
export function forecastClass(f: Forecast, tick: number): string {
  return `forecast${isThreat(f) ? '' : ' good'}${tick >= f.startTick ? ' active' : ''}`;
}

/** 예보 아래 도움말: 포식자면 피하는 법, 구경거리면 맞으러 가는 법 */
function hintFor(f: Forecast, mine: Fish[], here: boolean): string {
  if (isThreat(f)) {
    return mine.length > 0
      ? `${josa(mine.map((x) => x.name).join(', '), '이', '가')} 거기 있어요. 목표를 「숨어 지내기」로 바꾸거나 🏠 이사로 피해 보세요`
      : '지금 그 구역에 내 물고기는 없어요';
  }
  return here ? '내 구역이에요. 그때 여기 있으면 사진이 남아요' : '다른 구역이에요. 보고 싶으면 그 전에 🏠 이사로 가 있어야 해요';
}

export class ForecastBanner {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  /** 이미 알림을 띄운 예보 id(처음 그릴 때 있던 예보는 요약 창이 알려 줌) */
  private readonly announced = new Set<number>();

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    for (const f of noticedForecasts(session.state)) this.announced.add(f.id); // 공지 시각이 지난 것만(아직 안 보인 예보는 보일 때 알림)
  }

  /** 위협 예보 아래: 그 구역 내 물고기의 목표를 한 번에 「숨어 지내기」로. 다 숨었으면 안내 문구만 */
  private hideAllRow(mine: Fish[]): HTMLElement {
    const row = el('div', 'action-row');
    if (mine.every((x) => x.goal === 'hide')) {
      row.append(el('span', 'small', '🫣 모두 숨어 지내는 중 · 지나가면 목표를 다시 바꿔 주세요'));
      return row;
    }
    const btn = el('button', 'btn small-btn', '🫣 모두 숨어 지내기');
    btn.addEventListener('click', () => {
      for (const x of mine) this.session.setGoal(x.id, 'hide');
      toast(`${mine.length}마리가 숨어 지내기 시작했어요`);
    });
    row.append(btn);
    return row;
  }

  render(): void {
    const world = this.session.state;
    this.host.replaceChildren();
    for (const f of noticedForecasts(world)) { // 시작 6시간 전부터만 보인다
      const box = el('div', forecastClass(f, world.tick));
      box.append(el('div', 'forecast-title', forecastText(f, world.tick)));
      const mine = world.fish.filter((x) => x.owner === 'player' && x.alive && !isEgg(x) && x.zoneId === f.zoneId);
      box.append(el('div', 'small', hintFor(f, mine, f.zoneId === world.zoneId)));
      if (isThreat(f) && mine.length > 0) box.append(this.hideAllRow(mine));
      this.host.append(box);

      if (!this.announced.has(f.id)) {
        this.announced.add(f.id);
        toast(forecastText(f, world.tick));
      }
    }
  }
}
