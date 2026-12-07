// 도감 창의 내용: 내가 성체까지 키운 종만 열리고, 연 종은 습성·아쿠아리움 수집 여부·키운 색 변이를 보여 준다.
// 종마다 명장면 칸이 있어, 그 종으로 처음 겪은 사건의 사진을 모아 볼 수 있다.
import { sceneSlots } from '../sim/scenes';
import { SPECIES } from '../sim/species';
import type { DexEntry, SpeciesDef, World } from '../sim/types';
import { VARIANT_IDS, VARIANT_NAME } from '../sim/variants';
import { el, openModal } from './overlay';
import { buildPhotoCard } from './photoView';
import { ACTIVE_LABEL, DEPTH_LABEL, DIET_LABEL, RANGE_LABEL } from './text';

/** 그 종의 명장면 창: 채운 칸은 사진, 빈 칸은 이름만 */
function buildScenes(sp: SpeciesDef, entry: DexEntry): HTMLElement {
  const grid = el('div', 'photo-grid');
  for (const slot of sceneSlots(sp.id)) {
    const scene = entry.scenes[slot.id];
    if (scene) {
      const card = buildPhotoCard(scene.event, { name: scene.name, speciesId: sp.id, variant: scene.variant });
      card.prepend(el('div', 'scene-label', `🎞 ${slot.label}`));
      grid.append(card);
    } else {
      const empty = el('div', 'photo-card scene-empty');
      empty.append(el('div', 'scene-label', `🎞 ${slot.label}`), el('div', 'muted small', '아직 겪지 못한 장면이에요'));
      grid.append(empty);
    }
  }
  return grid;
}

export function buildDexContent(world: Readonly<World>): HTMLElement {
  const root = el('div');
  const grown = SPECIES.filter((s) => world.dex[s.id].grown).length;
  const collected = SPECIES.filter((s) => world.dex[s.id].collected).length;
  root.append(el('p', 'muted', `성체까지 키운 종 ${grown}/${SPECIES.length} · 아쿠아리움 수집 ${collected}/${SPECIES.length}`));

  const grid = el('div', 'dex-grid');
  for (const sp of SPECIES) {
    const entry = world.dex[sp.id];
    const card = el('div', `dex-card${entry.grown ? '' : ' unknown'}`);
    const swatch = el('div', 'dex-swatch');
    swatch.style.background = entry.grown ? `#${sp.color.toString(16).padStart(6, '0')}` : '#33475b';
    card.append(swatch, el('b', '', entry.grown ? sp.name : '???'));
    if (entry.grown) {
      card.append(el('div', 'muted small', `${DEPTH_LABEL[sp.depth]} · ${RANGE_LABEL[sp.range]}`));
      card.append(el('div', 'muted small', `${DIET_LABEL[sp.diet]} · ${ACTIVE_LABEL[sp.active]}${sp.schooling ? ' · 무리' : ''} · 최대 ${sp.adultSize}cm`));
      const badges = el('div', 'badges');
      badges.append(el('span', 'badge on', '성체 키움'), el('span', `badge${entry.collected ? ' on' : ''}`, '수집'));
      // 색 변이: 키운 것만 불이 들어온다
      for (const v of VARIANT_IDS) badges.append(el('span', `badge${entry.variants.includes(v) ? ' on' : ''}`, VARIANT_NAME[v]));
      card.append(badges);
    } else {
      card.append(el('div', 'muted small', '성체까지 키우면 열려요'));
    }
    // 명장면: 채운 칸 수와, 사진을 모아 보는 버튼
    const slots = sceneSlots(sp.id);
    const filled = slots.filter((s) => entry.scenes[s.id]).length;
    const scenes = el('button', 'btn small-btn', `🎞 명장면 ${filled}/${slots.length}`);
    scenes.addEventListener('click', () => openModal(`${entry.grown ? sp.name : '???'}의 명장면`, buildScenes(sp, entry)));
    card.append(scenes);
    grid.append(card);
  }
  root.append(grid);
  return root;
}
