const FLEET = [
  { id: "carrier", name: "Porta-aviões", size: 5 },
  { id: "battleship", name: "Encouraçado", size: 4 },
  { id: "cruiser", name: "Cruzador", size: 3 },
  { id: "submarine", name: "Submarino", size: 3 },
  { id: "destroyer", name: "Destroyer", size: 2 },
];
const SIZE = 10;
const LETTERS = "ABCDEFGHIJ";
const elements = Object.fromEntries([
  "lobby", "game", "join-form", "player-name", "room-code", "lobby-error",
  "connection-label", "room-label", "game-title", "game-message", "share-banner",
  "share-code", "copy-code", "placement-tools", "fleet-list", "fleet-progress",
  "orientation-button", "confirm-fleet", "own-board", "target-board",
  "own-board-title", "target-board-title", "turn-label", "shot-history", "leave-button",
].map((id) => [id, document.getElementById(id)]));

let socket = null;
let state = null;
let roomCode = "";
let orientation = "horizontal";
let selectedShip = FLEET[0].id;
let placements = new Map();
let hasJoined = false;

function randomRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function connect(name, code) {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${scheme}//${location.host}/ws`);
  setConnection(false, "CONECTANDO");

  socket.addEventListener("open", () => {
    setConnection(true, "CONECTADO");
    socket.send(JSON.stringify({ type: "join", room: code, name }));
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "error") {
      if (!hasJoined) elements["lobby-error"].textContent = message.message;
      else showMessage(message.message);
      return;
    }
    if (message.type === "joined") {
      hasJoined = true;
      roomCode = message.room;
      elements["room-label"].textContent = roomCode;
      elements["share-code"].textContent = roomCode;
      elements["share-banner"].classList.remove("hidden");
      elements["lobby"].classList.add("hidden");
      elements["game"].classList.remove("hidden");
      return;
    }
    if (message.type === "state") {
      state = message;
      render();
    }
  });
  socket.addEventListener("close", () => {
    setConnection(false, "DESCONECTADO");
    if (hasJoined && state?.status !== "finished") showMessage("Conexão encerrada. A partida não pode ser retomada.");
  });
  socket.addEventListener("error", () => setConnection(false, "ERRO DE CONEXÃO"));
}

function setConnection(online, text) {
  const network = document.querySelector(".network");
  network.classList.toggle("online", online);
  elements["connection-label"].textContent = text;
}

function showMessage(message) {
  elements["game-message"].textContent = message;
}

function render() {
  if (!state) return;
  const otherIndex = state.playerIndex === 0 ? 1 : 0;
  const opponentName = state.players[otherIndex] || "Aguardando jogador";
  elements["target-board-title"].textContent = opponentName;

  if (state.status === "waiting") {
    elements["game-title"].textContent = "Aguardando adversário";
    showMessage("Compartilhe o código da sala para começar.");
  } else if (state.status === "placing") {
    elements["game-title"].textContent = "Posicione sua frota";
    showMessage(state.ready[state.playerIndex]
      ? "Frota confirmada. Aguardando a confirmação do adversário."
      : "Selecione um navio e clique no tabuleiro para posicioná-lo.");
  } else if (state.status === "playing") {
    elements["game-title"].textContent = state.turn === state.playerIndex ? "Sua vez de atacar" : "Aguardando disparo";
    showMessage(state.turn === state.playerIndex
      ? "Escolha uma coordenada no tabuleiro adversário."
      : `É a vez de ${opponentName}.`);
  } else {
    elements["game-title"].textContent = state.winner === state.playerIndex ? "Vitória!" : "Fim de jogo";
    const disconnected = state.endReason === "disconnect";
    showMessage(disconnected
      ? (state.winner === state.playerIndex ? "O adversário desconectou. Você venceu." : "A partida foi encerrada.")
      : (state.winner === state.playerIndex ? "Você destruiu toda a frota adversária." : "Sua frota foi destruída."));
  }

  const canPlace = state.status === "placing" && !state.ready[state.playerIndex];
  elements["placement-tools"].classList.toggle("hidden", !canPlace);
  elements["share-banner"].classList.toggle("hidden", state.players.length !== 1);
  if (canPlace) renderFleetTools();
  renderOwnBoard(canPlace);
  renderTargetBoard();
  renderHistory();
}

function renderFleetTools() {
  elements["fleet-list"].replaceChildren();
  const remaining = FLEET.filter((ship) => !placements.has(ship.id));
  if (remaining.length && !remaining.some((ship) => ship.id === selectedShip)) selectedShip = remaining[0].id;
  for (const ship of FLEET) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ship-choice";
    button.textContent = `${ship.name} · ${ship.size}`;
    button.classList.toggle("placed", placements.has(ship.id));
    button.classList.toggle("selected", selectedShip === ship.id && !placements.has(ship.id));
    button.disabled = placements.has(ship.id);
    button.addEventListener("click", () => {
      selectedShip = ship.id;
      render();
    });
    elements["fleet-list"].append(button);
  }
  elements["fleet-progress"].textContent = `${placements.size} / ${FLEET.length}`;
  elements["confirm-fleet"].disabled = placements.size !== FLEET.length;
}

function ownShipCells() {
  if (state?.ownShips?.length) {
    return new Set(state.ownShips.flatMap((ship) => ship.cells.map(({ row, col }) => `${row},${col}`)));
  }
  return new Set([...placements.values()].flatMap((cells) => cells.map(({ row, col }) => `${row},${col}`)));
}

function coordinateMap(entries) {
  return new Map(entries.map(({ row, col, hit }) => [`${row},${col}`, hit]));
}

function makeBoard(container, { ships = new Set(), shots = new Map(), target = false, canPlace = false } = {}) {
  container.replaceChildren();
  container.append(document.createElement("span"));
  for (const letter of LETTERS) {
    const label = document.createElement("span");
    label.className = "axis";
    label.textContent = letter;
    container.append(label);
  }
  for (let row = 0; row < SIZE; row += 1) {
    const rowLabel = document.createElement("span");
    rowLabel.className = "axis";
    rowLabel.textContent = String(row + 1).padStart(2, "0");
    container.append(rowLabel);
    for (let col = 0; col < SIZE; col += 1) {
      const key = `${row},${col}`;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.setAttribute("aria-label", `${LETTERS[col]}${row + 1}`);
      if (ships.has(key)) cell.classList.add("own-ship");
      if (shots.has(key)) {
        cell.classList.add(shots.get(key) ? "hit" : "miss");
        cell.textContent = shots.get(key) ? "×" : "·";
      }
      if (target) {
        cell.classList.add("target-cell");
        cell.disabled = state.status !== "playing" || state.turn !== state.playerIndex || shots.has(key);
        cell.addEventListener("click", () => send({ type: "fire", row, col }));
      } else if (canPlace) {
        cell.classList.add("placement-cell");
        cell.addEventListener("click", () => placeSelected(row, col));
      } else {
        cell.disabled = true;
      }
      container.append(cell);
    }
  }
}

function renderOwnBoard(canPlace) {
  const incoming = coordinateMap(state.incomingShots || []);
  makeBoard(elements["own-board"], {
    ships: ownShipCells(),
    shots: incoming,
    canPlace: canPlace && !state.ready[state.playerIndex],
  });
  elements["own-board-title"].textContent = canPlace ? "Clique para posicionar" : "Sua frota";
}

function renderTargetBoard() {
  const shots = new Map((state.shots || [])
    .filter((shot) => shot.player === state.playerIndex)
    .map((shot) => [`${shot.row},${shot.col}`, shot.hit]));
  makeBoard(elements["target-board"], { shots, target: true });
}

function renderHistory() {
  const history = state.shots || [];
  elements["turn-label"].textContent = state.status === "playing"
    ? (state.turn === state.playerIndex ? "SUA VEZ" : "TURNO ADVERSÁRIO")
    : state.status.toUpperCase();
  elements["shot-history"].replaceChildren();
  if (!history.length) {
    const item = document.createElement("li");
    item.textContent = "A batalha ainda não começou.";
    elements["shot-history"].append(item);
    return;
  }
  for (const shot of history.slice(-12).reverse()) {
    const item = document.createElement("li");
    item.classList.toggle("hit-entry", shot.hit);
    const name = state.players[shot.player] || "Jogador";
    item.textContent = `${name} · ${LETTERS[shot.col]}${shot.row + 1} · ${shot.hit ? "ACERTO" : "ÁGUA"}`;
    elements["shot-history"].append(item);
  }
}

function placeSelected(row, col) {
  const ship = FLEET.find((entry) => entry.id === selectedShip);
  if (!ship || placements.has(ship.id)) return;
  const cells = Array.from({ length: ship.size }, (_, offset) => ({
    row: row + (orientation === "vertical" ? offset : 0),
    col: col + (orientation === "horizontal" ? offset : 0),
  }));
  if (cells.some((cell) => cell.row >= SIZE || cell.col >= SIZE)) {
    showMessage("Esse navio não cabe nessa posição. Escolha outra casa.");
    return;
  }
  const occupied = new Set([...placements.values()].flatMap((placed) => placed.map(({ row: r, col: c }) => `${r},${c}`)));
  if (cells.some(({ row: r, col: c }) => occupied.has(`${r},${c}`))) {
    showMessage("Os navios não podem se sobrepor. Escolha outra casa.");
    return;
  }
  placements.set(ship.id, cells);
  const next = FLEET.find((entry) => !placements.has(entry.id));
  if (next) selectedShip = next.id;
  render();
}

function send(payload) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

elements["join-form"].addEventListener("submit", (event) => {
  event.preventDefault();
  elements["lobby-error"].textContent = "";
  const name = elements["player-name"].value.trim();
  const code = elements["room-code"].value.trim().toUpperCase() || randomRoomCode();
  elements["room-code"].value = code;
  connect(name, code);
});

elements["orientation-button"].addEventListener("click", () => {
  orientation = orientation === "horizontal" ? "vertical" : "horizontal";
  elements["orientation-button"].textContent = `Direção: ${orientation === "horizontal" ? "horizontal" : "vertical"}`;
});

elements["confirm-fleet"].addEventListener("click", () => {
  const ships = FLEET.map((ship) => ({ id: ship.id, cells: placements.get(ship.id) }));
  send({ type: "place", ships });
});

elements["copy-code"].addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(roomCode);
    elements["copy-code"].textContent = "COPIADO";
  } catch {
    showMessage(`Código da sala: ${roomCode}`);
  }
});

elements["leave-button"].addEventListener("click", () => {
  socket?.close();
  window.location.reload();
});
