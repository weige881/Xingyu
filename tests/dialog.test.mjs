import test from 'node:test'
import assert from 'node:assert/strict'
import {newChat,localTurn} from '../web/src/dialog.js'
import {calendar,money} from '../web/src/when.js'
import {manual,offerMemory} from '../web/src/state.js'
import {schedule} from '../web/src/planner.js'
import {requestFor,wording,discreet} from '../web/src/semantic.js'

const start=city=>{
 const s=newChat(city)
 return [s,t=>localTurn(s,t,{today:'2027-04-17'})]
}
test('否定词的作用范围，以及一句话中同时存在情绪和任务',()=>{
 const [s,t]=start('北京')
 assert.equal(t('先别推荐行程').kind,'listen')
 assert.equal(t('只想看看紫竹院的照片，不要排路线').kind,'photo')
 assert.equal(t('这张照片是谁拍的').credit,'bamboo')
 assert.equal(t('不看了').kind,'listen')
 assert.equal(t('有点烦，想找个人少的公园坐一会儿，别安排打卡').kind,'recommend')
 assert.equal(t('文旅就不用帮我问了').kind,'notice')
 assert.equal(s.plan,null)
 assert.equal(t('直接给我一个地方').ids.length,1)
})
test('中文时点、连续时间和不应误读的口语',()=>{
 for(const t of ['慢一点','找一点绿色','想热闹一点','有一点累','选一些清静一点的地方']){
  assert.equal(calendar(t).start,undefined)
 }
 assert.deepEqual(calendar('下午两点到四点'),{start:840,finishBy:960,limitMinutes:null})
 assert.equal(calendar('18:45 之前离开').finishBy,1125)
 assert.equal(calendar('三月一日','2027-02-24').start,undefined)
 assert.equal(calendar('下周六','2027-04-18').date,'2027-04-24')
 assert.equal(calendar('下周日','2027-04-18').date,'2027-04-25')
 assert.equal(calendar('一个半小时').limitMinutes,90)
 assert.equal(calendar('2027-02-29').invalidDate,true)
 assert.equal(money('随便逛逛，预算每人两百五十元'),250)
 assert.equal(money('最多2小时'),undefined)
 assert.equal(money('最多三天'),undefined)
})
test('两小时窗口尊重边界，人工超时保留但标注，时间倒挂不给错误行程',()=>{
 const [s,t]=start('上海')
 assert.equal(t('下午六点到四点，规划外滩路线').kind,'notice')
 assert.equal(s.plan,null)
 assert.equal(t('下午2点至4点，在外滩排一段游玩路线').kind,'plan')
 assert.ok(schedule(s.plan).days[0].end<=960)
 assert.equal(s.plan.days[0].start,840)
 assert.ok(manual(s,'duration',{day:0,index:0,minutes:158}).plan)
 assert.ok(schedule(s.plan).conflicts.some(s=>s.includes('可用时间')))
 const old=structuredClone(s.plan)
 t('雨天备选')
 t('保留原方案')
 assert.deepEqual(old,s.plan)
 assert.equal(s.proposal,null)
})
test('短问不继承主消息，切换联网不补发历史，模型不能添加新目的地和补写操作',()=>{
 const [s,t]=start('上海')
 t('我好累，想出去走走').env='local'
 const m=s.turns.at(-1)
 assert.equal(requestFor(s,'好',m).previous,'')
 m.env='online'
 assert.equal(requestFor(s,'好',m).previous,m.reply)
 assert.equal(requestFor(s,'好',m,{short:true}).previous,'')
 for(const text of ['仅本地回答','不要外发','我的住址是公寓','我家在校区','拒绝联网，我的密码','手机号保密'])assert.ok(discreet(text))
 for(const reply of ['已为你发送，想看吗？','想去北京的什刹海吗？','想去哪儿？几个人？','你的手机号是多少？','我保证没什么人，你想去吗？']){
  assert.equal(wording(m,s,{reply,action:'ask'},m.text),'')
 }
 const r=t('今天只想说说话')
 assert.equal(wording(r,s,{reply:'你准备去哪儿散心？',action:'listen'},r.text),'')
})
test('P11 · 候选和手动记忆只取用户本轮主动表达的偏好',()=>{
 const [s,t]=start('成都')
 const p={mode:'confirm',fields:{},locked:[],blocked:[],pending:{}}
 assert.equal(t('我好累，想在成都和朋友去个安静的水边坐一会儿').kind,'recommend')
 offerMemory(p,s,t('请记住我喜欢逛博物馆'),true)
 assert.deepEqual(p.fields,{tags:['indoor']})
 assert.deepEqual(p.pending,{})
 const a={mode:'auto',fields:{},locked:[],blocked:[],pending:{}}
 offerMemory(a,s,t('今天好累，我喜欢喝茶，推荐个地方'),true)
 assert.deepEqual(a.fields,{tags:['sit','tea']})
 offerMemory(a,s,t('我喜欢看水，但仅这次，不要记住'),true)
 assert.deepEqual(a.fields,{tags:['sit','tea']})
})
test('天气和更改建议分开，消极情绪与照片不进入记忆',()=>{
 const [s,t]=start('成都')
 t('在成都慢慢逛一天')
 const before=structuredClone(s.plan)
 assert.equal(t('成都明天会下雨吗').kind,'weather')
 assert.deepEqual(s.plan,before)
 assert.equal(s.proposal,null)
 const p={mode:'auto',fields:{},locked:[],blocked:[],pending:{}}
 offerMemory(p,s,t('我好累'),true)
 offerMemory(p,s,t('我只想看看街巷照片'),true)
 assert.deepEqual(p.fields,{})
})

test('P08+13 · 一次只问缺少的条件，换图、改口和明确指向沿用新对象',()=>{
 const [s,t]=start('')
 const first=t('想找个安静的水边')
 assert.equal(first.kind,'ask')
 assert.equal(s.waiting,'city')
 assert.equal(t('北京吧').kind,'recommend')
 const photo=t('只看水边的照片')
 const next=t('再来一张')
 assert.notEqual(photo.ids[0],next.ids[next.index])
 const pinned=next.ids[next.index]
 assert.equal(t('就去这儿了，帮我安排半天').kind,'plan')
 assert.equal(s.plan.days[0].stops[0].id,pinned)
 const [,a]=start('北京')
 assert.ok(a('喝杯茶，给一个去处').ids.includes('laoshe_bj'))
 const [h,q]=start('上海')
 const one=q('想和女朋友去看夜景，直接给一个地方')
 assert.equal(h.facts.company,'两人')
 assert.equal(one.ids.length,1)
 assert.ok(q('去湖心亭茶楼看看').ids.includes('huxin_sh'))
})
test('P13+14 · 同名长城消歧，预约与距离都给出依据',()=>{
 const [s,t]=start('北京')
 assert.equal(t('想去长城看看').kind,'clarify')
 assert.match(t('故宫要预约吗').reply,/提前.*预约/)
 const reply=t('故宫附近还有什么好玩的？')
 assert.match(reply.reply,/从故宫.*直线/)
 assert.ok(!reply.ids.includes('palace_bj')&&reply.ids.includes('square_bj'))
 t('从北邮西土城校区出发，安排小月河半天')
 assert.match(t('小月河离我多远').reply,/直线约/)
 assert.ok(s.plan)
})
test('P16+17 · 远郊指定站分日，替换和删减只作用于点名日期',()=>{
 const [s,t]=start('成都')
 assert.equal(t('成都两天，青城山和都江堰，想慢慢来').kind,'plan')
 assert.deepEqual(s.plan.days.map(d=>d.stops.map(x=>x.id)),[['qingcheng'],['irrigation']])
 const [a,x]=start('北京')
 x('北京周末玩两天')
 const original=structuredClone(a.plan)
 assert.equal(x('把第二天换成室内').kind,'proposal')
 assert.deepEqual(a.proposal.plan.days[0],original.days[0])
 assert.notDeepEqual(a.proposal.plan.days[1],original.days[1])
 assert.equal(x('我想取消第一天的下午').kind,'proposal')
 assert.deepEqual(a.proposal.plan.days[1],original.days[1])
 assert.ok(a.proposal.plan.days[0].stops.length<original.days[0].stops.length)
 assert.equal(x('第三天改成室内').kind,'notice')
 assert.deepEqual(a.plan,original)
})
