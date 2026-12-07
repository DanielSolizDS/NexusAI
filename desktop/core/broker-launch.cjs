'use strict';
// Only fixed, reviewed destinations. No browser cookies, tokens or credentials.
const IQ_URL='https://iqoption.com/pt';
async function openBroker(id,openExternal){if(id!=='iqoption')throw Error('Corretora indisponível');await openExternal(IQ_URL);return {opened:true,authenticated:false};}
module.exports={openBroker};
