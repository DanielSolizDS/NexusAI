"""Deterministic synthetic market and one-bar binary-contract research replay."""
from dataclasses import dataclass, asdict
from decimal import Decimal, ROUND_HALF_UP
import random
import math

D = Decimal
CENT = D('0.01')

def money(value):
    return D(value).quantize(CENT, rounding=ROUND_HALF_UP)

@dataclass(frozen=True)
class Candle:
    index: int
    open: float
    high: float
    low: float
    close: float

def synthetic_candles(seed=42, n=600):
    rng = random.Random(seed)
    p = 100.0
    candles = []
    for i in range(n):
        drift = 0.06 * math.sin(i / 37)
        end = round(max(1, p + drift + rng.gauss(0, 0.20)), 4)
        high = round(max(p, end) + rng.uniform(0.01, .16), 4)
        low = round(min(p, end) - rng.uniform(0.01, .16), 4)
        candles.append(Candle(i, p, high, low, end))
        p = end
    return candles

def ema(values, period):
    if len(values) < period:
        return None
    val = sum(values[:period]) / period
    k = 2 / (period + 1)
    for x in values[period:]:
        val += k * (x - val)
    return val

def research_signal(candles):
    """Unvalidated toy hypothesis using closed bars only; not financial advice."""
    if len(candles) < 22:
        return None
    values = [c.close for c in candles]
    fast, slow = ema(values, 9), ema(values, 21)
    prev = ema(values[:-1], 9)
    if fast > slow and values[-2] <= prev and values[-1] > fast:
        return 'CALL'
    if fast < slow and values[-2] >= prev and values[-1] < fast:
        return 'PUT'
    return None

class Replay:
    def __init__(self, seed=42):
        self.candles = synthetic_candles(seed)
        self.initial = money('1000')
        self.balance = self.initial
        self.stake = money('5')
        self.payout = D('0.80')
        self.max_loss = money('20')
        self.peak = self.balance
        self.drawdown = money('0')
        self.loss_streak = 0
        self.index = 25
        self.pending = None
        self.history = []
        self.blocked = False
        self.running = False
        self.reason = 'Aguardando início'

    def start(self):
        if not self.blocked and self.index < len(self.candles)-1:
            self.running = True
            self.reason = 'Replay ativo'

    def stop(self):
        self.running = False
        self.reason = 'Pausado pelo usuário'

    def step(self):
        if not self.running:
            return
        if self.index >= len(self.candles)-1:
            self.running = False
            self.reason = 'Fim da série sintética'
            return
        self.index += 1
        c = self.candles[self.index]
        if self.pending:
            trade = self.pending
            entry = trade['entry']
            if c.close == entry:
                outcome, pnl = 'TIE', money('0')
            elif (c.close > entry) == (trade['side'] == 'CALL'):
                outcome, pnl = 'WIN', money(self.stake * self.payout)
            else:
                outcome, pnl = 'LOSS', -self.stake
            self.balance += pnl
            self.loss_streak = self.loss_streak + 1 if outcome == 'LOSS' else (0 if outcome == 'WIN' else self.loss_streak)
            self.peak = max(self.peak, self.balance)
            self.drawdown = max(self.drawdown, self.peak-self.balance)
            self.history.append({**trade, 'exit': c.close, 'exit_index': self.index, 'outcome': outcome, 'pnl': float(pnl)})
            self.pending = None
        if self.loss_streak >= 3 or self.balance - self.stake < self.initial - self.max_loss or self.balance < self.stake:
            self.blocked = True
            self.running = False
            self.reason = 'Limite de risco da sessão atingido'
            return
        if self.index >= len(self.candles)-1:
            self.running = False
            self.reason = 'Fim da série sintética'
            return
        direction = research_signal(self.candles[:self.index+1])
        if direction:
            self.pending = {'id': self.index, 'side': direction, 'entry': c.close, 'entry_index': self.index}
            self.reason = 'Hipótese EMA detectada; liquidação na próxima vela'
        else:
            self.reason = 'Sem hipótese nesta vela'

    def snapshot(self):
        wins = sum(t['outcome']=='WIN' for t in self.history)
        losses = sum(t['outcome']=='LOSS' for t in self.history)
        return {'mode':'SINTÉTICO / SIMULAÇÃO', 'balance':float(self.balance), 'pnl':float(self.balance-self.initial), 'wins':wins, 'losses':losses, 'ties':len(self.history)-wins-losses, 'accuracy':100*wins/(wins+losses) if wins+losses else None, 'drawdown':float(self.drawdown), 'running':self.running, 'blocked':self.blocked, 'reason':self.reason, 'index':self.index, 'total':len(self.candles), 'pending':self.pending, 'candles':[asdict(c) for c in self.candles[max(0,self.index-59):self.index+1]], 'history':self.history[-50:]}

def backtest(seed=42):
    replay = Replay(seed)
    replay.start()
    while replay.running:
        replay.step()
    return replay.snapshot()
