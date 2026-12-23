import { AudioSettings, ChaosEffectId } from '../shared/types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private settings: AudioSettings = {
    sfxEnabled: true,
    sfxVolume: 0.65,
    ttsEnabled: false,
    ttsVolume: 0.8,
    musicEnabled: false,
    musicVolume: 0.25,
  };

  public updateSettings(next: AudioSettings): void {
    const musicChanged = next.musicEnabled !== this.settings.musicEnabled;
    this.settings = { ...next };
    if (musicChanged) {
      if (this.settings.musicEnabled) {
        this.startMusic();
      } else {
        this.stopMusic();
      }
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getGain(mult = 1): number {
    return Math.max(0, Math.min(1, this.settings.sfxVolume * mult));
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainMult = 0.25,
    delay = 0
  ): void {
    if (!this.settings.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const vol = this.getGain(gainMult);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playNoise(duration: number, filterFreq: number, gainMult = 0.28, delay = 0): void {
    if (!this.settings.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.2), now + duration);

    const gain = this.ctx.createGain();
    const vol = this.getGain(gainMult);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playJump(): void {
    this.playTone(230, 520, 0.14, 'triangle', 0.22);
  }

  public playDash(): void {
    this.playNoise(0.14, 1400, 0.16);
    this.playTone(420, 180, 0.14, 'sawtooth', 0.1);
  }

  public playPlaceBlock(): void {
    // Tok şantiye tahta/beton sesi
    this.playTone(190, 95, 0.09, 'square', 0.16);
    this.playNoise(0.06, 800, 0.14);
  }

  public playCheckpoint(): void {
    this.playTone(440, 440, 0.12, 'triangle', 0.24, 0);
    this.playTone(554.37, 554.37, 0.12, 'triangle', 0.24, 0.09);
    this.playTone(659.25, 659.25, 0.2, 'triangle', 0.28, 0.18);
    this.playTone(880, 880, 0.35, 'triangle', 0.26, 0.28);
  }

  public playFall(): void {
    this.playTone(420, 110, 0.45, 'sawtooth', 0.18);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.01, i === notes.length - 1 ? 0.6 : 0.16, 'triangle', 0.26, i * 0.11);
    });
  }

  public playEffect(effectId: ChaosEffectId): void {
    switch (effectId) {
      case 'marti':
        // Sentezlenmiş martı çığlığı
        this.playTone(1150, 1650, 0.13, 'sawtooth', 0.14, 0);
        this.playTone(1550, 920, 0.18, 'sawtooth', 0.12, 0.11);
        break;
      case 'kaygan':
        this.playTone(720, 290, 0.28, 'sine', 0.22);
        this.playTone(520, 840, 0.2, 'sine', 0.16, 0.12);
        break;
      case 'lodos':
        this.playNoise(0.9, 680, 0.24);
        break;
      case 'simit':
        this.playTone(280, 110, 0.26, 'triangle', 0.25);
        this.playNoise(0.18, 900, 0.18, 0.08);
        break;
      case 'tnt':
        // Kısa fitil + boom
        this.playNoise(0.28, 2200, 0.1, 0);
        this.playNoise(0.55, 420, 0.36, 0.25);
        this.playTone(130, 38, 0.52, 'sawtooth', 0.3, 0.25);
        break;
      case 'beton':
        this.playTone(160, 62, 0.22, 'square', 0.22, 0);
        this.playNoise(0.25, 620, 0.26, 0.12);
        break;
      case 'meteor':
        this.playTone(340, 48, 0.72, 'sawtooth', 0.28, 0);
        this.playNoise(0.85, 520, 0.42, 0.35);
        break;
      case 'yercekimi':
        this.playTone(220, 880, 0.36, 'sine', 0.2, 0);
        this.playTone(880, 180, 0.4, 'sine', 0.2, 0.34);
        break;
      case 'blok_paketi':
        this.playTone(440, 660, 0.12, 'triangle', 0.2, 0);
        this.playTone(660, 880, 0.14, 'triangle', 0.2, 0.08);
        break;
      case 'kalkan':
        this.playTone(580, 870, 0.2, 'sine', 0.2, 0);
        this.playTone(870, 1160, 0.26, 'sine', 0.18, 0.1);
        break;
      case 'super_ziplama':
        this.playTone(280, 960, 0.24, 'triangle', 0.22);
        break;
      case 'jetpack':
        this.playNoise(0.55, 1100, 0.18);
        this.playTone(140, 420, 0.4, 'sawtooth', 0.14);
        break;
      case 'altin_kopru':
        this.playTone(523, 659, 0.16, 'triangle', 0.22, 0);
        this.playTone(659, 784, 0.16, 'triangle', 0.22, 0.09);
        this.playTone(784, 1046, 0.28, 'triangle', 0.25, 0.18);
        break;
      case 'asansor':
        this.playTone(320, 980, 0.42, 'triangle', 0.25, 0);
        this.playTone(980, 1320, 0.35, 'sine', 0.22, 0.35);
        break;
    }
  }

  public speak(text: string): void {
    if (!this.settings.ttsEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.pending && synth.speaking) {
        // Kuyruk şişmesin
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'tr-TR';
      utter.rate = 1.12;
      utter.pitch = 1.05;
      utter.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
      const voices = synth.getVoices();
      const trVoice = voices.find((v) => v.lang.toLowerCase().startsWith('tr'));
      if (trVoice) utter.voice = trVoice;
      synth.speak(utter);
    } catch {
      // Sessizce yut
    }
  }

  private startMusic(): void {
    this.stopMusic();
    // Hafif ritmik 9/8-ilhamlı enerjik arcade perküsyon + bas döngüsü
    const bassNotes = [146.83, 146.83, 164.81, 146.83, 196.0, 174.61, 164.81, 130.81];
    this.musicTimer = window.setInterval(() => {
      if (!this.settings.musicEnabled) return;
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep % 8;
      this.musicStep++;

      const vol = Math.max(0, Math.min(0.35, this.settings.musicVolume * 0.25));
      if (vol <= 0.001) return;

      // Düm / Tek benzeri bas-perküsyon
      const isStrong = step === 0 || step === 3 || step === 6;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isStrong ? 'sine' : 'triangle';
      const freq = isStrong ? bassNotes[step] * 0.75 : bassNotes[step] * 1.5;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * (isStrong ? 0.45 : 0.85)), now + 0.14);
      gain.gain.setValueAtTime(vol * (isStrong ? 1.0 : 0.45), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }, 235);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new GameAudioEngine();
