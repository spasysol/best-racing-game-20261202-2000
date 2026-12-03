// audio.js — WebAudio synth sounds for APEX GP. No audio files, no network:
// the engine is two detuned oscillators, the skid is filtered noise, and
// the countdown is short sine beeps. Everything is guarded so a browser
// without a gesture (headless screenshots) simply stays silent.
(function () {
  'use strict';

  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let noiseSrc = null;
  let noiseGain = null;
  let muted = false;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Engine: sawtooth + square an octave up, low-passed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid noise: looping white-noise buffer through a bandpass.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.8;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noiseSrc.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (c && c.state === 'suspended') c.resume().catch(function () {});
  }

  function beep(freq, dur, vol, when) {
    const c = ensureContext();
    if (!c || muted) return;
    try {
      const t = c.currentTime + (when || 0);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* silent */ }
  }

  function countdownBeep(final) {
    if (final) beep(880, 0.35, 0.25);
    else beep(440, 0.18, 0.2);
  }

  // Call every frame with the player car's speed and drift state.
  function updateEngine(speedPx, topSpeed, drifting, racing) {
    if (!ctx || muted || !engineOsc) return;
    try {
      const ratio = Math.max(0, Math.min(1, Math.abs(speedPx) / topSpeed));
      const freq = 55 + ratio * 165;
      engineOsc.frequency.value = freq;
      engineOsc2.frequency.value = freq * 2.02;
      engineGain.gain.value = racing ? 0.05 + ratio * 0.05 : 0;
      noiseGain.gain.value = drifting ? 0.06 : 0;
    } catch (e) { /* silent */ }
  }

  function toggleMute() {
    muted = !muted;
    if (engineGain) engineGain.gain.value = 0;
    if (noiseGain) noiseGain.gain.value = 0;
    return muted;
  }

  window.APEX_AUDIO = { unlock, countdownBeep, updateEngine, toggleMute, beep };
})();
