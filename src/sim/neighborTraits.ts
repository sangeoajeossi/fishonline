// 다른 유저 물고기의 버릇·재주(기능 1): 바다에 들어올 때 주인이 키우며 생긴 버릇과 가르친 재주, 배우는 중인 과목을 붙여 둔다.
// 버릇은 내 물고기와 같은 표(TRAITS)라 사냥·숨기 확률에도 그대로 쓰인다.
import { isOn } from '../features';
import { availableLessons, careOf } from './lessons';
import { chance, pick, random } from './rng';
import { TRAITS } from './traits';
import type { Fish, World } from './types';

/** 버릇 하나하나가 붙을 확률 */
const TRAIT_CHANCE = 0.15;
/** 붙는 버릇 최대 수 */
const MAX_TRAITS = 2;
/** 이미 배운 재주가 하나 더 있을 확률(최대 2개까지 두 번 굴림) */
const TAUGHT_CHANCE = 0.35;
/** 주인이 지금 무언가 가르치는 중일 확률 */
const LEARNING_CHANCE = 0.5;

/** 막 바다에 들어온 다른 유저 물고기에게 버릇·배운 재주·배우는 중인 과목을 붙인다. 어릴수록 덜 배웠다 */
export function dressNeighbor(world: World, fish: Fish): void {
  if (!isOn('neighborTraits') || fish.owner !== 'other') return;
  const grownShare = fish.growth / 100;
  for (const trait of TRAITS) {
    if (fish.traits.length >= MAX_TRAITS) break;
    if (chance(world, TRAIT_CHANCE * grownShare)) fish.traits.push(trait.id);
  }
  if (!isOn('lessons')) return;
  const care = careOf(fish);
  for (let i = 0; i < 2; i++) {
    const lesson = chance(world, TAUGHT_CHANCE * (0.3 + grownShare)) ? pick(world, availableLessons(fish)) : undefined;
    if (!lesson) continue;
    care.taught.push(lesson.id);
    if (lesson.trait && !fish.traits.includes(lesson.trait)) fish.traits.push(lesson.trait);
  }
  const learning = chance(world, LEARNING_CHANCE) ? pick(world, availableLessons(fish)) : undefined;
  if (learning) {
    care.lesson = learning.id;
    care.progress[learning.id] = Math.floor(random(world) * 80);
  }
}
