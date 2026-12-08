// 시뮬레이션 데이터를 화면에 보여 줄 한국어 문장으로 바꾼다.
import { stageOf } from '../sim/body';
import { getSpecies } from '../sim/species';
import { getCrossroad } from '../sim/crossroads';
import { getLesson } from '../sim/lessons';
import { getTreasure } from '../sim/treasures';
import type { ActiveTime, DepthHabit, Diet, Fish, FishRefData, Forecast, ForecastKindId, LogEvent, LogType, RangeHabit, Stage, VariantId, World } from '../sim/types';
import { VARIANT_NAME } from '../sim/variants';
import { getZone, hourOfDay, isNightAt } from '../sim/zones';

/** 「」로 감싼 이름 + 받침에 맞는 조사. quoted('숨바꼭질', '을', '를') → '「숨바꼭질」을' */
export function quoted(word: string, withFinal: string, withoutFinal: string): string {
  return `「${word}」${josa(word, withFinal, withoutFinal).slice(word.length)}`;
}

/** 받침 유무로 조사를 고른다. josa('상어', '이', '가') → '상어가' */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (hasFinal ? withFinal : withoutFinal);
}

export function dayLabel(tick: number): string {
  return `${Math.floor(tick / 24) + 1}일차 ${String(hourOfDay(tick)).padStart(2, '0')}시`;
}

export function dayNightIcon(tick: number): string {
  return isNightAt(tick) ? '🌙' : '☀️';
}

export const STAGE_LABEL: Record<Stage, string> = { egg: '알', fry: '치어', infant: '유아기', juvenile: '성장기', adult: '성체' };
export const DEPTH_LABEL: Record<DepthHabit, string> = { shallow: '얕은 바다', deep: '깊은 바다', both: '얕은·깊은 바다', diel: '낮엔 깊이, 밤엔 얕게' };
export const RANGE_LABEL: Record<RangeHabit, string> = { resident: '한곳에 머묾', roamer: '여기저기 다님' };
export const DIET_LABEL: Record<Diet, string> = { plankton: '플랑크톤', omnivore: '잡식', predator: '포식자' };
export const ACTIVE_LABEL: Record<ActiveTime, string> = { day: '낮에 활동', night: '밤에 활동' };

/** 색 변이를 앞에 붙인 종 이름. "금빛 정어리" */
export function fishKind(speciesId: string, variant: VariantId): string {
  return `${variant === '' ? '' : `${VARIANT_NAME[variant]} `}${getSpecies(speciesId).name}`;
}

/** 알이면 "알", 아니면 (색 변이 +) 종 이름 */
export function speciesLabel(fish: Fish): string {
  return stageOf(fish) === 'egg' ? '알' : fishKind(fish.speciesId, fish.variant);
}

/** 화면에 보이는 물고기 이름. 내 물고기는 "방울", 다른 유저 물고기는 "바다사랑의 외눈곰치"(친구면 앞에 "친구", 색 변이면 "금빛") */
export function displayName(ref: Pick<FishRefData, 'owner' | 'ownerName' | 'name' | 'speciesId' | 'variant' | 'friend'>): string {
  if (ref.owner === 'player') return ref.name;
  const variant = ref.variant === '' ? '' : `${VARIANT_NAME[ref.variant]} `;
  return `${ref.friend ? '친구 ' : ''}${ref.ownerName}의 ${variant}${ref.name}${getSpecies(ref.speciesId).name}`;
}

function other(e: LogEvent): string {
  if (!e.other) return '누군가';
  return `${e.rival ? '라이벌 ' : ''}${displayName(e.other)}`;
}

/** 상대 이름(라이벌 표시 없이) */
function plainOther(e: LogEvent): string {
  return e.other ? displayName(e.other) : '누군가';
}

/** 상대의 종 이름 */
function otherSpecies(e: LogEvent): string {
  return e.other ? getSpecies(e.other.speciesId).name : '누군가';
}

/** 구경거리 예보의 이름과, 그걸 본 순간의 문장 */
export const SPECTACLE: Record<ForecastKindId, { name: string; seen: string }> = {
  pack: { name: '포식자 무리', seen: '' },
  bloom: { name: '플랑크톤 대번식', seen: '플랑크톤 대번식을 만났어요! 온 바다가 먹이예요' },
  whale: { name: '고래상어', seen: '커다란 고래상어가 머리 위를 지나갔어요!' },
  glow: { name: '야광 바다', seen: '야광 플랑크톤이 밤바다를 밝혔어요' },
};

// 단짝과 헤어진 까닭별 문장
const BUDDY_END: Record<NonNullable<LogEvent['news']>, (who: string, days: number) => string> = {
  left: (who, days) => `단짝 ${josa(who, '이', '가')} 주인에게 돌아갔어요${days > 0 ? `. ${days}일을 함께했어요` : ''}`,
  eaten: (who) => `단짝 ${josa(who, '이', '가')} 잡아먹혔어요…`,
  moved: (who) => `이사하면서 단짝 ${josa(who, '과', '와')} 헤어졌어요`,
  adult: (who) => `단짝 ${josa(who, '과', '와')} 헤어졌어요`,
};

// 그 뒤 소식: 내 물고기를 잡아먹은 상대에게 생긴 일별 문장
const AFTERMATH: Record<NonNullable<LogEvent['news']>, (who: string, by: string) => string> = {
  adult: (who) => `${josa(who, '이', '가')} 다 자라 성체가 됐대요`,
  left: (who) => `${josa(who, '이', '가')} 주인에게 돌아갔대요`,
  eaten: (who, by) => `${who}도 ${by}에게 잡아먹혔대요`,
  moved: (who) => `${josa(who, '은', '는')} 먼 바다로 떠났대요`,
};

// 사건 종류별 문장
const EVENT_TEXT: Record<LogType, (e: LogEvent, fish: FishRef | undefined) => string> = {
  hatch: (e, fish) => `${e.parentName ? `${e.parentName}의 ` : ''}알에서 ${fish ? josa(fishKind(fish.speciesId, e.myVariant ?? ''), '이', '가') : '물고기가'} 태어났어요`,
  stage: (e) => `${STAGE_LABEL[e.stage ?? 'juvenile']}로 자랐어요`,
  adult: () => '다 자란 성체가 됐어요! (도감 등록)',
  eaten: (e) => `${other(e)}에게 잡아먹혔어요…`,
  escaped: (e) => `${(e.count ?? 0) >= 2 ? '또 ' : ''}${other(e)}에게 쫓겼지만 도망쳤어요${(e.count ?? 0) >= 2 ? ` (${e.count}번째)` : ''}`,
  hunted: (e) => `${josa(other(e), '을', '를')} 사냥했어요${e.rival ? '!!' : ''}`,
  chaseFailed: (e) => `${josa(other(e), '을', '를')} 쫓았지만 놓쳤어요${(e.count ?? 0) >= 2 ? ` (${e.count}번째)` : ''}`,
  rival: (e) => `${josa(e.other ? displayName(e.other) : '누군가', '이', '가')} 라이벌이 됐어요!`,
  firstMeet: (e) => `처음 보는 ${josa(otherSpecies(e), '을', '를')} 만났어요`,
  dangerNear: (e) => `근처에 ${josa(other(e), '이', '가')} 어슬렁거렸어요`,
  laidEgg: () => '알을 낳았어요! (새 알 획득)',
  moved: (e) => `${josa(e.zoneId !== undefined ? getZone(e.zoneId).name : '새 구역', '으로', '로')} 이사했어요`,
  crossroad: (e) => `${crossroadPrompt(e.choiceId, e.zoneId)} — 선택을 기다려요`,
  choice: (e) => e.outcome ?? '',
  forecastArrive: (e) => `예보대로 ${otherSpecies(e)} 무리가 나타났어요!`,
  forecastPass: (e) => `${otherSpecies(e)} 무리가 지나갔어요. 무사히 버텼어요!`,
  schoolJoin: (e) => `${e.other ? `${e.other.ownerName}의 ` : ''}${otherSpecies(e)} 무리(${e.count ?? 2}마리)에 합류했어요`,
  schoolLeft: (e) => e.outcome ?? '무리를 떠났어요',
  schoolSaved: (e) => `포식자가 무리를 덮쳤지만 ${josa(e.other ? displayName(e.other) : '다른 물고기', '이', '가')} 대신 잡혔어요`,
  trait: (e) => `「${e.outcome ?? ''}」 버릇이 생겼어요`,
  buddyJoin: (e) => `${josa(plainOther(e), '과', '와')} 단짝이 됐어요`,
  buddyDay: (e) => `오늘도 ${plainOther(e)} 곁에서 지냈어요 (${e.count ?? 1}일째)`,
  buddyLeft: (e) => BUDDY_END[e.news ?? 'left'](plainOther(e), e.count ?? 0),
  aftermath: (e, fish) => `그 뒤 소식: ${fish ? `${josa(fish.name, '을', '를')} 잡아먹은 ` : ''}${AFTERMATH[e.news ?? 'left'](plainOther(e), e.by ? displayName(e.by) : '누군가')}`,
  spectacle: (e) => SPECTACLE[e.kind ?? 'bloom'].seen,
  lesson: (e) => `${quoted(getLesson(e.outcome ?? '')?.name ?? '', '을', '를')} 다 배웠어요!`,
  found: (e) => { const t = getTreasure(e.outcome ?? ''); return `${t ? `${t.icon} ${josa(t.name, '을', '를')}` : '무언가를'} 주워 왔어요`; },
};

/** 예보 한 줄. 오기 전이면 "언제부터", 와 있으면 "몇 시간 남음". 포식자 무리는 경고, 구경거리는 반가운 소식으로 쓴다 */
export function forecastText(f: Forecast, tick: number): string {
  const zone = getZone(f.zoneId).name;
  if (f.kind !== 'pack') {
    const name = SPECTACLE[f.kind].name;
    if (tick < f.startTick) return `✨ ${dayLabel(f.startTick)}부터 ${zone}에 ${name} (${f.startTick - tick}시간 뒤)`;
    return `🌟 지금 ${zone}에서 ${name} (${f.endTick - tick}시간 남음)`;
  }
  const what = `${zone}에 ${getSpecies(f.speciesId).name} 무리`;
  if (tick < f.startTick) return `⚠ ${dayLabel(f.startTick)}부터 ${what} (${f.startTick - tick}시간 뒤)`;
  return `🚨 지금 ${what} 출몰 중 (${f.endTick - tick}시간 남음)`;
}

/** 갈림길 질문 문장 */
export function crossroadPrompt(choiceId: string | null | undefined, zoneId: number | undefined): string {
  const def = choiceId ? getCrossroad(choiceId) : undefined;
  return def ? def.prompt(zoneId !== undefined ? getZone(zoneId).name : '바다') : '';
}

/** 대답을 기다리는 갈림길 문장. 장소는 사건이 생긴 곳(지금 있는 곳이 아니라)으로 쓴다 */
export function pendingPrompt(world: Readonly<World>, fish: Fish): string {
  const e = [...world.events].reverse().find((x) => x.fishId === fish.id && x.type === 'crossroad');
  return crossroadPrompt(fish.pendingChoice, e?.zoneId ?? fish.zoneId);
}

export function eventText(e: LogEvent, fish: FishRef | undefined): string {
  return EVENT_TEXT[e.type](e, fish);
}

/** 로그에 나오는 물고기의 이름·종·색 변이. 아쿠아리움으로 간 물고기는 바다 목록에 없어서 따로 찾는다 */
export interface FishRef {
  name: string;
  speciesId: string;
  variant: VariantId;
}

export function findFishRef(world: Readonly<World>, id: number): FishRef | undefined {
  return world.fish.find((f) => f.id === id) ?? world.aquarium.find((a) => a.id === id);
}
