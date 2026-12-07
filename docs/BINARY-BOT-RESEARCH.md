# Binary bot research — NexusAI

Preliminary README review, not a source-code audit or implemented integration. Simulation only.

| Reference | Observed capabilities | Proposed NexusAI work |
|---|---|---|
| [IQ Option Bots](https://github.com/metheuspsc/Iq_Option_Bots) | Streamlit web app, modular bots and exchanges | Separate strategy registry and exchange adapters |
| [LogroBot](https://github.com/yuto514/binary_options_trading_bot) | Python/PyQt5 CALL/PUT automation | Signal lifecycle and explicit controls |
| [TradeBotIQOption](https://github.com/kushaln3/TradeBotIQOption) | Backtesting, simulation and risk optimization | Chronological validation, payout-adjusted returns and drawdown |
| [IQ Binary Robot](https://github.com/mrfhink/IQ-binary-robot) | ADX, MACD, EMA and open asset discovery | Independent indicator strategies and scanner |
| [Bot Prime IQ](https://github.com/AdailtonMRO/Bot-Prime-Iq) | M5 strategies: MHI variants, Três Vizinhos, Five Flip, Milhão, Torre Gêmeas; stop limits | Test each pattern independently; exclude martingale from default |
| [Trader-BOT](https://github.com/SandimL/Trader-BOT) | Unverified: source inaccessible | Do not integrate until reviewed |
| [IQ Option API](https://github.com/iqoptionapi/iqoptionapi) | Unofficial community API, historical candles, balance, asset availability, WebSocket | Isolated read-only adapter research; upstream warns against real accounts |

## Acceptance gates
- Verify licenses before copying any code; prefer original implementations. Audit dependencies and credentials; never disable 2FA.
- Preserve existing engine.py, server.py and paper terminal until regression tests pass.
- Normalize closed OHLC candles with source, UTC timestamp and timeframe M1/M5/M15/H1. Reject stale, missing and malformed data. Exclude OTC by default.
- Keep strategy signals separate from execution. Support abstention, manual/automatic simulation, emergency stop and duplicate prevention.
- Backtest without look-ahead, using chronological train/validation/test splits, actual payout assumptions, and report sample size, drawdown and uncertainty. No claims of trained AI or profitability without evidence.
- Never enable real orders or send credentials to third-party code. Live broker compatibility and permissions remain unverified.
