// 「자리를 비운 동안」 창 맨 위에 띄울 다큐 내레이션 한 줄을 만든다: 그 사이 가장 큰 사건 하나를 골라 문장으로 쓴다.
import { t } from '../i18n';
import type { Digest } from '../sim/digest';
import type { LogEvent, LogType, World } from '../sim/types';
import { isNightAt, zoneName } from '../sim/zones';
import { findFishRef, josa } from './text';

// 구경거리 종류별 문장
const SPECTACLE_LINE: Record<NonNullable<LogEvent['kind']>, (name: string) => string> = {
  pack: (name) => t(`${josa(name, '은', '는')} 낯선 손님들을 지켜보았다.`, `${name} watched the strange visitors.`),
  bloom: (name) => t(`바다가 초록빛으로 끓어올랐다. ${name}에게는 잔칫날이다.`, `The sea bubbled up green. A feast day for ${name}.`),
  whale: (name) => t(`거대한 그림자가 머리 위를 지나갔고, ${josa(name, '은', '는')} 그것을 올려다보았다.`, `A giant shadow passed overhead, and ${name} looked up at it.`),
  glow: (name) => t(`밤바다가 스스로 빛났다. ${josa(name, '은', '는')} 그 빛 속을 헤엄쳤다.`, `The night sea glowed on its own. ${name} swam through the light.`),
};

// 사건 종류별 문장. 앞에 있을수록 먼저 고른다(큰 사건 순)
const LINES: readonly { type: LogType; line(name: string, e: LogEvent): string }[] = [
  { type: 'eaten', line: (name) => t(`${name}의 이야기는 여기서 끝났다. 그래도 바다는 멈추지 않는다.`, `${name}'s story ended here. Still, the sea does not stop.`) },
  { type: 'adult', line: (name) => t(`${josa(name, '이', '가')} 마침내 다 자랐다. 살아남은 자만 닿는 자리다.`, `${name} has finally grown up. Only survivors make it this far.`) },
  { type: 'spectacle', line: (name, e) => SPECTACLE_LINE[e.kind ?? 'bloom'](name) },
  { type: 'buddyLeft', line: (name) => t(`${josa(name, '은', '는')} 다시 혼자가 되었다.`, `${name} was alone again.`) },
  { type: 'buddyJoin', line: (name) => t(`${name}에게 곁을 내주는 친구가 생겼다.`, `${name} found a friend to stay close to.`) },
  { type: 'schoolJoin', line: (name) => t(`${josa(name, '은', '는')} 무리 속으로 들어갔다. 혼자보다 여럿이 안전하다.`, `${name} slipped into the school. Many are safer than one.`) },
  { type: 'laidEgg', line: (name) => t(`${josa(name, '이', '가')} 알을 남겼다. 이야기는 다음 세대로 이어진다.`, `${name} left an egg. The story carries on to the next generation.`) },
  { type: 'hatch', line: (name) => t(`작은 생명 하나가 눈을 떴다. ${name}의 첫날이다.`, `A tiny life opened its eyes. It is ${name}'s first day.`) },
  { type: 'forecastPass', line: (name) => t(`포식자들이 지나갔다. ${josa(name, '은', '는')} 오늘도 살아남았다.`, `The predators passed. ${name} survived another day.`) },
  { type: 'trait', line: (name) => t(`겪은 일은 몸에 남는다. ${josa(name, '은', '는')} 조금 달라졌다.`, `Experience leaves its mark. ${name} has changed a little.`) },
  { type: 'lesson', line: (name) => t(`${josa(name, '은', '는')} 새로운 것을 하나 익혔다. 주인의 마음이 닿은 것이다.`, `${name} learned something new. Its owner's care got through.`) },
  { type: 'found', line: (name) => t(`${josa(name, '은', '는')} 모래 속에서 작은 보물을 찾아냈다.`, `${name} found a small treasure in the sand.`) },
  { type: 'escaped', line: (name) => t(`${josa(name, '은', '는')} 아슬아슬하게 살아남았다. 바다에서 내일은 약속되지 않는다.`, `${name} survived by a whisker. In the sea, tomorrow is never promised.`) },
  { type: 'aftermath', line: (name) => t(`${josa(name, '이', '가')} 떠난 자리에도 바다는 계속된다.`, `${name} is gone, but the sea goes on.`) },
  { type: 'stage', line: (name) => t(`${josa(name, '은', '는')} 어제보다 조금 더 자랐다.`, `${name} grew a little more than yesterday.`) },
];

/** 요약 기간의 내레이션 한 줄: "산호초, 3일째 밤. …" */
export function narrate(world: Readonly<World>, digest: Digest): string {
  const day = Math.floor(digest.toTick / 24) + 1;
  const night = isNightAt(digest.toTick);
  const where = t(`${zoneName(world.zoneId)}, ${day}일째 ${night ? '밤' : '낮'}.`, `${zoneName(world.zoneId)}, day ${day}, ${night ? 'night' : 'daytime'}.`);
  const events = digest.fish.flatMap((fd) => fd.highlights);
  for (const { type, line } of LINES) {
    const e = events.find((x) => x.type === type);
    if (!e) continue;
    const name = findFishRef(world, e.fishId)?.name ?? world.lifeCards.find((c) => c.fishId === e.fishId)?.name ?? t('작은 물고기', 'Little Fish');
    return `${where} ${line(name, e)}`;
  }
  return `${where} ${t('바다는 조용히 흘러갔다.', 'The sea drifted on quietly.')}`;
}
