// 어항 혼잣말(기능 6): 켜 둔 동안 몇 초마다 물고기 하나의 머리 위에 짧은 혼잣말이 떴다 사라진다. 화면 장식일 뿐 바다 계산엔 영향이 없다.
// 어떤 말을 할지는 그 물고기의 상태(포만감·밤낮·친밀도·배우는 중·단짝·버릇·예보)로 고른다. 말 후보는 표로 둔다.
import { Container, Graphics, Text } from 'pixi.js';
import { affectionOf } from '../../game/care';
import { isFollowed } from '../../game/follow';
import { t } from '../../i18n';
import { HUNGRY_FULLNESS } from '../../sim/body';
import { isThreat, noticedForecasts } from '../../sim/forecasts';
import { getLesson } from '../../sim/lessons';
import { getSpecies } from '../../sim/species';
import type { Fish, World } from '../../sim/types';
import { isNightAt } from '../../sim/zones';
import type { TankView } from '../tankView';
import type { ExtrasDeps } from './deps';

/** 혼잣말 사이 간격(초): 최소 + 0~범위 */
const GAP_MIN = 8;
const GAP_RANGE = 8;
/** 말풍선이 떠 있는 시간(초) */
const SHOW_SEC = 4.5;
/** 내 물고기가 말할 차례일 확률(나머지는 다른 유저 물고기) */
const MINE_SHARE = 0.6;

interface ChatRule {
  /** 이 물고기가 이 말을 할 상황인지 */
  when(fish: Fish, world: Readonly<World>): boolean;
  lines(fish: Fish): string[];
}

const awakeNow = (fish: Fish, world: Readonly<World>) => (getSpecies(fish.speciesId).active === 'night') === isNightAt(world.tick);

/** 버릇별 혼잣말 */
const TRAIT_LINES: Record<string, string> = {
  alert: t('(두리번두리번)', '(looking around…)'),
  hunter: t('(사냥감 어디 없나…)', '(any prey nearby…?)'),
  bold: t('(저 너머엔 뭐가 있을까?)', "(what's out there?)"),
  schooler: t('(다 같이 가자!)', "(let's all go together!)"),
  hearty: t('(냠냠, 더 없나?)', '(nom nom, any more?)'),
};

const RULES: readonly ChatRule[] = [
  { when: (f) => f.fullness <= HUNGRY_FULLNESS, lines: () => [t('배고파…', 'So hungry…'), t('(밥 생각뿐이야)', '(thinking only of food)')] },
  { when: (f, w) => !awakeNow(f, w), lines: () => [t('졸려… zZ', 'Sleepy… zZ'), t('(꾸벅꾸벅)', '(nod… nod…)'), t('(지금은 쉬는 시간)', "(it's rest time now)")] },
  { when: (f) => f.owner === 'player' && affectionOf(f) >= 50, lines: () => [t('(주인이다!)', "(it's my human!)"), t('오늘도 와 줬네', 'You came again today'), t('(꼬리 살랑살랑)', '(swish swish)')] },
  { when: (f) => f.owner === 'player' && affectionOf(f) < 20, lines: () => [t('(누구지…?)', "(who's that…?)"), t('(살짝 경계 중)', '(a little wary)')] },
  {
    when: (f) => !!f.care?.lesson,
    lines: (f) => {
      const name = getLesson(f.care?.lesson ?? '')?.name ?? '';
      return [t(`(${name} 연습 중…)`, `(practicing ${name}…)`), t('(오늘도 열심히!)', '(doing my best today!)')];
    },
  },
  {
    when: (f) => (f.care?.taught.length ?? 0) > 0 && f.owner === 'other',
    lines: (f) => {
      const name = getLesson(f.care?.taught[0] ?? '')?.name ?? '';
      return [t(`(주인한테 「${name}」 배웠지롱)`, `(my human taught me "${name}", hehe)`)];
    },
  },
  { when: (f) => !!f.buddy, lines: (f) => [t(`(${f.buddy?.ref.name ?? ''} 옆이 좋아)`, `(I like being next to ${f.buddy?.ref.name ?? ''})`), t('(같이 있으니 든든해)', '(feels safe together)')] },
  { when: (f) => f.traits.some((id) => TRAIT_LINES[id]), lines: (f) => f.traits.flatMap((id) => TRAIT_LINES[id] ?? []) },
  { when: (_f, w) => noticedForecasts(w).some(isThreat), lines: () => [t('(왠지 불안해…)', '(feeling uneasy…)'), t('(물살이 이상해)', '(the current feels odd)')] },
  { when: (f) => f.owner === 'other', lines: () => [t('(여기 물 좋다~)', '(nice water here~)'), t('(오늘은 어디 가 볼까)', '(where to today?)'), t('(처음 보는 애가 있네?)', "(who's the new kid?)")] },
  { when: () => true, lines: () => [t('(뽀글뽀글)', '(blub blub)'), t('(물살이 기분 좋아)', '(the current feels nice)'), t('(모래가 반짝였어)', '(the sand sparkled)'), t('(휴~)', '(phew~)')] },
];

export function mountChatter({ tank }: ExtrasDeps): void {
  new Chatter(tank);
}

class Chatter {
  private readonly tank: TankView;
  private readonly bubble = new Container();
  private readonly bg = new Graphics();
  private readonly text = new Text({ text: '', style: { fontSize: 12, fill: 0x08213a, fontWeight: 'bold' } });
  /** 다음 혼잣말 시각(현실 시계 ms). 화면이 느리게 그려져도 간격이 늘어지지 않게 */
  private nextAt = performance.now() + 4000;
  private shownFor = 0;
  private speaker = -1;

  constructor(tank: TankView) {
    this.tank = tank;
    this.bubble.addChild(this.bg, this.text);
    this.bubble.visible = false;
    tank.screenLayer.addChild(this.bubble);
    tank.onFrame((dt) => this.update(dt));
  }

  private update(dt: number): void {
    if (this.bubble.visible) {
      this.shownFor += dt;
      const head = this.tank.fishHeadOnScreen(this.speaker);
      if (!head || this.shownFor > SHOW_SEC) this.bubble.visible = false;
      else this.place(head);
      return;
    }
    const now = performance.now();
    if (now < this.nextAt || document.visibilityState !== 'visible') return;
    this.nextAt = now + (GAP_MIN + Math.random() * GAP_RANGE) * 1000;
    this.speakOnce();
  }

  /** 말할 물고기 하나와 그 물고기에게 맞는 말 하나를 골라 말풍선을 띄운다 */
  private speakOnce(): void {
    const world = this.tank.world;
    if (!world) return;
    const ids = new Set(this.tank.visibleFishIds());
    const here = world.fish.filter((f) => ids.has(f.id) && f.alive);
    const mine = here.filter((f) => f.owner === 'player');
    // 지켜보는 물고기는 다른 유저 물고기 중에서 더 자주 말한다
    const others = here.filter((f) => f.owner === 'other').flatMap((f) => (isFollowed(world, f.id) ? [f, f, f] : [f]));
    const pool = mine.length > 0 && (Math.random() < MINE_SHARE || others.length === 0) ? mine : others;
    const fish = pool[Math.floor(Math.random() * pool.length)];
    if (!fish) return;
    const lines = RULES.filter((r) => r.when(fish, world)).flatMap((r) => r.lines(fish));
    this.say(fish.id, lines[Math.floor(Math.random() * lines.length)] ?? t('(뽀글)', '(blub)'));
  }

  private say(fishId: number, line: string): void {
    this.text.text = line;
    const w = this.text.width + 12;
    const h = this.text.height + 6;
    this.bg.clear().roundRect(0, 0, w, h, 7).fill({ color: 0xf4fbff, alpha: 0.95 });
    this.bg.poly([w / 2 - 4, h, w / 2 + 4, h, w / 2, h + 5]).fill({ color: 0xf4fbff, alpha: 0.95 });
    this.text.position.set(6, 3);
    this.speaker = fishId;
    this.shownFor = 0;
    this.bubble.visible = true;
    const head = this.tank.fishHeadOnScreen(fishId);
    if (head) this.place(head);
  }

  /** 머리 위(이름표보다 조금 더 위)에 놓되 화면 밖으로 나가지 않게 */
  private place([x, y]: [number, number]): void {
    const w = this.bubble.width;
    this.bubble.position.set(Math.max(2, x - w / 2), Math.max(2, y - this.bubble.height - 18));
  }
}
