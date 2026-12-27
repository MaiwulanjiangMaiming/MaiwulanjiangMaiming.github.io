// Schematic timing diagrams. Coordinates describe drawing space, not scanner
// settings. Rx shows only the acquisition windows. Spoilers and crushers are omitted.
const pulseSequences = (() => {
  const left = 33, right = 274;
  const channels = ['RF', 'Gz', 'Gy', 'Gx', 'Rx'];
  const baseline = [34, 67, 101, 136, 173];

  function diagram(name, description, compose) {
    const traces = baseline.map(y => [[left, y]]);
    const labels = [];

    function curve(row, center, radius, amplitude, shape) {
      const trace = traces[row];
      const y = baseline[row];
      const steps = Math.ceil(4 * radius);
      trace.push([center - radius, y]);
      for (let i = 0; i <= steps; i++) {
        const t = 2 * i / steps - 1;
        trace.push([center + radius * t, y - amplitude * shape(t)]);
      }
      trace.push([center + radius, y]);
    }

    function gradient(row, center, width, height, ramp = 2) {
      const y = baseline[row], a = center - width / 2, b = center + width / 2;
      traces[row].push([a, y], [a + ramp, y - height], [b - ramp, y - height], [b, y]);
    }

    function pulse(center, angle, radius = 10) {
      labels.push([center, angle]);
      curve(0, center, radius, angle === '180°' || angle === 'INV' ? 16 : 10, t => {
        const phase = 2 * Math.PI * t;
        return phase ? Math.sin(phase) / phase : 1;
      });
      // The preparation pulse is nonselective. Only excitation needs the
      // opposite half-area slice rephaser after its symmetric slice gradient.
      if (angle === 'INV') return;
      gradient(1, center, 2 * radius + 4, 10);
      if (angle !== '180°') gradient(1, center + 1.5 * radius + 3.5, radius + 3, -10);
    }

    function echo(center, width, height = 15, polarity = 1) {
      gradient(3, center, width, polarity * 11);
      curve(4, center, width / 2 - 2, height, t =>
        Math.exp(-5 * t * t) * Math.cos(7 * Math.PI * t));
    }

    compose({pulse, gradient, echo});
    traces.forEach((trace, i) => trace.push([right, baseline[i]]));

    function tracePaths(ctx) {
      ctx.beginPath();
      for (const trace of traces) {
        ctx.moveTo(...trace[0]);
        for (let i = 1; i < trace.length; i++) ctx.lineTo(...trace[i]);
      }
    }

    function draw(ctx, progress, ink) {
      const x = left + (right - left) * progress;
      const opacity = ctx.globalAlpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillStyle = ink.muted;
      channels.forEach((label, i) => ctx.fillText(label, 2, baseline[i]));
      ctx.font = '500 12px Outfit, sans-serif';
      ctx.textAlign = 'center';
      labels.forEach(([center, angle]) => {
        ctx.fillStyle = center < x ? ink.accent : ink.muted;
        ctx.fillText(angle === 'INV' ? '180°' : angle, center, 8);
      });

      // Stroke the same geometry twice so the playhead can reveal fractional
      // segments without redrawing either end or changing the waveform.
      tracePaths(ctx);
      ctx.strokeStyle = ink.muted;
      ctx.globalAlpha = opacity * .48;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x, 200);
      ctx.clip();
      tracePaths(ctx);
      ctx.strokeStyle = ink.accent;
      ctx.globalAlpha = opacity * .93;
      ctx.lineWidth = 1.55;
      ctx.stroke();
      ctx.restore();

      if (progress > 0 && progress < 1) {
        ctx.globalAlpha = opacity * .42;
        ctx.strokeStyle = ink.accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 17);
        ctx.lineTo(x, 192);
        ctx.stroke();
        ctx.fillStyle = ink.accent;
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        ctx.arc(x, 192, 2.6, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    return {name, description, draw};
  }

  function spinEcho({pulse, gradient, echo}, inversion = false) {
    const start = inversion ? 128 : 58;
    const spacing = inversion ? 54 : 84;
    if (inversion) pulse(52, 'INV');
    pulse(start, '90°');
    pulse(start + spacing, '180°');
    gradient(2, start + 30, 22, -10);
    // Before a 180° pulse the readout prephaser has the same sign as readout.
    gradient(3, start + 30, 23, 11);
    echo(start + 2 * spacing, 44);
  }

  const multiEcho = diagram('Multi-echo GRE',
    'One excitation, four echoes. Reversing the readout gradient produces successive echoes as the signal decays.',
    ({pulse, gradient, echo}) => {
      pulse(53, 'α', 8);
      gradient(2, 82, 18, 10);
      gradient(3, 82, 21, -11);
      for (let i = 0; i < 4; i++) echo(115 + 44*i, 40, 17 * Math.exp(-.38*i), i % 2 ? -1 : 1);
    });

  return {multiEcho, sequences: [
    diagram('Spin echo', 'A 180° pulse refocuses the spins to form an echo.', spinEcho),
    diagram('Gradient echo', 'Reversing the readout gradient forms an echo.', ({pulse, gradient, echo}) => {
      pulse(60, 'α');
      gradient(2, 116, 38, 10);
      gradient(3, 116, 38, -11);
      echo(202, 74);
    }),
    diagram('Fast spin echo', 'Successive refocusing pulses collect several lines in one echo train.', ({pulse, gradient, echo}) => {
      pulse(54, '90°', 6);
      gradient(3, 67, 11, 11);
      for (let i = 0; i < 4; i++) {
        const center = 104 + i * 50;
        const phase = -12 + 8 * i;
        pulse(center - 25, '180°', 6);
        gradient(2, center - 14, 7, phase);
        echo(center, 20, 16 - 2.3 * i);
        gradient(2, center + 14, 7, -phase);
      }
    }),
    diagram('Echo planar', 'Alternating readouts and small phase blips trace a zigzag through k-space.', ({pulse, gradient, echo}) => {
      pulse(51, '90°');
      gradient(3, 77, 13, -11);
      gradient(2, 77, 17, -9);
      for (let i = 0; i < 7; i++) {
        const center = 103 + i * 25;
        echo(center, 24, 15 - 1.2 * i, i % 2 ? -1 : 1);
        if (i < 6) gradient(2, center + 12.5, 7, 9);
      }
    }),
    diagram('Inversion recovery', 'An inversion pulse precedes excitation and spin echo readout.', tools => spinEcho(tools, true))
  ]};
})();
