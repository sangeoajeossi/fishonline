// 물고기 정보 창: 바다 화면에서 다른 유저의 물고기를 누르면 PC는 오른쪽에서, 폰은 아래에서 창이 나와
// 그 물고기의 이름·자란 정도·습성(문장)·나와의 관계와, 덧붙인 기능의 칸(버릇·재주·지켜보기), 주인 아쿠아리움 구경 버튼을 보여 준다.
// 내 물고기를 누르는 건 쓰다듬기라서 창을 열지 않는다(내 물고기 정보는 오른쪽 카드에 있음).
import type { GameSession } from '../game/session';
import { refOf, stageOf } from '../sim/body';
import { isRival } from '../sim/rivals';
import type { Fish } from '../sim/types';
import { el } from './overlay';
import { STAGE_LABEL, displayName, fishKind, habitLines } from './text';
import { openVisit } from './visitView';

/** 덧붙인 기능이 창에 끼워 넣을 칸: 설명(버릇·재주)이나 버튼(지켜보기). 없으면 null */
export type InfoPanelPart = (fish: Fish) => HTMLElement | null;

export class FishInfoPanel {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  private readonly parts: InfoPanelPart[] = [];
  /** 지금 창에 보여 주는 물고기 id. 닫혀 있으면 -1 */
  private fishId = -1;

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    // Esc로 닫는다
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
  }

  /** 덧붙인 기능의 칸을 더한다(습성 아래, 구경 버튼 위) */
  addPart(part: InfoPanelPart): void {
    this.parts.push(part);
  }

  /** 누른 물고기가 다른 유저의 물고기면 창을 열어(이미 열려 있으면 바꿔) 보여 준다. 내 물고기면 아무것도 안 함(쓰다듬기) */
  show(fishId: number): void {
    const fish = this.session.state.fish.find((f) => f.id === fishId);
    if (!fish || fish.owner !== 'other') return;
    this.fishId = fishId;
    this.render(fish);
  }

  /** 바다가 다시 그려질 때: 보던 물고기가 아직 있으면 내용을 새로 고치고, 떠났거나 잡아먹혔으면 닫는다 */
  refresh(): void {
    if (this.fishId < 0) return;
    const fish = this.session.state.fish.find((f) => f.id === this.fishId && f.alive);
    if (fish) this.render(fish);
    else this.close();
  }

  close(): void {
    this.fishId = -1;
    this.host.classList.remove('open');
  }

  private render(fish: Fish): void {
    const world = this.session.state;
    const head = el('div', 'info-head');
    const closeBtn = el('button', 'btn', '✕');
    closeBtn.title = '닫기';
    closeBtn.addEventListener('click', () => this.close());
    head.append(el('b', '', displayName(refOf(fish))), el('span', 'badge', STAGE_LABEL[stageOf(fish)]), closeBtn);

    const body = el('div', 'info-body');
    body.append(el('div', 'muted small', fishKind(fish.speciesId, fish.variant)));
    // 나와의 관계: 라이벌·단짝·친구
    const mine = world.fish.filter((m) => m.owner === 'player' && m.alive);
    if (mine.some((m) => isRival(m, fish.id))) body.append(el('div', 'rival-line', '⚔ 내 물고기의 라이벌이에요'));
    if (mine.some((m) => m.buddy?.ref.id === fish.id)) body.append(el('div', 'buddy-line', '💕 내 물고기의 단짝이에요'));
    if (fish.friend) body.append(el('div', 'small', `★ 친구 ${fish.ownerName}님의 물고기예요`));
    // 습성은 한 단어가 아니라 문장으로
    for (const line of habitLines(fish.speciesId)) body.append(el('div', 'small', line));
    for (const part of this.parts) {
      const node = part(fish);
      if (node) body.append(node);
    }
    const visit = el('button', 'btn primary', `🐠 ${fish.ownerName}님의 아쿠아리움 구경`);
    visit.addEventListener('click', () => openVisit(this.session, fish.ownerName));
    body.append(visit);

    this.host.replaceChildren(head, body);
    this.host.classList.add('open');
  }
}
