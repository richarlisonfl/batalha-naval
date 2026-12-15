import unittest

from aiohttp.test_utils import TestClient, TestServer

from servidor.app import create_app, rooms


FLEET = [
    {"id": "carrier", "cells": [{"row": 0, "col": col} for col in range(5)]},
    {"id": "battleship", "cells": [{"row": 1, "col": col} for col in range(4)]},
    {"id": "cruiser", "cells": [{"row": 2, "col": col} for col in range(3)]},
    {"id": "submarine", "cells": [{"row": 3, "col": col} for col in range(3)]},
    {"id": "destroyer", "cells": [{"row": 4, "col": col} for col in range(2)]},
]


async def receive(ws, kind, predicate=lambda message: True):
    for _ in range(12):
        message = await ws.receive_json(timeout=2)
        if message.get("type") == kind and predicate(message):
            return message
    raise AssertionError(f"Missing matching {kind} message")


class MultiplayerServerTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        rooms.clear()
        self.client = TestClient(TestServer(create_app()))
        await self.client.start_server()

    async def asyncTearDown(self):
        await self.client.close()
        rooms.clear()

    async def test_two_players_can_place_fleets_and_fire(self):
        response = await self.client.get("/")
        self.assertEqual(response.status, 200)
        self.assertIn("Batalha Naval", await response.text())

        first = await self.client.ws_connect("/ws")
        second = None
        try:
            await first.send_json({"type": "join", "room": "TEST01", "name": "Ana"})
            await receive(first, "joined")
            await receive(first, "state")

            second = await self.client.ws_connect("/ws")
            await second.send_json({"type": "join", "room": "TEST01", "name": "Bia"})
            await receive(second, "joined")
            await receive(first, "state", lambda message: message["status"] == "placing")
            await receive(second, "state", lambda message: message["status"] == "placing")

            await first.send_json({"type": "place", "ships": FLEET})
            await second.send_json({"type": "place", "ships": FLEET})
            await receive(first, "state", lambda message: message["status"] == "playing")
            await receive(second, "state", lambda message: message["status"] == "playing")

            await first.send_json({"type": "fire", "row": 0, "col": 0})
            first_state = await receive(first, "state", lambda message: len(message["shots"]) == 1)
            second_state = await receive(second, "state", lambda message: len(message["shots"]) == 1)
            self.assertTrue(first_state["shots"][0]["hit"])
            self.assertTrue(second_state["incomingShots"][0]["hit"])
        finally:
            if not first.closed:
                await first.close()
            if second is not None and not second.closed:
                await second.close()


if __name__ == "__main__":
    unittest.main()
