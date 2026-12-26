import * as T from "three";
import { mesh, parts, texture } from "./geometry3d.js";
import { clubs } from "./league.js";
import { matchup } from "./engine.js";

// The big screen over center field. Its frame is part of the stadium model.
const screen = { x: 0, y: 14.2, z: -69.03, width: 25, height: 8.6 };
const W = 1250,
  H = 430;
const digits = "Anton, sans-serif",
  korean = '"Black Han Sans", sans-serif';
const amber = "#ffc61a",
  red = "#ff2b40",
  ivory = "#fff8e8",
  dim = "#3a3d4d";

function write(ctx, text, x, y, size, color, { font = digits, align, room }) {
  ctx.font = `${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align ?? "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y, room);
}
// A slanted slab, like the game's own menus.
function slab(ctx, x, y, w, h, color, lean = 14) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + lean, y);
  ctx.lineTo(x + w + lean, y);
  ctx.lineTo(x + w - lean, y + h);
  ctx.lineTo(x - lean, y + h);
  ctx.closePath();
  ctx.fill();
  // Keep black slabs apart from the black behind them.
  ctx.strokeStyle = "#ffffff38";
  ctx.lineWidth = 4;
  ctx.stroke();
}

function lineScore(ctx, g, names, colors) {
  const { side, inning, bat, arm } = matchup(g);
  const innings = Math.max(g.innings, g.lines[0].length, g.lines[1].length);
  const team = 268,
    totals = 3 * 84;
  const cell = (W - team - totals - 24) / innings;
  const column = (i) =>
    i < innings
      ? team + 12 + cell * (i + 0.5)
      : W - totals - 6 + 84 * (i - innings + 0.5);
  ctx.fillStyle = "#1b1e2c";
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = "#12141f";
  ctx.fillRect(W - totals - 8, 58, totals + 8, 212);
  write(
    ctx,
    g.over ? "경기 종료" : `${inning}회${side ? "말" : "초"}`,
    134,
    31,
    42,
    amber,
    { font: korean },
  );
  for (let i = 0; i < innings + 3; i++) {
    const head = i < innings ? i + 1 : "RHE"[i - innings];
    write(ctx, head, column(i), 31, 38, i < innings ? "#a9afc4" : amber, {});
  }
  names.forEach((name, row) => {
    const y = 114 + row * 104;
    const batting = !g.over && row === side;
    slab(ctx, 16, y - 45, 232, 90, colors[row], 10);
    write(ctx, name, 128, y + 3, 62, "#fff", { font: korean, room: 190 });
    if (batting) {
      ctx.fillStyle = amber;
      ctx.beginPath();
      ctx.moveTo(256, y - 18);
      ctx.lineTo(256, y + 18);
      ctx.lineTo(278, y);
      ctx.fill();
    }
    for (let i = 0; i < innings; i++) {
      const runs = g.lines[row][i];
      const now = batting && i === inning - 1;
      if (now) {
        ctx.fillStyle = "#ffc61a26";
        ctx.fillRect(column(i) - cell / 2 + 3, y - 46, cell - 6, 92);
      }
      write(
        ctx,
        runs ?? "·",
        column(i),
        y + 2,
        70,
        runs === undefined ? dim : runs ? amber : ivory,
        {},
      );
    }
    [g.runs, g.hits, g.errors].forEach((list, i) =>
      write(
        ctx,
        list[row],
        column(innings + i),
        y + 2,
        74,
        i ? ivory : red,
        {},
      ),
    );
  });

  // Who is up, who is throwing, and the count between them.
  ctx.fillStyle = "#1b1e2c";
  ctx.fillRect(0, 274, W, H - 274);
  const cards = [
    ["타자", bat, side, 26],
    ["투수", arm, 1 - side, 800],
  ];
  for (const [role, card, club, x] of cards) {
    slab(ctx, x, 296, 420, 112, colors[club]);
    ctx.fillStyle = "#0000004d";
    ctx.fillRect(x + 6, 296, 92, 112);
    write(ctx, role, x + 52, 354, 40, "#fff", { font: korean });
    write(ctx, card.name, x + 258, 355, 74, "#fff", {
      font: korean,
      room: 290,
    });
  }
  const counts = [
    ["B", g.balls, 3, "#35d08a"],
    ["S", g.strikes, 2, amber],
    ["O", g.outs, 2, red],
  ];
  counts.forEach(([label, count, most, color], i) => {
    const y = 303 + i * 49;
    write(ctx, label, 524, y, 42, ivory, {});
    for (let k = 0; k < most; k++) {
      ctx.fillStyle = k < count ? color : dim;
      ctx.beginPath();
      ctx.arc(580 + k * 56, y - 1, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function celebrate(ctx, g, names, colors) {
  ctx.fillStyle = colors[matchup(g).side];
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff30";
  for (let i = 0; i < 24; i += 2) {
    const at = (k) => [
      W / 2 + 900 * Math.cos((k * Math.PI) / 12),
      H / 2 + 900 * Math.sin((k * Math.PI) / 12),
    ];
    ctx.beginPath();
    ctx.moveTo(W / 2, H / 2);
    ctx.lineTo(...at(i));
    ctx.lineTo(...at(i + 1));
    ctx.fill();
  }
  slab(ctx, 130, 70, 990, 290, "#0d0d0d", 34);
  write(ctx, "홈런!", W / 2, 226, 270, amber, { font: korean });
}

export function board(scene) {
  let ctx;
  const map = texture(W, H, (c) => (ctx = c));
  const face = mesh(
    scene,
    parts.panel,
    new T.MeshBasicMaterial({ map, fog: false, depthWrite: false }),
    screen.x,
    screen.y,
    screen.z,
    screen.width,
    screen.height,
  );
  // Nothing on the field is ever behind it.
  face.renderOrder = -1;
  let shown,
    names = ["", ""],
    colors = names;
  const show = (g, homer = false) => {
    const { bat, arm } = matchup(g);
    const state = [
      names,
      colors,
      homer,
      g.half,
      g.over,
      g.lines,
      g.runs,
      g.hits,
    ];
    const key = JSON.stringify(
      state.concat(g.errors, g.balls, g.strikes, g.outs, bat.id, arm.id),
    );
    if (key === shown) return;
    shown = key;
    ctx.fillStyle = "#07080d";
    ctx.fillRect(0, 0, W, H);
    (homer ? celebrate : lineScore)(ctx, g, names, colors);
    map.needsUpdate = true;
  };
  // Repaint once the lettering has loaded.
  const sample = "회초말타자투수경기종료홈런";
  for (const font of [digits, korean])
    document.fonts
      .load(`60px ${font}`, sample + "0123456789RHE")
      .then(() => (shown = null))
      .catch(() => {});
  return {
    show,
    rename(labels, wearing) {
      names = [...labels];
      colors = wearing.map(
        (name, side) => clubs[name]?.[1] ?? (side ? "#f04444" : "#00b59f"),
      );
      const text = names.join("");
      document.fonts.load(`60px ${korean}`, text).then(() => (shown = null));
      shown = null;
    },
  };
}
