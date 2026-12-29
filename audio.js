/* Procedural Web Audio synthesizer for HYDRA THERMOPILE — zero external assets */
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.muted = false;
      this.noiseBuffer = null;
      this.ambientStarted = false;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.8;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this._createNoiseBuffer();
        this._startAmbient();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch((error) => console.warn('HYDRA audio could not resume:', error));
      }
    }

    _startAmbient() {
      if (this.ambientStarted) return;
      this.ambientStarted = true;
      const t = this.ctx.currentTime;

      const hum = this.ctx.createOscillator();
      const humGain = this.ctx.createGain();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(47, t);
      humGain.gain.setValueAtTime(0.028, t);
      hum.connect(humGain);
      humGain.connect(this.masterGain);
      hum.start(t);

      const overtone = this.ctx.createOscillator();
      const overtoneGain = this.ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(94, t);
      overtoneGain.gain.setValueAtTime(0.008, t);
      overtone.connect(overtoneGain);
      overtoneGain.connect(this.masterGain);
      overtone.start(t);

      if (this.noiseBuffer) {
        const water = this.ctx.createBufferSource();
        const filter = this.ctx.createBiquadFilter();
        const waterGain = this.ctx.createGain();
        water.buffer = this.noiseBuffer;
        water.loop = true;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, t);
        waterGain.gain.setValueAtTime(0.006, t);
        water.connect(filter);
        filter.connect(waterGain);
        waterGain.connect(this.masterGain);
        water.start(t);
      }
    }

    _createNoiseBuffer() {
      const length = this.ctx.sampleRate * 1.4;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        const t = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(t);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.8, t, 0.025);
      }
      return this.muted;
    }

    _ready() {
      return !this.muted && this.ctx && this.ctx.state === 'running';
    }

    playSwitch() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;

      // Brass clunk
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(86, t + 0.085);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);

      // Tiny hydraulic tick
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, t);
        filter.Q.setValueAtTime(2.5, t);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.055, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        src.connect(filter);
        filter.connect(ng);
        ng.connect(this.masterGain);
        src.start(t);
        src.stop(t + 0.07);
      }
    }

    playEmberStoke() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.18);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    }

    playPickup() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((frequency, index) => {
        const start = t + index * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.075, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    }

    playLocked() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.setValueAtTime(102, t + 0.06);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    playEmpCharge() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(920, t + 0.36);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.4);
    }

    playEmpPulse() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;

      // Sub drop
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(185, t);
      sub.frequency.exponentialRampToValueAtTime(34, t + 0.48);
      sg.gain.setValueAtTime(0.28, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      sub.connect(sg);
      sg.connect(this.masterGain);
      sub.start(t);
      sub.stop(t + 0.55);

      // Electric zap
      const zap = this.ctx.createOscillator();
      const zg = this.ctx.createGain();
      const zf = this.ctx.createBiquadFilter();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(1320, t);
      zap.frequency.exponentialRampToValueAtTime(190, t + 0.24);
      zf.type = 'bandpass';
      zf.frequency.setValueAtTime(1400, t);
      zf.Q.setValueAtTime(3.0, t);
      zg.gain.setValueAtTime(0.09, t);
      zg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      zap.connect(zf);
      zf.connect(zg);
      zg.connect(this.masterGain);
      zap.start(t);
      zap.stop(t + 0.3);
    }

    playFloodWarning() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.linearRampToValueAtTime(70, t + 0.28);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
    }

    playFloodSurge() {
      if (!this._ready() || !this.noiseBuffer) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, t);
      filter.frequency.linearRampToValueAtTime(920, t + 0.16);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.82);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.88);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.9);
    }

    playDredge() {
      if (!this._ready() || !this.noiseBuffer) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1100, t);
      filter.frequency.exponentialRampToValueAtTime(2800, t + 0.16);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.26);
    }

    playDoorOpen() {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const notes = [293.66, 369.99, 440, 587.33]; // D major warm brass chord
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.06);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, t + idx * 0.06);
        gain.gain.setValueAtTime(0.001, t + idx * 0.06);
        gain.gain.linearRampToValueAtTime(0.11, t + idx * 0.06 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.72);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + idx * 0.06);
        osc.stop(t + idx * 0.06 + 0.76);
      });

      // Pneumatic door slide
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(620, t);
        f.Q.setValueAtTime(1.8, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        src.connect(f);
        f.connect(g);
        g.connect(this.masterGain);
        src.start(t);
        src.stop(t + 0.48);
      }
    }

    playLevelComplete(isFinal) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const chord = isFinal
        ? [261.63, 329.63, 392.0, 523.25, 659.25, 783.99]
        : [261.63, 329.63, 392.0, 523.25];
      chord.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        const start = t + i * 0.085;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.9);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.94);
      });
    }
  }

  window.SoundEngine = SoundEngine;
})();
