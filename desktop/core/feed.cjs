'use strict';
const { analyze } = require('./analysis.cjs');
const {confluence}=require('./confluence.cjs');
const ENDPOINT = 'wss://api.derivws.com/trading/v1/options/ws/public';
const PAIRS = ['EURUSD','GBPUSD','AUDCAD','AUDUSD','USDJPY','USDCAD','EURJPY','EURGBP','USDBRL'];
const PERIODS = [60, 300, 900, 3600];

function number(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') throw Error('Número ausente');
  const result = Number(value);
  if (!Number.isFinite(result)) throw Error('Número inválido');
  return result;
}

function candle(raw, period) {
  const epoch = number(raw.open_time ?? raw.epoch);
  const [open,high,low,close] = ['open','high','low','close'].map(key => number(raw[key]));
  if (!Number.isSafeInteger(epoch) || epoch <= 0 || epoch % period || low <= 0 ||
      low > Math.min(open,close) || high < Math.max(open,close)) throw Error('Vela inválida');
  return {epoch,open,high,low,close};
}

// A gap starts a new segment. Analysis may use only consecutive closed bars.
function insert(rows, bar, period) {
  const last = rows.at(-1);
  if (last && bar.epoch < last.epoch) throw Error('Ordem temporal inválida');
  if (last?.epoch === bar.epoch) rows.pop();
  else if (last && bar.epoch !== last.epoch + period) rows.length = 0;
  rows.push(bar);
  if (rows.length > 160) rows.shift();
}

function historySegment(raw,period) {
  const ordered=[...raw].sort((a,b)=>number(a.epoch)-number(b.epoch));
  const rows=[];
  for(const item of ordered) {
    const epoch=number(item.epoch);
    if(!Number.isSafeInteger(epoch)||epoch<=0)throw Error('Timestamp inválido');
    if(epoch%period!==0){
      // A provider segment can start mid-bucket. Validate OHLC but exclude this partial bar.
      candle(item,1);
      rows.length=0;
      continue;
    }
    insert(rows,candle(item,period),period);
  }
  return rows;
}
class Feed {
  constructor(publish, open = url => new WebSocket(url), clock = Date.now) {
    Object.assign(this,{publish,open,clock});
  }
  report(status,analysis=null,forming=null,quoteTime=null,heartbeat=false) {
    this.publish({status,analysis,forming,quoteTime,heartbeat,latency:this.latency??null,pair:this.pair,period:this.period});
  }
  stop() {
    clearTimeout(this.retry);
    clearInterval(this.watch);
    const old = this.socket;
    this.socket = null;
    if (old) { old.onclose = old.onerror = old.onmessage = old.onopen = null; old.close(); }
    this.report('Parado');
  }
  start(pair,period) {
    if (!PAIRS.includes(pair) || !PERIODS.includes(period)) throw Error('Seleção inválida');
    this.stop();
    Object.assign(this,{pair,period,attempt:0});
    this.connect();
  }
  connect() {
    const socket = this.socket = this.open(ENDPOINT);
    const symbol = 'frx' + this.pair;
    const period = this.period;
    const rows = [];
    let lastMessage = this.clock(), lastQuote = 0, snapshot = false, lastClosed = 0, clockRequest = null, offset = null, lastLiveBucket = null, cachedAnalysis=null, lastPaint=0;
    this.latency = null;
    this.stale = false;
    this.report('Conectando');
    const retry = () => {
      if (socket !== this.socket) return;
      this.stop();
      this.report('Desconectado · reconectando');
      this.retry = setTimeout(()=>this.connect(),Math.min(30000,1000 * 2 ** Math.min(5,this.attempt++)));
    };
    const halt = reason => { this.stop(); this.report(reason); };
    this.watch = setInterval(()=>{
      if (this.clock()-lastMessage > 45000) return retry();
      if (lastQuote && this.clock()+(offset??0)-lastQuote > 30000 && !this.stale) { this.stale = true; this.report('Dados atrasados'); }
    },1000);
    socket.onerror = socket.onclose = retry;
    socket.onopen = () => {
      clockRequest=this.clock();
      socket.send(JSON.stringify({time:1,req_id:3}));
    };
    socket.onmessage = event => {
      if (socket !== this.socket) return;
      try {
        if (typeof event.data !== 'string' || event.data.length > 250000) throw Error();
        const msg = JSON.parse(event.data);
        if (msg.error) return halt('Consulta recusada pela fonte');
        if(msg.msg_type==='time' && msg.req_id===3 && clockRequest!==null) {
          const arrival=this.clock(),rtt=arrival-clockRequest,server=number(msg.time);
          if(!Number.isSafeInteger(server)||server<=0||rtt<0||rtt>5000) return retry();
          offset=server*1000-(arrival+clockRequest)/2;this.latency=rtt;clockRequest=null;
          socket.send(JSON.stringify({active_symbols:'brief',req_id:1}));
        } else if (msg.msg_type === 'active_symbols' && msg.req_id === 1) {
          const asset = msg.active_symbols.find(x => x.underlying_symbol === symbol);
          if (!asset) return halt('Ativo indisponível');
          if (asset.exchange_is_open === 0 || asset.exchange_is_open === false) return halt('Mercado fechado');
          socket.send(JSON.stringify({ticks_history:symbol,style:'candles',end:'latest',count:120,granularity:period,subscribe:1,req_id:2}));
        } else if (msg.msg_type === 'candles' && msg.req_id === 2) {
          if (!Array.isArray(msg.candles) || msg.candles.length > 160) throw Error();
          const history = historySegment(msg.candles,period);
          rows.length = 0;
          for (const bar of history) insert(rows,bar,period);
          snapshot = true;
          this.report('Histórico recebido · aguardando atualização');
        } else if (msg.msg_type === 'ohlc' && snapshot) {
          const raw = msg.ohlc;
          if (raw.symbol !== symbol || number(raw.granularity)!==period) throw Error();
          const bar = candle(raw,period);
          const stamp = number(raw.epoch)*1000, age = this.clock()+(offset??0)-stamp;
          if (stamp < bar.epoch*1000 || stamp >= (bar.epoch+period)*1000 || stamp < lastQuote) throw Error();
          if (age < -5000 || age > 30000) { this.stale = true; this.report('Dados atrasados'); return; }
          if(offset===null)return;
          const gap=lastLiveBucket!==null && bar.epoch>lastLiveBucket+period;
          if(gap){cachedAnalysis=null;this.report('Lacuna de mercado · análise suspensa');}
          const freshClose=lastLiveBucket!==null && bar.epoch===lastLiveBucket+period && stamp/1000-bar.epoch<=5 && !this.stale;
          lastLiveBucket=bar.epoch;
          lastQuote = stamp;
          insert(rows,bar,period);
          this.attempt = 0;
          const closed = rows.slice(0,-1);
          if (closed.length < 5) this.report('Aguardando cinco velas fechadas');
          else if (closed.at(-1).epoch !== lastClosed || this.stale) {
            const analysis=analyze(closed);
            analysis.freshClose=freshClose;
            analysis.confluence=confluence(closed,period,analysis);
            cachedAnalysis={...analysis,freshClose:false};
            this.report('Ao vivo',analysis,bar,stamp);
            lastPaint=this.clock();
            lastClosed = closed.at(-1).epoch;
          } else if(cachedAnalysis&&this.clock()-lastPaint>=1000){
            // A forming candle is display-only. Never settle, journal or open on heartbeat.
            this.report('Ao vivo',cachedAnalysis,bar,stamp,true);
            lastPaint=this.clock();
          }
          this.stale = false;
        } else return;
        lastMessage = this.clock();
      } catch { halt('Dados inválidos · análise suspensa'); }
    };
  }
}
module.exports = {Feed, PAIRS, PERIODS, ENDPOINT, candle, insert, historySegment};
