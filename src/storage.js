import { edition } from "./league.js";
import { drills, maxLevel } from "./abilities.js";
import { parallelSteps } from "./parallel.js";
import { clubs, deck, positions } from "./deck.js";
import { playPending } from "./engine.js";
import {
  advancePostseason,
  career,
  gamesPerRival,
  missions,
  simulateMatch,
  simulateRound,
} from "./career.js";
import { wallet } from "./scout.js";

const baseKey = edition.toLowerCase() + "-v1";
const activeKey = baseKey + "-active";
const slots = [1, 2, 3, 4, 5];
const slotKey = (id) => (id === 1 ? baseKey : baseKey + "-slot-" + id);
const conflict =
  "다른 탭에서 기록이 변경됐습니다. 현재 플레이를 백업하고 새로고침하세요.";
export const defaults = ["레전드", "올스타"];
const count = (v, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max;
const pair = (v, check) =>
  Array.isArray(v) && v.length === 2 && v.every((x) => check(x));
function check(valid) {
  if (!valid) throw Error("저장 데이터의 형식이나 선수 정보를 확인해 주세요.");
}

export function restoreGame(g, players) {
  const pool = new Map(players.map((p) => [p.role + p.id, p]));
  function restore(c, role) {
    const card = pool.get(c?.role + c?.id);
    check(card && card.role === role);
    return card;
  }
  check(
    typeof g.over === "boolean" &&
      [3, 6, 9].includes(g.innings) &&
      count(g.half, 2 * g.innings + 5),
  );
  check(
    count(g.balls, 3) && count(g.strikes, 2) && count(g.outs, g.over ? 3 : 2),
  );
  check(
    pair(g.order, (n) => count(n, 8)) &&
      pair(
        g.lines,
        (line) => Array.isArray(line) && line.every((n) => count(n)),
      ),
  );
  for (let side = 0; side < 2; side++)
    check(g.lines[side].length === Math.floor((g.half + 2 - side) / 2));
  g.errors ??= [0, 0];
  for (const stat of ["errors", "runs", "hits", "pitches"])
    check(pair(g[stat], count));
  check(pair(g.teams, (t) => Array.isArray(t) && [10, 18].includes(t.length)));
  g.teams = g.teams.map((team) => {
    const restored = team.map((c, i) => {
      const player = restore(c, i < 9 ? "H" : "P");
      return positions.includes(c.slot) ? { ...player, slot: c.slot } : player;
    });
    return team.length === 10 ? deck(players, null, restored) : restored;
  });
  check(Array.isArray(g.bases) && g.bases.length === 3);
  g.bases = g.bases.map((c) => (c == null ? null : restore(c, "H")));
  g.relief ??= [[], []];
  check(pair(g.relief, (staff) => Array.isArray(staff) && staff.length <= 4));
  g.relief.forEach((staff, side) => {
    check(new Set(staff.map((r) => r.slot)).size === staff.length);
    for (const r of staff)
      check(
        [14, 15, 16, 17].includes(r.slot) && count(r.start, g.pitches[side]),
      );
  });
  check(Array.isArray(g.log));
  for (const e of g.log) {
    check(
      e &&
        count(e.side, 1) &&
        count(e.inning, 12) &&
        typeof e.name === "string" &&
        typeof e.result === "string",
    );
  }
  if (g.finalRound)
    check(
      count(g.finalRound.season) &&
        count(g.finalRound.index) &&
        (g.finalRound.stage == null || count(g.finalRound.stage, 3)),
    );
  if (g.training) {
    check(
      ["contact", "power", "pitch"].every((k) =>
        count(g.training[k], maxLevel),
      ),
    );
    for (const [key] of drills)
      if (key in g.training) check(count(g.training[key], maxLevel));
  }
  if (g.parallels != null)
    check(
      typeof g.parallels === "object" &&
        Object.entries(g.parallels).every(
          ([key, level]) =>
            /^[HP]\d+$/.test(key) && count(level, parallelSteps.length),
        ),
    );
  if (g.rivalLevel != null) check(count(g.rivalLevel, maxLevel));
  if (g.report)
    check(
      count(g.report.points) &&
        count(g.report.xp ?? 0) &&
        (!g.report.season || count(g.report.season)),
    );
  if (g.reward != null) check(g.over && count(g.reward, 2));
  delete g.infieldIn;
  for (const event of g.log.concat(g.pending ?? [])) {
    if (event.result === "헛스윙") event.result = "스트라이크";
  }
  if (g.pending) {
    check(
      Object.keys(g.pending).every((k) =>
        ["outcome", "pitch", "swung", "location"].includes(k),
      ),
    );
    check(!g.over && typeof g.pending.outcome === "string");
    playPending(g);
  }
  return g;
}

function canonical(value) {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

export function decode(raw, players, book, strict = false) {
  const saved = JSON.parse(raw, (k, v) => {
    check(!["__proto__", "constructor", "prototype"].includes(k));
    if (typeof v === "string") check(!/[<>]/.test(v));
    return v;
  });
  check(
    saved &&
      typeof saved === "object" &&
      (saved.g || saved.account || saved.progress),
  );
  for (const levels of [saved.progress?.levels, saved.g?.training]) {
    if (levels && Object.hasOwn(levels, "velocity")) {
      levels.break ??= levels.velocity;
      delete levels.velocity;
    }
  }
  const names = saved.names ?? defaults;
  check(
    pair(names, (n) => typeof n === "string" && Object.hasOwn(clubs, n)) ||
      (pair(names, (n) => typeof n === "string") &&
        names.every((n, i) => n === defaults[i])),
  );
  // Old seasons stored one score pair per rival. Keep completed playoffs intact.
  for (const league of Object.values(saved.progress?.leagues ?? {})) {
    const results = league?.results;
    if (!results || typeof results !== "object") continue;
    const rivals = Object.keys(results);
    if (
      !rivals.every(
        (n) => Array.isArray(results[n]) && typeof results[n][0] === "number",
      )
    )
      continue;
    for (const n of rivals) results[n] = [results[n]];
    if (rivals.length === Object.keys(clubs).length - 1)
      league.legacyComplete = true;
  }
  // Backfill games only for saves that predate the league table.
  for (const [name, league] of Object.entries(saved.progress?.leagues ?? {})) {
    if (!Object.hasOwn(clubs, name) || !league?.results || league.otherGames)
      continue;
    const rivals = Object.keys(league.results);
    if (!rivals.length) continue;
    league.otherGames = {};
    const innings = [3, 6, 9].includes(saved.g?.innings) ? saved.g.innings : 3;
    for (const rival of rivals) {
      const scores = league.results[rival];
      if (
        name === rival ||
        !Object.hasOwn(clubs, rival) ||
        !Array.isArray(scores) ||
        scores.length > gamesPerRival ||
        !scores.every((score) => pair(score, (n) => count(n)))
      )
        continue;
      league.otherGames[rival] = scores.map((_, round) =>
        simulateRound(name, rival, round, (a, b) =>
          simulateMatch(players, a, b, innings),
        ),
      );
    }
    if (
      Array.isArray(league.series) ||
      (name === names[0] && saved.g?.finalRound)
    ) {
      const diff = (n) =>
        league.results[n].reduce((sum, [a, b]) => sum + a - b, 0);
      league.previousFinalist =
        saved.g?.finalRound && name === names[0]
          ? names[1]
          : Object.keys(clubs)
              .filter((n) => league.otherGames[n])
              .sort((a, b) => diff(a) - diff(b))[0];
      league.series ??= [];
    }
  }
  const state = {
    names,
    account: wallet(saved.account, book),
    progress: career(saved.progress),
    sound: saved.sound === true,
  };
  if (saved.g != null) state.g = restoreGame(saved.g, players);
  if (strict) {
    check(Array.isArray(saved.names));
    if (state.g) {
      const g = state.g;
      check(g.teams.every((t) => t.length === 18));
      check(g.over || (!g.reward && !g.report));
    }
    check(typeof saved.sound === "boolean");
    check(Array.isArray(saved.progress?.claimed));
    // Ignore fields and missions the game no longer uses.
    for (const key of Object.keys(saved.progress))
      if (!Object.hasOwn(state.progress, key)) delete saved.progress[key];
    // Original backups only trained contact, power and pitch.
    for (const key of ["defense", "running", "control", "break", "stamina"])
      if (!Object.hasOwn(saved.progress.levels, key))
        saved.progress.levels[key] = 0;
    // Backups made before programs lack these fields.
    const added = {
      xp: 0,
      tiers: 0,
    };
    for (const [key, value] of Object.entries(added))
      if (!Object.hasOwn(saved.progress, key)) saved.progress[key] = value;
    if (saved.account) saved.account.pxp ??= {};
    saved.progress.claimed = saved.progress.claimed
      .filter((key) => missions.some(([id]) => id === key))
      .sort();
    state.progress.claimed.sort();
    for (const k of ["account", "progress"])
      check(canonical(saved[k]) === canonical(state[k]));
  }
  for (const [name, league] of Object.entries(state.progress.leagues)) {
    // Keep an existing final and its score. A title already awarded stays settled.
    if (
      !league.postseason &&
      name === names[0] &&
      state.g?.finalRound &&
      state.g.finalRound.stage == null
    ) {
      league.series ??= [];
      league.previousFinalist = names[1];
    }
    if (league.series && league.legacyFinished == null) {
      league.legacyFinished = [0, 1].some(
        (i) =>
          league.series.filter((score) => score[i] > score[1 - i]).length >= 2,
      );
    }
    advancePostseason(state.progress, name, (a, b) =>
      simulateMatch(players, a, b, state.g?.innings ?? 3),
    );
  }
  return state;
}

export function encodeBackup(state) {
  return JSON.stringify({
    format: edition,
    version: 1,
    created: new Date().toISOString(),
    state,
  });
}
export function readBackup(text, players, book) {
  const file = JSON.parse(text);
  if (file?.format !== edition || file.version !== 1)
    throw Error("지원하지 않는 백업 파일입니다.");
  return decode(JSON.stringify(file.state), players, book, true);
}

export function storageSession(store, players, book) {
  let active = 1;
  let key = baseKey;
  let latest = null;
  let warning = "";
  function load() {
    try {
      const target = store();
      const id = Number(target.getItem(activeKey));
      active = slots.includes(id) ? id : 1;
      key = slotKey(active);
      latest = target.getItem(key);
      return latest === null ? null : decode(latest, players, book);
    } catch {
      warning =
        "저장 기록을 읽지 못해 자동 저장이 중단됐습니다. 메인에서 백업을 확인하세요.";
      return null;
    }
  }
  function list() {
    const target = store();
    return slots.map((id) => {
      const raw = target.getItem(slotKey(id));
      const slot = { id, raw };
      if (raw !== null) {
        try {
          slot.state = decode(raw, players, book);
        } catch {
          slot.damaged = true;
        }
      }
      return slot;
    });
  }
  function manage({ id, raw }, action) {
    if (!slots.includes(id)) return "잘못된 저장 슬롯입니다.";
    try {
      const target = store();
      const name = slotKey(id);
      if (target.getItem(name) !== raw || (id === active && latest !== raw))
        return conflict;
      if (action === "delete") {
        target.removeItem(name + "-before-import");
        target.removeItem(name + "-unreadable");
        target.removeItem(name);
      } else {
        if (raw === null) {
          const fresh = {
            names: defaults,
            account: wallet(null, book),
            progress: career(),
            sound: false,
          };
          target.setItem(name, JSON.stringify(fresh));
        }
        try {
          target.setItem(activeKey, String(id));
        } catch (error) {
          if (raw === null) target.removeItem(name);
          throw error;
        }
      }
      return "";
    } catch {
      return "저장 슬롯을 변경할 수 없습니다. 브라우저 저장 공간을 확인하세요.";
    }
  }
  function write(state, replace = false, previous) {
    if (warning && !replace) return warning;
    try {
      const target = store();
      if (target.getItem(key) !== latest) return conflict;
      const text = JSON.stringify(state);
      if (replace) {
        const undoKey = key + "-before-import";
        if (warning && latest != null)
          target.setItem(key + "-unreadable", latest);
        const oldUndo = target.getItem(undoKey);
        target.setItem(undoKey, encodeBackup(previous));
        try {
          target.setItem(key, text);
        } catch (error) {
          if (oldUndo === null) target.removeItem(undoKey);
          else target.setItem(undoKey, oldUndo);
          throw error;
        }
      } else target.setItem(key, text);
      latest = text;
      warning = "";
      return "";
    } catch {
      return "저장할 수 없습니다. 메인에서 백업 파일을 내려받으세요.";
    }
  }
  return {
    load,
    write,
    list,
    manage,
    get active() {
      return active;
    },
    get warning() {
      return warning;
    },
    get original() {
      if (warning) return latest;
      try {
        return store().getItem(key + "-unreadable");
      } catch {
        return null;
      }
    },
    undo: () => store().getItem(key + "-before-import"),
  };
}
