// 상점 창의 내용: 월 패스·아쿠아리움 장식·이름표 색을 보여 주고 사게 한다. 시험용이라 실제 결제는 하지 않는다.
import { DEFAULT_TAG_COLOR, SHOP_ITEMS, type ShopItem } from '../game/config';
import type { GameSession } from '../game/session';
import { hasPass, owns, passDaysLeft } from '../game/shop';
import { el, toast } from './overlay';
import { josa } from './text';

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export function buildShopContent(session: GameSession): HTMLElement {
  const root = el('div');
  const render = () => {
    root.replaceChildren(el('p', 'notice', '🧪 시험용 상점이에요. 누르면 바로 받고, 실제 결제는 되지 않아요.'));
    const grid = el('div', 'shop-grid');
    for (const item of SHOP_ITEMS) grid.append(itemCard(session, item, render));
    root.append(grid, tagPicker(session, render));
  };
  render();
  return root;
}

function itemCard(session: GameSession, item: ShopItem, rerender: () => void): HTMLElement {
  const meta = session.profile;
  const card = el('div', 'shop-card');
  if (item.color !== undefined) {
    const swatch = el('div', 'tag-swatch', '이름');
    swatch.style.color = hex(item.color);
    card.append(swatch);
  }
  card.append(el('b', '', item.name), el('div', 'muted small', item.desc));

  const isPass = item.kind === 'pass';
  const owned = !isPass && owns(meta, item.id);
  if (isPass && hasPass(meta, Date.now())) card.append(el('div', 'note', `이용 중 · ${passDaysLeft(meta, Date.now())}일 남음`));
  const btn = el('button', 'btn primary', owned ? '보유 중' : `${won(item.priceWon)}${isPass && hasPass(meta, Date.now()) ? ' (30일 연장)' : ''}`);
  btn.disabled = owned;
  btn.addEventListener('click', () => {
    if (!session.buyItem(item.id)) return;
    toast(isPass ? `${item.name}를 시작했어요` : `${josa(item.name, '을', '를')} 받았어요`);
    rerender();
  });
  card.append(btn);
  return card;
}

/** 가진 이름표 색 중에서 쓸 색을 고른다 */
function tagPicker(session: GameSession, rerender: () => void): HTMLElement {
  const meta = session.profile;
  const box = el('div', 'tag-picker');
  box.append(el('span', 'muted small', '쓰는 이름표 색'));
  const options: { id: string; label: string; color: number }[] = [
    { id: '', label: '기본', color: DEFAULT_TAG_COLOR },
    ...SHOP_ITEMS.filter((i) => i.kind === 'tag' && owns(meta, i.id)).map((i) => ({ id: i.id, label: i.name.replace('이름표: ', ''), color: i.color ?? DEFAULT_TAG_COLOR })),
  ];
  for (const opt of options) {
    const chip = el('button', `chip${meta.activeTag === opt.id ? ' on' : ''}`, opt.label);
    if (meta.activeTag !== opt.id) chip.style.color = hex(opt.color);
    chip.addEventListener('click', () => {
      session.selectTag(opt.id);
      rerender();
    });
    box.append(chip);
  }
  return box;
}
