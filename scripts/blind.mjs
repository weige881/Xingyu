/** 仅从项目编写的场景生成本地盲评页。不包含真实访客内容，也不创建成绩。 */
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {lab} from './dialog_lab.mjs'
import {STRATEGIES} from '../web/src/dialog.js'

const scenarios=[
 ['independent','逐步-01','scene'],['independent','逐步-02','direct'],
 ['independent','逐步-03','scene'],['independent','逐步-04','pace'],
 ['reserve','逐步-02','direct'],['development','逐步-01','scene'],
 ['development','逐步-05','time'],['development','逐步-07','direct']
]
const directory=new URL('../docs/验收/',import.meta.url)
await mkdir(directory,{recursive:true})
const cache=new Map(),samples=[]
for(const [pack,scenario,other] of scenarios){
 if(!cache.has(pack))cache.set(pack,await lab(pack,['gentle','scene','direct','pace','time']))
 const run=cache.get(pack)
 const get=policy=>run.runs.find(r=>r.summary.policy===policy).rows.filter(row=>row.scenario===scenario)
 const rows=get('gentle')
 const variant=policy=>{
  const answers=get(policy)
  return {policy,label:STRATEGIES.find(p=>p.key===policy).label,lines:answers.map(x=>({reply:x.reply,places:x.order.slice(0,5)}))}
 }
 const options=['gentle',other].map(variant)
 if(!rows.length||JSON.stringify(options[0].lines)===JSON.stringify(options[1].lines))throw Error('对照无差别 '+scenario)
 const group=(await import('../tests/lab/'+pack+'.mjs')).default
 const [name,num]=scenario.split('-')
 const city=group[name][Number(num)-1][0]
 samples.push({caseId:pack+'/'+scenario,city,inputs:rows.map(x=>x.text),options})
}
const metadata=cache.get('independent')
const bundle={engine:metadata.engine,planner:metadata.planner,catalog:metadata.catalog,today:metadata.today,samples}
const template=await readFile(new URL('../tests/qa/blind.template.html',import.meta.url),'utf8')
await writeFile(new URL('对话盲评.html',directory),template.replace('/*BLIND_DATA*/null',()=>JSON.stringify(bundle).replaceAll('<','\\u003c')))
console.log(samples.length,'组匿名对照，未填写任何分数。')
