// 그림일기 문장: 「자리를 비운 동안」 창의 사진 밑에 쓰는 「~했다.」 말투 문장(바다 소식은 text.ts의 「~했어요」 그대로).
// 저장하지 않고 창을 열 때 기록(누구랑, 그 물고기와 어떤 사이인지, 무엇을 했는지)으로 만든다. 경우마다 문장 몇 개 중 하나를 고른다.
import { t } from '../i18n';
import { getSpecies, speciesName } from '../sim/species';
import type { LogEvent, LogType } from '../sim/types';
import { STAGE_LABEL, displayName, eventText, josa, type FishRef } from './text';

/** 문장 고르기: 같은 사건은 창을 다시 열어도 같은 문장이 나오게 시각·물고기로 정한다 */
function choose(e: LogEvent, lines: readonly string[]): string {
  return lines[(e.tick * 31 + e.fishId * 7) % lines.length];
}

/** 영어 관사: an Octopus / a Sardine */
function an(word: string): string {
  return `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
}

/** 상대 종 이름(일기는 「정어리」처럼 짧게) */
function sp(e: LogEvent): string {
  return e.other ? speciesName(e.other.speciesId) : t('누군가', 'someone');
}

/** 처음 만난 상대와의 사이: 나보다 큰 포식자면 무서움, 무리 짓는 종이면 떼, 아니면 반가움 */
type Meet = 'scary' | 'school' | 'friendly';
function meetKind(e: LogEvent, me: FishRef | undefined): Meet {
  if (!e.other) return 'friendly';
  const other = getSpecies(e.other.speciesId);
  const mine = me ? getSpecies(me.speciesId).adultSize : 0;
  if (other.diet === 'predator' && other.adultSize > mine) return 'scary';
  return other.schooling ? 'school' : 'friendly';
}

const MEET: Record<Meet, (who: string) => string[]> = {
  scary: (who) => [
    t(`처음 보는 ${josa(who, '이', '가')} 지나갔다. 너무 커서 해초 뒤에 숨어 있었다.`, `A ${who} I'd never seen swam by. It was so big I hid behind the kelp.`),
    t(`${josa(who, '을', '를')} 처음 봤다. 눈이 마주쳐서 얼른 도망쳤다.`, `Saw ${an(who)} for the first time. Our eyes met and I swam away fast.`),
    t(`${josa(who, '을', '를')} 처음 만났다. 조금 무서웠다.`, `Met ${an(who)} for the first time. It was a little scary.`),
  ],
  school: (who) => [
    t(`${who} 떼를 처음 만났다. 반짝반짝 같이 헤엄쳤다.`, `Met a school of ${who} for the first time. We swam along, all sparkly.`),
    t(`처음 보는 ${who} 떼 사이를 지나갔다. 정신이 하나도 없었다.`, `Swam through a school of ${who}. My head was spinning.`),
  ],
  friendly: (who) => [
    t(`${josa(who, '을', '를')} 처음 만나서 인사했다.`, `Met ${an(who)} for the first time and said hello.`),
    t(`처음 보는 ${josa(who, '이랑', '랑')} 눈인사를 했다.`, `Nodded hello to ${an(who)} I'd never met.`),
    t(`${josa(who, '을', '를')} 처음 봤다. 생긴 게 참 신기했다.`, `Saw ${an(who)} for the first time. It looked so funny.`),
  ],
};

/** 놀이별 일기 문장(놀이 id는 sim/plays.ts의 PLAYS) */
const PLAY: Record<string, (who: string) => string[]> = {
  hide: (who) => [
    t(`${josa(who, '이랑', '랑')} 숨바꼭질을 했다. 내가 술래였다.`, `Played hide-and-seek with ${an(who)}. I was "it".`),
    t(`${josa(who, '이랑', '랑')} 숨바꼭질을 했는데 금방 들켰다.`, `Played hide-and-seek with ${an(who)}, but got found right away.`),
  ],
  swim: (who) => [
    t(`${josa(who, '이랑', '랑')} 나란히 헤엄쳤다. 누가 빠른지 겨뤘다.`, `Swam side by side with ${an(who)}. We raced to see who was faster.`),
    t(`${josa(who, '이랑', '랑')} 같이 헤엄치며 놀았다.`, `Swam around and played with ${an(who)}.`),
  ],
  bubbles: (who) => [
    t(`${josa(who, '이랑', '랑')} 거품 불기를 했다. 내 거품이 더 컸다.`, `Blew bubbles with ${an(who)}. Mine were bigger.`),
    t(`${josa(who, '이랑', '랑')} 보글보글 거품을 불었다.`, `Blew bubbly bubbles with ${an(who)}.`),
  ],
  nap: (who) => [
    t(`${who} 옆에서 같이 낮잠을 잤다.`, `Took a nap next to ${an(who)}.`),
    t(`${josa(who, '이랑', '랑')} 모래 위에서 꾸벅꾸벅 졸았다.`, `Dozed off on the sand with ${an(who)}.`),
  ],
};

/** 사건 종류별 일기 문장. 없는 종류는 바다 소식 문장을 「~했다」로 바꿔 쓴다(asDiary) */
const DIARY: Partial<Record<LogType, (e: LogEvent, me: FishRef | undefined) => string[]>> = {
  hatch: () => [
    t('알에서 나왔다! 바다는 정말 넓었다.', 'I came out of my egg! The sea was so big.'),
    t('드디어 알을 깨고 나왔다. 눈이 부셨다.', 'I finally broke out of my egg. Everything was so bright.'),
  ],
  stage: (e) => [t(`몸이 조금 더 커졌다. 이제 ${STAGE_LABEL[e.stage ?? 'juvenile']}다.`, `I got a little bigger. Now I'm a ${STAGE_LABEL[e.stage ?? 'juvenile'].toLowerCase()}.`)],
  adult: () => [t('다 컸다! 이제 어엿한 어른이다.', "I'm all grown up! A real adult now.")],
  eaten: (e) => [t(`${sp(e)}에게 잡아먹혔다… 여기까지였다.`, `Got eaten by ${an(sp(e))}… This is where my story ends.`)],
  escaped: (e) => [
    t(`${josa(sp(e), '이', '가')} 쫓아와서 힘껏 도망쳤다. 휴, 살았다.`, `A ${sp(e)} chased me, so I swam as hard as I could. Phew, I made it.`),
    t(`${sp(e)}에게 쫓겼다. 바위 틈에 숨어서 살았다.`, `A ${sp(e)} chased me. I hid in a crack in the rocks and lived.`),
  ],
  hunted: (e) => [t(`${josa(sp(e), '을', '를')} 잡아먹었다. 배가 불렀다.`, `Caught and ate ${an(sp(e))}. My tummy was full.`)],
  chaseFailed: (e) => [t(`${josa(sp(e), '을', '를')} 쫓았는데 놓쳤다. 아까웠다.`, `Chased ${an(sp(e))} but it got away. So close.`)],
  dangerNear: (e) => [t(`근처에 ${josa(sp(e), '이', '가')} 어슬렁거렸다. 꼼짝 않고 숨어 있었다.`, `A ${sp(e)} was prowling nearby. I stayed very still and hid.`)],
  firstMeet: (e, me) => MEET[meetKind(e, me)](sp(e)),
  play: (e) => (PLAY[e.outcome ?? ''] ?? PLAY.swim)(sp(e)),
  schoolJoin: (e) => [t(`${sp(e)} 무리에 끼었다. 친구가 ${e.count ?? 2}마리나 생겼다.`, `Joined a school of ${sp(e)}. Now I have ${e.count ?? 2} friends.`)],
  schoolSaved: () => [t('무리에 포식자가 덮쳐 왔다. 무서웠지만 나는 살았다.', 'A predator struck our school. It was scary, but I survived.')],
  buddyJoin: (e) => [t(`${josa(e.other ? displayName(e.other) : sp(e), '이랑', '랑')} 단짝이 됐다!`, `Became best buddies with ${e.other ? displayName(e.other) : sp(e)}!`)],
  buddyDay: (e) => {
    const who = e.other ? displayName(e.other) : sp(e);
    return [
      t(`오늘도 단짝 ${josa(who, '이랑', '랑')} 같이 지냈다.`, `Spent the day with my buddy ${who} again.`),
      t(`단짝 ${josa(who, '이랑', '랑')} 하루 종일 붙어 다녔다.`, `Stuck close to my buddy ${who} all day.`),
    ];
  },
};

/** 「~했어요」로 끝나는 바다 소식 문장을 「~했다」로(과거형 받침 ㅆ + 어요만). 영어는 그대로 */
function asDiary(text: string): string {
  return text.replace(/([가-힣])어요([.!…]*)$/, (whole, ch: string, end: string) => {
    const code = ch.charCodeAt(0) - 0xac00;
    return code % 28 === 20 ? `${ch}다${end || '.'}` : whole; // 20 = 받침 ㅆ
  });
}

/** 그 사건의 그림일기 문장. me = 일기를 쓰는 내 물고기 */
export function diaryText(e: LogEvent, me: FishRef | undefined): string {
  const lines = DIARY[e.type]?.(e, me);
  return lines ? choose(e, lines) : asDiary(eventText(e, me));
}
