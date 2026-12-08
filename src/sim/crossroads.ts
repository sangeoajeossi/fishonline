// 갈림길 사건: 가끔 내 물고기 앞에 선택이 생기고, 유저가 고르면 결과가 바로 나온다.
// 사건마다 조건·선택지·결과가 달라서 사건 하나를 데이터+함수 묶음으로 둔다.
// 죽음으로 끝나는 결과는 단짝 갈림길의 덫 하나뿐이다(곁을 맴돈 물고기가 나를 노리던 사냥꾼일 때 — 사용자 결정: 단짝은 무조건 성공하면 안 됨).
import { isOn } from '../features';
import { isEgg, refOf } from './body';
import { buddyCandidates, canBuddy, makeBuddy } from './buddies';
import { isAwake, logEvent, type TickContext } from './context';
import { applyGrowth } from './growth';
import { canPrey, catchPrey } from './hunting';
import { chance, pick, pickWeighted, random } from './rng';
import { canJoinSchool, joinSchool } from './schools';
import { getSpecies, speciesName } from './species';
import { traitMult } from './traits';
import { addTreasure, rollTreasure } from './treasures';
import { msg, t, type Msg } from '../i18n';
import type { Fish, FishRefData, World } from './types';
import { getZone } from './zones';

/** 선택 하나를 골랐을 때 나올 수 있는 결과 하나: 뽑힐 무게, 나올 수 있는 조건, 적용하고 로그 문장을 돌려주는 함수 */
export interface Outcome {
  weight: number;
  /** 이 결과가 지금 나올 수 있는지(없으면 늘). 예: 보물 서랍이 꺼져 있으면 보물 결과는 빠짐 */
  can?(world: World, fish: Fish): boolean;
  /** 결과를 적용하고 결과 문장(두 언어 — 기록에 남아 언어를 바꿔도 따라 바뀜)을 돌려준다. 스스로 다른 로그를 남겼으면 null */
  apply(world: World, fish: Fish): Msg | null;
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
  /** 사건에 얽힌 상대를 미리 정한다(질문에 보여 주고 결과에도 씀). 없으면 상대 없는 사건 */
  pickOther?(world: World, fish: Fish): Fish | undefined;
  /** 질문 문장. other = pickOther로 정한 상대(그때의 모습) */
  prompt(zoneName: string, other?: FishRefData): string;
  options: [CrossroadOption, CrossroadOption];
}

/** 깨어 있는 내 물고기에게 한 시간에 보통 갈림길이 생길 확률 */
const OFFER_CHANCE = 0.03;
/** 낄 수 있는 무리가 곁에 있을 때 한 시간에 무리 갈림길이 생길 확률(무리는 눈앞에 있으니 더 자주) */
const SCHOOL_OFFER_CHANCE = 0.12;
/** 단짝이 없을 때 한 시간에 단짝 갈림길이 생길 확률 */
const BUDDY_OFFER_CHANCE = 0.05;
/** 곁을 맴돈 사냥꾼이 나를 덮칠 수 있는 몸 크기 비율(포식자의 보통 사냥과 같음) */
const AMBUSH_PREY_RATIO = 0.6;

/** 갈림길을 건넬 때 정해 둔 상대가 아직 같은 구역에 살아 있으면 그 물고기 */
function offeredOther(world: World, fish: Fish): Fish | undefined {
  return world.fish.find((f) => f.id === fish.crossroadOther && f.alive && f.zoneId === fish.zoneId);
}

/** 곁을 맴돈 물고기가 나를 잡아먹을 수 있는 사냥꾼인지 */
function canAmbush(world: World, fish: Fish): boolean {
  const other = offeredOther(world, fish);
  return !!other && getSpecies(other.speciesId).diet === 'predator' && canPrey(other, fish, AMBUSH_PREY_RATIO);
}

/** 이 구역에서만 생기는 사건의 조건 */
const inZone = (zoneId: number) => (_world: World, fish: Fish) => fish.zoneId === zoneId;

function changeHunger(fish: Fish, amount: number): void {
  fish.hunger = Math.min(100, Math.max(0, fish.hunger + amount));
}

// ── 결과 만들기 도우미: 결과마다 다른 건 무게·문장·수치뿐이라 이걸로 표를 채운다 ──
/** 먹이를 찾음: 배고픔이 줄고(hunger) 조금 자람(grow) */
const feast = (weight: number, text: Msg, hunger: number, grow = 0): Outcome => ({
  weight,
  apply: (world, fish) => { changeHunger(fish, -hunger); if (grow > 0) applyGrowth(world, fish, grow); return text; },
});
/** 혼쭐나서 물러남: 배고픔이 오르고 도망친 횟수가 늘어남(죽지는 않음) */
const scare = (weight: number, text: Msg, hunger: number): Outcome => ({
  weight,
  apply: (_world, fish) => { changeHunger(fish, hunger); fish.stats.escapes++; return text; },
});
/** 고생만 함: 배고픔이 오름 */
const tire = (weight: number, text: Msg, hunger: number): Outcome => ({
  weight,
  apply: (_world, fish) => { changeHunger(fish, hunger); return text; },
});
/** 아무 일 없음 */
const quiet = (weight: number, text: Msg): Outcome => ({ weight, apply: () => text });
/** 한동안 덜 들킴 */
const shelter = (weight: number, text: Msg, hours: number): Outcome => ({
  weight,
  apply: (world, fish) => { fish.safeUntil = Math.max(fish.safeUntil, world.tick + hours); return text; },
});
/** 그 구역 보물을 하나 주움(보물 서랍 기능이 켜져 있을 때만). text = 보물 이름을 받아 문장을 만든다 */
const treasure = (weight: number, text: (name: string) => Msg): Outcome => ({
  weight,
  can: () => isOn('treasures'),
  apply: (world, fish) => {
    const found = rollTreasure(fish.zoneId, () => random(world));
    addTreasure(world, found.id);
    return text(`${found.icon} ${found.name}`);
  },
});

/** 조심하는 쪽 선택의 결과: 대개 조용히 지나가고, 가끔 뜻밖의 먹이나 보물 */
const careful = (text: Msg, foodText: Msg, findText: (name: string) => Msg): Outcome[] => [
  quiet(75, text),
  feast(15, foodText, 15),
  treasure(10, findText),
];

const CROSSROADS: readonly CrossroadDef[] = [
  {
    id: 'cave',
    canOccur: (_world, fish) => getZone(fish.zoneId).cover >= 0.5,
    prompt: (zone) => t(`${zone}에서 어두운 동굴을 발견했어요`, `Found a dark cave in the ${zone}`),
    options: [
      {
        label: t('들어간다', 'Go in'),
        bold: true,
        outcomes: [
          feast(45, msg('동굴 안에서 먹이를 잔뜩 찾았어요!', 'Found loads of food inside the cave!'), 50, 6),
          scare(30, msg('동굴 속 무언가에게 쫓겨 허겁지겁 나왔어요', 'Something in the cave chased it out in a panic'), 15),
          treasure(15, (name) => msg(`동굴 깊은 곳에서 보물을 찾았어요! ${name}`, `Found treasure deep in the cave! ${name}`)),
          shelter(10, msg('동굴이 아늑한 쉼터였어요. 한동안 덜 들켜요', 'The cave made a cozy shelter. Harder to spot for a while'), 12),
        ],
      },
      { label: t('지나친다', 'Pass by'), outcomes: careful(msg('조심스럽게 지나쳤어요', 'Passed by carefully'), msg('동굴 입구에서 흘러나온 먹이를 주워 먹었어요', 'Ate food drifting out of the cave mouth'), (name) => msg(`동굴 앞 모래에서 주웠어요: ${name}`, `Picked up from the sand by the cave: ${name}`)) },
    ],
  },
  {
    id: 'scent',
    canOccur: (_world, fish) => getSpecies(fish.speciesId).diet !== 'plankton',
    prompt: () => t('어디선가 다친 물고기 냄새가 나요', 'There\'s a scent of an injured fish somewhere'),
    options: [
      {
        label: t('쫓아간다', 'Follow it'),
        bold: true,
        outcomes: [
          feast(55, msg('냄새를 따라가 배불리 먹었어요', 'Followed the scent and ate well'), 40),
          tire(25, msg('더 큰 포식자가 먼저 와 있어서 물러났어요', 'A bigger predator got there first. Backed off'), 10),
          tire(10, msg('냄새는 금방 흩어져 버렸어요. 헛걸음했어요', 'The scent faded fast. A wasted trip'), 5),
          treasure(10, (name) => msg(`냄새를 쫓다 뜻밖의 것을 발견했어요: ${name}`, `Found something unexpected on the trail: ${name}`)),
        ],
      },
      { label: t('무시한다', 'Ignore it'), outcomes: careful(msg('냄새를 무시하고 제 갈 길을 갔어요', 'Ignored it and went its own way'), msg('가던 길에 작은 먹이를 찾았어요', 'Found a little food along the way'), (name) => msg(`가던 길에 주웠어요: ${name}`, `Picked up along the way: ${name}`)) },
    ],
  },
  {
    id: 'school',
    offerChance: SCHOOL_OFFER_CHANCE,
    // 같은 구역에 비슷한 크기의 같은 종 다른 유저 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canJoinSchool(world, fish),
    prompt: () => t('같은 종 무리를 만났어요', 'Met a school of its own kind'),
    options: [
      // 무리에 끼는 건 실제로 무리에 들어가는 일이라 결과가 하나
      { label: t('무리에 낀다', 'Join the school'), outcomes: [{ weight: 1, apply: (world, fish) => (joinSchool(world, fish) ? null : msg('무리가 벌써 흩어져 버렸어요', 'The school had already scattered')) }] },
      {
        label: t('혼자 다닌다', 'Stay solo'),
        outcomes: [
          feast(60, msg('혼자 다니며 먹이를 독차지했어요', 'Swam solo and had all the food to itself'), 20),
          quiet(30, msg('혼자서 느긋하게 헤엄쳤어요', 'Had a lazy swim on its own')),
          tire(10, msg('혼자는 좀 쓸쓸했어요. 먹이도 잘 안 보였어요', 'It was a bit lonely. Food was hard to find, too'), 5),
        ],
      },
    ],
  },
  {
    id: 'lure',
    canOccur: (_world, fish) => getZone(fish.zoneId).depth === 'deep',
    prompt: () => t('어둠 속에서 반짝이는 빛이 보여요', 'A light is twinkling in the dark'),
    options: [
      {
        label: t('다가간다', 'Go closer'),
        bold: true,
        outcomes: [
          feast(35, msg('빛나는 플랑크톤 떼였어요! 실컷 먹었어요', 'A swarm of glowing plankton! Ate its fill'), 30, 8),
          scare(35, msg('아귀의 미끼였어요! 간신히 도망쳤어요', 'It was an anglerfish\'s lure! Barely got away'), 10),
          treasure(20, (name) => msg(`반짝이던 건 보물이었어요! ${name}`, `The sparkle was treasure! ${name}`)),
          quiet(10, msg('다가가니 빛이 스르르 꺼졌어요. 뭐였을까요?', 'The light faded as it came closer. What was it?')),
        ],
      },
      { label: t('피한다', 'Avoid it'), outcomes: careful(msg('수상해서 피했어요', 'Looked fishy, so it steered clear'), msg('피해 가는 길에 먹이를 만났어요', 'Found food on the way around'), (name) => msg(`피해 가다 바닥에서 주웠어요: ${name}`, `Picked this up off the floor on the way: ${name}`)) },
    ],
  },
  {
    id: 'buddy',
    offerChance: BUDDY_OFFER_CHANCE,
    // 같은 구역에 단짝이 될 만한 다른 종 물고기가 실제로 있을 때만
    canOccur: (world, fish) => canBuddy(world, fish),
    // 곁을 맴도는 물고기를 미리 정해 종을 보여 준다(사냥하는 물고기면 위험을 알고 고르게)
    pickOther: (world, fish) => pick(world, buddyCandidates(world, fish)),
    prompt: (_zone, other) => {
      if (!other) return t('다른 종 물고기 하나가 자꾸 곁을 맴돌아요', 'A fish of another kind keeps circling nearby');
      const name = speciesName(other.speciesId);
      const hunter = getSpecies(other.speciesId).diet === 'predator';
      return t(`${name} 한 마리가 자꾸 곁을 맴돌아요${hunter ? ' (사냥하는 물고기예요)' : ''}`,
        `${/^[AEIOU]/.test(name) ? 'An' : 'A'} ${name} keeps circling nearby${hunter ? ' (it hunts other fish)' : ''}`);
    },
    options: [
      {
        // 대부분 단짝이 되지만 늘 되는 건 아니다: 그냥 떠나 버리기도 하고, 사냥꾼이면 나를 노리던 것일 수도(덫)
        label: t('같이 다닌다', 'Go together'),
        bold: true,
        outcomes: [
          { weight: 80, can: (world, fish) => !!offeredOther(world, fish), apply: (world, fish) => { const other = offeredOther(world, fish); return other && makeBuddy(world, fish, other) ? null : msg('어느새 멀리 가 버렸어요', 'It had already wandered off'); } },
          {
            weight: 22, // 사냥꾼 상대일 때만: 약 5번에 1번
            can: canAmbush,
            apply: (world, fish) => {
              const other = offeredOther(world, fish);
              if (!other) return null;
              logEvent(world, fish, 'choice', { choiceId: 'buddy', result: msg('곁을 맴돈 건 친해지려던 게 아니라 나를 노리던 거였어요!', 'It wasn\'t looking for a friend. It was hunting!'), bold: true });
              catchPrey(world, other, fish);
              return null;
            },
          },
          { weight: 12, can: (world, fish) => !!offeredOther(world, fish), apply: () => msg('같이 가려 했는데, 금세 흥미를 잃고 떠나 버렸어요', 'Tried to tag along, but it soon lost interest and left') },
          { weight: 1, can: (world, fish) => !offeredOther(world, fish), apply: () => msg('어느새 멀리 가 버렸어요', 'It had already wandered off') },
        ],
      },
      {
        label: t('혼자 다닌다', 'Stay solo'),
        outcomes: [
          quiet(70, msg('모른 척 제 갈 길을 갔어요', 'Pretended not to notice and went its own way')),
          quiet(20, msg('그 물고기는 아쉬운 듯 몇 번 돌다 떠났어요', 'The other fish circled a few more times, then left')),
          treasure(10, (name) => msg(`그 물고기가 떠난 자리에 뭔가 떨어져 있었어요: ${name}`, `Something was left behind where it had been: ${name}`)),
        ],
      },
    ],
  },
  // 아래는 구역마다 하나씩, 그 구역에서만 생기는 사건
  {
    id: 'anemone',
    canOccur: inZone(0),
    prompt: () => t('말미잘 숲이 살랑살랑 손짓해요', 'A field of anemones sways invitingly'),
    options: [
      {
        label: t('파고든다', 'Snuggle in'),
        bold: true,
        outcomes: [
          shelter(55, msg('말미잘 사이에 아늑한 은신처를 찾았어요. 한동안 덜 들켜요', 'Found a cozy hideout among the anemones. Harder to spot for a while'), 12),
          tire(25, msg('말미잘에 쏘여서 따끔! 놀라 뛰쳐나왔어요', 'Ouch, stung by an anemone! Dashed back out'), 15),
          feast(10, msg('말미잘 사이에 숨은 먹이를 찾았어요', 'Found food hidden among the anemones'), 25),
          treasure(10, (name) => msg(`말미잘 숲 속에서 찾았어요: ${name}`, `Found among the anemones: ${name}`)),
        ],
      },
      { label: t('지나친다', 'Pass by'), outcomes: careful(msg('구경만 하고 지나쳤어요', 'Just looked and swam on'), msg('말미잘 숲 가장자리에서 먹이를 찾았어요', 'Found food at the edge of the anemones'), (name) => msg(`숲 가장자리에서 주웠어요: ${name}`, `Picked up at the edge: ${name}`)) },
    ],
  },
  {
    id: 'baitball',
    canOccur: inZone(1),
    prompt: () => t('멀리서 작은 물고기 떼가 공처럼 소용돌이쳐요', 'In the distance, small fish swirl into a ball'),
    options: [
      {
        label: t('뛰어든다', 'Dive in'),
        bold: true,
        outcomes: [
          feast(50, msg('소용돌이 속에서 실컷 먹었어요!', 'Feasted inside the swirl!'), 45, 5),
          scare(30, msg('큰 포식자들이 먼저 와 있었어요. 혼쭐나서 빠져나왔어요', 'Big predators got there first. Fled in a hurry'), 10),
          tire(10, msg('도착하니 물고기 떼가 흩어져 버렸어요', 'By the time it arrived, the ball had scattered'), 5),
          treasure(10, (name) => msg(`소용돌이가 휘젓고 간 바닥에서 찾았어요: ${name}`, `Found on the stirred-up floor: ${name}`)),
        ],
      },
      { label: t('구경만 한다', 'Just watch'), outcomes: careful(msg('멀찍이서 구경만 했어요', 'Watched from a distance'), msg('떼에서 흩어진 작은 물고기를 주워 먹었어요', 'Snapped up a few strays from the ball'), (name) => msg(`구경하던 자리에서 주웠어요: ${name}`, `Picked up while watching: ${name}`)) },
    ],
  },
  {
    id: 'net',
    canOccur: inZone(2),
    prompt: () => t('해초 사이에 낡은 그물이 걸려 있어요', 'An old net is caught in the kelp'),
    options: [
      {
        label: t('살펴본다', 'Take a look'),
        bold: true,
        outcomes: [
          feast(40, msg('그물에 걸려 있던 먹이를 쏙쏙 빼 먹었어요', 'Picked food out of the net, bite by bite'), 40),
          tire(30, msg('지느러미가 그물에 걸려 한참 허우적댔어요', 'Got a fin caught and struggled for a while'), 20),
          treasure(20, (name) => msg(`그물 사이에 뭔가 끼어 있었어요! ${name}`, `Something was stuck in the net! ${name}`)),
          quiet(10, msg('텅 빈 그물이었어요. 조용히 빠져나왔어요', 'Just an empty net. Slipped quietly away')),
        ],
      },
      { label: t('돌아간다', 'Go around'), outcomes: careful(msg('그물을 피해 돌아갔어요', 'Went around the net'), msg('돌아가는 길에 해초 사이 먹이를 찾았어요', 'Found food in the kelp on the way around'), (name) => msg(`돌아가는 길에 주웠어요: ${name}`, `Picked up on the way around: ${name}`)) },
    ],
  },
  {
    id: 'vent',
    canOccur: inZone(3),
    prompt: () => t('절벽 틈에서 따뜻한 물이 솟아올라요', 'Warm water rises from a crack in the cliff'),
    options: [
      {
        label: t('다가간다', 'Go closer'),
        bold: true,
        outcomes: [
          { weight: 50, apply: (world, fish) => { applyGrowth(world, fish, 8); return msg('따뜻한 물가엔 먹이가 가득했어요. 쑥 자랐어요', 'The warm water was full of food. Grew a lot!'); } },
          tire(25, msg('너무 뜨거워서 깜짝 놀라 물러났어요', 'Too hot! Backed off in surprise'), 10),
          shelter(10, msg('따뜻한 물이 기분 좋아 한참 쉬었어요. 한동안 덜 들켜요', 'The warmth felt so nice it rested a long while. Harder to spot for a while'), 8),
          treasure(15, (name) => msg(`솟아오르는 물에 뭔가 떠올랐어요: ${name}`, `Something floated up with the water: ${name}`)),
        ],
      },
      { label: t('멀리 돈다', 'Keep away'), outcomes: careful(msg('멀찍이 돌아서 갔어요', 'Went the long way around'), msg('돌아가는 길에 먹이를 찾았어요', 'Found food on the way around'), (name) => msg(`돌아가는 길에 주웠어요: ${name}`, `Picked up on the way around: ${name}`)) },
    ],
  },
  {
    id: 'whalefall',
    canOccur: inZone(4),
    prompt: () => t('바닥에 가라앉은 커다란 고래 뼈를 발견했어요', 'Found a huge whale skeleton on the sea floor'),
    options: [
      {
        label: t('다가간다', 'Go closer'),
        bold: true,
        outcomes: [
          feast(55, msg('뼈 둘레는 잔칫상이었어요. 배가 터지게 먹었어요', 'The bones were a feast. Ate until stuffed'), 50),
          scare(25, msg('먼저 온 포식자와 눈이 마주쳐 줄행랑쳤어요', 'Locked eyes with a predator already there and bolted'), 10),
          treasure(15, (name) => msg(`뼈 사이에서 찾았어요: ${name}`, `Found among the bones: ${name}`)),
          quiet(5, msg('뼈 위에서 잠깐 쉬어 갔어요. 고요했어요', 'Rested on the bones for a while. So quiet')),
        ],
      },
      { label: t('지나친다', 'Pass by'), outcomes: careful(msg('으스스해서 지나쳤어요', 'Too spooky. Swam on by'), msg('지나가다 뼈에서 떨어진 먹이를 먹었어요', 'Nibbled scraps that drifted off the bones'), (name) => msg(`지나가다 주웠어요: ${name}`, `Picked up in passing: ${name}`)) },
    ],
  },
  {
    id: 'current',
    canOccur: inZone(5),
    prompt: () => t('협곡 아래로 차가운 물살이 흘러내려요', 'A cold current pours down into the canyon'),
    options: [
      {
        label: t('물살을 탄다', 'Ride it'),
        bold: true,
        outcomes: [
          feast(40, msg('물살 끝에서 아무도 모르는 먹이터를 찾았어요!', 'Found a secret feeding spot at the end of the current!'), 30, 6),
          tire(35, msg('물살에 휩쓸려 한참 헤맸어요. 지쳤어요', 'Got swept away and wandered for ages. Exhausted'), 20),
          treasure(15, (name) => msg(`물살이 데려다준 곳에 보물이 있었어요! ${name}`, `The current led to treasure! ${name}`)),
          quiet(10, msg('물살을 타고 신나게 미끄러졌어요!', 'Whee! Slid all the way down the current!')),
        ],
      },
      { label: t('버틴다', 'Hold on'), outcomes: careful(msg('물살을 거슬러 제자리를 지켰어요', 'Held its ground against the current'), msg('물살에 실려 온 먹이를 받아먹었어요', 'Caught food carried by the current'), (name) => msg(`물살에 실려 온 걸 붙잡았어요: ${name}`, `Grabbed something the current brought: ${name}`)) },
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
  const other = def.pickOther?.(ctx.world, fish);
  if (def.pickOther && !other) return;
  fish.pendingChoice = def.id;
  fish.crossroadOther = other?.id;
  logEvent(ctx.world, fish, 'crossroad', { choiceId: def.id, other: other ? refOf(other) : undefined }); // other: 질문·소식에 상대 종을 보여 줌
}

/** 나올 수 있는 결과 중 무게대로 하나를 골라 적용하고 그 문장을 돌려준다 */
function rollOutcome(world: World, fish: Fish, outcomes: readonly Outcome[]): Msg | null {
  const ready = outcomes.filter((o) => !o.can || o.can(world, fish));
  const picked = pickWeighted(world, ready, (o) => o.weight);
  return picked ? picked.apply(world, fish) : null;
}

/** 유저가 고른 선택지를 바로 적용하고 결과를 로그에 남긴다. 과감한 선택이면 횟수를 센다 */
export function resolveCrossroad(world: World, fish: Fish, optionIndex: number): void {
  const def = fish.pendingChoice ? getCrossroad(fish.pendingChoice) : undefined;
  const option = def?.options[optionIndex];
  if (!def || !option || !fish.alive) return;
  fish.pendingChoice = null;
  if (option.bold) fish.stats.bolds++;
  const result = rollOutcome(world, fish, option.outcomes);
  fish.crossroadOther = undefined; // 결과가 상대를 다 썼다
  if (result) logEvent(world, fish, 'choice', { choiceId: def.id, result, bold: !!option.bold }); // bold: 선택 사진에서 다가간 모습으로
}
