# Mock数据结构

<cite>
**本文引用的文件**   
- [demoData.js](file://src/mock/demoData.js)
- [staticMapUrl.js](file://src/utils/staticMapUrl.js)
- [agentService.js](file://src/services/agentService.js)
- [MessageItem.vue](file://src/components/chat/MessageItem.vue)
- [DrillChartCard.vue](file://src/components/chart/DrillChartCard.vue)
- [EmbeddedMapCard.vue](file://src/components/chat/EmbeddedMapCard.vue)
- [index.vue](file://src/pages/chat/index.vue)
- [package.json](file://package.json)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与数据一致性考量](#性能与数据一致性考量)
8. [常见问题排查](#常见问题排查)
9. [结论](#结论)

## 引言
本文聚焦仓库中的“Mock 数据结构”，说明其设计目标、字段契约、下钻模型、Markdown 摘要、站点坐标与静态地图 URL 的组织方式，并解释这些 Mock 数据如何被 Agent 服务层消费、在对话消息流中渲染为图表与地图卡片。文档同时给出架构图、调用时序图和数据流转图，帮助读者在不深入代码细节的情况下理解整体行为。

## 项目结构
Mock 数据集中在 `src/mock/demoData.js`，由 `src/services/agentService.js` 统一导入，再经页面 `src/pages/chat/index.vue` 组装成对话消息；消息内容由 `src/components/chat/MessageItem.vue` 分发渲染到 Markdown、图表和地图卡片等子组件。站点坐标的静态地图 URL 通过 `src/utils/staticMapUrl.js` 的 `buildStaticMapUrl()` 构造，并由 `markerInImage` 标志位告知地图卡片是否把大头针画进图片里。

```mermaid
graph TB
A["src/mock/demoData.js<br/>Mock 数据源"] --> B["src/services/agentService.js<br/>意图路由与协议归一"]
B --> C["src/pages/chat/index.vue<br/>发送消息与消息流管理"]
C --> D["src/components/chat/MessageItem.vue<br/>消息容器与区块分发"]
D --> E["src/components/chart/DrillChartCard.vue<br/>可下钻图表卡片"]
D --> F["src/components/chat/EmbeddedMapCard.vue<br/>内嵌静态地图卡片"]
G["src/utils/staticMapUrl.js<br/>静态地图 URL 构造器"] --> A
```

**图示来源** 
- [demoData.js:1-530](file://src/mock/demoData.js#L1-L530)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [agentService.js:1-289](file://src/services/agentService.js#L1-L289)
- [index.vue:165-206](file://src/pages/chat/index.vue#L165-L206)
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)
- [EmbeddedMapCard.vue:1-248](file://src/components/chat/EmbeddedMapCard.vue#L1-L248)

**章节来源**
- [demoData.js:1-530](file://src/mock/demoData.js#L1-L530)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [agentService.js:1-289](file://src/services/agentService.js#L1-L289)
- [index.vue:165-206](file://src/pages/chat/index.vue#L165-L206)

## 核心组件
- Mock 数据源：定义图表块、下钻明细、趋势折线、站点坐标及 Markdown 摘要文本。
- 静态地图 URL 构造器：按服务商参数生成带钉标记的静态地图 URL，缺失 key 或坐标时返回空串，交由前端回退本地兜底。
- Agent 服务层：关键词意图路由、两种下钻交付模式（异步接口 / 单段 Markdown 内联）、协议归一、兜底响应。
- 消息容器：按 type 分发渲染 Markdown、图表、位置与追问胶囊。
- 图表卡片：支持柱状图下钻、折线图点击摘要、懒加载与层级面包屑。
- 地图卡片：静态地图预览 + 外部导航唤起，依据 `markerInImage` 决定是否叠加 CSS 大头针。

**章节来源**
- [demoData.js:1-530](file://src/mock/demoData.js#L1-L530)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [agentService.js:1-289](file://src/services/agentService.js#L1-L289)
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)
- [EmbeddedMapCard.vue:1-248](file://src/components/chat/EmbeddedMapCard.vue#L1-L248)

## 架构总览
Mock 数据通过 Agent 服务层转换为标准 blocks 或内联 Markdown，再由页面注入锚定时间后进入消息流，最终由 MessageItem 分发到各展示组件。站点坐标在导出前调用 `buildStaticMapUrl()` 生成 `staticMapUrl`，并把 `markerInImage` 置为真值，使地图卡片知道钉已包含在图片中，不再重复叠加。

```mermaid
sequenceDiagram
participant U as "用户"
participant P as "pages/chat/index.vue"
participant S as "services/agentService.js"
participant M as "mock/demoData.js"
participant G as "utils/staticMapUrl.js"
participant V as "components/chat/MessageItem.vue"
participant C as "components/chart/DrillChartCard.vue"
participant L as "components/chat/EmbeddedMapCard.vue"
U->>P : 输入问题
P->>S : sendChatMessage({text, anchorTime})
S->>M : 读取订单/大区/趋势/站点等 Mock 数据
M->>G : buildStaticMapUrl(站点坐标, 出图参数)
G-->>M : staticMapUrl 或空串
M-->>S : siteList 含 staticMapUrl 与 markerInImage
S-->>P : {messageId, role, anchorTime, blocks}
P->>V : 插入 assistant 占位并追加 blocks
V->>C : 渲染 chart block(含 details 或异步下钻)
V->>L : 渲染 location block
C-->>U : 交互下钻/点击摘要
L-->>U : 查看位置/去导航
```

**图示来源** 
- [agentService.js:225-244](file://src/services/agentService.js#L225-L244)
- [demoData.js:439-484](file://src/mock/demoData.js#L439-L484)
- [staticMapUrl.js:71-78](file://src/utils/staticMapUrl.js#L71-L78)
- [index.vue:165-206](file://src/pages/chat/index.vue#L165-L206)
- [MessageItem.vue:40-70](file://src/components/chat/MessageItem.vue#L40-L70)
- [DrillChartCard.vue:100-122](file://src/components/chart/DrillChartCard.vue#L100-L122)
- [EmbeddedMapCard.vue:53-79](file://src/components/chat/EmbeddedMapCard.vue#L53-L79)

## 详细组件分析

### Mock 数据源：demoData.js
- 图表块通用字段
  - type: 'chart'
  - chartId: 图表唯一标识
  - chartType: 'bar' | 'line'
  - title: 标题
  - unit: 单位
  - level: 层级
  - drillable: 是否支持下钻
  - xAxis: 类目轴
  - series: 系列数组，柱状图 data 项含 id/name/value/hasChildren
- 下钻模型
  - 嵌套查找表：parentId -> targetLevel -> 明细 chart block
  - 扁平明细数组：每条带 parentId + level，便于内联协议复用同一份数字
  - 派生查找表：由扁平明细数组 reduce 生成，避免手写两份数据不一致
- 场景数据
  - 订单大类汇总：第 0 层，A/B 类支持下钻
  - 大区三层下钻：华东/华南/华北 可继续下钻至城市/渠道
  - 多渠道趋势：3 条折线，7 天
  - 站点坐标：GCJ-02 坐标系，含 name/address/lat/lng/staticMapUrl/markerInImage
- Markdown 摘要
  - 订单汇总、大区下钻、趋势分析、站点说明、兜底引导文案

**更新** 站点列表导出前调用 `buildStaticMapUrl()` 生成静态地图 URL，并通过 `markerInImage: !!staticMapUrl` 同步指示图片是否包含大头针；当 key 未开启 WebServiceAPI 或坐标缺失时，URL 为空且 `markerInImage` 为假，卡片自动走本地兜底。当前演示默认使用高德 `AMAP_KEY`，因为腾讯静态图日配额仅允许一次成功调用，第二次起返回 status 121 的 JSON 而非图片，会导致 `<image>` 触发 `@error` 回退本地占位图；切换高德后，“协议含 marker 的图片”分支可以稳定走通，本地回退图也改用真实高德出图样例，保证两条分支视觉一致。

```mermaid
flowchart TD
Start(["导出入口"]) --> Order["orderSummaryChart<br/>第0层汇总"]
Start --> Region["regionSummaryChart<br/>大区第0层"]
Start --> Trend["trendChart<br/>多折线趋势"]
Start --> Site["siteList<br/>站点坐标(GCJ-02)"]
Order --> DetailMap["drillDownDetailMap<br/>parentId->level->明细"]
Region --> Flat["regionDrillDetails<br/>扁平明细数组"]
Flat --> MapGen["regionDrillDetailMap<br/>reduce 派生查找表"]
DetailMap --> Inline["flattenDetailMap()<br/>摊平为内联明细"]
Inline --> Payload["buildMarkdownPayload()<br/>内联协议"]
Site --> UrlGen["buildStaticMapUrl()<br/>生成 staticMapUrl"]
UrlGen --> Flag["markerInImage = !!staticMapUrl"]
```

**图示来源** 
- [demoData.js:11-31](file://src/mock/demoData.js#L11-L31)
- [demoData.js:33-163](file://src/mock/demoData.js#L33-L163)
- [demoData.js:177-201](file://src/mock/demoData.js#L177-L201)
- [demoData.js:203-382](file://src/mock/demoData.js#L203-L382)
- [demoData.js:384-392](file://src/mock/demoData.js#L384-L392)
- [demoData.js:394-409](file://src/mock/demoData.js#L394-L409)
- [demoData.js:411-421](file://src/mock/demoData.js#L411-L421)
- [demoData.js:423-437](file://src/mock/demoData.js#L423-L437)
- [demoData.js:439-484](file://src/mock/demoData.js#L439-L484)

**章节来源**
- [demoData.js:1-530](file://src/mock/demoData.js#L1-L530)

### 静态地图 URL 构造器：staticMapUrl.js
- 提供 `buildStaticMapUrl(loc, opt)`，按 `provider` 选择腾讯或高德静态图构建逻辑。
- 校验 key、坐标与服务商构建函数，任一缺失返回空串，由调用方决定兜底策略。
- 传入坐标会先经 `transformCoord()` 转换为目标服务商要求的坐标系，默认 GCJ-02。
- 腾讯与高德均支持 `zoom`、`width`、`height`、`scale` 与 markers 参数。

**更新** 该函数是 Mock 站点数据生成 `staticMapUrl` 的唯一入口，确保 Mock 与未来后端下发的 URL 规则一致；当权限不足返回空串时，`markerInImage` 为假，地图卡片不叠加 CSS 大头针。当前演示默认 provider 为 `amap`，key 来自 `mapLauncher.js` 导出的 `AMAP_KEY`，以规避腾讯静态图日配额限制带来的非图片响应。

**章节来源**
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)

### Agent 服务层：agentService.js
- 意图路由
  - 站点B特指、地图/位置/站点/导航、趋势/折线/曲线/渠道、大区/区域/省份、订单/汇总/柱状/大类/占比/分布/统计
  - 未命中返回兜底引导与全部演示入口
- 下钻交付模式
  - DRILL_MODE = 'inline'：把主图块与全部明细块内联进单段 Markdown，normalizeBlocks 归并出 chart.details，视图层自动切换同步状态机
  - DRILL_MODE = 'async'：标准 blocks 协议 + getChartDrillDownDetail 明细接口，点哪层查哪层
- 协议归一
  - normalizeBlocks 统一处理数组或单段 Markdown
  - buildResponseBlocks 追加追问胶囊
- 下钻接口
  - detailRegistry 合并两类明细表
  - getChartDrillDownDetail 模拟延迟并返回下一级 chart block，无明细时返回空结构

```mermaid
flowchart TD
Input["用户输入 text"] --> Route["routeIntent(text)"]
Route --> |站点B| SiteB["返回站点B location + markdown"]
Route --> |地图/位置/站点/导航| Site["返回站点A location + markdown"]
Route --> |趋势/折线/曲线/渠道| Trend["返回 trendChart + markdown"]
Route --> |大区/区域/省份| Region{"DRILL_MODE ?"}
Region --> |inline| RegionInline["buildMarkdownPayload(regionSummaryChart,...details)"]
Region --> |async| RegionAsync["返回 regionSummaryChart + markdown"]
Route --> |订单/汇总/柱状/大类| Order{"DRILL_MODE ?"}
Order --> |inline| OrderInline["buildMarkdownPayload(orderSummaryChart,...details) + location"]
Order --> |async| OrderAsync["返回 orderSummaryChart + markdown + location"]
Route --> |未命中| Fallback["fallbackMarkdown + fallbackActions"]
```

**图示来源** 
- [agentService.js:131-204](file://src/services/agentService.js#L131-L204)
- [agentService.js:210-216](file://src/services/agentService.js#L210-L216)
- [agentService.js:225-244](file://src/services/agentService.js#L225-L244)
- [agentService.js:250-288](file://src/services/agentService.js#L250-L288)

**章节来源**
- [agentService.js:1-289](file://src/services/agentService.js#L1-L289)

### 消息容器：MessageItem.vue
- 用户消息右侧气泡，助手消息左侧头像与内容区
- 思考态动效与停止按钮
- 按 blocks.type 分发渲染：markdown、chart、location、actions
- 非 App 端启用区块淡入过渡动画

**章节来源**
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)

### 图表卡片：DrillChartCard.vue
- 下钻状态机选型依据是数据形态：
  - 若 chart block 自带 details → 同步版 useChartDrillDown.inline
  - 否则 → 异步版 useChartDrillDown
- 柱状图：点击柱体触发下钻，叶子节点拦截；颜色区分 hasChildren
- 折线图：点击数据点显示顶部摘要栏，避免移动端 Tooltip 遮挡
- 懒加载：仅最新几条消息默认活跃，其余显示“点击加载交互图表”
- 面包屑与回退：支持多级回退与跳转
- 追问解读：拼装 prompt 触发新一轮对话

```mermaid
classDiagram
class DrillChartCard {
+chart Object
+anchorTime String
+active Boolean
+isInlineDrill Boolean
+drillStack Array
+loading Boolean
+selectedItem Object
+echartsOption Object
+handleItemClick(params) void
+handleAsk() void
}
class UseChartDrillDown {
+drillDown(item) void
+jumpToLevel(index) void
+goBack() void
}
class UseChartDrillDownInline {
+drillDown(item) void
+jumpToLevel(index) void
+goBack() void
}
DrillChartCard --> UseChartDrillDown : "异步模式"
DrillChartCard --> UseChartDrillDownInline : "内联模式"
```

**图示来源** 
- [DrillChartCard.vue:100-122](file://src/components/chart/DrillChartCard.vue#L100-L122)
- [DrillChartCard.vue:149-230](file://src/components/chart/DrillChartCard.vue#L149-L230)
- [DrillChartCard.vue:250-279](file://src/components/chart/DrillChartCard.vue#L250-L279)

**章节来源**
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)

### 地图卡片：EmbeddedMapCard.vue
- 使用 image + CSS 定位大头针，规避原生 map 的层级穿透与手势冲突
- 当 `staticMapUrl` 为空或加载失败时回退本地路网底图
- “查看位置”与“去导航”分别唤起外部地图应用的不同页面
- `markerInImage` 为真时不再叠加 CSS 大头针，避免双钉

**更新** 地图卡片现在依据 `markerInImage` 判断是否叠加 CSS 大头针；当 Mock 生成的 `staticMapUrl` 有效时，钉已在图片中，卡片只负责展示与导航。由于当前 Mock 默认使用高德 key，出图成功与回退两条分支都基于高德出图，视觉上保持一致。

**章节来源**
- [EmbeddedMapCard.vue:1-248](file://src/components/chat/EmbeddedMapCard.vue#L1-L248)

## 依赖关系分析
- demoData.js 提供所有 Mock 数据与 Markdown 摘要，并在导出站点列表时调用 `buildStaticMapUrl()` 生成 `staticMapUrl` 与 `markerInImage`。
- staticMapUrl.js 提供静态地图 URL 构造能力，供 Mock 与未来后端对齐 URL 口径。
- agentService.js 导入 demoData.js，负责意图路由、协议归一与下钻接口。
- index.vue 调用 agentService.js，注入 anchorTime 并维护消息流。
- MessageItem.vue 消费 blocks，分发到 DrillChartCard.vue 与 EmbeddedMapCard.vue。
- package.json 声明 uni-app、ECharts、Markdown 解析等运行时依赖。

```mermaid
graph LR
D["demoData.js"] --> S["agentService.js"]
G["staticMapUrl.js"] --> D
S --> P["pages/chat/index.vue"]
P --> M["MessageItem.vue"]
M --> C["DrillChartCard.vue"]
M --> L["EmbeddedMapCard.vue"]
Pkg["package.json"] --> P
```

**图示来源** 
- [demoData.js:1-530](file://src/mock/demoData.js#L1-L530)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [agentService.js:1-289](file://src/services/agentService.js#L1-L289)
- [index.vue:165-206](file://src/pages/chat/index.vue#L165-L206)
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)
- [EmbeddedMapCard.vue:1-248](file://src/components/chat/EmbeddedMapCard.vue#L1-L248)
- [package.json:40-63](file://package.json#L40-L63)

**章节来源**
- [package.json:1-76](file://package.json#L1-L76)

## 性能与数据一致性考量
- 下钻数据一致性
  - 订单大类与大区场景共用同一份 demoData.js 数据，内联模式通过 flattenDetailMap 与 reduce 派生查找表，避免手写两份导致子柱之和与父柱不一致
- 首屏最小化
  - 内联模式一次性下发三层明细，适合演示对比；异步模式按需查询，首屏更小
- 图表实例复用
  - App 端固定 hostKey 复用 ECharts 实例，减少重建开销；H5/小程序按层级重建以兼容不同平台实现
- 内存保护
  - 对话流中仅对最新 3 条含图表的消息默认挂载活跃实例，历史图表按需激活
- 静态地图 URL 与标记一致性
  - `staticMapUrl` 由 `buildStaticMapUrl()` 集中生成，`markerInImage` 与其布尔值严格同步，避免前端重复叠加大头针；key 缺失或权限不足时返回空串，卡片自动回退本地底图，不影响可用性。当前演示默认 provider 为 `amap`，key 来自 `mapLauncher.js` 的 `AMAP_KEY`，以避免腾讯静态图日配额限制导致的非图片响应。

[本节为通用指导，不直接分析具体文件]

## 常见问题排查
- 日期锚点超出范围
  - 页面校验 anchorDate 是否在 dataDateRange.start 与 end 之间，超出则提示演示数据覆盖区间
- 图表点击无反应
  - 检查 chartType 是否为 bar；柱状图需 hasChildren 才允许下钻；折线图点击仅显示摘要
- 内联与异步模式差异
  - 确认 DRILL_MODE 设置；内联模式下 chart block 应包含 details，否则走异步接口
- 地图图片加载失败
  - 回退到本地静态底图，检查 `staticMapUrl` 与 onImgError 逻辑
- 出现双钉或钉未显示
  - 确认 `markerInImage` 与 URL 中 markers 参数保持一致；若 URL 为空，`markerInImage` 应为假，卡片才会叠加 CSS 大头针
- 腾讯静态图返回 JSON 而非图片
  - 若 provider 仍为 tencent 且当日配额耗尽，会收到 status 121 的 JSON，此时 `<image>` 触发 `@error` 回退本地占位图；建议把 `STATIC_MAP_OPT.provider` 改为 `amap`，并使用 `mapLauncher.js` 导出的 `AMAP_KEY`，以保证“协议含 marker 的图片”分支稳定走通。

**章节来源**
- [index.vue:165-174](file://src/pages/chat/index.vue#L165-L174)
- [DrillChartCard.vue:100-122](file://src/components/chart/DrillChartCard.vue#L100-L122)
- [EmbeddedMapCard.vue:58-79](file://src/components/chat/EmbeddedMapCard.vue#L58-L79)
- [demoData.js:439-484](file://src/mock/demoData.js#L439-L484)
- [staticMapUrl.js:71-78](file://src/utils/staticMapUrl.js#L71-L78)

## 结论
该项目的 Mock 数据结构围绕“图表块 + 下钻明细 + Markdown 摘要 + 站点坐标 + 静态地图 URL”展开，既满足当前演示需求，又与未来真实后端共享同一套 JSON 协议。Agent 服务层通过关键词意图路由与两种下钻交付模式，将 Mock 数据无缝接入对话消息流；前端组件按 type 分发渲染，兼顾交互体验与性能。站点坐标通过 `buildStaticMapUrl()` 生成 `staticMapUrl`，并用 `markerInImage` 明确指示图片是否包含大头针，从而保证 Mock 与真实链路在“有图/无图”两条分支上都能正确表现。当前演示默认使用高德 `AMAP_KEY`，规避腾讯静态图日配额限制带来的非图片响应，使“协议含 marker 的图片”分支和本地回退分支都能在 Demo 中稳定跑通。通过扁平明细数组与派生查找表的设计，保证了父子数据的一致性，降低了维护成本。