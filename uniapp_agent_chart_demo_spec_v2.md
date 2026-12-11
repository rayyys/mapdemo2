# uni-app（Vue 3）类 Gemini 对话流多形态交互与图表下钻 Demo 工程实施规格说明 v2

> **文档用途**：面向 AI IDE 编程助手的工程实施规格说明，**以当前仓库 `d:\26dtf\mapdemo2` 的实际实现为准**（源码 + `git log` 逐提交核验）。后续迭代、回归验收、对接真实后端，一律以本文档为权威约束。
>
> **与 v1（`uniapp_agent_chart_demo_spec.md`）的关系**：v1 是后端未就绪阶段的**预想规格**，其中「图表跨端方案」与「地图唤起流程」两条在真机验证中被证伪并重做，v2 记录**已落地的事实实现**。v1 的目录结构与 JSON 协议主干仍有效，本文档只做增量替换。差异汇总见第 0 节。

## 0. 与 v1 的结论性差异（先读这一节）

| # | v1 的要求 | 当前实现 | 为什么变 | 证据（提交） |
| :-- | :-- | :-- | :-- | :-- |
| 1 | §2 / §7 明确「**禁止手写 `renderjs`**」，跨端渲染与事件通信全交给 `lime-echart` / `uni-echarts` | App 端**必须手写 renderjs** 直渲染 echarts；`uni-echarts` 仅用于 H5/小程序通道（双通道并存） | App 端逻辑层的 `uni.createCanvasContext` 是「指令缓冲」模式，echarts 从不调 `ctx.draw()`，canvas 路径下图表区域永久空白 | `246f2cb` |
| 2 | §5.2 「`EChartWrapper` 内部监听 echarts `click` 直接 `emit`」 | App 端点击**不能**依赖 `$ownerInstance.callMethod`（生产包被逻辑层静默丢弃），改为 **`plus.storage` 信箱 + 逻辑层轮询**，新增 `utils/clickMailbox.js` | 逻辑层 `onWxsInvokeCallMethod` 依赖 `node.__vueParentComponent`（Vue 仅 dev 构建写入），且 `script setup` 编译为 inline 模式后方法不经 `instance.proxy` 暴露，`defineExpose` 无效 | `37f37c0`→`87ad6e8`→`96b810c` |
| 3 | §4 只定义一种通道：标准 `blocks` 数组 + §4.2 异步下钻明细接口 | 新增**通道 B：单段 Markdown 一次性内联**，由 `DRILL_MODE`（默认 `'inline'`）切换；`blocks` 类型新增 `drill-detail` | 演示「后端不给明细接口」的形态，同时验证视图层零改动 | `8231618`、`9722628` |
| 4 | §5.2 下钻状态机只有 `useChartDrillDown.js` 一版 | **两版同构**：异步版 + `useChartDrillDown.inline.js`（同步版），由 `chart.details` 是否非空自动选型 | 交付方式差异不该渗进视图层 | `8231618` |
| 5 | §5.3.1 「**整个卡片作为单一点击热区**」 | 卡片底部改为**「查看位置」/「去导航」两个按钮**；后续把**上半区地图预览区**恢复为单一热区（语义等价「查看位置」），但**整卡仍不是热区**；唤起分 `view` / `navi` 两种模式 | 单一热区无法区分「看在哪」和「怎么走」；把热区局限在地图区既保留「点图就看位置」的直觉，又不抢走两种模式的显式入口 | `8b52505`、`4247f43` |
| 6 | §5.3.3 步骤 1「高德优先，已安装则**直接唤起、跳过弹窗**」 | **无优先短路**：点击当场对全部候选地图探测 → **一律弹 ActionSheet**，末项为平台兜底 | 演示需要让用户主动选应用 | `8fa8181`（明确移除优先逻辑，非回退） |
| 7 | §5.3.3 步骤 4「全部未安装时降级**网页版**」 | App 端 Android 末项改为 **`geo:` URI 交系统地图**（`Intent.createChooser`），H5/非 App 才走网页版（仅高德 `uri.amap.com`，按模式分 `marker` / `navigation`） | `geo:` 只能定位、不能直达导航，属已知语义限制 | `8fa8181`、`8b52505` |
| 8 | 未提及任何地图开发者 key | 腾讯 URI 的 `referer` **必须是 lbs.qq.com 申请的开发者 key**，由 `utils/mapKeys.js` 从 `.env.local` 读取（已配置）；填错表现为「唤起成功但不定位、日志零报错」 | 真机实测踩坑 | `5853ba5` |
| 9 | §5.1.3 打字机「按 2～4 字符分片、约 30ms/帧」 | **固定帧预算** `TARGET_FRAMES = 70` 反推步长；短文本仍 2～4 字/帧观感不变，长文本自动加大步长 | 每帧都触发整篇 Markdown 重解析 + mp-html 节点重建，固定字数步长下总渲染次数是 O(n²) | `09e83ed` |
| 10 | §5.1.3 无中断设计；§5.1.1 顶部栏可配置 `anchorTime` | 思考态新增**「停止思考」按钮**及中断收口；锚点日期 `picker` **处于注释停用状态**，`anchorTime` 恒为默认值 | 演示冷场时可手动终止；锚点若落在演示数据区间外会出现「文案说某日、图表纹丝不动」的自相矛盾 | `48c2a1f`、`58eb567`、`c8b3960` |
| 11 | §5.1.4 表格外层单独包横向滚动容器 | 整段 Markdown 统一包 `scroll-view scroll-x`，靠 `table: width: max-content` 撑出滚动；解析加 **60ms 节流** | mp-html 内部结构不可控，逐表包裹需要改写渲染产物 | `09e83ed` |
| 12 | §7 验收项「零 `renderjs` 手写依赖」 | **该验收项作废**，替换为「App 端渲染/点击链路必须按第 4 节的双通道 + 信箱契约实现」 | 见差异 1、2 | — |

> 结论：**多形态对话、下钻状态机骨架、静态地图卡片不使用原生 `<map>`、活跃图表窗口裁剪、`USE_MOCK` 一键切换**这几条 v1 设计**原样成立**；被推翻的只有「跨端图表不用 renderjs」「高德优先短路」「整卡热区（现仅上半区地图区恢复为热区）」三处。

## 1. 项目目标与演示范围

移动端 App Demo（H5 可调试预览），整体为**类 Gemini 全屏 AI 对话框**形态，前端独立模拟 Agent，跑通以下闭环：

1. **对话体验与本地模拟 Agent**：自由输入或点击快捷提问；思考态（约 600ms，与请求并行）→ Markdown 流式打字机 → 文本完成后其余区块进场；思考/生成期间支持**手动停止**并丢弃迟到响应。
2. **多形态消息流**：单条回复混排 Markdown 文本（含可横向滑动宽表格）、可下钻柱状图、多曲线折线图、内嵌静态地图卡片、快捷追问胶囊。
3. **图表原地点击下钻**：卡片内切换下级图表，面包屑跨级回退 + 层级缓存，叶子节点仅高亮，请求期间局部遮罩防连点。
4. **下钻数据两种交付方式 A/B 对照**：`async`（独立明细接口，点哪层查哪层）与 `inline`（单段 Markdown 全量内联，下钻零请求），**共用同一份 Mock 数字**。
5. **内嵌静态地图 + 外部导航唤起**：零原生 `<map>` 层级冲突；卡片提供「查看位置 / 去导航」两个入口，唤起前全量探测本机地图应用并由用户选择。
6. **时间锚定**：全局 `anchorTime` 透传所有请求；锚点以**提问时刻快照**写入消息，不由响应回填。

## 2. 技术栈与依赖选型（实际锁定版本）

| 维度 | 实际选型 | 关键说明 |
| :-- | :-- | :-- |
| 框架 | `uni-app 3.0`（`@dcloudio/*` = `3.0.0-5030420261029002`）+ `vue ^3.4.21`，全量 `<script setup>` | 状态用 Composition API + 页面内 `ref`，**未引入 Pinia** |
| 构建 | `vite 5.2.8` + `@dcloudio/vite-plugin-uni` + `rollup 4.14.3`（锁定） | `npm run dev:app` / `dev:h5` / `build:app` / `build:h5` 由 uni CLI 驱动 |
| 图表 | `echarts ^5.6.0` + `uni-echarts ^2.5.4` | **H5/小程序走 uni-echarts 组件；App 端走手写 renderjs 直渲染 echarts**（见第 4 节）。`lime-echart` 未采用 |
| Markdown | `markdown-it ^15.0.3` + `mp-html ^2.5.2` | npm 版 mp-html **不含 markdown 插件**，故 markdown-it 预解析为 HTML 后交 mp-html 渲染 |
| 样式 | `sass ^1.108.2` + SCSS + `scoped`，单位 `rpx` | `vite.config.js` 需 `silenceDeprecations: ['legacy-js-api']` 抑制 uni 编译链旧 Sass API 告警 |
| 状态管理 | 三个 Composable：下钻状态机（异步/同步两版）、打字机 | 纯逻辑，不碰 DOM、不碰 echarts option |
| 服务层 | `services/agentService.js` + `USE_MOCK` 开关 + `DRILL_MODE` 开关 | Mock 与真实后端共用协议；协议归一挂在服务层出口 |

### 2.1 必须保留的构建配置

```js
// vite.config.js
import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { UniEcharts } from 'uni-echarts/vite'
export default defineConfig({
  plugins: [uni(), UniEcharts()],
  optimizeDeps: { exclude: ['uni-echarts'] },   // 预构建会破坏跨端 ECharts 实现，必须 exclude
  css: { preprocessorOptions: { scss: { silenceDeprecations: ['legacy-js-api'] } } }
})
```

- uni-echarts 的 npm 用法**必须**显式注入 echarts 实例：`import { provideEcharts } from 'uni-echarts/shared'; provideEcharts(echarts)`（仅 `#ifndef APP-PLUS` 分支）。
- 排查依赖库行为要读 `node_modules/uni-echarts/src`（`package.json` exports 指向 src，条件编译在编译期处理），读 `dist` 无效。
- 产物分层校验路径：App → `dist/build/app`（`app-service.js` 逻辑层 / `app-renderjs.js` 视图层）；H5 → `dist/build/h5`（**不是** `web`）。

## 3. 实际目录结构

```text
src/
├── pages/
│   └── chat/index.vue                    # 唯一注册页面（既是首页也是对话页；navigationStyle: custom）
├── components/
│   ├── chat/
│   │   ├── MessageItem.vue               # 思考态 / 停止按钮 / blocks 顺序分发 / 区块 visible 进场
│   │   ├── MarkdownBlock.vue             # markdown-it 预解析 → mp-html，整段横向滚动 + 60ms 解析节流
│   │   ├── EmbeddedMapCard.vue           # 静态地图卡片（底图 + CSS 大头针）+「查看位置 / 去导航」双按钮
│   │   └── ActionChips.vue               # 快捷追问胶囊
│   └── chart/
│       ├── DrillChartCard.vue            # 面包屑 / 摘要栏 / 加载遮罩 / 占位卡 / 追问入口 / 状态机选型
│       └── EChartWrapper.vue             # 双通道适配层（uni-echarts ↔ App renderjs 直渲染）
├── composables/
│   ├── useChartDrillDown.js              # 下钻状态机 · 异步版（cacheMap + loading 锁 + try/catch）
│   ├── useChartDrillDown.inline.js       # 下钻状态机 · 同步版（v1 未列出，新增）
│   └── useTypewriterStream.js            # 打字机（固定帧预算 TARGET_FRAMES）
├── services/agentService.js              # USE_MOCK / DRILL_MODE / 关键词路由 / 下钻接口 / normalizeBlocks 出口
├── mock/demoData.js                      # 汇总+多级明细、大区三层、趋势折线、站点、文案、dataDateRange
└── utils/
    ├── clickMailbox.js                   # （v1 未列出，新增）App 端视图层→逻辑层 plus.storage 点击信箱
    ├── markdownParser.js                 # 协议层：extractBlocksFromMarkdown / hoistDrillDetails / buildMarkdownPayload / normalizeBlocks
    ├── staticMapUrl.js                   # （v1 未列出，新增）静态地图出图 URL 构造器（`PROVIDERS`: tencent/amap）
    ├── coordTransform.js                 # WGS-84 / GCJ-02 / BD-09 互转
    ├── mapKeys.js                        # （本次新增）地图凭据读取口：`VITE_AMAP_KEY` / `VITE_TENCENT_KEY` ← 项目根 .env.local
    └── mapLauncher.js                    # MAP_APPS 定义 + 全量探测 + ActionSheet + 双模式 URI + 分级兜底

drilldown_inline_md_sample.md             # 单段 Markdown 内联协议的样例 payload（v1 未列出，新增）
```

> `src/pages/index/` 是**空目录**（未使用），不要往这里加页面。项目为**单页工程**，`onBackHome` 不得走 `uni.reLaunch`：H5 端单页工程不创建 vue-router，`uni-h5` 的 `navigate()` 会因 `getApp().$router` 为 `undefined` 抛错 reject（且报错前已执行 `removeAllPages()`，页面没换但 `$page` 被判卸载），必须像现在这样**就地复位**（中断在途流式 → 清空 `messages` → 回欢迎态）。

## 4. App 端运行时分层与图表跨通道架构（v1 缺失章节）

### 4.1 必须理解的分层事实

- App 端由 `app-service.js`（逻辑层，v8，**无 DOM、无 `requestAnimationFrame`、无 `classList`**）与 `app-renderjs.js`（视图层 webview，真实 DOM）两个 bundle 组成。
- 凡依赖浏览器 DOM API 的库能力（echarts/zrender 初始化、canvas 尺寸探测）在逻辑层必然失效，只能放进 renderjs。
- `<transition>` 组件在 App 端同样不可用（CSS 钩子要碰 DOM），所有进场动画必须 `#ifndef APP-PLUS` 包裹（`MessageItem.vue` 的 `block-fade`、`DrillChartCard.vue` 的 `drill-fade`）。

### 4.2 EChartWrapper 双通道

| 端 | 渲染载体 | 初始化 | option 更新 |
| :-- | :-- | :-- | :-- |
| H5 / 小程序 | `<UniEcharts>` 组件（`support-hover="true"` 兼容 PC 鼠标） | 组件内部，`@inited` 后补一次 `setOption` 防竞态 | `:option` + `:update-options="{ notMerge: true }"` |
| App（`APP-PLUS`） | 普通 `<view>` 宿主，renderjs 内 `document.createElement('canvas')` + `echarts.init` | renderjs `tryInit()`，尺寸未就绪时 `50ms × 12` 次轮询重试 | 逻辑层替换 `option` 引用 → `change:option` → `syncSize()` + `setOption(notMerge)` |

renderjs 侧的宿主 id 无法跨层直读，须经属性桥接下发：`:canvas-id-bridge` + `:change:canvas-id-bridge`。

### 4.3 点击回传信箱契约（App 端主通道）

```text
renderjs: echarts.on('click')
  → plus.storage.setItem('uni-echart-click-' + uid, JSON.stringify(payload))   // 先写载荷
  → plus.storage.setItem('uni-echart-click-seq', uid + ':' + ts)               // 再写计数
逻辑层 utils/clickMailbox.js: 模块级单例 setInterval(flush, 70ms)
  → seq 未变化 → 跳过本轮；seq 变化或读不到（空串）→ 逐个消费已注册信箱
  → 消费顺序：先 removeStorageSync 再回调（防回调异常导致重复派发）
DrillChartCard: handleItemClick(params) 按 dataIndex 映射回 series[0].data[idx]
```

不变量（改任一通道都要同步维护）：

1. `KEY_PREFIX` 在 `clickMailbox.js` 与 renderjs 写入侧必须完全一致（`uni-echart-click-`）。
2. **先写载荷、后写 seq**，顺序颠倒会让逻辑层读到「计数变了但数据还没写」。
3. seq 读失败必须退回全量轮询（宁可多几次同步读，不能静默漏点击）。
4. `POLL_INTERVAL = 70ms` 即点击到派发的最大额外延迟；同步 IPC 次数靠 seq 从 ~43/s 压到 ~14/s（3 个活跃实例）。
5. 逻辑层派发口 `dispatchChartClick` 以 **`ts + dataIndex + name` 三重键去重**——dev 构建下官方 `callMethod` 兜底通道可能与信箱同时到达。
6. `subscribeClickMailbox` 在 `onMounted`，`unsubscribeClickMailbox` 在 `onBeforeUnmount`；最后一个订阅者退出才停定时器。
7. 官方 `callMethod` 通道保留为 **dev 兜底**，配套 `:data-owner-uid` + `fixOwnerBridge()` 回写 ownerId；**不可作为生产依赖**。

### 4.4 条件编译差异总表

| 关注点 | App（`APP-PLUS`） | H5 / 小程序 |
| :-- | :-- | :---: |
| 图表渲染 | renderjs 直渲染 echarts | uni-echarts 组件 |
| 点击回传 | plus.storage 信箱（主）+ callMethod（dev 兜底） | 组件 `@click` |
| `chart-host` 的 `:key` | **常量 `'chart-host'`**，复用同一 ECharts 实例，下钻只走 `setOption(notMerge)` | `chart-host-${level}-${parentId}`，按层级重建子树 |
| `<transition>` 进场动画 | 剔除（逻辑层无 DOM 会抛错） | 启用 |
| 外部地图唤起 | `plus.runtime.isApplicationExist` 真实探测 + scheme | 直接网页版兜底 |

> App 端固定 hostKey 的理由：按层级换 key 会让 Vue 卸载整棵 chart-host 子树 → renderjs `beforeUnmount` dispose + 新建 canvas + `tryInit` 轮询，下钻最坏空窗约 600ms。而 `setOption(notMerge)` 本身就不会残留上一级坐标轴，重建属于重复保险。**H5 侧该优化未逐端复验，故分端处理。**

## 5. 前后端混合消息流协议（JSON 契约）

### 5.1 通道 A：标准 blocks 数组（`DRILL_MODE = 'async'`）

与 v1 §4.1 一致，单条回复由有序 `blocks` 组成，`type ∈ {markdown, chart, location, actions}`；后端只下发业务语义数据，**不下发图表样式配置**。响应结构：

```json
{ "messageId": "msg_...", "role": "assistant", "anchorTime": "2025-12-31 23:59:59",
  "blocks": [ { "type": "markdown", "content": "..." }, { "type": "chart", "..." : "..." },
              { "type": "location", "..." : "..." }, { "type": "actions", "items": [] } ] }
```

### 5.2 通道 B：单段 Markdown 一次性内联（`DRILL_MODE = 'inline'`，当前默认）

后端不给明细接口，把**第 0 层汇总图 + 全部下级明细图**一次性内联进一段 Markdown，正文在前、围栏块紧随：

````markdown
### 各大区订单量分布
截至演示基准时间,全国五大区累计下单 **3,600** 单……
（正文 + 可横向滑动的 Markdown 表格）

```chart-json
{ "type": "chart", "role": "chart", "chartId": "chart_region_order_01", "chartType": "bar",
  "title": "各大区订单量分布", "level": 0, "parentId": null, "drillable": true,
  "xAxis": ["华东", "..."], "series": [{ "name": "订单量", "data": [{ "id": "r_east", "hasChildren": true }] }] }
```

```chart-json
{ "type": "chart", "role": "drill-detail", "chartId": "chart_region_order_01",
  "level": 1, "parentId": "r_east", "title": "华东 · 重点城市订单明细", "xAxis": [], "series": [] }
```
````

解析与排布约束：

1. 主图块与明细块**共用 ` ```chart-json ` 围栏**，靠块内 `role` 区分：`role` 缺省或 `"chart"` → 可见图表；`role = "drill-detail"` → 只做下钻预置数据，**不参与渲染**。
2. 明细块靠 `parentId + level` 定位（与异步接口的 `{parentId, targetLevel}` 参数一一对应）。
3. **明细块之间不得插入正文**，否则会被切成多余 markdown 块。
4. `hoistDrillDetails` 把明细块摘出并挂到**前面最近的一个 chart block** 的 `details` 上；明细块出现在任何主图之前则无宿主可挂，**丢弃并 warn**，不影响其余内容。
5. `chart` block 最小可用性校验：必须同时有 `chartType`、数组 `xAxis`、非空数组 `series`，否则整块按原文降级为 markdown 展示（`isValidChartBlock`）。
6. 围栏内 JSON 解析失败 → 降级 markdown 展示原文，**不丢内容**。
7. 一个 markdown 块内可含**多个**围栏块（`extractBlocksFromMarkdown` 全局正则循环），但正则必须用局部 `lastIndex = 0` 重置，禁用不带 `g` 的替代写法。
8. 完整样例见根目录 `drilldown_inline_md_sample.md`。

### 5.3 协议归一统一挂在服务层出口

`normalizeBlocks(payload)` 是唯一的入口收敛点，`sendChatMessage` 的 **Mock 分支与真实后端分支都调用它**，页面永远只认 blocks 数组：

- 入参是字符串 → `hoistDrillDetails(extractBlocksFromMarkdown(text))`
- 入参是数组 → 逐项展开（数组里直接夹裸字符串会被当作 markdown 块并同样展开其内嵌围栏），再 `hoistDrillDetails`
- 其他 → `[]`

因此「标准 blocks + 内联 chart-json」混排也能工作。

### 5.4 下钻明细接口（仅通道 A 使用）

- `GET /api/chart/drill-down`，参数 `chartId`、`parentId`、`targetLevel`、`anchorTime`；响应与 `type:"chart"` block 结构完全一致，叶子节点 `hasChildren = false`。
- Mock 侧固定 `250ms` 延迟；查不到明细时返回**可提示的空结构**（`title: '暂无下级明细'`、空 `xAxis`），前端已按 `hasChildren` 拦叶子，此处只保正确性。
- 对话请求 `POST /api/agent/chat`，Mock 固定 `500ms` 延迟（与页面 600ms 思考态 `Promise.all` 并行）。

### 5.5 运行期注入字段（禁止回写后端 payload）

页面在 blocks 上追加的字段属于前端运行态，`buildMarkdownPayload` 序列化时必须剥掉：`visible`、`active`、`full`、`details`。

| 字段 | 写入方 | 语义 |
| :-- | :-- | :-- |
| `visible` | 页面 `sendMessage` / `finishAssistantMessage` | markdown 立即可见，其余待流式完成后置 true |
| `full` | 页面 | markdown 原始全文，打字机逐帧只改 `content` |
| `active` | 页面 `pruneActiveCharts` / 占位卡点击 | 是否挂载活跃图表实例 |
| `details` | `hoistDrillDetails` | 内联模式下挂到主图 block 的明细数组 |

## 6. 核心模块实现方法

### 6.1 对话主页面 `pages/chat/index.vue`

- 顶部栏自绘（`navigationStyle: custom`），`paddingTop` 取 `uni.getSystemInfoSync().statusBarHeight`（try/catch 兜底 0）；右侧为返回首页入口——有对话则就地复位回欢迎态（`sessionSeq` 递增让在途请求的迟到响应自我丢弃），无对话仅提示不跳转。
- 消息流 `scroll-view scroll-y` + `#chat-bottom` 哨兵锚点；`scrollToBottom()` 必须先清空 `scrollIntoId` 再 `setTimeout(30ms)` 重设，否则重复触发无效。
- `scroll-with-animation` 用**派生值** `scrollAnimated = !messages.some(m => m.status === 'streaming')`：打字期间跟随动画会被 200ms 节流打断而抖动。不要用手动 flag（异常路径忘复位会静默失效）。
- 发送闭环：插入用户消息 → 插入 `status:'thinking'` 助手占位 → `Promise.all([请求, sleep(600)])` → 组装 blocks → 打字机 → `finishAssistantMessage`。
- **push 后必须从响应式数组取代理引用**（`messages.value[messages.value.length - 1]`）再变异，直接改 push 前的原生对象不触发视图更新。
- `anchorTime` 在插入助手占位时写进消息（提问时刻快照），**不消费响应里的 `anchorTime`**。
- 活跃图表窗口：`pruneActiveCharts()` 只让最新 **3 条**含图表的消息 `active = true`，更早的收成占位卡；点占位卡 emit `chart-activate` 单点激活。
- 欢迎态：5 张一键演示卡片 + 当前下钻交付模式文案（`drillModeLabel`，读服务层 `DRILL_MODE`）。
- 锚点日期 `picker` 已实现但**整段注释停用**；启用时只放开模板即可，逻辑无需重写。约束由 `dataDateRange` 给出（起止由 `trendChart.xAxis` 首尾派生，`DATA_YEAR = '2025'`），区间外 toast 拒绝切换。

### 6.2 打字机 `useTypewriterStream.js`

```js
const TARGET_FRAMES = 70                                  // 固定帧数预算
const base = Math.max(2, Math.ceil(fullText.length / TARGET_FRAMES) - 1)
index = Math.min(len, index + base + Math.floor(Math.random() * 3))   // 保留不均匀感
```

- 每帧 `interval = 30ms`，`onChunk(partial)` 返回已输出文本，`onDone` 触发其余区块挂载。
- 总帧数被钉在 ~70，渲染次数有上界；启动前先 `stopTyping()`，`onUnload` 与手动停止都必须调用。

### 6.3 下钻状态机（两版同构）

**选型规则**：看**数据形态**，不看全局开关——`DrillChartCard` 在 setup 里判 `props.chart.details` 是否非空；非空用同步版，否则用异步版。该判定在组件实例生命周期内恒定，切换模式需重新提问产生新消息。

两版**必须保持 API 完全同构**：`drillStack / loading / selectedItem / drillDown / jumpToLevel / goBack`（同步版额外导出 `preloadedCount`，并恒导出 `loading = false`，使模板 loading-mask 无需条件分叉）。

共同不变量：

1. `drillStack` 初始化压入第 0 层 `[{ level: 0, title, parentId: null, data: chartBlock }]`；压栈字段取 `detail.level ?? targetLevel`。
2. 面包屑跳转用 **`slice(0, index + 1)` 一次截断**（支持跨级点击），且必须整体替换 ref 引用才触发重算；`goBack` 仅在栈长 > 1 时 `pop()`。
3. **返回值语义被调用方依赖**：叶子拦截与数据残缺返回 `false`，缓存命中/请求成功返回 `true`。
4. 叶子拦截按 `hasChildren` 在**前端**做（保性能），服务层仍保留空结构兜底（保正确性），**双层防御不可省其一**。
5. 异步版 `loading` 锁必须同时挡在 `drillDown`、`jumpToLevel`、`goBack` **三个入口**，漏任一个即可连点压出重复层级。
6. 缓存键 `${parentId}_${targetLevel}_${anchorTime}`；`cacheMap` 是实例私有原生 `Map`，**无上限、无失效策略**。
7. composable 不碰 DOM、不碰 echarts option、不碰 uni API（仅一句失败 toast）。新增渲染兼容性问题**优先在视图层找修复点**。

> **缓存生命周期陷阱**：`cacheMap` 的生命周期等于**宿主组件实例**生命周期，而非图表实例生命周期。页面把旧图表收成占位卡时只切 `active`，卡片本身不销毁，故 `drillStack` 与 `cacheMap` 均存活。若把 `v-if="active"` 从图表主体提到卡片根节点，实例被销毁、缓存静默丢失，现象是「点占位卡跳回第一层」。接真实后端前需另加 LRU 或在锚点变化时主动失效。

### 6.4 图表卡片与 option 硬约束 `DrillChartCard.vue`

- 卡片头标题/单位 + `level === 0` 时的下钻提示（内联模式额外标注「三层数据已随回答预置,切换零请求」）；面包屑行含返回按钮与 `scroll-x` 横向路径。
- 顶部数值摘要栏 `summaryText`：折线图点击数据点时平铺各系列 `名称 数值+单位`；柱状图点击叶子时显示「已选中……（叶子节点,无下级明细）」。
- 底部「让 Agent 解读当前数据」把 `anchorTime`、当前层级标题、选中项名拼成自然语言 emit `ask`；`drillStack.length > 1` 时**只追加一句固定文案**「当前处于下钻明细层级」——层级数值本身不进 prompt。
- **option 硬约束（App 端踩坑固化，不可回退）**：
  1. **禁止函数型配置**（`formatter`、`itemStyle.color` 回调等）——option 经逻辑层→视图层序列化会被丢弃。柱色改为**逐数据项静态 `itemStyle.color`**：可下钻 `#4C6FFF`，叶子 `#A9C4FF`。
  2. `echarts.init` **必须显式传 `width` / `height` / `devicePixelRatio`**（取宿主 `clientWidth/clientHeight` 与 `window.devicePixelRatio`）。zrender singleCanvas 分支不接管 CSS 尺寸，默认 300×150 + dpr=1 会被拉伸成纵向 ~2 倍、横向 ~1.17 倍变形。
  3. 切层级前先 `syncSize()`（尺寸变化即 `chart.resize`）再 `setOption`，防布局漂移。
  4. **必须顶层 `axisPointer: { show: false }`**：`tooltip.axisPointer.show` 不在可合并字段白名单内（仅 type/snap/lineStyle/shadowStyle/label/animation/z），写在 tooltip 下无效。轴不注册 axisInfo 后 trigger:'axis' 的 tooltip 一并失效，故同时显式 `tooltip: { show: false }`。
  5. 柱状图 `emphasis: { disabled: true }`：zrender 触摸链路只派发 mouseup/click，**不派发 mouseout/globalout**，echarts 收不到 leave，按压高亮会永久残留。
  6. 折线图 `dataZoom: [{ type: 'inside' }]` 仅在 `xAxis.length > 6` 时启用；legend 保持默认点击显隐。

### 6.5 Markdown 渲染 `MarkdownBlock.vue`

- `new MarkdownIt({ html: false, linkify: true, breaks: true })`——禁内联 HTML 防注入。
- 渲染链：markdown-it → HTML 字符串 → `<mp-html :content :tag-style>`；mp-html 引入路径固定为 `mp-html/dist/uni-app/components/mp-html/mp-html.vue`。
- 外层整段包 `<scroll-view scroll-x :show-scrollbar="false">`，配合 `tagStyle.table = 'width: max-content; min-width: 100%'` 与 `th/td: white-space: nowrap` 实现宽表格横滑且不撑破气泡。
- **解析节流 60ms（前缘立即 + 后缘定时器兜底）**：流式期间 content 每 30ms 变一帧，每帧整篇重解析是主要开销；停止增长后最坏 60ms 追平。`onBeforeUnmount` 必须清掉 pending 定时器。

### 6.6 内嵌静态地图卡片与外部唤起

**卡片（`EmbeddedMapCard.vue`）**

- 依旧**禁止原生 `<map>`**，纯 `view` + `image` 构建；上半区固定 16:9（`height: 0; padding-bottom: 56.25%`），`staticMapUrl` 为空或 `@error` 时回退 `/static/images/map-preview-sample-v2.png`（高德静态图真实出图样例，中心自带定位针）；CSS 大头针仅在后端声明图里没有 marker（`markerInImage` 为假）时叠加，站点名标签始终展示。
- 下半区左侧站名/地址（超长省略），右侧**两个按钮**：`handleOpen('view')` 查看位置、`handleOpen('navi')` 去导航。**上半区 `.map-preview` 整块为点击热区，等价于「查看位置」（带 `hover-class` 按压反馈）；整卡仍不是热区。**

**出图链路（`staticMapUrl.js` 的 `buildStaticMapUrl(loc, opt)`）**

- 正式环境这张图由**后端调地图 WebServiceAPI 出图**后把 URL 填进 `location.staticMapUrl`，前端不持有 key；Mock 为了两条分支都能真跑到，在 `demoData.js` 里用同一套规则现拼 URL（`STATIC_MAP_OPT = { provider: 'amap', key: AMAP_KEY, zoom: 14, width: 600, height: 300, scale: 2 }`），再由 `siteList` 映射出 `markerInImage: !!staticMapUrl`。
- `PROVIDERS` 每项声明 `coordType` 与 `build(loc, c, opt)`；出图前先 `transformCoord(loc.lng, loc.lat, loc.coordType || 'GCJ-02', provider.coordType)`。**provider 缺失、`key` 为空串、或 `lng/lat` 为 null 时返回空串**，交由卡片走本地兜底（不抛错）。
- 选型已实测：高德同参数体积只有腾讯的 1/5.2（224KB vs 1.17MB）且连续六次全部出图；腾讯 key 权限已开但**静态图日配额只有 1 次**，第二次起返回 `status 121`（HTTP 200 + JSON，`<image>` 靠 `@error` 感知）→ 回退本地底图。本地兜底底图就是用同一个高德 key 拉下来的真实出图，所以成功/回退两态风格一致。
- 高德两个易错点（踩过坑固化）：`location` 是 **`lng,lat` 顺序**（与腾讯的 `lat,lng` 相反）；`markers` 格式 `size,color,label:lng,lat` 中**冒号不可省**（写成 `mid,,121.47,31.23` 会被拒 `infocode 20003`，`mid,,:lng,lat` 正常出图且针上无字母）。key 必须绑「Web 服务」平台，绑给 JS API/Android/iOS 的 key 调 restapi 报 `10009 USERKEY_PLAT_NOMATCH`。
- 兜底图换图时**必须同步改 `EmbeddedMapCard.vue` 的 `LOCAL_FALLBACK_HAS_MARKER`**（当前 `true`，因为样例图中心自带官方红钉）；否则 CSS 针开关错档，要么双钉要么无定位点。

**唤起流程（`mapLauncher.js` 的 `openExternalMap(location, mode)`）**

1. 校验 `lat/lng` 非空，否则 toast「缺少站点坐标」。
2. App 端：点击当场对 `MAP_APPS` 全量 `plus.runtime.isApplicationExist`（Android 传 `{pname}`，iOS 传 `{action: scheme}`）。iOS 若全部返回 false（白名单未生效），**保守列出全部候选**。
3. `uni.showActionSheet`，列表 = 已安装项 + **平台兜底末项**（iOS：Apple 地图；Android：「用系统地图打开」）。
4. 选中项唤起；末项走兜底（iOS → Apple，Android → `openSystemChooser`）。
5. H5 及其他端：直接 `openWebMap`。

**URI 与坐标系对照（`MAP_APPS` 是唯一切入点）**

| 应用 | 探测 | 查看位置（view） | 导航（navi） | coordType |
| :-- | :-- | :-- | :-- | :-- |
| 高德 | `com.autonavi.minimap` / `iosamap://` | Android `androidamap://viewMap`，iOS `iosamap://viewMap` | Android `amapuri://route/plan/`（失败回退 `androidamap://route`），iOS `iosamap://path` | GCJ-02 |
| 百度 | `com.baidu.BaiduMap` / `baidumap://` | `baidumap://map/marker` | `baidumap://map/direction`（`destination=latlng:lat,lng\|name:x`） | **BD-09** |
| 腾讯 | `com.tencent.map` / `qqmap://` | `qqmap://map/marker` | `qqmap://map/routeplan`（终点参数名必须是 **`tocoord`**） | GCJ-02 |
| Apple（iOS 末项） | 不探测 | `maps://?ll=lat,lng&q=name` | `maps://?daddr=lat,lng&dirflg=d` | GCJ-02 |
| Android 系统（末项） | — | `geo:0,0?q=lat,lng(label)`，先 `Intent` + `createChooser`，异常回退 `plus.runtime.openURL`，再兜底网页 | **`geo:` 只能定位，不支持导航** | GCJ-02 |
| 网页兜底 | — | `https://uri.amap.com/marker?position=lng,lat` | `https://uri.amap.com/navigation?to=lng,lat,name` | GCJ-02 |

**扩展/修改时的结构不变量**

1. 每个 app 项要同时提供 Android 与 iOS **两套** URI 构造函数，并按语义拆成「查看位置」与「导航」两组（`buildViewUri` / `iosBuildViewUri` 与 `buildUri` / `iosBuildUri`）。只补一组 → 另一模式在该平台无 URI。
2. 每个 app 项**必须带 `coordType`**，唤起前统一 `transformCoord(lng, lat, location.coordType, app.coordType)`。漏配会把坐标直接落到错误坐标系且**不报错**。
3. 腾讯项的 `referer` 必须是 lbs.qq.com 申请的**开发者 key**（`utils/mapKeys.js` 导出的 `TENCENT_KEY`，值来自 `.env.local`）。填应用名会导致「唤起成功但不定位、日志零报错」。`TENCENT_KEY` 为空时 `launchAppOnApp` 开头拦截并 toast（clone 后不配 key 就会命中这条降级）。
4. 新增唤起模式需同时扩展 `EmbeddedMapCard.vue` 的按钮与 `mapLauncher.js` 的模式枚举。
5. iOS 依赖 `manifest.json` 的 `urlschemewhitelist`（含 `iosamap`、`baidumap`、`qqmap`、**`maps`**）。

### 6.7 坐标转换 `coordTransform.js`

- 提供 `wgs84ToGcj02` / `gcj02ToWgs84` / `gcj02ToBd09` / `bd09ToGcj02` / `wgs84ToBd09` / `bd09ToWgs84` 与统一入口 `transformCoord(lng, lat, fromType, toType)`。
- `transformCoord` 先归一到 GCJ-02 再转目标系；`fromType`/`toType` 大小写不敏感，缺省按 GCJ-02；同系直接返回。
- `outOfChina()` 为 true 时不做 GCJ-02 偏移。

## 7. 配置清单

```jsonc
// src/pages.json —— 只注册一个页面
{ "pages": [ { "path": "pages/chat/index",
               "style": { "navigationStyle": "custom", "navigationBarTitleText": "AI 数据助手", "disableScroll": true } } ] }
```

`src/manifest.json`（App 端必需项）：

- `name: "数据助手Demo"`，`appid: "__UNI__525C65D"`，`vueVersion: "3"`，`transformPx: false`
- `app-plus.distribute.android.queries`: `["com.autonavi.minimap", "com.baidu.BaiduMap", "com.tencent.map"]`（Android 11+ 应用包可见性，缺则探测恒为 false）
- `app-plus.distribute.ios.urlschemewhitelist`: `["iosamap", "baidumap", "qqmap", "maps"]`

## 8. AI IDE 分步执行清单

1. **步骤 1｜工程骨架**：uni-app Vue 3（Vite）项目；安装 `echarts`、`uni-echarts`、`markdown-it`、`mp-html`；写 `vite.config.js`（含 `UniEcharts()` 与 `optimizeDeps.exclude`）；`pages.json` 只注册 chat 页；`manifest.json` 配 `queries` 与 `urlschemewhitelist`；备 `static/images/map-preview-sample-v2.png`。
2. **步骤 2｜协议与 Mock**：按第 5 节写 `mock/demoData.js`（**两种模式共用同一份数字**：大区场景以 `regionSummaryChart` + `regionDrillDetails` 扁平数组为唯一手写源，`regionDrillDetailMap` 由它 reduce 派生；订单大类场景反向用 `flattenDetailMap(drillDownDetailMap)` 摊平后拼 payload）与 `utils/markdownParser.js`。
3. **步骤 3｜服务层**：`services/agentService.js`，落地 `USE_MOCK`、`DRILL_MODE`、关键词意图路由、`normalizeBlocks` 出口、下钻明细接口。
4. **步骤 4｜图表链路**：`utils/clickMailbox.js` → `composables/useChartDrillDown(.inline).js` → `EChartWrapper.vue`（先通 H5 通道，再补 App renderjs 通道）→ `DrillChartCard.vue`。
5. **步骤 5｜文本与地图**：`useTypewriterStream.js`、`MarkdownBlock.vue`、`coordTransform.js`、`mapLauncher.js`、`EmbeddedMapCard.vue`、`ActionChips.vue`。
6. **步骤 6｜页面组装与分端自测**：`MessageItem.vue` → `pages/chat/index.vue`。先 H5 跑通全流程，再 `npm run build:app` 打自定义基座真机验证；**每轮真机复测前先核验 APK 构建来源是否消费了最新 `dist/build/app`**（产物内 grep 特征符号与设备日志字符串比对）。

## 9. 验收检查清单（按当前实现修订）

- [ ] **对话闭环与中断**：思考态 → 流式文本 → 区块进场；点「停止思考」后展示「思考已手动停止」，且迟到响应被丢弃、发送锁复位、活跃窗口收敛，可继续提问。
- [ ] **返回首页**：消息非空时点顶部「< 首页」应就地回到欢迎态（消息清空、输入框清空、canvas 归零、无控制台报错）；流式中点它应同时收口在途请求，且**旧响应延迟回来不得污染新会话**（发送锁仍为 false、不追加旧消息）；欢迎态下再点仅 toast「已在首页」。取证脚本：`npm run check:home-btn`。
- [ ] **混合消息流**：Markdown 正文 + 宽表格横滑不撑破气泡 + 图表卡 + 地图卡 + 胶囊同条混排。
- [ ] **两种下钻交付模式**：`DRILL_MODE` 改 `'async'` / `'inline'` 后重新提问，两种模式下三层下钻（大区 → 城市 → 渠道）行为一致、数字一致；inline 模式下面包屑回退零请求、无 loading 遮罩。
- [ ] **下钻状态机**：面包屑跨级点击秒回；连续点击不会压出重复层级（三个入口都被锁挡）；叶子柱仅高亮进摘要栏；占位卡激活后仍停在原层级（缓存存活）。
- [ ] **App 真机图表**：无空白、无拉伸变形（尺寸/dpr 显式传入生效）；下钻切换无残留坐标轴与按压高亮。
- [ ] **App 真机点击链路**：点击柱体 → 信箱写入 → 逻辑层 70ms 内派发 → 下钻生效；dev 与生产包行为一致。
- [ ] **内嵌地图卡片**：滚动流畅无层级遮挡；上半区预览图可点（等价查看位置），下半区左侧文字/空白不响应点击，两个按钮各自生效。
- [ ] **静态地图出图**：`staticMapUrl` 能真出图（高德）；把 key 置空或断网时回退本地兜底底图，两种情况下**均不叠加 CSS 针**（无双钉）。
- [ ] **外部地图唤起**：点击必弹 ActionSheet（**装了高德也不短路**）；查看位置落到各家标注点页，去导航停在路线规划页；腾讯能正确定位；Android 末项交系统地图；均未安装/非 App 端打开高德网页版且坐标无明显偏移。
- [ ] **协议归一**：后端返回标准 blocks 数组、单段 Markdown 字符串、或两者混排，前端渲染层零改动。
- [ ] **一键切真实后端**：`USE_MOCK = false` 后接口路径与字段可用（错误处理见第 10 节遗留项）。

## 10. 已知遗留项与风险（交接必读）

| 项 | 现状 | 影响 / 处理建议 |
| :-- | :-- | :-- |
| App 端点击链路真机闭环 | 产物级校验通过（`app-renderjs.js` 含 `plus.storage.setItem`、`app-service.js` 含 storage 消费、H5 产物无信箱代码），**装包实测记录仍缺失** | 汇报时不要表述为「已真机验证闭环」 |
| 服务层错误处理 | `agentService.js` **无任何 try/catch**，页面 `sendMessage` 也未包裹 `sendChatMessage` | 仅 Mock 分支安全；`USE_MOCK = false` 联调前必须在服务层出口补超时/失败降级（项目现有降级模式为 try/catch + `uni.showToast`） |
| ~~地图开发者 key 明文写在源码~~ **已迁出** | key 现由 `utils/mapKeys.js` 从项目根 `.env.local` 读取（`*.local` 已被 gitignore，仓库仅保留 `.env.example` 占位）；缺 key 时构建仍通过，静态图落本地兜底、腾讯唤起前 toast 拦截 | ⚠️ **仓库已是公开状态且两枚 key 曾以明文入过 git 历史**，轮换必须在 lbs 控制台完成，删代码不等于撤销泄露；如需清理历史需 rewrite + force push（单独决策）。正式接入后端后静态图由后端出图，两枚 key 都应从前端包中删除 |
| 首页返回按钮图标 | 提交 `96b810c` 把图标元素误替换成孤立字符 `<`，模板渲染为「< 首页」，`.home-icon` 样式悬空 | **用户已决定 Demo 阶段不修复**，不要再作为独立任务提出；若改动该区域模板，可按「停止思考」按钮的 CSS 绘制方式顺带清理 |
| 锚点日期入口 | `picker` 整段注释停用，`anchorTime` 唯一写入点不可达 | 启用时只放开模板，同时复验与演示数据区间的约束关系 |
| `cacheMap` 无上限 | 实例私有原生 `Map`，不失效、不淘汰 | 接真实后端前加 LRU 或锚点变化时主动失效 |
| 下钻状态机重复 | 异步/同步两版存在有意的结构重复（为保 API 同构） | 修改任一版的栈操作时必须同步另一版，否则同构契约破裂 |
