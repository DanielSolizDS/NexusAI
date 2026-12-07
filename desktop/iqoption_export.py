"""Opt-in experimental IQ Option practice-only polling. No order placement."""
import argparse
import getpass
import json
import os
from pathlib import Path
import time
import math

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output",required=True,type=Path)
    p.add_argument("--asset",default="EURUSD")
    p.add_argument("--period",type=int,choices=(60,300,900,3600,86400),default=60)
    p.add_argument("--accept-experimental-api",action="store_true")
    args=p.parse_args()
    if not args.accept_experimental_api or not args.asset.isascii() or not args.asset.isalpha() or len(args.asset)!=6 or args.output.suffix.lower()!=".json":
        p.error("Review dependency and select a currency pair and private JSON path")
    if args.output.exists():
        p.error("Choose a new file in a private directory")
    from iqoptionapi.stable_api import IQ_Option
    client=IQ_Option(input("E-mail de teste: "),getpass.getpass("Senha de teste: "))
    ok,reason=client.connect()
    if not ok and reason=="2FA":
        ok,_=client.connect_2fa(getpass.getpass("Código 2FA: "))
    if not ok:
        raise SystemExit("Autenticação falhou")
    client.change_balance("PRACTICE")
    tmp=args.output.with_suffix(".tmp")
    if tmp.exists():
        raise SystemExit("Arquivo temporário já existe")
    try:
        while client.check_connect() and client.get_balance_mode()=="PRACTICE":
            now=int(time.time())
            rows=client.get_candles(args.asset.upper(),args.period,60,now)
            candles={}
            for row in rows or []:
                stamp=int(row["from"])
                if stamp+args.period>now: continue
                o,h,l,c=(float(row[k]) for k in ("open","max","min","close"))
                if not all(math.isfinite(v) and v>0 for v in (o,h,l,c)) or not l<=min(o,c)<=max(o,c)<=h:
                    raise ValueError("Invalid OHLC")
                candles[stamp]=dict(timestamp=stamp,open=o,high=h,low=l,close=c)
            if not candles: raise ValueError("No closed candles")
            balance=float(client.get_balance())
            if not math.isfinite(balance) or balance<0 or client.get_balance_mode()!="PRACTICE": raise ValueError("Invalid demo balance")
            data=dict(source="IQ Option community API",mode="PRACTICE",asset=args.asset.upper(),period=args.period,balance=balance,currency=None,observedAt=now*1000,stale=now-max(candles)>2*args.period,candles=[candles[k] for k in sorted(candles)])
            fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
            with os.fdopen(fd,"w",encoding="utf8") as out: json.dump(data,out,allow_nan=False)
            os.replace(tmp,args.output)
            time.sleep(5)
    except KeyboardInterrupt:
        pass
    finally:
        args.output.unlink(missing_ok=True)
        tmp.unlink(missing_ok=True)

if __name__=="__main__":
    main()
