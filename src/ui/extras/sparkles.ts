// 반짝이 줍기(기능 4): 화면을 켜 둔 동안 가끔 반짝이가 물속을 천천히 가라앉아 모래 위에 머문다. 누르면 포인트와(보물 서랍이 켜져 있으면) 그 구역 보물 하나.
// 안 눌러도 잠시 뒤 사라질 뿐 손해는 없다. 내 물고기·다른 유저 물고기에 영향이 없는 클릭.
import { Container, Graphics, Rectangle } from 'pixi.js';
import { isOn } from '../../features';
import { rollTreasure } from '../../sim/treasures';
import { FLOOR_Y, TANK_W } from '../pixel/tankArt';
import type { ExtrasDeps } from './deps';

/** 반짝이가 새로 떨어지는 간격(초): 최소 + 0~범위 */
const GAP_MIN = 25;
const GAP_RANGE = 30;
/** 한 번에 떠 있을 수 있는 반짝이 수 */
const MAX_SPARKLES = 2;
/** 바닥에 내려앉은 뒤 머무는 시간(초) */
const STAY_SEC = 30;
/** 하나 주울 때 받는 포인트 */
const SPARKLE_POINTS = 3;
/** 가라앉는 속도(점/초) */
const SINK_SPEED = 6;

interface Sparkle {
  view: Container;
  g: Graphics;
  x: number;
  y: number;
  restY: number;
  age: number;
  /** 바닥에 내려앉은 뒤 지난 시간 */
  stayed: number;
}

export function mountSparkles({ session, tank, floats }: ExtrasDeps): void {
  const sparkles: Sparkle[] = [];
  // 다음 반짝이 시각은 현실 시계로 잰다(화면이 느리게 그려져도 간격이 늘어지지 않게). 처음 하나는 조금 일찍
  let nextAt = performance.now() + 8000;

  const remove = (s: Sparkle) => {
    sparkles.splice(sparkles.indexOf(s), 1);
    s.view.destroy({ children: true });
  };

  const collect = (s: Sparkle) => {
    const world = tank.world;
    const treasure = isOn('treasures') && world ? rollTreasure(world.zoneId, Math.random) : null;
    session.collectSparkle(treasure?.id ?? null, SPARKLE_POINTS);
    const [sx, sy] = tank.pointOnScreen(s.x, s.y);
    floats.show(sx, sy - 6, treasure ? `+${SPARKLE_POINTS}P ${treasure.icon} ${treasure.name}` : `+${SPARKLE_POINTS}P`, 0xfff1a8);
    remove(s);
  };

  const spawn = () => {
    const view = new Container();
    const g = new Graphics();
    view.addChild(g);
    view.eventMode = 'static';
    view.cursor = 'pointer';
    view.hitArea = new Rectangle(-8, -8, 16, 16); // 작은 반짝이도 누르기 쉽게
    const s: Sparkle = { view, g, x: 24 + Math.random() * (TANK_W - 48), y: 8, restY: FLOOR_Y - 2 - Math.random() * 6, age: 0, stayed: 0 };
    view.on('pointertap', () => collect(s));
    tank.pixelLayer.addChild(view);
    sparkles.push(s);
  };

  tank.onFrame((dt) => {
    const now = performance.now();
    if (document.visibilityState !== 'visible') nextAt = Math.max(nextAt, now + 2000); // 탭이 숨어 있는 동안엔 쌓아 두지 않는다
    if (now >= nextAt) {
      nextAt = now + (GAP_MIN + Math.random() * GAP_RANGE) * 1000;
      if (sparkles.length < MAX_SPARKLES) spawn();
    }
    for (const s of [...sparkles]) {
      s.age += dt;
      if (s.y < s.restY) s.y = Math.min(s.restY, s.y + SINK_SPEED * dt);
      else s.stayed += dt;
      if (s.stayed > STAY_SEC) { remove(s); continue; }
      draw(s);
    }
  });
}

/** 십자 모양으로 반짝이며 살짝 흔들린다. 사라지기 직전엔 흐려진다 */
function draw(s: Sparkle): void {
  const x = Math.round(s.x + Math.sin(s.age * 2) * (s.stayed > 0 ? 0 : 2));
  const y = Math.round(s.y);
  s.view.position.set(x, y);
  const twinkle = 0.55 + 0.45 * Math.abs(Math.sin(s.age * 3));
  const fade = s.stayed > STAY_SEC - 5 ? (STAY_SEC - s.stayed) / 5 : 1;
  const long = Math.sin(s.age * 3) > 0.3;
  const gold = 0xfff1a8;
  s.g.clear();
  // 은은한 빛 무리 → 5칸 십자 → 하얀 가운데. 반짝일 때마다 팔이 한 칸씩 더 길어진다
  s.g.rect(-2, -2, 5, 5).fill({ color: gold, alpha: 0.22 * fade });
  s.g.rect(-2, 0, 5, 1).fill({ color: gold, alpha: twinkle * fade });
  s.g.rect(0, -2, 1, 5).fill({ color: gold, alpha: twinkle * fade });
  s.g.rect(-1, -1, 3, 3).fill({ color: gold, alpha: 0.7 * fade });
  s.g.rect(0, 0, 1, 1).fill({ color: 0xffffff, alpha: fade });
  if (long) {
    s.g.rect(-4, 0, 1, 1).fill({ color: gold, alpha: 0.6 * fade });
    s.g.rect(4, 0, 1, 1).fill({ color: gold, alpha: 0.6 * fade });
    s.g.rect(0, -4, 1, 1).fill({ color: gold, alpha: 0.6 * fade });
    s.g.rect(0, 4, 1, 1).fill({ color: gold, alpha: 0.6 * fade });
  }
}
