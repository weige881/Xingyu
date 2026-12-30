import {st,views,dialogs,forms,actions,afters,esc,api,open,top,close,paint,toast,showError,isOnline,dayTime,packed} from './runtime.js'
import {I,IB,B,bird,section,select,choiceDict,modeButton,sheet,empty,spin,submit,link,confirmDialog,photograph} from './ui.js'
import {catalog,here,deep,cityNames} from './catalog.js'
import {cityInput} from './chat.js'
import {topics} from './consult.js'
import {combineBallots} from './assessment.js'
import {STRATEGIES} from './dialog.js'

const staffState={pending:'身份待审核',verified:'身份已核准',rejected:'申请已退回',suspended:'服务已暂停'}
const statusText={draft:'草稿待测试',testing:'正在测试',tested:'测试通过，等待审核',failed:'测试未通过',approved:'审核通过，可发布',published:'已发布'}
const navItems={overview:['ChartNoAxesCombined','概览'],orgs:['Building2','机构审核'],users:['UsersRound','账号管理'],catalog:['MapPin','地点资料'],weights:['SlidersHorizontal','信源调权'],services:['Gauge','服务与用量'],policy:['MessagesSquare','策略评估'],audit:['FileCheck2','操作记录']}
const serviceNames={bupt:'北邮主模型',glm:'智谱备用模型',amap:'高德 Web 服务',jsmap:'高德网页地图',search:'Tavily 检索',agency:'外部文旅接口',autoMemory:'自动记忆',llm:'模型合计'}
const dataGroups={facts:'事实',location:'地点',opinion:'口碑'}
const providers={official:'官方资料',advisor:'Tripadvisor',trip:'Trip.com',editorial:'编辑建议',map:'地图',reference:'公开条目'}
const plain=(s,cls='')=>'<p class="fine '+cls+'">'+esc(s)+'</p>'
const tag=(s,warn=false)=>'<span class="tag '+(warn?'warn':'')+'">'+esc(s)+'</span>'
const card=(title,body,addon='')=>`<section class="console-card"><div class="row between"><h3>${esc(title)}</h3>${addon}</div>${body}</section>`
const selector=(name,dict,value)=>select(name,dict,value,name)
const table=(titles,rows,none='还没有记录')=>rows.length?`<div class="table-wrap" data-scroll="table-${esc(titles[0])}"><table><thead><tr>${titles.map(t=>'<th>'+esc(t)+'</th>').join('')}</tr></thead>
 <tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:plain(none)
const stat=(title,value,hint)=>`<div class="stat"><span>${esc(title)}</span><b>${esc(value)}</b><small>${esc(hint)}</small></div>`
const waiting=()=>'<div class="portal-wait">'+spin('读取本机记录')+'</div>'
function shell(title,content){
 const link=st.page==='admin'?'/staff':'/admin'
 return `<div class="console"><header class="console-top">
 <div class="row"><a href="/" class="logo">${bird(35)}<span>行遇</span></a><b>${esc(title)}</b></div>
 <div class="row">${modeButton()}${st.user?.admin?'<a class="inline" href="'+link+'">'+(link==='/staff'?'机构工作台':'平台管理')+'</a>':''}
 <a class="inline home-link" href="/">返回首页</a>${st.user?B('logout',I('LogOut',17)+'退出','btn small'):B('account','登录','btn small primary')}</div>
 </header><div class="console-wrap">${content}</div></div>`
}
const noSession=admin=>empty(admin?'LockKeyhole':'Building2',admin?'登录管理账号':'登录个人账号后继续',admin?'平台管理员由本机操作者授权。':'可以直接用个人账号申请机构角色，审核通过后再配置服务。',B('account','登录或注册','btn primary'))
function gate(admin){
 const d=admin?st.admin:st.staff
 if(!st.user)return noSession(admin)
 if(admin&&!st.user.admin)return empty('ShieldAlert','需要平台管理权限','该账号只能使用个人功能或申请机构身份。')
 if(!d)return waiting()
 if(d.error)return empty('Info','暂时未能加载',d.error,B('loadportal','重试','btn'))
 return ''
}
async function load(){
 const view=st.page
 if(!['staff','admin'].includes(view)||!st.user||st.busyPortal)return
 st.busyPortal=true
 try{
  const res=await api(view==='staff'?'/staff':'/admin/overview')
  if(st.page===view)st[view]=res
 }catch(e){if(!e.ignored)st[view]={error:e.message}}
 finally{st.busyPortal=false;paint()}
}
afters.push(({onlyLayer})=>{
 if(!onlyLayer&&st.page==='staff'&&document.querySelector('form[data-form=draft]'))refreshGuides(document.querySelector('form[data-form=draft]'))
 if(!onlyLayer&&['admin','staff'].includes(st.page)&&st.user&&!st[st.page]&&!st.busyPortal&&!(st.page==='admin'&&!st.user.admin))load()
})
actions.loadportal=load
async function update(path,method,params,title,options={}){
 const res=await api(path,method,params,{timeout:18000})
 if(options.close)close()
 if(title)toast(title)
 await load()
 return res
}
function application(){
 return card('申请机构服务',`<form data-form="apply" class="stack">
 <p class="intro">提交代表的机构名称、服务范围和可公开核验的资料。审核通过前不会向旅客展示服务或开放接口。</p>
 <label>机构名称<input name="name" required minlength="2" maxlength="42" placeholder="例如，海淀河岸文化服务中心（课程样例）"></label>
 <div class="form-grid"><label>城市${cityInput()}</label><label>区县范围<input name="district" maxlength="24" placeholder="例如，海淀区。留空覆盖全市"></label></div>
 <label>公开核验依据<textarea name="proof" minlength="5" maxlength="220" required rows="3" placeholder="公开官网或课程样例说明，请勿填写证件号、密钥及私人联系方式。"></textarea></label>
 ${submit('提交身份审核')}</form>`)
}
function profileCard(o){
 return card(o.identity.name,`<div class="row wrap-row">${tag(staffState[o.state])}${tag(o.identity.city+' · '+(o.identity.district||'全市'))}
 ${o.version?tag('当前发布 v'+o.version):tag('尚未发布',true)}</div>
 ${plain(o.state==='pending'?'等待平台核验身份。可稍后刷新查看审核结果。':o.state==='rejected'?'核验未通过，完善资料后可再次提交。':o.state==='suspended'?'当前咨询入口已停用。请联系平台核实状态。':'范围由平台审核决定，草稿的修改不会影响已发布的版本。')}`,
 B('loadportal',I('RefreshCw',15)+'刷新','inline'))
}
const topicBox=d=>'<div class="chipbox">'+topics.map(t=>`<label class="check-tag"><input type="checkbox" name="topics" value="${esc(t)}" ${d.topics.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')+'</div>'
function savedGuides(x){
 return Object.entries(x?.guides||{}).map(([id,note])=>`<div class="staff-note"><b>${esc(here(id)?.name)}</b><p>${esc(note)}</p></div>`).join('')
}
function guideField(p,guide=''){
 return `<label>${esc(p.name)}<textarea data-guide="${esc(p.id)}" minlength="4" maxlength="180" rows="3" placeholder="比如，适合在哪段散步，哪边的步道比较好走。">${esc(guide)}</textarea></label>`
}
function refreshGuides(form){
 const region=form.querySelector('.edit-guides')
 const picks=[...form.querySelectorAll('[name=picks]:checked')].map(el=>el.value)
 const allow=form.elements.type.value==='sample'&&form.querySelector('[name=topics][value="游览建议"]:checked')
 for(const id of picks)if(!region.querySelector('[data-guide="'+id+'"]')){
  region.insertAdjacentHTML('beforeend',guideField(here(id)))
 }
 for(const entry of region.querySelectorAll('textarea')){
  entry.disabled=!allow||!picks.includes(entry.dataset.guide)
  entry.closest('label').hidden=entry.disabled
 }
 region.hidden=!allow||!picks.length
}
function weekOverview(d){
 const o=d.org,week=d.week
 if(!week||!o?.published)return ''
 const active=o.published
 const activePicks=active.picks.map(here).filter(Boolean)
 const highlights=activePicks.map(p=>`<li>${photograph(p.photo,p.name)}<span>${esc(p.name)}</span></li>`).join('')
 return `<section class="agency-overview" aria-label="本机构近七天服务情况">
 <div class="agency-service"><div class="row between"><h3>${esc(active.name)}</h3>${tag(active.type==='sample'?'模拟服务':'真实接口')}</div>
 <p>${esc(active.topics.join(' · '))}</p>
 ${highlights?' <ul>'+highlights+'</ul>':plain('当前版本没有指定推荐去处。')}</div>
 <div class="agency-counts"><div class="row between"><h3>近七天咨询</h3><span class="fine">截至 ${esc(week.end)}</span></div>
 <div class="week-total"><div><strong data-sim-count>${week.simulated}</strong><span>已确认的模拟咨询</span></div>
 <div><strong data-real-count>${week.real}</strong><span>真实接口调用</span></div></div>
 ${week.topics.length?'<div class="sim-topics"><span>模拟咨询</span>'+week.topics.map(t=>'<b>'+esc(t.topic)+' '+t.calls+' 次</b>').join('')+'</div>':plain('本机构测试、取消和预览均不计入咨询。')}</div></section>`
}
function configCard(data){
 const org=data.org,reg=org.identity
 const d=org.draft||{name:reg.city+'旅行助手',intro:'用本地公开资料介绍到访方式，具体开放安排请出发前再核对。',type:'sample',endpoint:'',picks:[],topics:topics.slice(0,3),simulation:'ok'}
 const choices=catalog.filter(p=>p.city===reg.city&&(!reg.district||p.district===reg.district))
 return card('维护咨询服务',`<form data-form="draft" class="stack">
 <label>对外显示名称<input name="name" maxlength="45" minlength="2" required value="${esc(d.name)}"></label>
 <label>服务介绍<textarea name="intro" rows="3" maxlength="360" required>${esc(d.intro)}</textarea></label>
 <div class="stack tight"><b>可回答的主题</b>${topicBox(d)}</div>
 <div class="stack tight"><b>推荐去处 · 最多六个</b><div class="chipbox choose-picks">${choices.length?choices.map(p=>`<label class="check-tag"><input type="checkbox" name="picks" value="${p.id}" ${d.picks.includes(p.id)?'checked':''}><span>${esc(p.name)}</span></label>`).join(''):'<small>本范围暂时没有随包地点可选。</small>'}</div></div>
 <div class="stack edit-guides" ${d.type==='sample'&&d.topics.includes('游览建议')&&d.picks.length?'':'hidden'}>
 <div><b>给旅客的游览建议</b>${plain('选填，仅用于本机模拟。平台复核并发布后，游客主动询问该地点的「游览建议」时显示。每处最多 180 字。')}</div>
 ${d.picks.filter(id=>here(id)).map(id=>guideField(here(id),d.guides?.[id])).join('')}</div>
 <label>服务类型${selector('type',{sample:'模拟机构 · 不外发',external:'真实 HTTPS 接口'},d.type)}</label>
 <label id="endpointField" ${d.type!=='external'?'hidden':''}>核准接口${selector('endpoint',{'':'请选择核准地址',...choiceDict(data.targets)},d.endpoint)}
 <small>采用服务端 Bearer 授权。未配置核准目标及专属凭据时不能保存真实服务。</small></label>
 <label id="simulationField" ${d.type!=='sample'?'hidden':''}>模拟测试条件${selector('simulation',{ok:'正常应答',timeout:'超时',empty:'空答',format:'非法动作字段'},d.simulation)}</label>
 ${submit('保存为新草稿')}</form>`,tag('草稿 v'+org.revision))
}


function trialPanel(o){
 const x=o.draft
 if(!x||x.type!=='sample'||o.version===o.revision)return ''
 const region=o.identity,all=catalog.filter(p=>p.city===region.city&&(!region.district||p.district===region.district))
 const available=Object.fromEntries(all.map(p=>[p.id,p.name]))
 const picked=x.picks.find(id=>x.guides?.[id])||x.picks[0]||all[0]?.id,exampleTopic=Object.keys(x.guides||{}).length?'游览建议':x.topics[0]
 const saved=st.testInput?.revision===o.revision?st.testInput:null
 return `<div class="staff-trial stack tight">
 <div class="form-grid">${all.length?'<label>试问地点'+selector('testPlace',available,saved?.place||picked)+'</label>':''}
 <label>咨询主题${selector('testTopic',choiceDict(x.topics),saved?.topic||exampleTopic)}</label></div>
 <label>测试问题<textarea name="testQuestion" rows="2" maxlength="360" required>${esc(saved?.question||'第一次来，有什么适合慢慢走的路线？')}</textarea></label>
 ${plain('试问按所选地点、主题和已保存的版本匹配，使用公开示例即可。不会计入游客咨询。')}</div>`
}
function studio(d){
 const o=d.org,x=o.draft
 const simulated=d.samples||[]
 const sampleTable=table(['日期','版本','主题','模拟次数'],simulated.map(s=>[esc(s.day),'v'+s.version,esc(s.topic),s.calls]),'发布后，旅客确认的本机模拟咨询会按主题汇总。')
 const statsView=table(['日期','状态','授权咨询','平均耗时'],d.stats.map(s=>[esc(s.day),esc(s.status),s.calls,Math.round(s.ms)+' ms']),'没有真实咨询。模拟和测试请求不会计入。')
 const status=`<div class="stack">
 <ol class="steps">${[['保存草稿',!!x],['测试通过',!!x&&o.tested===o.revision],['平台复核',!!x&&o.approved===o.revision],['发布上线',!!x&&o.version===o.revision]].map(([t,ok])=>`<li class="${ok?'done':''}">${I(ok?'CircleCheck':'CircleDot',17)}${t}</li>`).join('')}</ol>
 ${x?plain(x.type==='sample'?'只用本机资料进行模拟，无真实机构外发。':'对已保存的接口发送固定测试题与公开样例地点，授权由服务端管理。'):plain('请先保存配置。')}
 ${trialPanel(o)}
 ${x?`<div class="row wrap-row">${B('stafftest',I('Play',15)+'测试 v'+o.revision,'btn soft',{},'',o.version===o.revision)}${B('publish','发布 v'+o.revision,'btn primary',{},'',o.tested!==o.revision||o.approved!==o.revision||o.version===o.revision)}</div>`:''}
 ${st.testReceipt?.revision===o.revision?'<div class="callout"><b>测试回执 · '+esc(st.testReceipt.testPlace)+' · '+esc(st.testReceipt.testTopic)+'</b><p>'+esc(st.testReceipt.answer.answer)+'</p>'+plain(st.testReceipt.answer.source)+'</div>':''}
 </div>`
 return `${weekOverview(d)}<div class="two-cols">${configCard(d)}<div class="stack">${card('测试与发布',status,tag(statusText[o.status]||'待配置'))}
 ${o.published?card('已发布版本',plain(o.published.intro)+savedGuides(o.published)+'<div class="chipbox">'+o.published.topics.map(t=>tag(t)).join('')+'</div>',tag('v'+o.version)):''}
 ${o.published?.type==='sample'||simulated.length?card('本机演练记录','<div class="sample-stats">'+sampleTable+'</div>'+plain('仅汇总本机构已获得确认的模拟咨询。测试、拒绝和未发送的预览均不计入。'),tag('模拟')):''}
 ${card('仅本机构的真实咨询统计',statsView)}
 ${card('接入协议',plain('仅接受核准 HTTPS POST 目标。请求为 JSON，包含 place、city、district、topic 与 question 五项。答复必需 answer 和 source 两段纯文本。可选 url、updated 和 applicable。响应超时、动作指令、空答复均无法发布。'))}</div></div>`
}
views.staff=()=>{
 const check=gate(false)
 if(check)return shell('机构工作台',check)
 const d=st.staff,o=d.org
 return shell('机构工作台',`<div class="staff-page stack"><h1>文旅机构服务</h1>${o?profileCard(o):''}${!o||o.state==='rejected'?application():o.state==='verified'?studio(d):''}</div>`)
}
forms.apply=data=>update('/staff/apply','POST',{...data,city:data.city.trim().replace(/市$/,''),district:data.district.trim()},'申请已提交。')
forms.draft=(data,form)=>{
 const all=new FormData(form)
 const draft={...data,topics:all.getAll('topics'),picks:all.getAll('picks')}
 draft.guides=Object.fromEntries([...form.querySelectorAll('[data-guide]:not(:disabled)')].filter(e=>e.value.trim()).map(e=>[e.dataset.guide,e.value.trim()]))
 if(draft.type==='sample')draft.endpoint=''
 else draft.simulation='ok'
 if(!draft.topics.length)return toast('请选择至少一个主题。')
 if(draft.picks.length>6)return toast('最多选择六个推荐地点。')
 return update('/staff/draft','PUT',{revision:st.staff.org.revision,draft},'新草稿已保存，请重新测试。')
}
document.addEventListener('change',e=>{
 const config=e.target.closest('form[data-form=draft]')
 if(config&&['picks','type','topics'].includes(e.target.name)){
  if(e.target.name==='picks'&&config.querySelectorAll('[name=picks]:checked').length>6){
   e.target.checked=false
   toast('当前已选择六个地点。')
  }
  refreshGuides(config)
 }
 if(e.target.name==='type'&&config){
  document.getElementById('endpointField').hidden=e.target.value!=='external'
  document.getElementById('simulationField').hidden=e.target.value!=='sample'
 }
})
actions.stafftest=()=>{
 const o=st.staff.org
 if(st.testingDraft)return
 const input={revision:o.revision}
 if(o.draft.type==='sample'){
  const panel=document.querySelector('.staff-trial')
  input.question=panel.querySelector('[name=testQuestion]').value.trim()
  if(!input.question)return toast('先写一句测试问题。')
  const pid=panel.querySelector('[name=testPlace]')?.value
  if(pid)input.place=pid
  input.topic=panel.querySelector('[name=testTopic]').value
  st.testInput=input
 }
 const run=async()=>{
  if(st.testingDraft)return
  st.testingDraft=true
  st.testReceipt=null
  try{
   st.testReceipt=await api('/staff/test','POST',input,{timeout:12000})
   toast('测试通过，等待平台审核。')
  }finally{st.testingDraft=false;await load()}
 }
 if(o.draft.type==='external'){
  if(!isOnline())return open('mode')
  return confirmDialog('单次接口测试','核准服务将收到固定测试题和公开样例地点信息。不会发送真实游客数据。','发送测试',run)
 }
 return run()
}
actions.publish=()=>confirmDialog('发布此版本？','经测试与审核的服务将按地区、专题匹配。旧版本将被替换。','确认发布',()=>update('/staff/publish','POST',{revision:st.staff.org.revision},'新版本已发布。'))
function overview(d){
 const waiting=d.orgs.filter(o=>o.state==='pending'||o.tested&&o.tested!==o.approved)
 const day=d.usage.filter(v=>v.day===d.today),sum=day.reduce((n,v)=>n+v.calls,0)
 return `<div class="stats">
 ${stat('本机账号',d.users.length,'含机构与管理员')}
 ${stat('已发布机构',d.orgs.filter(o=>o.version&&o.state==='verified').length,waiting.length+' 项待审核')}
 ${stat('详细地点',d.catalog.total,Object.keys(d.catalog.coverage).length+' 座有本地资料的城市')}
 ${stat('今日请求',sum,'不含模拟和缓存命中')}</div>
 ${card('服务预算',budgets(d),B('admintab','管理服务'+I('ArrowRight',15),'inline',{key:'services'}))}
 ${card('今日异常',usageTable(day.filter(x=>x.status!=='ok')))}
 ${card('最近变更',auditTable(d.audit.slice(0,6),false))}`
}


function orgTable(d){
 return d.orgs.length?d.orgs.map(org=>{
  const o=org.identity,x=org.draft,k=org.state,v=org.revision
  const a=(key,label,cls='')=>B('revieworg',label,'btn small '+cls,{key,id:org.id,rev:v})
  return card(o.name,`<p>${esc(o.city)} · ${esc(o.district||'全市')}　${esc(o.proof)}</p>
  ${x?`<div class="callout"><b>v${v} · ${esc(x.name)} · ${x.type==='sample'?'本机模拟':'真实接口'}</b>
  <p>${esc(x.intro)}</p>${plain(x.topics.join(' · '))}${plain(x.type==='sample'?'模拟条件 '+x.simulation:x.endpoint+' · Bearer')}
  ${plain('推荐 '+(x.picks.map(i=>here(i)?.name).join('、')||'暂无'))}${savedGuides(x)}</div>`:''}
  <div class="row wrap-row">${k==='pending'?a('verify','核准身份','primary')+a('reject','退回'):
   k==='verified'?(x&&org.tested===v&&org.approved!==v?a('approve','审核通过 v'+v,'primary'):'')+a('suspend','暂停服务','danger'):
   k==='suspended'?a('resume','恢复服务','primary'):''}</div>`,
  tag(staffState[k]+' · '+(statusText[org.status]||'待配置')))
 }).join(''):card('机构审核',empty('Building2','还没有申请','个人账号可以在机构工作台提交资料。'))
}
const userTable=d=>card('账号与权限',table(['用户名','身份','创建时间','状态','操作'],d.users.map(u=>[
 esc(u.name),u.admin?'管理':d.orgs.some(o=>o.state==='verified'&&o.uid===u.id)?'机构':'个人',dayTime(u.created*1000),tag(u.active?'正常':'暂停',!u.active),
 u.admin?'本机维护':B('userstate',u.active?'停用':'恢复','inline',{id:u.id,enabled:u.active?0:1})])))
const catalogView=d=>card('地点数据包 · '+esc(d.catalog.edition),`<div class="stats">
 ${stat('城市索引',d.catalog.cities,'用于目的地检索')}
 ${stat('地点',d.catalog.total,'单独计算每个实体')}
 ${stat('有图地点',d.catalog.pictures,'其余使用标注的示意图')}
 ${stat('资料链接',d.catalog.sources,'最近核对 '+d.catalog.checked)}</div>
 ${table(['城市','已收录地点','非传统地点','覆盖范围'],Object.entries(d.catalog.coverage).map(([city,n])=>[
 esc(city),n,catalog.filter(p=>p.city===city&&p.tags.includes('local')).length,deep.includes(city)?'深度':'基础']))}
 <p class="fine">地点包与当前程序一同校验和切换。为保持离线版一致，更新与恢复由本机数据包工具执行。</p>`,B('credits','许可与来源','inline'))
function budgets(d){
 return `<div class="budgets">${Object.entries(d.budget).map(([k,v])=>`<div>
 <div class="row between"><b>${serviceNames[k]}</b>${tag(v.used+' / '+v.limit,!v.limit||v.used>=v.limit*.8)}</div>
 <progress max="${v.limit||1}" value="${Math.min(v.used,v.limit)}"></progress></div>`).join('')}</div><p class="fine">按北京时间自然日限制请求数。一次发言可能调用多项服务。失败请求也占本机调用预算，实际费用以提供方账单为准。地图组件直接加载的图块不计入代理次数。</p>`
}
function usageTable(values){
 return table(['日期','渠道','接口','模型','状态','调用数','输入 / 输出 token','平均耗时'],
 values.map(v=>[v.day,serviceNames[v.provider]||esc(v.provider),esc(v.kind),esc(v.model||'—'),tag(v.status,v.status!=='ok'),v.calls,v.input+' / '+v.output,v.ms+' ms']))
}
function weightsView(d){
 const authors=Object.fromEntries(d.users.map(u=>[u.id,u.name]))
 return card('平台统一管理信源',plain('每类信息独立排序。调权依据单独存档，变动达到 15 分时需另一位管理员审核。用户赞踩不改变公共权重。')+
 table(['信源','事实','地点','口碑'],Object.entries(d.weights).map(([k,v])=>[providers[k],...Object.entries(v).map(([cat,n])=>B('editweight',n+I('Pencil',14),'inline',{k,cat,n}))])))+
 card('调整与复核',table(['范围','分值变化','依据','提交人','复核人','状态'],d.requests.map(r=>{
  const [p,c]=r.category.split('.')
  return [providers[p]+' · '+dataGroups[c],r.original+' → '+r.proposed,esc(r.evidence),esc(authors[r.author]),esc(authors[r.reviewer]||'—'),
   r.state==='pending'&&r.author!==d.me?B('reviewweight','同意','inline',{id:r.id,allow:1})+'　'+B('reviewweight','驳回','inline',{id:r.id,allow:0}):
   tag(({pending:'待复核',applied:'已执行',rejected:'已驳回'})[r.state])]
 })))
}
function servicesView(d){
 const items={...d.services,autoMemory:d.autoMemory}
 return card('今日预算',budgets(d))+card('服务开关',table(['功能','授权状态','平台开关','操作'],Object.entries(items).map(([key,enabled])=>[
 serviceNames[key],key==='autoMemory'?'本机':enabled?d.enabled[key]?'已配置':'未配置':'关闭中',tag(enabled?'开启':'停用',!enabled),
 B('changeservice',enabled?'暂停':'恢复','inline',{key,enabled:enabled?0:1})
 ])))+card('调用记录 · 按日汇总',usageTable(d.usage))
}
function auditTable(rows,allow=true){
 const eventLabels={'org.apply':'申请机构','org.verify':'核准机构','org.reject':'退回机构','org.publish':'发布服务','org.approve':'复核草稿','org.edit':'保存草稿','org.suspend':'暂停机构','org.resume':'恢复机构','org.test.failed':'测试失败','org.test.passed':'测试通过','service.change':'服务开关','weight.change':'信源调整','weight.review':'复核调权','weight.submit':'提交调权','policy.change':'策略变更','user.disable':'停用账号','user.enable':'恢复账号','role.grant':'授权管理员','role.revoke':'撤销管理'}
 return table(['时间','操作者','动作','对象','变化','管理'],rows.map((r,index)=>{
  const undone=r.action.endsWith('.undo')
  const action=r.action.replace('.undo','')
  const canUndo=allow&&!undone&&['service.change','weight.change','policy.change'].includes(r.action)&&!rows.slice(0,index).some(other=>other.target===r.target&&other.action.startsWith(action))
  const target=serviceNames[r.target]||st.admin.orgs.find(x=>x.id===r.target)?.identity.name||st.admin.users.find(u=>u.id===r.target)?.name||r.target
  const describe=x=>x==null?'—':typeof x==='object'?Object.values(x).join(' / '):String(x)
  return [dayTime(r.at*1000),esc(r.actor||'本机操作者'),esc((undone?'回退 · ':'')+(eventLabels[action]||r.action)),esc(target),esc(describe(r.old)+' → '+describe(r.new)),canUndo?B('rollback','回退','inline',{id:r.id}):'—']
 }))
}


const strategyMap=Object.fromEntries(STRATEGIES.map((s,i)=>[s.key,(i+1)+' · '+s.label]))
function blindCard(){
 const r=st.ballotReport
 const input=`<label>选择匿名问卷 JSON，可同时选择多份<input id="ballot-input" type="file" multiple accept="application/json,.json" aria-label="选择匿名问卷"></label>`
 const explainer=plain('让参与者独立完成「对话盲评.html」。收齐同意提交的答卷后一次选入。本页只做临时统计，不会上传文件、保留原文或自动调整策略。')
 if(!r)return card('匿名盲评统计',explainer+input)
 const meta=plain('有效问卷 '+r.count+' 份 · 重复 '+r.duplicates+' 份 · 格式异常或题组不符 '+r.invalid+' 份。每次选择都重新统计。')
 const groups=r.groups.map(g=>plain('同批问卷 '+g.count+' 份 · 每份 8 组。过程分与契合度各为 1 至 5 分。')+
  table(['策略','评分次数','平均过程分','平均契合度'],Object.entries(g.scores).map(([key,m])=>[strategyMap[key],m.n,(m.feel/m.n).toFixed(2),(m.fit/m.n).toFixed(2)]))+
  plain('每一组都将「先听再问」与一个对照策略配对。题目不同，按配对读取偏好次数。')+
  table(['对照策略','对照组数','选先听再问','选对照','都可以','都不选'],Object.entries(g.pairs).map(([key,m])=>[strategyMap[key],m.n,m.gentle,m.other,m.either,m.neither]))+
  plain('程序、规划、资料与日期 · '+g.batch)).join('')
 return card('匿名盲评统计',explainer+input+meta+groups,B('removeballots','清除本页统计','inline'))
}
actions.removeballots=()=>{delete st.ballotReport;paint()}
document.addEventListener('change',async e=>{
 if(e.target.id!=='ballot-input'||st.page!=='admin'||!st.user?.admin)return
 const files=[...e.target.files],epoch=st.epoch
 if(!files.length)return
 if(files.length>300){e.target.value='';return toast('每次最多选 300 份问卷。')}
 const values=[]
 for(const file of files){
  if(file.size>32000){values.push(null);continue}
  try{values.push(JSON.parse(await file.text()))}catch{values.push(null)}
 }
 if(epoch!==st.epoch||!st.user?.admin||st.page!=='admin')return
 st.ballotReport=combineBallots(values)
 paint()
 toast('已在当前页面统计 '+st.ballotReport.count+' 份有效问卷。')
})
function policyView(d){
 const x=d.controls
 const models=st.modelList||[]
 const choices={...choiceDict(models.filter(x=>x.output>=680).map(x=>x.id)),[x.model]:x.model||'未配置'}
 return card('对话策略 · '+d.policy,`<form class="stack" data-form="policy">
 <div class="form-grid">
 <label>默认策略${selector('strategy',strategyMap,x.strategy)}</label>
 <label>推理强度${selector('effort',{low:'低',medium:'中',high:'高'},x.effort)}</label>
 <label>调用渠道${selector('provider',{auto:'北邮优先，智谱备用',bupt:'仅北邮',glm:'仅智谱'},x.provider)}</label>
 <label>北邮模型${selector('model',choices,x.model)}</label>
 </div>
 <p class="fine">备用模型 · ${esc(d.modelFallback)}。切换后在新载入的对话页生效，历史策略可在操作记录中回退。</p>
 <div class="row between">${B('models','查询可用模型','inline')}${submit('保存配置')}</div>
 </form>${models.length?table(['网关模型','输入上限','输出上限'],models.map(m=>[esc(m.id),m.input||'—',m.output||'—'])):''}`)+
 card('单轮对照',`<form class="stack" data-form="trymodel"><p class="fine">使用公开测试语句调用所选接口，会消耗一次模型请求。此处只展示识别结果。</p>
 <div class="form-grid"><label>策略${selector('strategy',strategyMap,x.strategy)}</label><label>渠道${selector('provider',{bupt:'北邮',glm:'智谱'},'bupt')}</label></div>
 <label>测试输入<input name="text" required maxlength="300" value="${esc(st.modelInput||'下班有点累，想在水边坐会儿')}"></label>
 ${submit('运行一次工具调用','soft')}</form>
 ${st.modelResults?.length?table(['模型','策略','动作','标签','回应'],st.modelResults.map(m=>[esc(m.model),strategyMap[m.strategy],esc(m.action),esc(m.tags.join('、')),esc(m.reply)])):''}`)+
 blindCard()+
 card('运行中的策略信号',plain('仅显示已登录用户的回答及可撤回反馈汇总。独立盲评需另做，赞踩不自动修改策略。')+
 table(['环境','策略','计数项','合计'],d.metrics.map(m=>[m.env==='local'?'本地':'联网',esc(strategyMap[m.strategy]),({turn:'回答',up:'赞',down:'踩'})[m.kind]||esc(m.kind),m.total])))
}
views.admin=()=>{
 const check=gate(true)
 if(check)return shell('平台管理',check)
 const d=st.admin,selected=st.consoleTab||'overview'
 const pages={overview,orgs:orgTable,users:userTable,catalog:catalogView,weights:weightsView,services:servicesView,policy:policyView,audit:d=>card('操作记录 · 最近 100 条',auditTable(d.audit))}
 return shell('平台管理',`<main class="admin-page">
 <nav data-scroll="admin-menu">${Object.entries(navItems).map(([key,[icon,t]])=>B('admintab',I(icon,18)+t,key===selected?'selected':'',{key})).join('')}</nav>
 <div class="admin-main stack"><div class="row between"><h1>${navItems[selected][1]}</h1>${B('loadportal',I('RefreshCw',16)+'刷新','btn small')}</div>${pages[selected](d)}</div>
 </main>`)
}
actions.admintab=({key})=>{st.consoleTab=key;paint();scrollTo(0,0)}
actions.revieworg=({id,key,rev})=>{
 const titles={verify:'核准机构身份',approve:'通过草稿审核',suspend:'暂停机构服务',resume:'恢复机构服务',reject:'退回申请'}
 const org=st.admin.orgs.find(o=>o.id===id)
 return confirmDialog(titles[key],org.identity.name+' · '+org.identity.city+org.identity.district+' · 草稿 v'+rev,'确认',()=>update('/admin/orgs/'+id,'POST',{revision:Number(rev),action:key},'机构状态已更新。'))
}
actions.userstate=({id,enabled})=>{
 const name=st.admin.users.find(u=>u.id===id).name
 return confirmDialog(enabled==='1'?'恢复账号？':'暂停账号？',name+' · 暂停时将结束这个账号的登录会话。','确认',()=>update('/admin/users/'+id,'PUT',{active:enabled==='1'},'账号状态已更新。'))
}
actions.changeservice=({key,enabled})=>confirmDialog(enabled==='1'?'恢复服务？':'暂停服务？',serviceNames[key]+' · 只改变平台可用性，用户仍需选择联网模式。','确定',()=>update('/admin/service','PUT',{key,enabled:enabled==='1'},'服务开关已更新。'))
actions.editweight=({k,cat,n})=>open('weight',{k,cat,n})
dialogs.weight=d=>sheet('调整信源权重',`<form data-form="weight" class="stack"><p>${providers[d.k]} · ${dataGroups[d.cat]} · 当前 ${d.n}</p>
 <label>新权重（0–100）<input name="value" type="number" min="0" max="100" value="${d.n}" required></label>
 <label>公开佐证与原因<textarea name="proof" minlength="5" maxlength="240" required placeholder="请填写复核材料，勿粘贴个人信息"></textarea></label>${submit('提交调整')}</form>`)
forms.weight=async({value,proof})=>{
 const d=top(),r=await update('/admin/weights','POST',{provider:d.k,category:d.cat,value:Number(value),proof},'',{close:true})
 toast(r.state==='applied'?'新权重已应用。':'等待另一名管理员复核。')
}
actions.reviewweight=({id,allow})=>update('/admin/weights/'+id+'/review','POST',{allow:allow==='1'},'复核已完成。')
actions.rollback=({id})=>confirmDialog('回退这一项？','恢复当时的旧值，并保留本次回退记录。','确认回退',()=>update('/admin/rollback/'+id,'POST',{},'已恢复旧值。'))
forms.policy=data=>update('/admin/controls','PUT',data,'策略已保存。')
actions.models=async()=>{
 if(!isOnline())return open('mode')
 st.modelList=(await api('/admin/models')).models;paint()
}
forms.trymodel=async({strategy,provider,text})=>{
 if(!isOnline())return open('mode')
 st.modelInput=text
 const r=await api('/admin/try/'+provider+'/'+strategy,'POST',{text},{timeout:17000})
 st.modelResults=[r,...(st.modelResults||[])].slice(0,10);await load()
}
