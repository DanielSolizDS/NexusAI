"""Experimental local probe. No order placement; never use real-account credentials."""
import argparse
import getpass
import json
import math
import time

PERIODS = (60, 300, 900, 3600)

def probe(client, asset, period):
    if period not in PERIODS or len(asset) != 6 or not asset.isascii() or not asset.isalpha():
        raise ValueError("Invalid currency pair or timeframe")
    ok, reason = client.connect()
    if not ok and reason == "2FA":
        ok, _ = client.connect_2fa(getpass.getpass("Código 2FA: "))
    if not ok:
        raise RuntimeError("Authentication failed")
    client.change_balance("PRACTICE")
    if client.get_balance_mode() != "PRACTICE" or not client.check_connect():
        raise RuntimeError("Practice session not confirmed")
    now = int(time.time())
    rows = client.get_candles(asset.upper(), period, 30, now)
    candles = {}
    for row in rows or []:
        start = int(row["from"])
        if start + period > now:
            continue
        o,h,l,c = (float(row[k]) for k in ("open","max","min","close"))
        if not all(math.isfinite(v) and v > 0 for v in (o,h,l,c)) or not l <= min(o,c) <= max(o,c) <= h:
            raise ValueError("Invalid OHLC")
        candles[start] = dict(timestamp=start,open=o,high=h,low=l,close=c)
    if not candles:
        raise RuntimeError("No closed candles returned")
    balance = float(client.get_balance())
    if not math.isfinite(balance) or balance < 0:
        raise ValueError("Invalid balance")
    return dict(source="IQ Option community API",mode="PRACTICE",asset=asset.upper(),period=period,balance=balance,candles=[candles[k] for k in sorted(candles)],stale=now-max(candles)>2*period)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--asset",default="EURUSD")
    p.add_argument("--period",type=int,choices=PERIODS,default=60)
    p.add_argument("--accept-experimental-api",action="store_true")
    args=p.parse_args()
    if not args.accept_experimental_api:
        p.error("Review unofficial dependency before opting in")
    from iqoptionapi.stable_api import IQ_Option
    email=input("E-mail da conta de teste: ")
    password=getpass.getpass("Senha da conta de teste: ")
    try:
        print(json.dumps(probe(IQ_Option(email,password),args.asset,args.period),ensure_ascii=False))
    except Exception:
        raise SystemExit("Falha na conexão ou validação; nenhum dado confirmado.")
if __name__ == "__main__":
    main()
