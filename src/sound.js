let audioCtx = null;
let lastSoundAt = 0;

export function unlockAudio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  } catch (_) {}
}

export function playPetVoice(species = 'cat', { force = false, double = false } = {}) {
  const nowMs = performance.now();
  if (!force && nowMs - lastSoundAt < 3400) return;
  if (!audioCtx || audioCtx.state !== 'running') return;
  lastSoundAt = nowMs;

  const triggerOne = (delaySec = 0) => {
    const t0 = audioCtx.currentTime + delaySec;
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t0);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    if (species === 'dog' || species === 'shiba') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, t0);
      osc.frequency.exponentialRampToValueAtTime(340, t0 + 0.04);
      osc.frequency.exponentialRampToValueAtTime(170, t0 + 0.11);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.048, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    } else if (species === 'hamster' || species === 'bunny') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, t0);
      osc.frequency.exponentialRampToValueAtTime(980, t0 + 0.06);
      osc.frequency.exponentialRampToValueAtTime(720, t0 + 0.1);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.032, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    } else if (species === 'capybara') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(205, t0);
      osc.frequency.exponentialRampToValueAtTime(245, t0 + 0.08);
      osc.frequency.exponentialRampToValueAtTime(190, t0 + 0.18);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.042, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      osc.start(t0);
      osc.stop(t0 + 0.21);
    } else {
      // Soft cute cat "mew~"
      osc.type = 'triangle';
      const base = 510 + Math.random() * 55;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.34, t0 + 0.07);
      osc.frequency.exponentialRampToValueAtTime(base * 0.88, t0 + 0.19);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.045, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.21);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    }
  };

  triggerOne(0);
  if (double) {
    triggerOne(0.21);
  }
}
