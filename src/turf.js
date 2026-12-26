import { bags } from "./diamond.js";
import { front, half } from "./bowl.js";

const dirt = "#bd704a",
  chalk = "#fffae1";

// A tile of fine noise, blended over the ground at a couple of scales.
function noise() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(256, 256);
  let seed = 31;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    pixels.data.fill(128 + (seed >> 25), i, i + 3);
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

// Paint a square of ground, given its near corner and size in world units.
export function turf(ctx, w, { x: left, z: top, size }) {
  const scale = w / size;
  ctx.scale(scale, scale);
  ctx.translate(-left, -top);
  function disk(x, z, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function path(points, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p);
    ctx.stroke();
  }
  // The line of the stands, some way back from or in front of them.
  function stand(back) {
    ctx.beginPath();
    for (let s = 0; s < 2 * half; s += 0.7) {
      const { x, z } = front(s, back);
      ctx.lineTo(x, z);
    }
    ctx.closePath();
  }
  ctx.lineJoin = "round";

  // The plaza outside, paved and lit by street lamps.
  ctx.fillStyle = "#3a3848";
  ctx.fillRect(left, top, size, size);
  ctx.strokeStyle = "#2f2d3b";
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  for (let i = -80; i <= 80; i += 1.6) {
    ctx.moveTo(i, -130);
    ctx.lineTo(i, 40);
    ctx.moveTo(-80, i - 50);
    ctx.lineTo(80, i - 50);
  }
  ctx.stroke();
  for (let s = 70; s < 2 * half - 66; s += 9) {
    const { x, z } = front(s, 21);
    const pool = ctx.createRadialGradient(x, z, 0, x, z, 5.5);
    pool.addColorStop(0, "#ffcf8f66");
    pool.addColorStop(1, "#ffcf8f00");
    disk(x, z, 5.5, pool);
  }

  ctx.save();
  stand(0.3);
  ctx.clip();
  ctx.fillStyle = "#2f8653";
  ctx.fillRect(left, top, size, size);
  // Mowing stripes run both ways, parallel to the foul lines.
  ctx.save();
  ctx.rotate(Math.PI / 4);
  for (let i = -24; i < 24; i++) {
    ctx.fillStyle = i % 2 ? "#d8ff8b12" : "#043a3824";
    ctx.fillRect(i * 5, -120, 5, 240);
    ctx.fillRect(-120, i * 5, 240, 5);
  }
  ctx.restore();
  // The warning track goes all the way around.
  stand(-1.55);
  ctx.strokeStyle = "#8f5238";
  ctx.lineWidth = 3.74;
  ctx.stroke();
  ctx.strokeStyle = "#b0684a";
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // The clay apron joins the baselines just beyond first and third.
  ctx.beginPath();
  ctx.arc(0, -12, 21, -Math.PI + 0.37, -0.37);
  ctx.lineTo(0, -12);
  ctx.closePath();
  ctx.strokeStyle = "#8f5238";
  ctx.lineWidth = 0.22;
  ctx.stroke();
  ctx.fillStyle = dirt;
  ctx.fill();
  // Drag marks left by the grounds crew.
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 0.1;
  for (let r = 11; r < 22; r += 0.55) {
    ctx.strokeStyle = Math.round(r / 0.55) % 2 ? "#d98f6420" : "#8a452b20";
    ctx.beginPath();
    ctx.arc(0, -12, r, -Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(0, -15);
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.roundRect(-9.05, -9.05, 18.1, 18.1, 1.5);
  ctx.strokeStyle = "#8f523888";
  ctx.lineWidth = 0.3;
  ctx.stroke();
  ctx.clip();
  for (let i = -4; i < 4; i++) {
    ctx.fillStyle = i % 2 ? "#3a935a" : "#328552";
    ctx.fillRect(i * 3.05, -10, 3.06, 20);
  }
  ctx.restore();
  path([[0, 0], ...bags], 3.15, dirt);
  path([[0, 0], ...bags], 1.8, "#c87d52");
  for (const [x, z, r] of [
    [0, -13, 2.4],
    [0, 0, 3.15],
    ...bags.slice(0, 3).map((p) => [...p, 2.05]),
  ]) {
    const clay = ctx.createRadialGradient(x - 0.24, z - 0.22, 0, x, z, r);
    clay.addColorStop(0, "#d99463");
    clay.addColorStop(0.78, "#c4774c");
    clay.addColorStop(1, "#a95b3d");
    disk(x, z, r, clay);
  }

  // Grain, laid down before the chalk.
  const grain = noise();
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  for (const [texel, strength] of [
    [0.4, 0.1],
    [0.047, scale > 40 ? 0.16 : 0.34],
    [0.021, 0.24],
    [0.012, 0.22],
  ]) {
    // Noise finer than a pixel would only cost time.
    if (texel * scale < 0.6) continue;
    const pattern = ctx.createPattern(grain, "repeat");
    pattern.setTransform(new DOMMatrix([texel, 0, 0, texel, 0, 0]));
    ctx.globalAlpha = strength;
    ctx.fillStyle = pattern;
    ctx.fillRect(left, top, size, size);
  }
  ctx.restore();

  for (const s of [-1, 1]) {
    disk(s * 10, 0.6, 1.85, dirt);
    disk(s * 10, 0.6, 1.54, chalk);
    disk(s * 10, 0.6, 1.46, "#20222f");
    disk(s * 10, 0.6, 0.9, "#d8052b");
    disk(s * 10, 0.6, 0.78, "#20222f");
    // Scuffs where hitters dig in.
    for (let i = 0; i < 70; i++) {
      const a = i * 2.4,
        r = 0.085 * Math.sqrt(i);
      disk(
        s * 0.95 + Math.cos(a) * r * 0.7,
        Math.sin(a) * r * 1.1,
        0.06 + 0.05 * ((i * 7) % 3),
        i % 3 ? "#83361d16" : "#e8ae8014",
      );
    }
    path(
      [
        [0, 0.18],
        [s * 47, -46.82],
      ],
      0.105,
      chalk,
    );
    ctx.lineWidth = 0.055;
    ctx.strokeStyle = chalk;
    ctx.strokeRect(0.38 * s, -0.92, s * 1.12, 1.84);
    ctx.lineWidth = 0.075;
    ctx.strokeRect(18 * s, -14, s * 1.3, 3);
  }
  path(
    [
      [1.35, 0.45],
      [8.9, -7.1],
      [8, -8],
    ],
    0.075,
    chalk,
  );
  // The front of the rubber and the hole a pitcher wears beside it.
  disk(0, -12.2, 0.42, "#83361d22");
  disk(0.1, -12.05, 0.28, "#83361d22");
  // Walls keep the light off the ground beside them.
  for (const width of [1, 2.2, 4]) {
    stand(0);
    ctx.strokeStyle = "#0b0a1a1f";
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();
}
