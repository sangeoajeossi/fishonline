// 물고기 정보 칸: 바다 화면에서 다른 유저의 물고기를 누르면 오른쪽 칸의 내 물고기 창 자리에 그 물고기 정보가 뜬다(보는 동안 내 물고기 정보는 숨김)
// 이름·자란 정도·습성(문장)·나와의 관계와, 덧붙인 기능의 칸(버릇·재주·지켜보기), 주인 아쿠아리움 구경 버튼을 보여 준다.
// 누른 물고기는 바다 화면에서 머리 위 ▼로 표시된다. 창 밖을 누르면 닫힌다. 내 물고기를 누르는 건 쓰다듬기라서 열지 않는다.
// 폰에서 바다 화면만 전체화면일 땐 오른쪽 칸이 안 보이므로, 그동안만 창을 바다 칸 안 오른쪽에 얹는다(style.css의 #sea.fullscreen #fishinfo).
import type { GameSession } from '../game/session';
import { stageOf } from '../sim/body';
import { isRival } from '../sim/rivals';
import type { Fish } from '../sim/types';
import { t } from '../i18n';
import { el } from './overlay';
import type { TankView } from './tankView';
import { STAGE_LABEL, fishKind, habitRows, rareMark } from './text';
import { openVisit } from './visitView';

/** 덧붙인 기능이 창에 끼워 넣을 칸: 설명(버릇·재주)이나 버튼(지켜보기). 없으면 null */
export type InfoPanelPart = (fish: Fish) => HTMLElement | null;

/** 정보 창의 「항목: 값」 한 줄(덧붙인 기능도 같은 모양으로 줄을 만든다) */
export function infoRow(label: string, value: string): HTMLElement {
  const row = el('div', 'info-row');
  row.append(el('span', 'info-key', label), el('span', 'info-value', value));
  return row;
}

export class FishInfoPanel {
  /** 정보 칸(내 물고기 창 바로 앞에 끼워 둠). 보는 동안만 보인다 */
  private readonly host = el('aside', 'info-side');
  /** 내 물고기 창: 다른 물고기를 보는 동안 숨긴다 */
  private readonly panel: HTMLElement;
  private readonly session: GameSession;
  private readonly tank: TankView;
  /** 바다 칸(#sea). 이 칸이 전체화면이면 정보 창을 이 안에 넣는다 */
  private readonly sea: HTMLElement;
  private readonly parts: InfoPanelPart[] = [];
  /** 지금 창에 보여 주는 물고기 id. 닫혀 있으면 -1 */
  private fishId = -1;

  constructor(panel: HTMLElement, session: GameSession, tank: TankView, sea: HTMLElement) {
    this.panel = panel;
    this.sea = sea;
    this.host.id = 'fishinfo';
    this.host.hidden = true;
    panel.before(this.host);
    this.session = session;
    this.tank = tank;
    // Esc로 닫는다
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
    // 창 밖을 누르면 닫는다. 먼저(capture) 닫고 나서, 다른 물고기를 누른 거면 그 물고기 탭이 새로 연다
    document.addEventListener('pointerdown', (e) => {
      if (this.fishId >= 0 && !this.host.contains(e.target as Node)) this.close();
    }, true);
    // 전체화면이 켜지거나 꺼지면 닫는다(바다 칸 안에 얹어 둔 창이 전체화면이 풀린 뒤 바다 칸에 남지 않게)
    document.addEventListener('fullscreenchange', () => this.close());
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
    this.tank.select(fishId); // 누른 물고기를 바다 화면에서 ▼로 표시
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
    if (this.fishId < 0) return;
    this.fishId = -1;
    this.host.hidden = true;
    this.panel.before(this.host); // 바다 칸 안에 얹었었다면 제자리(내 물고기 창 앞)로
    this.panel.hidden = false; // 내 물고기 정보로 돌아간다
    this.tank.select(null);
  }

  private render(fish: Fish): void {
    const world = this.session.state;
    // 맨 위: 종 이름(크게)·자란 정도·닫기
    const head = el('div', 'info-head');
    const closeBtn = el('button', 'btn', '✕');
    closeBtn.title = t('닫기', 'Close');
    closeBtn.addEventListener('click', () => this.close());
    const title = el('h3', 'info-title', fishKind(fish.speciesId, fish.variant));
    const mark = rareMark(fish.variant); // 희귀 색이면 종 이름 옆에 ✨
    if (mark) title.append(' ', mark);
    head.append(title, el('span', 'badge', STAGE_LABEL[stageOf(fish)]), closeBtn);

    // 「항목: 값」 줄들
    const body = el('div', 'info-body');
    body.append(infoRow(t('이름', 'Name'), fish.name), infoRow(t('주인', 'Owner'), `${fish.ownerName}${fish.friend ? t(' (★ 친구)', ' (★ Friend)') : ''}`));
    for (const [label, value] of habitRows(fish.speciesId)) body.append(infoRow(label, value));
    // 나와의 관계: 라이벌·단짝
    const mine = world.fish.filter((m) => m.owner === 'player' && m.alive);
    if (mine.some((m) => isRival(m, fish.id))) body.append(infoRow(t('관계', 'Bond'), t('내 물고기의 라이벌', "My fish's rival")));
    if (mine.some((m) => m.buddy?.ref.id === fish.id)) body.append(infoRow(t('관계', 'Bond'), t('내 물고기의 단짝', "My fish's buddy")));
    // 덧붙인 기능의 칸(버릇·재주 줄, 지켜보기 버튼): 버튼은 아래 버튼 줄로 모은다
    const buttons = el('div', 'info-buttons');
    for (const part of this.parts) {
      const node = part(fish);
      if (!node) continue;
      if (node instanceof HTMLButtonElement) buttons.append(node);
      else body.append(node);
    }
    const visit = el('button', 'btn primary', t('아쿠아리움 구경', 'Visit Aquarium'));
    visit.title = t(`${fish.ownerName}님의 아쿠아리움`, `${fish.ownerName}'s Aquarium`);
    visit.addEventListener('click', () => {
      const owner = fish.ownerName;
      this.close(); // 수조를 보는 동안엔 수조 정보가 그 자리에 들어간다
      openVisit(this.session, owner);
    });
    buttons.append(visit);
    body.append(buttons);

    this.host.replaceChildren(head, body);
    // 바다 칸만 전체화면이면(폰) 그 안 오른쪽에, 아니면 오른쪽 칸 내 물고기 창 자리에
    if (this.sea.classList.contains('fullscreen')) this.sea.append(this.host);
    else this.panel.before(this.host);
    this.host.hidden = false;
    this.panel.hidden = true; // 다른 물고기를 보는 동안 내 물고기 정보는 숨긴다
  }
}
