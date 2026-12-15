# Batalha Naval

Jogo para duas pessoas. O servidor Python controla as salas, os tabuleiros, os turnos e os disparos. O navegador se comunica com o servidor por WebSocket.

## Executar

```bash
python -m pip install -r requirements.txt
python -m servidor.app
```

Abra `http://localhost:8080`. Para jogar em outro computador na mesma rede, acesse `http://IP_DO_SERVIDOR:8080` e permita a conexão na porta 8080.

O primeiro jogador cria uma sala e compartilha o código. O segundo entra com esse código. Cada jogador posiciona os navios e confirma a frota.

## Regras

- Tabuleiro 10 × 10; navios de 5, 4, 3, 3 e 2 casas.
- Navios ficam na horizontal ou vertical, sem sobreposição.
- Os jogadores alternam os disparos e não repetem coordenadas.
- Vence quem acertar todos os navios adversários.
- Se um jogador desconectar durante a partida, o outro vence.

## Arquivos

- `servidor/game.py`: regras e estado da partida.
- `servidor/app.py`: servidor WebSocket e salas.
- `cliente/`: página e código do navegador.
