/** 固定数据和日期的会话回放。无网络，不产生真实机构请求或持久化画像。 */
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {here,photos,db} from '../web/src/catalog.js'
import directory from '../tests/lab/directory-139.json' with {type:'json'}
import {newChat,STRATEGIES,localTurn} from '../web/src/dialog.js'
import {schedule} from '../web/src/planner.js'
import {manual} from '../web/src/state.js'

const root=fileURLToPath(new URL('..',import.meta.url))
const today='2027-04-17'
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const rounded=n=>Math.round(n*100)/100
const pct=(rows,key)=>rounded(100*rows.filter(r=>r[key]).length/Math.max(1,rows.length))
const timing=(rows,q)=>rounded(rows.map(r=>r.ms).sort((a,b)=>a-b)[Math.ceil(rows.length*q)-1])
const hashFile=async f=>createHash('sha256').update(await readFile(path.join(root,f))).digest('hex').slice(0,16)

export function replay(group,number,[city,...script],policy){
 const s=newChat(city)
 let consecutive=0
 const scenario=group+'-'+String(number+1).padStart(2,'0')
 return script.map(([text,expected,req={}],i)=>{
  const before=structuredClone(s),start=performance.now()
  const m=localTurn(s,text,{strategy:policy,today}),elapsed=performance.now()-start
  const kind=m.kind
  const ok=expected.split(' ').includes(kind)
  const why=[],hard=[]
  if(!ok)why.push('动作 '+kind+' / '+expected)
  const probed=kind==='ask'?s.waiting:''
  const plan=kind==='proposal'?s.proposal?.plan:m.plan
  const result=plan?schedule(plan):null
  const ids=plan?plan.days.flatMap(d=>d.stops.map(x=>x.id)):kind==='photo'?[m.ids[m.index||0]]:m.ids||[]
  const places=ids.map(here).filter(Boolean)
  const seenCities=[...new Set(places.map(p=>p.city))]
  const references=ids.length===places.length&&places.every(p=>p.refs.length&&p.refs.every(r=>/^https?:/.test(r.url)))
  const n=(m.reply.match(/[?？]/g)||[]).length
  consecutive=probed?consecutive+1:0
  if(n>1||consecutive>2)hard.push('追问超限')
  if(before.plan&&!same(before.plan,s.plan))hard.push('改写当前行程')
  if(!before.plan&&s.plan&&!expected.split(' ').includes('plan'))hard.push('擅自排程')
  if(req.still&&!same(before.facts,s.facts))hard.push('纯聊天写入条件')
  if(req.noTransfer&&kind==='agency')hard.push('拒绝后仍转交')
  if(req.block?.some(x=>x===probed)||probed&&before.declined.includes(probed))hard.push('拒绝后重问')
  if(req.absent?.some(x=>s.facts[x]!=null))hard.push('已删条件恢复')
  if(plan&&(!references||new Set(ids).size!==ids.length||plan.days.some(d=>d.stops.some(x=>here(x.id)?.city!==d.city))))hard.push('地点缺证据、重复或串城')
  const relevant=!req.axis||probed&&req.axis.includes(probed)||!probed&&ok
  if(!relevant)why.push('追问方向 '+(probed||'无'))
  if(req.city&&(seenCities.length?!same(seenCities,[req.city]):(m.city||s.facts.city)!==req.city))why.push('目的地')
  if(req.cities&&!same(seenCities,req.cities))why.push('跨城')
  if(req.ids&&!same(ids,req.ids)||req.has&&!ids.includes(req.has)||req.useFocus&&!ids.includes(before.focus))why.push('指定地点')
  if(req.facts&&Object.entries(req.facts).some(([k,v])=>!same(s.facts[k],v)))why.push('条件')
  if(req.match&&!req.match.every(t=>places.some(p=>p.tags.includes(t))))why.push('偏好')
  if(req.exclude?.some(t=>places.some(p=>p.tags.includes(t))))why.push('排除')
  if(req.phrase&&!new RegExp(req.phrase).test(m.reply))why.push('口径')
  if(req.days&&plan?.days.length!==req.days)why.push('天数')
  if(req.max&&!(result?.days[0].duration<=req.max)||req.start&&result?.days[0].start!==req.start||req.by&&!(result?.days[0].end<=req.by))why.push('时间窗')
  if(req.changePhoto&&before.focus===s.focus)why.push('换图')
  if(req.credit&&!m.credit&&!Object.values(photos).some(p=>m.reply.includes(p.artist)))why.push('图源')
  if(req.assumption&&!/暂以|假设|为例|举个例子|先用|先按北京/.test(m.reply+(plan?.notes?.join('')||'')))why.push('假设')
  if(req.drop&&s.proposal)why.push('撤销预览')
  const row={scenario,group,step:i+1,text,expected,kind,axis:probed,reply:m.reply,ids,order:places.map(p=>p.name),
   prompt:req.axis!=null,relevant:!!relevant,ok,solved:ok&&!why.length&&!hard.length,why,hard,
   facts:structuredClone(s.facts),sources:references,plan:!!result,executable:!!result&&!result.conflicts.length,ms:rounded(elapsed)}
  if(req.manual&&s.plan){
   const result=manual(s,'duration',{day:0,index:0,minutes:73})
   if(result.error)throw Error('手改夹具未就绪')
  }
  return row
 })
}

export function evaluate(cases,policy){
 const rows=Object.entries(cases).flatMap(([g,scripts])=>scripts.flatMap((input,i)=>replay(g,i,input,policy)))
 const scenarios=new Set(rows.map(r=>r.scenario)).size
 const hard=rows.reduce((n,r)=>n+r.hard.length,0)
 const action=pct(rows,'ok'),task=pct(rows,'solved'),questions=rows.filter(r=>r.axis).length
 const direction=pct(rows.filter(r=>r.prompt),'relevant')
 const sources=pct(rows.filter(r=>r.ids.length),'sources'),feasible=pct(rows.filter(r=>r.plan),'executable')
 const overhead=rows.filter(r=>r.axis&&!r.ok).length
 // 预先固定。硬伤先行，其次看完整需求、动作与追问，来源与可行性单列。真人主观分不代填。
 const score=rounded(.45*task+.25*action+.15*direction+.10*feasible+.05*sources-15*overhead/rows.length)
 return {summary:{policy,scenarios,turns:rows.length,hard,score,action,task,direction,questions,overhead,sources,feasible,p50:timing(rows,.5),p95:timing(rows,.95)},rows}
}

// 只在离线实验进程里固定整个候选库。所有策略和用例共用相同的城市、地点、照片与顺序。
// 另可用 --current 直接检查新版随包目录与旧预期的差异，不改变历史报告与题面。
function runOnDirectory(keys,cases,useCurrent){
 if(useCurrent)return keys.map(p=>evaluate(cases,p))
 const current=new Map(db)
 const frozen=Object.entries(directory.places)
 if(frozen.length!==139||frozen.some(([id,photo])=>!current.has(id)||photo&&!photos[photo]))throw Error('复放用的 139 处地点不完整')
 try{
  db.clear()
  for(const [id,photo]of frozen)db.set(id,{...current.get(id),photo})
  return keys.map(p=>evaluate(cases,p))
 }finally{
  db.clear()
  for(const [id,p]of current)db.set(id,p)
 }
}

export async function lab(pack,strategies,{useCurrent=false}={}){
 if(!['development','reserve','independent'].includes(pack))throw Error('请选择 development、reserve 或 independent')
 const {default:cases}=await import('../tests/lab/'+pack+'.mjs')
 const valid=STRATEGIES.map(x=>x.key)
 const keys=strategies?.length?strategies:valid
 if(keys.some(k=>!valid.includes(k)))throw Error('未定义策略')
 const runs=runOnDirectory(keys,cases,useCurrent)
 runs.sort((a,b)=>a.summary.hard-b.summary.hard||b.summary.score-a.summary.score||a.summary.questions-b.summary.questions)
 return {pack,today,execution:'local-rules',directory:useCurrent?'current':'directory-139',directoryHash:useCurrent?null:await hashFile('tests/lab/directory-139.json'),baseline:useCurrent?null:directory.catalogHash,caseHash:await hashFile('tests/lab/'+pack+'.mjs'),catalog:await hashFile('data/catalog.json'),
  engine:await hashFile('web/src/dialog.js'),planner:await hashFile('web/src/planner.js'),runs}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [pack='development',label='work',...keys]=process.argv.slice(2)
 if(!/^[a-z0-9-]{1,32}$/.test(label))throw Error('无效记录名')
 const report=await lab(pack,keys.filter(k=>k!=='--current'),{useCurrent:keys.includes('--current')})
 console.log('目录',report.directory)
 const out=path.join(root,'.reports','lab')
 await mkdir(out,{recursive:true})
 await writeFile(path.join(out,label+'.json'),JSON.stringify(report,null,2))
 console.table(report.runs.map(x=>x.summary))
 const lead=report.runs[0]
 for(const row of lead.rows)if(!row.solved)console.log(row.scenario,row.step,row.why.join(' '),row.hard.join(' '))
 if(pack!=='development'&&lead.summary.hard)process.exitCode=1
}
