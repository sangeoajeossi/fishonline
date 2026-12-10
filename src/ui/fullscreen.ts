// 어항(바다·아쿠아리움)을 화면 가득 키우는 ⛶ 버튼.
import type { Application } from 'pixi.js';
import { t } from '../i18n';
import { el } from './overlay';

/** 화면 방향 잠금. lock은 TS 기본 타입에서 빠져 있어 직접 적는다(지원하지 않는 브라우저에선 없음) */
type LockableOrientation = { lock?: (o: 'landscape') => Promise<void>; unlock?: () => void };
const orientation = (): LockableOrientation => (screen.orientation ?? {}) as unknown as LockableOrientation;

/**
 * 전체화면 상자를 CSS로 90° 돌렸을 때(폰 세로 + 방향 잠금 실패) 누른 자리를 Pixi가 제대로 계산하게 한다.
 * Pixi는 캔버스의 화면 상자(getBoundingClientRect)로만 계산해서, 돌아간 캔버스에선 엉뚱한 물고기가 골라진다
 */
export function followTurnedScreen(app: Application): void {
  const events = app.renderer.events;
  const original = events.mapPositionToPoint.bind(events);
  events.mapPositionToPoint = (point, x, y) => {
    const canvas = app.canvas;
    const box = canvas.isConnected ? canvas.closest<HTMLElement>('.fullscreen') : null;
    if (!box || getComputedStyle(box).transform === 'none') { original(point, x, y); return; }
    // 시계 방향 90°: 캔버스의 왼쪽 위가 화면 오른쪽 위로 간다. 돌리기 전 좌표 = (누른 y − 위쪽, 오른쪽 − 누른 x)
    const rect = canvas.getBoundingClientRect();
    const r = 1 / events.resolution;
    point.x = (y - rect.top) * (canvas.width / rect.height) * r;
    point.y = (rect.right - x) * (canvas.height / rect.width) * r;
  };
}

/**
 * host 구석에 ⛶ 버튼을 단다. 누르면 target()이 화면을 덮고(CSS 클래스), 브라우저가 지원하면 진짜 전체화면(주소줄 숨김)도 켠다.
 * target은 누를 때마다 고른다(바다 화면: PC는 페이지 전체 — 위에 얹은 창들도 보이게, 폰은 바다 화면만). 기본은 host
 */
export function addFullscreenButton(host: HTMLElement, target: () => HTMLElement = () => host): void {
  const btn = el('button', 'btn fullscreen-btn', '⛶');
  btn.type = 'button';
  btn.title = t('전체화면', 'Fullscreen');
  btn.setAttribute('aria-label', btn.title);
  host.append(btn);
  /** 지금 전체화면인 대상(아니면 null) */
  let current: HTMLElement | null = null;

  // 클래스를 붙이거나 떼고 버튼 글자·이름도 맞춘다. 켜져 있을 땐 「✕ 나가기」로 크게(⛶만으로는 끄는 버튼인 줄 모름)
  const setOn = (el: HTMLElement | null) => {
    current?.classList.remove('fullscreen');
    current = el;
    current?.classList.add('fullscreen');
    if (!current) orientation().unlock?.(); // 끄면 화면 방향 잠금을 풀어 세로로 돌아오게
    btn.textContent = current ? t('✕ 나가기', '✕ Exit') : '⛶';
    const label = current ? t('전체화면 끄기', 'Exit fullscreen') : t('전체화면', 'Fullscreen');
    btn.title = label;
    btn.setAttribute('aria-label', label);
  };

  /** 끈다(버튼·뒤로가기·브라우저 전체화면 풀림 모두 여기로). 켤 때 넣어 둔 기록 한 칸이 남아 있으면 되돌려 지운다 */
  const turnOff = () => {
    if (!current) return;
    setOn(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if ((history.state as { fullscreen?: boolean } | null)?.fullscreen) history.back();
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation(); // 바다 탭(물고기 고르기)으로 번지지 않게
    if (!current) {
      const t = target();
      setOn(t);
      // 폰의 뒤로가기로도 끌 수 있게 기록을 한 칸 넣어 둔다(뒤로가기 > popstate > 끔). 안 넣으면 뒤로가기가 페이지를 떠난다
      history.pushState({ fullscreen: true }, '');
      // 지원하면 주소줄까지 숨기는 진짜 전체화면. 실패(아이폰 사파리 등)하면 CSS로 덮은 것만 남긴다
      // 진짜 전체화면이 켜지면 화면을 가로로 잠근다(안드로이드). 못 잠그면(아이폰 등) 세로일 때 CSS가 바다를 90° 돌려 가로로 보인다
      t.requestFullscreen?.().then(() => orientation().lock?.('landscape').catch(() => {})).catch(() => {});
    } else {
      turnOff();
    }
  });

  // 뒤로가기: 켤 때 넣은 기록 칸이 빠졌으니 끈다(이미 꺼져 있으면 turnOff가 아무것도 안 함)
  // host가 화면에서 빠지면(아쿠아리움 창을 닫음) 더 듣지 않는다
  const onPop = () => {
    if (!host.isConnected) { window.removeEventListener('popstate', onPop); return; }
    turnOff();
  };
  window.addEventListener('popstate', onPop);

  // ESC·안드로이드 뒤로가기로 브라우저 전체화면이 풀리면 CSS로 덮은 것도 같이 푼다(대상이 페이지 전체일 수 있어 document에서 듣는다)
  const onChange = () => {
    if (!host.isConnected) { document.removeEventListener('fullscreenchange', onChange); return; }
    if (!document.fullscreenElement) turnOff();
  };
  document.addEventListener('fullscreenchange', onChange);
}
