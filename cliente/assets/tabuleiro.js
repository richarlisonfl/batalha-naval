import { navioAtual } from "./montar-frota.js";

const TAMANHO_TABULEIRO = 10;
const LETRAS = "ABCDEFGHIJ";
const obterElemento = (identificador) => document.getElementById(identificador);

export function desenharTela(estado, acoes) {
  const partida = estado.estadoPartida;
  const adversario = partida.jogadores[1 - partida.indiceJogador] || "Aguardando adversário";
  obterElemento("titulo-tabuleiro-inimigo").textContent = `Tabuleiro de ${adversario}`;
  obterElemento("aviso-codigo").classList.toggle("oculto", partida.jogadores.length !== 1);

  if (partida.fase === "aguardando") {
    obterElemento("mensagem").textContent = "Aguardando o segundo jogador.";
  } else if (partida.fase === "posicionando") {
    obterElemento("mensagem").textContent = partida.pronto[partida.indiceJogador]
      ? "Frota confirmada. Aguardando o adversário."
      : "Coloque os navios no seu tabuleiro.";
  } else if (partida.fase === "em_andamento") {
    obterElemento("mensagem").textContent = partida.vez === partida.indiceJogador
      ? "Sua vez: escolha uma casa no tabuleiro adversário."
      : `Vez de ${adversario}.`;
  } else {
    obterElemento("mensagem").textContent = partida.motivoFim === "desconexao"
      ? (partida.vencedor === partida.indiceJogador
        ? "O adversário saiu. Você venceu!"
        : "Partida encerrada.")
      : (partida.vencedor === partida.indiceJogador
        ? "Você venceu!"
        : "Sua frota foi destruída.");
  }

  const podePosicionar = partida.fase === "posicionando"
    && !partida.pronto[partida.indiceJogador];
  obterElemento("posicionamento").classList.toggle("oculto", !podePosicionar);
  if (podePosicionar) desenharControlesPosicionamento(estado);
  desenharTabuleiros(estado, podePosicionar, acoes);
}

function desenharControlesPosicionamento(estado) {
  const navio = navioAtual(estado);
  obterElemento("instrucao-navio").textContent = navio
    ? `Posicione ${navio.nome} (${navio.tamanho} casas). Clique em um navio no tabuleiro para reposicioná-lo.`
    : "Sua frota está pronta.";
  desenharFilaFrota(estado);

  const direcao = estado.vertical ? "vertical" : "horizontal";
  obterElemento("botao-direcao").setAttribute("aria-label", `Direção ${direcao}`);
  obterElemento("texto-direcao").textContent = direcao;
  obterElemento("seta-direcao").textContent = estado.vertical ? "↓" : "→";
  obterElemento("confirmar-frota").disabled =
    estado.posicionamentos.size !== estado.frota.length;
}

function desenharFilaFrota(estado) {
  const fila = obterElemento("fila-navios");
  fila.replaceChildren();

  estado.frota.forEach((navio) => {
    const item = document.createElement("li");
    const eAtual = navio.identificador === navioAtual(estado)?.identificador;
    const estaPosicionado = estado.posicionamentos.has(navio.identificador);
    const situacao = estaPosicionado ? "Posicionado" : "Na fila";
    item.className =
      `navio-fila ${eAtual ? "atual" : estaPosicionado ? "posicionado" : "aguardando"}`;
    item.setAttribute(
      "aria-label",
      `${navio.nome}, ${eAtual ? "selecionado" : situacao.toLowerCase()}`,
    );
    if (eAtual) {
      item.setAttribute("aria-current", "step");
      item.style.setProperty("--cor-navio", navio.cor);
    }

    const previa = document.createElement("span");
    previa.className = "previa-navio";
    for (let indiceCasa = 0; indiceCasa < navio.tamanho; indiceCasa += 1) {
      const segmento = document.createElement("span");
      segmento.className = "segmento-navio";
      previa.append(segmento);
    }

    const nome = document.createElement("span");
    nome.className = "nome-navio";
    nome.textContent = navio.nome;
    item.append(previa, nome);

    if (!eAtual && estaPosicionado) {
      const rotulo = document.createElement("span");
      rotulo.className = "estado-navio";
      rotulo.textContent = situacao;
      item.append(rotulo);
    }
    fila.append(item);
  });
}

function desenharTabuleiros(estado, podePosicionar, acoes) {
  const partida = estado.estadoPartida;
  const naviosProprios = !podePosicionar && partida.naviosProprios.length
    ? partida.naviosProprios.flatMap(
      (navio) => navio.casas.map((casa) => ({ ...casa, identificador: navio.identificador })),
    )
    : [...estado.posicionamentos.entries()].flatMap(
      ([identificador, casas]) => casas.map((casa) => ({ ...casa, identificador })),
    );
  const naviosRevelados = partida.naviosRevelados.flatMap(
    (navio) => navio.casas.map((casa) => ({ ...casa, identificador: navio.identificador })),
  );
  const disparosRecebidos = new Map(
    partida.disparosRecebidos.map(
      ({ linha, coluna, acertou }) => [`${linha},${coluna}`, acertou],
    ),
  );
  const disparosRealizados = new Map(
    partida.disparosRealizados.map(
      ({ linha, coluna, acertou }) => [`${linha},${coluna}`, acertou],
    ),
  );
  const podeAtirar = partida.fase === "em_andamento"
    && partida.vez === partida.indiceJogador;
  const tabuleiroAlvo = obterElemento("tabuleiro-inimigo");
  tabuleiroAlvo.classList.toggle("disponivel", podeAtirar);
  tabuleiroAlvo.classList.toggle(
    "aguardando",
    partida.fase === "em_andamento" && !podeAtirar,
  );

  desenharTabuleiro(
    obterElemento("tabuleiro-proprio"),
    naviosProprios,
    disparosRecebidos,
    false,
    podePosicionar,
    estado,
    acoes,
  );
  desenharTabuleiro(
    tabuleiroAlvo,
    naviosRevelados,
    disparosRealizados,
    true,
    false,
    estado,
    acoes,
  );
}

function desenharTabuleiro(tabuleiro, navios, disparos, ehAlvo, podePosicionar, estado, acoes) {
  const partida = estado.estadoPartida;
  tabuleiro.replaceChildren();
  tabuleiro.append(document.createElement("span"));

  for (const letra of LETRAS) {
    const rotulo = document.createElement("span");
    rotulo.className = "coordenada";
    rotulo.textContent = letra;
    tabuleiro.append(rotulo);
  }

  for (let linha = 0; linha < TAMANHO_TABULEIRO; linha += 1) {
    const rotulo = document.createElement("span");
    rotulo.className = "coordenada";
    rotulo.textContent = linha + 1;
    tabuleiro.append(rotulo);

    for (let coluna = 0; coluna < TAMANHO_TABULEIRO; coluna += 1) {
      const chave = `${linha},${coluna}`;
      const casa = document.createElement("button");
      casa.className = "casa";
      casa.type = "button";
      casa.setAttribute("aria-label", `${LETRAS[coluna]}${linha + 1}`);
      const navio = navios.find(
        (item) => item.linha === linha && item.coluna === coluna,
      );
      if (navio) {
        casa.classList.add("navio");
        const dadosNavio = estado.frota.find(
          (item) => item.identificador === navio.identificador,
        );
        casa.style.setProperty("--cor-navio", dadosNavio.cor);
      }
      if (disparos.has(chave)) {
        const acertou = disparos.get(chave);
        casa.classList.add(acertou ? "acerto" : "agua");
        if (ehAlvo && navio && acertou) casa.classList.add("navio-afundado");
        casa.textContent = acertou ? "X" : "·";
      }

      if (ehAlvo) {
        casa.disabled = partida.fase !== "em_andamento"
          || partida.vez !== partida.indiceJogador
          || disparos.has(chave);
        casa.addEventListener("click", () => acoes.disparar(linha, coluna));
      } else {
        casa.disabled = !podePosicionar;
        if (podePosicionar && navio) {
          const nomeNavio = estado.frota.find(
            (item) => item.identificador === navio.identificador,
          ).nome;
          casa.setAttribute(
            "aria-label",
            `${LETRAS[coluna]}${linha + 1}, ${nomeNavio}; clique para reposicionar`,
          );
          casa.addEventListener("click", () => acoes.selecionar(navio.identificador));
        } else if (podePosicionar) {
          casa.addEventListener("click", () => acoes.posicionar(linha, coluna));
        }
      }
      tabuleiro.append(casa);
    }
  }
}

export function desenharLegenda(frota) {
  const itens = [
    ...frota.map((navio) => ({
      significado: `Navio: ${navio.nome}`,
      classe: "navio",
      cor: navio.cor,
    })),
    { significado: "Tiro que acertou", classe: "acerto", marcador: "X" },
    { significado: "Tiro que errou (água)", classe: "agua", marcador: "·" },
    {
      significado: "Navio afundado",
      classe: "navio-afundado",
      cor: frota[0].cor,
      marcador: "X",
    },
  ];
  const lista = obterElemento("itens-legenda");
  lista.replaceChildren();

  itens.forEach((itemLegenda) => {
    const item = document.createElement("li");
    const quadrado = document.createElement("span");
    quadrado.className = `legenda-quadrado ${itemLegenda.classe}`;
    quadrado.setAttribute("aria-hidden", "true");
    if (itemLegenda.cor) quadrado.style.setProperty("--cor-navio", itemLegenda.cor);
    if (itemLegenda.marcador) quadrado.textContent = itemLegenda.marcador;

    const significado = document.createElement("span");
    significado.textContent = itemLegenda.significado;
    item.append(quadrado, significado);
    lista.append(item);
  });
}
