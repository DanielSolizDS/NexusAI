# NexusAI Robô (desktop, Windows)

Robozinho flutuante que lê o gráfico da corretora na tela e mostra CALL, PUT ou AGUARDAR.
Não pede senha, não envia ordens e não manda imagens para nenhum servidor.

## Usar

1. Instale `NexusAI-Robo-Setup-x64.exe` (versões em *Releases*). O instalador não tem assinatura digital.
2. Abra a corretora e deixe o gráfico no modo **velas**, sem minimizar.
3. Abra o NexusAI. Se houver uma única corretora reconhecida, ele conecta sozinho; senão, clique no robô e escolha a janela.
4. No painel, deixe **ativo, tempo e payout iguais aos da corretora**. Eles ainda não são lidos automaticamente.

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
| Contrato dos eventos, placar, limites, CSV | `core/journal.js` |
| Gravação em disco | `core/store.cjs` |

### Dados gravados (`%APPDATA%\NexusAI Robo`)

- `sinais.jsonl`: um evento por linha, só acrescenta. `signal`, `outcome` e `resume`. O placar é sempre calculado daqui.
- `preferencias.json`: validado na leitura; valor inválido volta ao padrão.
- `programa.log`: erros do programa.

### Quando o robô não dá sinal (de propósito)

Sem janela · leitura ruim (menos de 30 velas, espaçamento irregular) · gráfico parado há 30 s ·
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
- O acerto medido em dados reais ficou em torno de 50–54%, sem vantagem comprovada sobre o payout.
- A CVM determinou a suspensão da oferta da IQ Option e da Deriv no Brasil. Verifique a situação da corretora antes de usar.
