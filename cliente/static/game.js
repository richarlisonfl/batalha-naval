const FLEET = [
  { id: "carrier", name: "Porta-aviões", size: 5 },
  { id: "battleship", name: "Encouraçado", size: 4 },
  { id: "cruiser", name: "Cruzador", size: 3 },
  { id: "submarine", name: "Submarino", size: 3 },
  { id: "destroyer", name: "Destroyer", size: 2 },
];
const SIZE = 10;
const LETTERS = "ABCDEFGHIJ";
const element = (id) => document.getElementById(id);

let socket;
let state;
let vertical = false;
let placements = new Map();
let hasJoined = false;

function connect(name, code) {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${scheme}//${location.host}/ws`);
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ type: "join", room: code, name }));
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "error") {
      element(hasJoined ? "game-message" : "lobby-error").textContent = message.message;
    } else if (message.type === "joined") {
      hasJoined = true;
      element("room-label").textContent = message.room;
      element("share-code").textContent = message.room;
      element("lobby").classList.add("hidden");
      element("game").classList.remove("hidden");
    } else if (message.type === "state") {
      state = message;
      render();
    }
  });
  socket.addEventListener("error", () => {
    element("lobby-error").textContent = "Não foi possível conectar ao servidor.";
  });
  socket.addEventListener("close", () => {
    if (hasJoined && state?.status !== "finished") {
      element("game-message").textContent = "Conexão encerrada.";
    }
  });
}

function render() {
  const opponent = state.players[1 - state.playerIndex] || "Aguardando adversário";
  element("target-board-title").textContent = `Tabuleiro de ${opponent}`;
  element("share-banner").classList.toggle("hidden", state.players.length !== 1);

  if (state.status === "waiting") {
    element("game-message").textContent = "Aguardando o segundo jogador.";
  } else if (state.status === "placing") {
    element("game-message").textContent = state.ready[state.playerIndex]
      ? "Frota confirmada. Aguardando o adversário."
      : "Coloque os navios no seu tabuleiro.";
  } else if (state.status === "playing") {
    element("game-message").textContent = state.turn === state.playerIndex
      ? "Sua vez: escolha uma casa no tabuleiro adversário."
      : `Vez de ${opponent}.`;
  } else {
    element("game-message").textContent = state.endReason === "disconnect"
      ? (state.winner === state.playerIndex ? "O adversário saiu. Você venceu!" : "Partida encerrada.")
      : (state.winner === state.playerIndex ? "Você venceu!" : "Sua frota foi destruída.");
  }

  const canPlace = state.status === "placing" && !state.ready[state.playerIndex];
  element("placement-tools").classList.toggle("hidden", !canPlace);
  if (canPlace) renderPlacementTools();
  renderBoards(canPlace);
}

function renderPlacementTools() {
  const ship = FLEET[placements.size];
  element("placement-instruction").textContent = ship
    ? `Clique no tabuleiro para posicionar ${ship.name} (${ship.size} casas). ${placements.size + 1} de 5.`
    : "Sua frota está pronta.";
  element("orientation-button").textContent = `Direção: ${vertical ? "vertical" : "horizontal"}`;
  element("confirm-fleet").disabled = placements.size !== FLEET.length;
}

function renderBoards(canPlace) {
  const ownShips = state.ownShips.length
    ? state.ownShips.flatMap((ship) => ship.cells)
    : [...placements.values()].flat();
  const incomingShots = new Map(
    state.incomingShots.map(({ row, col, hit }) => [`${row},${col}`, hit]),
  );
  const ownShots = new Map(
    state.ownShots.map(({ row, col, hit }) => [`${row},${col}`, hit]),
  );

  drawBoard(element("own-board"), ownShips, incomingShots, false, canPlace);
  drawBoard(element("target-board"), [], ownShots, true, false);
}

function drawBoard(board, ships, shots, isTarget, canPlace) {
  board.replaceChildren();
  board.append(document.createElement("span"));
  for (const letter of LETTERS) {
    const label = document.createElement("span");
    label.className = "axis";
    label.textContent = letter;
    board.append(label);
  }

  for (let row = 0; row < SIZE; row += 1) {
    const label = document.createElement("span");
    label.className = "axis";
    label.textContent = row + 1;
    board.append(label);

    for (let col = 0; col < SIZE; col += 1) {
      const key = `${row},${col}`;
      const cell = document.createElement("button");
      cell.className = "cell";
      cell.type = "button";
      cell.setAttribute("aria-label", `${LETTERS[col]}${row + 1}`);
      if (ships.some((shipCell) => shipCell.row === row && shipCell.col === col)) {
        cell.classList.add("ship");
      }
      if (shots.has(key)) {
        cell.classList.add(shots.get(key) ? "hit" : "miss");
        cell.textContent = shots.get(key) ? "X" : "·";
      }

      if (isTarget) {
        cell.disabled = state.status !== "playing"
          || state.turn !== state.playerIndex
          || shots.has(key);
        cell.addEventListener("click", () => send({ type: "fire", row, col }));
      } else {
        cell.disabled = !canPlace;
        if (canPlace) cell.addEventListener("click", () => placeShip(row, col));
      }
      board.append(cell);
    }
  }
}

function placeShip(row, col) {
  const ship = FLEET[placements.size];
  if (!ship) return;

  const cells = Array.from({ length: ship.size }, (_, offset) => ({
    row: row + (vertical ? offset : 0),
    col: col + (vertical ? 0 : offset),
  }));
  const occupied = [...placements.values()].flat();
  if (cells.some((cell) => cell.row >= SIZE || cell.col >= SIZE)) {
    element("placement-instruction").textContent = "O navio não cabe nessa posição. Escolha outra casa.";
    return;
  }
  if (cells.some((cell) => occupied.some(
    (other) => other.row === cell.row && other.col === cell.col,
  ))) {
    element("placement-instruction").textContent = "Navios não podem se sobrepor. Escolha outra casa.";
    return;
  }

  placements.set(ship.id, cells);
  render();
}

function send(message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

element("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = element("player-name").value.trim();
  const code = element("room-code").value.trim().toUpperCase()
    || Math.random().toString(36).slice(2, 8).toUpperCase()
    || "SALA";
  element("room-code").value = code;
  connect(name, code);
});

element("orientation-button").addEventListener("click", () => {
  vertical = !vertical;
  renderPlacementTools();
});

element("confirm-fleet").addEventListener("click", () => {
  const ships = FLEET.map((ship) => ({ id: ship.id, cells: placements.get(ship.id) }));
  send({ type: "place", ships });
});

element("leave-button").addEventListener("click", () => {
  socket.close();
  location.reload();
});
