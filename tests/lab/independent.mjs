// 第二批独立评估。第一次保留集转为回归后冻结。日期和目录仍沿用原设定。
export default {
 完整:[
  ['北京',['从西土城校区出发，想找个能散步的小河边，直接给个建议','recommend',{city:'北京',match:['water']}]],
  ['',['周一在成都喝茶，安排下午的路线','plan',{city:'成都',days:1,facts:{date:'2027-04-19'}}]],
  ['',['在上海，下午一点至四点，围绕外白渡桥安排半天','plan',{city:'上海',start:780,by:960,has:'bridge_sh'}]],
  ['北京',['朋友来玩，只想去免费公园，挑两个吧','recommend',{match:['green'],facts:{budget:0}}]]
 ],
 逐步:[
  ['成都',['我今天想走走，有点拿不准','ask',{axis:['mood','scene','pace']}],['找个热闹的老街吧','recommend',{match:['street']}]],
  ['',['想去个地方歇一下，但还没想好','ask',{axis:['mood','scene','pace']}],['去看看水面吧','ask',{axis:['city']}],['那就上海','recommend',{match:['water'],city:'上海'}]],
  ['北京',['我想出去透透气，但今天特别累','ask',{axis:['mood','scene','pace']}],['只想坐下来发呆','recommend',{match:['sit']}]],
  ['上海',['我想听人说说话，想出门逛逛','ask'],['我更偏爱热闹的小巷，直接推荐','recommend',{match:['street']}]]
 ],
 开放:[
  ['',['想看看小河边的风景，给几个去处吧','recommend',{match:['water'],assumption:true}]],
  ['',['请帮我排半日游，其他你决定','plan',{days:1,assumption:true}]],
  ['',['出门的话，我只想慢慢走走','ask',{axis:['mood','scene','pace']}],['先不用问，直接推荐','recommend',{assumption:true}]],
  ['上海',['想去逛博物馆，有什么推荐吗','recommend',{city:'上海',match:['indoor']}]]
 ],
 改口:[
  ['成都',['给我一日游路线','plan',{manual:true}],['把第一站改为80分钟','proposal'],['不采用，先保留现在的','notice listen',{drop:true}]],
  ['上海',['我想和朋友去','preference recommend'],['改口了，我单独去','preference recommend',{facts:{company:'独自'}}]],
  ['北京',['预算400元','preference'],['删除预算','notice',{absent:['budget']}],['想看展，给一条路线','plan',{absent:['budget']}]],
  ['',['上海外滩','details',{has:'bund'}],['那成都的武侯祠呢','details',{city:'成都'}]]
 ],
 倾听:[
  ['',['今天好充实，只想分享一下','listen',{still:true}]],
  ['上海',['好累呀，脑子里都是明天的事情','listen',{still:true}]],
  ['',['最近心里很烦，不想做任何安排','listen',{still:true}]],
  ['',['最近很高兴，想和你说说','listen',{still:true}]]
 ],
 看图:[
  ['北京',['只给我看看水边的图，不排计划','photo',{match:['water']}],['下一张','photo',{changePhoto:true}]],
  ['成都',['人民公园的照片','photo',{has:'tea'}],['谁拍的？','photo evidence',{credit:true}]],
  ['',['随便看看风景照片','photo'],['换一张','photo',{changePhoto:true}],['到这里吧','listen']],
  ['上海',['给张外滩实景看看','photo',{has:'bund'}],['围绕这里做个半日行程','plan',{has:'bund'}]]
 ],
 拒绝:[
  ['北京',['附近可以去哪儿？','ask',{axis:['origin']}],['我不想告诉你位置，推荐就好','recommend',{block:['origin']}]],
  ['成都',['我只想静静，别问我住哪里','recommend listen',{block:['origin']}]],
  ['北京',['什刹海西海','details'],['先不要联系当地文旅','notice details',{noTransfer:true}]],
  ['上海',['先给我安静的公园，别问了','recommend',{match:['green','quiet']}]]
 ],
 跨城:[
  ['',['北京到成都，四天怎么安排','plan',{days:4,cities:['北京','成都']}]],
  ['',['计划从成都去上海，安排三天游玩','plan',{days:3,city:'上海'}]],
  ['',['上海和北京，哪个更适合逛公园','compare',{cities:['上海','北京']}]],
  ['',['半天能玩上海和北京吗？帮我规划','notice']]
 ],
 工具故障:[
  ['',['我想去合肥看展，推荐几个地方','lookup',{city:'合肥'}]],
  ['北京',['北海公园现在人多吗？','details',{phrase:'实时|无法确认'}]],
  ['成都',['杜甫草堂假期要预约吗','details',{phrase:'预约|确认|核对'}]],
  ['北京',['明天会下雨吗？','weather',{city:'北京'}]]
 ]
}
