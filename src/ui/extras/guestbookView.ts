// 방명록(기능 9) 화면: 남의 아쿠아리움 구경 창엔 인사 스티커 버튼, 내 아쿠아리움 창엔 구경꾼이 남긴 글 목록.
import { canSticker, STICKERS } from '../../game/guestbook';
import { t } from '../../i18n';
import { el, toast } from '../overlay';
import { addAquariumSection } from '../visitView';

/** 내 방명록에 보여 줄 최근 글 수 */
const SHOW_NOTES = 10;

export function mountGuestbook(): void {
  addAquariumSection((session, ownerName) => {
    const box = el('div', 'guestbook');
    if (ownerName === null) {
      box.append(el('h4', '', t('📒 방명록', '📒 Guestbook')));
      const notes = (session.profile.guestbook ?? []).slice(-SHOW_NOTES).reverse();
      if (notes.length === 0) box.append(el('p', 'muted small', t('아직 비어 있어요. 장식·액자를 놓거나 물고기에게 재주를 가르치면 구경꾼이 글을 남겨요.', 'Empty for now. Add decorations or frames, or teach your fish a trick, and visitors will leave notes.')));
      for (const n of notes) box.append(el('div', 'note-row', t(`${n.day + 1}일차 · ${n.from}: ${n.text}`, `Day ${n.day + 1} · ${n.from}: ${n.text}`)));
      return box;
    }
    box.append(el('span', 'muted small', t('📒 인사 남기기 ', '📒 Say hi ')));
    const buttons = STICKERS.map((text) => {
      const b = el('button', 'chip', text);
      b.addEventListener('click', () => {
        if (!session.leaveSticker(ownerName)) return;
        toast(t(`${ownerName}님 방명록에 「${text}」를 남겼어요`, `Left "${text}" in ${ownerName}'s guestbook`));
        buttons.forEach((x) => { x.disabled = true; });
      });
      return b;
    });
    const can = canSticker(session.profile, ownerName, session.day);
    buttons.forEach((b) => { b.disabled = !can; });
    box.append(...buttons);
    if (!can) box.append(el('span', 'muted small', t(' 오늘은 남겼어요', ' Already said hi today')));
    return box;
  });
}
