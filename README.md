# NexusAI — protótipo 0.1

Laboratório local para estudo de contratos binários com dados exclusivamente sintéticos. Não usa mercado ao vivo, corretoras, credenciais, dinheiro real nem IA treinada. A hipótese EMA 9/21 não foi validada para qualquer mercado. Não constitui recomendação financeira.

## Executar (Windows, macOS ou Linux)

Instale Python 3.10 ou superior. Abra um terminal na pasta extraída e execute:

```sh
python -m nexus.server
```

Se necessário, use `python3` em vez de `python`. Abra http://127.0.0.1:8000 no navegador. Nenhuma biblioteca adicional é necessária. Clique em Iniciar replay. O replay avança enquanto o painel estiver aberto; fechar o navegador interrompe os novos passos. Para encerrar, Ctrl+C no terminal.

## Testes

```sh
python -m unittest discover -s tests -v
```

## Componentes

- `nexus/engine.py`: dados sintéticos determinísticos, EMA, hipótese experimental, contabilidade decimal, liquidação na vela seguinte, limites de risco e backtest.
- `nexus/server.py`: servidor HTTP restrito a loopback, rotas de leitura e controle local, validação de origem de POST.
- `web/`: terminal responsivo, gráfico SVG, controles de replay, histórico e estatísticas.
- `tests/`: testes unitários de contabilidade, risco, sequência temporal e reprodutibilidade.
- `.github/workflows/tests.yml`: pipeline de testes proposto, ainda não publicado/executado no GitHub.

## Modelo experimental

Banca virtual R$ 1.000, valor fixo R$ 5, payout hipotético de 80%, vencimento na próxima vela sintética, empate devolve o valor. Limite de perda líquida de sessão de R$ 20, bloqueio preventivo se o próximo contrato puder exceder esse limite, bloqueio após três perdas consecutivas. Uma posição virtual por vez, sem martingale. A hipótese EMA só recebe velas fechadas. O preço de entrada idealizado é o fechamento atual; isso não representa execução real. Não há taxas ou latência simuladas. O drawdown mede a maior queda absoluta do saldo a partir de um pico.

## Limitações e próximas fases

Sessão única em memória; reiniciar apaga o histórico. Interface local sem autenticação, portanto não exponha a aplicação à internet. A série sintética não permite inferir rentabilidade real. O histórico no painel limita-se às últimas 50 operações. A base não inclui PostgreSQL, Redis, React, FastAPI, WebSocket, dados ao vivo, IA, estratégias adicionais, walk-forward, Monte Carlo ou implantação em nuvem. Esses componentes são fases posteriores; não foram implementados nesta versão. Qualquer expansão deve preservar a separação entre dados sintéticos, dados históricos e pesquisa de mercado, com validação independente e controles de risco.

## Publicação

Repositório de destino: https://github.com/DanielSolizDS/NexusAI. A integração retornou 403 ao tentar criar branch. Este pacote não foi publicado no GitHub. Antes de enviar, revise o conteúdo existente e preserve os arquivos originais em uma branch separada.
