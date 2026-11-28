# Adaptação Trader Skills para NexusAI

Referências MIT: https://github.com/Jakeschincariol/day-trader-skill e https://github.com/JayLunia/trading-agent-skills. Implementação independente em JavaScript; não é instalação integral dos pacotes.

- trader-entry: decisão apenas após vela fechada, com bloqueio de cotação antiga.
- trader-risk / trader-budget: uma posição virtual, valor fixo de R$ 5, limite de perda de R$ 20 e de 20 operações por sessão.
- drawdown-circuit-breaker: bloqueio por perda acumulada, drawdown ou três perdas consecutivas. Limites adaptados à sessão virtual, não iguais aos do original.
- signal-postmortem: registro de direção, preço, horário e resultado após fechamento; ainda em memória.
- trader-exit: encerramento virtual com referência a fechamento posterior; não é ordem de venda nem execução intravela.
- Scanner e treinamento cronológico: research.html e nexus-research.js.

As skills originais são principalmente para ações e swing trading, não para Forex autônomo. Notícias, Monte Carlo, memória persistente, auditoria de scripts restantes, custos, execução e integração de corretora não implementados. Sem garantias de precisão. GitHub Pages não mantém robô ativo após fechar a página. Testar API e comportamento antes de publicar.
