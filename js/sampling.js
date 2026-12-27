// Dimensionless k-space sketches. Each array is one continuous path, with
// separate readouts kept apart so a rewind never looks like acquired data.
const samplingPaths = (() => {
  const {PI, sin, cos, sqrt} = Math;
  const tau = 2 * PI;
  const golden = PI * (sqrt(5) - 1) / 2;
  const series = (n, fn) => Array.from({length: n}, (_, i) => fn(i, i / (n - 1)));
  const polar = (r, a, z = 0) => [r * cos(a), r * sin(a), z];
  const line = (a, z = 0, r = 1) => [polar(-r, a, z), polar(r, a, z)];
  const centered = i => (i % 2 ? 1 : -1) * Math.ceil(i / 2);
  const xy = (y, z = 0, r = .74) => [[-r, y, z], [r, y, z]];
  const spiral = (offset, turns = 2, z = 0, radius = 1) =>
    series(240, (_, t) => polar(radius * t, offset + tau * turns * t, z));
  const epi = (n, r, z = 0) => series(n, (i,t) => {
    const segment = xy(r * (2*t - 1), z, r);
    return i % 2 ? segment.reverse() : segment;
  }).flat();
  const layers = (n, height, fn) => series(n, (i, t) => fn(height * (2*t - 1), i)).flat();
  const patterns = [];
  const add = (type, name, description, shots) => patterns.push({type, name, description, shots});
  const flat = (...args) => add('2D', ...args);
  const volume = (...args) => add('3D', ...args);

  flat('Spiral', 'Eight spiral arms wind out from the center of k-space.',
    series(8, i => spiral(-5 * PI / 12 + i * tau / 8)));

  volume('Cones', 'Each readout winds outward along the surface of a cone.',
    series(9, (i, t) => {
      const a = .2 + t * (PI - .4);
      return series(2, j => series(160, (_, s) =>
        polar(s * sin(a), i * golden + j * PI + tau * 1.35 * s, s * cos(a))));
    }).flat());

  flat('Radial', 'Straight spokes cross the center at evenly spaced angles.',
    series(20, i => line(i * PI / 20)));

  volume('Stack of stars', 'Radial spokes fill one plane at a time along the third axis.',
    layers(5, .66, (z, i) => series(8, j => line(j * PI / 8 + i * .13, z, .78))));

  flat('EPI', 'The readout alternates direction. A phase blip steps between adjacent lines.',
    [epi(17, .75)]);

  volume('Stack of spirals', 'Each partition samples a fresh set of in-plane spirals.',
    layers(5, .64, (z, i) => series(3, j => spiral(i * golden + j * tau / 3, 1.45, z, .8))));

  flat('Rosette', 'A rotating oscillation draws petals that all pass through the origin.',
    [series(540, (_, t) => polar(sin(9 * PI * t), PI * t))]);

  volume('Radial', 'Spokes through a common center sample a sphere instead of a disk.',
    series(42, i => {
      const z = (i + .5) / 42;
      const v = polar(sqrt(1 - z*z), i * 2 * golden, z);
      return [v.map(x => -x), v];
    }));

  flat('Cartesian', 'Parallel readouts step through the grid from one edge to the other.',
    series(19, (_, t) => xy(.76 * (2*t-1))));

  volume('Cartesian', 'Two phase-encoding directions place each line in a 3D grid.',
    layers(6, .57, z => series(8, (_, t) => xy(.57 * (2*t-1), z, .66))));

  flat('Golden angle', 'Each full spoke turns about 111.25° from the previous one.',
    series(21, i => line(i * golden)));

  volume('Shells', 'A spiral runs from pole to pole on each concentric spherical shell.',
    series(4, i => series(400, (_, t) => {
      const z = 1 - 2*t;
      const r = (i + 1) / 4;
      return polar(r * sqrt(1 - z*z), tau * (4 + 2*i) * t, r * z);
    })));

  flat('Rings', 'Separate circular readouts increase in radius around the center.',
    series(12, i => series(160, (_, t) => polar((i + 1) / 12, tau * t + i * golden))));

  volume('EPI', 'A zigzag readout fills each plane, with a new partition between trains.',
    layers(5, .55, z => [epi(9, .62, z)]));

  flat('PROPELLER', 'Groups of parallel lines rotate like blades, overlapping in the middle.',
    series(7, i => {
      const a = i * PI / 7;
      return series(5, j => [-.96, .96].map(x => {
        const y = (j - 2) * .078;
        return [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), 0];
      }));
    }).flat());

  volume('Wave-CAIPI', 'Oscillating gradients bend each readout into a small corkscrew.',
    layers(4, .43, z => series(5, (_, v) => series(150, (_, t) =>
      [1.36*t - .68, .96*v - .48 + .087 * cos(tau*4*t), z + .087 * sin(tau*4*t)]))));

  flat('Spiral in–out', 'Each readout winds into the center and continues outward on the other side.',
    series(4, i => series(320, (_, t) => {
      const u = 2*t - 1;
      return polar(u, PI * i / 4 + tau * 1.8 * Math.abs(u));
    })));

  volume('Rotated spirals', 'Spiral readouts rotate into different planes through the center.',
    series(13, i => spiral(i * golden, 1.5).map(([x,y]) => [x * cos(i*PI/13), x * sin(i*PI/13), y])));

  flat('Variable density', 'Tighter inner turns sample the center more densely than the edges.',
    series(5, i => series(320, (_, t) => polar(t**1.65, i * tau / 5 + tau * 3.2 * t))));

  volume('Center-out radial', 'Successive rays leave the origin and end at points spread across a sphere.',
    series(54, i => {
      const z = 1 - 2*(i + .5)/54;
      return [[0,0,0], polar(sqrt(1 - z*z), i * 2 * golden, z)];
    }));

  flat('Centric', 'The central Cartesian line comes first. Lines on either side follow in pairs.',
    series(19, i => xy(centered(i) * .085)));

  flat('Interleaved', 'One pass reads every other line. The second fills in the gaps.',
    series(19, i => xy(((2*i) % 19 - 9) * .085)));

  flat('Lissajous', 'Two oscillations at different frequencies weave a continuous path.',
    [series(700, (_, t) => [.74 * sin(5*tau*t), .74 * sin(6*tau*t), 0])]);

  return patterns;
})();
