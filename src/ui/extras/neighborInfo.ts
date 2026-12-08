// 다른 유저 물고기의 버릇·재주(기능 1) 화면: 바다 화면에서 다른 유저 물고기를 누르면 정보 창에 버릇·배운 재주·배우는 중인 과목이 뜬다.
import { el } from '../overlay';
import type { ExtrasDeps } from './deps';
import { neighborTraitsText } from './neighborText';

export function mountNeighborInfo({ infoPanel }: ExtrasDeps): void {
  infoPanel.addPart((fish) => {
    const text = neighborTraitsText(fish);
    return text ? el('span', 'info-traits', text) : null;
  });
}
