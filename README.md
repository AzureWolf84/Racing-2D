# Racing 2D — Protótipo 0.2

Arcade em HTML5 Canvas com câmera traseira dinâmica, pista procedural, tráfego com colisão, três adversários com posição real, direção, aceleração, freio, nitro, controles touch e teclado, quatro pistas, garagem com seis cores e upgrade de motor, créditos e progresso local.

## Estrutura (plana, sem subpastas)
index.html · style.css · app.js · manifest.json · sw.js · icon-192.png · icon-512.png · car-*.png (sprites dos carros, recortados da folha de referência) · title-concept.png · car-reference-sheet.png · README.md

## Executar
Abra `index.html` por um servidor HTTP. Service Worker não funciona em `file://`.

## Publicar no GitHub Pages
Envie todos os arquivos desta pasta para a raiz do repositório. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`. Todos os caminhos são relativos, então funciona também em `usuario.github.io/repositorio/`.

## Cenários
Cada pista tem um painel de pixel art no horizonte: COSTA AZUL (montanhas azuis), SERRA NOTURNA (montanhas roxas), DESERTO VELOZ (pôr do sol) e CIRCUITO GP (cidade noturna com roda-gigante). Os painéis rolam com a distância e com a direção.

## Circuito GP
O traçado do CIRCUITO GP segue o mapa de referência: 70 segmentos de 20 m (1400 m por volta), percorridos no sentido horário, a partir da reta de chegada. As curvas são o giro de cada segmento extraído do mapa.

## Pista por segmentos
A pista é formada por segmentos de 20 m. Cada segmento tem uma curva (ddx) e uma altura (Y). A curvatura se acumula de segmento a segmento, então as curvas ficam visíveis à frente. A altura desloca a linha da pista na tela, o que cria as ondulações. Cada pista tem sua própria curvatura e amplitude de ondulação.

## Câmbio
Automático (padrão): troca de marcha sozinha conforme a velocidade. Manual (opção no menu): o jogador troca. Cada marcha tem velocidade máxima (88, 150, 212, 254 e 312 km/h, aproximadamente) e força de aceleração própria. Ao passar do limite, a marcha segura a velocidade.

## Música
Música sintetizada no próprio navegador (sem arquivos de áudio), com bateria, baixo e arpejo a 138 BPM. Cada pista tem uma progressão própria. Toca durante a corrida e para ao terminar ou sair. Botões SOM (efeitos) e MÚSICA são independentes.

## Controles
Teclado: ←/→ ou A/D direcionam; ↑/W acelera; ↓/S/Espaço freiam; Shift ou N ativa N2O; Q/E trocam marcha no câmbio manual.
Celular: botões ▲ ▼ aparecem no câmbio manual.
✕ MENU encerra a corrida em andamento.

## Regras
- Modo CAMPEONATO: quatro etapas, uma em cada pista (COSTA AZUL, SERRA NOTURNA, DESERTO VELOZ, CIRCUITO GP). Pontos por colocação: 1º 10 • 2º 6 • 3º 4 • 4º 2. Cada etapa tem 3 voltas. Quem somar mais pontos ao fim das quatro etapas é o campeão e recebe 400 créditos de bônus. Etapas de campeonato não desbloqueiam pistas.
- Corrida avulsa em circuito de 3 voltas contra 9 adversários (10 pilotos no total). Cada pista tem uma volta de comprimento próprio (COSTA AZUL 1100 m, SERRA NOTURNA 1250 m, DESERTO VELOZ 1150 m, CIRCUITO GP 1400 m). A pista fecha exatamente a cada volta. A posição (1º a 4º) é calculada pela distância percorrida.
- Colisão frontal com tráfego reduz a velocidade até 45% e soma 1 colisão (penaliza a pontuação em 60 pontos). Contato frontal com adversário reduz até 20%, sem penalidade.
- Toques laterais e traseiros (com tráfego ou adversário) não penalizam a pontuação: reduzem um pouco a velocidade, empurram o carro e aparecem como "Toques" no resultado. Cada carro toca no máximo uma vez a cada segundo.
- Recompensa por colocação: 1º 220 • 2º 150 • 3º 100 • 4º 60 créditos.
- Upgrade de motor: 5 níveis, custo = nível × 250 créditos, +18 km/h de velocidade máxima por nível.
- N2O: 3 cargas por corrida. Cada carga acelera progressivamente até 120% da velocidade máxima. Cada uma libera um impulso de duração fixa (1,6 s no nível 1). Apertar durante uma carga não gasta outra. Upgrade de N2O: nível 1 a 5, custo = nível × 200 créditos, +10% de duração por nível.
- Pistas: COSTA AZUL começa liberada. Vencer em 1º libera a próxima pista (SERRA NOTURNA → DESERTO VELOZ → CIRCUITO GP). Só é possível escolher pistas já liberadas.
- Retrovisor (centro superior): mostra adversários que já passaram do jogador, com distância até 200 m. Borda vermelha abaixo de 40 m.
- Colisões: a detecção usa a área do chão de cada carro. O tipo do contato (frontal, traseiro ou lateral) vem do eixo de menor sobreposição.
- Tamanho dos carros: o carro do jogador e os carros de tráfego e adversários têm o mesmo tamanho na mesma profundidade. Carros mais distantes diminuem com a perspectiva.
- Câmera (estilo Top Gear): horizonte no meio da tela, carro grande na base, zoom de até +12% com a velocidade e +5% com nitro, linhas de velocidade a partir de ~120 km/h, acompanhamento lateral e pulso ao colidir.

## Limitações atuais
- Campeonato: os adversários têm força fixa em todas as etapas, sem progressão entre temporadas.
- Retrovisor usa marcadores coloridos, não a vista frontal dos carros (só existem sprites traseiros).
- Adversários atrás do jogador não são desenhados na cena, apenas no retrovisor.
- Sem campeonato.
- Sem danos visuais nos carros.
