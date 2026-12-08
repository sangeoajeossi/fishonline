// 덧붙인 기능들(src/ui/extras)이 끼어드는 화면 조각 묶음. main.ts가 한 번 만들어 넘긴다.
import type { GameSession } from '../../game/session';
import type { FishInfoPanel } from '../fishInfoPanel';
import type { FishPanel } from '../fishPanel';
import type { NewsFeed } from '../newsFeed';
import type { TankView } from '../tankView';
import type { TopBar } from '../topBar';
import type { FloatTexts } from './floatText';

export interface ExtrasDeps {
  session: GameSession;
  tank: TankView;
  topBar: TopBar;
  feed: NewsFeed;
  infoPanel: FishInfoPanel;
  panel: FishPanel;
  floats: FloatTexts;
}
