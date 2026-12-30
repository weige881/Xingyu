/** 本地盲评的题目与判读。只接受同批、完整的匿名问卷。不计入产品端赞踩。 */
export const scenarios=[
 ['independent','逐步-01','scene'],['independent','逐步-02','direct'],
 ['independent','逐步-03','scene'],['independent','逐步-04','pace'],
 ['reserve','逐步-02','direct'],['development','逐步-01','scene'],
 ['development','逐步-05','time'],['development','逐步-07','direct']
]
const pairs=new Map(scenarios.map(([set,task,other])=>[set+'/'+task,other]))
const choices=['甲','乙','都可以','都不选']
const validScore=n=>Number.isInteger(n)&&n>=1&&n<=5
const digest=v=>typeof v==='string'&&/^[a-f0-9]{16}$/.test(v)
function ballot(v){
 if(v?.format!=='xy-blind-v1'||typeof v.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v.id))return
 const m=v.meta
 if(!m||![m.engine,m.planner,m.catalog].every(digest)||!/^\d{4}-\d{2}-\d{2}$/.test(m.today)||!Array.isArray(v.results)||v.results.length!==pairs.size)return
 const seen=new Set(),answers=[]
 for(const row of v.results){
  const expected=pairs.get(row?.caseId)
  if(!expected||seen.has(row.caseId)||!choices.includes(row.pick)||!Array.isArray(row.options)||row.options.length!==2)return
  const [a,b]=row.options
  if(a?.side!=='甲'||b?.side!=='乙'||!row.options.every(q=>validScore(q.feel)&&validScore(q.fit)))return
  if(!row.options.some(q=>q.policy==='gentle')||!row.options.some(q=>q.policy===expected))return
  seen.add(row.caseId)
  for(const {side,policy,feel,fit} of row.options)answers.push({policy,feel,fit,prefer:row.pick===side,match:expected,pick:row.pick})
 }
 return {id:v.id.toLowerCase(),batch:[m.engine,m.planner,m.catalog,m.today].join(' · '),answers}
}
export function combineBallots(values){
 const summary={count:0,duplicates:0,invalid:0,groups:[]},groups=new Map(),ids=new Set()
 for(const input of values){
  const vote=ballot(input)
  if(!vote){summary.invalid++;continue}
  if(ids.has(vote.id)){summary.duplicates++;continue}
  const {id,batch,answers}=vote
  ids.add(id);summary.count++
  if(!groups.has(batch))groups.set(batch,{batch,count:0,scores:{},pairs:{}})
  const g=groups.get(batch)
  g.count++
  for(const r of answers){
   const s=g.scores[r.policy]??={n:0,feel:0,fit:0}
   s.n++;s.feel+=r.feel;s.fit+=r.fit
   if(r.policy!=='gentle')continue
   const p=g.pairs[r.match]??={n:0,gentle:0,other:0,either:0,neither:0}
   p.n++
   if(r.pick==='都可以')p.either++
   else if(r.pick==='都不选')p.neither++
   else if(r.prefer)p.gentle++
   else p.other++
  }
 }
 summary.groups=[...groups.values()]
 return summary
}
