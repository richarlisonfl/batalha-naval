# Batalha Naval
Batalha naval para dois jogadores

## Executar

```bash
python -m pip install -r requirements.txt
python -m servidor.start
```

`http://localhost:8080`

Na tela de entrada, use **Editar** ao lado do endereço do servidor para conectar a outro servidor. Informe o endereço completo, incluindo `http://` ou `https://`.

## Regras

- Tabuleiro 10 × 10; navios pre definidos pelo json;
- Navios ficam na horizontal ou vertical, sem sobreposição;
- Quem acerta continua disparando e quem erra passa a vez;
- As coordenadas não podem se repetir;
- Os acertos aparecem em vermelho, a cor do navio é revelada somente quando ele é afundado;
- Vence quem acertar todos os navios adversários;
- Se um jogador desconectar durante a partida, o outro vence;

## Arquivos

- `cliente/assets/frota.json`:json com configurações
- `servidor/jogo.py`: regras e estado da partida.
- `servidor/salas.py`: salas e mensagens WebSocket.
- `servidor/start.py`: rotas e inicialização do servidor.
- `cliente/`: página e código do navegador.

servidor/jogo.py → servidor/salas.py → cliente/assets/jogo.js → servidor/start.py
