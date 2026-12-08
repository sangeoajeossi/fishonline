// 수조 무대: 아쿠아리움(내 것·다른 유저 것)을 창(모달) 대신 바다 칸 위에 띄운다. 게임 화면이 그 수조로 바뀌고,
// 구석의 「바다로 돌아가기」로 바다로 돌아온다. 수조 정보(좋아요·액자·방명록)는 오른쪽 칸의 내 물고기 창 자리에 잠깐 넣는다.
// 수조 물고기를 누르면 바다와 똑같이 오른쪽 칸(수조 정보 자리)에 그 물고기 정보가 뜬다(보는 동안 수조 정보는 숨김). 수조 그림 위엔 창을 얹지 않는다.
import { AquariumView, type AquariumContents } from './aquariumView';
import { infoRow } from './fishInfoPanel';
import { t } from '../i18n';
import { el } from './overlay';
import { fishKind, habitRows, rareMark } from './text';

/** 수조 하나를 띄울 때 넘기는 것 */
export interface StageOptions {
  /** 오른쪽 칸 창 제목(예: 「내 아쿠아리움」·「바다사랑님의 아쿠아리움」) */
  title: string;
  /** 오른쪽 칸에 넣을 수조 정보(좋아요·액자·방명록 칸) */
  side: HTMLElement;
  contents: AquariumContents;
  /** 정보 창의 「주인」 줄(내 수조면 「나」) */
  owner: string;
  /** 정보 창의 「데려온 날」 줄에 쓸 물고기별 바다 시각(내 수조만, 없으면 줄 없음) */
  collectedTicks?: readonly number[];
}

export class AquariumStage {
  private readonly sea: HTMLElement;
  private readonly panel: HTMLElement;
  /** 지금 열린 수조(없으면 null): 그림, 무대 요소, 오른쪽 칸 요소, 크기 맞춤 감시 */
  private open: { view: AquariumView; stage: HTMLElement; side: HTMLElement; info: HTMLElement; observer: ResizeObserver } | null = null;

  /** sea = 바다 칸(그 위를 덮음), panel = 내 물고기 창(수조를 보는 동안 숨기고 그 자리에 수조 정보) */
  constructor(sea: HTMLElement, panel: HTMLElement) {
    this.sea = sea;
    this.panel = panel;
  }

  /** 수조를 바다 칸 위에 띄운다(이미 열린 수조가 있으면 닫고 바꿈) */
  show(opts: StageOptions): void {
    this.close();
    const stage = el('div', 'aq-stage');
    const canvasHost = el('div', 'aq-canvas');
    const back = el('button', 'btn primary aq-back', t('바다로 돌아가기', 'Back to the sea'));
    back.addEventListener('click', () => this.close());
    stage.append(canvasHost, back);
    this.sea.append(stage);

    // 오른쪽 칸: 내 물고기 창을 숨기고 그 자리에 수조 정보 창
    const side = el('div', 'aq-side');
    side.append(el('h3', 'panel-title', opts.title), opts.side);
    this.panel.before(side);
    this.panel.hidden = true;
    // 수조 물고기 정보 창: 바다의 다른 물고기 정보(fishInfoPanel.ts)처럼 오른쪽 칸 같은 자리에, 보는 동안 수조 정보를 숨긴다
    const info = el('aside', 'aq-info');
    info.hidden = true;
    side.before(info);
    const closeInfo = () => {
      info.hidden = true;
      side.hidden = false;
    };

    const view = new AquariumView();
    // 수조 그림은 픽셀이 뭉개지지 않게 정수 비율 그대로, 바다 칸에 들어가는 가장 큰 크기로 키운다(누르는 위치가 어긋나지 않게 늘이지 않고 비율 유지)
    const observer = new ResizeObserver(() => fitCanvas(canvasHost));
    observer.observe(stage);
    this.open = { view, stage, side, info, observer };

    // 수조 물고기를 누르면 그 물고기 정보 창
    const showInfo = (index: number) => {
      const fish = opts.contents.fish[index];
      if (!fish) return;
      const title = el('h3', 'info-title', fishKind(fish.speciesId, fish.variant));
      const mark = rareMark(fish.variant);
      if (mark) title.append(' ', mark);
      const close = el('button', 'btn', '✕');
      close.title = t('닫기', 'Close');
      close.addEventListener('click', closeInfo);
      const head = el('div', 'info-head');
      head.append(title, close);
      const body = el('div', 'info-body');
      body.append(infoRow(t('이름', 'Name'), fish.name), infoRow(t('주인', 'Owner'), opts.owner));
      const tick = opts.collectedTicks?.[index];
      if (tick !== undefined) body.append(infoRow(t('데려온 날', 'Joined'), t(`${Math.floor(tick / 24) + 1}일차`, `Day ${Math.floor(tick / 24) + 1}`)));
      for (const [label, value] of habitRows(fish.speciesId)) body.append(infoRow(label, value));
      info.replaceChildren(head, body);
      info.hidden = false;
      side.hidden = true;
    };
    // 정보 창 밖(수조 바깥 포함)을 누르거나 Esc면 닫는다. 다른 물고기를 누른 거면 같은 누름에서 그 물고기 탭이 새로 연다. 수조가 닫혔으면 듣기를 그만둔다
    const onDown = (e: PointerEvent) => {
      if (!stage.isConnected) { document.removeEventListener('pointerdown', onDown, true); return; }
      if (!info.hidden && !info.contains(e.target as Node)) closeInfo();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!stage.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Escape' && !info.hidden) closeInfo();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);

    void view.open(canvasHost, opts.contents, showInfo).then(() => fitCanvas(canvasHost));
  }

  /** 수조를 닫고 바다로 돌아간다(수조 그림의 Pixi 앱만 지움 — 바다 앱의 공용 자원은 건드리지 않음) */
  close(): void {
    if (!this.open) return;
    this.open.observer.disconnect();
    this.open.view.close();
    this.open.stage.remove();
    this.open.side.remove();
    this.open.info.remove();
    this.panel.hidden = false;
    this.open = null;
  }
}

/** 수조 캔버스를 무대 크기에 맞춰 비율 그대로 키운다(CSS 크기만 바꿈. Pixi는 화면 크기 비율로 누른 위치를 계산하니 비율만 지키면 어긋나지 않음) */
function fitCanvas(host: HTMLElement): void {
  const canvas = host.querySelector('canvas');
  if (!canvas) return;
  const scale = Math.min(host.clientWidth / canvas.width, host.clientHeight / canvas.height);
  canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
  canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
}
