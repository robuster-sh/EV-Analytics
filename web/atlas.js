'use strict';
// Each thumbnail uses the same calendar range. Gaps remain unconnected.
function historyMark(code, metric, selectedYear) {
  const data = years.map(y => val(code, y, metric));
  if (data.every(x => x == null)) return '';
  const max = Math.max(1e-9, ...data.filter(x => x != null));
  const X = i => 4 + i * 6, Y = x => 32 - 27 * x / max;
  const path = data.map((v,i) => v == null ? '' :
    (data[i-1] == null ? 'M' : 'L') + X(i) + ' ' + Y(v)).join(' ');
  const index = years.indexOf(selectedYear), x = X(index);
  return `<svg class="history" aria-hidden="true" viewBox="0 0 98 38">
    <path d="M4 33H94" stroke="#ffffff45"/>
    <path d="${path}" fill="none" stroke="#8ee0cc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path stroke="#ffffff60" d="M${x} 3V34"/>
    ${data[index]==null?'':`<circle cx="${x}" cy="${Y(data[index])}" r="3.2" fill="#d3ff87"/>`}
    </svg>`;
}
function updateMapDetail() {
  const area = $('region').value;
  const regionBoxes = {
    globe: '0 0 1000 460', europe: '386 12 274 126.04',
    asia: '570 61 409 188.14', north: '26 0 479 220.34',
    south: '120 194 562 258.52', oceania:'646 260 354 162.84'
  };
  const svg = $('map').querySelector('svg');
  svg.setAttribute('viewBox', regionBoxes[area]);
  svg.dataset.zoom = area;
  $('maptitle').textContent = (area==='globe' ? 'World map' : $('region').selectedOptions[0].text) + ' · '+$('year').value;
}
function atlasExplorer(){
  $('region').onchange=updateMapDetail;
  $('trend').addEventListener('click', e=>{
    const target=e.target.closest('[data-year]');
    if(target){
      stop(); hide(); $('year').value=target.dataset.year; atlas();
    }
  });
  $('metrics').addEventListener('click',e=>{
    const target=e.target.closest('[data-metric]');
    if(!target)return;
    stop();
    $('metric').value=target.dataset.metric;
    atlas();
    document.querySelector('[data-metric="'+target.dataset.metric+'"]').focus({preventScroll:true});
  });
}
function groupSpread(group) {
  const members=D.clusters.filter(t=>t.cluster===group)
    .sort((a,b)=>val(b.code,2025)-val(a.code,2025));
  const ys=years.slice(-6), c=palette[group-1];
  const card=record=>{
    const id=record.code, values=ys.map(y=>val(id,y));
    const p=values.map((v,i)=>(i?'L':'M')+(i*33+5)+' '+(70-0.64*v)).join(' ');
    const meanPath=ys.map((y,i)=>(i?'L':'M')+(i*33+5)+' '+(70-0.64*D.centers[group-1]['y'+y])).join(' ');
    return `<button class="smallPath" data-open="${id}" aria-label="${record.name}, sales share ${fmt(values[0])} in 2020 to ${fmt(values.at(-1))} in 2025. View in atlas.">
      <span>${record.name}<b>${fmt(values.at(-1))}</b></span>
      <svg viewBox="0 0 175 76" aria-hidden="true"><path d="M5 6H170M5 38H170M5 70H170" stroke="#dfe9e5"/>
      <path d="${meanPath}" fill="none" stroke="#768985" stroke-width="1.5" stroke-dasharray="4 3"/>
      <path d="${p}" fill="none" stroke="${c}" stroke-width="2.7" stroke-linejoin="round"/>
      <circle cx="170" cy="${70-.64*values.at(-1)}" r="3.4" fill="${c}"/></svg>
      <span class="pathYears">2020<span>2025</span></span></button>`
  };
  $('spread').innerHTML=`<div class="row"><h3>Within group ${group}</h3><span class="hint">${members.length} markets · 2020–2025</span></div>
    <p class="hint">Each chart uses 0–100% of new sales. The dashed line marks the group mean. Select a chart to compare that market with the world.</p>
    <div class="pathGrid">${members.map(card).join('')}</div>`;
}
