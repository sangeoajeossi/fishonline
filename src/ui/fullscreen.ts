// 어항(바다·아쿠아리움)을 화면 가득 키우는 ⛶ 버튼.
import { el } from './overlay';

/** host 구석에 ⛶ 버튼을 단다. 누르면 host가 화면을 덮고(CSS), 브라우저가 지원하면 진짜 전체화면도 켠다 */
export function addFullscreenButton(host: HTMLElement): void {
  const btn = el('button', 'btn fullscreen-btn', '⛶');
  btn.type = 'button';
  btn.title = '전체화면';
  btn.setAttribute('aria-label', '전체화면');
  host.append(btn);

  // 클래스를 붙이거나 떼고 버튼 이름도 맞춘다
  const setOn = (on: boolean) => {
    host.classList.toggle('fullscreen', on);
    const label = on ? '전체화면 끄기' : '전체화면';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation(); // 어항 탭(물고기 고르기)으로 번지지 않게
    const on = !host.classList.contains('fullscreen');
    setOn(on);
    if (on) {
      // 지원하면 주소줄까지 숨기는 진짜 전체화면. 실패(아이폰 사파리 등)하면 CSS로 덮은 것만 남긴다
      host.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  });

  // ESC·뒤로가기로 브라우저 전체화면이 풀리면 CSS로 덮은 것도 같이 푼다.
  // 이 이벤트는 host에서 일어나 위로 올라가므로 host에 달면 창이 닫힐 때 같이 사라진다
  host.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) setOn(false);
  });
}
