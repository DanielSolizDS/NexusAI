# NexusAI — backlog verificado (2026-12-07)

Base verificada: desktop/foundation, commit 674efa44c9e0f48381d27467159922be0a6cf83b, PR #2 aberto e não mesclado. Desktop CI: 52/52 testes unitários aprovados, dados públicos M1/M5/M15/H1 aprovados, mas pipeline Windows reprovado no npm audit (10 vulnerabilidades moderadas na cadeia de glob, GHSA-c6wh-w8c3-cv3g). Python baseline aprovado. Novo instalador não validado. Evidência: https://github.com/DanielSolizDS/NexusAI/actions/runs/47823982196 e https://github.com/DanielSolizDS/NexusAI/actions/runs/47823982378.

## P0 — bloqueios de release
- [ ] Atualizar dependências afetadas sem desativar auditoria; revisar lockfile, repetir testes, compilar e validar instalação, abertura, reinício e desinstalação no Windows.
- [ ] Revisar PR #2 e diferenças com main, integrar somente após CI e revisão aprovados; preservar histórico e arquivos existentes.
- [ ] Verificar autorização e disponibilidade da corretora no Brasil; respeitar restrições. Não realizar depósitos ou ordens reais para testar.

## P1 — acesso e dados IQ Option
- [ ] Testar abertura do endereço oficial e login Google no navegador padrão em sessão de teste; não capturar credenciais nem tokens. Login interno não implementado.
- [ ] Auditar biblioteca comunitária e permissões antes de qualquer autenticação; testar conta demo, falhas, reconexão e confirmação da modalidade da conta. Conector atual depende de JSON local, não autenticação direta no Desktop.
- [ ] Validar correspondência entre ativo, preço, horários, candles e saldo com a fonte; payout, expiração, moeda e valor selecionado ainda não confirmados. Verificar D1 e excluir OTC por padrão.
- [ ] Separar dados IQ Option de Deriv pública; impedir uso cruzado para liquidar operações virtuais. Integrar painel e HUD apenas com origem e frescor explícitos.

## P2 — visão e HUD
- [ ] Testar captura autorizada Windows, seleção da região, zoom, mudança de resolução, quadro atrasado e parada. Captura atual limitada a 10 minutos e formas candidatas.
- [ ] Implementar OCR local para campos não sensíveis autorizados, incluindo saldo, modo, ativo, período, payout, valor e expiração. Não capturar senha; mascarar dados pessoais; indicar desconhecido em caso de dúvida.
- [ ] Validar detecção vela a vela, separando vela em formação de velas fechadas. Testar padrões com fixtures e amostras rotuladas, comparar com OHLC da fonte autorizada.
- [ ] Unificar HUD futurista animado, sinal de pesquisa, origem, status, estatísticas e voz; testar posicionamento, acessibilidade, redução de movimento, não obstrução do gráfico e consumo de recursos.

## P3 — estratégia, simulação e pesquisa
- [ ] Revisar padrões, Trader Skills e sete repositórios externos, licenças, código e dependências. Implementar somente estratégias revisadas; documentação não equivale à integração.
- [ ] Construir base histórica com origem, timestamps e payout; separar treino, validação e teste cronologicamente; prevenir vazamento e look-ahead. Treinar e avaliar modelos sem prometer acerto.
- [ ] Integrar modo manual de pesquisa e automático exclusivamente paper a dados IQ Option validados. Testar troca de modo, eventos duplicados, fechamento, lacunas, stop e reconciliação.
- [ ] Manter banca virtual R$100, parâmetros ajustáveis e histórico separado do saldo observado; sem martingale, sem ordens reais. Avaliar payout, drawdown, latência, perdas, incerteza e amostra fora do treino.

## P4 — entrega
- [ ] Teste de ponta a ponta em Windows com sessão demo autorizada; confirmar o que é observado e o que é inferido. Medir precisão da leitura e latência, sem inventar dados.
- [ ] Gerar instalador revisado, hashes, instruções e relatório de testes. Não publicar versão como estável antes dos critérios acima.

Acesso Google, reconhecimento de tela integral, precisão de sinais, treinamento de IA e integração dos robôs externos não estão validados. Automação de ordens reais não faz parte desta entrega.

## Atualização de execução — 2026-12-07
- IMPLEMENTADA: rota portátil Windows independente do electron-builder, mantendo a auditoria do instalador original. Commit 4ee29ef0cc8cbda8d82948133e69c39baa973889.
- VALIDADA (escopo limitado): 52/52 testes unitários e auditoria npm da árvore portátil com 0 vulnerabilidades reportadas no run 47825964998. O instalador original continua bloqueado por 10 vulnerabilidades moderadas.
- BLOQUEIO ENCONTRADO: primeira compilação portátil falhou por ausência do binário Electron, cujo download é sob demanda. Correção implementada no commit ffed0bf8d1dad9138957cda155ecc97961b531da; aguarda CI de empacotamento, abertura e reinício.
- IMPLEMENTADA / NÃO VALIDADA NA CORRETORA: HUD independente IQ demo, saldo informado, ativo, período, padrões, direção experimental e expiração de dados; commit 1107b2dcb89251c7806514ca14d0173cfac88806. Parada geral invalida leitura IQ no commit ffed0bf8d1dad9138957cda155ecc97961b531da.
- PENDENTE: autenticação IQ Option/Google em sessão autorizada, verificação da origem dos dados, OCR, treinamento, estratégias externas, revisão de dependências do instalador NSIS, PR #2 e release. Não confundir arquivo local com conexão autenticada. Nenhuma ordem real.

## Atualização de execução — 2026-12-07 (Work)
- VALIDADA: job portátil, incluindo auditoria, empacotamento, abertura, reinício e histórico, aprovado no run 47826290956; job instalador ainda reprovado por 10 vulnerabilidades moderadas. Evidência: https://github.com/DanielSolizDS/NexusAI/actions/runs/47826290956.
- IMPLEMENTADA / EM TESTE: P0, lockfiles versionados e auditados antes da instalação no CI. Commit 64e0a76923bf33309d0bd3a0d7bc1a4076b80519; arquivo desktop/package-lock.json sincronizado com package.json e novo desktop/portable/package-lock.json. Auditoria local: portátil 0 vulnerabilidades, instalador 10 moderadas após atualização; candidato electron-builder 25.1.8 rejeitado por 20 vulnerabilidades (7 altas). Nenhuma proteção desativada. 52/52 testes Desktop e 6/6 Python locais aprovados; npm ci portátil sem scripts aprovado; verificação seca npm ci do instalador aprovada. Próxima ação: verificar CI do novo commit e investigar substituição compatível da cadeia de empacotamento sem regressão.
- BLOQUEADA: release estável, instalador e mesclagem do PR #2 até CI e testes físicos aprovados. Autenticação IQ/Google, OCR, ML e demais entregas continuam pendentes. Nenhuma ordem real habilitada.

## Atualização — instalador Windows (2026-12-07)
- VALIDADA (CI Windows): nova rota Inno Setup baseada no runtime portátil auditado, com instalação por usuário, interface em português, atalhos e desinstalador. Commit 58d268c9a8861361733710bc5c67a3203df9e83f.
- Evidência: https://github.com/DanielSolizDS/NexusAI/actions/runs/47844008852 (job portable-windows aprovado). Testes automatizados de instalação, integridade do executável e arquivos principais, duas aberturas, interface, encerramento e desinstalação aprovados. Artefato sem assinatura digital: https://github.com/DanielSolizDS/NexusAI/actions/runs/47844008852/artifacts/16071151815 ; contém o EXE e SHA256-INSTALLER.txt.
- A rota legada Electron Builder continua bloqueada pela auditoria; não foi utilizada no novo instalador. Teste em computador pessoal do usuário e assinatura digital permanecem pendentes. Versão experimental, somente simulação.
- Central de downloads: https://danielsolizds.github.io/NexusAI/download.html
