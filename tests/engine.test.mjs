import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,deep,here,heroes,themes,citiesMeta,matchPlaces,findCities,referenceView} from '../web/src/catalog.js'
import {STRATEGIES,newChat,localTurn,editFields,currentFacts,emptyProfile} from '../web/src/dialog.js'
import {rankPlaces,makePlan,schedule,railRoute,suggest,dateAdd} from '../web/src/planner.js'
import {accept,manual,offerMemory,remember,wipeProfile,clearIdeas,shareContent,saveCopy,emptyLibrary,toggleReaction} from '../web/src/state.js'

const start=(city='',options={})=>{
 const s=newChat(city)
 return [s,t=>localTurn(s,t,{today:'2026-12-30',...options})]
}
test('P05 · 情绪本身不触发出行，明确任务可随时接管',()=>{
 const [s,t]=start()
 assert.equal(t('我好累').kind,'listen')
 assert.deepEqual(s.facts,{})
 assert.equal(t('我好累，想出去走走').kind,'ask')
 assert.equal(t('先别推荐，只想聊聊').kind,'listen')
 assert.equal(t('北京，安排一天').kind,'plan')
 const copy=structuredClone(s.plan)
 assert.equal(t('我好累，取消下午的行程').kind,'proposal')
 assert.deepEqual(s.plan,copy)
 assert.ok(s.proposal.plan.days[0].stops.length<copy.days[0].stops.length)
 assert.equal(t('第八站停留10分钟').kind,'notice')
 assert.equal(t('想走得轻松一点').kind,'proposal')
})
test('P06 · 看图换图停止，不出现计划或位置授权',()=>{
 const [s,t]=start()
 for(const text of ['我只想聊聊','只想看河岸照片','再一张','不看了'])t(text)
 assert.deepEqual(s.turns.map(m=>m.kind),['listen','photo','photo','listen'])
 assert.notEqual(s.turns[1].index,s.turns[2].index)
 assert.equal(s.plan,null)
 assert.equal(t('帮我排半天').kind,'plan')
 assert.ok(s.plan.notes.some(x=>x.includes('北京')))
})
test('P06 · 直接指令和拒绝高于候选追问',()=>{
 for(const {key} of STRATEGIES){
  const [s,t]=start('北京',{strategy:key})
  t('好累，想出去走走')
  assert.equal(t('不想说位置，直接推荐').kind,'recommend')
  assert.ok(s.declined.includes('origin'))
  assert.notEqual(t('附近还有什么').kind,'ask')
  t('还想走走');t('想出去散散心')
  assert.ok(s.turns.filter(x=>x.kind==='ask').length<=2)
  assert.equal(t('不想出门了').kind,'listen')
 }
})
test('P08 · 同行人、日期、预算、起点、清空不复活',()=>{
 const profile=emptyProfile();profile.fields={company:'长辈',tags:['tea'],city:'上海'}
 const [s,t]=start('',{profile})
 t('和家人');assert.equal(s.facts.company,'家人')
 t('就我一个人');assert.equal(s.facts.company,'独自')
 t('预算五百元');assert.equal(s.facts.budget,500)
 t('清空预算');t('明天从北邮西土城校区出发，想看水、人少点')
 assert.equal(s.facts.date,'2026-12-31')
 assert.equal(s.facts.origin,'北邮西土城校区')
 t('重新规划路线');assert.equal(s.plan.budget,null)
 t('删除起点');assert.ok(!s.facts.origin)
 clearIdeas(s,profile);assert.deepEqual(currentFacts(s,profile),{})
 editFields(s,{city:'成都'});assert.deepEqual(currentFacts(s,profile),{city:'成都'})
})
test('P11 · 三种记忆档、拒绝、手改锁和清空',()=>{
 const p=emptyProfile()
 const [s,t]=start('',{profile:p})
 const speak=(text,enabled=true)=>offerMemory(p,s,t(text),enabled)
 speak('我喜欢安静的水边')
 assert.ok(p.pending.tags.includes('quiet'));assert.ok(!p.fields.tags)
 remember(p,'tags',null)
 speak('我喜欢水边');assert.ok(!p.pending.tags)
 speak('请记住我喜欢水边');assert.ok(p.fields.tags.includes('water'))
 p.mode='auto'
 speak('我平时和朋友一起旅行',false)
 assert.equal(p.pending.company,'朋友');assert.ok(!p.fields.company)
 speak('我平时和家人一起旅行')
 assert.equal(p.fields.company,'家人')
 assert.ok(!remember(p,'origin','精确地址'))
 p.mode='off'
 speak('记住我和朋友一起旅行')
 assert.equal(p.fields.company,'家人')
 assert.deepEqual(currentFacts(newChat(),p),{})
 assert.deepEqual(wipeProfile(p).fields,{})
})
test('P13 · 同名消歧，路名不切城，全国基础城市诚实提示',()=>{
 const [s,t]=start()
 assert.equal(t('元大都城垣遗址公园').kind,'clarify')
 assert.deepEqual(s.lastIds,['moon','haitang'])
 assert.equal(t('小月河').ids[0],'moon')
 assert.equal(t('上海人民公园').ids[0],'people_sh')
 assert.equal(t('成都人民公园').ids[0],'tea')
 assert.equal(t('上海南京路步行街').ids[0],'nanjingroad')
 assert.equal(t('给我推荐三亚的公园').kind,'lookup')
 for(const p of catalog){
  assert.ok(matchPlaces(p.name,p.city)[0].places.includes(p))
  assert.deepEqual(findCities(p.name).filter(c=>c!==p.city),[],p.name)
 }
 for(const x of [...heroes.map(h=>h.id),...themes.flatMap(t=>t.ids)])assert.ok(here(x))
})
test('P14+15 · 评分口径独立，赞踩不改平台排序',()=>{
 const [s,t]=start()
 const a=t('紫竹院公园的评分怎么样')
 assert.equal(a.kind,'evidence')
 assert.equal(here(a.ids[0]).scores.scores.length,2)
 const b=t('南长河的口碑')
 assert.match(b.reply,/周边/)
 for(const [input,expected]of [[1,1],[-1,-1],[-1,0]])assert.equal(toggleReaction(a,input),expected)
 const p=here('moon')
 assert.equal(referenceView(p,{trip:{opinion:95}})[0].provider,'trip')
 assert.equal(referenceView(p)[0].provider,'official')
})
test('P16 · 重点路线、餐食预留、多日、跨城、地铁和时间冲突',()=>{
 for(const city of deep){
  const r=makePlan({city},citiesMeta[city].ids,{fixed:true})
  assert.deepEqual(r.plan.days[0].stops.map(x=>x.id),citiesMeta[city].ids)
  const multi=makePlan({city,days:3}).plan
  const days=schedule(multi).days
  assert.equal(days.length,3)
  assert.ok(days.some(d=>d.rows.some(r=>r.rest===60)))
  const spots=days.flatMap(d=>d.rows.map(r=>r.id))
  assert.equal(new Set(spots).size,spots.length)
  assert.ok(rankPlaces({city,tags:['quiet'],budget:0}).every(p=>!p.budget))
 }
 const [s,t]=start()
 assert.equal(t('成都三天两晚怎么玩').plan.days.length,3)
 const m=t('北京到上海再成都跨城安排6天')
 assert.equal(m.kind,'proposal')
 assert.deepEqual(s.proposal.plan.days.filter(d=>d.transfer).map(d=>d.city),['上海','成都'])
 assert.ok(railRoute('北邮西土城校区','国家图书馆').text.includes('国家图书馆'))
 assert.ok(schedule(suggest(s.plan,'start',{time:1430}).plan).conflicts.length)
 assert.equal(dateAdd('2026-12-31',1),'2027-01-01')
})
test('P17 · 手改优先、旧方案失效、重复采纳和收藏快照',()=>{
 const [s,t]=start('北京')
 t('围绕紫竹院安排一天')
 const lib=emptyLibrary(),a=saveCopy(lib,s.plan)
 assert.ok(manual(s,'reorder',{index:1,target:0}).plan)
 const m=t('看看雨天备选')
 assert.equal(m.kind,'proposal')
 assert.equal(s.plan.version,2)
 manual(s,'duration',{index:0,minutes:95})
 assert.ok(accept(s,m.proposalId).error)
 assert.equal(s.plan.days[0].stops[0].minutes,95)
 const b=t('第二站改成45分钟')
 assert.equal(accept(s,b.proposalId).plan.version,4)
 assert.ok(accept(s,b.proposalId).error)
 assert.equal(a.plan.version,1)
 assert.equal(s.plan.days[0].stops[1].minutes,45)
})
test('P20+21 · 地区不转发，公开内容不带起点、文本和日期',()=>{
 const [s,t]=start('北京')
 assert.notEqual(t('紫竹院公园').kind,'agency')
 assert.equal(t('帮我问一下当地文旅').kind,'agency')
 t('明天从北邮出发帮我安排一天')
 const shared=JSON.stringify(shareContent(s.plan))
 assert.doesNotMatch(shared,/北邮|2026-|profile|origin|budget|title|notes|version/)
})
