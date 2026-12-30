/** 离线验收工具的工程自检。使用临时浏览器，答卷只在内存里解析，不产生参与者数据。 */
import {chromium} from 'playwright'
import {combineBallots} from '../web/src/assessment.js'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const dir=new URL('../docs/验收/',import.meta.url)
const out=new URL('../.reports/qa/',import.meta.url)
await mkdir(out,{recursive:true})
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean).find(existsSync)
const browser=await chromium.launch({headless:true,executablePath:chrome,args:['--disable-background-networking','--no-first-run']})
const errors=[],external=[]
const click=(p,id)=>p.locator(id).first().click()
const inner=(p,id)=>p.locator(id).first().innerText()
async function load(file,width){
 const c=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width,height:860},offline:true,acceptDownloads:true})
 c.on('request',r=>{if(r.url().startsWith('http'))external.push(r.resourceType())})
 const p=await c.newPage()
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
 await p.goto(new URL(file+'.html',dir).href)
 return p
}
async function screen(p,label){
 await p.evaluate(()=>document.fonts.ready)
 await p.screenshot({path:fileURLToPath(new URL(label+'.png',out))})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' 溢出')
}
async function blob(p,selector){
 const event=p.waitForEvent('download')
 await click(p,selector)
 const file=await event
 const input=await file.createReadStream(),blocks=[]
 for await(const block of input)blocks.push(block)
 await file.delete()
 return Buffer.concat(blocks)
}
async function checkChecklist(width){
 const p=await load('人工测试',width)
 assert.match(await inner(p,'#selection'),/400/)
 await screen(p,'qa-'+width)
 assert.match(await inner(p,'#score'),/0 \/ 393/)
 await p.selectOption('#group','X')
 assert.match(await inner(p,'#selection'),/68/)
 await click(p,'#next')
 assert.equal(await p.locator('article').first().getAttribute('id'),'X013')
 await click(p,'#reset')
 await p.fill('#query','H11')
 assert.equal(await p.locator('article').count(),1)
 await p.selectOption('#H11 .verdict','未通过')
 await p.fill('#H11 .real','虚拟设备测试')
 await p.fill('#H11 textarea','=TEST+1\n<工程试填，不进入统计>')
 await p.fill('#H11 .evidence','试-X1')
 await click(p,'[data-device="手机"]')
 assert.equal(await p.inputValue('#H11 .verdict'),'未测')
 await p.selectOption('#H11 .verdict','复测通过')
 assert.match(await inner(p,'#score'),/1 \/ 393/)
 await p.reload();await click(p,'#issues')
 assert.equal(await p.locator('article').count(),1)
 assert.match(await p.inputValue('#H11 textarea'),/工程试填/)
 const file=await blob(p,'#saveJSON'),table=await blob(p,'#csv')
 assert.equal(Object.keys(JSON.parse(file.toString()).records).length,2)
 assert.ok(table.toString().includes("'=TEST+1"))
 assert.ok(table.toString().includes('试-X1')&&table.toString().includes('复测通过')&&table.toString().includes('X068'))
 const upload=buffer=>p.setInputFiles('#load',{name:'qa-test.json',mimeType:'application/json',buffer})
 await upload(Buffer.from('{}'))
 await p.getByText(/原进度未变/).waitFor()
 p.once('dialog',d=>d.accept())
 await click(p,'#erase')
 assert.equal(await p.locator('article').count(),0)
 await upload(file)
 await p.getByText(/导入 2 条/).waitFor()
 assert.equal(await p.inputValue('#H11 .verdict'),'未通过')
 assert.equal(await p.inputValue('#H11 .evidence'),'试-X1')
 assert.equal(await p.locator('#H11 script').count(),0)
 await screen(p,'qa-form-'+width)
 await p.context().close()
}
async function checkBlind(width){
 const p=await load('对话盲评',width)
 await screen(p,'blind-'+width)
 assert.doesNotMatch(await inner(p,'body'),/先听再问|给一个画面|先给去处|从节奏问起|从空闲时间问起/)
 await click(p,'#next')
 assert.match(await inner(p,'#warning'),/评分/)
 for(let i=0;i<8;i++){
  assert.equal(await p.locator('fieldset').count(),5)
  await p.locator('fieldset').evaluateAll(nodes=>nodes.forEach(n=>n.querySelector('input').click()))
  await click(p,'#next')
 }
 assert.match(await inner(p,'body'),/已评完/)
 const data=JSON.parse((await blob(p,'#json')).toString('utf8'))
 assert.equal(data.results.length,8)
 assert.equal(combineBallots([data,data]).count,1)
 for(const r of data.results){assert.equal(r.options.length,2);assert.notEqual(r.options[0].policy,r.options[1].policy)}
 assert.equal((await blob(p,'#csv')).toString().split('\n').length,17)
 await p.reload()
 assert.equal(await p.locator('input:checked').count(),0)
 assert.equal(await p.evaluate(()=>localStorage.length),0)
 await p.context().close()
}
try{
 for(const width of [1440,390,320]){
  await checkChecklist(width)
  await checkBlind(width)
  console.log(width,'离线清单填答、过滤、导入导出、盲评揭晓、无痕清理通过')
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('无浏览器错误，无外网请求，未保存答卷。')
}finally{await browser.close()}
