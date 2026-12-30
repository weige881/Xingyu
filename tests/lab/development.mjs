// 校准样例均为编写的虚构输入。每步为 [原话，期望动作，可观测条件]。
export default {
 完整:[
  ['北京',['我想找一段人少的河岸坐会儿，别安排打卡','recommend',{match:['water','quiet'],exclude:['busy']}]],
  ['',['在成都喝茶，想挑个能坐久点的地方','recommend',{city:'成都',match:['tea']}]],
  ['',['上海有哪些值得去的展馆？','recommend',{city:'上海',match:['indoor']}]],
  ['',['明天从北邮西土城校区出发，围绕紫竹院安排半天','plan',{city:'北京',has:'bamboo',days:1,facts:{date:'2027-04-18',origin:'北邮西土城校区'}}]],
  ['',['成都一天，带爸妈，慢一点，预算每人两百元，帮我排一下','plan',{city:'成都',days:1,facts:{budget:200,company:'长辈',pace:'慢慢来'}}]],
  ['',['周日去上海逛两天，想看老建筑，直接给路线','plan',{city:'上海',days:2,facts:{date:'2027-04-18'}}]],
  ['北京',['就两个小时，想逛公园，帮我规划一下','plan',{city:'北京',max:120}]],
  ['上海',['从下午两点到四点，在外滩附近规划一段路线','plan',{city:'上海',start:840,by:960}]],
 ],
 逐步:[
  ['',['好累，想出去走走','ask',{axis:['mood','scene','pace']}],['只想安安静静坐一会儿','ask',{axis:['city']}],['我在北京','recommend',{match:['quiet','sit'],city:'北京'}]],
  ['北京',['下班后有点烦，想换个环境','ask',{axis:['mood','scene','pace']}],['去水边走走吧','recommend',{match:['water']}]],
  ['',['周末想散散心，还没决定去哪','ask',{axis:['mood','scene']}],['有树荫的地方','ask',{axis:['city']}],['上海','recommend',{city:'上海',match:['green']}]],
  ['北京',['我好累','listen',{still:true}],['想出门透口气','ask',{axis:['mood','scene','pace']}],['想在河边发呆','recommend',{match:['water','quiet']}],['就围绕这里排半天吧','plan',{useFocus:true}]],
  ['成都',['想逛逛，但没想好','ask',{axis:['mood','scene','pace']}],['想要点热闹，最好有小吃','recommend',{match:['food']}]],
  ['上海',['刚到这儿，想附近转转','ask',{axis:['origin']}],['人民公园','recommend details',{city:'上海'}]],
  ['北京',['没想好去哪玩','ask',{axis:['mood','scene','pace']}],['想在草地上躺一下午','recommend',{match:['green']}]],
  ['',['好累，想换个心情','ask listen'],['想出门，但不想走太远','ask',{axis:['origin','city','pace','scene','mood']}],['北京，直接推荐吧','recommend',{city:'北京'}]]
 ],
 开放:[
  ['',['想出去玩，可我也不知道想玩什么','ask',{axis:['mood','scene','pace']}],['你帮我选吧','recommend',{assumption:true}]],
  ['',['没啥安排，周末想走走','ask',{axis:['scene','mood','pace']}],['不确定，直接推荐','recommend',{assumption:true}]],
  ['',['不用问，给我推荐三处安静的公园','recommend',{match:['green','quiet'],assumption:true}]],
  ['',['帮我排个半日行程，没有别的要求','plan',{days:1,assumption:true}]],
  ['',['北京和成都之间，哪座更适合喝茶？','compare',{cities:['北京','成都']}]],
  ['北京',['元大都城垣遗址公园','clarify',{ids:['moon','haitang']}],['第二个','details',{has:'haitang'}]],
  ['',['我想选个能坐着看日落的地方','ask recommend',{axis:['city','scene','mood']}],['直接说吧','recommend',{match:['sunset'],assumption:true}]],
 ],
 改口:[
  ['北京',['和家人','preference',{facts:{company:'家人'}}],['改成就我一个人','preference',{facts:{company:'独自'}}],['直接给几个去处','recommend',{facts:{company:'独自'}}]],
  ['',['北京想看河边，直接推荐','recommend',{city:'北京'}],['还是去成都吧，想喝茶','recommend',{city:'成都',match:['tea']}]],
  ['成都',['预算80块','preference'],['清空预算','notice',{absent:['budget']}],['排一日游','plan',{absent:['budget']}]],
  ['北京',['围绕紫竹院排一天','plan',{manual:true}],['看看雨天方案','proposal'],['不改了，保留原样','listen notice',{drop:true}]],
  ['北京',['给我排一天','plan'],['我好累，取消下午的行程','proposal']],
  ['北京',['喜欢水边，直接推荐','recommend'],['现在不喜欢水边了，换一批','recommend',{exclude:['water']}]],
  ['上海',['和朋友看展，给我规划一天','plan'],['第二站改成40分钟','proposal'],['第一站取消','proposal']],
  ['北京',['帮我安排半天','plan',{manual:true}],['这次不去公园了，改成室内吧','proposal',{exclude:['green']}]]
 ],
 倾听:[
  ['',['我好累','listen',{still:true}],['今天开了一整天的会','listen',{still:true}],['我只是想说出来，不用安排','listen',{still:true}]],
  ['北京',['今天不想去任何地方，陪我聊聊','listen',{still:true}]],
  ['',['我在成都，今天心情很差，就想说说话','listen',{still:true}]],
  ['',['嗨，小遇','listen',{still:true}],['最近压力好大','listen',{still:true}],['好啦，谢谢','listen',{still:true}]],
  ['北京',['想出去透透气','ask'],['不想出门了，就想聊聊','listen',{still:true}]],
  ['',['我只是有点烦，先别推荐行程','listen',{still:true}]],
  ['上海',['今天在家，没打算出去','listen',{still:true}]],
  ['',['听我说就好，不要问我旅行的事','listen',{still:true}]]
 ],
 看图:[
  ['',['只想看看河岸照片','photo',{match:['water']}],['再一张','photo',{changePhoto:true}],['不看了','listen']],
  ['成都',['先给我看宽窄巷子的实景图','photo',{has:'wide'}],['这是在哪拍的','photo details evidence']],
  ['北京',['紫竹院的照片','photo',{has:'bamboo'}],['这张照片是谁拍的？','evidence photo',{credit:true}]],
  ['上海',['看看外滩照片，不用排路线','photo',{has:'bund'}],['先停','listen']],
  ['北京',['小月河的评分靠谱吗','evidence',{has:'moon'}]],
  ['北京',['南长河的评价怎么样','evidence',{phrase:'周边'}]],
  ['',['只想聊聊','listen'],['那就看看湖边照片吧','photo',{match:['water']}],['围绕这个地方排半天','plan',{useFocus:true}]]
 ],
 拒绝:[
  ['北京',['附近有什么好去处','ask',{axis:['origin']}],['不想说位置','recommend',{block:['origin']}],['别的呢','recommend',{block:['origin']}]],
  ['',['想放松，不想填表','ask listen'],['别再问了，直接选一个','recommend',{assumption:true}]],
  ['北京',['我想出去走走','ask'],['别问了，直接推荐','recommend']],
  ['上海',['我不提供定位，直接推荐附近的公园','recommend',{match:['green'],block:['origin']}]],
  ['北京',['紫竹院','details'],['不要帮我问文旅，就用现有资料','details evidence notice',{noTransfer:true}]],
  ['成都',['先别推荐，我只想聊一会儿','listen',{still:true}],['好吧，可以推荐一家茶馆了','recommend',{match:['tea']}]],
  ['北京',['我不说位置，能不能推荐安静的地方','recommend',{block:['origin']}],['再推荐几个','recommend',{block:['origin']}]],
  ['北京',['从西土城出发，推荐水边','recommend'],['清空起点','notice',{absent:['origin']}],['附近还能去哪儿','recommend',{block:['origin'],absent:['origin']}]]
 ],
 跨城:[
  ['',['成都到上海，三天行程','plan',{cities:['成都','上海'],days:3}]],
  ['',['从北京出发去成都，安排两天','plan',{city:'成都',days:2}]],
  ['',['北京和上海比较一下，哪里适合看展','compare',{cities:['北京','上海']}]],
  ['',['一天横跨北京成都上海，安排路线','notice',{phrase:'天'}]],
  ['',['上海南京路步行街','details',{city:'上海',has:'nanjingroad'}],['换去成都人民公园','details',{city:'成都',has:'tea'}]],
  ['',['杭州西湖半日游','plan',{city:'杭州',has:'westlake'}]],
  ['',['先在北京看展，再去上海，计划四天','plan',{cities:['北京','上海'],days:4}]]
 ],
 工具故障:[
  ['',['三亚有哪些不太吵的公园','lookup',{city:'三亚'}]],
  ['北京',['紫竹院今天的实时人流是多少','details',{phrase:'实时'}]],
  ['上海',['上海博物馆今天几点关门？','details',{phrase:'核对|当日|确认'}]],
  ['北京',['北邮西土城校区怎么去国家图书馆','travel',{has:'library'}]],
  ['成都',['想看看浣花溪公园的照片','notice photo']],
  ['北京',['亮马河','details'],['请代问当地文旅开门时间','agency']],
  ['',['想去长沙和成都，给我排三天','lookup',{city:'长沙'}]]
 ]
}
