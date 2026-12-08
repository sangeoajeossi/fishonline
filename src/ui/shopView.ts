// 상점 창의 내용: 월 패스·아쿠아리움 장식·이름표 색을 보여 주고 사게 한다. 시험용이라 실제 결제는 하지 않는다.
import { DEFAULT_TAG_COLOR, SHOP_ITEMS, type ShopItem } from '../game/config';
import type { GameSession } from '../game/session';
import { hasPass, owns, passDaysLeft } from '../game/shop';
import { locale, t } from '../i18n';
import { el, toast } from './overlay';
import { josa } from './text';

const won = (n: number) => t(`${n.toLocaleString(locale())}원`, `₩${n.toLocaleString(locale())}`);
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export function buildShopContent(session: GameSession): HTMLElement {
  const root = el('div');
  const render = () => {
    root.replaceChildren(el('p', 'notice', t('🧪 시험용 상점이에요. 누르면 바로 받고, 실제 결제는 되지 않아요.', "🧪 This is a test Shop. Tap to get items right away; you won't be charged.")));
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
    const swatch = el('div', 'tag-swatch', t('이름', 'Name'));
    swatch.style.color = hex(item.color);
    card.append(swatch);
  }
  card.append(el('b', '', item.name), el('div', 'muted small', item.desc));

  const isPass = item.kind === 'pass';
  const owned = !isPass && owns(meta, item.id);
  if (isPass && hasPass(meta, Date.now())) {
    const days = passDaysLeft(meta, Date.now());
    card.append(el('div', 'note', t(`이용 중 · ${days}일 남음`, `Active · ${days} ${days === 1 ? 'day' : 'days'} left`)));
  }
  const btn = el('button', 'btn primary', owned ? t('보유 중', 'Owned') : `${won(item.priceWon)}${isPass && hasPass(meta, Date.now()) ? t(' (30일 연장)', ' (+30 days)') : ''}`);
  btn.disabled = owned;
  btn.addEventListener('click', () => {
    if (!session.buyItem(item.id)) return;
    toast(isPass ? t(`${item.name}를 시작했어요`, `${item.name} started`) : t(`${josa(item.name, '을', '를')} 받았어요`, `Got ${item.name}`));
    rerender();
  });
  card.append(btn);
  return card;
}

/** 가진 이름표 색 중에서 쓸 색을 고른다 */
function tagPicker(session: GameSession, rerender: () => void): HTMLElement {
  const meta = session.profile;
  const box = el('div', 'tag-picker');
  box.append(el('span', 'muted small', t('쓰는 이름표 색', 'Name tag color')));
  const options: { id: string; label: string; color: number }[] = [
    { id: '', label: t('기본', 'Default'), color: DEFAULT_TAG_COLOR },
    ...SHOP_ITEMS.filter((i) => i.kind === 'tag' && owns(meta, i.id)).map((i) => ({ id: i.id, label: i.name.replace(t('이름표: ', 'Name tag: '), ''), color: i.color ?? DEFAULT_TAG_COLOR })),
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
