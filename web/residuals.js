// Forecast lab extension. The parent calls this after updating the market and model.
function addEVResiduals(){
 const root=$('residualviz');
 if(!root)return;
 if(!root.evrRefresh){
  const panel=new Map();
  for(const row of D.predictions){
   if(row.actual==null)continue;
   if(!panel.has(row.code))panel.set(row.code,[]);
   panel.get(row.code).push(row);
  }
  for(const rows of panel.values())rows.sort((a,b)=>a.year-b.year);
  const testYears=panel.values().next().value.map(row=>row.year);
  const header='<span>Market</span>'+testYears.map(y=>'<span>'+y+'</span>').join('');
  root.innerHTML=`
   <div class="evr-toolbar">
    <div><h3>Forecast errors by market</h3>
    <p class="hint">Forecast minus observed share in percentage points (pp). The Test scores filter above leaves all ${panel.size} markets in this view.</p></div>
    <div class="evr-controls">
     <label>Forecast model<select id="evr-model">${Object.entries(model).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
     <label>Sort markets by<select id="evr-order">
      <option value="mae">Largest MAE</option><option value="latest">Largest 2025 miss</option><option value="name">Name A–Z</option>
     </select></label>
    </div>
   </div>
   <div class="evr-key">
    <div><strong>Too low −</strong><span class="evr-scale" aria-hidden="true">${[-3,-2,-1,0,1,2,3].map(t=>`<i data-evr-tone="${t}"></i>`).join('')}</span><strong>+ Too high</strong></div>
    <span>Shading deepens at 1, 5 and 15 pp.</span>
   </div>
   <div class="evr-inspect">
    <div><strong id="evr-selected"></strong><span id="evr-stat"></span></div>
    <button type="button" id="evr-jump">View forecast ↑</button>
   </div>
   <div class="evr-window">
    <div class="evr-head" aria-hidden="true">${[1,2,3].map(()=>`<div class="evr-grid">${header}</div>`).join('')}</div>
    <div id="evr-rows" role="group" aria-label="Forecast errors, all markets" aria-describedby="evr-guide"></div>
   </div>
   <p id="evr-guide" class="hint">Select a market to update its forecast above. Use ↑ ↓ to browse markets, ← → to inspect years and Enter to select.</p>`;

  const view=$('evr-rows'), method=$('evr-model'), order=$('evr-order');
  let current='', sorted='', selected=null, tabstop=null, buttons=[];
  // Consistent thresholds across models. Preserve the sign of very small misses.
  const pp=v=>(v<0?'−':v>0?'+':'')+Math.abs(v).toFixed(v!==0&&Math.abs(v)<.005?3:2);
  const tone=v=>Math.sign(v)*[1,5,15].filter(c=>Math.abs(v)>=c).length;
  const data=new Map();
  function render(key){
   const entries=[];
   for(const [code,records] of panel){
    const errors=records.map(r=>r[key]-r.actual);
    const mae=errors.reduce((sum,e)=>sum+Math.abs(e),0)/errors.length;
    const market={code,records,errors,mae,name:nameOf(code),latest:Math.abs(errors.at(-1))};
    data.set(code,market);
    entries.push(market);
   }
   entries.sort((a,b)=>(order.value==='name'?0:b[order.value]-a[order.value])||a.name.localeCompare(b.name));
   view.innerHTML=entries.map(({code,records,errors,mae,name})=>{
    const cells=records.map((r,i)=>{
     const delta=pp(errors[i]);
     const tipText=`${name} · ${r.year} · Observed ${fixed(r.actual)}%, forecast ${fixed(r[key])}%, error ${delta} pp`;
     return `<span data-evr-tone="${tone(errors[i])}" data-tip="${tipText}">${delta}</span>`;
    }).join('');
    const detail=records.map((r,i)=>r.year+' '+pp(errors[i])+' pp').join(', ');
    return `<button class="evr-grid evr-market" type="button" data-evr-code="${code}" tabindex="-1" aria-pressed="false" aria-label="${name}, ${detail}, MAE ${fixed(mae)} pp"><span>${name}</span>${cells}</button>`;
   }).join('');
   buttons=Array.from(view.children);
   selected=null;
   tabstop=null;
   current=key;
   sorted=order.value;
   view.parentElement.scrollTop=0;
  }
  function tabTo(button){
   if(tabstop)tabstop.tabIndex=-1;
   tabstop=button;
   tabstop.tabIndex=0;
  }
  // Scope-only changes leave all 147 cells and the user's scroll position intact.
  root.evrRefresh=()=>{
   const key=$('method').value, code=$('experiment').value;
   method.value=key;
   if(current!==key||sorted!==order.value)render(key);
   if(selected?.dataset.evrCode===code)return;
   if(selected)selected.setAttribute('aria-pressed','false');
   selected=buttons.find(btn=>btn.dataset.evrCode===code);
   selected.setAttribute('aria-pressed','true');
   tabTo(selected);
   const r=data.get(code);
   $('evr-selected').textContent=r.name;
   $('evr-stat').textContent='Three-year MAE '+fixed(r.mae)+' pp';
  };
  method.onchange=()=>{$('method').value=method.value;lab()};
  order.onchange=root.evrRefresh;
  $('reset').addEventListener('click',()=>{order.value='mae';root.evrRefresh()});
  $('evr-jump').onclick=()=>{
   hide();
   $('method').focus({preventScroll:true});
   $('trialname').closest('article').scrollIntoView({block:'start'});
  };
  view.onclick=e=>{
   const row=e.target.closest('[data-evr-code]');
   if(row){$('experiment').value=row.dataset.evrCode;lab()}
  };
  let yearCell=null;
  function clearCell(){
   if(yearCell){yearCell.classList.remove('evr-inspected');yearCell=null;hide()}
  }
  view.onpointermove=clearCell;
  view.onkeydown=e=>{
   const i=buttons.indexOf(e.target);
   if(i<0)return;
   if(e.key==='Escape'){clearCell();return}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    const cells=Array.from(e.target.querySelectorAll('[data-tip]'));
    const step=e.key==='ArrowRight'?1:-1;
    const j=yearCell?cells.indexOf(yearCell)+step:(step===1?0:cells.length-1);
    clearCell();
    yearCell=cells[(j+cells.length)%cells.length];
    yearCell.classList.add('evr-inspected');
    const pos=yearCell.getBoundingClientRect();
    tip({clientX:pos.left,clientY:pos.bottom-10},yearCell.dataset.tip);
    return;
   }
   const next={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:buttons.length-1}[e.key];
   if(next==null)return;
   e.preventDefault();
   hide();
   const btn=buttons[Math.max(0,Math.min(buttons.length-1,next))];
   tabTo(btn);
   btn.focus();
  };
  view.addEventListener('focusout',e=>{
   clearCell();
   if(!view.contains(e.relatedTarget))tabTo(selected);
  });
 }
 root.evrRefresh();
}
