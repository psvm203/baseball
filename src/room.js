import { clubs } from "./deck.js";
import { openLink } from "./link.js";
import { createMatch, readEntry, writeEntry } from "./versus.js";

const reasons = {
  "peer-unavailable": "방을 찾을 수 없습니다. 코드를 확인하세요.",
  "browser-incompatible": "이 브라우저는 온라인 대전을 지원하지 않습니다.",
  timeout: "상대와 연결하지 못했습니다. 네트워크를 확인하고 다시 시도하세요.",
  left: "상대가 나갔습니다.",
};
const offline = "대전 서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.";

// Find an opponent for an online match, by opening a room or joining one.
export function setupRoom({
  progress,
  account,
  players,
  names,
  get,
  show,
  close,
  selectClub,
  online,
}) {
  const $ = (s) => document.querySelector(s);
  const title = "온라인 대전";
  let link;
  function cancel() {
    link?.close();
    link = null;
  }
  // Closing the dialog gives up the room.
  $("dialog").addEventListener("close", cancel);

  function open(note = "") {
    if (!get() || !Object.hasOwn(clubs, names[0])) return selectClub();
    cancel();
    show(
      title,
      `<div role="alert" id="roomError"></div>
      <h3>방 만들기</h3>
      <div class="roomForm"><select id="roomInnings" aria-label="경기 이닝"><option value="3">3이닝</option><option value="6">6이닝</option><option value="9">9이닝</option></select><button class="primary" id="openRoom">방 만들기</button></div>
      <h3>참가하기</h3>
      <form class="roomForm"><input id="roomCode" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" required placeholder="방 코드 6자리" aria-label="방 코드"><button class="primary">참가</button></form>
      <small>내 로스터와 훈련, 패러렐 단계로 겨룹니다. 시즌 기록과 보상에는 반영되지 않습니다.</small>`,
    );
    $("#roomError").textContent = note;
    $("#openRoom").onclick = () =>
      connect(null, Number($("#roomInnings").value));
    $(".roomForm:has(#roomCode)").onsubmit = (e) => {
      e.preventDefault();
      connect($("#roomCode").value);
    };
  }
  function wait(html) {
    show(title, `${html}<button class="wide" id="cancelRoom">취소</button>`);
    $("#cancelRoom").onclick = () => open();
  }
  function connect(code, innings) {
    wait('<p role="status">연결하는 중입니다.</p>');
    const team = get().teams[0];
    const mine = writeEntry(names[0], team, progress, account);
    const current = (link = openLink(code, {
      listed: (code) =>
        wait(
          `<p class="roomCode" aria-label="방 코드 ${code}">${code}</p><p role="status">상대가 이 코드를 입력하면 경기가 시작됩니다.</p>`,
        ),
      open: () => current.send({ ...mine, innings }),
      message(data) {
        try {
          const rival = readEntry(data, players);
          const self = readEntry(mine, players);
          const length = current.hosting ? innings : data.innings;
          if (![3, 6, 9].includes(length)) throw Error(reasons.timeout);
          const sides = current.hosting ? [self, rival] : [rival, self];
          // The match owns the link from here on.
          link = null;
          close();
          online.start(
            createMatch(current, { sides, innings: length }, players, online),
          );
        } catch (error) {
          console.error(error);
          open(error.message);
        }
      },
      closed: (why) => open(reasons[why] ?? offline),
    }));
  }

  // Ask before giving up a match that is still going.
  function leave() {
    show(
      "대전 나가기",
      `<p>지금 나가면 경기가 끝나고 상대와 연결이 끊어집니다.</p>
      <button class="wide primary" id="stay">계속하기</button><button class="wide" id="leaveMatch">나가기</button>`,
    );
    $("#stay").onclick = close;
    $("#leaveMatch").onclick = online.leave;
  }
  function lost() {
    show(
      title,
      `<p>상대가 나갔거나 연결이 끊어져 경기를 계속할 수 없습니다.</p>
      <button class="wide primary" id="leaveMatch">메인으로</button>`,
      { mandatory: true },
    );
    $("#leaveMatch").onclick = online.leave;
  }
  $("#versus").onclick = () => open();
  return { leave, lost };
}
