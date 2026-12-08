// 다른 유저 물고기의 버릇·재주(기능 1) 화면: 바다 화면에서 다른 유저 물고기를 누르면 정보 창에 버릇·배운 재주·배우는 중인 과목이 「항목: 값」 줄로 뜬다.
import { t } from '../../i18n';
import { getLesson } from '../../sim/lessons';
import { getTrait } from '../../sim/traits';
import { infoRow } from '../fishInfoPanel';
import { el } from '../overlay';
import type { ExtrasDeps } from './deps';

export function mountNeighborInfo({ infoPanel }: ExtrasDeps): void {
  infoPanel.addPart((fish) => {
    const rows: HTMLElement[] = [];
    const traits = fish.traits.map((id) => getTrait(id)?.name).filter(Boolean);
    if (traits.length > 0) rows.push(infoRow(t('버릇', 'Quirks'), traits.join(', ')));
    const taught = (fish.care?.taught ?? []).map((id) => getLesson(id)?.name).filter(Boolean);
    if (taught.length > 0) rows.push(infoRow(t('재주', 'Tricks'), taught.join(', ')));
    const lesson = fish.care?.lesson ? getLesson(fish.care.lesson) : undefined;
    if (lesson) rows.push(infoRow(t('배우는 중', 'Learning'), `${lesson.name} ${Math.round(fish.care?.progress[lesson.id] ?? 0)}%`));
    if (rows.length === 0) return null;
    const box = el('div', 'info-rows');
    box.append(...rows);
    return box;
  });
}
