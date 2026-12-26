import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// The curve that cuts a sphere into a baseball's two equal leather panels.
const wide = 0.78,
  narrow = 1 - wide;
function seam(t) {
  return [
    wide * Math.cos(t) + narrow * Math.cos(3 * t),
    2 * Math.sqrt(wide * narrow) * Math.sin(2 * t),
    wide * Math.sin(t) - narrow * Math.sin(3 * t),
  ];
}
// Fewer, thicker stitches than a real ball's 108 survive at game scale.
const stitchCount = 56;
// The two threads of each stitch, meeting in a V over the seam.
const stitches = Array.from({ length: stitchCount }, (_, i) => {
  const t = (2 * Math.PI * i) / stitchCount;
  const center = new T.Vector3(...seam(t));
  const along = new T.Vector3(...seam(t + 0.01)).sub(center).normalize();
  const across = center.clone().cross(along).normalize();
  const at = (u, v) =>
    center
      .clone()
      .addScaledVector(along, u)
      .addScaledVector(across, v)
      .normalize();
  return [-1, 1].map((s) => [at(0.035, s * 0.012), at(-0.035, s * 0.125)]);
}).flat();

function colored(geometry, color) {
  const { r, g, b } = new T.Color(color);
  const { count } = geometry.attributes.position;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  return geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
}
class SeamCurve extends T.Curve {
  getPoint(t, target = new T.Vector3()) {
    return target.set(...seam(2 * Math.PI * t)).multiplyScalar(0.997);
  }
}
function thread([from, to]) {
  const delta = to.clone().sub(from);
  const leg = new T.CapsuleGeometry(0.026, delta.length(), 3, 6);
  const middle = from.clone().add(to).multiplyScalar(0.5);
  leg.applyQuaternion(
    new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      delta.normalize(),
    ),
  );
  return colored(leg.translate(...middle), 0xc4122f);
}

// Leather, a sunken seam and raised threads, modelled at unit radius.
export function baseball() {
  const geometry = mergeGeometries([
    colored(new T.SphereGeometry(1, 48, 32), 0xfffaf0),
    colored(new T.TubeGeometry(new SeamCurve(), 160, 0.017, 6, true), 0x8a4a3c),
    ...stitches.map(thread),
  ]);
  const ball = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      emissive: 0x1c1a20,
      // Draw after the players' shadows.
      transparent: true,
    }),
  );
  // Keep the pitch readable even when the bat crosses the camera, while the
  // threads on the far side still hide behind the leather.
  ball.renderOrder = 10;
  ball.onBeforeRender = (renderer) => {
    renderer.state.buffers.depth.setMask(true);
    renderer.clearDepth();
  };
  return ball;
}

// Project the same model for the 2D renderer. The initial yaw matches the
// orientation of the ball in pitchView.
function drawSeam(ctx, radius, spin, view) {
  const cos = Math.cos(spin.angle),
    sin = Math.sin(spin.angle);
  const yawCos = Math.cos(0.32),
    yawSin = Math.sin(0.32);
  ctx.rotate(-view * spin.tilt);
  const project = ([px, y, pz]) => {
    const x = px * yawCos + pz * yawSin,
      z = pz * yawCos - px * yawSin;
    if (view * (y * sin + z * cos) < 0) return null;
    return [view * x * radius, (z * sin - y * cos) * radius];
  };
  const stroke = (points) => {
    let visible = false;
    for (const point of points.map(project)) {
      if (point && visible) ctx.lineTo(...point);
      else if (point) ctx.moveTo(...point);
      visible = !!point;
    }
  };
  ctx.strokeStyle = "#c4122f";
  ctx.beginPath();
  stroke(Array.from({ length: 97 }, (_, i) => seam((i * Math.PI) / 48)));
  ctx.lineWidth = Math.max(0.7, radius * 0.06);
  ctx.stroke();
  ctx.beginPath();
  for (const leg of stitches) stroke(leg.map((v) => v.toArray()));
  ctx.lineWidth = Math.max(0.6, radius * 0.05);
  ctx.stroke();
}

export function drawBaseball(c, x, y, r, spin, view = 1) {
  c.save();
  c.translate(x, y);
  const leather = c.createRadialGradient(-r * 0.35, -r * 0.4, 0, 0, 0, r);
  leather.addColorStop(0, "#ffffff");
  leather.addColorStop(0.58, "#fff9e9");
  leather.addColorStop(1, "#acb1c2");
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fillStyle = leather;
  c.fill();
  c.strokeStyle = "#15223e";
  c.lineWidth = 1.4;
  c.stroke();
  c.clip();
  drawSeam(c, r, spin, view);
  c.restore();
}
