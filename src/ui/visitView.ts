// 아쿠아리움을 게임 화면에 띄운다(수조 무대): 내 아쿠아리움(받은 좋아요·건 사진 액자 표시)과, 다른 유저의 아쿠아리움 구경(좋아요 누르기).
import { DEFAULT_TAG_COLOR } from '../game/config';
import type { GameSession } from '../game/session';
import { ownedDecor, tagColor } from '../game/shop';
import { canLike, ownerAquarium } from '../game/social';
import { t } from '../i18n';
import type { AquariumStage } from './aquariumStage';
import { el, toast } from './overlay';
import { buildPhoto } from './photoView';

/** 덧붙인 기능이 아쿠아리움 창에 끼워 넣을 칸(방명록 등). ownerName이 null이면 내 아쿠아리움 */
export type AquariumSection = (session: GameSession, ownerName: string | null) => HTMLElement | null;
const aquariumSections: AquariumSection[] = [];

/** 아쿠아리움 창(내 것·구경)의 수조 아래에 칸을 더한다 */
export function addAquariumSection(section: AquariumSection): void {
  aquariumSections.push(section);
}

function appendSections(wrap: HTMLElement, session: GameSession, ownerName: string | null): void {
  for (const section of aquariumSections) {
    const node = section(session, ownerName);
    if (node) wrap.append(node);
  }
}

/** 아쿠아리움을 띄울 무대(main이 한 번 넣어 줌). 게임 화면(바다 칸)이 그 수조로 바뀌고 「바다로 돌아가기」로 돌아온다 */
let stage: AquariumStage | null = null;
export function useAquariumStage(s: AquariumStage): void {
  stage = s;
}

/** 내 아쿠아리움: 받은 좋아요·건 사진 액자·방명록은 오른쪽 칸에, 수조는 바다 칸에 */
export function openMyAquarium(session: GameSession): void {
  const list = session.state.aquarium;
  const wrap = el('div', 'aq-side-body');
  const likesGot = session.profile.likes;
  const info = list.length > 0
    ? t(`컬렉션 ${list.length}마리, 받은 좋아요 ${likesGot}개`, `Collection: ${list.length} fish · ${likesGot} ${likesGot === 1 ? 'like' : 'likes'} received`)
    : t('아직 데려온 물고기가 없어요. 바다에서 성체까지 키워 보세요.', 'No fish here yet. Raise one to an adult in the sea.');
  wrap.append(el('p', 'muted', info));
  // 벽에 건 사진 액자(앨범에서 고른 것)
  const frames = session.profile.frames;
  if (frames.length > 0) {
    const wall = el('div', 'frame-wall');
    for (const entry of frames) {
      const frame = el('div', 'frame');
      frame.append(buildPhoto(entry.event, entry), el('div', 'small', entry.name));
      wall.append(frame);
    }
    wrap.append(wall);
  } else {
    wrap.append(el('p', 'muted small', t('앨범에서 사진을 액자에 걸면 여기 벽에 걸려 구경꾼이 봐요', 'Frame photos from your Album to hang them here for visitors')));
  }
  appendSections(wrap, session, null);
  stage?.show({
    title: t('내 아쿠아리움', 'My Aquarium'), side: wrap, owner: t('나', 'Me'),
    contents: { fish: list, decor: ownedDecor(session.profile), tagColor: tagColor(session.profile) },
    collectedTicks: list.map((f) => f.collectedTick),
  });
}

/** 다른 유저의 아쿠아리움 구경. 좋아요는 주인마다 바다의 하루에 한 번 */
export function openVisit(session: GameSession, ownerName: string): void {
  const aquarium = ownerAquarium(ownerName);
  const wrap = el('div', 'aq-side-body');
  const row = el('div', 'visit-row');
  let likes = aquarium.likes;
  const count = el('span', 'muted', '');
  const btn = el('button', 'btn primary', t('좋아요', 'Like'));
  const refresh = () => {
    count.textContent = t(`컬렉션 ${aquarium.fish.length}마리, 좋아요 ${likes}`, `Collection: ${aquarium.fish.length} fish · Likes ${likes}`);
    const can = canLike(session.profile, ownerName, session.day);
    btn.disabled = !can;
    btn.textContent = can ? t('좋아요', 'Like') : t('오늘은 눌렀어요', 'Liked today');
  };
  btn.addEventListener('click', () => {
    if (!session.giveLike(ownerName)) return;
    likes++;
    refresh();
    toast(t(`${ownerName}님의 아쿠아리움에 좋아요를 남겼어요`, `Left a like on ${ownerName}'s Aquarium`));
  });
  refresh();
  row.append(count, btn);
  wrap.append(row);
  appendSections(wrap, session, ownerName);
  stage?.show({ title: t(`${ownerName}님의 아쿠아리움`, `${ownerName}'s Aquarium`), side: wrap, owner: ownerName, contents: { fish: aquarium.fish, decor: aquarium.decor, tagColor: DEFAULT_TAG_COLOR } });
}
