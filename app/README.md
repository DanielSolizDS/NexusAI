# NexusAI Robô (desktop, Windows)

Robozinho flutuante que lê o gráfico da corretora na tela e mostra CALL, PUT ou AGUARDAR.
Não pede senha, não envia ordens e não manda imagens para nenhum servidor.

## Usar

1. Instale `NexusAI-Robo-Setup-x64.exe` (versões em *Releases*). O instalador não tem assinatura digital.
2. Abra a corretora e deixe o gráfico no modo **velas**, sem minimizar.
3. Abra o NexusAI. Se houver uma única corretora reconhecida, ele conecta sozinho; senão, clique no robô e escolha a janela.
4. No painel, deixe **ativo, tempo e payout iguais aos da corretora**. Eles ainda não são lidos automaticamente.

## Sinal forte

Em moedas, nos tempos M1, M5 e M15, o modo **Só sinais fortes** decide uma vez, quando a vela fecha, e mostra
**COMPRA FORTE** ou **VENDA FORTE** só nos casos mais claros. Deixe 65 velas ou mais na tela.
Regra, números por tempo gráfico e limites do teste: [`../robo/README.md`](../robo/README.md#sinal-forte-moedas).

## Momento da entrada

1. **PREPARE-SE** (amarelo, um bip): perto do fim da vela, quando ela já caminha para um sinal. Não diz o lado; pode não confirmar.
2. **ENTRE AGORA: COMPRA** ou **VENDA** (verde ou vermelho, com contagem): a vela fechou e o sinal valeu.
   Dura 10 s em M1, 30 s em M5, 60 s em M15 e 120 s em H1.
3. Depois disso aparece **ENTRADA ENCERRADA**: não entre.

## Horários

O relógio do robô segue a regra de compra da IQ Option: mostra quanto falta para a compra fechar e o horário
de expiração. A antecedência é de 30 s em M1 e M5 e de 5 min em M15 e H1 (ajustável em *Ajustes*).
A regra de M1 foi conferida na tela da corretora; as outras ainda não.

## IA de conversa (opcional)

A aba **IA** usa o [Ollama](https://ollama.com/download) no próprio computador, com o modelo `gemma3`.
A IA recebe os números que o robô calculou e, se o modelo enxergar, o recorte do gráfico. Nada sai da máquina.
Sem o Ollama, a aba mostra a leitura escrita pelo próprio robô. A IA pode errar.

Atalhos: `Ctrl+Shift+N` o clique atravessa o robô · `Ctrl+Shift+H` oculta ou mostra.

## Fluxo dos dados

```
janela da corretora → captura → área do gráfico → velas → controle de qualidade
   → sincronia com o relógio → análise → sinal → diário → placar / planilha
```

| Etapa | Arquivo |
| --- | --- |
| Leitura das velas e análise (mesmas do robô web) | `../robo/src/vision.js`, `../robo/src/engine.js` |
| Achar o gráfico na janela | `core/autodetect.js` |
| Sincronia, sinal e resultado | `core/pipeline.js` |
| Resumo para a IA e conversa com o Ollama | `core/context.js`, `core/ai.js`, `ui/chat.js` |
| Contrato dos eventos, placar, limites, CSV | `core/journal.js` |
| Gravação em disco | `core/store.cjs` |

### Dados gravados (`%APPDATA%\NexusAI Robo`)

- `sinais.jsonl`: um evento por linha, só acrescenta. `signal`, `outcome` e `resume`. O placar é sempre calculado daqui.
- `preferencias.json`: validado na leitura; valor inválido volta ao padrão.
- `programa.log`: erros do programa.

### Quando o robô não dá sinal (de propósito)

Sem janela · leitura ruim (menos de 30 velas, ou 60 no sinal forte; espaçamento irregular) · gráfico parado há 30 s ·
tempo gráfico diferente do escolhido · vela que não vira no horário · limite de perdas atingido.

## Desenvolver

```sh
npm ci && ./node_modules/.bin/install-electron
npm test
npm start
```

`scripts/build.ps1` (Windows) monta, abre o app, testa, instala, testa de novo e desinstala.
O GitHub Actions `NexusAI Robo Desktop` faz isso e publica a versão quando o código chega na `main`.

## Limites

- Testado com um gráfico de teste, não com a tela real de cada corretora.
- O sinal forte acertou em média 52,7% (M1), 56,8% (M5) e 54,9% (M15) em preços antigos de teste. Não é garantia de lucro.
- A CVM determinou a suspensão da oferta da IQ Option e da Deriv no Brasil. Verifique a situação da corretora antes de usar.
