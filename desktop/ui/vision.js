'use strict';
// Local, heuristic visual inspection. No OCR, no quotes, no trade decisions.
function colorEvidence(pixels,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>2000000||pixels.length!==width*height*4)throw Error('Imagem inválida');
 let green=0,red=0;
 for(let i=0;i<pixels.length;i+=4){
  const [r,g,b,a]=[pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]];
  if(a<200)continue;
  if(g>100&&g>r*1.4&&g>b*1.2)green++;
  if(r>100&&r>g*1.4&&r>b*1.2)red++;
 }
 return {green,red};
}
if(typeof module!=='undefined')module.exports={colorEvidence};
