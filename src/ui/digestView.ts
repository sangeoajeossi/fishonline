// "자리를 비운 동안" 요약 창의 내용을 만든다: 내레이션 한 줄, 다른 유저 소식, 예보, 물고기별 사건 사진(앨범에 담기 버튼), 일생 카드, 기다리는 갈림길.
import type { GameSession } from '../game/session';
import { isEgg } from '../sim/body';
import type { Digest, FishDigest } from '../sim/digest';
import { getSpecies } from '../sim/species';
import { noticedForecasts } from '../sim/forecasts';
import { forecastClass } from './forecastBanner';
import { buildLifeCard } from './lifeCardView';
import { narrate } from './narration';
import { el } from './overlay';
import { buildPhotoCard, pinButton, type PhotoSubject } from './photoView';
import { dayLabel, findFishRef, forecastDueTick, forecastText, pendingPrompt } from './text';

/** 덧붙인 기능이 요약 창에 끼워 넣을 칸(지켜보는 물고기 소식·마중 등). 없으면 null */
export type DigestSection = (session: GameSession, digest: Digest) => HTMLElement | null;
const digestSections: DigestSection[] = [];

/** 요약 창에 칸을 더한다(예보 아래, 물고기별 사진 위) */
export function addDigestSection(section: DigestSection): void {
  digestSections.push(section);
}

export function buildDigestContent(session: GameSession, digest: Digest, news: string[]): HTMLElement {
  const world = session.state;
  const root = el('div', 'digest');
  const hours = digest.toTick - digest.fromTick;
  root.append(el('p', 'narration', narrate(world, digest)));
  root.append(el('p', 'muted', `${dayLabel(digest.fromTick)} → ${dayLabel(digest.toTick)} (${hours}시간)`));

  // 다른 유저 소식(좋아요·답방·조개 답례)
  if (news.length > 0) {
    const box = el('div', 'digest-news');
    for (const line of news) box.append(el('div', '', line));
    root.append(box);
  }
  // 다가오는·진행 중인 예보
  for (const f of noticedForecasts(world)) root.append(el('div', `${forecastClass(f, world.tick)} digest-forecast`, forecastText(f, world.tick, session.msUntilTick(forecastDueTick(f, world.tick)))));
  for (const section of digestSections) {
    const node = section(session, digest);
    if (node) root.append(node);
  }
  if (digest.fish.length === 0) root.append(el('p', '', '바다는 조용히 흘러갔어요. 특별한 일은 없었어요.'));
  for (const fd of digest.fish) root.append(fishBlock(session, fd));

  // 대답을 기다리는 갈림길: 오른쪽 목록에서 고르게 안내
  // 갈림길이나 알 낳은 뒤 선택을 기다리는 물고기
  const waiting = world.fish.filter((f) => f.owner === 'player' && f.alive && !isEgg(f) && (f.pendingChoice || f.eggPending || f.unnamed));
  if (waiting.length > 0) {
    const box = el('div', 'digest-waiting');
    box.append(el('h4', '', '❓ 선택을 기다리는 물고기'));
    // 이름을 아직 안 지었으면 이름 대신 「새로 태어난 물고기」
    for (const f of waiting) box.append(el('div', '', `${f.unnamed ? '새로 태어난 물고기' : f.name}: ${f.pendingChoice ? pendingPrompt(world, f) : f.eggPending ? '알을 낳았어요 — 키울지 바다에 둘지' : '이름을 지어 주세요'}`));
    box.append(el('div', 'muted small', '오른쪽 내 물고기 목록에서 골라 주세요'));
    root.append(box);
  }
  return root;
}

function fishBlock(session: GameSession, fd: FishDigest): HTMLElement {
  const world = session.state;
  const ref: PhotoSubject | undefined = findFishRef(world, fd.fishId) ?? world.lifeCards.find((c) => c.fishId === fd.fishId);
  const block = el('div', 'digest-fish');
  const died = fd.highlights.some((e) => e.type === 'eaten');
  if (died) block.classList.add('dead');
  block.append(el('h4', '', ref ? `${ref.name} (${getSpecies(ref.speciesId).name})` : '물고기'));

  // 중요한 사건은 사진으로
  if (ref) {
    const grid = el('div', 'photo-grid');
    for (const e of fd.highlights) grid.append(buildPhotoCard(e, ref, pinButton(session, e)));
    block.append(grid);
  }

  // 반복되는 사건은 한 줄로 횟수만
  const parts: string[] = [];
  const huntEntries = Object.entries(fd.hunts);
  if (huntEntries.length > 0) {
    const total = huntEntries.reduce((s, [, n]) => s + n, 0);
    parts.push(`사냥 ${total}번 (${huntEntries.map(([id, n]) => `${getSpecies(id).name} ${n}`).join(', ')})`);
  }
  if (fd.misses > 0) parts.push(`놓친 사냥 ${fd.misses}번`);
  if (fd.escapes > 0) parts.push(`위기 ${fd.escapes}번 넘김`);
  if (fd.dangers > 0) parts.push(`포식자 근처 ${fd.dangers}번`);
  if (parts.length > 0) block.append(el('div', 'muted small', parts.join(' · ')));

  // 이번에 삶을 마쳤으면 일생 카드를 바로 보여 준다
  const card = died ? world.lifeCards.find((c) => c.fishId === fd.fishId) : undefined;
  if (card) block.append(buildLifeCard(card, session));
  return block;
}
