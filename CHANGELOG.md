# Changelog

## 0.2.7
- Cenários de fundo em pixel art por pista: COSTA AZUL (montanhas diurnas com campo), SERRA NOTURNA (serra noturna com lua e pinheiros), DESERTO VELOZ (dunas com cactos) e CIRCUITO GP (cidade diurna). Gerados no código, sem arquivos de terceiros. Rolam devagar com a distância e com a direção.
- Cache `racing2d-v17`.

## 0.2.6
- Estratégia de segmentos (pseudo-3D): a pista é composta por segmentos de 20 m, cada um com curva (ddx) e altura (Y). A curvatura se acumula segmento a segmento, então as curvas aparecem mesmo quando cada segmento é suave.
- Ondulações: a altura de cada segmento desloca a linha da pista na tela. Carros, placas e marcações seguem a mesma projeção.
- Cache `racing2d-v16`.

## 0.2.5
- N2O: o teto de velocidade desce gradualmente ao fim da carga (antes caía em um degrau de até 66 km/h em 0,1 s).
- Cache `racing2d-v15`.

## 0.2.4
- Pista em perspectiva de mundo: as faixas e zebras descem na tela na direção do carro (antes subiam), com movimento rápido perto e lento longe.
- Postes laterais fixos no mundo, com a mesma perspectiva.
- Curvas visíveis ao longe: o deslocamento lateral cresce com a profundidade.
- N2O: aceleração progressiva (antes um salto de 251 para 313 km/h em meio segundo), com teto de 120% da velocidade máxima e zoom maior no impulso.
- Cache `racing2d-v14`.

## 0.2.3
- 10 pilotos por corrida (9 adversários). Campeonato com pontuação de 1º a 10º (25, 18, 15, 12, 10, 8, 6, 4, 2, 1).
- Câmbio automático e manual, com 5 marchas e limitador de rotação. Botões ▲ ▼ e teclas Q/E.
- N2O com 3 cargas por corrida e duração fixa.
- Cache `racing2d-v13`.

## 0.2.2
- Carros 22% da largura (antes 30%) e proporcionais à pista em qualquer profundidade.
- Faixas espaçadas para não sobrepor carros em faixas vizinhas.
- Colisão em três direções: frontal (penaliza), traseira e lateral (toques, sem penalidade de pontos).
- Tráfego nasce no horizonte apenas em faixa livre.
- Velocidade: mais linhas, zoom maior e tremor proporcional à velocidade.

## 0.2.1
- Circuitos de 3 voltas com curvatura periódica que fecha a pista.

## 0.2 (v0.2)
- Campeonato de quatro etapas com pontuação e classificação.
- Circuitos de 3 voltas por corrida, com curvatura periódica que fecha a pista.
- Desbloqueio de pistas por vitória e melhorias de nitro.
- Retrovisor com adversários que já passaram.
- Câmera estilo Top Gear: horizonte no meio da tela, zoom com a velocidade, linhas de velocidade.
- Colisões proporcionais à velocidade de aproximação, com empurrão, faíscas e tremor de câmera.
- Carros do jogador e do tráfego com o mesmo tamanho na mesma profundidade.
- Música procedural por pista, com botão próprio.
- PWA instalável com Service Worker (cache `racing2d-v11`).

## 0.1
- Protótipo inicial: corrida avulsa, garagem, persistência local e controles touch.
