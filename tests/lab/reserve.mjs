// 独立语料。首选版本锁定前不参与拟合或筛选。原话不来自真实用户会话。
export default {
 完整:[
  ['上海',['打算去外滩拍夜景，排半天，晚上六点到第一站','plan',{city:'上海',has:'bund',start:1080}]],
  ['',['想在北京安静地看看水，预算0元，挑几处吧','recommend',{city:'北京',match:['quiet','water'],facts:{budget:0}}]],
  ['成都',['我和室友想逛街吃点小吃，推荐一下','recommend',{city:'成都',match:['food'],facts:{company:'朋友'}}]]
 ],
 逐步:[
  ['北京',['想随便逛逛，可是没方向','ask',{axis:['mood','scene','pace']}],['安静一点，有水就好','recommend',{city:'北京',match:['water','quiet']}]],
  ['',['总算放假，想出去换换空气','ask',{axis:['mood','scene','pace']}],['我喜欢街坊吃饭的地方','ask recommend'],['成都，想吃小吃','recommend',{match:['food'],city:'成都'}]],
  ['上海',['工作日也想出门放松一下','ask',{axis:['mood','scene','pace']}],['坐下来看看江景吧','recommend',{city:'上海',match:['water']}]]
 ],
 开放:[
  ['',['空出半天，直接帮我规划吧','plan',{assumption:true,days:1}]],
  ['',['随你，想看小众的街巷，别问了','recommend',{assumption:true,match:['street']}]],
  ['北京',['今天想玩点什么，没头绪','ask',{axis:['mood','scene','pace']}],['看点有意思的展吧','recommend',{match:['indoor']}]]
 ],
 改口:[
  ['上海',['带孩子规划一天','plan',{manual:true}],['第二站想停留65分钟','proposal'],['保留原方案，不改','notice listen',{drop:true}]],
  ['',['周末去上海，给个半日路线','plan',{city:'上海'}],['目的地改成北京，还是半天，重新规划','proposal',{city:'北京'}]],
  ['北京',['我和家里人','preference',{facts:{company:'家人'}}],['其实只有我自己了','preference',{facts:{company:'独自'}}]]
 ],
 倾听:[
  ['北京',['陪我说说话吧，今天特别累','listen',{still:true}],['好想睡个长觉','listen',{still:true}]],
  ['',['今天真的很开心，没别的意思','listen',{still:true}]],
  ['成都',['我不想去哪里，也不需要旅行建议','listen',{still:true}]]
 ],
 看图:[
  ['北京',['给我看两张公园实景照片，别急着规划','photo'],['换一张吧','photo',{changePhoto:true}]],
  ['上海',['给我看一张外滩的图','photo',{has:'bund'}],['这张图的来源呢','evidence photo',{credit:true}]],
  ['',['看一眼湖边的照片','photo',{match:['water']}],['就这个地方，排半天','plan',{useFocus:true}]]
 ],
 拒绝:[
  ['成都',['去哪散心好呢','ask'],['先别问了，随便给点建议','recommend']],
  ['上海',['想找附近歇脚的去处','ask',{axis:['origin']}],['地标就不说了，先推荐','recommend',{block:['origin']}]],
  ['北京',['怎么去紫竹院','travel'],['文旅不用帮我问了','notice details evidence',{noTransfer:true}]]
 ],
 跨城:[
  ['',['四天玩北京和成都，怎么安排？','plan',{days:4,cities:['北京','成都']}]],
  ['',['从上海去北京，做一份一日计划','plan',{days:1,city:'北京'}]],
  ['',['对比一下成都与上海的老街','compare',{cities:['成都','上海']}]]
 ],
 工具故障:[
  ['',['福州哪里能看落日，推荐个地方','lookup',{city:'福州'}]],
  ['北京',['紫竹院现在还开放吗','details',{phrase:'确认|当日|核实'}]],
  ['成都',['人民公园现在有没有很多人？','details',{phrase:'实时|不确定|未知'}]]
 ]
}
