// 가르치기(기능 2) 화면: 내 물고기 카드에 배우는 과목·진도·배운 것을 보여 주고 과목을 고르게 한다.
// 어항에선 재주를 배운 물고기(내 것·다른 유저 것)가 가끔 콩콩 뛰거나 빙글 돌거나 거품을 분다.
import { Graphics } from 'pixi.js';
import { availableLessons, getLesson, LESSON_GOAL, tricksOf, type TrickId } from '../../sim/lessons';
import { t } from '../../i18n';
import { el } from '../overlay';
import type { ExtrasDeps } from './deps';
import type { TankView } from '../tankView';
import type { FloatTexts } from './floatText';

/** 재주 몸짓 사이 간격(초): 최소 + 0~범위 */
const TRICK_GAP_MIN = 5;
const TRICK_GAP_RANGE = 6;
/** 재주를 할 때 머리 위에 잠깐 뜨는 말(무슨 몸짓인지 알아보게: 없으면 콩콩은 「꼬리에 비빔」, 빙글은 「좌우로 떨림」처럼 보임) */
const TRICK_WORDS: Record<TrickId, string> = { hop: t('콩콩♪', 'Hop♪'), spin: t('빙글~', 'Spin~'), bubble: t('뽀글', 'Blub') };

export function mountLessons(deps: ExtrasDeps): void {
  const { session, panel } = deps;
  panel.addSection((fish) => {
    const box = el('div', 'lesson-box');
    const care = fish.care;
    const current = care?.lesson ? getLesson(care.lesson) : undefined;
    if (current) {
      const value = Math.round(care?.progress[current.id] ?? 0);
      const head = el('div', '', t(`배우는 중: ${current.name} (${current.desc})`, `Learning: ${current.name} (${current.desc})`));
      const stop = el('button', 'chip', t('쉬기', 'Rest'));
      stop.addEventListener('click', () => session.setLesson(fish.id, null));
      head.append(' ', stop);
      const track = el('div', 'bar lesson');
      const fill = el('div', 'fill');
      fill.style.width = `${Math.round((value / LESSON_GOAL) * 100)}%`;
      track.append(fill);
      box.append(head, track, el('div', 'muted small', t(
        `${value}/${LESSON_GOAL}. 깨어 있으면 저절로 늘고, 바다 화면에서 톡톡 쓰다듬으면 더 빨리 늘어요`,
        `${value}/${LESSON_GOAL}. Grows on its own while awake, faster if you pet it in the sea view`,
      )));
    } else {
      const options = availableLessons(fish);
      if (options.length > 0) {
        const row = el('div', 'lesson-row');
        row.append(el('span', 'muted small', t('가르치기', 'Teach')));
        for (const lesson of options) {
          const b = el('button', 'chip', lesson.name);
          b.title = lesson.desc;
          b.addEventListener('click', () => session.setLesson(fish.id, lesson.id));
          row.append(b);
        }
        box.append(row);
      }
    }
    const taught = (care?.taught ?? []).map((id) => getLesson(id)?.name).filter(Boolean);
    if (taught.length > 0) box.append(el('div', 'taught-line', t(`배운 것: ${taught.join(', ')}`, `Learned: ${taught.join(', ')}`)));
    return box.childElementCount > 0 ? box : null;
  });
  new TrickShow(deps.tank, deps.floats);
}

/** 재주를 배운 물고기가 어항에서 가끔 몸짓을 한다. 거품 불기는 입 앞에서 작은 거품이 올라간다 */
class TrickShow {
  private readonly tank: TankView;
  private readonly floats: FloatTexts;
  private readonly bubbles: { x: number; y: number; age: number }[] = [];
  private readonly g = new Graphics();
  /** 다음 몸짓 시각(현실 시계 ms) */
  private nextAt = performance.now() + TRICK_GAP_MIN * 1000;
  /** 재주별로 어항에서 하는 일 */
  private readonly actions: Record<TrickId, (fishId: number) => void> = {
    hop: (id) => this.tank.emote(id, 'hop'),
    spin: (id) => this.tank.emote(id, 'spin'),
    bubble: (id) => this.blow(id),
  };

  constructor(tank: TankView, floats: FloatTexts) {
    this.tank = tank;
    this.floats = floats;
    tank.pixelLayer.addChild(this.g);
    tank.onFrame((dt) => this.update(dt));
  }

  private update(dt: number): void {
    const now = performance.now();
    if (now >= this.nextAt) {
      this.nextAt = now + (TRICK_GAP_MIN + Math.random() * TRICK_GAP_RANGE) * 1000;
      this.performOne();
    }
    this.drawBubbles(dt);
  }

  /** 재주를 아는 물고기 하나를 골라 그 재주 하나를 한다 */
  private performOne(): void {
    const world = this.tank.world;
    if (!world) return;
    const ids = new Set(this.tank.visibleFishIds());
    const performers = world.fish.filter((f) => ids.has(f.id) && tricksOf(f).length > 0);
    const fish = performers[Math.floor(Math.random() * performers.length)];
    if (!fish) return;
    const tricks = tricksOf(fish);
    const trick = tricks[Math.floor(Math.random() * tricks.length)];
    this.actions[trick](fish.id);
    const head = this.tank.fishHeadOnScreen(fish.id);
    if (head) this.floats.show(head[0], head[1] - 4, TRICK_WORDS[trick], 0xbfe9ff);
  }

  private blow(fishId: number): void {
    const c = this.tank.fishCenter(fishId);
    if (!c) return;
    for (let i = 0; i < 4; i++) this.bubbles.push({ x: c[0] + 4 + (i % 2), y: c[1] - 2, age: -i * 0.25 });
  }

  private drawBubbles(dt: number): void {
    this.g.clear();
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      if (b.age > 2) { this.bubbles.splice(i, 1); continue; }
      if (b.age < 0) continue;
      const y = Math.round(b.y - b.age * 10);
      const x = Math.round(b.x + Math.sin(b.age * 6) * 1);
      this.g.rect(x, y, 1, 1).fill({ color: 0xe8fbff, alpha: 0.95 - b.age * 0.4 });
      if (b.age > 0.6) this.g.rect(x + 1, y, 1, 1).fill({ color: 0xe8fbff, alpha: 0.5 });
    }
  }
}
