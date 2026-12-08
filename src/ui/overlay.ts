// 화면 위에 띄우는 창(모달)과 잠깐 떴다 사라지는 알림(토스트).
import { t } from '../i18n';

/** 작은 DOM 생성 도우미: el('div', 'card', '내용') */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** 어떤 창이든 닫힐 때마다 알릴 곳(창이 열린 동안 미뤄 둔 선택 질문을 다시 띄우려고) */
const modalCloseListeners: (() => void)[] = [];
export function onModalClose(listener: () => void): void {
  modalCloseListeners.push(listener);
}

/** 제목과 내용으로 창을 띄운다. 닫기 버튼·바깥 클릭으로 닫히고, 닫히면 onClose를 부른다 */
export function openModal(title: string, content: HTMLElement, onClose?: () => void): () => void {
  const backdrop = el('div', 'modal-backdrop');
  const box = el('div', 'modal');
  const head = el('div', 'modal-head');
  head.append(el('h2', '', title));
  const closeBtn = el('button', 'btn', t('닫기', 'Close'));
  head.append(closeBtn);
  box.append(head, content);
  backdrop.append(box);
  document.body.append(backdrop);

  const close = () => {
    backdrop.remove();
    onClose?.();
    for (const l of modalCloseListeners) l();
  };
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  return close;
}

/** 알림을 쌓아 두는 자리(여러 개가 겹치지 않게 아래에서 위로 쌓임) */
function toastStack(): HTMLElement {
  const found = document.getElementById('toasts');
  if (found) return found;
  const stack = el('div');
  stack.id = 'toasts';
  document.body.append(stack);
  return stack;
}

/** 화면 아래에 잠깐 알림을 띄운다 */
export function toast(message: string): void {
  const node = el('div', 'toast', message);
  toastStack().append(node);
  setTimeout(() => node.classList.add('out'), 2600);
  setTimeout(() => node.remove(), 3100);
}
