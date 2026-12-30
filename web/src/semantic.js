/** 只允许模型补充当前轮的语义和短句，数据、证据、操作均由平台生成。 */
import {explicitListen,quietRequest} from './dialog.js'
import {matchPlaces,findCities} from './catalog.js'

const privateWords=/证件|身份证|家庭住址|手机号码?|我家在|住址|密码|密钥|宿舍楼|门牌|银行卡|护照|[0-9]{2,3}[.]\d{3,}[\s,，]+[0-9]{1,3}[.]\d{3,}|1[3-9]\d{9}|[^@\s]+@[^@\s]+[.]\w+/
const localOnly=/不想(?:再)?(?:说话|开口|聊了)|什么(?:也|都)不想说|不联网|不[要许]外发|不调用|仅本地|只用本地|别联网|别发给|不要上传|不用[大模]|先别问|不要代问|不用转交|保留原|不改了|^\s*(停|算了|就这样|不看了|停止|谢谢|结束|不聊了|不用了|不去了|好了|不说)[了。！\s]*$/
export const discreet=t=>privateWords.test(t)||localOnly.test(t)||quietRequest(t)
export const modelKinds=new Set(['ask','listen','recommend','plan','compare'])
const questions={origin:/附近|哪里|从哪|出发|地标|街道/,city:/城市|哪座城|哪儿|哪里/,group:/和谁|一起|自己|一个人|同行/,time:/多久|时间|半天|一天/,pace:/坐|走|慢|歇|散步/,mood:/画面|心情|想|希望|愿意|安静|自在|怎么样|放松/,scene:/景色|喜欢|想|什么样|眼前/,radius:/近|远|坐几站|路程/}
const forbidden=/[<>*]|https?|[0-9]{2}[:点]|元[每。]|实时|客流|目前人|开放时间|建议你去|推荐你|线路|攻略|行程已|规划好|已(经)?(?:为你|帮你)?(发送|替换|添加|订|联系|预订|安排|取消|删除|保存|预约|帮)|票价|今天.*天气|肯定|保证|一定能|作为.*AI|您需要|有什么可以帮/
const personal=/预算|住址|[几多]人|详细地址|联系方式|手机号|定位|门牌|经纬度|住在哪/
const location=/附近|地铁|出发|城市|位置|地标|住在|哪儿|从哪|在哪|地址|地点|目的地/
const results=/稍等|等我|这就|马上|我给你(找|选)|我为你|已经|可以去|推荐|带你去|适合去|[分小]钟|公里|人少|人不多|清净|开放|免费|交通|第一站|第二站|距离|打车|路程|景区|门票/

export function requestFor(before,text,m,{short=false}={}){
 const prev=before.turns.at(-1)
 const context=!short&&prev?.env==='online'&&(before.waiting||prev.kind==='listen'&&m.kind==='listen')
 const previous=context&&!discreet(prev.reply)?prev.reply.slice(0,120):''
 return {text,kind:m.kind,city:before.facts.city||'',question:m.kind==='ask'?m.reply:'',previous,
  hasPlan:!!before.plan,asked:Math.min(2,before.asked.length),declines:before.declined.slice(0,18)}
}

export function wording(m,s,hint,t){
 const r=hint.reply?.trim()
 if(!r||r.length>112||forbidden.test(r)||privateWords.test(r)||personal.test(r))return ''
 if(matchPlaces(r).length||findCities(r).some(c=>!t.includes(c)))return ''
 const n=(r.match(/[？?]/g)||[]).length
 if(n>1||r.split('\n').length>2)return ''
 if(m.kind==='listen'&&hint.action==='listen'){
  if(location.test(r)||/日期|出行|旅[行游]|去哪儿|景点|同行人|有几个人|要不要去|找个地方|酒店|打卡|做计划/.test(r))return ''
  if(explicitListen(t)&&n||n&&/为什么|怎么了|发生了什么/.test(r))return ''
  return r
 }
 if(m.kind==='ask'&&n===1&&questions[s.waiting]?.test(r)){
  if(location.test(r)&&!['origin','city','radius'].includes(s.waiting))return ''
  if(s.declined.includes('origin')&&/附近|地铁|出发|位置|地标/.test(r))return ''
  if(/还有|另外|顺便|以及|然后再|再告诉我|几天|几个人/.test(r))return ''
  if(s.waiting==='origin'&&!/跳过|随意|不方便|不说|不用|不想说/.test(r))return ''
  return r
 }
 if(['recommend','plan'].includes(m.kind)&&['recommend','explore','plan'].includes(hint.action)&&
   !n&&r.length>=8&&r.length<=42&&!results.test(r)&&!location.test(r)&&!/[0-9]/.test(r)&&
   !/茶馆|公园|街区|古镇|美术馆|博物馆|咖啡馆|展馆|景点|商场|广场|街道|小区|图书馆|路口/.test(r)&&
   /慢|松|歇|休息|赶|感受|节奏|舒服|放空|惬意|悠闲|聊|散步/.test(r)){
  const tail=m.kind==='plan'?m.reply.slice(m.reply.indexOf('。')+1):m.reply
  return r+(/[。！…]$/.test(r)?'':'。')+tail
 }
 return ''
}
