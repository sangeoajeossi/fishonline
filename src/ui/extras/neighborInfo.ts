// 다른 유저 물고기의 버릇·재주(기능 1) 화면: 어항에서 다른 유저 물고기를 누르면 아래 줄에 버릇·배운 재주·배우는 중인 과목이 뜬다.
import { el } from '../overlay';
import type { ExtrasDeps } from './deps';
import { neighborTraitsText } from './neighborText';

export function mountNeighborInfo({ infoBar }: ExtrasDeps): void {
  infoBar.addPart((fish) => {
    const text = neighborTraitsText(fish);
    return text ? el('span', 'info-traits', text) : null;
  });
}
