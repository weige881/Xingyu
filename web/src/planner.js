import { candidates,here,locate,km,labels,rail,noun } from './catalog.js'
export const fmt=m=>Number.isFinite(m)?`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.round(m%60)).padStart(2,'0')}`:'待定'
export const span=m=>m>=60?Math.floor(m/60)+' 小时'+(m%60?' '+(m%60)+' 分':''):m+' 分钟'
export const transportNames={mixed:'少走路',walking:'步行',driving:'驾车',transit:'公共交通'}
export const dateAdd=(str,d=0)=>{
 const date=new Date(str?str+'T12:00:00+08:00':Date.now())
 if(!Number.isFinite(date.getTime()))return ''
 return new Date(date.getTime()+86400000*d+28800000).toISOString().slice(0,10)
}
export function dayLabel(str,d=0){
 if(!str)return '第 '+(d+1)+' 天'
 const s=dateAdd(str,d),date=new Date(s+'T12:00:00+08:00')
 return `${date.getUTCMonth()+1} 月 ${date.getUTCDate()} 日 · 周${'日一二三四五六'[date.getUTCDay()]}`
}
const graph=new Map()
for(const line of rail.lines){
 const stops=line.stations.split(' ')
 if(line.loop)stops.push(stops[0])
 stops.forEach((name,k)=>{
  if(!graph.has(name))graph.set(name,[])
  for(const next of [stops[k-1],stops[k+1]])if(next&&next!==name)graph.get(name).push({name:next,line:line.name})
 })
}
export function railRoute(from,to,priority='time'){
 const station=s=>{
  const v=String(s||'').replace(/地铁|\s/g,'').replace(/^(北邮|北京邮电大学)(西土城)?(校区)?$/,'西土城')
  return graph.has(v)?v:v.replace(/站$/,'')
 }
 const x=station(from),y=station(to)
 if(!x||!y||!graph.has(x)||!graph.has(y)||x===y)return null
 const q=[{at:x,path:[],cost:0}],seen=new Set()
 while(q.length){
  q.sort((a,b)=>b.cost-a.cost)
  const {at,path,cost}=q.pop()
  if(at===y){
   const seg=[]
   for(const it of path){
    if(seg.at(-1)?.line===it.line){seg.at(-1).last=it.name;seg.at(-1).count++}
    else seg.push({line:it.line,last:it.name,count:1})
   }
   return {text:x+' → '+seg.map(a=>a.line+' '+a.count+' 站到'+a.last).join('，换 '),minutes:path.length*3+(seg.length-1)*8+12,transfers:seg.length-1,stops:path.length}
  }
  const id=at+'/'+path.at(-1)?.line
  if(seen.has(id))continue
  seen.add(id)
  for(const edge of graph.get(at)||[]){
   if(!seen.has(edge.name+'/'+edge.line))q.push({at:edge.name,path:[...path,edge],cost:cost+3+(path.length&&path.at(-1).line!==edge.line?(priority==='transfers'?graph.size*8:8):0)})
  }
 }
 return null
}
export function legOptions(a,b,firstOrigin){
 let d=km(a?.xy||firstOrigin,b?.xy)
 if(d===null||a&&a.city!==b?.city||a?.live!==b?.live&&!!(a?.live||b?.live))return []
 const dist=Math.max(0.1,Math.round(d*13)/10)
 const route=b.city==='北京'?railRoute(a?.station,b?.station):null
 return [
  ...(dist<=7?[{mode:'walking',label:'步行',minutes:Math.max(4,Math.ceil(dist*14)),dist}]:[]),
  {mode:'transit',label:route?'轨道参考':'公交估时',minutes:route?.minutes||Math.ceil(16+dist*3.8),hint:route?.text,dist},
  {mode:'driving',label:'打车 / 自驾',minutes:Math.ceil(10+dist*2.9),dist}
 ]
}
// 关门提示来自地点资料，只作排程风险，不当作实时营业结论。
export function closureHint(p,date){
 if(!date||!p)return ''
 const day=new Date(date+'T12:00:00+08:00').getUTCDay()
 if(day===1&&p.tags.includes('mon'))return '周一可能闭馆，先确认开放'
 if(day===4&&p.tags.includes('thu'))return '周四可能闭馆，先确认开放'
 return ''
}
export function score(p,f={},near){
 if((f.exclude||[]).includes(p.id)||(f.city&&p.city!==f.city))return -Infinity
 if(f.blockTags?.some(t=>p.tags.includes(t)))return -Infinity
 if(f.budget!=null&&(Number(f.budget)<(p.budget||0)||Number(f.budget)===0&&p.budget==null))return -Infinity
 const tags=[...(f.tags||[])]
 if(f.company==='亲子')tags.push('family')
 if(['长辈','父母'].includes(f.company))tags.push('easy','sit')
 const pos=locate(f.origin,p.city)
 const d=p.live&&!f.liveOrigin?null:km(pos,p.xy)
 if(d!=null&&f.radius&&d>Number(f.radius))return -Infinity
 if(d!=null&&f.walkLimit&&Math.ceil(d*1.3*14)>f.walkLimit)return -Infinity
 let rank=[...new Set(tags)].reduce((v,t)=>v+(p.tags.includes(t)?t==='quiet'||t==='water'?5:3:0),0)
 if(tags.includes('quiet')&&p.tags.includes('busy'))rank-=8
 for(const key of ['tea','coffee','animal','night'])if(tags.includes(key)&&p.tags.includes(key))rank+=6
 if(p.tags.includes('excursion'))rank-=f.half||f.limitMinutes!=null&&f.limitMinutes<180?90:16
 if(f.pace==='慢慢来'&&p.tags.includes('stairs'))rank-=8
 if(f.rain&&!p.tags.includes('indoor'))rank-=10
 if(closureHint(p,f.date))rank-=30
 if(f.half==='晚上'&&p.window&&p.window[1]<1140)rank-=20
 rank+=p.photo?1:0
 if(d!==null)rank-=Math.min(d/1.1,18)
 if(near?.xy&&near.live===p.live)rank-=Math.min(18,km(p.xy,near.xy)*2.5)
 return rank
}
export function rankPlaces(f,near,omit=[]){
 return candidates().filter(p=>!omit.includes(p.id)).map(p=>[p,score(p,f,near)]).filter(x=>Number.isFinite(x[1])).sort((a,b)=>b[1]-a[1]).map(x=>x[0])
}
export function why(p,f){
 const hits=p.tags.filter(t=>f.tags?.includes(t)).map(t=>labels[t]).filter(Boolean)
 const at=locate(f.origin,p.city)
 const distance=at&&p.xy&&!p.live?`距${f.origin}直线约 ${km(at,p.xy).toFixed(1)} 公里。`:''
 return (hits.length?'符合你想要的「'+hits.slice(0,2).join('、')+'」。':'')+distance+(p.detail||p.title)
}
const cityTime=city=>city+'这段可用时间与建议游览时段冲突，至少留十分钟停留。可以换个时间或改选其他地点。'
export function makePlan(f={},selected=[],options={}){
 const locations=selected.map(here).filter(Boolean)
 const cs=[...new Set([...(options.cities||[]),...locations.map(p=>p.city)])]
 if(!cs.length)cs.push(f.city||'北京')
 if(cs.length>1&&(f.half||f.days&&Number(f.days)<cs.length))return {error:'这段行程有 '+cs.length+' 座城市。按每天一座城至少要留 '+cs.length+' 天，还要预留城际交通。可以少选一座，或多留几天。'}
 const total=Math.max(cs.length,Math.min(14,Math.floor(Number(f.days)||1)))
 if(total>14)return {error:'先把这次路线分成不超过 14 座城市的一段，才能细排每天的停留。'}
 if(f.finishBy!=null&&f.start!=null&&f.finishBy<=f.start)return {error:'最晚结束时间早于或等于首站时间。请换成同一天内更宽松的时段，或分两天来排。'}
 if(f.limitMinutes!=null&&f.limitMinutes<10)return {error:'这段时间太短，连一站也很难从容地逛完。可以至少留十分钟，或先看看照片。'}
 const days=[],used=[],issues=[]
 // 同城多天时预先分配点名的地点，保留之后几天的指定站点。
 const order=Array.from({length:total},(_,i)=>cs[Math.floor(i*cs.length/total)])
 const reserved=order.map(()=>[])
 for(const city of cs){
  const picks=locations.filter(p=>p.city===city)
  const indices=order.map((c,i)=>c===city?i:-1).filter(i=>i>=0)
  for(const [j,p] of picks.entries()){
   const index=indices[Math.floor(j*indices.length/picks.length)]
   reserved[index].push(p)
  }
 }
 let credit=f.budget??null
 const isSlow=f.pace==='慢慢来'||['父母','长辈','亲子'].includes(f.company)
 for(let i=0;i<total;i++){
  const city=order[i], arrive=i>0&&days.at(-1).city!==city
  const prefs={...f,city,budget:credit,date:f.date?dateAdd(f.date,i):'',origin:i===0?f.origin:''}
  const future=reserved.slice(i+1).flat().map(p=>p.id)
  const places=rankPlaces(prefs,null,[...used,...future])
  const queued=[...reserved[i]]
  const desired=options.fixed?queued.length:Math.max(queued.length,f.half||arrive?2:isSlow?(f.days?4:3):f.days?(f.pace==='多逛逛'?6:5):3)
  // 同城跨日先均分剩余地点。点名留给后几天的已另外保留，小城市也能排得开。
  const remainingDays=order.slice(i).filter(c=>c===city).length
  const remainingReserved=future.filter(id=>here(id)?.city===city).length
  const fairShare=Math.ceil((places.length+remainingReserved)/remainingDays)
  const count=Math.min(8,Math.max(1,queued.length,Math.min(desired,fairShare)))
  const stops=[]
  while(stops.length<count){
   const near=here(stops.at(-1)?.id)
   const p=queued.shift()||(!options.fixed&&(near?rankPlaces({...prefs,budget:credit},near,[...used,...future])[0]:places[0]))
   if(!p||!Number.isFinite(score(p,prefs)))break
   if(!options.fixed&&near&&!locations.includes(p)&&(km(near.xy,p.xy)>20||near.tags.includes('excursion')||p.tags.includes('excursion')))break
   if(stops.length>=3&&!queued.length&&!options.fixed&&!locations.includes(p)&&stops.reduce((m,x)=>m+x.minutes+20,0)>=370)break
   stops.push({id:p.id,minutes:(p.stay||50)+(isSlow&&!options.fixed?10:0)})
   used.push(p.id)
   if(credit!=null)credit=Math.max(0,credit-(p.budget||0))
  }
  if(!stops.length){issues.push(city);break}
  const start=f.start??(arrive||f.half==='下午'?840:f.half==='晚上'?1080:f.finishBy&&f.finishBy<=540?Math.max(0,f.finishBy-90):540)
  days.push({city,stops,start,transfer:arrive})
 }
 if(issues.length)return {error:`${issues[0]}符合这些条件的已核验地点暂时不足，无法排满 ${total} 天。可减少天数、放宽限制，或联网补充地点。`}
 if(locations.some(p=>!used.includes(p.id)))return {error:'指定地点与天数、预算或排除条件冲突，暂时没有改动路线。可减少指定站点或增加天数。'}
 const plan={title:cs.join(' · ')+' · '+(f.half&&total===1?f.half==='半天'?'半日':f.half:total+' 日')+(isSlow?'慢游':'漫游'),date:f.date||'',days,version:0,move:f.move||'mixed',budget:f.budget??null,origin:f.origin||'',company:f.company||'',pace:f.pace||'自在',finishBy:f.finishBy??null,limitMinutes:f.limitMinutes??null,notes:[],manual:false}
 if(f.half&&total===1&&days[0].stops.length>2)plan.notes.push('半日里安排了多处指定地点，请检查总时长。')
 if(used.some(id=>here(id).tags.includes('excursion')))plan.notes.push('远郊或大型园区请单独预留往返时间。建议确认票务和末班车后再出发。')
 if(f.extra)plan.notes.push('本次还希望'+String(f.extra).slice(0,150)+'，未核实的条件请再确认。')
 for(const [i,d] of plan.days.entries()){
  const first=here(d.stops[0].id)
  if(f.start==null&&first?.window&&d.start<first.window[0])d.start=first.window[0]
  if(options.fixed)continue
  const maxDuration=Math.min(f.limitMinutes??Infinity,(f.finishBy??1440)-d.start,f.half?(f.half==='晚上'?230:260):isSlow?415:505)
  if(maxDuration<10)return {error:cityTime(d.city)}
  if(d.stops[0].minutes>maxDuration&&d.stops.length>=1&&maxDuration>=Math.min(20,d.stops[0].minutes)){
   d.stops[0].minutes=maxDuration
   plan.notes.push('第 '+(i+1)+' 天按可用时间缩短首站停留，建议只逛其中一段。')
  }
  for(let j=d.stops.length-1;j>0;j--){
   const rows=schedule(plan).days[i].rows
   const row=rows[j]
   if(!row||selected.includes(row.id))continue
   if(row.warn.length||row.end-d.start>maxDuration)d.stops.splice(j,1)
  }
 }
 if(f.finishBy!=null||f.limitMinutes)plan.notes.push('从首站开始'+(f.limitMinutes?'每天最多 '+span(f.limitMinutes):'')+(f.finishBy!=null?'，最晚 '+fmt(f.finishBy)+' 结束':'')+'。请另留来回路程。')
 if(!f.date)plan.notes.push('未指定日期，按相对天数规划。')
 if(f.start==null)plan.notes.push('首站时间可在行程中修改。')
 if(cs.length>1)plan.notes.push('跨城当日只预留接驳时间，不代表真实车次、票价或已经到达。')
 if(!f.origin)plan.notes.push('从首站开始计时，不含前往首站的路程。')
 return {plan}
}
// 从已经排好的站点时间还原一天。使用排程的相邻时间差，未知接驳的预留也只计算一次。
export function timeBudget(days){
 const slices=[]
 let stay=0,travel=0,rest=0,inside=0
 for(const day of days){
  let cursor=day.start
  for(const row of day.rows){
   const transit=Math.max(0,row.start-cursor-row.rest)
   travel+=transit
   rest+=row.rest
   stay+=row.minutes
   if(row.p.tags.includes('indoor'))inside+=row.minutes
   if(transit)slices.push({part:'travel',name:'到'+row.p.name,minutes:transit})
   if(row.rest)slices.push({part:'rest',name:row.rest===60?'午餐与休息':'休息',minutes:row.rest})
   slices.push({part:'stay',name:row.p.name,minutes:row.minutes})
   cursor=row.end
  }
 }
 return {stay,travel,rest,inside,slices,total:stay+travel+rest}
}
export function compareBudgets(old,fresh){
 const signature=(day)=>JSON.stringify([day.city,day.start,day.rows.map(r=>[r.id,r.start,r.minutes,r.rest])])
 const oneToOne=old.days.length===fresh.days.length
 const changes=oneToOne?old.days.flatMap((d,i)=>signature(d)===signature(fresh.days[i])?[]:[i]):[]
 const index=changes.length===1?changes[0]:null
 const totals=r=>timeBudget(index==null?r.days:[r.days[index]])
 const scope=Math.max(old.days.length,fresh.days.length)<2?'':index==null?'全程':'第 '+(index+1)+' 天'
 return {a:totals(old),b:totals(fresh),scope}
}
export function expense(r){
 if(r.unknown===r.count&&r.count)return r.count+' 处费用待核实'
 if(r.unknown)return '已知预留 ¥'+r.budget+' · '+r.unknown+' 处待核'
 return '地点预留 ¥'+r.budget
}
export function schedule(plan){
 const days=[];let budget=0,unknown=0,distance=0,conflicts=[]
 plan.days.forEach((d,i)=>{
  let next=d.start,prev,lunch=false
  const rows=d.stops.map(({id,minutes},k)=>{
   const p=here(id)
   if(!p)throw Error('地点不存在，请重新打开原路线')
   const choices=prev?legOptions(prev,p):[]
   const receipt=prev&&d.rides?.find(x=>x.from_id===prev.id&&x.to_id===p.id)
   const leg=receipt?{...receipt,label:'高德 · '+transportNames[receipt.mode],live:true}:choices.find(x=>x.mode===plan.move)||(plan.move==='mixed'&&choices.find(x=>x.mode==='walking'&&x.dist<=1.1))||choices.find(x=>x.mode==='transit')
   let rest=0,warn=[]
   if(k>0){
    if(!leg)warn.push('接驳未核实，暂留 30 分钟')
    if(!receipt&&plan.move==='walking'&&leg?.mode!=='walking')warn.push('步行路段较远，按交通接驳预留')
    next+=leg?.minutes||30
    distance+=leg?.dist||0
    if(!lunch&&d.start<720&&next+minutes>750&&next<900){rest=60;lunch=true}
    else if(plan.pace==='慢慢来')rest=15
    next+=rest
   }
   const start=next,end=start+minutes
   if(p.tags.includes('excursion')&&d.stops.length>1)warn.push('建议单独安排一天，需核对往返时间')
   if(p.tags.includes('excursion')&&minutes<p.stay)warn.push('停留可能过短，建议单独安排')
   if(p.window&&(start<p.window[0]||end>p.window[1]))warn.push('超出建议游览时段，请核对开放时间')
   const closure=plan.date&&closureHint(p,dateAdd(plan.date,i))
   if(closure)warn.push(closure)
   if(plan.finishBy!=null&&end>plan.finishBy||plan.limitMinutes&&end-d.start>plan.limitMinutes)warn.push('超出可用时间，建议缩短或减少一站')
   if(end>1440)warn.push('跨过午夜，需要减站或提前出发')
   if(k>0&&leg?.dist>30)warn.push('两站相距较远，建议另排一天')
   for(const msg of warn)conflicts.push('第 '+(i+1)+' 天 · '+p.name+' '+msg)
   budget+=p.budget||0; if(p.budget==null)unknown++
   next=end;prev=p
   return {id,p,minutes,start,end,leg,choices,rest,warn}
  })
  days.push({...d,rows,end:next,duration:next-d.start,label:dayLabel(plan.date,i)})
 })
 budget=Math.round(budget*100)/100
 if(plan.budget!=null&&budget>plan.budget)conflicts.push('地点预算预留合计超过你的预算。可替换或删除收费地点。')
 return {days,budget,unknown,distance:+distance.toFixed(1),conflicts:[...new Set(conflicts)],count:days.reduce((n,d)=>n+d.rows.length,0)}
}
export function suggest(plan,action,values={},prefs={}){
 if(!plan)return {error:'先生成一条行程再调整。'}
 const next=structuredClone(plan),{day=0,index=0,id}=values
 const d=next.days[day]
 if(!d)return {error:'找不到这一天。'}
 if(['duration','remove','reorder'].includes(action)&&(!Number.isInteger(index)||!d.stops[index]))return {error:'当天没有这一站，原行程已保留。'}
 const used=next.days.flatMap(a=>a.stops.map(x=>x.id))
 if(action==='rain'){
  let n=0,removed=0
  for(const [i,a]of next.days.entries()){
   if(values.onlyDay&&i!==day)continue
   const before=a.stops
   const revised=[]
   const pref={...prefs,city:a.city,rain:true,date:plan.date?dateAdd(plan.date,i):'',origin:i===0?plan.origin:''}
   for(const current of before){
    const p=here(current.id)
    const near=here(revised.at(-1)?.id)||p
    const previousIndoor=p.tags.includes('indoor')
    if(previousIndoor){revised.push(current);continue}
    const options=rankPlaces(pref,near,used).filter(candidate=>candidate.tags.includes('indoor'))
    let added=false
    for(const q of options){
     const possible=[...revised,{id:q.id,minutes:q.stay}]
     const start=!revised.length&&q.window?Math.max(a.start,q.window[0]):a.start
     const trial={...next,date:pref.date,days:[{...a,start,stops:possible,rides:[]}]}
     const candidate=schedule(trial).days[0]
     if(candidate.rows.at(-1).warn.length||candidate.duration>430||possible.length>3)continue
     if(revised.length&&candidate.duration>Math.max(190,schedule(plan).days[i].duration+45))continue
     used.push(q.id);a.start=start;revised.push(possible.at(-1));n++;added=true
     break
    }
    if(!added)removed++
   }
   if(revised.length){
    a.stops=revised
    if(a.stops.length!==before.length)n++
   }else return {error:a.city+'在这个时段没有足够的合适室内去处。可以提前出发或改天，原行程已保留。'}
  }
  if(removed)next.notes.push('为避免雨中反复换乘和错过开放时段，减少了 '+removed+' 处停留。')
  if(!n)return {error:'目前没有更多已核验的室内替代点，原计划已保留。'}
  next.title=next.title.replace(' · 雨天','')+' · 雨天'
  next.notes=[...new Set([...next.notes,(values.onlyDay?'第 '+(day+1)+' 天':'')+'按雨天预留室内活动。出行前核对开放及场次。'])]
 }else if(action==='afternoon'){
  const rows=schedule(plan).days[day].rows
  d.stops=d.stops.filter((_,i)=>rows[i].start<720)
  if(!d.stops.length||d.stops.length===rows.length)return {error:'没有能单独取消的下午站点。可以在行程里手动修改。'}
 }else if(action==='add'){
  const p=here(id)
  if(!p||d.city!==p.city)return {error:'该地点不在选中的城市，请另开路线。'}
  if(used.includes(id))return {error:'它已经在这条路线里了。'}
  if(d.stops.length>=8)return {error:'这一天已经排了 8 站，建议换一天。'}
  d.stops.push({id,minutes:p.stay})
 }else if(action==='remove'){
  if(d.stops.length<2)return {error:'每天至少保留一站。'}
  d.stops.splice(index,1)
 }else if(action==='reorder'){
  if(!d.stops[index]||!d.stops[values.target])return {error:'已经到头了。'}
  d.stops.splice(values.target,0,d.stops.splice(index,1)[0])
 }else if(action==='duration'){
  const value=Number(values.minutes)
  if(!Number.isInteger(value)||value<10||value>480)return {error:'停留时间请填 10 至 480 分钟。'}
  d.stops[index].minutes=value
 }else if(action==='ride'){
  const from=d.stops[index-1],to=d.stops[index],r=values.ride
  if(!from||!to||from.id!==r?.from_id||to.id!==r.to_id||!Number.isInteger(r.minutes)||r.minutes<=0)return {error:'接驳路段已变动，请重新查一下。'}
  d.rides=[...(d.rides||[]).filter(x=>x.to_id!==to.id),r]
 }else if(action==='origin'){
  next.origin=String(values.origin||'').trim().slice(0,60)
  next.notes=next.notes.filter(x=>!x.startsWith('从首站开始计时'))
  if(!next.origin)next.notes.push('从首站开始计时，不含前往首站的路程。')
 }else if(action==='start'){
  if(!Number.isInteger(values.time)||values.time<0||values.time>=1440)return {error:'请选择有效的首站时间。'}
  d.start=values.time
 }else if(action==='pace'){
  d.stops.forEach(s=>{s.minutes=Math.min(480,s.minutes+15)})
  next.pace='慢慢来'
  if(d.stops.length>2)d.stops.pop()
 }else if(action==='transport'&&Object.hasOwn(transportNames,values.mode))next.move=values.mode
 else if(action==='date'&&(!values.date||dateAdd(values.date)===values.date)){
  next.date=values.date||''
  next.notes=next.notes.filter(x=>!x.startsWith('未指定日期'))
  if(!next.date)next.notes.push('未指定日期，按相对天数规划。')
 }
 else return {error:'暂时无法完成这项操作。'}
 for(const a of next.days)if(a.rides){
  a.rides=['date','start','transport'].includes(action)?[]:a.rides.filter(r=>a.stops.some((p,i)=>i>0&&a.stops[i-1].id===r.from_id&&p.id===r.to_id))
 }
 return {plan:next}
}
export function diffPlans(a,b){
 if(!a)return ['新行程 · '+b.title]
 const changes=[]
 if(a.origin!==b.origin)changes.push('出发地改为 '+(b.origin||'未指定'))
 if(a.date!==b.date)changes.push('日期改为 '+(b.date||'待定'))
 if(a.move!==b.move)changes.push('交通改为 '+transportNames[b.move])
 for(let i=0;i<Math.max(a.days.length,b.days.length);i++){
  const day=t=>t?fmt(t.start)+' '+t.stops.map(s=>noun(here(s.id))+' '+s.minutes+' 分').join(' → '):'无'
  if(day(a.days[i])!==day(b.days[i]))changes.push('第 '+(i+1)+' 天改为 '+day(b.days[i]))
 }
 return changes.length?changes:['站序和时长保持不变，更新路线偏好。']
}
