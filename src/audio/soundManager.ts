const PL_GOAL_AUDIO_SRC =
  '/assets/aistudio/24_25_________New_PL_Scoreboard_Animation____nVVCs1YA2Rk___b066711d.m4a';

class SoundManager {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private goalAudio: HTMLAudioElement | null = null;
  private goalFadeTimer: number | null = null;
  private goalFadeInterval: number | null = null;
  private lastGoalPlayedAt: number = 0;

  constructor() {
    // AudioContext will be initialized on first user interaction
    if (typeof window !== 'undefined') {
      const audio = new Audio(PL_GOAL_AUDIO_SRC);
      audio.preload = 'auto';
      audio.volume = 0.8;
      this.goalAudio = audio;
    }
  }

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public stopGoalTheme() {
    if (this.goalFadeTimer !== null) {
      window.clearTimeout(this.goalFadeTimer);
      this.goalFadeTimer = null;
    }
    if (this.goalFadeInterval !== null) {
      window.clearInterval(this.goalFadeInterval);
      this.goalFadeInterval = null;
    }
    if (this.goalAudio) {
      this.goalAudio.pause();
      this.goalAudio.currentTime = 0;
      this.goalAudio.volume = 0.8;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopGoalTheme();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopGoalTheme();
    }
    return this.isMuted;
  }

  // Realistic referee whistle sound (2 oscillating frequencies with vibrato)
  public playWhistle(long = false) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const duration = long ? 0.9 : 0.35;
      const t = this.ctx.currentTime;

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      // Vibrato LFO
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 24; // rapid whistle flutter
      lfoGain.gain.value = 80;

      lfo.connect(osc1.frequency);
      lfo.connect(osc2.frequency);

      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(2600, t);
      osc2.frequency.setValueAtTime(2950, t);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2800, t);
      filter.Q.value = 4;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.25, t + 0.04);
      gain.gain.setValueAtTime(0.25, t + duration - 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      lfo.start(t);
      osc1.start(t);
      osc2.start(t);

      lfo.stop(t + duration);
      osc1.stop(t + duration);
      osc2.stop(t + duration);
    } catch {
      // Audio context error ignore
    }
  }

  // Ball kick sound: punchy low-frequency thump with pitch drop
  public playKick(power = 1.0) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      const baseFreq = 140 + Math.min(power * 40, 80);
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + 0.12);

      const vol = Math.min(0.18 + power * 0.15, 0.45);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + 0.15);

      // Add kick click/slap texture
      const bufferSize = this.ctx.sampleRate * 0.02;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(vol * 0.5, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      noise.connect(noiseGain);
      noiseGain.connect(this.ctx.destination);
      noise.start(t);
    } catch {
      // Ignore
    }
  }

  // Super Shot sound: explosive sonic boom + laser surge
  public playSuperShot() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;

      // Laser charge sweep
      const laser = this.ctx.createOscillator();
      const laserGain = this.ctx.createGain();
      laser.type = 'sawtooth';
      laser.frequency.setValueAtTime(320, t);
      laser.frequency.exponentialRampToValueAtTime(1400, t + 0.08);
      laser.frequency.exponentialRampToValueAtTime(60, t + 0.35);

      laserGain.gain.setValueAtTime(0.28, t);
      laserGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      const laserFilter = this.ctx.createBiquadFilter();
      laserFilter.type = 'lowpass';
      laserFilter.frequency.setValueAtTime(2800, t);

      laser.connect(laserFilter);
      laserFilter.connect(laserGain);
      laserGain.connect(this.ctx.destination);

      laser.start(t);
      laser.stop(t + 0.38);

      // Deep sub-bass boom
      const boom = this.ctx.createOscillator();
      const boomGain = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(190, t);
      boom.frequency.exponentialRampToValueAtTime(25, t + 0.45);

      boomGain.gain.setValueAtTime(0.5, t);
      boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

      boom.connect(boomGain);
      boomGain.connect(this.ctx.destination);

      boom.start(t);
      boom.stop(t + 0.5);
    } catch {
      // Ignore
    }
  }

  // Metallic post ping / clang
  public playPostHit() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;
      const frequencies = [880, 1320, 2200];
      frequencies.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        const duration = 0.4 + idx * 0.1;
        gain.gain.setValueAtTime(0.18 / (idx + 1), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + duration);
      });
    } catch {
      // Ignore
    }
  }

  // Premier League 2026/27 Goal Celebration Theme + Whistle & Crowd Roar
  public playGoal() {
    if (this.isMuted) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastGoalPlayedAt < 350) {
      return;
    }
    this.lastGoalPlayedAt = now;

    this.initContext();

    // Play uploaded Premier League 2026/27 Goal Animation theme audio
    let playingAudioTrack = false;
    if (this.goalAudio) {
      try {
        this.stopGoalTheme();
        this.goalAudio.volume = 0.85;
        this.goalAudio.currentTime = 0;
        const playPromise = this.goalAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Fallback horn only if audio file playback was blocked
            this.playFallbackGoalFanfare();
          });
        }
        playingAudioTrack = true;

        // Smooth broadcast fade-out after 4.2s so it blends smoothly back into gameplay
        this.goalFadeTimer = window.setTimeout(() => {
          if (!this.goalAudio) return;
          this.goalFadeInterval = window.setInterval(() => {
            if (!this.goalAudio) {
              this.stopGoalTheme();
              return;
            }
            const nextVol = Math.max(0, this.goalAudio.volume - 0.08);
            this.goalAudio.volume = nextVol;
            if (nextVol <= 0.02) {
              this.stopGoalTheme();
            }
          }, 70);
        }, 4200);
      } catch {
        playingAudioTrack = false;
      }
    }

    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;

      // Crisp referee goal whistle
      this.playWhistle(false);

      if (!playingAudioTrack) {
        this.playFallbackGoalFanfare();
      }

      // Layered stadium crowd roar under the Premier League stinger
      const bufferSize = Math.floor(this.ctx.sampleRate * 2.2);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastVal = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastVal = (lastVal + 0.02 * white) / 1.02;
        data[i] = lastVal * 2.4;
      }

      const crowd = this.ctx.createBufferSource();
      crowd.buffer = buffer;
      const crowdFilter = this.ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.setValueAtTime(580, t + 0.08);
      crowdFilter.Q.value = 1.1;

      const crowdGain = this.ctx.createGain();
      crowdGain.gain.setValueAtTime(0.001, t + 0.08);
      crowdGain.gain.linearRampToValueAtTime(0.14, t + 0.45);
      crowdGain.gain.exponentialRampToValueAtTime(0.001, t + 2.2);

      crowd.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(this.ctx.destination);

      crowd.start(t + 0.08);
    } catch {
      // Ignore
    }
  }

  private playFallbackGoalFanfare() {
    if (!this.ctx || this.isMuted) return;
    try {
      const t = this.ctx.currentTime;
      const notes = [220, 277.18, 329.63, 440];
      notes.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t + 0.15);

        gain.gain.setValueAtTime(0.001, t + 0.15);
        gain.gain.linearRampToValueAtTime(0.08, t + 0.3);
        gain.gain.setValueAtTime(0.08, t + 1.1);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.7);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, t + 0.15);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t + 0.15);
        osc.stop(t + 1.8);
      });
    } catch {
      // Ignore
    }
  }

  // Countdown beep (3, 2, 1, GO)
  public playCountdown(isGo = false) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isGo ? 880 : 440, t);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(1174, t + 0.15);
      }

      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.4 : 0.18));

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + (isGo ? 0.45 : 0.2));
    } catch {
      // Ignore
    }
  }

  // Soft wall bounce
  public playBounce() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.06);

      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    } catch {
      // Ignore
    }
  }

  // UI click
  public playClick() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, t);
      osc.frequency.exponentialRampToValueAtTime(300, t + 0.04);

      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    } catch {
      // Ignore
    }
  }
}

export const soundManager = new SoundManager();
