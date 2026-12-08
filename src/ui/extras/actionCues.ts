// 행동 연출(기능 11): 보고 있는 동안 내 물고기에게 사냥·쫓김 같은 일이 생기면, 바다 소식 줄만이 아니라 어항에서도 몸으로 보여 준다.
// 사냥하면 사냥감 쪽으로 돌진, 쫓기면 공격한 물고기가 덤비고 내 물고기는 달아난다. 사건 종류별로 할 일은 표(CUES)로 둔다.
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
  // 내 물고기가 사냥에 성공: 사냥감 쪽으로 돌진(사냥감은 이미 사라졌으면 앞으로)
  hunted: (tank, floats, e) => {
    tank.dash(e.fishId, e.other?.id ?? null);
    say(tank, floats, e.fishId, '냠!');
  },
  // 쫓았지만 놓침: 돌진했다가 아쉬워한다
  chaseFailed: (tank, floats, e) => {
    tank.dash(e.fishId, e.other?.id ?? null);
    say(tank, floats, e.fishId, '놓쳤다…');
  },
  // 쫓겼지만 도망침: 공격한 물고기가 덤비고, 내 물고기는 반대쪽으로 달아난다
  escaped: (tank, floats, e) => {
    if (e.other) tank.dash(e.other.id, e.fishId);
    tank.dash(e.fishId, e.other?.id ?? null, true);
    say(tank, floats, e.fishId, '휴!', DANGER_COLOR);
  },
  // 잡아먹힘: 내 물고기는 이미 사라졌고, 잡아먹은 물고기가 덥석 덤비는 몸짓만
  eaten: (tank, floats, e) => {
    if (!e.other) return;
    tank.dash(e.other.id, null);
    say(tank, floats, e.other.id, '덥석!', DANGER_COLOR);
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
