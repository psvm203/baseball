import { standings2026 } from "./league.js";
import { game, simulateStep } from "./engine.js";
import { clubs, deck } from "./deck.js";
import { drills, maxLevel } from "./abilities.js";
import { gameXp } from "./parallel.js";
import { reached } from "./program.js";

export const gamesPerRival = 4;
export const seasonGames = (Object.keys(clubs).length - 1) * gamesPerRival;
const clubNames = Object.keys(clubs);
export const seasonYear = (number) => 2026 + number;

export function nextSeason(s) {
  return {
    number: s.number + 1,
    results: {},
    previousOrder: s.table.map((row) => row.club),
  };
}

function remainingGames(name, league) {
  const {
    previousOrder = standings2026,
    results = {},
    legacyComplete,
  } = league ?? {};
  if (legacyComplete) return [];
  const rivals = previousOrder.filter((n) => n !== name).reverse();
  const left = [];
  for (let pass = 0; pass < 2; pass++) {
    for (const rival of rivals) {
      const played = results[rival]?.length ?? 0;
      for (let game = 0; game < 2; game++)
        if (played <= pass * 2 + game) left.push(rival);
    }
  }
  return left;
}

export function simulateMatch(players, a, b, innings) {
  const match = game([deck(players, a), deck(players, b)], innings);
  while (!match.over) simulateStep(match);
  return match.runs;
}

// Fix the player's club and pair the other clubs around today's opponent.
export function pairings(name, rival, round) {
  const ring = clubNames.filter((n) => n !== name);
  const index = ring.indexOf(rival);
  const pairs = [];
  for (let i = 1; i <= Math.floor(ring.length / 2); i++) {
    const pair = [
      ring[(index + i) % ring.length],
      ring[(index - i + ring.length) % ring.length],
    ];
    pairs.push(round % 2 ? pair.reverse() : pair);
  }
  return pairs;
}

export function simulateRound(name, rival, round, simulate) {
  return pairings(name, rival, round).map(([a, b]) => simulate(a, b));
}

function rankings(name, results, otherGames) {
  const rows = Object.fromEntries(
    clubNames.map((club) => [
      club,
      { club, wins: 0, draws: 0, losses: 0, runs: 0, diff: 0 },
    ]),
  );
  function record(club, a, b) {
    const row = rows[club];
    row[a > b ? "wins" : a < b ? "losses" : "draws"]++;
    row.runs += a;
    row.diff += a - b;
  }
  function add(a, b, [x, y]) {
    record(a, x, y);
    record(b, y, x);
  }
  for (const [rival, scores] of Object.entries(results)) {
    scores.forEach((score, round) => {
      add(name, rival, score);
      const games = otherGames[rival][round];
      pairings(name, rival, round).forEach(([a, b], i) => add(a, b, games[i]));
    });
  }
  const table = Object.values(rows);
  for (const row of table) row.rate = row.wins / (row.wins + row.losses || 1);
  return table.sort(
    (a, b) =>
      b.rate - a.rate || b.wins - a.wins || b.diff - a.diff || b.runs - a.runs,
  );
}

const validScore = (score) =>
  Array.isArray(score) &&
  score.length === 2 &&
  score.every((n) => Number.isSafeInteger(n) && n >= 0);

export const missions = [
  ["games", 1, "첫 경기 완주"],
  ["hits", 10, "통산 10안타"],
  ["wins", 5, "통산 5승"],
  ["titles", 1, "시즌 우승"],
  ["crowns", 1, "한국시리즈 우승"],
];
export function career(saved = {}) {
  const data = {
    points: 3,
    games: 0,
    hits: 0,
    wins: 0,
    titles: 0,
    crowns: 0,
    xp: 0,
    tiers: 0,
    claimed: [],
    levels: Object.fromEntries(drills.map(([key]) => [key, 0])),
    leagues: {},
  };
  if (!saved) return data;
  for (const key of Object.keys(data)) {
    if (
      typeof data[key] === "number" &&
      Number.isSafeInteger(saved[key]) &&
      saved[key] >= 0
    )
      data[key] = saved[key];
  }
  data.tiers = Math.min(data.tiers, reached(data));
  for (const [key] of drills) {
    const level = saved.levels?.[key];
    if (Number.isInteger(level) && level >= 0 && level <= maxLevel)
      data.levels[key] = level;
  }
  data.claimed = missions
    .map(([key]) => key)
    .filter((key) => saved.claimed?.includes?.(key));
  for (const name of Object.keys(clubs)) {
    const old = saved.leagues?.[name];
    if (!old || !Number.isSafeInteger(old.number) || old.number < 1) continue;
    const league = { number: old.number, results: {} };
    if (
      Array.isArray(old.previousOrder) &&
      old.previousOrder.length === clubNames.length &&
      clubNames.every((n) => old.previousOrder.includes(n))
    )
      league.previousOrder = [...old.previousOrder];
    for (const rival of Object.keys(clubs)) {
      const scores = old.results?.[rival];
      if (
        rival !== name &&
        Array.isArray(scores) &&
        scores.length > 0 &&
        scores.length <= gamesPerRival &&
        scores.every(validScore)
      )
        league.results[rival] = scores;
    }
    if (
      old.legacyComplete &&
      Object.keys(league.results).length === Object.keys(clubs).length - 1 &&
      Object.values(league.results).every((scores) => scores.length === 1)
    )
      league.legacyComplete = true;
    for (const [rival, scores] of Object.entries(league.results)) {
      const rounds = old.otherGames?.[rival];
      if (
        !Array.isArray(rounds) ||
        rounds.length !== scores.length ||
        !rounds.every(
          (games) =>
            Array.isArray(games) &&
            games.length === (clubNames.length - 2) / 2 &&
            games.every(validScore),
        )
      ) {
        delete league.results[rival];
        continue;
      }
      (league.otherGames ??= {})[rival] = rounds;
    }
    data.leagues[name] = league;
    if (old.stats) {
      league.stats = {};
      for (const [id, row] of Object.entries(old.stats)) {
        if (!/^[HP]\d+$/.test(id) || !row) continue;
        const keys = id[0] === "H" ? batting : pitching;
        if (keys.every((k) => Number.isSafeInteger(row[k]) && row[k] >= 0))
          league.stats[id] = Object.fromEntries(keys.map((k) => [k, row[k]]));
      }
    }
    if (!remainingGames(name, league).length) {
      if (Array.isArray(old.series)) {
        league.series = old.series.filter(validScore);
        if (Object.hasOwn(league.results, old.previousFinalist))
          league.previousFinalist = old.previousFinalist;
        if (typeof old.legacyFinished === "boolean")
          league.legacyFinished = old.legacyFinished;
      } else if (Array.isArray(old.postseason)) {
        league.postseason = [];
        for (const scores of old.postseason.slice(0, stages.length)) {
          if (!Array.isArray(scores)) break;
          const current = bracket(data, name).at(-1);
          if (!current || current.winner) break;
          league.postseason.push(current.scores);
          for (const score of scores) {
            if (!validScore(score)) break;
            current.scores.push(score);
            if (roundResult(current).winner) break;
          }
          if (!roundResult(current).winner) break;
        }
      }
    }
  }
  return data;
}
export function standings(data, name) {
  const { number, results, legacyComplete } = data.leagues[name] ?? {
    number: 1,
    results: {},
  };
  const table = rankings(name, results, data.leagues[name]?.otherGames);
  const rank = table.findIndex((row) => row.club === name) + 1;
  const { wins, draws, losses } = table[rank - 1] ?? {
    wins: 0,
    draws: 0,
    losses: 0,
  };
  const left = remainingGames(name, data.leagues[name]);
  return {
    number,
    results,
    wins,
    draws,
    losses,
    table,
    rank,
    left,
    played: wins + draws + losses,
    year: seasonYear(number),
    previousOrder: data.leagues[name]?.previousOrder ?? standings2026,
    total: legacyComplete ? clubNames.length - 1 : seasonGames,
    champion: !left.length && rank === 1,
    qualified: !left.length && rank > 0 && rank <= 5,
  };
}
export const stages = [
  { title: "와일드카드 결정전", target: 2, advantage: 1 },
  { title: "준플레이오프", target: 2 },
  { title: "플레이오프", target: 2 },
  { title: "한국시리즈", target: 3 },
];

function roundResult(round) {
  const { teams, scores, target, advantage = 0 } = round;
  const wins = advantage + scores.filter(([a, b]) => a > b).length;
  const losses = scores.filter(([a, b]) => a < b).length;
  const winner = wins >= target ? teams[0] : losses >= target ? teams[1] : null;
  return { ...round, wins, losses, winner };
}

// Scores always follow the displayed team order, including when the player is the challenger.
export function bracket(data, name) {
  const league = data.leagues[name];
  if (!league || remainingGames(name, league).length) return [];
  const { table, rank } = standings(data, name);
  if (league.series) {
    const rival = league.previousFinalist ?? table[rank === 1 ? 1 : 0].club;
    return [
      roundResult({
        ...stages[3],
        stage: 3,
        teams: [name, rival],
        scores: league.series,
        target: league.legacyFinished ? 2 : stages[3].target,
      }),
    ];
  }
  const rounds = [];
  let challenger = table[4].club;
  for (const [stage, rule] of stages.entries()) {
    const teams = [table[3 - stage].club, challenger];
    const round = roundResult({
      ...rule,
      stage,
      teams,
      scores: league.postseason?.[stage] ?? [],
    });
    rounds.push(round);
    if (!round.winner) break;
    challenger = round.winner;
  }
  return rounds;
}

export function advancePostseason(data, name, simulate) {
  const league = data.leagues[name];
  let round = bracket(data, name).at(-1);
  while (round && !round.winner && !round.teams.includes(name)) {
    league.postseason ??= [];
    league.postseason[round.stage] = round.scores;
    do {
      round.scores.push(simulate(...round.teams));
    } while (!roundResult(round).winner);
    round = bracket(data, name).at(-1);
  }
}

export function finals(data, name) {
  const round = bracket(data, name).at(-1);
  if (!round || !round.teams.includes(name)) return null;
  const side = round.teams.indexOf(name);
  return {
    ...round,
    rival: round.teams[1 - side],
    side,
    wins: side ? round.losses : round.wins,
    losses: side ? round.wins : round.losses,
    over: !!round.winner,
    champion: round.stage === 3 && round.winner === name,
  };
}

const batting = ["pa", "ab", "h", "hr", "bb", "k"];
const pitching = ["pitches", "h", "hr", "bb", "k"];
function recordStats(league, log) {
  const stats = (league.stats ??= {});
  for (const e of log) {
    const hitter = e.side === 0;
    // Games from old saves may hold pickoffs, which are not pitches.
    if ((hitter && !e.ended) || e.pickoff) continue;
    const id = hitter ? e.batterId : e.pitcherId;
    if (id == null) continue;
    const key = (hitter ? "H" : "P") + id;
    const row = (stats[key] ??= Object.fromEntries(
      (hitter ? batting : pitching).map((k) => [k, 0]),
    ));
    if (hitter) {
      row.pa++;
      if (!["볼넷", "데드볼", "희생플라이"].includes(e.result)) row.ab++;
    } else row.pitches++;
    if (e.hit) row.h++;
    if (e.result === "홈런") row.hr++;
    if (e.result === "볼넷") row.bb++;
    if (e.result === "삼진") row.k++;
  }
}
export function finish(data, g, [name, rival], simulate) {
  if (!g.over || g.reward != null || g.report) return;
  const win = g.runs[0] > g.runs[1];
  data.games++;
  data.hits += g.hits[0];
  if (win) data.wins++;
  const report = (g.report = { points: win ? 3 : 2, xp: gameXp(g) });
  data.xp += report.xp;
  if (
    Object.hasOwn(clubs, name) &&
    Object.hasOwn(clubs, rival) &&
    name !== rival
  ) {
    const league = (data.leagues[name] ??= { number: 1, results: {} });
    const series = g.finalRound && finals(data, name);
    if (
      g.finalRound &&
      series &&
      !series.over &&
      series.rival === rival &&
      g.finalRound.season === league.number &&
      (g.finalRound.stage ?? 3) === series.stage &&
      g.finalRound.index === series.scores.length
    ) {
      if (!league.series) {
        league.postseason ??= [];
        league.postseason[series.stage] = series.scores;
      }
      series.scores.push(series.side ? [...g.runs].reverse() : [...g.runs]);
      report.season = league.number;
      report.final = true;
      advancePostseason(data, name, simulate);
      if (finals(data, name)?.champion) {
        data.crowns++;
        report.crown = true;
        report.points += 8;
      }
    } else if (!g.finalRound && remainingGames(name, league)[0] === rival) {
      const round = league.results[rival]?.length ?? 0;
      const games = simulateRound(name, rival, round, simulate);
      league.otherGames ??= {};
      (league.otherGames[rival] ??= []).push(games);
      if (g.log) recordStats(league, g.log);
      (league.results[rival] ??= []).push([...g.runs]);
      const s = standings(data, name);
      report.season = s.number;
      if (!s.left.length) advancePostseason(data, name, simulate);
      if (s.champion) {
        data.titles++;
        report.champion = true;
        report.points += 5;
      }
    }
  }
  data.points += report.points;
}
export function train(data, key) {
  const level = data.levels[key];
  if (
    !drills.some(([id]) => key === id) ||
    level >= maxLevel ||
    data.points < level + 1
  )
    return false;
  data.points -= level + 1;
  data.levels[key]++;
  return true;
}
export function claim(data, key) {
  const task = missions.find(([id]) => key === id);
  if (!task || data.claimed.includes(key) || data[key] < task[1]) return false;
  data.claimed.push(key);
  data.points += 3;
  return true;
}
