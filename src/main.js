import {
  atBat,
  available,
  matchupStats,
  pitchCount,
  relieve,
  rotate,
  seat,
} from "./deck.js";
import "./style.css";
import { defaults, storageSession } from "./storage.js";
import baseball from "../assets/baseball.svg?inline";
import "@fontsource/anton/latin.css";
import "@fontsource/black-han-sans/korean.css";
import "@fontsource/do-hyeon/korean.css";
import "@fontsource/song-myung/korean.css";
import {
  game,
  matchup,
  pitch,
  resolve,
} from "./engine.js";
import { swingContact, windupMs } from "./fielding.js";
import { createField } from "./field3d.js";
import { overall, portrait } from "./portrait.js";
import { setupMenus } from "./menus.js";
import { clubLabel } from "./clubs.js";
import { clubSymbol } from "./symbols.js";
import { repertoire } from "./pitches.js";
import { setupAim } from "./aim.js";
import { hands, profile } from "./hands.js";
import { career, finish, simulateMatch, stages, standings } from "./career.js";
import { rivalStrength } from "./rivals.js";
import { wallet, settle } from "./scout.js";
import { parallels } from "./parallel.js";
import { registerRatings } from "./abilities.js";

const $ = (selector) => document.querySelector(selector);
function applyTheme(mode) {
  const root = document.documentElement;
  root.dataset.theme = mode;
  $('meta[name="theme-color"]').content =
    getComputedStyle(root).backgroundColor;
  const dark = mode === "dark";
  const icon = dark
    ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
    : '<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>';
  for (const button of document.querySelectorAll(".themeToggle")) {
    button.title = button.ariaLabel = dark
      ? "라이트 모드로 전환"
      : "다크 모드로 전환";
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
  }
}
applyTheme(document.documentElement.dataset.theme);
for (const button of document.querySelectorAll(".themeToggle")) {
  button.onclick = () => {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem("diamond82-theme", next);
    } catch {
      // Keep the current theme even when saving is unavailable.
    }
  };
}
let draw, uniforms;
let cancelAim;
let session;
// Time to walk to the next base.
const walkTime = 2856;
// A ball in play runs a little faster than life.
const playSpeed = 1.45;
// A stalled frame or a background tab shouldn't skip a whole base.
function playClock(start) {
  let elapsed = 0;
  return (now) => {
    elapsed += Math.max(0, Math.min(80, now - start));
    start = now;
    return elapsed;
  };
}
const names = [...defaults];
let g,
  // The online match, and the player's own game set aside until it ends.
  match,
  aside,
  progress,
  account,
  players,
  active,
  audio,
  sound = false,
  timer;
const label = (c) => String(c.year).slice(-2) + " " + c.name;
const when = (e) => e.inning + (e.side ? "회 말" : "회 초");
const logRow = (e) =>
  `<div class="row"><small>${when(e)}</small><span>${e.name}</span><b class="${e.scored ? "gold" : e.ended ? "mark" : ""}">${e.result}${e.scored ? " +" + e.scored : ""}</b></div>`;
function snapshot() {
  return {
    g,
    names,
    ...aside,
    sound,
    account,
    progress,
  };
}
function save() {
  $("#balance").textContent = account.balls;
  $("#saveStatus").textContent = session.write(snapshot());
}
function tone(freq, length = 0.09, delay = 0) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    start = audio.currentTime + delay;
  osc.frequency.value = freq;
  osc.type = "triangle";
  gain.gain.setValueAtTime(0.16, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + length);
}
function speaker() {
  $("#sound").innerHTML =
    `<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z${sound ? "M16 8q4 4 0 8m3-11q7 7 0 14" : "M17 10l5 5m0-5-5 5"}"/></svg>`;
  $("#sound").ariaLabel = sound ? "소리 끄기" : "소리 켜기";
}
function playerCard(c, side, hand) {
  const hit = c.role === "H";
  const stats = matchupStats(c);
  const status = hit
    ? `${g.order[side] + 1}번 타자`
    : `<img src="${baseball}" alt="투구 수"> ${pitchCount(g, side)}구`;
  return `<button class="card team${side}" data-id="${c.role + c.id}">
    <span class="person">${portrait(c)}<span><small>${status}</small>${profile(c) ? `<span class="hand">${hand < 0 ? "좌" : "우"}${hit ? "타" : "투"}</span>` : ""}
    <strong>${label(c)}</strong>${overall(c)}</span><span class="club">${clubLabel(c.club)}</span></span>
    <span class="stats">${stats.map(([key, value]) => `<span><small>${key}</small>${value}</span>`).join("")}</span></button>`;
}
function controls() {
  cancelAim();
  $("canvas").classList.toggle("aimable", onMound());
  const waiting = available(g, seat(g)).length;
  const panel = $("#controls");
  // The other player throws when ready.
  const idle = match && !active;
  panel.innerHTML = g.over
    ? `<div class="actions"><button id="result">결과 보기</button>${match ? "" : `<button class="primary" id="again">${g.finalRound ? "포스트시즌" : "다시 경기"}</button>`}</div>`
    : atBat(g)
      ? `<div class="actions"><button class="primary" id="go" ${idle ? "disabled" : ""}>${idle ? "투구 대기 중" : `${active ? "스윙!" : "투구 시작"}<kbd>Space</kbd>`}</button></div>`
      : waiting
        ? `<button id="bullpen" ${active || (match && !match.ready) ? "disabled" : ""}>불펜 교체 (${waiting}명 대기)</button>`
        : "";
  // Pitches are thrown on the field, so the defense may need no buttons.
  panel.hidden = !panel.innerHTML;
}
function showCounts({ bases, balls, strikes, outs }) {
  $("#counts").innerHTML =
    `<div class="diamond">${[2, 1, 0].map((i) => `<i class="${bases[i] ? "on" : ""}" title="${bases[i]?.name || ""}"></i>`).join("")}</div><div>${["B", "S", "O"].map((k, i) => `<div>${k}${Array.from({ length: i ? 2 : 3 }, (_, j) => `<i class="${[balls, strikes, outs][i] > j ? "on" : ""}"></i>`).join("")}</div>`).join("")}</div>`;
}
function render() {
  if (!match) {
    finish(progress, g, names, (a, b) =>
      simulateMatch(players, a, b, g.innings),
    );
    settle(g, account);
  }
  const { bat, arm, side, inning } = matchup(g);
  $("#score").innerHTML =
    `<span class="inning">${g.over ? "종료" : when({ inning, side })}</span><span>${names.map((n, i) => `<span class="team${i}${!g.over && i === side ? " batting" : ""}">${clubSymbol(n)}<span>${n}</span><b>${g.runs[i]}</b></span>`).join("")}</span>`;
  showCounts(g);
  const { bats, throws } = hands(bat, arm);
  $("#cards").innerHTML =
    playerCard(bat, side, bats) + playerCard(arm, 1 - side, throws);
  $("#log").innerHTML =
    g.log.slice(0, 8).map(logRow).join("") ||
    '<div class="row"><small>1회 초</small><span>경기 시작</span><b class="mark">PLAY BALL</b></div>';
  controls();
  draw(g);
  save();
}
function message(text, ms = 1800, color = "") {
  clearTimeout(timer);
  const call = $("#call");
  call.replaceChildren();
  if (!text) return;
  // A new element replays the slam even when one call follows another.
  const cut = document.createElement("span");
  cut.className = color ? "verdict" : text.length < 8 ? "slam" : "";
  cut.style.color = color;
  cut.textContent = text;
  call.append(cut);
  if (ms) timer = setTimeout(() => call.replaceChildren(), ms);
}
function lock(value) {
  if (value) cancelAim?.();
  document
    .querySelectorAll(
      "#home,nav button:not(#sound, .themeToggle),.card,.feed button,#score",
    )
    // An opponent may never answer, so leave the way out open.
    .forEach((b) => (b.disabled = value && !(match && b.id === "home")));
}
const halfStart = () => when(matchup(g)) + " " + (atBat(g) ? "공격" : "수비");
// The play has been shown in full. The call on a pitch leads the next message.
function endPlay(before, call = "") {
  active = null;
  match?.shown(atBat(before));
  lock(false);
  render();
  if (g.over) menus.result();
  else if (before.half !== g.half) message(call + halfStart());
  if (match && !g.over && !atBat(g) && !match.ready) awaitRival();
}
let waiting;
// Say so when the other browser keeps the pitcher waiting.
function awaitRival() {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    if (match && !match.closed) message("상대를 기다리는 중", 0);
  }, 1500);
}
// Play a ball in play from the swing to the last throw.
function animateHit(before, p, film, event, swung) {
  const { side } = event;
  const { homer } = film;
  const turn = active;
  const field = $("#field");
  // Time the barrel crossing to the start of ball flight.
  const lead = homer ? 170 : 230;
  const contactSwing = Math.max(swung, swingContact);
  // Stay behind the plate until the ball is on its way.
  const leaves = homer ? 0.35 : 0.42,
    above = homer ? 1.9 : leaves;
  const live = {
    ...before,
    balls: 0,
    strikes: 0,
    bases: [...before.bases],
  };
  const runners = new Map(film.runners.map((r) => [r.card.id, r.card]));
  const elapsed = playClock(performance.now());
  let next = 0,
    runs = 0,
    announced = false,
    cleared = false;
  // The engine has already settled the play. Reveal it as it happens.
  function reveal(m) {
    const at = live.bases.findIndex((c) => c?.id === m.id);
    if (["reach", "out", "score"].includes(m.type) && at >= 0)
      live.bases[at] = null;
    if (m.type === "reach" && m.base < 3)
      live.bases[m.base] = runners.get(m.id);
    if (m.type === "out") {
      live.outs = m.out;
      tone(m.out === 3 ? 220 : 280, 0.14);
      // The field itself marks every other play where it happens.
      if (m.out === 3 && event.result === "삼중살") message("삼중살", 2200);
    }
    if (m.type === "catch" || m.type === "throw") tone(190, 0.05);
    if (m.type === "score") {
      runs++;
      $("#score .team" + side + " b").textContent = before.runs[side] + runs;
      tone(660 + runs * 80, 0.16);
    }
    showCounts(live);
  }
  function step(ts) {
    if (active !== turn) return;
    const ms = elapsed(ts);
    const time = (Math.max(0, ms - lead) / 1000) * playSpeed;
    const flight = homer ? time / film.track[0].path.end : time;
    if (time < above) {
      const swing =
        ms < lead
          ? swung + ((contactSwing - swung) * ms) / lead
          : Math.min(1, contactSwing + (ms - lead) / (homer ? 520 : 210));
      const view = time < leaves ? "plate" : "pitcher";
      draw(before, p, 1, swing, flight, homer ? "홈런" : "", {
        film,
        time,
        view,
      });
    } else draw(before, null, 0, 0, 0, "", { film, time });
    if (homer && !announced && time > 0) {
      announced = true;
      field.classList.add("homeRun");
      message("홈런!", 0);
    }
    if (homer && !cleared && time >= above) {
      cleared = true;
      field.classList.remove("homeRun");
      message("", 0);
    }
    while (next < film.marks.length && film.marks[next].t <= time)
      reveal(film.marks[next++]);
    // Hold the final picture for a moment.
    if (time < film.time + 0.55) return requestAnimationFrame(step);
    endPlay(before);
  }
  requestAnimationFrame(step);
}
function onMound() {
  return !!g && !active && !g.over && !atBat(g) && (!match || match.ready);
}
const canAim = () => onMound() && !$("dialog").open;
function beforePlay() {
  return {
    ...g,
    order: [...g.order],
    bases: [...g.bases],
    runs: [...g.runs],
    hits: [...g.hits],
    errors: [...g.errors],
    lines: g.lines.map((line) => [...line]),
    relief: g.relief.map((staff) => [...staff]),
  };
}
function start(type, target) {
  if (active || g.over) return;
  const p = pitch(g, type, target);
  p.duration = Math.round(p.duration);
  if (!match) return play(p);
  match.throwPitch(p);
  message("");
  controls();
  awaitRival();
}
// Show a pitch and whatever comes of it. Online, the swing at the other end
// arrives in time because this clock starts one trip later.
function play(p, random = Math.random) {
  clearTimeout(waiting);
  const batting = atBat(g);
  const before = beforePlay();
  // Stretch only the windup. Flight and swing timing use the original pitch clock.
  const startTime = performance.now() + windupMs - 0.16 * p.duration;
  const turn = (active = { startTime, p });
  lock(true);
  message("");
  tone(330);
  controls();
  function tick(now) {
    if (active !== turn) return;
    const untilRelease = startTime + 0.16 * p.duration - now;
    const t =
      untilRelease > 0
        ? 0.16 * Math.max(0, 1 - untilRelease / windupMs)
        : (now - startTime) / p.duration;
    const { swingAt, answered } = active;
    const swung = swingAt !== undefined;
    const swing = swung ? Math.min(1, (now - swingAt) / 100) : 0;
    // Hold the pitcher facing home during the extra decision window.
    draw(g, p, Math.min(t, 1), Math.max(0, swing));
    // Resolve immediately once the ball arrives if the batter has swung.
    const undecided = batting
      ? !swung && now - startTime < p.duration + 205
      : match && !answered;
    if (undecided && !batting && t >= 1 && !active.held) {
      active.held = true;
      awaitRival();
    }
    if (t < 1 || undecided) return requestAnimationFrame(tick);
    clearTimeout(waiting);
    if (active.held) message("");
    active.resolving = true;
    if (swung) p.offset = Math.round(swingAt - startTime - p.duration);
    else if (match && batting) match.swing(null);
    const film = {};
    const event = resolve(
      g,
      p,
      !batting && !match ? "auto" : swung ? "swing" : "take",
      Math.abs(p.offset ?? 0),
      random,
      film,
    );
    const hit = !!event.contact || event.result === "파울";
    tone(hit ? 620 : 145);
    if (event.contact)
      return animateHit(before, p, film, event, Math.max(0, swing));
    if (event.scored)
      [440, 554, 660, 880].forEach((v, i) => tone(v, 0.18, i * 0.1));
    const duration = 460;
    const walk = event.result === "볼넷" || event.result === "데드볼";
    const elapsed = playClock(now);
    const verdict = event.result === "삼진" ? "삼진 아웃" : event.result;
    // Same colors as the calls the field marks at a base.
    const color =
      event.result === "삼진"
        ? "#ff2b40"
        : walk || event.result === "볼"
          ? "#35d08a"
          : "#ffe45c";
    message(verdict + (event.scored ? "  +" + event.scored : ""), 1700, color);
    // Time the barrel crossing to the start of ball flight.
    const contactTime = 0.12;
    const startSwing = Math.max(0, swing);
    const contactSwing = Math.max(startSwing, swingContact);
    const finish = (ts) => {
      if (active !== turn) return;
      const time = elapsed(ts);
      const progress = Math.min(1, time / duration);
      let follow = 0;
      if (event.swung) {
        if (!hit) follow = Math.min(1, startSwing + time / 180);
        else if (progress < contactTime)
          follow =
            startSwing + ((contactSwing - startSwing) * progress) / contactTime;
        else
          follow = Math.min(
            1,
            contactSwing + ((progress - contactTime) * duration) / 210,
          );
      }
      if (walk && time >= duration) {
        draw(before, null, 0, 0, 0, "", {
          progress: Math.min(1, (time - duration) / walkTime),
          after: g.bases.map((r) => r?.id ?? null),
        });
        if (time < duration + walkTime) return requestAnimationFrame(finish);
      } else
        draw(
          before,
          p,
          1 + 0.46 * progress,
          follow,
          hit ? Math.max(0, (progress - contactTime) / (1 - contactTime)) : 0,
          event.result,
        );
      if (progress < 1) return requestAnimationFrame(finish);
      endPlay(before, verdict + ", ");
    };
    requestAnimationFrame(finish);
  }
  requestAnimationFrame(tick);
}
function act(id) {
  if (g.over) {
    if (id === "result") menus.result();
    if (id === "again" && g.finalRound) return menus.league();
    if (id === "again") reset(rotate(g.teams), g.innings);
    return;
  }
  if (active?.swingAt !== undefined || active?.resolving) return;
  if (id === "go" && !active) return match ? undefined : start();
  if (id === "go" && atBat(g)) {
    active.swingAt = performance.now();
    const { startTime, p, swingAt } = active;
    match?.swing(Math.round(swingAt - startTime - p.duration));
    $("#go").disabled = true;
    return;
  }
  if (id === "bullpen" && !active) menus.bullpen();
}
const lobby = $("#lobby");
// Slash across the screen when it changes. The slabs start out covering it.
function wipe() {
  const cover = document.createElement("div");
  cover.className = "wipe";
  cover.ariaHidden = "true";
  document.body.append(cover);
  setTimeout(() => cover.remove(), 700);
}
function moveMenu(e) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const items = [...lobby.querySelectorAll("button:enabled")].filter(
    (b) => b.offsetParent,
  );
  const at = items.indexOf(document.activeElement);
  const next = at < 0 ? (step > 0 ? 0 : -1) : (at + step) % items.length;
  items.at(next)?.focus();
  tone(420, 0.05);
}
function applyProgress() {
  g.training = { ...progress.levels };
  g.rivalLevel = rivalStrength(standings(progress, names[0]).number).level;
  g.parallels = parallels(g.teams[0], account);
}
// Phones play in landscape. Where the browser can't turn the screen itself, the
// stylesheet turns the page. Its phone rules use the same query.
const phone = matchMedia(
  "(pointer: coarse) and (max-width: 540px), (pointer: coarse) and (max-height: 540px)",
);
async function turnScreen() {
  if (!phone.matches || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen();
    await screen.orientation.lock("landscape");
  } catch {
    // iPhones allow neither, and a match that starts without a tap can't ask.
  }
}
function enterMatch() {
  if (g.pendingStart) applyProgress();
  delete g.pendingStart;
  // Two teams from the same club still need to be told apart.
  uniforms(names[0] === names[1] ? ["", names[1]] : names, names);
  $("#objective").hidden = !g.finalRound;
  $("#objective").textContent = g.finalRound
    ? `${stages[g.finalRound.stage ?? 3].title} ${g.finalRound.index + 1}차전`
    : "";
  $("#backups").hidden = true;
  if (!lobby.hidden) wipe();
  lobby.hidden = true;
  $("#match").hidden = false;
  turnScreen();
  render();
}
function openHome() {
  cancelAim?.();
  menus.refresh();
  $("#match").hidden = true;
  if (document.fullscreenElement) document.exitFullscreen();
  $("#backups").hidden = false;
  if (lobby.hidden) wipe();
  lobby.hidden = false;
  $(".destinations").hidden = !g;
  $("#balance").textContent = account.balls;
  $("#matchInfo").hidden = !!g && !g.pendingStart;
  $("#enter").textContent = !g
    ? "게임 시작"
    : g.pendingStart || g.over
      ? "경기 시작"
      : "경기 계속하기";
}
function prepareMatch(teams, innings, finalRound) {
  g = game(teams, innings);
  if (finalRound) g.finalRound = finalRound;
  applyProgress();
  message("");
}
function reset(teams, innings, finalRound) {
  prepareMatch(teams, innings, finalRound);
  enterMatch();
}

// What an online match asks of the page.
const online = {
  start(next) {
    match = next;
    aside = { g, names: [...names] };
    match.begin();
  },
  begin(next, clubs) {
    g = next;
    names.splice(0, 2, ...clubs);
    if ($("dialog").open) menus.close();
    enterMatch();
    message(halfStart());
    if (!atBat(g)) awaitRival();
  },
  play(p, random) {
    if (active) return;
    if ($("dialog").open) menus.close();
    play(p, random);
  },
  swing(offset) {
    if (!active || atBat(g)) return;
    active.answered = true;
    if (offset !== null)
      active.swingAt = active.startTime + active.p.duration + offset;
  },
  update() {
    if (active) return;
    clearTimeout(waiting);
    if ($("#call").textContent === "상대를 기다리는 중") message("");
    render();
    if ($("dialog[open] #rematch")) menus.result();
  },
  closed() {
    clearTimeout(waiting);
    // The result can still be read after the other player leaves.
    if (g.over) online.update();
    else menus.lost();
  },
  leave() {
    match.leave();
    clearTimeout(waiting);
    match = active = null;
    ({ g } = aside);
    names.splice(0, 2, ...aside.names);
    aside = null;
    $("#field").classList.remove("homeRun");
    message("");
    menus.close();
    lock(false);
    openHome();
  },
};

let menus;
async function init() {
  lock(true);
  $("#sound").disabled = true;
  const field = createField($("canvas"));
  const offline = $("#rosterData");
  if (offline) players = JSON.parse(offline.textContent).cards;
  else {
    const r = await fetch(import.meta.env.BASE_URL + "players.json");
    if (!r.ok) throw Error("선수 데이터 오류");
    players = (await r.json()).cards;
  }
  const view = await field;
  draw = view.draw;
  uniforms = view.uniforms;
  cancelAim = setupAim(
    $("canvas"),
    view.zone,
    () => canAim() && repertoire(matchup(g).arm),
    start,
  );
  lock(false);
  $("#sound").disabled = false;
  const book = players.filter((c) => (c.role === "H" ? c.avg : c.era) !== "-");
  registerRatings(book);
  session = storageSession(() => localStorage, players, book);
  const saved = session.load();
  $("#saveStatus").textContent = session.warning;
  g = saved?.g;
  if (saved) names.splice(0, 2, ...saved.names);
  sound = saved?.sound ?? false;
  progress = saved?.progress ?? career();
  account = saved?.account ?? wallet(null, book);
  menus = setupMenus({
    session,
    snapshot,
    progress,
    openHome,
    book,
    account,
    save,
    tone,
    players,
    get: () => g,
    confirmRoster(teams) {
      prepareMatch(teams, 3);
      g.pendingStart = true;
      save();
      openHome();
    },
    changePitcher(slot) {
      if (match ? match.relieve(slot) : relieve(g, slot)) render();
    },
    online,
    getMatch: () => match,
    reset,
    label,
    names,
    logRow,
  });
  speaker();
  $("#sound").onclick = () => {
    sound = !sound;
    speaker();
    tone(500);
    save();
  };
  $("#controls").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) act(b.id);
  };
  $("canvas").onclick = () => {
    if (atBat(g)) act("go");
  };
  document.addEventListener("keydown", (e) => {
    if ($("dialog").open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!lobby.hidden) return moveMenu(e);
    if (e.repeat || (e.code === "Space" && e.target === $("#home"))) return;
    if (e.key === "?" && !active) return menus.help();
    const go = $("#go");
    if (e.code !== "Space" || !go) return;
    e.preventDefault();
    if (!go.disabled) act("go");
  });
  if (g) {
    finish(progress, g, names, (a, b) =>
      simulateMatch(players, a, b, g.innings),
    );
    settle(g, account);
    save();
  }
  $("#home").onclick = () => {
    if (!match) openHome();
    else if (g.over || match.closed) online.leave();
    else menus.leave();
  };
  $("#enter").onclick = () => {
    if (!g) menus.selectClub();
    else if (g.over) menus.nextGame();
    else enterMatch();
  };
  for (const button of lobby.querySelectorAll("button"))
    button.disabled = false;
  openHome();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  setInterval(() => {
    if (
      !g ||
      active ||
      g.over ||
      !lobby.hidden ||
      document.hidden ||
      reduced.matches ||
      $("dialog").open
    )
      return;
    draw(g);
  }, 60);
}
init().catch((error) => {
  console.error(error);
  $("#matchInfo").textContent = "게임을 불러오지 못했습니다.";
  $("#matchInfo").hidden = false;
  $("#enter").outerHTML =
    '<button class="primary" id="retry">다시 시도</button>';
  $("#retry").onclick = () => location.reload();
});
