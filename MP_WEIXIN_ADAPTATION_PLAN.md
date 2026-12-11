# 小程序（mp-weixin）适配改动方案 · 备用文档

> **文档定位**：本文是"如果这个 Demo 需要上微信小程序，要动哪些地方、动多大"的**预研方案**，不是实施记录。
> 截至编写时（2026-12）**未对任何源码做改动**，结论供后续排期与被追问时使用。
>
> **编写依据**：逐文件读码 + `node_modules` 内 uni-echarts 源码核查 + 本地构建产物实测 + uni-app / 微信官方文档核对。
> 每条结论标注可信度：✅**已核实**（有代码/产物/官方文档出处，见[附录 A](#附录-a证据索引)）｜⚠️**待实测**（读码无法定论）｜🔶**估算**（人日、体积裁剪收益）。
>
> **术语**：下文"小程序"默认指 **微信小程序（mp-weixin）**。其余小程序端（支付宝/百度/字节）差异更大，见 [§6.3](#6-3-其他小程序端一句话提醒)。

---

## 0. TL;DR（三句话）

1. **协议层与业务逻辑是白捡的**：blocks 协议、归一化、mock、下钻状态机、打字机、markdown 链路全部是纯 JS，零平台 API，mp 端 0 改动。✅
2. **图表不需要自研适配层**：本项目 mp 端走 `uni-echarts` 分支，该库原生支持小程序（canvas 2d + 自己把触摸事件注入 zrender），第 6 节 App 端那套 renderjs + `plus.storage` 信箱会被条件编译**整块剔除**，不必在小程序里重建。✅
3. **真正的代价在两处**：**主包 2MB 体积墙**（echarts 全量 1010KB + 单页工程无法靠分包绕开）和**"唤起外部地图"这个高光功能在小程序里根本不存在**（不能探测、不能 URI Scheme 唤起，只能收敛成 `uni.openLocation` 一条路）。前者是工程量，后者是**产品语义缩水，必须提前对齐**。

| 目标 | 工作量 | 说明 |
| :-- | :-- | :-- |
| 🅑 **最小可演示**（能编译、能对话、能出图、能下钻，地图卡片只展示不跳转） | **≈ 3 人日** 🔶 | 主要是体积裁剪 + `transition` 替换 + 布局真机打磨 |
| 🅒 **对齐 App 端体验**（含 `openLocation` 降级、文案与交互重定义、验收脚本） | **≈ 5~6 人日** 🔶 | 另需小程序侧协作项：appid、后台域名/隐私配置、类目审核（不占开发人日但占日历日） |

---

## 1. 现状盘点：平台耦合点全景

### 1.1 条件编译分布（实测计数）

`src` 下带 `#ifdef / #ifndef` 的文件只有 4 个，共 25 处：

| 文件 | 处数 | mp 端落到哪一支 | 结论 |
| :-- | :-: | :-- | :-- |
| [EChartWrapper.vue](file:///D:/26dtf/mapdemo2/src/components/chart/EChartWrapper.vue) | 10 | `#ifndef APP-PLUS` → `UniEcharts` 分支 | ✅ 现成可用，**mp 端最幸运的一块** |
| [mapLauncher.js](file:///D:/26dtf/mapdemo2/src/utils/mapLauncher.js) | 9 | `#ifndef H5 \|\| APP-PLUS` → 一条 toast | 🔴 功能塌方，见 **M3** |
| [DrillChartCard.vue](file:///D:/26dtf/mapdemo2/src/components/chart/DrillChartCard.vue#L49-L61) | 4 | `#ifndef APP-PLUS` → **带 `<transition>`** | 🟡 必须改，见 **M1** |
| [MessageItem.vue](file:///D:/26dtf/mapdemo2/src/components/chat/MessageItem.vue#L43-L68) | 2 | 同上 | 🟡 同一处问题 |

关键时序事实：**renderjs 那段（`EChartWrapper.vue` 第 165 行起）被 `<!-- #ifdef APP-PLUS -->` 包住**，mp 编译时整段剔除，其中的 `import * as echarts` 不会重复计入包体积。✅ 也就是说 mp 端 echarts 只有一份（来自 `#ifndef APP-PLUS` 分支的第 63 行）。

### 1.2 浏览器 API 泄漏检查（✅ 干净）

对 `src` 全量 grep `plus.` / `window.` / `document.` / `localStorage` / `navigator.` / `requestAnimationFrame` / `classList`，命中位置**全部**落在：

- `EChartWrapper.vue` 的 renderjs 块（已 `#ifdef APP-PLUS` 隔离）
- `mapLauncher.js` 的 `#ifdef H5` / `#ifdef APP-PLUS` 分支
- 其余为**注释文本**（如 `MessageItem.vue` 第 7 行说明"App 逻辑层无 DOM"）

结论：逻辑层没有裸用的浏览器 API，mp 端不会因为 `window is not defined` 之类炸掉。✅
（旁证：`uni.createCanvasContext` 只出现在注释里，源码从未调用——这条正是 App 端图表空白根因说明，对 mp 无影响。）

### 1.3 `uni.*` API 清单与 mp 支持度（✅ 全部安全）

| API | 使用位置 | mp-weixin |
| :-- | :-- | :-- |
| `uni.request` | agentService（真实接口预留） | ✅ 但需后台配 request 合法域名，见 **M4** |
| `uni.showToast` | mapLauncher / EmbeddedMapCard | ✅ |
| `uni.showActionSheet` | mapLauncher（仅 App 分支调用） | ✅ 支持，注意 ≤6 项 |
| `uni.getSystemInfoSync` | 状态栏高度、平台判断 | ✅（官方推荐迁移到 `getWindowInfo` 等新 API，非阻塞） |
| `uni.getStorageSync` / `removeStorageSync` | clickMailbox（App 专用） | mp 端不编译到 |
| `uni.reLaunch` | 仅存在于注释中——首页按钮已改「就地复位」 | ✅ 单页工程在三端行为一致，**当初这个决策现在直接兑现收益** |

### 1.4 体积与资产基线（📏 本机实测）

| 项 | 实测值 | 说明 |
| :-- | --: | :-- |
| `node_modules/echarts/dist/echarts.min.js` | **1,010 KB** | 全量引入的代价来源 |
| 当前 H5 产物 `dist/build/h5/assets/*.js` 合计 | **1,444 KB** | 含全量 echarts |
| `src/static/images/map-preview-sample-v2.png` | **224 KB** | 兜底底图，`static` 下最大资产，会整块进小程序主包 |
| `src/static/logo.png` | 4 KB | 可忽略 |
| 微信限制 | **单分包/主包 ≤ 2MB；所有分包合计 ≤ 30MB** ✅ | 官方《分包加载》 |

**结构性坏消息（✅ 已核实推理）**：本项目 [pages.json](file:///D:/26dtf/mapdemo2/src/pages.json) 只注册了一个页面 `pages/chat/index`，页面必须在**主包**，其依赖的 echarts 也就必然进主包 → **"用分包绕 2MB"这条路对单页工程基本无效**。唯一出路是把 echarts 从 1010KB 压下来（**M2**）。1,444KB 这个 H5 实测数距离 2MB 只剩 35% 余量，而 mp 产物还要叠 vue runtime + uni 适配层 + 页面 wxml/wxss，**照现状直译大概率超限**。🔶

---

## 2. 逐模块影响评估

| 模块 | mp 端行为 | 需改动 | 备注 |
| :-- | :-- | :-: | :-- |
| `mock/demoData.js`（blocks 协议） | 纯数据 | ❌ | 唯一牵连是 key 来源，见 M4 |
| `services/agentService.js` | `uni.request` 直出完整文本 | ⚠️ | 现在没问题；**接真后端 SSE 时有硬差异**，见 §5.2 |
| `utils/markdownParser.js` | 纯 JS + 正则 | ❌ | 无 DOM 依赖（`escapeHtml` 是字符替换）✅ |
| `components/chat/MarkdownBlock.vue` | mp-html + scroll-view 横向表格 | ❌ | mp-html 本就是为小程序写的，H5 才是客场 |
| `composables/useTypewriterStream.js` | `setInterval` + 分片 | ❌ | 无 rAF/DOM |
| `composables/useChartDrillDown(.inline)` | 纯状态机 | ❌ | 两版都在，内联版仍是默认 |
| `components/chat/ActionChips.vue` | view + click | ❌ | `hover-class` mp 原生支持 ✅ |
| `pages/chat/index.vue`（结构） | scroll-view + 吸底输入 | 🟡 | 布局细节需真机重验，见 **M5/M6** |
| `MessageItem.vue` / `DrillChartCard.vue` | `<transition>` | 🔴 | **M1**（官方明确"小程序不支持"） |
| `EChartWrapper.vue` | uni-echarts 分支 | 🟡 | 组件可用；**引入方式**要改（M2）；`option` 去函数仍安全 |
| `EmbeddedMapCard.vue` | 静态图 `<image>` | 🟡 | 域名/https 待核（M4）；点击链路依赖 M3 |
| `utils/mapLauncher.js` | toast 兜底 | 🔴 | **M3**（必须重定义 mp 端语义） |
| `utils/clickMailbox.js` | 不参与编译 | ❌ | `#ifdef APP-PLUS` 隔离 ✅ |
| `utils/coordTransform.js` | 纯数学 | ❌ | BD-09 转换在 mp 端用不上（`openLocation` 吃 GCJ-02，与 mock 一致） |
| `manifest.json` / `pages.json` | 已有 `mp-weixin` 节点 | 🟡 | **M7**（appid、libVersion、胶囊、隐私声明） |

---

## 3. 必改项详解（M1 ~ M7）

### M1｜去掉 `<transition>`，改 CSS animation —— 🔴 阻塞级

- **依据（✅ 官方原文）**：uni-app《自定义组件 / Vue 内置组件》页的"**小程序不支持列表**"明确列出 `transition （可使用 animation 或 CSS 动画替代）`，同一列表还有 `keep-alive`、动态组件、异步组件。
- **现状**：进场动画包在 `#ifndef APP-PLUS` 里，当初写这层的理由是"App 逻辑层无 DOM 会抛 TypeError"，**顺手把 mp 也划进了"支持"那一侧**——这个假设需要被推翻。相关位置：`MessageItem.vue` 第 43–68 行（区块淡入）、`DrillChartCard.vue` 第 49–61 行（下钻换图 `mode="out-in"`）。
- **改法**：把两处条件编译收窄为 `#ifdef H5`；mp 端复用同一套 `*-enter-active` 的 CSS 语义，改成挂载即播放的 `@keyframes` 淡入（纯 CSS 动画在小程序完全可用）。注意 `mode="out-in"` 依赖 transition 生命周期，mp 端**没有"退场后再进场"这种时序保证**，只能接受"换图直接重绘 + 一次淡入"，视觉上比 H5 略糙。
- **验收**：mp 控制台无 `Failed to resolve component: transition` 类告警；下钻换图不出现"空白一帧"。
- **工作量**：0.5 人日（含视觉确认）。

### M2｜echarts 按需引入 —— 🔴 过包级

- **为什么必须**：见 §1.4，全量 1010KB + 单页工程无法分包。
- **可行性（✅ 已核实）**：`uni-echarts` 的 `provideEcharts(x)` 只是把外部对象注入，内部靠 `useEcharts()` 拿实例工作，**不要求全量 echarts**，因此可换成 `echarts/core` + 显式 `use([...])` 后注入。README 亦声明"📱 多端兼容，支持 Web、小程序、APP"。
- **改法**：只动 [EChartWrapper.vue 第 60–87 行](file:///D:/26dtf/mapdemo2/src/components/chart/EChartWrapper.vue#L60-L87) 的引入与注入；注册清单**必须覆盖**：`BarChart`、`LineChart`、`GridComponent`、`DatasetComponent`、`TooltipComponent`、`TitleComponent`、`LegendComponent`（面包屑/图例是否启用按现 option 核）、`CanvasRenderer`，以及 mock 里用到的 axis 类型（`CategoryAxis`/`ValueComponent` 之类）与 `LabelLayout`/`UniversalTransition`（若开启动画）。
- **风险（重要）**：漏注册是**静默失败**——图不画、不报错，只可能有一句 console 提示。因此必须逐个 option 过一遍，不能只看一种图。
- **顺手收益**：这一改动**同时利好 H5 首屏**（1,444KB 里最大一块就是它）。即使决定不做小程序，也建议把 M2 单独立项，这是给组长的好说法。
- **工作量**：0.5~1 人日 🔶（含三端回归：H5 现有脚本必须重跑一遍）。

### M3｜"唤起外部地图"在小程序里不存在 —— 🔴 产品语义级

- **平台事实（✅）**：小程序**不能**探测第三方 App 是否安装，**不能**用 URI Scheme 唤起外部 App；`plus.runtime.*` 全链路不适用。
- **现状（✅ 读码确认）**：`openExternalMap()` 在 mp 会走 `#ifndef APP-PLUS || H5` → `openWebMap()` → 再命中 [`#ifndef H5 || APP-PLUS` 的 toast](file:///D:/26dtf/mapdemo2/src/utils/mapLauncher.js#L167-L170)「当前端不支持跳转外部地图」。**即"有兜底、不崩、但功能没有"**——这点比很多项目做得干净，是当初分层留下的正确遗产。
- **唯一正解**：mp 端换成 `uni.openLocation({ latitude, longitude, name, address, scale })`，打开**微信内置地图**（腾讯底图），导航由微信自己接管（用户点按钮 → 腾讯地图 App，若已安装）。
- **改法要点**：
  1. 新增 mp 分支：`openExternalMap` 里 `#ifdef MP-WEIXIN` 直接调 `openLocation`，跳过 `MAP_APPS` 探测与 `showActionSheet`。
  2. 坐标系：`openLocation` 用 GCJ-02，mock 数据 `coordType` 已是 GCJ-02 → **不需要坐标转换**，`transformCoord` 在 mp 端只服务静态图。
  3. 文案与预期管理：按钮「查看位置 / 去导航」在 mp 端语义变成"在微信地图里看 / 由微信决定怎么导航"，**不能承诺"跳高德"**。EmbeddedMapCard 的按钮文案建议按端切换。
  4. `MAP_APPS`、各家 `webUrl/naviUrl`、`manifest` 的 `queries` / `urlschemewhitelist`、iOS Apple 地图兜底、Android `geo:` chooser —— **全部只在 App/H5 有意义**，mp 端保留但永不执行（编译期即被剔除，无体积负担）。
- **必须提前说的一句话**：演示时最炫的"手机装了高德，点一下跳高德导航"，**小程序版本没有**。这属于需求决策，不是排期能解决的。
- **工作量**：1~1.5 人日 🔶（含 UI 文案、真机验证 `openLocation` 是否受隐私协议/后台配置卡住）。

### M4｜域名、凭据与静态图（⚠️ 部分待实测）

- **后端域名**：接真后端时 `uni.request` 的域名必须在小程序后台配「request 合法域名」，**https + 已备案**，改域名要重新配 + 发版。当前 [manifest 的 `mp-weixin.setting.urlCheck: false`](file:///D:/26dtf/mapdemo2/src/manifest.json#L58-L64) **只让开发者工具跳过校验，真机无效**——这是最容易"工具里好、真机炸"的一条。
- **静态地图 `<image>`**：官方《网络》文档把域名白名单约束明确写在 `wx.request / uploadFile / downloadFile` 上，`<image>` 组件加载网络图通常不在此列，但 **https 是硬要求**；一旦我们改走 `getImageInfo`/缓存方案就必须配 downloadFile 域名。⚠️ 列为真机确认项，**别照搬 H5 经验**。
- **凭据**：密钥外置（已提交）的读法在 mp 构建同样走 Vite env，`import.meta.env.VITE_*` 会被静态替换进 mp 产物。**注意**：小程序代码包上传到微信服务器后**同样可被解包看到明文 key**，安全性质和 H5 无差别 → 换端**不改善**泄露问题，key 轮换该做还得做。本文实测到的 `.env.local` 中两枚 key 与历史明文提交的为同一对，泄露结论仍成立。
- **兜底图 224KB**：建议 mp 端把 `map-preview-sample-v2.png` 转 webp / 降分辨率 / 或改走网络图，直接给主包省 11%。
- **工作量**：0.5 人日 + 一次上线检查清单。

### M5｜自定义导航与胶囊避让 —— 🟡

[pages.json](file:///D:/26dtf/mapdemo2/src/pages.json#L5-L9) 已是 `navigationStyle: custom`，顶栏是自己画的 → 结构不用改。但小程序右上角有**胶囊按钮**（… ⊙），我们的顶栏右侧放着「首页」按钮，**必然与胶囊重叠**。改法：mp 端用 `uni.getMenuButtonBoundingClientRect()` 取胶囊位置，动态算顶栏右边界/内容区宽度，或把「首页」挪到左侧。**同时注意**：`getMenuButtonBoundingClientRect` 只在 mp 存在，须条件编译。工作量 0.5~1 人日 🔶。

### M6｜基础库版本与 canvas 2d —— 🟡

- **依据（✅ 源码）**：`uni-echarts/shared-core.js` 的 `canIUseCanvas2d()` 对 mp-weixin 的判据是**基础库 ≥ 2.9.0**（且开发者工具 platform ≠ mac 时返回 false！）。所以：
  - `manifest.json → mp-weixin` 需显式设 `libVersion`（建议 ≥ 2.16），否则老基础库回退到 `canvas-id` 那条**原生组件层级**老路（会被浮层盖住/反过来盖住 loading 遮罩）。
  - **开发者工具里可能因 mac 判定而强制走旧 canvas 路径**，与真机表现不一致——测的时候必须真机再看一遍。
- **CSS 层面**：`.chat-page` 的 `height: 100dvh`（[index.vue 第 380–384 行](file:///D:/26dtf/mapdemo2/src/pages/chat/index.vue#L380-L384)）在小程序按内核版本可能被忽略而回落 `100vh`；`backdrop-filter`（第 394、606 行）在 Android 微信小程序基本指望不上；`env(safe-area-inset-bottom)` 可用。键盘弹起对 `<input>`（原生组件）的顶起行为与 H5 不同，需配 `adjust-position` 策略重验"打字时列表不跳"。
- **`disableScroll: true`** 在 mp 的语义与 App 不完全一致，滚动跟随要重测。⚠️
- **`browserslist` 未覆盖小程序内核**：[package.json 第 78–81 行](file:///D:/26dtf/mapdemo2/package.json#L78-L81) 只声明了 `iOS >= 14.5 / Chrome >= 88`，主要作用于 H5/App 的降级产物；uni 对 mp 侧有自己的编译目标（通常按 ES6 出），Android 微信 XWeb 内核较老时偶发语法/新 API 不兼容。⚠️ 真机首跑时留意白屏类报错，非阻塞项。
- **工作量**：1~1.5 人日 🔶（这块全是真机磨，估不准，留缓冲）。

### M7｜配置与合规（不写代码但会卡上线）

| 项 | 说明 |
| :-- | :-- |
| `mp-weixin.appid` | 当前为空串，真机预览/上传必须有appid |
| 类目与资质 | 地图/位置类能力可能要求相应服务类目，需与运营/主体资质确认 ⚠️ |
| 用户隐私保护指引 | 位置相关接口需在后台声明并按最新规则处理授权弹窗；`openLocation` 具体是否落在必声明清单内**须以最新官方文档为准**（本次抓取该页正文未取得原文，⚠️ 未定论） |
| 审核 | 纯 Demo 类目可能过不了"工具-效率"之外的审查，需提前定口径 |

---

## 4. 排期与人日分解

### 路线 🅑：最小可演示（≈ 3 人日）

| 顺序 | 任务 | 人日 | 依赖 |
| :-: | :-- | :-: | :-- |
| 1 | 跑 `npm run dev:mp-weixin` 拿真实报错与体积清单（**见 §6，这一步先做**） | 0.2 | — |
| 2 | **M2** echarts 按需引入（顺带回归 H5/App 图表） | 0.8 | 1 |
| 3 | **M1** 两处 `transition` 换 CSS animation | 0.5 | — |
| 4 | **M6** `libVersion` + 基础库确认 + 图表点击通路真机验证 | 0.5 | 2 |
| 5 | **M5** 胶囊避让 + 吸底输入区/键盘/`dvh` 真机打磨 | 0.7 | — |
| 6 | mp 端地图卡片隐藏按钮或置灰（只展示，不做跳转） | 0.3 | — |

> 路线 🅑 **故意不含 M3**：地图跳转是产品语义问题，不在"能跑起来"范畴内。

### 路线 🅒：对齐体验（🅑 + ≈ 2.5~3 人日）

7. **M3** `openLocation` 降级链路 + 按钮文案分端 + 真机验证（1~1.5）
8. **M4** 静态图/域名/隐私配置核查 + 兜底图瘦身（0.5）
9. **M7** appid/后台配置/类目沟通（0.5，日历期另计）
10. 三端一致性回归 + 文档与验收表（0.5）

### 依赖关系要点

- **M2 必须最先做且最先验证体积**：如果按需引入后仍超 2MB，路线 🅑/🅒 都要重新设计（例如把聊天页整体挪进分包、主包只留一个 redirect 页——丑但可行）。这个判断只能靠第 1 步的实测数，**不要先写组件再发现过不了包**。
- **M2 会连带影响 App 端**：`EChartWrapper.vue` 的 `#ifndef APP-PLUS` 引入改了之后，H5/App 两条既有链路必须重跑回归（现有 `npm run check:home-btn`、`check:h5-webkit` 都覆盖到图表渲染断言，能兜住一部分）。

---

## 5. 明确不推荐 / 需要预判的追问

### 5.1 「为什么不直接 `<web-view>` 套 H5，一天就搞定？」

因为它是**假适配**：`<web-view>` 在小程序里是**全屏原生组件**，会盖住我们自己的输入区与吸底栏（同层渲染不可控）；必须配**业务域名**（要求站点归属校验 + 备案）；页面被切成"小程序壳 + H5 孤岛"，`uni.*` 能力、分享、导航全部割裂；审核上属于"套壳"，风险高。**能演示但不能算适配**。

### 5.2 「接真后端时小程序还有坑吗？」

有，且比图表更大：**小程序没有 `EventSource`，不支持标准 SSE**。若后端以 SSE 流式返回，mp 端只能选 `wx.request` 的 `enableChunked` + `onChunkReceived` 自己解析分块（需 Transfer-Encoding: chunked、需域名配置），或换 WebSocket。
本项目当前设计恰好**为此留了余地**：服务端一次返回完整文本、流式由前端本地 mock（打字机）负责——这条决策在 mp 端**又省一次返工**。若未来真要接真 SSE，这是新增的一项独立工作量（⚠️ 未纳入上面人日）。

### 5.3 「换 lime-echart / echarts-for-weixin 不是更省事？」

换库不解决体积（照样要按需），反而要重做我们已经验证过的 `option` 归一化与点击回传契约（`dataIndex`/`name`/`ts`）；`uni-echarts` 的 README 与源码都显示对小程序有原生支持，**没有换库的理由**，只有"按需引入"和"真机验证点击"两件事要做。

### 5.4 「App 端踩的坑对小程序有用吗？」

**方法论有用，代码没用。** 值得在汇报里主动讲：

| 端 | 核心矛盾 | 解法 |
| :-- | :-- | :-- |
| H5 | 没有矛盾 | 直接用 uni-echarts |
| App | 逻辑层**没有 DOM** | 把画图搬进视图层（renderjs）+ 自建跨层通道（plus.storage 信箱） |
| 小程序 | 没有 DOM 概念，但 **echarts 有 mp 适配层**；矛盾在**原生组件层级**与**包体积** | 直接用 uni-echarts（canvas 2d 同层）+ 裁剪依赖 |

三端**共用的部分恰好是最值钱的部分**——blocks 协议、归一化、下钻状态机、打字机。这是分层设计真正被兑现的地方（也和 RN 复刻那次得出的结论一致：**协议层与展示层是跨端资产，渲染通道与唤起链路是端侧负债**）。

---

## 6. 待实测清单（读码无法定论，必须跑一次）

### 6.1 先做这一步（30 分钟拿硬证据）

依赖已齐（[package.json](file:///D:/26dtf/mapdemo2/package.json#L48-L57) 里 **10 个** `@dcloudio/uni-mp-*` 平台包全装着，含 `uni-mp-weixin`；scripts 里 `dev:mp-weixin` / `build:mp-weixin` 现成，manifest 已有 `mp-weixin` 节点），不需要任何改动就能编译：

```
npm run dev:mp-weixin      # 产物 dist/dev/mp-weixin，用微信开发者工具打开
npm run build:mp-weixin    # 看压缩后的真实包体积（比 dev 更接近过包判定）
```

要拿的三个数：**① 编译告警/错误全量清单**、**② 主包实际体积 KB**、**③ 图表点击能不能拿到 `dataIndex`**。这三项一定，§4 的人日估算才从 🔶 转 ✅。

### 6.2 逐条验证表

| # | 待验证 | 方法 | 判据（通过标准） |
| :-: | :-- | :-- | :-- |
| 1 | `transition` 在 mp 是否报错 | 直改 `#ifdef H5` 前后各跑一次 | 控制台无组件解析告警；无动画但内容正常出现 |
| 2 | uni-echarts 点击回传 | 开发者工具 + 真机点柱子/数据点 | 逻辑层收到 `item-click` 且含 `dataIndex`/`name`/`ts` |
| 3 | 主包体积 | `build:mp-weixin` 后看体积面板 | 按需引入后 ≤ 1.6MB（留 20% 余量）🔶 |
| 4 | canvas 同层渲染 | 触发下钻，看 loading 遮罩能否盖住图表 | 遮罩层级正确，不出现"图表盖住遮罩" |
| 5 | `openLocation` 是否被隐私协议/后台配置卡住 | 真机点「去导航」 | 能拉起内置地图；否则按提示补声明 |
| 6 | 静态图外链能否出图 | 真机看卡片底图 | 出图或**正确回退本地兜底**（两者皆可接受，不能出现空白） |
| 7 | 键盘弹起对布局影响 | 输入框聚焦、长文案 | 列表不异常跳动、吸底栏不错位 |

### 6.3 其他小程序端一句话提醒

本文所有结论**只对 mp-weixin 负责**。mp-alipay 的 canvas/触摸事件、`getMenuButtonBoundingClientRect` 等价物、包体积限制都不同（`uni-echarts` 里对 alipay 有单独的 `2.7.0` 基础库判据与 `isMpAlipay` mask 层逻辑）；百度/字节又一套。**不要把"小程序适配完成"当成"所有小程序完成"**，被追问时要主动把范围钉死在微信。

---

## 7. 验收清单（照抄本项目现有纪律）

本项目已有"产物级回归"的习惯（[tests/home-btn-check.mjs](file:///D:/26dtf/mapdemo2/tests/home-btn-check.mjs)、[tests/ios-webkit-check.mjs](file:///D:/26dtf/mapdemo2/tests/ios-webkit-check.mjs)），若真做 mp 适配，验收要同构补齐：

- [ ] `build:mp-weixin` 无 error；主包体积写入文档（带数字）
- [ ] 欢迎态 → 发起提问 → 打字机逐字 → 图表卡出现 → **点击下钻 2 层** → 面包屑截断正确
- [ ] 图表卸载断言：超过 3 条 active 窗口后旧 canvas 被销毁（对应现有"图表实例已卸载"断言）
- [ ] 内联下钻连点 N 次 → 下钻层数恰为 N（**去重契约在 mp 端只有一条通道，理论上更强，要实测坐实**）
- [ ] 追问解读、复制、就地复位（首页按钮）三端行为一致
- [ ] 地图卡片：出图或正确回退 + `openLocation` 拉起成功
- [ ] H5 与 App 回归脚本重跑全绿（M2 动的是共用文件）
- [ ] 更新 `uniapp_demo_学习笔记.md` 第 3 节分层图与第 6/7 节，把"两端"改述为"三端 + 各端渲染通道差异表"

**现成可用的工具（✅ 已装）**：devDependencies 里有 `@dcloudio/uni-automator`，意味着上面这些 mp 断言**可以脚本化**，不必全靠手点——它通过微信开发者工具的自动化端口驱动，与现有 `tests/*.mjs`（Playwright 打 H5 产物）形成同构的两套产物级回归。代价是必须本机装好微信开发者工具并开启「服务端口」，且 CI 里跑不动（依赖 GUI 工具），所以**本地跑、把结果记进验收表**是现实做法。若嫌重，退而求其次：至少把手工走查表（本节的复选框）落成一份 `MP_REGRESSION_CHECK.md`，参照 RN 侧那份 `MIGRATION_REGRESSION_CHECK.md` 的写法。

---

## 附录 A：证据索引

**代码内**

- 条件编译分布：`EChartWrapper.vue` 第 27/40/57/60/75/122/152/158 行；`mapLauncher.js` 第 161–170/237/243/263/284/289 行；`DrillChartCard.vue` 第 49–61 行；`MessageItem.vue` 第 43–68 行
- renderjs 隔离：[EChartWrapper.vue 第 165–166 行](file:///D:/26dtf/mapdemo2/src/components/chart/EChartWrapper.vue#L165-L166) `<!-- #ifdef APP-PLUS -->` + `<script module="renderModule" lang="renderjs">`
- mp 端地图现状 toast：[mapLauncher.js 第 167–170 行](file:///D:/26dtf/mapdemo2/src/utils/mapLauncher.js#L167-L170)
- 单页 + 就地复位理由：[index.vue 第 340–348 行](file:///D:/26dtf/mapdemo2/src/pages/chat/index.vue#L340-L348)
- 体积风险 CSS：[index.vue 第 380–394、604–606 行](file:///D:/26dtf/mapdemo2/src/pages/chat/index.vue#L380-L394)
- 配置现状：[manifest.json 第 43/48/58–64 行](file:///D:/26dtf/mapdemo2/src/manifest.json#L58-L64)、[pages.json 第 5–9 行](file:///D:/26dtf/mapdemo2/src/pages.json#L5-L9)

**第三方库源码（本次实测读取）**

- `uni-echarts@2.5.4` README：特性含"📱 多端兼容，支持 Web、小程序、APP"（`node_modules/uni-echarts/README.md` 第 18 行）
- `uni-echarts/src/components/uni-echarts/uni-echarts.vue`：第 36–58 行双套 canvas（`type="2d"` / `canvas-id`）；第 107–110 行 `// #ifdef MP-WEIXIN || MP-ALIPAY → virtualHost: true`
- `uni-echarts/src/shared-core.js`：第 185–191 行 `canIUseCanvas2d()`（微信 ≥ 2.9.0，mac 工具返回 false）；第 376–384 行 `UniCanvas.dispatch()` 走 `handler.dispatch(...)` 注入 zrender（**点击回传的实现依据**）；第 44–50 行 `provideEcharts/useEcharts`（**按需引入可行的实现依据**）

**外部文档**

- uni-app《自定义组件》——"小程序不支持列表"含 `transition`：`https://uniapp.dcloud.net.cn/tutorial/vue-components.html`
- 微信《分包加载》——单分包/主包 ≤ 2M、总包 ≤ 30M：`https://developers.weixin.qq.com/miniprogram/dev/framework/subpackages.html`
- 微信《网络·使用说明》——域名白名单约束对象为 `wx.request/uploadFile/downloadFile`：`https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html`
- 微信《小程序隐私协议开发指南》——位置类接口声明与授权弹窗：`https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/PrivacyAuthorize.html`

## 附录 B：本轮未做的事（状态澄清）

1. **未写任何代码**：本文所有"改法"都是方案描述，`src` 无改动。
2. **未编译过 mp 产物**：§6.1 那一步得到授权后即可执行（约 30 分钟）；届时本文的 🔶 估算会替换成实测数。
3. **本机凭据状态（已核实）**：`.env.local` 存在且含两枚真 key，并被 `git check-ignore` 确认命中 `.gitignore:13:*.local` 不入库 → 本机静态图与腾讯唤起仍走真路径。本文所有体积数据就是在 key 可用环境下测得的。
4. **提交与远端状态（✅ 已核实）**：P0/P1 修复 `51475c9` **已进入 `origin/main`**（`git merge-base --is-ancestor` 为真）——公开远端已含那次改动，密钥轮换的紧迫性不因换端而降低。本文档随 `b8ebaa6` 仅做本地提交，**未推送**。
5. **与 repowiki 的分工**：`.qoder/repowiki/` 下的《多端项目配置体系》《多端构建配置》《配置与部署》等已描述过 `mp-weixin` 的**现有配置事实**；本文不重复那些，只回答"要上小程序得改什么、多大代价"，两边口径不一致时**以本文的源码证据位置为准并反向修正 repowiki**。
