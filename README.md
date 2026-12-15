# Batalha Naval

Jogo para duas pessoas. O servidor Python controla as salas, os tabuleiros, os turnos e os disparos. O navegador se comunica com o servidor por WebSocket.

## Executar

```bash
python -m pip install -r requirements.txt
python -m servidor.start
```

Abra `http://localhost:8080`. Para jogar em outro computador na mesma rede, acesse `http://IP_DO_SERVIDOR:8080` e permita a conexão na porta 8080.

O primeiro jogador cria uma sala e compartilha o código. O segundo entra com esse código. Cada jogador posiciona os navios e confirma a frota.

O servidor mostra no terminal quando jogadores entram, confirmam a frota, disparam ou desconectam.

## Regras

- Tabuleiro 10 × 10; navios de 5, 4, 3, 3 e 2 casas.
- Navios ficam na horizontal ou vertical, sem sobreposição.
- Quem acerta continua disparando; quem erra passa a vez. Coordenadas não podem se repetir.
- Os acertos aparecem em vermelho; a cor do navio é revelada somente quando ele é afundado.
- Vence quem acertar todos os navios adversários.
- Se um jogador desconectar durante a partida, o outro vence.

Os tamanhos e as cores dos navios ficam em `cliente/assets/frota.json`. O servidor compartilha essa configuração com os dois jogadores e precisa ser reiniciado depois de qualquer alteração no arquivo.

## Arquivos

- `servidor/jogo.py`: regras e estado da partida.
- `servidor/salas.py`: salas e mensagens WebSocket.
- `servidor/start.py`: rotas e inicialização do servidor.
- `cliente/`: página e código do navegador.
