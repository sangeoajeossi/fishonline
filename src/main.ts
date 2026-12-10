// 시작점: 게임 진행(GameSession)을 불러오고 화면 조각들을 연결한다.
import './style.css';
import { lang, t } from './i18n';
import { GameSession } from './game/session';
import { tagColor } from './game/shop';
import { buildAlbumContent } from './ui/albumView';
import { buildDexContent } from './ui/dexView';
import { buildDigestContent } from './ui/digestView';
import { FishInfoPanel } from './ui/fishInfoPanel';
import { FishPanel } from './ui/fishPanel';
import { PromptView } from './ui/promptView';
import { addFullscreenButton } from './ui/fullscreen';
import { ForecastBanner } from './ui/forecastBanner';
import { buildFriendsContent } from './ui/friendsView';
import { buildLifeCardList } from './ui/lifeCardView';
import { NewsFeed } from './ui/newsFeed';
import { el, openModal, toast } from './ui/overlay';
import { buildMoveContent } from './ui/moveView';
import { Notifier } from './ui/notifier';
import { loadFishSprites } from './ui/pixel/fishArt';
import { buildShopContent } from './ui/shopView';
import { mountExtras } from './ui/extras';
import { FloatTexts } from './ui/extras/floatText';
import { TankView } from './ui/tankView';
import { TopBar } from './ui/topBar';
import { openMyAquarium, useAquariumStage } from './ui/visitView';
import { AquariumStage } from './ui/aquariumStage';

function mustGet(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} 없음`);
  return node;
}

async function main(): Promise<void> {
  document.documentElement.lang = lang(); // 언어는 i18n.ts가 읽힐 때 정해져 있다
  document.title = t('FishOnline 프로토타입', 'FishOnline Prototype');
  await loadFishSprites(); // 물고기 그림 파일을 다 불러온 뒤에 어항을 그린다
  const session = GameSession.load();
  const sea = new TankView((fishId) => infoPanel.show(fishId));
  const infoPanel = new FishInfoPanel(mustGet('panel'), session, sea, mustGet('sea')); // 다른 유저 물고기를 누르면 내 물고기 창 자리(바다만 전체화면이면 바다 칸 오른쪽)에 그 물고기 정보
  const seaHost = mustGet('sea');
  await sea.init(seaHost);
  // ⛶: PC는 바다가 이미 창 전체라 페이지 전체를 브라우저 전체화면으로(위에 얹은 창들도 보이게), 폰은 바다 화면만 화면 가득
  const isPhone = () => window.matchMedia('(max-width: 760px), (max-height: 520px)').matches;
  addFullscreenButton(seaHost, () => (isPhone() ? seaHost : document.documentElement));
  const panel = new FishPanel(mustGet('panel'), session);
  const feed = new NewsFeed(mustGet('feed'), session);
  const forecast = new ForecastBanner(mustGet('forecast'), session);
  const notifier = new Notifier(session);
  const prompt = new PromptView(mustGet('prompt'), session); // 이름 짓기·알 선택·갈림길: 바다 화면 위쪽 질문
  useAquariumStage(new AquariumStage(seaHost, mustGet('panel'))); // 아쿠아리움은 바다 칸에서 수조로 바뀌어 보인다

  const topBar = new TopBar(mustGet('topbar'), session, {
    openDex: () => openModal(t('도감', 'Field Guide'), buildDexContent(session.state)),
    openLifeCards: () => openModal(t('일생 기록', 'Life Stories'), buildLifeCardList(session)),
    openAlbum: () => openModal(t('앨범', 'Album'), buildAlbumContent(session)),
    openShop: () => openModal(t('상점', 'Shop'), buildShopContent(session)),
    openMove: () => {
      const wrap = el('div');
      const close = openModal(t('이사', 'Move'), wrap);
      wrap.append(buildMoveContent(session, close));
    },
    openAquarium: () => openMyAquarium(session),
    openFriends: () => openModal(t('친구', 'Friends'), buildFriendsContent(session)),
    notifyOn: () => notifier.enabled,
    toggleNotify: async () => {
      if (notifier.enabled) {
        notifier.turnOff();
        return false;
      }
      const on = await notifier.turnOn();
      toast(on
        ? t('알림을 켰어요. 탭을 열어 둔 동안 예보와 부화를 알려 드려요', "Notifications on! While this tab is open, we'll let you know about forecasts and hatching")
        : t('이 브라우저에서 알림이 막혀 있어요', 'Notifications are blocked in this browser'));
      return on;
    },
    reset: () => {
      if (!confirm(t('저장을 지우고 처음부터 시작할까요?', 'Delete your save and start over?'))) return;
      session.reset();
      location.reload();
    },
  });

  // 덧붙인 기능(src/features.ts에서 켜고 끔). 요약 창 칸을 먼저 등록해야 하므로 session.start() 전에 붙인다
  mountExtras({ session, tank: sea, topBar, feed, infoPanel, panel, floats: new FloatTexts(sea) });

  const renderAll = () => {
    topBar.render();
    sea.sync(session.state, tagColor(session.profile));
    panel.render();
    feed.render();
    forecast.render();
    infoPanel.refresh(); // 보던 물고기가 떠났거나 잡아먹혔으면 정보 창을 닫는다
    prompt.render(); // 대답할 일이 생겼으면 가운데 창으로
  };
  session.onChange(renderAll);
  session.onDigest((digest, news) => {
    feed.markSeen();
    renderAll();
    openModal(t('자리를 비운 동안', 'While you were away'), buildDigestContent(session, digest, news)); // 닫히면 promptView가 남은 질문을 띄운다(onModalClose)
  });
  // 보고 있는 동안 생긴 다른 유저 소식은 알림으로
  session.onNews((news) => news.forEach((line) => toast(line)));

  renderAll();
  session.start();
  if (session.attendanceReward > 0) toast(t(`출석 보상 +${session.attendanceReward}P`, `Daily visit bonus +${session.attendanceReward}P`));
}

void main();
