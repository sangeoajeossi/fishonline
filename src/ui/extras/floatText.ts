// 어항 위에 잠깐 떠올랐다 사라지는 글자(하트·+포인트·주운 보물). 쓰다듬기(기능 3)·반짝이 줍기(기능 4)가 같이 쓴다.
import { Text } from 'pixi.js';
import type { TankView } from '../tankView';

/** 떠오르는 시간(초)과 떠오르는 높이(화면 점) */
const FLOAT_SEC = 1.3;
const FLOAT_RISE = 26;

interface Floating {
  text: Text;
  age: number;
  startY: number;
}

export class FloatTexts {
  private readonly tank: TankView;
  private readonly items: Floating[] = [];

  constructor(tank: TankView) {
    this.tank = tank;
    tank.onFrame((dt) => this.update(dt));
  }

  /** 화면 좌표 (x, y)에서 글자를 띄운다 */
  show(x: number, y: number, message: string, color = 0xffffff): void {
    const text = new Text({ text: message, style: { fontSize: 14, fill: color, fontWeight: 'bold', stroke: { color: 0x081a2c, width: 3 } } });
    text.anchor.set(0.5, 1);
    text.position.set(x, y);
    this.tank.screenLayer.addChild(text);
    this.items.push({ text, age: 0, startY: y });
  }

  private update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.age += dt;
      const t = f.age / FLOAT_SEC;
      f.text.y = f.startY - t * FLOAT_RISE;
      f.text.alpha = 1 - t * t;
      if (t < 1) continue;
      f.text.destroy();
      this.items.splice(i, 1);
    }
  }
}
