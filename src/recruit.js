import { pull, keyOf } from "./scout.js";
import { playCutscene } from "./cutscene.js";
import { cutout } from "./cutout.js";
import { stars, slotName, isStarter } from "./deck.js";
import { portrait, overall } from "./portrait.js";
import { clubLabel } from "./clubs.js";
import prizePositions from "./prize-positions.json" with { type: "json" };

const koreanClub = {
  KIA: "기아",
  LG: "엘지",
  SSG: "에스에스지",
  NC: "엔씨",
};
export function prizeTitle(c) {
  const club = koreanClub[c.club] ?? clubLabel(c.club);
  const position =
    c.role === "P"
      ? isStarter(c)
        ? "선발투수"
        : "구원투수"
      : (c.pos ?? prizePositions[`${c.year}-${c.id}`] ?? "타자");
  return `${club} ${position}`;
}

export function setupRecruit({
  book,
  account,
  show,
  unlock,
  summary,
  detail,
  save,
  tone,
  get,
  canEditLineup,
  lineup,
  label,
}) {
  const $ = (s) => document.querySelector(s);
  const byKey = new Map(book.map((c) => [keyOf(c), c]));
  const balance = () =>
    `<div class="balance"><span><i class="goldBall"></i> <b>${account.balls}</b></span><button id="owned">영입 명단 (${account.owned.length})</button></div>`;
  function list(cards) {
    return `<div id="list">${cards.map((c) => `<button data-scout="${keyOf(c)}">${summary(c)}<span>›</span></button>`).join("")}</div>`;
  }
  function bind(back) {
    const pane = $("#list");
    pane.onclick = (e) => {
      const button = e.target.closest("[data-scout]");
      if (!button) return;
      inspect(byKey.get(button.dataset.scout), back);
    };
  }
  function inspect(c, back) {
    detail(c, back);
    if (!get()) {
      $("#back").insertAdjacentHTML(
        "beforebegin",
        "<p>구단 선택 후 영입 명단에서 라인업에 넣을 수 있습니다.</p>",
      );
      return;
    }
    if (!canEditLineup()) return;
    $("#back").insertAdjacentHTML(
      "beforebegin",
      `<button class="primary wide" id="equip">라인업에 넣기</button>`,
    );
    $("#equip").onclick = () => place(c, back);
  }
  function place(c, back) {
    const teams = get().teams.map((t) => [...t]),
      team = teams[0];
    const existing = team.findIndex((x) => x.id === c.id);
    if (existing >= 0 && team[existing].role === c.role) return lineup();
    if (existing >= 0) {
      show(
        "라인업 편성",
        '<p>다른 역할로 출전 중인 선수입니다. 라인업에서 먼저 해당 선수를 교체하세요.</p><button id="editTeam" class="wide">라인업 편집</button>',
      );
      $("#editTeam").onclick = () => lineup();
      return;
    }
    show(
      "교체할 선수 선택",
      `<p>${label(c)} 선수를 넣을 자리를 선택하세요. 라인업에서 경기 시작을 누르면 적용됩니다.</p><div id="list">${team.map((x, i) => (x.role === c.role ? `<button data-replace="${i}"><small>${slotName(x, i)}</small>${summary(x)}<span>교체</span></button>` : "")).join("")}</div><button class="wide" id="back">목록으로</button>`,
    );
    $("#back").onclick = back;
    $("#list").onclick = (e) => {
      const b = e.target.closest("[data-replace]");
      if (!b) return;
      const i = Number(b.dataset.replace);
      team[i] = team[i].slot ? { ...c, slot: team[i].slot } : c;
      lineup(teams);
    };
  }
  function gallery(limit = 30) {
    const cards = account.owned
      .slice(-limit)
      .reverse()
      .map((k) => byKey.get(k));
    show(
      "영입 명단",
      `<div class="split"><small>최근 영입순 ${account.owned.length}장</small><button id="toScout">선수 영입</button></div>${cards.length ? list(cards) : "<p>영입한 선수가 여기에 모입니다.</p>"}${limit < account.owned.length ? '<button id="more">더 보기</button>' : ""}`,
    );
    $("#toScout").onclick = open;
    if (cards.length) bind(() => gallery(limit));
    if ($("#more")) $("#more").onclick = () => gallery(limit + 30);
  }
  function actions() {
    const remaining = book.length - account.owned.length;
    return `<div class="pullButtons">${[1, 10].map((n) => `<button data-pull="${n}" ${Math.min(account.balls, remaining) < n ? "disabled" : ""}>${n}회 영입 <i class="goldBall"></i>${n}</button>`).join("")}</div>${!remaining ? "<p>모든 카드를 영입했습니다.</p>" : ""}`;
  }
  function ready() {
    $("#owned").onclick = () => gallery();
    document
      .querySelectorAll("[data-pull]")
      .forEach((b) => (b.onclick = () => recruit(Number(b.dataset.pull))));
  }
  function open() {
    show(
      "선수 영입",
      `${balance()}<div class="scoutHero"><i class="goldBall"></i><b>스카우트</b></div>
   ${actions()}`,
    );
    ready();
  }
  function result(cards) {
    show(
      "영입 완료",
      `${balance()}<p>선수 ${cards.length}명을 영입했습니다. ${get() && canEditLineup() ? "선수를 눌러 라인업에 넣을 수 있습니다." : ""}</p>${list(cards)}<button class="wide" id="againScout">선수 영입으로</button>`,
    );
    bind(() => result(cards));
    $("#againScout").onclick = open;
    ready();
  }
  function recruit(count) {
    const cards = pull(book, account, count);
    if (!cards.length) return;
    save();
    cards.sort((a, b) => b.overall - a.overall);
    const c = cards[0],
      rank = stars(c.overall);
    show(
      "선수 영입",
      `<div class="cinema rank${rank}">
   <div class="prize"><i class="star"></i><i class="slab"></i>
   <div class="print">${portrait(c)}</div>
   <div class="nameplate" style="--letters:${c.name.length}"><small>${prizeTitle(c)}</small><h3></h3>${overall(c)}</div></div>
   <canvas id="reel" aria-label="투수가 던진 공이 배트에 맞고 날아와 화면을 깨뜨립니다"></canvas>
   <button id="skip">건너뛰기</button></div>`,
      { mandatory: true, full: true },
    );
    const cinema = $(".cinema"),
      skip = $("#skip");
    cutout($(".nameplate h3"), label(c));
    skip.focus({ preventScroll: true });
    skip.onclick = playCutscene(
      $("#reel"),
      getComputedStyle(cinema).getPropertyValue("--rim"),
      {
        tone,
        reveal: () => cinema.classList.add("revealed"),
        done() {
          unlock();
          skip.textContent = count === 1 ? "선수 확인" : "10명 모두 보기";
          skip.onclick = () =>
            count === 1 ? inspect(c, () => gallery()) : result(cards);
        },
      },
    );
  }
  $("#scout").onclick = open;
}
