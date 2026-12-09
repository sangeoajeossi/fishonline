// "자리를 비운 동안" 요약 창의 내용을 만든다: 그림일기 머리줄·내레이션 한 줄, 다른 유저 소식, 예보, 물고기별 사건 사진(「~했다」 일기 문장, 앨범에 담기 버튼), 일생 카드, 기다리는 갈림길.
import type { GameSession } from '../game/session';
import { isEgg } from '../sim/body';
import type { Digest, FishDigest } from '../sim/digest';
import type { LogEvent } from '../sim/types';
import { speciesName } from '../sim/species';
import { noticedForecasts } from '../sim/forecasts';
import { forecastClass } from './forecastBanner';
import { buildLifeCard } from './lifeCardView';
import { narrate } from './narration';
import { t } from '../i18n';
import { el } from './overlay';
import { buildPhoto, pinButton, type PhotoSubject } from './photoView';
import { diaryText } from './diary';
import { zoneName } from '../sim/zones';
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
  // 그림일기 머리줄: 오늘 날짜(바다 시각)와 사는 곳
  root.append(el('div', 'diary-head', t(`📖 ${dayLabel(digest.toTick)} · ${zoneName(world.zoneId)}`, `📖 ${dayLabel(digest.toTick)} · ${zoneName(world.zoneId)}`)));
  root.append(el('p', 'narration', narrate(world, digest)));
  root.append(el('p', 'muted', t(
    `${dayLabel(digest.fromTick)} → ${dayLabel(digest.toTick)} (${hours}시간)`,
    `${dayLabel(digest.fromTick)} → ${dayLabel(digest.toTick)} (${hours}h)`,
  )));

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
  if (digest.fish.length === 0) root.append(el('p', '', t('바다는 조용히 흘러갔어요. 특별한 일은 없었어요.', 'The sea drifted by quietly. Nothing special happened.')));
  for (const fd of digest.fish) root.append(fishBlock(session, fd));

  // 대답을 기다리는 갈림길: 오른쪽 목록에서 고르게 안내
  // 갈림길이나 알 낳은 뒤 선택을 기다리는 물고기
  const waiting = world.fish.filter((f) => f.owner === 'player' && f.alive && !isEgg(f) && (f.pendingChoice || f.eggPending || f.unnamed));
  if (waiting.length > 0) {
    const box = el('div', 'digest-waiting');
    box.append(el('h4', '', t('❓ 선택을 기다리는 물고기', '❓ Fish waiting for you')));
    // 이름을 아직 안 지었으면 이름 대신 「새로 태어난 물고기」
    for (const f of waiting) box.append(el('div', '', `${f.unnamed ? t('새로 태어난 물고기', 'Newborn fish') : f.name}: ${f.pendingChoice
      ? pendingPrompt(world, f)
      : f.eggPending
        ? t('알을 낳았어요 — 키울지 바다에 둘지', 'Laid an egg — raise it or leave it in the sea?')
        : t('이름을 지어 주세요', 'Please give me a name')}`));
    box.append(el('div', 'muted small', t('오른쪽 내 물고기 목록에서 골라 주세요', 'Choose in My Fish on the right')));
    root.append(box);
  }
  return root;
}

/** 그림일기 한 칸: 사진 + 시각 + 「~했다」 일기 문장(+ 앨범에 담기). 바다 소식·앨범의 사진 카드(photoView.ts의 buildPhotoCard)와 문장만 다르다 */
function diaryCard(e: LogEvent, me: PhotoSubject, footer: HTMLElement): HTMLElement {
  const card = el('div', `photo-card diary-card ${e.type}`);
  card.append(buildPhoto(e, me));
  const cap = el('div', 'photo-cap diary-line');
  cap.append(el('span', 'time', dayLabel(e.tick)), document.createTextNode(` ${diaryText(e, me)}`));
  card.append(cap, footer);
  return card;
}

function fishBlock(session: GameSession, fd: FishDigest): HTMLElement {
  const world = session.state;
  const ref: PhotoSubject | undefined = findFishRef(world, fd.fishId) ?? world.lifeCards.find((c) => c.fishId === fd.fishId);
  const block = el('div', 'digest-fish');
  const died = fd.highlights.some((e) => e.type === 'eaten');
  if (died) block.classList.add('dead');
  block.append(el('h4', '', ref ? `${ref.name} (${speciesName(ref.speciesId)})` : t('물고기', 'Fish')));

  // 중요한 사건은 사진으로
  if (ref) {
    const grid = el('div', 'photo-grid');
    for (const e of fd.highlights) grid.append(diaryCard(e, ref, pinButton(session, e)));
    block.append(grid);
  }

  // 반복되는 사건은 한 줄로 횟수만
  const parts: string[] = [];
  const huntEntries = Object.entries(fd.hunts);
  if (huntEntries.length > 0) {
    const total = huntEntries.reduce((s, [, n]) => s + n, 0);
    const huntList = huntEntries.map(([id, n]) => `${speciesName(id)} ${n}`).join(', ');
    parts.push(t(`사냥 ${total}번 (${huntList})`, `Hunts ${total} (${huntList})`));
  }
  if (fd.misses > 0) parts.push(t(`놓친 사냥 ${fd.misses}번`, `Missed hunts ${fd.misses}`));
  if (fd.escapes > 0) parts.push(t(`위기 ${fd.escapes}번 넘김`, `Close calls survived ${fd.escapes}`));
  if (fd.dangers > 0) parts.push(t(`포식자 근처 ${fd.dangers}번`, `Near predators ${fd.dangers}`));
  if (parts.length > 0) block.append(el('div', 'muted small', parts.join(' · ')));

  // 이번에 삶을 마쳤으면 일생 카드를 바로 보여 준다
  const card = died ? world.lifeCards.find((c) => c.fishId === fd.fishId) : undefined;
  if (card) block.append(buildLifeCard(card, session));
  return block;
}
