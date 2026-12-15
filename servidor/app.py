import logging
from pathlib import Path

from aiohttp import web

from servidor.game import FLEET
from servidor.salas import websocket

CLIENT = Path(__file__).resolve().parent.parent / "cliente"

async def index(_: web.Request) -> web.FileResponse:
    return web.FileResponse(CLIENT / "index.html")

async def fleet_config(_: web.Request) -> web.Response:
    return web.json_response(
        list(FLEET.values()),
        headers={"Cache-Control": "no-store"},
    )

def create_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/api/fleet", fleet_config)
    app.router.add_get("/ws", websocket)
    app.router.add_static("/assets/", CLIENT / "assets")
    return app

if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    web.run_app(create_app(), host="0.0.0.0", port=8080)