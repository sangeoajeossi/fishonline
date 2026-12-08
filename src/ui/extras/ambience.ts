// 잔잔한 바다 소리(기능 10): 위 막대 「🔈 바다 소리」를 누르면 파도처럼 천천히 커졌다 작아지는 물소리와 가끔 뽀글 거품 소리가 난다.
// 소리 파일 없이 브라우저가 소리를 만들어 낸다(Web Audio). 브라우저 정책상 누르기 전엔 소리가 날 수 없어 켜 둔 상태는 저장하지 않는다.
import { t } from '../../i18n';
import { el } from '../overlay';
import type { ExtrasDeps } from './deps';

/** 전체 소리 크기 0~1 */
const VOLUME = 0.22;
/** 파도가 한 번 밀려왔다 빠지는 데 걸리는 시간(초) */
const WAVE_SEC = 9;
/** 거품 소리 사이 간격(초): 최소 + 0~범위 */
const BUBBLE_GAP_MIN = 1.5;
const BUBBLE_GAP_RANGE = 4;

export function mountAmbience({ topBar }: ExtrasDeps): void {
  const sound = new SeaSound();
  const label = () => (sound.playing ? t('바다 소리 끄기', 'Sea sounds off') : t('바다 소리 켜기', 'Sea sounds on'));
  const btn = el('button', 'btn ghost', label());
  btn.title = t('파도·거품 소리를 켜고 꺼요', 'Turn wave and bubble sounds on or off');
  btn.addEventListener('click', () => {
    if (sound.playing) sound.stop();
    else sound.start();
    btn.textContent = label();
  });
  topBar.addButton('sea', btn); // 「바다」 탭
}

class SeaSound {
  private ctx: AudioContext | null = null;
  private bubbleTimer = 0;

  get playing(): boolean { return this.ctx !== null; }

  start(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);

    // 물소리: 낮게 깔린 잡음(갈색 잡음)을 둔하게 걸러서, 크기를 천천히 오르내리게 한다
    const noise = ctx.createBufferSource();
    noise.buffer = brownNoise(ctx, 4);
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const swell = ctx.createGain();
    swell.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 1 / WAVE_SEC;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.35;
    lfo.connect(lfoDepth).connect(swell.gain);
    noise.connect(filter).connect(swell).connect(master);
    noise.start();
    lfo.start();

    const bubble = () => {
      if (this.ctx !== ctx) return;
      plop(ctx, master);
      this.bubbleTimer = window.setTimeout(bubble, (BUBBLE_GAP_MIN + Math.random() * BUBBLE_GAP_RANGE) * 1000);
    };
    bubble();
  }

  stop(): void {
    window.clearTimeout(this.bubbleTimer);
    void this.ctx?.close();
    this.ctx = null;
  }
}

/** 낮은 소리가 많은 잡음(파도·물속 웅웅거림 느낌) seconds초 */
function brownNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}

/** 뽀글: 짧게 높아지는 맑은 소리 */
function plop(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  const base = 260 + Math.random() * 260;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 2.6, now + 0.09);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  osc.connect(gain).connect(out);
  osc.start(now);
  osc.stop(now + 0.16);
}
