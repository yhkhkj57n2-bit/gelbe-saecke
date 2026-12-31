// node drucken.js datei.html ausgabe.pdf [vorschau-präfix]
const { chromium } = require('playwright');
(async()=>{ const [,, inp, pdf, png]=process.argv; const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1123,height:1588},deviceScaleFactor:2});
 await p.goto('file://'+require('path').resolve(inp)); await p.evaluate(()=>document.fonts.ready);
 await p.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
 if(png){ const s=await p.$$('svg'); for(let i=0;i<s.length;i++) await s[i].screenshot({path:`${png}_${i+1}.png`}); }
 await b.close(); })();
