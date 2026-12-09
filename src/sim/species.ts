// 종 데이터 표. 종마다 다른 건 수치뿐이라 행동 코드는 공유하고 여기 값만 늘린다.
import { tx } from '../i18n';
import type { Rarity, SpeciesDef } from './types';

export const SPECIES: readonly SpeciesDef[] = [
  { id: 'sardine', name: { ko: '정어리', en: 'Sardine' }, depth: 'shallow', range: 'roamer', schooling: true, diet: 'plankton', active: 'day', adultSize: 20, growthRate: 2.2, hideSkill: 0.2, speed: 0.6, rarity: 'common', color: 0x9fb8c8, npcCount: 10 },
  { id: 'lanternfish', name: { ko: '샛비늘치', en: 'Lanternfish' }, depth: 'diel', range: 'roamer', schooling: true, diet: 'plankton', active: 'night', adultSize: 8, growthRate: 2.4, hideSkill: 0.3, speed: 0.5, rarity: 'common', color: 0x6fd3ff, npcCount: 10 },
  { id: 'clownfish', name: { ko: '흰동가리', en: 'Clownfish' }, depth: 'shallow', range: 'resident', schooling: false, diet: 'omnivore', active: 'day', adultSize: 10, growthRate: 2.0, hideSkill: 0.9, speed: 0.3, rarity: 'common', color: 0xff8a3d, npcCount: 3 },
  { id: 'seahorse', name: { ko: '해마', en: 'Seahorse' }, depth: 'shallow', range: 'resident', schooling: false, diet: 'plankton', active: 'day', adultSize: 15, growthRate: 1.6, hideSkill: 0.85, speed: 0.1, rarity: 'uncommon', color: 0xf2d04b, npcCount: 2 },
  { id: 'mackerel', name: { ko: '고등어', en: 'Mackerel' }, depth: 'shallow', range: 'roamer', schooling: true, diet: 'predator', active: 'day', adultSize: 40, growthRate: 1.8, hideSkill: 0.1, speed: 0.8, rarity: 'common', color: 0x4f7fa8, npcCount: 4 },
  { id: 'lionfish', name: { ko: '쏠배감펭', en: 'Lionfish' }, depth: 'shallow', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 35, growthRate: 1.5, hideSkill: 0.5, speed: 0.3, rarity: 'uncommon', color: 0xc8463c, npcCount: 2 },
  { id: 'octopus', name: { ko: '문어', en: 'Octopus' }, depth: 'both', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 60, growthRate: 1.6, hideSkill: 0.95, speed: 0.5, rarity: 'uncommon', color: 0xb5577e, npcCount: 1 },
  { id: 'moray', name: { ko: '곰치', en: 'Moray Eel' }, depth: 'deep', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 120, growthRate: 1.1, hideSkill: 0.9, speed: 0.4, rarity: 'uncommon', color: 0x7b8a3a, npcCount: 1 },
  { id: 'anglerfish', name: { ko: '아귀', en: 'Anglerfish' }, depth: 'deep', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 80, growthRate: 1.2, hideSkill: 0.8, speed: 0.2, rarity: 'rare', color: 0x5a4636, npcCount: 1 },
  { id: 'sunfish', name: { ko: '개복치', en: 'Ocean Sunfish' }, depth: 'both', range: 'roamer', schooling: false, diet: 'plankton', active: 'day', adultSize: 250, growthRate: 1.0, hideSkill: 0.0, speed: 0.1, rarity: 'rare', color: 0xc9c9d6, npcCount: 1 },
  { id: 'tuna', name: { ko: '참다랑어', en: 'Bluefin Tuna' }, depth: 'both', range: 'roamer', schooling: true, diet: 'predator', active: 'day', adultSize: 200, growthRate: 0.9, hideSkill: 0.0, speed: 1.0, rarity: 'rare', color: 0x2d4f8a, npcCount: 2 },
  // 아래 5종 추가(2026-12): 대왕쥐가오리는 먼바다를 떠도는 플랑크톤 먹는 큰 종(다 크면 폭 7m), 넙치·붕장어·조피볼락은 바닥, 살오징어는 밤에 떠오르는 무리
  { id: 'manta', name: { ko: '대왕쥐가오리', en: 'Giant Manta Ray' }, depth: 'both', range: 'roamer', schooling: false, diet: 'plankton', active: 'day', adultSize: 450, growthRate: 0.8, hideSkill: 0.0, speed: 0.6, rarity: 'rare', color: 0x285fb4, npcCount: 1 },
  { id: 'flounder', name: { ko: '넙치', en: 'Olive Flounder' }, depth: 'both', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 80, growthRate: 1.3, hideSkill: 0.95, speed: 0.4, rarity: 'uncommon', color: 0x7a5e40, npcCount: 1 },
  { id: 'conger', name: { ko: '붕장어', en: 'Conger Eel' }, depth: 'both', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 90, growthRate: 1.2, hideSkill: 0.85, speed: 0.4, rarity: 'uncommon', color: 0x8a7e66, npcCount: 1 },
  { id: 'rockfish', name: { ko: '조피볼락', en: 'Korean Rockfish' }, depth: 'both', range: 'resident', schooling: false, diet: 'predator', active: 'night', adultSize: 50, growthRate: 1.4, hideSkill: 0.7, speed: 0.35, rarity: 'common', color: 0x4a4844, npcCount: 2 },
  { id: 'squid', name: { ko: '살오징어', en: 'Flying Squid' }, depth: 'diel', range: 'roamer', schooling: true, diet: 'predator', active: 'night', adultSize: 30, growthRate: 2.0, hideSkill: 0.4, speed: 0.8, rarity: 'common', color: 0xd8906c, npcCount: 4 },
  // 돌돔: 얕은 바다 바위 둘레에 살며 조개·성게를 깨 먹는다(잡식). 보름달물해파리: 떼 지어 떠다니며 플랑크톤을 먹는다
  { id: 'knifejaw', name: { ko: '돌돔', en: 'Barred Knifejaw' }, depth: 'shallow', range: 'resident', schooling: false, diet: 'omnivore', active: 'day', adultSize: 60, growthRate: 1.3, hideSkill: 0.6, speed: 0.5, rarity: 'uncommon', color: 0x5c646c, npcCount: 2 },
  { id: 'moonjelly', name: { ko: '보름달물해파리', en: 'Moon Jellyfish' }, depth: 'both', range: 'roamer', schooling: true, diet: 'plankton', active: 'day', adultSize: 30, growthRate: 1.8, hideSkill: 0.3, speed: 0.1, rarity: 'common', color: 0xa8c4e4, npcCount: 3 },
  // 과자물고기: 상상 속 희귀종. 얕은 바다에서 낮에 플랑크톤(과자 부스러기 같은)을 먹고 사냥은 안 한다. 자랄수록 쿠키가 구워지고 다 크면 초코 꼬리(그림: 시안/성장단계/draw.cjs)
  { id: 'cookiefish', name: { ko: '과자물고기', en: 'Cookie Fish' }, depth: 'shallow', range: 'resident', schooling: false, diet: 'plankton', active: 'day', adultSize: 25, growthRate: 1.5, hideSkill: 0.5, speed: 0.45, rarity: 'rare', color: 0xe4a656, npcCount: 1 },
  { id: 'shark', name: { ko: '청상아리', en: 'Shortfin Mako' }, depth: 'both', range: 'roamer', schooling: false, diet: 'predator', active: 'night', adultSize: 300, growthRate: 0.8, hideSkill: 0.0, speed: 0.9, rarity: 'rare', color: 0x5e6f7d, npcCount: 1 },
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

/** 지금 언어의 종 이름 */
export function speciesName(id: string): string {
  return tx(getSpecies(id).name);
}
