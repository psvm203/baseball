import { clubs, deck, rotate } from "./deck.js";
import { abilities, maxBonus, maxLevel, pointsPerLevel } from "./abilities.js";
import { clubSymbol } from "./symbols.js";
import { rivalStrength } from "./rivals.js";
import {
  gamesPerRival,
  nextSeason,
  seasonGames,
  standings,
  finals,
  bracket,
  stages,
  train,
  claim,
  missions,
} from "./career.js";

export function setupArcade({
  progress: data,
  show,
  close,
  save,
  names,
  players,
  get,
  reset,
  selectClub,
  tone,
}) {
  const $ = (s) => document.querySelector(s);
  const ready = ([key, target]) =>
    data[key] >= target && !data.claimed.includes(key);
  const record = (s) => `${s.wins}승 ${s.draws}무 ${s.losses}패`;
  function refresh() {
    const s = standings(data, names[0]);
    const series = finals(data, names[0]);
    $("#league small").textContent = series
      ? `${names[0]} ${series.title} ${series.wins}승 ${series.losses}패`
      : get() && Object.hasOwn(clubs, names[0])
        ? `${names[0]} ${s.played ? s.rank + "위, " : ""}${record(s)}`
        : `${s.year} 시즌 ${seasonGames}경기`;
    $("#gym small").textContent = `구단 포인트 ${data.points}P`;
    const count = missions.filter(ready).length;
    $("#missions small").textContent = count
      ? `보상 ${count}개 받기`
      : `${data.claimed.length} / ${missions.length}`;
    $("#missions").classList.toggle("bonus", count > 0);
  }
  function update() {
    save();
    refresh();
    tone(760);
  }
  function records(name, role = "H", sort = role === "H" ? "h" : "k") {
    const stats = data.leagues[name]?.stats ?? {};
    const batting = role === "H";
    const fields = batting
      ? {
          pa: "타석",
          ab: "타수",
          h: "안타",
          hr: "홈런",
          bb: "볼넷",
          k: "삼진",
          avg: "타율",
        }
      : { pitches: "투구", h: "피안타", hr: "피홈런", bb: "볼넷", k: "탈삼진" };
    const rows = players
      .filter((p) => p.role === role && stats[role + p.id])
      .map((p) => {
        const row = stats[role + p.id];
        return { ...row, name: p.name, avg: row.ab ? row.h / row.ab : -1 };
      })
      .sort((a, b) => b[sort] - a[sort] || b.h - a.h);
    show(
      "정규 시즌 기록",
      `<div class="arcadePanel"><h3>${clubSymbol(name)} ${name} ${standings(data, name).year} 시즌</h3>
    <div class="filters"><button id="hitters" class="${batting ? "selected" : ""}">타자</button><button id="arms" class="${batting ? "" : "selected"}">투수</button>
    <select id="statSort" aria-label="정렬 기준">${Object.entries(fields)
      .map(
        ([k, v]) =>
          `<option value="${k}" ${sort === k ? "selected" : ""}>${v}순</option>`,
      )
      .join("")}</select></div>
    ${
      rows.length
        ? `<div class="table"><table><thead><tr><th>선수</th>${Object.values(
            fields,
          )
            .map((v) => `<th>${v}</th>`)
            .join("")}</tr></thead><tbody>${rows
            .map(
              (r) =>
                `<tr><td>${r.name}</td>${Object.keys(fields)
                  .map(
                    (k) =>
                      `<td class="${k === sort ? "mark" : ""}">${k === "avg" ? (r.avg < 0 ? "–" : r.avg.toFixed(3)) : r[k]}</td>`,
                  )
                  .join("")}</tr>`,
            )
            .join("")}</tbody></table></div>`
        : "<p>아직 집계된 기록이 없습니다.</p>"
    }
    <small>상대별 ${gamesPerRival}경기까지 집계합니다. 포스트시즌은 제외됩니다.</small>
    <button id="returnLeague" class="wide">시즌 기록으로</button></div>`,
    );
    $("#hitters").onclick = () => records(name);
    $("#arms").onclick = () => records(name, "P");
    $("#statSort").onchange = (e) => records(name, role, e.target.value);
    $("#returnLeague").onclick = league;
  }
  function league() {
    const g = get(),
      name = names[0];
    if (!g || !Object.hasOwn(clubs, name)) return selectClub();
    const s = standings(data, name);
    const next = s.left[0];
    const series = finals(data, name);
    const rounds = bracket(data, name);
    const inSeries = series && !series.over;
    const action = next
      ? `${next}전 2연전 ${((s.results[next]?.length ?? 0) % 2) + 1}차전 시작`
      : inSeries
        ? `${series.rival} ${series.title} ${series.scores.length + 1}차전 시작`
        : `${s.year + 1} 시즌 시작`;
    show(
      "시즌 기록",
      `<div class="arcadePanel">
   <h3>${clubSymbol(name)} ${name} ${s.year} 시즌 (${s.played}/${s.total}경기)</h3>
   ${g.over ? `<button id="advance" class="primary wide">${action}</button>` : ""}
   ${
     rounds.length
       ? rounds
           .map(
             (r) => `<section class="series" data-stage="${r.stage}">
     <strong>${r.title} ${r.target}선승${r.advantage ? ", 4위 1승 어드밴티지" : ""}</strong>
     <p>${clubSymbol(r.teams[0])} ${r.teams[0]} ${r.wins} : ${r.losses} ${r.teams[1]} ${clubSymbol(r.teams[1])}</p>
     ${r.scores.map(([a, b], i) => `<span>${i + 1}차전 ${a}–${b}</span>`).join("")}
     <small>${r.winner ? r.winner + (r.stage === 3 ? " 한국시리즈 우승" + (r.winner === name ? " +8P" : "") : " " + stages[r.stage + 1].title + " 진출") : "무승부는 승수에 포함되지 않습니다."}</small>
   </section>`,
           )
           .join("")
       : ""
   }
   <button id="records" class="wide">정규 시즌 선수 기록 ›</button>
   ${next ? "" : `<strong>정규 우승 ${s.table[0].club}, ${name} ${s.rank}위</strong>`}
   <div class="table"><table id="standings" aria-label="정규 시즌 순위">
   <thead><tr><th>순위</th><th>구단</th><th>승</th><th>무</th><th>패</th><th>승률</th><th>득실차</th><th>득점</th></tr></thead>
   <tbody>${s.table.map((row, i) => `<tr class="${row.club === name ? "mark" : ""}"><td>${s.played ? i + 1 : "–"}</td><td>${row.club}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td><td>${row.wins + row.losses ? row.rate.toFixed(3) : "–"}</td><td>${row.diff > 0 ? "+" : ""}${row.diff}</td><td>${row.runs}</td></tr>`).join("")}</tbody>
   </table></div>
   </div>`,
    );
    $("#records").onclick = () => records(name);
    if (!g.over) return;
    $("#advance").onclick = () => {
      close();
      if (!next && !inSeries) data.leagues[name] = nextSeason(s);
      play(!next && !inSeries);
    };
  }
  // Play the next game on the schedule or in the postseason.
  function play(fresh = false) {
    const g = get(),
      name = names[0];
    const s = standings(data, name);
    const series = finals(data, name);
    const rival = s.left[0] ?? series.rival;
    const teams = rotate(g.teams);
    if (fresh || names[1] !== rival || (series && !g.finalRound))
      teams[1] = deck(players, rival, [], rivalStrength(s.number));
    names[1] = rival;
    reset(
      teams,
      g.innings,
      series && {
        season: s.number,
        stage: series.stage,
        index: series.scores.length,
      },
    );
  }
  // A finished season stays on show until the next one is started from there.
  function nextGame() {
    const name = names[0];
    const series = finals(data, name);
    const left = standings(data, name).left.length || (series && !series.over);
    if (left && Object.hasOwn(clubs, name)) play();
    else league();
  }
  function gym() {
    show(
      "구단 훈련장",
      `<div class="arcadePanel"><h3>구단 포인트 ${data.points}P</h3>
  <small>내 구단의 다음 경기부터 레벨당 +${pointsPerLevel}점, 최대 +${maxBonus}점</small>
  ${Object.entries(abilities)
    .map(
      ([role, metrics]) =>
        `<h4>${role === "H" ? "타자" : "투수"}</h4>${metrics
          .map(([key, title]) => {
            const lv = data.levels[key];
            return `<div class="drill"><div>${title} Lv.${lv} (+${lv * pointsPerLevel})<meter min="0" max="${maxLevel}" value="${lv}"></meter></div><button data-train="${key}" ${lv === maxLevel || data.points <= lv ? "disabled" : ""}>${lv === maxLevel ? "완료" : lv + 1 + "P 훈련"}</button></div>`;
          })
          .join("")}`,
    )
    .join("")}</div>`,
    );
    for (const b of document.querySelectorAll("[data-train]"))
      b.onclick = () => {
        if (train(data, b.dataset.train)) {
          update();
          gym();
        }
      };
  }
  function tasks() {
    show(
      "도전 과제",
      `<div class="arcadePanel"><h3>과제당 구단 포인트 3P</h3>${missions
        .map((task) => {
          const [key, target, title] = task;
          return `<div class="drill"><div>${title}<small>${Math.min(target, data[key])} / ${target}</small></div><button data-claim="${key}" ${ready(task) ? "" : "disabled"}>${data.claimed.includes(key) ? "수령 완료" : ready(task) ? "3P 받기" : "도전 중"}</button></div>`;
        })
        .join("")}</div>`,
    );
    for (const b of document.querySelectorAll("[data-claim]"))
      b.onclick = () => {
        if (claim(data, b.dataset.claim)) {
          update();
          tasks();
        }
      };
  }
  $("#league").onclick = league;
  $("#gym").onclick = gym;
  $("#missions").onclick = tasks;
  return { refresh, league, nextGame };
}
