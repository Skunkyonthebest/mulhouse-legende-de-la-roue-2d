// Synthétiseur audio arcade procédural Web Audio API (zéro dépendance externe)

export class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmPlaying = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, duration, type = 'square', gainVal = 0.12, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  _noise(duration, gainVal = 0.14) {
    if (this.muted || !this.ctx) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playJump() {
    this._tone(240, 560, 0.11, 'square', 0.09);
  }

  playPaw(heavy = false) {
    if (heavy) {
      this._tone(160, 55, 0.16, 'sawtooth', 0.16);
      this._noise(0.11, 0.12);
    } else {
      this._tone(380, 140, 0.09, 'triangle', 0.12);
      this._noise(0.05, 0.06);
    }
  }

  playSwitch() {
    this._tone(420, 920, 0.08, 'square', 0.09);
    this._tone(680, 1240, 0.09, 'sine', 0.08, 0.04);
  }

  playHit() {
    this._tone(200, 70, 0.08, 'square', 0.13);
    this._noise(0.06, 0.1);
  }

  playHurt() {
    this._tone(180, 75, 0.18, 'sawtooth', 0.14);
  }

  playExplosion() {
    this._noise(0.28, 0.18);
    this._tone(120, 32, 0.28, 'sawtooth', 0.16);
  }

  playBretzelBeam() {
    this._tone(520, 880, 0.09, 'sawtooth', 0.08);
    this._tone(660, 440, 0.09, 'triangle', 0.07, 0.02);
  }

  playBretzelPop() {
    this._tone(440, 880, 0.08, 'sine', 0.11);
    this._tone(880, 1180, 0.1, 'triangle', 0.1, 0.06);
  }

  playPickup() {
    this._tone(523, 659, 0.07, 'square', 0.09);
    this._tone(659, 1046, 0.12, 'square', 0.09, 0.06);
  }

  playFatMode() {
    const notes = [261, 329, 392, 523, 659];
    notes.forEach((n, i) => this._tone(n, n * 1.05, 0.1, 'sawtooth', 0.11, i * 0.055));
  }

  playSuper(catId) {
    if (catId === 'skunk') {
      // BAWAAAWWW !
      this._tone(190, 95, 0.45, 'sawtooth', 0.18);
      this._tone(285, 140, 0.42, 'square', 0.12, 0.03);
      this._noise(0.25, 0.12);
    } else if (catId === 'poppy') {
      // PATOUNE ! : ronronnement doux + petit carillon joyeux de cœurs
      this._tone(110, 92, 0.36, 'sine', 0.14);
      this._tone(165, 138, 0.28, 'triangle', 0.08, 0.05);
      this._tone(523, 659, 0.1, 'triangle', 0.1, 0.04);
      this._tone(659, 784, 0.12, 'triangle', 0.1, 0.14);
      this._tone(784, 1046, 0.16, 'triangle', 0.11, 0.24);
    } else {
      // Hyper Ball ricochets
      this._tone(580, 1420, 0.12, 'square', 0.11);
      this._tone(740, 1680, 0.12, 'triangle', 0.1, 0.08);
    }
  }

  playGo() {
    this._tone(523, 523, 0.09, 'square', 0.1);
    this._tone(659, 659, 0.09, 'square', 0.1, 0.1);
    this._tone(784, 1046, 0.18, 'square', 0.11, 0.2);
  }

  playFlame() {
    this._noise(0.08, 0.08);
    this._tone(160, 90, 0.08, 'sawtooth', 0.06);
  }

  playMeteor() {
    this._tone(420, 90, 0.35, 'sawtooth', 0.16);
    this._noise(0.28, 0.16);
  }

  playShieldHit() {
    this._tone(880, 520, 0.08, 'sine', 0.1);
    this._tone(1240, 680, 0.07, 'triangle', 0.07, 0.02);
  }

  playKamikazeBeep() {
    this._tone(1120, 980, 0.06, 'square', 0.07);
  }

  playCarnetUnlock() {
    this._tone(523, 659, 0.09, 'triangle', 0.11);
    this._tone(659, 784, 0.09, 'triangle', 0.11, 0.08);
    this._tone(1046, 1318, 0.22, 'triangle', 0.12, 0.16);
  }

  playBossAlert() {
    for (let i = 0; i < 3; i++) {
      this._tone(360, 220, 0.18, 'sawtooth', 0.13, i * 0.24);
    }
  }

  startBgm() {
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    const bass = [130.8, 130.8, 155.6, 174.6, 196.0, 174.6, 155.6, 146.8];
    const lead = [523.2, 0, 622.2, 587.3, 523.2, 392.0, 466.2, 523.2];
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const b = bass[this.bgmStep % bass.length];
      const l = lead[this.bgmStep % lead.length];
      this._tone(b, b, 0.14, 'triangle', 0.038);
      if (l > 0) this._tone(l, l, 0.11, 'square', 0.022);
      this.bgmStep++;
    }, 185);
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
