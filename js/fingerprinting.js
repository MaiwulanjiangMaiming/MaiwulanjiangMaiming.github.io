// A small, synthetic fingerprint dictionary. Only T1 varies. In this
// spoiled-GRE model a constant echo-time factor cancels on normalization.
const fingerprintScene = (() => {
  function fingerprint(t1) {
    let mz = 1 - 2 * Math.exp(-350 / t1);
    const samples = Array.from({length: 128}, (_, i) => {
      if (i === 55 || i === 92) mz = -mz;
      const flip = (18 + 10 * Math.sin(.22*i) + 7 * Math.sin(.36*i + .12)) * Math.PI / 180;
      const tr = 28 + 12 * Math.sin(.31*i);
      const signal = mz * Math.sin(flip);
      mz = 1 - (1 - mz * Math.cos(flip)) * Math.exp(-tr / t1);
      return signal;
    });
    const norm = Math.hypot(...samples);
    return samples.map(v => v / norm);
  }

  const signal = fingerprint(1100);
  const dictionary = [450, 1000, 2200].map(t1 => {
    const curve = fingerprint(t1);
    const score = curve.reduce((sum, v, i) => sum + v * signal[i], 0);
    return {t1, curve, score};
  });
  const match = dictionary.reduce((a, b) => a.score > b.score ? a : b);
  const clamp = v => Math.min(1, Math.max(0, v));

  function draw(ctx, progress, ink) {
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.font = '500 12px Outfit, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    function trace(curve, x, y, width, scale, color, opacity, weight, fraction = 1) {
      const end = fraction * (curve.length - 1);
      const last = Math.floor(end);
      ctx.globalAlpha = opacity;
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - scale * curve[0]);
      for (let i = 1; i <= last; i++) {
        ctx.lineTo(x + width * i / (curve.length - 1), y - scale * curve[i]);
      }
      if (fraction < 1) {
        const value = curve[last] + (end - last) * (curve[last + 1] - curve[last]);
        ctx.lineTo(x + width * fraction, y - scale * value);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + width * fraction, y - scale * value, 3, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      } else ctx.stroke();
    }

    const acquired = clamp(progress / .38);
    const reveal = clamp((progress - .86) / .1);
    trace([0, 0], 12, 52, 256, 0, ink.muted, .23, .8);
    trace(signal, 12, 52, 256, 172, ink.accent, .24, 1.25);

    // Compare each reference with the same signal, then keep the best match.
    dictionary.forEach((entry, index) => {
      const phase = (progress - .38) / .16 - index;
      const focus = clamp(Math.min(phase, 1 - phase) * 5);
      const strength = entry === match ? focus + reveal : focus;
      const x = 14 + index * 90;
      trace(entry.curve, x, 141, 72, 74, ink.muted, .56 - .31 * reveal, 1.15);
      if (strength > 0) {
        trace(entry.curve, x, 141, 72, 74, ink.accent, strength, 1.65);
        trace(entry.curve, 12, 52, 256, 172, ink.muted, .7 * strength, 1.35);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = strength > .5 ? ink.accent : ink.muted;
      ctx.fillText(entry.t1 + ' ms', x + 36, 181);
    });
    trace(signal, 12, 52, 256, 172, ink.accent, 1, 1.8, acquired);
    if (reveal) {
      ctx.globalAlpha = reveal;
      ctx.textAlign = 'right';
      ctx.fillStyle = ink.accent;
      ctx.font = '500 14px Outfit, sans-serif';
      ctx.fillText('T₁ ≈ ' + match.t1 + ' ms', 268, 9);
    }
  }

  return {
    name: 'MR fingerprinting', type: 'Quantitative MRI', duration: 6800,
    description: 'The closest of three simulated fingerprints gives a T₁ estimate for the synthetic signal.',
    draw
  };
})();
