import {ACTIONS,LABELS,buildModel,evaluate,breakpoints,optimalValueSegments,csv} from './model.mjs';
const $=id=>document.getElementById(id);
const colors={disregard:'#ba4053',check:'#b77b05',comply:'#188267'};
let model,ppv=.5;
const fmt=(x,d=4)=>!Number.isFinite(x)?(x===Infinity?'∞':'—'):
  x!==0&&(Math.abs(x)<1e-5||Math.abs(x)>=1e6)?x.toExponential(3):
  Number(x.toFixed(d)).toLocaleString('en-US',{maximumFractionDigits:d});
const pct=x=>`${fmt(x*100,2)}%`;
const fraction=(top,bottom)=>`<span class="frac"><span>${top}</span><span>${bottom}</span></span>`;
const eq=(text,note='')=>`${note?`<span class="math-note">${note}</span>`:''}<div class="equation">${text}</div>`;
const equationRef=(number,detail='')=>`Applying Equation (${number})${detail?` (${detail})`:''}:`;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const signed=x=>x<0?`− ${fmt(-x)}`:`+ ${fmt(x)}`;
const linear=(slope,intercept)=>slope===0?fmt(intercept):`${slope===1?'':slope===-1?'−':fmt(slope)}P${intercept===0?'':` ${signed(intercept)}`}`;
const compactLinear=(slope,intercept)=>slope<0&&intercept>0?`${fmt(intercept)} − ${slope===-1?'':fmt(-slope)}P`:linear(slope,intercept);
const raw=()=>({...Object.fromEntries(new FormData($('parameters'))),mode:'probabilities'});

function render() {
  const input=raw();
  model=buildModel(input);
  renderPayoffRatio(input);
  for(const input of document.querySelectorAll('#parameters input')) input.removeAttribute('aria-invalid');
  $('errors').hidden=model.ok;
  $('result-content').hidden=!model.ok;
  $('invalid-results').hidden=model.ok;
  $('export-status').textContent='';
  if(!model.ok) {
    $('errors').innerHTML=`<strong>Please check:</strong><ul>${model.errors.map(e=>`<li>${esc(e.message)}</li>`).join('')}</ul>`;
    for(const err of model.errors) $(err.field)?.setAttribute('aria-invalid','true');
    return;
  }
  renderSteps();renderChart();
}

function renderPayoffRatio(input) {
  // Validate the outcome payoffs independently of AVI and its access cost.
  const m=buildModel({...input,mode:'perfect',cost:0}),F=fmt;
  $('payoff-ratio').hidden=!m.ok;
  $('payoff-ratio-calculation').innerHTML=m.ok?eq(`u = ${fraction('V<sub>hit</sub> + C<sub>Miss</sub>','V<sub>CR</sub> + C<sub>FA</sub>')} = ${fraction(`${F(m.hit)} + ${F(m.miss)}`,`${F(m.cr)} + ${F(m.fa)}`)} = ${F(m.u)}`):'';
}

function renderSteps() {
  const m=model,F=fmt;
  const positive=`max{${compactLinear(m.s*m.hit+m.f*m.fa,-m.f*m.fa)}, ${compactLinear(-m.f*m.cr-m.s*m.miss,m.f*m.cr)}}`;
  const negative=`max{${compactLinear((1-m.s)*m.hit+(1-m.f)*m.fa,-(1-m.f)*m.fa)}, ${compactLinear(-(1-m.f)*m.cr-(1-m.s)*m.miss,(1-m.f)*m.cr)}}`;
  $('ev-calculation').innerHTML=`<p>Let P = PPV, expressed from 0 to 1. The expected values of all three behaviors are calculated as follows:</p>${eq(`EV(comply | alert) = V<sub>hit</sub>P − C<sub>FA</sub>(1 − P) = ${F(m.hit)}P − ${F(m.fa)}(1 − P) = ${linear(m.hit+m.fa,-m.fa)}`,equationRef(1))}${eq(`EV(disregard | alert) = V<sub>CR</sub>(1 − P) − C<sub>Miss</sub>P = ${F(m.cr)}(1 − P) − ${F(m.miss)}P = ${linear(-m.cr-m.miss,m.cr)}`,equationRef(2))}${m.perfect?eq(`EV(cc | alert) = V<sub>hit</sub>P + V<sub>CR</sub>(1 − P) − C<sub>cc</sub> = ${F(m.hit)}P + ${F(m.cr)}(1 − P) − ${F(m.cost)} = ${linear(m.hit-m.cr,m.cr-m.cost)}`,equationRef(5)):eq(`EV(cc | alert) = ${positive} + ${negative} − ${F(m.cost)}`,equationRef(15,'expanded as Equation (25) in Appendix B'))}`;
  const lbName=m.perfect?'lb':'lb<sub>g</sub>', ubName=m.perfect?'ub':'ub<sub>g</sub>';
  const ubEq=m.perfect?`ub = 1 − ${fraction('C<sub>cc</sub>','V<sub>CR</sub> + C<sub>FA</sub>')} = 1 − ${fraction(F(m.cost),`${F(m.cr)} + ${F(m.fa)}`)} = ${F(m.ub)}`:
    `${ubName} = ${fraction(`1 − ${fraction('C<sub>cc</sub>','p(ex̄ | N)(V<sub>CR</sub> + C<sub>FA</sub>)')}`,'1 + wu')} = ${fraction(`1 − ${fraction(F(m.cost),`${F(1-m.f)} × (${F(m.cr)} + ${F(m.fa)})`)}`,`1 + ${F(m.w)} × ${F(m.u)}`)} = ${F(m.ub)}`;
  const lbEq=m.perfect?`lb = ${fraction('C<sub>cc</sub>','V<sub>hit</sub> + C<sub>Miss</sub>')} = ${fraction(F(m.cost),`${F(m.hit)} + ${F(m.miss)}`)} = ${F(m.lb)}`:
    m.f===0?`${lbName} = ${fraction('p(ex | N)(V<sub>CR</sub> + C<sub>FA</sub>) + C<sub>cc</sub>','p(ex | S)(V<sub>hit</sub> + C<sub>Miss</sub>) + p(ex | N)(V<sub>CR</sub> + C<sub>FA</sub>)')} = ${fraction(F(m.cost),`${F(m.s)} × ${F(m.A)}`)} = ${F(m.lb)}`:
    `${lbName} = ${fraction(`1 + ${fraction('C<sub>cc</sub>','p(ex | N)(V<sub>CR</sub> + C<sub>FA</sub>)')}`,'1 + vu')} = ${fraction(`1 + ${fraction(F(m.cost),`${F(m.f)} × (${F(m.cr)} + ${F(m.fa)})`)}`,`1 + ${F(m.v)} × ${F(m.u)}`)} = ${F(m.lb)}`;
  $('lower-bound-calculation').innerHTML=eq(lbEq,equationRef(m.perfect?7:17,!m.perfect&&m.f===0?'equivalent non-ratio form':''));
  $('upper-bound-calculation').innerHTML=eq(ubEq,equationRef(m.perfect?6:16));
  renderMaximumValue(m);
}

function renderMaximumValue(m) {
  const segments=optimalValueSegments(m);
  const rows=segments.map((segment,index)=>{
    const start=fmt(segment.start),end=fmt(segment.end);
    const condition=index===0?`0 ≤ P ≤ ${end}`:
      segments.length===3&&index===1?`${start} &lt; P &lt; ${end}`:
      `${start} ${segments.length===3?'≤':'&lt;'} P ≤ 1`;
    return `<div class="case-row"><span>${linear(segment.slope,segment.intercept)},</span><span>${condition}</span></div>`;
  }).join('');
  $('maximum-ev-calculation').innerHTML=`<div class="equation max-ev-equation"><span>Expected value =</span><span class="case-expression"><span class="case-brace" aria-hidden="true"><svg viewBox="0 0 16 100" preserveAspectRatio="none"><path d="M14 1 C5 1 5 10 5 20 V39 C5 47 2 49 1 50 C2 51 5 53 5 61 V80 C5 90 5 99 14 99" fill="none" stroke="currentColor" stroke-width="1.3"/></svg></span><span class="case-rows">${rows}</span></span></div>`;
}

function svgChart(m,width=760,exporting=false) {
  const W=Math.max(280,Math.round(width)),H=exporting?490:370;
  const L=56,R=18,T=exporting?76:30,B=exporting?104:60;
  const pw=W-L-R,ph=H-T-B,x=p=>L+p*pw;
  const pts=breakpoints(m);
  const values=pts.map(p=>evaluate(m,p).best);
  let lo=Math.min(...values),hi=Math.max(...values);
  let pad=(hi-lo)*.13||Math.max(m.scale*.1,1e-12);lo-=pad;hi+=pad;
  const y=v=>T+(hi-v)/(hi-lo)*ph;
  const font=`font-family="system-ui, -apple-system, sans-serif"`;
  let content=`<title>Expected value of responding after an alert</title><desc>Payoffs: hit ${m.hit}, correct rejection ${m.cr}, miss cost ${m.miss}, false-alarm cost ${m.fa}. Access cost ${m.cost}. Cue probabilities ${m.s} and ${m.f}. Lower bound ${m.lb}, upper bound ${m.ub}. Bold colored lines show the best attainable expected value. Red, yellow, and green shading indicate regions where blind disregard, cross-checking, and blind compliance are optimal, respectively.</desc><rect width="${W}" height="${H}" fill="white"/>`;
  if(exporting)content+=`<text x="${L}" y="25" font-size="19" font-weight="650" fill="#172c3c">Two-Threshold Responding Strategy</text><text x="${L}" y="47" font-size="12" fill="#526575">Hit = ${fmt(m.hit)} · CR = ${fmt(m.cr)} · Miss cost = ${fmt(m.miss)} · FA cost = ${fmt(m.fa)} · Access cost = ${fmt(m.cost)}</text><text x="${L}" y="65" font-size="12" fill="#526575">p(ex | S) = ${fmt(m.s)} · p(ex | N) = ${fmt(m.f)} · v = ${fmt(m.v)} · w = ${fmt(m.w)}</text>`;
  const regions=m.status==='interval'
    ? [[0,m.lb,'disregard'],[m.lb,m.ub,'check'],[m.ub,1,'comply']]
    : [[0,m.t,'disregard'],[m.t,1,'comply']];
  for(const [start,end,action] of regions) {
    if(end<=start)continue;
    content+=`<rect class="response-region" data-response="${action}" x="${x(start)}" y="${T}" width="${(end-start)*pw}" height="${ph}" fill="${action==='check'?'#f2d275':colors[action]}" opacity="${action==='check'?.17:.1}"/>`;
  }
  for(let i=0;i<=4;i++){
    const value=lo+(hi-lo)*i/4,yy=y(value);
    content+=`<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" stroke="#e7edf1"/><text x="${L-9}" y="${yy+4}" text-anchor="end" font-size="12" fill="#526575">${fmt(value,2)}</text>`;
  }
  const tickCount=W<420?4:5;
  for(let i=0;i<=tickCount;i++) {
    // Leave room for the selected PPV label instead of overlapping nearby ticks.
    if(!exporting&&Math.abs(x(i/tickCount)-x(ppv))<pct(ppv).length*4+20)continue;
    content+=`<text x="${x(i/tickCount)}" y="${H-B+22}" text-anchor="middle" font-size="12" fill="#526575">${Math.round(i/tickCount*100)}%</text>`;
  }
  content+=`<line x1="${L}" x2="${W-R}" y1="${H-B}" y2="${H-B}" stroke="#aab9c4"/><text x="${L+pw/2}" y="${H-B+47}" text-anchor="middle" font-size="13" fill="#394e5e">Automation PPV</text><text transform="translate(15 ${T+ph/2}) rotate(-90)" text-anchor="middle" font-size="13" fill="#394e5e">Expected value</text>`;
  for(let i=0;i<pts.length-1;i++) {
    const p0=pts[i],p1=pts[i+1],e=evaluate(m,(p0+p1)/2);
    // When access is free, show the blind response in a tie outside the strict interval.
    const k=e.winners.length>1?(e.winners.find(k=>k!=='check')||'check'):e.winners[0];
    content+=`<path d="M${x(p0)} ${y(evaluate(m,p0).ev[k])} L${x(p1)} ${y(evaluate(m,p1).ev[k])}" fill="none" stroke="${colors[k]}" stroke-width="4.5" stroke-linecap="round"/>`;
  }
  if(m.status==='interval') {
    for(const [p,label] of [[m.lb,'lb'],[m.ub,'ub']])content+=`<line x1="${x(p)}" x2="${x(p)}" y1="${T}" y2="${H-B}" stroke="#bd9a43" stroke-width="1" opacity=".45"/>`;
    if((m.ub-m.lb)*pw>90){for(const [p,label] of [[m.lb,'lb'],[m.ub,'ub']])content+=`<text x="${x(p)}" y="${T-10}" text-anchor="middle" font-size="12" fill="#876215">${label} ${pct(p)}</text>`;}
  }
  if(!exporting) {
    const e=evaluate(m,ppv),px=x(ppv),py=y(e.best);
    const evLabel=`EV = ${fmt(e.best)}`;
    const labelOnLeft=px+12+evLabel.length*8>W-R;
    const evX=labelOnLeft?px-12:px+12, evY=Math.max(T+16,py-14);
    const ppvHalfWidth=pct(ppv).length*4.5+4;
    const ppvX=Math.max(ppvHalfWidth+4,Math.min(W-ppvHalfWidth-4,px));
    content+=`<line x1="${px}" x2="${px}" y1="${T}" y2="${H-B}" stroke="#333" stroke-width="1" opacity=".35"/><line x1="${px}" x2="${px}" y1="${H-B}" y2="${H-B+6}" stroke="#222" stroke-width="1.5"/><text class="selected-ppv-label" x="${ppvX}" y="${H-B+22}" text-anchor="middle" font-size="14" font-weight="700" fill="#111">${pct(ppv)}</text><circle cx="${px}" cy="${py}" r="5.5" fill="#111" stroke="white" stroke-width="2"><title>PPV ${pct(ppv)}; expected value ${fmt(e.best)}</title></circle><text class="selected-ev-label" x="${evX}" y="${evY}" text-anchor="${labelOnLeft?'end':'start'}" font-size="14" font-weight="600" fill="#111" stroke="white" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${evLabel}</text>`;
  }
  if(exporting){
    ACTIONS.forEach((k,i)=>{const xx=L+i*(pw/3);content+=`<line x1="${xx}" x2="${xx+22}" y1="${H-32}" y2="${H-32}" stroke="${colors[k]}" stroke-width="4"/><text x="${xx+30}" y="${H-28}" font-size="12" fill="#394e5e">${LABELS[k]}</text>`;});
    content+=`<text x="${L}" y="${H-8}" font-size="11" fill="#526575">Bold: best attainable expected value. Boundary ties apply; zero-cost checks can also tie outside the interval.</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" ${font}>${content}</svg>`;
}
function renderChart(){
  if(!model?.ok)return;
  $('chart').innerHTML=svgChart(model,$('chart').clientWidth||700);
  $('ppv').setAttribute('aria-valuetext',`${pct(ppv)} PPV; expected value ${fmt(evaluate(model,ppv).best)}`);
}
function download(content,type,name){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  $('export-status').textContent=`Prepared ${name} for download.`;
}

$('parameters').addEventListener('submit',e=>e.preventDefault());
$('parameters').addEventListener('input',render);
$('ppv').addEventListener('input',()=>{ppv=Number($('ppv').value)/100;renderChart();});
$('export-svg').addEventListener('click',()=>{if(model?.ok)download(svgChart(model,900,true),'image/svg+xml','two-threshold-strategy.svg');});
$('export-csv').addEventListener('click',()=>{if(model?.ok)download(csv(model),'text/csv;charset=utf-8','two-threshold-expected-values.csv');});
render();
new ResizeObserver(renderChart).observe($('chart'));

// Presentation-only additions; all results come from the existing model.
function renderCompactSummary() {
  if (!model.ok) return;
  $('compact-lb').textContent = fmt(model.lb);
  $('compact-ub').textContent = fmt(model.ub);
  $('compact-ratios').textContent = `With these inputs: v = ${fmt(model.v)}; w = ${fmt(model.w)}.`;
  const note = $('compact-interval-note');
  note.hidden = model.status === 'interval';
  note.textContent = model.status === 'touch'
    ? 'The bounds coincide. Cross-checking ties with both blind responses at this PPV; there is no interval where it is strictly better.'
    : 'No cross-checking interval: the lower bound exceeds the upper bound. The better blind response is optimal.';
}
$('parameters').addEventListener('input', renderCompactSummary);
renderCompactSummary();

