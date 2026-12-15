from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any

from aiohttp import WSMsgType, web

from servidor.jogo import Jogador, Sala, interpretar_coordenada, validar_frota

registrador = logging.getLogger(__name__)

PADRAO_CODIGO_SALA = re.compile(r"^[A-Z0-9]{4,8}$")
salas: dict[str, Sala] = {}
bloqueio_salas = asyncio.Lock()


def indice_jogador(sala: Sala, jogador: Jogador) -> int:
    return sala.jogadores.index(jogador)


def montar_estado(sala: Sala, indice: int) -> dict[str, Any]:
    jogador_proprio = sala.jogadores[indice]
    disparos_recebidos = sala.jogadores[1 - indice].disparos if len(sala.jogadores) == 2 else {}
    navios_proprios = [
        {
            "identificador": identificador,
            "casas": [{"linha": linha, "coluna": coluna} for linha, coluna in sorted(casas)],
        }
        for identificador, casas in jogador_proprio.navios.items()
    ]
    navios_revelados = []
    if len(sala.jogadores) == 2:
        adversario = sala.jogadores[1 - indice]
        navios_revelados = [
            {
                "identificador": identificador,
                "casas": [{"linha": linha, "coluna": coluna} for linha, coluna in sorted(casas)],
            }
            for identificador, casas in adversario.navios.items()
            if casas.issubset(jogador_proprio.disparos)
        ]
    return {
        "tipo": "estado",
        "codigoSala": sala.codigo,
        "fase": sala.fase,
        "indiceJogador": indice,
        "jogadores": [jogador.nome for jogador in sala.jogadores],
        "pronto": [bool(jogador.navios) for jogador in sala.jogadores],
        "vez": sala.vez,
        "naviosProprios": navios_proprios,
        "naviosRevelados": navios_revelados,
        "disparosRecebidos": [
            {"linha": linha, "coluna": coluna, "acertou": acertou}
            for (linha, coluna), acertou in disparos_recebidos.items()
        ],
        "disparosRealizados": [
            {"linha": linha, "coluna": coluna, "acertou": acertou}
            for (linha, coluna), acertou in jogador_proprio.disparos.items()
        ],
        "vencedor": sala.vencedor,
        "motivoFim": sala.motivo_fim,
    }


async def enviar_json(conexao: web.WebSocketResponse, dados: dict[str, Any]) -> None:
    if not conexao.closed:
        await conexao.send_str(json.dumps(dados))


async def transmitir_estado(sala: Sala) -> None:
    await asyncio.gather(*(
        enviar_json(jogador.conexao, montar_estado(sala, indice))
        for indice, jogador in enumerate(sala.jogadores)
        if jogador.conectado
    ))


async def recusar(conexao: web.WebSocketResponse, mensagem: str) -> None:
    registrador.warning("Ação recusada: %s", mensagem)
    await enviar_json(conexao, {"tipo": "erro", "mensagem": mensagem})


async def entrar_na_sala(
    conexao: web.WebSocketResponse,
    dados: dict[str, Any],
) -> tuple[Sala, Jogador] | None:
    codigo = dados.get("codigoSala")
    nome = dados.get("nome")
    if not isinstance(codigo, str) or not PADRAO_CODIGO_SALA.fullmatch(codigo):
        await recusar(conexao, "O código da sala deve ter de 4 a 8 letras ou números.")
        return None
    if not isinstance(nome, str) or not nome.strip():
        await recusar(conexao, "Informe um nome para entrar na sala.")
        return None

    codigo = codigo.upper()
    async with bloqueio_salas:
        sala = salas.get(codigo)
        if sala is None:
            sala = Sala(codigo=codigo)
            salas[codigo] = sala
        if len(sala.jogadores) >= 2 or sala.fase == "encerrada":
            await recusar(conexao, "Essa sala já está cheia ou encerrada.")
            return None
        jogador = Jogador(nome=nome.strip()[:20], conexao=conexao)
        sala.jogadores.append(jogador)
        registrador.info("Jogador %d entrou na sala %s", len(sala.jogadores), codigo)
        if len(sala.jogadores) == 2:
            sala.fase = "posicionando"
            registrador.info("Os dois jogadores entraram na sala %s", codigo)

    await enviar_json(conexao, {"tipo": "entrou", "codigoSala": codigo})
    await transmitir_estado(sala)
    return sala, jogador


async def tratar_mensagem(sala: Sala, jogador: Jogador, dados: Any) -> None:
    if not isinstance(dados, dict):
        await recusar(jogador.conexao, "Mensagem inválida.")
        return

    indice = indice_jogador(sala, jogador)
    tipo_mensagem = dados.get("tipo")
    if tipo_mensagem == "posicionar":
        if sala.fase != "posicionando":
            await recusar(jogador.conexao, "Ainda não é possível posicionar os navios.")
            return
        if jogador.navios:
            await recusar(jogador.conexao, "A frota já foi confirmada.")
            return
        navios, erro = validar_frota(dados.get("navios"))
        if erro:
            await recusar(jogador.conexao, erro)
            return
        jogador.navios = navios or {}
        registrador.info("Jogador %d confirmou a frota na sala %s", indice + 1, sala.codigo)
        if all(membro.navios for membro in sala.jogadores):
            sala.fase = "em_andamento"
            sala.vez = 0
            registrador.info("Partida iniciada na sala %s", sala.codigo)
        await transmitir_estado(sala)
        return

    if tipo_mensagem == "disparar":
        coordenada = interpretar_coordenada(dados)
        if coordenada is None:
            await recusar(jogador.conexao, "Coordenada inválida.")
            return
        acertou, erro = sala.disparar(indice, coordenada)
        if erro:
            await recusar(jogador.conexao, erro)
            return
        casa = f"{chr(65 + coordenada[1])}{coordenada[0] + 1}"
        resultado = "acerto" if acertou else "água"
        registrador.info(
            "Jogador %d disparou em %s na sala %s: %s",
            indice + 1,
            casa,
            sala.codigo,
            resultado,
        )
        if sala.fase == "encerrada":
            registrador.info("Jogador %d venceu a partida na sala %s", indice + 1, sala.codigo)
        elif acertou:
            registrador.info("Jogador %d continua jogando", indice + 1)
        else:
            registrador.info("Vez passada para o jogador %d", 2 - indice)
        await transmitir_estado(sala)
        return

    await recusar(jogador.conexao, "Ação desconhecida.")


async def atender_websocket(requisicao: web.Request) -> web.WebSocketResponse:
    conexao = web.WebSocketResponse(heartbeat=25, max_msg_size=64 * 1024)
    await conexao.prepare(requisicao)
    registrador.info("Nova conexão WebSocket")
    sala: Sala | None = None
    jogador: Jogador | None = None

    try:
        async for mensagem in conexao:
            if mensagem.type == WSMsgType.TEXT:
                try:
                    dados = json.loads(mensagem.data)
                except json.JSONDecodeError:
                    await recusar(conexao, "JSON inválido.")
                    continue
                if sala is None:
                    if isinstance(dados, dict) and dados.get("tipo") == "entrar":
                        entrada = await entrar_na_sala(conexao, dados)
                        if entrada:
                            sala, jogador = entrada
                        else:
                            await conexao.close()
                    else:
                        await recusar(conexao, "Entre em uma sala antes de jogar.")
                elif jogador is not None:
                    await tratar_mensagem(sala, jogador, dados)
            elif mensagem.type == WSMsgType.ERROR:
                registrador.warning("Erro no WebSocket: %s", conexao.exception())
    finally:
        if sala is not None and jogador is not None:
            jogador.conectado = False
            indice = indice_jogador(sala, jogador)
            registrador.info("Jogador %d desconectou da sala %s", indice + 1, sala.codigo)
            conectados = [membro for membro in sala.jogadores if membro.conectado]
            if sala.fase != "encerrada" and conectados:
                sala.fase = "encerrada"
                sala.vencedor = indice_jogador(sala, conectados[0])
                sala.motivo_fim = "desconexao"
                registrador.info(
                    "Partida encerrada por desconexão; jogador %d venceu",
                    sala.vencedor + 1,
                )
                await transmitir_estado(sala)
            if not conectados:
                async with bloqueio_salas:
                    if salas.get(sala.codigo) is sala:
                        del salas[sala.codigo]
                        registrador.info("Sala %s removida", sala.codigo)
    return conexao
