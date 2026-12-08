// 화면 글의 언어(한국어·영어). 문장은 쓰는 자리에서 t('한국어', 'English')로 두 언어를 함께 적는다(한쪽을 빠뜨리면 타입 오류).
// 언어는 이 파일이 처음 읽힐 때 정해진다(다른 파일의 맨 위 문구 표보다 먼저 — 모두 이 파일을 먼저 읽으므로). 브라우저가 아니면(node 밸런스 스크립트) 한국어.
export type Lang = 'ko' | 'en';
/** 저장해 두는 두 언어 문장(기록에 남는 문장. 언어를 바꾸면 기록도 바뀐 언어로 보인다) */
export type Msg = Record<Lang, string>;

/** 언어를 기억해 두는 브라우저 저장 칸 */
const LANG_KEY = 'fishonline.lang';

let current: Lang = readSavedLang();

/** 지금 언어 */
export function lang(): Lang {
  return current;
}


/** 지금 언어의 문장 */
export function t(ko: string, en: string): string {
  return current === 'en' ? en : ko;
}

/** 기록에 남길 두 언어 문장 */
export function msg(ko: string, en: string): Msg {
  return { ko, en };
}

/** 기록에 남은 문장을 지금 언어로. 언어 기능 전에 저장된 기록은 한국어 글자 그대로 */
export function tx(text: Msg | string): string {
  return typeof text === 'string' ? text : text[current];
}

/** 숫자·날짜를 쓸 때의 지역 형식 */
export function locale(): string {
  return current === 'en' ? 'en-US' : 'ko-KR';
}

/** 저장해 둔 언어. 처음이면 브라우저 언어가 한국어일 때만 한국어. 브라우저가 아니면 한국어 */
function readSavedLang(): Lang {
  if (typeof window === 'undefined') return 'ko';
  const saved = window.localStorage.getItem(LANG_KEY);
  if (saved === 'ko' || saved === 'en') return saved;
  return window.navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

/** 언어를 저장한다(바꾼 뒤엔 화면을 새로 띄워 모든 글을 그 언어로 다시 그린다) */
export function saveLang(next: Lang): void {
  localStorage.setItem(LANG_KEY, next);
}
