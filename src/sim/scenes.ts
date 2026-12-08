// 명장면 도감: 종마다 채울 장면 칸을 정하고, 그 종으로 그 사건을 처음 겪으면 칸에 적어 둔다.
import { t } from '../i18n';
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
  { id: 'hatch', label: t('첫 헤엄', 'First swim'), type: 'hatch', fits: all },
  { id: 'escaped', label: t('아슬아슬 도망', 'Close escape'), type: 'escaped', fits: all },
  { id: 'hunted', label: t('사냥', 'Hunt'), type: 'hunted', fits: (sp) => sp.diet !== 'plankton' },
  { id: 'schoolJoin', label: t('무리', 'School'), type: 'schoolJoin', fits: (sp) => sp.schooling },
  { id: 'buddyJoin', label: t('단짝', 'Buddy'), type: 'buddyJoin', fits: all },
  { id: 'trait', label: t('버릇', 'Quirk'), type: 'trait', fits: all },
  { id: 'forecastPass', label: t('포식자 무리를 버팀', 'Outlasted a predator pack'), type: 'forecastPass', fits: all },
  { id: 'bloom', label: t('플랑크톤 대번식', 'Plankton bloom'), type: 'spectacle', kind: 'bloom', fits: all },
  { id: 'glow', label: t('야광 바다', 'Glowing sea'), type: 'spectacle', kind: 'glow', fits: all },
  { id: 'whale', label: t('고래상어', 'Whale shark'), type: 'spectacle', kind: 'whale', fits: all },
  { id: 'adult', label: t('성체', 'Adult'), type: 'adult', fits: all },
  { id: 'laidEgg', label: t('알', 'Egg'), type: 'laidEgg', fits: all },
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
