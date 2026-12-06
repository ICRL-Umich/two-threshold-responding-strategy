import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS,buildModel,evaluate,cueDecision,optimalValueSegments,csv} from '../dist/model.mjs';
const make=overrides=>buildModel({...DEFAULTS,...overrides});
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} ≠ ${b}`);

test('probability-only inputs derive ratios, including fully informative AVI',()=>{
  const input={hit:1,cr:1,miss:1,fa:1,cost:.5,mode:'probabilities'};
  const diagnostic=buildModel({...input,s:.9,f:.1});
  assert.equal(diagnostic.ok,true);
  near(diagnostic.v,9);near(diagnostic.w,1/9);
  near(diagnostic.lb,.35);near(diagnostic.ub,.65);
  const perfect=buildModel({...input,s:1,f:0});
  assert.equal(perfect.ok,true);assert.equal(perfect.perfect,true);
  assert.equal(perfect.v,Infinity);assert.equal(perfect.w,0);
  near(perfect.lb,.25);near(perfect.ub,.75);
  for(const cue of [{s:'',f:.1},{s:.9,f:''},{s:.5,f:.5},{s:1.1,f:.1},{s:.9,f:-.1}])
    assert.equal(buildModel({...input,...cue}).ok,false);
});

test('Figure 5: more and less diagnostic AVI',()=>{
  const a=make({}),b=make({v:4,w:0.25});
  near(a.s,.9);near(a.f,.1);near(a.lb,.35);near(a.ub,.65);
  near(b.lb,.45);near(b.ub,.55);
  near(evaluate(a,.5).ev.check,.3);near(evaluate(b,.5).ev.check,.1);
});
test('Figure 4 and empirical payoff scales',()=>{
  const a=make({mode:'perfect'}),b=make({mode:'perfect',cost:.2});
  near(a.lb,.25);near(a.ub,.75);near(evaluate(a,.5).ev.check,.5);
  near(b.lb,.1);near(b.ub,.9);near(evaluate(b,.5).ev.check,.8);
  const empirical=make({mode:'perfect',hit:10,cr:10,miss:10,fa:10,cost:5});
  near(empirical.lb,.25);near(evaluate(empirical,.1).ev.disregard,8);
  near(evaluate(empirical,.5).ev.check,5);
});
test('piecewise maximum values reproduce Figure 5 and handle absent intervals',()=>{
  for(const [s,f,lb,ub,value] of [[.9,.1,.35,.65,.3],[.8,.2,.45,.55,.1]]) {
    const m=make({mode:'probabilities',s,f}),pieces=optimalValueSegments(m);
    assert.equal(pieces.length,3);
    near(pieces[1].start,lb);near(pieces[1].end,ub);
    near(pieces[1].slope,0);near(pieces[1].intercept,value);
  }
  for(const cost of [1,1.2,500]) {
    const m=make({mode:'perfect',cost}),pieces=optimalValueSegments(m);
    assert.equal(pieces.length,2);
    near(pieces[0].end,.5);near(pieces[1].start,.5);
  }
  assert.throws(()=>optimalValueSegments({ok:false}),RangeError);
});
test('piecewise maximum matches direct EV comparison across models and boundaries',()=>{
  let seed=91827;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
  const models=[make({mode:'perfect'}),make({cost:0}),
    make({mode:'probabilities',s:.95,f:.1}),
    make({mode:'probabilities',s:.9,f:0,cost:0}),
    make({mode:'perfect',hit:0,cr:3,miss:2,fa:0,cost:0})];
  for(let i=0;i<500;i++) {
    const f=rand()*.8,s=f+(1-f)*(.001+.999*rand());
    const m=make({mode:'probabilities',s,f,hit:rand()*20,cr:rand()*20,
      miss:rand()*20,fa:rand()*20,cost:rand()*10});
    models.push(m);
  }
  for(const m of models) for(const piece of optimalValueSegments(m)) {
    for(let j=0;j<=10;j++) {
      const p=j===10?piece.end:piece.start+(piece.end-piece.start)*j/10;
      near(piece.slope*p+piece.intercept,evaluate(m,p).best);
    }
  }
});
test('ties, empty intervals, zero-cost ties and impossible cues',()=>{
  const touch=make({mode:'perfect',cost:1});
  assert.equal(touch.status,'touch');assert.equal(evaluate(touch,.5).winners.length,3);
  const empty=make({mode:'perfect',cost:500});
  assert.equal(empty.status,'empty');assert.deepEqual(evaluate(empty,.5).winners,['disregard','comply']);
  const free=make({cost:0});
  assert.deepEqual(evaluate(free,.01).winners,['disregard','check']);
  assert.deepEqual(evaluate(free,.99).winners,['check','comply']);
  assert.equal(cueDecision(make({mode:'perfect'}),0,true).possible,false);
  assert.equal(cueDecision(make({mode:'perfect'}),1,false).possible,false);
});
test('invalid entries never silently become zero',()=>{
  for(const o of [{hit:''},{cost:-1},{v:1},{w:1},{v:Infinity},{w:-.1},
    {hit:0,miss:0},{cr:0,fa:0},{mode:'probabilities',s:.1,f:.9}]) assert.equal(make(o).ok,false);
  assert.equal(make({w:0}).ok,true);
  assert.equal(make({mode:'probabilities',s:.9,f:0}).ok,true);
});
test('randomized cross-check value equals independent posterior calculation',()=>{
  let seed=47823;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
  for(let i=0;i<1000;i++) {
    const f=rand()*.8,s=f+(1-f)*(.001+.999*rand());
    const m=make({mode:'probabilities',s,f,hit:rand()*20,cr:rand()*20,
      miss:rand()*20,fa:rand()*20,cost:rand()*20});
    assert.equal(m.ok,true);
    for(let j=0;j<=20;j++) {
      const p=j/20,e=evaluate(m,p);let independently=-m.cost;
      for(const [a,b] of [[s,f],[1-s,1-f]]) {
        const mass=a*p+b*(1-p);if(!mass)continue;
        const posterior=a*p/mass;
        independently+=mass*Math.max(posterior*m.hit-(1-posterior)*m.fa,
          (1-posterior)*m.cr-posterior*m.miss);
      }
      near(e.ev.check,independently);
      if(m.status==='interval' && p>m.lb+1e-10 && p<m.ub-1e-10)
        assert.deepEqual(e.winners,['check']);
      if(m.status==='empty') assert.ok(!e.winners.includes('check'));
      near(evaluate({...m,cost:0},p).ev.check-e.ev.check,m.cost);
    }
    const viaRatios=make({v:s/f,w:(1-s)/(1-f)});
    near(viaRatios.s,s);near(viaRatios.f,f);
  }
});
test('zero outcomes individually, payoff scaling, high costs and exports',()=>{
  const m=make({hit:0,fa:0,cr:3,miss:2});assert.equal(m.ok,true);
  for(const scale of [1e-12,1e12]) {
    const m=make({hit:scale,cr:scale,miss:scale,fa:scale,cost:.5*scale});
    near(m.lb,.35);assert.deepEqual(evaluate(m,.5).winners,['check']);
  }
  const huge=make({cost:1e100});assert.deepEqual(evaluate(huge,.6).winners,['comply']);
  assert.ok(csv(make({})).includes('0.35,'));
});
