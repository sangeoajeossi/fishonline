// 명장면 도감: 종마다 채울 장면 칸을 정하고, 그 종으로 그 사건을 처음 겪으면 칸에 적어 둔다.
import { getSpecies } from './species';
import type { Fish, ForecastKindId, LogEvent, LogType, SpeciesDef, World } from './types';

export interface SceneSlot {
  id: string;
  label: string;
}

interface SlotDef extends SceneSlot {
  type: LogType;
  /** 구경거리 사건이면 그 종류 */
  kind?: ForecastKindId;
  /** 이 종에게 이 칸이 있는지(없는 습성의 장면은 칸을 안 만든다) */
  fits(sp: SpeciesDef): boolean;
}

const all = () => true;

const SLOTS: readonly SlotDef[] = [
  { id: 'hatch', label: '첫 헤엄', type: 'hatch', fits: all },
  { id: 'escaped', label: '아슬아슬 도망', type: 'escaped', fits: all },
  { id: 'hunted', label: '사냥', type: 'hunted', fits: (sp) => sp.diet !== 'plankton' },
  { id: 'schoolJoin', label: '무리', type: 'schoolJoin', fits: (sp) => sp.schooling },
  { id: 'buddyJoin', label: '단짝', type: 'buddyJoin', fits: all },
  { id: 'trait', label: '버릇', type: 'trait', fits: all },
  { id: 'forecastPass', label: '포식자 무리를 버팀', type: 'forecastPass', fits: all },
  { id: 'bloom', label: '플랑크톤 대번식', type: 'spectacle', kind: 'bloom', fits: all },
  { id: 'glow', label: '야광 바다', type: 'spectacle', kind: 'glow', fits: all },
  { id: 'whale', label: '고래상어', type: 'spectacle', kind: 'whale', fits: all },
  { id: 'adult', label: '성체', type: 'adult', fits: all },
  { id: 'laidEgg', label: '알', type: 'laidEgg', fits: all },
];

/** 이 종의 명장면 칸들 */
export function sceneSlots(speciesId: string): SceneSlot[] {
  const sp = getSpecies(speciesId);
  return SLOTS.filter((s) => s.fits(sp)).map((s) => ({ id: s.id, label: s.label }));
}

/** 방금 남긴 사건이 그 종의 빈 칸에 해당하면 적어 둔다(처음 겪은 것만) */
export function recordScene(world: World, fish: Fish, event: LogEvent): void {
  const sp = getSpecies(fish.speciesId);
  const slot = SLOTS.find((s) => s.type === event.type && s.kind === event.kind && s.fits(sp));
  if (!slot) return;
  const scenes = world.dex[fish.speciesId].scenes;
  if (!scenes[slot.id]) scenes[slot.id] = { event: { ...event }, name: fish.name, variant: fish.variant };
}
