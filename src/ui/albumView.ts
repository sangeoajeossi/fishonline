// 앨범 창의 내용: 담아 둔 사진을 최신순으로 보여 주고, 빼거나·아쿠아리움 액자에 걸거나·그림 파일로 저장할 수 있게 한다.
import { albumCapacity, isFramed } from '../game/album';
import { FRAME_MAX } from '../game/config';
import type { GameSession } from '../game/session';
import { t } from '../i18n';
import { el, toast } from './overlay';
import { buildPhotoCard } from './photoView';
import { sharePhoto } from './share';

export function buildAlbumContent(session: GameSession): HTMLElement {
  const root = el('div');
  const render = () => {
    const album = session.profile.album;
    const capacity = albumCapacity(session.profile, Date.now());
    const frameCount = session.profile.frames.length;
    root.replaceChildren(el('p', 'muted', t(
      `사진 ${album.length} / ${capacity}칸 · 「자리를 비운 동안」 창에서 📌으로 담아요 · 🖼 액자 ${frameCount}/${FRAME_MAX}(내 아쿠아리움에 걸려요)`,
      `Photos ${album.length} / ${capacity} · Pin with 📌 in the "While you were away" window · 🖼 Frames ${frameCount}/${FRAME_MAX} (shown in My Aquarium)`,
    )));
    if (album.length === 0) {
      root.append(el('p', '', t('아직 담은 사진이 없어요.', 'No photos yet.')));
      return;
    }
    const grid = el('div', 'photo-grid');
    album.map((entry, index) => ({ entry, index })).reverse().forEach(({ entry, index }) => {
      const remove = el('button', 'btn small-btn ghost', t('빼기', 'Remove'));
      remove.addEventListener('click', () => {
        session.unpinPhoto(index);
        render();
      });
      const framed = isFramed(session.profile, entry.event);
      const frame = el('button', `btn small-btn${framed ? ' primary' : ''}`, framed ? t('🖼 액자에서 내리기', '🖼 Take down') : t('🖼 액자에 걸기', '🖼 Hang in frame'));
      frame.addEventListener('click', () => {
        if (session.toggleFrame(entry) === 'full') toast(t(`액자는 ${FRAME_MAX}개까지 걸 수 있어요. 다른 사진을 먼저 내려 주세요`, `You can hang up to ${FRAME_MAX} frames. Take one down first`));
        render();
      });
      const save = el('button', 'btn small-btn ghost', t('💾 저장', '💾 Save'));
      save.addEventListener('click', () => void sharePhoto(entry.event, entry));
      const buttons = el('div', 'action-row');
      buttons.append(frame, save, remove);
      grid.append(buildPhotoCard(entry.event, entry, buttons));
    });
    root.append(grid);
  };
  render();
  return root;
}
