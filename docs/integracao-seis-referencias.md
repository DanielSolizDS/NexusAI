# Integração das seis referências — etapa 1
Base: 91bbbeaa787061cff2bb5b122794469af01d959a.
- Kandle (02eb2bc7c311d0727f34b8db182dd6dc53d813a1): função WMA portada de TypeScript para CommonJS, com licença MIT preservada. Gráfico interno próprio, níveis e Fibonacci inspirados nos recursos do Kandle; nenhum MCP ou acesso externo instalado.
- ChartScanAI (58f71206969d59b5ee8d6b5b90e5ffd8ba6039ec): referência de análise de imagens. A inspeção local atual é heurística de cor, não YOLO. Pesos, dados de treinamento e licença Ultralytics precisam ser avaliados antes de distribuição. Sem captura de tela automática.
- TraderAssistant (f3554c248e4c0de0f2c2c6808788d2182009728c): scanner e confluências já têm implementação local. O scorer original usa ações, diário/H1 e volume; não importado, não há volume Forex comparável no feed. Adaptação de filtros pendente.
- TA-Lib (130b9e40906f010412e81a2f7a85932d9e7e3874): referência de indicadores; motor local existente, não é a biblioteca TA-Lib. Paridade numérica e empacotamento de dependências nativas pendentes.
- TradingPatternScanner (57e5396c4c5446c8222ed01ca8ebeefc679d611e): CC BY-NC-SA 4.0, nenhum código importado. Detector independente de pivôs e hipóteses de topo/fundo duplo, sem alegar equivalência.
- Day Trader Skill (3d0f4ef6986f4984b7c6bd46f7ff4f87744c3abd): alerta de preço de disparo único no feed atual, inspirado em trader-alerts, sem NYSE ou Yahoo; scanner, risco, orçamento e simulação locais existentes. Notícias, macroeconomia e integração autenticada pendentes. Sem envio de ordens.
 
Gráfico interno usa apenas velas fechadas do feed atual; oculta marcações quando a leitura não está ao vivo. Fibonacci é intervalo de 60 barras, não previsão. Pivôs exigem duas velas posteriores já fechadas. O detector visual é isolado do motor de decisões. Nenhum dado sintético apresentado ao usuário como real. Testes de unidade adicionados; validar CI, instalação e interação em Windows antes de release.

## Complemento
Portado o filtro de contexto SMA50 do TraderAssistant, com MIT, restrito ao período selecionado e sem alterar a pontuação ou simulação. Adicionado CCI20 por fórmula padrão independente (referência TA-Lib CCI), sem afirmar paridade integral nem instalar TA-Lib. Testes de unidades adicionados.

## Interface e indicadores
Menu de navegação real para seções existentes; HUD vetorial próprio; seleção de voz local pt-BR; exposição das parcelas de confluência; ADX/DI de Wilder com testes de aquecimento e casos analíticos. Não é paridade certificada TA-Lib. Falhas de persistência suspendem novas simulações. O HUD mantém passagem de cliques integral; controles continuam no painel. Sem novas dependências ou APIs autenticadas.

## Visão assistida e formações
Inspeção de componentes de cor em imagem recortada, com calibração linear manual por dois pontos e marcação de nível informado pelo usuário. Dados permanecem na memória e podem ser limpos. Sem captura contínua, OCR, YOLO, reconhecimento de preço ou sobreposição na corretora; não afeta o motor de simulação. Geometria própria ampliada com hipóteses de triângulos, cunhas, canais e ombro-cabeça-ombro; pivôs exigem confirmação e não constituem sinais de vitória. Limiares experimentais, validação com mercado real pendente.

## Risco configurável
Limites conservadores por sessão (dia UTC): perdas, meta, quantidade, sequência, intervalo e drawdown diário projetado antes de entrada. Validação no renderer e processo principal. Banca, stake e payout permanecem fixos para preservar a contabilidade histórica. Limites não persistem entre reinicializações; backtest mantém a configuração padrão anterior e não representa os parâmetros personalizados. Sem ordens externas.

## Captura única experimental de janela
Lista somente janelas, sem miniaturas. Escolha explícita, confirmação nativa, autorização descartável por 30 s, vinculada ao renderer confiável e ao ID/nome da janela. Sem áudio, captura contínua, disco ou rede. Captura a janela inteira, portanto use janela exclusiva do gráfico sem dados pessoais. Quadro analisado visualmente e calibrado manualmente; nunca convertido em cotação oficial ou resultado. Electron 45 exige permissão display-capture: https://www.electronjs.org/docs/latest/api/session . Teste unitário do controle de autorização; ainda exige teste interativo Windows com uma janela real.

## Scanner e proteção de sessão
Scanner com chaves ativo/período e rodízio opcional nos quatro períodos, limitado a dois canais adicionais. Resultados ausentes e vencidos são explicitamente diferenciados. Não equivale a 36 streams simultâneos. Simulação é desabilitada após desconexão, dados atrasados ou inválidos e indisponibilidade da fonte; a leitura pode reconectar, mas novas operações virtuais exigem parar e iniciar novamente. Testes de rodízio e callbacks antigos adicionados.
