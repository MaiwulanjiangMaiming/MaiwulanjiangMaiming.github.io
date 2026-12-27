// Draw the level sets and the updates of the same curved quadratic valley.
// L(u,v) = (u² + k(v - cu²)²) / 2 in rotated coordinates.
const descentScene = (() => {
  const k = 5.85, c = .00165, rate = .29;
  const cos = Math.cos(.48), sin = Math.sin(.48);
  const screen = (u, v) => [155 + u*cos - v*sin, 83 + u*sin + v*cos];
  const rings = Array.from({length: 12}, (_, i) => {
    const r = 11 + i*12;
    return Array.from({length: 180}, (_, j) => {
      const a = j * Math.PI / 90;
      const u = r * Math.cos(a);
      return screen(u, c*u*u + r * Math.sin(a) / Math.sqrt(k));
    });
  });

  const path = [];
  let u = -125, v = 3;
  for (let i = 0; i <= 16; i++) {
    path.push(screen(u, v));
    const dv = k * (v - c*u*u);
    const du = u - 2*c*u*dv;
    u -= rate * du;
    v -= rate * dv;
  }

  function draw(ctx, progress, ink) {
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle = ink.accent;
    rings.forEach((ring, i) => {
      ctx.globalAlpha = .49 - .024*i;
      ctx.lineWidth = i % 3 === 2 ? 1.08 : .74;
      ctx.beginPath();
      for (const [x,y] of ring) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.stroke();
    });

    function dot(x, y, radius) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2*Math.PI);
      ctx.fill();
    }
    // Spend more time on the long first steps. The final steps get smaller
    // naturally as the gradient goes to zero.
    const t = Math.min(1, progress * 1.07);
    const step = (path.length - 1) * (.42*t + .58*t*t);
    const i = Math.min(Math.floor(step), path.length - 2);
    const [x, y] = path[i], [nx, ny] = path[i+1];
    const dx = nx-x, dy = ny-y;
    const phase = step - i;
    const a = Math.max(0, (phase - .22) / .78);
    const f = a*a*(3 - 2*a);
    const px = x + f*dx, py = y + f*dy;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    for (let j = 0; j <= i; j++) ctx.lineTo(...path[j]);
    ctx.lineTo(px, py);
    ctx.stroke();
    for (let j = 0; j <= Math.min(8, i); j++) dot(...path[j], 2.2);

    // The arrow previews the next negative gradient before the dot follows.
    const length = Math.hypot(dx, dy);
    if (length > 10) {
      const reach = Math.min(1, .28 + phase * 3.3);
      const tipX = x + reach * dx, tipY = y + reach * dy;
      const ux = dx / length, uy = dy / length;
      ctx.globalAlpha = .85 * (1 - f);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tipX, tipY);
      for (const side of [-1, 1]) {
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - 5*ux + side*3*uy, tipY - 5*uy - side*3*ux);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = .16;
    dot(px, py, 8);
    ctx.globalAlpha = 1;
    dot(px, py, 3.8);
    ctx.strokeStyle = ink.bg;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.font = 'italic 15px Georgia, serif';
    ctx.fillText('−∇L', 27, 158);
  }

  return {
    type: 'Optimization', name: 'Gradient descent', duration: 6600,
    description: 'Each step follows the negative gradient of the loss. I wish my next move came with an arrow, too.',
    draw
  };
})();
