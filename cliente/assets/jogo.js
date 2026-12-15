const SIZE = 10;
const LETTERS = "ABCDEFGHIJ";
const element = (id) => document.getElementById(id);

let frota = [];
let socket;
let state;
let vertical = false;
let placements = new Map();
let selectedShipId = null;
let hasJoined = false;

const frotaCarregada = fetch("/api/fleet", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Não foi possível carregar a frota.");
    return response.json();
  })
  .then((dados) => {
    if (!Array.isArray(dados) || dados.length === 0) {
      throw new Error("O arquivo da frota está vazio ou inválido.");
    }
    frota = dados;
    renderLegend();
  })
  .catch((error) => {
    console.error("Erro ao carregar a frota:", error);
    element("erro-entrada").textContent = "Não foi possível carregar os navios.";
  });

function renderLegend() {
  const entries = [
    ...frota.map((ship) => ({
      label: `Navio: ${ship.nome}`,
      className: "navio",
      color: ship.cor,
    })),
    { label: "Tiro que acertou", className: "acerto", marker: "X" },
    { label: "Tiro que errou (água)", className: "agua", marker: "·" },
    {
      label: "Navio afundado",
      className: "navio-afundado",
      color: frota[0].cor,
      marker: "X",
    },
  ];
  const list = element("itens-legenda");
  list.replaceChildren();

  entries.forEach((entry) => {
    const item = document.createElement("li");
    const square = document.createElement("span");
    square.className = `legenda-quadrado ${entry.className}`;
    square.setAttribute("aria-hidden", "true");
    if (entry.color) square.style.setProperty("--cor-navio", entry.color);
    if (entry.marker) square.textContent = entry.marker;

    const meaning = document.createElement("span");
    meaning.textContent = entry.label;
    item.append(square, meaning);
    list.append(item);
  });
}

function connect(name, code) {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${scheme}//${location.host}/ws`);
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ type: "join", room: code, name }));
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "error") {
      element(hasJoined ? "mensagem" : "erro-entrada").textContent = message.message;
    } else if (message.type === "joined") {
      hasJoined = true;
      element("codigo-sala").textContent = message.room;
      element("codigo-compartilhado").textContent = message.room;
      element("inicio").classList.add("oculto");
      element("partida").classList.remove("oculto");
    } else if (message.type === "state") {
      state = message;
      render();
    }
  });
  socket.addEventListener("error", () => {
    element("erro-entrada").textContent = "Não foi possível conectar ao servidor.";
  });
  socket.addEventListener("close", () => {
    if (hasJoined && state?.status !== "finished") {
      element("mensagem").textContent = "Conexão encerrada.";
    }
  });
}

function render() {
  const opponent = state.players[1 - state.playerIndex] || "Aguardando adversário";
  element("titulo-tabuleiro-inimigo").textContent = `Tabuleiro de ${opponent}`;
  element("aviso-codigo").classList.toggle("oculto", state.players.length !== 1);

  if (state.status === "waiting") {
    element("mensagem").textContent = "Aguardando o segundo jogador.";
  } else if (state.status === "placing") {
    element("mensagem").textContent = state.ready[state.playerIndex]
      ? "Frota confirmada. Aguardando o adversário."
      : "Coloque os navios no seu tabuleiro.";
  } else if (state.status === "playing") {
    element("mensagem").textContent = state.turn === state.playerIndex
      ? "Sua vez: escolha uma casa no tabuleiro adversário."
      : `Vez de ${opponent}.`;
  } else {
    element("mensagem").textContent = state.endReason === "disconnect"
      ? (state.winner === state.playerIndex ? "O adversário saiu. Você venceu!" : "Partida encerrada.")
      : (state.winner === state.playerIndex ? "Você venceu!" : "Sua frota foi destruída.");
  }

  const canPlace = state.status === "placing" && !state.ready[state.playerIndex];
  element("posicionamento").classList.toggle("oculto", !canPlace);
  if (canPlace) renderPlacementTools();
  renderBoards(canPlace);
}

function renderPlacementTools() {
  const ship = currentShip();
  element("instrucao-navio").textContent = ship
    ? `Posicione ${ship.nome} (${ship.tamanho} casas). Clique em um navio no tabuleiro para reposicioná-lo.`
    : "Sua frota está pronta.";
  renderFleetQueue();
  const direction = vertical ? "vertical" : "horizontal";
  element("botao-direcao").setAttribute("aria-label", `Direção ${direction}`);
  element("texto-direcao").textContent = direction;
  element("seta-direcao").textContent = vertical ? "↓" : "→";
  element("confirmar-frota").disabled = placements.size !== frota.length;
}

function currentShip() {
  return frota.find((ship) => ship.id === selectedShipId)
    || frota.find((ship) => !placements.has(ship.id));
}

function renderFleetQueue() {
  const queue = element("fila-navios");
  queue.replaceChildren();

  frota.forEach((ship, index) => {
    const item = document.createElement("li");
    const isCurrent = ship.id === currentShip()?.id;
    const isPlaced = placements.has(ship.id);
    const status = isPlaced ? "Posicionado" : "Na fila";
    item.className = `navio-fila ${isCurrent ? "atual" : isPlaced ? "posicionado" : "aguardando"}`;
    item.setAttribute("aria-label", `${ship.nome}, ${isCurrent ? "selecionado" : status.toLowerCase()}`);
    if (isCurrent) {
      item.setAttribute("aria-current", "step");
      item.style.setProperty("--cor-navio", ship.cor);
    }

    const preview = document.createElement("span");
    preview.className = "previa-navio";
    for (let cell = 0; cell < ship.tamanho; cell += 1) {
      const segment = document.createElement("span");
      segment.className = "segmento-navio";
      preview.append(segment);
    }

    const name = document.createElement("span");
    name.className = "nome-navio";
    name.textContent = ship.nome;

    item.append(preview, name);
    if (!isCurrent && isPlaced) {
      const label = document.createElement("span");
      label.className = "status-navio";
      label.textContent = status;
      item.append(label);
    }
    queue.append(item);
  });
}

function renderBoards(canPlace) {
  const ownShips = !canPlace && state.ownShips.length
    ? state.ownShips.flatMap((ship) => ship.cells.map((cell) => ({ ...cell, id: ship.id })))
    : [...placements.entries()].flatMap(([id, cells]) => cells.map((cell) => ({ ...cell, id })));
  const revealedShips = state.revealedShips.flatMap(
    (ship) => ship.cells.map((cell) => ({ ...cell, id: ship.id })),
  );
  const incomingShots = new Map(
    state.incomingShots.map(({ row, col, hit }) => [`${row},${col}`, hit]),
  );
  const ownShots = new Map(
    state.ownShots.map(({ row, col, hit }) => [`${row},${col}`, hit]),
  );
  const canFire = state.status === "playing" && state.turn === state.playerIndex;
  const targetBoard = element("tabuleiro-inimigo");
  targetBoard.classList.toggle("disponivel", canFire);
  targetBoard.classList.toggle("aguardando", state.status === "playing" && !canFire);

  drawBoard(element("tabuleiro-proprio"), ownShips, incomingShots, false, canPlace);
  drawBoard(targetBoard, revealedShips, ownShots, true, false);
}

function drawBoard(board, ships, shots, isTarget, canPlace) {
  board.replaceChildren();
  board.append(document.createElement("span"));
  for (const letter of LETTERS) {
    const label = document.createElement("span");
    label.className = "coordenada";
    label.textContent = letter;
    board.append(label);
  }

  for (let row = 0; row < SIZE; row += 1) {
    const label = document.createElement("span");
    label.className = "coordenada";
    label.textContent = row + 1;
    board.append(label);

    for (let col = 0; col < SIZE; col += 1) {
      const key = `${row},${col}`;
      const cell = document.createElement("button");
      cell.className = "casa";
      cell.type = "button";
      cell.setAttribute("aria-label", `${LETTERS[col]}${row + 1}`);
      const ship = ships.find((shipCell) => shipCell.row === row && shipCell.col === col);
      if (ship) {
        cell.classList.add("navio");
        const dadosNavio = frota.find((item) => item.id === ship.id);
        cell.style.setProperty("--cor-navio", dadosNavio.cor);
      }
      if (shots.has(key)) {
        const acertou = shots.get(key);
        cell.classList.add(acertou ? "acerto" : "agua");
        if (isTarget && ship && acertou) cell.classList.add("navio-afundado");
        cell.textContent = acertou ? "X" : "·";
      }

      if (isTarget) {
        cell.disabled = state.status !== "playing"
          || state.turn !== state.playerIndex
          || shots.has(key);
        cell.addEventListener("click", () => send({ type: "fire", row, col }));
      } else {
        cell.disabled = !canPlace;
        if (canPlace && ship) {
          const shipName = frota.find((item) => item.id === ship.id).nome;
          cell.setAttribute("aria-label", `${LETTERS[col]}${row + 1}, ${shipName}; clique para reposicionar`);
          cell.addEventListener("click", () => selectShipForReposition(ship.id));
        } else if (canPlace) {
          cell.addEventListener("click", () => placeShip(row, col));
        }
      }
      board.append(cell);
    }
  }
}

function selectShipForReposition(shipId) {
  if (!placements.has(shipId)) return;
  placements.delete(shipId);
  selectedShipId = shipId;
  render();
}

function placeShip(row, col) {
  const ship = currentShip();
  if (!ship) return;

  const cells = Array.from({ length: ship.tamanho }, (_, offset) => ({
    row: row + (vertical ? offset : 0),
    col: col + (vertical ? 0 : offset),
  }));
  const occupied = [...placements.values()].flat();
  if (cells.some((cell) => cell.row >= SIZE || cell.col >= SIZE)) {
    element("instrucao-navio").textContent = "O navio não cabe nessa posição. Escolha outra casa.";
    return;
  }
  if (cells.some((cell) => occupied.some(
    (other) => other.row === cell.row && other.col === cell.col,
  ))) {
    element("instrucao-navio").textContent = "Navios não podem se sobrepor. Escolha outra casa.";
    return;
  }

  placements.set(ship.id, cells);
  selectedShipId = null;
  render();
}

function send(message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

element("formulario-entrada").addEventListener("submit", async (event) => {
  event.preventDefault();
  await frotaCarregada;
  if (frota.length === 0) return;

  const name = element("nome-jogador").value.trim();
  const code = element("codigo-informado").value.trim().toUpperCase()
    || Math.random().toString(36).slice(2, 8).toUpperCase()
    || "SALA";
  element("codigo-informado").value = code;
  connect(name, code);
});

element("botao-direcao").addEventListener("click", () => {
  vertical = !vertical;
  renderPlacementTools();
});

element("confirmar-frota").addEventListener("click", () => {
  const ships = frota.map((ship) => ({ id: ship.id, cells: placements.get(ship.id) }));
  send({ type: "place", ships });
});

element("botao-sair").addEventListener("click", () => {
  socket.close();
  location.reload();
});
