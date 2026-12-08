// 사진과 일생 카드를 그림 파일 한 장으로 만들어 내보낸다: 공유 창을 띄울 수 있는 기기면 공유, 아니면 파일로 저장.
import { t } from '../i18n';
import { speciesName } from '../sim/species';
import type { LifeCard, LogEvent } from '../sim/types';
import { zoneName } from '../sim/zones';
import { buildPhoto, type PhotoSubject } from './photoView';
import { fishCanvas } from './pixel/fishArt';
import { dayLabel, displayName, eventText, fishKind } from './text';

/** 내보내는 그림의 가로 크기(점) */
const OUT_W = 512;
/** 사진을 키우는 배율 */
const PHOTO_SCALE = 4;
/** 사진 아래 글 칸 높이 */
const CAPTION_H = 64;
const BG = '#081a2c';
const INK = '#e6eef5';
const MUTED = '#8ba5bb';
const FONT = "'Pretendard', 'Malgun Gothic', system-ui, sans-serif";

function newCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false; // 픽셀 그림이 흐려지지 않게
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  return [canvas, ctx];
}

/** 오른쪽 아래 게임 이름 */
function stamp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = MUTED;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('FishOnline', w - 12, h - 12);
  ctx.textAlign = 'left';
}

/** 공유 창을 띄우거나(되는 기기) 파일로 저장한다 */
async function deliver(canvas: HTMLCanvasElement, fileName: string, title: string): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const file = new File([blob], fileName, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch {
      // 공유를 취소했거나 막혔으면 파일로 저장한다
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** 사건 사진을 크게 키우고 아래에 설명을 붙여 내보낸다 */
export function sharePhoto(e: LogEvent, subject: PhotoSubject): Promise<void> {
  const photo = buildPhoto(e, subject);
  const [canvas, ctx] = newCanvas(OUT_W, photo.height * PHOTO_SCALE + CAPTION_H);
  ctx.drawImage(photo, 0, 0, photo.width * PHOTO_SCALE, photo.height * PHOTO_SCALE);
  const top = photo.height * PHOTO_SCALE;
  ctx.fillStyle = INK;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`${subject.name} ${eventText(e, subject)}`, 12, top + 26, OUT_W - 24);
  ctx.fillStyle = MUTED;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`${dayLabel(e.tick)} · ${zoneName(e.zoneId ?? 0)}`, 12, top + 48);
  stamp(ctx, canvas.width, canvas.height);
  return deliver(canvas, `fishonline-${subject.name}-${e.tick}.png`, t(`${subject.name}의 한 장면`, `A moment of ${subject.name}`));
}

/** 일생 카드를 그림 한 장으로 내보낸다: 물고기 그림, 이름·종, 끝맺음, 살아온 기록 */
export function shareLifeCard(card: LifeCard): Promise<void> {
  const [canvas, ctx] = newCanvas(OUT_W, 260);
  const fish = fishCanvas(card.speciesId, card.reachedAdult ? 'adult' : 'juvenile', 'none', card.variant);
  const scale = Math.max(1, Math.min(4, Math.floor(150 / fish.width)));
  ctx.drawImage(fish, 24, 30, fish.width * scale, fish.height * scale);

  const x = 200;
  ctx.fillStyle = INK;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText(card.name, x, 48);
  ctx.fillStyle = MUTED;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(`${fishKind(card.speciesId, card.variant)}${card.generation > 1 ? t(` · ${card.generation}대째`, ` · Gen ${card.generation}`) : ''}`, x, 72);

  const hours = card.endTick - card.bornTick;
  const lines = [
    card.ending === 'aquarium'
      ? t('성체가 되어 아쿠아리움으로 왔어요', 'Grew into an adult and came to the Aquarium')
      : t(`${card.eatenBy ? displayName(card.eatenBy) : '누군가'}에게 잡아먹혔어요`, `Was eaten by ${card.eatenBy ? displayName(card.eatenBy) : 'someone'}`),
    t(`${zoneName(card.birthZone)}에서 태어나 ${hours}시간을 살았어요`, `Born in ${zoneName(card.birthZone)}, lived ${hours} ${hours === 1 ? 'hour' : 'hours'}`),
    t(
      `사냥 ${card.stats.hunts}번 · 위기 ${card.stats.escapes}번 넘김${card.stats.eggs > 0 ? ` · 알 ${card.stats.eggs}개` : ''}`,
      `Hunts ${card.stats.hunts} · Escapes ${card.stats.escapes}${card.stats.eggs > 0 ? ` · Eggs ${card.stats.eggs}` : ''}`,
    ),
    ...card.buddies.slice(0, 1).map((b) => t(`단짝 ${displayName(b.ref)}와 ${b.days}일`, `Buddies with ${displayName(b.ref)} for ${b.days} ${b.days === 1 ? 'day' : 'days'}`)),
  ];
  ctx.fillStyle = INK;
  ctx.font = `15px ${FONT}`;
  lines.forEach((line, i) => ctx.fillText(line, x, 108 + i * 26, OUT_W - x - 12));
  ctx.fillStyle = MUTED;
  ctx.fillText(t(`${speciesName(card.speciesId)}의 일생`, `${speciesName(card.speciesId)} life story`), 24, canvas.height - 12);
  stamp(ctx, canvas.width, canvas.height);
  return deliver(canvas, `fishonline-${card.name}-${t('일생', 'life')}.png`, t(`${card.name}의 일생`, `Life of ${card.name}`));
}
