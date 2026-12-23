// 配乐：全部用 Web Audio API 合成 —— 没有一个采样文件。
// 120 BPM，F 大调；从 Dm 的神秘开场，到终幕落在 F 大三和弦上。
import { DURATION, rng } from './core.js';
import {
  BEAT, SCENES, HELLO, DISSOLVE, LOCK, IRIS_OPEN, TRAITS_AT, QUESTION, STEPS_AT, DIVE, CODE_STREAM, COMMAND,
  TERM_LINES_AT, META_AT, WIPE, BENTO_AT, TILE_DELAY, IRIS_CLOSE, LINES_AT, MERGE, FINALE,
} from './timeline.js';

const SR = 48000;
const hz = n => 440 * 2 ** ((n - 69) / 12);

const CHORDS = [
  [0, 'Dm9'], [4, 'Bb9'], [8, 'F9'], [12, 'C69'], [16, 'Dm9'], [20, 'Bb9'], [24, 'F9'], [28, 'C69'],
  [32, 'Dm9'], [36, 'Bb9'], [40, 'F9'], [44, 'C69'], [46, 'Dm9'], [50, 'Bb9'], [54, 'F9'],
];
const VOICE = { Dm9: [50, 57, 60, 64, 65], Bb9: [46, 53, 57, 60, 62], F9: [53, 57, 60, 64, 67], C69: [48, 55, 62, 64, 69] };
const ROOT = { Dm9: 38, Bb9: 34, F9: 41, C69: 36 };
const ARP = { Dm9: [74, 77, 81, 76], Bb9: [70, 74, 77, 81], F9: [72, 76, 79, 84], C69: [72, 74, 79, 76] };
const chordAt = t => CHORDS.filter(([s]) => s <= t + 1e-6).at(-1)[1];

export async function renderSoundtrack() {
  const ctx = new OfflineAudioContext(2, SR * DURATION, SR);
  new Score(ctx).compose();
  return toWav(await ctx.startRendering());
}

class Score {
  constructor(ctx) {
    this.ctx = ctx;
    this.r = rng(2024);
    this.noise = this.makeNoise(4);

    // 母带：总线 → 压缩 → 限幅
    const out = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 2.6; comp.attack.value = 0.006; comp.release.value = 0.22;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    // 母带均衡：切掉听不见的超低频，给高频一点空气感
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 32;
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 110;
    low.gain.value = -3;
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 5000;
    air.gain.value = 4;
    out.connect(hp).connect(low).connect(air).connect(comp).connect(lim).connect(ctx.destination);
    out.gain.setValueAtTime(0, 0);
    out.gain.linearRampToValueAtTime(1.1, 0.4);
    out.gain.setValueAtTime(1.1, 58.8);
    out.gain.linearRampToValueAtTime(0, 59.95);
    this.out = out;

    // 混响：用带阻尼的噪声生成冲激响应
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.8);
    this.verb = ctx.createGain();
    const ret = ctx.createGain();
    ret.gain.value = 0.5;
    this.verb.connect(verb).connect(ret).connect(out);

    // 附点八分延迟
    this.delay = ctx.createGain();
    const d = ctx.createDelay(2);
    d.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.36;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3400;
    const dret = ctx.createGain();
    dret.gain.value = 0.45;
    this.delay.connect(d).connect(lp).connect(fb).connect(d);
    lp.connect(dret).connect(out);
    dret.connect(this.verb);

    // 铺底和弦总线（统一的滤波器自动化）
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.Q.value = 0.6;
    this.padGain = ctx.createGain();
    this.padFilter.connect(this.padGain);
    this.padGain.connect(out);
    this.padGain.connect(this.verb);

    // 鼓总线：“揭晓”段落里整体闷掉
    this.drumFilter = ctx.createBiquadFilter();
    this.drumFilter.type = 'lowpass';
    this.drumFilter.frequency.value = 18000;
    this.drums = ctx.createGain();
    this.drums.gain.value = 0.9;
    this.drums.connect(this.drumFilter).connect(out);
  }

  makeNoise(seconds) {
    const b = this.ctx.createBuffer(1, SR * seconds, SR);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.r() * 2 - 1;
    return b;
  }

  impulse(seconds) {
    const n = SR * seconds;
    const b = this.ctx.createBuffer(2, n, SR);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const a = 0.75 * Math.exp(-t * 1.6) + 0.06;
        y += a * ((this.r() * 2 - 1) - y);
        d[i] = t < 0.012 ? 0 : y * Math.exp(-t * (6.9 / seconds) * 1.15);
      }
    }
    return b;
  }

  // —— 基础构件 ——
  env(param, t, peak, attack, hold, release, curve = 'exp') {
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    if (hold > 0) param.setValueAtTime(peak, t + attack + hold);
    if (curve === 'exp') param.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    else param.linearRampToValueAtTime(0.0001, t + attack + hold + release);
  }

  // src → 增益 → 声像 → 目的地（可选混响 / 延迟发送）；source 是真正需要 start 的声源
  chain(src, t, end, { gain, pan = 0, dest = this.out, verb = 0, delay = 0, source = src }) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(gain).connect(p).connect(dest);
    if (verb) {
      const s = this.ctx.createGain();
      s.gain.value = verb;
      p.connect(s).connect(this.verb);
    }
    if (delay) {
      const s = this.ctx.createGain();
      s.gain.value = delay;
      p.connect(s).connect(this.delay);
    }
    source.start(t);
    source.stop(end);
  }

  noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.loopStart = this.r() * 3;
    return s;
  }

  // —— 乐器 ——
  pad(t, end, notes, level = 1) {
    const { ctx } = this;
    notes.forEach((n, i) => {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(n);
        o.detune.value = det + (this.r() - 0.5) * 4;
        const g = ctx.createGain();
        this.env(g.gain, t, 0.05 * level, 1.4, Math.max(0, end - t - 1.4), 2.2, 'lin');
        this.chain(o, t, end + 2.4, { gain: g, pan: ((i / (notes.length - 1)) * 2 - 1) * 0.55 * Math.sign(det), dest: this.padFilter });
      }
    });
    const s = ctx.createOscillator();
    s.frequency.value = hz(notes[0] - 12);
    const g = ctx.createGain();
    this.env(g.gain, t, 0.035 * level, 1.2, Math.max(0, end - t - 1.2), 2.2, 'lin');
    this.chain(s, t, end + 2.4, { gain: g, dest: this.padFilter });
  }

  // FM 合成：ratio 小是电钢琴，ratio 大是玻璃钟
  bell(t, n, { vel = 0.12, decay = 1.8, ratio = 2, index = 1.4, pan = 0, verb = 0.5, delay = 0.25 } = {}) {
    const { ctx } = this;
    const f = hz(n);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f * ratio;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * index, t);
    mg.gain.exponentialRampToValueAtTime(f * index * 0.04 + 0.01, t + decay * 0.5);
    mod.connect(mg).connect(car.frequency);
    mod.start(t);
    mod.stop(t + decay + 0.1);
    const g = ctx.createGain();
    this.env(g.gain, t, vel, 0.004, 0, decay);
    this.chain(car, t, t + decay + 0.1, { gain: g, pan, verb, delay });
  }

  epiano(t, n, vel = 0.12, decay = 2.6, pan = 0) {
    this.bell(t, n, { vel, decay, ratio: 1, index: 1.1, pan, verb: 0.55, delay: 0.12 });
    this.bell(t, n + 12, { vel: vel * 0.18, decay: decay * 0.5, ratio: 1, index: 0.6, pan: -pan, verb: 0.4, delay: 0 });
  }

  bass(t, dur, n, vel = 0.22) {
    const { ctx } = this;
    // 基音 + 两个泛音：小喇叭上也能“听见”贝斯
    for (const [type, mul, v] of [['sine', 1, 0.85], ['triangle', 2, 0.32], ['sine', 3, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(n) * mul;
      const g = ctx.createGain();
      this.env(g.gain, t, vel * v, 0.008, Math.max(0, dur - 0.1), 0.12);
      this.chain(o, t, t + dur + 0.2, { gain: g });
    }
  }

  kick(t, vel = 0.8) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    const g = ctx.createGain();
    this.env(g.gain, t, vel, 0.002, 0.02, 0.38);
    this.chain(o, t, t + 0.5, { gain: g, dest: this.drums });
    const n = this.noiseSrc();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    n.connect(hp);
    const ng = ctx.createGain();
    this.env(ng.gain, t, vel * 0.08, 0.001, 0, 0.012);
    this.chain(hp, t, t + 0.05, { gain: ng, dest: this.drums, source: n });
  }

  noiseHit(t, { type = 'bandpass', freq = 2000, q = 1, vel = 0.2, attack = 0.001, decay = 0.1, pan = 0, verb = 0, dest = this.drums, sweep = null }) {
    const { ctx } = this;
    const n = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay);
    n.connect(f);
    const g = ctx.createGain();
    this.env(g.gain, t, vel, attack, 0, decay);
    this.chain(f, t, t + attack + decay + 0.05, { gain: g, pan, verb, dest, source: n });
  }

  clap(t, vel = 0.3) {
    for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.009, { freq: 1900, q: 0.9, vel: vel * (k === 2 ? 1 : 0.6), decay: k === 2 ? 0.16 : 0.01, verb: 0.25, pan: 0.05 });
  }

  hat(t, vel = 0.06, open = false) {
    this.noiseHit(t, { type: 'highpass', freq: 7600, q: 0.7, vel, decay: open ? 0.2 : 0.035, pan: 0.18 });
  }

  click(t, vel = 0.05) {
    this.noiseHit(t, { freq: 2600 + this.r() * 2400, q: 2.5, vel, decay: 0.012, pan: (this.r() - 0.5) * 0.3, dest: this.out });
    const o = this.ctx.createOscillator();
    o.frequency.value = 180 + this.r() * 60;
    const g = this.ctx.createGain();
    this.env(g.gain, t, vel * 0.5, 0.001, 0, 0.025);
    this.chain(o, t, t + 0.05, { gain: g });
  }

  blip(t, n = 96, vel = 0.03, pan = 0) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(n);
    const g = this.ctx.createGain();
    this.env(g.gain, t, vel, 0.002, 0.015, 0.05);
    this.chain(o, t, t + 0.1, { gain: g, pan, verb: 0.2 });
  }

  pop(t, vel = 0.12) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.08);
    const g = this.ctx.createGain();
    this.env(g.gain, t, vel, 0.002, 0, 0.12);
    this.chain(o, t, t + 0.2, { gain: g, verb: 0.2 });
  }

  whoosh(t, dur, vel = 0.16, from = -0.7, to = 0.7) {
    const { ctx } = this;
    const n = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5200, t + dur * 0.7);
    f.frequency.exponentialRampToValueAtTime(900, t + dur);
    n.connect(f);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(from, t);
    p.pan.linearRampToValueAtTime(to, t + dur);
    f.connect(g).connect(p).connect(this.out);
    const s = ctx.createGain();
    s.gain.value = 0.4;
    p.connect(s).connect(this.verb);
    n.start(t);
    n.stop(t + dur + 0.05);
  }

  riser(t, end, vel = 0.2) {
    const { ctx } = this;
    const n = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(9000, end);
    n.connect(f);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, end - 0.02);
    g.gain.linearRampToValueAtTime(0.0001, end + 0.01);
    f.connect(g).connect(this.out);
    const sv = ctx.createGain();
    sv.gain.value = 0.3;
    g.connect(sv).connect(this.verb);
    n.start(t);
    n.stop(end + 0.05);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(hz(50), t);
    o.frequency.exponentialRampToValueAtTime(hz(74), end);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(2400, end);
    o.connect(lp);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(vel * 0.25, end - 0.02);
    og.gain.linearRampToValueAtTime(0.0001, end + 0.01);
    lp.connect(og).connect(this.out);
    o.start(t);
    o.stop(end + 0.05);
  }

  impact(t, vel = 0.9) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(96, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 1.1);
    const g = ctx.createGain();
    this.env(g.gain, t, vel * 0.7, 0.004, 0.05, 1.9);
    this.chain(o, t, t + 2.2, { gain: g, verb: 0.15 });
    this.noiseHit(t, { type: 'lowpass', freq: 420, q: 0.7, vel: vel * 0.55, decay: 0.8, verb: 0.4, dest: this.out });
    this.noiseHit(t, { freq: 1400, q: 0.6, vel: vel * 0.12, decay: 0.35, verb: 0.5, dest: this.out });
    this.noiseHit(t, { type: 'highpass', freq: 5200, q: 0.7, vel: vel * 0.22, decay: 0.9, verb: 0.7, dest: this.out });
  }

  swell(t, end, vel = 0.12) {
    this.noiseHit(t, { type: 'highpass', freq: 2500, q: 0.6, vel, attack: end - t, decay: 0.08, verb: 0.5, dest: this.out });
  }

  // —— 总谱 ——
  compose() {
    const r = this.r;

    // 铺底和弦与滤波器的整体走势
    CHORDS.forEach(([t, name], i) => {
      const end = i < CHORDS.length - 1 ? CHORDS[i + 1][0] : 59.2;
      this.pad(t, end, VOICE[name], name === 'F9' && t === 54 ? 1.35 : 1);
    });
    const pf = this.padFilter.frequency;
    const pg = this.padGain.gain;
    [[0, 260, 0.0], [3.6, 420, 0.5], [4.05, 1300, 0.95], [6, 1200, 0.85], [14, 1500, 0.8], [24, 2000, 0.62],
      [META_AT, 900, 0.6], [35.9, 3600, 0.75], [36.3, 2600, 0.62], [45.3, 2600, 0.6], [46.1, 950, 0.75],
      [53.2, 1300, 0.7], [54.05, 2800, 1.0], [58, 1500, 0.8]].forEach(([t, f, v], i) => {
      if (i === 0) {
        pf.setValueAtTime(f, t);
        pg.setValueAtTime(v, t);
      } else {
        pf.exponentialRampToValueAtTime(f, t);
        pg.linearRampToValueAtTime(v, t);
      }
    });

    // —— 第一幕：深处的低音、打字声、粒子汇聚 ——
    for (const [n, v] of [[38, 0.07], [50, 0.028]]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = hz(n);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.linearRampToValueAtTime(v, 2.4);
      g.gain.linearRampToValueAtTime(v * 1.4, 3.95);
      g.gain.linearRampToValueAtTime(0.0001, 4.05);
      this.chain(o, 0, 4.1, { gain: g });
    }
    this.noiseHit(0.3, { type: 'lowpass', freq: 900, q: 0.5, vel: 0.02, attack: 3.4, decay: 0.3, dest: this.out });
    HELLO.times.forEach(t => this.click(t, 0.07));
    this.riser(DISSOLVE - 0.2, LOCK, 0.17);
    this.swell(DISSOLVE + 0.4, LOCK, 0.05);
    this.impact(LOCK, 0.95);
    [62, 69, 76, 81].forEach((n, i) => this.bell(LOCK + i * 0.06, n, { vel: 0.1, decay: 3.2, ratio: 3.5, index: 1.6, pan: (i - 1.5) * 0.3, verb: 0.7 }));
    this.bass(LOCK, 2.0, 34, 0.14);

    // 场景名切换时的数字“嘀”声
    SCENES.forEach((s, i) => this.blip(s.start + (i ? 0.1 : 0.4), 100, 0.018, 0.6));
    this.blip(0.3, 96, 0.015, -0.6);

    // —— 第二幕：光圈打开，性格四连 ——
    this.swell(IRIS_OPEN.start - 0.6, IRIS_OPEN.start + 0.1, 0.06);
    this.whoosh(IRIS_OPEN.start - 0.1, 1.0, 0.11, 0.3, -0.3);
    [[6.7, 74], [6.82, 81], [7.3, 69]].forEach(([t, n]) => this.bell(t, n, { vel: 0.06, decay: 2.4 }));
    TRAITS_AT.forEach((t, i) => this.bell(t, [72, 74, 77, 81][i], { vel: 0.1, decay: 2.2, pan: (i - 1.5) * 0.35 }));
    for (const [t] of CHORDS.filter(([s]) => s >= 4 && s < 24)) this.bass(t, 3.8, ROOT[chordAt(t)], 0.09);

    // —— 第三幕：思考的琶音、问题打字、每一步的提示音 ——
    this.whoosh(13.1, 0.9, 0.08, -0.4, 0.5);
    for (let t = 14; t < DIVE.start; t += BEAT / 2) {
      const notes = ARP[chordAt(t)];
      const k = Math.round((t - 14) / (BEAT / 2));
      this.bell(t, notes[k % 4], { vel: 0.022 + 0.018 * Math.min(1, (t - 14) / 6), decay: 0.9, ratio: 2, index: 0.8, pan: k % 2 ? 0.3 : -0.3, verb: 0.35, delay: 0.3 });
    }
    QUESTION.times.forEach(t => this.click(t, 0.05));
    STEPS_AT.forEach((t, i) => this.bell(t, [77, 81, 84, 89][i], { vel: 0.09, decay: 2.4, ratio: 3, index: 1.2, verb: 0.6 }));
    [77, 81, 84].forEach((n, i) => this.bell(STEPS_AT[3] + 0.04 * i, n, { vel: 0.05, decay: 3, ratio: 1, index: 0.8 }));
    this.riser(DIVE.start - 0.6, DIVE.start + DIVE.dur, 0.12);
    this.whoosh(DIVE.start, DIVE.dur + 0.2, 0.12, 0.6, -0.2);

    // —— 第四幕：律动进场 ——
    const DROP = DIVE.start + DIVE.dur;
    this.impact(DROP, 0.55);
    for (let beat = 0; DROP + (beat * BEAT) / 2 < IRIS_CLOSE.start - 0.01; beat++) {
      const t = DROP + (beat * BEAT) / 2;
      const inA = t < META_AT;
      const inB = t >= 36;
      const onBeat = beat % 2 === 0;
      if (inA || inB) {
        // 鼓
        if (inA ? beat % 4 === 0 : onBeat) this.kick(t, 0.7);
        if (beat % 4 === 2) this.clap(t, 0.26);
        this.hat(t, onBeat ? 0.07 : 0.1 + r() * 0.02);
        if (inB && !onBeat) this.hat(t, 0.05, true);
        if (inB) this.hat(t + BEAT / 4, 0.035);
        // 贝斯：八分音符脉冲
        const root = ROOT[chordAt(t)];
        this.bass(t + 0.01, BEAT / 2 - 0.06, inB && !onBeat ? root + 12 : root, onBeat ? 0.17 : 0.12);
        // 琶音
        const notes = ARP[chordAt(t)];
        this.bell(t, notes[beat % 4] + (inB && beat % 8 > 3 ? 12 : 0), { vel: inB ? 0.045 : 0.04, decay: 0.7, ratio: 3, index: 1.5, pan: beat % 2 ? 0.35 : -0.35, verb: 0.3, delay: 0.35 });
      } else if (t < 36 && onBeat && beat % 4 === 0) {
        this.kick(t, 0.5);
      }
    }
    // 编辑器里 token 流出、终端打字与回显
    CODE_STREAM.events.forEach((e, i) => { if (i % 2 === 0) this.click(e.t, 0.018 + r() * 0.01); });
    COMMAND.times.forEach(t => this.click(t, 0.05));
    TERM_LINES_AT.slice(0, 5).forEach((t, i) => this.blip(t + 0.3, 91 + (i % 2) * 2, 0.025, 0.4));
    this.bell(TERM_LINES_AT[5], 88, { vel: 0.06, decay: 1.4, ratio: 3 });
    this.bell(TERM_LINES_AT[5] + 0.09, 93, { vel: 0.06, decay: 1.8, ratio: 3 });
    // 揭晓：鼓闷掉，张力上升，计数器嗒嗒作响
    this.drumFilter.frequency.setValueAtTime(18000, META_AT - 0.01);
    this.drumFilter.frequency.exponentialRampToValueAtTime(380, META_AT + 0.4);
    this.drumFilter.frequency.setValueAtTime(380, WIPE.start);
    this.drumFilter.frequency.exponentialRampToValueAtTime(18000, 36.05);
    this.whoosh(META_AT - 0.2, 0.9, 0.08, 0.5, -0.5);
    [74, 81, 86].forEach((n, i) => this.bell(META_AT + 0.95 + i * 0.12, n, { vel: 0.05, decay: 3, ratio: 3.5, index: 1.4, verb: 0.7 }));
    for (let k = 0; k < 3; k++) {
      const at = META_AT + 1.45 + k * 0.12;
      for (let j = 0; j < 12; j++) this.click(at + j * 0.055 * (1 + j * 0.06), 0.022);
    }
    this.riser(META_AT + 1.6, WIPE.start + 0.25, 0.14);

    // —— 第五幕：擦除转场、能力便当盒 ——
    this.whoosh(WIPE.start - 0.1, WIPE.dur + 0.3, 0.13, -0.5, 0.5);
    this.impact(36.0, 0.4);
    this.bell(36.5, 77, { vel: 0.06, decay: 2 });
    this.whoosh(BENTO_AT - 0.4, 0.7, 0.07, 0.4, -0.4);
    TILE_DELAY.forEach((d, i) => {
      const t = BENTO_AT + 0.15 + d;
      this.pop(t + i * 0.012, 0.07);
      this.bell(t + 0.02, [81, 84, 88, 86, 89, 93][i], { vel: 0.035, decay: 1.4, ratio: 3, verb: 0.5 });
    });
    for (let k = 0; k < 16; k++) this.noiseHit(44 + k * 0.08, { freq: 1700, q: 0.8, vel: 0.03 + k * 0.006, decay: 0.05, verb: 0.2 });
    this.riser(44.2, IRIS_CLOSE.start, 0.13);
    this.whoosh(IRIS_CLOSE.start - 0.05, IRIS_CLOSE.dur + 0.4, 0.13, -0.6, 0.0);

    // —— 第六幕：电钢琴旋律，安静、贴近 ——
    this.epiano(46.0, 50, 0.05, 4, -0.2);
    this.epiano(46.0, 57, 0.05, 4, 0.2);
    this.epiano(50.0, 46, 0.05, 4, -0.2);
    this.epiano(50.0, 53, 0.05, 4, 0.2);
    const MELODY = [
      [LINES_AT[0], 69], [LINES_AT[0] + 0.5, 72], [LINES_AT[0] + 1.0, 74],
      [LINES_AT[1], 76], [LINES_AT[1] + 0.5, 74], [LINES_AT[1] + 1.0, 72], [LINES_AT[1] + 1.5, 69],
      [LINES_AT[2] + 0.1, 74], [LINES_AT[2] + 0.6, 77], [LINES_AT[2] + 1.1, 76],
      [LINES_AT[3], 74], [LINES_AT[3] + 0.5, 72], [LINES_AT[3] + 1.0, 69], [LINES_AT[3] + 1.75, 67],
    ];
    MELODY.forEach(([t, n], i) => this.epiano(t, n, 0.085, 2.4, (i % 3 - 1) * 0.2));
    this.riser(MERGE, FINALE, 0.15);
    this.swell(MERGE + 0.2, FINALE, 0.07);

    // —— 终幕：F 大和弦落地 ——
    this.impact(FINALE, 1.0);
    this.bass(FINALE, 4.2, 41, 0.2);
    [53, 57, 60, 64, 69].forEach((n, i) => this.epiano(FINALE + i * 0.012, n, 0.07, 5, (i - 2) * 0.2));
    [77, 81, 84, 88, 91, 96].forEach((n, i) => this.bell(FINALE + 0.65 + i * 0.09, n, { vel: 0.05, decay: 2.6, ratio: 3.5, index: 1.3, pan: (i - 2.5) * 0.25, verb: 0.7, delay: 0.3 }));
    this.bell(FINALE + 1.9, 81, { vel: 0.06, decay: 3, ratio: 2 });
    this.bell(FINALE + 2.1, 84, { vel: 0.05, decay: 3, ratio: 2 });
    for (let k = 0; k < 6; k++) this.blip(FINALE + 2.6 + k * 0.15, 98 + (k % 3), 0.012, 0.5);
    this.bell(58.0, 89, { vel: 0.035, decay: 2.5, ratio: 3.5, verb: 0.8 });
  }
}

// 16 位 PCM WAV（带三角分布抖动）
function toWav(buf) {
  const n = buf.length;
  const ch = buf.numberOfChannels;
  const view = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + n * ch * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, buf.sampleRate, true);
  view.setUint32(28, buf.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, i) => buf.getChannelData(i));
  const r = rng(7);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i] + (r() - r()) / 32768));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return view.buffer;
}
