/**
 * محرك الصوت الذكي لهدية حنه:
 * - يشغّل الأغنية تلقائياً فور فتح الصفحة مع تكرار مستمر بدون توقف (loop + ended fallback).
 * - إذا منع متصفح الموبايل (مثل Safari/Chrome) التشغيل التلقائي قبل أول لمسة، يرجّع false
 *   فتظهر بوابة «افتحي هديتك» لتبدأ الأغنية فوراً بتزامن كامل مع تفتّح الوردة.
 */
const bundledSongs = import.meta.glob('./assets/song.{mp3,m4a,ogg,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const SONG_URL = Object.values(bundledSongs)[0] || null;

class GiftAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.isMuted = false;
    this.ambientTimer = null;
    this.ambientRunning = false;
    this.chordIndex = 0;

    this.trackEl = null;
    this.trackReady = false;
    this.trackStarted = false;
    this.hasStarted = false;
    this.onStateChange = null;

    this.scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

    if (SONG_URL) {
      const domAudio = document.getElementById('bg-song');
      const audio = domAudio || new Audio();
      audio.src = SONG_URL;
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.85;
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');

      // ضمان التكرار المستمر على كل متصفحات الموبايل (حتى لو تجاهل المتصفح خاصية loop)
      audio.addEventListener('ended', () => {
        if (this.isMuted) return;
        audio.currentTime = 0;
        audio.play().catch(() => {});
      });

      audio.addEventListener('play', () => {
        this.trackStarted = true;
        this.hasStarted = true;
        this.notifyState();
      });

      // لو رجعت حنه للصفحة بعد تبديل التطبيق، نكمل الأغنية تلقائياً
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.hasStarted && !this.isMuted && audio.paused) {
          audio.play().catch(() => {});
        }
      });

      this.trackEl = audio;
      this.trackReady = true;
    }
  }

  notifyState() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange();
    }
  }

  async tryAutoplay() {
    if (this.isMuted) return false;
    if (!this.trackReady || !this.trackEl) return true;
    if (!this.trackEl.paused) {
      this.trackStarted = true;
      this.hasStarted = true;
      this.notifyState();
      return true;
    }

    try {
      this.trackEl.muted = false;
      this.trackEl.volume = 0.85;
      this.trackEl.loop = true;
      await this.trackEl.play();
      this.trackStarted = true;
      this.hasStarted = true;
      this.notifyState();
      return true;
    } catch {
      // متصفح الموبايل يمنع الصوت قبل أول لمسة — سنفتح بوابة «افتحي هديتك»
      return false;
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.isMuted ? 0 : 0.42;
        this.master.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return Boolean(this.ctx);
  }

  startMusic() {
    this.unlock();
    if (this.isMuted) return;

    if (this.trackReady && this.trackEl) {
      this.stopAmbient();
      this.trackEl.muted = false;
      this.trackEl.loop = true;
      if (this.trackEl.paused) {
        this.trackEl.volume = 0.85;
        const p = this.trackEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.trackStarted = true;
            this.hasStarted = true;
            this.notifyState();
          }).catch(() => {});
        }
      } else {
        this.trackStarted = true;
        this.hasStarted = true;
        this.notifyState();
      }
      return;
    }

    this.hasStarted = true;
    this.startDreamcoreAmbient();
    this.notifyState();
  }

  toggleMute() {
    this.unlock();
    if (!this.hasStarted && !this.isMuted) {
      this.startMusic();
      return this.isMuted;
    }
    this.isMuted = !this.isMuted;

    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(this.isMuted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }

    if (this.trackReady && this.trackEl) {
      if (this.isMuted) {
        this.trackEl.pause();
      } else {
        this.trackEl.muted = false;
        this.trackEl.volume = 0.85;
        this.trackEl.loop = true;
        this.trackEl
          .play()
          .then(() => {
            this.trackStarted = true;
            this.hasStarted = true;
            this.notifyState();
          })
          .catch(() => {});
      }
    } else if (!this.isMuted && !this.ambientRunning) {
      this.hasStarted = true;
      this.startDreamcoreAmbient();
    }

    this.notifyState();
    return this.isMuted;
  }

  playTone(freq, { duration = 1.4, volume = 0.12, type = 'sine', delay = 0 } = {}) {
    if (this.isMuted || !this.unlock()) return;
    const now = this.ctx.currentTime + delay;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  playBloom(index = 0) {
    const vol = this.trackStarted ? 0.05 : 0.13;
    const freq = this.scale[index % this.scale.length];
    this.playTone(freq, { duration: 1.4, volume: vol });
    this.playTone(freq * 1.5, { duration: 1.0, volume: vol * 0.45, delay: 0.05 });
  }

  playSealOpen() {
    const vol = this.trackStarted ? 0.05 : 0.1;
    [293.66, 392.0, 523.25].forEach((freq, i) => {
      this.playTone(freq, { duration: 1.6, volume: vol, delay: i * 0.09 });
    });
  }

  playCelebration() {
    const vol = this.trackStarted ? 0.05 : 0.11;
    [329.63, 392.0, 523.25, 659.25].forEach((freq, i) => {
      this.playTone(freq, { duration: 1.8, volume: vol, delay: i * 0.08 });
    });
  }

  startDreamcoreAmbient() {
    if (this.ambientRunning || this.trackReady) return;
    if (!this.unlock()) return;
    this.ambientRunning = true;

    const dreamChords = [
      [146.83, 220.0, 261.63, 329.63],
      [116.54, 174.61, 220.0, 261.63],
      [130.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 220.0, 261.63],
    ];

    const scheduleChord = () => {
      if (!this.ambientRunning || this.trackReady) return;
      if (!this.isMuted && this.ctx && this.ctx.state === 'running') {
        const chord = dreamChords[this.chordIndex % dreamChords.length];
        this.playTone(chord[0] * 0.5, { duration: 3.4, volume: 0.08, delay: 0 });
        chord.forEach((freq, i) => {
          this.playTone(freq, { duration: 4.6, volume: 0.034, delay: i * 0.22 });
        });
        this.chordIndex += 1;
      }
      this.ambientTimer = window.setTimeout(scheduleChord, 4600);
    };

    scheduleChord();
  }

  stopAmbient() {
    this.ambientRunning = false;
    if (this.ambientTimer) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
  }
}

export const soundEngine = new GiftAudioEngine();

export function triggerHaptic(pattern = 16) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}
