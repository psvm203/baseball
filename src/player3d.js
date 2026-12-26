import * as T from "three";
import {
  releaseZ,
  swingPose,
  fieldCurve,
  idleCurve,
  divePose,
  slidePose,
} from "./fielding.js";
import { mesh, texture, parts, sphere, vector } from "./geometry3d.js";
import { character } from "./character3d.js";
const up = vector(0, 1, 0);
// The pivot of the torso's captured rotation.
const waist = vector(0, 0.94, 0);
const materials = new Map();
const { lerp } = T.MathUtils;

// Bend toward a pole perpendicular to the limb, reducing flex as it extends.
function bend(a, b, pole, length) {
  const axis = b.clone().sub(a);
  const half = axis.length() / 2;
  axis.normalize();
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  // Soften the last few degrees of extension to avoid a snapping joint.
  const gap = length ** 2 - half ** 2;
  const flex = Math.sqrt(0.5 * (gap + Math.hypot(gap, 0.005)));
  return a.clone().lerp(b, 0.5).addScaledVector(pole, flex);
}
// Keep an elbow outside the ribs, sliding it out through the nearest side.
function clear(elbow, chest) {
  const local = elbow
    .clone()
    .sub(waist)
    .applyQuaternion(chest.clone().invert());
  const depth = Math.hypot(local.x / 0.27, local.z / 0.24);
  const beside =
    T.MathUtils.smoothstep(local.y, -0.15, 0) *
    (1 - T.MathUtils.smoothstep(local.y, 0.46, 0.62));
  if (depth >= 1 || !beside) return;
  const push = 1 + (1 / Math.max(depth, 0.35) - 1) * beside;
  local.x *= push;
  local.z *= push;
  elbow.copy(local.applyQuaternion(chest).add(waist));
}
const circle = parts.shadow;
const shadow = new T.MeshBasicMaterial({
  color: 0x132435,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
});
function paint(color) {
  if (color.isMaterial) return color;
  if (!materials.has(color))
    materials.set(color, new T.MeshLambertMaterial({ color }));
  return materials.get(color);
}
function segment(m, a, b, r) {
  const delta = b.clone().sub(a);
  m.position.copy(a).lerp(b, 0.5);
  m.scale.set(r, delta.length(), r);
  m.quaternion.setFromUnitVectors(up, delta.normalize());
}
const numbers = new Map();
function jerseyNumber(order, side, mirror) {
  const key = [order, side, mirror].join();
  if (!numbers.has(key)) {
    const map = texture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = side ? "#fff7e5" : "#13304a";
      ctx.font = "900 91px Arial";
      ctx.textAlign = "center";
      // A left-handed hitter is a mirrored model, so flip the print back.
      ctx.translate(w / 2, 81);
      ctx.scale(mirror, 1);
      ctx.fillText(String(order + 1).padStart(2, "0"), 0, 0);
    });
    map.flipY = false;
    numbers.set(
      key,
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    );
  }
  return numbers.get(key);
}
const turnY = (angle) => new T.Quaternion().setFromAxisAngle(up, angle);
// Local forward is +Z. The hitter faces the pitcher with the left shoulder.
export function player(scene, side, batter, { main, dark }, seed = 0) {
  const root = new T.Group();
  scene.add(root);
  const body = new T.Group();
  root.add(body);
  const model = character(body, { side, batter, main, dark, seed });
  const part = (geo, color, parent = body, ...args) =>
    mesh(parent, geo, paint(color), ...args);
  const shade = mesh(root, circle, shadow, 0.05, 0.025, 0.04, 0.48, 0.29);
  shade.rotation.x = -Math.PI / 2;
  const torso = new T.Euler(),
    head = new T.Euler();
  let bat;
  if (batter) {
    bat = part(parts.bat, 0xefae64);
    bat.name = "bat";
  }
  const mitt = new T.Group();
  if (!batter) {
    body.add(mitt);
    mitt.scale.setScalar(0.8);
    part(parts.mitt, 0x713719, mitt, 0, 0, 0, 0.178, 0.19, 0.115);
    for (let i = -1; i <= 1; i++)
      part(
        sphere,
        0xb96631,
        mitt,
        i * 0.085,
        0.075,
        0.044,
        0.065,
        0.15,
        0.075,
      ).rotation.z = -i * 0.23;
    part(
      sphere,
      0xbb6934,
      mitt,
      0.135,
      -0.02,
      0.068,
      0.068,
      0.13,
      0.07,
    ).rotation.z = -0.58;
  }
  function pose(
    x,
    z,
    angle,
    scale,
    {
      swing = 0,
      stride = 0,
      wind = 0,
      pitching = false,
      rig,
      drive = 0,
      lean = 0,
      arc = 0,
      tuck = 0,
      recover = 0,
      resetStep = 0,
      sideLook = 0,
      rock = 0,
      coil = 0,
      plant = 0,
      gather = 0,
      overhead = 0,
      cock = 0,
      follow = 0,
      lift: legLift = 0,
      run = 0,
      phase = 0,
      runner = false,
      breath = 0,
      height = 0,
      order = 0,
      dive = 0,
      rise = 0,
      slide = 0,
      lead = 1,
      ready = 0,
      sway = 0,
      step = 0,
      scoop = 0,
      glove = 0,
      surprise = 0,
      lookUp = 0,
      mirror = 1,
    } = {},
  ) {
    breath = idleCurve("breath", breath);
    ready = fieldCurve("ready", ready);
    const skid = slide ? slidePose(slide) : null;
    const jump = dive ? divePose(dive, rise) : null;
    glove = fieldCurve("glove", glove);
    surprise = fieldCurve("surprise", surprise);
    lookUp = fieldCurve("lookUp", lookUp);
    root.visible = true;
    root.position.set(x, 0, z);
    root.scale.setScalar(scale);
    root.scale.x *= mirror;
    root.rotation.y = angle;
    const { turn, finish, load, sweep } = swingPose(swing);
    const shift =
      sway +
      (pitching ? 0.085 : 0.13) * legLift +
      0.075 * rock +
      (batter ? 0.1 * turn - 0.055 * load : 0);
    const crouch =
      ready * 0.17 +
      0.21 * scoop +
      0.05 * run +
      0.12 * plant +
      (batter ? 0.065 + 0.045 * load : 0);
    const bounce = (0.045 + 0.025 * run) * stride ** 2;
    const pitch = (jump ?? skid)?.pitch ?? 0;
    // A slide settles onto the folded leg.
    body.rotation.set(pitch, 0, skid ? lead * skid.roll : 0);
    shade.scale.y = 0.29 + 0.5 * Math.abs(Math.sin(pitch));
    model.express(surprise);
    body.position.set(shift, bounce - crouch, drive);
    if (jump) {
      // Pitch forward about the hips, which stay above the root.
      body.position.y += jump.hip - 0.82 * Math.cos(pitch);
      body.position.z -= 0.82 * Math.sin(pitch);
    } else if (skid) {
      const hips = vector(0, 0.82, 0).applyEuler(body.rotation);
      body.position.set(
        shift - hips.x,
        body.position.y + skid.hip - hips.y,
        -hips.z,
      );
    }
    // Slides are posed against the ground, not the tilted body.
    const level = body.quaternion.clone().invert();
    const toward = (x, y, z) => vector(x, y, z).applyQuaternion(level);
    const ground = (x, y, z) =>
      vector(x, y, z).sub(body.position).applyQuaternion(level);
    torso.x =
      0.42 * ready +
      0.5 * scoop +
      ((jump ?? skid)?.arch ?? 0) +
      0.23 * run * (1 - (jump?.trail ?? 0)) -
      0.3 * surprise +
      (pitching ? lean : 0.36 * follow) +
      breath * 0.018 +
      (batter ? 0.12 + 0.1 * load - 0.1 * finish : 0);
    torso.y = batter
      ? -0.32 - 0.12 * load + turn * 1.57
      : pitching
        ? rig.clavicle
        : 0.95 * legLift +
          0.65 * cock -
          0.48 * wind +
          0.58 * follow +
          0.19 * stride;
    head.x =
      -torso.x * (0.81 - 0.3 * scoop) -
      0.5 * lookUp -
      (skid ? 0.72 : 0.46) * pitch +
      (batter ? 0.1 : 0);
    head.y = batter
      ? 1.22 - torso.y
      : -torso.y * (pitching ? 1 - sideLook : 0.8);
    // Open the hips ahead of the shoulders as the lead foot lands.
    const hips = turnY(
      pitching
        ? rig.hipjoint
        : batter
          ? 0.45 * torso.y
          : // The pelvis follows the leading leg against the shoulders.
            0.3 * torso.y - 0.24 * stride * run,
    );
    const chest = new T.Quaternion().setFromEuler(torso);
    const gaze = chest.clone().multiply(new T.Quaternion().setFromEuler(head));
    model.spine(waist, chest, hips, gaze);
    mitt.visible = !runner;
    if (model.number) model.number.material = jerseyNumber(order, side, mirror);
    for (const s of [-1, 1]) {
      const name = s < 0 ? "r" : "l";
      const hip = model
        .rest(name + "Leg0")
        .clone()
        .applyQuaternion(hips);
      // The heel tucks up behind the hips before the knee drives through.
      const split = run * s * Math.sin(phase);
      const lift = run * Math.max(0, s * Math.cos(phase)) * (1 - 0.4 * split);
      const foot = vector(
        s * (batter ? 0.35 : 0.215 + ready * 0.11 - 0.085 * run) - shift,
        0.088 +
          crouch -
          bounce * (1 - run) +
          lift * 0.33 +
          0.1 * split * split +
          (s < 0 ? step * 0.14 + 0.49 * legLift : 0) +
          (batter ? (s > 0 ? load * 0.13 : turn * 0.055) : 0),
        stride * s * (0.36 + 0.06 * run) -
          0.13 * lift +
          scoop * s * 0.1 +
          (s < 0 ? wind * 0.36 + cock * 0.2 + follow * 0.36 : -follow * 0.15) +
          (batter ? s * 0.07 : 0),
      );
      if (pitching) {
        // World-space foot targets keep the pivot foot fixed during the stride.
        if (s < 0) {
          foot.x += 0.11 * (1 - plant) + 0.32 * legLift;
          foot.y += 0.1 * legLift + 0.16 * resetStep;
          foot.z = 0.22 - 0.06 * legLift + 0.76 * plant - drive;
        } else {
          foot.y += 0.37 * follow;
          foot.x -= 0.11;
          foot.z = -0.15 + 0.48 * follow - drive;
        }
      }
      const pole = vector(s * 0.35 + coil, legLift, 1);
      const leads = s === lead;
      if (skid) {
        // One leg reaches for the bag with the other folded under it.
        foot.lerp(
          leads
            ? ground(0.09 * s, skid.lift, skid.reach)
            : ground(
                s * lerp(0.12, -0.07, skid.lie),
                lerp(0.09, 0.075, skid.lie),
                skid.tuck,
              ),
          skid.hold,
        );
        pole.lerp(
          leads
            ? toward(0.12 * s, 1, 0.35)
            : toward(
                s * lerp(0.35, 1, skid.lie),
                0.15,
                lerp(1, 0.55, skid.lie),
              ),
          skid.hold,
        );
      } else if (jump) {
        // Trail the legs, letting the heels swing up as the chest lands.
        const kick = jump.kick * (s < 0 ? 1 : 0.62);
        foot.lerp(
          vector(s * 0.15, 0.1 + 0.3 * kick, -0.05 - 0.56 * kick),
          jump.trail,
        );
        const height =
          foot.clone().applyEuler(body.rotation).y + body.position.y;
        const sole = 0.088 + 0.02 * jump.trail;
        if (height < sole)
          foot.addScaledVector(
            vector(0, Math.cos(pitch), -Math.sin(pitch)),
            sole - height,
          );
      }
      const joint = bend(hip, foot, pole, 0.42);
      const shoe = new T.Euler(
        lift * 0.55 +
          split * split * (split < 0 ? 0.7 : -0.25) +
          1.1 * (jump?.trail ?? 0) +
          (pitching ? (s < 0 ? legLift * 0.64 : follow * 0.95) : 0),
        pitching
          ? s < 0
            ? 1.05 * (1 - plant)
            : 1.32 - follow
          : batter
            ? s * 0.24 + turn * (s < 0 ? 1.1 : 0.34)
            : s * 0.12,
        0,
      );
      model.leg(
        name,
        hip,
        joint,
        foot,
        skid
          ? new T.Quaternion()
              .setFromEuler(shoe)
              .slerp(
                level
                  .clone()
                  .multiply(
                    new T.Quaternion().setFromEuler(
                      leads
                        ? new T.Euler(-1.05 * skid.lie, 0.12 * s, 0)
                        : new T.Euler(0, -1.75 * s * skid.lie, 0),
                    ),
                  ),
                skid.hold,
              )
          : new T.Quaternion().setFromEuler(shoe),
        hips,
      );
    }
    let grip, axis;
    if (bat) {
      grip = vector(
        -0.39 - 0.06 * load + 0.44 * sweep + 0.36 * finish,
        1.54 - (0.44 - height) * sweep + (0.55 - height) * finish,
        0.36 + 0.24 * sweep - 0.56 * finish,
      );
      const yaw = -2.14 * (1 - sweep) + 2.53 * finish;
      const tilt = 1.08 * (1 - sweep) + 0.46 * finish;
      axis = vector(
        Math.sin(yaw) * Math.cos(tilt),
        Math.sin(tilt),
        Math.cos(yaw) * Math.cos(tilt),
      );
      segment(
        bat,
        grip.clone().addScaledVector(axis, -0.19),
        grip.clone().addScaledVector(axis, 1.12),
        1,
      );
    }
    for (const s of [-1, 1]) {
      const name = s < 0 ? "r" : "l";
      const a = model
        .rest(name + "Arm0")
        .clone()
        .sub(waist)
        .applyEuler(torso)
        .add(waist);
      if (jump && s < 0) a.y += 0.07 * jump.reach;
      const b = batter
        ? grip.clone().addScaledVector(axis, -0.06 - 0.046 * s)
        : vector(
            s * (0.3 + wind * 0.14 + surprise * 0.29) -
              (s > 0 ? follow * 0.52 : glove * 0.12) -
              s * run * (0.03 - 0.07 * s * stride),
            0.98 +
              run * 0.21 -
              stride * s * (0.13 + 0.06 * run) +
              (s === 1 ? wind * 0.94 + follow * 0.09 : wind * 0.18) -
              ready * (s < 0 ? 0.36 : 0.16) +
              (s < 0 ? glove * 0.92 : 0) +
              surprise * (s < 0 ? 0.86 : 0.57),
            0.23 -
              stride * s * 0.38 +
              ready * 0.37 +
              (s > 0
                ? follow * 0.45 + wind * follow * 0.97
                : wind * 0.17 + glove * 0.16),
          );
      let capturedElbow;
      const returning = s < 0 ? tuck : recover;
      if (skid) {
        // Both arms fly up for balance. Then the hand on the folded side drops
        // behind the hips to hold the runner up.
        if (s === lead) b.lerp(ground(s * 0.5, 1.02, -0.02), skid.fling);
        else
          b.lerp(ground(s * 0.56, 0.98, -0.6), skid.fling).lerp(
            ground(s * 0.4, 0.07, -0.6),
            skid.prop,
          );
      } else if (jump) {
        const reach = (x, y, z) =>
          vector(x, y, z).sub(waist).applyEuler(torso).add(waist);
        if (s < 0) {
          // Swing the glove up past the chest, not through it.
          b.lerp(
            reach(-0.18, 1.5 + 0.6 * jump.reach, 0.5 - 0.22 * jump.reach),
            T.MathUtils.smoothstep(jump.reach, 0, 0.6),
          ).lerp(reach(-0.26, 2.08, -0.02), jump.show);
        } else {
          b.lerp(reach(0.52, 1.2, -0.12), jump.trail).lerp(
            reach(0.42, 1.42, 0.24),
            jump.brace,
          );
          // The free hand rests on the grass rather than under it.
          const height =
            b.clone().applyEuler(body.rotation).y + body.position.y;
          if (jump.brace && height < 0.07)
            b.addScaledVector(
              vector(0, Math.cos(pitch), -Math.sin(pitch)),
              0.07 - height,
            );
        }
      } else if (pitching) {
        // Preserve the captured elbow path with the character's limb lengths.
        const side = s > 0 ? "r" : "l";
        const bone = (name, length) =>
          vector(
            rig[side + name + "X"],
            rig[side + name + "Y"],
            rig[side + name + "Z"],
          ).setLength(length);
        capturedElbow = a.clone().add(bone("humerus", 0.31));
        b.copy(capturedElbow).add(bone("wrist", 0.37));
        if (s > 0 && wind) {
          // Pass through the ball's launch point without stopping the wrist.
          const correction = vector(
            0.44 - 0.16 * arc,
            1.92 - 0.52 * Math.max(0, arc),
            releaseZ + arc,
          )
            .sub(body.position)
            .sub(b);
          b.addScaledVector(correction, wind);
          capturedElbow.addScaledVector(correction, 0.5 * wind);
        }
        // Clear the short torso when the glove tucks and the arm returns.
        b.lerp(
          vector(s * 0.23, 0.28, 0.41)
            .applyEuler(torso)
            .add(waist),
          returning,
        );
        b.lerp(
          vector(
            s * 0.06 - 0.08,
            1.4 + 0.15 * overhead - 0.06 * rock,
            0.45,
          ).applyAxisAngle(up, torso.y),
          gather,
        );
      } else if (gather) {
        b.lerp(
          vector(s * 0.075, 1.38 + 0.71 * overhead, 0.43 - 0.14 * overhead),
          gather,
        );
      }
      if (scoop)
        // The glove brushes the ground with the bare hand ready beside it.
        b.lerp(
          vector(s < 0 ? -0.05 : 0.17, (s < 0 ? 0.24 : 0.34) + crouch, 0.56),
          scoop * (1 - gather),
        );
      if (!pitching && cock) {
        b.lerp(
          s > 0 ? vector(0.58, 1.77, -0.48) : vector(-0.34, 1.49, 0.76),
          cock,
        );
      }
      const pole = vector(
        s * (0.85 - 0.4 * run),
        -0.82,
        batter ? -0.25 : -1.12,
      );
      // An outstretched arm bends sideways instead of over the head.
      if (jump) pole.lerp(vector(s, -0.3, 0.1), jump.trail);
      if (pitching || batter) pole.applyAxisAngle(up, torso.y);
      // The shoulder girdle rises with the arm.
      a.y += 0.05 * T.MathUtils.clamp((b.y - a.y) / 0.45, 0, 1);
      const carry = capturedElbow ? (1 - gather) * (1 - returning) : 0;
      const reach = bend(a, b, pole.clone(), 0.35);
      if (carry) reach.lerp(capturedElbow, carry);
      const { hand, wrist } = model.grip(name, reach, b, pole, axis);
      const joint = bend(a, wrist, pole, 0.3);
      if (carry) joint.lerp(capturedElbow, carry);
      clear(joint, chest);
      model.arm(name, a, joint, wrist, hand, chest, waist);
      if (!batter && s < 0) {
        mitt.position.copy(b);
        mitt.rotation.set(
          -0.45 * ready + 0.45 * glove - 0.5 * scoop,
          0.33 + (pitching ? torso.y * gather : 0),
          0.36 - 0.55 * Math.max(glove, jump?.reach ?? 0),
        );
      }
    }
  }
  return { root, pose, mitt };
}
