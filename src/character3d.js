import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import model from "../assets/gnm/player.glb?inline";
import { vector } from "./geometry3d.js";

// The body is baked from Google's GNM Body by scripts/build_player.py.
let source;
export async function loadCharacter() {
  const { scene } = await new GLTFLoader().loadAsync(model);
  const pieces = [],
    joints = new Map();
  let skeleton;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o.isSkinnedMesh) {
      pieces.push(o);
      skeleton = o.skeleton;
    } else if (o.isBone)
      joints.set(o.name, {
        position: o.position.clone(),
        rotation: o.quaternion.clone(),
        hollow: o.userData.hollow && vector(...o.userData.hollow),
      });
  });
  source = { pieces, joints, skeleton };
}

const skins = [0xf0bf98, 0xe3a77c, 0xd6966a];
const batterOnly = ["gloves", "helmet", "helmetBrim", "helmetMark", "number"];
const fielderOnly = ["hands", "cap", "capBrim", "capMark"];
const paints = new Map();
function paint(color, vertexColors = false) {
  const key = color + (vertexColors ? "v" : "");
  if (!paints.has(key))
    paints.set(key, new T.MeshLambertMaterial({ color, vertexColors }));
  return paints.get(key);
}

const up = vector(0, 1, 0);
const lateral = vector();
const basis = new T.Matrix4();
// Bones run along +Y with +Z toward the pole, matching the baked rest frames.
export function frame(direction, pole, out = new T.Quaternion()) {
  const y = direction.clone().normalize();
  const z = pole.clone().addScaledVector(y, -pole.dot(y));
  if (z.lengthSq() < 1e-8) z.set(y.z, y.x, y.y).addScaledVector(y, -y.x * y.z);
  z.normalize();
  basis.makeBasis(lateral.crossVectors(y, z), y, z);
  return out.setFromRotationMatrix(basis);
}
// The part of a rotation about its bone, as an angle.
function twist(from, to) {
  const q = from.clone().invert().multiply(to);
  const angle = 2 * Math.atan2(q.y, q.w);
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
const turned = (q, angle) =>
  q.clone().multiply(new T.Quaternion().setFromAxisAngle(up, angle));

export function character(parent, { side, batter, main, dark, seed = 0 }) {
  const { pieces, joints, skeleton } = source;
  const bones = new Map();
  const list = skeleton.bones.map(({ name }) => {
    const bone = new T.Bone();
    bone.name = name;
    parent.add(bone);
    bones.set(name, bone);
    return bone;
  });
  const rig = new T.Skeleton(list, skeleton.boneInverses);
  const materials = {
    Skin: paint(skins[(seed + side) % 3], true),
    Cloth: side ? main : paint(0xfff7e5),
    White: paint(0xfff7e5),
    Main: main,
    Dark: dark,
    Hair: paint([0x17130f, 0x241912, 0x1c1c20][seed % 3]),
    Detail: paint(0xffffff, true),
  };
  // Vary build and face with the model's own identity modes.
  const vary = (k) => Math.sin(seed * k + side * 2.1 + 0.7);
  const build = {
    heavy: 0.3 + 0.5 * vary(2.39),
    faceA: 0.8 * vary(4.1),
    faceB: 0.8 * vary(1.7),
  };
  const faces = [];
  let number;
  for (const piece of pieces) {
    if ((batter ? fielderOnly : batterOnly).includes(piece.name)) continue;
    const m = new T.SkinnedMesh(
      piece.geometry,
      materials[piece.material.name] ?? piece.material,
    );
    m.name = piece.name;
    // Skinned bounds would need recomputing every frame for a handful of actors.
    m.frustumCulled = false;
    m.bind(rig, new T.Matrix4());
    if (piece.morphTargetDictionary) {
      m.morphTargetDictionary = piece.morphTargetDictionary;
      m.morphTargetInfluences = piece.morphTargetInfluences.slice();
      for (const key in build)
        m.morphTargetInfluences[m.morphTargetDictionary[key]] = build[key];
      if (["skin", "hair", "detail"].includes(piece.name)) faces.push(m);
    }
    if (piece.name === "number") number = m;
    parent.add(m);
  }

  const rest = (name) => joints.get(name).position;
  function place(name, position, rotation, stretch = 1) {
    const bone = bones.get(name);
    bone.position.copy(position);
    bone.quaternion.copy(rotation);
    bone.scale.set(1, stretch, 1);
  }
  const lengths = {};
  for (const s of "lr") {
    lengths[s] = {
      clavicle: rest(s + "Clavicle").distanceTo(rest(s + "Arm0")),
      upper: rest(s + "Arm0").distanceTo(rest(s + "Fore0")),
      fore: rest(s + "Fore0").distanceTo(rest(s + "Hand")),
      thigh: rest(s + "Leg0").distanceTo(rest(s + "Shin0")),
      shin: rest(s + "Shin0").distanceTo(rest(s + "Foot")),
    };
    const fore = joints.get(s + "Fore0").rotation;
    const hand = joints.get(s + "Hand");
    lengths[s].wrist = fore.clone().invert().multiply(hand.rotation);
  }
  const pelvis = rest("hips");

  return {
    rest,
    number,
    // The torso turns as one in the game's motion; the spine spreads that turn.
    spine(origin, chest, hips, head) {
      const at = (name) => rest(name).clone().sub(origin);
      place("hips", pelvis, hips);
      for (const [name, share] of [
        ["spineA", 0.3],
        ["spineB", 0.68],
        ["chest", 1],
      ]) {
        const low = rest(name).clone().sub(pelvis).applyQuaternion(hips);
        const position = at(name).applyQuaternion(chest).add(origin);
        position.lerp(low.add(pelvis), 1 - share);
        place(name, position, hips.clone().slerp(chest, share));
      }
      const neck = at("neck").applyQuaternion(chest).add(origin);
      const middle = chest.clone().slerp(head, 0.5);
      place("neck", neck, middle);
      const top = rest("head").clone().sub(rest("neck"));
      place("head", top.applyQuaternion(middle).add(neck), head);
    },
    leg(s, hip, knee, ankle, foot, hips) {
      const thigh = knee.clone().sub(hip),
        shin = ankle.clone().sub(knee);
      const { thigh: a, shin: b } = lengths[s];
      // The knee's hinge follows the bend, falling back on the toes.
      const toes = vector(0, 0, 1).applyQuaternion(foot);
      const pole = thigh.clone().normalize().sub(shin.clone().normalize());
      pole.addScaledVector(toes, 0.08);
      const upper = frame(thigh, pole),
        lower = frame(shin, pole);
      const root = hips.clone().multiply(joints.get(s + "Leg0").rotation);
      const rootAxis = up.clone().applyQuaternion(root);
      root.premultiply(
        new T.Quaternion().setFromUnitVectors(
          rootAxis,
          thigh.clone().normalize(),
        ),
      );
      place(s + "Leg0", hip, root, thigh.length() / a);
      place(s + "Leg1", hip, upper, thigh.length() / a);
      const turn = twist(lower, frame(shin, toes));
      place(s + "Shin0", knee, lower, shin.length() / b);
      place(s + "Shin1", knee, turned(lower, turn * 0.5), shin.length() / b);
      place(s + "Foot", ankle, foot);
    },
    // Orient the closed hand around whatever it holds and find its wrist.
    grip(s, elbow, target, pole, axis) {
      const reach = target.clone().sub(elbow);
      const hand = axis
        ? // Knuckles line up with the handle; the fingers wrap across it.
          frame(reach.addScaledVector(axis, -reach.dot(axis)), axis)
        : frame(reach, pole).multiply(lengths[s].wrist);
      const offset = joints.get(s + "Hand").hollow.clone();
      return { hand, wrist: target.clone().sub(offset.applyQuaternion(hand)) };
    },
    arm(s, shoulder, elbow, wrist, hand, chest, origin) {
      const root = rest(s + "Clavicle")
        .clone()
        .sub(origin)
        .applyQuaternion(chest)
        .add(origin);
      const collar = shoulder.clone().sub(root);
      const back = vector(0, 0, -1).applyQuaternion(chest);
      place(
        s + "Clavicle",
        root,
        frame(collar, back),
        collar.length() / lengths[s].clavicle,
      );
      const upper = elbow.clone().sub(shoulder),
        fore = wrist.clone().sub(elbow);
      const pole = upper
        .clone()
        .normalize()
        .sub(fore.clone().normalize())
        .addScaledVector(back, 0.05);
      const full = frame(upper, pole);
      const loose = chest.clone().multiply(joints.get(s + "Arm0").rotation);
      const axis = up.clone().applyQuaternion(loose);
      loose.premultiply(
        new T.Quaternion().setFromUnitVectors(axis, upper.clone().normalize()),
      );
      const roll = twist(loose, full);
      const flex = frame(fore, pole);
      const neutral = flex.clone().multiply(lengths[s].wrist);
      const turn = T.MathUtils.clamp(twist(neutral, hand), -2.2, 2.2);
      for (let i = 0; i < 3; i++) {
        place(
          s + "Arm" + i,
          shoulder,
          turned(loose, (roll * i) / 2),
          upper.length() / lengths[s].upper,
        );
        place(
          s + "Fore" + i,
          elbow,
          turned(flex, (turn * i) / 2),
          fore.length() / lengths[s].fore,
        );
      }
      place(s + "Hand", wrist, hand);
    },
    express(surprise) {
      for (const m of faces)
        m.morphTargetInfluences[m.morphTargetDictionary.surprise] = surprise;
    },
  };
}
