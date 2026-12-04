const fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8');
let js=html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)[1].trim();
js=js.slice(0,js.lastIndexOf('}'));
const mk=()=>new Proxy(function(){},{get:(t,k)=>k==='classList'?{add(){},remove(){},toggle(){}}:k==='style'?{}:k==='getContext'?()=>new Proxy({},{get:()=>()=>({addColorStop(){}})}):k==='querySelectorAll'?()=>[]:mk(),set:()=>true,apply:()=>mk()});
global.document={getElementById:()=>mk(),querySelectorAll:()=>[],addEventListener(){}};
global.window={addEventListener(){},devicePixelRatio:1};
global.ResizeObserver=class{observe(){}};global.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
global.requestAnimationFrame=()=>{};
const test=`
const results={};
for(const d of ['rookie','pro']){const fin=[];let stuck=0;
 for(let run=0;run<(+process.argv[3]||150);run++){diff=d;start();inp.push=true;pressT=2.7;let t=0;let bt=0;
  while(state!=='done'&&t<200){
   if(state==='race'){const[a,g]=aheadOf(P);
     if(d==='pro'){inp.push=P.tire>30|| (P.s>FIN-TL);}
     if(a&&g<22&&Math.abs(P.lane-P.lt)<0.05){bt+=1/60;const opts=[P.lt-1,P.lt+1].filter(L=>L>=0&&L<=2&&!sideHit(L));
       if(opts.length){let best=opts[0],bg=-1;for(const L of opts){let gg=1e9;for(const o of cars){if(o!==P&&Math.abs(o.lt-L)<0.5&&o.s>P.s)gg=Math.min(gg,o.s-P.s)}if(gg>bg){bg=gg;best=L}}shift(best-P.lt)}}
   }
   update(1/60);t+=1/60}
  fin.push(state==='done'?rank(P):11);stuck+=bt}
 const dist={};fin.forEach(f=>dist[f]=(dist[f]||0)+1);
 results[d]={avg:(fin.reduce((a,b)=>a+b,0)/fin.length).toFixed(2),wins:dist[1]||0,dist,blockedSec:(stuck/(+process.argv[3]||150)).toFixed(1)}}
console.log(JSON.stringify(results));
`;
eval(js+'\n'+test+'\n}');
