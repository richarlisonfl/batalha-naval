import unittest

from aiohttp.test_utils import TestClient, TestServer

from servidor.jogo import FROTA
from servidor.salas import salas
from servidor.start import criar_aplicacao


def frota_valida():
    return [
        {
            "identificador": identificador,
            "casas": [
                {"linha": indice, "coluna": coluna}
                for coluna in range(navio["tamanho"])
            ],
        }
        for indice, (identificador, navio) in enumerate(FROTA.items())
    ]


async def receber_estado(conexao, predicate=lambda mensagem: True):
    for _ in range(12):
        mensagem = await conexao.receive_json(timeout=2)
        if mensagem.get("tipo") == "estado" and predicate(mensagem):
            return mensagem
    raise AssertionError("Não foi recebido o estado esperado do jogo.")


class ConexaoServidorTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        salas.clear()
        self.cliente = TestClient(TestServer(criar_aplicacao()))
        await self.cliente.start_server()

    async def asyncTearDown(self):
        await self.cliente.close()
        salas.clear()

    async def test_http_entrega_pagina_e_configuracao_da_frota(self):
        pagina = await self.cliente.get("/")
        self.assertEqual(pagina.status, 200)
        self.assertIn("Batalha Naval", await pagina.text())

        resposta = await self.cliente.get("/api/frota")
        self.assertEqual(resposta.status, 200)
        frota = await resposta.json()
        self.assertEqual(len(frota), len(FROTA))
        self.assertTrue(all("identificador" in navio and "tamanho" in navio for navio in frota))

    async def test_dois_jogadores_conectam_posicionam_e_disparam(self):
        primeiro = await self.cliente.ws_connect("/ws")
        segundo = None
        try:
            await primeiro.send_json({"tipo": "entrar", "codigoSala": "TESTE1", "nome": "Ana"})
            self.assertEqual((await primeiro.receive_json(timeout=2))["tipo"], "entrou")
            await receber_estado(primeiro, lambda mensagem: mensagem["fase"] == "aguardando")

            segundo = await self.cliente.ws_connect("/ws")
            await segundo.send_json({"tipo": "entrar", "codigoSala": "TESTE1", "nome": "Bia"})
            self.assertEqual((await segundo.receive_json(timeout=2))["tipo"], "entrou")
            await receber_estado(primeiro, lambda mensagem: mensagem["fase"] == "posicionando")
            await receber_estado(segundo, lambda mensagem: mensagem["fase"] == "posicionando")

            frota = frota_valida()
            await primeiro.send_json({"tipo": "posicionar", "navios": frota})
            await receber_estado(primeiro, lambda mensagem: mensagem["pronto"] == [True, False])
            await receber_estado(segundo, lambda mensagem: mensagem["pronto"] == [True, False])

            await segundo.send_json({"tipo": "posicionar", "navios": frota})
            estado_primeiro = await receber_estado(
                primeiro, lambda mensagem: mensagem["fase"] == "em_andamento"
            )
            await receber_estado(segundo, lambda mensagem: mensagem["fase"] == "em_andamento")
            self.assertEqual(estado_primeiro["vez"], 0)

            await primeiro.send_json({"tipo": "disparar", "linha": 0, "coluna": 0})
            estado_primeiro = await receber_estado(
                primeiro, lambda mensagem: len(mensagem["disparosRealizados"]) == 1
            )
            estado_segundo = await receber_estado(
                segundo, lambda mensagem: len(mensagem["disparosRecebidos"]) == 1
            )
            self.assertTrue(estado_primeiro["disparosRealizados"][0]["acertou"])
            self.assertTrue(estado_segundo["disparosRecebidos"][0]["acertou"])
            self.assertEqual(estado_primeiro["vez"], 0)

            await primeiro.send_json({"tipo": "disparar", "linha": 9, "coluna": 9})
            estado_primeiro = await receber_estado(
                primeiro, lambda mensagem: len(mensagem["disparosRealizados"]) == 2
            )
            await receber_estado(
                segundo, lambda mensagem: len(mensagem["disparosRecebidos"]) == 2
            )
            self.assertFalse(estado_primeiro["disparosRealizados"][1]["acertou"])
            self.assertEqual(estado_primeiro["vez"], 1)
        finally:
            if not primeiro.closed:
                await primeiro.close()
            if segundo is not None and not segundo.closed:
                await segundo.close()


if __name__ == "__main__":
    unittest.main()
