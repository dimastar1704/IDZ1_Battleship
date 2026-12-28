const SIZE = 10;
const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

const playerBoardEl = document.getElementById("player-board");
const botBoardEl = document.getElementById("bot-board");
const statusBar = document.getElementById("status-bar");
const playerLeftEl = document.getElementById("player-left");
const botLeftEl = document.getElementById("bot-left");
const btnAuto = document.getElementById("btn-auto");
const btnRotate = document.getElementById("btn-rotate");
const btnStart = document.getElementById("btn-start");
const btnReset = document.getElementById("btn-reset");

let phase = "setup";
let horizontal = true;
let placingIndex = 0;
let playerTurn = true;

let playerState = createEmptyBoard();
let botState = createEmptyBoard();
let botActiveHits = [];
let botTimer = null;

function createEmptyBoard() {
  return {
    grid: Array.from({ length: SIZE }, function () {
      return Array(SIZE).fill(0);
    }),
    shots: Array.from({ length: SIZE }, function () {
      return Array(SIZE).fill(0);
    }),
    ships: []
  };
}

function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function getShipCells(r, c, len, isHoriz) {
  const cells = [];
  for (let i = 0; i < len; i++) {
    const nr = isHoriz ? r : r + i;
    const nc = isHoriz ? c + i : c;
    cells.push([nr, nc]);
  }
  return cells;
}

function canPlaceShip(board, r, c, len, isHoriz) {
  const cells = getShipCells(r, c, len, isHoriz);
  for (let i = 0; i < cells.length; i++) {
    const cr = cells[i][0];
    const cc = cells[i][1];
    if (!inBounds(cr, cc)) {
      return false;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (inBounds(nr, nc) && board.grid[nr][nc] !== 0) {
          return false;
        }
      }
    }
  }
  return true;
}

function placeShip(board, r, c, len, isHoriz) {
  const id = board.ships.length + 1;
  const cells = getShipCells(r, c, len, isHoriz);
  cells.forEach(function (pos) {
    board.grid[pos[0]][pos[1]] = id;
  });
  board.ships.push({ id: id, cells: cells, hits: 0, sunk: false });
}

function autoPlaceFleet(board) {
  for (let attempt = 0; attempt < 200; attempt++) {
    board.grid = Array.from({ length: SIZE }, function () {
      return Array(SIZE).fill(0);
    });
    board.ships = [];
    let ok = true;

    for (let i = 0; i < FLEET.length; i++) {
      const len = FLEET[i];
      let placed = false;
      for (let tries = 0; tries < 200; tries++) {
        const isHoriz = Math.random() < 0.5;
        const r = Math.floor(Math.random() * SIZE);
        const c = Math.floor(Math.random() * SIZE);
        if (canPlaceShip(board, r, c, len, isHoriz)) {
          placeShip(board, r, c, len, isHoriz);
          placed = true;
          break;
        }
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return true;
    }
  }
  return false;
}

function markAroundSunk(board, ship) {
  ship.cells.forEach(function (pos) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = pos[0] + dr;
        const nc = pos[1] + dc;
        if (inBounds(nr, nc) && board.shots[nr][nc] === 0) {
          board.shots[nr][nc] = 1;
        }
      }
    }
  });
}

function processShot(board, r, c) {
  if (board.shots[r][c] !== 0) {
    return "repeat";
  }
  const shipId = board.grid[r][c];
  if (shipId === 0) {
    board.shots[r][c] = 1;
    return "miss";
  }
  board.shots[r][c] = 2;
  const ship = board.ships[shipId - 1];
  ship.hits += 1;
  if (ship.hits === ship.cells.length) {
    ship.sunk = true;
    ship.cells.forEach(function (pos) {
      board.shots[pos[0]][pos[1]] = 3;
    });
    markAroundSunk(board, ship);
    return "sunk";
  }
  return "hit";
}

function countAlive(board) {
  return board.ships.filter(function (s) {
    return !s.sunk;
  }).length;
}

function setStatus(text, type) {
  statusBar.className = "status-bar" + (type ? " " + type : "");
  statusBar.textContent = text;
}

function buildGridDOM(container, owner) {
  container.innerHTML = "";
  const corner = document.createElement("div");
  corner.className = "coord";
  container.appendChild(corner);

  for (let c = 0; c < SIZE; c++) {
    const colLabel = document.createElement("div");
    colLabel.className = "coord";
    colLabel.textContent = COLS[c];
    container.appendChild(colLabel);
  }

  for (let r = 0; r < SIZE; r++) {
    const rowLabel = document.createElement("div");
    rowLabel.className = "coord";
    rowLabel.textContent = String(r + 1);
    container.appendChild(rowLabel);

    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      if (owner === "player") {
        cell.addEventListener("mouseenter", function () {
          showPreview(r, c);
        });
        cell.addEventListener("mouseleave", clearPreview);
        cell.addEventListener("click", function () {
          handlePlayerSetupClick(r, c);
        });
      } else {
        cell.addEventListener("click", function () {
          handlePlayerShot(r, c);
        });
      }
      container.appendChild(cell);
    }
  }
}

function renderBoard(container, board, revealShips) {
  const cells = container.querySelectorAll(".cell");
  cells.forEach(function (cell) {
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    cell.className = "cell";
    const shot = board.shots[r][c];
    const hasShip = board.grid[r][c] !== 0;

    if (shot === 3) {
      cell.classList.add("sunk");
    } else if (shot === 2) {
      cell.classList.add("hit");
    } else if (shot === 1) {
      cell.classList.add("miss");
    } else if (hasShip && revealShips) {
      cell.classList.add(phase === "ended" && container === botBoardEl ? "revealed" : "ship");
    }
  });
}

function renderAll() {
  renderBoard(playerBoardEl, playerState, true);
  renderBoard(botBoardEl, botState, phase === "ended");
  playerLeftEl.textContent = String(countAlive(playerState));
  botLeftEl.textContent = String(countAlive(botState));
}

function clearPreview() {
  playerBoardEl.querySelectorAll(".preview-ok, .preview-bad").forEach(function (el) {
    el.classList.remove("preview-ok", "preview-bad");
  });
}

function showPreview(r, c) {
  if (phase !== "setup" || placingIndex >= FLEET.length) {
    return;
  }
  clearPreview();
  const len = FLEET[placingIndex];
  const valid = canPlaceShip(playerState, r, c, len, horizontal);
  const cells = getShipCells(r, c, len, horizontal);
  cells.forEach(function (pos) {
    if (inBounds(pos[0], pos[1])) {
      const el = playerBoardEl.querySelector('[data-r="' + pos[0] + '"][data-c="' + pos[1] + '"]');
      if (el) {
        el.classList.add(valid ? "preview-ok" : "preview-bad");
      }
    }
  });
}

function handlePlayerSetupClick(r, c) {
  if (phase !== "setup" || placingIndex >= FLEET.length) {
    return;
  }
  const len = FLEET[placingIndex];
  if (!canPlaceShip(playerState, r, c, len, horizontal)) {
    return;
  }
  placeShip(playerState, r, c, len, horizontal);
  placingIndex += 1;
  clearPreview();
  renderAll();
  if (placingIndex >= FLEET.length) {
    btnStart.disabled = false;
    setStatus("Усі кораблі розставлено. Натисніть «Почати бій».", "");
  } else {
    setStatus("Розмістіть корабель на " + FLEET[placingIndex] + " кл. (клавіша R — поворот).", "");
  }
}

function handlePlayerShot(r, c) {
  if (phase !== "battle" || !playerTurn) {
    return;
  }
  const outcome = processShot(botState, r, c);
  if (outcome === "repeat") {
    return;
  }
  renderAll();

  if (countAlive(botState) === 0) {
    phase = "ended";
    renderAll();
    setStatus("Перемога! Ви потопили весь флот комп'ютера.", "win");
    return;
  }

  if (outcome === "hit") {
    setStatus("Влучання (" + COLS[c] + (r + 1) + ")! Стріляйте ще раз.", "");
  } else if (outcome === "sunk") {
    setStatus("Корабель комп'ютера потоплено! Ваш додатковий хід.", "");
  } else {
    playerTurn = false;
    setStatus("Промах (" + COLS[c] + (r + 1) + "). Хід комп'ютера...", "");
    botTimer = setTimeout(botMove, 450);
  }
}

function chooseBotTarget() {
  const candidates = [];

  if (botActiveHits.length >= 2) {
    const sameRow = botActiveHits[0][0] === botActiveHits[1][0];
    if (sameRow) {
      const row = botActiveHits[0][0];
      const cols = botActiveHits.map(function (h) { return h[1]; });
      const minC = Math.min.apply(null, cols);
      const maxC = Math.max.apply(null, cols);
      if (inBounds(row, minC - 1) && playerState.shots[row][minC - 1] === 0) {
        candidates.push([row, minC - 1]);
      }
      if (inBounds(row, maxC + 1) && playerState.shots[row][maxC + 1] === 0) {
        candidates.push([row, maxC + 1]);
      }
    } else {
      const col = botActiveHits[0][1];
      const rows = botActiveHits.map(function (h) { return h[0]; });
      const minR = Math.min.apply(null, rows);
      const maxR = Math.max.apply(null, rows);
      if (inBounds(minR - 1, col) && playerState.shots[minR - 1][col] === 0) {
        candidates.push([minR - 1, col]);
      }
      if (inBounds(maxR + 1, col) && playerState.shots[maxR + 1][col] === 0) {
        candidates.push([maxR + 1, col]);
      }
    }
  } else if (botActiveHits.length === 1) {
    const hr = botActiveHits[0][0];
    const hc = botActiveHits[0][1];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    dirs.forEach(function (d) {
      const nr = hr + d[0];
      const nc = hc + d[1];
      if (inBounds(nr, nc) && playerState.shots[nr][nc] === 0) {
        candidates.push([nr, nc]);
      }
    });
  }

  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  const parityCells = [];
  const allOpen = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (playerState.shots[r][c] === 0) {
        allOpen.push([r, c]);
        if ((r + c) % 2 === 0) {
          parityCells.push([r, c]);
        }
      }
    }
  }

  const pool = parityCells.length > 0 ? parityCells : allOpen;
  return pool[Math.floor(Math.random() * pool.length)];
}

function botMove() {
  if (phase !== "battle" || playerTurn) {
    return;
  }
  const target = chooseBotTarget();
  if (!target) {
    return;
  }
  const r = target[0];
  const c = target[1];
  const outcome = processShot(playerState, r, c);

  if (outcome === "hit") {
    botActiveHits.push([r, c]);
  } else if (outcome === "sunk") {
    botActiveHits = [];
  }

  renderAll();

  if (countAlive(playerState) === 0) {
    phase = "ended";
    renderAll();
    setStatus("Поразка. Комп'ютер потопив усі ваші кораблі.", "lose");
    return;
  }

  if (outcome === "hit" || outcome === "sunk") {
    setStatus("Комп'ютер влучив (" + COLS[c] + (r + 1) + ") і стріляє знову...", "");
    botTimer = setTimeout(botMove, 500);
  } else {
    playerTurn = true;
    setStatus("Комп'ютер промахнувся (" + COLS[c] + (r + 1) + "). Ваш хід!", "");
  }
}

function resetGame() {
  if (botTimer) {
    clearTimeout(botTimer);
    botTimer = null;
  }
  phase = "setup";
  placingIndex = 0;
  playerTurn = true;
  botActiveHits = [];
  playerState = createEmptyBoard();
  botState = createEmptyBoard();
  autoPlaceFleet(botState);

  btnAuto.disabled = false;
  btnRotate.disabled = false;
  btnStart.disabled = true;

  renderAll();
  setStatus("Розмістіть корабель на 4 кл. вручну або натисніть «Авторозстановка».", "");
}

btnAuto.addEventListener("click", function () {
  if (phase !== "setup") {
    return;
  }
  autoPlaceFleet(playerState);
  placingIndex = FLEET.length;
  btnStart.disabled = false;
  renderAll();
  setStatus("Флот розставлено автоматично. Натисніть «Почати бій».", "");
});

btnRotate.addEventListener("click", function () {
  horizontal = !horizontal;
  btnRotate.textContent = "Орієнтація: " + (horizontal ? "Горизонтально" : "Вертикально");
});

document.addEventListener("keydown", function (e) {
  if ((e.key === "r" || e.key === "R" || e.key === "к" || e.key === "К") && phase === "setup") {
    horizontal = !horizontal;
    btnRotate.textContent = "Орієнтація: " + (horizontal ? "Горизонтально" : "Вертикально");
  }
});

btnStart.addEventListener("click", function () {
  if (phase !== "setup" || placingIndex < FLEET.length) {
    return;
  }
  phase = "battle";
  playerTurn = true;
  btnAuto.disabled = true;
  btnRotate.disabled = true;
  btnStart.disabled = true;
  renderAll();
  setStatus("Бій розпочато! Оберіть клітинку на полі комп'ютера.", "");
});

btnReset.addEventListener("click", resetGame);

buildGridDOM(playerBoardEl, "player");
buildGridDOM(botBoardEl, "bot");
resetGame();