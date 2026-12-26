import { clubLabel } from "./clubs.js";
import { standings } from "./career.js";
import { rivalStrength } from "./rivals.js";
import { clubs, deck, slotName } from "./deck.js";
import { overall, portrait } from "./portrait.js";
import { clubSymbol } from "./symbols.js";

export function rosterCards(name, team, label, manage = false) {
  const section = (title, first, end) =>
    `<h4>${title}</h4><div class="draftCards">${team
      .slice(first, end)
      .map(
        (c, i) =>
          `<button class="draftRow" ${manage ? `data-slot="${i + first}"` : ""}>${portrait(c)}<small>${manage && first === 0 ? `${i + 1}번 ` : ""}${slotName(c, i + first)}</small><b>${label(c)}</b>${overall(c)}${manage ? `<span>${clubLabel(c.club)}</span>` : ""}</button>`,
      )
      .join("")}</div>`;
  return `<div class="draftList" style="--accent:${clubs[name][1]}">${section("타자", 0, 9)}${section("투수", 9, 18)}</div>`;
}

export function draft({
  players,
  show,
  close,
  detail,
  label,
  names,
  confirmRoster,
  progress,
  canResume,
}) {
  const body = document.querySelector("#content");
  const options = { drafting: true };
  function select() {
    show(
      "구단 선택",
      `<div class="clubGrid">${Object.entries(clubs)
        .map(
          ([name, [title, color]]) =>
            `<button data-club="${name}" style="--accent:${color}">${clubSymbol(name)}<span>${name} ${title}${clubs[name][2] ? `<small style="display:block;text-align:left;font-size:12px">강점 ${clubs[name][2]}</small>` : ""}</span></button>`,
        )
        .join("")}</div>
    ${canResume ? '<button class="wide" id="resume">기존 경기 계속하기</button>' : ""}`,
      options,
    );
    body
      .querySelectorAll("[data-club]")
      .forEach((btn) => (btn.onclick = () => preview(btn.dataset.club)));
    if (canResume) body.querySelector("#resume").onclick = close;
  }
  function preview(name) {
    const drawn = deck(players, name);
    const byOverall = (a, b) => b.overall - a.overall;
    const team = [
      ...drawn.slice(0, 9),
      ...drawn.slice(9, 14).sort(byOverall),
      ...drawn.slice(14).sort(byOverall),
    ];
    const season = standings(progress, name);
    const opponent =
      season.left[0] ?? season.table.find((row) => row.club !== name).club;
    roster(name, team, opponent);
  }
  function roster(name, team, opponent) {
    show(
      name + " " + clubs[name][0],
      `${rosterCards(name, team, label)}
    <div class="draftActions">
    <button id="reselect">다시 선택</button><button class="primary" id="startDeck">이 로스터로 시작</button></div>`,
      { ...options, hideClose: !canResume },
    );
    document
      .querySelector(".dialogTitle h2")
      .insertAdjacentHTML("afterbegin", clubSymbol(name));
    body.querySelector("#reselect").onclick = select;
    body.querySelectorAll(".draftRow").forEach((row, index) => {
      row.onclick = () => {
        const scrollTop = body.scrollTop;
        const scrollLeft = body.querySelector(".draftList").scrollLeft;
        detail(team[index], () => {
          roster(name, team, opponent);
          body.querySelector(".draftList").scrollLeft = scrollLeft;
          body.scrollTop = scrollTop;
          body
            .querySelectorAll(".draftRow")
            [index].focus({ preventScroll: true });
        });
        body.querySelector("#back").focus({ preventScroll: true });
      };
    });
    body.querySelector("#startDeck").onclick = () => {
      names.splice(0, 2, name, opponent);
      close();
      const { number } = standings(progress, name);
      confirmRoster([
        team,
        deck(players, opponent, [], rivalStrength(number)),
      ]);
    };
  }
  select();
}
