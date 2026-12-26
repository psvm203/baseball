import { seasonYear } from "./career.js";
import { peakSeason } from "./rivals.js";
import { abilityRatings, drills, maxBonus, pointsPerLevel } from "./abilities.js";
import { setupBackups } from "./backups.js";
import { setupArcade } from "./arcade.js";
import { setupContent } from "./content.js";
import { quirks, quirkOf, hasQuirk } from "./quirks.js";
import { gameMvp, parallelLevel, parallelSteps } from "./parallel.js";
import {
  available,
  rotate,
  seat,
  slotName,
  whip,
  topPitchingStat,
} from "./deck.js";
import { draft, rosterCards } from "./draft.js";
import { profile } from "./hands.js";
import { clubSymbol } from "./symbols.js";
import { setupRecruit } from "./recruit.js";
import { setupRoom } from "./room.js";
import { keyOf } from "./scout.js";
import { portrait, photoCount, overall } from "./portrait.js";
import { cutout } from "./cutout.js";
import { clubLabel, clubSearchKey, currentClub } from "./clubs.js";
export function setupMenus({
  session,
  snapshot,
  progress,
  openHome,
  book,
  account,
  save,
  tone,
  players,
  get,
  confirmRoster,
  reset,
  changePitcher,
  online,
  getMatch,
  label,
  names,
  logRow,
}) {
  const $ = (selector) => document.querySelector(selector);
  const dialog = $("dialog"),
    body = $("#content");
  const close = () => dialog.close();
  const unlock = () => {
    required = false;
    $("#closeDialog").hidden = false;
  };
  $("#closeDialog").onclick = close;
  let required = false;
  dialog.oncancel = (e) => {
    if (required) e.preventDefault();
  };
  dialog.onclick = (e) => {
    if (required) return;
    if (
      e.target === dialog &&
      (e.clientX < dialog.getBoundingClientRect().left ||
        e.clientX > dialog.getBoundingClientRect().right)
    )
      close();
  };
  function show(
    title,
    html,
    {
      mandatory = false,
      drafting = false,
      hideClose = false,
      full = false,
    } = {},
  ) {
    required = mandatory;
    $("#closeDialog").hidden = required || hideClose;
    dialog.classList.toggle("draft", drafting);
    dialog.classList.toggle("full", full);
    cutout($(".dialogTitle h2"), title);
    body.innerHTML = html;
    body.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
  }
  setupBackups({ session, snapshot, show, players, book });
  function selectClub() {
    draft({
      players,
      progress,
      show,
      close,
      detail,
      label,
      names,
      confirmRoster,
      canResume: !!get(),
    });
  }
  const options = (list) => list.map((x) => `<option>${x}</option>`).join("");
  const countPlayers = (cards) =>
    new Set(cards.map((c) => c.id)).size.toLocaleString("ko");
  const playerCount = countPlayers(players);
  const stat = (c) => {
    if (c.role === "H") return `타율 ${c.avg}, ${c.hr}홈런, OPS ${c.ops}`;
    const [name, value] = topPitchingStat(c);
    return `ERA ${c.era}, ${value}${name === "승리" ? "승" : name}, ${c.so}K`;
  };
  const fieldSummary = (c, sort) => {
    if (sort === "dWAR") return `${c.pos ?? "야수"}, dWAR ${c.dWAR.toFixed(2)}`;
    if (sort === "sb") return `도루 ${c.sb}, 실패 ${c.cs}, 3루타 ${c.triple}`;
    if (sort === "caught")
      return `포수, 도루 저지 ${c.caught}, 허용 ${c.allowedSteals}`;
    if (sort === "chances")
      return `${c.pos}, 수비 기회 ${c.chances}, 실책 ${c.errors}`;
    return stat(c);
  };
  const summary = (c, sort, showStats = true) => {
    const stats = showStats
      ? `<small>${profile(c) ? profile(c) + ", " : ""}${fieldSummary(c, sort)}</small>`
      : "";
    return `${portrait(c)}<span><b>${label(c)}</b> ${overall(c)} <small class="clubName">${clubLabel(c.club)}</small>${stats}</span>`;
  };
  const quirkTag = (c) => {
    const quirk = quirkOf(c);
    return quirk ? `<span class="quirk"><i>${quirk.label}</i></span>` : "";
  };
  // Growth belongs to the player's own copy, never to the CPU's.
  function growth(c) {
    const pxp = account.pxp[keyOf(c)] ?? 0;
    const level = parallelLevel(pxp);
    const next = parallelSteps[level];
    return `<div class="growth"><b>패러렐 ${level} / ${parallelSteps.length}</b><small>${next ? `${pxp} / ${next} PXP` : `${pxp} PXP, 최고 단계`}</small><meter min="0" max="${next ?? 1}" value="${next ? pxp : 1}" aria-label="패러렐 진행도"></meter><small>내 팀으로 출전해 활약하면 성장합니다. 단계마다 ${c.role === "H" ? "" : "피"}안타 확률이 ${c.role === "H" ? "증가" : "감소"}합니다.</small></div>`;
  }
  function sliders(c, levels) {
    const compact = levels === undefined;
    const max = compact ? 100 : 100 + maxBonus;
    const values = abilityRatings(c, levels);
    return `<span class="abilities${compact ? " compact" : ""}">${values
      .map(
        ({ key, label, base, bonus, total }) =>
          `<span class="ability" data-ability="${key}">
        <span>${label}</span>
        <span class="abilityTrack" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${total}" aria-valuetext="${compact ? `기본 ${base}점` : `기본 ${base}, 훈련 ${bonus}, 합계 ${total}`}" style="--base:${(base * 100) / max}%;--total:${(total * 100) / max}%"></span>
        ${!compact ? `<span class="breakdown">${base} + ${bonus}</span>` : ""}
        <strong>${total}</strong>
      </span>`,
      )
      .join("")}</span>`;
  }
  function detail(c, back, levels = progress.levels, mine = true) {
    const quirk = quirkOf(c);
    const stats =
      c.role === "H"
        ? {
            타석: c.pa,
            안타: c.h,
            타율: c.avg,
            출루율: c.obp,
            장타율: c.slg,
            홈런: c.hr,
            득점: c.runs ?? "–",
            타점: c.rbi,
            루타: c.tb ?? "–",
            볼넷: c.bb,
            도루: c.sb ?? "–",
            WAR: c.WAR?.toFixed(2) ?? "–",
            oWAR: c.oWAR?.toFixed(2) ?? "–",
            dWAR: c.dWAR?.toFixed(2) ?? "–",
          }
        : {
            선발: c.starts ?? "–",
            이닝: Math.floor(c.outs / 3),
            ERA: c.era,
            WHIP: whip(c),
            탈삼진: c.so,
            승리: c.w,
            세이브: c.sv,
            홀드: c.hold,
            피안타: c.h,
            피홈런: c.hr,
            볼넷: c.bb,
          };
    show(
      label(c),
      `<div class="bio">${portrait(c)}${overall(c)}</div>
    <div class="abilityHeader"><b>능력치</b></div>
    ${sliders(c, levels)}
    ${quirk ? `<div class="quirkNote"><b>특성</b><i>${quirk.label}</i><small>${quirk.note}</small></div>` : ""}
    ${mine ? growth(c) : ""}
    <div class="detail">${Object.entries({ 경기: c.games, ...stats })
      .map(([key, v]) => `<div><small>${key}</small><b>${v}</b></div>`)
      .join("")}</div>
    <button id="back">${back ? "목록으로" : "닫기"}</button>`,
    );
    $("#back").onclick = back || close;
  }
  function browse(choose, role = "", state = { sort: "overall" }) {
    const owned = choose && new Set(account.owned);
    const pool = choose
      ? book.filter((c) => c.role === role && owned.has(keyOf(c)))
      : book;
    show(
      choose ? "선수 교체" : "선수 도감",
      `
      <input id="query" type="search" placeholder="선수 이름, KBO ID, 현재 또는 과거 구단명" aria-label="선수 검색">
      <div class="filters"><select id="role" aria-label="역할"><option value="">투타 전체</option><option value="H">타자</option><option value="P">투수</option></select>
      <select id="club" aria-label="구단"><option value="">전 구단</option>${options([...new Set(pool.map((c) => currentClub(c.club)))].sort((a, b) => a.localeCompare(b, "ko")))}</select>
      <select id="year" aria-label="전성기 연도"><option value="">전 연도</option>${options([...new Set(pool.map((c) => c.year))].sort((a, b) => b - a))}</select></div>
      <div class="filters">
        <select id="sort" aria-label="기록 정렬"><option value="overall">오버롤 높은 순</option><option value="overallAsc">오버롤 낮은 순</option><option value="">전성기 점수순</option><option value="sb">도루 많은 순</option><option value="dWAR">수비 dWAR 높은 순</option><option value="chances">수비 기회 많은 순</option><option value="caught">도루 저지 많은 순</option></select>
        <select id="pos" aria-label="주포지션"><option value="">전체 포지션</option>${options([...new Set(pool.map((c) => c.pos).filter(Boolean))])}</select>
        <select id="quirk" aria-label="특성"><option value="">전체 특성</option>${quirks
          .filter((q) => !role || q.role === role)
          .map((q) => `<option value="${q.id}">${q.label}</option>`)
          .join("")}</select>
      </div>
      ${choose ? '<div class="split"><small id="found"></small><button id="cancel">라인업으로</button></div>' : ""}
      <div id="list"></div><button id="more">더 보기</button>`,
    );
    if (choose) $("#cancel").onclick = () => choose();
    const keys = ["query", "role", "club", "year", "sort", "pos", "quirk"];
    for (const k of keys) $("#" + k).value = state[k] || "";
    if (role) {
      $("#role").value = role;
      $("#role").disabled = true;
    }
    function filter(limit = 30) {
      for (const k of keys) state[k] = $("#" + k).value;
      const search = state.query.trim().toLowerCase();
      const ascending = state.sort === "overallAsc";
      const field = ascending ? "overall" : state.sort;
      const found = pool.filter(
        (c) =>
          (c.name.toLowerCase().includes(search) ||
            c.id === search ||
            clubSearchKey(c.club).toLowerCase().includes(search)) &&
          (!state.role || state.role === c.role) &&
          (!state.club || state.club === currentClub(c.club)) &&
          (!state.pos || c.pos === state.pos) &&
          (!state.quirk || hasQuirk(c, state.quirk)) &&
          (!field || c[field] != null) &&
          (!state.year || Number(state.year) === c.year),
      );
      if (field)
        found.sort((a, b) =>
          ascending ? a[field] - b[field] : b[field] - a[field],
        );
      if (choose)
        $("#found").textContent =
          `${found.length}장, 보유 ${role === "H" ? "타자" : "투수"} ${pool.length}장`;
      $("#list").innerHTML =
        found
          .slice(0, limit)
          .map(
            (c, i) =>
              `<button data-index="${i}" class="${choose ? "" : "bookCard"}"><small>${c.role === "H" ? "타자" : "투수"}</small>${summary(c, field, !!choose)}<span>${choose ? "선택" : "›"}</span>${choose ? "" : sliders(c) + quirkTag(c)}</button>`,
          )
          .join("") ||
        (choose && !pool.length
          ? "<p>교체할 선수가 없습니다. 선수 뽑기에서 선수를 영입하세요.</p>"
          : "<p>조건에 맞는 선수가 없습니다.</p>");
      $("#list").onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const c = found[b.dataset.index];
        if (choose) return choose(c);
        state.scroll = body.scrollTop;
        state.limit = limit;
        detail(c, () => browse(null, "", state));
      };
      $("#more").hidden = found.length <= limit;
      $("#more").onclick = () => filter(limit + 40);
    }
    keys.forEach((k) => ($("#" + k).oninput = () => filter()));
    filter(state.limit);
    body.scrollTop = state.scroll || 0;
  }
  function bullpen() {
    const g = get(),
      side = seat(g);
    show(
      "불펜 교체",
      `<p>교체한 투수는 이번 경기에서 다시 등판할 수 없습니다.</p><div id="list">${available(
        g,
        side,
      )
        .map(
          (i) =>
            `<button data-relief="${i}">${summary(g.teams[side][i])}<span>등판</span></button>`,
        )
        .join("")}</div>`,
    );
    for (const b of body.querySelectorAll("[data-relief]"))
      b.onclick = () => {
        close();
        changePitcher(Number(b.dataset.relief));
      };
  }
  const canEditLineup = () => get().pendingStart || get().over;
  function lineup(
    teams = get().teams.map((t) => [...t]),
    { innings = get().innings, side = 0, manage = false } = {},
  ) {
    const redraw = () => lineup(teams, { innings, side, manage });
    const locked = !canEditLineup();
    if (locked && !manage) return;
    const saveOnly = manage && get().pendingStart;
    function lineupControl(i) {
      if (i >= 14) return "";
      if (i < 9)
        return `<button data-up="${i}" aria-label="${i + 1}번 타순 올리기">${i ? "↑" : "↓"}</button>`;
      return i === 9
        ? '<small class="today">등판</small>'
        : `<button data-start="${i}">선발로</button>`;
    }
    show(
      manage ? "로스터 관리" : "라인업 편성",
      `
      ${
        manage
          ? `<h3>${clubSymbol(names[0])} ${names[0]}</h3>`
          : `<div class="filters">${names.map((n, i) => `<button class="${i === side ? "selected" : ""}" id="side${i}">${n} (${i ? "CPU" : "나"})</button>`).join("")}
      <select id="innings" aria-label="경기 이닝">${options(["3이닝", "6이닝", "9이닝"])}</select></div>`
      }
      <div id="lineup" class="${manage ? "roster" : "lineupRows"}">${
        manage
          ? rosterCards(names[side], teams[side], label, true)
          : teams[side]
              .map(
                (
                  c,
                  i,
                ) => `<div><button data-slot="${i}"><small>${i < 9 ? i + 1 + "번<br>" : ""}${slotName(c, i)}</small>${summary(c)}</button>
      ${lineupControl(i)}</div>`,
              )
              .join("")
      }</div>
      <div class="sticky">${locked ? "<small>경기 중에는 라인업을 변경할 수 없습니다.</small>" : `<button class="primary wide" id="play">${saveOnly ? "로스터 저장" : "이 라인업으로 경기 시작"}</button>`}</div>`,
      { drafting: manage },
    );
    if (locked) {
      for (const button of body.querySelectorAll("[data-slot]"))
        button.disabled = true;
      return;
    }
    if (manage) {
      $("#lineup").insertAdjacentHTML(
        "beforebegin",
        '<button class="wide" id="edit">라인업 및 이닝 변경</button><button class="wide" id="newClub">구단 다시 선택</button>',
      );
      $("#edit").onclick = () => lineup(teams);
      $("#newClub").onclick = selectClub;
    }
    if (!manage) {
      $("#innings").value = innings + "이닝";
      $("#innings").onchange = (e) => (innings = parseInt(e.target.value));
      for (const i of [0, 1])
        $("#side" + i).onclick = () => lineup(teams, { innings, side: i });
    }
    $("#lineup").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const t = teams[side];
      if (b.dataset.start !== undefined) {
        const i = Number(b.dataset.start);
        [t[9], t[i]] = [t[i], t[9]];
        const top = body.scrollTop;
        redraw();
        body.scrollTop = top;
        return;
      }
      if (b.dataset.up !== undefined) {
        const i = Number(b.dataset.up),
          j = i ? i - 1 : 1;
        [t[i], t[j]] = [t[j], t[i]];
        const top = body.scrollTop;
        redraw();
        body.scrollTop = top;
        return;
      }
      const i = Number(b.dataset.slot);
      browse((c) => {
        if (c) {
          const j = t.findIndex((other) => other.id === c.id);
          if (j >= 0 && j !== i && t[j].role !== c.role) {
            $("#found").textContent = "이미 다른 역할로 편성된 선수입니다.";
            return;
          }
          if (j >= 0) [t[i], t[j]] = [t[j], t[i]];
          else t[i] = t[i].slot ? { ...c, slot: t[i].slot } : c;
        }
        redraw();
      }, t[i].role);
    };
    $("#play").onclick = () => {
      close();
      if (saveOnly) {
        get().teams[0] = teams[0];
        save();
        return;
      }
      reset(teams, innings, get().over ? undefined : get().finalRound);
    };
  }
  function mvpCard(g) {
    const best = gameMvp(g);
    const card = best && players.find((c) => keyOf(c) === best.key);
    if (!card) return "";
    const line =
      card.role === "H"
        ? `${best.pa}타석 ${best.h}안타${best.hr ? ` ${best.hr}홈런` : ""}`
        : `${Math.floor(best.outs / 3)}${best.outs % 3 ? ` ${best.outs % 3}/3` : ""}이닝 ${best.k}탈삼진`;
    return `<div class="mvp">${portrait(card)}<span><small>오늘의 선수</small><b>${label(card)}</b><small>${line}</small></span></div>`;
  }
  function result() {
    const g = get();
    const n = Math.max(g.innings, g.lines[0].length);
    const mine = seat(g);
    const match = getMatch();
    const title = g.over
      ? g.runs[0] === g.runs[1]
        ? "무승부"
        : g.runs[mine] > g.runs[1 - mine]
          ? names[mine] + " 승리!"
          : names[mine] + " 패배"
      : "스코어보드";
    const rematch = () => {
      if (match.closed) return ["상대가 나갔습니다", "disabled"];
      if (match.again.mine) return ["상대의 응답을 기다리는 중", "disabled"];
      return [match.again.rival ? "재대결 수락" : "재대결", ""];
    };
    show(
      title,
      `<div class="totals">${names.map((name, i) => `<span class="team${i}">${clubSymbol(name)}<span>${name}</span><b>${g.runs[i]}</b></span>`).join("")}</div>
      <div class="table"><table><thead><tr><th>팀</th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join("")}<th>R</th><th>H</th><th>E</th></tr></thead>
      <tbody>${names.map((name, i) => `<tr><td>${name}</td>${Array.from({ length: n }, (_, j) => `<td>${g.lines[i][j] ?? "–"}</td>`).join("")}<td class="mark">${g.runs[i]}</td><td>${g.hits[i]}</td><td>${g.errors[i]}</td></tr>`).join("")}</tbody></table></div>
      ${g.over ? mvpCard(g) : ""}
      ${g.over && match ? `<button class="primary wide" id="rematch" ${rematch()[1]}>${rematch()[0]}</button><button class="wide" id="leaveMatch">나가기</button>` : ""}
      ${g.over && !match ? `<button id="reward" class="wide"><i class="goldBall"></i> +${g.reward}${g.report ? ", 훈련 +" + g.report.points + "P" + (g.report.xp ? ", " + g.report.xp + " XP" : "") : ""} 메인으로 ›</button>${g.report?.season ? `<button id="seasonResult" class="wide">${g.report.crown ? "한국시리즈 우승!" : g.report.final ? "포스트시즌 성적 보기" : (g.report.champion ? "정규 우승! " : "") + seasonYear(g.report.season) + " 시즌 성적 보기"} ›</button>` : ""}<button class="primary wide" id="rematch">재대결</button><button class="wide" id="change">라인업 변경</button>` : ""}
      <small>E 실책</small><p>득점 기록</p>${
        g.log
          .filter((e) => e.scored)
          .map(logRow)
          .join("") || "<small>득점이 없습니다.</small>"
      }`,
    );
    if (g.over && match) {
      $("#rematch").onclick = () => {
        match.rematch();
        if (g === get()) result();
      };
      $("#leaveMatch").onclick = online.leave;
    } else if (g.over) {
      $("#reward").onclick = () => {
        close();
        openHome();
      };
      if ($("#seasonResult")) $("#seasonResult").onclick = arcade.league;
      if (g.finalRound) {
        $("#seasonResult")?.classList.add("primary");
        $("#rematch").textContent = "일반 경기로 재대결";
        $("#rematch").classList.remove("primary");
      }
      $("#rematch").onclick = () => {
        close();
        reset(rotate(g.teams), g.innings);
      };
      $("#change").onclick = () => lineup();
    }
  }
  $("#cards").onclick = (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const g = get();
    const side = Number(btn.classList.contains("team1"));
    detail(
      players.find((c) => c.role + c.id === btn.dataset.id),
      null,
      g.growth
        ? g.growth[side].training
        : side
          ? Object.fromEntries(drills.map(([key]) => [key, g.rivalLevel ?? 0]))
          : (g.training ?? {}),
      side === seat(g),
    );
  };
  $("#book").onclick = () => browse();
  $("#roster").onclick = () => lineup(undefined, { manage: true });
  $("#score").onclick = result;
  $("#history").onclick = () =>
    show(
      "경기 기록",
      get().log.map(logRow).join("") || "<p>1회 초, 경기 시작</p>",
    );
  const help = () =>
    show(
      "게임 방법",
      `
    <h4>공격 (${names[seat(get())]})</h4><p>투구 시작을 누르고 공이 흰색 존에 도착할 때 한 번 더 눌러 스윙하세요. 화면의 구장이나 스페이스바로도 조작할 수 있습니다. 스윙하지 않으면 공을 지켜봅니다.</p>
    <h4>수비</h4><p>스트라이크존 안이나 주변을 누르면 그 위치에 목표가 고정되고 상하좌우에 구종 버튼이 나타납니다. 버튼을 누르면 던집니다. 처음 누른 채 원하는 구종 쪽으로 끌고 놓아도 바로 던집니다. 위쪽은 패스트볼이고 나머지 세 방향은 투수마다 다릅니다. 다른 곳을 누르면 목표가 옮겨지고, Esc를 누르면 사라집니다. 제구가 낮거나 지친 투수의 공은 목표에서 벗어날 수 있습니다.</p>
    <h4>온라인 대전</h4><p>한 명이 방을 만들고 다른 한 명이 방 코드를 입력하면 시작합니다. 수비할 때는 직접 던지고 공격할 때는 상대가 던진 공을 칩니다. 방을 만든 쪽이 먼저 공격하고, 재대결할 때마다 순서를 바꿉니다. 양 팀 모두 자기 로스터와 훈련, 패러렐 단계를 그대로 사용합니다.</p>
    <h4>주루</h4><p>타구가 나오면 주자는 수비와 동시에 자동으로 움직입니다. 땅볼에는 바로 뛰고, 뜬공에는 베이스 근처에서 지켜보다가 잡히면 돌아가거나 태그업합니다. 송구보다 먼저 닿을 수 있다고 판단하면 한 베이스를 더 노립니다.</p>
    <h4>야수 수비</h4><p>야수는 타구가 떨어질 곳으로 직접 달려가 잡습니다. 닿을 수 있는 뜬공은 잡아내고, 빠듯한 타구에는 몸을 던지며, 놓치면 빠진 공을 다시 쫓습니다. 나머지 야수는 베이스 커버, 중계와 백업에 들어갑니다. 공을 잡으면 주자와 아웃 상황에 따라 송구할 곳과 병살 시도를 자동으로 결정합니다. 수비가 높을수록 빨리 움직이고 강하게 던지며 다이빙 캐치에 자주 성공합니다.</p>
    <h4>경기 규칙</h4><p>3, 6, 9이닝과 최대 연장 3회로 진행합니다. 희생플라이, 포스 아웃, 실책과 주루사를 반영합니다. 수비 중 불펜 버튼으로 투수를 교체할 수 있습니다. 재대결하면 다음 선발이 등판합니다. 점수판을 누르면 이닝별 기록이 보입니다.</p>
    <h4>선수 구성</h4><p>구단별 3성 이하 선수 중 포지션별 야수 8명과 지명타자, 선발 5명과 불펜 4명을 뽑습니다. 라인업에서 선발을 지정할 수 있습니다. 별 등급은 오버롤 0~19는 1성, 20~39는 2성, 40~59는 3성, 60~79는 4성, 80~100은 5성입니다.</p>
    <h4>상대 전력</h4><p>시즌이 지날수록 상대 구단이 더 높은 등급의 선수를 기용하고 훈련 단계도 올립니다. ${peakSeason}번째 시즌에 최고 단계가 됩니다. 시즌은 구단마다 따로 셉니다.</p>
    <h4>특성과 패러렐</h4><p>전성기 시즌 기록이 뛰어난 선수는 가장 두드러진 특성 하나를 가집니다. 특성은 양 팀 모두에게 적용되며 선수 상세 화면에서 확인할 수 있습니다. 내 팀으로 출전한 선수는 안타, 출루, 타점, 아웃과 탈삼진으로 PXP를 얻고 최대 5단계까지 성장합니다.</p>
    <h4>프로그램</h4><p>경기로 XP를 모으면 프로그램에서 골든볼, 구단 포인트와 선수 선택권을 받습니다.</p>
    <h4>선수 영입</h4><p>영입 명단에서 선수를 눌러 다음 경기 라인업에 넣을 수 있습니다. 구단을 변경해도 영입 명단은 유지됩니다.</p>
    <p>매 투구가 끝나면 이 브라우저에 자동 저장합니다. 라인업에서 양 팀의 선수를 직접 바꿀 수 있습니다.</p>
    <details><summary>기록과 출처</summary>
    <h4>능력치의 효과</h4>
    <p>화면의 능력치(기본 + 훈련)가 경기 판정을 직접 결정합니다. 컨택은 헛스윙을 줄이고 안타를 늘립니다. 파워는 홈런과 2루타를 늘립니다. 수비는 실책을 줄이고 수비 범위, 송구와 다이빙 캐치를 높입니다. 주루는 추가 진루와 3루타에 쓰입니다.</p>
    <p>제구가 높으면 스트라이크를 더 잘 던지고, 직접 조준한 공이 목표에 가깝게 들어갑니다. 구위는 헛스윙을 늘리고 안타와 홈런을 줄입니다. 변화는 변화구의 궤적과 헛스윙에 쓰입니다. 체력은 지치기 전까지 던질 수 있는 투구 수를 정하며, 지치면 제구가 흔들리고 맞기 쉬워집니다.</p>
    <h4>능력치 계산</h4>
    <p>스탯티즈 전성기 시즌 기록을 바탕으로 타자는 타자끼리, 투수는 투수끼리 각 능력치의 백분위를 계산합니다. 같은 기록은 같은 점수를 받고, 항목별 최고 기록은 100점입니다. 출전 기회가 적은 선수의 비율 기록은 표본 크기를 고려해 보정합니다.</p>
    <p>타자의 컨택은 안타와 삼진, 파워는 추가 루타와 홈런, 수비는 dWAR, 주루는 도루 성공과 실패 및 3루타를 반영합니다.</p>
    <p>투수의 제구는 볼넷 억제율, 구위는 탈삼진과 피안타 및 피홈런 억제, 체력은 투구 이닝을 반영합니다. 변화는 탈삼진율을 통해 추정합니다. 변화가 높을수록 변화구가 더 크게 휘고 헛스윙을 유도하기 쉽습니다.</p>
    <p>도감 목록에는 기본 능력치를 100점 만점으로 표시합니다. 선수 상세 화면에서는 훈련 단계마다 ${pointsPerLevel}점씩 최대 ${maxBonus}점을 더한 합계를 확인할 수 있습니다. 훈련은 다음 경기부터 적용됩니다.</p>
    <p>1982–2026 KBO 정규시즌의 타격 및 투구 기록에 나온 선수 ID ${playerCount}명, 역할별 ${players.length.toLocaleString("ko")}장입니다. 선수 도감에서는 타율이 ‘-’인 타자와 평균자책점(ERA)이 ‘-’인 투수의 카드를 제외합니다. 같은 이름은 ID로 구별합니다. 등록만 하고 해당 표에 기록이 없는 선수는 포함되지 않습니다.</p>
    <p>소속은 전성기 당시 구단명을 먼저 쓰고 이름이 바뀐 경우 해태(현 KIA)처럼 현재 구단명을 병기합니다. 구단 필터는 현재 10개 구단 기준입니다. 해체된 현대 계열(삼미, 청보, 태평양, 현대)과 쌍방울은 선수단 이동을 고려해 각각 키움과 SSG로 분류했습니다. 이 두 분류는 KBO 공식 구단 계보와 다릅니다.</p>
    <p>타자는 타석 수로 보정한 OPS, 투수는 이닝으로 보정한 평균자책점과 세이브와 홀드를 기준으로 전성기를 골랐습니다. 기록이 없는 항목은 –로 표시합니다.</p>
    <p>전성기 시즌의 투타 기록은 <a href="https://www.statiz.co.kr/stats/?m=main" target="_blank" rel="noopener">스탯티즈 시즌기록실</a>에서 확인했습니다. 수비 중인 야수의 평균 수비 능력치가 높으면 실책이 줄고, 야수마다의 수비 능력치는 수비 범위와 송구에 반영됩니다. dWAR이 없으면 능력치 계산에만 0을 적용합니다. 주포지션, 수비 기회, 실책과 포수 도루 저지는 KBO 기록을 사용합니다.</p>
    <p>오버롤(OVR)은 전성기 시즌의 기록을 0~100점으로 환산한 게임 평점입니다. 타자는 타석과 리그 대비 OPS, 도루 성공과 실패를 반영합니다. 투수는 이닝과 세이브와 홀드, 리그 대비 평균자책점과 탈삼진과 볼넷을 반영합니다. 출전량이 적으면 성적의 영향을 줄입니다. 오버롤은 경기 결과에 추가로 반영되지 않습니다.</p>
    <p>투수별 구종은 2023~2026 정규시즌 투구 기록을 참고했습니다. 카드 연도와 다를 수 있습니다. 일부 은퇴 선수는 기사에서 확인한 구종을 사용하며 구사율 순위와 다를 수 있습니다. 궤적과 결과 확률은 게임용 모형입니다.</p><p>구종 자료, <a href="https://huggingface.co/datasets/slothman3878/kbo_playbyplay" target="_blank" rel="noopener">slothman3878, KBO Play-by-Play</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, 선수별 상위 구종으로 집계</p><p>선수 ${photoCount.toLocaleString("ko")}명의 실제 사진을 수록했습니다. KBO 등록 사진과 공개 자료 사진은 카드 시즌과 다를 수 있습니다. 사진을 확보하지 못한 선수는 기본 프로필을 표시합니다.</p><p>선수와 관중 3D 모델, <a href="https://github.com/google/GNM" target="_blank" rel="noopener">Google GNM Body</a>, <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener">Apache License 2.0</a>, 유니폼과 장비를 더해 변형</p>
    <p>출처, <a href="https://www.koreabaseball.com/Record/Player/HitterBasic/Basic1.aspx" target="_blank" rel="noopener">KBO 타자 기록</a>, <a href="https://www.koreabaseball.com/Record/Player/PitcherBasic/Basic1.aspx" target="_blank" rel="noopener">투수 기록</a>, <a href="https://www.koreabaseball.com/Record/Player/Runner/Basic.aspx" target="_blank" rel="noopener">주루 기록</a>, <a href="https://www.koreabaseball.com/Record/Player/Defense/Basic.aspx" target="_blank" rel="noopener">수비 기록</a>, <a href="https://www.koreabaseball.com/Record/Retire/Hitter.aspx?playerId=93607" target="_blank" rel="noopener">은퇴 선수 기록</a></p>
    </details>`,
    );
  setupRecruit({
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
  });
  const room = setupRoom({
    progress,
    account,
    players,
    names,
    get,
    show,
    close,
    selectClub,
    online,
  });
  const arcade = setupArcade({
    progress,
    show,
    close,
    save,
    names,
    players,
    get,
    reset,
    selectClub,
    tone,
  });
  const content = setupContent({
    book,
    progress,
    account,
    show,
    summary,
    save,
    tone,
  });
  return {
    league: arcade.league,
    nextGame: arcade.nextGame,
    refresh() {
      arcade.refresh();
      content.refresh();
    },
    result,
    selectClub,
    bullpen,
    help,
    close,
    leave: room.leave,
    lost: room.lost,
  };
}
