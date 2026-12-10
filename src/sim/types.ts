import type { Msg } from '../i18n';
// 시뮬레이션이 쓰는 데이터 모양. 전부 JSON으로 저장 가능한 값만 담는다(나중에 서버로 옮기기 위해).

/** 사는 깊이 습성. diel = 낮엔 깊은 곳, 밤엔 얕은 곳(일주 수직 이동) */
export type DepthHabit = 'shallow' | 'deep' | 'both' | 'diel';
/** 이동 범위 습성. resident = 한 구역에 머묾, roamer = 여러 구역을 다님 */
export type RangeHabit = 'resident' | 'roamer';
/** 먹이 습성 */
export type Diet = 'plankton' | 'omnivore' | 'predator';
/** 활동 시간 습성 */
export type ActiveTime = 'day' | 'night';
export type Depth = 'shallow' | 'deep';
export type Rarity = 'common' | 'uncommon' | 'rare';

/** 종 데이터. 종마다 다른 건 이 수치뿐이다. */
export interface SpeciesDef {
  id: string;
  /** 두 언어 이름. 화면엔 species.ts의 speciesName으로 */
  name: Msg;
  depth: DepthHabit;
  range: RangeHabit;
  schooling: boolean;
  diet: Diet;
  active: ActiveTime;
  /** 다 자랐을 때 몸길이(cm) */
  adultSize: number;
  /** 한 시간에 자라는 양(성장도 0~100 기준, 배부를 때) */
  growthRate: number;
  /** 숨는 능력 0~1 */
  hideSkill: number;
  /** 헤엄 속도 0~1 (도망·추격) */
  speed: number;
  rarity: Rarity;
  color: number;
  /** 바다에 기본으로 사는 NPC 수 */
  npcCount: number;
}

export interface ZoneDef {
  id: number;
  /** 두 언어 이름. 화면엔 zones.ts의 zoneName으로 */
  name: Msg;
  depth: Depth;
  /** 숨을 곳 0~1 */
  cover: number;
  /** 플랑크톤 양 0~1 */
  plankton: number;
  /** 포식자가 덮칠 작은 물고기 떼 양 0~1 (개체로 세지 않는 먹이) */
  forage: number;
  /** 붙어 있는 구역 id */
  neighbors: number[];
}

/** player = 나, other = 다른 유저(프로토타입에선 가짜 유저) */
export type Owner = 'player' | 'other';
/** 유저가 고르는 다음 목표 */
export type Goal = 'free' | 'food' | 'hide';
/** 알 → 치어 → 유아기 → 성장기 → 성체 */
export type Stage = 'egg' | 'fry' | 'infant' | 'juvenile' | 'adult';

/** 색 변이. 빈 문자열이면 보통 색 */
export type VariantId = '' | 'gold' | 'white' | 'night';
/** 예보 종류. pack = 포식자 무리, 나머지는 좋은 예보(구경거리) */
export type ForecastKindId = 'pack' | 'bloom' | 'whale' | 'glow';

export interface FishStats {
  hunts: number;
  escapes: number;
  eggs: number;
  /** 갈림길에서 과감한 쪽을 고른 횟수 */
  bolds: number;
  /** 무리에 끼어 지낸 시간 */
  schoolHours: number;
  /** 몹시 굶주린 채 버틴 시간 */
  hungryHours: number;
}

/** 이 물고기를 낳은 내 물고기(대물림) */
export interface ParentInfo {
  id: number;
  name: string;
  /** 다른 유저가 바다에 남긴 알(알 찾기로 발견)이면 그 주인 이름과 엄마의 종·버릇·배운 재주. 내 물고기가 낳은 알이면 없음 */
  ownerName?: string;
  speciesId?: string;
  traits?: string[];
  taught?: string[];
}

/** 내가 바다에 두고 온 알(다른 유저가 알 찾기로 발견할 수 있는 알. 멀티에선 서버로 감) */
export interface LeftEgg {
  tick: number;
  zoneId: number;
  speciesId: string;
  parentName: string;
}

/** 단짝: 다른 종인 다른 유저 물고기와 곁에서 지낸 기록 */
export interface BuddyRecord {
  ref: FishRefData;
  sinceTick: number;
  /** 함께 지낸 날 수 */
  days: number;
}

export interface Fish {
  id: number;
  owner: Owner;
  /** 주인 이름. 화면에 "주인의 별명+종"으로 뜬다 */
  ownerName: string;
  speciesId: string;
  /** 내 물고기는 이름, 다른 유저 물고기는 별명(외눈·줄무늬 등) */
  name: string;
  zoneId: number;
  /** 성장도 0~100. 100이면 성체 */
  growth: number;
  /** 포만감 0~100(높을수록 배부름). 옛 저장의 배고픔(hunger)은 game/save.ts의 loadSave가 100 − 배고픔으로 옮김 */
  fullness: number;
  alive: boolean;
  /** 알이면 부화하는 시각(tick). 알이 아니면 -1 */
  hatchAt: number;
  goal: Goal;
  /** 살아 본 구역(이사 포함) */
  visited: number[];
  bornTick: number;
  birthZone: number;
  stats: FishStats;
  /** 상대 물고기 id → 쫓고 쫓기거나 마주친 기록. RIVAL_THRESHOLD번 이상이면 라이벌 */
  rivals: Record<number, RivalRecord>;
  /** 유저 대답을 기다리는 갈림길 사건 id. 없으면 null */
  pendingChoice: string | null;
  /** 대답을 기다리는 갈림길에 얽힌 상대 물고기 id(단짝 갈림길의 곁을 맴도는 물고기). 없으면 비어 있음 */
  crossroadOther?: number;
  /** 알을 낳고 「알을 키울지(엄마는 아쿠아리움) / 알은 바다에 두고 엄마를 계속 키울지」 대답을 기다리는 중. 그동안 알을 더 낳지 않음 */
  eggPending?: boolean;
  /** 막 부화해 유저가 이름을 지어 주길 기다리는 중(그전까진 임시 이름) */
  unnamed?: boolean;
  /** 이 시각(tick) 전까지 덜 들킨다(가족을 잃은 뒤 알·치어가 숨죽이는 보호 기간) */
  safeUntil: number;
  /** 내 물고기가 갈림길에서 무리에 합류해 있는지(다른 유저 물고기는 쓰지 않음) */
  inSchool: boolean;
  /** 함께 무리 지어 다닌 다른 유저 물고기들(일생 카드에 남김) */
  friends: FishRefData[];
  /** 예보된 포식자 무리면 떠나는 시각(tick). 그전까지 그 구역에만 머문다. 아니면 -1 */
  leaveAt: number;
  /** 겪은 일로 붙은 버릇 id(내 물고기만) */
  traits: string[];
  variant: VariantId;
  /** 나를 낳은 내 물고기. 산 알이면 null */
  parent: ParentInfo | null;
  /** 몇 대째인지. 산 알은 1 */
  generation: number;
  /** 지금 단짝. 없으면 null */
  buddy: BuddyRecord | null;
  /** 지난 단짝들(일생 카드에 남김) */
  pastBuddies: BuddyRecord[];
  /** 주인이 내 친구인지(다른 유저 물고기만) */
  friend: boolean;
  /** 친밀도·가르치기 기록. 그 기능이 생기기 전 저장에는 없어서 선택 필드(`careOf`로 읽는다) */
  care?: FishCare;
}

/** 주인과의 사이: 친밀도(쓰다듬기)와 가르치기(배우는 과목·진도·배운 것) */
export interface FishCare {
  /** 친밀도 0~100 */
  affection: number;
  /** 지금 배우는 과목 id. 없으면 null */
  lesson: string | null;
  /** 과목 id → 진도(0~100) */
  progress: Record<string, number>;
  /** 다 배운 과목 id */
  taught: string[];
  /** 톡톡 누른 진도를 센 바다 시각(tick)과 그 시각에 쌓은 양(한 시간에 쌓을 수 있는 양에 한도) */
  tapTick: number;
  tapGain: number;
}

/** 이웃 소식 종류: 새로 들어옴·성체가 됨·주인에게 감·잡아먹힘·재주를 배움 */
export type NeighborKind = 'arrive' | 'adult' | 'left' | 'eaten' | 'lesson';

/** 같은 방 다른 유저 물고기에게 생긴 일(이웃 소식) */
export interface NeighborEvent {
  tick: number;
  kind: NeighborKind;
  fish: FishRefData;
  /** 잡아먹혔을 때 잡아먹은 물고기 */
  by?: FishRefData;
  /** 배운 과목 id */
  lessonId?: string;
}

/** 예보: announceTick에 알려 주고, startTick~endTick 동안 그 구역에 일이 벌어진다(포식자 무리 또는 구경거리) */
export interface Forecast {
  id: number;
  kind: ForecastKindId;
  /** 포식자 무리의 종. 구경거리 예보면 빈 문자열 */
  speciesId: string;
  zoneId: number;
  announceTick: number;
  startTick: number;
  endTick: number;
  packSize: number;
  arrived: boolean;
}

/** 같은 상대와 쫓고 쫓긴 기록 */
export interface RivalRecord {
  ref: FishRefData;
  count: number;
}

/** 로그·일생 카드에 남기는 상대 물고기 정보. 상대가 사라져도 이름이 남도록 그 순간을 복사해 둔다 */
export interface FishRefData {
  id: number;
  owner: Owner;
  ownerName: string;
  name: string;
  speciesId: string;
  /** 그 순간의 성장 단계(사진을 그때 모습으로 그리기 위해) */
  stage: Stage;
  variant: VariantId;
  /** 주인이 내 친구인지 */
  friend: boolean;
}

export interface AquariumFish {
  id: number;
  speciesId: string;
  name: string;
  collectedTick: number;
  variant: VariantId;
}

/** 명장면 도감 한 칸: 그 종으로 처음 겪은 사건과 그때 주인공 */
export interface SceneRecord {
  event: LogEvent;
  name: string;
  variant: VariantId;
}

export interface DexEntry {
  /** 내 물고기가 바다에서 본 적 있는지(로그용, 도감엔 안 보임) */
  met: boolean;
  /** 내가 성체까지 키운 적 있는지. 도감은 이것만 보여 준다 */
  grown: boolean;
  /** 아쿠아리움에 데려온 적 있는지 */
  collected: boolean;
  /** 성체까지 키운 색 변이 */
  variants: VariantId[];
  /** 명장면 칸 id → 처음 겪은 사건 */
  scenes: Record<string, SceneRecord>;
}

export type LogType =
  | 'hatch'
  | 'stage'
  | 'adult'
  | 'eaten'
  | 'escaped'
  | 'hunted'
  | 'chaseFailed'
  | 'rival'
  | 'firstMeet'
  | 'dangerNear'
  | 'laidEgg'
  | 'moved'
  | 'crossroad'
  | 'choice'
  | 'forecastArrive'
  | 'forecastPass'
  | 'schoolJoin'
  | 'schoolLeft'
  | 'schoolSaved'
  | 'trait'
  | 'buddyJoin'
  | 'buddyDay'
  | 'buddyLeft'
  | 'aftermath'
  | 'spectacle'
  | 'lesson'
  | 'found'
  | 'play';

export interface LogEvent {
  tick: number;
  type: LogType;
  fishId: number;
  /** 사건 순간 내 물고기의 성장 단계(사진을 그때 모습으로 그리기 위해) */
  myStage?: Stage;
  zoneId?: number;
  /** 상대 물고기(사냥·도망·라이벌·근처 등) */
  other?: FishRefData;
  /** 같은 상대와 쫓고 쫓긴 횟수. 무리 사건에선 무리 마릿수 */
  count?: number;
  /** 상대가 라이벌이었는지 */
  rival?: boolean;
  /** 갈림길 사건 id */
  choiceId?: string;
  /** 갈림길에서 과감한 쪽을 골랐는지(선택 사진에서 소품 쪽에 다가간 모습으로 그림). 옛 로그엔 없음 */
  bold?: boolean;
  /** 배운 과목 id(lesson), 주운 보물 id(found), 생긴 버릇 id(trait), 한 놀이 id(play — sim/plays.ts의 PLAYS). 언어 기능 전 저장에선 갈림길 결과·무리를 떠난 이유 문장(한국어)·버릇 이름도 여기 */
  outcome?: string;
  /** 갈림길 결과 문장, 무리를 떠난 이유 문장(두 언어 — 언어를 바꾸면 지난 기록도 바뀐다) */
  result?: Msg;
  /** 단계가 바뀌었을 때 새 단계 */
  stage?: Stage;
  /** 구경거리 예보의 종류 */
  kind?: ForecastKindId;
  /** 소식의 내용: 그 뒤 소식(성체가 됨·떠남·잡아먹힘), 단짝과 헤어진 까닭(떠남·잡아먹힘·이사) */
  news?: 'adult' | 'left' | 'eaten' | 'moved';
  /** 그 뒤 소식에서 상대를 잡아먹은 물고기 */
  by?: FishRefData;
  /** 부화했을 때 엄마 이름(대물림). 남이 남긴 알이면 「주인의 이름」을 두 언어로. 언어 기능 전 저장은 한국어 글자 */
  parentName?: string | Msg;
  /** 사건 순간 내 물고기의 색 변이(사진용) */
  myVariant?: VariantId;
}

export type LifeEnding = 'eaten' | 'aquarium';

/** 물고기 한 마리의 일생 요약. 잡아먹히거나 아쿠아리움으로 갈 때 만든다 */
export interface LifeCard {
  fishId: number;
  name: string;
  speciesId: string;
  bornTick: number;
  endTick: number;
  ending: LifeEnding;
  eatenBy?: FishRefData;
  birthZone: number;
  zonesVisited: number;
  reachedAdult: boolean;
  stats: FishStats;
  rivals: RivalRecord[];
  /** 함께 무리 지어 다닌 친구들 */
  friends: FishRefData[];
  variant: VariantId;
  traits: string[];
  parent: ParentInfo | null;
  generation: number;
  /** 단짝들과 함께한 날 수 */
  buddies: BuddyRecord[];
}

/** 내 물고기를 잡아먹은 다른 유저 물고기를 지켜보는 기록(그 뒤 소식) */
export interface WatchRecord {
  killerId: number;
  victimId: number;
  /** 성체가 됐다는 소식을 이미 전했는지 */
  adultTold: boolean;
}

export interface World {
  version: number;
  /** 지금 보고 있는(내 물고기가 사는) 구역. 바다 계산은 이 구역 하나만 한다 */
  zoneId: number;
  /** 이 구역의 종별 다른 유저 물고기 목표 마릿수 */
  zoneTargets: Record<string, number>;
  tick: number;
  rngState: number;
  nextId: number;
  fish: Fish[];
  aquarium: AquariumFish[];
  dex: Record<string, DexEntry>;
  events: LogEvent[];
  lifeCards: LifeCard[];
  forecasts: Forecast[];
  /** 그 뒤 소식을 전할 상대들 */
  watched: WatchRecord[];
  /** 친구 이름(프로토타입에선 가짜). 이 주인의 물고기가 내 방에 들어온다 */
  friends: string[];
  // 아래는 나중에 넣은 기능의 데이터. 옛 저장에 없어서 선택 필드다
  /** 이웃 소식(같은 방 다른 유저 물고기에게 생긴 일) */
  neighborLog?: NeighborEvent[];
  /** ☆ 지켜보는 다른 유저 물고기 id */
  followed?: number[];
  /** 보물 서랍: 보물 id → 모은 개수 */
  treasures?: Record<string, number>;
  /** 내가 바다에 두고 온 알들(최근 것만) */
  leftEggs?: LeftEgg[];
  /** 방금 한 시간 동안 일어난 사냥(모든 물고기): 바다 화면이 돌진·잡아먹힘을 보여 주려고 읽는다. 한 시간마다 새로 채움 */
  lastHunts?: HuntSighting[];
}

/** 사냥 한 번: 누가 누구를 덮쳤고 잡았는지 */
export interface HuntSighting {
  predatorId: number;
  preyId: number;
  caught: boolean;
}
