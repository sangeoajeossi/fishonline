// 친구 창의 내용: 친구 이름을 넣고 빼는 목록. 프로토타입에선 아무 이름이나 가짜 친구가 된다.
import type { GameSession } from '../game/session';
import { t } from '../i18n';
import { MAX_FRIENDS } from '../sim/friends';
import { el, toast } from './overlay';

export function buildFriendsContent(session: GameSession): HTMLElement {
  const root = el('div');
  const render = () => {
    const friends = session.state.friends;
    root.replaceChildren(
      el('p', 'muted', t(
        `친구의 물고기가 내 방에 들어와 같이 살아요. 바다 화면에서 ★이름으로 보이고, 소식에도 「친구」로 나와요. (${friends.length}/${MAX_FRIENDS}명)`,
        `Friends' fish come to live in your sea. They show as ★name in the sea and as "friend" in the news. (${friends.length}/${MAX_FRIENDS})`,
      )),
      el('p', 'muted small', t('시험용: 실제 친구 연결은 아직 없어서, 아무 이름이나 넣으면 그 이름의 가짜 친구가 생겨요.', "Test mode: real friends aren't connected yet, so any name you enter becomes a pretend friend.")),
    );

    const row = el('div', 'friend-add');
    const input = el('input', 'text-input');
    input.placeholder = t('친구 이름', 'Friend name');
    input.maxLength = 10;
    const add = el('button', 'btn primary', t('친구 추가', 'Add friend'));
    const submit = () => {
      const name = input.value.trim();
      if (!session.addFriend(name)) {
        toast(name === '' ? t('이름을 적어 주세요', 'Please enter a name') : t('이미 있는 친구이거나 자리가 없어요', 'Already a friend, or your friend list is full'));
        return;
      }
      toast(t(`${name}님의 물고기가 내 방에 들어왔어요`, `${name}'s fish came into your sea`));
      render();
    };
    add.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    row.append(input, add);
    root.append(row);

    for (const name of friends) {
      const line = el('div', 'relation-row');
      const here = session.state.fish.filter((f) => f.owner === 'other' && f.alive && f.ownerName === name).length;
      line.append(el('span', '', t(`★ ${name} · 내 방에 물고기 ${here}마리`, `★ ${name} · ${here} fish in your sea`)));
      const remove = el('button', 'btn small-btn ghost', t('빼기', 'Remove'));
      remove.addEventListener('click', () => {
        session.removeFriend(name);
        render();
      });
      line.append(remove);
      root.append(line);
    }
  };
  render();
  return root;
}
