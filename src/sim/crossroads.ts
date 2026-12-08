// 갈림길 사건: 가끔 내 물고기 앞에 선택이 생기고, 유저가 고르면 결과가 바로 나온다.
// 사건마다 조건·선택지·결과가 달라서 사건 하나를 데이터+함수 묶음으로 둔다. 어떤 결과도 죽음으로 끝나지 않는다.
import { isOn } from '../features';
import { isEgg } from './body';
import { canBuddy, makeBuddy } from './buddies';
import { isAwake, logEvent, type TickContext } from './context';
import { applyGrowth } from './growth';
import { chance, pick, pickWeighted, random } from './rng';
import { canJoinSchool, joinSchool } from './schools';
import { getSpecies } from './species';
import { traitMult } from './traits';
import { addTreasure, rollTreasure } from './treasures';
import type { Fish, World } from './types';
import { getZone } from './zones';

/** 선택 하나를 골랐을 때 나올 수 있는 결과 하나: 뽑힐 무게, 나올 수 있는 조건, 적용하고 로그 문장을 돌려주는 함수 */
export interface Outcome {
  weight: number;
  /** 이 결과가 지금 나올 수 있는지(없으면 늘). 예: 보물 서랍이 꺼져 있으면 보물 결과는 빠짐 */
  can?(world: World, fish: Fish): boolean;
  /** 결과를 적용하고 결과 문장을 돌려준다. 스스로 다른 로그를 남겼으면 빈 문자열 */
  apply(world: World, fish: Fish): string;
}

export interface CrossroadOption {
  label: string;
  /** 과감한 선택인지(모험가 버릇의 횟수로 센다) */
  bold?: boolean;
  /** 나올 수 있는 결과들. 같은 선택이라도 가끔 다른 결과가 나와야 새로움이 있음(사용자 지적) */
  outcomes: readonly Outcome[];
}

export interface CrossroadDef {
  id: string;
  /** 조건이 맞을 때 한 시간에 이 사건이 따로 생길 확률. 없으면 보통 갈림길들 중에서 뽑힌다 */
  offerChance?: number;
  canOccur(world: World, fish: Fish): boolean;
  prompt(zoneName: string): string;
  options: [CrossroadOption, CrossroadOption];
}

/** 깨어 있는 내 물고기에게 한 시간에 보통 갈림길이 생길 확률 */
const OFFER_CHANCE = 0.03;
/** 낄 수 있는 무리가 곁에 있을 때 한 시간에 무리 갈림길이 생길 확률(무리는 눈앞에 있으니 더 자주) */
const SCHOOL_OFFER_CHANCE = 0.12;
/** 단짝이 없을 때 한 시간에 단짝 갈림길이 생길 확률 */
const BUDDY_OFFER_CHANCE = 0.05;

/** 이 구역에서만 생기는 사건의 조건 */
const inZone = (zoneId: number) => (_world: World, fish: Fish) => fish.zoneId === zoneId;

function changeHunger(fish: Fish, amount: number): void {
  fish.hunger = Math.min(100, Math.max(0, fish.hunger + amount));
}

// ── 결과 만들기 도우미: 결과마다 다른 건 무게·문장·수치뿐이라 이걸로 표를 채운다 ──
/** 먹이를 찾음: 배고픔이 줄고(hunger) 조금 자람(grow) */
const feast = (weight: number, text: string, hunger: number, grow = 0): Outcome => ({
  weight,
  apply: (world, fish) => { changeHunger(fish, -hunger); if (grow > 0) applyGrowth(world, fish, grow); return text; },
});
/** 혼쭐나서 물러남: 배고픔이 오르고 도망친 횟수가 늘어남(죽지는 않음) */
const scare = (weight: number, text: string, hunger: number): Outcome => ({
  weight,
  apply: (_world, fish) => { changeHunger(fish, hunger); fish.stats.escapes++; return text; },
});
/** 고생만 함: 배고픔이 오름 */
const tire = (weight: number, text: string, hunger: number): Outcome => ({
  weight,
  apply: (_world, fish) => { changeHunger(fish, hunger); return text; },
});
/** 아무 일 없음 */
const quiet = (weight: number, text: string): Outcome => ({ weight, apply: () => text });
/** 한동안 덜 들킴 */
const shelter = (weight: number, text: string, hours: number): Outcome => ({
  weight,
  apply: (world, fish) => { fish.safeUntil = Math.max(fish.safeUntil, world.tick + hours); return text; },
});
/** 그 구역 보물을 하나 주움(보물 서랍 기능이 켜져 있을 때만). text = 보물 이름을 받아 문장을 만든다 */
const treasure = (weight: number, text: (name: string) => string): Outcome => ({
  weight,
  can: () => isOn('treasures'),
  apply: (world, fish) => {
    const found = rollTreasure(fish.zoneId, () => random(world));
    addTreasure(world, found.id);
    return text(`${found.icon} ${found.name}`);
  },
});

/** 조심하는 쪽 선택의 결과: 대개 조용히 지나가고, 가끔 뜻밖의 먹이나 보물 */
const careful = (text: string, foodText: string, findText: (name: string) => string): Outcome[] => [
  quiet(75, text),
  feast(15, foodText, 15),
  treasure(10, findText),
];

const CROSSROADS: readonly CrossroadDef[] = [
  {
    id: 'cave',
    canOccur: (_world, fish) => getZone(fish.zoneId).cover >= 0.5,
    prompt: (zone) => `${zone}에서 어두운 동굴을 발견했어요`,
    options: [
      {
        label: '들어간다',
        bold: true,
        outcomes: [
          feast(45, '동굴 안에서 먹이를 잔뜩 찾았어요!', 50, 6),
          scare(30, '동굴 속 무언가에게 쫓겨 허겁지겁 나왔어요', 15),
          treasure(15, (t) => `동굴 깊은 곳에서 보물을 찾았어요! ${t}`),
          shelter(10, '동굴이 아늑한 쉼터였어요. 한동안 덜 들켜요', 12),
        ],
      },
      { label: '지나친다', outcomes: careful('조심스럽게 지나쳤어요', '동굴 입구에서 흘러나온 먹이를 주워 먹었어요', (t) => `동굴 앞 모래에서 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'scent',
    canOccur: (_world, fish) => getSpecies(fish.speciesId).diet !== 'plankton',
    prompt: () => '어디선가 다친 물고기 냄새가 나요',
    options: [
      {
        label: '쫓아간다',
        bold: true,
        outcomes: [
          feast(55, '냄새를 따라가 배불리 먹었어요', 40),
          tire(25, '더 큰 포식자가 먼저 와 있어서 물러났어요', 10),
          tire(10, '냄새는 금방 흩어져 버렸어요. 헛걸음했어요', 5),
          treasure(10, (t) => `냄새를 쫓다 뜻밖의 것을 발견했어요: ${t}`),
        ],
      },
      { label: '무시한다', outcomes: careful('냄새를 무시하고 제 갈 길을 갔어요', '가던 길에 작은 먹이를 찾았어요', (t) => `가던 길에 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'school',
    offerChance: SCHOOL_OFFER_CHANCE,
    // 같은 구역에 비슷한 크기의 같은 종 다른 유저 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canJoinSchool(world, fish),
    prompt: () => '같은 종 무리를 만났어요',
    options: [
      // 무리에 끼는 건 실제로 무리에 들어가는 일이라 결과가 하나
      { label: '무리에 낀다', outcomes: [{ weight: 1, apply: (world, fish) => (joinSchool(world, fish) ? '' : '무리가 벌써 흩어져 버렸어요') }] },
      {
        label: '혼자 다닌다',
        outcomes: [
          feast(60, '혼자 다니며 먹이를 독차지했어요', 20),
          quiet(30, '혼자서 느긋하게 헤엄쳤어요'),
          tire(10, '혼자는 좀 쓸쓸했어요. 먹이도 잘 안 보였어요', 5),
        ],
      },
    ],
  },
  {
    id: 'lure',
    canOccur: (_world, fish) => getZone(fish.zoneId).depth === 'deep',
    prompt: () => '어둠 속에서 반짝이는 빛이 보여요',
    options: [
      {
        label: '다가간다',
        bold: true,
        outcomes: [
          feast(35, '빛나는 플랑크톤 떼였어요! 실컷 먹었어요', 30, 8),
          scare(35, '아귀의 미끼였어요! 간신히 도망쳤어요', 10),
          treasure(20, (t) => `반짝이던 건 보물이었어요! ${t}`),
          quiet(10, '다가가니 빛이 스르르 꺼졌어요. 뭐였을까요?'),
        ],
      },
      { label: '피한다', outcomes: careful('수상해서 피했어요', '피해 가는 길에 먹이를 만났어요', (t) => `피해 가다 바닥에서 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'buddy',
    offerChance: BUDDY_OFFER_CHANCE,
    // 같은 구역에 단짝이 될 만한 다른 종 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canBuddy(world, fish),
    prompt: () => '다른 종 물고기 하나가 자꾸 곁을 맴돌아요',
    options: [
      // 단짝이 되는 건 실제로 단짝을 맺는 일이라 결과가 하나
      { label: '같이 다닌다', outcomes: [{ weight: 1, apply: (world, fish) => (makeBuddy(world, fish) ? '' : '어느새 멀리 가 버렸어요') }] },
      {
        label: '혼자 다닌다',
        outcomes: [
          quiet(70, '모른 척 제 갈 길을 갔어요'),
          quiet(20, '그 물고기는 아쉬운 듯 몇 번 돌다 떠났어요'),
          treasure(10, (t) => `그 물고기가 떠난 자리에 뭔가 떨어져 있었어요: ${t}`),
        ],
      },
    ],
  },
  // 아래는 구역마다 하나씩, 그 구역에서만 생기는 사건
  {
    id: 'anemone',
    canOccur: inZone(0),
    prompt: () => '말미잘 숲이 살랑살랑 손짓해요',
    options: [
      {
        label: '파고든다',
        bold: true,
        outcomes: [
          shelter(55, '말미잘 사이에 아늑한 은신처를 찾았어요. 한동안 덜 들켜요', 12),
          tire(25, '말미잘에 쏘여서 따끔! 놀라 뛰쳐나왔어요', 15),
          feast(10, '말미잘 사이에 숨은 먹이를 찾았어요', 25),
          treasure(10, (t) => `말미잘 숲 속에서 찾았어요: ${t}`),
        ],
      },
      { label: '지나친다', outcomes: careful('구경만 하고 지나쳤어요', '말미잘 숲 가장자리에서 먹이를 찾았어요', (t) => `숲 가장자리에서 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'baitball',
    canOccur: inZone(1),
    prompt: () => '멀리서 작은 물고기 떼가 공처럼 소용돌이쳐요',
    options: [
      {
        label: '뛰어든다',
        bold: true,
        outcomes: [
          feast(50, '소용돌이 속에서 실컷 먹었어요!', 45, 5),
          scare(30, '큰 포식자들이 먼저 와 있었어요. 혼쭐나서 빠져나왔어요', 10),
          tire(10, '도착하니 물고기 떼가 흩어져 버렸어요', 5),
          treasure(10, (t) => `소용돌이가 휘젓고 간 바닥에서 찾았어요: ${t}`),
        ],
      },
      { label: '구경만 한다', outcomes: careful('멀찍이서 구경만 했어요', '떼에서 흩어진 작은 물고기를 주워 먹었어요', (t) => `구경하던 자리에서 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'net',
    canOccur: inZone(2),
    prompt: () => '해초 사이에 낡은 그물이 걸려 있어요',
    options: [
      {
        label: '살펴본다',
        bold: true,
        outcomes: [
          feast(40, '그물에 걸려 있던 먹이를 쏙쏙 빼 먹었어요', 40),
          tire(30, '지느러미가 그물에 걸려 한참 허우적댔어요', 20),
          treasure(20, (t) => `그물 사이에 뭔가 끼어 있었어요! ${t}`),
          quiet(10, '텅 빈 그물이었어요. 조용히 빠져나왔어요'),
        ],
      },
      { label: '돌아간다', outcomes: careful('그물을 피해 돌아갔어요', '돌아가는 길에 해초 사이 먹이를 찾았어요', (t) => `돌아가는 길에 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'vent',
    canOccur: inZone(3),
    prompt: () => '절벽 틈에서 따뜻한 물이 솟아올라요',
    options: [
      {
        label: '다가간다',
        bold: true,
        outcomes: [
          { weight: 50, apply: (world, fish) => { applyGrowth(world, fish, 8); return '따뜻한 물가엔 먹이가 가득했어요. 쑥 자랐어요'; } },
          tire(25, '너무 뜨거워서 깜짝 놀라 물러났어요', 10),
          shelter(10, '따뜻한 물이 기분 좋아 한참 쉬었어요. 한동안 덜 들켜요', 8),
          treasure(15, (t) => `솟아오르는 물에 뭔가 떠올랐어요: ${t}`),
        ],
      },
      { label: '멀리 돈다', outcomes: careful('멀찍이 돌아서 갔어요', '돌아가는 길에 먹이를 찾았어요', (t) => `돌아가는 길에 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'whalefall',
    canOccur: inZone(4),
    prompt: () => '바닥에 가라앉은 커다란 고래 뼈를 발견했어요',
    options: [
      {
        label: '다가간다',
        bold: true,
        outcomes: [
          feast(55, '뼈 둘레는 잔칫상이었어요. 배가 터지게 먹었어요', 50),
          scare(25, '먼저 온 포식자와 눈이 마주쳐 줄행랑쳤어요', 10),
          treasure(15, (t) => `뼈 사이에서 찾았어요: ${t}`),
          quiet(5, '뼈 위에서 잠깐 쉬어 갔어요. 고요했어요'),
        ],
      },
      { label: '지나친다', outcomes: careful('으스스해서 지나쳤어요', '지나가다 뼈에서 떨어진 먹이를 먹었어요', (t) => `지나가다 주웠어요: ${t}`) },
    ],
  },
  {
    id: 'current',
    canOccur: inZone(5),
    prompt: () => '협곡 아래로 차가운 물살이 흘러내려요',
    options: [
      {
        label: '물살을 탄다',
        bold: true,
        outcomes: [
          feast(40, '물살 끝에서 아무도 모르는 먹이터를 찾았어요!', 30, 6),
          tire(35, '물살에 휩쓸려 한참 헤맸어요. 지쳤어요', 20),
          treasure(15, (t) => `물살이 데려다준 곳에 보물이 있었어요! ${t}`),
          quiet(10, '물살을 타고 신나게 미끄러졌어요!'),
        ],
      },
      { label: '버틴다', outcomes: careful('물살을 거슬러 제자리를 지켰어요', '물살에 실려 온 먹이를 받아먹었어요', (t) => `물살에 실려 온 걸 붙잡았어요: ${t}`) },
    ],
  },
];

const byId = new Map(CROSSROADS.map((c) => [c.id, c]));

export function getCrossroad(id: string): CrossroadDef | undefined {
  return byId.get(id);
}

/** 깨어 있는 내 물고기에게 가끔 갈림길을 건넨다: 따로 확률이 있는 사건(무리·단짝)을 먼저 보고, 아니면 보통 갈림길 중 하나. 대답 전엔 새 갈림길을 주지 않는다 */
export function maybeOfferCrossroad(ctx: TickContext, fish: Fish): void {
  if (fish.owner !== 'player' || !fish.alive || isEgg(fish) || fish.pendingChoice) return;
  if (!isAwake(ctx, fish)) return;
  const special = CROSSROADS.find((c) => c.offerChance !== undefined && c.canOccur(ctx.world, fish) && chance(ctx.world, c.offerChance));
  const common = () => pick(ctx.world, CROSSROADS.filter((c) => c.offerChance === undefined && c.canOccur(ctx.world, fish)));
  const def = special ?? (chance(ctx.world, OFFER_CHANCE * traitMult(fish, 'crossroad')) ? common() : undefined);
  if (!def) return;
  fish.pendingChoice = def.id;
  logEvent(ctx.world, fish, 'crossroad', { choiceId: def.id });
}

/** 나올 수 있는 결과 중 무게대로 하나를 골라 적용하고 그 문장을 돌려준다 */
function rollOutcome(world: World, fish: Fish, outcomes: readonly Outcome[]): string {
  const ready = outcomes.filter((o) => !o.can || o.can(world, fish));
  const picked = pickWeighted(world, ready, (o) => o.weight);
  return picked ? picked.apply(world, fish) : '';
}

/** 유저가 고른 선택지를 바로 적용하고 결과를 로그에 남긴다. 과감한 선택이면 횟수를 센다 */
export function resolveCrossroad(world: World, fish: Fish, optionIndex: number): void {
  const def = fish.pendingChoice ? getCrossroad(fish.pendingChoice) : undefined;
  const option = def?.options[optionIndex];
  if (!def || !option || !fish.alive) return;
  fish.pendingChoice = null;
  if (option.bold) fish.stats.bolds++;
  const outcome = rollOutcome(world, fish, option.outcomes);
  if (outcome) logEvent(world, fish, 'choice', { choiceId: def.id, outcome, bold: !!option.bold }); // bold: 선택 사진에서 다가간 모습으로
}
