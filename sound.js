(() => {
  "use strict";

  const MUTE_KEY = "el_impostor_muted_v1";

  // Warm C-major pentatonic frequencies (Hz) for playful, non-fatiguing UI tones
  const PENTATONIC = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.0,  // A5
    1046.5  // C6
  ];

  let ctx = null;
  let muted = false;
  let lastTapTime = 0;
  let streakIndex = 0;

  try {
    muted = localStorage.getItem(MUTE_KEY) === "true";
  } catch (_) {}

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    if (muted) return;
    const c = ensureContext();
    if (c && c.state === "suspended") {
      c.resume().catch(() => {});
    }
  }

  function jitter(value, amount = 0.03) {
    return value * (1 + (Math.random() * 2 - 1) * amount);
  }

  /**
   * Plays a warm, rounded marimba/bubble note with optional gentle pitch glide.
   */
  function playTone({
    freq,
    endFreq = null,
    duration = 0.11,
    delay = 0,
    volume = 0.14,
    type = "sine",
    cutoff = 1900,
    attack = 0.008
  }) {
    const c = ensureContext();
    if (!c) return;

    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration * 0.55);
    }

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);
    filter.Q.setValueAtTime(0.8, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Soft wooden bubble pop that walks gently through a pentatonic scale
   * with slight random pitch variation so rapid taps always feel alive.
   */
  function tap() {
    const nowMs = performance.now();
    if (nowMs - lastTapTime < 520) {
      streakIndex = (streakIndex + 1) % PENTATONIC.length;
    } else {
      streakIndex = Math.floor(Math.random() * 4);
    }
    lastTapTime = nowMs;

    const base = jitter(PENTATONIC[streakIndex], 0.028);
    playTone({
      freq: base * 0.84,
      endFreq: base,
      duration: 0.095,
      volume: 0.13,
      type: "sine",
      cutoff: 1800
    });
    // Subtle wooden overtone
    playTone({
      freq: base * 1.5,
      endFreq: base * 1.52,
      duration: 0.045,
      volume: 0.035,
      type: "triangle",
      cutoff: 2200
    });
  }

  function stepUp() {
    const nowMs = performance.now();
    if (nowMs - lastTapTime < 550) {
      streakIndex = Math.min(PENTATONIC.length - 1, streakIndex + 1);
    } else {
      streakIndex = 1 + Math.floor(Math.random() * 2);
    }
    lastTapTime = nowMs;

    const target = jitter(PENTATONIC[streakIndex], 0.025);
    playTone({
      freq: target * 0.82,
      endFreq: target,
      duration: 0.1,
      volume: 0.13,
      type: "sine",
      cutoff: 1900
    });
  }

  function stepDown() {
    const nowMs = performance.now();
    if (nowMs - lastTapTime < 550) {
      streakIndex = Math.max(0, streakIndex - 1);
    } else {
      streakIndex = 1 + Math.floor(Math.random() * 2);
    }
    lastTapTime = nowMs;

    const start = jitter(PENTATONIC[streakIndex] * 0.92, 0.025);
    playTone({
      freq: start,
      endFreq: start * 0.78,
      duration: 0.1,
      volume: 0.12,
      type: "sine",
      cutoff: 1650
    });
  }

  function toggle(isOn) {
    if (isOn) {
      playTone({ freq: 523.25, endFreq: 587.33, duration: 0.08, volume: 0.11, type: "sine" });
      playTone({ freq: 783.99, endFreq: 880.0, duration: 0.1, delay: 0.055, volume: 0.12, type: "sine" });
    } else {
      playTone({ freq: 659.25, endFreq: 587.33, duration: 0.08, volume: 0.1, type: "sine" });
      playTone({ freq: 523.25, endFreq: 440.0, duration: 0.1, delay: 0.055, volume: 0.1, type: "sine" });
    }
  }

  /**
   * Neutral card reveal sound — ALWAYS identical for crew and impostor
   * so nobody listening can ever tell who got the impostor role.
   */
  function cardFlip() {
    const base = jitter(587.33, 0.015); // Warm D5
    playTone({
      freq: base * 0.75,
      endFreq: base,
      duration: 0.11,
      volume: 0.12,
      type: "triangle",
      cutoff: 1500
    });
    playTone({
      freq: base * 1.25,
      endFreq: base * 1.33,
      duration: 0.13,
      delay: 0.05,
      volume: 0.1,
      type: "sine",
      cutoff: 1800
    });
  }

  function cardHide() {
    const base = jitter(659.25, 0.02);
    playTone({
      freq: base,
      endFreq: base * 0.78,
      duration: 0.1,
      volume: 0.11,
      type: "sine",
      cutoff: 1600
    });
  }

  function startGame() {
    // Cozy 3-note ascending marimba chord (C5 -> E5 -> G5)
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      playTone({
        freq: freq * 0.94,
        endFreq: freq,
        duration: 0.16,
        delay: i * 0.07,
        volume: 0.13,
        type: "triangle",
        cutoff: 2000
      });
    });
  }

  function revealResult() {
    // Playful cozy cadence when revealing the round results
    const melody = [
      { f: 523.25, d: 0.0 },
      { f: 659.25, d: 0.08 },
      { f: 783.99, d: 0.16 },
      { f: 1046.5, d: 0.25 }
    ];
    melody.forEach((n, i) => {
      const isLast = i === melody.length - 1;
      playTone({
        freq: n.f,
        duration: isLast ? 0.34 : 0.15,
        delay: n.d,
        volume: isLast ? 0.15 : 0.12,
        type: "triangle",
        cutoff: 2200
      });
    });
  }

  function timerTick() {
    // Very gentle woodblock tick for the final 3 seconds
    playTone({
      freq: 740,
      endFreq: 680,
      duration: 0.045,
      volume: 0.06,
      type: "sine",
      cutoff: 1400
    });
  }

  function timerDone() {
    // Cozy Animal Crossing town-chime / bell alarm (two gentle phrases)
    const phrase = [
      { f: 783.99, d: 0.0, dur: 0.2 },   // G5
      { f: 659.25, d: 0.16, dur: 0.2 },  // E5
      { f: 880.0,  d: 0.32, dur: 0.22 }, // A5
      { f: 1046.5, d: 0.5, dur: 0.42 }   // C6
    ];

    [0, 0.98].forEach((offset) => {
      phrase.forEach((n) => {
        playTone({
          freq: n.f,
          duration: n.dur,
          delay: offset + n.d,
          volume: 0.16,
          type: "sine",
          cutoff: 2400,
          attack: 0.01
        });
        // Warm bell harmonic
        playTone({
          freq: n.f * 2,
          duration: n.dur * 0.65,
          delay: offset + n.d,
          volume: 0.045,
          type: "triangle",
          cutoff: 2600,
          attack: 0.008
        });
      });
    });
  }

  function isMuted() {
    return muted;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch (_) {}
    if (!muted) {
      unlock();
      toggle(true);
    }
  }

  function toggleMute() {
    setMuted(!muted);
    return muted;
  }

  // Unlock AudioContext on first user interaction for iOS Safari / mobile browsers
  window.addEventListener("pointerdown", unlock, { passive: true, once: true });

  window.SoundFX = {
    tap,
    stepUp,
    stepDown,
    toggle,
    cardFlip,
    cardHide,
    startGame,
    revealResult,
    timerTick,
    timerDone,
    isMuted,
    setMuted,
    toggleMute
  };
})();
