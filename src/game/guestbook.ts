// 방명록(기능 9): 구경 간 아쿠아리움에 인사 스티커를 하나 남기고(주인마다 바다의 하루에 한 번),
// 바다의 하루가 지날 때마다 가짜 구경꾼이 내 아쿠아리움·내 물고기를 보고 글을 남긴다. 멀티에선 이 파일이 실제 유저 글로 바뀐다.
import { isOn } from '../features';
import { t } from '../i18n';
import { getLesson } from '../sim/lessons';
import { OWNER_NAMES } from '../sim/names';
import type { World } from '../sim/types';
import { SHOP_ITEMS } from './config';
import type { PlayerMeta } from './save';

/** 남길 수 있는 인사 스티커(자유 글 대신 고른 문장: 멀티에서 나쁜 말 걱정이 없음) */
export const STICKERS: readonly string[] = [
  t('🐟 물고기가 예뻐요', '🐟 Lovely fish'),
  t('🌊 힐링하고 가요', '🌊 So relaxing here'),
  t('✨ 꾸민 거 멋져요', '✨ Great decorating'),
  t('👋 또 놀러 올게요', "👋 I'll visit again"),
];

/** 방명록 글 한 줄 */
export interface GuestNote {
  day: number;
  from: string;
  text: string;
}

/** 방명록에 남겨 두는 글 수 */
const MAX_NOTES = 30;
/** 내가 스티커를 남긴 주인이 다음 날 답글을 남길 확률 */
const REPLY_CHANCE = 0.5;

const pickOne = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** 오늘 이 주인에게 스티커를 남길 수 있는지 */
export function canSticker(meta: PlayerMeta, ownerName: string, day: number): boolean {
  return (meta.stickersGiven ?? {})[ownerName] !== day;
}

/** 스티커를 남긴다. 오늘 이미 남겼으면 false */
export function leaveSticker(meta: PlayerMeta, ownerName: string, day: number): boolean {
  if (!canSticker(meta, ownerName, day)) return false;
  (meta.stickersGiven ??= {})[ownerName] = day;
  return true;
}

/** 구경꾼이 남길 글 후보: 내 아쿠아리움 물고기·장식·액자, 바다에 있는 내 물고기가 배운 재주를 보고 쓴다 */
function noteIdeas(meta: PlayerMeta, world: Readonly<World>): string[] {
  const ideas: string[] = [];
  for (const f of world.aquarium) ideas.push(t(`${f.name} 너무 귀여워요`, `${f.name} is so cute`), t(`${f.name} 다 키우느라 고생 많으셨겠어요`, `Raising ${f.name} must have taken real care`));
  if (meta.owned.some((id) => SHOP_ITEMS.some((i) => i.id === id && i.kind === 'decor'))) {
    ideas.push(
      t('장식 배치 센스 있어요', 'Nice taste in decorations'),
      t('수조 꾸민 거 따라 하고 싶어요', 'I want to copy your aquarium style'),
      t('여기 오면 마음이 편해져요', 'I feel calm whenever I come here'),
      t('보물상자 안에 뭐 들었어요?', "What's inside the treasure chest?"),
      t('수조 분위기 너무 좋아요', 'Love the vibe of this aquarium'),
    );
  }
  if (meta.frames.length > 0) {
    ideas.push(
      t('액자 사진 명장면이네요!', 'That framed photo is a best moment!'),
      t('벽에 건 사진 보고 울컥했어요', 'The photos on the wall got me teary'),
      t('사진 속 그날 이야기 궁금해요', "I'd love to hear the story behind that photo"),
      t('액자 구경하러 또 올게요', "I'll come back to see the frames"),
    );
  }
  for (const f of world.fish) {
    if (f.owner !== 'player' || !f.alive) continue;
    for (const id of f.care?.taught ?? []) {
      const lesson = getLesson(id)?.name ?? '';
      ideas.push(t(`바다에서 ${f.name}의 「${lesson}」 봤어요!`, `Saw ${f.name}'s "${lesson}" in the sea!`));
    }
  }
  return ideas;
}

/** 바다의 하루가 지날 때: 어제 스티커를 남긴 주인의 답글과 구경꾼 글을 쌓고, 새 글 수를 알릴 몫으로 더해 둔다 */
export function runGuestbookDay(meta: PlayerMeta, world: Readonly<World>, day: number): void {
  if (!isOn('guestbook')) return;
  const notes = (meta.guestbook ??= []);
  let added = 0;
  for (const [owner, given] of Object.entries(meta.stickersGiven ?? {})) {
    if (given !== day - 1 || Math.random() >= REPLY_CHANCE) continue;
    notes.push({ day, from: owner, text: t('스티커 고마워요! 저도 구경 왔어요 🐠', 'Thanks for the sticker! Came to visit too 🐠') });
    added++;
  }
  const ideas = noteIdeas(meta, world);
  const visitors = ideas.length === 0 ? 0 : Math.min(3, ideas.length, Math.floor(Math.random() * (1 + ideas.length / 3)) + 1);
  // 같은 날 같은 글이 겹치지 않게 섞어서 앞에서부터 쓴다
  const shuffled = [...ideas].sort(() => Math.random() - 0.5);
  for (let i = 0; i < visitors; i++) {
    notes.push({ day, from: pickOne(OWNER_NAMES), text: shuffled[i] });
    added++;
  }
  if (notes.length > MAX_NOTES) notes.splice(0, notes.length - MAX_NOTES);
  // 날마다 소식을 한 줄씩 쌓지 않고 개수만 모아 둔다(며칠 비웠다 와도 요약 창에 한 줄)
  meta.guestbookUnread = Math.min(MAX_NOTES, (meta.guestbookUnread ?? 0) + added);
}

/** 모아 둔 새 글 수를 소식 한 줄로 꺼내고 비운다. 새 글이 없으면 빈 목록 */
export function takeGuestbookNews(meta: PlayerMeta): string[] {
  const count = meta.guestbookUnread ?? 0;
  meta.guestbookUnread = 0;
  return count > 0 ? [t(`📒 방명록에 새 글 ${count}개가 남았어요 (🐠 아쿠아리움에서 보기)`, `📒 ${count} new ${count === 1 ? 'note' : 'notes'} in your guestbook (see them in 🐠 Aquarium)`)] : [];
}
