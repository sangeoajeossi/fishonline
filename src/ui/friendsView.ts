// 친구 창의 내용: 친구 이름을 넣고 빼는 목록. 프로토타입에선 아무 이름이나 가짜 친구가 된다.
import type { GameSession } from '../game/session';
import { MAX_FRIENDS } from '../sim/friends';
import { el, toast } from './overlay';

export function buildFriendsContent(session: GameSession): HTMLElement {
  const root = el('div');
  const render = () => {
    const friends = session.state.friends;
    root.replaceChildren(
      el('p', 'muted', `친구의 물고기가 내 방에 들어와 같이 살아요. 바다 화면에서 ★이름으로 보이고, 소식에도 「친구」로 나와요. (${friends.length}/${MAX_FRIENDS}명)`),
      el('p', 'muted small', '시험용: 실제 친구 연결은 아직 없어서, 아무 이름이나 넣으면 그 이름의 가짜 친구가 생겨요.'),
    );

    const row = el('div', 'friend-add');
    const input = el('input', 'text-input');
    input.placeholder = '친구 이름';
    input.maxLength = 10;
    const add = el('button', 'btn primary', '친구 추가');
    const submit = () => {
      const name = input.value.trim();
      if (!session.addFriend(name)) {
        toast(name === '' ? '이름을 적어 주세요' : '이미 있는 친구이거나 자리가 없어요');
        return;
      }
      toast(`${name}님의 물고기가 내 방에 들어왔어요`);
      render();
    };
    add.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    row.append(input, add);
    root.append(row);

    for (const name of friends) {
      const line = el('div', 'relation-row');
      const here = session.state.fish.filter((f) => f.owner === 'other' && f.alive && f.ownerName === name).length;
      line.append(el('span', '', `★ ${name} · 내 방에 물고기 ${here}마리`));
      const remove = el('button', 'btn small-btn ghost', '빼기');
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
