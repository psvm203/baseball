import * as T from "three";
import { lateralPitch, verticalPitch, pitchSpin } from "./pitches.js";
import { currentHands } from "./hands.js";
import { alignment, bags, basePath, fielders } from "./diamond.js";
import { ballAt } from "./batted.js";
import {
  gait,
  windupPose,
  releaseZ,
  pitcherReaction,
  readyPose,
} from "./fielding.js";
import { ballIn, fielderAt, framing, runnerAt, shotAt } from "./film.js";
import { board } from "./board.js";
import { lightScene, stadium } from "./stadium.js";
import { baseball, drawBaseball } from "./baseball.js";
import { vector } from "./geometry3d.js";
import { player } from "./player3d.js";
import { loadCharacter } from "./character3d.js";
import { clubs } from "./league.js";
import { atBat } from "./deck.js";
import { createField as classic, flatZone, setKit } from "./field.js";

const W = 1200,
  H = 750;
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (t) => Math.min(1, Math.max(0, t));

const teamColors = ["#ff2b40", "#ffffff"];
export async function createField(canvas) {
  const setup = {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  };
  const context = canvas.getContext("webgl2", setup);
  const flat = context ? null : classic(canvas);
  const renderer =
    context && new T.WebGLRenderer({ ...setup, canvas, context });
  if (renderer) {
    renderer.setSize(W, H, false);
    // Only the park casts shadows, and only while it has its picture taken.
    renderer.shadowMap.enabled = true;
  }
  const overlay = document.createElement("canvas");
  overlay.width = W;
  overlay.height = H;
  overlay.className = "trajectory";
  overlay.ariaHidden = "true";
  canvas.after(overlay);
  const ctx = overlay.getContext("2d");
  const park =
    context &&
    (await stadium(
      (canvas.clientWidth || window.innerWidth * 0.94) < 550 ? 2048 : 3072,
    ));
  if (context) await loadCharacter();
  const scene = lightScene();
  const scores = context ? board(scene) : null;
  const behind = new T.PerspectiveCamera(40, W / H, 0.08, 250);
  behind.position.set(0, 2.55, 5.95);
  behind.rotation.x = -0.097;
  const mound = new T.PerspectiveCamera(10.7, W / H, 0.1, 250);
  mound.position.set(-3.6, 3.45, -32);
  mound.lookAt(0, 0.32, 0);
  const reaction = new T.PerspectiveCamera(30, W / H, 0.1, 250);
  reaction.position.set(0, 2.65, -9);
  reaction.lookAt(0, 1.85, -13);
  // One camera from above. It pans and zooms by moving its frame, so a single
  // picture of the park covers every shot.
  const aerial = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  aerial.position.set(0, 96, 10);
  aerial.lookAt(0, 0, -33);
  const foreshorten = 96 / Math.hypot(96, 43);
  const whole = { x: 0, center: -33, height: 86 };
  function frameShot({ x, center, height }) {
    const middle = -(center + 33) * foreshorten;
    aerial.left = x - (height * W) / H / 2;
    aerial.right = x + (height * W) / H / 2;
    aerial.top = middle + height / 2;
    aerial.bottom = middle - height / 2;
    aerial.updateProjectionMatrix();
  }
  const still = { x: 0, center: -23.5, height: 55 };
  // The part of the picture from above that the current shot covers.
  let sky;
  function crop(map) {
    const { left, bottom, width, height } = sky;
    map.offset.set(
      (aerial.left - left) / width,
      (aerial.bottom - bottom) / height,
    );
    map.repeat.set(
      (aerial.right - aerial.left) / width,
      (aerial.top - aerial.bottom) / height,
    );
    return map;
  }
  function fromAbove() {
    const shot = [aerial.left, aerial.right, aerial.top, aerial.bottom];
    frameShot(whole);
    renderer.setSize(2 * W, 2 * H, false);
    const map = picture(aerial, 2);
    renderer.setSize(W, H, false);
    sky = { left: aerial.left, bottom: aerial.bottom };
    sky.width = aerial.right - aerial.left;
    sky.height = aerial.top - aerial.bottom;
    [aerial.left, aerial.right, aerial.top, aerial.bottom] = shot;
    aerial.updateProjectionMatrix();
    return map;
  }
  // Photograph the park from a fixed camera. All moving models render in world space.
  function picture(camera, scale = 1) {
    const fog = park.scene.fog;
    if (camera !== behind) park.scene.fog = null;
    renderer.render(park.scene, camera);
    park.scene.fog = fog;
    const copy = document.createElement("canvas");
    copy.width = W * scale;
    copy.height = H * scale;
    copy.getContext("2d").drawImage(canvas, 0, 0);
    const map = new T.CanvasTexture(copy);
    map.colorSpace = T.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    return map;
  }
  // The crowd cheers in a short loop of pictures, so that the stands cost
  // nothing to draw during play. Idle moments fill in the rest of each loop.
  const reels = [
    [behind, false, 4],
    [mound, false, 4],
    [aerial, false, 2],
    [reaction, true, 4],
    [aerial, true, 2],
  ].map(([camera, wild, length]) => ({ camera, wild, length, frames: [] }));
  let slow = false,
    shots = 0;
  const lengthOf = ({ camera, length }) =>
    slow || reduced.matches || (camera === aerial && phone()) ? 1 : length;
  function shoot(reel) {
    const { camera, wild, frames } = reel;
    const start = performance.now();
    park.pose(frames.length / lengthOf(reel), wild);
    frames.push(camera === aerial ? fromAbove() : picture(camera));
    // The first picture also prepares the shaders. Time the second, and let the
    // crowd stand still on devices that would stutter over the rest.
    if (++shots !== 2) return;
    context.readPixels(
      0,
      0,
      1,
      1,
      context.RGBA,
      context.UNSIGNED_BYTE,
      new Uint8Array(4),
    );
    slow = performance.now() - start > 90;
  }
  function background(camera, wild, idle) {
    const reel =
      reels.find((r) => r.camera === camera && r.wild === wild) ??
      reels.find((r) => r.camera === camera);
    if (!reel.frames.length) shoot(reel);
    else if (idle) {
      const next = [reel, ...reels].find((r) => r.frames.length < lengthOf(r));
      if (next) shoot(next);
    }
    const { frames } = reel;
    const length = lengthOf(reel);
    const beat = Math.floor(now() * (wild ? 8 : 5.5));
    const map = frames[frames.length < length ? 0 : beat % length];
    return camera === aerial ? crop(map) : map;
  }
  const kits = teamColors.map(() => ({
    main: new T.MeshLambertMaterial(),
    dark: new T.MeshLambertMaterial(),
  }));
  // Two teams of one club wear different colors, so the labels come separately.
  function uniforms(names, labels = names) {
    names.forEach((name, side) => {
      const color = clubs[name]?.[1] ?? (side ? "#f04444" : "#00b59f");
      const { main, dark } = kits[side];
      main.color.set(color);
      dark.color.copy(main.color).multiplyScalar(0.38);
      if (!context)
        setKit(side, [
          main.color.clone().lerp(new T.Color(0xffffff), 0.15).getStyle(),
          color,
          dark.color.getStyle(),
        ]);
    });
    if (!context) return;
    scores.rename(labels, names);
    park.dress(names);
    for (const { frames } of reels)
      for (const map of frames.splice(0)) map.dispose();
  }
  function actor(side, bat = false, seed = 0) {
    if (context) return player(scene, side, bat, kits[side], seed);
    return {
      root: {},
      pose(x, z, angle, scale) {
        const [u, v] = project([x, z]);
        ctx.beginPath();
        ctx.arc(u, v, 10 * scale, 0, 2 * Math.PI);
        ctx.fillStyle = teamColors[side];
        ctx.fill();
        ctx.strokeStyle = "#102039";
        ctx.lineWidth = 4;
        ctx.stroke();
      },
    };
  }
  const teams = [0, 1].map((side) => ({
    bat: actor(side, true),
    players: alignment([]).map((_, i) => actor(side, false, i + 1)),
  }));
  const ball = context ? baseball() : null;
  if (ball) scene.add(ball);
  let cam = behind;
  const phone = () => canvas.clientWidth < 550;
  function project([x, z], y = 0) {
    const point = vector(x, y, z).project(cam);
    return [((1 + point.x) * W) / 2, ((1 - point.y) * H) / 2];
  }
  function strikeBox(camera, direction) {
    cam = camera;
    cam.updateMatrixWorld();
    const [left, up] = project([-0.4 * direction, 0], 1.54);
    const [right, down] = project([0.4 * direction, 0], 0.6);
    return { left, up, right, down };
  }
  const plateBox = strikeBox(behind, 1);
  const moundBox = strikeBox(mound, -1);
  const { left, up, right, down } = moundBox;
  const zone = context
    ? {
        left: left / W,
        top: up / H,
        width: (right - left) / W,
        height: (down - up) / H,
      }
    : flatZone;
  function showBall(pos, y, spin, size = 1) {
    const [x, z] = pos;
    const [u, v] = project(pos, y);
    const over = cam.isOrthographicCamera;
    const depth = over
      ? 1
      : -vector(x, y, z).applyMatrix4(cam.matrixWorldInverse).z;
    const focal = (H * cam.projectionMatrix.elements[5]) / 2;
    const r = over
      ? (phone() ? 17 : 12.5) * size
      : cam === mound
        ? 12 - z * 0.55
        : Math.max(7, 104 / depth);
    if (!ball) return drawBaseball(ctx, u, v, r, spin);

    ball.visible = true;
    ball.position.set(x, y, z);
    ball.rotation.set(spin.angle, 0.32, spin.tilt, "ZXY");
    if (over) ball.quaternion.premultiply(cam.quaternion);
    ball.scale.setScalar((r * depth) / focal);
    // Leave the model visible through grid lines, trails and runner markers.
    ctx.save();
    ctx.beginPath();
    ctx.arc(u, v, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.clearRect(u - r - 1, v - r - 1, 2 * r + 2, 2 * r + 2);
    ctx.restore();
    ctx.strokeStyle = over ? "#15223e" : "#582234";
    ctx.lineWidth = over ? 2.2 : 1.6;
    ctx.stroke();
  }
  function showRunner(pos) {
    const [u, v] = project(pos);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(u, v, 19, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // On a walk, the batter and every forced runner take the next base.
  function walk(g, { progress, after }) {
    const { bats, throws } = currentHands(g);
    const side = g.half % 2;
    const scale = phone() ? 1.2 : 1;
    fielders.forEach(([x, z], i) => {
      const angle = Math.atan2(-x, -z);
      teams[1 - side].players[i].pose(x, z, angle, 1.95 * scale, {
        ready: 0.12,
        mirror: i === 7 ? -throws : -1,
      });
    });
    const walked = T.MathUtils.smoothstep(progress, 0, 1);
    ctx.strokeStyle = teamColors[side];
    [g.teams[side][g.order[side]], ...g.bases].forEach((runner, i) => {
      if (!runner) return;
      // Base indices run from the batter's box (-1) to home (3).
      const from = i - 1;
      const base = after.indexOf(runner.id);
      // Only a forced runner crossing home is absent from the new bases.
      const to = base < 0 ? 3 : base;
      const at = (t) => basePath(from + (to - from) * clamp(t));
      const pos = at(walked);
      if (from < 0) pos[0] -= bats * 1.5 * (1 - walked);
      // Blend the heading across each base, keeping it stable at arrival.
      const [ahead, behind] = [at(walked + 0.045), at(walked - 0.045)];
      const angle = Math.atan2(ahead[0] - behind[0], ahead[1] - behind[1]);
      const pace =
        to > from
          ? T.MathUtils.smoothstep(Math.min(walked, 1 - walked), 0, 0.14)
          : 0;
      teams[side].players[i].pose(...pos, angle, 2.05 * scale, {
        ...gait((to - from) * 21.2 * walked, pace * 0.6),
        runner: true,
        ready: 0,
      });
      showRunner(pos);
    });
  }

  // A ball in play, at a moment of its recorded film.
  function replay(g, film, time) {
    const { bats, throws } = currentHands(g);
    const side = g.half % 2,
      defense = teams[1 - side].players;
    const scale = phone() ? 1.2 : 1;
    const batted = film.track[0].path;
    film.fielders.forEach((_, i) => {
      let { pos, angle, pose } = fielderAt(film, i, time);
      if (i === 7 && film.homer) {
        const { x, z } = ballAt(batted, batted.end);
        pose = pitcherReaction(time / batted.end, [x, z]);
        ({ pos, angle } = pose);
      }
      if (i === 7) pose.mirror = -throws;
      defense[i].pose(...pos, angle, 1.95 * scale, pose);
    });
    ctx.strokeStyle = teamColors[side];
    film.runners.forEach((_, i) => {
      const runner = runnerAt(film, i, time);
      if (!runner) return;
      const { pos, angle, pose } = runner;
      // The batter starts from the box, beside the plate.
      if (i === film.runners.length - 1) {
        const away = clamp(1 - Math.hypot(...pos) / 9);
        if (time < 3) pos[0] -= bats * 1.5 * away;
      }
      teams[side].players[i].pose(...pos, angle, 2.05 * scale, pose);
      showRunner(pos);
    });
    const picked = film.track[1]?.t ?? Infinity;
    if (!film.homer) {
      if (time < film.landed[0]) showLanding(batted, film.landed[0], time);
      showBatted(
        batted,
        film.landed,
        Math.min(time, picked),
        1 - clamp((time - picked - 0.35) / 0.4),
      );
    }
    if (!film.homer || time < batted.end) showLive(film, time, defense);
    film.marks.forEach((m) => showCall(m, time - m.t));
  }
  // The ball itself, eased into and out of the glove that has it.
  function showLive(film, time, defense) {
    const ball = ballIn(film, time);
    const glove = (i) => {
      const { mitt } = defense[i];
      return mitt?.visible && mitt.getWorldPosition(vector());
    };
    const spin = fieldSpin(reduced.matches ? 0 : time * 1.6);
    if (ball.held !== undefined) {
      const hand = glove(ball.held);
      const into = T.MathUtils.smoothstep(time - ball.since, 0, 0.1);
      // Shrink a held ball so that it does not hide the fielder.
      const size = 1 - 0.48 * into;
      if (hand) return showBall([hand.x, hand.z], hand.y, spin, size);
      return showBall([ball.x, ball.z], ball.y, spin, size);
    }
    const next = film.track.find((shot) => shot.t > time);
    const point = vector(ball.x, ball.y, ball.z);
    if (next?.held !== undefined && next.t - time < 0.12) {
      const hand = glove(next.held);
      if (hand) point.lerp(hand, 1 - (next.t - time) / 0.12);
    }
    const shot = shotAt(film, time);
    if (shot.thrown && time - shot.t < 0.1) {
      const before = ballIn(film, shot.t - 0.001);
      point.lerp(vector(before.x, 2.3, before.z), 1 - (time - shot.t) / 0.1);
    }
    showTrail((ago) => {
      const { x, y, z } = ballIn(film, Math.max(shot.t, time - ago));
      return [[x, z], y];
    });
    showBall([point.x, point.z], point.y, spin, 1 + 0.03 * point.y);
  }
  // Ring the spot where a fly ball is coming down.
  function showLanding(path, land, time) {
    if (land < 0.9) return;
    const { x, z } = ballAt(path, land);
    const left = clamp(1 - time / land);
    ctx.save();
    ctx.globalAlpha = 0.85 * clamp(time * 4);
    for (const [color, width] of [
      ["#0d0d0d", 7],
      ["#ffe45c", 3.5],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      groundSpot(x, z, 1.1 + 3.6 * left);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffe45c55";
    groundSpot(x, z, 1.1);
    ctx.fill();
    ctx.restore();
  }
  // Umpire's calls, right where they happen.
  function showCall({ type, x, z, base, close }, age) {
    const call =
      type === "out"
        ? ["아웃", "#ff2b40"]
        : type === "error"
          ? ["실책", "#ffb400"]
          : type === "score"
            ? ["득점", "#ffe45c"]
            : type === "reach" && close
              ? ["세이프", "#35d08a"]
              : null;
    if (!call || age < 0 || age > 1.7) return;
    const [bx, bz] = x === undefined ? bags[base] : [x, z];
    const [u, v] = project([bx, bz]);
    const [text, color] = call;
    const size = phone() ? 58 : 38;
    const pop = 1 + 0.7 * (1 - clamp(age / 0.16)) ** 2;
    ctx.save();
    ctx.globalAlpha = clamp(age / 0.06) * clamp((1.7 - age) / 0.3);
    ctx.translate(
      T.MathUtils.clamp(u, 90, W - 90),
      T.MathUtils.clamp(v - 62 - 10 * clamp(age), 50, H - 40),
    );
    ctx.rotate(-0.09);
    ctx.scale(pop, pop);
    ctx.font = size + 'px "Black Han Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + size * 0.9,
      h = size * 1.28;
    const slab = (dx, dy, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + dx, -h / 2 + dy + 5);
      ctx.lineTo(w / 2 + dx + 7, -h / 2 + dy);
      ctx.lineTo(w / 2 + dx, h / 2 + dy - 3);
      ctx.lineTo(-w / 2 + dx - 7, h / 2 + dy);
      ctx.fill();
    };
    slab(5, 6, "#fff");
    slab(0, 0, "#0d0d0d");
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // Draw the way so far, with a mark at each bounce.
  function showBatted(path, landed, until, alpha) {
    if (!alpha) return;
    const bounces = landed.filter((t) => t < until);
    const steps = [...bounces, until];
    for (let t = 0; t < until; t += 0.04) steps.push(t);
    steps.sort((a, b) => a - b);
    ctx.save();
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    for (const t of steps) {
      const { x, y, z } = ballAt(path, t);
      ctx.lineTo(...project([x, z], y));
    }
    for (const [color, width, strength] of [
      ["#0d0d0d", 6, 0.35],
      ["#ffe45c", 3, 0.75],
    ]) {
      ctx.globalAlpha = strength * alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // The later hops of a rolling ball are too small to see.
    bounces.slice(0, 4).forEach((t) => {
      const { x, z } = ballAt(path, t);
      showBounce([x, z], clamp((until - t) / 0.45), alpha);
    });
    ctx.restore();
  }
  // Whole turns keep the seams aligned across catches and relay throws.
  function fieldSpin(turns) {
    return { angle: Math.PI * (0.5 + 2 * turns), tilt: 0.42 };
  }

  // A shadow and a tail, sampled so that they do not depend on the frame rate.
  function showTrail(at) {
    const [u, v] = project(at(0)[0]);
    ctx.fillStyle = "#09203b88";
    ctx.beginPath();
    ctx.ellipse(u, v, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#fff5a7";
    for (let i = 7; i > 0; i--) {
      ctx.globalAlpha = (8 - i) / 9;
      ctx.lineWidth = 10 - i;
      ctx.beginPath();
      ctx.moveTo(...project(...at(i * 0.022)));
      ctx.lineTo(...project(...at((i - 1) * 0.022)));
      ctx.stroke();
    }
    ctx.restore();
  }
  const ballRadius = 0.1;
  // How long a finished pitch stays on screen, and its fade, in seconds.
  const holdTime = 1.6,
    fadeTime = 0.5;
  let lastPitch = null;
  function pitchPath(p, throws) {
    return (u) => [
      p.x * 0.4 * u + lateralPitch(p, throws, u, 0.44 * 1.08, 1),
      1.92 * 1.08 * (1 - u) + (1.07 + p.y * 0.47) * u + verticalPitch(p, u),
      (-13 + releaseZ * 1.08) * (1 - u),
    ];
  }
  // A flat ellipse on the ground, sized in world units.
  function groundSpot(x, z, radius) {
    const [u, v] = project([x, z]);
    const [side] = project([x + radius, z]);
    const [, near] = project([x, z + radius]);
    ctx.beginPath();
    ctx.ellipse(
      u,
      v,
      Math.abs(side - u),
      Math.max(1.5, Math.abs(near - v)),
      0,
      0,
      Math.PI * 2,
    );
  }
  function showPitch(p, throws, u, alpha) {
    const path = pitchPath(p, throws);
    const steps = [];
    for (let s = 0; s < u; s += 0.025) steps.push(s);
    steps.push(u);
    const points = steps.map((s) => {
      const [x, y, z] = path(s);
      const depth = -vector(x, y, z).applyMatrix4(cam.matrixWorldInverse).z;
      return { s, air: project([x, z], y), ground: project([x, z]), depth };
    });
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // The track along the ground shows how high the ball is above it.
    ctx.globalAlpha = 0.3 * alpha;
    ctx.strokeStyle = "#0d0d0d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const { ground } of points) ctx.lineTo(...ground);
    ctx.stroke();
    for (const [color, extra, strength] of [
      ["#0d0d0d", 3, 0.5],
      ["#ffe45c", 0, 0.95],
    ]) {
      ctx.strokeStyle = color;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        ctx.globalAlpha = alpha * strength * (0.4 + 0.6 * (b.s / u));
        ctx.lineWidth = Math.max(4.5, 56 / b.depth) + extra;
        ctx.beginPath();
        ctx.moveTo(...a.air);
        ctx.lineTo(...b.air);
        ctx.stroke();
      }
    }
    const [x, y, z] = path(u);
    ctx.globalAlpha = alpha * (0.6 - 0.12 * Math.min(2, y));
    ctx.fillStyle = "#0d0d0d";
    groundSpot(x, z, ballRadius * (1.1 + 0.25 * y));
    ctx.fill();
    ctx.restore();
  }
  // Mark where a batted ball lands and kick up dust.
  function showBounce([x, z], age, alpha) {
    const spread = 1 - (1 - age) ** 3;
    ctx.globalAlpha = 0.6 * alpha;
    ctx.fillStyle = "#4a2c1c";
    groundSpot(x, z, 0.45);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3.5;
    groundSpot(x, z, 1.1);
    ctx.stroke();
    if (age < 1) {
      ctx.globalAlpha = alpha * (1 - age);
      groundSpot(x, z, 1.1 + 1.6 * spread);
      ctx.stroke();
      ctx.fillStyle = "#f0d3a4";
      for (let i = 0; i < 12; i++) {
        const angle = i * 2.4;
        const far = (0.5 + 0.2 * (i % 4)) * (0.4 + 1.8 * spread);
        const rise = (0.4 + 0.5 * (i % 3)) * Math.sin(Math.PI * age * 0.8);
        const at = [x + Math.cos(angle) * far, z + Math.sin(angle) * far];
        ctx.globalAlpha = alpha * 0.8 * (1 - age);
        ctx.beginPath();
        ctx.arc(...project(at, rise), 4 + 7 * spread, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function pitchView(g, p, t, swing, flight, time, play) {
    const { left, up, right, down } = cam === mound ? moundBox : plateBox;
    const { bats, throws } = currentHands(g);
    const side = g.half % 2;
    alignment(g.bases)
      .slice(0, 8)
      .forEach(([x, z], i) => {
        if (i !== 7) {
          if (cam === behind) return;
          const pose = readyPose(i, time, p ? t : 0);
          teams[1 - side].players[i].pose(
            x,
            z + pose.advance,
            Math.atan2(-x, -z),
            1.16,
            pose,
          );
          return;
        }
        teams[1 - side].players[i].pose(x, z, 0, 1.08, {
          ...windupPose(p ? t : 0),
          breath: Math.sin(time * 2.7),
          mirror: -throws,
        });
      });
    g.bases.forEach((r, i) => {
      if (r)
        teams[side].players[i].pose(...bags[i], 0, 1.16, {
          runner: true,
          ready: 0.32,
          breath: Math.sin(time * 2.9 + i),
        });
    });
    teams[side].bat.pose(-1.15 * bats, 0, 1.53 * bats, 1, {
      swing,
      height: T.MathUtils.clamp((p?.y ?? 0) * 0.47, -0.27, 0.29),
      breath: Math.sin(time * 2.4),
      order: g.order[side],
      mirror: bats,
    });
    if (!flight && !g.over) {
      ctx.fillStyle = "#14243924";
      ctx.fillRect(left, up, right - left, down - up);
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 3 ? "#fffe" : "#fff";
        ctx.lineWidth = i % 3 ? 1.25 : 3;
        const x = left + ((right - left) * i) / 3,
          y = up + ((down - up) * i) / 3;
        ctx.beginPath();
        ctx.moveTo(x, up);
        ctx.lineTo(x, down);
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
      }
    }
    if (p && t >= 0.16) {
      const u = clamp((t - 0.16) / 0.84);
      const spin = pitchSpin(p.type, throws, u + flight, reduced.matches);
      const [x, y, z] = pitchPath(p, throws)(u);
      // Leave the pitch's path up until the bat sends the ball away.
      const alpha = 1 - clamp(flight * 5);
      if (alpha) showPitch(p, throws, u, alpha);
      lastPitch =
        u === 1 && !flight ? { p, throws, half: g.half, time: now() } : null;
      if (play) {
        // Off the bat and out into the field.
        const hit = ballAt(play.film.track[0].path, play.time);
        const off = clamp(play.time / 0.12);
        showBall(
          blend([x, 0], [hit.x, hit.z], off),
          y + (hit.y - y) * off,
          spin,
        );
        return;
      }
      showBall([x + bats * flight * 1.8, z + flight * 3], y + flight * 2, spin);
    } else if (p) lastPitch = null;
    else if (lastPitch && lastPitch.half === g.half) {
      const age = now() - lastPitch.time;
      const alpha = 1 - clamp((age - holdTime) / fadeTime);
      if (alpha) {
        const { p, throws } = lastPitch;
        showPitch(p, throws, 1, alpha);
        // Mark where the ball crossed the plate.
        const [x, y, z] = pitchPath(p, throws)(1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(...project([x, z], y), 11, 0, Math.PI * 2);
        ctx.fillStyle = "#fffdf4";
        ctx.fill();
        ctx.strokeStyle = "#0d0d0d";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  const now = () => performance.now() / 1000;
  let drawn = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // A play is either a film of a ball in play with the time to show, or the
  // progress of a walk. A film opens from the plate or on the pitcher.
  function draw(g, p, t = 0, swing = 0, flight = 0, result = "", play = null) {
    const film = play?.film;
    const closeUp = play?.view === "pitcher";
    const above = play && !play.view;
    cam = above ? aerial : atBat(g) ? behind : mound;
    if (above) frameShot(film ? framing(film, play.time) : still);
    if (closeUp) cam = reaction;
    if (above) lastPitch = null;
    const time = reduced.matches ? 0 : now();
    const camera = above
      ? "overhead"
      : closeUp
        ? "reaction"
        : cam === mound
          ? "mound"
          : "plate";
    if (canvas.dataset.camera !== camera) {
      canvas.dataset.camera = camera;
      canvas.ariaLabel = above
        ? "상공에서 바라본 주루와 수비"
        : closeUp
          ? "홈런에 놀란 투수"
          : cam === mound
            ? "투수 뒤에서 바라본 홈플레이트"
            : "타석에서 바라본 상대 투수";
    }
    if (context) {
      const wild = closeUp || !!film?.homer;
      scene.background = background(cam, wild, !p && !play);
      scores.show(g, result === "홈런" && flight > 0);
    } else {
      ctx.clearRect(0, 0, W, H);
      if (!above) return flat(g, p, t, swing, flight, result, closeUp);
      cam.updateMatrixWorld();
      ctx.fillStyle = "#297b50";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#ca8159";
      ctx.lineWidth = 55;
      ctx.beginPath();
      for (const base of bags) ctx.lineTo(...project(base));
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = "#ffffde";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      for (const base of bags) {
        const [x, y] = project(base);
        ctx.fillRect(x - 10, y - 10, 20, 20);
      }
    }
    if (ball) ball.visible = false;
    for (const team of teams) {
      team.bat.root.visible = false;
      team.players.forEach((a) => (a.root.visible = false));
    }
    if (context) ctx.clearRect(0, 0, W, H);
    if (closeUp) {
      const { path } = film.track[0];
      const { x, z } = ballAt(path, path.end);
      const pose = pitcherReaction(play.time / path.end, [x, z]);
      teams[1 - (g.half % 2)].players[7].pose(...pose.pos, pose.angle, 1.08, {
        ...pose,
        mirror: -currentHands(g).throws,
      });
    } else if (!above) pitchView(g, p, t, swing, flight, time, play);
    else if (film) replay(g, film, play.time);
    else walk(g, play);
    renderer?.render(scene, cam);
    // With reduced motion nothing redraws an idle field, so keep going until
    // each camera has a picture. Otherwise the first hit would wait for one.
    const turn = ++drawn;
    if (context && !p && !play && reels.some(({ frames }) => !frames.length))
      setTimeout(() => turn === drawn && draw(g), 60);
  }
  return { draw, zone, uniforms };
}
