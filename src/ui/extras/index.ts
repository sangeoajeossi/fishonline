// 덧붙인 기능의 화면을 켜진 것만 붙인다. 스위치는 src/features.ts. 기능을 지울 땐 그 줄과 그 파일을 지운다.
import { FEATURES } from '../../features';
import { mountActionCues } from './actionCues';
import { mountAmbience } from './ambience';
import { mountChatter } from './chatter';
import type { ExtrasDeps } from './deps';
import { mountFollow } from './followView';
import { mountGuestbook } from './guestbookView';
import { mountLessons } from './lessonPanel';
import { mountNeighborFeed } from './neighborFeed';
import { mountNeighborInfo } from './neighborInfo';
import { mountPetting } from './petting';
import { mountSparkles } from './sparkles';
import { mountTreasures } from './treasureView';

export function mountExtras(deps: ExtrasDeps): void {
  if (FEATURES.neighborTraits) mountNeighborInfo(deps); // 1
  if (FEATURES.lessons) mountLessons(deps); // 2
  if (FEATURES.petting) mountPetting(deps); // 3
  if (FEATURES.sparkles) mountSparkles(deps); // 4
  if (FEATURES.treasures) mountTreasures(deps); // 5
  if (FEATURES.chatter) mountChatter(deps); // 6
  if (FEATURES.neighborNews) mountNeighborFeed(deps); // 7
  if (FEATURES.follow) mountFollow(deps); // 8
  if (FEATURES.guestbook) mountGuestbook(); // 9
  if (FEATURES.ambience) mountAmbience(deps); // 10
  if (FEATURES.actionCues) mountActionCues(deps); // 11
}
