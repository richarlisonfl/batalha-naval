const TAMANHO_TABULEIRO = 10;
const LETRAS = "ABCDEFGHIJ";
const obterElemento = (identificador) => document.getElementById(identificador);

let frota = [];
let conexao;
let estadoPartida;
let vertical = false;
let posicionamentos = new Map();
let identificadorNavioSelecionado = null;
let entrouNaPartida = false;
let enderecoServidor = location.origin;

obterElemento("endereco-servidor-atual").textContent = enderecoServidor;

// Comunicação entre o navegador e o servidor.
function conectar(nome, codigo, enderecoBase) {
  const enderecoWebSocket = new URL("/ws", enderecoBase);
  enderecoWebSocket.protocol = enderecoWebSocket.protocol === "https:" ? "wss:" : "ws:";
  conexao = new WebSocket(enderecoWebSocket.href);
  conexao.addEventListener("open", () => {
    conexao.send(JSON.stringify({ tipo: "entrar", codigoSala: codigo, nome }));
  });
  conexao.addEventListener("message", (evento) => {
    const dados = JSON.parse(evento.data);
    if (dados.tipo === "erro") {
      obterElemento(entrouNaPartida ? "mensagem" : "erro-entrada").textContent = dados.mensagem;
    } else if (dados.tipo === "entrou") {
      entrouNaPartida = true;
      obterElemento("codigo-sala").textContent = dados.codigoSala;
      obterElemento("codigo-compartilhado").textContent = dados.codigoSala;
      obterElemento("inicio").classList.add("oculto");
      obterElemento("partida").classList.remove("oculto");
    } else if (dados.tipo === "estado") {
      estadoPartida = dados;
      desenharTela();
    }
  });
  conexao.addEventListener("error", () => {
    obterElemento("erro-entrada").textContent = "Não foi possível conectar ao servidor.";
  });
  conexao.addEventListener("close", () => {
    if (entrouNaPartida && estadoPartida?.fase !== "encerrada") {
      obterElemento("mensagem").textContent = "Conexão encerrada.";
    }
  });
}

async function carregarFrota(enderecoBase) {
  const resposta = await fetch(new URL("/api/frota", enderecoBase));
  if (!resposta.ok) throw new Error("Não foi possível carregar a frota.");

  const dados = await resposta.json();
  if (!Array.isArray(dados) || dados.length === 0) {
    throw new Error("O arquivo da frota está vazio ou inválido.");
  }

  frota = dados;
  desenharLegenda();
}

function normalizarEnderecoServidor(valor) {
  let endereco;
  try {
    endereco = new URL(valor.trim());
  } catch {
    return null;
  }

  if (!["http:", "https:"].includes(endereco.protocol)
    || endereco.username
    || endereco.password
    || endereco.pathname !== "/"
    || endereco.search
    || endereco.hash) {
    return null;
  }
  return endereco.origin;
}

function salvarEnderecoServidor() {
  const endereco = normalizarEnderecoServidor(
    obterElemento("entrada-endereco-servidor").value,
  );
  if (!endereco) {
    obterElemento("erro-endereco-servidor").textContent =
      "Informe um endereço completo, como http://192.168.1.10:8080.";
    return false;
  }

  enderecoServidor = endereco;
  obterElemento("endereco-servidor-atual").textContent = enderecoServidor;
  obterElemento("entrada-endereco-servidor").value = enderecoServidor;
  obterElemento("rotulo-endereco-servidor").classList.add("oculto");
  obterElemento("salvar-endereco-servidor").classList.add("oculto");
  obterElemento("erro-endereco-servidor").textContent = "";
  return true;
}

// Converte o estado recebido em mensagens e tabuleiros visíveis.
function desenharTela() {
  const adversario = estadoPartida.jogadores[1 - estadoPartida.indiceJogador] || "Aguardando adversário";
  obterElemento("titulo-tabuleiro-inimigo").textContent = `Tabuleiro de ${adversario}`;
  obterElemento("aviso-codigo").classList.toggle("oculto", estadoPartida.jogadores.length !== 1);

  if (estadoPartida.fase === "aguardando") {
    obterElemento("mensagem").textContent = "Aguardando o segundo jogador.";
  } else if (estadoPartida.fase === "posicionando") {
    obterElemento("mensagem").textContent = estadoPartida.pronto[estadoPartida.indiceJogador]
      ? "Frota confirmada. Aguardando o adversário."
      : "Coloque os navios no seu tabuleiro.";
  } else if (estadoPartida.fase === "em_andamento") {
    obterElemento("mensagem").textContent = estadoPartida.vez === estadoPartida.indiceJogador
      ? "Sua vez: escolha uma casa no tabuleiro adversário."
      : `Vez de ${adversario}.`;
  } else {
    obterElemento("mensagem").textContent = estadoPartida.motivoFim === "desconexao"
      ? (estadoPartida.vencedor === estadoPartida.indiceJogador ? "O adversário saiu. Você venceu!" : "Partida encerrada.")
      : (estadoPartida.vencedor === estadoPartida.indiceJogador ? "Você venceu!" : "Sua frota foi destruída.");
  }

  const podePosicionar = estadoPartida.fase === "posicionando"
    && !estadoPartida.pronto[estadoPartida.indiceJogador];
  obterElemento("posicionamento").classList.toggle("oculto", !podePosicionar);
  if (podePosicionar) desenharControlesPosicionamento();
  desenharTabuleiros(podePosicionar);
}

function desenharControlesPosicionamento() {
  const navio = navioAtual();
  obterElemento("instrucao-navio").textContent = navio
    ? `Posicione ${navio.nome} (${navio.tamanho} casas). Clique em um navio no tabuleiro para reposicioná-lo.`
    : "Sua frota está pronta.";
  desenharFilaFrota();
  const direcao = vertical ? "vertical" : "horizontal";
  obterElemento("botao-direcao").setAttribute("aria-label", `Direção ${direcao}`);
  obterElemento("texto-direcao").textContent = direcao;
  obterElemento("seta-direcao").textContent = vertical ? "↓" : "→";
  obterElemento("confirmar-frota").disabled = posicionamentos.size !== frota.length;
}

function navioAtual() {
  return frota.find((navio) => navio.identificador === identificadorNavioSelecionado)
    || frota.find((navio) => !posicionamentos.has(navio.identificador));
}

function desenharFilaFrota() {
  const fila = obterElemento("fila-navios");
  fila.replaceChildren();

  frota.forEach((navio) => {
    const item = document.createElement("li");
    const eAtual = navio.identificador === navioAtual()?.identificador;
    const estaPosicionado = posicionamentos.has(navio.identificador);
    const situacao = estaPosicionado ? "Posicionado" : "Na fila";
    item.className = `navio-fila ${eAtual ? "atual" : estaPosicionado ? "posicionado" : "aguardando"}`;
    item.setAttribute("aria-label", `${navio.nome}, ${eAtual ? "selecionado" : situacao.toLowerCase()}`);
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

function desenharTabuleiros(podePosicionar) {
  const naviosProprios = !podePosicionar && estadoPartida.naviosProprios.length
    ? estadoPartida.naviosProprios.flatMap(
      (navio) => navio.casas.map((casa) => ({ ...casa, identificador: navio.identificador })),
    )
    : [...posicionamentos.entries()].flatMap(
      ([identificador, casas]) => casas.map((casa) => ({ ...casa, identificador })),
    );
  const naviosRevelados = estadoPartida.naviosRevelados.flatMap(
    (navio) => navio.casas.map((casa) => ({ ...casa, identificador: navio.identificador })),
  );
  const disparosRecebidos = new Map(
    estadoPartida.disparosRecebidos.map(
      ({ linha, coluna, acertou }) => [`${linha},${coluna}`, acertou],
    ),
  );
  const disparosRealizados = new Map(
    estadoPartida.disparosRealizados.map(
      ({ linha, coluna, acertou }) => [`${linha},${coluna}`, acertou],
    ),
  );
  const podeAtirar = estadoPartida.fase === "em_andamento"
    && estadoPartida.vez === estadoPartida.indiceJogador;
  const tabuleiroAlvo = obterElemento("tabuleiro-inimigo");
  tabuleiroAlvo.classList.toggle("disponivel", podeAtirar);
  tabuleiroAlvo.classList.toggle(
    "aguardando",
    estadoPartida.fase === "em_andamento" && !podeAtirar,
  );

  desenharTabuleiro(
    obterElemento("tabuleiro-proprio"),
    naviosProprios,
    disparosRecebidos,
    false,
    podePosicionar,
  );
  desenharTabuleiro(tabuleiroAlvo, naviosRevelados, disparosRealizados, true, false);
}

function desenharTabuleiro(tabuleiro, navios, disparos, ehAlvo, podePosicionar) {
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
        const dadosNavio = frota.find((item) => item.identificador === navio.identificador);
        casa.style.setProperty("--cor-navio", dadosNavio.cor);
      }
      if (disparos.has(chave)) {
        const acertou = disparos.get(chave);
        casa.classList.add(acertou ? "acerto" : "agua");
        if (ehAlvo && navio && acertou) casa.classList.add("navio-afundado");
        casa.textContent = acertou ? "X" : "·";
      }

      if (ehAlvo) {
        casa.disabled = estadoPartida.fase !== "em_andamento"
          || estadoPartida.vez !== estadoPartida.indiceJogador
          || disparos.has(chave);
        casa.addEventListener(
          "click",
          () => enviar({ tipo: "disparar", linha, coluna }),
        );
      } else {
        casa.disabled = !podePosicionar;
        if (podePosicionar && navio) {
          const nomeNavio = frota.find(
            (item) => item.identificador === navio.identificador,
          ).nome;
          casa.setAttribute(
            "aria-label",
            `${LETRAS[coluna]}${linha + 1}, ${nomeNavio}; clique para reposicionar`,
          );
          casa.addEventListener("click", () => selecionarNavioParaReposicionar(navio.identificador));
        } else if (podePosicionar) {
          casa.addEventListener("click", () => posicionarNavio(linha, coluna));
        }
      }
      tabuleiro.append(casa);
    }
  }
}

function desenharLegenda() {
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

// Ações de posicionamento e envio de mensagens.
function selecionarNavioParaReposicionar(identificadorNavio) {
  if (!posicionamentos.has(identificadorNavio)) return;
  posicionamentos.delete(identificadorNavio);
  identificadorNavioSelecionado = identificadorNavio;
  desenharTela();
}

function posicionarNavio(linha, coluna) {
  const navio = navioAtual();
  if (!navio) return;

  const casas = Array.from({ length: navio.tamanho }, (_, deslocamento) => ({
    linha: linha + (vertical ? deslocamento : 0),
    coluna: coluna + (vertical ? 0 : deslocamento),
  }));
  const casasOcupadas = [...posicionamentos.values()].flat();
  if (casas.some(
    (casa) => casa.linha >= TAMANHO_TABULEIRO || casa.coluna >= TAMANHO_TABULEIRO,
  )) {
    obterElemento("instrucao-navio").textContent = "O navio não cabe nessa posição. Escolha outra casa.";
    return;
  }
  if (casas.some((casa) => casasOcupadas.some(
    (outraCasa) => outraCasa.linha === casa.linha && outraCasa.coluna === casa.coluna,
  ))) {
    obterElemento("instrucao-navio").textContent = "Navios não podem se sobrepor. Escolha outra casa.";
    return;
  }

  posicionamentos.set(navio.identificador, casas);
  identificadorNavioSelecionado = null;
  desenharTela();
}

function enviar(dados) {
  if (conexao.readyState === WebSocket.OPEN) {
    conexao.send(JSON.stringify(dados));
  }
}

// Eventos que iniciam as ações da interface.
obterElemento("formulario-entrada").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const editorEndereco = obterElemento("rotulo-endereco-servidor");
  if (!editorEndereco.classList.contains("oculto") && !salvarEnderecoServidor()) return;

  const nome = obterElemento("nome-jogador").value.trim();
  const codigo = obterElemento("codigo-informado").value.trim().toUpperCase()
    || Math.random().toString(36).slice(2, 8).toUpperCase()
    || "SALA";
  obterElemento("codigo-informado").value = codigo;
  try {
    await carregarFrota(enderecoServidor);
  } catch (erro) {
    console.error("Erro ao carregar a frota do servidor selecionado:", erro);
    obterElemento("erro-entrada").textContent =
      "Não foi possível carregar os navios desse servidor.";
    return;
  }
  conectar(nome, codigo, enderecoServidor);
});

obterElemento("editar-servidor").addEventListener("click", () => {
  obterElemento("entrada-endereco-servidor").value = enderecoServidor;
  obterElemento("rotulo-endereco-servidor").classList.remove("oculto");
  obterElemento("salvar-endereco-servidor").classList.remove("oculto");
  obterElemento("erro-endereco-servidor").textContent = "";
  obterElemento("entrada-endereco-servidor").focus();
});

obterElemento("salvar-endereco-servidor").addEventListener("click", salvarEnderecoServidor);

obterElemento("botao-direcao").addEventListener("click", () => {
  vertical = !vertical;
  desenharControlesPosicionamento();
});

obterElemento("confirmar-frota").addEventListener("click", () => {
  const navios = frota.map((navio) => ({
    identificador: navio.identificador,
    casas: posicionamentos.get(navio.identificador),
  }));
  enviar({ tipo: "posicionar", navios });
});

obterElemento("botao-sair").addEventListener("click", () => {
  conexao.close();
  location.reload();
});
