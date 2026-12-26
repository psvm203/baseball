import { edition } from "./league.js";
import { encodeBackup, readBackup } from "./storage.js";

function download(text, name) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function summary({ g, names, account, progress }) {
  const matchup = g
    ? `${names[0]} ${g.runs[0]} : ${g.runs[1]} ${names[1]}, ${g.over ? "종료" : Math.floor(g.half / 2) + 1 + "회 " + (g.half % 2 ? "말" : "초")}`
    : "구단 선택 전";
  return `<div class="saveSummary"><b>${matchup}</b><small>통산 ${progress.games}경기, 영입 ${account.owned.length}명<br>골든볼 ${account.balls}개, 훈련 ${progress.points}P</small></div>`;
}
export function setupBackups({ session, snapshot, show, players, book }) {
  const $ = (s) => document.querySelector(s);
  function preview(text) {
    const state = readBackup(text, players, book);
    show(
      "백업 복원 확인",
      `<div class="arcadePanel"><h3>현재 진행 상황</h3>${summary(snapshot())}
   <h3>복원할 진행 상황</h3>${summary(state)}
   <p>현재 경기, 시즌, 영입과 훈련 기록, 타격 설정을 교체하고 게임을 다시 엽니다. 교체 직전 기록은 한 번 되돌릴 수 있습니다.</p>
   <div role="alert" id="backupError"></div>
   <button class="wide primary" id="confirmBackup">이 기록으로 복원</button>
   <button class="wide" id="cancelBackup">취소</button></div>`,
    );
    $("#cancelBackup").onclick = open;
    $("#confirmBackup").onclick = () => {
      const error = session.write(state, true, snapshot());
      if (error) $("#backupError").textContent = error;
      else location.reload();
    };
  }
  function slotRow(slot) {
    const { id, state, raw, damaged } = slot;
    const current = id === session.active;
    const label = damaged
      ? "읽기 오류"
      : state
        ? state.names[0] + ", 통산 " + state.progress.games + "경기"
        : "빈 슬롯";
    return `<div class="saveSlot ${current ? "current" : ""}">
      <div><b>${id}번${current ? " (현재)" : ""}</b><small>${label}</small></div>
      ${!current || raw === null ? `<button data-open="${id}">${raw === null ? "새 게임" : damaged ? "원본 확인" : "불러오기"}</button>` : ""}
      ${raw !== null ? `<button data-delete="${id}">삭제</button>` : ""}
    </div>`;
  }
  function change(slot, action) {
    const error = session.manage(slot, action);
    if (error) {
      $("#backupError").textContent = error;
      $("#backupError").scrollIntoView({ block: "nearest" });
    } else if (action === "delete" && slot.id !== session.active) open();
    else location.reload();
  }
  function confirmDelete(slot) {
    show(
      `${slot.id}번 세이브 삭제`,
      `
      ${slot.state ? summary(slot.state) : "<p>읽을 수 없는 저장 기록입니다.</p>"}
      <p>이 슬롯의 진행 상황과 복원 기록을 모두 삭제합니다. 삭제한 기록은 되돌릴 수 없습니다.</p>
      <div role="alert" id="backupError"></div>
      <button class="wide" id="cancelDelete">취소</button>
      <button class="wide" id="confirmDelete">${slot.id}번 영구 삭제</button>`,
    );
    $("#cancelDelete").onclick = open;
    $("#confirmDelete").onclick = () => change(slot, "delete");
    $("#cancelDelete").focus();
  }
  function open() {
    let undo;
    let slots = [];
    try {
      slots = session.list();
      undo = session.undo();
    } catch {
      /* Allow downloads even with storage disabled. */
    }
    show(
      "저장 관리",
      `<div class="arcadePanel">
     <div role="alert" id="backupError"></div>
     ${slots.map(slotRow).join("")}
     <h3>${session.active}번, 현재 진행 상황 및 백업</h3>${summary(snapshot())}
     <p>${$("#saveStatus").textContent ? "자동 저장이 중단됐습니다. 진행 상황을 파일로 내려받으세요." : "현재 브라우저에 자동 저장됩니다. 사이트 데이터를 지우거나 기기를 바꾸기 전에 파일로 보관하세요."}</p>
     ${session.warning && session.original != null ? '<button class="wide" id="restartSaving">현재 진행 상황으로 저장 재개</button>' : ""}
     <button class="wide primary" id="exportBackup">백업 파일 내려받기</button>
     <input type="file" id="backupFile" accept=".json,application/json" hidden>
     <button class="wide" id="importBackup">백업 파일 불러오기</button>
     ${undo ? '<button class="wide" id="undoBackup">복원 직전 기록 보기</button>' : ""}
     ${session.original != null ? '<button class="wide" id="rawBackup">읽지 못한 원본 내려받기</button>' : ""}
     </div>`,
    );
    const input = $("#backupFile"),
      error = $("#backupError");
    for (const slot of slots) {
      const select = $(`[data-open="${slot.id}"]`);
      const remove = $(`[data-delete="${slot.id}"]`);
      if (select)
        select.onclick = () => {
          if (
            $("#saveStatus").textContent &&
            !confirm("저장되지 않은 진행 상황은 사라집니다. 슬롯을 전환할까요?")
          )
            return;
          change(slot, "select");
        };
      if (remove) remove.onclick = () => confirmDelete(slot);
    }
    $("#exportBackup").onclick = () =>
      download(
        encodeBackup(snapshot()),
        edition +
          "-" +
          new Date().toISOString().replace(/[:.]/g, "-") +
          ".json",
      );
    $("#importBackup").onclick = () => input.click();
    if ($("#restartSaving"))
      $("#restartSaving").onclick = () => {
        show(
          "자동 저장 재개",
          `<p>읽지 못한 원본을 별도로 보관하고 현재 진행 상황을 새 저장 기록으로 사용합니다.</p>${summary(snapshot())}<div role="alert" id="backupError"></div><button class="primary wide" id="confirmRestart">현재 기록 저장</button><button class="wide" id="cancelRestart">취소</button>`,
        );
        $("#cancelRestart").onclick = open;
        $("#confirmRestart").onclick = () => {
          const status = session.write(snapshot(), true, snapshot());
          if (status) $("#backupError").textContent = status;
          else location.reload();
        };
      };
    if ($("#rawBackup"))
      $("#rawBackup").onclick = () =>
        download(session.original, edition + "-original.json");
    const invalid = () => {
      error.textContent =
        "백업을 읽지 못했습니다. 같은 버전에서 내려받은 JSON 파일인지 확인하세요. 현재 기록은 그대로입니다.";
      error.scrollIntoView({ block: "nearest" });
    };
    if (undo)
      $("#undoBackup").onclick = () => {
        try {
          preview(undo);
        } catch {
          invalid();
        }
      };
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      input.value = "";
      if (file.size > 5 * 1024 * 1024) return invalid();
      try {
        const text = await file.text();
        if (input.isConnected && $("dialog").open) preview(text);
      } catch {
        invalid();
      }
    };
  }
  $("#backups").onclick = open;
}
