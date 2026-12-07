'use strict';
// Single-use, short-lived permission for the exact window and renderer.
class CaptureGate {
 constructor(clock=Date.now){this.clock=clock;this.clear();}
 clear(){this.armed=null;}
 arm(id,name,owner){if(typeof id!=='string'||!/^window:\d+:\d+$/.test(id)||typeof name!=='string'||!name||!Number.isSafeInteger(owner))throw Error('Janela inválida');this.armed={id,name,owner,expires:this.clock()+30000};}
 valid(owner){return Boolean(this.armed&&this.armed.owner===owner&&this.clock()<this.armed.expires);}
 take(owner,gesture,video,audio){const a=this.armed;if(!this.valid(owner)||gesture!==true||video!==true||audio!==false){this.clear();return null;}this.clear();return a;}
}
module.exports={CaptureGate};
