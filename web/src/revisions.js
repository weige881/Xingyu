/** 按原始站号解释修改。整组验证成功后才交给预览层。 */
import {matchPlaces,here,findCities} from './catalog.js'
import {rankPlaces} from './planner.js'
import {cn} from './when.js'

const ordinal=/(?:第([一二两三四五六七八九十\d]{1,2})站|最后一站|首站|末站)/g
const change=/删|去掉|取消|移到|移动到|调换|放到|放在|换到|挪到|调到|调整到|提前到|交换|互换|对调|换位|停留|改成|换成|改为|替换为|替换成|待上|安排成|改到|加到|缩短到|延长到/
const reject=msg=>({error:msg+'原行程没有改动。'})

export function reviseStops(plan,text,currentDay,facts){
 if(!plan||!/第[一二两三四五六七八九十\d]{1,2}站|首站|末站|最后一站/.test(text)||
   !change.test(text)&&!/(?:站|都|各).{0,6}(?:待|玩|逛).{0,5}分钟/.test(text))return null
 if(/不要(?:改|删|换)|别(?:删|改|换)|不[用想](?:删|改|换)|不调整|先不改/.test(text))return reject('好，先保留现在的安排。')
 const next=structuredClone(plan)
 const used=new Set(plan.days.flatMap(a=>a.stops.map(p=>p.id)))
 const units=text.split(/[，,。；;]|然后|接着|再(?=把|将|删除|删掉|去掉|取消|改|挪|换|移|第)/).filter(t=>t.trim().length)
 let count=0,day=currentDay
 const touched=new Set(),modified=new Set()
 for(const unit of units){
  const d=unit.match(/第([一二两三四五六七八九十零\d]+)天/)
  if(d)day=cn(d[1])-1
  const original=plan.days[day]
  if(!original)return reject('请核对天数。')
  const refs=[...unit.matchAll(ordinal)]
  if(!refs.length){
   if(change.test(unit))return reject('有一项修改没有说清站号。')
   continue
  }
  const current=next.days[day].stops
  const ids=refs.map(r=>r[1]?cn(r[1])-1:r[0]==='首站'?0:original.stops.length-1)
  const before=ids.map(i=>original.stops[i]?.id)
  if(before.some(x=>!x))return reject('第 '+(day+1)+' 天只有 '+original.stops.length+' 站，请按修改前的编号来选。')
  const find=id=>current.findIndex(x=>x.id===id)
  const indices=before.map(find)
  if(indices.some(i=>i<0))return reject('同一站的修改有冲突。')
  const [i,j]=indices
  const minutes=unit.match(/([一二三四五六七八九十百零两\d]{1,5})\s*分钟/)
  if(/互换|调换|对调|交换|换位/.test(unit)&&indices.length===2){
   ;[current[i],current[j]]=[current[j],current[i]]
  }else if(/移到|移动到|换到|放到|放在|挪到|调到|调整到|改到|提前到/.test(unit)&&/最后|末尾|最末|开头|最前|首位|第一站|第.{1,2}站(?:之前|之后|前|后|$)/.test(unit)){
   let to=/最后|末尾|最末/.test(unit)?current.length-1:/开头|最前|首位/.test(unit)?0:j
   if(to==null)return reject('请告诉我要移到哪里。')
   if(j!=null&&/站(?:之)?[前后]/.test(unit))to=j-(i<j?1:0)+(/站(?:之)?后/.test(unit)?1:0)
   const [entry]=current.splice(i,1)
   current.splice(Math.max(0,to),0,entry)
  }else if(/删|去掉|取消/.test(unit)){
   if(current.length<=new Set(indices).size)return reject('每天至少要保留一站。')
   for(const k of [...new Set(indices)].sort((a,b)=>b-a))current.splice(k,1)
  }else if(minutes){
   const n=cn(minutes[1])
   if(!Number.isInteger(n)||n<10||n>480)return reject('每站停留时间应为 10 至 480 分钟。')
   for(const k of indices)current[k].minutes=n
  }else if(/换成|替换为|替换成|改为|改成|安排成/.test(unit)&&indices.length===1){
   const q=unit.split(/替换为|替换成|换成|改为|改成|安排成/).at(-1)
   if(findCities(q).some(c=>c!==original.city))return reject('替换地点不在当天的城市里。')
   const found=matchPlaces(q,original.city).flatMap(g=>g.places)
   if(found.length>1)return reject('替换地点有歧义，请写清具体名称。')
   const indoor=/^(?:一个|个|一处|某个)?室内(?:的|去处|活动|场馆|地点|吧|项目|的吧)*$/.test(q.trim())
   const candidate=indoor?rankPlaces({...facts,city:original.city,rain:true},here(before[0]),[...used]).find(p=>p.tags.includes('indoor')):found[0]
   if(!candidate)return reject('没有找到合适的同城替换地点，可以在地图里选一个已收录的去处。')
   if(used.has(candidate.id))return reject('这个地方已经在行程里。')
   current[i]={id:candidate.id,minutes:candidate.stay}
   used.add(candidate.id)
  }else return reject('我还没弄清这站要怎么改。比如可以说“把第二站改成 60 分钟”。')
  for(const id of before)modified.add(id)
  touched.add(day);count++
 }
 if(!count)return null
 for(const i of touched){
  const d=next.days[i]
  if(d.rides)d.rides=d.rides.filter(r=>d.stops.some((p,j)=>j>0&&d.stops[j-1].id===r.from_id&&p.id===r.to_id&&!modified.has(p.id)))
 }
 return {plan:next}
}
