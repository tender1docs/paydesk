// @ts-nocheck
/*
 * The HE payment desk, lifted VERBATIM from the owner-approved single-file workbook app
 * (src/index.html — the source of truth). Every calculation, view, category question and dropdown
 * value is unchanged; only two things are swapped: storage (localStorage/claude.use('db') -> a REST
 * store passed in) and mounting (it runs inside a container element, not the whole document). Do not
 * reword labels, reorder screens or change the category questions here — edit the source of truth and
 * re-port if the owner asks.
 *
 * store: { load(): {items:{id:data}, logs:{id:data}, settings}, add(col,data):Promise<id>,
 *          set(col,id,data), remove(col,id), saveSettings(data) }  (col = 'items' | 'logs')
 */
export function mountWorkdesk(host: HTMLElement, store: any): () => void {
  host.innerHTML = `
  <div class="wd">
    <nav class="tabs" id="tabs">
      <a href="#dashboard">Dashboard</a><a href="#calendar">Calendar</a><a href="#planner">Fund planner</a><a href="#register">Daily register</a><a href="#schedule">Schedule master</a><a href="#setup">Holidays &amp; settings</a>
    </nav>
    <div id="banner" class="band hide" style="padding-bottom:0"><div class="wrap note" id="bannerTxt"></div></div>
    <main id="main" class="band"><div class="wrap"><p class="mute">Loading your payment schedule…</p></div></main>
    <dialog id="dlg"><form method="dialog" id="dlgForm"><div class="in" id="dlgBody"></div><div class="ft" id="dlgFt"></div></form></dialog>
  </div>`;
  const wd = host.querySelector('.wd') as HTMLElement;
  const ac = new AbortController();
  const sig = { signal: ac.signal } as any;

  // Mobile stacked-table labels (from the source of truth), scoped to this container.
  const mo = new MutationObserver(() => {
    for (const c of wd.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p: any = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      (c as any).dataset.l = (c as any).closest('table').rows[0].cells[i]?.textContent || '';
    }
  });
  mo.observe(wd, { childList: true, subtree: true });

const S={items:{},logs:{},set:{holidays:[],sat24:true,buffer:10,lead:7},live:false,view:'dashboard',ym:null,sel:null,hz:'7',f:{q:'',cat:'',firm:'',dir:'',st:'active'},rm:null};
const T=new Date();T.setHours(0,0,0,0);S.ym=[T.getFullYear(),T.getMonth()];S.rm=[T.getFullYear(),T.getMonth()];
const $=s=>wd.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
const inrS=n=>{n=Math.round(n||0);const a=Math.abs(n);return a>=1e7?'₹'+(n/1e7).toFixed(2)+' Cr':a>=1e5?'₹'+(n/1e5).toFixed(2)+' L':inr(n)};
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const per=(y,m)=>y+'-'+pad(m+1);
const dim=(y,m)=>new Date(y,m+1,0).getDate();
const pd=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const dd=d=>d.getDate()+' '+MN[d.getMonth()].slice(0,3);
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const days=(a,b)=>Math.round((b-a)/864e5);

/* ---------- calendar rules ---------- */
function holName(d){
  const h=(S.set.holidays||[]).find(x=>x.date===ymd(d));if(h)return h.name||'Holiday';
  if(d.getDay()===0)return 'Sunday';
  if(S.set.sat24&&d.getDay()===6){const w=Math.ceil(d.getDate()/7);if(w===2||w===4)return (w===2?'2nd':'4th')+' Saturday'}
  return '';
}
const back=d=>{let x=new Date(d),g=0;while(holName(x)&&g++<10)x=addD(x,-1);return x};

/* ---------- money logic ---------- */
function logsFor(id){return Object.entries(S.logs).filter(([,l])=>l.item===id).map(([k,l])=>({...l,_id:k})).sort((a,b)=>(b.date||'').localeCompare(a.date||''))}
function expected(it,id){
  if(it.amt!=null&&it.amt!==''&&!isNaN(+it.amt))return{v:+it.amt,basis:'Fixed'};
  if(it.dir==='task')return{v:0,basis:''};
  const L=logsFor(id).filter(l=>l.kind!=='skip'&&+l.amt>0);
  const byPer={};L.forEach(l=>{byPer[l.per]=(byPer[l.per]||0)+ +l.amt});
  const ps=Object.keys(byPer).sort().reverse().slice(0,3);
  if(ps.length)return{v:ps.reduce((s,p)=>s+byPer[p],0)/ps.length,basis:'Avg of last '+ps.length+' bill'+(ps.length>1?'s':''),est:1};
  if(it.est)return{v:+it.est,basis:'Your estimate',est:1};
  return{v:0,basis:'No estimate',est:1,none:1};
}
function occ(y,m){
  const out=[],P=per(y,m),D=dim(y,m);
  for(const[id,it]of Object.entries(S.items)){
    if(it.status!=='active')continue;
    if(it.freq!=='monthly'&&!(it.months||[]).includes(m+1))continue;if(it.end&&P>String(it.end).slice(0,7))continue;if(it.meta&&it.meta.start&&P<String(it.meta.start).slice(0,7))continue;
    const due=new Date(y,m,Math.min(+it.due||1,D));
    let prep=null;
    if(it.dir!=='in'){
      if(it.freq==='monthly'&&it.prep)prep=new Date(y,m,Math.min(+it.prep,D));
      else if(it.dir==='out')prep=addD(due,-(+S.set.lead||7));
      if(prep)prep=back(prep);
    }
    const e=expected(it,id),L=logsFor(id).filter(l=>l.per===P),got=L.filter(l=>l.kind!=='skip').reduce((s,l)=>s+(+l.amt||0),0);
    let st='pending';
    if(L.some(l=>l.kind==='skip'))st='skipped';
    else if(L.some(l=>l.kind==='paid')||(e.v>0&&got>=e.v-0.5))st='done';
    else if(got>0)st='partial';
    else if(it.dir==='task'&&L.length)st='done';
    if((st==='pending'||st==='partial')&&due<T)st=st==='partial'?'partial':'overdue';
    const left=st==='done'||st==='skipped'?0:Math.max(0,e.v-got);
    out.push({id,it,per:P,due,prep,exp:e.v,basis:e.basis,est:e.est,none:e.none,got,left,st,logs:L});
  }
  return out.sort((a,b)=>a.due-b.due||a.it.name.localeCompare(b.it.name));
}
function occRange(a,b){let r=[],y=a.getFullYear(),m=a.getMonth();for(let g=0;g<14;g++){r=r.concat(occ(y,m).filter(o=>o.due>=a&&o.due<=b||(o.st==='overdue'||o.st==='partial')&&o.due<a&&g===0));if(y===b.getFullYear()&&m===b.getMonth())break;m++;if(m>11){m=0;y++}}return r}
const stPill=o=>{const t={done:o.it.dir==='in'?'Received':'Paid',pending:'Pending',overdue:'Overdue',partial:'Part paid',skipped:'Skipped'}[o.st];const c={done:'ok',overdue:'bad',partial:'part',pending:'',skipped:''}[o.st];return`<span class="pill ${c}">${t}</span>`};

/* ---------- views ---------- */
const V={};
V.dashboard=()=>{
  const[y,m]=S.ym,O=occ(y,m),out=O.filter(o=>o.it.dir==='out'),inn=O.filter(o=>o.it.dir==='in');
  const sum=(a,k)=>a.reduce((s,o)=>s+o[k],0);
  const adhoc=Object.values(S.logs).filter(l=>!l.item&&(l.date||'').startsWith(per(y,m)));
  const adOut=adhoc.filter(l=>l.dir!=='in').reduce((s,l)=>s+(+l.amt||0),0),adIn=adhoc.filter(l=>l.dir==='in').reduce((s,l)=>s+(+l.amt||0),0);
  const sOut=sum(out,'exp'),pOut=sum(out,'got')+adOut,lOut=sum(out,'left'),sIn=sum(inn,'exp'),gIn=sum(inn,'got')+adIn,lIn=sum(inn,'left');
  const od=out.filter(o=>o.st==='overdue'||o.st==='partial'&&o.due<T);
  const wk=addD(T,7),next=occRange(T,wk).filter(o=>o.it.dir!=='in'&&o.st!=='done'&&o.st!=='skipped');
  const n7=next.filter(o=>o.it.dir==='out').reduce((s,o)=>s+o.left,0);
  const cur=y===T.getFullYear()&&m===T.getMonth();
  const byBank={};out.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].o+=o.left});inn.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].i+=o.left});
  const banks=Object.entries(byBank).filter(([,v])=>v.o||v.i).sort((a,b)=>b[1].o-a[1].o);const bm=Math.max(1,...banks.map(([,v])=>Math.max(v.o,v.i)));
  const byCat={};out.forEach(o=>{byCat[o.it.cat]=(byCat[o.it.cat]||0)+o.exp});const cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);const cm=Math.max(1,...cats.map(c=>c[1]));
  return`<div class="wrap view">
  <div class="row" style="justify-content:space-between"><div class="row"><button class="sm" data-a="mprev" aria-label="Previous month">‹</button><b>${MN[m]} ${y}</b><button class="sm" data-a="mnext" aria-label="Next month">›</button>${cur?'':'<button class="sm" data-a="mnow">This month</button>'}</div><button class="pri" data-a="rec">+ Record payment</button></div>
  <h1 style="margin-top:14px"><span class="slab">${inrS(lOut)}</span> still to pay in ${MN[m]}${cur?`, ${inrS(n7)} of it due in the next 7 days`:''}.</h1>
  <p class="mute">${out.length} scheduled payments, ${inn.length} expected receipts. ${od.length?`<b style="color:var(--bad)">${od.length} overdue (${inrS(od.reduce((s,o)=>s+o.left,0))}).</b>`:'Nothing overdue.'}</p>
  <div class="kpis">
   <div class="kpi"><span>Scheduled out</span><b>${inrS(sOut)}</b></div>
   <div class="kpi"><span>Paid so far</span><b>${inrS(pOut)}</b></div>
   <div class="kpi"><span>Still to pay</span><b>${inrS(lOut)}</b></div>
   <div class="kpi"><span>Expected in</span><b style="color:var(--in)">${inrS(sIn)}</b></div>
   <div class="kpi"><span>Received</span><b style="color:var(--in)">${inrS(gIn)}</b></div>
   <div class="kpi"><span>Net gap to fund</span><b>${inrS(Math.max(0,lOut-lIn))}</b></div>
  </div>
  <div class="grid2">
   <div><h2>Cash curve for ${MN[m]}</h2><p class="small mute">Cumulative scheduled payments against expected receipts, by due date. Variable bills use their estimate.</p><div class="fig" id="curve"><svg></svg></div>
     <h2 style="margin-top:24px">What each account must hold</h2><p class="small mute">Unpaid this month per bank account, with receipts still expected into it.</p>
     ${banks.map(([k,v])=>`<div class="bar"><span>${esc(k)}</span><div><div class="tr"><i style="width:${v.o/bm*100}%"></i></div>${v.i?`<div class="tr" style="margin-top:3px"><i class="in" style="width:${v.i/bm*100}%"></i></div>`:''}</div><span class="num">${inrS(v.o)}${v.i?`<br><span style="color:var(--in)">+${inrS(v.i)}</span>`:''}</span></div>`).join('')||'<p class="mute">All settled.</p>'}
     <h2 style="margin-top:24px">Spend by category</h2><p class="small mute">Share of this month's scheduled payments. Variable bills count at their estimate.</p>
     ${pie(cats)}
   </div>
   <div>
     <h2>Next 7 days</h2>
     <ul class="list">${next.slice(0,14).map(o=>`<li><span class="d">${dd(o.due)}</span><span class="t">${esc(o.it.name)}<small>${esc(o.it.bank||o.it.cat)}${o.prep&&o.it.dir==='out'?' · prepare by '+dd(o.prep):''}</small></span><span class="num">${o.it.dir==='task'?'':o.none?'<span class="pill">no est.</span>':inrS(o.left)}<br>${stPill(o)}</span><button class="sm" data-a="rec" data-k="${o.id}|${o.per}">${o.it.dir==='task'?'Done':'Record'}</button></li>`).join('')||'<li class="mute">Nothing due in the next 7 days.</li>'}</ul>
     ${next.length>14?`<p class="small"><a href="#calendar">${next.length-14} more in the calendar</a></p>`:''}
     <h2 style="margin-top:24px">Insights</h2><ul class="list ins">${insights(O,out,inn).map(t=>`<li>${t}</li>`).join('')}</ul>
   </div>
  </div></div>`;
};
const PAL=[['#101418','#fff'],['#5c5c62','#fff'],['#18181b','#fff'],['#8a8a90','#fff'],['#b9b9bd','#101418'],['#dcdcde','#101418'],['#f0f0f1','#101418']];
function pie(cats){
  const L=cats.filter(c=>c[1]>0),tot=L.reduce((s,c)=>s+c[1],0);if(!tot)return'<p class="mute">No scheduled payments with an amount yet.</p>';
  let S2=L.slice(0,6);if(L.length>6)S2.push(['Other ('+(L.length-6)+')',L.slice(6).reduce((s,c)=>s+c[1],0)]);
  const R=100,C=110;let a=-Math.PI/2,paths='',labs='';
  S2.forEach(([k,v],i)=>{const f=v/tot,a2=a+f*2*Math.PI,[fill,tx]=PAL[i%PAL.length];
    if(f>=0.999)paths+=`<circle cx="${C}" cy="${C}" r="${R}" fill="${fill}"/>`;
    else paths+=`<path d="M${C},${C}L${(C+R*Math.cos(a)).toFixed(2)},${(C+R*Math.sin(a)).toFixed(2)}A${R},${R} 0 ${f>.5?1:0} 1 ${(C+R*Math.cos(a2)).toFixed(2)},${(C+R*Math.sin(a2)).toFixed(2)}Z" fill="${fill}" stroke="var(--bg)" stroke-width="1.5"><title>${esc(k)}: ${Math.round(f*100)}%</title></path>`;
    if(f>=0.06){const mm=(a+a2)/2;labs+=`<text x="${(C+R*.66*Math.cos(mm)).toFixed(1)}" y="${(C+R*.66*Math.sin(mm)+4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="800" fill="${tx}">${Math.round(f*100)}%</text>`}
    a=a2});
  return`<div class="row" style="align-items:center;gap:20px"><svg viewBox="0 0 220 220" width="200" height="200" role="img" aria-label="Spend by category pie chart" style="flex:none">${paths}${labs}</svg>
  <div style="flex:1 1 200px">${S2.map(([k,v],i)=>`<div class="bar" style="grid-template-columns:14px 1fr auto auto"><i style="width:12px;height:12px;background:${PAL[i%PAL.length][0]}"></i><span>${esc(k)}</span><span class="num">${inrS(v)}</span><b class="num" style="min-width:3.2em">${(v/tot*100).toFixed(v/tot<0.01?1:0)}%</b></div>`).join('')}
  <div class="bar" style="grid-template-columns:14px 1fr auto auto;border-top:1px solid var(--line);margin-top:4px"><span></span><b>Total</b><b class="num">${inrS(tot)}</b><b class="num" style="min-width:3.2em">100%</b></div></div></div>`;
}
function insights(O,out,inn){
  const r=[],[y,m]=S.ym;
  const od=out.filter(o=>o.st==='overdue');if(od.length)r.push(`<b style="color:var(--bad)">${od.length} payment${od.length>1?'s are':' is'} overdue</b>: ${od.slice(0,3).map(o=>esc(o.it.name)).join(', ')}${od.length>3?'…':''}.`);
  const pt=O.filter(o=>o.it.dir==='out'&&o.prep&&o.st==='pending'&&o.prep<=addD(T,2)&&o.prep>=addD(T,-3));if(pt.length)r.push(`<b>${pt.length} cheque${pt.length>1?'s':''}/transfer${pt.length>1?'s':''} to prepare now</b> (${inrS(pt.reduce((s,o)=>s+o.left,0))}) for dues up to ${dd(pt[pt.length-1].due)}.`);
  const ne=out.filter(o=>o.none&&o.st!=='done');if(ne.length)r.push(`<b>${ne.length} variable bills have no estimate</b> (e.g. ${esc(ne[0].it.name)}). Record one month's actuals or set an estimate so the fund plan is complete.`);
  const tot=out.reduce((s,o)=>s+o.exp,0);
  if(out.length){const big=[...out].sort((a,b)=>b.exp-a.exp)[0];r.push(`Largest single outflow: <b>${esc(big.it.name)}</b> ${inrS(big.exp)} on ${dd(big.due)} (${Math.round(big.exp/Math.max(tot,1)*100)}% of the month).`)}
  const sIn=inn.reduce((s,o)=>s+o.exp,0);if(tot)r.push(`Expected rent receipts cover <b>${Math.round(sIn/tot*100)}%</b> of this month's scheduled payments.`);
  const sh=out.filter(o=>o.prep&&o.it.freq==='monthly'&&o.it.prep&&o.prep.getDate()!==Math.min(+o.it.prep,dim(y,m)));
  if(sh.length){const d=sh[0];r.push(`Prepare-by date moves to <b>${dd(d.prep)}</b> for ${sh.length} item${sh.length>1?'s':''} because the usual day falls on a Sunday or bank holiday.`)}
  const pm=m?[y,m-1]:[y-1,11];const PO=occ(...pm).filter(o=>o.it.dir==='out'&&o.est&&o.got>0);
  const jump=PO.filter(o=>{const e=expected(o.it,o.id).v;return e&&Math.abs(o.got-e)/e>0.25});if(jump.length)r.push(`${jump.length} variable bill${jump.length>1?'s':''} last month differed from the average by more than 25% (e.g. ${esc(jump[0].it.name)}: ${inrS(jump[0].got)}).`);
  const up=[];for(let k=0;k<3;k++){const yy=y+Math.floor((m+k)/12),mm=(m+k)%12;occ(yy,mm).filter(o=>o.it.freq!=='monthly'&&o.it.dir==='out'&&o.st!=='done'&&o.due>=T).forEach(o=>up.push(o))}
  if(up.length)r.push(`<b>${up.length} annual / periodic payments in the next 90 days</b> (${inrS(up.reduce((s,o)=>s+o.left,0))}): next is ${esc(up[0].it.name)} on ${dd(up[0].due)}.`);
  const soon=[];for(const it of Object.values(S.items)){if(it.status!=='active'||!it.meta)continue;const mm=it.meta;
    if(it.end){const g=days(T,pd(it.end));if(g>=0&&g<=60)soon.push(`${esc(it.name)} ends ${dd(pd(it.end))}`)}
    if(mm.nextinc){const g=days(T,pd(mm.nextinc));if(g>=0&&g<=30)soon.push(`${esc(it.name)} rent increment ${mm.esc?esc(mm.esc)+'% ':''}on ${dd(pd(mm.nextinc))}`)}
    if(mm.renew){const g=days(T,pd(mm.renew));if(g>=0&&g<=45)soon.push(`${esc(it.name)} renewal ${dd(pd(mm.renew))}`)}}
  if(soon.length)r.push(`<b>Coming up:</b> ${soon.slice(0,4).join('; ')}${soon.length>4?'…':''}.`);
  const rv=Object.values(S.items).filter(i=>i.status==='review').length;if(rv)r.push(`${rv} schedule entries are marked <a href="#schedule" data-a="rev">Needs review</a> and are left out of totals until you confirm them.`);
  return r.length?r:['All clear.'];
}
function drawCurve(){
  const box=$('#curve');if(!box)return;const s=box.querySelector('svg');
  const[y,m]=S.ym,D=dim(y,m),O=occ(y,m),co=Array(D+1).fill(0),ci=Array(D+1).fill(0);
  O.forEach(o=>{const d=o.due.getDate();if(o.it.dir==='out')co[d]+=o.exp;else if(o.it.dir==='in')ci[d]+=o.exp});
  for(let d=1;d<=D;d++){co[d]+=co[d-1];ci[d]+=ci[d-1]}
  const draw=()=>{const W=s.clientWidth,H=s.clientHeight,L=W<520?44:64,R=12,Tp=12,B=26,mx=Math.max(1,co[D],ci[D]);
    const X=d=>L+(d-1)/(D-1)*(W-L-R),Yv=v=>Tp+(1-v/mx)*(H-Tp-B);
    const path=a=>a.slice(1).map((v,i)=>(i?'L':'M')+X(i+1).toFixed(1)+','+Yv(v).toFixed(1)).join('');
    let g='';for(let k=0;k<=4;k++){const v=mx*k/4;g+=`<line x1="${L}" x2="${W-R}" y1="${Yv(v)}" y2="${Yv(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Yv(v)+4}" text-anchor="end" font-size="11" fill="var(--mute)">${esc(inrS(v).replace('₹',''))}</text>`}
    const ticks=W<520?[1,10,20,D]:[1,5,10,15,20,25,D];ticks.forEach(d=>g+=`<text x="${X(d)}" y="${H-8}" text-anchor="middle" font-size="11" fill="var(--mute)">${d}</text>`);
    const now=y===T.getFullYear()&&m===T.getMonth()?`<line x1="${X(T.getDate())}" x2="${X(T.getDate())}" y1="${Tp}" y2="${H-B}" stroke="var(--y)" stroke-width="3"/><text x="${X(T.getDate())+5}" y="${Tp+10}" font-size="11" fill="var(--mute)">today</text>`:'';
    s.innerHTML=g+now+`<path d="${path(co)}" fill="none" stroke="var(--ink)" stroke-width="2.5"/><path d="${path(ci)}" fill="none" stroke="var(--in)" stroke-width="2.5"/>`+
      `<text x="${W-R}" y="${Yv(co[D])-6}" text-anchor="end" font-size="12" font-weight="700" fill="var(--ink)">Out ${esc(inrS(co[D]))}</text><text x="${W-R}" y="${Yv(ci[D])+(Math.abs(Yv(ci[D])-Yv(co[D]))<22?22:-6)}" text-anchor="end" font-size="12" font-weight="700" fill="var(--in)">In ${esc(inrS(ci[D]))}</text>`};
  S.ro&&S.ro.disconnect();S.ro=new ResizeObserver(draw);S.ro.observe(s);
}

V.calendar=()=>{
  const[y,m]=S.ym,D=dim(y,m),O=occ(y,m),first=(new Date(y,m,1).getDay()+6)%7;
  const byDue={},byPrep={};O.forEach(o=>{const d=o.due.getDate();(byDue[d]=byDue[d]||[]).push(o);if(o.prep&&o.prep.getMonth()===m&&o.it.dir==='out'&&o.st!=='done')(byPrep[o.prep.getDate()]=byPrep[o.prep.getDate()]||[]).push(o)});
  let cells='';['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(h=>cells+=`<div class="h">${h}</div>`);
  for(let i=0;i<first;i++)cells+='<div class="c x" aria-hidden="true"></div>';
  for(let d=1;d<=D;d++){const dt=new Date(y,m,d),L=byDue[d]||[],hn=holName(dt),o=L.filter(x=>x.it.dir==='out'),i=L.filter(x=>x.it.dir==='in'),pr=byPrep[d]||[];
    const ov=o.some(x=>x.st==='overdue');
    cells+=`<button type="button" class="c${hn?' hol':''}${+dt===+T?' today':''}${S.sel===d?' sel':''}" data-a="day" data-k="${d}" aria-label="${d} ${MN[m]}"><span class="dn">${d}</span>${hn&&hn!=='Sunday'?`<span class="p">${esc(hn)}</span>`:''}
    ${o.length?`<span class="o${ov?' od':''}">${(t=>t?inrS(t)+' · ':'')(o.reduce((s,x)=>s+x.exp,0))}${o.length} due</span>`:''}${i.length?`<span class="i">+${inrS(i.reduce((s,x)=>s+x.exp,0))}</span>`:''}
    ${pr.length?`<span class="p">Prepare ${pr.length}</span>`:''}${L.slice(0,2).map(x=>`<span class="nm">${x.st==='done'?'✓ ':''}${esc(x.it.name)}</span>`).join('')}${L.length>2?`<span class="nm">+${L.length-2} more</span>`:''}</button>`}
  const d=S.sel,dt=d?new Date(y,m,d):null;
  let panel='<p class="mute">Pick a day to see what is due, what to prepare and what was recorded.</p>';
  if(d){const due=byDue[d]||[],pr=byPrep[d]||[],lg=Object.entries(S.logs).filter(([,l])=>l.date===ymd(dt));
    panel=`<h2>${d} ${MN[m]} ${y}${holName(dt)?` <span class="pill">${esc(holName(dt))}</span>`:''}</h2>
    <h3>Due</h3>${tbl(due)}<h3 style="margin-top:18px">Prepare today (cheques / transfers)</h3>${pr.length?tbl(pr):'<p class="mute small">Nothing to prepare.</p>'}
    <h3 style="margin-top:18px">Recorded on this day</h3>${lg.length?logTable(lg):'<p class="mute small">No entries.</p>'}<p><button class="sm" data-a="rec" data-d="${ymd(dt)}">+ Add entry for this day</button></p>`}
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><div class="row"><button class="sm" data-a="mprev" aria-label="Previous month">‹</button><h1 style="margin:0">${MN[m]} ${y}</h1><button class="sm" data-a="mnext" aria-label="Next month">›</button></div><span class="small mute">Totals show payments due · count. <span style="color:var(--in)">Grey</span> is money in. Hatched days are bank holidays.</span></div>
  <div class="cal" style="margin-top:14px">${cells}</div><div class="card" style="margin-top:20px" id="dayPanel">${panel}</div></div>`;
};
function tbl(L){if(!L.length)return'<p class="mute small">Nothing scheduled.</p>';
  return`<div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Firm</th><th>Account · mode</th><th>Due</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>${L.map(o=>`<tr class="${o.st==='done'?'done':''}"><td>${esc(o.it.name)}${o.it.ref?`<br><span class="small mute">${esc(o.it.ref)}</span>`:''}</td><td>${esc(o.it.firm)}</td><td>${esc([o.it.bank,o.it.mode].filter(Boolean).join(' · '))}</td><td>${dd(o.due)}</td><td class="num">${o.it.dir==='task'?'':(o.it.dir==='in'?'+':'')+inr(o.exp)}${o.est&&o.it.dir!=='task'?`<br><span class="small mute">${esc(o.basis)}</span>`:''}</td><td>${stPill(o)}</td><td><button class="sm" type="button" data-a="rec" data-k="${o.id}|${o.per}">${o.it.dir==='task'?'Done':'Record'}</button></td></tr>`).join('')}</tbody></table></div>`}

V.planner=()=>{
  const H=S.hz,[y,m]=[T.getFullYear(),T.getMonth()];
  const end=H==='eom'?new Date(y,m,dim(y,m)):H==='nm'?new Date(y,m+2,0):addD(T,+H);
  const O=occRange(T,end),out=O.filter(o=>o.it.dir==='out'&&o.left>0||o.it.dir==='out'&&o.none&&o.st!=='done'&&o.st!=='skipped'),inn=O.filter(o=>o.it.dir==='in'&&o.left>0);
  const buf=+S.set.buffer||0,B={};
  out.forEach(o=>{const k=o.it.bank||'Account not set';const b=B[k]=B[k]||{fx:0,va:0,inn:0,first:null,n:0,none:0};if(o.est)b.va+=o.left;else b.fx+=o.left;if(o.none)b.none++;b.n++;const p=o.prep||o.due;if(!b.first||p<b.first)b.first=p});
  inn.forEach(o=>{const k=o.it.bank||'Account not set';const b=B[k]=B[k]||{fx:0,va:0,inn:0,first:null,n:0,none:0};b.inn+=o.left});
  const all=Object.entries(B).map(([k,b])=>({k,...b,ready:b.fx+b.va*(1+buf/100)})).sort((a,b)=>b.ready-a.ready||b.inn-a.inn);
  const rows=all.filter(r=>r.ready>0||r.inn>0),unk=all.filter(r=>!(r.ready>0||r.inn>0)&&r.none);
  const z=v=>v?inr(v):'—';
  const tot=rows.reduce((s,r)=>s+r.ready,0),tin=rows.reduce((s,r)=>s+r.inn,0);
  const runs={};out.forEach(o=>{const p=ymd(o.prep&&o.prep>=T?o.prep:T);(runs[p]=runs[p]||[]).push(o)});
  const vars=Object.entries(S.items).filter(([,i])=>i.status==='active'&&i.dir==='out'&&(i.amt==null||i.amt==='')).map(([id,i])=>{const e=expected(i,id),l=logsFor(id).find(x=>x.kind!=='skip');return{id,i,e,l}}).sort((a,b)=>b.e.v-a.e.v);
  const lbl={'7':'Next 7 days','15':'Next 15 days','30':'Next 30 days','eom':'Rest of this month','nm':'To end of next month'};
  return`<div class="wrap view"><h1>Keep <span class="slab">${inrS(tot)}</span> ready ${H==='eom'?'by month end':'for '+lbl[H].toLowerCase()}.</h1>
  <p class="mute">That is every unpaid payment due from today to ${dd(end)}, with a ${buf}% buffer on variable bills. Receipts expected in the same window: <b style="color:var(--in)">${inrS(tin)}</b>.</p>
  <div class="row" style="margin:14px 0"><div class="chips">${Object.entries(lbl).map(([k,v])=>`<button type="button" class="sm${H===k?' on':''}" data-a="hz" data-k="${k}">${v}</button>`).join('')}</div>
  <label style="width:150px">Buffer on variable bills %<input type="number" min="0" max="100" id="bufIn" value="${buf}"></label></div>
  <h2>By bank account</h2><div class="scroll"><table class="stack"><thead><tr><th>Account</th><th class="num">Fixed dues</th><th class="num">Variable (est.)</th><th class="num">Keep ready</th><th class="num">Receipts due in</th><th class="num">Net to arrange</th><th>Fund by</th></tr></thead>
  <tbody>${rows.map(r=>`<tr><td><b>${esc(r.k)}</b><br><span class="small mute">${r.n?`${r.n} payment${r.n!==1?'s':''}${r.none?` · ${r.none} without estimate`:''}`:'Receipts only'}</span></td><td class="num">${z(r.fx)}</td><td class="num">${z(r.va)}</td><td class="num"><b>${z(r.ready)}</b></td><td class="num"${r.inn?' style="color:var(--in)"':''}>${r.inn?'+'+inr(r.inn):'—'}</td><td class="num"><b>${r.ready?inr(Math.max(0,r.ready-r.inn)):'—'}</b></td><td>${r.ready&&r.first?dd(r.first):''}</td></tr>`).join('')||'<tr><td colspan="7" class="mute">No account is debited or credited in this window.</td></tr>'}</tbody>
  <tfoot><tr><td>Total</td><td class="num">${inr(rows.reduce((s,r)=>s+r.fx,0))}</td><td class="num">${inr(rows.reduce((s,r)=>s+r.va,0))}</td><td class="num">${inr(tot)}</td><td class="num">${inr(tin)}</td><td class="num">${inr(rows.reduce((s,r)=>s+Math.max(0,r.ready-r.inn),0))}</td><td></td></tr></tfoot></table></div>
  ${unk.length?`<p class="note small" style="margin-top:10px"><b>Also to be debited, amount not known yet:</b> ${unk.map(r=>`${esc(r.k)} (${r.none} bill${r.none>1?'s':''}, fund by ${dd(r.first)})`).join(' · ')}. Record last month's bills or set an estimate to include them above.</p>`:''}
  <p class="small mute">Only accounts with money going out or coming in during this window are listed. Receipts are netted only within the same account; money arriving in an escrow account does not reduce what another account needs.</p>
  <div class="grid2" style="margin-top:24px"><div><h2>Preparation run-sheet</h2><p class="small mute">Cheques and transfers to prepare, by date. Dates already account for Sundays, 2nd/4th Saturdays and your holiday list.</p>
  ${Object.keys(runs).sort().map(k=>{const L=runs[k];return`<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><b>${dd(pd(k))}${pd(k)<=T?' (today / catch up)':''}</b><b class="num">${inr(L.reduce((s,o)=>s+o.left*(o.est?1+buf/100:1),0))}</b></div><ul class="list">${L.map(o=>`<li><span class="t">${esc(o.it.name)}<small>${esc([o.it.firm,o.it.bank,o.it.mode].filter(Boolean).join(' · '))} · due ${dd(o.due)}</small></span><span class="num">${o.none?'<span class="pill">no est.</span>':inr(o.left)}</span></li>`).join('')}</ul></div>`}).join('')||'<p class="mute">Nothing to prepare in this window.</p>'}</div>
  <div><h2>How variable bills are estimated</h2><p class="small mute">The estimate is the average of the last three months you recorded, falling back to your own estimate.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Bill</th><th>Basis</th><th class="num">Estimate</th><th class="num">Last paid</th></tr></thead><tbody>${vars.map(v=>`<tr><td>${esc(v.i.name)}</td><td class="small">${v.e.none?'<span class="pill">No estimate</span>':esc(v.e.basis)}</td><td class="num">${v.e.v?inr(v.e.v):''}</td><td class="num">${v.l?inr(v.l.amt)+'<br><span class="small mute">'+esc(v.l.date||'')+'</span>':''}</td></tr>`).join('')}</tbody></table></div></div></div></div>`;
};

function logTable(E){
  return`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>For</th><th>Mode · ref</th><th>Remarks</th><th class="num">Out</th><th class="num">In</th><th></th></tr></thead><tbody>${E.map(([k,l])=>{const it=S.items[l.item];return`<tr><td>${esc(l.date)}</td><td>${esc(it?it.name:l.desc||'Entry')}${l.kind==='part'?' <span class="pill part">Part</span>':l.kind==='skip'?' <span class="pill">Skipped</span>':''}<br><span class="small mute">${esc([l.firm||it?.firm,l.bank||it?.bank,it?.cat||l.cat].filter(Boolean).join(' · '))}</span></td><td>${esc([l.mode,l.ref].filter(Boolean).join(' · '))}</td><td>${esc(l.rem)}</td><td class="num">${l.dir!=='in'&&l.amt?inr(l.amt):''}</td><td class="num" style="color:var(--in)">${l.dir==='in'&&l.amt?inr(l.amt):''}</td><td><button class="sm" type="button" data-a="editlog" data-k="${esc(k)}">Edit</button></td></tr>`}).join('')}</tbody></table></div>`}
V.register=()=>{
  const[y,m]=S.rm,P=per(y,m),E=Object.entries(S.logs).filter(([,l])=>(l.date||'').startsWith(P)).sort((a,b)=>(b[1].date||'').localeCompare(a[1].date||'')||(b[1].ts||0)-(a[1].ts||0));
  const byD={};E.forEach(e=>(byD[e[1].date]=byD[e[1].date]||[]).push(e));
  const to=E.filter(([,l])=>l.dir!=='in').reduce((s,[,l])=>s+(+l.amt||0),0),ti=E.filter(([,l])=>l.dir==='in').reduce((s,[,l])=>s+(+l.amt||0),0);
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><div class="row"><button class="sm" data-a="rprev" aria-label="Previous month">‹</button><h1 style="margin:0">Register · ${MN[m]} ${y}</h1><button class="sm" data-a="rnext" aria-label="Next month">›</button></div><div class="row"><button class="sm" data-a="csv">Copy month as CSV</button><button class="pri" data-a="rec">+ Record payment</button></div></div>
  <p class="mute">${E.length} entries · paid out <b>${inr(to)}</b> · received <b style="color:var(--in)">${inr(ti)}</b></p>
  <form class="card" id="quick" style="margin:14px 0"><h3>Quick daily note</h3><div class="form">
  <label>Date<input type="date" name="date" value="${ymd(T)}" required></label><label class="full" style="grid-column:span 2">What was paid / received<input name="desc" required placeholder="Courier charges, petty cash top-up, advance to vendor…"></label>
  <label>Out / in<select name="dir"><option value="out">Paid out</option><option value="in">Received</option></select></label><label>Amount ₹<input type="number" step="0.01" name="amt" required></label>
  <label>Mode<select name="mode">${['Cash','Cheque','NEFT','RTGS','UPI','IMPS','SI','Card','Online'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Account<input name="bank" list="banks"></label><label class="full">Remarks<input name="rem"></label></div><p><button class="pri">Save note</button></p></form>
  ${Object.keys(byD).map(d=>{const L=byD[d],o=L.filter(([,l])=>l.dir!=='in').reduce((s,[,l])=>s+(+l.amt||0),0),i=L.filter(([,l])=>l.dir==='in').reduce((s,[,l])=>s+(+l.amt||0),0);return`<h3 style="margin-top:20px">${dd(pd(d))} <span class="mute small">· out ${inr(o)}${i?' · in '+inr(i):''}</span></h3>${logTable(L)}`}).join('')||'<p class="mute">No entries this month yet. Use “Record payment” against a scheduled item, or the quick note for anything else.</p>'}
  ${banksList()}</div>`;
};
const banksList=()=>`<datalist id="banks">${[...new Set(Object.values(S.items).map(i=>i.bank).filter(Boolean))].sort().map(b=>`<option value="${esc(b)}">`).join('')}</datalist>`;

V.schedule=()=>{
  const f=S.f,all=Object.entries(S.items);
  const cats=[...new Set(all.map(([,i])=>i.cat))].sort(),firms=[...new Set(all.map(([,i])=>i.firm).filter(Boolean))].sort();
  const q=f.q.toLowerCase(),L=all.filter(([,i])=>(!f.cat||i.cat===f.cat)&&(!f.firm||i.firm===f.firm)&&(!f.dir||i.dir===f.dir)&&(!f.st||i.status===f.st)&&(!q||[i.name,i.party,i.ref,i.bank,i.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>a[1].cat.localeCompare(b[1].cat)||(+a[1].due)-(+b[1].due));
  const opt=(a,v)=>a.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
  const fq={monthly:'Monthly',yearly:'Yearly',quarterly:'Quarterly',halfyearly:'Half-yearly'};
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><h1 style="margin:0">Schedule master</h1><button class="pri" data-a="newitem">+ Add entry</button></div>
  <p class="mute">${all.length} entries · ${all.filter(([,i])=>i.status==='active').length} active · ${all.filter(([,i])=>i.status==='review').length} need review. Only active entries count in the dashboard, calendar and fund planner.</p>
  <div class="form" style="margin:14px 0"><label>Search<input id="fq" value="${esc(f.q)}" placeholder="Name, payee, account, ref…"></label>
  <label>Category<select id="fcat"><option value="">All</option>${opt(cats,f.cat)}</select></label><label>Firm<select id="ffirm"><option value="">All</option>${opt(firms,f.firm)}</select></label>
  <label>Type<select id="fdir"><option value="">All</option><option value="out"${f.dir==='out'?' selected':''}>Payment</option><option value="in"${f.dir==='in'?' selected':''}>Receipt</option><option value="task"${f.dir==='task'?' selected':''}>Follow-up</option></select></label>
  <label>Status<select id="fst"><option value="">All</option><option value="active"${f.st==='active'?' selected':''}>Active</option><option value="review"${f.st==='review'?' selected':''}>Needs review</option><option value="closed"${f.st==='closed'?' selected':''}>Closed</option></select></label></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Category</th><th>Firm</th><th>Account · mode</th><th>Due</th><th class="num">Amount</th><th></th></tr></thead><tbody>
  ${L.map(([id,i])=>`<tr><td><b>${esc(i.name)}</b>${i.status!=='active'?` <span class="pill rev">${i.status==='review'?'Needs review':'Closed'}</span>`:''}${i.party?`<br><span class="small mute">${esc(i.party)}</span>`:''}${i.ref?`<br><span class="small mute">${esc(i.ref)}</span>`:''}</td><td>${esc(i.cat)}${i.dir==='in'?' <span class="pill in">In</span>':''}</td><td>${esc(i.firm)}</td><td>${esc([i.bank,i.mode].filter(Boolean).join(' · '))}</td><td>${i.freq==='monthly'?'Day '+esc(i.due):esc(fq[i.freq]||i.freq)+': '+esc(i.due)+' '+(i.months||[]).map(x=>MN[x-1]?.slice(0,3)).join(', ')}${i.prep&&i.freq==='monthly'&&i.dir==='out'?`<br><span class="small mute">prepare ${esc(i.prep)}</span>`:''}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):i.dir==='task'?'':`<span class="small mute">As per bill${i.est?'<br>est. '+inr(i.est):''}</span>`}</td><td><button class="sm" type="button" data-a="edititem" data-k="${id}">Edit</button></td></tr>`).join('')}</tbody></table></div></div>`;
};

V.setup=()=>{
  const H=[...(S.set.holidays||[])].sort((a,b)=>a.date.localeCompare(b.date));
  return`<div class="wrap view"><h1>Holidays &amp; settings</h1><p class="mute">The sheet's rule: if a date falls on a Sunday or holiday, prepare one working day before. These settings drive that rule everywhere.</p>
  <div class="grid2"><div><h2>Bank holidays</h2><form class="row" id="holF"><label style="flex:1 1 140px">Date<input type="date" name="date" required></label><label style="flex:2 1 200px">Name<input name="name" placeholder="Sankranti"></label><button class="pri" style="align-self:flex-end">Add</button></form>
  <ul class="list" style="margin-top:10px">${H.map(h=>`<li><span class="d" style="width:auto">${esc(h.date)}</span><span class="t">${esc(h.name)}</span><button class="sm" type="button" data-a="delhol" data-k="${esc(h.date)}">Remove</button></li>`).join('')||'<li class="mute">No holidays added. Sundays are always treated as holidays.</li>'}</ul></div>
  <div><h2>Rules</h2><form id="setF" class="form" style="grid-template-columns:1fr">
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" name="sat24" style="width:22px;min-height:22px"${S.set.sat24?' checked':''}> Treat 2nd and 4th Saturdays as bank holidays</label>
  <label>Buffer on variable bills (%)<input type="number" name="buffer" min="0" max="100" value="${+S.set.buffer||0}"></label>
  <label>Prepare annual / periodic payments this many days early<input type="number" name="lead" min="0" max="60" value="${+S.set.lead||7}"></label>
  <p><button class="pri">Save settings</button></p></form>
  <h2 style="margin-top:20px">Data</h2><p class="small mute">Copy everything (schedule, register, settings) as JSON for a backup.</p><button class="sm" data-a="json">Copy backup JSON</button></div></div></div>`;
};

/* ---------- dialogs ---------- */
const dlg=$('#dlg');let onSave=null;
function openDlg(body,ft,save){$('#dlgBody').innerHTML=body;$('#dlgFt').innerHTML=ft;onSave=save;if(!dlg.open)dlg.showModal()}
$('#dlgForm').addEventListener('submit',async e=>{const v=e.submitter&&e.submitter.value;if(v==='cancel'||!onSave)return;e.preventDefault();const fd=Object.fromEntries(new FormData(e.target));const ok=await onSave(v,fd);if(ok!==false)dlg.close()},sig);
function recDlg(key,date,logId){
  let l=logId?{...S.logs[logId]}:null,it=null,o=null;
  if(key){const[id,p]=key.split('|');it=S.items[id];const[yy,mm]=p.split('-').map(Number);o=occ(yy,mm-1).find(x=>x.id===id)}
  if(l&&l.item){it=S.items[l.item]}
  const cur=occ(...S.ym).filter(x=>x.it.dir!=='task'||key);
  const sel=l?l.item||'':o?o.id:'';
  const v=l||{date:date||ymd(T),dir:it?.dir==='in'?'in':'out',amt:o?Math.round(o.left*100)/100||'':'',mode:it?.mode||'',bank:it?.bank||'',kind:'paid',per:o?.per||per(...S.ym)};
  const body=`<h2>${logId?'Edit entry':o?esc(o.it.name):'Record payment'}</h2>${o?`<p class="small mute">${esc(o.it.cat)} · due ${dd(o.due)} · expected ${o.it.dir==='task'?'—':inr(o.exp)}${o.got?' · already recorded '+inr(o.got):''}${o.it.notes?'<br>'+esc(o.it.notes):''}</p>`:''}
  <div class="form">${o||l?.item?`<input type="hidden" name="item" value="${esc(sel)}">`:`<label class="full">Against scheduled item<select name="item"><option value="">None — one-off entry</option>${cur.map(x=>`<option value="${x.id}">${dd(x.due)} · ${esc(x.it.name)}${x.st==='done'?' (paid)':''}</option>`).join('')}</select></label>`}
  ${!o&&!(l&&l.item)?`<label class="full">Description (for one-off entries)<input name="desc" value="${esc(v.desc)}"></label>`:''}
  <label>Date<input type="date" name="date" value="${esc(v.date)}" required></label><label>For month<input type="month" name="per" value="${esc(v.per)}"></label>
  <label>Out / in<select name="dir"><option value="out"${v.dir!=='in'?' selected':''}>Paid out</option><option value="in"${v.dir==='in'?' selected':''}>Received</option></select></label>
  <label>Amount ₹<input type="number" step="0.01" name="amt" value="${esc(v.amt)}"></label>
  <label>Status<select name="kind"><option value="paid"${v.kind==='paid'?' selected':''}>Paid / received in full</option><option value="part"${v.kind==='part'?' selected':''}>Part payment</option><option value="skip"${v.kind==='skip'?' selected':''}>Not payable this month</option></select></label>
  <label>Mode<input name="mode" list="modes" value="${esc(v.mode)}"></label><label>Account<input name="bank" list="banks" value="${esc(v.bank)}"></label><label>Cheque no. / UTR<input name="ref" value="${esc(v.ref)}"></label>
  <label class="full">Remarks<textarea name="rem" rows="2">${esc(v.rem)}</textarea></label></div>
  <datalist id="modes">${['Cheque','NEFT','RTGS','UPI','IMPS','SI','Autodebit','Online','Cash','Card'].map(x=>`<option value="${x}">`).join('')}</datalist>${banksList()}`;
  openDlg(body,`${logId?'<button value="del" class="sm" style="margin-right:auto">Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(b,fd)=>{
    if(b==='del'){return confirmDel('this entry',()=>wr('logs',logId,null))}
    const d={item:fd.item||'',date:fd.date,per:fd.per||fd.date.slice(0,7),dir:fd.dir,amt:fd.amt===''?0:+fd.amt,kind:fd.kind,mode:fd.mode,bank:fd.bank,ref:fd.ref,rem:fd.rem,desc:fd.desc||l?.desc||'',ts:l?.ts||Date.now()};
    if(!d.item&&!d.desc){alertMsg('Add a description for a one-off entry.');return false}
    await wr('logs',logId||null,d);
  });
}
const CATS={
 'Credit Cards':{dir:'out',due:5,prep:1,mode:'Online',var:1,party:'Card issuer (bank)',name:m=>[m.issuer||'Credit Card',m.holder&&'('+m.holder+')',m.last4&&'•••• '+m.last4].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['issuer','Issuing bank','text','ICICI, HDFC, SBI, Amex'],['holder','Card holder','text','PSM, SBA, PKR'],['last4','Card last 4 digits','last4'],['stmt','Statement date (day)','day'],['limit','Credit limit ₹','num'],['autodebit','Auto-debit set up?','yn']]},
 'EMI':{dir:'out',due:5,prep:4,mode:'SI',var:0,party:'Lender',name:m=>[m.lender,m.ltype,m.asset&&'– '+m.asset].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['lender','Lender','text','KVB, ICICI, HDFC'],['ltype','Loan type','sel',['Home Loan','Property Loan','Car Loan','Business Loan','Godown Loan','Personal Loan','Other']],['asset','Property / vehicle financed','text'],['last4','Loan account last 4 digits','last4'],['sanction','Sanctioned amount ₹','num'],['outstanding','Outstanding principal ₹','num'],['rate','Interest rate % p.a.','num'],['start','First EMI date','date'],['end','Last EMI date','date','end']]},
 'Rent':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Landlord',name:m=>[m.premises||'Rent','rent'].join(' '),
  f:[['premises','Premises / office','text','Hyderabad office, Chennai office'],['start','Lease start','date'],['end','Lease end','date','end'],['esc','Escalation %','num'],['nextinc','Next increment date','date'],['deposit','Security deposit paid ₹','num'],['tds','TDS deducted?','yn']]},
 'Rent Receipt':{dir:'in',due:5,mode:'NEFT',var:0,party:'Tenant',name:m=>'Rent – '+(m.tenant||'Tenant')+(m.premises?' ('+m.premises+')':''),
  f:[['tenant','Tenant name','text'],['premises','Property / location','text','Dabagardens, Jagadamba'],['base','Monthly rent excl. GST ₹','num'],['gst','GST charged?','yn'],['tdsp','TDS % deducted by tenant','num'],['start','Lease start','date'],['end','Lease end','date','end'],['esc','Escalation %','num'],['nextinc','Next increment date','date'],['deposit','Security deposit held ₹','num']]},
 'Maintenance':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Association / society',name:m=>(m.unit||'Flat')+' maintenance',
  f:[['unit','Flat / unit','text','Flat 501 & 601'],['building','Building / complex','text']]},
 'Electricity':{dir:'out',due:15,prep:10,mode:'Cheque',var:1,party:'DISCOM',partyDef:'APEPDCL',name:m=>(m.discom||'APEPDCL')+' – '+(m.premises||'Service '+(m.svc||'')),ref:m=>m.svc,
  f:[['svc','Service (consumer) number','text'],['premises','Premises / floor','text','BRBS 1st floor, Godown 2'],['consumer','Name on bill','text'],['discom','DISCOM','sel',['APEPDCL','APSPDCL','APCPDCL','TGSPDCL','TGNPDCL','Other']],['load','Connected load / category','text','LT-II commercial']]},
 'Telephone':{dir:'out',due:19,prep:15,mode:'Cheque',var:1,party:'Provider',name:m=>(m.provider||'Phone')+' '+(m.number||''),ref:m=>m.number,
  f:[['number','Phone / account number','text'],['provider','Provider','sel',['BSNL','Airtel','Jio','Vi','ACT','Other']],['consumer','Name on bill','text'],['plan','Plan','text']]},
 'Statutory':{dir:'out',due:7,prep:6,mode:'Online',var:1,party:'Department',name:m=>(m.tax||'Statutory')+(m.reg?' – '+m.reg:''),
  f:[['tax','Tax / filing','sel',['TDS','GST payment & 3B','GSTR-1','Professional Tax','Advance Tax','PF','ESI','Other']],['reg','Registration (GSTIN / TAN / PT no.)','text'],['form','Challan / return form','text','ITNS 281, PMT-06']]},
 'Club Bills':{dir:'out',due:5,prep:1,mode:'Cheque',var:1,party:'Club',partyDef:'Waltair Club',name:m=>(m.club||'Waltair Club')+' – '+(m.member||'')+(m.mno?' ('+m.mno+')':''),ref:m=>m.mno,
  f:[['club','Club','text'],['member','Member name','text'],['mno','Membership no.','text'],['bill','Bill received around (day)','day']]},
 'Chits':{dir:'out',due:5,prep:1,mode:'Cheque',var:0,party:'Chit company',name:m=>(m.company||'Chit')+(m.chitno?' – '+m.chitno:''),ref:m=>m.chitno,
  f:[['company','Chit company','text'],['chitno','Chit / group no.','text'],['value','Chit value ₹','num'],['inst','Total instalments','num'],['paid','Instalments paid so far','num'],['end','Last instalment date','date','end'],['prized','Prized (bid) already?','yn']]},
 'Interest':{dir:'out',due:1,prep:1,mode:'Cheque',var:1,party:'Lender',name:m=>'Interest – '+(m.lender||'unsecured loan'),
  f:[['lender','Lender name','text'],['principal','Principal ₹','num'],['rate','Interest rate % p.a.','num'],['tds','TDS on interest?','yn'],['since','Loan taken on','date']]},
 'OD Interest':{dir:'out',due:31,prep:28,mode:'Cheque',var:1,party:'Bank',name:m=>'OD interest – '+(m.bank||''),
  f:[['bank','Bank','text'],['odlimit','OD / CC limit ₹','num'],['rate','Interest rate % p.a.','num'],['renew','Limit renewal date','date']]},
 'Life Insurance':{dir:'out',due:28,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer,m.plan,m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['insurer','Insurer','text','LIC of India, HDFC Life'],['plan','Plan name','text'],['insured','Life insured','text'],['last4','Policy no. last 4 digits','last4'],['sa','Sum assured ₹','num'],['nominee','Nominee','text'],['ppt','Last premium date','date','end'],['maturity','Maturity date','date']]},
 'Health Insurance':{dir:'out',due:25,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer||'Health insurance',m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['insurer','Insurer','text'],['insured','Persons covered','text'],['last4','Policy no. last 4 digits','last4'],['sa','Sum insured ₹','num'],['renew','Policy end date','date']]},
 'Vehicle Insurance':{dir:'out',due:27,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.vehicle,m.regno,m.owner&&'– '+m.owner].filter(Boolean).join(' '),
  f:[['regno','Registration no.','text','AP39 DZ 1234'],['vehicle','Make / model','text'],['owner','Registered owner','text'],['insurer','Insurer','text'],['cover','Cover','sel',['Comprehensive','Own damage','Third party']],['idv','IDV ₹','num'],['renew','Policy end date','date']]},
 'Property Tax':{dir:'out',due:30,freq:'yearly',months:[4],mode:'Online',var:0,party:'Municipal body',partyDef:'GVMC',name:m=>'Property tax – '+(m.property||m.asn||''),ref:m=>m.asn,
  f:[['asn','Assessment number','text'],['property','Property','text'],['owner','Owner name','text'],['address','Address','text'],['half','Paying half-yearly?','yn']]},
 'Follow-up':{dir:'task',due:1,prep:1,mode:'',var:0,party:'Responsible person',name:m=>m.task||'',
  f:[['task','What has to be done','text'],['who','Who does it','text'],['proof','Proof / output','text','Mail sent, Tally entry, signed register']]},
};
const REFK={Electricity:'svc',Telephone:'number','Club Bills':'mno','Property Tax':'asn',Chits:'chitno'};
const metaFill=(m,i)=>{m=m||{};const r={...m};if(!i)return r;if(REFK[i.cat]&&i.ref&&!r[REFK[i.cat]])r[REFK[i.cat]]=i.ref;
  const nm=i.name||'',l4=(i.ref||'').match(/(\d{4}|XX\d{2})$/);
  if(l4&&!r.last4)r.last4=l4[1];if(i.end&&!r.end)r.end=i.end;return r};
function catFields(cat,m,isNew){
  const p=CATS[cat];if(!p)return'<p class="small mute">No extra details for this category. Pick a listed category to get its questions.</p>';
  return`<h3 style="margin-top:4px">${esc(cat)} details</h3><div class="form">${p.f.map(([k,l,t,x,e])=>{const v=m[k]??'';const n='m_'+k;
    if(t==='sel')return`<label>${l}<select name="${n}"><option value=""></option>${x.map(o=>`<option${o===v?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
    if(t==='yn')return`<label>${l}<select name="${n}"><option value=""></option><option${v==='Yes'?' selected':''}>Yes</option><option${v==='No'?' selected':''}>No</option></select></label>`;
    if(t==='last4')return`<label>${l}<input name="${n}" value="${esc(v)}" maxlength="4" pattern="(\\d{4}|XX\\d{2})" inputmode="numeric" placeholder="1234"></label>`;
    if(t==='day')return`<label>${l}<input type="number" min="1" max="31" name="${n}" value="${esc(v)}"></label>`;
    if(t==='num')return`<label>${l}<input type="number" step="0.01" name="${n}" value="${esc(v)}"></label>`;
    if(t==='date')return`<label>${l}<input type="date" name="${n}" value="${esc(v)}"></label>`;
    return`<label>${l}<input name="${n}" value="${esc(v)}"${x?` placeholder="${esc(x)}"`:''}></label>`}).join('')}</div>`;
}
function applyPreset(cat,force){
  const p=CATS[cat],F=$('#dlgForm');if(!F)return;
  $('#catBox').innerHTML=catFields(cat,S.dm||{},force);
  const lab=$('#partyLab');if(lab)lab.firstChild.textContent=p?p.party:'Payee / party';
  if(p&&force){const set=(n,v)=>{const el=F.elements[n];if(el&&v!=null)el.value=v};
    set('dir',p.dir);set('freq',p.freq||'monthly');set('due',p.due);set('prep',p.prep??'');set('mode',p.mode);set('months',(p.months||[]).join(','));
    if(p.partyDef&&!F.elements.party.value)set('party',p.partyDef);
    if(p.var)set('amt','');}
  syncDlg();
}
function syncDlg(){const F=$('#dlgForm');if(!F||!F.elements.freq)return;const dir=F.elements.dir.value,fq=F.elements.freq.value;
  const show=(id,on)=>{const e=$('#'+id);if(e)e.classList.toggle('hide',!on)};
  show('fMonths',fq!=='monthly');show('fAmt',dir!=='task');show('fEst',dir!=='task');show('fBank',dir!=='task');show('fMode',dir!=='task');show('fPrep',dir!=='in')}
function itemDlg(id){
  const i=id?S.items[id]:{name:'',cat:'',dir:'out',firm:'',bank:'',mode:'',due:5,prep:1,amt:'',est:'',freq:'monthly',months:[],status:'active',notes:'',ref:'',party:''};
  S.dm=metaFill(i.meta,id?i:null);
  const known=Object.keys(CATS),other=[...new Set(Object.values(S.items).map(x=>x.cat))].filter(c=>!known.includes(c)).sort();
  const firms=[...new Set(Object.values(S.items).flatMap(x=>(x.firm||'').split(/,\s*/)).filter(Boolean))].sort();
  const body=`<h2>${id?'Edit entry':'New schedule entry'}</h2>
  <div class="form"><label class="full">Category — pick this first; the questions below change to suit it<select name="cat" id="catSel" required><option value="">Choose a category…</option>${known.map(c=>`<option${c===i.cat?' selected':''}>${esc(c)}</option>`).join('')}${other.map(c=>`<option${c===i.cat?' selected':''}>${esc(c)}</option>`).join('')}<option value="__new">Other (new category)…</option></select></label>
  <label class="full hide" id="newCat">New category name<input name="newcat"></label></div>
  <div id="catBox" class="card" style="margin:14px 0;background:var(--soft);border:0">${i.cat?catFields(i.cat,S.dm):'<p class="small mute">Pick a category to see the questions for it.</p>'}</div>
  <h3>Schedule &amp; payment</h3><div class="form">
  <label class="full">Name<input name="name" value="${esc(i.name)}" placeholder="Leave blank to build it from the details above"></label>
  <label>Type<select name="dir"><option value="out"${i.dir==='out'?' selected':''}>Payment</option><option value="in"${i.dir==='in'?' selected':''}>Receipt</option><option value="task"${i.dir==='task'?' selected':''}>Follow-up task</option></select></label>
  <label>Firm<input name="firm" list="firms" value="${esc(i.firm)}"></label><label id="partyLab">${esc(CATS[i.cat]?.party||'Payee / party')}<input name="party" value="${esc(i.party)}"></label>
  <label id="fBank">Bank account<input name="bank" list="banks" value="${esc(i.bank)}"></label><label id="fMode">Mode<input name="mode" list="modes" value="${esc(i.mode)}"></label>
  <label>Frequency<select name="freq">${[['monthly','Monthly'],['quarterly','Quarterly'],['halfyearly','Half-yearly'],['yearly','Yearly']].map(([k,v])=>`<option value="${k}"${i.freq===k?' selected':''}>${v}</option>`).join('')}</select></label>
  <label id="fMonths">Months (e.g. 3 or 3,6,9,12)<input name="months" value="${esc((i.months||[]).join(','))}"></label>
  <label>Due day (31 = month end)<input type="number" min="1" max="31" name="due" value="${esc(i.due)}" required></label><label id="fPrep">Prepare on day<input type="number" min="1" max="31" name="prep" value="${esc(i.prep)}"></label>
  <label id="fAmt">Fixed amount ₹ (blank = as per bill)<input type="number" step="0.01" name="amt" value="${esc(i.amt)}"></label><label id="fEst">Your estimate ₹ (variable bills)<input type="number" step="0.01" name="est" value="${esc(i.est)}"></label>
  <label>Status<select name="status">${[['active','Active'],['review','Needs review'],['closed','Closed']].map(([k,v])=>`<option value="${k}"${i.status===k?' selected':''}>${v}</option>`).join('')}</select></label>
  <label class="full">Notes / standing instructions<textarea name="notes" rows="2">${esc(i.notes)}</textarea></label></div>
  <datalist id="firms">${firms.map(c=>`<option value="${esc(c)}">`).join('')}</datalist><datalist id="modes">${['Cheque','NEFT','RTGS','UPI','IMPS','SI','Autodebit','Online','Cash','Card'].map(x=>`<option value="${x}">`).join('')}</datalist>${banksList()}
  ${id?`<h3 style="margin-top:16px">History</h3>${logsFor(id).length?logTable(logsFor(id).slice(0,12).map(l=>[l._id,l])):'<p class="small mute">Nothing recorded yet.</p>'}`:''}`;
  openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto">Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(b,fd)=>{
    if(b==='del')return confirmDel('“'+i.name+'”',()=>wr('items',id,null));
    const n=v=>v===''||v==null?null:+v;
    const cat=fd.cat==='__new'?(fd.newcat||'').trim():fd.cat;if(!cat){alertMsg('Choose a category.');return false}
    const p=CATS[cat],meta={};for(const[k,v]of Object.entries(fd))if(k.startsWith('m_')&&v!=='')meta[k.slice(2)]=v;
    let name=fd.name.trim();if(!name&&p)name=p.name(meta).trim();if(!name){alertMsg('Give the entry a name.');return false}
    let ref=i.ref||'';if(p&&p.ref){const r=p.ref(meta);if(r)ref=r}
    const ef=p&&p.f.find(f=>f[2]==='date'&&f[3]==='end'),end=(ef&&meta[ef[0]])||'';
    const d={name,cat,dir:fd.dir,firm:fd.firm,party:fd.party,bank:fd.bank,mode:fd.mode,ref,freq:fd.freq,months:fd.months.split(/[ ,]+/).map(Number).filter(x=>x>=1&&x<=12),due:+fd.due,prep:n(fd.prep),amt:n(fd.amt),est:n(fd.est),status:fd.status,notes:fd.notes,meta,end};
    if(d.freq!=='monthly'&&!d.months.length){alertMsg('Enter the month(s) for a non-monthly entry.');return false}
    d.var=d.amt==null;
    await wr('items',id||null,d);
  });
  syncDlg();
}
function confirmDel(what,fn){openDlg(`<h2>Delete ${esc(what)}?</h2><p>This cannot be undone.</p>`,`<button value="cancel">Keep</button><button value="yes" class="pri">Delete</button>`,async b=>{if(b==='yes')await fn()});return false}
function alertMsg(t){banner(t,1);setTimeout(()=>banner(''),5000)}
function banner(t,warn){$('#banner').classList.toggle('hide',!t);$('#bannerTxt').textContent=t;$('#bannerTxt').classList.toggle('warn',!!warn)}

/* ---------- storage (REST-backed) ---------- */
async function wr(col,id,data){
  try{
    const m=col==='logs'?S.logs:S.items;
    if(data===null){await store.remove(col,id);delete m[id];}
    else if(id){await store.set(col,id,data);m[id]=data;}
    else{const newId=await store.add(col,data);m[newId]=data;}
    render();
  }catch(e){alertMsg(e&&e.code==='quota_exceeded'?'Storage is full: delete old register entries to add more.':e&&e.code==='invalid_argument'?'You have view-only access, so changes cannot be saved.':'Could not save: '+(e&&e.message||e))}
}
async function saveSet(p){S.set={...S.set,...p};try{await store.saveSettings(S.set)}catch(e){alertMsg((e&&e.message)?'Could not save settings: '+e.message:'Could not save settings.')}render()}
async function boot(){
  try{
    const data=await store.load();
    S.items=data.items||{};S.logs=data.logs||{};if(data.settings)S.set={...S.set,...data.settings};
    S.live=true;banner('');render();
  }catch(e){
    S.live=true;banner('Your data could not be reached. '+((e&&e.message)||'')+' You can keep working but changes may not be saved.',1);render();
  }
}

/* ---------- render & events ---------- */
let rq=0;function render(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;if(!S.live)return;
  if(dlg.open)return;
  const v=V[S.view]?S.view:'dashboard';wd.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+v));
  const ae=document.activeElement,aid=ae&&ae.id,pos=ae&&ae.selectionStart;
  $('#main').innerHTML=Object.keys(S.items).length||v==='setup'?V[v]():`<div class="wrap"><h1>No schedule yet</h1><p class="mute">Add your first recurring payment or receipt to start.</p><button class="pri" data-a="newitem">+ Add entry</button></div>`;
  if(v==='dashboard')drawCurve();
  if(aid){const el=wd.querySelector('#'+(window.CSS&&CSS.escape?CSS.escape(aid):aid));if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
})}
dlg.addEventListener('close',()=>render(),sig);
function route(){S.view=(location.hash||'#dashboard').slice(1);render()}
window.addEventListener('hashchange',route,sig);
const mv=(k,d)=>{let[y,m]=S[k];m+=d;if(m<0){m=11;y--}if(m>11){m=0;y++}S[k]=[y,m];S.sel=null;render()};
wd.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,k=b.dataset.k;
  if(a==='rev'){S.f.st='review'}
  if(a==='mprev')mv('ym',-1);else if(a==='mnext')mv('ym',1);else if(a==='mnow'){S.ym=[T.getFullYear(),T.getMonth()];render()}
  else if(a==='rprev')mv('rm',-1);else if(a==='rnext')mv('rm',1);
  else if(a==='day'){S.sel=+k;render();setTimeout(()=>$('#dayPanel')?.scrollIntoView({behavior:'smooth',block:'nearest'}),50)}
  else if(a==='rec'){e.preventDefault();recDlg(k,b.dataset.d)}
  else if(a==='editlog'){e.preventDefault();recDlg(null,null,k)}
  else if(a==='newitem')itemDlg(null);else if(a==='edititem'){e.preventDefault();itemDlg(k)}
  else if(a==='hz'){S.hz=k;render()}
  else if(a==='delhol')saveSet({holidays:(S.set.holidays||[]).filter(h=>h.date!==k)});
  else if(a==='csv'){const[y,m]=S.rm,P=per(y,m),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    const rows=[['Date','For month','Item','Category','Firm','Account','Direction','Amount','Status','Mode','Cheque/UTR','Remarks']].concat(Object.values(S.logs).filter(l=>(l.date||'').startsWith(P)).sort((a,b)=>a.date.localeCompare(b.date)).map(l=>{const it=S.items[l.item]||{};return[l.date,l.per,it.name||l.desc,it.cat||'',l.firm||it.firm||'',l.bank,l.dir==='in'?'In':'Out',l.amt,l.kind,l.mode,l.ref,l.rem]}));
    copy(rows.map(r=>r.map(q).join(',')).join('\n'),'CSV for '+MN[m]+' copied. Paste it into Excel.')}
  else if(a==='json')copy(JSON.stringify({items:S.items,logs:S.logs,settings:S.set},null,1),'Backup copied to the clipboard.');
},sig);
function copy(t,msg){navigator.clipboard.writeText(t).then(()=>{banner(msg);setTimeout(()=>banner(''),4000)},()=>alertMsg('Copy was blocked by the browser.'))}
wd.addEventListener('input',e=>{const id=e.target.id;
  if(id==='fq'){S.f.q=e.target.value;render()}
  if(id==='bufIn'){clearTimeout(S.bt);S.bt=setTimeout(()=>saveSet({buffer:Math.max(0,Math.min(100,+e.target.value||0))}),600)}},sig);
wd.addEventListener('change',e=>{const t=e.target;
  if(t.id==='catSel'){const nc=$('#newCat');nc&&nc.classList.toggle('hide',t.value!=='__new');S.dm={...S.dm};$('#dlgForm').querySelectorAll('[name^=m_]').forEach(x=>{if(x.value)S.dm[x.name.slice(2)]=x.value});applyPreset(t.value,true);return}
  if(t.form&&t.form.id==='dlgForm'&&(t.name==='dir'||t.name==='freq')){syncDlg();return}
  const mm={fcat:'cat',ffirm:'firm',fdir:'dir',fst:'st'}[e.target.id];if(mm){S.f[mm]=e.target.value;render()}},sig);
wd.addEventListener('submit',async e=>{const f=e.target;
  if(f.id==='quick'){e.preventDefault();const d=Object.fromEntries(new FormData(f));await wr('logs',null,{item:'',desc:d.desc,date:d.date,per:d.date.slice(0,7),dir:d.dir,amt:+d.amt,kind:'paid',mode:d.mode,bank:d.bank,ref:'',rem:d.rem,ts:Date.now()});f.reset()}
  if(f.id==='holF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({holidays:[...(S.set.holidays||[]).filter(h=>h.date!==d.date),{date:d.date,name:d.name||'Holiday'}]})}
  if(f.id==='setF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({sat24:!!d.sat24,buffer:+d.buffer||0,lead:+d.lead||7})}
},sig);
route();boot();

  return () => { ac.abort(); mo.disconnect(); S.ro && S.ro.disconnect(); host.innerHTML = ''; };
}
