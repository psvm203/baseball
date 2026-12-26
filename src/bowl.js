import * as T from "three";

// The stands follow one line around the park, from straightaway center field,
// past the right field corner to home, and back on the left. The outfield fence
// is an arc around home; a rounded corner joins it to the foul side.
const turn = Math.PI;
const wall = 63.7;
const side = 17; // The foul side runs along x + z = 17.
const backstop = 7.8;

function outline() {
  const corner = 8,
    behind = 9;
  // Where an arc of the corner's size touches both the fence and the foul side.
  const far = wall - corner;
  const a = turn / 4 + Math.asin((side - corner * Math.SQRT2) / far / 2 ** 0.5);
  const [cx, cz] = [far * Math.sin(a), -far * Math.cos(a)];
  const hx = side - backstop - behind * Math.tan(turn / 8);
  const start = [cx + corner / Math.SQRT2, cz + corner / Math.SQRT2];
  const end = [
    hx + behind / Math.SQRT2,
    backstop - behind + behind / Math.SQRT2,
  ];
  const arc = (x, z, r, from, to) => ({
    length: r * (to - from),
    bend: 1 / r,
    at: (s) => {
      const t = from + s / r;
      return [x + r * Math.sin(t), z - r * Math.cos(t), t];
    },
  });
  const line = ([x, z], [u, w], t) => {
    const length = Math.hypot(u - x, w - z);
    const at = (s) => [
      x + ((u - x) * s) / length,
      z + ((w - z) * s) / length,
      t,
    ];
    return { length, bend: 0, at };
  };
  return [
    arc(0, 0, wall, 0, a),
    arc(cx, cz, corner, a, 0.75 * turn),
    line(start, end, 0.75 * turn),
    arc(hx, backstop - behind, behind, 0.75 * turn, turn),
    line([hx, backstop], [0, backstop], turn),
  ];
}
const pieces = outline();
const marks = [0];
for (const { length } of pieces) marks.push(marks.at(-1) + length);
// Home plate is halfway around.
export const half = marks.at(-1);

// A point some way along the line and back from it, with the way it faces.
export function front(s, back = 0) {
  const left = s > half;
  const along = left ? 2 * half - s : s;
  const i = Math.max(
    0,
    marks.findLastIndex((m) => m <= along + 1e-9),
  );
  const piece = pieces[Math.min(i, pieces.length - 1)];
  const [x, z, t] = piece.at(along - marks[Math.min(i, pieces.length - 1)]);
  const flip = left ? -1 : 1;
  const nx = flip * Math.sin(t),
    nz = -Math.cos(t);
  return {
    x: flip * x + nx * back,
    z: z + nz * back,
    nx,
    nz,
    // Local +Z of a model placed here faces the field.
    angle: Math.atan2(-nx, -nz),
    stretch: 1 + piece.bend * back,
  };
}
// Stops along a stretch, close enough together to look round.
function stations(from, to, step = 2) {
  const stops = [from, to];
  const all = [...marks, ...marks.map((m) => 2 * half - m)];
  for (const m of all) if (m > from && m < to) stops.push(m);
  stops.sort((a, b) => a - b);
  return stops.flatMap((a, i) => {
    const b = stops[i + 1];
    if (b === undefined) return [a];
    const middle = (a + b) / 2;
    const bent = front(middle, 1).stretch > 1;
    const count = bent ? Math.ceil((b - a) / step) : 1;
    return Array.from({ length: count }, (_, k) => a + ((b - a) * k) / count);
  });
}

// Collects painted faces into one mesh. Shade darkens creases and undersides.
function builder() {
  const positions = [],
    normals = [],
    colors = [],
    uvs = [];
  const tint = new T.Color();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  function quad(corners, color, shades, uv) {
    a.fromArray(corners[0]);
    b.fromArray(corners[1]).sub(a);
    c.fromArray(corners[3]).sub(a);
    if (b.lengthSq() < 1e-9) b.fromArray(corners[2]).sub(a);
    b.cross(c).normalize();
    tint.set(color);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      normals.push(b.x, b.y, b.z);
      colors.push(...tint.toArray().map((v) => v * shades[i]));
      uvs.push(...(uv?.[i] ?? [0, 0]));
    }
  }
  // Sweep a cross-section along the line. Each point after the first is
  // [back, up, color, shade at its start, shade at its end].
  function sweep(from, to, section, step) {
    const stops = stations(from, to, step).map((s) => (d) => front(s, d));
    for (let i = 1; i < stops.length; i++)
      for (let k = 1; k < section.length; k++) {
        const [d0, y0] = section[k - 1],
          [d1, y1, color, low = 1, high = low] = section[k];
        if (color === null) continue;
        const at = (stop, d, y) => {
          const { x, z } = stop(d);
          return [x, y, z];
        };
        quad(
          [
            at(stops[i - 1], d0, y0),
            at(stops[i], d0, y0),
            at(stops[i], d1, y1),
            at(stops[i - 1], d1, y1),
          ],
          color,
          [low, low, high, high],
        );
      }
  }
  // A strip that carries a picture, repeated every so many units.
  function strip(from, to, [d0, y0], [d1, y1], repeat, step) {
    const stops = stations(from, to, step);
    let run = 0;
    for (let i = 1; i < stops.length; i++) {
      const p = front(stops[i - 1], d0),
        q = front(stops[i], d0);
      const r = front(stops[i - 1], d1),
        t = front(stops[i], d1);
      const next = run + Math.hypot(q.x - p.x, q.z - p.z) / repeat;
      quad(
        [
          [p.x, y0, p.z],
          [q.x, y0, q.z],
          [t.x, y1, t.z],
          [r.x, y1, r.z],
        ],
        0xffffff,
        [1, 1, 1, 1],
        // The line runs to the reader's right on its way home.
        [
          [run, 0],
          [next, 0],
          [next, 1],
          [run, 1],
        ],
      );
      run = next;
    }
  }
  // Close the end of a swept stretch down to the ground.
  function cap(s, section, color, shade, flip) {
    const outline = section.map(([d, y]) => new T.Vector2(d, y));
    const [first, last] = [outline[0], outline.at(-1)];
    if (last.y > 0) outline.push(new T.Vector2(last.x, 0));
    if (first.y > 0) outline.push(new T.Vector2(first.x, 0));
    for (const face of T.ShapeUtils.triangulateShape(outline, [])) {
      const points = face.map((i) => {
        const { x, z } = front(s, outline[i].x);
        return [x, outline[i].y, z];
      });
      if (flip) points.reverse();
      quad([...points, points[2]], color, [shade, shade, shade, shade]);
    }
  }
  function geometry() {
    const g = new T.BufferGeometry();
    const set = (name, data, size) =>
      g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    set("position", positions, 3);
    set("normal", normals, 3);
    set("color", colors, 3);
    set("uv", uvs, 2);
    return g;
  }
  return { quad, sweep, strip, cap, geometry };
}

const rows = (count, back, up, depth, rise) =>
  Array.from({ length: count }, (_, i) => ({
    back: back + i * depth,
    up: up + i * rise,
    depth,
    rise,
  }));
const step = 0x8b8996,
  riser = 0x5f5d6d;
// Treads and risers for a deck, darker where they meet.
const steps = (deck) =>
  deck.flatMap(({ back, up, depth }) => [
    [back, up, riser, 0.62, 0.95],
    [back + depth, up, step, 1, 0.66],
  ]);

const outer = 2 * half;
const decks = {
  infield: rows(10, 0.5, 0.8, 0.88, 0.44),
  infieldUpper: rows(7, 10.1, 8.55, 0.86, 0.58),
  outfield: rows(10, 1.9, 3.1, 1, 0.5),
  outfieldUpper: rows(5, 11.4, 10.95, 0.92, 0.62),
};
// Stretches of the line, as they are used on the right. The infield bowl is the
// only one that passes home.
const spans = {
  eye: 12.4,
  upper: 24,
  corner: 54,
  infield: 67.5,
};
const { eye, upper, corner, infield } = spans;
const both = (from, to) => [
  [from, to],
  [outer - to, outer - from],
];
const stretches = [
  { deck: decks.infield, span: [infield, outer - infield], name: "infield" },
  {
    deck: decks.infieldUpper,
    span: [infield, outer - infield],
    name: "infieldUpper",
  },
  ...both(eye, corner).map((span) => ({
    deck: decks.outfield,
    span,
    name: "outfield",
  })),
  ...both(upper, corner).map((span) => ({
    deck: decks.outfieldUpper,
    span,
    name: "outfieldUpper",
  })),
];

const pad = 0x1d2a3a,
  cream = 0xf2ecdf,
  facade = 0x4b4a5e,
  slab = 0x34364a,
  walk = 0xc4bdb8;
export function structure() {
  const b = builder();
  // The infield bowl, with a glazed concourse under its upper deck.
  const low = [
    [0, 0],
    [0, 1.22, pad, 0.6, 1],
    [-0.05, 1.22, 0xd8052b, 0.6],
    [-0.05, 1.36, 0xd8052b, 1],
    [0.3, 1.36, 0xd8052b, 1],
    [0.3, 0.8, slab, 0.7, 0.5],
    ...steps(decks.infield),
    [9.3, 5.2, riser, 0.62, 0.95],
    [11.3, 5.2, step, 0.7, 0.45],
    [11.3, 5.7, slab, 0.45, 0.5],
    [11.3, 6.9, null],
    [11.3, 7.3, slab, 0.4],
    [8.85, 7.45, slab, 0.35, 0.55],
    [8.7, 7.5, slab, 0.8],
  ];
  const high = [
    [8.7, 7.5],
    [8.7, 8.95, null],
    [8.7, 9.1, cream, 1],
    [8.95, 9.1, cream, 1],
    [8.95, 8.55, slab, 0.7, 0.5],
    [10.1, 8.55, walk, 0.85, 0.95],
    ...steps(decks.infieldUpper),
    [16.12, 13.4, facade, 0.6, 0.95],
    [16.6, 13.4, cream, 1],
    [16.6, 12.6, cream, 1, 0.85],
    [16.6, 0, null],
  ];
  const whole = [infield, outer - infield];
  b.sweep(...whole, low);
  b.sweep(...whole, high);
  const infieldSection = [...low.slice(0, -2), ...high.map(([d, y]) => [d, y])];
  b.cap(infield, infieldSection, facade, 0.8, true);
  b.cap(outer - infield, infieldSection, facade, 0.8, false);

  // Handrails along the front of each upper deck.
  const rail = (back, y) => [
    [back, y],
    [back, y + 0.07, 0xd9dbe4, 1],
    [back + 0.07, y + 0.07, 0xd9dbe4, 1],
  ];
  for (const y of [9.42, 9.8]) b.sweep(...whole, rail(8.85, y));

  // The outfield bleachers behind the fence, open to the skyline near center.
  const bleachers = [
    [0, 0],
    [0, 3.32, pad, 0.55, 1],
    [-0.06, 3.32, 0xffc61a, 0.7],
    [-0.06, 3.5, 0xffc61a, 1],
    [0.32, 3.5, 0xffc61a, 1],
    [0.32, 2.7, slab, 0.7, 0.5],
    [1.9, 2.7, step, 0.7, 0.7],
    ...steps(decks.outfield),
  ];
  const open = [
    ...bleachers,
    [11.9, 9, facade, 0.6, 1],
    [12.3, 9, cream, 1],
    [12.3, 8.6, cream, 0.9],
    [12.3, 0, facade, 0.9, 0.6],
  ];
  const under = [
    ...bleachers,
    [13.4, 7.6, step, 0.7, 0.45],
    [13.4, 8, slab, 0.45, 0.5],
    [13.4, 9.7, null],
    [13.4, 9.95, slab, 0.4],
    [11.3, 10, slab, 0.35, 0.6],
    [11.2, 10.05, slab, 0.8],
    [11.2, 11.25, null],
    [11.2, 11.4, cream, 1],
    [11.42, 11.4, cream, 1],
    [11.42, 10.95, slab, 0.7, 0.5],
    ...steps(decks.outfieldUpper),
    [16, 18.4, facade, 0.5, 0.55],
    [16.6, 18.4, facade, 0.9],
    [16.6, 0, facade, 0.9, 0.6],
  ];
  // A thin roof reaches out over the upper deck.
  const roof = [
    [16.8, 18.1],
    [10.6, 19, 0xe9e2d6, 0.55, 0.95],
    [10.45, 19.08, cream, 1],
    [10.45, 19.3, null],
    [10.6, 19.38, cream, 1],
    [16.8, 18.55, cream, 0.95, 0.85],
    [16.8, 18.1, cream, 0.8],
  ];
  for (const [i, [from, to]] of both(eye, upper).entries()) {
    b.sweep(from, to, open);
    b.cap(i ? to : from, open, facade, 0.75, !i);
  }
  for (const [i, [from, to]] of both(upper, corner).entries()) {
    b.sweep(from, to, under);
    for (const y of [11.75, 12.15]) b.sweep(from, to, rail(11.3, y));
    b.sweep(from - 0.6, to + 0.6, roof);
    for (const [s, flip] of [
      [from, true],
      [to, false],
    ]) {
      b.cap(s, under, facade, i === 0 ? 0.85 : 0.75, flip);
      b.cap(flip ? s - 0.6 : s + 0.6, roof, cream, 0.9, flip);
    }
  }
  // A planted terrace turns each corner, behind the same fence.
  const terrace = [
    [0, 0],
    [0, 3.32, pad, 0.55, 1],
    [-0.06, 3.32, 0xffc61a, 0.7],
    [-0.06, 3.5, 0xffc61a, 1],
    [0.32, 3.5, 0xffc61a, 1],
    [0.32, 2.7, slab, 0.7, 0.5],
    [10.5, 2.7, 0xa39a94, 0.75, 1],
    [10.5, 3.4, 0x2f7a45, 0.7, 1],
    [12, 3.4, 0x3c8d52, 1],
    [12, 0, facade, 0.9, 0.6],
  ];
  for (const [i, [from, to]] of both(corner, infield).entries()) {
    b.sweep(from, to, terrace, 1.2);
    b.cap(i ? from : to, terrace, facade, 0.8, !!i);
  }
  // Only the fence crosses center field, in front of the batter's eye.
  const fence = terrace.slice(0, 6).concat([[0.32, 0, slab, 0.6]]);
  b.sweep(0, eye, fence);
  b.sweep(outer - eye, outer, fence);
  return b.geometry();
}

// Lit surfaces, apart from the painted structure so that they ignore shading.
export function lights() {
  const glass = builder(),
    ribbon = builder(),
    windows = builder(),
    glow = builder();
  const whole = [infield, outer - infield];
  glass.strip(...whole, [11.3, 5.7], [11.3, 6.9], 6);
  ribbon.strip(...whole, [8.7, 7.5], [8.7, 8.95], 17.4);
  windows.strip(...whole, [16.6, 12.6], [16.6, 0], 12.6);
  for (const span of both(upper, corner)) {
    glass.strip(...span, [13.4, 8], [13.4, 9.7], 8.5);
    ribbon.strip(...span, [11.2, 10.05], [11.2, 11.25], 14.4);
    glow.strip(span[0] - 0.6, span[1] + 0.6, [10.45, 19.08], [10.45, 19.3], 1);
  }
  return {
    glass: glass.geometry(),
    ribbon: ribbon.geometry(),
    windows: windows.geometry(),
    glow: glow.geometry(),
  };
}

// Advertising on the padding: [from, to] along the line, with its picture.
export function banner(from, to, low, high) {
  const b = builder();
  b.strip(from, to, [-0.035, low], [-0.035, high], 1, 1.4);
  const g = b.geometry();
  // Fit one picture to the whole panel.
  const uv = g.attributes.uv;
  let end = 0;
  for (let i = 0; i < uv.count; i++) end = Math.max(end, uv.getX(i));
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / end);
  return g;
}

// Every seat, aisle step and doorway of the stands.
const pitch = 0.64,
  aisleGap = 8.6;
export function seating() {
  const seats = [],
    stairs = [],
    doors = [];
  for (const { deck, span, name } of stretches) {
    const [from, to] = span;
    const count = Math.max(1, Math.round((to - from) / aisleGap));
    const aisles = Array.from(
      { length: count + 1 },
      (_, i) => from + ((to - from) * i) / count,
    );
    const lower = !name.endsWith("Upper");
    // Doorways replace a few seats halfway between every other pair of aisles.
    const openings = lower
      ? aisles
          .slice(1)
          .map((a, i) => (a + aisles[i]) / 2)
          .filter((_, i) => i % 2 === 1)
      : [];
    const first = 5;
    for (const s of openings)
      doors.push({ ...front(s, deck[first].back + 0.5), y: deck[first].up });
    deck.forEach(({ back, up, depth, rise }, row) => {
      for (const a of aisles) {
        const inset = a === from ? 0.55 : a === to ? -0.55 : 0;
        // Half a step up, on the back of the tread below.
        const at = front(a + inset, back - depth * 0.25);
        if (row) stairs.push({ ...at, y: up - rise * 0.75, rise, depth });
      }
      for (let i = 1; i < aisles.length; i++) {
        const [a, b] = [aisles[i - 1], aisles[i]];
        const width = front((a + b) / 2, back).stretch;
        const room = (b - a) * width - 1.24;
        const places = Math.floor(room / pitch);
        for (let k = 0; k < places; k++) {
          const across = (k + 0.5 - places / 2) * (room / places);
          const s = (a + b) / 2 + across / width;
          const blocked =
            row >= first &&
            row < first + 3 &&
            openings.some((o) => Math.abs(o - s) * width < 1.55);
          if (blocked) continue;
          const place = front(s, back + depth * 0.52);
          seats.push({
            ...place,
            y: up,
            row,
            name,
            block: i,
            // Cameras see one part of the park at a time.
            zone: name.startsWith("outfield")
              ? "outfield"
              : place.z > 0 && Math.abs(place.x) < 16
                ? "home"
                : "side",
          });
        }
      }
    });
  }
  return { seats, stairs, doors };
}
