# Batalha Naval Multiplayer

Jogo de Batalha Naval para duas pessoas em navegadores diferentes, com estado e regras controlados pelo servidor Python. A comunicação usa WebSocket sobre TCP: navegadores não permitem conexões TCP brutas.

## Requisitos

- Python 3.10+
- Dois navegadores conectados ao mesmo servidor

## Executar

```bash
python -m pip install -r requirements.txt
python -m servidor.app
```

Abra `http://localhost:8080` no computador que executa o servidor. Para jogar em computadores diferentes na mesma rede, o segundo jogador deve acessar `http://IP_DO_SERVIDOR:8080`. Libere a porta 8080 no firewall se necessário.

O primeiro jogador cria uma sala e compartilha o código exibido com o segundo. Ambos posicionam manualmente a frota e confirmam antes do início da partida.

## Regras

- Tabuleiro 10 × 10; cada jogador tem um porta-aviões (5), encouraçado (4), cruzador (3), submarino (3) e destroyer (2).
- Navios devem ficar na horizontal ou vertical, sem sair do tabuleiro ou se sobrepor.
- Os tiros são alternados; uma coordenada não pode ser atacada mais de uma vez.
- O servidor valida os posicionamentos e tiros, mantém o estado e não revela os navios adversários.
- Vence quem acertar todas as casas dos navios adversários. Uma desconexão durante a partida encerra o jogo e dá a vitória ao jogador conectado.

## Testes

```bash
python -m unittest discover -s tests -v
```
