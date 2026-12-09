// 사건 한 건을 픽셀 사진 한 컷으로 그린다: 그 구역 배경 위에, 사건 종류에 맞게 물고기를 배치한다.
// 사건 종류마다 장면이 달라서 종류별 장면 함수를 표로 고른다.
import { isPinned } from '../game/album';
import type { GameSession } from '../game/session';
import { t } from '../i18n';
import type { ForecastKindId, LogEvent, LogType, Stage, VariantId } from '../sim/types';
import { getZone, isNightAt } from '../sim/zones';
import { el, toast } from './overlay';
import { eggCanvas, fishCanvas, type Outline } from './pixel/fishArt';
import { ART_SIDE, FLOOR_Y, TANK_H, TANK_W, tankArt } from './pixel/tankArt';
import { whaleCanvas } from './pixel/whaleArt';
import { dayLabel, eventText } from './text';

/** 사진 크기(점). 어항 배경의 가운데 아래쪽을 잘라 쓴다 */
const PW = 128;
const PH = 72;
const SRC_X = (TANK_W - PW) / 2 + ART_SIDE; // 배경 캔버스는 왼쪽에 옆 여백(ART_SIDE)이 있다
const SRC_Y = TANK_H - PH;
/** 사진 안에서 모래 바닥 높이 */
const FLOOR = FLOOR_Y - SRC_Y;

/** 사진의 주인공(내 물고기) 이름·종·색 변이 */
export interface PhotoSubject {
  name: string;
  speciesId: string;
  variant: VariantId;
}

interface Scene {
  ctx: CanvasRenderingContext2D;
  e: LogEvent;
  me: HTMLCanvasElement;
  /** 상대 물고기 그림. 없는 사건이면 null */
  other: HTMLCanvasElement | null;
  /** 내 물고기와 같은 종·같은 단계의 테두리 없는 그림(무리 친구용) */
  mate: HTMLCanvasElement;
}

type Grown = Exclude<Stage, 'egg'>;
const grown = (s: Stage | undefined): Grown => (s === undefined || s === 'egg' ? 'fry' : s);

/** 그림을 가운데 기준으로 찍는다. flip이면 왼쪽을 보게 */
function put(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, cx: number, cy: number, flip = false): void {
  const x = Math.round(cx - img.width / 2), y = Math.round(cy - img.height / 2);
  if (!flip) { ctx.drawImage(img, x, y); return; }
  ctx.save();
  ctx.translate(x + img.width, y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** 반짝이: 십자 모양 점 몇 개 */
function sparkles(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
    dot(ctx, x, y, '#fff6a8'); dot(ctx, x - 1, y, '#ffffff'); dot(ctx, x + 1, y, '#ffffff'); dot(ctx, x, y - 1, '#ffffff'); dot(ctx, x, y + 1, '#ffffff');
  }
}

/** 급히 헤엄칠 때 뒤에 남는 물살 선 */
function speedLines(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(Math.round(x - 7), Math.round(y - 3), 6, 1);
  ctx.fillRect(Math.round(x - 10), Math.round(y), 8, 1);
  ctx.fillRect(Math.round(x - 6), Math.round(y + 3), 5, 1);
}

function bubbles(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (let i = 0; i < 5; i++) dot(ctx, x + ((i * 7) % 9) - 4, y - i * 4, 'rgba(230,248,255,0.9)');
}

const solo = (s: Scene) => put(s.ctx, s.me, 64, 36);

/** 포식자가 뒤에서 쫓고 내 물고기는 달아난다 */
const chased = (s: Scene) => {
  if (s.other) put(s.ctx, s.other, 34, 30);
  put(s.ctx, s.me, 98, 42);
  speedLines(s.ctx, 98 - s.me.width / 2, 42);
};

const nearby = (s: Scene) => {
  if (s.other) put(s.ctx, s.other, 32, 26);
  put(s.ctx, s.me, 100, 46);
};

/** 포식자 입 앞에 내 물고기 */
const eaten = (s: Scene) => {
  const ow = s.other?.width ?? 0;
  if (s.other) put(s.ctx, s.other, 54, 34);
  put(s.ctx, s.me, Math.min(PW - s.me.width / 2 - 2, 54 + ow / 2 + s.me.width / 2 - 3), 35);
  bubbles(s.ctx, 54 + ow / 2 + 4, 26);
  s.ctx.fillStyle = 'rgba(255,60,40,0.14)';
  s.ctx.fillRect(0, 0, PW, PH);
};

/** 내 물고기가 쫓는다 */
const chasing = (s: Scene) => {
  put(s.ctx, s.me, 40, 34);
  speedLines(s.ctx, 40 - s.me.width / 2, 34);
  if (s.other) put(s.ctx, s.other, 98, 38);
};

/** 마주 본다 */
const faceOff = (s: Scene) => {
  put(s.ctx, s.me, 40, 38);
  if (s.other) put(s.ctx, s.other, 92, 34, true);
};

const hatch = (s: Scene) => {
  put(s.ctx, eggCanvas(), 64, FLOOR - 3); // 알이 모래에 묻히지 않게 바닥 위에
  put(s.ctx, s.me, 64, FLOOR - 12);
  sparkles(s.ctx, 64, FLOOR - 12, 12);
};

const grew = (s: Scene) => {
  solo(s);
  sparkles(s.ctx, 64, 36, Math.max(14, s.me.width / 2 + 6));
};

const laidEgg = (s: Scene) => {
  put(s.ctx, s.me, 58, 38);
  put(s.ctx, eggCanvas(), 80, FLOOR - 3); // 알이 모래에 묻히지 않게 바닥 위에
  sparkles(s.ctx, 80, FLOOR - 1, 6);
};

/** 같은 종 물고기들 사이에 내 물고기 */
const school = (s: Scene) => {
  const spots = [[-22, -8], [20, -10], [-16, 10], [24, 8], [-36, 2]];
  const n = Math.min(spots.length, Math.max(1, (s.e.count ?? 3) - 1));
  for (let i = 0; i < n; i++) put(s.ctx, s.mate, 64 + spots[i][0], 34 + spots[i][1]);
  put(s.ctx, s.me, 64, 34);
};

/** 무리는 뒤에 흐릿하게 남고 내 물고기만 앞으로 */
const leftSchool = (s: Scene) => {
  s.ctx.globalAlpha = 0.5;
  put(s.ctx, s.mate, 26, 28); put(s.ctx, s.mate, 40, 40);
  s.ctx.globalAlpha = 1;
  put(s.ctx, s.me, 96, 36);
};

/** 포식자 무리가 몰려오고 내 물고기는 아래쪽에 */
const packArrives = (s: Scene) => {
  if (s.other) { put(s.ctx, s.other, 30, 18); put(s.ctx, s.other, 46, 36); }
  put(s.ctx, s.me, 104, FLOOR - 8);
};

/** 포식자 무리가 오른쪽으로 빠져나가고 내 물고기는 무사 */
const packLeaves = (s: Scene) => {
  if (s.other) { put(s.ctx, s.other, PW - 6, 20); put(s.ctx, s.other, PW + 6, 40); }
  put(s.ctx, s.me, 44, 40);
  sparkles(s.ctx, 44, 40, Math.max(12, s.me.width / 2 + 5));
};

const question = (s: Scene) => {
  put(s.ctx, s.me, 52, 38);
  s.ctx.fillStyle = '#ffffff';
  s.ctx.font = 'bold 12px monospace';
  s.ctx.fillText('?', 52 + s.me.width / 2 + 6, 30);
};

/** 작은 하트 */
function heart(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = '#ff7a9a';
  for (const [x, y, w] of [[-2, -2, 2], [1, -2, 2], [-3, -1, 7], [-2, 0, 5], [-1, 1, 3], [0, 2, 1]]) ctx.fillRect(Math.round(cx + x), Math.round(cy + y), w, 1);
}

/** 사진 전체에 점을 흩뿌린다(자리는 사건 시각으로 정해 늘 같은 사진이 되게) */
function scatter(ctx: CanvasRenderingContext2D, seed: number, count: number, color: string): void {
  for (let i = 0; i < count; i++) dot(ctx, (seed * 37 + i * 53) % PW, (seed * 11 + i * 29) % (FLOOR - 2), color);
}

/** 단짝과 나란히, 사이에 하트 */
const together = (s: Scene) => {
  put(s.ctx, s.me, 46, 42);
  if (s.other) put(s.ctx, s.other, 86, 32);
  heart(s.ctx, 66, 20);
};

/** 단짝은 흐릿하게 멀어지고 내 물고기만 남는다 */
const buddyGone = (s: Scene) => {
  s.ctx.globalAlpha = 0.4;
  if (s.other) put(s.ctx, s.other, 104, 22);
  s.ctx.globalAlpha = 1;
  put(s.ctx, s.me, 42, 44, true);
};

/** 내 물고기 없이 상대만(그 뒤 소식) */
const otherOnly = (s: Scene) => {
  if (s.other) put(s.ctx, s.other, 64, 36);
};

// 구경거리 종류 → 장면
const SPECTACLE_SCENES: Record<ForecastKindId, (s: Scene) => void> = {
  pack: (s) => solo(s),
  // 초록 플랑크톤이 가득한 물속
  bloom: (s) => {
    scatter(s.ctx, s.e.tick, 90, '#c6f59a');
    solo(s);
    sparkles(s.ctx, 64, 36, Math.max(14, s.me.width / 2 + 6));
  },
  // 머리 위로 지나가는 커다란 고래상어와 아래의 작은 내 물고기
  whale: (s) => {
    put(s.ctx, whaleCanvas(), 70, 24);
    put(s.ctx, s.me, 30, FLOOR - 10);
  },
  // 야광 점은 밤 어둡기를 입힌 뒤에 찍는다(AFTER_DARK)
  glow: (s) => solo(s),
};

/** 밤 어둡기를 입힌 뒤에 덧그릴 것(어둠 속에서 빛나야 하는 것) */
const AFTER_DARK: Partial<Record<ForecastKindId, (ctx: CanvasRenderingContext2D, e: LogEvent) => void>> = {
  glow: (ctx, e) => {
    scatter(ctx, e.tick, 70, '#7df9ff');
    scatter(ctx, e.tick + 5, 30, '#e6ffff');
  },
};

const spectacle = (s: Scene) => SPECTACLE_SCENES[s.e.kind ?? 'bloom'](s);

/** 보물을 주웠다(기능 5): 바닥 가까이 내 물고기와 모래 위 반짝임 */
const found = (s: Scene) => {
  put(s.ctx, s.me, 58, FLOOR - 14);
  sparkles(s.ctx, 86, FLOOR - 1, 5);
  dot(s.ctx, 86, FLOOR - 1, '#fff6a8');
};

// ── 갈림길 선택 사진: 갈림길마다 오른쪽에 소품을 그리고, 과감하게 골랐으면 내 물고기를 소품 바로 앞에(소품 쪽을 보게),
// 아니면 왼쪽 멀리서 돌아선 모습으로 그린다. 갈림길 id → 소품 그리기 ──
const PROP_X = 102;

/** 갈림길 소품 없이 쓰는 이름 모를 물고기 실루엣(단짝 후보 등) */
function ghostFish(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(cx - 5, cy - 2, 9, 5);
  ctx.fillRect(cx - 4, cy - 3, 6, 7);
  ctx.fillRect(cx + 4, cy - 1, 1, 3);
  ctx.fillRect(cx - 8, cy - 3, 3, 2);
  ctx.fillRect(cx - 8, cy + 2, 3, 2);
  dot(ctx, cx + 2, cy - 1, '#0b1a2a');
}

const CHOICE_PROPS: Record<string, (s: Scene) => void> = {
  // 어두운 동굴 입구
  cave: ({ ctx }) => {
    ctx.fillStyle = '#2c3a48';
    ctx.beginPath(); ctx.ellipse(PROP_X, FLOOR, 22, 20, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#04080f';
    ctx.beginPath(); ctx.ellipse(PROP_X, FLOOR, 15, 14, 0, Math.PI, 0); ctx.fill();
  },
  // 오른쪽에서 흘러오는 다친 물고기 냄새 줄기
  scent: ({ ctx }) => {
    for (let line = 0; line < 2; line++) {
      for (let i = 0; i < 14; i++) dot(ctx, 126 - i * 3, 28 + line * 10 + Math.sin(i * 0.9 + line) * 3, 'rgba(255,130,130,0.85)');
    }
  },
  // 같은 종 무리
  school: (s) => {
    for (const [x, y] of [[98, 26], [112, 33], [99, 42], [114, 47]] as const) put(s.ctx, s.mate, x, y);
  },
  // 어둠 속에서 흔들리는 빛(아귀의 미끼)
  lure: ({ ctx }) => {
    ctx.fillStyle = 'rgba(0,0,10,0.55)'; // 어둠 속 장면이라 사진 전체를 어둡게
    ctx.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 10; i++) dot(ctx, PROP_X + 10 - i, 30 - Math.round(Math.sin(i / 3) * 4) - i, 'rgba(150,150,170,0.8)');
    ctx.fillStyle = 'rgba(255,248,170,0.25)'; ctx.fillRect(PROP_X - 4, 26, 9, 9);
    ctx.fillStyle = 'rgba(255,248,170,0.6)'; ctx.fillRect(PROP_X - 2, 28, 5, 5);
    dot(ctx, PROP_X, 30, '#ffffff');
  },
  // 곁을 맴도는 다른 종 물고기
  buddy: ({ ctx }) => {
    ghostFish(ctx, PROP_X, 34, '#8fb8d8');
    sparkles(ctx, PROP_X, 34, 9);
  },
  // 살랑이는 말미잘 숲
  anemone: ({ ctx }) => {
    for (let j = 0; j < 7; j++) {
      const x0 = 88 + j * 5;
      for (let k = 0; k < 12; k++) dot(ctx, x0 + Math.round(Math.sin(k * 0.6 + j) * 1.5), FLOOR - 1 - k * 1.5, j % 2 ? '#ff7fb0' : '#ffb3d1');
    }
  },
  // 공처럼 소용돌이치는 작은 물고기 떼
  baitball: ({ ctx }) => {
    for (let i = 0; i < 36; i++) {
      const a = i * 0.7, r = 6 + ((i * 7) % 7);
      dot(ctx, PROP_X + Math.cos(a) * r, 30 + Math.sin(a) * r * 0.8, i % 3 ? '#cfe3f0' : '#ffffff');
    }
  },
  // 해초 사이 낡은 그물
  net: ({ ctx }) => {
    ctx.fillStyle = 'rgba(210,198,150,0.75)';
    for (let x = 86; x < PW; x += 6) ctx.fillRect(x, 10, 1, FLOOR - 10);
    for (let y = 12; y < FLOOR; y += 6) ctx.fillRect(86, y, PW - 86, 1);
  },
  // 절벽 틈에서 솟는 따뜻한 물
  vent: ({ ctx }) => {
    ctx.fillStyle = '#2a2f36'; ctx.fillRect(PROP_X - 5, FLOOR - 10, 10, 10);
    ctx.fillStyle = '#ff9a4a'; ctx.fillRect(PROP_X - 2, FLOOR - 11, 4, 1);
    bubbles(ctx, PROP_X, FLOOR - 14);
    bubbles(ctx, PROP_X + 3, FLOOR - 24);
  },
  // 바닥의 커다란 고래 뼈
  whalefall: ({ ctx }) => {
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(84, FLOOR - 3, 40, 2);
    for (let i = 0; i < 6; i++) ctx.fillRect(87 + i * 7, FLOOR - 13 + Math.abs(i - 2.5), 2, 11 - Math.abs(i - 2.5));
  },
  // 협곡 아래로 흘러내리는 차가운 물살
  current: ({ ctx }) => {
    ctx.fillStyle = 'rgba(200,240,255,0.6)';
    for (let i = 0; i < 9; i++) ctx.fillRect(84 + ((i * 13) % 30), 8 + i * 6, 10 + (i % 3) * 5, 1);
  },
};

/** 갈림길 선택 장면: 소품 + 다가간(과감) / 돌아선(조심) 내 물고기. 표에 없는 갈림길이면 혼자 있는 모습 */
const choice = (s: Scene) => {
  const prop = CHOICE_PROPS[s.e.choiceId ?? ''];
  if (!prop) { solo(s); return; }
  prop(s);
  if (s.e.bold) put(s.ctx, s.me, 74, 38);
  else put(s.ctx, s.me, 30, 40, true);
};

// 사건 종류 → 장면
const SCENES: Record<LogType, (s: Scene) => void> = {
  hatch, stage: grew, adult: grew, eaten, escaped: chased, hunted: chasing, chaseFailed: chasing, rival: faceOff, firstMeet: faceOff,
  dangerNear: nearby, laidEgg, moved: solo, crossroad: question, choice, forecastArrive: packArrives, forecastPass: packLeaves,
  schoolJoin: school, schoolLeft: leftSchool, schoolSaved: school,
  trait: grew, buddyJoin: together, buddyDay: together, buddyLeft: buddyGone, aftermath: otherOnly, spectacle,
  lesson: grew, found, play: together,
};

/** 사건을 사진 한 컷으로 그린다 */
export function buildPhoto(e: LogEvent, subject: PhotoSubject): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = PH;
  canvas.className = 'photo';
  const ctx = canvas.getContext('2d')!;
  const zoneId = e.zoneId ?? 0;
  const art = tankArt(zoneId);
  ctx.drawImage(art.canvas, SRC_X, SRC_Y, PW, PH, 0, 0, PW, PH);
  if (art.swayCanvas) ctx.drawImage(art.swayCanvas, SRC_X, SRC_Y, PW, PH, 0, 0, PW, PH);

  const stage = grown(e.myStage);
  const otherOutline: Outline = e.rival ? 'rival' : e.other?.owner === 'player' ? 'mine' : 'none';
  SCENES[e.type]({
    ctx, e,
    me: fishCanvas(subject.speciesId, stage, 'mine', e.myVariant ?? subject.variant),
    other: e.other ? fishCanvas(e.other.speciesId, grown(e.other.stage), otherOutline, e.other.variant) : null,
    mate: fishCanvas(subject.speciesId, stage, 'none', ''),
  });

  // 밤에 일어난 일이면 어둡게, 깊은 바다는 조금 더
  const dark = (isNightAt(e.tick) ? 0.38 : 0) + (getZone(zoneId).depth === 'deep' ? 0.1 : 0);
  if (dark > 0) { ctx.fillStyle = `rgba(0,6,20,${dark})`; ctx.fillRect(0, 0, PW, PH); }
  if (e.kind) AFTER_DARK[e.kind]?.(ctx, e);
  return canvas;
}

/** 사진 아래 「앨범에 담기」 버튼. 담으면 "담았어요"로 바뀐다(요약 창·갈림길 선택 사진이 같이 씀) */
export function pinButton(session: GameSession, e: LogEvent): HTMLElement {
  const btn = el('button', 'btn small-btn', t('📌 앨범에 담기', '📌 Save to Album'));
  const markDone = () => { btn.textContent = t('✔ 앨범에 담았어요', '✔ Saved to Album'); btn.disabled = true; };
  if (isPinned(session.profile, e)) markDone();
  btn.addEventListener('click', () => {
    const result = session.pinPhoto(e);
    if (result === 'full') toast(t('앨범이 가득 찼어요. 📷 앨범에서 사진을 빼거나 월 패스로 칸을 늘려요', 'Your Album is full. Remove a photo in 📷 Album, or get more space with the monthly pass'));
    else markDone();
  });
  return btn;
}

/** 사진 + 설명 한 줄(+ 아래에 붙일 버튼) 카드 */
export function buildPhotoCard(e: LogEvent, subject: PhotoSubject, footer?: HTMLElement): HTMLElement {
  const card = el('div', `photo-card ${e.type}`);
  card.append(buildPhoto(e, subject));
  const cap = el('div', 'photo-cap');
  cap.append(el('span', 'time', dayLabel(e.tick)), el('b', '', ` ${subject.name} `), document.createTextNode(eventText(e, subject)));
  card.append(cap);
  if (footer) card.append(footer);
  return card;
}
