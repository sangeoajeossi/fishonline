// 포식자가 같은 구역의 물고기를 덮치는 한 번의 사냥을 판정한다.
import { tellEaten, watchKiller } from './aftermath';
import { refOf, sizeOf, stageOf } from './body';
import { areBuddies, buddyDetectMult, endBuddy } from './buddies';
import { isAwake, logEvent, type TickContext } from './context';
import { schoolOf } from './schools';
import { GOALS } from './goals';
import { pick, random } from './rng';
import { getSpecies } from './species';
import type { Fish } from './types';
import { getZone } from './zones';
import { noteNeighbor } from './neighbors';
import { recordLifeCard } from './lifeCards';
import { addRivalry, isRival } from './rivals';
import { traitMult } from './traits';

export type HuntResult = 'noTarget' | 'caught' | 'missed';

/** 사냥 성공 시 줄어드는 배고픔 */
const HUNT_SATIATION = 55;
/** 발견했을 때 기본 포획 확률 */
const BASE_CATCH = 0.4;
/** 숨지 않은 상대를 발견할 확률 */
const BASE_DETECT = 0.45;
/** 보호 기간(safeUntil) 동안 발견 확률 배율 */
const SAFE_DETECT_MULT = 0.4;
/** 무리가 한 마리 늘 때마다 포식자가 헷갈려 포획 확률이 줄어드는 정도(4마리면 약 절반) */
const SCHOOL_CONFUSION = 0.35;
/** 내 물고기가 잡아먹힌 뒤 남은 알·치어가 숨죽이는 시간 */
const GRIEF_SAFE_HOURS = 24;

/** 치어가 깨어 있을 때 최소한으로 숨는 정도(어릴 땐 본능적으로 숨어 다님) */
const FRY_MIN_HIDE = 0.8;
/** 한곳에 머무는 종이 깨어 있을 때 최소한으로 숨는 정도 */
const RESIDENT_MIN_HIDE = 0.75;

/** 이 물고기가 지금 얼마나 숨어 있는지 0~1. 쉬는 중이면 습성대로 다 숨고, 깨어 있으면 목표에 따라 덜 숨는다 */
export function hiddenness(ctx: TickContext, fish: Fish): number {
  const sp = getSpecies(fish.speciesId);
  const zone = getZone(fish.zoneId);
  let exposure = isAwake(ctx, fish) ? GOALS[fish.goal].hide : 1;
  if (stageOf(fish) === 'fry') exposure = Math.max(exposure, FRY_MIN_HIDE);
  if (sp.range === 'resident') exposure = Math.max(exposure, RESIDENT_MIN_HIDE); // 한곳에 사는 종은 늘 집(은신처) 가까이에 있음
  return sp.hideSkill * zone.cover * exposure;
}

/** 포식자가 덮칠 수 있는 상대인지: 다른 종이고, 몸이 포식자의 maxRatio배 이하 */
export function canPrey(predator: Fish, prey: Fish, maxRatio: number): boolean {
  return prey.alive && prey.id !== predator.id && prey.speciesId !== predator.speciesId
    && sizeOf(prey) <= sizeOf(predator) * maxRatio;
}

/** 먹잇감을 잡았다: 죽이고, 양쪽 로그·통계·일생 카드를 남긴다. 잡힌 쪽과 얽힌 단짝·그 뒤 소식도 정리한다 */
function resolveCatch(ctx: TickContext, predator: Fish, target: Fish): void {
  const rival = isRival(predator, target.id) || isRival(target, predator.id);
  target.alive = false;
  (ctx.world.lastHunts ??= []).push({ predatorId: predator.id, preyId: target.id, caught: true }); // 바다 화면 연출용
  predator.hunger = Math.max(0, predator.hunger - HUNT_SATIATION);
  predator.stats.hunts++;
  logEvent(ctx.world, target, 'eaten', { other: refOf(predator), rival });
  logEvent(ctx.world, predator, 'hunted', { other: refOf(target), rival });
  recordLifeCard(ctx.world, target, 'eaten', refOf(predator));
  endBuddy(ctx.world, target, 'eaten'); // 잡힌 물고기가 내 물고기의 단짝이었으면 이별
  tellEaten(ctx.world, target, predator); // 잡힌 물고기가 예전에 내 물고기를 잡아먹은 상대였으면 소식
  watchKiller(ctx.world, target, predator); // 내 물고기가 잡혔으면 잡은 상대를 지켜보기 시작
  if (target.owner === 'other') noteNeighbor(ctx.world, 'eaten', refOf(target), { by: refOf(predator) }); // 이웃 소식(기능 7)
  if (target.owner === 'player') protectYoung(ctx);
}

/** 가족을 잃은 내 알과 치어는 한동안 숨죽여서 덜 들킨다 */
function protectYoung(ctx: TickContext): void {
  for (const f of ctx.world.fish) {
    if (f.owner !== 'player' || !f.alive) continue;
    const stage = stageOf(f);
    if (stage === 'egg' || stage === 'fry') f.safeUntil = Math.max(f.safeUntil, ctx.world.tick + GRIEF_SAFE_HOURS);
  }
}

/**
 * 무리 속 물고기를 덮치면 실제로 잡히는 건 무리 중 아무나 한 마리다(그래서 무리가 클수록 각자는 안전하다).
 * 노린 물고기가 무리가 아니면 그대로 돌려준다.
 */
function pickVictim(ctx: TickContext, predator: Fish, target: Fish, maxRatio: number): Fish {
  const school = schoolOf(ctx.world, target).filter((m) => m.id === target.id || (canPrey(predator, m, maxRatio) && !areBuddies(predator, m)));
  const victim = pick(ctx.world, school) ?? target;
  if (victim.id !== target.id) logEvent(ctx.world, target, 'schoolSaved', { other: refOf(victim), count: school.length });
  return victim;
}

/** 들켰지만 도망쳤다: 쫓긴 쪽엔 위기, 쫓은 쪽(내 물고기)엔 놓친 사냥. 서로 라이벌 횟수가 오른다 */
function resolveEscape(ctx: TickContext, predator: Fish, target: Fish): void {
  target.stats.escapes++;
  (ctx.world.lastHunts ??= []).push({ predatorId: predator.id, preyId: target.id, caught: false }); // 바다 화면 연출용
  const asPrey = addRivalry(ctx.world, target, predator);
  const asHunter = addRivalry(ctx.world, predator, target);
  logEvent(ctx.world, target, 'escaped', { other: refOf(predator), count: asPrey, rival: isRival(target, predator.id) });
  logEvent(ctx.world, predator, 'chaseFailed', { other: refOf(target), count: asHunter, rival: isRival(predator, target.id) });
}

/**
 * 같은 구역에서 먹잇감 하나를 골라 덮친다.
 * 발견 확률은 상대가 숨은 정도(버릇·단짝이면 더 낮음)로, 포획 확률은 속도 차이·무리 크기(클수록 헷갈림)·사냥꾼 버릇으로 정해진다.
 * 무리를 덮치면 잡히는 건 무리 중 한 마리다. 단짝끼리는 서로 노리지 않는다.
 */
export function tryHunt(ctx: TickContext, predator: Fish, maxRatio: number): HuntResult {
  const zoneFish = ctx.fishByZone.get(predator.zoneId) ?? [];
  const target = pick(ctx.world, zoneFish.filter((f) => canPrey(predator, f, maxRatio) && !areBuddies(predator, f)));
  if (!target) return 'noTarget';

  const predSp = getSpecies(predator.speciesId);
  const preySp = getSpecies(target.speciesId);
  const safe = ctx.world.tick < target.safeUntil ? SAFE_DETECT_MULT : 1;
  const detect = BASE_DETECT * (1 - hiddenness(ctx, target)) * safe * traitMult(target, 'detect') * buddyDetectMult(target);
  if (random(ctx.world) >= detect) return 'missed'; // 못 찾음: 상대는 모르고 지나감

  const speedGap = Math.min(0.8, Math.max(0, preySp.speed - predSp.speed * 0.7));
  const schoolSize = schoolOf(ctx.world, target).length;
  const confusion = schoolSize > 1 ? 1 / (1 + SCHOOL_CONFUSION * (schoolSize - 1)) : 1;
  const catchChance = BASE_CATCH * (1 - speedGap) * confusion * traitMult(predator, 'hunt');
  if (random(ctx.world) < catchChance) {
    resolveCatch(ctx, predator, pickVictim(ctx, predator, target, maxRatio));
    return 'caught';
  }
  resolveEscape(ctx, predator, target);
  return 'missed';
}
