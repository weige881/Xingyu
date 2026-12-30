# 行遇数据与许可

截至 2026-12-31。供本课程项目复核。正式分发前按每项权属复核，未经许可的外部资料不要整站转载。

1. 北京 38 处地点的课堂资料、已核验链接、历史口碑快照和站序来自项目组提供的行遇 [2.2.1](https://github.com/weige881/WhereToTravel/tree/89ca8d20129ad83c4f4ac03df61231b51cccb2d0/data)。沿用原对象边界，改写了数据结构。快照仅作历史参考。河段的邻近资料不冒充其独立评分。地点与站点坐标用于底图参考，非入口实测。公开复用需核对原项目许可。
2. 成都、上海原有 66 个要素的位置与类别通过 OpenStreetMap Overpass 核对，按实地对象分配独立 ID。12 月 31 日另增北京 7 处、成都 3 处、上海 5 处，结合 OpenStreetMap 的 Nominatim 检索结果与场馆、城市和遗产资料逐条核对。故宫以午门为入院参考点，两处长城分开。排除同名公交站、火车站和异区店铺。描述、建议逗留时长、预算与时段为本项目编辑建议。逐项来源在 [地点目录](../data/catalog.json) 的 refs，坐标独立放在 [geo.json](../data/geo.json)。[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，地理部分按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 共享。另有九座城市的基础参考。第三次扩充在其余 29 座城市添加 94 处地点，核对 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) 的 P625 坐标声明（结构化数据 CC0）和 OpenStreetMap 的位置要素，逐点保留来源链接。涉及更名的场馆另附现用名、旧称和必要提示。位置只作参考，建议时段与建议停留不代表实际开放时间。未核实的费用留空。
3. 离线地图由 [OpenFreeMap](https://openfreemap.org/) 的 [OpenMapTiles](https://openmaptiles.org/) 矢量数据绘制，© OpenStreetMap contributors。数据使用 ODbL。北京底图沿用项目组绘制版本，其他底图按范围重新制图和压缩。屏幕上的虚线为站序示意，地图以外的范围使用路线示意。在线高德结果与离线参考分开，在线服务遵守供应商条款。
4. [城市检索索引](../data/cities.json) 整理自 [Administrative-divisions-of-China](https://github.com/modood/Administrative-divisions-of-China) 的 cities、provinces、areas，补充部分目的地。附 [原许可](city-LICENSE.txt)。索引只用于查找旅行目的地，不作为法定区划名录。
5. [照片逐张署名与授权](../data/credits.json) 按网络资源同名文件标识，含原始标题、摄影者、Commons 页面和许可链接。作品作了转码、缩放和响应式裁切，衍生图沿用各自许可。CC BY-SA 图片单独以相同条款提供。部分照片仅展示城市或园区环境，不能作为具体入口的证明。没有实拍图时采用注明的自绘示意。
6. 字体为 Noto Sans SC 和 Noto Serif SC 子集，分别附 [Sans 许可](OFL-sans.txt) 和 [Serif 许可](OFL-serif.txt)。图标采用 [Lucide](https://lucide.dev/)。
7. C 仓新实现对话、路线与页面。A 仓用于核对设计取舍。此前的规格文件、历史助手规则、账号、数据库、凭据和批量交接文本均不迁入。
