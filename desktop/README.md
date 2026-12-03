# NexusAI Desktop — prévia Windows x64

## Desenvolvimento

Com Node 22 e npm, execute em desktop/:

```sh
npm ci
npm test
npm start
```

No Windows, npm run dist -- --publish never produz o instalador. O workflow gera também ZIP portátil e SHA-256. O usuário do aplicativo instalado não precisa de Node ou Python.

## Usar a prévia

1. Baixe o artefato do job Windows aprovado para o commit desejado no PR 2. Extraia o arquivo do Actions. Em PowerShell, compare Get-FileHash .\NexusAI-Setup-x64.exe -Algorithm SHA256 com SHA256SUMS.txt.
2. Execute o instalador em ambiente de teste. A prévia é sem assinatura digital. O ZIP portátil precisa ser extraído por inteiro.
3. Escolha o par e M1, M5, M15 ou H1. Iniciar consulta o catálogo da Deriv, sincroniza o relógio e assina os dados públicos. O HUD acompanha a sessão e permite clicar através dele. Ajuste o monitor e a posição no painel.
4. Marque scanner para consultar outros pares, ou narração para usar uma voz pt-BR local. Parar encerra a sessão e as consultas do scanner.
5. A simulação é opcional. Requer nova transição de vela observada ao vivo. A entrada e a saída são aproximadas por fechamentos públicos consecutivos, com payout hipotético e banca virtual. Falta de continuidade cancela a hipótese. O limite diário considera o dia UTC. O catálogo calcula estatísticas por par e período.
6. Consulte o histórico local e exporte as 50 leituras exibidas em CSV. As preferências de ativo e período e os registros permanecem no diretório de dados do aplicativo.

## Interpretação

Os níveis são o mínimo e o máximo das últimas 20 velas fechadas disponíveis, com mínimo de cinco velas. A tendência compara o fechamento inicial com o final dessa janela. Os indicadores usam apenas a sequência contínua após a última lacuna. O estocástico é o %K bruto, as bandas usam desvio populacional e o ATR e RSI usam suavização de Wilder. A pontuação usa seis grupos experimentais; a série superior precisa de períodos completos. Os limites de 35 e 70 e os pesos ainda precisam de validação fora da amostra.

Reconhecimento automático de janela externa, sobreposição sincronizada de linhas, autenticação em conta de corretora e modelo treinado ainda estão em desenvolvimento. O instalador de teste não é uma release estável.

### Atualização de mercado
A vela em formação é exibida separadamente, com atualização limitada a uma vez por segundo entre fechamentos; não participa da análise nem das operações virtuais. O scanner roda opcionalmente os quatro períodos com até dois canais adicionais, e expira leituras sem atualização. Lacunas, dados inválidos, atraso ou desconexão interrompem a simulação; a reconexão pode recuperar apenas a análise. Reinicie manualmente a sessão para habilitar simulação novamente.
