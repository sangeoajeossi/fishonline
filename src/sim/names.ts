// 이름 표: 내 물고기 이름, 다른 유저(가짜) 이름, 다른 유저 물고기 별명. 언어마다 표가 따로 있고, 이 파일이 읽힐 때의 언어 표를 쓴다.
// 두 언어 표의 길이를 같게 둔다(같은 난수면 같은 자리를 뽑아 언어만 다른 같은 바다가 된다).
import { lang } from '../i18n';

const PET_NAMES_KO = ['방울', '콩이', '물결', '뽀글', '미르', '하늘', '초코', '두부', '보리', '나리', '파도', '별이', '모래', '구름', '단풍', '솜이'];
const PET_NAMES_EN = ['Bubbles', 'Pebble', 'Ripple', 'Fizz', 'Mochi', 'Skye', 'Cocoa', 'Tofu', 'Barley', 'Lily', 'Wavy', 'Starry', 'Sandy', 'Cloud', 'Maple', 'Cotton'];

const OWNER_NAMES_KO = [
  '바다사랑', '물멍러', '고등어왕', '심해탐험가', '산호지기', '해파리', '김선장', '파도타기',
  '낚시왕', '물방울', '바닷바람', '수족관덕후', '등대지기', '진주캐기', '소라게', '돌고래팬',
];
const OWNER_NAMES_EN = [
  'seasoul', 'reefwatcher', 'mackerelking', 'deepdiver', 'coralkeeper', 'jellyfishy', 'captainfin', 'wavesurfer',
  'anglerace', 'droplet', 'seabreeze', 'aquanerd', 'lighthousekeeper', 'pearlhunter', 'tidepooler', 'dolphinfan',
];

/** 다른 유저 물고기 별명. "바다사랑의 외눈곰치"처럼 종 이름 앞에 붙는다 */
const EPITHETS_KO = ['외눈', '줄무늬', '꼬마', '번개', '흉터', '은빛', '느림보', '대왕', '겁쟁이', '먹보', '밤톨', '왕눈이', '점박이', '깡패', '졸보', '반짝이'];
/** 영어 별명. "reefwatcher's Greedy Moray Eel"처럼 띄어 쓰고 종 이름 앞에 붙는다 */
const EPITHETS_EN = ['One-eyed', 'Striped', 'Tiny', 'Zippy', 'Scarred', 'Silvery', 'Slowpoke', 'Mighty', 'Scaredy', 'Greedy', 'Nutty', 'Googly-eyed', 'Spotty', 'Rowdy', 'Sleepy', 'Sparkly'];

const en = lang() === 'en';
export const PET_NAMES = en ? PET_NAMES_EN : PET_NAMES_KO;
export const OWNER_NAMES = en ? OWNER_NAMES_EN : OWNER_NAMES_KO;
export const EPITHETS = en ? EPITHETS_EN : EPITHETS_KO;
