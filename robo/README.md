# NexusAI Robô (CALL / PUT sobre a corretora)

Lê as velas na tela e mostra **CALL**, **PUT** ou **AGUARDAR** em um painel que fica por cima das outras janelas.
Não pede senha, não clica e não envia ordens. A imagem da tela não sai do computador.

## Como usar (Chrome ou Edge no computador)

1. Abra `robo/NexusAI-Robo.html` (dois cliques) ou a página `robo/` do site.
2. Abra a corretora com o gráfico em velas verdes e vermelhas, sem indicadores por cima, com 40 velas ou mais.
3. Clique em **Capturar janela da corretora** e escolha a janela.
4. Arraste um retângulo só em volta das velas.
5. Escolha M1, M5, M15 ou H1 (o mesmo do gráfico) e clique em **Abrir painel flutuante**.

Deixe a página do robô aberta e não minimize a corretora. Se o gráfico for rolado ou o zoom mudar, o sinal é descartado.

## Acerto medido

Velas reais de BTC/USD (Bitstamp, 2025-2026) e EUR/USD (repositório FX-Data/FX-Data-EURUSD-DS, jan-mar/2022). Divisão no tempo:
60% treino, 20% escolha do modelo, 20% teste. Só o teste aparece abaixo.

| Tempo | Sinais fortes | Intervalo 95% | Em toda vela |
|---|---|---|---|
| M1 | 52,6% | 50,9 a 54,3 | 51,0% |
| M5 | 53,6% | 52,2 a 55,1 | 51,3% |
| M15 | 52,5% | 51,1 a 53,9 | 51,9% |
| H1 | 50,7% | 48,6 a 52,8 | 49,4% |

Empate com payout de 80% exige **55,6%**; com 87%, 53,5%. **Nestes testes o robô não mostrou vantagem suficiente para lucrar.**
Os preços da IQ Option, principalmente OTC (definidos pela própria corretora), não foram testados.
Em EUR/USD há poucos sinais no teste (de 85 a 323 por tempo gráfico), então esse número é pouco preciso.
A CVM emitiu ordem contra a oferta da IQ Option no Brasil (Ato Declaratório 17.790/2020). Teste na conta demonstração.

## Skills usadas

Skills são instruções para o Claude; o navegador não as executa. As regras que servem para velas curtas
foram programadas no robô, e as pastas originais estão em `.claude/skills/` (MIT, licença em cada pasta).

| Skill | No robô |
|---|---|
| technical-analyst | tendência, topos e fundos, suporte/resistência, médias (adaptado de semanal para M1-H1) |
| backtest-expert | teste cronológico, fora da amostra, número de casos e intervalo de confiança |
| drawdown-circuit-breaker | pausa após perdas seguidas e limite de perdas no dia |
| pre-trade-discipline-gate | sem sinal se a leitura for ruim, se a janela de entrada passou ou em pausa |
| signal-postmortem | histórico com WIN/LOSS e exportação CSV |
| position-sizer | só na pasta: com os acertos acima não há valor de entrada com expectativa positiva |
| trader-risk | os limites de perda (os demais itens são para ações) |

Ficaram de fora as skills de ações, dividendos, balanços, impostos, carteiras e operações de congressistas:
elas não se aplicam à próxima vela. Referências: [tradermonty/claude-trading-skills](https://github.com/tradermonty/claude-trading-skills)
e [jakeschincariol/trader-skill](https://github.com/jakeschincariol/trader-skill).

## Desenvolvimento

```sh
node --test robo/tests/robo.test.js     # testes
node robo/tools/build.js                # gera index.html e NexusAI-Robo.html a partir de src/
node robo/tools/backtest.js PASTA_CSV robo/src/stats.json   # refaz o teste (CSV NOME_M1.csv: t,o,h,l,c)
```
