import {newChat,localTurn,STRATEGIES} from '../../web/src/dialog.js'
import {requestFor,wording,discreet} from '../../web/src/semantic.js'
import {readFile} from 'node:fs/promises'

const prompts=[
 ['start','北京',['有点累，想出去走走，可还没想好去哪。'],['ask','explore','recommend']],
 ['change','',['终于空下来，想出门换换空气。'],['ask','explore','recommend']],
 ['listen','',['这周事情好多，今天只想聊一会儿。'],['listen']],
 ['settle','北京',['刚下班，想出去透透气。','我想找个清静的小河边坐坐。'],['recommend','explore'],['quiet','water']],
 ['direct','成都',['想在成都喝茶，别再追问，直接给我推荐吧。'],['recommend','explore'],['tea']],
 ['route','上海',['明天上午在上海看老建筑，请安排半日路线。'],['plan'],['history']]
]
const suite=[]
for(const [{key:strategy},ix] of STRATEGIES.map((x,i)=>[x,i])){
 for(const [i,[code,city,turns,valid,tags=[]]] of prompts.entries()){
  if(i>=2&&ix>=2)continue
  const s=newChat(city)
  const options={today:'2027-04-17',strategy}
  for(const text of turns.slice(0,-1))localTurn(s,text,options).env='online'
  const start=structuredClone(s),text=turns.at(-1)
  if(discreet(text))throw Error('对照用例包含非公开字段')
  const m=localTurn(s,text,options)
  const input=requestFor(start,text,m)
  const item={key:strategy+'-'+code,strategy,code,valid,tags,s,input,m}
  suite.push({...item,provider:'bupt'})
  if(ix===0&&['listen','direct','route'].includes(code))suite.push({...item,key:'glm-'+code,provider:'glm'})
 }
}
if(process.argv[2]==='--inputs'){
 console.log(JSON.stringify(suite.map(({key,strategy,provider,input})=>({key,strategy,provider,input}))))
}else if(process.argv[2]==='--results'){
 const actual=JSON.parse(await readFile(process.argv[3],'utf8'))
 const rows=suite.map(({key,strategy,provider,valid,tags,m,s,input,code})=>{
  const a=actual.results[key]
  if(!a)return {key,status:'absent'}
  const hint=a.hint||{}
  const rewrite=hint.reply?wording(m,s,hint,input.text):''
  return {key,strategy,provider,code,status:a.status,ms:a.ms,in:a.in,out:a.out,model:hint.model||'',
   action:hint.action||'',actionOK:valid.includes(hint.action),correctTags:tags.length?tags.every(t=>hint.tags?.includes(t)):null,
   eligible:['ask','listen'].includes(m.kind),used:!!rewrite,render:rewrite||m.reply}
 })
 console.log(JSON.stringify(rows))
}else throw Error('指定 --inputs 或 --results')
