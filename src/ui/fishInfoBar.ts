// 어항에서 다른 유저의 물고기를 눌렀을 때 화면 아래에 잠깐 뜨는 줄: 주인의 아쿠아리움을 구경하러 가는 버튼.
import type { GameSession } from '../game/session';
import { refOf } from '../sim/body';
import { el } from './overlay';
import { displayName } from './text';
import { openVisit } from './visitView';
import type { Fish } from '../sim/types';

/** 덧붙인 기능이 줄에 끼워 넣을 것: 설명 조각(버릇·재주)이나 버튼(지켜보기). 없으면 null */
export type InfoBarPart = (fish: Fish) => HTMLElement | null;

/** 줄이 떠 있는 시간(ms) */
const SHOW_MS = 6000;

export class FishInfoBar {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  private hideTimer = 0;
  private readonly parts: InfoBarPart[] = [];

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
  }

  /** 덧붙인 기능의 설명·버튼을 더한다(이름 뒤, 구경 버튼 앞) */
  addPart(part: InfoBarPart): void {
    this.parts.push(part);
  }

  /** 누른 물고기가 다른 유저의 물고기면 줄을 띄우고, 내 물고기면 숨긴다 */
  show(fishId: number): void {
    window.clearTimeout(this.hideTimer);
    const fish = this.session.state.fish.find((f) => f.id === fishId);
    if (!fish || fish.owner !== 'other') {
      this.host.replaceChildren();
      return;
    }
    const btn = el('button', 'btn primary', `🐠 ${fish.ownerName}님의 아쿠아리움 구경`);
    btn.addEventListener('click', () => openVisit(this.session, fish.ownerName));
    const extra = this.parts.map((p) => p(fish)).filter((x): x is HTMLElement => x !== null);
    this.host.replaceChildren(el('span', '', displayName(refOf(fish))), ...extra, btn);
    this.hideTimer = window.setTimeout(() => this.host.replaceChildren(), SHOW_MS);
  }
}
