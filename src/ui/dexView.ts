// 도감 창의 내용: 종마다 그림 칸만 늘어놓고(못 연 종은 실루엣 + ???), 누르면 상세 창. 성체까지 키운 종만 열리고, 연 종은 습성·아쿠아리움 수집 여부·키운 색 변이를 보여 준다.
// 종마다 명장면 칸이 있어, 그 종으로 처음 겪은 사건의 사진을 모아 볼 수 있다.
import { sceneSlots } from '../sim/scenes';
import { SPECIES, speciesName } from '../sim/species';
import type { DexEntry, SpeciesDef, World } from '../sim/types';
import { VARIANT_IDS, VARIANT_NAME } from '../sim/variants';
import { t } from '../i18n';
import { el, openModal } from './overlay';
import { buildPhotoCard } from './photoView';
import { fishCanvas, fishSilhouette } from './pixel/fishArt';
import { habitRows } from './text';
import { infoRow } from './fishInfoPanel';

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
      empty.append(el('div', 'scene-label', `🎞 ${slot.label}`), el('div', 'muted small', t('아직 겪지 못한 장면이에요', 'Not seen yet')));
      grid.append(empty);
    }
  }
  return grid;
}

/** 물고기 그림을 상자(boxW×boxH)에 들어가는 가장 큰 정수 배율로 키운 <img>. 캐시된 캔버스를 그대로 붙이면 사진에서 빠지므로 그림으로 복사한다 */
function fishImage(canvas: HTMLCanvasElement, boxW: number, boxH: number, label: string): HTMLImageElement {
  const img = el('img', 'dex-img');
  img.src = canvas.toDataURL();
  img.alt = label;
  const scale = Math.max(1, Math.floor(Math.min(boxW / canvas.width, boxH / canvas.height)));
  img.style.width = `${canvas.width * scale}px`;
  img.style.height = `${canvas.height * scale}px`;
  return img;
}

/** 그 종의 성체 그림(연 종) 또는 실루엣(못 연 종) */
function speciesArt(sp: SpeciesDef, open: boolean): HTMLCanvasElement {
  return open ? fishCanvas(sp.id, 'adult', 'none', '') : fishSilhouette(sp.id);
}

/** 한 종의 상세 창 내용: 큰 그림, 연 종은 습성·크기·배지, 못 연 종은 「???」와 여는 법. 명장면 버튼은 둘 다 */
function buildDetail(sp: SpeciesDef, entry: DexEntry): HTMLElement {
  const root = el('div', 'dex-detail');
  const art = el('div', `dex-detail-art${entry.grown ? '' : ' unknown'}`);
  art.append(fishImage(speciesArt(sp, entry.grown), 220, 120, entry.grown ? speciesName(sp.id) : '???'));
  if (!entry.grown) art.append(el('span', 'dex-qmark', '???'));
  root.append(art);
  if (entry.grown) {
    // 습성: 정보 창과 같은 「항목: 값」 줄
    for (const [label, value] of habitRows(sp.id)) root.append(infoRow(label, value));
    root.append(infoRow(t('크기', 'Size'), t(`최대 ${sp.adultSize}cm`, `Up to ${sp.adultSize}cm`)));
    const badges = el('div', 'badges');
    badges.append(el('span', 'badge on', t('성체 키움', 'Raised')), el('span', `badge${entry.collected ? ' on' : ''}`, t('수집', 'Collected')));
    // 색 변이: 키운 것만 불이 들어온다
    for (const v of VARIANT_IDS) badges.append(el('span', `badge${entry.variants.includes(v) ? ' on' : ''}`, VARIANT_NAME[v]));
    root.append(badges);
  } else {
    root.append(el('div', 'muted small', t('성체까지 키우면 열려요', 'Raise one to adult to unlock')));
  }
  // 명장면: 채운 칸 수와, 사진을 모아 보는 버튼
  const slots = sceneSlots(sp.id);
  const filled = slots.filter((s) => entry.scenes[s.id]).length;
  const scenes = el('button', 'btn small-btn', t(`🎞 명장면 ${filled}/${slots.length}`, `🎞 Best moments ${filled}/${slots.length}`));
  scenes.addEventListener('click', () => openModal(
    t(`${entry.grown ? speciesName(sp.id) : '???'}의 명장면`, `${entry.grown ? speciesName(sp.id) : '???'}: Best moments`),
    buildScenes(sp, entry),
  ));
  root.append(scenes);
  return root;
}

/** 도감: 종마다 그림 칸만 늘어놓는다(못 연 종은 실루엣 + 「???」). 칸을 누르면 상세 창 */
export function buildDexContent(world: Readonly<World>): HTMLElement {
  const root = el('div');
  const grown = SPECIES.filter((s) => world.dex[s.id].grown).length;
  const collected = SPECIES.filter((s) => world.dex[s.id].collected).length;
  root.append(el('p', 'muted', t(
    `성체까지 키운 종 ${grown}/${SPECIES.length} · 아쿠아리움 수집 ${collected}/${SPECIES.length}`,
    `Raised to adult ${grown}/${SPECIES.length} · Collected ${collected}/${SPECIES.length}`,
  )));

  const grid = el('div', 'dex-grid');
  for (const sp of SPECIES) {
    const entry = world.dex[sp.id];
    const name = entry.grown ? speciesName(sp.id) : '???';
    const tile = el('button', `dex-tile${entry.grown ? '' : ' unknown'}`);
    tile.type = 'button';
    tile.title = name;
    tile.setAttribute('aria-label', name);
    tile.append(fishImage(speciesArt(sp, entry.grown), 96, 56, name));
    if (!entry.grown) tile.append(el('span', 'dex-qmark', '???'));
    tile.addEventListener('click', () => openModal(name, buildDetail(sp, entry)));
    grid.append(tile);
  }
  root.append(grid);
  return root;
}
