// Slow-motion lab frame. The RF pulse and relaxation use illustrative time scales.
const precessionScene = (() => {
  const tau = 2 * Math.PI;
  const cx = 140, cy = 104, radius = 86;
  const elevation = 20 * Math.PI / 180;
  const sin = Math.sin(elevation), cos = Math.cos(elevation);
  const duration = 9000, period = 2.75, pulseEnd = .65;
  const T1 = 5.4, T2 = 3.75;

  function magnetization(t) {
    const phase = .3 - tau * t / period;
    let transverse, z;
    if (t < pulseEnd) {
      // Start the shot halfway through a smooth, resonant 90° excitation.
      const fraction = Math.max(0, (t + pulseEnd) / (2 * pulseEnd));
      const flip = Math.PI / 4 * (1 - Math.cos(Math.PI * fraction));
      transverse = radius * Math.sin(flip);
      z = radius * Math.cos(flip);
    } else {
      // Free precession with transverse decay and longitudinal recovery.
      const age = t - pulseEnd;
      transverse = radius * Math.exp(-age / T2);
      z = radius * (1 - Math.exp(-age / T1));
    }
    const orbitY = cy - z * cos;
    return {
      transverse, z, orbitY,
      x: cx + transverse * Math.cos(phase),
      y: orbitY - transverse * sin * Math.sin(phase),
      near: (1 - Math.sin(phase)) / 2
    };
  }

  function draw(ctx, progress, ink) {
    const t = progress * duration / 1000;
    const tip = magnetization(t);
    const {x, y, transverse, z, orbitY, near} = tip;
    const dx = x - cx, dy = y - cy;
    ctx.lineJoin = ctx.lineCap = 'round';

    // The equator and faint latitude marks give the orbit a fixed reference.
    ctx.fillStyle = ctx.strokeStyle = ink.muted;
    ctx.globalAlpha = .27;
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, tau);
    ctx.stroke();
    ctx.beginPath();
    for (let j = -5; j <= 5; j++) {
      const a = j * tau / 24;
      const r = radius * Math.cos(a), z = radius * Math.sin(a);
      const count = Math.round(tau * r / 4.6);
      for (let i = 0; i < count; i++) {
        const b = tau * i / count;
        if (z * sin < r * Math.sin(b) * cos) continue;
        const x = cx + r * Math.cos(b), y = cy - z * cos - r * Math.sin(b) * sin;
        ctx.moveTo(x + .6, y);
        ctx.arc(x, y, .6, 0, tau);
      }
    }
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius, radius * sin, 0, 0, tau);
    ctx.stroke();
    ctx.globalAlpha = .52;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy + radius * cos);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, 6);
    ctx.moveTo(cx - 3, 12);
    ctx.lineTo(cx, 6);
    ctx.lineTo(cx + 3, 12);
    ctx.stroke();
    ctx.globalAlpha = .9;
    ctx.font = 'italic 12px Georgia, serif';
    ctx.fillText('B₀', cx + 7, 14);

    // Show the instantaneous transverse plane and its projection onto B₀.
    ctx.fillStyle = ctx.strokeStyle = ink.accent;
    ctx.globalAlpha = .065;
    ctx.beginPath();
    ctx.ellipse(cx, orbitY, transverse, transverse * sin, 0, 0, tau);
    ctx.fill();
    ctx.globalAlpha = .29;
    ctx.stroke();
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, orbitY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reproject previous positions so the trail spirals inward as M recovers.
    let previous = tip;
    const history = Math.min(t + pulseEnd, 2.25 * period);
    for (let i = 1; i <= 180; i++) {
      const age = i * history / 180;
      const past = magnetization(t - age);
      const strength = 1 - age / (2.25 * period);
      ctx.globalAlpha = .75 * strength ** 2;
      ctx.lineWidth = .7 + 1.35 * strength;
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(past.x, past.y);
      ctx.stroke();
      previous = past;
    }

    const length = Math.hypot(dx, dy) || 1, ux = dx / length, uy = dy / length;
    ctx.globalAlpha = .14;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, tau);
    ctx.fill();
    ctx.globalAlpha = .78 + .22 * near;
    ctx.lineWidth = 1.9 + .5 * near;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x - 5 * ux, y - 5 * uy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 10 * ux + 4 * uy, y - 10 * uy - 4 * ux);
    ctx.lineTo(x - 10 * ux - 4 * uy, y - 10 * uy + 4 * ux);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, tau);
    ctx.fill();

    // The actual polar angle, independent of the viewing direction.
    const degrees = Math.round(Math.atan2(transverse, z) * 360 / tau);
    ctx.globalAlpha = .9;
    ctx.fillStyle = ink.muted;
    ctx.font = 'italic 12px Georgia, serif';
    ctx.fillText('θ =', 208, 177);
    ctx.font = '12px Outfit, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(degrees + '°', 247, 177);
  }

  return {
    name: 'Spin precession', type: 'MRI physics', duration, continuous: true,
    description: 'An RF pulse tips the magnetization to 90°. As it precesses around B₀, the transverse component fades and the longitudinal component recovers.',
    draw
  };
})();
