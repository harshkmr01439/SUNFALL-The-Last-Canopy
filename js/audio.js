class SoundEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.muted = false;
    this.initialized = false;

    this.noiseBuffer = null;
    this.voiceTimeout = null;
    this.lastHurtSpeak = 0;
    this.hurtWords = ['आह!', 'उफ़!', 'अरे!', 'ओह!'];
    this.hurtIdx = 0;
    this.voices = [];

    // 132 BPM Action-Battle Music Sequencer
    this.seqTimer = null;
    this.seqStep = 0;
    this.intensity = 0; // 0..1

    this._loadAudioSettings();

    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        this.voices = window.speechSynthesis.getVoices() || [];
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  _loadAudioSettings() {
    try {
      const raw = localStorage.getItem('sunfall_audio_v1');
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.musicEnabled === 'boolean') this.musicEnabled = d.musicEnabled;
      if (typeof d.sfxEnabled === 'boolean') this.sfxEnabled = d.sfxEnabled;
    } catch (_) {}
  }

  _saveAudioSettings() {
    try {
      localStorage.setItem(
        'sunfall_audio_v1',
        JSON.stringify({ musicEnabled: this.musicEnabled, sfxEnabled: this.sfxEnabled })
      );
    } catch (_) {}
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.15;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.compressor.connect(this.master);
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? 0.42 : 0;
    this.musicGain.connect(this.compressor);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? 1.0 : 0;
    this.sfxGain.connect(this.compressor);

    // Precompute 2-second white noise buffer
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this._startActionSequencer();
    this.initialized = true;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    this._saveAudioSettings();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.42 : 0, this.ctx.currentTime, 0.06);
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    this._saveAudioSettings();
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 1.0 : 0, this.ctx.currentTime, 0.06);
    }
    if (!this.sfxEnabled && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    return this.sfxEnabled;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    if (this.muted && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    return this.muted;
  }

  _pickVoice(preferDeep = false) {
    if (!this.voices.length && 'speechSynthesis' in window) {
      this.voices = window.speechSynthesis.getVoices() || [];
    }
    const hi = this.voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
    const en = this.voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    const pool = hi.length ? hi : en.length ? en : this.voices;
    if (!pool.length) return null;

    if (preferDeep) {
      const deep = pool.find((v) => /hemant|madhur|david|mark|george|male/i.test(v.name));
      return deep || pool[0];
    }
    const clear = pool.find((v) => /swara|kalpana|lekha|heera|aria|google हिन्दी/i.test(v.name));
    return clear || pool[0];
  }

  _speak(text, { pitch = 1.0, rate = 1.0, volume = 0.95, deep = false } = {}) {
    if (this.muted || !this.sfxEnabled || !text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'hi-IN';
      const v = this._pickVoice(deep);
      if (v) utter.voice = v;
      utter.pitch = pitch;
      utter.rate = rate;
      utter.volume = volume;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  // ===== HIGH-ENERGY ACTION-HORROR BATTLE SEQUENCER (Free-Fire style groove) =====
  _startActionSequencer() {
    if (this.seqTimer) clearInterval(this.seqTimer);
    // 16th note at ~132 BPM = 113ms
    this.seqTimer = setInterval(() => {
      if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
      if (!this.musicEnabled || this.muted) return;
      this._playSeqStep(this.seqStep);
      this.seqStep = (this.seqStep + 1) % 32; // 2-bar loop
    }, 115);
  }

  _playSeqStep(step) {
    const now = this.ctx.currentTime;
    const barStep = step % 16;

    // 1. Punchy 808 Kick on syncopated trap/action beats
    if ([0, 3, 6, 8, 10, 14].includes(barStep)) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 2. Crisp Trap Snare / Clap on 4 & 12
    if (barStep === 4 || barStep === 12) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.value = 1.2;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      noise.start(now);
      noise.stop(now + 0.13);
    }

    // 3. Driving Hi-Hats (rapid 16th rolls on high intensity)
    if (step % 2 === 0 || (this.intensity > 0.3 && barStep >= 12)) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7500, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(step % 4 === 2 ? 0.14 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(this.musicGain);
      noise.start(now);
      noise.stop(now + 0.05);
    }

    // 4. Driving 808 Sub-Bassline (D1 -> Bb0 -> C1 -> A0)
    if (barStep === 0 || barStep === 6 || barStep === 10) {
      const bassRoots = [73.42, 58.27, 65.41, 55.0]; // D2, Bb1, C2, A1
      const barIdx = Math.floor(step / 8) % 4;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassRoots[barIdx], now);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240 + this.intensity * 180, now);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    // 5. Energetic Heroic-Dark Synth Riff (every 8th note)
    if (step % 2 === 0) {
      // D minor heroic battle arp: D4, F4, A4, D5, C5, A4, G4, F4 | Bb3, D4, F4, Bb4, A4, G4, F4, E4
      const riff = [
        293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 392.0, 349.23,
        233.08, 293.66, 349.23, 466.16, 440.0, 392.0, 349.23, 329.63,
      ];
      const freq = riff[(step / 2) % riff.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400 + this.intensity * 1200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  updateAmbience(darknessRatio) {
    this.intensity = Math.max(0, Math.min(1, darknessRatio));
  }

  // ===== PUNCHY GUNSHOTS & COMBAT SFX =====
  playGunshot(gunId = 'pistol', powered = false) {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const now = this.ctx.currentTime;

    // 1. Sharp mechanical transient crack + low punch
    const punch = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punch.type = gunId === 'railcannon' ? 'sawtooth' : 'triangle';

    const startFreq =
      gunId === 'railcannon' ? 520 : gunId === 'shotgun' ? 220 : gunId === 'smg' ? 360 : 300;
    const endFreq = gunId === 'railcannon' ? 55 : 48;
    const dur = gunId === 'railcannon' ? 0.24 : gunId === 'shotgun' ? 0.2 : 0.11;

    punch.frequency.setValueAtTime(startFreq, now);
    punch.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    pGain.gain.setValueAtTime(gunId === 'shotgun' ? 0.55 : 0.42, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    punch.connect(pGain);
    pGain.connect(this.sfxGain);
    punch.start(now);
    punch.stop(now + dur + 0.02);

    // 2. Crisp gunfire noise burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(gunId === 'shotgun' ? 1100 : 2100, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + dur);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(gunId === 'shotgun' ? 0.58 : 0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // 3. Solar power harmonic zing if awakened
    if (powered) {
      const zing = this.ctx.createOscillator();
      const zGain = this.ctx.createGain();
      zing.type = 'sine';
      zing.frequency.setValueAtTime(1100, now);
      zing.frequency.exponentialRampToValueAtTime(440, now + 0.14);
      zGain.gain.setValueAtTime(0.16, now);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      zing.connect(zGain);
      zGain.connect(this.sfxGain);
      zing.start(now);
      zing.stop(now + 0.16);
    }
  }

  playHeroSlash(powered = false) {
    this.playGunshot('pistol', powered);
  }

  // Iconic FPS / Free-Fire Hitmarker & Kill Confirm!
  playHitmarker(isKill = false) {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    const tick = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    tick.type = 'triangle';
    tick.frequency.setValueAtTime(isKill ? 1450 : 1050, now);
    tick.frequency.exponentialRampToValueAtTime(600, now + 0.055);
    tGain.gain.setValueAtTime(0.35, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    tick.connect(tGain);
    tGain.connect(this.sfxGain);
    tick.start(now);
    tick.stop(now + 0.065);

    if (isKill) {
      // Satisfying double-chime kill confirm
      [880, 1318.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    }
  }

  playExplosion() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    sGain.gain.setValueAtTime(0.65, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sGain);
    sGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.5);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.48);
  }

  // ===== VOICES & MONSTER SFX =====
  showVoiceBanner(speaker, text, isHero = false, duration = 4200) {
    const banner = document.getElementById('voice-banner');
    const spEl = document.getElementById('voice-speaker');
    const txEl = document.getElementById('voice-text');
    if (!banner || !spEl || !txEl) return;

    spEl.textContent = speaker;
    spEl.classList.toggle('hero', isHero);
    txEl.textContent = `"${text}"`;
    banner.classList.remove('hidden');

    clearTimeout(this.voiceTimeout);
    this.voiceTimeout = setTimeout(() => {
      banner.classList.add('hidden');
    }, duration);
  }

  playMonsterVoice(line = null, intensity = 1.0) {
    if (line) {
      this.showVoiceBanner('VAELKOR, THE SUN-EATER', line, false, 4500);
      this._speak(line, { pitch: 0.05, rate: 0.72, volume: 0.95, deep: true });
    }
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    const dur = 1.45 * intensity;

    const oscA = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    sub.type = 'sine';
    oscA.frequency.setValueAtTime(84, now);
    oscA.frequency.exponentialRampToValueAtTime(34, now + dur);
    sub.frequency.setValueAtTime(48, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + dur);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(360, now);
    formant.frequency.linearRampToValueAtTime(160, now + dur * 0.5);
    formant.frequency.linearRampToValueAtTime(420, now + dur * 0.8);
    formant.Q.value = 4.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.45 * intensity, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    oscA.connect(formant);
    formant.connect(gain);
    sub.connect(gain);
    gain.connect(this.sfxGain);

    oscA.start(now);
    sub.start(now);
    oscA.stop(now + dur + 0.04);
    sub.stop(now + dur + 0.04);
  }

  playHeroVoice(type = 'battle', line = null) {
    if (line) {
      this.showVoiceBanner('WARDEN SOLIS', line, true, 4000);
      this._speak(line, { pitch: 1.02, rate: 1.04, volume: 0.95, deep: false });
    }
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    if (type === 'hurt') {
      const nowMs = performance.now();
      if (nowMs - this.lastHurtSpeak > 650) {
        this.lastHurtSpeak = nowMs;
        const word = this.hurtWords[this.hurtIdx % this.hurtWords.length];
        this.hurtIdx++;
        this._speak(word, { pitch: 0.85, rate: 1.32, volume: 1.0, deep: true });
      }

      const osc = this.ctx.createOscillator();
      const formant = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(265, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.28);
      formant.type = 'bandpass';
      formant.Q.value = 3.6;
      formant.frequency.setValueAtTime(750, now);
      formant.frequency.linearRampToValueAtTime(1350, now + 0.12);
      formant.frequency.exponentialRampToValueAtTime(520, now + 0.28);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.55, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (line) {
      [392.0, 523.25, 659.25].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.001, now + i * 0.05);
        gain.gain.linearRampToValueAtTime(0.14, now + i * 0.05 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + i * 0.05);
        osc.stop(now + 0.6);
      });
    }
  }

  playGirlVoice(line) {
    if (line) {
      this.showVoiceBanner('LYRA, DAWN WARRIOR', line, true, 4200);
      this._speak(line, { pitch: 1.24, rate: 1.05, volume: 0.95, deep: false });
    }
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.001, now + i * 0.05);
      gain.gain.linearRampToValueAtTime(0.13, now + i * 0.05 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.05);
      osc.stop(now + 0.6);
    });
  }

  playMonsterApproachingAlarm() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const now = this.ctx.currentTime;
    [0, 0.24, 0.48].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const base = idx === 2 ? 110 : 146.83;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(base * 0.6, now + offset + 0.22);
      gain.gain.setValueAtTime(0.01, now + offset);
      gain.gain.linearRampToValueAtTime(0.38, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.25);
    });
  }

  playMonsterFootstep(intensity = 0.5) {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.16);
    gain.gain.setValueAtTime(0.18 + intensity * 0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playFootstep(inCave = false) {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = inCave ? 'bandpass' : 'lowpass';
    filter.frequency.value = inCave ? 950 : 480;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.07);
  }

  playHeroDash() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  playSunbeam() {
    this.playGunshot('railcannon', true);
  }

  playSolarNova() {
    this.playExplosion();
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [330, 495, 660].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 0.45);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.52);
    });
  }

  playPuzzleRotate() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.06);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPuzzleSeal() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880.0, now + 0.07);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playPowerAwaken() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0];
    chord.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.05);
    });
  }

  playEclipseRoar() {
    if (!this.initialized || !this.ctx || this.muted || !this.sfxEnabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    const dur = 1.65;

    // Duck background music briefly so the Lion/Devil Roar cuts through loudly!
    if (this.musicGain && this.musicEnabled) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0.08, now + 0.05);
      this.musicGain.gain.setValueAtTime(0.08, now + 1.35);
      this.musicGain.gain.linearRampToValueAtTime(0.42, now + 1.85);
    }

    // Overdrive distortion curve for fierce lion snarl
    const ws = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = ((3 + 45) * x * 20 * (Math.PI / 180)) / (Math.PI + 45 * Math.abs(x));
    }
    ws.curve = curve;

    // 1. Lion Breath & Snarl Noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.Q.value = 2.0;
    nFilter.frequency.setValueAtTime(420, now);
    nFilter.frequency.linearRampToValueAtTime(980, now + 0.25);
    nFilter.frequency.exponentialRampToValueAtTime(220, now + dur);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.01, now);
    nGain.gain.linearRampToValueAtTime(0.95, now + 0.08);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    // 2. Dual-Sawtooth Lion Throat + 28Hz Rattle
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(124, now);
    osc1.frequency.exponentialRampToValueAtTime(46, now + dur);
    osc2.frequency.setValueAtTime(131, now);
    osc2.frequency.exponentialRampToValueAtTime(49, now + dur);

    const rattle = this.ctx.createOscillator();
    const rDepth = this.ctx.createGain();
    rattle.frequency.setValueAtTime(28, now);
    rDepth.gain.setValueAtTime(0.32, now);

    const throatGain = this.ctx.createGain();
    throatGain.gain.setValueAtTime(0.01, now);
    throatGain.gain.linearRampToValueAtTime(0.82, now + 0.09);
    throatGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    rattle.connect(rDepth);
    rDepth.connect(throatGain.gain);

    // 3. Sub-Bass Chest Boom
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(76, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.01, now);
    subGain.gain.linearRampToValueAtTime(0.9, now + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(ws);

    osc1.connect(throatGain);
    osc2.connect(throatGain);
    throatGain.connect(ws);

    ws.connect(this.sfxGain);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);

    noise.start(now);
    osc1.start(now);
    osc2.start(now);
    rattle.start(now);
    sub.start(now);

    noise.stop(now + dur + 0.05);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
    rattle.stop(now + dur + 0.05);
    sub.stop(now + dur + 0.05);
  }
}
