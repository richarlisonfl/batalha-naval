const TAMANHO_TABULEIRO = 10;

export function navioAtual(estado) {
  return estado.frota.find(
    (navio) => navio.identificador === estado.identificadorNavioSelecionado,
  ) || estado.frota.find(
    (navio) => !estado.posicionamentos.has(navio.identificador),
  );
}

export function mudarDirecao(estado) {
  estado.vertical = !estado.vertical;
}

export function selecionarNavioParaReposicionar(estado, identificadorNavio) {
  if (!estado.posicionamentos.has(identificadorNavio)) return false;
  estado.posicionamentos.delete(identificadorNavio);
  estado.identificadorNavioSelecionado = identificadorNavio;
  return true;
}

export function posicionarNavio(estado, linha, coluna) {
  const navio = navioAtual(estado);
  if (!navio) return null;

  const casas = Array.from({ length: navio.tamanho }, (_, deslocamento) => ({
    linha: linha + (estado.vertical ? deslocamento : 0),
    coluna: coluna + (estado.vertical ? 0 : deslocamento),
  }));
  const casasOcupadas = [...estado.posicionamentos.values()].flat();

  if (casas.some(
    (casa) => casa.linha >= TAMANHO_TABULEIRO || casa.coluna >= TAMANHO_TABULEIRO,
  )) {
    return "O navio não cabe nessa posição. Escolha outra casa.";
  }
  if (casas.some((casa) => casasOcupadas.some(
    (outraCasa) => outraCasa.linha === casa.linha && outraCasa.coluna === casa.coluna,
  ))) {
    return "Navios não podem se sobrepor. Escolha outra casa.";
  }

  estado.posicionamentos.set(navio.identificador, casas);
  estado.identificadorNavioSelecionado = null;
  return null;
}

export function montarFrotaParaEnvio(estado) {
  return estado.frota.map((navio) => ({
    identificador: navio.identificador,
    casas: estado.posicionamentos.get(navio.identificador),
  }));
}
