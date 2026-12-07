// 종 데이터 표. 종마다 다른 건 수치뿐이라 행동 코드는 공유하고 여기 값만 늘린다.
import type { Rarity, SpeciesDef } from './types';

export const SPECIES: readonly SpeciesDef[] = [
  { id: 'sardine', name: '정어리', depth: 'shallow', range: 'roamer', schooling: true, diet: 'plankton', active: 'day', adultSize: 20, growthRate: 2.2, hideSkill: 0.2, speed: 0.6, rarity: 'common', color: 0x9fb8c8, npcCount: 10 },
  { id: 'lanternfish', name: '샛비늘치', depth: 'diel', range: 'roamer', schooling: true, diet: 'plankton', active: 'night', adultSize: 8, growthRate: 2.4, hideSkill: 0.3, speed: 0.5, rarity: 'common', color: 0x6fd3ff, npcCount: 10 },
  { id: 'clownfish', name: '흰동가리', depth: 'shallow', range: 'resident', schooling: false, diet: 'omnivore', active: 'day', adultSize: 10, growthRate: 2.0, hideSkill: 0.9, speed: 0.3, rarity: 'common', color: 0xff8a3d, npcCount: 3 },
  { id: 'seahorse', name: '해마', depth: 'shallow', range: 'resident', schooling: false, diet: 'plankton', active: 'day', adultSize: 15, growthRate: 1.6, hideSkill: 0.85, speed: 0.1, rarity: 'uncommon', color: 0xf2d04b, npcCount: 2 },
  { id: 'mackerel', name: '고등어', depth: 'shallow', range: 'roamer', schooling: true, diet: 'predator', active: 'day', adultSize: 40, growthRate: 1.8, hideSkill: 0.1, speed: 0.8, rarity: 'common', color: 0x4f7fa8, npcCount: 4 },
  { id: 'lionfish', name: '쏠배감펭', depth: 'shallow', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 35, growthRate: 1.5, hideSkill: 0.5, speed: 0.3, rarity: 'uncommon', color: 0xc8463c, npcCount: 2 },
  { id: 'octopus', name: '문어', depth: 'both', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 60, growthRate: 1.6, hideSkill: 0.95, speed: 0.5, rarity: 'uncommon', color: 0xb5577e, npcCount: 1 },
  { id: 'moray', name: '곰치', depth: 'deep', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 120, growthRate: 1.1, hideSkill: 0.9, speed: 0.4, rarity: 'uncommon', color: 0x7b8a3a, npcCount: 1 },
  { id: 'anglerfish', name: '아귀', depth: 'deep', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 80, growthRate: 1.2, hideSkill: 0.8, speed: 0.2, rarity: 'rare', color: 0x5a4636, npcCount: 1 },
  { id: 'sunfish', name: '개복치', depth: 'both', range: 'roamer', schooling: false, diet: 'plankton', active: 'day', adultSize: 250, growthRate: 1.0, hideSkill: 0.0, speed: 0.1, rarity: 'rare', color: 0xc9c9d6, npcCount: 1 },
  { id: 'tuna', name: '참다랑어', depth: 'both', range: 'roamer', schooling: true, diet: 'predator', active: 'day', adultSize: 200, growthRate: 0.9, hideSkill: 0.0, speed: 1.0, rarity: 'rare', color: 0x2d4f8a, npcCount: 2 },
  { id: 'shark', name: '청상아리', depth: 'both', range: 'roamer', schooling: false, diet: 'predator', active: 'night', adultSize: 300, growthRate: 0.8, hideSkill: 0.0, speed: 0.9, rarity: 'rare', color: 0x5e6f7d, npcCount: 1 },
];

/** 알 뽑기 가중치: 흔한 종이 잘 나온다 */
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 6, uncommon: 3, rare: 1 };

const byId = new Map(SPECIES.map((s) => [s.id, s]));

/** id로 종 데이터를 찾는다. 없는 id면 예외 */
export function getSpecies(id: string): SpeciesDef {
  const def = byId.get(id);
  if (!def) throw new Error(`알 수 없는 종: ${id}`);
  return def;
}
