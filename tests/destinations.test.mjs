import test from 'node:test'
import assert from 'node:assert/strict'
import {newChat,localTurn} from '../web/src/dialog.js'
import {installed,here,db,catalog,cityOptions,maps,findCities,matchPlaces} from '../web/src/catalog.js'
import {closureHint,schedule} from '../web/src/planner.js'
import {lab} from '../scripts/dialog_lab.mjs'

const ask=text=>localTurn(newChat(),text,{today:'2027-04-17'})
test('P13 · 离线目录与按需查询标识准确，地图范围包含新收录地点',()=>{
 assert.ok(installed.length>=41)
 assert.ok(cityOptions('广东').includes('广州')&&cityOptions('广东').includes('珠海'))
 assert.equal(ask('烟台玩一天怎么安排').kind,'lookup')
 for(const p of catalog.filter(p=>p.id.startsWith('ct'))){
  const m=maps[p.city],[lon,lat]=p.xy,scale=2**m.z
  const u=(scale*(lon/360+.5)-m.x)/m.n
  const v=(scale*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2-m.y)/m.n
  assert.ok(u>0&&u<1&&v>0&&v<1,p.name)
  assert.ok(p.refs.some(r=>/https:\/\/(www\.)?(wikidata\.org\/wiki\/Q|openstreetmap.org\/)/.test(r.url)),p.name)
  const t=p.city+'的'+p.name
  assert.deepEqual(findCities(t),[p.city],t)
  assert.ok(matchPlaces(t,p.city).some(x=>x.places.includes(p)),t)
 }
})
test('P16 · 每个有随包地点的城市都能分别生成一天与两天计划，不重复也不借用异地',()=>{
 for(const city of installed){
  for(const count of [1,2]){
   const t=city+(count===2?'两日游':'一日游')
   const m=ask(t)
   assert.equal(m.kind,'plan',t)
   assert.equal(m.plan.days.length,count,t)
   const ids=m.plan.days.flatMap(d=>d.stops.map(r=>r.id))
   assert.equal(new Set(ids).size,ids.length,t)
   assert.ok(m.plan.days.every(d=>d.city===city&&d.stops.length),t)
   assert.ok(ids.every(id=>here(id).city===city),t)
   assert.deepEqual(schedule(m.plan).conflicts,[],t)
  }
 }
})
test('P13 · 比较目录更新前后。四个原来需联网的明确请求已有本地来源',async()=>{
 const rows=new Map()
 const before=[...db.keys()]
 for(const pack of ['development','reserve','independent']){
  const frozen=(await lab(pack,['gentle'])).runs[0]
  assert.equal(frozen.summary.hard,0)
  assert.equal(frozen.summary.task,100)
  for(const r of frozen.rows.filter(r=>r.expected==='lookup'))rows.set(r.text,r)
 }
 assert.deepEqual([...db.keys()],before)
 assert.equal(rows.size,4)
 for(const [t,r] of rows){
  assert.equal(r.kind,'lookup',t)
  const m=ask(t)
  if(t.includes('长沙')){
   assert.equal(m.kind,'plan')
   assert.deepEqual(m.plan.days.map(day=>day.city),['长沙','长沙','成都'])
   assert.deepEqual(schedule(m.plan).conflicts,[])
  }else{
   assert.equal(m.kind,'recommend')
   assert.ok(m.ids.length)
   assert.ok(m.ids.every(id=>here(id).city===r.facts.city&&here(id).refs.length),t)
   assert.ok(here(m.ids[0]).tags.includes(t.includes('三亚')?'quiet':t.includes('福州')?'sunset':'indoor'),t)
   if(t.includes('福州'))assert.equal(m.ids.length,1)
  }
 }
})
test('P14 · 休馆提醒按各馆公布的星期规则判断',()=>{
 assert.match(closureHint(here('ct26_1'),'2027-01-07'),/周四/)
 assert.equal(closureHint(here('ct26_1'),'2027-01-04'),'')
 assert.match(closureHint(here('ct10_0'),'2027-01-04'),/周一/)
})
