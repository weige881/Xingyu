/** 只连接隔离临时服务和单文件页面。真实供应商另用显式探针。 */
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {readFile,mkdir,mkdtemp,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline'

const root=fileURLToPath(new URL('..',import.meta.url))
process.chdir(root)
const out=path.join(root,'.reports','browser')
await mkdir(out,{recursive:true})
const dir=await mkdtemp(path.join(out,'xy-test-'))
const python=process.env.XY_TEST_PYTHON||[path.join(root,'.venv/Scripts/python.exe'),path.join(root,'.venv/bin/python')].find(existsSync)||'python'
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean).find(existsSync)
const env={...process.env,XY_DATA_DIR:dir,PYTHONUTF8:'1'}
const server=spawn(python,['-X','utf8','tests/serve_fixture.py'],{cwd:root,windowsHide:true,env,stdio:['pipe','pipe','inherit']})
const lines=createInterface({input:server.stdout})
const url=await new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>reject(Error('服务未按时启动')),30000)
 lines.once('line',u=>{clearTimeout(timeout);resolve(u)})
 server.once('exit',()=>{clearTimeout(timeout);reject(Error('测试服务退出'))})
})
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
const file=pathToFileURL(path.join(root,'行遇-离线体验.html')).href
const log=[],broken=[],external=[]
const check=(id,actual)=>{log.push({id,actual});console.log('OK',id,actual)}
const only=process.argv[2]
const full=!only
const is=k=>full||only===k
let browser,stage='start',shotPage
const act=(p,a)=>p.locator('[data-a="'+a+'"]').first()
const click=(p,a)=>act(p,a).click()
const wait=(p,selector)=>p.locator(selector).first().waitFor({state:'visible'})
const txt=(p,selector)=>p.locator(selector).first().innerText()
const button=async(p,selector)=>p.locator(selector).first().click()
const idle=async p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
const setSize=async(p,width,height)=>{await p.setViewportSize({width,height});await idle(p)}
async function snap(p,name){
 await idle(p)
 await p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
}
async function size(p,name){
 await idle(p)
 const [w,scroll]=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])
 assert.ok(scroll<=w+1,name+' 发生横向溢出 '+w+' / '+scroll)
}
async function makeContext({width=1440,height=900,off=false,images=true}={}){
 const c=await browser.newContext({viewport:{width,height},locale:'zh-CN',timezoneId:'Asia/Shanghai',acceptDownloads:true,reducedMotion:'reduce',serviceWorkers:'block'})
 if(off)await c.setOffline(true)
 c.on('request',r=>{
  if(/^https?:/.test(r.url())&&!r.url().startsWith(url+'/'))external.push(new URL(r.url()).hostname)
 })
 await c.route('**/*',r=>{
  const u=r.request().url()
  if((!images&&r.request().resourceType()==='image')||(/^https?:/.test(u)&&!u.startsWith(url+'/')))return r.abort()
  return r.continue()
 })
 c.on('page',p=>{p.setDefaultTimeout(6000);p.on('pageerror',e=>broken.push([stage,e.name,e.message.slice(0,75)]))})
 return c
}
async function page(c,address=url){
 const p=await c.newPage();shotPage=p
 await p.goto(address,{waitUntil:'domcontentloaded'})
 await wait(p,'.topbar,.chatbar,.console-top,.share-wrap')
 await idle(p)
 return p
}
async function ask(p,text){
 const before=await p.locator('.turn:not(.pending)').count()
 await p.fill('.composer textarea',text)
 await button(p,'.composer .send')
 await p.waitForFunction(n=>document.querySelectorAll('.turn:not(.pending)').length>n&&document.querySelectorAll('.turn.pending').length===0,before)
 await idle(p)
}
async function register(p,name,password,login=false){
 await click(p,'account')
 if(!login)await click(p,'authmode')
 await p.fill('input[name=name]',name)
 await p.fill('input[name=password]',password)
 if(!login)await p.fill('input[name=confirm]',password)
 await button(p,'form[data-form=account] [type=submit]')
 await wait(p,'.signed,.admin-page,.staff-page,.mine')
}
async function mode(p,id){
 await button(p,'[data-a=mode]:visible')
 await button(p,'[data-a=choosemode][data-id="'+id+'"]')
 await p.locator('#overlay .sheet').waitFor({state:'detached'})
}
async function snapshotRoute(p){return p.locator('.trip-scroll .stop-link b').allTextContents()}
const close=async p=>{await button(p,'#overlay [data-a=close]');await idle(p)}
const submit=(p,id)=>button(p,'form[data-form='+id+'] [type=submit]')
async function saveDownload(p,key,ext){
 const started=p.waitForEvent('download')
 await click(p,key)
 const download=await started
 const name=path.join(out,'case.'+ext)
 await download.saveAs(name)
 return readFile(name)
}
async function firstScreens(){
 stage='布局与冷启动'
 for(const off of [true,false]){
  const c=await makeContext({off})
  const p=await page(c,off?file:url)
  for(const [w,h]of [[1440,900],[1366,768],[820,1180],[390,844],[320,680]]){
   await setSize(p,w,h)
   await size(p,'首页')
   assert.ok(await p.locator('.hero-photo img').evaluate(i=>i.complete&&i.naturalWidth>600))
   assert.ok(await p.locator('.send').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight))
   if([390,1440].includes(w)&&off)await snap(p,'home-'+w)
   await click(p,'pickcity');await size(p,'城市筛选');await close(p)
  }
  await click(p,'hero');assert.ok((await txt(p,'.location-caption')).length)
  await button(p,'[data-page=explore]');await size(p,'窄屏探索')
  await button(p,'.place-grid .photo-action');await size(p,'窄屏详情');await close(p)
  await c.close()
 }
 const c=await makeContext({images:false})
 const p=await page(c)
 await ask(p,'我只想聊聊')
 assert.equal(await p.locator('.workspace').count(),0)
 await c.close()
 check('P01+02','双模式各 5 个视口、弱图像环境、纯聊天无空地图')
}


async function journeys(){
 stage='离线倾听、看图、拒答、改口、地图与导出'
 const c=await makeContext({off:true})
 const p=await page(c,file)
 await ask(p,'我好累')
 assert.equal(await p.locator('.workspace').count(),0)
 await ask(p,'只想看看河岸照片')
 const first=await txt(p,'.photo-answer figcaption')
 await click(p,'cycle')
 assert.notEqual(first,await txt(p,'.photo-answer figcaption'))
 await ask(p,'不看了')
 assert.equal(await p.locator('.plan-summary').count(),0)
 await ask(p,'和家人，预算200元')
 await ask(p,'就我一个人')
 await ask(p,'清空预算')
 await click(p,'ideas')
 assert.equal(await p.inputValue('[name=company]'),'独自')
 assert.equal(await p.inputValue('[name=budget]'),'')
 await close(p)
 await ask(p,'明天从北邮西土城校区出发，围绕紫竹院安排一天')
 await wait(p,'.trip-title')
 await snap(p,'workspace')
 const before=await snapshotRoute(p)
 assert.ok(before.length>=3)
 await button(p,'.stop [data-a=movedown]')
 const order=await snapshotRoute(p)
 assert.deepEqual(order.slice(0,2),before.slice(0,2).reverse())
 await click(p,'duration');await p.fill('[name=minutes]','72');await submit(p,'editplan')
 await p.locator('.sheet').waitFor({state:'detached'})
 assert.match(await txt(p,'.stop .time-edit'),/1 小时12 分|1 小时 12 分/)
 await button(p,'[data-a=alt][data-action=rain]')
 await wait(p,'.reply-body .proposal')
 assert.deepEqual(await snapshotRoute(p),order)
 await button(p,'.reply-body [data-a=dismiss]')
 assert.deepEqual(await snapshotRoute(p),order)
 await click(p,'exportplan')
 const ics=await saveDownload(p,'calendarfile','ics'),png=await saveDownload(p,'imagefile','png')
 const content=ics.toString().replaceAll('\r\n ','')
 assert.deepEqual([...content.matchAll(/\r\nSUMMARY:([^\r]+)\r\n/g)].map(m=>m[1]),order)
 assert.ok(!content.includes('北邮')&&content.includes('Asia/Shanghai'))
 assert.equal(png.readUInt32BE(16),1110)
 assert.ok(png.readUInt32BE(20)>650)
 await close(p)
 const draft='留在主聊里的半句'
 await p.fill('.composer textarea',draft)
 await button(p,'.chatbar [data-page=explore]')
 await p.fill('.explore-search input','亮马河')
 await p.press('.explore-search input','Enter')
 await button(p,'.place-grid [data-id=river]')
 await button(p,'.detail-actions [data-a=short]')
 await p.fill('[name=q]:visible >> nth=-1','这里安静吗？')
 await submit(p,'short')
 await wait(p,'[data-a=resumequestion]')
 await close(p);await close(p)
 assert.equal(await p.inputValue('.explore-search input'),'亮马河')
 await button(p,'[data-a=recent]')
 assert.equal(await p.inputValue('.composer textarea'),draft)
 assert.deepEqual(await snapshotRoute(p),order)
 await button(p,'.chatbar [data-page=explore]')
 await button(p,'.place-grid [data-id=river]')
 await button(p,'.detail-actions [data-a=short]')
 await p.fill('textarea[name=q]','这里能坐会儿吗')
 await submit(p,'short');await click(p,'resumequestion')
 await p.locator('[data-a=createshort]').evaluate(b=>{b.click();b.click()})
 await wait(p,'.history-entry:nth-child(2)')
 assert.equal(await p.locator('.history-entry').count(),2)
 assert.equal(await p.locator('.trip-scroll').count(),0)
 await p.locator('.history-entry .switch-chat').last().click()
 assert.deepEqual(await snapshotRoute(p),order)
 await setSize(p,390,844)
 await size(p,'手机对话')
 await click(p,'togglework')
 await wait(p,'.workspace.shown')
 await size(p,'手机侧栏')
 await snap(p,'phone-route')
 await button(p,'.workspace [data-a=togglework]')
 await p.fill('.composer textarea','半句话')
 await button(p,'.chatbar [data-page=explore]')
 await button(p,'[data-page=mine]')
 await button(p,'[data-key=history]')
 await p.locator('.switch-chat').last().click()
 assert.equal(await p.inputValue('.composer textarea'),'半句话')
 await c.close()
 check('P03–06+08+09+16–18','离线手改、拒绝预览、短咨询隔离、草稿、下载及移动端返回')
}
async function accounts(){
 stage='本机两个窗口与收藏分享'
 const c=await makeContext(),p=await page(c)
 const password=randomUUID()
 await register(p,'账户甲',password)
 await ask(p,'我喜欢安静的水边')
 await ask(p,'明天围绕紫竹院安排一天')
 await click(p,'vote')
 await wait(p,'[data-a=vote].on')
 await click(p,'saveplan')
 await p.waitForResponse(r=>r.url().endsWith('/api/library')&&r.status()===200,{timeout:900}).catch(()=>{})
 await click(p,'shareplan')
 await click(p,'createshare')
 const share=await p.locator('[aria-label=本机分享链接]').inputValue()
 await close(p)
 const bctx=await makeContext()
 const publicPage=await page(bctx,share)
 assert.ok((await txt(publicPage,'.share-wrap')).includes('公开路线副本'))
 assert.ok(!(await txt(publicPage,'.share-wrap')).includes('北邮'))
 await publicPage.close()
 await ask(p,'看看雨天备选')
 await wait(p,'.reply-body .proposal')
 const other=await page(c,p.url())
 await click(other,'duration')
 await other.fill('[name=minutes]','112')
 await submit(other,'editplan')
 await other.locator('.sheet').waitFor({state:'detached'})
 shotPage=p
 await button(p,'.reply-body [data-a=accept]')
 await wait(p,'#overlay [data-a=reload]')
 await button(p,'#overlay [data-a=reload]')
 await p.locator('#overlay [data-a=reload]').waitFor({state:'detached'})
 await wait(p,'.stop .time-edit')
 assert.match(await txt(p,'.stop .time-edit'),/52 分/)
 await button(p,'.chatbar [data-page=explore]')
 await click(p,'heart')
 await wait(p,'.heart.on')
 await button(p,'[data-page=mine]')
 assert.ok(await p.locator('.place-grid .place-card').count())
 await click(p,'minetab')
 await button(p,'[data-key=profile]')
 await click(p,'confirmmemory')
 await wait(p,'[data-a=deletememory]')
 await snap(p,'profile')
 await button(p,'[data-mode=off]')
 await p.waitForSelector('[data-mode=off].checked')
 await button(p,'[data-mode=auto]')
 await p.waitForSelector('[data-mode=auto].checked')
 const otherDevice=await page(bctx)
 await register(otherDevice,'账户甲',password,true)
 await button(otherDevice,'[data-page=mine]')
 assert.equal(await otherDevice.locator('.place-grid .place-card').count(),1)
 await button(otherDevice,'[data-key=routes]')
 assert.equal(await otherDevice.locator('.plan-summary').count(),1)
 await button(otherDevice,'[data-key=profile]')
 assert.equal(await otherDevice.locator('[data-mode=auto].checked').count(),1)
 await button(p,'[data-key=privacy]');await click(p,'unshare');await click(p,'confirm')
 await p.locator('.sheet').waitFor({state:'detached'})
 await otherDevice.goto(share);await wait(otherDevice,'.share-wrap .empty')
 await c.close();await bctx.close()
 check('P10–11+17+21','两个浏览器会话同步，旧提案被拒绝，已撤销分享无法继续访问')
}


async function national(){
 stage='按需补充跨城资料与模式隔离'
 const c=await makeContext()
 const queries=[]
 await c.route('**/api/bootstrap',async route=>{
  const r=await route.fetch(),info=await r.json()
  info.caps.amap=true
  await route.fulfill({response:r,json:info})
 })
 await c.route('**/api/tools/places',async route=>{
  const body=route.request().postDataJSON()
  queries.push(body)
  const i=['广州','深圳','合肥','三亚'].indexOf(body.city)
  if(i<0)return route.fulfill({json:{places:[]}})
  const [x,y]=[[113.25,23.19],[114.09,22.6],[117.3,31.7],[109.6,18.3]][i]
  const places=Array.from({length:7},(_,n)=>({id:'live_demo_'+i+'_'+n,live:true,city:body.city,
   name:body.city+'测试样例'+n,district:'模拟区域',title:'浏览器回归测试',detail:'仅用于模拟查询',station:'',photo:null,budget:null,
   risk:'模拟',checked:'2026-12-31',stay:45,tags:['indoor','art','green'],xy:[x+.008*n,y],refs:[{label:'模拟',provider:'map',note:'测试',relation:'测试',url:'https://example.org/'}]}))
  await route.fulfill({json:{places}})
 })
 const p=await page(c)
 await register(p,'跨城测试',randomUUID())
 await p.reload();await wait(p,'.hero')
 await mode(p,'online')
 await ask(p,'三亚和合肥，哪里更适合看展？')
 assert.deepEqual(queries,[{city:'三亚',q:'美术馆'},{city:'合肥',q:'美术馆'}])
 assert.match(await txt(p,'.reply-text'),/三亚测试样例.*[\s\S]*合肥测试样例/)
 await click(p,'newchat')
 await ask(p,'广州到深圳，玩三天')
 assert.deepEqual(queries.slice(-2),[{city:'广州',q:'公园'},{city:'深圳',q:'公园'}])
 await wait(p,'.plan-summary')
 assert.match(await txt(p,'.plan-summary'),/广州测试样例[\s\S]*深圳测试样例/)
 await p.reload();await wait(p,'.plan-summary')
 assert.match(await txt(p,'.plan-summary'),/深圳测试样例/)
 await mode(p,'demo')
 await click(p,'newchat')
 await ask(p,'三亚有什么公园？直接推荐')
 assert.doesNotMatch(await txt(p,'.reply-text'),/测试样例/)
 assert.equal(queries.length,4)
 await mode(p,'online')
 await click(p,'newchat')
 await ask(p,'不联网，推荐合肥的公园')
 assert.equal(queries.length,4)
 await c.close()
 check('P12+13+16+23','模拟两座新城市对比、跨城三天、持久化和固定演示隔离')
}
async function changes(){
 stage='切换账号与模式'
 const c=await makeContext(),p=await page(c)
 await register(p,'窗口甲',randomUUID())
 await ask(p,'我喜欢安静的水边')
 const tab=await page(c,p.url())
 await wait(tab,'.turn')
 const draft='访客不该见到的草稿'
 await tab.fill('.composer textarea',draft)
 await button(p,'.chatbar [data-page=mine],.chatbar [data-page=home]')
 await button(p,'[data-page=mine]')
 await button(p,'[data-key=privacy]')
 await click(p,'logout');await click(p,'confirm')
 await wait(p,'.hero')
 await tab.getByText('账号状态已变化').waitFor()
 assert.doesNotMatch(await txt(tab,'body'),/安静的水边|窗口甲|访客不该见到/)
 await register(p,'窗口乙',randomUUID())
 await tab.reload();await wait(tab,'.topbar')
 assert.doesNotMatch(await txt(tab,'body'),/窗口甲|访客不该见到/)
 shotPage=p
 await mode(p,'online')
 let release
 const hold=new Promise(ok=>{release=ok})
 await p.route('**/api/tools/dialog',async r=>{await hold;await r.fulfill({status:503,json:{detail:'模拟延时'}}).catch(()=>{})})
 await p.route('**/api/bootstrap',async route=>{
  const r=await route.fetch(), info=await r.json()
  info.caps.bupt=true
  await route.fulfill({response:r,json:info})
 })
 await p.reload();await wait(p,'.hero')
 const query='今天想在北京散个步，去哪里呢'
 const hit=p.waitForRequest(r=>r.url().endsWith('/api/tools/dialog'))
 await p.fill('.composer textarea',query)
 await button(p,'.composer .send')
 await hit
 await wait(p,'.turn.pending')
 await mode(p,'local')
 release()
 assert.equal(await p.inputValue('.composer textarea'),query)
 assert.equal(await p.locator('.turn').count(),0)
 await p.waitForTimeout(1050)
 assert.equal(await p.locator('.turn').count(),0)
 assert.equal(await p.inputValue('.composer textarea'),query)
 await c.close()
 check('P03+10+12+23','同浏览器切换账号自动清空旧窗口，延迟回包不入新模式，保留未发送文字')
}
async function organizations(){
 stage='机构审核与发布'
 const a=await makeContext(),b=await makeContext(),g=await makeContext()
 const op=await page(a)
 await register(op,'平台复核员',randomUUID())
 const grant=spawnSync(python,['-m','app.manage','grant','平台复核员'],{env,windowsHide:true})
 assert.equal(grant.status,0)
 await op.goto(url+'/admin');await wait(op,'.admin-main')
 await snap(op,'admin')
 const org=await page(b,url+'/staff')
 await register(org,'机构申请人',randomUUID())
 await org.fill('[name=name]','河岸样例中心')
 await org.fill('[name=city]','北京')
 await org.fill('[name=district]','海淀区')
 await org.fill('[name=proof]','本机集成回归的课程样例')
 await submit(org,'apply')
 await wait(org,'.staff-page [data-a=loadportal]')
 await click(op,'loadportal')
 await button(op,'[data-key=orgs]')
 await button(op,'[data-a=revieworg][data-key=verify]')
 await click(op,'confirm')
 await op.locator('.sheet').waitFor({state:'detached'})
 await click(org,'loadportal')
 await wait(org,'[data-form=draft]')
 await org.locator('[name=picks][value=moon]').check()
 await submit(org,'draft')
 await click(org,'stafftest')
 await org.waitForSelector('.steps li.done:nth-child(2)')
 await click(op,'loadportal')
 await button(op,'[data-key=approve]')
 await click(op,'confirm')
 await op.locator('.sheet').waitFor({state:'detached'})
 await click(org,'loadportal')
 await org.waitForSelector('[data-a=publish]:not(:disabled)')
 await click(org,'publish')
 await click(org,'confirm')
 await org.waitForSelector('.steps li.done:nth-child(4)')
 await snap(org,'staff')
 for(const key of ['users','catalog','weights','services','policy','audit']){
  await button(op,'[data-key='+key+']');await wait(op,'.admin-main');await size(op,'后台 '+key)
  if(key==='policy'){
   await op.setInputFiles('#ballot-input',{name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')})
   await op.getByText(/格式异常或题组不符 1 份/).waitFor()
   await click(op,'removeballots')
   assert.equal(await op.locator('[data-a=removeballots]').count(),0)
  }
 }
 await button(op,'[data-key=weights]')
 await click(op,'editweight');await op.fill('[name=value]','90');await op.fill('[name=proof]','开放时间核对后修订参考')
 await submit(op,'weight')
 await op.locator('.sheet').waitFor({state:'detached'})
 await button(op,'[data-key=audit]')
 await click(op,'rollback');await click(op,'confirm')
 await op.locator('.sheet').waitFor({state:'detached'})
 await setSize(op,390,844);await size(op,'管理端手机')
 await setSize(org,390,844);await size(org,'机构工作台手机')
 const user=await page(g)
 await ask(user,'小月河')
 await button(user,'.reply-body [data-a=consult]')
 await wait(user,'.receiver')
 assert.match(await txt(user,'.receiver'),/河岸样例中心/)
 await user.fill('[name=question]','有什么适合安静散步的路段？')
 await submit(user,'consult')
 await wait(user,'.consent-body')
 await snap(user,'consent')
 await click(user,'refuse')
 await user.locator('.sheet').waitFor({state:'detached'})
 await ask(user,'帮我问一下当地文旅')
 await button(user,'.turn:last-child [data-a=consult]')
 await wait(user,'.receiver')
 await submit(user,'consult')
 await click(user,'permit')
 await user.locator('.sheet').waitFor({state:'detached'})
 assert.match(await user.locator('.turn .author').last().innerText(),/模拟/)
 assert.equal(await user.locator('.turn').count(),3)
 await click(org,'loadportal')
 await wait(org,'.sample-stats tbody tr td:nth-child(4)')
 assert.equal(await txt(org,'.sample-stats tbody tr td:nth-child(4)'),'1')
 await a.close();await b.close();await g.close()
 check('P15+19+20+22','机构角色申请、草稿测试复核发布、授权拒绝、模拟回执、来源权重回滚与管理页')
}
async function fallback(){
 stage='未配置外部渠道与模拟网络故障'
 const c=await makeContext()
 const p=await page(c)
 await mode(p,'online')
 await ask(p,'给我规划上海半天')
 const original=await snapshotRoute(p)
 await click(p,'weather')
 await click(p,'loadweather')
 await wait(p,'.callout.warn')
 await close(p)
 assert.deepEqual(await snapshotRoute(p),original)
 await mode(p,'demo')
 await ask(p,'上海博物馆怎么去？')
 assert.match(await p.locator('.turn .author').last().innerText(),/固定演示/)
 await button(p,'.chatbar [data-page=explore]')
 await p.fill('.explore-search input','成都')
 await p.press('.explore-search input','Enter')
 await button(p,'[data-mode=map]')
 await wait(p,'.mapbox')
 await size(p,'地图')
 await snap(p,'explore-map')
 await click(p,'mark')
 await wait(p,'.focused')
 await click(p,'morefilters')
 await p.context().clearPermissions()
 await click(p,'locate')
 await p.fill('input[name=origin]','人民公园')
 await p.selectOption('select[name=radius]','5')
 await submit(p,'refine')
 await p.locator('.sheet').waitFor({state:'detached'})
 assert.ok((await txt(p,'.counts')).includes('直线距离'))
 await c.close()
 check('P04+12+23','地图联动、手写地标、无密钥与工具失败保留原计划、固定演示')
}
let error
try{
 browser=await chromium.launch({headless:true,executablePath:chrome,args:['--disable-background-networking','--no-first-run']})
 if(is('home'))await firstScreens()
 if(is('journeys'))await journeys()
 if(is('account'))await accounts()
 if(is('national'))await national()
 if(is('changes'))await changes()
 if(is('org'))await organizations()
 if(is('fallback'))await fallback()
 assert.equal(broken.length,0,JSON.stringify(broken))
 assert.equal(external.length,0,'出现意外外部请求')
 assert.ok(log.length)
 console.log('passed',log.length,'page errors',broken.length,'external',external.length)
}catch(e){
 error=e
 console.error('FAIL',stage,e.name,e.message.slice(0,850))
 if(shotPage&&!shotPage.isClosed()){
  await shotPage.locator('input[type=password]').evaluateAll(nodes=>nodes.forEach(n=>{n.value=''})).catch(()=>{})
  await snap(shotPage,'failed').catch(()=>{})
  console.log('notice',await txt(shotPage,'#toast').catch(()=>''),broken)
 }
 process.exitCode=1
}finally{
 await writeFile(path.join(out,'results'+(only?'-'+only:'')+'.json'),JSON.stringify({ok:!error,stage,log,external,broken,utc:new Date().toISOString(),version:browser?.version()},null,2))
 await browser?.close()
 if(server.exitCode===null){
  const end=once(server,'exit')
  const timeout=setTimeout(()=>server.kill(),6500)
  server.stdin.end('\n');await end;clearTimeout(timeout)
 }
}
