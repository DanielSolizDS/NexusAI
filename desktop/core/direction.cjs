'use strict';
// Experimental closed-bar hypothesis shared by paper execution and manual display.
function direction(a){if(!a||!Number.isFinite(a.close)||!Number.isSafeInteger(a.epoch))return 'WAIT';if(a.pattern==='Engolfo de alta'&&a.trend==='alta')return 'CALL';if(a.pattern==='Engolfo de baixa'&&a.trend==='baixa')return 'PUT';return 'WAIT';}
module.exports={direction};
