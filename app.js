// ── State ──────────────────────────────────────────────
let puzzles = [];
let currentId = null; // puzzle shown in modal

// ── Init ───────────────────────────────────────────────
async function init() {
  const stored = localStorage.getItem("sk_puzzles");
  if (stored) {
    puzzles = JSON.parse(stored);
  } else {
    try {
      const res = await fetch("data.json");
      puzzles = await res.json();
      save(); // seed localStorage lần đầu
    } catch {
      puzzles = [];
    }
  }
  buildSearchGrid();
  buildInputGrid();
  renderList();
  bindEvents();
}

// ── Build grids ────────────────────────────────────────
function buildGrid(container, editable = false, size = "small") {
  container.innerHTML = "";
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.row = r;
      cell.dataset.col = c;
      if (editable) {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.maxLength = 1;
        inp.inputMode = "numeric";
        inp.addEventListener("input", (e) => {
          e.target.value = e.target.value.replace(/[^1-9]/g, "");
        });
        // arrow key navigation
        inp.addEventListener("keydown", (e) => {
          const dirs = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
          };
          if (dirs[e.key]) {
            e.preventDefault();
            const [dr, dc] = dirs[e.key];
            const nr = r + dr,
              nc = c + dc;
            if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
              container
                .querySelector(`[data-row="${nr}"][data-col="${nc}"] input`)
                ?.focus();
            }
          }
        });
        cell.appendChild(inp);
      }
      container.appendChild(cell);
    }
  }
}

function buildSearchGrid() {
  buildGrid(document.getElementById("searchGrid"), true, "small");
}
function buildInputGrid() {
  buildGrid(document.getElementById("inputGrid"), true, "small");
}

// ── Read grid values ───────────────────────────────────
function readGrid(container) {
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  container.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v = parseInt(cell.querySelector("input")?.value || "0");
    grid[r][c] = isNaN(v) ? 0 : v;
  });
  return grid;
}

function clearGrid(container) {
  container.querySelectorAll("input").forEach((i) => (i.value = ""));
}

// ── Render static grid (display only) ─────────────────
function renderStaticGrid(container, grid, cages = []) {
  buildGrid(container, false);
  // fill values
  container.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v = grid[r][c];
    cell.textContent = v || "";
  });
  applyCageBorders(container, cages);
}

// ── Cage borders ───────────────────────────────────────
function applyCageBorders(container, cages) {
  if (!cages || !cages.length) return;
  const cellSet = new Map(); // "r,c" -> cageIndex
  cages.forEach((cage, idx) => {
    cage.cells.forEach(([r, c]) => cellSet.set(`${r},${c}`, idx));
  });

  container.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const myIdx = cellSet.get(`${r},${c}`);
    if (myIdx === undefined) return;

    const neighbors = [
      ["top", r - 1, c],
      ["bottom", r + 1, c],
      ["left", r, c - 1],
      ["right", r, c + 1],
    ];
    neighbors.forEach(([side, nr, nc]) => {
      const nIdx = cellSet.get(`${nr},${nc}`);
      if (nIdx !== myIdx) cell.classList.add(`cage-${side}`);
    });
  });

  // add sum label to top-left cell of each cage
  cages.forEach((cage) => {
    if (!cage.cells.length) return;
    // find top-left cell
    const sorted = [...cage.cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [r, c] = sorted[0];
    const cell = container.querySelector(`[data-row="${r}"][data-col="${c}"]`);
    if (cell) {
      const lbl = document.createElement("span");
      lbl.className = "cage-sum";
      lbl.textContent = cage.sum;
      cell.appendChild(lbl);
    }
  });
}

// ── Parse cage text ────────────────────────────────────
function parseCages(text) {
  const cages = [];
  text
    .trim()
    .split("\n")
    .forEach((line) => {
      line = line.trim();
      if (!line) return;
      const match = line.match(/^(\d+)\s*:\s*(.+)$/);
      if (!match) return;
      const sum = parseInt(match[1]);
      const cells = match[2]
        .trim()
        .split(/\s+/)
        .map((s) => {
          const [r, c] = s.split(",").map(Number);
          return [r, c];
        })
        .filter(([r, c]) => !isNaN(r) && !isNaN(c));
      if (cells.length) cages.push({ sum, cells });
    });
  return cages;
}

// ── Render puzzle list ─────────────────────────────────
function renderList(filter = {}) {
  const list = document.getElementById("puzzleList");
  const count = document.getElementById("totalCount");
  let items = [...puzzles];

  if (filter.diff) items = items.filter((p) => p.difficulty === filter.diff);
  if (filter.name)
    items = items.filter((p) =>
      p.name.toLowerCase().includes(filter.name.toLowerCase()),
    );

  count.textContent = `${items.length} mẫu`;
  list.innerHTML = "";

  if (!items.length) {
    list.innerHTML =
      '<p style="color:var(--text-muted);padding:20px">Chưa có mẫu nào.</p>';
    return;
  }

  items.forEach((p) => {
    const card = document.createElement("div");
    card.className = "puzzle-card";
    card.innerHTML = `
      <div class="card-name">${p.name}</div>
      <div class="card-meta">📅 ${p.date || "—"}</div>
      <span class="diff-badge diff-${p.difficulty}">${diffLabel(p.difficulty)}</span>
      <div class="card-preview">${previewHTML(p.grid)}</div>
    `;
    card.addEventListener("click", () => openModal(p.id));
    list.appendChild(card);
  });
}

function diffLabel(d) {
  return (
    { easy: "Dễ", medium: "Trung bình", hard: "Khó", expert: "Chuyên gia" }[
      d
    ] || d
  );
}

function previewHTML(grid) {
  if (!grid) return "";
  return grid
    .flat()
    .map((v) => `<span>${v || ""}</span>`)
    .join("");
}

// ── Modal ──────────────────────────────────────────────
function openModal(id) {
  const p = puzzles.find((x) => x.id === id);
  if (!p) return;
  currentId = id;

  document.getElementById("modalTitle").textContent = p.name;
  document.getElementById("modalMeta").innerHTML = `
    <span>📅 ${p.date || "—"}</span>
    <span class="diff-badge diff-${p.difficulty}">${diffLabel(p.difficulty)}</span>
    <span>${(p.cages || []).length} cages</span>
  `;
  document.getElementById("modalNotes").textContent = p.notes || "";

  const gridEl = document.getElementById("modalGrid");
  renderStaticGrid(gridEl, p.grid || emptyGrid(), p.cages || []);

  const cageList = document.getElementById("modalCages");
  cageList.innerHTML = (p.cages || [])
    .map(
      (c) =>
        `<span class="cage-tag">${c.sum}: ${c.cells.map((x) => x.join(",")).join(" ")}</span>`,
    )
    .join("");

  // always show view mode when opening
  document.getElementById("modalView").classList.remove("hidden");
  document.getElementById("modalEdit").classList.add("hidden");
  document.getElementById("modal").classList.remove("hidden");
}

function openEditMode() {
  const p = puzzles.find((x) => x.id === currentId);
  if (!p) return;

  document.getElementById("editName").value = p.name;
  document.getElementById("editDate").value = p.date || "";
  document.getElementById("editDiff").value = p.difficulty;
  document.getElementById("editNotes").value = p.notes || "";

  // build editable grid and fill values
  const editGridEl = document.getElementById("editGrid");
  buildGrid(editGridEl, true, "small");
  editGridEl.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v = p.grid && p.grid[r] && p.grid[r][c];
    if (v) cell.querySelector("input").value = v;
  });

  // fill cages textarea
  document.getElementById("editCages").value = (p.cages || [])
    .map((c) => `${c.sum}: ${c.cells.map((x) => x.join(",")).join(" ")}`)
    .join("\n");

  document.getElementById("modalView").classList.add("hidden");
  document.getElementById("modalEdit").classList.remove("hidden");
  document.getElementById("editMsg").textContent = "";
}

function saveEdit() {
  const p = puzzles.find((x) => x.id === currentId);
  if (!p) return;
  const msg = document.getElementById("editMsg");

  const name = document.getElementById("editName").value.trim();
  if (!name) {
    showMsg(msg, "Vui lòng nhập tên mẫu.", "err");
    return;
  }

  p.name = name;
  p.date = document.getElementById("editDate").value;
  p.difficulty = document.getElementById("editDiff").value;
  p.notes = document.getElementById("editNotes").value.trim();
  p.grid = readGrid(document.getElementById("editGrid"));
  p.cages = parseCages(document.getElementById("editCages").value);

  save();
  renderList();
  showMsg(msg, "✓ Đã lưu thay đổi", "ok");
  setTimeout(() => openModal(currentId), 800);
}

function closeModal() {
  document.getElementById("modal").classList.add("hidden");
  currentId = null;
}

function emptyGrid() {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

// ── Add puzzle ─────────────────────────────────────────
function addPuzzle() {
  const name = document.getElementById("inName").value.trim();
  const date = document.getElementById("inDate").value;
  const diff = document.getElementById("inDiff").value;
  const notes = document.getElementById("inNotes").value.trim();
  const grid = readGrid(document.getElementById("inputGrid"));
  const cages = parseCages(document.getElementById("inCages").value);
  const msg = document.getElementById("addMsg");

  if (!name) {
    showMsg(msg, "Vui lòng nhập tên mẫu.", "err");
    return;
  }

  const id = Date.now();
  puzzles.push({ id, name, date, difficulty: diff, grid, cages, notes });
  save();
  renderList();
  showMsg(msg, `✓ Đã lưu "${name}"`, "ok");

  // reset form
  document.getElementById("inName").value = "";
  document.getElementById("inNotes").value = "";
  document.getElementById("inCages").value = "";
  clearGrid(document.getElementById("inputGrid"));
}

// ── Delete puzzle ──────────────────────────────────────
function deletePuzzle() {
  if (!currentId) return;
  const p = puzzles.find((x) => x.id === currentId);
  if (!p) return;
  if (!confirm(`Xoá mẫu "${p.name}"?`)) return;
  puzzles = puzzles.filter((x) => x.id !== currentId);
  save();
  renderList();
  closeModal();
}

// ── Search ─────────────────────────────────────────────
function search() {
  const query = readGrid(document.getElementById("searchGrid"));
  const filled = [];
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      if (query[r][c]) filled.push([r, c, query[r][c]]);

  const results = document.getElementById("searchResults");
  results.innerHTML = "";

  if (!filled.length) {
    results.innerHTML = '<p class="hint">Điền ít nhất 1 số để tìm.</p>';
    return;
  }

  const scored = puzzles
    .map((p) => {
      let score = 0;
      filled.forEach(([r, c, v]) => {
        if (p.grid && p.grid[r] && p.grid[r][c] === v) score++;
      });
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) {
    results.innerHTML = '<p class="hint">Không tìm thấy mẫu phù hợp.</p>';
    return;
  }

  scored.forEach(({ p, score }) => {
    const item = document.createElement("div");
    item.className = "result-item";
    item.innerHTML = `${p.name} <span class="match-score">${score}/${filled.length} khớp</span>`;
    item.addEventListener("click", () => openModal(p.id));
    results.appendChild(item);
  });
}

// ── Save / Export / Import ─────────────────────────────
function save() {
  localStorage.setItem("sk_puzzles", JSON.stringify(puzzles));
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(puzzles, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sudoku_killer_data.json";
  a.click();
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data)) throw new Error();
      puzzles = data;
      save();
      renderList();
      alert(`✓ Đã import ${data.length} mẫu.`);
    } catch {
      alert("File JSON không hợp lệ.");
    }
  };
  reader.readAsText(file);
}

// ── Helpers ────────────────────────────────────────────
function showMsg(el, text, type) {
  el.textContent = text;
  el.className = `msg ${type}`;
  setTimeout(() => {
    el.textContent = "";
    el.className = "msg";
  }, 3000);
}

// ── Events ─────────────────────────────────────────────
function bindEvents() {
  document.getElementById("btnSearch").addEventListener("click", search);
  document.getElementById("btnClearSearch").addEventListener("click", () => {
    clearGrid(document.getElementById("searchGrid"));
    document.getElementById("searchResults").innerHTML = "";
  });
  document.getElementById("btnAdd").addEventListener("click", addPuzzle);
  document.getElementById("btnDelete").addEventListener("click", deletePuzzle);
  document.getElementById("btnEdit").addEventListener("click", openEditMode);
  document.getElementById("btnSolve").addEventListener("click", openSolver);
  document.getElementById("btnSaveEdit").addEventListener("click", saveEdit);
  document
    .getElementById("btnCancelEdit")
    .addEventListener("click", () => openModal(currentId));
  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modal").addEventListener("click", (e) => {
    if (e.target === document.getElementById("modal")) closeModal();
  });
  document.getElementById("btnExport").addEventListener("click", exportJSON);
  document.getElementById("fileImport").addEventListener("change", (e) => {
    if (e.target.files[0]) importJSON(e.target.files[0]);
  });
  document.getElementById("filterDiff").addEventListener("change", applyFilter);
  document.getElementById("filterName").addEventListener("input", applyFilter);
  document.getElementById("solverClose").addEventListener("click", closeSolver);
  document.getElementById("btnRunSolver").addEventListener("click", runSolver);
  document
    .getElementById("btnResetSolver")
    .addEventListener("click", resetSolver);
  document
    .getElementById("btnSaveSolution")
    .addEventListener("click", saveSolution);
  document.getElementById("solverModal").addEventListener("click", (e) => {
    if (e.target === document.getElementById("solverModal")) closeSolver();
  });
}

function applyFilter() {
  renderList({
    diff: document.getElementById("filterDiff").value,
    name: document.getElementById("filterName").value,
  });
}

// ── Start ──────────────────────────────────────────────
init();

// ── Solver ─────────────────────────────────────────────
let solverPuzzle = null;
let solverGivens = null;

function openSolver() {
  const p = puzzles.find((x) => x.id === currentId);
  if (!p) return;
  solverPuzzle = JSON.parse(JSON.stringify(p)); // deep clone

  const gridEl = document.getElementById("solverGrid");
  buildGrid(gridEl, true, "large");

  // fill grid with current solution
  gridEl.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v = p.grid && p.grid[r] && p.grid[r][c];
    if (v) {
      cell.querySelector("input").value = v;
      cell.classList.add("given");
    }
  });

  applyCageBorders(gridEl, p.cages || []);
  document.getElementById("solverStatus").textContent = "";
  document.getElementById("solverModal").classList.remove("hidden");
}

function closeSolver() {
  document.getElementById("solverModal").classList.add("hidden");
  solverPuzzle = null;
  solverGivens = null;
}

function resetSolver() {
  if (!solverPuzzle) return;
  const gridEl = document.getElementById("solverGrid");
  gridEl.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v =
      solverPuzzle.grid && solverPuzzle.grid[r] && solverPuzzle.grid[r][c];
    cell.querySelector("input").value = v || "";
    cell.classList.remove("solved");
    if (v) cell.classList.add("given");
    else cell.classList.remove("given");
  });
  solverPuzzle._solution = null;
  document.getElementById("solverStatus").textContent = "";
  document.getElementById("solverStatus").className = "solver-status";
  document.getElementById("btnSaveSolution").classList.add("hidden");
}

async function runSolver() {
  if (!solverPuzzle) return;
  const status = document.getElementById("solverStatus");
  const btnSave = document.getElementById("btnSaveSolution");
  status.className = "solver-status working";
  status.textContent = "⏳ Đang giải...";
  btnSave.classList.add("hidden");

  const gridEl = document.getElementById("solverGrid");
  const given = Array.from({ length: 9 }, () => Array(9).fill(0));
  gridEl.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    const v = parseInt(cell.querySelector("input").value || "0");
    given[r][c] = v;
  });
  solverGivens = given;

  setTimeout(() => {
    const solution = solveKiller(given, solverPuzzle.cages || []);
    if (solution) {
      solverPuzzle._solution = solution; // cache for save
      gridEl.querySelectorAll(".cell").forEach((cell) => {
        const r = +cell.dataset.row,
          c = +cell.dataset.col;
        cell.querySelector("input").value = solution[r][c];
        if (!solverGivens[r][c]) cell.classList.add("solved");
      });
      status.className = "solver-status solved";
      status.textContent = "✓ Đã giải xong!";
      btnSave.classList.remove("hidden");
    } else {
      status.className = "solver-status failed";
      status.textContent =
        "✗ Không tìm được lời giải (có thể sai đề hoặc quá khó).";
    }
  }, 50);
}

function saveSolution() {
  if (!solverPuzzle || !solverPuzzle._solution) return;
  const p = puzzles.find((x) => x.id === currentId);
  if (!p) return;
  p.grid = solverPuzzle._solution;
  save();
  renderList();
  document.getElementById("solverStatus").textContent += " — Đã lưu.";
  document.getElementById("btnSaveSolution").classList.add("hidden");
  // refresh modal view in background
  openModal(currentId);
}

// ── Killer Sudoku Solver Engine ────────────────────────
function solveKiller(grid, cages) {
  const board = grid.map((row) => [...row]);
  const cageMap = new Map(); // "r,c" -> cage
  cages.forEach((cage) => {
    cage.cells.forEach(([r, c]) => cageMap.set(`${r},${c}`, cage));
  });

  function isValid(r, c, num) {
    // row/col check
    for (let i = 0; i < 9; i++) {
      if (board[r][i] === num || board[i][c] === num) return false;
    }
    // 3x3 box check
    const br = Math.floor(r / 3) * 3,
      bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        if (board[br + i][bc + j] === num) return false;

    // cage check: no duplicate in same cage
    const cage = cageMap.get(`${r},${c}`);
    if (cage) {
      for (const [cr, cc] of cage.cells) {
        if (cr === r && cc === c) continue;
        if (board[cr][cc] === num) return false;
      }
    }
    return true;
  }

  function checkCageSum(cage) {
    let sum = 0,
      filled = 0;
    for (const [r, c] of cage.cells) {
      if (board[r][c]) {
        sum += board[r][c];
        filled++;
      }
    }
    if (filled === cage.cells.length) return sum === cage.sum;
    return sum <= cage.sum; // partial check
  }

  function solve() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) {
          for (let num = 1; num <= 9; num++) {
            if (isValid(r, c, num)) {
              board[r][c] = num;
              const cage = cageMap.get(`${r},${c}`);
              if (!cage || checkCageSum(cage)) {
                if (solve()) return true;
              }
              board[r][c] = 0;
            }
          }
          return false;
        }
      }
    }
    return true; // all filled
  }

  if (solve()) return board;
  return null;
}
