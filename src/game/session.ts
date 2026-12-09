// 한 유저의 게임 진행을 맡는다: 현실 시간에 맞춰 바다를 돌리고, 유저가 누른 행동을 바다·지갑·앨범·상점에 전하고, 저장한다.
import { buildDigest, type Digest } from '../sim/digest';
import { stepWorld } from '../sim/simulation';
import type { Fish, Goal, LogEvent, World } from '../sim/types';
import {
  addFriend, boostFish, chooseCrossroad, createWorld, feedFish, findEgg, hasPlayerFish, hatchDueEggs, leaveEgg, moveToZone, nameFish, raiseEgg, removeFriend, sendAdultToAquarium, setGoal, suggestName,
} from '../sim/world';
import { pinPhoto, toggleFrame, unpinPhoto, type FrameResult, type PinResult } from './album';
import {
  ATTENDANCE_POINTS, DIGEST_MIN_TICKS, MAX_CATCHUP_TICKS, PASS_ATTENDANCE_MULT, PLAY_POINTS_PER_TICK, PRICE_BOOST,
  PRICE_FEED, PRICE_MOVE, START_POINTS, TICK_MS,
} from './config';
import { clearSave, loadSave, writeSave, type PhotoEntry, type PlayerMeta } from './save';
import { buyItem, hasPass, selectTag } from './shop';
import { giveLike, runSocialDay, sendShell, takeVisitNews } from './social';
import { pet, type PetResult } from './care';
import { toggleFollow, type FollowResult } from './follow';
import { leaveSticker, runGuestbookDay, takeGuestbookNews } from './guestbook';
import { setLesson } from '../sim/lessons';
import { addTreasure } from '../sim/treasures';

type Listener = () => void;
/** 연타 행동을 모았다가 저장하기까지 기다리는 시간(ms) */
const SOON_COMMIT_MS = 600;
/** 요약 창을 띄울 때: 요약과, 그동안 쌓인 다른 유저 소식 */
type DigestListener = (digest: Digest, news: string[]) => void;

function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 바다 시각(tick)이 몇 번째 날인지 */
function seaDay(tick: number): number {
  return Math.floor(tick / 24);
}

function newMeta(world: World): PlayerMeta {
  return {
    points: START_POINTS, lastRealTime: Date.now(), lastSeenTick: world.tick, lastAttendanceDate: '',
    album: [], passUntil: 0, owned: [], activeTag: '', likes: 0, likesGiven: {}, shellsSent: [], shellsPending: [],
    lastSocialDay: seaDay(world.tick), socialNews: [], frames: [], notify: false,
  };
}

export class GameSession {
  private readonly world: World;
  private readonly meta: PlayerMeta;
  private readonly listeners: Listener[] = [];
  private readonly digestListeners: DigestListener[] = [];
  private readonly newsListeners: ((news: string[]) => void)[] = [];
  private timerId = 0;
  private soonTimer = 0;
  private attendanceGiven = 0;

  private constructor(world: World, meta: PlayerMeta) {
    this.world = world;
    this.meta = meta;
  }

  /** 저장이 있으면 불러오고, 없으면 새 바다에서 알 찾기를 한 번 한 채로 시작한다(첫 화면이 비지 않게) */
  static load(): GameSession {
    const save = loadSave();
    if (save) return new GameSession(save.world, save.meta);
    const world = createWorld(Math.floor(Math.random() * 2 ** 31));
    findEgg(world, world.tick); // 새 바다는 지금이 시간 첫머리
    return new GameSession(world, newMeta(world));
  }

  get state(): Readonly<World> { return this.world; }
  /** 바다 밖의 유저 정보(앨범·상점·좋아요). 화면이 읽기만 한다 */
  get profile(): Readonly<PlayerMeta> { return this.meta; }
  get points(): number { return this.meta.points; }
  /** 이번 접속에서 받은 출석 보상(안 받았으면 0) */
  get attendanceReward(): number { return this.attendanceGiven; }
  /** 바다 시각 tick이 될 때까지 남은 현실 시간(ms). 이미 지났으면 0 */
  msUntilTick(tick: number): number {
    return Math.max(0, (tick - this.world.tick) * TICK_MS - (Date.now() - this.meta.lastRealTime));
  }
  /** 다음 1시간까지 진행률 0~1 */
  get hourProgress(): number { return Math.min(1, (Date.now() - this.meta.lastRealTime) / TICK_MS); }
  /** 지금 바다 시각(시간 안의 진행까지 소수로). 1시간보다 짧은 일(알 부화)을 잴 때 쓴다 */
  private get seaNow(): number { return this.world.tick + this.hourProgress; }
  /** 지금 바다가 몇 번째 날인지(좋아요는 하루에 한 번) */
  get day(): number { return seaDay(this.world.tick); }

  onChange(listener: Listener): void { this.listeners.push(listener); }
  /** "자리를 비운 동안" 요약을 보여 줄 때 불린다 */
  onDigest(listener: DigestListener): void { this.digestListeners.push(listener); }
  /** 화면을 보고 있는 동안 다른 유저 소식이 생기면 불린다 */
  onNews(listener: (news: string[]) => void): void { this.newsListeners.push(listener); }

  /** 출석 보상 → 꺼 둔 시간 따라잡기 → 매 순간 시간 확인 시작 */
  start(): void {
    if (this.meta.lastAttendanceDate !== todayString()) {
      this.meta.lastAttendanceDate = todayString();
      this.attendanceGiven = ATTENDANCE_POINTS * (hasPass(this.meta, Date.now()) ? PASS_ATTENDANCE_MULT : 1);
      this.meta.points += this.attendanceGiven;
    }
    this.catchUp(false);
    this.showDigestIfAway();
    this.timerId = window.setInterval(() => this.onTimer(), 250);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.showDigestIfAway();
    });
  }

  stop(): void { window.clearInterval(this.timerId); }

  /** 바다를 ticks시간 돌리고, 바다의 날이 넘어갈 때마다 다른 유저 반응을 계산해 소식으로 쌓는다 */
  private advance(ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      stepWorld(this.world);
      const day = seaDay(this.world.tick);
      if (day <= this.meta.lastSocialDay) continue;
      this.meta.lastSocialDay = day;
      this.meta.socialNews.push(...runSocialDay(this.meta, day, this.world.aquarium.length));
      runGuestbookDay(this.meta, this.world, day); // 방명록(기능 9)
    }
  }

  /** 쌓인 소식을 꺼내 비운다. 구경꾼 수와 방명록 새 글은 며칠치를 한 줄씩으로 합쳐서 */
  private takeNews(): string[] {
    return [...takeVisitNews(this.meta), ...this.meta.socialNews.splice(0), ...takeGuestbookNews(this.meta)]; // 방명록(기능 9)
  }

  /** 현실 시간이 흐른 만큼 바다를 돌린다. 화면을 보고 있었으면 시간당 포인트를 주고 소식을 바로 알린다 */
  private catchUp(watching: boolean): void {
    const now = Date.now();
    let ticks = Math.floor((now - this.meta.lastRealTime) / TICK_MS);
    if (ticks <= 0) return;
    if (ticks > MAX_CATCHUP_TICKS) {
      ticks = MAX_CATCHUP_TICKS;
      this.meta.lastRealTime = now; // 너무 오래 비웠으면 남은 시간은 버린다
    } else {
      this.meta.lastRealTime += ticks * TICK_MS; // 1시간이 안 된 나머지는 다음으로 넘긴다
    }
    this.advance(ticks);
    if (watching) {
      this.meta.points += ticks * PLAY_POINTS_PER_TICK;
      this.meta.lastSeenTick = this.world.tick; // 보고 있었으면 실시간 소식으로 이미 봤다
      const news = this.takeNews();
      if (news.length > 0) for (const l of this.newsListeners) l(news);
    }
    this.commit();
  }

  private onTimer(): void {
    // 탭이 숨겨져 있으면 돌리지 않고 기다린다 → 돌아왔을 때 한꺼번에 따라잡고 요약을 보여 줌
    if (document.visibilityState !== 'visible') return;
    this.catchUp(true); // 시간이 넘어갔을 때만 저장·화면 갱신이 일어난다
    if (hatchDueEggs(this.world, this.seaNow)) this.commit(); // 알은 시간 중간에도 깨어난다(부화 1분)
  }

  private showDigestIfAway(): void {
    this.catchUp(false);
    if (this.world.tick - this.meta.lastSeenTick < DIGEST_MIN_TICKS) {
      this.meta.lastSeenTick = this.world.tick;
      this.commit();
      return;
    }
    this.showDigest(this.meta.lastSeenTick);
  }

  /** fromTick 뒤의 사건을 요약해 요약 창을 띄운다 */
  private showDigest(fromTick: number): void {
    const digest = buildDigest(this.world, fromTick, this.world.tick);
    const news = this.takeNews();
    this.meta.lastSeenTick = this.world.tick;
    this.commit();
    for (const l of this.digestListeners) l(digest, news);
  }

  /** 시험용: 자리를 hours시간 비운 것처럼 바다를 돌리고 요약을 보여 준다 */
  skipHours(hours: number): void {
    const from = this.world.tick;
    this.advance(hours);
    this.showDigest(from);
  }

  /** 포인트가 충분하면 빼고 true */
  private spend(cost: number): boolean {
    if (this.meta.points < cost) return false;
    this.meta.points -= cost;
    return true;
  }

  /** 키우는 물고기(알 포함)가 있는지. 없을 때만 알 찾기를 할 수 있다 */
  get hasFish(): boolean { return hasPlayerFish(this.world); }

  /** 알 찾기(무료): 키우는 물고기가 없으면 아무 구역으로 옮겨 가 알 하나를 찾는다. 찾은 알(없으면 null) */
  findEgg(): Fish | null {
    const egg = findEgg(this.world, this.seaNow);
    if (egg) this.commit();
    return egg;
  }

  feed(fishId: number): boolean {
    if (this.meta.points < PRICE_FEED || !feedFish(this.world, fishId)) return false;
    this.spend(PRICE_FEED);
    this.commit();
    return true;
  }

  boost(fishId: number): boolean {
    if (this.meta.points < PRICE_BOOST || !boostFish(this.world, fishId)) return false;
    this.spend(PRICE_BOOST);
    this.commit();
    return true;
  }

  setGoal(fishId: number, goal: Goal): void {
    setGoal(this.world, fishId, goal);
    this.commit();
  }

  /** 막 태어난 내 물고기 이름을 짓는다. 빈 이름이면 false */
  nameFish(fishId: number, name: string): boolean {
    if (!nameFish(this.world, fishId, name)) return false;
    this.commit();
    return true;
  }

  /** 이름 짓기 칸에 넣어 둘 추천 이름 */
  suggestName(): string { return suggestName(this.world); }

  /** 다 자란 물고기를 아쿠아리움으로 보낸다(그러면 바다에 내 물고기가 없어져 알 찾기를 할 수 있음) */
  sendToAquarium(fishId: number): void {
    sendAdultToAquarium(this.world, fishId);
    this.commit();
  }

  /** 알을 낳은 성체: 엄마는 아쿠아리움으로, 그 알을 키운다 */
  raiseEgg(fishId: number): void {
    raiseEgg(this.world, fishId, this.seaNow);
    this.commit();
  }

  /** 알을 낳은 성체: 알은 바다에 두고 엄마를 계속 키운다 */
  leaveEgg(fishId: number): void {
    leaveEgg(this.world, fishId);
    this.commit();
  }

  /** 이사: 포인트를 내고 내 물고기 전부와 다른 구역으로 옮긴다. 못 가면 false */
  moveZone(zoneId: number): boolean {
    if (this.meta.points < PRICE_MOVE || !moveToZone(this.world, zoneId)) return false;
    this.spend(PRICE_MOVE);
    this.commit();
    return true;
  }

  /** 갈림길 선택. 그 결과로 남은 사건을 돌려준다(없으면 undefined) */
  chooseCrossroad(fishId: number, optionIndex: number): LogEvent | undefined {
    const before = this.world.events.length;
    chooseCrossroad(this.world, fishId, optionIndex);
    const result = this.world.events.slice(before).pop();
    this.commit();
    return result;
  }

  /** 사건 사진을 앨범에 담는다 */
  pinPhoto(event: LogEvent): PinResult {
    const result = pinPhoto(this.meta, this.world, event, Date.now());
    if (result === 'ok') this.commit();
    return result;
  }

  unpinPhoto(index: number): void {
    unpinPhoto(this.meta, index);
    this.commit();
  }

  /** 앨범 사진을 내 아쿠아리움 액자에 걸거나 내린다 */
  toggleFrame(entry: PhotoEntry): FrameResult {
    const result = toggleFrame(this.meta, entry);
    if (result !== 'full') this.commit();
    return result;
  }

  /** 친구를 넣는다(프로토타입: 그 이름의 가짜 친구 물고기가 내 방에 들어온다) */
  addFriend(name: string): boolean {
    if (!addFriend(this.world, name)) return false;
    this.commit();
    return true;
  }

  removeFriend(name: string): void {
    removeFriend(this.world, name);
    this.commit();
  }

  /** 브라우저 알림을 켰는지 적어 둔다 */
  setNotify(on: boolean): void {
    this.meta.notify = on;
    this.commit();
  }

  /** 상점에서 산다(시험용: 실제 결제 없음) */
  buyItem(id: string): boolean {
    if (!buyItem(this.meta, id, Date.now())) return false;
    this.commit();
    return true;
  }

  selectTag(id: string): void {
    selectTag(this.meta, id);
    this.commit();
  }

  /** 다른 유저의 아쿠아리움에 좋아요(주인마다 바다의 하루에 한 번) */
  giveLike(ownerName: string): boolean {
    if (!giveLike(this.meta, ownerName, this.day)) return false;
    this.commit();
    return true;
  }

  /** 일생 카드에 나온 상대의 주인에게 조개를 보낸다 */
  sendShell(key: string, ownerName: string): boolean {
    if (!sendShell(this.meta, key, ownerName)) return false;
    this.commit();
    return true;
  }

  /** 쓰다듬기(기능 3): 어항에서 내 물고기를 누름. 연타해도 부드럽게 저장은 잠시 뒤 한 번에 */
  pet(fishId: number): PetResult | null {
    const result = pet(this.world, fishId);
    if (result) this.commitSoon();
    return result;
  }

  /** 가르치기(기능 2): 배울 과목을 고른다(null이면 쉬기) */
  setLesson(fishId: number, lessonId: string | null): void {
    const fish = this.world.fish.find((f) => f.id === fishId && f.owner === 'player');
    if (fish && setLesson(fish, lessonId)) this.commit();
  }

  /** 반짝이 줍기(기능 4): 보물 하나와 포인트를 받는다. 보물 서랍이 꺼져 있으면 treasureId는 null */
  collectSparkle(treasureId: string | null, points: number): void {
    if (treasureId) addTreasure(this.world, treasureId);
    this.meta.points += points;
    this.commitSoon();
  }

  /** 지켜보기(기능 8): 다른 유저 물고기를 ☆로 찍거나 푼다 */
  toggleFollow(fishId: number): FollowResult {
    const result = toggleFollow(this.world, fishId);
    if (result !== 'full') this.commit();
    return result;
  }

  /** 방명록(기능 9): 구경 간 아쿠아리움에 인사 스티커(주인마다 바다의 하루에 한 번) */
  leaveSticker(ownerName: string): boolean {
    if (!leaveSticker(this.meta, ownerName, this.day)) return false;
    this.commit();
    return true;
  }

  /** 시험용: 포인트를 바로 더한다 */
  addTestPoints(amount: number): void {
    this.meta.points += amount;
    this.commit();
  }

  /** 저장을 지우고 처음부터 */
  reset(): void {
    this.stop();
    clearSave();
  }

  /** 지금 상태를 바로 저장한다(언어를 바꿔 화면을 새로 띄우기 직전 등) */
  saveNow(): void {
    this.commit();
  }

  /** 저장하고 화면에 알린다 */
  private commit(): void {
    window.clearTimeout(this.soonTimer);
    writeSave({ world: this.world, meta: this.meta });
    this.notify();
  }

  /** 연타하는 행동(쓰다듬기·반짝이)은 잠시 모았다가 한 번에 저장·갱신한다 */
  private commitSoon(): void {
    window.clearTimeout(this.soonTimer);
    this.soonTimer = window.setTimeout(() => this.commit(), SOON_COMMIT_MS);
  }

  private notify(): void {
    for (const l of this.listeners) l();
  }
}
