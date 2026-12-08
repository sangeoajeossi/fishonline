// 쓰다듬기(기능 3) 화면: 어항에서 내 물고기를 누르면 💗가 떠오르고(배우는 중이면 📚도), 카드에 친밀도 줄,
// 친해진 물고기는 자리를 비웠다 돌아오면 요약 창에서 반갑게 마중 나온다.
import { affectionName, affectionOf, GREET_AFFECTION } from '../../game/care';
import { getLesson, tricksOf } from '../../sim/lessons';
import { addDigestSection } from '../digestView';
import { t } from '../../i18n';
import { el, toast } from '../overlay';
import { josa, quoted } from '../text';
import type { ExtrasDeps } from './deps';

const HEART_COLOR = 0xff8fb1;
const LEARN_COLOR = 0x9fe7ff;

export function mountPetting({ session, tank, panel, floats }: ExtrasDeps): void {
  tank.onTap((fishId) => {
    const result = session.pet(fishId);
    const head = tank.fishHeadOnScreen(fishId);
    if (!result || !head) return;
    floats.show(head[0], head[1] - 4, '💗', HEART_COLOR);
    if (result.learning) floats.show(head[0] + 16, head[1] + 6, '📚+', LEARN_COLOR);
    const fish = session.state.fish.find((f) => f.id === fishId);
    if (fish && tricksOf(fish).includes('hop')) tank.emote(fishId, 'hop'); // 인사하기를 배웠으면 콩콩 인사
    if (fish && result.learned) {
      const lessonName = getLesson(result.learned)?.name ?? '';
      toast(t(
        `🎓 ${josa(fish.name, '이', '가')} ${quoted(lessonName, '을', '를')} 다 배웠어요!`,
        `🎓 ${fish.name} learned "${lessonName}"!`,
      ));
    }
  });

  panel.addSection((fish) => {
    const value = affectionOf(fish);
    return el('div', 'affection-line', t(
      `친밀도 ${value}, ${affectionName(value)}${value < GREET_AFFECTION ? ' (바다 화면에서 톡 누르면 올라요)' : ''}`,
      `Affection ${value}, ${affectionName(value)}${value < GREET_AFFECTION ? ' (tap it in the sea view to raise)' : ''}`,
    ));
  });

  addDigestSection((s) => {
    const close = s.state.fish.filter((f) => f.owner === 'player' && f.alive && affectionOf(f) >= GREET_AFFECTION);
    if (close.length === 0) return null;
    return el('div', 'digest-greet', t(
      `💗 ${close.map((f) => f.name).join(', ')}${josa(close[close.length - 1].name, '이', '가').slice(-1)} 반갑게 마중 나왔어요`,
      `💗 ${close.map((f) => f.name).join(', ')} came to greet you!`,
    ));
  });
}
