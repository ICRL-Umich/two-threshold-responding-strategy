/** Dual-threshold benchmark. All EVs are conditional on an alert.
 * No manuscript files, participant data, or remote services are used.
 */
export const DEFAULTS = Object.freeze({hit:1, cr:1, miss:1, fa:1, cost:0.5,
  mode:'ratios', v:9, w:1/9, s:0.9, f:0.1});
export const ACTIONS = ['disregard', 'check', 'comply'];
export const LABELS = {disregard:'Blind disregard', check:'Cross-check', comply:'Blind compliance'};
const EPS = 64 * Number.EPSILON;

export function buildModel(input) {
  const errors = [];
  const n = key => {
    const raw=input[key];
    if(raw===null || raw===undefined || String(raw).trim()==='') return NaN;
    const fraction=String(raw).trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*\/\s*([+-]?(?:\d+\.?\d*|\.\d+))$/);
    return fraction ? Number(fraction[1])/Number(fraction[2]) : Number(raw);
  };
  const q = {};
  for (const key of ['hit','cr','miss','fa','cost']) {
    q[key]=n(key);
    if (!Number.isFinite(q[key]) || q[key]<0) errors.push({field:key,
      message:`${{hit:'Hit value',cr:'Correct-rejection value',miss:'Miss cost',fa:'False-alarm cost',cost:'Access cost'}[key]} must be a finite, nonnegative number.`});
  }
  const A=q.hit+q.miss, B=q.cr+q.fa;
  if (!(A>0) || !(B>0) || !Number.isFinite(A+B)) errors.push({field:'payoffs',
    message:'Hit value + miss cost, and correct-rejection value + false-alarm cost, must each be positive and within numerical range.'});
  let s, f;
  if (input.mode==='perfect') {s=1;f=0;}
  else if (input.mode==='probabilities') {
    s=n('s'); f=n('f');
    if (!Number.isFinite(s) || !Number.isFinite(f) || f<0 || s>1 || !(s>f))
      errors.push({field:'cue',message:'Enter probabilities with 0 ≤ p(ex | N) < p(ex | S) ≤ 1. This calculator covers useful, positively diagnostic AVI.'});
  } else if (input.mode==='ratios') {
    const v=n('v'), w=n('w');
    if (!Number.isFinite(v) || !(v>1)) errors.push({field:'v',message:'v must be finite and greater than 1. For an infinite ratio, enter the cue probabilities or select fully informative AVI.'});
    if (!Number.isFinite(w) || w<0 || !(w<1)) errors.push({field:'w',message:'w must be at least 0 and less than 1.'});
    s=(1-w)/(1-w/v); f=s/v;
    if (!errors.length && (!(s>f) || s>1 || f<0)) errors.push({field:'cue',message:'These ratios cannot be resolved accurately. Please enter cue probabilities instead.'});
  } else errors.push({field:'mode',message:'Choose how to specify AVI.'});
  if(errors.length) return {ok:false, errors};
  const scale=Math.max(q.hit,q.cr,q.miss,q.fa);
  const critical=(A/(A+B))*B*(s-f);
  const lb=(f*B+q.cost)/(s*A+f*B);
  const ub=((1-f)*B-q.cost)/((1-s)*A+(1-f)*B);
  const delta=critical-q.cost;
  const status=Math.abs(delta)<=EPS*Math.max(critical,q.cost,Number.MIN_VALUE)
    ? 'touch' : delta>0 ? 'interval' : 'empty';
  return {ok:true,...q,s,f,A,B,scale,u:A/B,v:f===0?Infinity:s/f,
    w:(1-s)/(1-f),t:B/(A+B),lb,ub,critical,status,
    perfect:s===1 && f===0,mode:input.mode};
}

export function evaluate(m, p) {
  if(!m.ok || !Number.isFinite(p) || p<0 || p>1) throw new RangeError('PPV must lie between 0 and 1 in a valid model.');
  const positiveYes=m.s*p*m.hit-m.f*(1-p)*m.fa;
  const positiveNo=m.f*(1-p)*m.cr-m.s*p*m.miss;
  const negativeYes=(1-m.s)*p*m.hit-(1-m.f)*(1-p)*m.fa;
  const negativeNo=(1-m.f)*(1-p)*m.cr-(1-m.s)*p*m.miss;
  const ev={disregard:m.cr*(1-p)-m.miss*p,
    check:Math.max(positiveYes,positiveNo)+Math.max(negativeYes,negativeNo)-m.cost,
    comply:m.hit*p-m.fa*(1-p)};
  const best=Math.max(...Object.values(ev));
  const winners=ACTIONS.filter(k=>Math.abs(ev[k]-best)<=EPS*Math.max(m.scale,Math.abs(best),Math.abs(ev[k])));
  return {p,ev,best,winners,gain:best-Math.max(ev.disregard,ev.comply),
    positiveMass:m.s*p+m.f*(1-p),negativeMass:(1-m.s)*p+(1-m.f)*(1-p),
    terms:{positiveYes,positiveNo,negativeYes,negativeNo}};
}

export function cueDecision(m,p,positive) {
  const s=positive?m.s:1-m.s, f=positive?m.f:1-m.f;
  const mass=s*p+f*(1-p);
  if(mass===0) return {possible:false};
  const posterior=s*p/mass;
  const y=posterior*m.hit-(1-posterior)*m.fa;
  const n=(1-posterior)*m.cr-posterior*m.miss;
  return {possible:true,posterior,action:Math.abs(y-n)<=EPS*m.scale?'Either response':y>n?'Comply':'Disregard'};
}

export function breakpoints(m) {
  return [...new Set([0,1,m.t,m.lb,m.ub,
    m.f*m.B/(m.s*m.A+m.f*m.B),
    (1-m.f)*m.B/((1-m.s)*m.A+(1-m.f)*m.B)]
    .filter(p=>Number.isFinite(p)&&p>=0&&p<=1))].sort((a,b)=>a-b);
}

// The upper envelope of the response values, written as linear pieces.
// In the central interval, follow ex and disregard the complementary cue.
export function optimalValueSegments(m) {
  if (!m.ok) throw new RangeError('A valid model is required.');
  const disregard={action:'disregard',slope:-(m.cr+m.miss),intercept:m.cr};
  const comply={action:'comply',slope:m.hit+m.fa,intercept:-m.fa};
  if (m.status!=='interval') return [
    {...disregard,start:0,end:m.t},
    {...comply,start:m.t,end:1}
  ];
  return [
    {...disregard,start:0,end:m.lb},
    {action:'check',start:m.lb,end:m.ub,
      slope:m.s*m.A+m.f*m.B-m.miss-m.cr,
      intercept:(1-m.f)*m.cr-m.f*m.fa-m.cost},
    {...comply,start:m.ub,end:1}
  ];
}

export function csv(m, intervals=1000) {
  const rows=['PPV,EV_blind_disregard,EV_cross_checking,EV_blind_compliance,maximum_EV,optimal_responses'];
  const points=[...new Set([...Array.from({length:intervals+1},(_,i)=>i/intervals),...breakpoints(m)])].sort((a,b)=>a-b);
  for(const p of points) {
    const e=evaluate(m,p);
    rows.push([p,e.ev.disregard,e.ev.check,e.ev.comply,e.best,`"${e.winners.map(k=>LABELS[k]).join('; ')}"`].join(','));
  }
  return rows.join('\n');
}
