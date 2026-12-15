import logging
from pathlib import Path

from aiohttp import web

from servidor.jogo import FROTA
from servidor.salas import atender_websocket

PASTA_CLIENTE = Path(__file__).resolve().parent.parent / "cliente"
CABECALHOS_CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Private-Network": "true",
}

async def pagina_inicial(_: web.Request) -> web.FileResponse:
    return web.FileResponse(PASTA_CLIENTE / "index.html")

async def configuracao_frota(_: web.Request) -> web.Response:
    return web.json_response(
        list(FROTA.values()),
        headers={"Cache-Control": "no-store", **CABECALHOS_CORS},
    )

async def preflight_frota(_: web.Request) -> web.Response:
    return web.Response(status=204, headers=CABECALHOS_CORS)

def criar_aplicacao() -> web.Application:
    aplicacao = web.Application()
    aplicacao.router.add_get("/", pagina_inicial)
    aplicacao.router.add_get("/api/frota", configuracao_frota)
    aplicacao.router.add_options("/api/frota", preflight_frota)
    aplicacao.router.add_get("/ws", atender_websocket)
    aplicacao.router.add_static("/assets/", PASTA_CLIENTE / "assets")
    return aplicacao

if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    web.run_app(criar_aplicacao(), host="172.16.12.7", port=8080)