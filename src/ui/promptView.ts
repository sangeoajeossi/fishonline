// 선택 질문: 내 물고기에게 대답할 일이 생기면(이름 짓기 → 알 낳은 뒤 선택 → 갈림길 순) 바다 화면 위쪽에 띄운다(가운데는 화면을 다 가려서 위쪽).
// 대답하기 전엔 닫히지 않아 못 보고 지나치지 않는다. 다른 창(요약·사진)이 열려 있는 동안은 기다렸다가 닫히면 띄운다.
import type { GameSession } from '../game/session';
import { getCrossroad } from '../sim/crossroads';
import type { Fish } from '../sim/types';
import { NAME_MAX } from '../sim/world';
import { t } from '../i18n';
import { el, onModalClose, openModal, toast } from './overlay';
import { buildPhotoCard, pinButton } from './photoView';
import { josa, pendingPrompt, speciesLabel } from './text';

/** 대답을 기다리는 일 하나: 무엇을 묻는지(같은 질문이면 다시 그리지 않으려고 key)와 창 내용을 만드는 함수 */
interface Ask {
  key: string;
  build(fish: Fish): HTMLElement[];
}

export class PromptView {
  private readonly host: HTMLElement;
  private readonly session: GameSession;
  /** 지금 띄운 질문(입력 중인 이름이 지워지지 않게 같은 질문이면 그대로 둔다). 없으면 '' */
  private shownKey = '';

  constructor(host: HTMLElement, session: GameSession) {
    this.host = host;
    this.session = session;
    onModalClose(() => this.recheck()); // 창(요약·이사·사진 등)이 닫히면 미뤄 둔 질문을 다시 띄운다
  }

  /** 화면이 갱신될 때마다: 대답할 일이 있으면 띄우고, 없으면 닫는다. 다른 창이 열려 있으면 그게 닫힐 때까지 기다린다 */
  render(): void {
    const fish = this.session.state.fish.find((f) => f.owner === 'player' && f.alive && (f.unnamed || f.eggPending || f.pendingChoice));
    const ask = fish ? this.askFor(fish) : null;
    if (!fish || !ask || document.querySelector('.modal-backdrop')) {
      this.hide();
      return;
    }
    if (ask.key === this.shownKey) return;
    this.shownKey = ask.key;
    const win = el('div', 'prompt-window');
    win.setAttribute('role', 'dialog');
    win.append(...ask.build(fish));
    this.host.replaceChildren(win);
    this.host.classList.add('open');
    win.querySelector<HTMLElement>('input, .btn')?.focus();
  }

  /** 다른 창이 닫힌 뒤 다시 확인하라고 부른다 */
  recheck(): void {
    this.shownKey = '';
    this.render();
  }

  private hide(): void {
    this.shownKey = '';
    this.host.classList.remove('open');
    this.host.replaceChildren();
  }

  /** 이 물고기에게 지금 물을 것(이름 짓기 → 알 → 갈림길 순) */
  private askFor(fish: Fish): Ask | null {
    if (fish.unnamed) return { key: `name:${fish.id}`, build: (f) => this.nameAsk(f) };
    if (fish.eggPending) return { key: `egg:${fish.id}`, build: (f) => this.eggAsk(f) };
    if (fish.pendingChoice) return { key: `cross:${fish.id}:${fish.pendingChoice}`, build: (f) => this.crossroadAsk(f) };
    return null;
  }

  /** 막 태어난 물고기 이름 짓기: 추천 이름이 들어 있는 칸 + 정하기(Enter도 됨) */
  private nameAsk(fish: Fish): HTMLElement[] {
    const input = el('input', 'text-input');
    input.maxLength = NAME_MAX;
    input.value = this.session.suggestName();
    input.setAttribute('aria-label', t('물고기 이름', 'Fish name'));
    const save = el('button', 'btn primary', t('이 이름으로', 'Use this name'));
    const submit = () => {
      const name = input.value.trim().slice(0, NAME_MAX);
      if (this.session.nameFish(fish.id, input.value)) toast(t(`이름을 「${name}」(으)로 지었어요`, `Named it "${name}"`));
      else toast(t('이름을 한 글자 이상 적어 주세요', 'Please type at least one letter'));
    };
    save.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const row = el('div', 'prompt-name');
    row.append(input, save);
    return [
      el('h2', 'prompt-title', t(`${josa(speciesLabel(fish), '이', '가')} 태어났어요`, `A ${speciesLabel(fish)} was born!`)),
      el('p', 'prompt-text', t('이름을 지어 주세요. 바다 소식과 사진에 이 이름으로 남아요.', 'Give it a name. It will appear in the Sea Log and photos.')),
      row,
    ];
  }

  /** 알을 낳았을 때: 엄마는 아쿠아리움으로 보내고 알을 키울지, 알은 바다에 두고 엄마를 계속 키울지 */
  private eggAsk(fish: Fish): HTMLElement[] {
    const raise = el('button', 'btn primary', t(`${josa(fish.name, '은', '는')} 아쿠아리움으로 보내고 알을 키우기`, `Send ${fish.name} to the Aquarium, raise the egg`));
    raise.addEventListener('click', () => {
      this.session.raiseEgg(fish.id);
      toast(t(`${josa(fish.name, '이', '가')} 아쿠아리움에 들어가고, 새 알을 키워요`, `${fish.name} moved into the Aquarium. Now raising the new egg`));
    });
    const leave = el('button', 'btn', t(`알은 바다에 두고 ${fish.name} 계속 키우기`, `Leave the egg in the sea, keep raising ${fish.name}`));
    leave.addEventListener('click', () => {
      this.session.leaveEgg(fish.id);
      toast(t('알을 바다에 두었어요. 누군가 알 찾기로 발견할지도 몰라요', 'Left the egg in the sea. Someone may find it with Find an Egg'));
    });
    const actions = el('div', 'prompt-actions');
    actions.append(raise, leave);
    return [
      el('h2', 'prompt-title', t(`${josa(fish.name, '이', '가')} 알을 낳았어요`, `${fish.name} laid an egg!`)),
      el('p', 'prompt-text', t('한 번에 한 마리만 키울 수 있어요. 어떻게 할까요?', 'You can raise only one fish at a time. What will you do?')),
      actions,
    ];
  }

  /** 갈림길: 질문과 선택지 두 개. 고르면 결과를 사진 한 장으로 보여 준다(앨범에 담기 포함) */
  private crossroadAsk(fish: Fish): HTMLElement[] {
    const actions = el('div', 'prompt-actions');
    getCrossroad(fish.pendingChoice ?? '')?.options.forEach((opt, i) => {
      const b = el('button', i === 0 ? 'btn primary' : 'btn', opt.label);
      b.addEventListener('click', () => {
        const result = this.session.chooseCrossroad(fish.id, i);
        // 단짝이 되는 등 다른 종류의 사건이어도 그 사진으로. 사진 창이 닫히면 남은 질문이 있는지 다시 본다
        if (result) openModal(t(`${fish.name}의 선택`, `${fish.name}'s choice`), buildPhotoCard(result, fish, pinButton(this.session, result)));
      });
      actions.append(b);
    });
    return [
      el('h2', 'prompt-title', pendingPrompt(this.session.state, fish)),
      el('p', 'prompt-text', t(`${josa(fish.name, '은', '는')} 어떻게 할까요?`, `What should ${fish.name} do?`)),
      actions,
    ];
  }
}
