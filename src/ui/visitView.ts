// 아쿠아리움 창을 띄운다: 내 아쿠아리움(받은 좋아요·건 사진 액자 표시)과, 다른 유저의 아쿠아리움 구경(좋아요 누르기).
import { DEFAULT_TAG_COLOR } from '../game/config';
import type { GameSession } from '../game/session';
import { ownedDecor, tagColor } from '../game/shop';
import { canLike, ownerAquarium } from '../game/social';
import { AquariumView } from './aquariumView';
import { addFullscreenButton } from './fullscreen';
import { el, openModal, toast } from './overlay';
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

/** 내 아쿠아리움 */
export function openMyAquarium(session: GameSession): void {
  const view = new AquariumView();
  const host = el('div', 'aquarium-host');
  addFullscreenButton(host); // 아쿠아리움 ⛶. 창을 닫으면 host가 빠지며 브라우저 전체화면도 풀린다
  const list = session.state.aquarium;
  const wrap = el('div');
  const info = list.length > 0 ? `컬렉션 ${list.length}마리 · ❤ 받은 좋아요 ${session.profile.likes}개` : '아직 데려온 물고기가 없어요. 바다에서 성체까지 키워 보세요.';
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
    wrap.append(el('p', 'muted small', '🖼 📷 앨범에서 사진을 액자에 걸면 여기 벽에 걸려 구경꾼이 봐요'));
  }
  wrap.append(host);
  appendSections(wrap, session, null);
  openModal('내 아쿠아리움', wrap, () => view.close());
  void view.open(host, { fish: list, decor: ownedDecor(session.profile), tagColor: tagColor(session.profile) });
}

/** 다른 유저의 아쿠아리움 구경. 좋아요는 주인마다 바다의 하루에 한 번 */
export function openVisit(session: GameSession, ownerName: string): void {
  const aquarium = ownerAquarium(ownerName);
  const view = new AquariumView();
  const host = el('div', 'aquarium-host');
  addFullscreenButton(host); // 아쿠아리움 ⛶. 창을 닫으면 host가 빠지며 브라우저 전체화면도 풀린다
  const wrap = el('div');
  const row = el('div', 'visit-row');
  let likes = aquarium.likes;
  const count = el('span', 'muted', '');
  const btn = el('button', 'btn primary', '❤ 좋아요');
  const refresh = () => {
    count.textContent = `컬렉션 ${aquarium.fish.length}마리 · ❤ ${likes}`;
    const can = canLike(session.profile, ownerName, session.day);
    btn.disabled = !can;
    btn.textContent = can ? '❤ 좋아요' : '❤ 오늘은 눌렀어요';
  };
  btn.addEventListener('click', () => {
    if (!session.giveLike(ownerName)) return;
    likes++;
    refresh();
    toast(`${ownerName}님의 아쿠아리움에 좋아요를 남겼어요`);
  });
  refresh();
  row.append(count, btn);
  wrap.append(row, host);
  appendSections(wrap, session, ownerName);
  openModal(`${ownerName}님의 아쿠아리움`, wrap, () => view.close());
  void view.open(host, { fish: aquarium.fish, decor: aquarium.decor, tagColor: DEFAULT_TAG_COLOR });
}
