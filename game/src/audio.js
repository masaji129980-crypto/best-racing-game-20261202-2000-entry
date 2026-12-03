// Sound, synthesised live with WebAudio: no audio files, nothing to download. An engine
// hum that follows the revs, a filtered-noise skid when the car slides, a beep for each
// countdown light and a chime when a lap is done. Everything is guarded: if audio is
// unavailable the game is simply quiet.

export function createSound() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(band).connect(skidGain).connect(ctx.destination);
      skid.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, seconds, when = 0) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      const start = ctx.currentTime + when;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // A failed beep is never worth breaking the game over.
    }
  }

  return {
    /** Call from any user gesture: browsers only allow audio after one. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** The engine and skid follow the car: revs 0..1, sliding true while drifting. */
    update(revs, sliding, racing) {
      if (!ctx || muted) return;
      try {
        const target = racing ? 0.05 + revs * 0.06 : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engine.frequency.setTargetAtTime(55 + revs * 165, ctx.currentTime, 0.08);
        skidGain.gain.setTargetAtTime(sliding ? 0.09 : 0, ctx.currentTime, 0.06);
      } catch {
        // Ignore audio errors mid-race.
      }
    },
    countdown(final) {
      this.unlock();
      beep(final ? 880 : 440, final ? 0.5 : 0.22);
    },
    lap() {
      beep(660, 0.16);
      beep(880, 0.24, 0.14);
    },
    finish() {
      beep(523, 0.18);
      beep(659, 0.18, 0.16);
      beep(784, 0.4, 0.32);
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        try {
          engineGain.gain.value = 0;
          skidGain.gain.value = 0;
        } catch {
          // Already silent.
        }
      }
      return muted;
    },
  };
}
