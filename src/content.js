import {
  chapter,
  claimTier,
  emptyPick,
  nextReward,
  offers,
  reached,
  rewardLabel,
  tierXp,
} from "./program.js";
import { keyOf } from "./scout.js";

export function setupContent({
  book,
  progress: data,
  account,
  show,
  summary,
  save,
  tone,
}) {
  const $ = (s) => document.querySelector(s);
  const each = (selector, run) =>
    document.querySelectorAll(selector).forEach((b) => (b.onclick = () => run(b)));

  function refresh() {
    const waiting = reached(data) - data.tiers;
    $("#program small").textContent = waiting
      ? `보상 ${waiting}개 받기`
      : "";
    $("#program").classList.toggle("bonus", waiting > 0);
  }
  function update() {
    save();
    refresh();
    tone(760);
  }

  function program(note = "") {
    const waiting = reached(data) - data.tiers;
    const first = data.tiers - (data.tiers % chapter.length);
    show(
      "프로그램",
      `<div class="arcadePanel"><h3>챕터 ${first / chapter.length + 1}, 누적 ${data.xp.toLocaleString("ko")} XP</h3>
      ${note ? `<p role="status">${note}</p>` : ""}
      ${chapter
        .map((reward, i) => {
          const tier = first + i;
          const current = tier === data.tiers;
          const open = current && waiting > 0;
          const got = Math.max(0, Math.min(tierXp, data.xp - tier * tierXp));
          return `<div class="drill"><div>${i + 1}. ${rewardLabel(reward)}<meter min="0" max="${tierXp}" value="${got}" aria-label="${i + 1}단계 진행도"></meter></div>
          <button ${open ? 'id="claimTier"' : "disabled"}>${tier < data.tiers ? "수령 완료" : open ? (reward.stars ? "선택" : "받기") : `${got} / ${tierXp}`}</button></div>`;
        })
        .join("")}</div>`,
    );
    if (!$("#claimTier")) return;
    $("#claimTier").onclick = () => {
      const reward = nextReward(data);
      if (reward.stars && offers(book, account, data).length) return choose();
      claimTier(data, account, book);
      update();
      program(
        reward.stars
          ? `영입할 ${reward.stars}성 선수가 없어 골든볼 ${emptyPick}개를 받았습니다.`
          : `${rewardLabel(reward)}를 받았습니다.`,
      );
    };
  }
  function choose() {
    const cards = offers(book, account, data);
    show(
      rewardLabel(nextReward(data)),
      `<p>영입 명단에 추가할 선수를 한 명 고르세요.</p>
      <div id="list">${cards.map((c) => `<button data-pick="${keyOf(c)}">${summary(c)}<span>선택</span></button>`).join("")}</div>
      <button class="wide" id="back">프로그램으로</button>`,
    );
    $("#back").onclick = () => program();
    each("[data-pick]", (b) => {
      const card = cards.find((c) => keyOf(c) === b.dataset.pick);
      if (!claimTier(data, account, book, b.dataset.pick)) return;
      update();
      program(`${card.name} 선수를 영입했습니다.`);
    });
  }

  $("#program").onclick = () => program();
  return { refresh };
}
