import unittest
from decimal import Decimal
from nexus.engine import Replay, synthetic_candles, ema, backtest

class EngineTests(unittest.TestCase):
    def test_deterministic_candles(self):
        a=synthetic_candles(); self.assertEqual(a,synthetic_candles())
        for c in a:
            self.assertGreaterEqual(c.high,max(c.open,c.close))
            self.assertLessEqual(c.low,min(c.open,c.close))
    def test_ema(self):
        self.assertIsNone(ema([1],2)); self.assertEqual(ema([2,2,2],2),2)
    def test_pause(self):
        r=Replay(); r.step(); self.assertEqual(r.index,25)
        r.start(); r.step(); r.stop(); i=r.index; r.step(); self.assertEqual(i,r.index)
    def test_replay_accounting_and_risk(self):
        for seed in range(20):
            r=Replay(seed); r.start()
            while r.running: r.step()
            self.assertGreaterEqual(r.balance,Decimal('980'))
            self.assertLessEqual(r.loss_streak,3)
            self.assertIsNone(r.pending)
            self.assertEqual(r.balance-r.initial,sum((Decimal(str(t['pnl'])) for t in r.history),Decimal(0)))
            self.assertEqual(len({t['id'] for t in r.history}),len(r.history))
            for t in r.history:
                self.assertEqual(t['exit_index'],t['entry_index']+1)
                self.assertEqual(t['entry'],r.candles[t['entry_index']].close)
                self.assertEqual(t['exit'],r.candles[t['exit_index']].close)
    def test_backtest_reproducible(self):
        self.assertEqual(backtest(),backtest())

if __name__=='__main__': unittest.main()
