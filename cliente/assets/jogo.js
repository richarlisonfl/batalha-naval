import * as conexao from "./conexao.js";
import * as tabuleiro from "./tabuleiro.js";
import * as montarFrota from "./montar-frota.js";

const elemento = (id) => document.getElementById(id);
const estado = {
  frota: [],
  conexao: null,
  estadoPartida: null,
  vertical: false,
  posicionamentos: new Map(),
  identificadorNavioSelecionado: null,
  entrouNaPartida: false,
  // Endereço usado para carregar a frota e conectar ao servidor.
  srv: location.origin,
};

elemento("serv-atual").textContent = estado.srv;

async function atualizarQRCodeServidor() {
  const codigo = elemento("qrcode-servidor");
  elemento("erro-qrcode-servidor").textContent = "";

  try {
    const { default: qrcode } = await import(
      "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm"
    );
    const qr = qrcode(0, "M");
    qr.addData(estado.srv);
    qr.make();
    codigo.innerHTML = qr.createSvgTag(5, 4);
  } catch (erro) {
    console.error("Erro ao gerar o QR code do servidor:", erro);
    codigo.replaceChildren();
    elemento("erro-qrcode-servidor").textContent =
      "Não foi possível gerar o QR code. Verifique sua conexão com a internet.";
  }
}

atualizarQRCodeServidor();

const acoesTabuleiro = {
  disparar(linha, coluna) {
    conexao.enviar(estado.conexao, { tipo: "disparar", linha, coluna });
  },
  selecionar(identificadorNavio) {
    if (montarFrota.selecionarNavioParaReposicionar(estado, identificadorNavio)) {
      tabuleiro.desenharTela(estado, acoesTabuleiro);
    }
  },
  posicionar(linha, coluna) {
    const erro = montarFrota.posicionarNavio(estado, linha, coluna);
    if (erro) {
      elemento("instrucao-navio").textContent = erro;
      return;
    }
    tabuleiro.desenharTela(estado, acoesTabuleiro);
  },
};

function receberMsg(dados) {
  if (dados.tipo === "erro") {
    elemento(estado.entrouNaPartida ? "msg" : "erro-entrada").textContent =
      dados.msg;
  } else if (dados.tipo === "entrou") {
    estado.entrouNaPartida = true;
    elemento("codigo-sala").textContent = dados.codigoSala;
    elemento("codigo-compartilhado").textContent = dados.codigoSala;
    elemento("inicio").classList.add("oculto");
    elemento("partida").classList.remove("oculto");
  } else if (dados.tipo === "estado") {
    estado.estadoPartida = dados;
    tabuleiro.desenharTela(estado, acoesTabuleiro);
  }
}

function falhaNaConexao() {
  elemento("erro-entrada").textContent = "Não foi possível conectar ao servidor.";
}

function conexaoEncerrada() {
  if (estado.entrouNaPartida && estado.estadoPartida?.fase !== "encerrada") {
    elemento("msg").textContent = "Conexão encerrada.";
  }
}

function salvarEnderecoServidor() {
  const endereco = conexao.normalizarEnderecoServidor(
    elemento("entrada-endereco-servidor").value,
  );
  if (!endereco) {
    elemento("erro-endereco-servidor").textContent =
      "Informe um endereço completo, como http://192.168.1.10:8080.";
    return false;
  }

  estado.srv = endereco;
  elemento("serv-atual").textContent = estado.srv;
  elemento("entrada-endereco-servidor").value = estado.srv;
  atualizarQRCodeServidor();
  elemento("rotulo-endereco-servidor").classList.add("oculto");
  elemento("salvar-endereco-servidor").classList.add("oculto");
  elemento("erro-endereco-servidor").textContent = "";
  return true;
}

function editarEnderecoServidor() {
  elemento("entrada-endereco-servidor").value = estado.srv;
  elemento("rotulo-endereco-servidor").classList.remove("oculto");
  elemento("salvar-endereco-servidor").classList.remove("oculto");
  elemento("erro-endereco-servidor").textContent = "";
  elemento("entrada-endereco-servidor").focus();
}

async function entrarNaPartida(evento) {
  evento.preventDefault();
  const editorEndereco = elemento("rotulo-endereco-servidor");
  if (!editorEndereco.classList.contains("oculto") && !salvarEnderecoServidor()) return;

  const nome = elemento("nome-jogador").value.trim();
  const codigo = elemento("codigo-informado").value.trim().toUpperCase()
    || Math.random().toString(36).slice(2, 8).toUpperCase()
    || "SALA";
  elemento("codigo-informado").value = codigo;

  try {
    estado.frota = await conexao.carregarFrota(estado.srv);
  } catch (erro) {
    console.error("Erro ao carregar a frota do servidor selecionado:", erro);
    elemento("erro-entrada").textContent =
      "Não foi possível carregar os navios desse servidor.";
    return;
  }

  tabuleiro.desenharLegenda(estado.frota);
  estado.conexao = conexao.conectar(nome, codigo, estado.srv, {
    aoReceber: receberMsg,
    aoFalhar: falhaNaConexao,
    aoFechar: conexaoEncerrada,
  });
}

function confirmarFrota() {
  conexao.enviar(estado.conexao, {
    tipo: "posicionar",
    navios: montarFrota.montarFrotaParaEnvio(estado),
  });
}

function sairDaPartida() {
  estado.conexao?.close();
  location.reload();
}

elemento("formulario-entrada").addEventListener("submit", entrarNaPartida);
elemento("editar-servidor").addEventListener("click", editarEnderecoServidor);
elemento("salvar-endereco-servidor").addEventListener("click", salvarEnderecoServidor);
elemento("botao-direcao").addEventListener("click", () => {
  montarFrota.mudarDirecao(estado);
  tabuleiro.desenharTela(estado, acoesTabuleiro);
});
elemento("confirmar-frota").addEventListener("click", confirmarFrota);
elemento("botao-sair").addEventListener("click", sairDaPartida);
