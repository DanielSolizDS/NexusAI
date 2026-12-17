# NexusAI Desktop — prévia Windows x64

## Desenvolvimento

Com Node 22 e npm, execute em desktop/:

```sh
npm ci
npm test
npm start
```

No Windows, o workflow monta o ZIP portátil e o instalador com scripts/build-portable.ps1 e scripts/build-installer.ps1 (Inno Setup). A antiga rota electron-builder foi removida porque suas dependências não passavam na auditoria. O usuário do aplicativo instalado não precisa de Node ou Python.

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

## Vision: monitoramento visual experimental
Autorize uma janela de gráfico sem dados pessoais, marque a opção de monitoramento contínuo se desejar e inicie a captura. A prévia local é atualizada no máximo uma vez por segundo, durante até 10 minutos. Selecione dois cantos da região de candles, excluindo menus e escalas, e clique Analisar e marcar região. O algoritmo procura componentes vermelho/verde com corpo e pavio, espaçamento aproximadamente regular e pelo menos nove candidatos. Exclui o último candidato e desenha níveis e linhas de pivôs no sistema de coordenadas da imagem. Não confirma OHLC, ativo, período, preços, execução nem liquidação; não alimenta a simulação. Sem captura contínua em disco, sem áudio. Interrompe e limpa quando dimensões mudam, quadros deixam de chegar ou usuário para. Não é overlay sobre a janela original. Testes de fixtures verificam a matemática, não acurácia em corretoras; teste interativo Windows pendente.

O modo visual contínuo mostra um HUD independente, passante a cliques, com tendência e quantidade de candidatos. Com narração local habilitada e sessão de mercado parada, o robô explica mudanças de tendência visual. A janela não envia ordens e não desenha linhas sobre a corretora; as linhas permanecem na prévia. O HUD fecha ao parar a captura, ocultar as marcações ou perder os quadros.

## IQ Option — leitura experimental separada
Após revisão independente da biblioteca comunitária, use somente credenciais de uma conta de teste. Execute o script local iqoption_export.py com --output apontando para um arquivo JSON em pasta privada. O arquivo contém saldo demo e preços; não compartilhe nem publique. No Desktop selecione o arquivo em IQ Option. O painel lê a cada dois segundos, rejeita dados atrasados e não altera a origem Deriv, o HUD ou a simulação. Não comprova autenticação ou integridade da origem; não há execução na IQ Option. Pare o script e apague o arquivo quando terminar. D1 é aceito pelo formato, suporte da corretora ainda não confirmado.

## Acesso à IQ Option existente
Na seção Conexões, clique Abrir IQ Option. O endereço oficial fixo é aberto no navegador padrão; se a opção Google estiver disponível, autentique-se exclusivamente ali. O aplicativo não recebe senha, cookies ou tokens e não afirma que o login foi concluído. Depois de entrar, use Monitorar janela após entrar e autorize a captura de uma janela dedicada ao gráfico, sem dados pessoais. Não use captura durante o login. O Google restringe autenticação em WebViews; não há login embutido nem transferência de sessão. A CVM alerta contra captação de clientes brasileiros pela IQ Option: https://www.gov.br/cvm/pt-br/assuntos/noticias/2021/cvm-reforca-alerta-de-atuacao-irregular-da-iq-option-ltd. Não contorne restrições regionais e não faça depósitos para testar.

O HUD IQ demo é independente do HUD Deriv. Ative a caixa no painel IQ e selecione o arquivo local. Exibe saldo informado, ativo, período, padrões e hipótese; fecha ao perder dados válidos ou parar. Não confirma login, origem do arquivo ou ordens reais.
