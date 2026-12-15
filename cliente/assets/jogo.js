import {
  carregarFrota,
  conectar,
  enviar,
  normalizarEnderecoServidor,
} from "./conexao.js";
import { desenharLegenda, desenharTela } from "./tabuleiro.js";
import {
  mudarDirecao,
  montarFrotaParaEnvio,
  posicionarNavio,
  selecionarNavioParaReposicionar,
} from "./montar-frota.js";

const obterElemento = (identificador) => document.getElementById(identificador);
const estado = {
  frota: [],
  conexao: null,
  estadoPartida: null,
  vertical: false,
  posicionamentos: new Map(),
  identificadorNavioSelecionado: null,
  entrouNaPartida: false,
  enderecoServidor: location.origin,
};

obterElemento("endereco-servidor-atual").textContent = estado.enderecoServidor;

const acoesTabuleiro = {
  disparar(linha, coluna) {
    enviar(estado.conexao, { tipo: "disparar", linha, coluna });
  },
  selecionar(identificadorNavio) {
    if (selecionarNavioParaReposicionar(estado, identificadorNavio)) {
      desenharTela(estado, acoesTabuleiro);
    }
  },
  posicionar(linha, coluna) {
    const erro = posicionarNavio(estado, linha, coluna);
    if (erro) {
      obterElemento("instrucao-navio").textContent = erro;
      return;
    }
    desenharTela(estado, acoesTabuleiro);
  },
};

function receberMensagem(dados) {
  if (dados.tipo === "erro") {
    obterElemento(estado.entrouNaPartida ? "mensagem" : "erro-entrada").textContent =
      dados.mensagem;
  } else if (dados.tipo === "entrou") {
    estado.entrouNaPartida = true;
    obterElemento("codigo-sala").textContent = dados.codigoSala;
    obterElemento("codigo-compartilhado").textContent = dados.codigoSala;
    obterElemento("inicio").classList.add("oculto");
    obterElemento("partida").classList.remove("oculto");
  } else if (dados.tipo === "estado") {
    estado.estadoPartida = dados;
    desenharTela(estado, acoesTabuleiro);
  }
}

function falhaNaConexao() {
  obterElemento("erro-entrada").textContent = "Não foi possível conectar ao servidor.";
}

function conexaoEncerrada() {
  if (estado.entrouNaPartida && estado.estadoPartida?.fase !== "encerrada") {
    obterElemento("mensagem").textContent = "Conexão encerrada.";
  }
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

  estado.enderecoServidor = endereco;
  obterElemento("endereco-servidor-atual").textContent = estado.enderecoServidor;
  obterElemento("entrada-endereco-servidor").value = estado.enderecoServidor;
  obterElemento("rotulo-endereco-servidor").classList.add("oculto");
  obterElemento("salvar-endereco-servidor").classList.add("oculto");
  obterElemento("erro-endereco-servidor").textContent = "";
  return true;
}

function editarEnderecoServidor() {
  obterElemento("entrada-endereco-servidor").value = estado.enderecoServidor;
  obterElemento("rotulo-endereco-servidor").classList.remove("oculto");
  obterElemento("salvar-endereco-servidor").classList.remove("oculto");
  obterElemento("erro-endereco-servidor").textContent = "";
  obterElemento("entrada-endereco-servidor").focus();
}

async function entrarNaPartida(evento) {
  evento.preventDefault();
  const editorEndereco = obterElemento("rotulo-endereco-servidor");
  if (!editorEndereco.classList.contains("oculto") && !salvarEnderecoServidor()) return;

  const nome = obterElemento("nome-jogador").value.trim();
  const codigo = obterElemento("codigo-informado").value.trim().toUpperCase()
    || Math.random().toString(36).slice(2, 8).toUpperCase()
    || "SALA";
  obterElemento("codigo-informado").value = codigo;

  try {
    estado.frota = await carregarFrota(estado.enderecoServidor);
  } catch (erro) {
    console.error("Erro ao carregar a frota do servidor selecionado:", erro);
    obterElemento("erro-entrada").textContent =
      "Não foi possível carregar os navios desse servidor.";
    return;
  }

  desenharLegenda(estado.frota);
  estado.conexao = conectar(nome, codigo, estado.enderecoServidor, {
    aoReceber: receberMensagem,
    aoFalhar: falhaNaConexao,
    aoFechar: conexaoEncerrada,
  });
}

function confirmarFrota() {
  enviar(estado.conexao, {
    tipo: "posicionar",
    navios: montarFrotaParaEnvio(estado),
  });
}

function sairDaPartida() {
  estado.conexao?.close();
  location.reload();
}

obterElemento("formulario-entrada").addEventListener("submit", entrarNaPartida);
obterElemento("editar-servidor").addEventListener("click", editarEnderecoServidor);
obterElemento("salvar-endereco-servidor").addEventListener("click", salvarEnderecoServidor);
obterElemento("botao-direcao").addEventListener("click", () => {
  mudarDirecao(estado);
  desenharTela(estado, acoesTabuleiro);
});
obterElemento("confirmar-frota").addEventListener("click", confirmarFrota);
obterElemento("botao-sair").addEventListener("click", sairDaPartida);
