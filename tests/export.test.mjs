import {strict as assert} from 'node:assert'
import test from 'node:test'
import {calendarText,fold} from '../web/src/export.js'
import {makePlan,schedule,suggest} from '../web/src/planner.js'
import {newChat,localTurn} from '../web/src/dialog.js'
import {manual,shareContent} from '../web/src/state.js'

test('日历中文折行以字节计算，连续多日跨年，站序使用已修改版本',()=>{
 const plan=makePlan({city:'北京',date:'2026-12-31',days:2,origin:'私人出发地'}).plan
 const s={plan,facts:{},declined:[]}
 manual(s,'reorder',{index:1,target:0})
 const r=schedule(s.plan)
 const raw=calendarText(s.plan,'unit-session')
 assert.ok(raw.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
 const unfolded=raw.replace(/\r\n /g,'')
 assert.match(raw,/TZID:Asia\/Shanghai/)
 assert.match(raw,/DTSTART;TZID=Asia\/Shanghai:20270101/)
 assert.ok(!raw.includes('私人出发地'))
 assert.deepEqual([...unfolded.matchAll(/\r\nSUMMARY:([^\r]+)\r\n/g)].map(m=>m[1]),r.days.flatMap(d=>d.rows.map(r=>r.p.name)))
 assert.equal(unfolded.match(/BEGIN:VEVENT/g).length,r.count)
 assert.ok(fold('北邮'.repeat(50)).split('\r\n').length>3)
})
test('日历缺少日期或跨越午夜不会误导出',()=>{
 const plan=makePlan({city:'上海'}).plan
 assert.throws(()=>calendarText(plan,'test'),/日期/)
 plan.date='2027-03-01'
 const late=suggest(plan,'start',{time:1430})
 assert.throws(()=>calendarText(late.plan,'test'),/午夜/)
})
test('交通回执只作用于已采纳路段，旧路段失效，分享不携带外部回执',()=>{
 const s=newChat('成都')
 localTurn(s,'安排半天')
 const before=structuredClone(s.plan)
 const [a,b]=s.plan.days[0].stops
 const ride={mode:'transit',dist:4.3,minutes:71,from_id:a.id,to_id:b.id,at:1}
 const next=suggest(s.plan,'ride',{index:1,ride})
 assert.deepEqual(s.plan,before)
 assert.equal(schedule(next.plan).days[0].rows[1].leg.minutes,71)
 assert.ok(!JSON.stringify(shareContent(next.plan)).includes('rides'))
 const swap=suggest(next.plan,'reorder',{index:0,target:1})
 assert.ok(!swap.plan.days[0].rides.length)
})
test('雨天预案会缩短来回折返，保留原路线和已有室内站点',()=>{
 const s=newChat('北京')
 localTurn(s,'围绕紫竹院安排一天')
 const original=structuredClone(s.plan)
 const r=localTurn(s,'看看雨天备选')
 assert.equal(r.kind,'proposal')
 assert.deepEqual(s.plan,original)
 const cal=schedule(s.proposal.plan)
 assert.ok(cal.days[0].rows.every(x=>x.p.tags.includes('indoor')))
 assert.ok(cal.days[0].rows.some(x=>x.id==='library'))
 assert.ok(cal.count<5)
})
