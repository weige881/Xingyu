import {reviseStops,replaceUnavailable} from './revisions.js'
import {cn,money,calendar} from './when.js'
export {cn} from './when.js'
import {here,matchPlaces,findCities,hasCity,cityNames,labels,locate,km,searchTerm,photos} from './catalog.js'
import {makePlan,rankPlaces,suggest,railRoute,dateAdd,schedule} from './planner.js'
export const uid=()=>globalThis.crypto.randomUUID()
export const factsTitle={city:'目的地',origin:'从哪里出发',company:'同行人',pace:'节奏',days:'天数',date:'出行日期',budget:'每人预算',start:'到达首站',finishBy:'最晚结束',limitMinutes:'可用分钟',move:'交通',half:'时段',tags:'偏好',radius:'半径',walkLimit:'单程步行上限',blockTags:'避开',extra:'其他想法'}
export const memories={city:'常去城市',company:'常见同行人',pace:'出行节奏',tags:'喜欢'}
export const STRATEGIES=[
 {key:'gentle',label:'先听再问',axis:'mood'},
 {key:'scene',label:'给一个画面',axis:'scene'},
 {key:'direct',label:'先给去处',axis:'direct'},
 {key:'pace',label:'从节奏问起',axis:'pace'},
 {key:'radius',label:'先看距离',axis:'distance'},
 {key:'company',label:'同行人与氛围',axis:'group'},
 {key:'time',label:'先看空闲时间',axis:'time'}
]
export const emptyProfile=()=>({mode:'confirm',fields:{},blocked:[],pending:{},locked:[],deniedAreas:[]})
export function newChat(city='',sid=uid()){
 return {id:sid,title:'新对话',time:Date.now(),rev:0,turns:[],cities:city?[city]:[],facts:city?{city}:{},declined:[],asked:[],focus:'',lastIds:[],prevFocus:'',plan:null,proposal:null,photoIds:[],photoIndex:0,seen:[],quiet:false}
}
export function currentFacts(s,profile){
 const f={...(profile?.mode!=='off'?profile?.fields||{}:{}),...s.facts}
 for(const key of s.declined||[])delete f[key]
 return f
}
export function editFields(s,fields){
 for(const [k,v] of Object.entries(fields)){
  if(!Object.hasOwn(factsTitle,k)&&k!=='exclude')continue
  const clear=v==null||v===''||Array.isArray(v)&&!v.length
  if(clear){delete s.facts[k];if(!s.declined.includes(k))s.declined.push(k)}
  else{s.facts[k]=v;s.declined=s.declined.filter(x=>x!==k)}
  if(k==='origin'&&clear)s.proposal=null
  if(k==='company'&&v!=='亲子'&&s.facts.tags?.includes('family'))s.facts.tags=s.facts.tags.filter(t=>t!=='family')
  if(k==='city'){
   if(s.cities[0]!==v){s.focus='';s.lastIds=[];s.prevFocus='';s.photoIds=[]}
   s.cities=clear?[]:[v]
  }
 }
}
const tagRules={
 quiet:/安静|人少|清静|不(?:会|要|是)?(?:很|太|那么|这么)?(?:吵|闹|挤)|不太拥挤|别太(?:吵|挤|闹)|避开人群|清净|不想.*[挤吵闹]|独处|少点人|发呆|放空|不想说话|静静|静一静|不想和人打交道|不想被打扰|没人打扰|没人来打扰|自己待|不去热门|冷清|清幽/,
 water:/看到?(?:水|河|江|海)|望海|湖|水边|水岸|小河|河边|河岸|海边|江边|滨江|沿河|吹.*风|水景|有水|江景|水面|亲水/,
 sit:/能坐|坐(会|一|坐|着|下)|不想走|歇歇|歇脚|歇一|长椅|发呆|喝茶/,
 easy:/轻松|[有太好]累|很累|慢慢|不想走|不想太折腾|省力|别太累|少走|老人/,
 green:/自然|公园|树|森林|竹林|绿[地色荫意]|草坪|林子|绿道|草地/,
 riverbank:/看到?(?:河|江)|河边|河岸|小河|沿河|江岸|江边|江畔|江景|滨江|河畔/,
 lakefront:/湖边|湖面|湖畔|湖岸|湖景/,
 walk:/边走边聊|散步|随意走走|慢走|走一走|走走|徒步|漫步/,
 photo:/拍(?:点|几张|一张|些|个|张|好看|美美|风景|的|旅行|纪念|人像|打卡|合){0,6}照|摄影|拍摄|机位|出片/,
 sunset:/夕阳|日落|黄昏|落日/,
 night:/夜景|晚上|夜里|夜游|灯光|夜市/,
 street:/条.{0,5}街|老城|街坊|胡同|街巷|小巷|老街|逛街|城市漫步|citywalk/i,
 history:/历史|古迹|人文|古建|古街|老建筑|文化|故宫|古镇/,
 family:/孩子|亲子|小朋友|带娃|小孩/,
 tea:/喝杯茶|一壶茶|茶座|喝茶|茶馆|茶社|下午茶|喝.{0,2}盖碗茶|茶楼/,
 coffee:/咖啡|拿铁|美式咖|手冲/,
 landmark:/地标|经典景点|标志性建筑|必打卡|必去的景点|第一次来|初次来/,
 food:/吃的|觅食|美食|小吃|吃点|好吃|吃饭|餐馆|吃一|烟火气/,
 indoor:/下雨|雨天|室内|躲雨|展览|博物馆|看展|看.{0,5}展[吧啊览。]|美术馆|展馆|图书馆/,
 art:/艺术|美术|画展|看展|展览|文艺/,busy:/热闹|繁华|人多些|听听人声|听见人声|有人气/,read:/看书|阅读|书店|读书|书屋/,bird:/看鸟|观鸟/,local:/小众|冷门|不想去景点|不想要景点|不想逛景点|日常|本地人|街坊|不想打卡/,animal:/熊猫|小动物|动物园/,talk:/聊聊天|聊天|(?:跟|和).{0,6}说说话|聊会儿|边走边聊|谈心/
}
export const explicitListen=t=>/只[是想要]*(?:随便)?聊|聊聊天|不想出门|不想出去|随便聊|想找(?:个)?人聊|想(?:跟|和)你聊|就想聊|想聊聊|先别推荐|别给我推荐|不需要推荐|听我说|先不想|就想说说|别问了我|纯聊天|陪我聊|陪我说说|只想吐槽|没(有)?(打算|计划|心思)(出门|出去|出游)|不想去(哪[里儿]?|任何地方)|不(需要|想听|要)[^，。]{0,4}(旅行建议|攻略|行程)|先?别[^，。]{0,4}(推荐|安排|规划|排路线)|只想(待|呆)在家|不想(安排|规划|做计划)|我只想说话|只想休息|不想旅行/.test(t)
export const planWanted=t=>/行程|路线|行程表|(?:做|制订|制定|给|排|来|出).{0,8}(?:游玩|旅游|旅行|一天|出行)?计划|游玩攻略|排(一下|个|一条|[半一两二三四五六七八九十0-9]|一份|一日|一趟|起来|好|吧|个)|帮.*安排|(?:半|一|两|二|三|四|五|六|七|八|九|十|\d+)(?:天|日)计划|计划.{0,3}[两一二三四五六七八九\d]+天|规划|安排.*(天|游|半日|下午)|一日游|半日游|[一二两三四五六七八九十0-9]+(日游|天游|天的旅行)|[逛玩游][一二两三四五六七八九十0-9半]+天|慢慢逛一天|开始这趟|[一二两三四五六七八九十0-9]+天[一二两三四五六七八九十0-9]+晚|[去游玩].{0,6}[一二两三四五六七八九十0-9]+天(?:怎么|$)|怎么安排/.test(t)&&!/不(用|要|想)?.{0,4}(排|规划|行程|路线|安排)|先不排|别[给我]*排|(?:先?别|不需要|不要|不用|不想|不必|没打算).{0,8}(?:排|规划|行程|路线|安排|推荐)|只.*看图/.test(t)
const photo=/来张.{0,12}图|看.{0,12}的图|风景照|相册|照片|看看图|图片|看图|看一看图|实景|相片|来张图|看张图|看看风景/
// 先区分旅客自己的活动和对助手的请求，避免把“拍照片”当作打开相册。
export const quietRequest=t=>/^(?:嗯|唉|好吧|今天|现在|有点累|我好累|好累|这会儿|暂时|只|就|我|先|想|要|自己|安安静静地|一个人|让我|需要|不想说话|不想聊了|缓缓|[，。！…,\s])*(?:静一静|静静|安静一会儿?|待一会儿?|不想说了|不想聊了|不想说话)(?:就好|吧|了|就行|就够了|[，。！…,\s])*$/.test(t)
const shooting=/(?:拍(?:点|几张|一张|些|个|张|好看|美美|风景|的|旅行|纪念|人像|打卡|合){0,6}照(?:片)?|拍摄|摄影|机位|出片)/
const photoRequest=t=>photo.test(t.replace(new RegExp(shooting.source,'g'),'').replace(/(?:不想|不是想|不需要|不要|不用|别|不必|先不|不)(?:给我|再给我|再|打开)?(?:看|发|展示)[^，。,！；!]{0,6}?(?:风景照|照片|相片|实景|相册|图片|图)/g,''))
const directions=/怎么回|返程|回程|怎么去|如何去|怎么过[去来]|如何过[去来]|怎么坐车|怎么乘车|怎么能到|咋去|咋走|咋过去|导航|交通|坐地铁|公交|怎么走|怎么到|换乘|回去|远吗|多远|坐什么|直达|换线|从.{1,22}(?:到|去).{1,28}(?:多久|几分钟|时间|多长|几站|要多少|多快)|路上要多久|过去要多久|坐几站/
function walkInstruction(t){
 const walk=t.match(/(?:步行时间|步行|走路|走过去|走到|走)(?:最多|不超(?:过)?|控制在|约|只用|大概|个|上)?\s*([一二两三四五六七八九十百零\d]{1,4})\s*分钟(?:之内|以内|内|以下|左右|就能到|可以到|到|(?=[，。！,!？?；;\s]|$))/)
 if(!walk||/(?:已经|刚刚|刚|今天一共|每天)(?:步行|走路|走)/.test(t))return null
 return walk[0].startsWith('步')||/^走(路|过去|到)/.test(walk[0])||/最多|顶多|只想|只走|别超过|只愿|以内|之内|就到|步行|分钟内|可以到|分钟到|以下/.test(t)?walk:null
}
const refuseAgency=/(?:不用|不必|别|不要|不想|无需|先不|不需要).{0,9}(?:文旅|当地|代问|转交|转发|外发|联系机构)|(?:文旅|当地|机构|代问).{0,7}(?:不用|不要|算了|先别|不用了|不必|先不)/
const rejectPreview=/不加了|不加进去|还是原来|还是原(?:计划|行程|路线|方案)|照(?:着)?原计划|维持原来|不改|不调整|不换了|不要改|不用调整|不用替换|不采用|不要这版|取消(预览|调整)|放弃(修改|预览|调整)|按原来|保留(原|现在)|原(计划|行程|方案|样).{0,3}(照旧|不变|就好)/
const less=/不想|不要|不去|不喜欢|不爱|避开|别去|排除|去掉|不看|不选|别选|拒绝|不想再去/
const task=/(?:去|找|看|逛|给).{0,10}(?:河边|小河|河岸|江边|湖边|海边|树荫|小路|街巷|老街|展览|绿地)|看到(?:河|湖|海|水面)|想.{0,5}(?:看书|读书|阅读|听听人声|听见人声|有人气)|走边聊|看水|看湖|看河|喝杯|去坐|山景|遛娃|离我近|再近|近一点|不想太远|太远了|近点|不想跑太远|想换个|想和.{0,6}(?:去|看|喝|逛)|想在.{0,8}(?:喝|坐|玩|看)|去看|找家|找间|想喝|咖啡|夜景|逛街|带娃出游|来杯|去爬|小吃|想吃|去哪喝|想换换|静一静|去看看|去.{1,12}(坐|逛)|想放松|茶馆|想坐|找[一两几]个|想[在找]|想出|随便逛|想去|出去|透透气|想找|想看|找个|适合|哪里|去哪|去处|好玩|有啥|什么地方|有什么|周末|推荐|给我|想逛|玩|散步|走走|逛逛|出门|喝茶|坐会|水边|看展|公园|看景|玩点|换个环境|散散心|散心|换换空气|出去逛|出门逛|闲逛|找一|想选|日落|发呆|心情不好想|给(个|点)建议|没想好|没头绪/
const stop=/^(先别发了|先不去了|不去了|别推荐了|先别推荐了|不想看了|先不看了|先停一下|打住|停止|先不要|先不用了|就到这里|不必了|先不看|先这样|不用再说|不看图了|先不看了|到这吧|算了|先停|不看了|停|到这里|结束|不用了|取消|就这样|够了|谢谢|先不排|不聊了|好了|就这些)[。！!吧了]*$/
const wipe=/不说|不太想说|不想说|别问|随便(?!走|转|逛|玩|看看)|不用知道|不(?:想)?告诉|先跳过|不提供|不想透露|保密|先不填/
const clearField=/清空|取消|删掉|删除|忘了|忘掉|不设|不说|清除/
export function parseFacts(text,s,geo={},directCities=[]){
 const t=text.trim()
 const changes={}
 const cityList=directCities.length?directCities:findCities(t)
 if(cityList.length)changes.city=cityList[0]
 if(/换个城市|不限城市|全国都可以/.test(t))changes.city=null
 if(/(清空|删除|忘掉|删掉)(.*)(起点|出发地|位置)|(不说|不太想说|不想说|不提供|不(?:想)?告诉|不想透露|别问|拒绝|跳过).*(起点|出发|位置|定位)|不[用想]定位/.test(t)||s.waiting==='origin'&&wipe.test(t))changes.origin=null
 else {
  let origin=t.match(/(?:从|出发地[是为：:]?|起点[是为：:]?|我在|我住在|我人在|我住)([^，。！？,、；\s]{2,23}?)(?=怎么|如何|要怎么|去|出发|附近|到|开始|，|,|。|；|$)/)?.[1]
  if(!origin&&/(?:几分钟|换乘|怎么走|怎么去|坐地铁|几站|直达|交通|出发)/.test(t)){
   const start=t.match(/^(?:我|请问|请问从|从)?([^，。？！,、\s]{2,15}?)(?:去|到|出发|怎么去)/)?.[1]
   if(start&&locate(start,s.facts.city||'北京'))origin=start
  }
  if(origin)origin=origin.replace(/(?:乘坐|坐|乘|搭|开|打)?(?:高铁|动车|火车|飞机|地铁|公交|自驾|开车|打车|步行)$/,'')
  if(origin&&!cityNames.includes(origin.replace(/市$/,''))&&!/(哪|不|出发|点|小时|分钟|上午|下午|晚上|^全国|太累|想|：|:|今天|周末|明天|家里|试试|^我家|和|总是|工作|玩|上班|吵架|开会|压力|今天|回家)/.test(origin))changes.origin=origin.replace(/(?:打车|开车|步行|坐地铁|坐公交)$/,'')
  else if(/北邮沙河|北京邮电大学沙河|沙河校区/.test(t))changes.origin='北邮沙河校区'
  else if(/北邮|西土城校区/.test(t))changes.origin='北邮西土城校区'
  else if(s.waiting==='origin'&&t.length<18&&!/推荐|想|安排|看|行程|去|别|不|跳过|拍|聊天|走走|附近就行/.test(t))changes.origin=t
 }
 if(/自己[走去来出一]?|独自|一个人|独行|就我|只剩我|我单独/.test(t))changes.company='独自'
 else if(/带娃|带孩子|和孩子|亲子|小孩|小朋友/.test(t))changes.company='亲子'
 else if(/爸妈|父母|妈妈|爸爸|爷爷|奶奶|外婆|外公|姥姥|姥爷|老人|长辈/.test(t))changes.company=/不(去了|去|来)/.test(t)?null:'长辈'
 else if(/家[里]?人|一家人|全家|一家.{1,2}口/.test(t))changes.company='家人'
 else if(/两个人|两人|二人|俩人|约会|恋人|情侣|对象|女友|男友|爱人|[男女]朋友|另一半|伴侣|老公|老婆/.test(t))changes.company='两人'
 else if(/朋友|同学|室友|搭子/.test(t))changes.company='朋友'
 const amount=money(t)
 if(amount!=null)changes.budget=amount
 if(/预算|花费|费用/.test(t)&&(clearField.test(t)||/不限|随意|无所谓/.test(t)))changes.budget=null
 const stay=t.match(/(?<![月\d第])([一二两三四五六七八九十\d]+)(?:天(?!气)|日(?=游|行程|都|的|[，,。！]|$|在|怎么|[路计规]|[一二两三四五六七八九十\d]+晚))/)
 if(stay&&cn(stay[1])>0){changes.days=Math.min(14,cn(stay[1]));changes.half=null}
 if(/半天|半日|一个下午|只有下午|只[有能]上午|一上午|一下午/.test(t)){changes.days=1;changes.half=/下午/.test(t)?'下午':/上午/.test(t)?'上午':'半天'}
 if(/一天|一整天|全天|一日游/.test(t)&&!stay){changes.days=1;changes.half=null}
 if(/晚上|今晚|明晚|夜游/.test(t)&&!changes.days&&planWanted(t)){changes.days=1;changes.half='晚上'}
 if(!changes.days&&/^(?:今天|明天|后天|周末|这周末|下周末|周[一二三四五六日天])?(?:上午|下午)(?![一二两三四五六七八九十\d])/.test(t)&&!/取消|不要|不去|改掉|交作业|开会/.test(t))changes.half=t.includes('上午')?'上午':'下午'
 // 步行上限单独解析，不当成整趟的游玩时长。
 const walk=walkInstruction(t)
 const byFoot=!!walk
 Object.assign(changes,calendar(byFoot?t.replace(walk[0],''):t,geo.today||dateAdd('')))
 if(/慢|轻松|累|少走|省力/.test(t))changes.pace='慢慢来'
 if(/多逛|紧凑|特种兵/.test(t))changes.pace='多逛逛'
 const near=t.match(/([一二两三四五六七八九十百\d.]+)\s*(?:公里|千米|km)(?:内|以内|之内|范围|左右)?/i)
 if(near&&cn(near[1])>0&&cn(near[1])<=200)changes.radius=cn(near[1])
 const meters=t.match(/([一二两三四五六七八九十百千零\d]+)\s*米(?:内|以内|之内|范围|左右|以下|为限)/)
 if(meters&&cn(meters[1])>=100&&cn(meters[1])<=200000)changes.radius=cn(meters[1])/1000
 if(byFoot&&cn(walk[1])>0&&cn(walk[1])<=180)changes.walkLimit=cn(walk[1])
 if(/不限步行|取消步行限制|不限制步行|放宽步行|步行不限|不限制走路|不限制步数/.test(t))changes.walkLimit=null
 if(/不限距离|清空半径|清除距离|不限制距离/.test(t))changes.radius=null
 if(/坐地铁|公交|公共交通/.test(t)&&!/不(?:想)?坐地铁/.test(t))changes.move='transit'
 if(/打车|开车|自驾/.test(t))changes.move='driving'
 if(/全程[走步]|步行路线|步行去/.test(t))changes.move='walking'
 const tags=new Set(s.facts.tags||[]), block=new Set(s.facts.blockTags||[])
 let touched=false
 for(const [k,re]of Object.entries(tagRules)){
  const match=t.match(re);if(!match)continue
  const before=t.slice(Math.max(0,match.index-8),match.index).split(/[，,。；;、]|但是|还是|只要|但想|改去|不过/).at(-1)
  if(less.test(before)&&!['easy','local','sit'].includes(k)){
   block.add(k);tags.delete(k)
  }else{
   tags.add(k);block.delete(k)
   if(k==='quiet')tags.delete('busy')
   if(k==='busy')tags.delete('quiet')
  }
  touched=true
 }
 if(/别爬|不要爬|少(?:走|爬)?台阶|不爬|不要台阶|没有台阶|避免台阶|不想爬/.test(t)){block.add('stairs');tags.add('easy');touched=true}
 if(block.has('water')){
  if(['riverbank','lakefront'].some(k=>tags.has(k)&&tagRules[k].test(t))){block.delete('water');tags.add('water')}
  else{tags.delete('riverbank');tags.delete('lakefront')}
 }
 if(changes.company&&changes.company!=='亲子'&&tags.has('family')){tags.delete('family');touched=true}
 if(touched){changes.tags=[...tags];if(block.size||s.facts.blockTags?.length)changes.blockTags=[...block]}
 if(/(删除|清空|不要原来的|换掉).*(偏好|要求|喜好)/.test(t)){changes.tags=null;changes.blockTags=null}
 return {changes,cityList}
}
function listen(t){
 if(quietRequest(t))return '好，那就安静一会儿吧。不用回我。'
 if(/不想(再)?(说话|开口|聊了)|什么(也|都)不想说|让我静静|让我静一静/.test(t))return '好，先安静一会儿。你不用回我。'
 if(/导师|老师|老板|领导/.test(t)&&/批|说了我|骂|挨训|训了|否定/.test(t))return '被这么一说，心里挺不好受的吧。先缓一缓，你不用马上想好怎么回应。'
 if(/没(有)?(什么)?(心思|心情|精神|力气|干劲)|提不起劲|刚下课/.test(t))return '刚忙完的时候，什么都不想做也很正常。先给自己一点空闲吧。'
 if(/开.*会|加班|赶工|工作做不完/.test(t))return '忙完这么一长段，总算能喘口气了。要是还有什么话没说完，我在听。'
 if(/想睡|困了|睡一会/.test(t))return '那就先睡个好觉吧。醒来有想聊的事，随时再来。'
 if(/开心|高兴|愉快/.test(t)&&!/不开心|不高兴|不愉快/.test(t))return '听得出你心情很好。愿意的话，和我分享一点今天的好事吧。'
 if(/不想出门|先别推荐|没打算出|不需要旅行建议/.test(t))return '好，今天就不安排去哪儿了。想聊什么都行。'
 if(/累|疲惫|没劲|不想动|忙了一天/.test(t))return '辛苦了。先歇一会儿吧。想说说今天的事，我就在这儿听。'
 if(/还没想好|说不上来|不知道要不要/.test(t))return '不用现在就拿主意。我们可以聊一会儿，等你想走了再说。'
 if(/委屈/.test(t))return '听起来你心里憋了些话。慢慢说，我在听。'
 if(/烦|难过|压力|焦虑|不开心|崩溃|糟心|倒霉|不顺心/.test(t))return '听起来这阵子过得挺不容易。你可以慢慢说，我在听。'
 if(/只想|随便聊|不用安排|不想出门/.test(t))return '好呀，就在这儿聊聊。今天不赶路，也不用做计划。'
 if(/你好|嗨|hi|在吗/i.test(t))return '你好，我是小遇。可以聊聊最近的生活，也可以一起找个想去的地方。'
 return '我在听。想到什么就慢慢说吧。'
}
function question(axis,s,f,nearby=false){
 const locality=['city','这次想在哪座城市逛逛？没想好也可以先让我挑。',['北京','成都','上海','你来选']]
 const choices={
  mood:['mood','这会儿，什么能让你舒服一点？',['安静坐一会儿','去水边走走','想要一点热闹']],
  scene:['scene','如果现在就能出门，你最想看到怎样的画面？',['有树荫的小路','开阔的水面','热闹的老街']],
  pace:['pace','你想随意走走，还是找个地方坐下来？',['慢慢走走','只想坐会儿','安排得充实点']],
  group:['group','这次想和谁一起出门？',['我自己','和家人','和朋友']],
  time:['time','想给这次出门留多久？',['一个下午','半天','一整天']],
  distance:['origin','从哪儿出发比较方便？说个地标就好，也可以跳过。',f.city==='北京'?['北邮西土城校区','先不说位置']:['先不说位置']],
  city:locality
 }
 if(nearby&&!f.origin&&!s.declined.includes('origin')&&!s.asked.includes('origin'))return choices.distance
 if(!f.city&&!s.declined.includes('city')&&(s.asked.length||axis==='city'))return locality
 let pick=axis
 if(pick==='distance'&&!nearby)return ['radius','想在附近转转，还是愿意多坐几站换换景色？',['就近走走','都行，直接推荐']]
 if(pick==='group'&&(f.company||s.declined.includes('company'))||pick==='time'&&(f.days||f.limitMinutes||s.declined.includes('days')))pick='mood'
 if(f.tags?.includes('sit')&&pick==='pace')pick='scene'
 if(f.tags?.includes('walk')&&pick==='mood'&&f.tags?.includes('easy')){
  return ['mood','走这一小段，你更想自己静一静，还是去看看街上的人和事？',['想静一静','有树有水就好','去热闹的老街']]
 }
 if(pick==='mood'&&f.city&&!f.pace)return ['mood','想让这段时间过得安静一点，还是多遇到些新鲜事？',['找个清静的角落','随意走走','想逛热闹的街巷']]
 return choices[pick]||choices.mood
}
function proposalResult(s,computed){
 if(computed.error){s.proposal=null;return {kind:'notice',reply:computed.error}}
 const plan=computed.plan
 if(!s.plan){
  plan.version=1;s.plan=plan
  return {kind:'plan',mode:'task',reply:'先按这个节奏走，站序和停留时间都能随时调。'+(schedule(plan).conflicts.length?'有几处时间需要先看一下，已经在行程里标出。':''),plan:structuredClone(plan),choices:['看看雨天备选','想走得轻松一点','怎么去第一站']}
 }
 s.proposal={id:uid(),base:s.plan.version,plan,expires:Math.floor(Date.now()/1000)+1800}
 return {kind:'proposal',reply:computed.reason||'把调整放在这里了。先看看变化，确认后我再改原来的行程。',proposalId:s.proposal.id}
}
export function message(text,result){
 return {id:uid(),at:Date.now(),text,kind:'text',mode:'task',choices:[],ids:[],...result}
}
export function addTurn(s,text,result){
 const m=message(text,result)
 if(!s.turns.length)s.title=text.replace(/\s+/g,' ').slice(0,22)||'新对话'
 s.time=Date.now();s.turns.push(m)
 if(s.turns.length>100)s.turns=s.turns.slice(-100)
 return m
}
export function pin(s,p){
 if(p&&s.focus!==p.id){s.prevFocus=s.focus;s.focus=p.id}
}
export function localTurn(s,raw,options={}){
 const input=String(raw||'').trim().slice(0,1300)
 let t=input
 const profile=options.profile||emptyProfile()
 const policy=STRATEGIES.find(x=>x.key===options.strategy)||STRATEGIES[0]
 const finish=r=>addTurn(s,input,{strategy:policy.key,...r})
 const previous=s.turns.at(-1)
 const pick=input.match(/^(?:我选|就选|选|选第|要|就)?(?:前者|后者|第?([一二两三四五六七八九十\d]+)(?:个|项|种|条))(?:吧|就好|好了|的|啊|呢)?[。!！]?$/)
 if(pick&&previous){
  const opts=previous.kind==='ask'?previous.choices.filter(t=>t!=='直接推荐'):previous.ids||[]
  const index=input.includes('前者')?0:input.includes('后者')?opts.length-1:cn(pick[1])-1
  if(!opts[index]||input.includes('后者')&&opts.length!==2)return finish({kind:'notice',reply:opts.length?'这次有 '+opts.length+' 个选项。说个编号或直接说名字就好。':'刚才没有列出选项。可以直接说想去的地方。',ids:previous.ids||[],choices:previous.choices||[]})
  t=previous.kind==='ask'?opts[index]:'第'+(index+1)+'个'
 }
 // 只有省略了同一个问题的简短追问才继承话题，不继承代问、修改或付款动作。
 if(previous&&t.length<=50&&(/(?:呢|怎么样了)[？?。]?$/.test(t)||/回到刚才|上一个地方/.test(t))&&
   (matchPlaces(t).length||/回到刚才|上一个地方/.test(t))&&
   !/票|开放|闭馆|位置|营业|时间|收费|花费|价|钱|座位|能坐|怎么|多久|几分|来源|有无|有没有|预约|交通|地铁|走|人多|人少|热闹|安静|推荐|路线|安排|照片|打分|评分|口碑|评价|文旅|活动|能否|是否|不能|加到|删|换掉/.test(t)){
  if(previous.kind==='evidence')t+='，评分如何'
  else if(previous.kind==='travel')t+='，怎么去'
  else if(previous.kind==='photo')t+='，看照片'
  else if(previous.kind==='details'&&previous.topic)t+='，'+previous.topic
 }
 const cityNamesHit=findCities(t)
 const globalHits=matchPlaces(t)
 const direct=/(不想再动脑|不用再选|帮我决定|不想做决定|不想再做决定|不想再回答|不想选|直接|给(?:我|你)?(?:几|一|两|三|四|[1-6])(?:个|家|处|座|条)|别问|不用问|不要问|不想回答|跳过|你来选|就给|不纠结|随便选|别再问|随你|帮我选|你挑|替我选|直接选|你决定)/.test(t)
 const existing=s.plan
 const shortPlan=cityNamesHit.length===1&&new RegExp('^(?:(?:计划一下|安排一下|帮我计划一下)'+cityNamesHit[0]+'|'+cityNamesHit[0]+'市?(?:半|[一二两三四五六七八九十0-9]+)(?:天|日)(?:游|怎么玩|攻略|旅行|慢游|自由行)?)$').test(t.replace(/[\s。!！]/g,''))
 const explicit=shortPlan||planWanted(t)||globalHits.length>=2&&/(?:[一二两三四五六七八九十\d]+天|来得及|够不够|能逛完|赶得上|可以[嘛吗]|排得下)/.test(t)&&!/只看|不排|先不|比较|哪个|二选一|对比/.test(t)
 const wantsPhoto=photoRequest(t)
 const suppliedOrigin=/^(?:(?:我|那我|我们)?从|起点|出发地).{1,25}(?:站|出发|上车|校区|公园|门|口|桥|地铁|站点)?[。！]?$/.test(t)
 const followTravel=previous?.kind==='travel'&&!!s.focus&&!explicit&&!wantsPhoto&&!directions.test(t)&&
  (suppliedOrigin||s.waiting==='routeOrigin'&&t.length<=20&&!task.test(t)&&!globalHits.length&&!cityNamesHit.length&&!/不去|没想好|不用|别问|不要|不想|想去|取消|不说|算了|不提供|跳过|聊|不看|换个|保密|有点|心情|我好|推荐|看图|文旅|改成|想找|不告诉|累|今天|明天/.test(t))
 const navigating=followTravel||directions.test(t)
 const rating=/评分|打分|几分(?!钟)|评价|口碑|怎么样|靠谱吗|来源|出处/.test(t)
 const rainChange=/雨天|下雨|换个室内|室内备选|如果有雨|(?:换|调|改).{0,6}室内/.test(t)
 const slower=/不想再走路了|不想走(?:太多)?路|轻松一点|轻松些|慢一点|松一点|别太赶|走少点|少走(?:一?点|些)|不想(?:再)?走(?:太|那么)?多|少安排一站|别走太多/.test(t)
 const withoutAfternoon=/取消.{0,6}下午|下午.*(?:取消|不去)|去掉.{0,6}下午/.test(t)
 const dayMatch=t.match(/第([一二两三四五六七八九十零\d]{1,3})天/)
 const changeDay=dayMatch?cn(dayMatch[1])-1:options.day||0
 const closure=existing&&/临时闭馆|临时关闭|闭馆了|关门了|停业了|不开放了|停止开放|临时封闭|走不了|去不了|进不去|满员了|约不上|没约上|没有票了|买不到票|人太多了|换个地方|换一处|更换一个地点/.test(t)&&(!/吗|是否|几点|原因|为什么|怎么查|怎么知道/.test(t)||/换个地方|换一处|重新安排|帮我换|室内备选|替代方案/.test(t))&&!/不换|不用换|问问|文旅/.test(t)
 const stopRef=t.match(/第([一二两三四五六七八九十\d]{1,2})站|最后一站|首站|末站/)
 const adjustment=Boolean(existing&&(closure||/停留|第.{1,2}站/.test(t)||rainChange||slower||withoutAfternoon))
 const personal=suppliedOrigin||Boolean(walkInstruction(t))||shooting.test(t)||/(?:步行|走路|走过去|走到).{0,8}分钟|我单独|和家人|带爸妈|带父母|和朋友|家里人|和同学|和孩子|带孩子|亲子|我自己|一个人|独行|就我|独自|预算|出发地|不想说位置|起点|删除|改口|我喜欢|我偏爱|我平时|我经常|我通常|偏好|更喜欢|我一般/.test(t)
 const detailQuery=/安静吗|人[多少]吗|[多少]人|客流|拥挤|排队|挤不挤|人流|有座|座位|坐[一坐会]|能坐|适合.*吗|适不适合|能不能|开[门放]|营业|闭馆|几点|门票|票价|多少钱|收费|免费吗|要钱吗|要不要预约|预约|有什么|有什么好玩|要多久|逛多久|停留多久|值得吗|无障碍|厕所|卫生间|入口|需要注意|下雨能去|可以带|有[没无]有|介绍一下|哪里好/.test(t)
 const intentional=options.signal&&['recommend','explore','detail'].includes(options.signal.action)&&/要|来|给|想|去哪|哪里|找|求|附近|出行|出门|周末|度假|景色|放松|旅行|打算/.test(t)&&!explicitListen(t)
 if(!/怎么|哪里|如何|能不能|要不要|需要|渠道|是否/.test(t)&&/(?:请|直接|替我|帮我|给我|我要|我想)(?:帮我)?(?:买[一两二三四五六\d]*张?票|订票|买门票|代订|下单|订房|付款|支付|预约(?:一下)?(?:.{0,10}(?:票|景点))?)|^(?:订票|买票|下单|支付)$/.test(t)){
  const p=globalHits[0]?.places?.[0]||here(s.focus)
  return finish({kind:'notice',reply:'我可以帮你查参观资料，但不能代订、支付或提交预约。请到官方渠道核对日期和余量，不用在这里发送证件或支付信息。',ids:p?[p.id]:[]})
 }
 if(existing&&rejectPreview.test(t)){
  const shown=!!s.proposal
  s.proposal=null;s.waiting='';s.asked=[]
  return finish({kind:'notice',reply:shown?'好，预览已经收起。保留原来的行程。':'好，保留原来的行程。'})
 }
 if(s.waiting==='routeOrigin'&&(wipe.test(t)||/不想说|不填|跳过|不分享|不要定位/.test(t))&&!explicit&&!task.test(t)){
  s.waiting=''
  editFields(s,{origin:null})
  const p=here(s.focus)
  return finish({kind:'notice',reply:'好，不用提供起点。'+(p?'可以先看'+p.name+'的周边位置。':''),ids:p?[p.id]:[]})
 }
 if(refuseAgency.test(t)||previous?.kind==='agency'&&/不发|别发|不用了|取消|先不/.test(t)){
  s.waiting=''
  const p=here(s.focus)
  return finish({kind:'notice',reply:'好，这次不代问。'+(p?'只看手头的资料，'+p.detail+' '+p.risk:'我们就用现有的资料。'),ids:p?[p.id]:[]})
 }
 if(s.photoIds.length&&/谁拍|摄影师|拍摄者|照片.*(来自|来源|出处|署名|作者|版权)|这张.*(来源|出处|作者|版权|署名)|图源/.test(t)&&!explicit){
  const p=here(s.photoIds[s.photoIndex]),c=photos[p?.photo]
  if(c)return finish({kind:'photo',reply:p.name+'的这张图由 '+c.artist+' 拍摄，采用 '+c.license+' 许可。点照片下方的署名可查看原始页面。',ids:[p.id],index:0,credit:p.photo})
 }
 const takingAction=existing&&/加一站|新增一站|追加一站|加入|加进|加到|移除|加个地方|多去一站/.test(t)||/天气|下不下雨|会下雨吗|气温|温度|要带伞|预报|有雨吗/.test(t)||direct||explicit||wantsPhoto||navigating||rating||adjustment||intentional||detailQuery&&s.focus||/改成|取消|删掉|下雨|调整|换掉|备选|删去|雨天|替换|去掉/.test(t)
 if(stop.test(t)||/^(?:我|先|请|还是|你|暂时|现在|就)*(?:不用|不要|别|不需要|不想|不|先别)(?:再|给我|给我再|再给我)?(?:看|发|展示|翻|打开)(?:看|更多|这些|别的)?(?:图|图片|照片|相册|相片)(?:了|吧|啦|[。！])*$/.test(t)){
  s.waiting='';s.asked=[];s.photoIds=[];s.quiet=true;s.proposal=null
  return finish({mode:'non_task',kind:'listen',reply:/谢/.test(t)?'不客气，祝你今天过得舒服。':'好，先停在这儿。'})
 }
 const glance=/下一张|再(来|看)?一张|换(一)?张|上一张|这是哪儿|在哪拍|这张.*哪/.test(t)
 if(s.photoIds.length&&glance&&!explicit){
  const ids=s.photoIds
  s.photoIndex=(s.photoIndex+(/上一张/.test(t)?-1:/下一|再|换/.test(t)?1:0)+ids.length)%ids.length
  const p=here(ids[s.photoIndex]);pin(s,p)
  return finish({kind:'photo',reply:p.city+' · '+p.name+'。'+(ids.length===1?'这里目前只有这张实景。':''),ids:[...ids],index:s.photoIndex})
 }
 const home=/没想好要不要出门|还没决定要不要出门|没想好是否出门|不想出门|不出门|只想聊|随便聊|先不排|不推荐/.test(t)
 const answeringMood=s.waiting==='mood'&&/^(?:我|就|想|自己|一个人)*(?:静一静|安静一会儿?)[。！]?$/.test(t)
 const wantsSilence=!answeringMood&&quietRequest(t)||/不想(?:再)?(?:说话|开口|聊了)|什么(?:也|都)不想说|让我静静|让我静一静|没(?:有)?什么?(?:心思|心情|干劲)|没(?:有)?(?:心思|心情|精神|力气|干劲)|提不起劲/.test(t)&&!/(?:出门|出去|去哪|推荐|坐坐|想去|想看|想找|帮我|附近|想走走|公园|水边|地方|计划|行程|散步|走一走|看看|换个环境|透透气|静一静的)/.test(t)
 const emotional=/^唉+[。！…]*$|累|疲惫|厌倦|心情|烦|难过|压力|焦虑|崩溃|开心|高兴|兴奋|快乐|充实|满足|委屈|受伤|分享|郁闷|说说话|只是想说说/.test(t)&&!/(想[去看找玩坐逛走换出]|出[去门]|透透气|哪里|去哪|去处|推荐|游玩|散步|走走|逛逛|玩点|休息一下再|预[约订]|景点|适合|旅游|旅行|想要|去(?:[一两几]?个|[^，。]{1,10}(?:坐|逛|玩|喝|走走|散步))|想在.{0,12}(?:坐|逛|玩|喝|走走|散步))/.test(t)
 const seeking=!s.quiet&&(s.waiting||s.lastIds.length)&&/(不想走路|不想走太远|不想走太多|想少走|能坐下|清静|安静|热闹|走近|多坐|水[面边]|有水|看.{0,7}展|街巷|人少|坐坐|喝茶|草地|小吃|想静|散心|[再给]我|带[上着]?爸妈)/.test(t)
 const onlyChat=wantsSilence&&!explicit&&!wantsPhoto&&!adjustment||(/想找(?:个)?人聊|想(?:跟|和)你聊/.test(t)&&!/推荐|怎么去|帮我安排|有地方|去哪|想找个地方/.test(t))||explicitListen(t)&&!(/(?:朋友|同学|室友|两个人|适合|搭子|喝茶|咖啡)/.test(t)&&/(?:推荐|哪里|在哪|找[一两几]?个|去哪|去处|哪[儿里]|地方)/.test(t)&&!/先别推荐|别给我推荐|不需要推荐|只想聊|不想出门|不想去|不想出去|不去任何地方/.test(t))&&!/(?:想|帮我|请|给我)(?:要|在)?.{0,5}(?:找|看看|推荐几|选一)|想去.{1,7}(?:坐|玩|散步|看|喝茶)/.test(t)&&!wantsPhoto&&!glance&&!/取消下午|去掉下午|删掉第|直接(给|排)|但.{0,4}想(看|出去)|只想(看|要)图/.test(t)
 const chooseFocus=!!s.focus&&!s.quiet&&/^(?:好[啊呀的吧]?[，, ]*)?(?:那|我|我们|要不|可以|就|想|决定|还是|去|选|定|这个|到|是|换|吧)*(?:这里|这儿|这个地方|这个|那儿|那里|这个吧|这处|这张(?:图)?(?:里|上)?的(?:地方)?|它)(?:吧|了|啦|不错|挺好|好|行)?[。!！]?$/.test(t)&&!/(不想|不要|换)/.test(t)
 if(!explicit&&!wantsPhoto&&!navigating&&!adjustment&&!globalHits.length&&!cityNamesHit.length&&/^(?:我|吃饭|口味|对了|对啦|还有|我们|另外|[，, ])*(?:不能吃辣|不吃辣|吃不了辣|怕辣|不太能吃辣|口味清淡|只吃素|吃素|不吃肉)(?:的|哈|哦|啊|[。！ ])*$/.test(t)){
  return finish({kind:'notice',reply:'知道了。现有资料没法核对每家店的菜品，点餐前可以先和店家确认。'+(existing?'行程先保持原样。':'')})
 }
 if(onlyChat||!chooseFocus&&!takingAction&&!glance&&(home||emotional&&!/预算|记住|删除|换一批|清空|出发地/.test(t)||!seeking&&!personal&&!s.waiting&&!task.test(t)&&!globalHits.length&&!cityNamesHit.length&&!/换一|再来|就这个|第[一二三两\d]个|附近|预算|清空|不说位置|文旅|记住|家里人|时间|回到|约会|树荫|不要水|下班想|遛娃|不去|改口|别的(?!意思)|其他(?!意思)|换个|还有吗|还有呢/.test(t))){
  s.waiting='';s.asked=[];s.quiet=true
  let reply=listen(t)
  if(!wantsSilence&&previous?.kind==='listen'&&previous.reply===reply)reply=/工作|压力|作业|考试|汇报|加班/.test(t)?'事情挤在一起，脑子里很难有空歇一会儿。你可以接着说，先不用想办法解决。':'嗯，我在。说到哪儿都可以，不着急。'
  return finish({mode:'non_task',kind:'listen',reply})
 }
 if((/天气|下不下雨|会下雨吗|气温|温度|需要带伞|有雨吗|预报|要带伞吗/.test(t)&&!explicit&&!/(?:备选|路线调整|室内|如果|假如|要是)/.test(t))||s.waiting==='weatherCity'&&cityNamesHit.length){
  const city=cityNamesHit[0]||globalHits[0]?.places?.[0]?.city||existing?.days?.[options.day||0]?.city||currentFacts(s,profile).city
  if(!city){
   if(direct||s.declined.includes('city')||s.waiting==='weatherCity')return finish({kind:'notice',reply:'还不知道要查询的城市，暂时查不到当地天气。'})
   s.waiting='weatherCity'
   return finish({kind:'ask',weatherDate:calendar(t,options.today||dateAdd('')).date,reply:'想看哪座城市的天气？',choices:['北京','成都','上海','先不用了']})
  }
  s.waiting=''
  const when=calendar(t,options.today||dateAdd('')).date||previous?.weatherDate||existing?.date||options.today||dateAdd('')
  return finish({kind:'weather',city,when,reply:'还没有'+city+'的有效天气预报。联网时可以按城市查询，已有行程不会跟着改。'})
 }
 if(!existing&&/取消下午|删掉第.{1,2}站|取消(?:这个|我的|原来的)?行程/.test(t))return finish({kind:'notice',reply:'现在还没有需要取消的行程。先歇一会儿吧。'})
 if(adjustment&&dayMatch&&!existing.days[changeDay])return finish({kind:'notice',reply:'这条行程共有 '+existing.days.length+' 天，没有你说的那一天。原行程先保留。'})
 if(existing){
  if(stopRef&&/停留(?:时间)?(?:是|有|要|多少|多久|几|多长)|待多久|逛多久|玩多久|安排了多久/.test(t)&&!/改为|换成|改成|调到|添加|缩短|延长|删|去掉|互换|对调/.test(t)){
   const d=existing.days[changeDay]
   const idx=stopRef[1]?cn(stopRef[1])-1:stopRef[0]==='首站'?0:d?.stops.length-1
   const stop=d?.stops[idx]
   if(!stop)return finish({kind:'notice',reply:'没有找到这一天的对应站点，原来的安排没动。'})
   const place=here(stop.id);pin(s,place)
   return finish({kind:'details',ids:[stop.id],reply:'第 '+(changeDay+1)+' 天的第 '+(idx+1)+' 站是'+place.name+'，当前留了 '+stop.minutes+' 分钟。点行程里的时长就能改。'})
  }
  if(closure&&!/换成|改成|替换为|替换成|换为|改为|删掉|移除|删除|取消/.test(t)&&
     (globalHits.length||/第.{1,2}站|最后一站|首站|这(?:一站|里|儿|个地方)|刚才/.test(t))){
   const byNumber=t.match(/第([一二两三四五六七八九十\d]{1,2})站/)
   const d=existing.days[changeDay]
   const places=globalHits.flatMap(g=>g.places)
   const target=places.length===1?places[0].id:!places.length?s.focus:''
   const found=target?d.stops.findIndex(p=>p.id===target):-1
   const i=byNumber?cn(byNumber[1])-1:/最后一站/.test(t)?d.stops.length-1:/首站/.test(t)?0:found
   if(i<0||!d.stops[i]||places.length&&d.stops[i].id!==target)return finish({kind:'notice',reply:'请指明行程里的哪一天、哪一站需要换。现在的路线还没动。'})
   return finish(proposalResult(s,replaceUnavailable(existing,changeDay,i,currentFacts(s,profile),rainChange||/室内/.test(t))))
  }
  const add=/加一站|新增一站|追加一站|加(?:入|上|进|到)(?:去|来|我的|当前|原来|这|今天|第|行程|路线|计划)|也想加|多去一站|加个地方/.test(t)
  const remove=/移除|删除|去掉|删掉|取消这(?:处|一站|里)|去掉这站/.test(t)
  if((add||remove)&&!/第.{1,2}站|首站|末站|最后一站|取消.{0,6}下午|起点|出发地|清空|预算|偏好|印象|记忆|日期|位置/.test(t)&&
     !/怎么|能不能|可以吗|如何|不加|别加|不要|不用|不删|别删|不想|不去/.test(t)){
   const d=existing.days[changeDay]
   if(!d)return finish({kind:'notice',reply:'行程里没有这一天，原安排已保留。'})
   const points=globalHits.flatMap(g=>g.places).filter(p=>p.city===d.city)
   const chosen=points.length===1?points[0]:!globalHits.length&&/这(?:个|里|儿|站|处|一站)|刚才|它/.test(t)?here(s.focus):null
   if(!chosen||chosen.city!==d.city)return finish({kind:'notice',reply:'请说清当天城市里的一个地点名称。现有行程没有改动。'})
   if(add&&remove)return finish({kind:'notice',reply:'要替换地点，可以说“把第二站换成…”加上地点名。原行程没有改动。'})
   const index=d.stops.findIndex(x=>x.id===chosen.id)
   return finish(proposalResult(s,suggest(existing,add?'add':'remove',{day:changeDay,id:chosen.id,index})))
  }
  const edits=reviseStops(existing,t,options.day||0,currentFacts(s,profile))
  if(edits){if(edits.error)s.proposal=null;return finish(proposalResult(s,edits))}
 }
 if(existing&&rainChange)return finish(proposalResult(s,suggest(existing,'rain',dayMatch?{day:changeDay,onlyDay:true}:{},currentFacts(s,profile))))
 if(existing&&withoutAfternoon)return finish(proposalResult(s,suggest(existing,'afternoon',{day:changeDay})))
 if(existing&&slower)return finish(proposalResult(s,suggest(existing,'pace',{day:changeDay})))
 if(existing){
  const k=t.match(/第([一二三四五六七八\d])站/),index=k?cn(k[1])-1:0
  const r=t.match(/(?:待|玩|停留|改成|改为|逛)\s*(\d{1,3})\s*分钟/)
  if(r&&(k||/停留/.test(t)))return finish(proposalResult(s,suggest(existing,'duration',{day:changeDay,index,minutes:Number(r[1])})))
  if(k&&/去掉|取消|删/.test(t))return finish(proposalResult(s,suggest(existing,'remove',{day:changeDay,index})))
 }
 let directCities=cityNamesHit
 if(/从.+(?:出发|前往|去)/.test(t)&&cityNamesHit.length>1&&!/再去|然后去|跨城/.test(t))directCities=cityNamesHit.slice(1)
 const parsed=parseFacts(t,s,{today:options.today},directCities)
 if(parsed.changes.invalidDate||parsed.changes.invalidTime)return finish({kind:'notice',reply:'日期或时间好像不太对，再看一眼吧。原来的安排先保留。'})
 const wait=s.waiting
 if(followTravel&&wait==='routeOrigin'&&parsed.changes.origin===undefined&&!cityNamesHit.length&&!globalHits.length&&
    !/换乘|怎么|要多久|交通|坐什么|坐地铁|公交|直达|换线|返程|回去|远吗|多远/.test(t))parsed.changes.origin=t.replace(/[。！]$/,'')
  if(options.signal?.city&&t.includes(options.signal.city)&&cityNames.includes(options.signal.city)&&!directCities.length&&!s.facts.city&&!s.declined.includes('city'))parsed.changes.city=options.signal.city
 if(wait==='city'&&(/你来选|随便|跳过|不说|不想告诉|不提供/.test(t)||wipe.test(t)))parsed.changes.city=null
 const current=parsed.changes.city||currentFacts(s,profile).city
 const matched=[]
 let ambiguous=[]
 for(const g of globalHits){
  let variants=g.places
  if(variants.length>1&&current&&variants.some(x=>x.city===current))variants=variants.filter(x=>x.city===current)
  if(variants.length>1){ambiguous=variants;break}
  if(variants[0]&&!matched.includes(variants[0]))matched.push(variants[0])
 }
 if(ambiguous.length){
  s.waiting='disambiguate';s.lastIds=ambiguous.map(x=>x.id)
  return finish({kind:'clarify',reply:'有几个名字很接近的地方，你指的是哪一处？',ids:s.lastIds,choices:ambiguous.map(p=>p.city+'的'+p.name)})
 }
 const which=t.match(/第([一二两三四五六\d])个/)
 if(which&&s.lastIds[cn(which[1])-1])matched.unshift(here(s.lastIds[cn(which[1])-1]))
 else if(which&&!matched.length)return finish({kind:'notice',reply:'刚才没有这个编号的地点，可以直接说名字。',ids:s.lastIds})
 if(chooseFocus&&!matched.length&&here(s.focus))matched.push(here(s.focus))
 if(/回到刚才|上一个地方/.test(t)&&s.prevFocus)matched.unshift(here(s.prevFocus))
 if(stopRef&&existing&&!matched.length&&(navigating||rating||detailQuery||wantsPhoto||/文旅/.test(t))){
  const d=existing.days[changeDay]
  const i=stopRef[1]?cn(stopRef[1])-1:stopRef[0]==='首站'?0:d?.stops.length-1
  if(!d?.stops[i])return finish({kind:'notice',reply:'这一天没有对应的站点。你可以打开行程，按站号再选一次。'})
  matched.unshift(here(d.stops[i].id))
 }
 if(matched.length&&!directCities.length&&!stopRef)parsed.changes.city=matched[0].city
 if(matched.length&&less.test(t)&&!wantsPhoto&&!explicit&&!navigating&&/不去|别去|不要去|不喜欢/.test(t)){
  parsed.changes.exclude=[...new Set([...(s.facts.exclude||[]),...matched.map(p=>p.id)])]
  matched.length=0
 }
 if(options.signal?.tags?.length&&!s.declined.includes('tags')&&!less.test(t)&&!wantsPhoto&&!navigating&&!rating&&!detailQuery)parsed.changes.tags=[...new Set([...(parsed.changes.tags||s.facts.tags||[]),...options.signal.tags.filter(k=>labels[k])])].slice(0,20)
 const oldFocus=here(s.focus)
 if(parsed.changes.city===s.facts.city)delete parsed.changes.city
 editFields(s,parsed.changes)
 if(directCities.length>1)s.cities=directCities
 else if(directCities.length===1&&s.cities.length>1)s.cities=[directCities[0]]
 let f=currentFacts(s,profile)
 const focus=matched[0]||here(s.focus)||(!Object.hasOwn(parsed.changes,'city')?oldFocus:null)
 if(matched.length)pin(s,matched[0])
 s.quiet=false;s.waiting=''
 const fCity=f.city||'北京'
 const withCity={...f,city:fCity}
 const firstChoice=here(s.lastIds?.[0])
 const nearer=/再近|太远了|离我近|近一点|更近|离我不远|不想跑太远/.test(t)
 const nearby=nearer||!!parsed.changes.walkLimit||/附近|周围|周边|最近的|近点|不想走太远|不想太远|就近/.test(t)||!!parsed.changes.radius
 const anchor=nearby&&focus&&!parsed.changes.origin&&(!parsed.changes.walkLimit||matched.length||/从这|这里|这儿|附近|周围|周边/.test(t))&&(!nearer||matched.length)&&!/我(?:家|的)?附近|离我/.test(t)?focus:null
 const followAgency=wait==='agency-place'&&previous?.agencyDraft&&matched.length&&!explicit&&!wantsPhoto&&!navigating&&!detailQuery&&!rating
 if(/文旅|问一下当地|问问当地|找官方/.test(t)||followAgency){
  if(!focus&&!firstChoice){
   s.waiting='agency-place'
   return finish({kind:'notice',reply:'想问哪个地方呢？说个地点就好。问题会先给你看，确认前不会发给机构。',agencyDraft:t.slice(0,360),choices:['先不用了']})
  }
  const x=focus||firstChoice;pin(s,x)
  return finish({kind:'agency',reply:'可以把这一问交给 '+x.city+' · '+x.district+' 的文旅助手。发送前可以修改问题或取消。',ids:[x.id],request:followAgency?previous.agencyDraft:t})
 }
 if(navigating){
  const a=followTravel&&oldFocus?oldFocus:matched.at(-1)||focus||firstChoice
  if(a){
   pin(s,a)
   const reverse=/回去|回到|返程|回程/.test(t)
   const avoidRail=/不(?:想|要)?坐地铁|不坐轨道|不乘地铁|别坐地铁|不要地铁|不走地铁/.test(t)
   const fewer=/少换|换乘少|直达|不换|换线少|不要换|尽量少/.test(t)
   const dep=matchPlaces(f.origin,a.city)[0]?.places[0]?.station||f.origin
   const endpoints=reverse?[a.station,dep]:[dep,a.station]
   const line=a.city==='北京'&&!avoidRail?railRoute(...endpoints,fewer?'transfers':'time'):null
   const compared=fewer&&line&&line.transfers?railRoute(...endpoints):null
   const changeNote=!line?'':line.transfers===0?'这段轨道不用换乘。':fewer?'本地站序里没有直达，尽量少换乘需要换 '+line.transfers+' 次。':''
   const contrast=compared&&compared.transfers>line.transfers?'按估时更快的走法约 '+compared.minutes+' 分钟，要换 '+compared.transfers+' 次。':''
   if(!f.origin&&!s.declined.includes('origin'))s.waiting='routeOrigin'
   const length=f.origin&&!a.live?km(locate(f.origin,a.city),a.xy):null
   const estimate=length==null?'':'距'+f.origin+'直线约 '+length.toFixed(1)+' 公里，实际路程会更长。'
   return finish({kind:'travel',reply:estimate+changeNote+(line?(reverse?'返程按本地站序参考，':'按本地站序参考，')+line.text+'。预计约 '+line.minutes+' 分钟，换乘和步行请留余量。'+contrast:avoidRail?'这次不走地铁。可以在行程里比较步行与驾车，实际路程要以地图查询为准。':a.tip||'目的地是'+a.city+a.district+'的'+a.name+'。可以在地图里查看位置。')+(a.station&&!avoidRail?' 参考站点为'+a.station+'。':'')+(!f.origin&&!s.declined.includes('origin')?' 可以说出发地或地铁站，也可以先不填。':''),ids:[a.id]})
  }
 }
 if(rating&&focus)return finish({kind:'evidence',reply:focus.surrounding?'这里只能查到周边地点的资料，不能拿来给这段河岸打分。':focus.scores?.scores?.length?'这是不同平台在采集时的评分。样本量和统计范围不同，建议分开看。':'还没有这处地点可核实的独立评分。我把已有的资料列在下面。',ids:[focus.id]})
 if(focus&&detailQuery&&!nearby&&!explicit&&!wantsPhoto&&!/推荐|换一批|再来|其他|附近有什么|想找|帮我找|挑个|再给我[挑选找]|给我[一两]个|你来选|你决定|想在(?:湖边|河边|水边|树下|公园|树荫|室内|街边)|别的|换个/.test(t)){
  const p=focus
  let reply=p.detail+' '+p.risk
  if(/安静|拥挤|人[多少]|[多少]人|人流|排队|客流|拥堵|挤不挤|人挤/.test(t))reply=(p.tags.includes('quiet')?'按已有资料，这里适合找个角落安静一会儿。':'我不确定这里能不能满足你对安静的期待。')+p.risk+' 目前没有实时客流。'
  else if(/开[门放]|营业|闭馆|几点|预约/.test(t))reply=(p.refs.some(r=>r.relation==='预约说明')?'按已核对的参观说明，'+p.risk+' 当日余量和开放时间仍需到官方入口确认。':'我还无法确认当天的开放和预约情况。'+p.risk+' 可以展开资料来源，出发前以场馆最新通知为准。')
  else if(/多少钱|门票|要钱|收费|免费|票价/.test(t))reply=(p.budget==null?'暂无费用信息。':p.budget?'建议先预留 '+p.budget+' 元，实际票价仍需核对。':'本地方案未预留门票费用，额外项目可能收费。')+' 出发前请再核对当日安排。'
  else if(/多久|停留|多长时间/.test(t))reply='按轻松的节奏，这一站可以先留 '+p.stay+' 分钟。'+p.detail
  else if(/能坐|座位|有座|坐[一坐会]/.test(t))reply=(p.tags.includes('sit')?'这里有适合歇脚的区域，但无法确认此刻是否有空位。':'还没有可靠资料说明这里有座位。')+p.risk
  else if(/厕所|卫生间|无障碍|可以带/.test(t))reply='这个细节目前没有可核实的答案，可以查阅最新公告或请当地文旅助手确认。'
  const topic=/多少[钱]|门票|要钱|收费|免费|票价/.test(t)?'票价多少':/开[门放]|营业|闭馆|几点|预约/.test(t)?'开放预约':/人流|客流|人多|人少/.test(t)?'人多吗':/能坐|座位|有座/.test(t)?'有座位吗':''
  return finish({kind:'details',reply,topic,ids:[p.id],choices:['只看这里的照片','怎么去','围绕这里排半天']})
 }
 const repeat=/换一批|换一个|换一处|再来[一两几]?[个家处座]|再给我[一两几]?[个家处座]|再(?:帮我|给我)?[挑选找换](?:[一两几]?个|一[家处座条]|个)|再推荐|其他|别的|换几个|换一组|还有吗|换个吧|还有呢/.test(t)
 const nearFacts=anchor?{...withCity,origin:anchor.name}:withCity
 const recent=[]
 if(repeat)for(const msg of [...s.turns].reverse()){
  if(msg.kind!=='recommend')break
  recent.push(...msg.ids)
 }
 const omitted=new Set([...(repeat?[...s.lastIds,...recent]:[]),...(anchor?[anchor.id]:[]),...(nearer&&focus?[focus.id]:[])])
 const suitable=rankPlaces(nearFacts,anchor,[...omitted])
 if(wantsPhoto){
  let ps=(matched.length?matched:focus&&/这里|这儿|它|这个/.test(t)?[focus]:suitable.filter(p=>p.photo)).filter(Boolean)
  if(/河|水|湖/.test(t)&&!matched.length)ps=ps.filter(p=>p.tags.includes('water'))
  const ids=ps.filter(p=>p.photo).slice(0,7).map(p=>p.id)
  if(!ids.length)return finish({kind:'notice',reply:'这里还没有可核对来源的实景图。你可以先看文字介绍。',ids:ps.slice(0,1).map(p=>p.id)})
  s.photoIds=ids;s.photoIndex=0;pin(s,here(ids[0]))
  return finish({kind:'photo',reply:home?'好，先在这里看风景。':'先看看'+here(ids[0]).name+'的实景。',ids,index:0})
 }
 s.photoIds=[]
 if(directCities.length>1&&!explicit&&/对比|比较|还是|哪个|选哪|之间|区别|哪(?:里|儿|座城市|边|个城市)更|更适合|二选一/.test(t)){
  const ids=directCities.map(city=>rankPlaces({...f,city})[0]?.id).filter(Boolean)
  return finish({kind:'compare',missing:directCities.filter(c=>!hasCity(c)),seek:searchTerm(f.tags),reply:directCities.map(city=>{const p=ids.map(here).find(x=>x?.city===city);return p?city+'可以从'+p.name+'开始，'+p.detail:city+'的详细资料还需要联网补充。'}).join('\n'),ids})
 }
 const revise=existing&&/改(为|成)|换(成|为)|换到|调成|改去|重排|按[新这].{0,4}(要求|条件|偏好)|延长到|缩短到/.test(t)&&!/同行|跟谁|我一个人|就我|预算|改名|一起|带孩子|个人资料|出发地|起点/.test(t)
 const wantsPlan=explicit||revise||options.signal?.action==='plan'&&!home&&/帮我|帮忙|我想去|我要|做个|定一个|设计/.test(t)
 if(!suitable.length&&!hasCity(fCity)){
  s.waiting='citylookup'
  return finish({kind:'lookup',city:fCity,seek:searchTerm(f.tags),wantsPlan,reply:fCity+'目前是基础覆盖。可以查询当地真实地点，再根据结果安排。离线时只提供已收录城市的资料。'})
 }
 if(wantsPlan){
  const pointHere=focus&&(/这里|这儿|就[去选]?这个|围绕|按它|第一站|刚才|这个地方|就去那|就去它|就这处|以它/.test(t)||s.turns.at(-1)?.kind==='recommend'&&!parsed.changes.city&&!/再来|换一|另一|从头|一条新/.test(t))
  const pinned=matched.length?matched.map(p=>p.id):pointHere&&!f.exclude?.includes(focus.id)?[focus.id]:[]
  const missingCity=s.cities.find(c=>!hasCity(c))
  if(s.cities.length>1&&missingCity)return finish({kind:'lookup',city:missingCity,seek:searchTerm(f.tags),wantsPlan:true,reply:'先补充这段跨城行程中还缺少的城市资料，避免凭空编排站点。'})
  const computed=makePlan(withCity,pinned,{cities:s.cities.length?s.cities:[fCity]})
  if(computed.plan&&!f.city)computed.plan.notes.unshift('目的地暂以北京为例，可以直接更换。')
  const result=proposalResult(s,computed)
  if(computed.plan&&parsed.changes.endPeriodGuess){
   const note='结束时间暂按下午 '+(Math.floor(f.finishBy/60)-12)+' 点'+(f.finishBy%60?' '+f.finishBy%60+' 分':'')+'理解，返程还要另留时间。'
   computed.plan.notes.unshift(note)
   if(result.plan)result.plan.notes=structuredClone(computed.plan.notes)
   result.reply+=note
  }
  return finish(result)
 }
 if(matched.length>1&&!repeat&&!nearby&&/对比|比较|哪个|区别|二选一|还是|哪[里边个处]|更适合|怎么选/.test(t)){
  const options=[...new Set(matched)].slice(0,4)
  const rows=options.map(p=>p.name+'可以留 '+p.stay+' 分钟。'+p.detail+' '+p.risk)
  const sorted=rankPlaces(withCity).filter(p=>options.includes(p))
  const best=sorted[0],why=best?.tags.filter(k=>f.tags?.includes(k)&&labels[k]).map(k=>labels[k]).slice(0,2).join('、')
  const lead=best&&why?'按你想要的'+why+'，我会先选'+best.name+'。':''
  s.lastIds=options.map(p=>p.id);pin(s,best||options[0])
  return finish({kind:'compare',reply:[lead,...rows].filter(Boolean).join('\n'),ids:s.lastIds})
 }
 if(matched.length&&!repeat&&!nearby){
  const p=matched[0]
  s.lastIds=matched.map(x=>x.id)
  return finish({kind:'details',reply:p.detail+' '+p.risk,ids:s.lastIds,choices:['看看这里的照片','怎么去','围绕这里排半天']})
 }
 if((personal||/记住/.test(t))&&!direct&&!(nearby&&s.lastIds.length&&!existing)&&!task.test(t)&&!wait&&!matched.length&&Object.keys(parsed.changes).length&&!clearField.test(t))return finish({kind:'preference',reply:'好，本次想法已经更新。'+(existing?'现有行程还没动，想按新条件调整时可以先看预览。':'等你想看去处时，我会把这些考虑进去。'),choices:existing?['按新要求重新规划']:['按这些想法推荐']})
 if(clearField.test(t)&&Object.values(parsed.changes).includes(null)&&!/推荐|怎么|去哪里/.test(t))return finish({kind:'notice',reply:'已更新本次想法。清掉的条件不会自己加回来。'})
 const qualified=Boolean(f.city||f.origin||f.tags?.length>=2)
 const experience=f.tags?.some(x=>!['walk','easy','local','sit'].includes(x))
 const enough=Boolean(f.city&&(experience||f.tags?.includes('sit')&&/腿.{0,3}(?:酸|累)|歇歇脚|走不动|能坐|不想走路/.test(t)||f.tags?.includes('sit')&&f.tags?.includes('quiet')||f.company&&f.days||wait&&!['origin','city'].includes(wait)))
 const needCity=!f.city&&!s.declined.includes('city')&&(s.asked.length>0||(experience||f.tags?.includes('sit')&&/能坐|想坐|歇歇脚/.test(t))&&/想找|想去|想喝|想在|想和|想看|想逛|想.{0,4}(?:看书|读书)|找个|找家/.test(t))&&wait!=='city'&&!nearby
 const askLocation=nearby&&!anchor&&!f.origin&&!s.declined.includes('origin')&&!s.asked.includes('origin')
 const needsGuide=!direct&&!repeat&&!wipe.test(t)&&!(/告诉我|推荐|附近有|有哪些|哪[些个]|去处|去哪儿|帮我找|不想回答|附近有没有/.test(t)&&qualified)
 const vague=/没方向|没头绪|玩点|闲逛|想换|没想好|随便逛|换个环境|想选|想去|透透气|累|心情|随意|不知道|放松|想出门|出去|去哪|散心|想找|想逛|想玩|想走|走走|休息|坐会/.test(t)
 if(policy.axis!=='direct'&&s.asked.length<2&&!direct&&!repeat&&!wipe.test(t)&&(askLocation||needCity||needsGuide&&vague&&!enough&&(!qualified||s.asked.length===0||!f.city))){
  const [key,q,choices]=question(askLocation?'distance':needCity?'city':policy.axis,s,f,askLocation)
  if(!s.asked.includes(key)&&!s.declined.includes(key)){
   s.asked.push(key);s.waiting=key
   return finish({kind:'ask',reply:(/累/.test(t)?'那就不赶路。':/下班/.test(t)?'下班了，先换换心情吧。':'')+q,choices:[...new Set([...choices,'直接推荐'])]})
  }
 }
 if(!suitable.length&&repeat)return finish({kind:'notice',reply:'这些条件下能核实的地点已经看完了。可以换个区域，或者从刚刚看过的地方里挑一个。',choices:['回到刚才的地方','先不用了']})
 if(!suitable.length&&f.walkLimit&&locate(f.origin,fCity)){
  const nearest=rankPlaces({...nearFacts,walkLimit:null},anchor,[...omitted]).sort((a,b)=>km(locate(nearFacts.origin,fCity),a.xy)-km(locate(nearFacts.origin,fCity),b.xy))[0]
  const d=nearest&&!nearest.live&&km(locate(nearFacts.origin,fCity),nearest.xy)
  if(d&&Math.ceil(d*1.3*14)>f.walkLimit)return finish({kind:'notice',reply:'从'+nearFacts.origin+'出发，已收录的地方里没找到步行 '+f.walkLimit+' 分钟内能到的。最近的'+nearest.name+'估计也要走 '+Math.ceil(d*1.3*14)+' 分钟，实际走法还得看地图。',choices:['放宽步行时间，直接推荐','先不用了']})
 }
 if(!suitable.length)return finish({kind:'notice',reply:'还没找到同时满足这些条件的地点。可以在「我的想法」里放宽一项，已经确定的选择会保留。'})
 const count=/(?:再来|换|再给我|再(?:帮我|给我)?[挑选找换])一?[个家处座]|(?:推荐|挑|选|找|给)(?:给我|我)?[个家处座条](?=地方|去处|公园|位置|场馆|博物馆|咖啡|书店|好去处|吧|$)/.test(t)?1:cn(t.match(/(?:推荐|挑|给|选|找|要|只去|就去)(?:我|出|上|以|去|看|想要|这|之内|差不多)?\s*([一二两三四五六\d])\s*(?:家|处|个|条|座)/)?.[1])
 const mustMatch=['coffee','tea','animal','food','read','night','sunset','indoor','lakefront','riverbank','water','street','green','busy','landmark','quiet'].find(k=>f.tags?.includes(k)&&tagRules[k].test(t))
 const matchesTopic=mustMatch?suitable.filter(p=>p.tags.includes(mustMatch)):suitable
 const show=(matchesTopic.length?matchesTopic:suitable).slice(0,count>0&&count<=6?count:3)
 s.lastIds=show.map(p=>p.id);pin(s,show[0])
 const matches=show[0].tags.filter(x=>f.tags?.includes(x)&&labels[x])
 const why=matches.length?'按你说的「'+matches.slice(0,2).map(k=>labels[k]).join('、')+'」来选，':''
 const uncertainty=!matchesTopic.length?'还没有核实符合「'+labels[mustMatch]+'」的地点，下面只按其他条件挑选。':''
 const gap=anchor&&!!anchor.live===!!show[0].live?km(anchor.xy,show[0].xy):null
 const maxWalk=f.walkLimit?'步行上限 '+f.walkLimit+' 分钟，'+(f.origin?'只按本地距离估算，实际用时需查路线。':'缺少起点，暂不能核实步行时间。'):''
 const from=locate(f.origin,fCity)
 const firstDistance=from&&!show[0].live?km(from,show[0].xy):null
 const location=gap!=null?'从'+anchor.name+'算起，第一处直线约 '+gap.toFixed(1)+' 公里。':nearby&&!f.origin?'还没有起点，这些只按偏好选，距离待确认。':f.origin&&!locate(f.origin,fCity)?'起点需要联网核对，暂未按距离排序。':firstDistance!=null?'从'+f.origin+'到第一处直线约 '+firstDistance.toFixed(1)+' 公里。':''
 return finish({kind:'recommend',reply:(!f.city?'先用北京举个例子。':'')+uncertainty+maxWalk+location+why+'我会先去'+show[0].name+'。'+show[0].detail,ids:s.lastIds,choices:['围绕这里排半天','换一批','只想看看照片']})
}
