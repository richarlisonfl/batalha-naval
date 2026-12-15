# Batalha Naval
Batalha naval para dois jogadores

## Executar

```bash
python -m pip install -r requirements.txt
python -m servidor.start
```

`http://localhost:8080`

O QR code do endereço do servidor é gerado no navegador usando a biblioteca
`qrcode-generator`, carregada do jsDelivr. O endereço não é enviado ao serviço
de CDN; é necessária conexão à internet para carregar a biblioteca.

## Testes

```bash
python -m unittest discover -s tests -v
```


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
- `cliente/assets/jogo.js`: coordena as ações e o estado da interface.
- `cliente/assets/conexao.js`: carrega a frota e gerencia a conexão WebSocket.
- `cliente/assets/montar-frota.js`: organiza a montagem e o reposicionamento da frota.
- `cliente/assets/tabuleiro.js`: desenha os tabuleiros, a fila de navios e a legenda.

Fluxo da partida: `jogo.js` → `conexao.js` ↔ `salas.py` → `servidor/jogo.py`.
O `jogo.js` também coordena `montar-frota.js` e `tabuleiro.js`.
