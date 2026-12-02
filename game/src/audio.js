// audio.js — a tiny synth: engine hum that follows speed, a skid hiss while
// drifting, and countdown beeps. All WebAudio, all generated, no files.
// Lazily created on the first user gesture; silent until then (and a no-op in
// headless/demo runs, where there is no gesture).

export function makeAudio() {
  const audio = { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      audio.ctx = ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 60;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start();
      audio.engine = osc;
      audio.engineGain = g;
      // Skid: looped filtered noise.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      const sg = ctx.createGain();
      sg.gain.value = 0.0;
      src.connect(bp);
      bp.connect(sg);
      sg.connect(ctx.destination);
      src.start();
      audio.skid = src;
      audio.skidGain = sg;
    } catch {
      return false;
    }
    return true;
  }

  audio.unlock = () => {
    if (ensure() && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  };

  audio.update = (speed01, drifting, racing) => {
    if (!audio.ctx || !racing) {
      if (audio.engineGain) audio.engineGain.gain.value = 0;
      if (audio.skidGain) audio.skidGain.gain.value = 0;
      return;
    }
    const t = audio.ctx.currentTime;
    audio.engine.frequency.setTargetAtTime(55 + speed01 * 190, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(0.045 + speed01 * 0.05, t, 0.1);
    audio.skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, t, 0.05);
  };

  audio.beep = (high) => {
    if (!ensure()) return;
    try {
      const ctx = audio.ctx;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = high ? 880 : 440;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.2);
    } catch {
      // Sound is garnish; a failure never stops the race.
    }
  };

  return audio;
}
