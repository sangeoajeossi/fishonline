// 행동 연출(기능 11): 보고 있는 동안 내 물고기에게 사냥·쫓김 같은 일이 생기면 머리 위에 「냠!·휴!·덥석!·❗」을 띄운다.
// 돌진·잡아먹힘 모션은 모든 물고기에게 바다 화면(tankView의 playHunts)이 직접 보여 주고, 여기선 내 물고기의 말만 더한다. 사건 종류별 말은 표(CUES).
import { t } from '../../i18n';
import type { LogEvent, LogType } from '../../sim/types';
import type { TankView } from '../tankView';
import type { ExtrasDeps } from './deps';
import type { FloatTexts } from './floatText';

/** 한꺼번에 여러 사건이 생기면 이 간격(ms)으로 하나씩 보여 준다 */
const CUE_GAP_MS = 500;
/** 한 번에 이 시간(바다 시간) 이하로 넘어갈 때만 연출한다(오래 비웠다 따라잡은 건 요약 창이 보여 줌) */
const WATCH_TICKS = 2;
/** 연출 글자 색 */
const WORD_COLOR = 0xfff1a8;
const DANGER_COLOR = 0xff8a7a;

/** 연출 하나: 어항·떠오르는 글자를 써서 그 사건을 보여 준다 */
type Cue = (tank: TankView, floats: FloatTexts, e: LogEvent) => void;

/** 그 물고기 머리 위에 글자를 띄운다(어항에 없으면 생략) */
function say(tank: TankView, floats: FloatTexts, fishId: number, word: string, color = WORD_COLOR): void {
  const head = tank.fishHeadOnScreen(fishId);
  if (head) floats.show(head[0], head[1] - 4, word, color);
}

/** 사건 종류 → 어항 연출. 표에 없는 종류는 연출 없음 */
const CUES: Partial<Record<LogType, Cue>> = {
  // 내 물고기가 사냥에 성공(돌진·먹잇감이 사라지는 모션은 바다 화면이 함)
  hunted: (tank, floats, e) => say(tank, floats, e.fishId, t('냠!', 'Nom!')),
  // 쫓았지만 놓침
  chaseFailed: (tank, floats, e) => say(tank, floats, e.fishId, t('놓쳤다…', 'Missed…')),
  // 쫓겼지만 도망침
  escaped: (tank, floats, e) => say(tank, floats, e.fishId, t('휴!', 'Phew!'), DANGER_COLOR),
  // 잡아먹힘: 잡아먹은 물고기 머리 위에
  eaten: (tank, floats, e) => {
    if (e.other) say(tank, floats, e.other.id, t('덥석!', 'Chomp!'), DANGER_COLOR);
  },
  // 근처에 포식자: 내 물고기 머리 위에 ❗
  dangerNear: (tank, floats, e) => say(tank, floats, e.fishId, '❗', DANGER_COLOR),
};

export function mountActionCues({ session, tank, floats }: ExtrasDeps): void {
  let lastTick = session.state.tick;
  const queue: LogEvent[] = [];
  let nextAt = 0;

  // 바다 시간이 조금씩(실시간으로 보는 중) 넘어갈 때 새로 생긴 사건 중 연출할 것을 줄 세운다
  session.onChange(() => {
    const world = session.state;
    if (world.tick === lastTick) return;
    if (world.tick - lastTick <= WATCH_TICKS) {
      const fresh: LogEvent[] = [];
      for (let i = world.events.length - 1; i >= 0 && world.events[i].tick > lastTick; i--) {
        if (CUES[world.events[i].type]) fresh.push(world.events[i]);
      }
      queue.push(...fresh.reverse());
    }
    lastTick = world.tick;
  });

  // 줄 선 연출을 하나씩 보여 준다(현실 시계로 간격을 잼)
  tank.onFrame(() => {
    const now = performance.now();
    if (queue.length === 0 || now < nextAt) return;
    nextAt = now + CUE_GAP_MS;
    const e = queue.shift();
    if (e) CUES[e.type]?.(tank, floats, e);
  });
}
