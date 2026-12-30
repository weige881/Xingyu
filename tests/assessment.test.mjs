/** 只在内存中验证问卷统计逻辑。所有输入均为程序生成的边界值，禁止作为真实答卷。 */
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {combineBallots,scenarios} from '../web/src/assessment.js'
function trial(){
 const sample='f'.repeat(16)
 return {format:'xy-blind-v1',id:randomUUID(),meta:{engine:sample,planner:sample,catalog:sample,today:'2027-04-17'},
 results:scenarios.map(([name,task,policy],i)=>({
  caseId:name+'/'+task,pick:['甲','乙','都可以','都不选'][i%4],
  options:[{side:'甲',policy:i%2?'gentle':policy,feel:1,fit:5},{side:'乙',policy:i%2?policy:'gentle',feel:5,fit:1}]
 }))}
}
test('P07 · 去重，区分问卷批次和甲乙位置，不将投票合并成平均星级',()=>{
 const a=trial(),b=trial(),c=trial()
 c.meta.catalog='a'.repeat(16)
 const r=combineBallots([a,b,c,a,null,{}])
 assert.equal(r.count,3);assert.equal(r.groups.length,2)
 assert.equal(r.invalid,2);assert.equal(r.duplicates,1)
 const g=r.groups[0]
 assert.equal(g.count,2)
 assert.deepEqual(g.scores.gentle,{n:16,feel:48,fit:48})
 assert.equal(Object.values(g.pairs).reduce((v,p)=>v+p.other,0),8)
 assert.equal(Object.values(g.pairs).reduce((v,p)=>v+p.either,0),4)
 assert.equal(Object.values(g.pairs).reduce((v,p)=>v+p.neither,0),4)
 assert.ok(!JSON.stringify(r).includes(a.id))
})
test('P07 · 有缺失、非法分数、重复情境或错误配对的答卷均不计入',()=>{
 const a=trial(),b=trial(),c=trial(),d=trial()
 a.results.pop()
 b.results[0].options[1].feel=0
 c.results[1]=c.results[0]
 d.results[0].options[1].policy='unknown'
 assert.deepEqual(combineBallots([a,b,c,d]),{count:0,duplicates:0,invalid:4,groups:[]})
})
