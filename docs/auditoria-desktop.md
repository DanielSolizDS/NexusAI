# Auditoria inicial do NexusAI Desktop

Base do PR 2: dc84a25. Recuperação: recovery/desktop-dc84a25. Branch principal: 6b83450.

O inventário encontrou seis branches anteriores ao ponto de recuperação. A principal contém o terminal web, o scanner, o simulador Python e um ZIP legado. As branches de verificação de acesso e integração contêm versões anteriores e um marcador de acesso. O PR 1 contém mudanças experimentais de mercado. O PR 3 corrige a importação dos testes Python. A fundação Electron está no PR 2. As páginas web e o ZIP ficam preservados até a migração ter substituto validado.

O README da raiz descreve o layout do pacote original. Na árvore principal, server.py procura web/ fora da raiz e test_engine.py importa nexus.engine embora engine.py esteja na raiz. O index da web redireciona ao terminal virtual. No desktop original, o HUD abre sem feed, não permite passagem de cliques e o analisador só é usado por testes. O workflow Windows gerou artefato experimental e há publicação Pages anterior bem-sucedida. Não foi encontrada release publicada. Um build aprovado não exercita a instalação no Windows 10/11.

## Fontes e limites

- Deriv documenta o socket público de leitura em https://developers.deriv.com/docs/options/ws-public/ e o histórico em https://developers.deriv.com/docs/data/ticks-history/. A descoberta de ativos precede a assinatura. O cliente encerra o socket ao parar.
- IQ Option: https://github.com/iqoptionapi/iqoptionapi identifica a implementação comunitária. Quadcode e plataformas visualmente semelhantes exigem autorização e especificação independentes.
- CVM: alertas de captação sobre Deriv/Binary e IQ Option. Nenhum fluxo de abertura de conta ou intermediação foi adicionado.
- Avalon, CasaTrade, Inove, Exnova, BulleX, Broker10, Safirion, Polarium, Shiver, Hezilex e Quotex ficam sem conector validado. Para cada integração faltam documentação oficial aplicável, identificação do ambiente e teste autorizado.
- Day Trader Skill (MIT) documenta scanner, risco, orçamento, notícias, entrada, saída, alertas, análise, backtesting e corretoras. O terminal legado já documenta adaptações independentes. Fontes de ações norte-americanas, dados do Congresso e integração de ordens não suprem o histórico Forex do mesmo provedor.
- Testes com mensagens controladas validam o cliente local. Ainda exigem evidência própria: disponibilidade do socket no computador do usuário, validação Windows 10/11, voz instalada, alinhamento com janela externa, visão, persistência e simulação completa. Não há base temporal auditada para treinar ou classificar um modelo.
