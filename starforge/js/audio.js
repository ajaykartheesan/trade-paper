window.Starforge = window.Starforge || {};

(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(function () {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(opts) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = opts.type || "sine";
      osc.frequency.setValueAtTime(opts.freqStart, now);
      if (opts.freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, opts.freqEnd),
          now + opts.duration
        );
      }

      gain.gain.setValueAtTime(opts.volume || 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + opts.duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + opts.duration);
    }

    shoot() {
      this.playTone({
        type: "triangle",
        freqStart: 780,
        freqEnd: 260,
        duration: 0.08,
        volume: 0.05,
      });
    }

    hit() {
      this.playTone({
        type: "sawtooth",
        freqStart: 220,
        freqEnd: 85,
        duration: 0.09,
        volume: 0.04,
      });
    }

    explode() {
      this.playTone({
        type: "sawtooth",
        freqStart: 160,
        freqEnd: 38,
        duration: 0.22,
        volume: 0.09,
      });
    }

    pickup() {
      this.playTone({
        type: "sine",
        freqStart: 560,
        freqEnd: 1120,
        duration: 0.14,
        volume: 0.07,
      });
    }

    dash() {
      this.playTone({
        type: "triangle",
        freqStart: 320,
        freqEnd: 920,
        duration: 0.16,
        volume: 0.06,
      });
    }

    damage() {
      this.playTone({
        type: "square",
        freqStart: 180,
        freqEnd: 55,
        duration: 0.24,
        volume: 0.1,
      });
    }
  }

  window.Starforge.SoundEngine = SoundEngine;
})();
