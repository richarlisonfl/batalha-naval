from __future__ import annotations
import asyncio
import json
import logging
import re
from typing import Any

from aiohttp import WSMsgType, web

from servidor.game import Player, Room, parse_coordinate, validate_fleet

logger = logging.getLogger(__name__)

ROOM_CODE = re.compile(r"^[A-Z0-9]{4,8}$")
rooms: dict[str, Room] = {}
rooms_lock = asyncio.Lock()


def player_index(room: Room, player: Player) -> int:
    return room.players.index(player)


def state_for(room: Room, index: int) -> dict[str, Any]:
    own = room.players[index]
    incoming = room.players[1 - index].shots if len(room.players) == 2 else {}
    own_ships = [
        {"id": ship_id, "cells": [{"row": row, "col": col} for row, col in sorted(cells)]}
        for ship_id, cells in own.ships.items()
    ]
    revealed_ships = []
    if len(room.players) == 2:
        opponent = room.players[1 - index]
        revealed_ships = [
            {"id": ship_id, "cells": [{"row": row, "col": col} for row, col in sorted(cells)]}
            for ship_id, cells in opponent.ships.items()
            if cells.issubset(own.shots)
        ]
    return {
        "type": "state",
        "room": room.code,
        "status": room.status,
        "playerIndex": index,
        "players": [player.name for player in room.players],
        "ready": [bool(player.ships) for player in room.players],
        "turn": room.turn,
        "ownShips": own_ships,
        "revealedShips": revealed_ships,
        "incomingShots": [
            {"row": row, "col": col, "hit": hit} for (row, col), hit in incoming.items()
        ],
        "ownShots": [
            {"row": row, "col": col, "hit": hit} for (row, col), hit in own.shots.items()
        ],
        "winner": room.winner,
        "endReason": room.end_reason,
    }


async def send_json(ws: web.WebSocketResponse, payload: dict[str, Any]) -> None:
    if not ws.closed:
        await ws.send_str(json.dumps(payload))


async def broadcast(room: Room) -> None:
    await asyncio.gather(*(
        send_json(player.ws, state_for(room, index))
        for index, player in enumerate(room.players)
        if player.connected
    ))


async def reject(ws: web.WebSocketResponse, message: str) -> None:
    logger.warning("Ação recusada: %s", message)
    await send_json(ws, {"type": "error", "message": message})


async def join_room(ws: web.WebSocketResponse, payload: dict[str, Any]) -> tuple[Room, Player] | None:
    code = payload.get("room")
    name = payload.get("name")
    if not isinstance(code, str) or not ROOM_CODE.fullmatch(code):
        await reject(ws, "O código da sala deve ter de 4 a 8 letras ou números.")
        return None
    if not isinstance(name, str) or not name.strip():
        await reject(ws, "Informe um nome para entrar na sala.")
        return None

    code = code.upper()
    async with rooms_lock:
        room = rooms.get(code)
        if room is None:
            room = Room(code=code)
            rooms[code] = room
        if len(room.players) >= 2 or room.status == "finished":
            await reject(ws, "Essa sala já está cheia ou encerrada.")
            return None
        player = Player(name=name.strip()[:20], ws=ws)
        room.players.append(player)
        logger.info("Jogador %d entrou na sala %s", len(room.players), code)
        if len(room.players) == 2:
            room.status = "placing"
            logger.info("Os dois jogadores entraram na sala %s", code)

    await send_json(ws, {"type": "joined", "room": code})
    await broadcast(room)
    return room, player


async def handle_message(room: Room, player: Player, payload: Any) -> None:
    if not isinstance(payload, dict):
        await reject(player.ws, "Mensagem inválida.")
        return

    index = player_index(room, player)
    message_type = payload.get("type")
    if message_type == "place":
        if room.status != "placing":
            await reject(player.ws, "Ainda não é possível posicionar os navios.")
            return
        if player.ships:
            await reject(player.ws, "A frota já foi confirmada.")
            return
        ships, error = validate_fleet(payload.get("ships"))
        if error:
            await reject(player.ws, error)
            return
        player.ships = ships or {}
        logger.info("Jogador %d confirmou a frota na sala %s", index + 1, room.code)
        if all(member.ships for member in room.players):
            room.status = "playing"
            room.turn = 0
            logger.info("Partida iniciada na sala %s", room.code)
        await broadcast(room)
        return

    if message_type == "fire":
        coordinate = parse_coordinate(payload)
        if coordinate is None:
            await reject(player.ws, "Coordenada inválida.")
            return
        hit, error = room.shoot(index, coordinate)
        if error:
            await reject(player.ws, error)
            return
        casa = f"{chr(65 + coordinate[1])}{coordinate[0] + 1}"
        resultado = "acerto" if hit else "água"
        logger.info("Jogador %d disparou em %s na sala %s: %s", index + 1, casa, room.code, resultado)
        if room.status == "finished":
            logger.info("Jogador %d venceu a partida na sala %s", index + 1, room.code)
        elif hit:
            logger.info("Jogador %d continua jogando", index + 1)
        else:
            logger.info("Vez passada para o jogador %d", 2 - index)
        await broadcast(room)
        return

    await reject(player.ws, "Ação desconhecida.")


async def websocket(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=64 * 1024)
    await ws.prepare(request)
    logger.info("Nova conexão WebSocket")
    room: Room | None = None
    player: Player | None = None

    try:
        async for message in ws:
            if message.type == WSMsgType.TEXT:
                try:
                    payload = json.loads(message.data)
                except json.JSONDecodeError:
                    await reject(ws, "JSON inválido.")
                    continue
                if room is None:
                    if isinstance(payload, dict) and payload.get("type") == "join":
                        joined = await join_room(ws, payload)
                        if joined:
                            room, player = joined
                        else:
                            await ws.close()
                    else:
                        await reject(ws, "Entre em uma sala antes de jogar.")
                elif player is not None:
                    await handle_message(room, player, payload)
            elif message.type == WSMsgType.ERROR:
                logger.warning("Erro no WebSocket: %s", ws.exception())
    finally:
        if room is not None and player is not None:
            player.connected = False
            index = player_index(room, player)
            logger.info("Jogador %d desconectou da sala %s", index + 1, room.code)
            connected = [member for member in room.players if member.connected]
            if room.status != "finished" and connected:
                room.status = "finished"
                room.winner = player_index(room, connected[0])
                room.end_reason = "disconnect"
                logger.info("Partida encerrada por desconexão; jogador %d venceu", room.winner + 1)
                await broadcast(room)
            if not connected:
                async with rooms_lock:
                    if rooms.get(room.code) is room:
                        del rooms[room.code]
                        logger.info("Sala %s removida", room.code)
    return ws
