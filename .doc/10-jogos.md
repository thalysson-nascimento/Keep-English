# Jogos de vocabulário

A Home mostra, acima de **Últimas palavras**, um card roxo que abre `/jogos`. São seis jogos: partes do corpo, casa, frutas, aeroporto, animais e roupas. Cada um tem 30 palavras com desenho em WebP (`public/games/<jogo>/<palavra>.webp`, gerados por `scripts/generate-game-art.mjs`) e uma frase em inglês com lacuna.

## Níveis

Cada jogo tem 5 níveis de 6 palavras. Cada nível traz 6 palavras que não aparecem em nenhum outro nível, na ordem do catálogo (nível 1: palavras 1 a 6, nível 2: 7 a 12, e assim por diante). Uma rodada pergunta cada palavra do nível uma vez, em ordem embaralhada, alternando três tipos: escolher a palavra que completa a frase, escrever em inglês a partir da imagem e da tradução, e escutar o áudio e escrever. Acertos e erros tocam sons diferentes e a palavra é pronunciada em seguida.

O nível seguinte só abre com 3 estrelas (todas as respostas certas) no anterior. As estrelas seguem os limiares das provas: 70%, 85% e 100%.

## Recompensas e palavras acertadas

O XP por nível é `questões × [0, 2, 3, 4][estrelas]`. Só a melhoria da melhor classificação paga a diferença, uma única vez, em um lançamento `GAME_LEVEL` de `StudyReward` com as estrelas novas. Jogar de novo sem superar o recorde não concede XP.

Cada palavra respondida corretamente pela primeira vez entra em `GameWordHit`, conta em **palavras acertadas** e é adicionada à lista de palavras do usuário com a tradução e a frase do jogo (`Word.source = "game"`). Uma palavra que o usuário já tinha salvo fica como está. Palavras vindas dos jogos somam no total e caem nas provas, mas não contam para a meta diária nem para a atividade por dia.

O servidor recalcula a pontuação a partir das respostas, exige exatamente uma resposta por palavra do nível e verifica a liberação dentro de uma transação com o bloqueio de estudo da conta.
