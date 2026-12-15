import unittest

from servidor.jogo import FROTA, Jogador, Sala, validar_frota


def frota_valida():
    frota = []
    for linha, navio in enumerate(FROTA.values()):
        casas = []
        for coluna in range(navio["tamanho"]):
            casas.append({"linha": linha, "coluna": coluna})
        frota.append({"identificador": navio["identificador"], "casas": casas})
    return frota


class ValidacaoFrotaTests(unittest.TestCase):
    def test_aceita_frota_completa(self):
        navios, erro = validar_frota(frota_valida())

        self.assertIsNone(erro)
        self.assertEqual(len(navios), len(FROTA))

    def test_rejeita_sobreposicao(self):
        navios = frota_valida()
        tamanho = FROTA[navios[1]["identificador"]]["tamanho"]
        navios[1]["casas"] = [
            {"linha": 0, "coluna": coluna} for coluna in range(tamanho)
        ]

        _, erro = validar_frota(navios)

        self.assertEqual(erro, "Os navios não podem se sobrepor.")

    def test_rejeita_navio_com_casas_nao_consecutivas(self):
        navios = frota_valida()
        navios[0]["casas"][-1]["coluna"] += 1

        _, erro = validar_frota(navios)

        self.assertEqual(erro, "As casas de cada navio devem ser consecutivas.")


class DisparosTests(unittest.TestCase):
    def criar_sala(self):
        sala = Sala("TESTE")
        sala.jogadores = [Jogador("Ana", None), Jogador("Bia", None)]
        navios, erro = validar_frota(frota_valida())
        self.assertIsNone(erro)
        sala.jogadores[0].navios = navios
        sala.jogadores[1].navios = navios
        sala.fase = "em_andamento"
        return sala

    def test_acerto_mantem_a_vez_e_registra_disparo(self):
        sala = self.criar_sala()

        acertou, erro = sala.disparar(0, (0, 0))

        self.assertTrue(acertou)
        self.assertIsNone(erro)
        self.assertEqual(sala.vez, 0)
        self.assertTrue(sala.jogadores[0].disparos[(0, 0)])

    def test_agua_passa_a_vez(self):
        sala = self.criar_sala()

        acertou, erro = sala.disparar(0, (9, 9))

        self.assertFalse(acertou)
        self.assertIsNone(erro)
        self.assertEqual(sala.vez, 1)

    def test_rejeita_disparo_repetido(self):
        sala = self.criar_sala()

        acertou, erro = sala.disparar(0, (9, 9))
        self.assertFalse(acertou)
        self.assertIsNone(erro)

        acertou, erro = sala.disparar(1, (8, 9))
        self.assertFalse(acertou)
        self.assertIsNone(erro)

        _, erro = sala.disparar(0, (9, 9))

        self.assertEqual(erro, "Essa coordenada já foi atacada.")

    def test_rejeita_coordenada_fora_do_tabuleiro(self):
        sala = self.criar_sala()

        _, erro = sala.disparar(0, (10, 0))

        self.assertEqual(erro, "Coordenada inválida.")

    def test_encerra_partida_ao_acertar_todos_os_navios(self):
        sala = self.criar_sala()

        for coordenada in sorted(sala.todas_as_casas_dos_navios(1)):
            acertou, erro = sala.disparar(0, coordenada)
            self.assertTrue(acertou)
            self.assertIsNone(erro)

        self.assertEqual(sala.fase, "encerrada")
        self.assertEqual(sala.vencedor, 0)


if __name__ == "__main__":
    unittest.main()
