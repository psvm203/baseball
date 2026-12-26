import * as T from "three";
import { clubs } from "./league.js";

// Spectators modeled by scripts/build_stadium.py. Every kind is drawn once for
// all of its wearers, and a shader dresses them and moves them to the beat.
const kinds = ["Sticks", "Arms", "Clap", "Towel", "Drink"];
// How often each kind turns up where people stand and sing, and elsewhere.
const singing = [0.42, 0.24, 0.12, 0.14, 0.08],
  sitting = [0.12, 0.1, 0.42, 0.05, 0.31];
const skins = [0xf4cfae, 0xeab994, 0xdca27b, 0xf7dcc0, 0xc98d66],
  hairs = [0x17120f, 0x241912, 0x1c1c24, 0x3b2418, 0x5a3a26],
  trousers = [0x2b3350, 0x23242c, 0x4a5876, 0x8a8172, 0x55565f],
  casual = [0xe9e4da, 0x8fa3b8, 0x3d4457, 0xd9b56a, 0x9b6f8c, 0x6fa08a];
const worn = ["skin", "shirt", "pants", "hat", "hair", "prop"];

function dressedMaterial(beat) {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, beat);
    shader.vertexShader =
      `uniform float beat;
      uniform float wild;
      attribute vec3 lift;
      attribute vec2 mood;
      ${worn.map((name) => `attribute vec3 ${name};`).join("\n")}
      ` +
      shader.vertexShader
        .replace(
          "#include <color_vertex>",
          `int slot = int(color.g * 8.0 + 0.5);
          vec3 dye = ${worn.map((name, i) => `slot == ${i} ? ${name} : `).join("")}vec3(0.92, 0.89, 0.83);
          vColor = vec4(dye * color.r, 1.0);`,
        )
        .replace(
          "#include <begin_vertex>",
          `float swing = 0.5 - 0.5 * cos(6.2831853 * (beat + mood.x));
          float cheer = mix(mood.y * swing, 0.35 + 0.65 * swing, wild);
          vec3 transformed = position + lift * cheer;
          transformed.y += (0.035 * mood.y + 0.16 * wild) * swing;`,
        );
  };
  return material;
}

export function crowd(scene, seats, models, isNear) {
  let seed = 82;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const beat = { beat: { value: 0 }, wild: { value: 0 } };
  const material = dressedMaterial(beat);
  const groups = new Map();
  for (const seat of seats) {
    // The sections beyond the bases and in the outfield do the singing.
    const loud = seat.zone === "outfield" || Math.abs(seat.x) > 19;
    if (rand() > (loud ? 0.95 : 0.88)) continue;
    let k = 0;
    const shares = loud ? singing : sitting;
    for (let r = rand(); k < 4 && r > shares[k]; k++) r -= shares[k];
    const key = `${kinds[k]}_${isNear(seat) ? "near" : "far"}/${seat.zone}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...seat, loud, standing: k < 2 || k === 3 });
  }
  const matrix = new T.Matrix4(),
    place = new T.Vector3(),
    size = new T.Vector3(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  const batches = [...groups].map(([key, people]) => {
    const { geometry } = models.getObjectByName(key.split("/")[0]);
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const name of ["position", "normal", "color"])
      g.setAttribute(name, geometry.attributes[name]);
    g.setAttribute("lift", geometry.morphAttributes.position[0]);
    const moods = new Float32Array(2 * people.length);
    const batch = new T.InstancedMesh(g, material, people.length);
    batch.receiveShadow = true;
    people.forEach((p, i) => {
      // Look toward the infield rather than straight ahead.
      const home = Math.atan2(-p.x, -17 - p.z);
      const off = Math.atan2(
        Math.sin(home - p.angle),
        Math.cos(home - p.angle),
      );
      const angle = p.angle + 0.6 * off + (rand() - 0.5) * 0.36;
      const back = p.standing ? 0.12 : 0;
      place.set(
        p.x - p.nx * back + (rand() - 0.5) * 0.07,
        p.y,
        p.z - p.nz * back,
      );
      const height = 0.94 + rand() * 0.13;
      size.set(height * (0.96 + rand() * 0.1), height, height);
      turn.setFromAxisAngle(up, angle);
      batch.setMatrixAt(i, matrix.compose(place, turn, size));
      // Neighbors keep the same time, give or take.
      moods[2 * i] = (p.block % 4) / 4 + (rand() - 0.5) * 0.18;
      moods[2 * i + 1] = rand() < (p.loud ? 0.85 : 0.45) ? 1 : 0.12 * rand();
    });
    g.setAttribute("mood", new T.InstancedBufferAttribute(moods, 2));
    for (const name of worn)
      g.setAttribute(
        name,
        new T.InstancedBufferAttribute(new Float32Array(3 * people.length), 3),
      );
    scene.add(batch);
    return { people, geometry: g };
  });

  const color = new T.Color(),
    white = new T.Color(0xf6f1e8);
  // Dress each side of the park for its club, visitors along third base.
  function dress(names) {
    seed = 4711;
    const looks = names.map((name, side) => {
      const main = new T.Color(
        clubs[name]?.[1] ?? (side ? "#f04444" : "#00b59f"),
      );
      const { h, s, l } = main.getHSL({});
      // Dark clubs need some light to read from afar, and navy would turn purple.
      const hue = l < 0.25 && h > 0.6 && h < 0.7 ? 0.605 : h;
      const shade = (from) => new T.Color().setHSL(hue, s, Math.max(l, from));
      return { main, shirt: shade(0.25), prop: shade(s < 0.1 ? 0.9 : 0.58) };
    });
    for (const { people, geometry } of batches) {
      const set = (name, i, c) =>
        color.set(c).toArray(geometry.attributes[name].array, 3 * i);
      people.forEach((p, i) => {
        // The clubs mix behind the plate.
        const right = p.x + (rand() - 0.5) * (p.loud ? 3 : 16) > 0;
        const { main, shirt, prop } = looks[right ? 1 : 0];
        const r = rand();
        const fan = r < (p.loud ? 0.72 : 0.46);
        const plain = r > (p.loud ? 0.9 : 0.72);
        set("skin", i, pick(skins));
        set("hair", i, pick(hairs));
        set("pants", i, pick(trousers));
        color
          .copy(fan ? shirt : plain ? color.set(pick(casual)) : white)
          .multiplyScalar(0.9 + rand() * 0.16)
          .toArray(geometry.attributes.shirt.array, 3 * i);
        set(
          "hat",
          i,
          plain ? pick(casual) : fan && rand() < 0.35 ? white : main,
        );
        set("prop", i, rand() < 0.75 ? prop : white);
      });
      for (const name of worn) geometry.attributes[name].needsUpdate = true;
    }
  }
  return {
    dress,
    // Set the moment to draw, as part of a cycle, and how excited they are.
    pose(moment, wild) {
      beat.beat.value = moment;
      beat.wild.value = wild ? 1 : 0;
    },
  };
}
