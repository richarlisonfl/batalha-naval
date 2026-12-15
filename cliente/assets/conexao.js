export async function carregarFrota(enderecoBase) {
  const resposta = await fetch(new URL("/api/frota", enderecoBase));
  if (!resposta.ok) throw new Error("Não foi possível carregar a frota.");

  const frota = await resposta.json();
  if (!Array.isArray(frota) || frota.length === 0) {
    throw new Error("O arquivo da frota está vazio ou inválido.");
  }
  return frota;
}

export function normalizarEnderecoServidor(valor) {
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

export function conectar(nome, codigo, enderecoBase, chamadas) {
  const enderecoWebSocket = new URL("/ws", enderecoBase);
  enderecoWebSocket.protocol = enderecoWebSocket.protocol === "https:" ? "wss:" : "ws:";
  const conexao = new WebSocket(enderecoWebSocket.href);

  conexao.addEventListener("open", () => {
    conexao.send(JSON.stringify({ tipo: "entrar", codigoSala: codigo, nome }));
  });
  conexao.addEventListener("message", (evento) => {
    chamadas.aoReceber(JSON.parse(evento.data));
  });
  conexao.addEventListener("error", chamadas.aoFalhar);
  conexao.addEventListener("close", chamadas.aoFechar);
  return conexao;
}

export function enviar(conexao, dados) {
  if (conexao?.readyState === WebSocket.OPEN) {
    conexao.send(JSON.stringify(dados));
  }
}
