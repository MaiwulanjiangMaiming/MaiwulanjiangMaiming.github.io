// Center-out Fourier reconstruction of the modified Shepp–Logan phantom.
const reconstructionScene = (() => {
  const n = 256, half = n / 2;
  const tau = 2 * Math.PI;
  const maxRadius = Math.ceil(half * Math.SQRT2 + .5);
  let scan;

  // Additive intensity, semiaxes, center (y up), counterclockwise degrees.
  // Parameter convention: https://www.mathworks.com/help/images/ref/phantom.html
  const ellipses = [
    [ 1,  .6900, .9200,    0,      0,   0],
    [-.8, .6624, .8740,    0, -.0184,   0],
    [-.2, .1100, .3100,  .22,      0, -18],
    [-.2, .1600, .4100, -.22,      0,  18],
    [ .1, .2100, .2500,    0,    .35,   0],
    [ .1, .0460, .0460,    0,     .1,   0],
    [ .1, .0460, .0460,    0,    -.1,   0],
    [ .1, .0460, .0230, -.08,  -.605,   0],
    [ .1, .0230, .0230,    0,  -.606,   0],
    [ .1, .0230, .0460,  .06,  -.605,   0]
  ];

  function phantom(field) {
    for (const [weight, a, b, cx, cy, degrees] of ellipses) {
      const angle = degrees * tau / 360;
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let row = 0; row < n; row++) {
        const dy = 1 - 2 * row / (n - 1) - cy;
        for (let col = 0; col < n; col++) {
          const dx = 2 * col / (n - 1) - 1 - cx;
          const u = (dx * c + dy * s) / a, v = (dy * c - dx * s) / b;
          if (u * u + v * v <= 1) field[row * n + col] += weight;
        }
      }
    }
  }

  // In-place radix-2 FFT. A stride of n transforms a column instead of a row.
  function fft2(real, imag, inverse) {
    for (const stride of [1, n]) {
      for (let line = 0; line < n; line++) {
        const start = stride === 1 ? n * line : line;
        for (let i = 1, j = 0; i < n; i++) {
          let bit = half;
          while (j & bit) { j ^= bit; bit >>= 1; }
          j ^= bit;
          if (i >= j) continue;
          const a = start + i * stride, b = start + j * stride;
          [real[a], real[b]] = [real[b], real[a]];
          [imag[a], imag[b]] = [imag[b], imag[a]];
        }
        for (let width = 2; width <= n; width *= 2) {
          const phase = (inverse ? tau : -tau) / width;
          const c = Math.cos(phase), s = Math.sin(phase);
          for (let block = 0; block < n; block += width) {
            let wr = 1, wi = 0;
            for (let k = 0; k < width / 2; k++) {
              const a = start + (block + k) * stride, b = a + width / 2 * stride;
              const u = real[b] * wr - imag[b] * wi, v = real[b] * wi + imag[b] * wr;
              real[b] = real[a] - u;
              imag[b] = imag[a] - v;
              real[a] += u;
              imag[a] += v;
              const next = wr * c - wi * s;
              wi = wr * s + wi * c;
              wr = next;
            }
          }
        }
      }
    }
  }

  // Reuse one two-panel raster. Both panels share the same complex samples.
  function createScan() {
    const raster = document.createElement('canvas');
    raster.width = 2 * n;
    raster.height = n;
    const ctx = raster.getContext('2d');
    const pixels = ctx.createImageData(2 * n, n);
    const field = () => new Float32Array(n * n);
    const re = field(), im = field(), x = field(), y = field();
    const distance = field(), spectrum = field();
    phantom(re);
    fft2(re, im, false);
    for (let i = 0; i < re.length; i++) {
      const kx = (i % n + half) % n - half;
      const ky = (Math.floor(i / n) + half) % n - half;
      distance[i] = Math.hypot(kx, ky);
      spectrum[i] = Math.min(1, Math.log1p(Math.hypot(re[i], im[i])) / 6.8);
    }
    return {raster, ctx, pixels, re, im, x, y, distance, spectrum};
  }

  function update(radius) {
    if (radius === scan.radius) return;
    const {ctx, pixels, re, im, x, y, distance, spectrum} = scan;
    const data = pixels.data;
    for (let i = 0; i < re.length; i++) {
      // Feather the outermost bin to interpolate between consecutive samples.
      const weight = Math.max(0, Math.min(1, radius + .5 - distance[i]));
      x[i] = re[i] * weight;
      y[i] = im[i] * weight;
      const k = i ^ (half * n + half); // fftshift
      const p = 4 * (k + Math.floor(k / n) * n);
      const brightness = spectrum[i] * (.14 + .86 * weight);
      data[p] = 10 + 170 * brightness;
      data[p + 1] = 15 + 240 * brightness;
      data[p + 2] = 16 + 220 * brightness;
      data[p + 3] = 255;
    }
    fft2(x, y, true);
    for (let i = 0; i < x.length; i++) {
      const p = 4 * (i + (Math.floor(i / n) + 1) * n);
      const intensity = 255 * Math.hypot(x[i], y[i]) / (n * n);
      data[p] = data[p + 1] = data[p + 2] = intensity;
      data[p + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    scan.radius = radius;
  }

  function draw(ctx, progress, ink) {
    scan ??= createScan();
    const radius = Math.round(1 + (maxRadius - 1) * progress * progress);
    update(radius);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(2, 26, 120, 120, 5);
    ctx.clip();
    ctx.drawImage(scan.raster, 0, 0, n, n, 2, 26, 120, 120);
    ctx.globalAlpha = .87 * Math.min(1, (1 - progress) * 10);
    ctx.strokeStyle = '#70e0c8';
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.arc(62, 86, radius * 60 / half, 0, tau);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(158, 26, 120, 120, 5);
    ctx.clip();
    ctx.drawImage(scan.raster, n, 0, n, n, 158, 26, 120, 120);
    ctx.restore();
    ctx.strokeStyle = ink.accent;
    ctx.lineWidth = 1.3;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(130, 86); ctx.lineTo(150, 86);
    ctx.moveTo(145, 81); ctx.lineTo(150, 86); ctx.lineTo(145, 91);
    ctx.stroke();
    ctx.fillStyle = ink.muted;
    ctx.textAlign = 'center';
    ctx.font = '500 13px Outfit, sans-serif';
    ctx.fillText('k-space', 62, 170);
    ctx.fillText('Image', 218, 170);
  }

  return {
    name: 'Image reconstruction', type: 'Reconstruction', duration: 6800,
    description: 'The modified Shepp–Logan phantom, reconstructed from the center of k-space outwards. Low frequencies reveal the broad shapes. Higher frequencies sharpen the edges.',
    draw
  };
})();
