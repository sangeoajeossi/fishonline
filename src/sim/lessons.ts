// 가르치기(기능 2): 물고기에게 과목을 골라 주면 깨어 있는 시간마다 진도가 쌓이고, 다 배우면 버릇이나 재주가 생긴다.
// 과목마다 다른 건 이름·붙는 버릇·재주·배울 수 있는 종뿐이라 표로 둔다. 다른 유저 물고기도 주인이 가르치는 중일 수 있다.
import { isOn } from '../features';
import { t } from '../i18n';
import { isEgg, refOf } from './body';
import { isAwake, logEvent, type TickContext } from './context';
import { noteNeighbor } from './neighbors';
import { getSpecies } from './species';
import type { Fish, FishCare, SpeciesDef, World } from './types';

/** 재주: 시뮬레이션엔 영향이 없고 어항에서 몸짓으로만 보인다 */
export type TrickId = 'hop' | 'spin' | 'bubble';

export interface LessonDef {
  id: string;
  name: string;
  /** 다 배우면 붙는 버릇 id(`sim/traits.ts`의 TRAITS) */
  trait?: string;
  /** 다 배우면 어항에서 하는 몸짓 */
  trick?: TrickId;
  desc: string;
  /** 이 종이 배울 수 있는지 */
  fits(sp: SpeciesDef): boolean;
}

const all = () => true;

export const LESSONS: readonly LessonDef[] = [
  { id: 'hide', name: t('숨바꼭질', 'Hide-and-seek'), trait: 'alert', desc: t('다 배우면 「눈치 빠름」', 'Learn it all to become "Sharp-eyed"'), fits: all },
  { id: 'forage', name: t('먹이 찾기', 'Foraging'), trait: 'hearty', desc: t('다 배우면 「먹성 좋음」', 'Learn it all to become a "Big eater"'), fits: all },
  { id: 'explore', name: t('탐험', 'Exploring'), trait: 'bold', desc: t('다 배우면 「모험가」', 'Learn it all to become an "Adventurer"'), fits: all },
  { id: 'hunt', name: t('사냥 연습', 'Hunting practice'), trait: 'hunter', desc: t('다 배우면 「사냥꾼」', 'Learn it all to become a "Hunter"'), fits: (sp) => sp.diet !== 'plankton' },
  { id: 'together', name: t('어울리기', 'Getting along'), trait: 'schooler', desc: t('다 배우면 「무리 체질」', 'Learn it all to become a "School lover"'), fits: (sp) => sp.schooling },
  { id: 'greet', name: t('인사하기', 'Saying hi'), trick: 'hop', desc: t('누르면 콩콩 뛰며 인사해요', 'Hops to say hi when tapped'), fits: all },
  { id: 'spin', name: t('빙글 돌기', 'Spinning'), trick: 'spin', desc: t('가끔 제자리에서 빙글 돌아요', 'Sometimes spins in place'), fits: all },
  { id: 'blow', name: t('거품 불기', 'Blowing bubbles'), trick: 'bubble', desc: t('가끔 거품을 뽀글 불어요', 'Sometimes blows little bubbles'), fits: all },
];

/** 다 배우는 데 필요한 진도 */
export const LESSON_GOAL = 100;
/** 깨어 있는 한 시간마다 저절로 쌓이는 진도(약 이틀이면 다 배움) */
const HOURLY_PROGRESS = 4;
/** 톡톡 한 번에 쌓이는 진도 */
const TAP_PROGRESS = 1;
/** 친밀도가 이만큼 이상이면 톡톡 진도가 두 배 */
const CLOSE_AFFECTION = 50;
/** 바다의 한 시간 동안 톡톡으로 쌓을 수 있는 진도 한도(누르기만으로 몇 분 만에 다 배우지 않게) */
const TAP_LIMIT_PER_HOUR = 12;

const byId = new Map(LESSONS.map((l) => [l.id, l]));

export function getLesson(id: string): LessonDef | undefined {
  return byId.get(id);
}

/** 이 물고기의 친밀도·가르치기 기록. 없으면 빈 기록을 만들어 붙인다(기능이 생기기 전 저장 대비) */
export function careOf(fish: Fish): FishCare {
  fish.care ??= { affection: 0, lesson: null, progress: {}, taught: [], tapTick: -1, tapGain: 0 };
  return fish.care;
}

/** 이 물고기가 지금 고를 수 있는 과목(배울 수 있는 종이고 아직 안 배운 것) */
export function availableLessons(fish: Fish): LessonDef[] {
  const sp = getSpecies(fish.speciesId);
  const taught = fish.care?.taught ?? [];
  return LESSONS.filter((l) => l.fits(sp) && !taught.includes(l.id));
}

/** 이 물고기가 다 배운 재주들(어항 몸짓용) */
export function tricksOf(fish: Fish): TrickId[] {
  return (fish.care?.taught ?? []).flatMap((id) => byId.get(id)?.trick ?? []);
}

/** 과목을 고른다(null이면 쉬기). 이미 쌓은 진도는 과목별로 남는다 */
export function setLesson(fish: Fish, lessonId: string | null): boolean {
  if (lessonId !== null && !availableLessons(fish).some((l) => l.id === lessonId)) return false;
  careOf(fish).lesson = lessonId;
  return true;
}

/** 진도를 더하고, 다 채우면 배운 것으로 적는다. 다 배웠으면 그 과목 id */
function addProgress(fish: Fish, amount: number): string | null {
  const care = careOf(fish);
  if (!care.lesson) return null;
  const id = care.lesson;
  care.progress[id] = Math.min(LESSON_GOAL, (care.progress[id] ?? 0) + amount);
  if (care.progress[id] < LESSON_GOAL) return null;
  care.taught.push(id);
  care.lesson = null;
  delete care.progress[id];
  const trait = byId.get(id)?.trait;
  if (trait && !fish.traits.includes(trait)) fish.traits.push(trait);
  return id;
}

/** 다 배웠을 때 알린다: 내 물고기는 내 로그, 다른 유저 물고기는 이웃 소식 */
function announce(world: World, fish: Fish, lessonId: string): void {
  if (fish.owner === 'player') logEvent(world, fish, 'lesson', { outcome: lessonId });
  else noteNeighbor(world, 'lesson', refOf(fish), { lessonId });
}

/** 한 시간마다: 깨어 있으면 배우는 과목의 진도가 쌓인다(내 물고기·다른 유저 물고기 모두) */
export function updateLesson(ctx: TickContext, fish: Fish): void {
  if (!isOn('lessons') || !fish.care?.lesson || isEgg(fish) || !isAwake(ctx, fish)) return;
  const done = addProgress(fish, HOURLY_PROGRESS);
  if (done) announce(ctx.world, fish, done);
}

/** 톡톡(쓰다듬기)으로 진도를 조금 더한다. 바다의 한 시간마다 한도가 있다. 다 배웠으면 그 과목 id */
export function tapLesson(world: World, fish: Fish): string | null {
  if (!isOn('lessons') || !fish.care?.lesson || isEgg(fish)) return null;
  const care = careOf(fish);
  if (care.tapTick !== world.tick) {
    care.tapTick = world.tick;
    care.tapGain = 0;
  }
  const gain = Math.min(TAP_LIMIT_PER_HOUR - care.tapGain, TAP_PROGRESS * (care.affection >= CLOSE_AFFECTION ? 2 : 1));
  if (gain <= 0) return null;
  care.tapGain += gain;
  const done = addProgress(fish, gain);
  if (done) announce(world, fish, done);
  return done;
}

/** 이번 시간에 톡톡으로 더 쌓을 수 있는지(화면에 「오늘은 충분히 배웠어요」를 띄울지) */
export function canTapLearn(world: World, fish: Fish): boolean {
  const care = fish.care;
  return !!care?.lesson && (care.tapTick !== world.tick || care.tapGain < TAP_LIMIT_PER_HOUR);
}
