'use strict';
window.nexus.onVisual(r=>{document.body.classList.toggle('offline',!r.ok);document.getElementById('visualStatus').textContent=r.ok?'Tendência visual '+r.trend+' · '+r.count+' candidatos':'Leitura insuficiente · sem marcações';});
