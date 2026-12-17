"""Treina o sinal forte e mede em dados que o modelo não viu.

Uso: python3 strong-train.py PASTA_M1 robo/src/stats.json   (rode strong-dump.js antes)
Treino: EUR/USD 2019-2020. Escolha do limiar: EUR/USD 1º semestre de 2021 (1% dos casos mais fortes).
Teste: EUR/USD 2º semestre de 2021 e oito pares de 2018 que não entraram no treino nem na escolha.
"""
import json
import sys
import numpy as np
from sklearn.linear_model import LogisticRegression

folder, stats_file = sys.argv[1], sys.argv[2]
PAIRS = ['EURUSD', 'GBPUSD', 'AUDUSD', 'USDJPY', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURJPY', 'EURGBP']
N, COLS = 73, 79
START_2021, MID_2021 = 18628, 18809
stats = json.load(open(stats_file))
for tf, seconds in (('M1', 60), ('M5', 300), ('M15', 900)):
    rows = np.concatenate([np.fromfile(f'{folder}/rows_{p}_{tf}.bin', dtype=np.float32).reshape(-1, COLS) for p in PAIRS])
    X, color, real, day, ds = rows[:, :N], rows[:, N], rows[:, N + 1], rows[:, N + 2], rows[:, N + 3].astype(int)
    late = {10: rows[:, N + 4], 30: rows[:, N + 5]}
    train = (ds == 0) & (day < START_2021) & (real != 0)
    valid = (ds == 0) & (day >= START_2021) & (day < MID_2021)
    eur = (ds == 0) & (day >= MID_2021)
    test = eur | (ds > 0)
    model = LogisticRegression(C=0.01, max_iter=3000).fit(X[train], real[train] > 0)
    p = model.predict_proba(X)[:, 1]
    threshold = float(np.quantile(np.abs(p - .5)[valid], 0.99))
    side = np.where(np.abs(p - .5) >= threshold, np.where(p >= .5, 1, -1), 0)

    def measure(sel, target):
        m = sel & (side != 0) & (target != 0)
        n = int(m.sum())
        r = float((side[m] == target[m]).mean())
        z = 1.96
        mid = (r + z * z / (2 * n)) / (1 + z * z / n)
        half = z * (r * (1 - r) / n + z * z / (4 * n * n)) ** .5 / (1 + z * z / n)
        return {'rate': round(r, 4), 'n': n, 'ci': [round(mid - half, 4), round(mid + half, 4)]}

    pooled = measure(test, real)
    pairs = {f'{name[:3]}/{name[3:]}': measure(eur if i == 0 else ds == i, real) for i, name in enumerate(PAIRS)}
    stats['timeframes'][tf]['strong'] = {
        'weights': [round(float(x), 6) for x in [model.intercept_[0], *model.coef_[0]]],
        'threshold': round(threshold, 5),
        'test': pooled,
        'late10': measure(test, late[10]), 'late30': measure(test, late[30]),
        'perDay': round(float((side[test] != 0).mean()) * 86400 / seconds, 1),
        'coverage': round(float((side[test] != 0).mean()), 4),
        'pairs': pairs,
    }
    s = stats['timeframes'][tf]['strong']
    print(tf, 'limiar', s['threshold'], 'teste', pooled, '10s', s['late10']['rate'], '30s', s['late30']['rate'], 'sinais/dia', s['perDay'])
    print('   ', {k: v['rate'] for k, v in pairs.items()})
json.dump(stats, open(stats_file, 'w'), ensure_ascii=False, separators=(',', ':'))
