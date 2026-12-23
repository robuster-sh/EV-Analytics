const $=id=>document.getElementById(id);
const D=JSON.parse($('snapshot').textContent), markets=D.markets, W='OWID_WRL';
const years=Array.from({length:16},(_,i)=>2010+i);
const codes=Object.keys(markets).filter(c=>c!==W).sort((a,b)=>nameOf(a).localeCompare(nameOf(b)));
const model={flat:'Carry-forward',linear:'Linear',logistic:'Logistic',forest:'Random forest'};
const palette=['#007d6b','#6153b5','#c06024','#1e5791'], ns=Object.keys(model);
const info={share:['EV sales share','EV share of new car sales',[1,5,15,30,50]],sales:['EV sales','new electric cars',[1000,10000,50000,200000,1000000]],points:['Public charging points','reported public points',[500,2000,10000,50000,200000]]};
const tones=['#d2efe3','#9adfbd','#5ec5a2','#259f87','#087365','#0d4244'];
const fixed=(x,d=2)=>x==null?'—':x.toFixed(d), signed=x=>(x>0?'+':'')+fixed(x);
const short=x=>x>=1e6?+(x/1e6).toFixed(2)+'M':x>=1e3?+(x/1e3).toFixed(2)+'k':String(+x.toPrecision(4));
const fmt=(x,m='share')=>x==null?'—':short(x)+(m==='share'?'%':'');
const val=(c,y,m='share')=>markets[c].rows[y]?.[m]??null;
function nameOf(c){return markets[c].name}
function options(ids){return ids.map(c=>`<option value="${c}">${nameOf(c)}</option>`).join('')}
function table(head,body){return `<table><thead><tr>${head.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${body.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table>`}
function legend(labels,cls='legend'){return `<div class="${cls}">${labels.map(([txt,col])=>`<span class="leg"><i style="background:${col}"></i>${txt}</span>`).join('')}</div>`}
function bar(x,c=palette[0]){return `<span class="bar"><i style="width:${x}%;background:${c}"></i></span>`}
function tip(e,t){const b=$('tip');b.textContent=t;b.hidden=false;b.style.left=Math.max(5,Math.min(innerWidth-b.offsetWidth-9,e.clientX+14))+'px';b.style.top=Math.max(5,Math.min(innerHeight-b.offsetHeight-9,e.clientY+15))+'px'}
function hide(){$('tip').hidden=true}
document.addEventListener('pointermove',e=>{const t=e.target.closest('[data-tip]');if(t)tip(e,t.dataset.tip);else hide()});
document.addEventListener('pointerout',e=>{if(e.target.closest('[data-tip]'))hide()});
window.addEventListener('scroll',hide);
// A null breaks the path. Points are never interpolated over missing years.
function line(yr,series,metric='share',focus=null,width=465,height=244){
 const L=53,R=23,T=15,B=31,bot=height-B;
 const hi=Math.max(...series.flatMap(s=>s.values).filter(x=>x!=null),0.01);
 const unit=10**Math.floor(Math.log10(hi/4));
 const step=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*unit*4>=hi)*unit;
 const upper=metric==='share'?Math.min(100,step*4):step*4;
 const X=i=>L+(width-L-R)*i/(yr.length-1),Y=v=>bot-(bot-T)*v/upper;
 let g=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${info[metric][0]} from ${yr[0]} to ${yr.at(-1)}">`;
 for(let i=0;i<=4;i++){const v=upper*i/4;g+=`<path d="M${L} ${Y(v)} H${width-R}" stroke="#dce4e1"/><text x="${L-7}" y="${Y(v)+4}" text-anchor="end">${fmt(v,metric)}</text>`}
 const dx=X(1)-X(0),every=Math.ceil(44/dx);
 yr.forEach((y,i)=>{
  if(i===yr.length-1 || i%every===0 && (yr.length-1-i)*dx>=42)g+=`<text x="${X(i)}" y="${height-7}" text-anchor="middle">${y}</text>`;
  if(y===focus)g+=`<path d="M${X(i)} ${T} V${bot}" stroke="#788c8a" stroke-dasharray="4 3"/>`;
 });
 for(const s of series){
  let path='',dots='';
  s.values.forEach((v,i)=>{if(v==null)return;
   path+=(s.values[i-1]==null?'M':'L')+X(i)+' '+Y(v)+' ';
   dots+=`<circle cx="${X(i)}" cy="${Y(v)}" r="${yr[i]===focus?5:3}" fill="${s.color}" stroke="white" stroke-width="1"/>`});
  g+=`<path fill="none" stroke="${s.color}" stroke-width="2.8" stroke-linejoin="round" d="${path}" ${s.dashed?'stroke-dasharray="6 4"':''}/>${dots}`;
 }
 yr.forEach((y,i)=>{const msg=[y,...series.map(s=>s.name+' '+fmt(s.values[i],metric))].join(' · ');
  g+=`<rect x="${X(i)-dx/2}" y="${T}" width="${dx}" height="${bot-T}" fill="transparent" data-year="${y}" data-tip="${msg}"><title>${msg}</title></rect>`});
 return legend(series.map(s=>[s.name,s.color]))+g+'</svg>';
}
let interval,cluster=2;
function stop(){clearInterval(interval);interval=null;$('play').textContent='▶';$('play').setAttribute('aria-label','Play timeline')}
function switchTo(id){stop();hide();document.querySelectorAll('main>section').forEach(el=>el.hidden=el.id!==id);document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===id));window.scrollTo(0,0)}
function choose(c){if($('peer').value===c)$('peer').value=$('market').value;$('market').value=c;atlas();switchTo('atlas')}
function atlas(){
 const c=$('market').value,y=+$('year').value,m=$('metric').value;
 if(c===$('peer').value)$('peer').value=c===W?'CHN':W;
 const peer=$('peer').value;
 $('yearlabel').textContent=y;
 $('metrics').innerHTML=`<div><small>${y} snapshot</small><strong>${nameOf(c)}</strong><span>${y===2010?'First year shown':'Change from '+(y-1)}</span></div>`+Object.keys(info).map(k=>{
  const a=val(c,y,k),b=val(c,y-1,k);
  const delta=a==null?'Not reported':b==null?'No prior value':k==='share'?signed(a-b)+' pp':b?signed((a/b-1)*100)+'%':'No growth rate';
  return `<button class="metricChoice" aria-pressed="${m===k}" data-metric="${k}" title="Show ${info[k][0]} on the map and chart"><span>${info[k][0]}</span><strong>${fmt(a,k)}</strong><small>${delta}</small>${historyMark(c,k,y)}</button>`}).join('');
 const [,desc,bounds]=info[m],list=codes.filter(k=>val(k,y,m)!=null).sort((a,b)=>val(b,y,m)-val(a,y,m));
 const color=v=>v==null?'#e5e9e9':tones[bounds.filter(b=>v>=b).length];
 $('maptitle').textContent='World map · '+y;
 const shapes=[...D.shapes].sort((a,b)=>Number(a.id===c)-Number(b.id===c));
 $('map').innerHTML=`<svg viewBox="0 0 1000 460" role="img" aria-label="World map by ${desc}, ${y}">`+shapes.map(s=>{
  const on=codes.includes(s.id), v=on?val(s.id,y,m):null;
  const label=(on?nameOf(s.id):s.name)+' · '+(v==null?'No data':fmt(v,m));
  return `<path d="${s.d}" class="${s.id===c?'selected':''}" ${on?'data-id="'+s.id+'"':''} data-tip="${label}" fill="${color(v)}"/>`}).join('')+'</svg>';
 updateMapDetail();
 $('key').innerHTML=legend([['No data','#e5e9e9'],['<'+fmt(bounds[0],m),tones[0]],...bounds.map((v,i)=>[fmt(v,m)+'+',tones[i+1]])],'key');
 $('coverage').textContent=`${list.length} markets worldwide report ${desc} in ${y}. `+(m==='points'?'Reported speed categories are summed. One point can charge one vehicle at a time.':'Grey indicates unavailable observations.');
 $('trendtitle').textContent=info[m][0]+' over time';
 $('trend').innerHTML=line(years,[c,peer].map((k,i)=>({name:nameOf(k),values:years.map(t=>val(k,t,m)),color:palette[i]})),m,y);
 const a=val(c,y,m),b=val(peer,y,m);
 $('comparison').innerHTML=table(['Market',y===2010?'Prior':String(y-1),String(y)],[c,peer].map(k=>[nameOf(k),fmt(val(k,y-1,m),m),fmt(val(k,y,m),m)]))+
 `<div class="note">${a==null||b==null?'The comparison needs two reported values. Change the year or the market.':nameOf(c)+' minus '+nameOf(peer)+' in '+y+'<br><b>'+(m==='share'?signed(a-b)+' percentage points':(a-b).toLocaleString('en-US')+' '+desc)+'</b>'}</div>`;
 $('ranktitle').textContent=`Leading markets by ${info[m][0].replace("Public","public")} · ${y}`;
 $('ranking').innerHTML=list.slice(0,10).map((k,i)=>`<button data-open="${k}"><span>${i+1}. ${nameOf(k)}</span>${bar(100*val(k,y,m)/val(list[0],y,m))}<span class="num">${fmt(val(k,y,m),m)}</span></button>`).join('');
}
function groups(){
 const t=years.slice(-6);
 $('centers').innerHTML=line(t,D.centers.map((r,i)=>({name:'Group '+r.cluster,color:palette[i],values:t.map(y=>r['y'+y])})), 'share',null,500,245);
 $('groupcards').innerHTML=D.centers.map((r,i)=>`<button class="groupbtn" data-group="${r.cluster}" aria-pressed="${r.cluster===cluster}"><span style="color:${palette[i]}">Group ${r.cluster}</span><span>${r.n} markets</span><span>${fixed(r.y2025,1)}%</span></button>`).join('');
 $('members').innerHTML='<p class="hint">Group '+cluster+' · Select a market to see its history. Values above are 2025 means.</p>'+D.clusters.filter(r=>r.cluster===cluster).sort((a,b)=>a.name.localeCompare(b.name)).map(r=>`<button data-open="${r.code}">${r.name}</button>`).join('');
 groupSpread(cluster);
 $('sensitivity').innerHTML=table(['Groups','Silhouette','Mean adjusted Rand'],D.sensitivity.map(r=>[r.k,fixed(r.silhouette,3),fixed(r.ari,3)]))+'<p class="hint">Silhouette measures separation. The adjusted Rand index checks agreement across 20 different initializations against a 50-start reference. Higher values indicate clearer separation or greater stability, respectively.</p>';
}
function lab(){
 const code=$('experiment').value,k=$('method').value,scope=$('scope').value;
 const p=D.predictions.filter(r=>r.code===code),yearsTest=years.slice(-9);
 $('trialname').textContent=nameOf(code);
 $('testplot').innerHTML=line(yearsTest,[{name:'Observed',values:yearsTest.map(y=>val(code,y)),color:palette[0]},{name:model[k]+' forecast',color:palette[1],values:yearsTest.map(y=>y<2022?null:y===2022?val(code,2022):p.find(r=>r.year===y)[k]),dashed:true}],'share',2022,510,209);
 $('trial').innerHTML=table(['Test year','Observed','Forecast','Error (pp)'],p.slice(0,3).map(r=>[r.year,fmt(r.actual),fixed(r[k])+'%',signed(r[k]-r.actual)]));
 const scores=scope==='omit'?D.leave_one_out.filter(r=>r.excluded===code):D.scores.filter(r=>r.scope===(scope==='active'?code:scope));
 const best=field=>Math.min(...scores.map(s=>s[field]));
 const win=(r,f)=>r[f]===best(f)?'<b class="accent">'+fixed(r[f])+'</b>':fixed(r[f]);
 $('scoreboard').innerHTML='<p>'+scores[0].n+' market-years · '+(scope==='omit'?'excluding '+nameOf(code):scope==='active'?nameOf(code):'all 49 markets')+'</p>'+table(['Model','MAE','RMSE',...(scope==='omit'?[]:['Bias'])],scores.map(r=>[model[r.model],win(r,'mae'),win(r,'rmse'),...(scope==='omit'?[]:[signed(r.bias)])]))+
 '<p class="hint">All errors in percentage points (pp). Lower MAE and RMSE are better. Positive bias means overprediction. The highlighted values are column minima.</p>'+
 '<div class="note"><b>Full-panel uncertainty</b><br>Linear minus carry-forward MAE was −0.88 pp. Its 95% market bootstrap interval [−2.48, +0.82] crosses zero. The order may depend on which markets are included.</div>';
 addEVResiduals();
 $('nextlabel').textContent=nameOf(code)+' · 2026 scenarios';
 $('next').innerHTML=ns.map((key,i)=>`<div class="barrow"><span>${model[key]}</span>${bar(p[3][key],palette[i])}<span class="num">${fixed(p[3][key])}%</span></div>`).join('');
}
function download(key){
 const c=$('market').value,peer=$('peer').value,y=+$('year').value,m=$('metric').value;
 let rows=key==='predictions'?D.predictions.filter(r=>r.code===$('experiment').value):key==='clusters'?D.clusters:key==='history'?[c,peer].flatMap(id=>years.map(year=>({market:nameOf(id),year,[m]:val(id,year,m)}))):codes.filter(id=>val(id,y,m)!=null).sort((a,b)=>val(b,y,m)-val(a,y,m)).slice(0,10).map(id=>({market:nameOf(id),year:y,[m]:val(id,y,m)}));
 const keys=Object.keys(rows[0]),csv=[keys.join(','),...rows.map(r=>keys.map(k=>r[k]??'').join(','))].join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.download='EV-'+key+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),500);
}
for(const id of ['market','peer'])$(id).innerHTML=options([W,...codes]);
$('experiment').innerHTML=options(codes.filter(c=>D.predictions.some(r=>r.code===c)));
$('method').innerHTML=ns.map(k=>`<option value="${k}">${model[k]}</option>`).join('');
function init(){
 $('region').value='globe';
 $('market').value='CHN';$('peer').value=W;$('year').value=2025;$('metric').value='share';cluster=2;
 $('method').value='linear';$('experiment').value='ISL';$('scope').value='all';
 atlas();groups();lab();switchTo('atlas');
}
$('reset').onclick=init;
for(const id of ['year','market','peer','metric'])$(id).oninput=()=>{stop();if(id==='peer'&&$('peer').value===$('market').value)$('market').value=$('peer').value===W?'CHN':W;atlas()};
for(const id of ['experiment','method','scope'])$(id).onchange=lab;
$('play').onclick=()=>{if(interval){stop();return}
 if(+$('year').value===2025)$('year').value=2010;atlas();$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Pause timeline');
 interval=setInterval(()=>{$('year').value=+$('year').value+1;atlas();if(+$('year').value===2025)stop()},900)};
$('iceland').onclick=()=>{$('experiment').value='ISL';$('method').value='linear';$('scope').value='omit';lab();switchTo('lab')};
document.addEventListener('click',e=>{
 const t=e.target.closest('button,[data-id]');if(!t)return;
 const a=t.dataset;if(a.tab)switchTo(a.tab);if(a.open||a.id){if(t.closest('#members,#spread')){$('region').value='globe';$('peer').value=W;$('metric').value='share';$('year').value=2025}choose(a.open||a.id)};
 if(a.group){cluster=+a.group;groups()}if(a.export)download(a.export);
});
atlasExplorer();
init();
$('paper1').innerHTML=line(years.slice(-9),['CHN','DEU','USA',W].map((c,i)=>({name:nameOf(c),values:years.slice(-9).map(y=>val(c,y)),color:palette[i]})),'share',null,650,201);
$('paper2').innerHTML=table(['Model','2023 MAE','2024 MAE','2025 MAE','Pooled MAE','RMSE','Bias'],ns.map(k=>{const rows=D.scores.filter(r=>r.model===k);const get=q=>rows.find(r=>r.scope===q);return [model[k],...['2023','2024','2025','all'].map(q=>fixed(get(q).mae)),fixed(get('all').rmse),signed(get('all').bias)]}));
$('paper3').innerHTML=line(years.slice(-9),[{name:'Iceland · observed',values:years.slice(-9).map(y=>val('ISL',y)),color:palette[0]},...['linear','flat'].map((key,i)=>({name:model[key],color:palette[i+1],dashed:true,values:[null,null,null,null,null,69,...D.predictions.filter(r=>r.code==='ISL'&&r.actual!=null).map(r=>r[key])]}))],'share',2022,650,174);
