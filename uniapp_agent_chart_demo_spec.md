# uni-app（Vue 3）类 Gemini 对话流多形态交互与图表下钻 Demo 搭建文档

> **文档用途**：面向 AI IDE 编程助手的工程实施规格说明。严格按本文档的技术栈、目录结构、数据协议与实现方法生成可独立运行的 Demo 项目（后端未就绪阶段由前端完整模拟 Agent 对话体验）。

## 1. 项目目标与演示范围

构建一个基于 **uni-app + Vue 3** 的移动端 App Demo（同时支持 H5 调试预览），整体采用**类 Gemini 的全屏 AI 对话框交互形态**，在前端独立模拟真实 Agent 跑通以下核心闭环：

1. **类 Gemini 对话体验与本地模拟 Agent**：支持用户自由输入或点击快捷提问；前端通过本地关键词意图路由模拟 Agent 思考态（Loading 动效）与 Markdown 流式打字机输出，文本输出完成后平滑挂载图表或地图卡片。
2. **多形态消息流渲染**：单条回复支持混排 Markdown 文本、横向可滚动 Markdown 表格、交互式柱状图、多条曲线折线图以及**内嵌静态地图预览卡片**。
3. **图表原地点击下钻**：针对大类汇总柱状图，点击柱子可在当前图表卡片内部原地切换为下级明细图表，支持顶部面包屑返回与层级缓存；同时提供“追问解读”快捷入口。
4. **内嵌静态地图与外部导航唤起**：回答框内直接嵌入静态地图预览卡片（零原生 `<map>` 层级遮挡与手势冲突）；点击卡片任意区域即触发外部地图探测——优先唤起高德地图，未安装时弹窗选择本机其他地图应用，均未安装时降级为网页地图。
5. **时间锚定与一键切换真实后端**：支持配置全局历史时间锚点（`anchorTime`）透传给所有请求；所有 Mock 数据与未来真实后端共用同一套 JSON 协议，联调时通过单一开关切换。

## 2. 技术栈与依赖选型

| 维度 | 选型方案 | 说明 |
| :--- | :--- | :--- |
| **前端框架** | `uni-app` + `Vue 3`（`<script setup>` + Vite） | 统一使用 Composition API，避免混用 Options API |
| **目标平台** | App 端（Android / iOS，App-Vue）为主，兼容 H5 调试 | 涉及原生地图探测时使用 `#ifdef APP-PLUS` 条件编译 |
| **图表引擎** | `echarts`（5.x）+ `lime-echart`（或 `uni-echarts`） | **禁止手写 `renderjs`**，跨端渲染与事件通信完全交由成熟封装组件处理 |
| **Markdown 渲染** | `mp-html`（或 `markdown-it` + 富文本组件） | 支持标题、列表、加粗及表格渲染，为表格外层提供横向滚动容器；预留 Markdown 混合解析扩展口 |
| **内嵌地图展示** | 静态地图预览图 + 自定义定位标记层（非原生 `<map>`） | 规避 App 端原生 `<map>` 在滚动对话流中的层级穿透、手势冲突与内存暴涨问题 |
| **状态管理** | Vue 3 Composable（或轻量 `Pinia`） | 下钻状态机、流式打字机与对话状态均抽离为独立 Composable |
| **数据服务** | 统一 API Service 层 + 本地 Mock Agent 开关（`USE_MOCK`） | Mock 意图路由与真实接口共享 JSON 协议，联调时一键切换 |

## 3. 建议目录结构

```text
src/
├── static/
│   └── images/
│       └── map-preview-sample-v2.png # 静态地图预览底图样例（高德静态图 API 真实出图，中心自带定位针）
├── pages/
│   └── chat/
│       └── index.vue                   # 类 Gemini 对话主页面（消息流、底部输入框、快捷提问、锚定时间配置）
├── components/
│   ├── chat/
│   │   ├── MessageItem.vue             # 单条消息容器（思考态、流式 Markdown、按 blocks 顺序分发渲染）
│   │   ├── MarkdownBlock.vue           # Markdown 文本与可横向滚动表格渲染组件
│   │   ├── EmbeddedMapCard.vue         # 回答框内嵌静态地图预览卡片（底图 + 定位大头针 + 地址栏，点击拉起导航）
│   │   └── ActionChips.vue             # 快捷追问/演示建议胶囊按钮组
│   └── chart/
│       ├── DrillChartCard.vue          # 带面包屑、顶部数值摘要栏、下钻加载态的图表卡片容器
│       └── EChartWrapper.vue           # ECharts 适配层（封装 lime-echart / uni-echarts 初始化与点击事件）
├── composables/
│   ├── useChartDrillDown.js            # 图表下钻状态机（层级栈、前端缓存、叶子节点拦截、防连点）
│   └── useTypewriterStream.js          # 本地流式打字机控制器（模拟 Agent 逐字输出与完成后触发卡片渲染）
├── services/
│   └── agentService.js                 # 对话请求、本地关键词意图路由与图表下钻明细服务（含 USE_MOCK 与 anchorTime）
├── mock/
│   └── demoData.js                     # 历史订单汇总/多级明细、多折线趋势、站点坐标与静态地图 Mock 数据
└── utils/
    ├── coordTransform.js               # 坐标系转换工具（WGS-84 / GCJ-02 / BD-09 互转）
    ├── mapLauncher.js                  # 外部地图探测、高德优先唤起、ActionSheet 降级与网页兜底
    └── markdownParser.js               # 兼容解析工具（预留从单段 MD 中提取 chart-json 块或强约束表格的能力）
```

## 4. 前后端混合消息流协议（JSON 契约）

### 4.1 Agent 对话响应结构

单条 Agent 回复由有序 `blocks` 数组组成，前端按 `type` 依次渲染。后端仅下发业务语义数据，**不下发具体图表样式配置**。

```json
{
  "messageId": "msg_20260101_001",
  "role": "assistant",
  "anchorTime": "2025-12-31 23:59:59",
  "blocks": [
    {
      "type": "markdown",
      "content": "### 历史订单大类汇总\n以下为截至锚定时间的各业务大类订单统计：\n\n| 大类名称 | 订单量 | 占比 |\n| --- | --- | --- |\n| 类别A | 1280 | 45.2% |\n| 类别B | 960 | 33.9% |"
    },
    {
      "type": "chart",
      "chartId": "chart_order_summary_01",
      "chartType": "bar",
      "title": "各业务大类订单量分布",
      "unit": "单",
      "level": 0,
      "drillable": true,
      "xAxis": ["类别A", "类别B", "类别C"],
      "series": [
        {
          "name": "订单量",
          "data": [
            { "id": "cat_a", "name": "类别A", "value": 1280, "hasChildren": true },
            { "id": "cat_b", "name": "类别B", "value": 960, "hasChildren": true },
            { "id": "cat_c", "name": "类别C", "value": 590, "hasChildren": false }
          ]
        }
      ]
    },
    {
      "type": "location",
      "siteId": "site_001",
      "name": "核心运营站点 A",
      "address": "示例市示例区示例路 100 号",
      "lat": 31.230416,
      "lng": 121.473701,
      "coordType": "GCJ-02",
      "staticMapUrl": ""
    },
    {
      "type": "actions",
      "items": [
        { "label": "查看近7日多维度趋势", "prompt": "展示近7日各渠道订单变化曲线" },
        { "label": "导航到运营站点", "prompt": "查看核心运营站点位置并导航" }
      ]
    }
  ]
}
```

> **后端单段 Markdown 兼容预留**：若后续真实后端仅返回单段 Markdown 字符串，前端可通过 `utils/markdownParser.js` 统一预处理——优先提取约定好的自定义代码块（如 ```` ```chart-json ... ``` ````）转为 `chart` block，其余文本保留为 `markdown` block，确保渲染层零改动。

### 4.2 图表下钻明细接口契约

下钻请求直接调用业务明细接口（不经过大模型推理），确保毫秒级响应：

* **请求参数**：
  * `chartId`: 当前图表唯一标识
  * `parentId`: 被点击的大类 / 子类 `id`
  * `targetLevel`: 目标层级（如 `1`、`2`）
  * `anchorTime`: 全局透传的历史基准时间
* **响应结构**：与 `blocks` 中 `type: "chart"` 的数据结构保持完全一致，返回下一级的 `title`、`level`、`xAxis`、`series`（叶子节点将 `hasChildren` 设为 `false`）。

### 4.3 多折线图数据契约

`chartType` 为 `"line"`，`series` 支持 3 条及以上数据系列：

```json
{
  "type": "chart",
  "chartId": "chart_trend_01",
  "chartType": "line",
  "title": "多渠道订单趋势对比",
  "unit": "单",
  "level": 0,
  "drillable": false,
  "xAxis": ["12-25", "12-26", "12-27", "12-28", "12-29", "12-30", "12-31"],
  "series": [
    { "name": "渠道一", "data": [120, 135, 128, 160, 175, 190, 210] },
    { "name": "渠道二", "data": [95, 102, 110, 108, 130, 142, 155] },
    { "name": "渠道三", "data": [60, 68, 72, 85, 80, 92, 105] }
  ]
}
```

## 5. 核心模块实现方法

### 5.1 类 Gemini 对话流与本地模拟 Agent

1. **交互布局（`pages/chat/index.vue`）**：
   * 顶部栏：标题 + 可折叠/弹窗配置的“演示基准时间（`anchorTime`）”标签。
   * 中部消息流（`scroll-view`）：空对话时展示欢迎语与 3～4 个一键演示提问卡片；有消息后自动滚动至最新回复底部。
   * 底部输入区：固定吸底输入框 + 发送按钮（发送期间禁用连点）。
2. **本地关键词意图路由（`services/agentService.js`）**：
   * `USE_MOCK = true` 时，根据用户输入文本匹配意图并返回对应 Mock 区块组合：
     * 命中“订单 / 汇总 / 柱状图 / 大类” → 返回 Markdown 摘要与表格 + 可 2 级下钻柱状图 + 内嵌静态地图卡片 + 追问胶囊。
     * 命中“趋势 / 折线 / 曲线 / 渠道” → 返回 Markdown 趋势分析 + 3 条曲线的多折线图 + 追问胶囊。
     * 命中“地图 / 位置 / 站点 / 导航 / 在哪” → 返回站点说明文本 + 内嵌静态地图预览卡片。
     * 未命中任何关键词 → 返回友好兜底引导文案 + 全部核心演示场景的快捷提问胶囊，避免演示冷场。
3. **思考态与流式打字机（`composables/useTypewriterStream.js`）**：
   * 发送后立即插入一条 `status: 'thinking'` 的助手占位消息，展示约 `600ms` 的“正在思考与查询数据...”动效。
   * 进入输出阶段后，对 `markdown` 块按 2～4 字符分片定时追加（约 `30ms/帧`），模拟真实大模型流式输出；文本流式完成后，平滑淡入同一条消息中的 `chart`、`location` 与 `actions` 区块。
4. **Markdown 宽表格与长列表性能保护**：
   * `MarkdownBlock.vue` 为 `<table>` 外层统一包裹横向滚动容器（`overflow-x: auto`），单元格不换行，避免窄屏撑破聊天气泡。
   * 对话流中仅对最新 3 条含图表的消息默认挂载活跃 ECharts 实例，更早的历史图表显示“点击加载交互图表”占位卡片，按需激活以防内存暴涨。

### 5.2 图表渲染与原地卡片内下钻

1. **下钻状态机（`composables/useChartDrillDown.js`）**：
   * **层级栈 `drillStack`**：初始化时压入第 0 层汇总数据 `[{ level: 0, title, parentId: null, data }]`。
   * **前端缓存 `cacheMap`**：以 `${parentId}_${targetLevel}_${anchorTime}` 为键缓存已请求过的明细数据，重复下钻或返回再进入时直接命中缓存。
   * **防连点锁 `loading`**：请求下级明细期间锁定点击事件，展示卡片局部 Loading 遮罩，防止连续点击导致栈错乱。
   * **核心方法**：
     * `drillDown(clickedItem)`：校验 `clickedItem.hasChildren`；若为 `false`（叶子节点），仅更新选中高亮与顶部数值提示，不发起下钻；若为 `true`，查询缓存或调用 `agentService.getChartDrillDownDetail`（Mock 模拟 `250ms` 延迟），成功后 `push` 新层级到 `drillStack`。
     * `jumpToLevel(index)`：点击顶部面包屑某一项时，截断 `drillStack` 至 `index + 1`，即时恢复对应层级视图。
     * `goBack()`：快捷返回上一级（当 `drillStack.length > 1` 时出栈）。
2. **ECharts 适配与移动端交互优化（`EChartWrapper.vue` & `DrillChartCard.vue`）**：
   * **点击事件桥接**：在 `EChartWrapper` 内部监听 ECharts `click` 事件，将 `params.dataIndex` 映射回当前层级 `series[0].data[dataIndex]` 原始业务对象并向上 `emit('item-click', item)`。
   * **柱状图视觉反馈**：对 `hasChildren: true` 的图表在副标题或角标提示“点击柱体查看明细”。
   * **多折线图窄屏适配**：
     * 在 `DrillChartCard` 顶部设置**固定数值摘要栏**，用户点击折线图任意 X 轴节点时，将各系列名称与数值平铺展示在顶部摘要栏，避免移动端原生 Tooltip 被手指遮挡。
     * 开启 ECharts 图例点击切换（单条曲线显隐），当 X 轴类目超过 6 个时启用内置滑动缩放（`dataZoom` type `'inside'`）。
   * **追问式下钻入口**：在图表卡片底部提供“让 Agent 解读当前数据”按钮，点击后将当前层级标题、选中项名称及 `anchorTime` 拼装为自然语言追问，触发新一轮对话。

### 5.3 内嵌静态地图预览卡片与外部地图唤起

1. **静态地图预览卡片实现（`components/chat/EmbeddedMapCard.vue`）**：
   * **禁止使用原生 `<map>`**：卡片完全由普通视图组件（`<view>` + `<image>`）构建，彻底规避滚动卡顿、手势冲突与原生层级穿透遮挡问题。
   * **视觉结构**：
     * **上半区（地图预览区，固定宽高比约 `16:9`）**：优先加载协议中的 `staticMapUrl`（由后端 Agent 调用高德/腾讯静态地图 API 按经纬度实时出图）；若 `staticMapUrl` 为空或加载失败（含离线 Demo 阶段），自动回退展示本地底图样例 `static/images/map-preview-sample-v2.png`。定位大头针只在当前底图里没有钉时叠加（后端图用 `markerInImage` 声明，本地样例图自带官方针），站点名称悬浮标签始终展示。
     * **下半区（站点信息与引导栏）**：左侧展示站点名称与详细地址（超长省略），右侧展示醒目的“去导航”图标与箭头提示。
   * **交互热区**：**上半区地图预览区整块为单一点击热区**，点击等价于「查看位置」（`mapLauncher.openExternalMap(location, 'view')`），并附 `hover-class` 按压反馈；下半区「查看位置」/「去导航」两个按钮保留，用于区分两种唤起模式。
2. **坐标系转换（`utils/coordTransform.js`）**：
   * 实现标准 `WGS-84 ↔ GCJ-02 ↔ BD-09` 转换函数。
   * 唤起高德地图、腾讯地图及 Apple Maps 前统一转为 `GCJ-02`；唤起百度地图前统一转为 `BD-09`。
3. **App 端外部地图探测与分级唤起（`utils/mapLauncher.js`）**：
   * **步骤 1（高德优先）**：在 `#ifdef APP-PLUS` 下使用 `plus.runtime.isApplicationExist` 检测高德地图（Android 包名 `com.autonavi.minimap`，iOS Scheme `iosamap://`）。若已安装，直接调用 `plus.runtime.openURL` 唤起高德导航。
   * **步骤 2（探测备选地图）**：若未安装高德地图，依次探测本机是否安装：
     * 百度地图（Android `com.baidu.BaiduMap` / iOS `baidumap://`）
     * 腾讯地图（Android `com.tencent.map` / iOS `qqmap://`）
     * Apple 地图（仅 iOS 平台默认可用）
   * **步骤 3（弹窗选择）**：若探测到至少 1 个备选地图，调用 `uni.showActionSheet` 展示可用地图列表，用户选择后按对应 URI Scheme 与坐标系唤起导航。
   * **步骤 4（网页兜底）**：若所有原生地图均未安装（或处于 `#ifdef H5` 调试环境），降级打开高德/百度网页版地图链接，确保流程不中断。

## 6. AI IDE 分步执行清单

将本文档交给 IDE 中的 AI 助手时，按以下顺序分步生成与验证，避免一次性生成导致跨端配置错乱：

1. **步骤 1：初始化工程与静态资源**
   * 创建 uni-app Vue 3（Vite）项目，安装 `echarts`、`lime-echart`（或 `uni-echarts`）及 `mp-html`（或 Markdown 解析依赖）。
   * 在 `src/static/images/` 下准备静态地图预览占位图；配置 `manifest.json` 中 App 端 iOS `urlschemewhitelist`（`iosamap`、`baidumap`、`qqmap`）与 Android 应用查询声明。
2. **步骤 2：搭建本地 Mock Agent 与服务层**
   * 按第 4 节 JSON 契约完成 `mock/demoData.js`、`composables/useTypewriterStream.js` 与 `services/agentService.js`（实现 `USE_MOCK` 开关、`anchorTime` 自动注入、关键词意图路由及下钻明细模拟接口）。
3. **步骤 3：实现下钻状态机与图表组件**
   * 实现 `composables/useChartDrillDown.js`、`components/chart/EChartWrapper.vue` 与 `components/chart/DrillChartCard.vue`（包含面包屑、返回按钮、顶部数值摘要栏、加载态、叶子节点拦截）。
4. **步骤 4：实现 Markdown、内嵌静态地图卡片与地图唤起工具**
   * 实现 `utils/coordTransform.js`、`utils/mapLauncher.js`、`utils/markdownParser.js`、`components/chat/MarkdownBlock.vue` 与 `components/chat/EmbeddedMapCard.vue`。
5. **步骤 5：组装类 Gemini 对话主页面并自测**
   * 实现 `components/chat/MessageItem.vue`、`components/chat/ActionChips.vue` 与 `pages/chat/index.vue`，先在 H5 端验证完整对话流、流式打字机、柱状图 2 级下钻与地图卡片点击，再打自定义基座在 Android / iOS 真机验证图表渲染与外部地图唤起。

## 7. Demo 验收检查清单

* [ ] **类 Gemini 模拟对话**：输入任意预设关键词或点击快捷胶囊，均可看到思考态 → 流式打字机文本 → 平滑出现图表/地图卡片；输入未命中内容时有友好兜底与快捷引导。
* [ ] **混合消息流**：单条回复可正常混排 Markdown 文本、宽表格（可横向滑动不撑破气泡）、图表卡片与静态地图卡片。
* [ ] **柱状图原地钻取**：点击大类柱子可在当前卡片内平滑切换到明细柱状图，顶部正确显示面包屑路径；点击面包屑任意层级可秒级回退（命中缓存）。
* [ ] **叶子节点与防连点**：点击 `hasChildren: false` 的柱子不触发下钻请求，仅展示数值；请求期间连续点击不会导致面包屑重复入栈。
* [ ] **多折线图可读性**：3 条及以上折线同屏展示时，点击数据点可在顶部固定摘要栏清晰查看各系列数值，且支持图例点击显隐与横向滑动。
* [ ] **内嵌静态地图与外部导航闭环**：消息流内嵌静态地图卡片滑动流畅、无层级遮挡；点击卡片在 App 真机上已安装高德时直接拉起高德，未安装时弹出底部选择框列出其他已安装地图，均未安装时成功打开网页版地图且坐标无明显偏移。
* [ ] **零 `renderjs` 手写依赖**：业务代码中不存在手写 `<script module="..." lang="renderjs">` 桥接逻辑，且切换 `USE_MOCK = false` 即可无缝对接真实后端接口。