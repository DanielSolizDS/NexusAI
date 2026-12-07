/* Adapted from TraderAssistant screener/scorer.py _sma50_filter, commit f3554c248e4c0de0f2c2c6808788d2182009728c.
MIT License

Copyright (c) 2026 Pavlo Lykhovyd

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
// Current selected timeframe instead of daily equities. Diagnostic only; does not affect decisions.
function trendContext(bars, direction) {
 if(bars.length<50||!['alta','baixa'].includes(direction))return {sma50:null,state:'Dados insuficientes'};
 const values=bars.slice(-50).map(b=>b.close),sma50=values.reduce((s,v)=>s+v,0)/50;
 const close=values.at(-1);
 const against=direction==='alta'?close<sma50:close>sma50;
 return {sma50,state:against?'Contrária à SMA 50':'Não contrária à SMA 50'};
}
module.exports={trendContext};
