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
// Connected components of saturated red/green pixels; candidate shapes only.
function visualCandidates(pixels,width,height){
 colorEvidence(pixels,width,height);
 const mask=new Uint8Array(width*height),seen=new Uint8Array(mask.length),queue=new Int32Array(mask.length);
 for(let j=0;j<mask.length;j++){const i=j*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(pixels[i+3]<200)continue;if(g>100&&g>r*1.4&&g>b*1.2)mask[j]=1;else if(r>100&&r>g*1.4&&r>b*1.2)mask[j]=2;}
 const out=[];
 for(let j=0;j<mask.length;j++){
  if(!mask[j]||seen[j])continue;
  let n=1,at=0,minX=j%width,maxX=minX,minY=Math.floor(j/width),maxY=minY;
  const color=mask[j];queue[0]=j;seen[j]=1;
  while(at<n){
   const k=queue[at++],x=k%width,y=Math.floor(k/width);
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   const next=[x>0?k-1:-1,x+1<width?k+1:-1,y>0?k-width:-1,y+1<height?k+width:-1];
   for(const q of next)if(q>=0&&!seen[q]&&mask[q]===color){seen[q]=1;queue[n++]=q;}
  }
  const w=maxX-minX+1,h=maxY-minY+1;
  if(n>=8&&w>=2&&w<=Math.max(3,width*.08)&&h>=3&&h<=height*.65&&n/(w*h)>=.16)out.push({x:minX,y:minY,w,h,pixels:n,color:color===1?'green':'red'});
  if(out.length>500)return [];
 }
 return out.sort((a,b)=>a.x-b.x);
}
// User-supplied anchors in image coordinates. Linear price scale only.
function calibratedY(top,bottom,price,height){
 if(!Number.isInteger(height)||height<2||![top?.y,top?.price,bottom?.y,bottom?.price,price].every(Number.isFinite)||top.y<0||bottom.y>=height||top.y>=bottom.y||top.price<=bottom.price||bottom.price<=0||price<bottom.price||price>top.price)throw Error('Calibração inválida ou preço fora da escala');
 return top.y+(top.price-price)*(bottom.y-top.y)/(top.price-bottom.price);
}
if(typeof module!=='undefined')module.exports={colorEvidence,visualCandidates,calibratedY};
