// 색 변이: 알에서 드물게 색이 다른 개체가 태어난다. 변이마다 다른 건 이름뿐이라 표로 둔다(그림 색 바꾸기는 ui/pixel/fishArt.ts).
import { t } from '../i18n';
import { chance, pick } from './rng';
import type { VariantId, World } from './types';

export const VARIANT_NAME: Record<VariantId, string> = { '': '', gold: t('금빛', 'Golden'), white: t('흰', 'White'), night: t('먹빛', 'Ink-black') };
export const VARIANT_IDS: readonly VariantId[] = ['gold', 'white', 'night'];

/** 내 알(산 알·낳은 알)이 변이일 확률 */
const PLAYER_VARIANT_CHANCE = 0.04;
/** 다른 유저 물고기가 변이일 확률 */
const OTHER_VARIANT_CHANCE = 0.02;
/** 엄마가 변이일 때 같은 변이를 물려받을 확률 */
const INHERIT_VARIANT_CHANCE = 0.35;

function roll(world: World, p: number): VariantId {
  return chance(world, p) ? pick(world, VARIANT_IDS) ?? '' : '';
}

/** 내 알의 색 변이를 뽑는다 */
export function rollPlayerVariant(world: World): VariantId {
  return roll(world, PLAYER_VARIANT_CHANCE);
}

/** 다른 유저 물고기의 색 변이를 뽑는다 */
export function rollOtherVariant(world: World): VariantId {
  return roll(world, OTHER_VARIANT_CHANCE);
}

/** 낳은 알의 색 변이: 엄마가 변이면 높은 확률로 같은 변이, 아니면 보통 알처럼 뽑는다 */
export function inheritVariant(world: World, parentVariant: VariantId): VariantId {
  if (parentVariant !== '' && chance(world, INHERIT_VARIANT_CHANCE)) return parentVariant;
  return rollPlayerVariant(world);
}
