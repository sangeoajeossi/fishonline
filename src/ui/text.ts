// 시뮬레이션 데이터를 화면에 보여 줄 한국어 문장으로 바꾼다.
import { stageOf } from '../sim/body';
import { getSpecies, speciesName } from '../sim/species';
import { getCrossroad } from '../sim/crossroads';
import { getLesson } from '../sim/lessons';
import { getTreasure } from '../sim/treasures';
import { getTrait } from '../sim/traits';
import type { ActiveTime, DepthHabit, Diet, Fish, FishRefData, Forecast, ForecastKindId, LogEvent, LogType, ParentInfo, RangeHabit, Stage, VariantId, World } from '../sim/types';
import { VARIANT_NAME } from '../sim/variants';
import { hourOfDay, isNightAt, zoneName } from '../sim/zones';
import { t, tx } from '../i18n';

/** 「」로 감싼 이름 + 받침에 맞는 조사. quoted('숨바꼭질', '을', '를') → '「숨바꼭질」을' */
export function quoted(word: string, withFinal: string, withoutFinal: string): string {
  return `「${word}」${josa(word, withFinal, withoutFinal).slice(word.length)}`;
}

/** 엄마 이름. 다른 유저가 남긴 알이면 「바다사랑의 나리」 */
export function parentName(parent: ParentInfo): string {
  return parent.ownerName ? t(`${parent.ownerName}의 ${parent.name}`, `${parent.ownerName}'s ${parent.name}`) : parent.name;
}

/** 엄마 정보를 「항목, 값」 쌍으로: 엄마(종)·대물림, 남이 남긴 알이면 엄마의 버릇·재주까지 */
export function parentRows(parent: ParentInfo, generation: number): [string, string][] {
  const kind = parent.speciesId ? ` (${speciesName(parent.speciesId)})` : '';
  const traits = (parent.traits ?? []).map((id) => getTrait(id)?.name).filter(Boolean);
  const taught = (parent.taught ?? []).map((id) => getLesson(id)?.name).filter(Boolean);
  return [
    [t('엄마', 'Mom'), `${parentName(parent)}${kind}`],
    [t('대물림', 'Generation'), t(`${generation}대째`, `Gen ${generation}`)],
    ...(traits.length > 0 ? [[t('엄마 버릇', "Mom's quirks"), traits.join(', ')] as [string, string]] : []),
    ...(taught.length > 0 ? [[t('엄마 재주', "Mom's tricks"), taught.join(', ')] as [string, string]] : []),
  ];
}

/** 받침 유무로 조사를 고른다. josa('상어', '이', '가') → '상어가' */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (hasFinal ? withFinal : withoutFinal);
}

export function dayLabel(tick: number): string {
  const day = Math.floor(tick / 24) + 1;
  const hour = String(hourOfDay(tick)).padStart(2, '0');
  return t(`${day}일차 ${hour}시`, `Day ${day}, ${hour}:00`);
}

export function dayNightIcon(tick: number): string {
  return isNightAt(tick) ? '🌙' : '☀️';
}

export const STAGE_LABEL: Record<Stage, string> = {
  egg: t('알', 'Egg'), fry: t('치어', 'Fry'), infant: t('유아기', 'Baby'), juvenile: t('성장기', 'Juvenile'), adult: t('성체', 'Adult'),
};
export const DEPTH_LABEL: Record<DepthHabit, string> = {
  shallow: t('얕은 바다', 'Shallow sea'), deep: t('깊은 바다', 'Deep sea'), both: t('얕은·깊은 바다', 'Shallow & deep sea'), diel: t('낮엔 깊이, 밤엔 얕게', 'Deep by day, shallow by night'),
};

// 정보 창의 「항목: 값」 줄에 쓰는 짧은 값(앞에 항목 이름이 붙어서 한 단어여도 뜻이 통함)
const DIET_SHORT: Record<Diet, string> = {
  predator: t('육식 (다른 물고기를 사냥해요)', 'Meat-eater (hunts other fish)'), plankton: t('플랑크톤 (사냥은 안 해요)', 'Plankton (never hunts)'), omnivore: t('잡식', 'Omnivore'),
};
const ACTIVE_SHORT: Record<ActiveTime, string> = { day: t('낮에 돌아다녀요', 'Out by day'), night: t('밤에 돌아다녀요', 'Out by night') };
const RANGE_SHORT: Record<RangeHabit, string> = { resident: t('한곳에 머물러요', 'Stays in one spot'), roamer: t('여기저기 다녀요', 'Wanders around') };

/** 그 종의 습성을 「항목, 값」 쌍으로: 식성·활동·사는 곳·다님(+무리) */
export function habitRows(speciesId: string): [string, string][] {
  const sp = getSpecies(speciesId);
  return [
    [t('식성', 'Diet'), DIET_SHORT[sp.diet]],
    [t('활동', 'Active'), ACTIVE_SHORT[sp.active]],
    [t('사는 곳', 'Home'), DEPTH_LABEL[sp.depth]],
    [t('다님', 'Moves'), `${RANGE_SHORT[sp.range]}${sp.schooling ? t(' · 무리 지어', ' · in schools') : ''}`],
  ];
}


/** 색 변이를 앞에 붙인 종 이름. "금빛 정어리" */
export function fishKind(speciesId: string, variant: VariantId): string {
  return `${variant === '' ? '' : `${VARIANT_NAME[variant]} `}${speciesName(speciesId)}`;
}

/** 희귀 색(색 변이) 물고기의 종 이름 옆에 붙이는 반짝 표시. 보통 색이면 null */
export function rareMark(variant: VariantId): HTMLElement | null {
  if (variant === '') return null;
  const mark = document.createElement('span');
  mark.className = 'rare-mark';
  mark.textContent = '✨';
  mark.title = t(`희귀한 ${VARIANT_NAME[variant]} 물고기`, `Rare ${VARIANT_NAME[variant]} fish`);
  return mark;
}

/** 알이면 "알", 아니면 (색 변이 +) 종 이름 */
export function speciesLabel(fish: Fish): string {
  return stageOf(fish) === 'egg' ? t('알', 'Egg') : fishKind(fish.speciesId, fish.variant);
}

/** 화면에 보이는 물고기 이름. 내 물고기는 "방울", 다른 유저 물고기는 "바다사랑의 외눈곰치"(친구면 앞에 "친구", 색 변이면 "금빛") */
export function displayName(ref: Pick<FishRefData, 'owner' | 'ownerName' | 'name' | 'speciesId' | 'variant' | 'friend'>): string {
  if (ref.owner === 'player') return ref.name;
  const variant = ref.variant === '' ? '' : `${VARIANT_NAME[ref.variant]} `;
  const friend = ref.friend ? t('친구 ', 'Friend ') : '';
  return t(`${friend}${ref.ownerName}의 ${variant}${ref.name}${speciesName(ref.speciesId)}`, `${friend}${ref.ownerName}'s ${variant}${ref.name} ${speciesName(ref.speciesId)}`);
}

function other(e: LogEvent): string {
  if (!e.other) return t('누군가', 'someone');
  return `${e.rival ? t('라이벌 ', 'rival ') : ''}${displayName(e.other)}`;
}

/** 상대 이름(라이벌 표시 없이) */
function plainOther(e: LogEvent): string {
  return e.other ? displayName(e.other) : t('누군가', 'someone');
}

/** 상대의 종 이름 */
function otherSpecies(e: LogEvent): string {
  return e.other ? speciesName(e.other.speciesId) : t('누군가', 'someone');
}

/** 구경거리 예보의 이름과, 그걸 본 순간의 문장 */
export const SPECTACLE: Record<ForecastKindId, { name: string; seen: string }> = {
  pack: { name: t('포식자 무리', 'predator pack'), seen: '' },
  bloom: { name: t('플랑크톤 대번식', 'plankton bloom'), seen: t('플랑크톤 대번식을 만났어요! 온 바다가 먹이예요', 'A plankton bloom! The whole sea is a feast') },
  whale: { name: t('고래상어', 'whale shark'), seen: t('커다란 고래상어가 머리 위를 지나갔어요!', 'A huge whale shark swam right overhead!') },
  glow: { name: t('야광 바다', 'glowing sea'), seen: t('야광 플랑크톤이 밤바다를 밝혔어요', 'Glowing plankton lit up the night sea') },
};

// 단짝과 헤어진 까닭별 문장
const BUDDY_END: Record<NonNullable<LogEvent['news']>, (who: string, days: number) => string> = {
  left: (who, days) => t(
    `단짝 ${josa(who, '이', '가')} 주인에게 돌아갔어요${days > 0 ? `. ${days}일을 함께했어요` : ''}`,
    `Buddy ${who} went home to its owner${days > 0 ? `. ${days} ${days === 1 ? 'day' : 'days'} together` : ''}`,
  ),
  eaten: (who) => t(`단짝 ${josa(who, '이', '가')} 잡아먹혔어요…`, `Buddy ${who} was eaten…`),
  moved: (who) => t(`이사하면서 단짝 ${josa(who, '과', '와')} 헤어졌어요`, `Parted from buddy ${who} when moving`),
  adult: (who) => t(`단짝 ${josa(who, '과', '와')} 헤어졌어요`, `Parted ways with buddy ${who}`),
};

// 그 뒤 소식: 내 물고기를 잡아먹은 상대에게 생긴 일별 문장
const AFTERMATH: Record<NonNullable<LogEvent['news']>, (who: string, by: string) => string> = {
  adult: (who) => t(`${josa(who, '이', '가')} 다 자라 성체가 됐대요`, `${who} grew up into an adult`),
  left: (who) => t(`${josa(who, '이', '가')} 주인에게 돌아갔대요`, `${who} went home to its owner`),
  eaten: (who, by) => t(`${who}도 ${by}에게 잡아먹혔대요`, `${who} got eaten by ${by} too`),
  moved: (who) => t(`${josa(who, '은', '는')} 먼 바다로 떠났대요`, `${who} left for the open sea`),
};

// 놀이별 짧은 문장(앨범 사진 밑 등 「~했어요」 말투). 그림일기 문장은 ui/diary.ts
const PLAY_TEXT: Record<string, (who: string) => string> = {
  hide: (who) => t(`${josa(who, '과', '와')} 숨바꼭질을 했어요`, `Played hide-and-seek with ${who}`),
  swim: (who) => t(`${josa(who, '과', '와')} 나란히 헤엄쳤어요`, `Swam side by side with ${who}`),
  bubbles: (who) => t(`${josa(who, '과', '와')} 거품을 불며 놀았어요`, `Blew bubbles with ${who}`),
  nap: (who) => t(`${who} 곁에서 낮잠을 잤어요`, `Napped beside ${who}`),
};

// 사건 종류별 문장
const EVENT_TEXT: Record<LogType, (e: LogEvent, fish: FishRef | undefined) => string> = {
  hatch: (e, fish) => {
    const kind = fish ? fishKind(fish.speciesId, e.myVariant ?? '') : undefined;
    return t(
      `${e.parentName ? `${tx(e.parentName)}의 ` : ''}알에서 ${kind ? josa(kind, '이', '가') : '물고기가'} 태어났어요`,
      `${kind ?? 'A fish'} hatched${e.parentName ? ` from ${tx(e.parentName)}'s egg` : ''}`,
    );
  },
  stage: (e) => t(`${STAGE_LABEL[e.stage ?? 'juvenile']}로 자랐어요`, `Reached the ${STAGE_LABEL[e.stage ?? 'juvenile'].toLowerCase()} stage`),
  adult: () => t('다 자란 성체가 됐어요! (도감 등록)', 'All grown up! (added to Field Guide)'),
  eaten: (e) => t(`${other(e)}에게 잡아먹혔어요…`, `Eaten by ${other(e)}…`),
  escaped: (e) => {
    const again = (e.count ?? 0) >= 2;
    return t(
      `${again ? '또 ' : ''}${other(e)}에게 쫓겼지만 도망쳤어요${again ? ` (${e.count}번째)` : ''}`,
      `${again ? 'Chased again' : 'Chased'} by ${other(e)}, but got away${again ? ` (${ordinal(e.count ?? 0)} time)` : ''}`,
    );
  },
  hunted: (e) => t(`${josa(other(e), '을', '를')} 사냥했어요${e.rival ? '!!' : ''}`, `Hunted ${other(e)}${e.rival ? '!!' : ''}`),
  chaseFailed: (e) => {
    const nth = (e.count ?? 0) >= 2;
    return t(
      `${josa(other(e), '을', '를')} 쫓았지만 놓쳤어요${nth ? ` (${e.count}번째)` : ''}`,
      `Chased ${other(e)} but missed${nth ? ` (${ordinal(e.count ?? 0)} time)` : ''}`,
    );
  },
  rival: (e) => t(`${josa(e.other ? displayName(e.other) : '누군가', '이', '가')} 라이벌이 됐어요!`, `${e.other ? displayName(e.other) : 'Someone'} is now a rival!`),
  firstMeet: (e) => t(`처음 보는 ${josa(otherSpecies(e), '을', '를')} 만났어요`, `Met a new face: ${otherSpecies(e)}`),
  dangerNear: (e) => t(`근처에 ${josa(other(e), '이', '가')} 어슬렁거렸어요`, `Spotted ${other(e)} prowling nearby`),
  laidEgg: () => t('알을 낳았어요! 알을 키울지 바다에 둘지 골라 주세요', 'Laid an egg! Choose to raise it or leave it in the sea'),
  moved: (e) => {
    const where = e.zoneId !== undefined ? zoneName(e.zoneId) : undefined;
    return t(`${josa(where ?? '새 구역', '으로', '로')} 이사했어요`, `Moved to ${where ?? 'a new area'}`);
  },
  // 일지엔 만난 일만 적는다(고른 뒤에도 남는 기록이라 「선택을 기다려요」를 붙이면 틀린 말이 됨). 대답 대기는 바다 위쪽 질문·카드가 보여 준다
  crossroad: (e) => crossroadPrompt(e.choiceId, e.zoneId, e.other),
  choice: (e) => (e.result ? tx(e.result) : e.outcome ?? ''), // 옛 저장은 outcome에 한국어 문장
  forecastArrive: (e) => t(`예보대로 ${otherSpecies(e)} 무리가 나타났어요!`, `Just as forecast, the ${otherSpecies(e)} pack arrived!`),
  forecastPass: (e) => t(`${otherSpecies(e)} 무리가 지나갔어요. 무사히 버텼어요!`, `The ${otherSpecies(e)} pack passed by. Made it through safely!`),
  schoolJoin: (e) => t(
    `${e.other ? `${e.other.ownerName}의 ` : ''}${otherSpecies(e)} 무리(${e.count ?? 2}마리)에 합류했어요`,
    `Joined ${e.other ? `${e.other.ownerName}'s` : 'the'} ${otherSpecies(e)} school (${e.count ?? 2} fish)`,
  ),
  schoolLeft: (e) => (e.result ? tx(e.result) : e.outcome ?? t('무리를 떠났어요', 'Left the school')),
  schoolSaved: (e) => t(
    `포식자가 무리를 덮쳤지만 ${josa(e.other ? displayName(e.other) : '다른 물고기', '이', '가')} 대신 잡혔어요`,
    `A predator struck the school, but ${e.other ? displayName(e.other) : 'another fish'} got caught instead`,
  ),
  trait: (e) => {
    const name = getTrait(e.outcome ?? '')?.name ?? e.outcome ?? ''; // outcome = 버릇 id(옛 저장은 이름)
    return t(`「${name}」 버릇이 생겼어요`, `Picked up a quirk: "${name}"`);
  },
  buddyJoin: (e) => t(`${josa(plainOther(e), '과', '와')} 단짝이 됐어요`, `Became buddies with ${plainOther(e)}`),
  buddyDay: (e) => t(`오늘도 ${plainOther(e)} 곁에서 지냈어요 (${e.count ?? 1}일째)`, `Spent another day beside ${plainOther(e)} (day ${e.count ?? 1})`),
  buddyLeft: (e) => BUDDY_END[e.news ?? 'left'](plainOther(e), e.count ?? 0),
  aftermath: (e, fish) => {
    const by = e.by ? displayName(e.by) : t('누군가', 'someone');
    const who = t(plainOther(e), `${plainOther(e)}${fish ? ` (who ate ${fish.name})` : ''}`);
    return t(
      `그 뒤 소식: ${fish ? `${josa(fish.name, '을', '를')} 잡아먹은 ` : ''}${AFTERMATH[e.news ?? 'left'](who, by)}`,
      `What happened after: ${AFTERMATH[e.news ?? 'left'](who, by)}`,
    );
  },
  spectacle: (e) => SPECTACLE[e.kind ?? 'bloom'].seen,
  lesson: (e) => {
    const name = getLesson(e.outcome ?? '')?.name ?? '';
    return t(`${quoted(name, '을', '를')} 다 배웠어요!`, `Learned "${name}"!`);
  },
  found: (e) => {
    const tr = getTreasure(e.outcome ?? '');
    return t(`${tr ? `${tr.icon} ${josa(tr.name, '을', '를')}` : '무언가를'} 주워 왔어요`, `Brought back ${tr ? `${tr.icon} ${tr.name}` : 'something'}`);
  },
  play: (e) => (PLAY_TEXT[e.outcome ?? ''] ?? PLAY_TEXT.swim)(otherSpecies(e)),
};

/** 영어 서수: 2 → '2nd' */
function ordinal(n: number): string {
  const tens = n % 100, ones = n % 10;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

/** 예보 한 줄. 오기 전이면 "언제부터", 와 있으면 "몇 시간 남음". 포식자 무리는 경고, 구경거리는 반가운 소식으로 쓴다 */
/** 남은 현실 시간을 타이머 글자로: 1시간 넘으면 「1:05:30」, 아니면 「4:20」 */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * 예보 문장. msLeft = 시작 전이면 시작까지, 진행 중이면 끝날 때까지 남은 현실 시간(ms) — 「N시간 뒤」는 언제인지 감이 안 와서 타이머로 보여 줌.
 * 남은 시간은 GameSession.msUntilTick(시작·끝 시각)으로 구한다
 */
export function forecastText(f: Forecast, tick: number, msLeft: number): string {
  const zone = zoneName(f.zoneId);
  const timer = formatCountdown(msLeft);
  if (f.kind !== 'pack') {
    const name = SPECTACLE[f.kind].name;
    if (tick < f.startTick) return t(`${zone}에 곧 ${name} (${timer} 뒤 시작)`, `Soon in ${zone}: ${name} (starts in ${timer})`);
    return t(`지금 ${zone}에 ${name} (${timer} 남음)`, `Now in ${zone}: ${name} (${timer} left)`);
  }
  const species = speciesName(f.speciesId);
  if (tick < f.startTick) return t(`${zone}에 ${species} 무리가 와요 (${timer} 뒤)`, `${species} pack heading to ${zone} (in ${timer})`);
  return t(`${zone}에 ${species} 무리가 있어요 (${timer} 뒤 떠나요)`, `${species} pack in ${zone} (leaves in ${timer})`);
}

/** 그 예보의 다음 고비(시작 전이면 시작, 진행 중이면 끝) 바다 시각 */
export function forecastDueTick(f: Forecast, tick: number): number {
  return tick < f.startTick ? f.startTick : f.endTick;
}

/** 갈림길 질문 문장 */
export function crossroadPrompt(choiceId: string | null | undefined, zoneId: number | undefined, other?: FishRefData): string {
  const def = choiceId ? getCrossroad(choiceId) : undefined;
  return def ? def.prompt(zoneId !== undefined ? zoneName(zoneId) : t('바다', 'the sea'), other) : '';
}

/** 대답을 기다리는 갈림길 문장. 장소는 사건이 생긴 곳(지금 있는 곳이 아니라)으로 쓴다 */
export function pendingPrompt(world: Readonly<World>, fish: Fish): string {
  const e = [...world.events].reverse().find((x) => x.fishId === fish.id && x.type === 'crossroad');
  return crossroadPrompt(fish.pendingChoice, e?.zoneId ?? fish.zoneId, e?.other); // 단짝 갈림길이면 곁을 맴도는 물고기 종까지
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
