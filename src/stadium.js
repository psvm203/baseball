import * as T from "three";
import { vector, cube, parts, mesh, texture } from "./geometry3d.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import parkModel from "../assets/blender/park/stadium.glb?inline";
import { bags } from "./diamond.js";
import { banner, front, half, lights, seating, structure } from "./bowl.js";
import { crowd } from "./crowd.js";
import { turf } from "./turf.js";

const models = import.meta.glob("../assets/blender/*.glb", {
  eager: true,
  query: "?inline",
  import: "default",
});
const lettering = '"Black Han Sans", sans-serif';

// Dusk, a little after the lights come on.
function sky(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.34);
  g.addColorStop(0, "#1b2358");
  g.addColorStop(0.36, "#4b3f8f");
  g.addColorStop(0.62, "#a8568f");
  g.addColorStop(0.84, "#f2795f");
  g.addColorStop(1, "#ffb56b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  let seed = 9;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + 0.6 * rand();
    ctx.fillRect(w * rand(), h * 0.14 * rand() ** 1.6, 1.8, 1.8);
  }
  // Long clouds catch the last light from below.
  for (let i = 0; i < 26; i++) {
    const x = w * rand(),
      y = h * (0.05 + 0.22 * rand()),
      long = 60 + 190 * rand();
    ctx.globalAlpha = 0.12 + 0.2 * rand();
    for (const [dy, color] of [
      [0, "#3b2f73"],
      [2.5, "#ff9d86"],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y + dy, long, 3 + 4 * rand(), -0.015, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Hills on the horizon, one with a tower.
  for (const [color, base, tall, phase] of [
    ["#7a4a86", 0.292, 0.05, 1.3],
    ["#4a3670", 0.312, 0.045, 4.1],
  ]) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const u = x / w;
      const ridge =
        Math.sin(u * 9 + phase) * 0.5 + Math.sin(u * 23 + phase * 2) * 0.24;
      ctx.lineTo(x, h * (base - tall * ridge));
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }
}

// The outside of the park: arches, a glazed ramp above them and tall fins.
function arcade(ctx, w, h) {
  ctx.fillStyle = "#4d4157";
  ctx.fillRect(0, 0, w, h);
  const bays = 4,
    bay = w / bays;
  const warm = ctx.createLinearGradient(0, h, 0, h * 0.5);
  warm.addColorStop(0, "#ffdc9c");
  warm.addColorStop(1, "#c9743c");
  for (let i = 0; i < bays; i++) {
    const x = i * bay;
    ctx.fillStyle = "#5f5168";
    ctx.fillRect(x, 0, bay * 0.12, h);
    ctx.fillStyle = "#3c3247";
    ctx.fillRect(x + bay * 0.12, 0, bay * 0.05, h);
    ctx.fillStyle = "#39304a";
    for (let k = 0; k < 6; k++)
      ctx.fillRect(x + bay * (0.24 + 0.12 * k), h * 0.03, bay * 0.05, h * 0.15);
    ctx.fillStyle = "#8f6a55";
    ctx.fillRect(x + bay * 0.22, h * 0.28, bay * 0.72, h * 0.14);
    ctx.fillStyle = "#ffd08a";
    for (let k = 0; k < 4; k++)
      ctx.fillRect(x + bay * (0.24 + 0.18 * k), h * 0.3, bay * 0.13, h * 0.1);
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(x + bay * 0.58, h * 0.68, bay * 0.3, Math.PI, 0);
    ctx.lineTo(x + bay * 0.88, h);
    ctx.lineTo(x + bay * 0.28, h);
    ctx.fill();
  }
  ctx.fillStyle = "#d8052b";
  ctx.fillRect(0, h * 0.205, w, h * 0.028);
  ctx.fillStyle = "#6d5f77";
  ctx.fillRect(0, h * 0.45, w, h * 0.03);
}
function repeating(map) {
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function sign(ctx, w, h, { label, ink, paper, stripe }) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = stripe;
  // Slashes at both ends lean the way the lettering does.
  for (const [x, wide] of [
    [-40, 74],
    [52, 20],
    [w - 34, 80],
    [w - 72, 20],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x + h * 0.3, 0);
    ctx.lineTo(x + h * 0.3 + wide, 0);
    ctx.lineTo(x + wide, h);
    ctx.lineTo(x, h);
    ctx.fill();
  }
  ctx.fillStyle = ink;
  ctx.font = `${h * 0.72}px ${lettering}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.setTransform(1, 0, -0.18, 1, h * 0.09, 0);
  ctx.fillText(label, w / 2, h * 0.53, w - 230);
}
function signage(scene) {
  const panel = (from, to, low, high, look) => {
    const h = 160,
      w = Math.round((h * (to - from)) / (high - low));
    const map = texture(w, h, (ctx) => sign(ctx, w, h, look));
    map.anisotropy = 8;
    mesh(
      scene,
      banner(from, to, low, high),
      new T.MeshBasicMaterial({ map }),
      0,
      0,
      0,
    );
  };
  const crimson = { ink: "#fff8e8", paper: "#c9042a", stripe: "#0f1119" },
    night = { ink: "#ffc61a", paper: "#10131d", stripe: "#ffc61a" },
    ivory = { ink: "#d8052b", paper: "#f3ecdd", stripe: "#d8052b" };
  // Leave the middle of each backdrop plain, where the ball is hardest to see.
  const ads = [
    [10.2, 20.2, { ...crimson, label: "레전드 야구" }],
    [22, 31, { ...night, label: "PLAY BALL" }],
    [32.8, 43.8, { ...ivory, label: "전설이 돌아온다" }],
    [45.6, 53.6, { ...night, label: "SINCE 1982" }],
  ];
  for (const [from, to, look] of ads) {
    panel(from, to, 0.5, 2.75, look);
    panel(2 * half - to, 2 * half - from, 0.5, 2.75, look);
  }
  panel(half - 7.2, half - 2.6, 0.26, 1.02, {
    ...crimson,
    label: "레전드 야구",
  });
  panel(half + 1.3, half + 4.9, 0.26, 1.02, { ...night, label: "PLAY BALL" });

  // The name of the park, over the scoreboard.
  const name = texture(1024, 128, (ctx, w, h) => {
    ctx.font = `104px ${lettering}`;
    ctx.fillStyle = "#fff8e8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.transform(1, 0, -0.2, 1, 14, 0);
    ctx.fillText("레전드 볼파크", w / 2, h * 0.54);
  });
  mesh(
    scene,
    parts.panel,
    new T.MeshBasicMaterial({ map: name, transparent: true, fog: false }),
    0.05,
    20.02,
    -69.02,
    11.2,
    1.4,
  );
}

// Lights for the players, who are drawn over a still picture of the park.
export function lightScene() {
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xfff3e4, 0xd1cdeb, 1.85));
  const sun = new T.DirectionalLight(0xffe7c2, 2.25);
  sun.position.set(-4, 7, 3);
  scene.add(sun);
  return scene;
}
// Floodlights from behind the plate, with the sky filling in.
function parkLights(scene) {
  scene.add(new T.HemisphereLight(0xdfe0ff, 0x8d7a86, 2.05));
  const flood = new T.DirectionalLight(0xfff0d8, 2.35);
  flood.position.set(-34, 74, 26);
  flood.target.position.set(0, 0, -34);
  flood.castShadow = true;
  Object.assign(flood.shadow.camera, {
    left: -92,
    right: 92,
    top: 78,
    bottom: -78,
    near: 10,
    far: 190,
  });
  flood.shadow.mapSize.setScalar(4096);
  flood.shadow.normalBias = 0.06;
  flood.shadow.bias = -0.0006;
  // Nothing in the park moves far enough to redraw them.
  flood.shadow.autoUpdate = false;
  flood.shadow.needsUpdate = true;
  scene.add(flood, flood.target);
}

const ground = (scene, map, x, z, size, y) => {
  const m = mesh(
    scene,
    parts.panel,
    new T.MeshBasicMaterial({ map }),
    x,
    y,
    z,
    size,
    size,
  );
  m.rotation.x = -Math.PI / 2;
  return m;
};
// Copies of one shape, each given its place by a callback.
function copies(scene, geometry, material, list, place) {
  const batch = new T.InstancedMesh(geometry, material, list.length);
  const dummy = new T.Object3D();
  list.forEach((item, i) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.y = item.angle;
    place?.(dummy, item, (color) => batch.setColorAt(i, new T.Color(color)));
    dummy.updateMatrix();
    batch.setMatrixAt(i, dummy.matrix);
  });
  batch.castShadow = batch.receiveShadow = true;
  scene.add(batch);
  return batch;
}

export async function stadium(resolution) {
  await document.fonts
    .load(`90px ${lettering}`, "레전드 야구볼파크설이돌아온다")
    .catch(() => {});
  const scene = new T.Scene();
  parkLights(scene);
  scene.background = texture(1600, 1000, sky);
  scene.fog = new T.FogExp2(0x9a6a92, 0.0036);

  // The whole park, and the infield again in more detail.
  const field = { x: -72, z: -118, size: 144 },
    near = { x: -12, z: -18.4, size: 24 };
  for (const [view, pixels, y] of [
    [field, resolution, 0],
    [near, resolution / 1.5, 0.004],
  ]) {
    const map = texture(pixels, pixels, (ctx, w) => turf(ctx, w, view));
    map.anisotropy = 16;
    const { x, z, size } = view;
    ground(scene, map, x + size / 2, z + size / 2, size, y);
  }
  const shade = ground(scene, null, 0, -46, 170, 0.008);
  shade.material = new T.ShadowMaterial({ color: 0x0b0a22, opacity: 0.34 });
  shade.receiveShadow = true;

  const cream = 0xfff8e1;
  const rubber = new T.MeshLambertMaterial({ color: cream });
  for (const [x, z] of bags.slice(0, 3))
    mesh(scene, cube, rubber, x, 0.075, z, 0.8, 0.14, 0.8).rotation.y =
      Math.PI / 4;
  mesh(
    scene,
    parts.plate,
    new T.MeshBasicMaterial({ color: cream }),
    0,
    0.014,
    0,
  );
  mesh(scene, cube, rubber, 0, 0.08, -13, 0.79, 0.12, 0.25);

  // The stands.
  const painted = new T.MeshLambertMaterial({ vertexColors: true });
  const bowl = mesh(scene, structure(), painted, 0, 0, 0);
  bowl.castShadow = bowl.receiveShadow = true;
  const { glass, ribbon, windows, glow } = lights();
  const lit = (geometry, paint, w, h) => {
    const map = repeating(texture(w, h, paint));
    return mesh(scene, geometry, new T.MeshBasicMaterial({ map }), 0, 0, 0);
  };
  lit(
    glass,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff0cf");
      g.addColorStop(1, "#e39a55");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#2b2c3f";
      for (let i = 0; i < 4; i++) ctx.fillRect((i * w) / 4, 0, 7, h);
      ctx.fillRect(0, h * 0.3, w, 5);
      // Guests at the window.
      ctx.fillStyle = "#4b3140";
      for (const x of [0.08, 0.17, 0.36, 0.6, 0.67, 0.9]) {
        ctx.beginPath();
        ctx.arc(x * w, h * 0.52, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x * w - 12, h * 0.62, 24, h);
      }
    },
    512,
    128,
  );
  const scroll = lit(
    ribbon,
    (ctx, w, h) => {
      ctx.fillStyle = "#0c0d15";
      ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = "middle";
      ctx.font = `${h * 0.74}px ${lettering}`;
      for (const x of [0, w / 2]) {
        ctx.fillStyle = "#e3062c";
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 20 + i * 34, h * 0.14);
          ctx.lineTo(x + 38 + i * 34, h * 0.14);
          ctx.lineTo(x + 56 + i * 34, h * 0.5);
          ctx.lineTo(x + 38 + i * 34, h * 0.86);
          ctx.lineTo(x + 20 + i * 34, h * 0.86);
          ctx.lineTo(x + 38 + i * 34, h * 0.5);
          ctx.fill();
        }
        ctx.fillStyle = x ? "#ffc61a" : "#fff8e8";
        ctx.fillText(
          x ? "최강의 함성" : "레전드 야구",
          x + 190,
          h * 0.54,
          w / 2 - 210,
        );
      }
    },
    1024,
    84,
  );
  lit(windows, arcade, 512, 512);
  mesh(
    scene,
    glow,
    new T.MeshBasicMaterial({ color: 0xff2b40, fog: false }),
    0,
    0,
    0,
  );
  signage(scene);

  // Set pieces from Blender, with occlusion in their vertex colors.
  const loader = new GLTFLoader();
  const { scene: kit } = await loader.loadAsync(parkModel);
  const coats = new Map();
  const bulbs = { Lamp: 0xfffbea, Glow: 0xff2b40 };
  kit.traverse((m) => {
    if (!m.isMesh) return;
    const { name, color } = m.material;
    if (!coats.has(name))
      coats.set(
        name,
        bulbs[name]
          ? new T.MeshBasicMaterial({ color: bulbs[name], fog: false })
          : new T.MeshLambertMaterial({ color, vertexColors: true }),
      );
    m.material = coats.get(name);
    m.castShadow = m.receiveShadow = !bulbs[name];
  });
  const piece = (name) => kit.getObjectByName(name);
  function put(name, { x, y = 0, z, angle = 0 }, tint) {
    const obj = piece(name).clone();
    obj.position.set(x, y, z);
    obj.rotation.y = angle;
    if (tint)
      obj.traverse((m) => {
        if (m.material !== coats.get("Flag")) return;
        m.material = m.material.clone();
        m.material.color.set(tint);
      });
    scene.add(obj);
    return obj;
  }
  put("Scoreboard", { x: 0, z: -69 });
  put("Batter's_eye", { x: 0, z: -67.2 });
  for (const s of [-1, 1]) {
    put("Foul_pole", {
      x: s * 45.05,
      z: -45.05,
      angle: s > 0 ? Math.PI : 0,
    });
    const around = (at) => (s > 0 ? at : 2 * half - at);
    const bench = front(around(101.6), -2.1);
    put("Dugout", bench);
    for (const [at, back] of [
      [16.6, 15.5],
      [40, 20],
      [84, 18.2],
      [112, 18.2],
    ])
      put("Light_tower", front(around(at), back));
  }
  const halo = texture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "#fff6dcb0");
    g.addColorStop(0.3, "#ffe9bb4a");
    g.addColorStop(1, "#ffe9bb00");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  for (const at of [16.6, 40, 2 * half - 40, 2 * half - 16.6]) {
    const { x, z } = front(at, at > 30 && at < 2 * half - 30 ? 20 : 15.5);
    const bloom = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    bloom.position.set(x * 0.985, 17.6, z * 0.985);
    bloom.scale.set(21, 17, 1);
    scene.add(bloom);
  }
  // A flag for each club along the back of the bleachers.
  const pennants = [
    0xea0029, 0x1a1748, 0xc40037, 0x570514, 0xce0e2d, 0x24242c, 0xfc4e00,
    0x074ca1, 0x20447a, 0x315288,
  ];
  pennants.forEach((color, i) => {
    const at = 13.4 + (i % 5) * 2.4;
    const s = i < 5 ? 2 * half - at : at;
    const { x, z } = front(s, 12.1);
    put("Flagpole", { x, y: 9, z }, color);
  });

  const { seats, stairs, doors } = seating();
  const shell = (name) => piece(name).geometry;
  const plastic = new T.MeshLambertMaterial({ vertexColors: true });
  for (const zone of ["outfield", "home", "side"])
    copies(
      scene,
      shell("Seat"),
      plastic,
      seats.filter((seat) => seat.zone === zone),
      (o, { name }, paint) =>
        paint(name.endsWith("Upper") ? 0x4a5a86 : 0x2f5da8),
    );
  copies(
    scene,
    cube,
    new T.MeshLambertMaterial({ color: 0xc9c5c4 }),
    stairs,
    (o, { rise, depth }) => o.scale.set(1.05, rise / 2, depth / 2),
  );
  for (const door of doors) put("Portal", door);

  // Trees on the corner terraces and around the plaza, and the city beyond.
  const load = (kind, look) =>
    Promise.all(
      Object.keys(models)
        .filter((key) => key.includes(kind))
        .sort()
        .map(async (key) => {
          const { scene: root } = await loader.loadAsync(models[key]);
          root.traverse((m) => {
            if (!m.isMesh) return;
            m.material = look(m.material.map);
            m.castShadow = true;
          });
          const bounds = new T.Box3().setFromObject(root);
          const center = bounds.getCenter(vector());
          root.position.sub(vector(center.x, bounds.min.y, center.z));
          const group = new T.Group();
          group.add(root);
          group.userData.height = bounds.max.y - bounds.min.y;
          return group;
        }),
    );
  const [trees, towers] = await Promise.all([
    load("tree", (map) => new T.MeshLambertMaterial({ color: 0x86ad58, map })),
    load(
      "building",
      (map) =>
        new T.MeshLambertMaterial({
          color: 0x56487f,
          map,
          emissive: 0x241a46,
        }),
    ),
  ]);
  let seed = 82;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function stand(model, x, y, z, height, angle) {
    const copy = model.clone();
    copy.position.set(x, y, z);
    copy.rotation.y = angle;
    copy.scale.setScalar(height / model.userData.height);
    scene.add(copy);
  }
  for (let i = -8; i <= 8; i++)
    stand(
      towers[(i + 10) % towers.length],
      i * 11.5 + 3 * rand(),
      0,
      -112 - rand() * 20,
      17 + rand() * 13,
      rand() * 0.6,
    );
  function plant(s, back, y) {
    const tree = trees[Math.floor(rand() * trees.length)];
    const { x, z } = front(s, back);
    stand(tree, x, y, z, 3.4 + 2.4 * rand(), rand() * 6);
  }
  for (let i = 0; i < 6; i++)
    for (const at of [55.2 + i * 2.2, 2 * half - 55.2 - i * 2.2])
      plant(at, 5.5 + 3.4 * rand(), 2.7);
  for (let s = 70; s < 2 * half - 68; s += 5.2)
    plant(s + rand() * 2, 24 + 3 * rand(), 0);

  // The cheer squads on the dugout roofs.
  const squads = [101.6, 2 * half - 101.6].flatMap((s, i) =>
    [-1.7, -0.55, 0.6, 1.75].map((across) => ({
      ...front(s + across, -1.7),
      y: 3.39,
      row: 0,
      zone: "side",
      block: 2 * i,
    })),
  );
  const people = crowd(
    scene,
    [...seats, ...squads],
    kit,
    ({ x, row, name, zone }) =>
      zone === "home" && name === "infield" && row < 5 && Math.abs(x) < 12,
  );
  return {
    scene,
    dress: people.dress,
    // One moment of the loop that the crowd and the ribbon boards play.
    pose(moment, wild) {
      people.pose(moment, wild);
      scroll.material.map.offset.x = moment / 2;
    },
  };
}
