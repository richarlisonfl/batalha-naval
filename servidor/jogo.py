from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

TAMANHO_TABULEIRO = 10
ARQUIVO_FROTA = Path(__file__).resolve().parent.parent / "cliente" / "assets" / "frota.json"
with ARQUIVO_FROTA.open(encoding="utf-8") as arquivo:
    FROTA = {navio["identificador"]: navio for navio in json.load(arquivo)}

Coordenada = tuple[int, int]


def interpretar_coordenada(valor: Any) -> Coordenada | None:
    if not isinstance(valor, dict):
        return None
    linha, coluna = valor.get("linha"), valor.get("coluna")
    if type(linha) is not int or type(coluna) is not int:
        return None
    if not (0 <= linha < TAMANHO_TABULEIRO and 0 <= coluna < TAMANHO_TABULEIRO):
        return None
    return linha, coluna


def validar_frota(navios: Any) -> tuple[dict[str, set[Coordenada]] | None, str | None]:
    if not isinstance(navios, list) or len(navios) != len(FROTA):
        return None, f"A frota deve conter exatamente {len(FROTA)} navios."

    posicionados: dict[str, set[Coordenada]] = {}
    ocupadas: set[Coordenada] = set()

    for navio in navios:
        if not isinstance(navio, dict):
            return None, "Formato de navio inválido."
        identificador = navio.get("identificador")
        if not isinstance(identificador, str) or identificador not in FROTA or identificador in posicionados:
            return None, "Navio desconhecido ou repetido."

        casas_brutas = navio.get("casas")
        if not isinstance(casas_brutas, list):
            return None, "As coordenadas do navio são inválidas."
        casas: list[Coordenada] = []
        for casa_bruta in casas_brutas:
            coordenada = interpretar_coordenada(casa_bruta)
            if coordenada is None:
                return None, "Há uma coordenada fora do tabuleiro."
            casas.append(coordenada)

        tamanho_esperado = FROTA[identificador]["tamanho"]
        if len(casas) != tamanho_esperado or len(set(casas)) != tamanho_esperado:
            return None, f"{FROTA[identificador]['nome']} deve ocupar {tamanho_esperado} casas distintas."

        linhas = {linha for linha, _ in casas}
        colunas = {coluna for _, coluna in casas}
        if len(linhas) != 1 and len(colunas) != 1:
            return None, "Os navios devem ficar na horizontal ou vertical."
        ordenadas = sorted(casas)
        if len(linhas) == 1:
            sequenciais = [coluna for _, coluna in ordenadas]
        else:
            sequenciais = [linha for linha, _ in ordenadas]
        if sequenciais != list(range(sequenciais[0], sequenciais[0] + tamanho_esperado)):
            return None, "As casas de cada navio devem ser consecutivas."

        conjunto_casas = set(casas)
        if ocupadas.intersection(conjunto_casas):
            return None, "Os navios não podem se sobrepor."
        ocupadas.update(conjunto_casas)
        posicionados[identificador] = conjunto_casas

    if set(posicionados) != set(FROTA):
        return None, "A frota está incompleta."
    return posicionados, None


@dataclass
class Jogador:
    nome: str
    conexao: Any
    navios: dict[str, set[Coordenada]] = field(default_factory=dict)
    disparos: dict[Coordenada, bool] = field(default_factory=dict)
    conectado: bool = True


@dataclass
class Sala:
    codigo: str
    jogadores: list[Jogador] = field(default_factory=list)
    fase: str = "aguardando"
    vez: int = 0
    vencedor: int | None = None
    motivo_fim: str | None = None

    def todas_as_casas_dos_navios(self, indice_jogador: int) -> set[Coordenada]:
        return set().union(*self.jogadores[indice_jogador].navios.values())

    def disparar(self, indice_jogador: int, coordenada: Coordenada) -> tuple[bool | None, str | None]:
        if self.fase != "em_andamento":
            return None, "A partida ainda não está em andamento."
        linha, coluna = coordenada
        if type(linha) is not int or type(coluna) is not int or not (
            0 <= linha < TAMANHO_TABULEIRO and 0 <= coluna < TAMANHO_TABULEIRO
        ):
            return None, "Coordenada inválida."
        if self.vez != indice_jogador:
            return None, "Não é a sua vez."
        atirador = self.jogadores[indice_jogador]
        if coordenada in atirador.disparos:
            return None, "Essa coordenada já foi atacada."

        casas_alvo = self.todas_as_casas_dos_navios(1 - indice_jogador)
        acertou = coordenada in casas_alvo
        atirador.disparos[coordenada] = acertou
        if acertou:
            if set(atirador.disparos).intersection(casas_alvo) == casas_alvo:
                self.fase = "encerrada"
                self.vencedor = indice_jogador
        else:
            self.vez = 1 - indice_jogador
        return acertou, None
