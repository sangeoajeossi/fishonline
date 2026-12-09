// 아쿠아리움 화면: 컬렉션 물고기들이 산호초 픽셀 수조에서 헤엄치고, 산 장식이 놓이고, 머리 위에 이름이 뜬다.
// 내 아쿠아리움과 다른 유저의 아쿠아리움(구경) 둘 다 이걸로 그린다.
import { Application, Container, Sprite, Text } from 'pixi.js';
import type { VariantId } from '../sim/types';
import { FishSprite, type Rect } from './fishSprite';
import { followTurnedScreen } from './fullscreen';
import { decorArt } from './pixel/decorArt';
import { fishFrames, swimsLow } from './pixel/fishArt';
import { ART_SIDE, FLOOR_Y, TANK_H, TANK_W, tankArt } from './pixel/tankArt';

/** 수조 픽셀 배율 */
const SCALE = 2;
/** 아쿠아리움 배경으로 쓸 구역(산호초) */
const AQUARIUM_ZONE = 0;
const OPEN_AREA: Rect = { x: 14, y: 16, w: TANK_W - 28, h: FLOOR_Y - 36 };
const LOW_AREA: Rect = { x: 14, y: FLOOR_Y - 46, w: TANK_W - 28, h: 38 };

export interface AquariumContents {
  fish: readonly { speciesId: string; name: string; variant: VariantId }[];
  /** 놓을 장식 id */
  decor: readonly string[];
  /** 이름표 색 */
  tagColor: number;
}

/**
 * 이 창의 Pixi 앱만 지운다. destroy(true)는 Pixi 8에서 releaseGlobalResources까지 켜서
 * 바다 어항 앱도 같이 쓰는 전역 배치 풀을 지워 버린다(어항이 검게 멈춤). 그래서 화면 제거만 켠다.
 */
function destroyApp(app: Application): void {
  app.destroy({ removeView: true }, { children: true });
}

export class AquariumView {
  private app: Application | null = null;
  /** 닫혔는지. 수조가 다 뜨기(init) 전에 닫히면, 준비가 끝나는 대로 바로 지운다 */
  private closed = false;

  /** host 안에 수조를 만들고 장식과 물고기를 띄운다. onTapFish가 있으면 물고기를 누를 때 몇 번째 물고기인지 알려 준다 */
  async open(host: HTMLElement, contents: AquariumContents, onTapFish?: (index: number) => void): Promise<void> {
    const app = new Application();
    await app.init({ width: TANK_W * SCALE, height: TANK_H * SCALE, background: 0x050b14, antialias: false, roundPixels: true });
    // 기다리는 사이 창이 닫혔으면 앱이 안 보이는 곳에서 계속 돌지 않게 바로 지운다
    if (this.closed) {
      destroyApp(app);
      return;
    }
    host.appendChild(app.canvas);
    followTurnedScreen(app); // 폰 전체화면에서 바다 칸을 90° 돌려도 누른 수조 물고기가 맞게
    this.app = app;

    const tank = new Container();
    tank.scale.set(SCALE);
    const bg = new Sprite(tankArt(AQUARIUM_ZONE).background);
    bg.x = -ART_SIDE; // 배경의 옆 여백은 수조 밖(수조 캔버스는 가운데 TANK_W만 보임)
    tank.addChild(bg);
    for (const id of contents.decor) {
      const art = decorArt(id);
      if (!art) continue;
      const sprite = new Sprite(art.texture);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(art.x, FLOOR_Y + 4);
      tank.addChild(sprite);
    }
    const labels = new Container();
    app.stage.addChild(tank, labels);

    const items = contents.fish.map((f, i) => {
      const tap = onTapFish ? () => onTapFish(i) : undefined; // 수조 물고기를 누르면 정보 창(수조 무대)
      const sprite = new FishSprite(fishFrames(f.speciesId, 'adult', 'none', f.variant), swimsLow(f.speciesId) ? LOW_AREA : OPEN_AREA, tap);
      tank.addChild(sprite.view);
      const label = new Text({ text: f.name, style: { fontSize: 12, fill: contents.tagColor, fontWeight: 'bold' } });
      label.anchor.set(0.5, 1);
      labels.addChild(label);
      return { sprite, label };
    });
    app.ticker.add((t) => {
      for (const { sprite, label } of items) {
        sprite.update(t.deltaMS / 1000);
        label.position.set(sprite.x * SCALE, (sprite.y - sprite.height / 2 - 1) * SCALE);
      }
    });
  }

  close(): void {
    this.closed = true;
    if (this.app) destroyApp(this.app);
    this.app = null;
  }
}
