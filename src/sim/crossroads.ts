// 갈림길 사건: 가끔 내 물고기 앞에 선택이 생기고, 유저가 고르면 결과가 바로 나온다.
// 사건마다 조건·선택지·결과가 달라서 사건 하나를 데이터+함수 묶음으로 둔다. 어떤 결과도 죽음으로 끝나지 않는다.
import { isEgg } from './body';
import { canBuddy, makeBuddy } from './buddies';
import { isAwake, logEvent, type TickContext } from './context';
import { applyGrowth } from './growth';
import { chance, pick, random } from './rng';
import { canJoinSchool, joinSchool } from './schools';
import { getSpecies } from './species';
import { traitMult } from './traits';
import type { Fish, World } from './types';
import { getZone } from './zones';

export interface CrossroadOption {
  label: string;
  /** 과감한 선택인지(모험가 버릇의 횟수로 센다) */
  bold?: boolean;
  /** 결과를 적용하고 결과 문장을 돌려준다. 스스로 다른 로그를 남겼으면 빈 문자열 */
  apply(world: World, fish: Fish): string;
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

const CROSSROADS: readonly CrossroadDef[] = [
  {
    id: 'cave',
    canOccur: (_world, fish) => getZone(fish.zoneId).cover >= 0.5,
    prompt: (zone) => `${zone}에서 어두운 동굴을 발견했어요`,
    options: [
      {
        label: '들어간다',
        bold: true,
        apply: (world, fish) => {
          if (random(world) < 0.6) {
            changeHunger(fish, -50);
            applyGrowth(world, fish, 6);
            return '동굴 안에서 먹이를 잔뜩 찾았어요!';
          }
          changeHunger(fish, 15);
          fish.stats.escapes++;
          return '동굴 속 무언가에게 쫓겨 허겁지겁 나왔어요';
        },
      },
      { label: '지나친다', apply: () => '조심스럽게 지나쳤어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.7) {
            changeHunger(fish, -40);
            return '냄새를 따라가 배불리 먹었어요';
          }
          changeHunger(fish, 10);
          return '더 큰 포식자가 먼저 와 있어서 물러났어요';
        },
      },
      { label: '무시한다', apply: () => '냄새를 무시하고 제 갈 길을 갔어요' },
    ],
  },
  {
    id: 'school',
    offerChance: SCHOOL_OFFER_CHANCE,
    // 같은 구역에 비슷한 크기의 같은 종 다른 유저 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canJoinSchool(world, fish),
    prompt: () => '같은 종 무리를 만났어요',
    options: [
      {
        label: '무리에 낀다',
        apply: (world, fish) => (joinSchool(world, fish) ? '' : '무리가 벌써 흩어져 버렸어요'),
      },
      {
        label: '혼자 다닌다',
        apply: (_world, fish) => {
          changeHunger(fish, -20);
          return '혼자 다니며 먹이를 독차지했어요';
        },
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
        apply: (world, fish) => {
          if (random(world) < 0.5) {
            changeHunger(fish, -30);
            applyGrowth(world, fish, 8);
            return '빛나는 플랑크톤 떼였어요! 실컷 먹었어요';
          }
          changeHunger(fish, 10);
          fish.stats.escapes++;
          return '아귀의 미끼였어요! 간신히 도망쳤어요';
        },
      },
      { label: '피한다', apply: () => '수상해서 피했어요' },
    ],
  },
  {
    id: 'buddy',
    offerChance: BUDDY_OFFER_CHANCE,
    // 같은 구역에 단짝이 될 만한 다른 종 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canBuddy(world, fish),
    prompt: () => '다른 종 물고기 하나가 자꾸 곁을 맴돌아요',
    options: [
      { label: '같이 다닌다', apply: (world, fish) => (makeBuddy(world, fish) ? '' : '어느새 멀리 가 버렸어요') },
      { label: '혼자 다닌다', apply: () => '모른 척 제 갈 길을 갔어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.7) {
            fish.safeUntil = Math.max(fish.safeUntil, world.tick + 12);
            return '말미잘 사이에 아늑한 은신처를 찾았어요. 한동안 덜 들켜요';
          }
          changeHunger(fish, 15);
          return '말미잘에 쏘여서 따끔! 놀라 뛰쳐나왔어요';
        },
      },
      { label: '지나친다', apply: () => '구경만 하고 지나쳤어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.6) {
            changeHunger(fish, -45);
            applyGrowth(world, fish, 5);
            return '소용돌이 속에서 실컷 먹었어요!';
          }
          changeHunger(fish, 10);
          fish.stats.escapes++;
          return '큰 포식자들이 먼저 와 있었어요. 혼쭐나서 빠져나왔어요';
        },
      },
      { label: '구경만 한다', apply: () => '멀찍이서 구경만 했어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.55) {
            changeHunger(fish, -40);
            return '그물에 걸려 있던 먹이를 쏙쏙 빼 먹었어요';
          }
          changeHunger(fish, 20);
          return '지느러미가 그물에 걸려 한참 허우적댔어요';
        },
      },
      { label: '돌아간다', apply: () => '그물을 피해 돌아갔어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.65) {
            applyGrowth(world, fish, 8);
            return '따뜻한 물가엔 먹이가 가득했어요. 쑥 자랐어요';
          }
          changeHunger(fish, 10);
          return '너무 뜨거워서 깜짝 놀라 물러났어요';
        },
      },
      { label: '멀리 돈다', apply: () => '멀찍이 돌아서 갔어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.7) {
            changeHunger(fish, -50);
            return '뼈 둘레는 잔칫상이었어요. 배가 터지게 먹었어요';
          }
          changeHunger(fish, 10);
          fish.stats.escapes++;
          return '먼저 온 포식자와 눈이 마주쳐 줄행랑쳤어요';
        },
      },
      { label: '지나친다', apply: () => '으스스해서 지나쳤어요' },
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
        apply: (world, fish) => {
          if (random(world) < 0.5) {
            changeHunger(fish, -30);
            applyGrowth(world, fish, 6);
            return '물살 끝에서 아무도 모르는 먹이터를 찾았어요!';
          }
          changeHunger(fish, 20);
          return '물살에 휩쓸려 한참 헤맸어요. 지쳤어요';
        },
      },
      { label: '버틴다', apply: () => '물살을 거슬러 제자리를 지켰어요' },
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

/** 유저가 고른 선택지를 바로 적용하고 결과를 로그에 남긴다. 과감한 선택이면 횟수를 센다 */
export function resolveCrossroad(world: World, fish: Fish, optionIndex: number): void {
  const def = fish.pendingChoice ? getCrossroad(fish.pendingChoice) : undefined;
  const option = def?.options[optionIndex];
  if (!def || !option || !fish.alive) return;
  fish.pendingChoice = null;
  if (option.bold) fish.stats.bolds++;
  const outcome = option.apply(world, fish);
  if (outcome) logEvent(world, fish, 'choice', { choiceId: def.id, outcome, bold: !!option.bold }); // bold: 선택 사진에서 다가간 모습으로
}
