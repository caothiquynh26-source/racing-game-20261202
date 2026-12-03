// Sound, synthesised, no files: an engine hum that follows the player's speed, a beep for the
// countdown, a chime for a lap and a little fanfare at the finish. Everything is guarded, so a
// browser without audio still plays, and nothing starts until the first key or click.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.14;
      master.connect(context.destination);
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a band-pass, silent until a drift feeds it.
      const length = context.sampleRate * 0.5;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(frequency, seconds, when = 0) {
    if (!ensure()) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.6, context.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + seconds + 0.02);
    } catch {
      // Silence is a valid fallback.
    }
  }

  return {
    /** Call on the first gesture; safe to call any number of times. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Engine and skid follow the player's speed and slide, every frame. */
    engine(speed, topSpeed, drifting) {
      if (!started) return;
      try {
        const ratio = Math.max(0, Math.min(1, Math.abs(speed) / topSpeed));
        engineOsc.frequency.value = 55 + ratio * 165;
        engineOsc2.frequency.value = 55 + ratio * 165 + 7;
        engineGain.gain.value = 0.05 + ratio * 0.075;
        skidGain.gain.value = drifting ? 0.12 : 0;
      } catch {
        // Keep driving.
      }
    },
    count(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18);
    },
    lap() {
      beep(660, 0.12);
      beep(880, 0.18, 0.12);
    },
    overtake() {
      beep(990, 0.07);
    },
    finish() {
      beep(523, 0.16);
      beep(659, 0.16, 0.16);
      beep(784, 0.16, 0.32);
      beep(1047, 0.4, 0.48);
    },
  };
}
