# Racing 2D — Protótipo 0.2

Arcade em HTML5 Canvas com câmera traseira dinâmica, pista procedural, tráfego com colisão, três adversários com posição real, direção, aceleração, freio, nitro, controles touch e teclado, quatro pistas, garagem com seis cores e upgrade de motor, créditos e progresso local.

## Estrutura (plana, sem subpastas)
index.html · style.css · app.js · manifest.json · sw.js · icon-192.png · icon-512.png · car-*.png (sprites dos carros, recortados da folha de referência) · title-concept.png · car-reference-sheet.png · README.md

## Executar
Abra `index.html` por um servidor HTTP. Service Worker não funciona em `file://`.

## Publicar no GitHub Pages
Envie todos os arquivos desta pasta para a raiz do repositório. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`. Todos os caminhos são relativos, então funciona também em `usuario.github.io/repositorio/`.

## Controles
Teclado: ←/→ ou A/D direcionam; ↑/W acelera; ↓/S/Espaço freiam; Shift ativa nitro.
Celular: botões na tela. ✕ MENU encerra a corrida em andamento.

## Regras
- Modo CAMPEONATO: quatro etapas, uma em cada pista (COSTA AZUL, SERRA NOTURNA, DESERTO VELOZ, CIRCUITO GP). Pontos por colocação: 1º 10 • 2º 6 • 3º 4 • 4º 2. Quem somar mais pontos ao fim das quatro etapas é o campeão e recebe 400 créditos de bônus. Etapas de campeonato não desbloqueiam pistas.
- Corrida avulsa de 1900 m contra três adversários. A posição (1º a 4º) é calculada pela distância percorrida.
- Colisão com tráfego reduz a velocidade em 25% e subtrai 60 pontos. Contato com adversário reduz 10% sem penalidade de pontuação. Nos primeiros 2,5 s da largada não há colisões.
- Recompensa por colocação: 1º 220 • 2º 150 • 3º 100 • 4º 60 créditos.
- Upgrade de motor: 5 níveis, custo = nível × 250 créditos, +18 km/h de velocidade máxima por nível.
- Upgrade de nitro: 5 níveis, custo = nível × 200 créditos, consumo do nitro cai 12% por nível (duração de ~3,6 s no nível 1 até ~6,9 s no nível 5).
- Pistas: COSTA AZUL começa liberada. Vencer em 1º libera a próxima pista (SERRA NOTURNA → DESERTO VELOZ → CIRCUITO GP). Só é possível escolher pistas já liberadas.
- Retrovisor (centro superior): mostra adversários que já passaram do jogador, com distância até 200 m. Borda vermelha abaixo de 40 m.
- Câmera: afasta-se com a velocidade e com o nitro, acompanha a direção lateralmente e dá um leve pulso ao colidir.

## Limitações atuais
- Campeonato: os adversários têm força fixa em todas as etapas, sem progressão entre temporadas.
- Retrovisor usa marcadores coloridos, não a vista frontal dos carros (só existem sprites traseiros).
- Adversários atrás do jogador não são desenhados na cena, apenas no retrovisor.
- Sem campeonato.
- Sem danos visuais nos carros.
