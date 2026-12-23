/**
 * HAKUJU: Blade of Drifting Petals
 * Pure Web Audio API procedural katana SFX & pentatonic Japanese BGM engine.
 * Zero external audio assets. Safely no-ops in headless Node environments.
 */

const VALID_BGM_MODES = new Set(['menu', 'combat', 'boss', 'calm', 'off']);

// Yo pentatonic (bright daylight Japanese scale) centered on D4
const YO_SCALE = [
  293.66, 329.63, 392.00, 440.00, 493.88,
  587.33, 659.25, 783.99, 880.00, 987.77
];

// Hirajoshi pentatonic (poignant, tense, duel-oriented) centered on D4
const HIRAJOSHI_SCALE = [
  293.66, 329.63, 349.23, 440.00, 466.16,
  587.33, 659.25, 698.46, 880.00, 932.33
];

function getAudioContextCtor() {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function clamp01(v) {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

export class KatanaAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.muted = false;
    this.masterVol = 0.75;
    this.bgmVol = 0.45;
    this.bgmMode = 'off';

    this._bgmTimer = null;
    this._bgmNextTime = 0;
    this._bgmStep = 0;
    this._bgmBar = 0;
    this._padVoiceTimer = 0;
    this._supported = !!getAudioContextCtor();
  }

  init() {
    if (!this._supported) return false;
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      this._supported = false;
      return false;
    }

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch (_err) {
        this._supported = false;
        return false;
      }

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.masterGain.gain.value = this.muted ? 0 : this.masterVol;
      this.sfxGain.gain.value = 1.0;
      this.bgmGain.gain.value = this.bgmMode === 'off' ? 0 : this.bgmVol;

      this._createNoiseBuffer();
    }

    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }

    if (this.bgmMode !== 'off' && !this._bgmTimer) {
      this._startBgmScheduler();
    }
    return true;
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 2.0);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // slight pink softening keeps high-velocity swings airy instead of harsh static
      last = last * 0.14 + white * 0.86;
      data[i] = last;
    }
    this.noiseBuffer = buffer;
  }

  _ready() {
    if (!this.ctx || this.muted || !this.sfxGain) return false;
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _makeNoiseSource(startTime, duration) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const maxOffset = Math.max(0, this.noiseBuffer.duration - duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(startTime, offset, duration + 0.02);
    return src;
  }

  setMasterVolume(vol) {
    this.masterVol = clamp01(vol);
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      const target = this.muted ? 0 : this.masterVol;
      this.masterGain.gain.setTargetAtTime(target, t, 0.025);
    }
  }

  setBgmVolume(vol) {
    this.bgmVol = clamp01(vol);
    if (this.ctx && this.bgmGain) {
      const t = this.ctx.currentTime;
      const target = this.bgmMode === 'off' ? 0 : this.bgmVol;
      this.bgmGain.gain.setTargetAtTime(target, t, 0.05);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.02);
    }
    return this.muted;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.02);
    }
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  // ---------------------------------------------------------------------------
  // Core 4 synthesized katana SFX
  // ---------------------------------------------------------------------------

  playWhoosh(comboStep = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const stepPitch = 1 + Math.min(comboStep, 4) * 0.075;
    const dur = comboStep >= 2 ? 0.19 : 0.14;

    // Layer 1: air-parting body whoosh
    const bodySrc = this._makeNoiseSource(t, dur);
    const bodyFilter = this.ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.Q.setValueAtTime(1.5, t);
    bodyFilter.frequency.setValueAtTime(520 * stepPitch, t);
    bodyFilter.frequency.exponentialRampToValueAtTime(1550 * stepPitch, t + dur * 0.34);
    bodyFilter.frequency.exponentialRampToValueAtTime(260, t + dur);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, t);
    bodyGain.gain.linearRampToValueAtTime(comboStep >= 2 ? 0.28 : 0.21, t + 0.022);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    bodySrc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(this.sfxGain);

    // Layer 2: sharp blade-edge silk whistle
    const edgeSrc = this._makeNoiseSource(t, dur * 0.85);
    const edgeFilter = this.ctx.createBiquadFilter();
    edgeFilter.type = 'bandpass';
    edgeFilter.Q.setValueAtTime(4.2, t);
    edgeFilter.frequency.setValueAtTime(2200 * stepPitch, t);
    edgeFilter.frequency.exponentialRampToValueAtTime(4400 * stepPitch, t + dur * 0.25);
    edgeFilter.frequency.exponentialRampToValueAtTime(1400, t + dur * 0.82);

    const edgeGain = this.ctx.createGain();
    edgeGain.gain.setValueAtTime(0.001, t);
    edgeGain.gain.linearRampToValueAtTime(0.11, t + 0.014);
    edgeGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.82);

    edgeSrc.connect(edgeFilter);
    edgeFilter.connect(edgeGain);
    edgeGain.connect(this.sfxGain);
  }

  playMeatCleave(isHeavy = false, multiHitIndex = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const hitShift = Math.pow(1.045, Math.min(multiHitIndex, 8));
    const dur = isHeavy ? 0.22 : 0.145;

    // 1. Sub chest thump
    const thump = this.ctx.createOscillator();
    thump.type = isHeavy ? 'triangle' : 'sine';
    thump.frequency.setValueAtTime((isHeavy ? 128 : 152) * hitShift, t);
    thump.frequency.exponentialRampToValueAtTime(isHeavy ? 34 : 48, t + (isHeavy ? 0.14 : 0.095));

    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(isHeavy ? 0.44 : 0.30, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.16 : 0.11));

    thump.connect(thumpGain);
    thumpGain.connect(this.sfxGain);
    thump.start(t);
    thump.stop(t + (isHeavy ? 0.17 : 0.12));

    // 2. Crisp lacerating noise tear
    const tearSrc = this._makeNoiseSource(t, dur);
    const tearFilter = this.ctx.createBiquadFilter();
    tearFilter.type = 'bandpass';
    tearFilter.Q.setValueAtTime(isHeavy ? 1.8 : 2.3, t);
    tearFilter.frequency.setValueAtTime((isHeavy ? 1850 : 2500) * hitShift, t);
    tearFilter.frequency.exponentialRampToValueAtTime(420, t + dur);

    const tearGain = this.ctx.createGain();
    tearGain.gain.setValueAtTime(0.001, t);
    tearGain.gain.linearRampToValueAtTime(isHeavy ? 0.34 : 0.25, t + 0.008);
    tearGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    tearSrc.connect(tearFilter);
    tearFilter.connect(tearGain);
    tearGain.connect(this.sfxGain);

    // 3. Subtle blade ring accent
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime((isHeavy ? 960 : 1420) * hitShift, t);
    ring.frequency.exponentialRampToValueAtTime((isHeavy ? 520 : 880) * hitShift, t + 0.085);

    const ringGain = this.ctx.createGain();
    ringGain.gain.setValueAtTime(isHeavy ? 0.10 : 0.075, t);
    ringGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    ring.connect(ringGain);
    ringGain.connect(this.sfxGain);
    ring.start(t);
    ring.stop(t + 0.10);
  }

  playParryClang() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Classic 4-partial inharmonic forged-steel clang
    const partials = [
      { freq: 1185, amp: 0.24, decay: 0.62, type: 'triangle' },
      { freq: 1842, amp: 0.19, decay: 0.54, type: 'sine' },
      { freq: 2794, amp: 0.15, decay: 0.48, type: 'sine' },
      { freq: 4136, amp: 0.11, decay: 0.41, type: 'sine' }
    ];

    for (let i = 0; i < partials.length; i++) {
      const p = partials[i];
      const osc = this.ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq * 1.015, t);
      osc.frequency.exponentialRampToValueAtTime(p.freq, t + 0.025);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, t + p.decay);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + p.decay + 0.02);
    }

    // Crisp transient spark crack
    const sparkSrc = this._makeNoiseSource(t, 0.065);
    const sparkFilter = this.ctx.createBiquadFilter();
    sparkFilter.type = 'highpass';
    sparkFilter.frequency.setValueAtTime(2800, t);

    const sparkGain = this.ctx.createGain();
    sparkGain.gain.setValueAtTime(0.32, t);
    sparkGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    sparkSrc.connect(sparkFilter);
    sparkFilter.connect(sparkGain);
    sparkGain.connect(this.sfxGain);

    // Weighty steel shock pulse
    const punch = this.ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(210, t);
    punch.frequency.exponentialRampToValueAtTime(56, t + 0.11);

    const punchGain = this.ctx.createGain();
    punchGain.gain.setValueAtTime(0.28, t);
    punchGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    punch.connect(punchGain);
    punchGain.connect(this.sfxGain);
    punch.start(t);
    punch.stop(t + 0.13);
  }

  playSheatheClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Koiguchi metallic snap (two rapid crisp clicks)
    const freqs = [2480, 3820];
    for (let i = 0; i < freqs.length; i++) {
      const start = t + i * 0.022;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], start);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.62, start + 0.045);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.18 : 0.14, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.055);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.065);
    }

    const snapSrc = this._makeNoiseSource(t, 0.04);
    const snapFilter = this.ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.Q.setValueAtTime(6.0, t);
    snapFilter.frequency.setValueAtTime(3400, t);

    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.19, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.036);

    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(this.sfxGain);
  }

  // ---------------------------------------------------------------------------
  // Extended procedural SFX
  // ---------------------------------------------------------------------------

  playIaiDash() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Silk-ripping wind burst
    const windSrc = this._makeNoiseSource(t, 0.24);
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.setValueAtTime(2.6, t);
    windFilter.frequency.setValueAtTime(900, t);
    windFilter.frequency.exponentialRampToValueAtTime(4800, t + 0.055);
    windFilter.frequency.exponentialRampToValueAtTime(480, t + 0.23);

    const windGain = this.ctx.createGain();
    windGain.gain.setValueAtTime(0.001, t);
    windGain.gain.linearRampToValueAtTime(0.32, t + 0.015);
    windGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.sfxGain);

    // High cold harmonic draw-out
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1680, t);
    ring.frequency.exponentialRampToValueAtTime(2960, t + 0.05);
    ring.frequency.exponentialRampToValueAtTime(1420, t + 0.20);

    const ringGain = this.ctx.createGain();
    ringGain.gain.setValueAtTime(0.001, t);
    ringGain.gain.linearRampToValueAtTime(0.11, t + 0.01);
    ringGain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);

    ring.connect(ringGain);
    ringGain.connect(this.sfxGain);
    ring.start(t);
    ring.stop(t + 0.22);
  }

  playIaiDetonate(order = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const pitchMult = Math.pow(1.06, Math.min(order, 10));

    // Crisp cross-slash blade pop
    const popOsc = this.ctx.createOscillator();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(1540 * pitchMult, t);
    popOsc.frequency.exponentialRampToValueAtTime(620 * pitchMult, t + 0.09);

    const popGain = this.ctx.createGain();
    popGain.gain.setValueAtTime(0.22, t);
    popGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    popOsc.connect(popGain);
    popGain.connect(this.sfxGain);
    popOsc.start(t);
    popOsc.stop(t + 0.12);

    // Shimmer harmonic overtone
    const hi = this.ctx.createOscillator();
    hi.type = 'sine';
    hi.frequency.setValueAtTime(3080 * pitchMult, t);
    hi.frequency.exponentialRampToValueAtTime(2350 * pitchMult, t + 0.14);

    const hiGain = this.ctx.createGain();
    hiGain.gain.setValueAtTime(0.095, t);
    hiGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    hi.connect(hiGain);
    hiGain.connect(this.sfxGain);
    hi.start(t);
    hi.stop(t + 0.16);

    // Tight sub thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140 * Math.min(pitchMult, 1.35), t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.11);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.32, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.13);

    // Short slicing noise burst
    const sliceSrc = this._makeNoiseSource(t, 0.085);
    const sliceFilter = this.ctx.createBiquadFilter();
    sliceFilter.type = 'bandpass';
    sliceFilter.Q.setValueAtTime(3.1, t);
    sliceFilter.frequency.setValueAtTime(2600 * pitchMult, t);
    sliceFilter.frequency.exponentialRampToValueAtTime(900, t + 0.08);

    const sliceGain = this.ctx.createGain();
    sliceGain.gain.setValueAtTime(0.22, t);
    sliceGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

    sliceSrc.connect(sliceFilter);
    sliceFilter.connect(sliceGain);
    sliceGain.connect(this.sfxGain);
  }

  playDeflectTalisman() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Crystalline chime
    const chimeNotes = [1760, 2637];
    for (let i = 0; i < chimeNotes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chimeNotes[i], t + i * 0.015);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.015);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.11, t + i * 0.015 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.015 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.015);
      osc.stop(t + i * 0.015 + 0.26);
    }

    // Crisp paper snap
    const snapSrc = this._makeNoiseSource(t, 0.045);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(4.0, t);
    filter.frequency.setValueAtTime(3200, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
    snapSrc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
  }

  playThunderStrike() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Electric crackle burst
    const crackSrc = this._makeNoiseSource(t, 0.16);
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'highpass';
    crackFilter.frequency.setValueAtTime(1800, t);
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.32, t);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.sfxGain);

    // Rolling spring thunder rumble
    const rumbleSrc = this._makeNoiseSource(t + 0.02, 0.72);
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(620, t + 0.02);
    rumbleFilter.frequency.exponentialRampToValueAtTime(95, t + 0.72);
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, t + 0.02);
    rumbleGain.gain.linearRampToValueAtTime(0.38, t + 0.05);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.sfxGain);

    // Bright arc zap
    const zap = this.ctx.createOscillator();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(840, t);
    zap.frequency.exponentialRampToValueAtTime(110, t + 0.12);
    const zapGain = this.ctx.createGain();
    zapGain.gain.setValueAtTime(0.11, t);
    zapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    zap.connect(zapGain);
    zapGain.connect(this.sfxGain);
    zap.start(t);
    zap.stop(t + 0.14);
  }

  playSwordWave() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(760, t);
    osc1.frequency.exponentialRampToValueAtTime(340, t + 0.24);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1145, t);
    osc2.frequency.exponentialRampToValueAtTime(510, t + 0.22);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.8, t);
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.exponentialRampToValueAtTime(480, t + 0.24);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.26);
    osc2.stop(t + 0.26);

    const airSrc = this._makeNoiseSource(t, 0.22);
    const airFilter = this.ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.Q.setValueAtTime(3.2, t);
    airFilter.frequency.setValueAtTime(1600, t);
    airFilter.frequency.exponentialRampToValueAtTime(600, t + 0.22);
    const airGain = this.ctx.createGain();
    airGain.gain.setValueAtTime(0.12, t);
    airGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(this.sfxGain);
  }

  playPlayerHit() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, t);
    thud.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.36, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.18);

    const knockSrc = this._makeNoiseSource(t, 0.12);
    const knockFilter = this.ctx.createBiquadFilter();
    knockFilter.type = 'lowpass';
    knockFilter.frequency.setValueAtTime(680, t);
    knockFilter.frequency.exponentialRampToValueAtTime(180, t + 0.11);
    const knockGain = this.ctx.createGain();
    knockGain.gain.setValueAtTime(0.28, t);
    knockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    knockSrc.connect(knockFilter);
    knockFilter.connect(knockGain);
    knockGain.connect(this.sfxGain);
  }

  playGuardBreak() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Shattering chime cluster
    const shards = [2120, 2680, 3440, 4210];
    for (let i = 0; i < shards.length; i++) {
      const start = t + i * 0.018;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(shards[i], start);
      osc.frequency.exponentialRampToValueAtTime(shards[i] * 0.88, start + 0.35);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.38);
    }

    // Deep resonant temple gong
    const gongPartials = [165, 248, 392, 540];
    for (let i = 0; i < gongPartials.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(gongPartials[i], t);
      osc.frequency.exponentialRampToValueAtTime(gongPartials[i] * 0.96, t + 0.85);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18 / (i + 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.90);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.92);
    }
  }

  playBossPhase() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Deep taiko boom
    this._scheduleTaiko(t, 0.42, 92, 38, this.sfxGain);
    this._scheduleTaiko(t + 0.19, 0.34, 108, 44, this.sfxGain);

    // Koto pentatonic glissando
    for (let i = 0; i < HIRAJOSHI_SCALE.length; i++) {
      this._scheduleKotoPluck(
        t + 0.06 + i * 0.036,
        HIRAJOSHI_SCALE[i],
        0.095,
        0.55,
        this.sfxGain
      );
    }
  }

  playUiClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.032);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.042);
  }

  playCardSelect() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 880.00];
    for (let i = 0; i < notes.length; i++) {
      this._scheduleKotoPluck(t + i * 0.045, notes[i], 0.12, 0.38, this.sfxGain);
    }
  }

  playCoin() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const tones = [1480, 2217.46];
    for (let i = 0; i < tones.length; i++) {
      const start = t + i * 0.048;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tones[i], start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.24);
    }
  }

  playHeal() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [440.00, 587.33, 659.25, 880.00];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.10, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.38);
    }
  }

  playShrineChime() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    // Kagura bell shimmer
    const bells = [1567.98, 2349.32, 3135.96, 3951.07];
    for (let i = 0; i < bells.length; i++) {
      const start = t + (i % 2) * 0.09 + Math.floor(i / 2) * 0.012;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bells[i], start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.085 / (1 + i * 0.25), start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0007, start + 0.72);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.75);
    }
  }

  playThunderDrumWarning() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Low menacing taiko rumble
    this._scheduleTaiko(t, 0.28, 78, 34, this.sfxGain);
    this._scheduleTaiko(t + 0.16, 0.20, 68, 30, this.sfxGain);

    // Faint static warning buzz
    const buzzSrc = this._makeNoiseSource(t, 0.36);
    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.Q.setValueAtTime(5.2, t);
    buzzFilter.frequency.setValueAtTime(1400, t);
    buzzFilter.frequency.exponentialRampToValueAtTime(2400, t + 0.34);

    const buzzGain = this.ctx.createGain();
    buzzGain.gain.setValueAtTime(0.001, t);
    buzzGain.gain.linearRampToValueAtTime(0.055, t + 0.06);
    buzzGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

    buzzSrc.connect(buzzFilter);
    buzzFilter.connect(buzzGain);
    buzzGain.connect(this.sfxGain);

    const hum = this.ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(64, t);
    hum.frequency.linearRampToValueAtTime(72, t + 0.30);

    const humFilter = this.ctx.createBiquadFilter();
    humFilter.type = 'bandpass';
    humFilter.Q.setValueAtTime(3.0, t);
    humFilter.frequency.setValueAtTime(190, t);

    const humGain = this.ctx.createGain();
    humGain.gain.setValueAtTime(0.001, t);
    humGain.gain.linearRampToValueAtTime(0.07, t + 0.05);
    humGain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    hum.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(this.sfxGain);
    hum.start(t);
    hum.stop(t + 0.34);
  }

  playChargeReady() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Crisp high-pitched metallic ring indicating full heavy charge
    const partials = [
      { freq: 2093.0, amp: 0.16, decay: 0.34, type: 'triangle' },
      { freq: 3135.96, amp: 0.12, decay: 0.28, type: 'sine' },
      { freq: 4186.01, amp: 0.08, decay: 0.22, type: 'sine' }
    ];
    for (let i = 0; i < partials.length; i++) {
      const p = partials[i];
      const osc = this.ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq * 1.01, t);
      osc.frequency.exponentialRampToValueAtTime(p.freq, t + 0.02);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, t + p.decay);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + p.decay + 0.02);
    }

    const pingSrc = this._makeNoiseSource(t, 0.032);
    const pingFilter = this.ctx.createBiquadFilter();
    pingFilter.type = 'highpass';
    pingFilter.frequency.setValueAtTime(3600, t);
    const pingGain = this.ctx.createGain();
    pingGain.gain.setValueAtTime(0.14, t);
    pingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);

    pingSrc.connect(pingFilter);
    pingFilter.connect(pingGain);
    pingGain.connect(this.sfxGain);
  }

  playExecutionSlash() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Deep resonant chest punch for posture-break execution
    this._scheduleTaiko(t, 0.34, 112, 32, this.sfxGain);

    // Dual staggered cross-slash tearing noise bursts
    const delays = [0, 0.038];
    const freqs = [2400, 1750];
    for (let i = 0; i < delays.length; i++) {
      const start = t + delays[i];
      const tearSrc = this._makeNoiseSource(start, 0.19);
      const tearFilter = this.ctx.createBiquadFilter();
      tearFilter.type = 'bandpass';
      tearFilter.Q.setValueAtTime(2.0, start);
      tearFilter.frequency.setValueAtTime(freqs[i], start);
      tearFilter.frequency.exponentialRampToValueAtTime(360, start + 0.18);

      const tearGain = this.ctx.createGain();
      tearGain.gain.setValueAtTime(0.001, start);
      tearGain.gain.linearRampToValueAtTime(i === 0 ? 0.34 : 0.28, start + 0.01);
      tearGain.gain.exponentialRampToValueAtTime(0.001, start + 0.19);

      tearSrc.connect(tearFilter);
      tearFilter.connect(tearGain);
      tearGain.connect(this.sfxGain);
    }

    // Sub resonance drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(132, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.22);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.42, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.26);

    // Forged-steel cross-ring overtone
    const rings = [
      { freq: 987.77, amp: 0.14, decay: 0.42 },
      { freq: 1479.98, amp: 0.10, decay: 0.36 }
    ];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(r.freq * 1.02, t);
      osc.frequency.exponentialRampToValueAtTime(r.freq * 0.94, t + r.decay);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(r.amp, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, t + r.decay);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + r.decay + 0.02);
    }
  }

  // ---------------------------------------------------------------------------
  // Procedural Japanese Pentatonic BGM Synthesizer
  // ---------------------------------------------------------------------------

  _scheduleKotoPluck(startTime, freq, volume, duration, destination) {
    if (!this.ctx || !destination) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.4, startTime);
    filter.frequency.setValueAtTime(freq * 6.5, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), startTime + duration * 0.65);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.22;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0008, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(env);
    env.connect(destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.03);
    osc2.stop(startTime + duration + 0.03);
  }

  _scheduleShakuhachiPad(startTime, freq, volume, duration, destination) {
    if (!this.ctx || !destination) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.22);

    const vibrato = this.ctx.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 4.6;
    const vibDepth = this.ctx.createGain();
    vibDepth.gain.value = freq * 0.006;
    vibrato.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0008, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + duration * 0.28);
    env.gain.linearRampToValueAtTime(volume * 0.72, startTime + duration * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(destination);

    // Subtle airy breath overtone
    if (this.noiseBuffer) {
      const breath = this._makeNoiseSource(startTime, duration);
      const breathFilter = this.ctx.createBiquadFilter();
      breathFilter.type = 'bandpass';
      breathFilter.Q.value = 8.0;
      breathFilter.frequency.setValueAtTime(freq * 2.0, startTime);
      const breathGain = this.ctx.createGain();
      breathGain.gain.setValueAtTime(0.0006, startTime);
      breathGain.gain.linearRampToValueAtTime(volume * 0.22, startTime + duration * 0.24);
      breathGain.gain.exponentialRampToValueAtTime(0.0006, startTime + duration);
      breath.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(destination);
    }

    osc.start(startTime);
    vibrato.start(startTime);
    osc.stop(startTime + duration + 0.04);
    vibrato.stop(startTime + duration + 0.04);
  }

  _scheduleTaiko(startTime, volume, startFreq, endFreq, destination) {
    if (!this.ctx || !destination) return;

    const drum = this.ctx.createOscillator();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(startFreq, startTime);
    drum.frequency.exponentialRampToValueAtTime(endFreq, startTime + 0.19);

    const drumGain = this.ctx.createGain();
    drumGain.gain.setValueAtTime(0.001, startTime);
    drumGain.gain.linearRampToValueAtTime(volume, startTime + 0.007);
    drumGain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.34);

    drum.connect(drumGain);
    drumGain.connect(destination);
    drum.start(startTime);
    drum.stop(startTime + 0.36);

    if (this.noiseBuffer) {
      const skin = this._makeNoiseSource(startTime, 0.055);
      const skinFilter = this.ctx.createBiquadFilter();
      skinFilter.type = 'lowpass';
      skinFilter.frequency.setValueAtTime(520, startTime);
      const skinGain = this.ctx.createGain();
      skinGain.gain.setValueAtTime(volume * 0.32, startTime);
      skinGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.052);
      skin.connect(skinFilter);
      skinFilter.connect(skinGain);
      skinGain.connect(destination);
    }
  }

  setBgmMode(mode) {
    const nextMode = VALID_BGM_MODES.has(mode) ? mode : 'off';
    const changed = nextMode !== this.bgmMode;
    this.bgmMode = nextMode;

    if (!this.ctx || !this.bgmGain) {
      return;
    }

    const t = this.ctx.currentTime;
    if (nextMode === 'off') {
      this.bgmGain.gain.setTargetAtTime(0, t, 0.12);
      this._stopBgmScheduler();
      return;
    }

    this.bgmGain.gain.setTargetAtTime(this.bgmVol, t, 0.16);
    if (changed || !this._bgmTimer) {
      this._bgmStep = 0;
      this._bgmBar = 0;
      this._bgmNextTime = t + 0.08;
      this._startBgmScheduler();
    }
  }

  _startBgmScheduler() {
    this._stopBgmScheduler();
    if (!this.ctx || this.bgmMode === 'off') return;
    if (this._bgmNextTime < this.ctx.currentTime) {
      this._bgmNextTime = this.ctx.currentTime + 0.06;
    }
    this._bgmTimer = setInterval(() => this._tickBgm(), 90);
  }

  _stopBgmScheduler() {
    if (this._bgmTimer !== null) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _tickBgm() {
    if (!this.ctx || this.bgmMode === 'off' || !this.bgmGain) return;
    if (this.ctx.state !== 'running') return;

    const lookahead = 0.24;
    if (this._bgmNextTime < this.ctx.currentTime - 0.12) {
      this._bgmNextTime = this.ctx.currentTime + 0.04;
    }

    while (this._bgmNextTime < this.ctx.currentTime + lookahead) {
      const stepDuration = this._scheduleBgmStep(this._bgmNextTime);
      this._bgmNextTime += stepDuration;
    }
  }

  _scheduleBgmStep(t) {
    const mode = this.bgmMode;
    const step = this._bgmStep;
    const bar = this._bgmBar;

    let stepDur = 0.34;
    if (mode === 'menu' || mode === 'calm') {
      stepDur = mode === 'calm' ? 0.56 : 0.48;
      const pattern = [0, 3, 2, 5, 4, 3, 6, 5];
      const idx = pattern[step % pattern.length];
      if (step % 2 === 0 || (bar % 2 === 1 && step % 8 === 5)) {
        const note = YO_SCALE[(idx + (bar % 2 === 1 ? 1 : 0)) % YO_SCALE.length];
        this._scheduleKotoPluck(t, note, mode === 'calm' ? 0.075 : 0.095, 1.35, this.bgmGain);
      }
      if (step === 0) {
        const padNotes = [293.66, 220.00, 261.63, 293.66];
        const padFreq = padNotes[bar % padNotes.length];
        this._scheduleShakuhachiPad(t, padFreq, mode === 'calm' ? 0.055 : 0.068, stepDur * 7.6, this.bgmGain);
      }
    } else if (mode === 'combat') {
      stepDur = 0.26;
      const melodyA = [0, 2, 3, 5, 3, 2, 4, 3];
      const melodyB = [3, 5, 6, 7, 5, 4, 3, 2];
      const pat = (bar % 2 === 0) ? melodyA : melodyB;
      const noteIdx = pat[step % pat.length];

      if (step !== 3 || bar % 2 === 1) {
        this._scheduleKotoPluck(t, YO_SCALE[noteIdx], 0.11, 0.55, this.bgmGain);
      }
      if (step === 0 || step === 4) {
        this._scheduleKotoPluck(t, YO_SCALE[0] * 0.5, 0.10, 0.85, this.bgmGain);
      }
      // Taiko pulse
      if (step === 0) {
        this._scheduleTaiko(t, 0.19, 102, 44, this.bgmGain);
      } else if (step === 4) {
        this._scheduleTaiko(t, 0.15, 118, 52, this.bgmGain);
      } else if (step === 6 && bar % 2 === 1) {
        this._scheduleTaiko(t, 0.10, 146, 74, this.bgmGain);
      }
      if (step === 0 && bar % 2 === 0) {
        this._scheduleShakuhachiPad(t, 293.66, 0.048, stepDur * 7.2, this.bgmGain);
      }
    } else if (mode === 'boss') {
      stepDur = 0.205;
      const bossPatA = [0, 3, 4, 5, 7, 5, 4, 3];
      const bossPatB = [5, 4, 3, 4, 6, 5, 3, 2];
      const pat = (bar % 2 === 0) ? bossPatA : bossPatB;
      const noteIdx = pat[step % pat.length];

      this._scheduleKotoPluck(t, HIRAJOSHI_SCALE[noteIdx], 0.125, 0.42, this.bgmGain);
      if (step === 0 || step === 3 || step === 6) {
        this._scheduleKotoPluck(t, HIRAJOSHI_SCALE[0] * 0.5, 0.115, 0.55, this.bgmGain);
      }
      // Driving taiko & shime-daiko accent
      if (step === 0) {
        this._scheduleTaiko(t, 0.24, 96, 40, this.bgmGain);
      } else if (step === 3 || step === 5) {
        this._scheduleTaiko(t, 0.16, 134, 62, this.bgmGain);
      } else if (step === 7 && bar % 2 === 1) {
        this._scheduleTaiko(t, 0.18, 178, 86, this.bgmGain);
      }
      if (step === 0) {
        const padNotes = [293.66, 233.08, 220.00, 293.66];
        this._scheduleShakuhachiPad(t, padNotes[bar % padNotes.length], 0.058, stepDur * 7.5, this.bgmGain);
      }
    }

    this._bgmStep = (this._bgmStep + 1) % 8;
    if (this._bgmStep === 0) {
      this._bgmBar = (this._bgmBar + 1) % 16;
    }
    return stepDur;
  }

  dispose() {
    this._stopBgmScheduler();
    this.bgmMode = 'off';
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.compressor = null;
  }
}
