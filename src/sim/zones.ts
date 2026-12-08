// 바다 구역 표와, 깊이 습성에 따라 그 종이 살 수 있는 구역 계산.
import { tx } from '../i18n';
import type { Depth, DepthHabit, ZoneDef } from './types';

// 위쪽 줄 = 얕은 바다(0~2), 아래 줄 = 깊은 바다(3~5). 왼쪽부터 서·중앙·동.
export const ZONES: readonly ZoneDef[] = [
  { id: 0, name: { ko: '산호초', en: 'Coral Reef' }, depth: 'shallow', cover: 0.9, plankton: 0.6, forage: 0.6, neighbors: [1, 3] },
  { id: 1, name: { ko: '열린 바다', en: 'Open Sea' }, depth: 'shallow', cover: 0.1, plankton: 0.85, forage: 0.7, neighbors: [0, 2, 4] },
  { id: 2, name: { ko: '해초숲', en: 'Kelp Forest' }, depth: 'shallow', cover: 0.7, plankton: 0.5, forage: 0.5, neighbors: [1, 5] },
  { id: 3, name: { ko: '암초 절벽', en: 'Reef Cliff' }, depth: 'deep', cover: 0.6, plankton: 0.3, forage: 0.55, neighbors: [0, 4] },
  { id: 4, name: { ko: '심해 평원', en: 'Abyssal Plain' }, depth: 'deep', cover: 0.1, plankton: 0.4, forage: 0.45, neighbors: [1, 3, 5] },
  { id: 5, name: { ko: '해저 협곡', en: 'Deep Canyon' }, depth: 'deep', cover: 0.5, plankton: 0.2, forage: 0.5, neighbors: [2, 4] },
];

export function getZone(id: number): ZoneDef {
  return ZONES[id];
}

/** 지금 언어의 구역 이름 */
export function zoneName(id: number): string {
  return tx(getZone(id).name);
}

// 깊이 습성별로 살 수 있는 깊이. 물고기는 구역 안에 머물므로, 밤낮으로 오르내리는 종(diel)은 양쪽 다 산다.
const ALLOWED_DEPTHS: Record<DepthHabit, readonly Depth[]> = {
  shallow: ['shallow'],
  deep: ['deep'],
  both: ['shallow', 'deep'],
  diel: ['shallow', 'deep'],
};

/** 이 습성의 물고기가 이 구역에 살 수 있는지 */
export function fitsZone(habit: DepthHabit, zone: ZoneDef): boolean {
  return ALLOWED_DEPTHS[habit].includes(zone.depth);
}

/** 이 습성의 물고기가 살 수 있는 구역 수 */
export function fittingZoneCount(habit: DepthHabit): number {
  return ZONES.filter((z) => fitsZone(habit, z)).length;
}

/** 한 시간은 tick 1. 18시~5시는 밤 */
export function hourOfDay(tick: number): number {
  return tick % 24;
}

export function isNightAt(tick: number): boolean {
  const h = hourOfDay(tick);
  return h >= 18 || h < 6;
}
