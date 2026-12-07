// 상점: 상품을 사고, 산 것(월 패스·장식·이름표)을 확인하는 일을 맡는다. 시험용이라 실제 결제는 하지 않는다.
import { DEFAULT_TAG_COLOR, PASS_DAYS, SHOP_ITEMS, type ShopItem } from './config';
import type { PlayerMeta } from './save';

const DAY_MS = 24 * 60 * 60 * 1000;

export function findItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function hasPass(meta: PlayerMeta, now: number): boolean {
  return meta.passUntil > now;
}

/** 월 패스가 며칠 남았는지(없으면 0) */
export function passDaysLeft(meta: PlayerMeta, now: number): number {
  return Math.max(0, Math.ceil((meta.passUntil - now) / DAY_MS));
}

export function owns(meta: PlayerMeta, id: string): boolean {
  return meta.owned.includes(id);
}

/** 상품을 산다. 월 패스는 기간을 늘리고, 장식·이름표는 한 번만 살 수 있다. 이름표는 사면 바로 쓴다 */
export function buyItem(meta: PlayerMeta, id: string, now: number): boolean {
  const item = findItem(id);
  if (!item) return false;
  if (item.kind === 'pass') {
    meta.passUntil = Math.max(meta.passUntil, now) + PASS_DAYS * DAY_MS;
    return true;
  }
  if (owns(meta, id)) return false;
  meta.owned.push(id);
  if (item.kind === 'tag') meta.activeTag = id;
  return true;
}

/** 쓸 이름표를 고른다. 빈 문자열이면 기본 색 */
export function selectTag(meta: PlayerMeta, id: string): void {
  if (id === '' || (owns(meta, id) && findItem(id)?.kind === 'tag')) meta.activeTag = id;
}

/** 지금 내 물고기 이름표 색 */
export function tagColor(meta: PlayerMeta): number {
  return findItem(meta.activeTag)?.color ?? DEFAULT_TAG_COLOR;
}

/** 산 아쿠아리움 장식 id */
export function ownedDecor(meta: PlayerMeta): string[] {
  return meta.owned.filter((id) => findItem(id)?.kind === 'decor');
}
