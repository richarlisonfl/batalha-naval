import unittest

from aiohttp.test_utils import TestClient, TestServer

from servidor.jogo import FROTA
from servidor.salas import salas
from servidor.start import criar_aplicacao


def frota_valida():
    frota = []
    for linha, navio in enumerate(FROTA.values()):
        casas = []
        for coluna in range(navio["tamanho"]):
            casas.append({"linha": linha, "coluna": coluna})
        frota.append({"identificador": navio["identificador"], "casas": casas})
    return frota


class ConexaoServidorTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        salas.clear()
        self.cliente = TestClient(TestServer(criar_aplicacao()))
        await self.cliente.start_server()

    async def asyncTearDown(self):
        await self.cliente.close()
        salas.clear()

    async def test_pagina_e_api_da_frota(self):
        pagina = await self.cliente.get("/")
        self.assertEqual(pagina.status, 200)
        self.assertIn("Batalha Naval", await pagina.text())

        resposta = await self.cliente.get("/api/frota")
        self.assertEqual(resposta.status, 200)
        frota = await resposta.json()
        self.assertEqual(len(frota), len(FROTA))
        self.assertTrue(all("identificador" in navio and "tamanho" in navio for navio in frota))

    async def test_dois_jogadores_conectam_e_jogam(self):
        async with self.cliente.ws_connect("/ws") as primeiro:
            await primeiro.send_json({"tipo": "entrar", "codigoSala": "TESTE1", "nome": "Ana"})
            resposta = await primeiro.receive_json(timeout=2)
            self.assertEqual(resposta["tipo"], "entrou")
            estado = await primeiro.receive_json(timeout=2)
            self.assertEqual(estado["fase"], "aguardando")

            async with self.cliente.ws_connect("/ws") as segundo:
                await segundo.send_json({"tipo": "entrar", "codigoSala": "TESTE1", "nome": "Bia"})
                resposta = await segundo.receive_json(timeout=2)
                self.assertEqual(resposta["tipo"], "entrou")

                estado = await primeiro.receive_json(timeout=2)
                self.assertEqual(estado["fase"], "posicionando")
                estado = await segundo.receive_json(timeout=2)
                self.assertEqual(estado["fase"], "posicionando")

                frota = frota_valida()
                await primeiro.send_json({"tipo": "posicionar", "navios": frota})
                estado = await primeiro.receive_json(timeout=2)
                self.assertEqual(estado["pronto"], [True, False])
                estado = await segundo.receive_json(timeout=2)
                self.assertEqual(estado["pronto"], [True, False])

                await segundo.send_json({"tipo": "posicionar", "navios": frota})
                estado = await primeiro.receive_json(timeout=2)
                self.assertEqual(estado["fase"], "em_andamento")
                self.assertEqual(estado["vez"], 0)
                estado = await segundo.receive_json(timeout=2)
                self.assertEqual(estado["fase"], "em_andamento")

                await primeiro.send_json({"tipo": "disparar", "linha": 0, "coluna": 0})
                estado_primeiro = await primeiro.receive_json(timeout=2)
                estado_segundo = await segundo.receive_json(timeout=2)
                self.assertTrue(estado_primeiro["disparosRealizados"][0]["acertou"])
                self.assertTrue(estado_segundo["disparosRecebidos"][0]["acertou"])
                self.assertEqual(estado_primeiro["vez"], 0)

                await primeiro.send_json({"tipo": "disparar", "linha": 9, "coluna": 9})
                estado_primeiro = await primeiro.receive_json(timeout=2)
                estado_segundo = await segundo.receive_json(timeout=2)
                self.assertFalse(estado_primeiro["disparosRealizados"][1]["acertou"])
                self.assertEqual(len(estado_segundo["disparosRecebidos"]), 2)
                self.assertEqual(estado_primeiro["vez"], 1)


if __name__ == "__main__":
    unittest.main()
