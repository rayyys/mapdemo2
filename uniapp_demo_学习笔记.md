# 写给零基础的你:这个「AI 数据助手」Demo 到底是怎么跑起来的

> 这份文档**不是**技术规格书,而是一份**入门读物**。规格文档(`uniapp_agent_chart_demo_spec_v2.md`)是给「已经会写 App 的人」看的验收标准;这份文档是给「从没写过 App 的你」看的,目标是:**从头读完一遍,你就能在脑子里把这个项目的技术构成和数据流转完整地讲出来。**
>
> 阅读方式建议:顺着往下看,不要跳。前面每一节都只依赖它前面的内容。遇到专有名词不用慌,第 9 节有「术语小词典」可以随时回查。文中所有文件路径都是项目里真实存在的,想知道细节可以随时对照源码。

---

## 目录

- 第 0 节:先用一句话建立直觉
- 第 1 节:零基础必须先把这几个概念理顺
- 第 2 节:技术栈清单——每个依赖是干什么的(人话版)
- 第 3 节:目录结构——把项目想象成一栋分工明确的楼
- 第 4 节:**主线**——一次完整对话,数据是怎么一步步流动的
- 第 5 节:**核心交互**——图表「下钻」是怎么做到的
- 第 6 节:进阶——为什么 App 端要这么折腾(renderjs / 信箱)
- 第 7 节:地图卡片与唤起外部导航
- 第 8 节:三个「总开关」一览表
- 第 9 节:术语小词典
- 第 10 节:动手学习路径
- 第 11 节:【底层原理】DOM 到底是什么,ECharts 为什么非用 canvas 不可

---

## 第 0 节:先用一句话建立直觉

这个 Demo 模仿的是 **Gemini / ChatGPT 那种「手机上的 AI 对话框」**。你在输入框问一句「查看各大区订单分布」,它会:

1. 先显示「正在思考…」,
2. 然后像真人打字一样,一个字一个字地把一段带表格的说明写出来,
3. 字打完之后,再「唰」地弹出**一张可以点的柱状图**、**一张地图卡片**、**几个追问小按钮**。

你点柱状图里的某一根柱子(比如「华东」),图会**原地换成华东下面的城市柱状图**——这就叫「下钻」。

**整个 Demo 没有任何真实后端、没有真的 AI**。它跑在你手机上,但所有回答都是本地写死的一份「剧本数据」(`src/mock/demoData.js`),由一段「按关键词挑剧本」的假智能(`src/services/agentService.js`)决定回哪条。这样做的好处是:前端能完整演示「一个真·AI App 长什么样、怎么转」,而不用等后端。

记住这句话,后面所有细节都是在把它拆开讲。

---

## 第 1 节:零基础必须先把这几个概念理顺

你从没写过 App,所以这几个词得先钉牢。**看完这一节,后面就不会有「这个词我听不懂」的卡点。**

### 1.1 前端 / App / 网页 / 小程序,到底是什么关系

- **网页(H5)**:用浏览器打开的东西,技术上由 **HTML(结构)+ CSS(样子)+ JavaScript(行为)** 三件套组成。
- **App(手机应用)**:装在手机上、要点图标打开的那种。它**内部往往也藏着一个网页浏览器(叫 WebView)**,真正画界面的还是上面那套三件套。所以「写 App」和「写网页」用的语言其实差不多,都是 JavaScript 那一套。
- **小程序**(微信/支付宝里的那种):也是类似的结构,但每家规则略有不同。

**结论**:在现代跨端框架里,「网页 / App / 小程序」可以**用同一份源代码写成**,再由工具分别编译成三种产物。这就是 uni-app 存在的意义。

### 1.2 uni-app:「写一次,到处运行」的框架

`uni-app`(出自 DCloud)就是上面说的那个「写一次,到处运行」的工具。你只写一套代码,它帮你编译出:

- 浏览器能跑的网页(`npm run dev:h5`)
- 真机 App(`npm run dev:app` / `build:app`)
- 各种小程序(`npm run dev:mp-weixin` 等)

这些命令你可以在 `package.json` 的 `scripts` 里看到。**你现在只需要关心两个:H5(调试用,电脑浏览器就能看)和 App(真机用)。** 本项目 99% 的复杂度,都来自「同一份代码要同时喂饱 H5 和 App 这两端」。这个坑第 6 节专门讲。

### 1.3 Vue 3 与「组件」:界面是乐高积木

uni-app 用的是 **Vue 3** 这个界面库。Vue 的核心思想:

- **组件(Component)= 一块可以自己管理自己的界面积木**。一个「消息气泡」是一个组件,一张「图表卡片」是一个组件,一颗「胶囊按钮」也是一个组件。每个组件都把「长什么样」和「有什么数据」封装在自己那一个 `.vue` 文件里。
- 组件像乐高一样**能嵌套**:页面组件里摆着消息组件,消息组件里又摆着图表组件、地图组件。
- 每个 `.vue` 文件都分三段:
  - `<template>`:**长什么样**(类似 HTML,用 `<view>` `<text>` `<image>` 这些标签)。
  - `<script setup>`:**有什么数据、能做什么**(`props` 接收、`ref` 状态、函数)。
  - `<style>`:**穿什么衣服**(CSS)。
- 本项目**全部**用 Vue 3 推荐的 `<script setup>` 写法,你看到的每个 `.vue` 文件都是这个格式。

### 1.4 三个 Vue 关键词,后面反复出现

| 关键词 | 一句话理解 | 在本项目哪见过 |
| :-- | :-- | :-- |
| `ref(x)` | 一个**会被 Vue 盯着**的变量。它一变,用到它的界面就自动重画。 | 消息列表 `messages`、输入框 `inputText` |
| `computed(...)` | 一个「**根据别的 ref 算出来的值**」,原料一变它自动重算。 | 图表配置 `echartsOption`、面包屑标题 |
| `props` / `emit` | 父组件**往下递数据**叫 props,子组件**往上报事件**叫 emit。 | 页面把 `message` 递给 `MessageItem`;`MessageItem` 把点击用 emit 报回页面 |

`ref` 里存的值要用 `.value` 拿(`messages.value`),但在 `<template>` 里写的时候不用加 `.value`(Vue 帮你省了)。这是新手最容易懵的一个语法细节,先记住就行。

### 1.5 组合式函数(Composable):把「逻辑」也抽成积木

除了界面积木,还可以把「一段可复用的逻辑」抽出来单独放一个 `.js` 文件,这种叫 **composable(组合式函数)**,习惯用 `use` 开头命名。本项目有 3 个,都在 `src/composables/`:

- `useTypewriterStream.js` —— 控制「打字机逐字显示」这件事。
- `useChartDrillDown.js` / `useChartDrillDown.inline.js` —— 控制「图表下钻的层级栈」这件事。

**为什么要单独抽出来?** 因为这样界面组件就只管「画图」,把「该显示哪一层数据、点柱子后怎么切」这类纯逻辑放进 composable,两边互不干扰,好测好改。这是本项目一条很重要的设计原则。

### 1.6 Vite / npm:厨房和买菜

- **npm**:JavaScript 世界的「应用商店 + 包管家」。`package.json` 里 `dependencies` 列的就是「这个项目要用的第三方库清单」,`npm install` 就是照着清单买菜。
- **Vite**:「厨房 / 施工队」。它负责把你写的源码**编译打包**成浏览器或手机能跑的产物,还提供开发时「改一行、界面自动刷新」的能力。`vite.config.js` 就是给它看的一张「施工说明」。

### 1.7 条件编译:同一份源码,给不同端「埋开关」

你会在很多文件里看到这种注释:

```html
<!-- #ifdef APP-PLUS -->
   ...只有 App 端才保留的代码...
<!-- #endif -->
```

以及 JS 里的 `// #ifdef H5`、`// #ifndef APP-PLUS` 等。

意思是:**编译到某一端时,这些被包起来的片段会被「保留」或「删掉」。** `#ifdef APP-PLUS` = 「只在 App 端编译时留下」;`#ifndef APP-PLUS` = 「只要不是 App 端就留下」(not if)。这就是 uni-app「一套代码喂多端」的具体手段——**两端不一样的地方,用注释开关隔开。** 记住这个机制,第 6 节全是它。

---

## 第 2 节:技术栈清单——每个依赖是干什么的(人话版)

打开 `package.json`,真正跟「业务功能」相关的依赖其实没几个,逐个翻译成大人话:

| 依赖 | 版本 | 它是干什么的 | 类比 |
| :-- | :-- | :-- | :-- |
| **uni-app 全家桶** `@dcloudio/*` | 3.0.0-… | 跨端框架本身,让一套代码变出 H5 / App / 小程序 | 「写一次到处跑」的底座 |
| **vue** | ^3.4 | 界面框架,组件那套思想来源 | 乐高积木的拼法说明书 |
| **vite** | 5.2.8 | 编译打包 + 开发服务器 | 厨房 / 施工队 |
| **echarts** | ^5.6 | 图表引擎,真正负责把数据画成柱状图/折线图 | 一个「会画图的画师」 |
| **uni-echarts** | ^2.5 | 把 echarts 包装成 uni-app 组件,让网页/小程序能方便地用它 | 给画师配了个「前端翻译」 |
| **markdown-it** | ^15 | 把「Markdown 文本」解析成「HTML」 | 把 `### 标题` 变成真正的 `<h3>` |
| **mp-html** | ^2.5 | 一个能把 HTML 渲染成各端界面的组件(网页/App/小程序通用) | 「HTML 显示器」 |
| **sass** | ^1.108 | 增强版 CSS,支持变量、嵌套 | 更聪明的样式语言 |
| **vue-i18n** | ^9 | 多语言(国际化),本项目基本没真用上 | 「中英文切换」工具箱 |

> 一条踩坑记录:markdown 之所以要 `markdown-it` + `mp-html` **两个一起用**,是因为 npm 版的 mp-html **本身不带 Markdown 解析插件**。流程是:`markdown-it` 先把 Markdown 文本转成 HTML,再交给 `mp-html` 显示。见 `src/components/chat/MarkdownBlock.vue`。

### 2.1 有几行构建配置是「动了就崩」的,先认个脸

`vite.config.js` 里这三处别乱改:

```js
plugins: [uni(), UniEcharts()],          // uni 和 uni-echarts 插件必须注册
optimizeDeps: { exclude: ['uni-echarts'] } // 不让 vite 预打包 uni-echarts,否则跨端图表会坏
css: { preprocessorOptions: { scss: { silenceDeprecations: ['legacy-js-api'] } } } // 只是压掉 sass 告警
```

---

## 第 3 节:目录结构——把项目想象成一栋分工明确的楼

一个规范的 uni-app 项目,`src/` 里面是按「职责」分层的。把项目想成一栋楼:

```text
src/
├── pages/         【大厅 / 门面】页面 —— 用户真正看到的整屏界面
│   └── chat/index.vue      唯一的一个页面,既是对话页也是首页
├── components/    【房间里的家具】组件 —— 可复用的界面积木
│   ├── chat/     消息相关的积木:一条消息、一段 Markdown、地图卡、追问胶囊
│   └── chart/    图表相关的积木:下钻图表卡片、ECharts 适配层
├── composables/   【物业的规章制度】组合式函数 —— 可复用的「逻辑」积木
│   ├── useTypewriterStream.js
│   ├── useChartDrillDown.js (异步版) / useChartDrillDown.inline.js (同步版)
├── services/      【前台/接线员】服务层 —— 对外「假装是个后端」,决定回什么数据
│   └── agentService.js
├── mock/          【仓库里的样品】假数据 —— 写死的演示用图表/文本/站点数据
│   └── demoData.js
├── utils/         【工具箱】通用函数 —— 跟具体界面无关的纯工具
│   ├── markdownParser.js   Markdown↔blocks 的协议互转
│   ├── clickMailbox.js     App 端图表点击的「信箱」(见第 6 节)
│   ├── mapLauncher.js      唤起外部地图导航
│   ├── mapKeys.js          地图开发者凭据读取口(真值在项目根 .env.local,不入库)
│   ├── staticMapUrl.js     静态地图那张图的 URL 怎么拼(见第 7 节)
│   └── coordTransform.js   坐标系转换
├── static/        【杂物间】静态资源(图片等)
├── App.vue        应用入口壳(基本只打印个日志)
├── main.js        启动脚本(固定样板)
├── pages.json     路由配置:告诉 uni-app「有哪些页面」
└── manifest.json  应用清单:名字/图标/各端权限(比如能不能探测你手机装了哪个地图 App)
```

**各层职责,一句话一个(这就是「技术构成」的答案):**

- **pages(页面)**:唯一的 `chat/index.vue` 是「大脑」,握着整个对话的状态数组 `messages`,决定什么时候发请求、什么时候开始打字、旧图表什么时候收起。
- **components(组件)**:把页面拆细。`MessageItem` 负责「一条消息怎么摆」,并根据数据类型把活分给 `MarkdownBlock`/`DrillChartCard`/`EmbeddedMapCard`/`ActionChips` 四个渲染器。
- **composables(逻辑积木)**:把「打字机」「下钻层级栈」这两块纯逻辑从组件里抽出来,不碰界面、不碰 DOM。
- **services(服务层)**:整个项目**唯一**「假装自己是后端」的地方。用户问一句话,它决定该回哪套数据;将来接真后端,也是改这里。
- **mock(假数据)**:所有演示数字的唯一来源。
- **utils(工具箱)**:跟界面无关的通用能力(协议转换、地图唤起、坐标换算)。

> 小提醒:`src/pages/index/` 是个**空文件夹**,没在用,别往里加东西。真正的页面只有 `pages/chat/index` 这一个(见 `pages.json`)。

---

## 第 4 节:【主线】一次完整对话,数据是怎么一步步流动的

**这一节是整份文档的心脏。** 我们跟着「用户点了一下发送按钮」这个动作,把数据从起点一路追到界面。看懂这一节,你就看懂了这个 Demo。

先看一张总览时序图,再一步步拆:

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as 页面 chat/index.vue
    participant S as 服务层 agentService
    participant M as Mock 数据 demoData
    participant MI as MessageItem
    participant C as 图表/地图/文本组件

    U->>P: 点发送(输入了"查看各大区订单分布")
    P->>P: messages 里 push 用户消息 + 助手"思考中"占位
    P->>S: sendChatMessage({text, anchorTime})
    S->>S: routeIntent(text) 按关键词挑剧本
    S->>M: 取出对应 chart/markdown/location 数据
    S-->>P: 返回 { blocks: [...] } 已经 normalizeBlocks 归一好
    P->>P: blocks 组装进消息, 状态改 streaming
    P->>C: 打字机逐帧把 markdown 文本"打"出来
    P->>MI: 文本打完 → 其余区块 visible=true 淡入
    MI->>C: 按 type 分发: chart→DrillChartCard, location→地图卡...
    U->>C: 点柱状图某根柱子 → 触发下钻(见第 5 节)
```

### 步骤 1:用户点发送

`chat/index.vue` 底部有个输入框和一个「发送」按钮。点按钮触发 `onSend()` → 调用 `sendMessage(inputText.value)`。

`sendMessage` 开头有两道保险:文本为空 / 正在发送中(`sending` 锁是 true),就直接 return。这防止了你「狂点发送」发出重复请求。

### 步骤 2:先在界面上「占两个坑」

```js
messages.value.push({ id: genId(), role: 'user', text })        // 用户的气泡
messages.value.push({ id: genId(), role: 'assistant',
                      status: 'thinking', anchorTime: ..., blocks: [] }) // 助手的"思考中"占位
```

往消息数组里塞两条:一条是用户刚说的话,一条是助手消息——但这条助手消息此刻**只有壳、`status` 是 `thinking`(正在思考)**、`blocks` 是空数组。界面立刻就会显示一个「正在思考与查询数据…」的三点动画。

> ⚠️ 一个新手必踩的坑,代码里特意写了注释:`push` 之后**不能直接用刚 push 的那个对象**去改,必须再从数组里按位置取出来:
> ```js
> const assistantMsg = messages.value[messages.value.length - 1]
> ```
> 原因是 `messages` 是个被 Vue「盯着」的响应式数组,你 `push` 进去的那个原始对象,和数组里那个「被盯着的副本」不是同一个。**只有去改数组里那个副本,界面才会更新。** 这是 Vue 的响应式机制,记住这个「push 完再按索引取回来」的套路就行。

### 步骤 3:一边等数据,一边保证「思考态」够久

```js
const [res] = await Promise.all([
    sendChatMessage({ text, anchorTime: anchorTime.value }), // 真的去"问后端"
    sleep(600)                                                // 同时硬等 600ms
])
```

`Promise.all` 的意思是「这几件事**同时**做,都做完才往下走」。为什么明明 Mock 只需要 500ms,还要 `sleep(600)`?——为了让那个「正在思考」的动画**至少显示满 600ms**,体验上更真实(不至于闪一下就没了)。

### 步骤 4(关键):服务层怎么「决定回答什么」

进入 `src/services/agentService.js`。`sendChatMessage` 先看一个开关 `USE_MOCK`:

- `USE_MOCK = true`(现在):走本地假数据。
- `USE_MOCK = false`:改成真的 `uni.request` 去请求后端 `/api/agent/chat`。**注意两条分支最后都会调用同一个 `normalizeBlocks`**,所以下游代码完全不用管数据是真是假——这就是「一键切真后端」的设计。

假数据分支的核心是 `routeIntent(text)`:**先把句子转小写存进 `t`,再用一堆正则表达式,按你话里的关键词「挑剧本」**。

```js
if (/站点\s*b/.test(t))                          { ... 站点 B 特指,单独一张地图卡 ... }
if (/地图|位置|站点|导航|在哪|坐标|路线/.test(t))   { ... 返回站点/地图卡 ... }
if (/趋势|折线|曲线|渠道|变化|环比/.test(t))        { ... 返回趋势折线图 ... }
if (/大区|区域|省份|华东|华南|华北/.test(t))        { ... 返回大区那张图的数据 ... }
if (/订单|汇总|柱状|大类|占比|分布|统计/.test(t))    { ... 返回订单大类柱状图 ... }
```

> 顺序有讲究,原则是**先专后泛**,这里有两处:① 「站点 B」必须排在「地图」前面,否则它会被子串「站点」抢走,回一张普通站点卡;② 「大区」必须排在「订单」前面,因为大区那句里也有「订单/分布」之类的词,晚了会被后面的分支吞掉。(上面是简化版,完整正则与逐条注释见源码 `agentService.js` 的 `routeIntent`)

挑中剧本后,它从 `src/mock/demoData.js` 里取出对应那份数据(比如 `regionSummaryChart` 这个柱状图对象 + `regionMarkdown` 这段说明文字),组装成一个 `blocks` 数组返回。

**`blocks` 是什么?** 这是本项目的「消息协议」,也是理解数据流的钥匙——往下看第 5 小节。

### 步骤 5:【协议】一条 AI 回复 = 一串 blocks

一条助手回复不是一个字符串,而是一个**有序数组 `blocks`**,每一项都有一个 `type`,代表「这一块该渲染成什么」:

| block.type | 这块是什么 | 由哪个组件渲染 |
| :-- | :-- | :-- |
| `markdown` | 一段文本(可能含表格) | `MarkdownBlock.vue` |
| `chart` | 一张可下钻的图表 | `DrillChartCard.vue` |
| `location` | 一张内嵌地图卡片 | `EmbeddedMapCard.vue` |
| `actions` | 一排追问小胶囊 | `ActionChips.vue` |

所以「查看各大区订单分布」这条回复,`blocks` 大概长这样(简化):

```js
[
  { type: 'markdown', content: '### 各大区订单量分布\n...' },
  { type: 'chart', chartType: 'bar', title: '各大区订单量分布',
    xAxis: ['华东','华南','华北','西南','东北'],
    series: [{ name:'订单量', data:[{id:'r_east', value:1280, hasChildren:true}, ...] }] },
  { type: 'actions', items: [{label:'查看近7日趋势', prompt:'...'}, ...] }
]
```

**图表长什么样,是「数据」而不是「图片」**——`xAxis` 是横轴标签,`series[0].data` 是每根柱子(带 `value` 数值和 `hasChildren` 能不能再下钻的标记)。ECharts 拿到这些数据才会画出来。

### 步骤 6:【归一】`normalizeBlocks`——所有格式在这里收敛成 blocks 数组

这里有个「因为有两种交付方式,所以需要归一」的设计,先建立印象,细节第 5 节展开:

服务层回话有**两种可能的格式**:
- 直接给一个规规矩矩的 **blocks 数组**;
- 或者给**一整段 Markdown 字符串**,图表数据用 ` ```chart-json ``` ` 代码块「内联」在里面(第 5 节细讲)。

`normalizeBlocks`(`src/utils/markdownParser.js`)就是**唯一的收敛口**:不管你喂进来是数组还是字符串,它都吐出一个干净的 blocks 数组。所以**页面永远只认 blocks 数组这一种东西**,后端怎么变都不用动页面。这就是「协议归一统一挂在服务层出口」的含义。

### 步骤 7:拿到数据后,页面给 blocks 做「进场准备」

回到 `chat/index.vue`。数据到手后,页面把 blocks 存进那条助手消息,并给每块偷偷加上几个**运行态字段**:

```js
assistantMsg.blocks = res.blocks.map(b => {
  if (b.type === 'markdown') return { ...b, full: b.content, content: '', visible: true }
  return { ...b, visible: false, active: false }
})
```

这几个字段是**前端自己加的,不是后端给的**,理解了它们就理解了整个「分步进场」的节奏:

| 字段 | 含义 | 谁在用 |
| :-- | :-- | :-- |
| `visible` | 这一块现在**该不该显示** | 控制淡入顺序 |
| `full` | (文本块)完整的原文 | 打字机照着它逐字放 |
| `content` | (文本块)当前已显示出来的部分 | 打字机每帧往里追加 |
| `active` | (图表块)现在**挂真图**还是显示占位 | 控制内存(见步骤 10) |

看出来了吗?**Markdown 文本块 `visible` 立刻 true(马上开始打字),其余块 `visible=false`(先藏起来,等字打完再亮)。** 这就是「先出文字、后出图表」的效果来源。

### 步骤 8:打字机——把 `content` 从空「喂」到满

```js
typeMarkdown(mdBlock.full, {
  interval: 30,                          // 每 30ms 一帧
  onChunk: partial => { mdBlock.content = partial }, // 每帧把已输出的部分塞进 content
  onDone: () => finishAssistantMessage(assistantMsg) // 打完 → 收尾
})
```

`useTypewriterStream.js` 里每 30ms 做一次:把 `content` 追加几个字。因为 `content` 是被 Vue 盯着的 `mdBlock.content` 的宿主对象,它一变,`MarkdownBlock` 组件就自动重画——于是你看到字在「长」出来。

> 一个不那么新手但很重要的设计:每帧追加几个字**不是固定的**。短文本还是每次 2~4 个字(观感自然),但**长文本会自动加大步长**,把「总帧数」钉死在约 70 帧(`TARGET_FRAMES = 70`)。为什么?因为每帧都会触发一次「整篇 Markdown 重新解析 + 重画」,如果固定字数,越长的文本总渲染次数越夸张(O(n²))。这个细节你只要能复述出「**固定帧数是为了给渲染次数封顶**」就够了。

### 步骤 9:字打完了 → `finishAssistantMessage` 让其余区块登场

```js
assistantMsg.status = 'done'
assistantMsg.blocks.forEach(b => { if (b.type !== 'markdown') b.visible = true }) // 图表/地图/胶囊全部点亮
sending.value = false      // 解锁,可以发下一条了
pruneActiveCharts()        // 维护"活跃图表窗口"(下一步讲)
```

这一步把所有 `visible=false` 的图表/地图/胶囊置成 `true`。因为它们一直挂在页面上只是没显示,现在一显示,配合 `<transition>` 就是「平滑淡入」。

### 步骤 10:活跃图表窗口——防止内存暴涨的取舍

`pruneActiveCharts()` 做一件事:**整段对话里,只让最近 3 条含图表的消息真正挂载 ECharts 实例(`active=true`),更早的图表自动退化成「点击加载交互图表」的占位卡片(`active=false`)。**

为什么要这样?因为每张活图表都很吃内存。聊了几十轮之后,屏幕上留着几十张活图表纯属浪费。所以「近 3 张是活的,老的先睡过去,点一下再醒」。

> ⚠️ 一个很隐蔽但重要的陷阱(面试/评审会追问):**「睡过去」只是把 `active` 关掉、图表主体不渲染,但那个卡片组件实例并没有被销毁。** 所以下钻层级栈和缓存**还活着**——你点占位卡唤醒它,应该**停在你原来下钻到的那一层**,而不是被打回第一层。如果把 `v-if="active"` 从「图表主体」往上挪到「整张卡片根节点」,组件就被销毁了,缓存跟着没了,现象就是「点一下占位卡,图跳回了第一层」。

### 步骤 11:`MessageItem` 按 blocks 的 type「分发」到各渲染器

数据流到这里进入组件层。`MessageItem.vue` 拿到一条 message,遍历它的 blocks,按 `type` 交给不同组件:

```html
<template v-for="block in message.blocks">
  <view v-if="block.visible">
    <MarkdownBlock  v-if="block.type==='markdown'" :content="block.content" />
    <DrillChartCard v-else-if="block.type==='chart'" :chart="block" :active="!!block.active" ... />
    <EmbeddedMapCard v-else-if="block.type==='location'" :location="block" />
    <ActionChips    v-else-if="block.type==='actions'" :items="block.items" ... />
  </view>
</template>
```

**这就是整个渲染层的骨架:一个 `v-for` + 一个 `v-if` 按类型分发。** 子组件报上来的事件会在 `MessageItem` 里**改个名字**再往上冒泡给页面:页面监听的是 `@chip-select`(源自 ActionChips 的 `@select`)、`@chart-ask` / `@chart-activate`(源自 DrillChartCard 的 `@ask` / `@activate`)、`@stop`(思考态那个「停止思考」按钮,由 `MessageItem` 自己 emit)。改名是为了让页面一眼看出事件出自哪类组件,不至于 `@select`、`@ask` 撞名。

至此,一次「问 → 答 → 逐字显示 → 图表登场」的完整链路就走完了。**这就是本 Demo 的数据流转主线。**

### 步骤 12(收尾):顶部「< 首页」——不是页面跳转,是就地复位

页面左上角那个「< 首页」按钮很容易被新手当成「返回上一页」,但这个项目**只注册了一个页面**(`pages.json` 里只有 `pages/chat/index`),首页就是对话页本身。所以这个按钮的真实语义是:**清空当前会话,把页面恢复到刚打开时的欢迎态。**

它踩过一个坑,值得记下来。最早的写法是 `uni.reLaunch({ url: '/pages/chat/index' })`,结果在 H5 上点了**没有任何反应**。原因不在事件没绑上,而在 uni-app H5 的跳转 API 依赖 vue-router,而**单页工程根本不会创建 router**(`getApp().$router` 是 `undefined`),于是内部执行 `router.replace(...)` 直接抛 TypeError,Promise 静默 reject。开发模式下控制台会先打一句警告:「当前项目为单页面工程,不能执行页面跳转 api」——**这句警告就是这类 bug 的唯一线索**。

现在 `onBackHome()` 做的是三步**就地复位**,完全不碰路由:

```js
// 1) 收口在途的流式:停掉打字机,把还没打完的助手消息标成 stopped
stopTyping()
messages.value.forEach(m => { /* thinking / streaming → status = 'stopped' */ })
// 2) 会话序号 +1:旧请求回来发现自己序号不对,就直接丢弃,不再改页面状态
sessionSeq += 1
// 3) 清空消息 → v-for 自动卸载所有图表卡片(顺带退订点击信箱、dispose 图表)
messages.value = []
inputText.value = ''
sending.value = false
```

两个要带走的结论:

- **单页 uni-app 工程里,页面跳转类 API(`reLaunch` / `redirectTo` / `navigateTo` / `switchTab`)一律不可用**,点了必报错。要「回首页」就复位状态,而不是跳路由。
- 第 2 步的 `sessionSeq` 不是多余的:你在等回答时点了返回首页,而回答可能几百毫秒后才回来。没有这道锁,旧响应会反过来把新会话的发送锁置 true、把已经清掉的消息又追加回去。

---

## 第 5 节:【核心交互】图表「下钻」是怎么做到的

如果说第 4 节是「数据怎么显示出来」,这一节就是「数据怎么跟着你的点击活起来」——这是整个 Demo 最值钱的部分。

### 5.1 先讲清「下钻」是什么

「下钻」(drill down)就是:**看一个汇总图,点其中某一项,钻进去看它的下一层明细。** 本 Demo 的大区图是三层:

```
第 0 层 各大区订单量(华东/华南/华北/西南/东北)
   └─ 点"华东" → 第 1 层 华东下面的城市(上海/杭州/南京/苏州)
                    └─ 点"上海" → 第 2 层 上海下面的渠道(直营/经销商/线上)
```

西南、东北没有下级(叶子),点它们**只高亮、不钻**。图里用 `hasChildren` 标记「这根柱子能不能钻」。

### 5.2 用一个比喻理解「层级栈」

下钻的实现核心是 `DrillChartCard` 里的 **`drillStack`(层级栈)**——一个数组,记录你「从哪一层钻到哪一层」的完整路径:

```
你在大区层:  drillStack = [大区汇总]                    (长度 1)
点华东下钻:  drillStack = [大区汇总, 华东城市]           (长度 2)
点上海下钻:  drillStack = [大区汇总, 华东城市, 上海渠道]  (长度 3)
```

**永远看数组最后一项**来决定当前画哪张图。回退(点面包屑、点返回)就是把这个数组**截短**。就像浏览器的历史记录后退——只不过这里是你手动点着退。

### 5.3 三个动作:下钻 / 跳级 / 返回

`useChartDrillDown.js`(以及同步版)对外只暴露三个操作:

- **`drillDown(clickedItem)`** —— 点了一根柱子。
  - 如果这根柱子 `hasChildren=false`(叶子):**只记一下选中项,不钻,返回 false。**
  - 如果有下级:去拿下一层数据,成功后 `push` 进 `drillStack`,返回 true。
- **`jumpToLevel(index)`** —— 点了面包屑上某个层级。用 `slice(0, index+1)` **一刀截断**数组(所以支持「跨级」直接跳回第 0 层,不用一级一级退)。
- **`goBack()`** —— 点返回按钮。数组长度 > 1 时 `pop()` 掉最后一项。

> 一个 Vue 细节:`jumpToLevel` 是**整体替换** `drillStack.value = ...slice(...)`,而不是在原数组上删删改改——因为「换引用」才能可靠地触发 Vue 重算。

### 5.4 防连点锁:为什么点快了不会乱

`drillStack` 三个入口(`drillDown`/`jumpToLevel`/`goBack`)开头都有 `if (loading.value) return`。**只要有一次下钻请求在飞,就锁住所有入口**,不让你手快点出重复层级。少了任何一个入口的锁,连点就能把同一层压两遍,面包屑就出现「华东 / 华东」这种鬼东西。

### 5.5 缓存:钻过的层,再钻秒回

异步版每次下钻都会把拿到的明细存进一个 `cacheMap`,**缓存键是 `${parentId}_${targetLevel}_${anchorTime}`**(父项 id + 目标层级 + 时间锚点)。你从华东钻到城市、再退回大区、再钻华东,第二次直接从缓存拿,不再请求。

> 呼应步骤 10 那个陷阱:`cacheMap` 挂在卡片组件实例上,**只要卡片不销毁,缓存就一直在**。

### 5.6 【重头戏】下钻数据的两种交付方式:`DRILL_MODE`

这是本 Demo 一个刻意设计的「对照组」。同一个下钻,**后端可以用两种方式把下级数据给你**,由 `agentService.js` 里的一个常量决定:

```js
export const DRILL_MODE = 'inline'   // 改成 'async' 就能 A/B 对照
```

| | **async(异步)** | **inline(内联)** ← 当前默认 |
| :-- | :-- | :-- |
| 下级数据从哪来 | 点哪根柱子,现发一个请求去查那一层 | 后端一次性把**所有层**数据都塞进回答里 |
| 下钻要不要等网络 | 要(Mock 里模拟 250ms,有 loading 遮罩) | **完全不要,零请求** |
| 首屏数据量 | 小(只给第一层) | 大(所有层一次给完) |
| 用的状态机 | `useChartDrillDown.js` | `useChartDrillDown.inline.js` |

两种模式**共用 `demoData.js` 里同一份数字**(大区场景以 `regionSummaryChart` + `regionDrillDetails` 扁平数组为唯一手写来源),所以切来切去数字不会打架。

**inline 模式怎么「一次给完所有层」?** 靠的就是第 6 小节那段单段 Markdown。

### 5.7 inline 协议:一段 Markdown 里藏了整套图

async 模式给的是规规矩矩的 blocks 数组;inline 模式给的是**一整段 Markdown 字符串**,里面用 ` ```chart-json ` 代码块把图表「内联」进去:

````markdown
### 各大区订单量分布
(正文 + 一个 Markdown 表格)

```chart-json
{ "type":"chart", "role":"chart", "chartId":"chart_region_order_01",
  "level":0, "chartType":"bar", "xAxis":["华东",...], "series":[...] }
```

```chart-json
{ "type":"chart", "role":"drill-detail", "level":1, "parentId":"r_east",
  "title":"华东 · 重点城市订单明细", ... }
```
(后面还有 7 个 drill-detail 块,把每一层都预先写好)
````

**关键约定**:主图和明细图用**同一个** ` ```chart-json ` 围栏,靠块里的 `role` 区分——
- `role: "chart"` → 这是一张**要显示**的图;
- `role: "drill-detail"` → 这**不显示**,只是给下钻预置的数据。

`normalizeBlocks`(在 `markdownParser.js`)负责把这段 Markdown 拆回 blocks:
1. `extractBlocksFromMarkdown`:正则扫出所有 ` ```chart-json ` 块,能解析成合法图表的变成 block,解析失败的就降级当普通文字显示(**不丢内容**);
2. `hoistDrillDetails`:把那些 `role="drill-detail"` 的块**摘出来,挂到它前面最近的那张主图 block 的 `details` 字段上**。

于是主图 block 就自带了一个 `details` 数组(把所有下级都预置好了)。

### 5.8 视图层怎么「自动知道」该用哪种模式

妙就妙在这里——`DrillChartCard` **根本不看 `DRILL_MODE` 这个开关**,它只看数据长什么样:

```js
const isInlineDrill = Array.isArray(props.chart.details) && props.chart.details.length > 0
const drill = isInlineDrill
  ? useChartDrillDownInline(props.chart, ...)  // 数据自带 details → 用同步版
  : useChartDrillDown(props.chart, ...)        // 否则 → 用异步版
```

**「看数据形态,而不是看全局开关」**——这是刻意的分层:交付方式的差异被服务层 + 协议层消化干净了,**一点都不渗到视图层**。而且两个版本的对外 API 长得一模一样(`drillStack/loading/drillDown/...`),所以卡片模板完全不用为两种模式写两套分支(同步版甚至导出一个恒为 `false` 的 `loading`,让那个「加载中遮罩」自然永不出现)。

> 一个约束:这个选型判断在**一个卡片实例活着期间是不变的**。想从 async 切到 inline,得改常量后**重新提问**,产生一条新消息才行,老消息不会变。

---
## 第 6 节:【进阶】为什么 App 端要这么折腾

前面讲的,H5(浏览器)端一切岁月静好。**但同一份代码编译到真机 App,图表和点击就会出各种诡异问题。** 这一节解释「为什么」和「怎么绕过去的」。这是全项目最硬核的部分——**如果你是纯零基础,可以先只读 6.1 建立概念,6.2~6.4 留着有实机经验再回来啃**,不影响你理解前 5 节。

### 6.1 App 端「逻辑层 / 视图层」是分裂的两个世界(必须先懂这个)

在 H5 里,你的 JS 代码和界面**活在同一个浏览器环境**,想操作 DOM、拿画布尺寸,随取随用。

但在 App 端,uni-app 把程序劈成**两个独立的部分**(还记得 1.1 说的「App 内部藏着 WebView」吗):

| | 逻辑层(`app-service.js`) | 视图层(`app-renderjs.js`) |
| :-- | :-- | :-- |
| 跑在哪 | 手机里的 v8 引擎(一个纯 JS 环境) | 一个真正的网页 WebView |
| 有 DOM 吗 | **没有!** 没有 `document`、没有 `requestAnimationFrame`、没有 `classList` | **有**,是真实网页环境 |
| 干什么 | 你的 Vue 逻辑、数据、`ref`/`computed` | 真正把界面画出来 |

**这条分裂带来两个致命问题:**

1. **ECharts 画不出来。** ECharts 是个「画图requires真实 `<canvas>` DOM」的库,它得调用一堆浏览器 DOM API。可这些 API **只存在于视图层,逻辑层根本没有**。所以图必须在视图层画——这就引出了 renderjs。
2. **视图层点了柱子,逻辑层不知道。** 你在图上点一下(视图层发生的事),得想办法把「点了哪根柱子」这个消息**跨世界送回逻辑层**去做下钻——这就引出了点击信箱。

### 6.2 renderjs:把「画图」这件事搬到视图层去做

`renderjs` 是 uni-app 提供的一个特殊 `<script module="..." lang="renderjs">` 块,**里面的代码会被编译进视图层、跑在真实 WebView 里**,所以它能自由操作 DOM。

`EChartWrapper.vue` 因此被设计成**双通道**(靠第 1.7 节的条件编译分开):

```html
<!-- #ifndef APP-PLUS -->  H5/小程序:直接用 uni-echarts 组件,省事
   <UniEcharts :option="option" @click="handleChartClick" />
<!-- #endif -->
<!-- #ifdef APP-PLUS -->   App 端:给一个空 <view> 当宿主,真正的画图在下面的 renderjs 里
   <view :id="canvasId" :change:option="renderModule.onOptionChange" ... />
<!-- #endif -->
```

App 端的 renderjs 模块(`EChartWrapper.vue` 底部那个 `<script lang="renderjs">`)干的事:在视图层用 `document.createElement('canvas')` 建一张**真实的 canvas**,再 `echarts.init` 把图画上去。逻辑层只负责把「要画什么」(option)递过来。

> 一个规格文档 v1 曾犯的错:v1 说「禁止手写 renderjs,全交给封装好的组件」。但真机验证发现 App 端逻辑层的 canvas 是「指令缓冲」模式(echarts 从不调 `ctx.draw()`),导致图区永远空白。**结论:App 端不得不手写 renderjs 直连真实 DOM。** 这是 v2 相对 v1 最重要的翻案之一。

### 6.3 点击信箱:一次「跨世界送信」的土办法

逻辑层拿不到视图层的点击,理论上有个官方 API 叫 `$ownerInstance.callMethod('名字', 数据)` 能从视图层回调逻辑层。**但生产包里这条路会被逻辑层静默丢掉**(依赖一个 Vue 只在开发模式才写的标记),点了没反应。

于是项目用了个「共享信箱」的土办法(`src/utils/clickMailbox.js`),利用 `plus.storage`(一个两个世界都能读写的原生存储):

```
视图层(renderjs): echarts 监听到点击
   → 先写 plus.storage['uni-echart-click-' + uid]   = 点击内容(JSON)
   → 再写 plus.storage['uni-echart-click-seq']       = uid + ':' + 时间戳

逻辑层(clickMailbox.js): 一个每 70ms 跑一次的定时器
   → 先读 seq,没变就跳过(省事);变了就逐个把各信箱的点击内容读出来、删掉、交回业务处理
```

几个「改一处就要同步改另一处」的铁律(不变量):

1. 前缀 `uni-echart-click-` 两边必须**完全一致**。
2. **必须先写内容、后写 seq**。反过来的话逻辑层可能读到「seq 变了但内容还没写好」,就丢点击了。
3. seq 读不到时退回「逐个信箱都查一遍」的笨办法——宁可多费点,不能漏。
4. `70ms` 就是从你手指点下到逻辑层反应的最大额外延迟(点一下最坏等一下下,体验上几乎无感)。
5. 因为开发模式下官方 `callMethod` 兜底通道可能和信箱**同时送到**,派发口用 `ts + dataIndex + name` 三样拼一个键去重,防止一次点击被当成两次。⚠️ 前提是**两条通道都进同一个派发口**:callMethod 调的是 `defineExpose` 暴露的那个方法名,所以 App 端暴露的必须是去重版 `dispatchChartClick`(早期直接暴露了 `handleChartClick`,等于去重只管信箱一条腿,dev 下点一次会压两层)。

### 6.4 App 端画图还有几条「踩过坑固化下来的死规矩」

因为 option 要**从逻辑层序列化传到视图层**(`JSON.stringify` 那一套),有些东西传不过去,踩过坑后写成了硬约束(见 `DrillChartCard.vue`):

- **禁止在 option 里写函数**(比如 `formatter: v => ...`、`color: (p)=>...`)。函数没法被序列化传输,会被丢掉。所以柱子的颜色改成**每根柱子自己带一个静态颜色**:`hasChildren` 的用深蓝 `#4C6FFF`,叶子用浅蓝 `#A9C4FF`。
- **`echarts.init` 必须显式传宽度、高度、`devicePixelRatio`。** 不传的话默认拿 300×150 再被 CSS 拉伸,图会变形(纵向约 2 倍、横向约 1.17 倍那种诡异的压扁/拉长)。
- **必须顶层写 `axisPointer:{show:false}` + `tooltip:{show:false}`。** 写在 tooltip 里面没用,得写在顶层。
- **柱状图要 `emphasis:{disabled:true}`。** 手机上手指抬起不会发「离开」事件,不关掉的话你点过的柱子会一直高亮着褪不掉。
- **App 端切换下钻层级时,图表宿主的 `:key` 用固定值**,让同一个 ECharts 实例被复用(只 `setOption(notMerge)` 整体重设),而不是销毁重建——重建最坏要空窗约 600ms。H5 端仍按层级换 key 重建。(这是性能取舍,记住「App 端为了不留空窗而复用实例」即可。)

### 6.5 `<transition>` 动画在 App 端要摘掉

还记得步骤 9 说图表/地图「平滑淡入」用了 `<transition>` 吗?`<transition>` 的 CSS 钩子要碰 DOM(`classList`、`requestAnimationFrame`)——**而逻辑层没有 DOM(6.1)**,会直接抛错。所以所有进场动画都被 `#ifndef APP-PLUS` 包着:**H5 有淡入,App 端没有(直接出现)。** 见 `MessageItem.vue` 和 `DrillChartCard.vue`。

> 一句话总结第 6 节:**App 端因为「逻辑层/视图层分裂」这个根本事实,凡是「碰 DOM」的能力(画图、动画)都得挪到视图层的 renderjs,凡是「跨层通信」(点击回传)都得自己搭桥(信箱)。** 这就是那一大堆 `#ifdef APP-PLUS`、renderjs、plus.storage 的全部由来。

---

## 第 7 节:地图卡片与唤起外部导航

Demo 里的 `location` block 会渲染成一张内嵌地图卡片(`EmbeddedMapCard.vue`),底部有「查看位置」和「去导航」两个按钮,点了跳到你手机里装的高德/百度/腾讯地图。上半区那张地图本身也是一整块热区,直接点它就等价于点「查看位置」。

### 7.1 为什么地图是「假」的静态图,而不用原生 `<map>`

这是刻意的设计:**卡片里根本没有真的地图,只有一张底图图片**,定位针要么已经画在图里(官方出图自带),要么由 CSS 叠一枚(仅当后端声明图里没有 marker 时)。因为原生的 `<map>` 组件在手机上是「原生层」画的,层级特别高,会**盖住**页面上的其他内容、还会**搅乱滚动手势**,在对话流这种长滚动页面里是灾难。Demo 只是要「示意一下位置」,用图片足够,还能离线。图片加载失败还会自动回退到本地底图样例(`/static/images/map-preview-sample-v2.png`)——它本身就是高德静态地图 API 的真实出图,中心自带红色大头针,所以回退时不再叠 CSS 针。

### 7.2 唤起流程(在 `mapLauncher.js` 的 `openExternalMap`)

点按钮后大致是:

1. 先检查这块数据有没有经纬度,没有就 toast「缺少站点坐标」。
2. **App 端**:当场把高德/百度/腾讯**挨个探测**一遍(`plus.runtime.isApplicationExist`,Android 用包名、iOS 用 URL Scheme)。
3. 弹一个 `uni.showActionSheet` 菜单,列表 = 你手机里装了的地图 + 一个**平台兜底末项**(iOS 是 Apple 地图;Android 是「用系统地图打开」)。
4. 你选哪个就用那个地图的 URI Scheme 跳过去(「查看位置」跳标注页,「去导航」跳路线规划页)。
5. **H5 端**:没法探测你手机装没装地图,直接打开高德网页版兜底。

> 一个和 v1 规格相反的点(v2 已翻案):**现在装了高德也不会「直接跳过高德、不弹窗」**,而是**一定弹菜单**让你自己选。这是演示需要,故意保留了选择环节。

### 7.3 坐标系:为什么点了导航位置会偏

这是地图功能最坑的地方。同一个真实地点,在不同地图上记录的经纬度**数值是不一样的**,因为各国/各厂商用了不同的「坐标系」:

- 高德、腾讯、Apple 用 **GCJ-02**(国内加密坐标)
- 百度用 **BD-09**
- GPS 原始是 **WGS-84**

如果你手里是 GCJ-02 坐标,直接丢给百度(它要 BD-09),位置会偏几百米。所以 `coordTransform.js` 提供了一套换算,`MAP_APPS` 里每个地图都标了自己的 `coordType`,唤起前统一 `transformCoord(...)` 转成目标地图要的坐标系。**每个 app 项必须带 `coordType`,漏了就会静默偏移、还不报错。**

> 还有一个真实踩坑:腾讯地图的 URI 里那个 `referer` 参数,**必须是去腾讯 lbs 官网申请的开发者 key**,填应用名会「跳转成功但地图不定位、日志零报错」。凭据本身不再写在源码里:`TENCENT_KEY` / `AMAP_KEY` 由 `src/utils/mapKeys.js` 从项目根 `.env.local` 读取(`.env.example` 是入库占位)。下面 7.4 里那张静态图用的就是同一份 `AMAP_KEY`。

### 7.4 那张静态底图的 URL 是怎么来的(`staticMapUrl.js`)

正式环境里这张图**不该由前端生成**:后端 Agent 调地图官方的 WebServiceAPI 出图,把 URL 塞进 `location` block 的 `staticMapUrl`,前端只管显示、不持有 key。

那 `staticMapUrl.js` 为什么还在?它只是 **Mock 阶段的替身**:为了让「协议里带图」和「协议里没图、走本地兜底」两条分支在 Demo 里都能真跑到,`demoData.js` 用它现拼了一张高德静态图(`provider: 'amap'`,参数 `zoom:14, size:600*300, scale:2`)。选高德而不是腾讯是两个实测数字撑起来的:同参数下图体积只有腾讯的 1/5.2(224KB vs 1.17MB),而腾讯那个 key 的**静态图日配额只有 1 次**,第二次起就只回 JSON 了(仍是 HTTP 200,只有 `<image>` 的 `@error` 能发现)→ 正好顺带验证了兜底分支。

拼 URL 有两个坑(都踩过):

- 高德的 `location` 是 **`lng,lat`**(经度在前),跟腾讯的 `lat,lng` 正好相反,写反了纬度超出 ±90 就直接不出图,没超出也只是给你一块完全不相干的区域;
- 高德的 `markers` 里那个**冒号不能省**:要写成 `mid,,:121.47,31.23`,`mid,,121.47,31.23` 会被直接拒掉。

另外,`buildStaticMapUrl` 在 key 为空、provider 不认识、或坐标缺失时**返回空串而不是抛错**——卡片看到空串就自动走本地兜底图。

---

## 第 8 节:三个「总开关」一览表

想改动/演示这个项目,记住这三个开关就够了:

| 开关 | 在哪 | 默认 | 改成另一个会怎样 |
| :-- | :-- | :-- | :-- |
| **`USE_MOCK`** | `services/agentService.js` | `true` | `false` = 不再用本地假数据,改为真发 `uni.request` 请求后端。**注意**:真后端分支目前没写 try/catch 错误处理,联调前要补上。 |
| **`DRILL_MODE`** | `services/agentService.js` | `'inline'` | `'async'` = 下钻改走独立明细接口,有 loading、点哪层查哪层。改完要**重新提问**才生效。 |
| **`anchorTime`** | `pages/chat/index.vue` 常量 | `'2025-12-31 23:59:59'` | 全局「演示基准时间」,会透传进每个请求和下钻缓存键。顶部那个日期选择器目前**整段注释停用了**,所以它恒为默认值。 |

还有个运行层面的隐性开关:`pruneActiveCharts` 里的「活跃图表窗口 = 最近 **3** 条」这个 3,是写死的。

---

## 第 9 节:术语小词典

| 术语 | 一句话解释 |
| :-- | :-- |
| **uni-app** | 一套代码编译成 H5 / App / 小程序 的跨端框架 |
| **Vue 3 / `<script setup>`** | 界面框架 / 它推荐的一种把逻辑和模板写在一起的组件写法 |
| **组件 (Component)** | 一块自管自的界面积木,一个 `.vue` 文件 |
| **Composable (`useXxx`)** | 一块可复用的「纯逻辑」,不含界面 |
| **`ref` / `computed`** | 被 Vue 盯着、会变就重画的变量 / 由别的 ref 算出来的值 |
| **props / emit** | 父传子数据 / 子报父事件 |
| **条件编译 `#ifdef APP-PLUS`** | 只在某端编译时保留的代码块 |
| **blocks** | 本项目的消息协议:一条回复 = 一串带 `type` 的区块 |
| **normalizeBlocks** | 把任意格式回答收敛成标准 blocks 数组的唯一入口 |
| **下钻 (drill down)** | 点汇总图的某项,钻进去看它的下一级明细 |
| **drillStack** | 记录「钻到哪了」的层级栈数组 |
| **async / inline 模式** | 下级数据「按需现查」 vs 「一次性全给」两种交付方式 |
| **逻辑层 / 视图层** | App 端把程序劈成的两半:一个跑逻辑(无 DOM),一个真画界面(有 DOM) |
| **renderjs** | 跑在视图层、能碰真实 DOM 的特殊脚本块,用来画 echarts |
| **点击信箱 (clickMailbox)** | App 端用 `plus.storage` 把视图层点击送回逻辑层的土办法 |
| **`plus.*`** | App 端才有的原生能力 API(存储、探测/唤起外部 app 等) |
| **GCJ-02 / BD-09 / WGS-84** | 三种坐标系,互转才不会让地图位置偏移 |

---

## 第 10 节:动手学习路径(怎么读、怎么改)

### 10.1 怎么把它跑起来看

```bash
npm install          # 买菜:装依赖
npm run dev:h5       # 先在电脑浏览器跑起来调试(最简单,不用装手机)
```

浏览器打开后,点欢迎页那 5 张演示卡片任意一张,就能看完整流程。**先用 H5 建立直观感受**,看懂了再考虑 `build:app` 上真机。

### 10.2 建议的读码顺序(由浅入深)

1. `src/pages.json` + `src/manifest.json` —— 先知道「有几个页面、这 App 叫啥」(5 分钟)。
2. `src/mock/demoData.js` —— 看数据长什么样,一个 chart block 有哪些字段(这是理解协议的最好入口)。
3. `src/services/agentService.js` 的 `routeIntent` —— 看「一句话怎么被路由到一份数据」。
4. `src/utils/markdownParser.js` 的 `normalizeBlocks` —— 看「两种格式怎么归一」。
5. `src/pages/chat/index.vue` 的 `sendMessage` —— 对照第 4 节的 12 个步骤,把主线走通(第 12 步的 `onBackHome` 是另一个入口)。
6. `src/composables/useChartDrillDown(.inline).js` —— 对照第 5 节理解层级栈。
7. 最后才是 `src/components/chart/EChartWrapper.vue` + `utils/clickMailbox.js` —— 第 6 节的跨端硬核。

### 10.3 几个「改一下就能看到效果」的小实验

- 把 `DRILL_MODE` 改成 `'async'`,重新问「查看各大区订单分布」,观察下钻时**出现了 loading 遮罩**(inline 模式没有)——两种交付方式的直观对比。
- 把 `regionSummaryChart` 里华东的 `value` 从 1280 改成 9999,看图表和文案是否跟着变(体会「数据即真相」)。
- 把某根柱子的 `hasChildren` 从 `true` 改成 `false`,它就变成点不动的叶子了。
- 在 H5 和 App 两端分别跑同一个下钻,体会第 6 节讲的「为什么两端要写两套」。

### 10.4 已知要注意的「坑位」(交接必读,来自规格第 10 节)

- 服务层**没有 try/catch**,`USE_MOCK=false` 接真后端前必须补错误处理。
- App 端点击链路目前只有「产物级」验证,**缺真机实测记录**,汇报别夸成「已真机闭环」。
- ~~`TENCENT_KEY` 是明文密钥,仓库要公开前得挪到配置里并轮换~~ → 已迁到 `.env.local`(见 7.3)。**但两枚 key 曾以明文提交进公开仓库的 git 历史,轮换必须在控制台另行完成**,删代码不等于撤销泄露;真要清理历史还需 rewrite + force push(单独决策)。

---

## 第 11 节:【底层原理】DOM 到底是什么,ECharts 为什么非用 canvas 不可

> 这一节不涉业务代码,讲的是**地基级的概念**。看完它,第 6 节那些「App 端为什么要把画图搬进 renderjs」「为什么点击回传这么费劲」就不再是「记住的规矩」,而是**能自己推导出来的必然结果**。如果你对 DOM 的理解还停留在「HTML 就是 DOM」,这一节专门补这块。

### 11.1 DOM 本质上是什么

一句话:**DOM 是浏览器把你写的 HTML 文本解析后,在内存里建出来的一棵「活的对象树」,同时是 JS 能读写这棵树的接口。它既不是那段 HTML 字符串,也不是屏幕上的像素——而是介于两者之间、可被脚本操纵的「界面数据结构」。**

拆开看它是怎么来的:

```
HTML 文本(一串字节)──浏览器解析器──▶ 一棵节点树
                                        document
                                          └─ div(一个 Element 对象)
                                              └─ canvas(另一个对象)
```

浏览器**不能拿字符串直接渲染**,必须先解析成树。树上每个节点都是一个 JS 对象(`Element`/`Text`/`Comment`,都继承自 `Node`)。于是你能:

```js
document.getElementById('c')   // 从树里取出那个节点对象
el.appendChild(...)            // 改这棵树的结构
el.style.color = 'red'         // 改这个节点的样式
```

**关键认知:DOM 是「JS ↔ 屏幕」之间唯一的官方接口。** 你想用脚本动界面,绕不开它。

再深一层:DOM 其实叠了三层含义,别混:

| 含义 | 说的是什么 |
| :-- | :-- |
| 数据结构 | 内存里那棵节点树(文档的逻辑模型) |
| API 接口 | `document`、`createElement`、`getContext`、`classList` 这些能调的方法 |
| 渲染的输入 | 这棵树会驱动后面真正的绘制流程 |

而 **DOM ≠ 像素**。改完这棵树,后面还有一整条流水线:

```
DOM 树 ┐
       ├▶ Render Tree(可见树)▶ Layout(算位置尺寸)▶ Paint(画)▶ Composite(合成)▶ 屏幕像素
CSSOM ┘
```

> 顺带把「虚拟 DOM」也钉死:Vue 的虚拟 DOM(vDOM)**只是 JS 里仿造这棵树的一个轻量副本**,它自己不是像素,最终仍要落到「真渲染后端」(浏览器改 DOM、小程序 setData、App 走桥)才能变成画面。**vDOM 每端都在跑,但「vDOM → 像素」这一步各端根本不同**——这正是第 6 节 App 端折腾的根源。

**这一节最重要的落点**:一个环境「**有没有 DOM**」,决定了「命令式操作界面的库」(如 ECharts)**能不能运行**。H5 有真 DOM、和业务同进程 → 能跑;App 逻辑层是裸 v8、**没有 `document`/没有 canvas** → 跑不了,只能靠 renderjs 搬进有真 DOM 的视图层。

### 11.2 ECharts 特殊在哪:它绕过的不是 API,而是「用元素树表示界面」

界面上「把东西画出来」有两条完全不同的哲学:

| | 声明式(Retained / DOM 元素树) | 命令式(Immediate / Canvas 画布) |
| :-- | :-- | :-- |
| 界面由什么构成 | 一棵元素树:`<div>` `<span>` `<img>` | 一块位图画布 + 一笔笔绘制指令 |
| 「一根柱子」怎么表达 | 建一个 `<div>`,给它 CSS 宽高颜色 | `ctx.fillRect(x,y,w,h)` 涂一块像素 |
| 谁负责布局绘制 | **浏览器**(算 layout、paint、合成) | **你自己**(浏览器只当你在涂色) |
| 画完之后 | 每个元素仍是独立对象,可 CSS 选、可点、可读文本 | 就是一张「死」位图,浏览器不再知道「这根柱子」 |
| 交互怎么办 | 元素自带 `click` 事件 | **自己做命中检测**(点落在哪个图元) |

ECharts 走的是**右边**这条。但要说清一个易错点:

> **ECharts 并没有「绕过 API」。它照样用 API——用的是 Canvas 2D API。而且「拿到一块 canvas」本身还得靠 DOM(`createElement('canvas')`/`getElementById`)。它降级的是「用 DOM 元素当界面构件」这件事,只把 DOM 当成『获取一块画布的手段』,剩下全自己画。**

那「直接操控数据结构」呢?——半对。ECharts 底层是 **ZRender**,它确实在内存里维护一棵自己的**图元树**(每个柱子/线/文字都是内部对象),但它**不会把这棵树变成 DOM 元素**,而是每帧把这棵树**重新涂到那块唯一的 canvas 上**。对比:

```
浏览器 DOM 路线:  你的元素树 ──浏览器内部──▶ Render Tree ──▶ 像素
ECharts 路线:     ZRender 图元树 ──ECharts 自己画──▶ 一张 canvas 位图 ──▶ 像素
```

两者都有内部数据结构,区别是**谁来把结构变成像素**:DOM 交给浏览器引擎,ECharts 自己接管。

**为什么图表非这么做不可?** 因为 DOM 元素树扛不住/表达不了图表的需求:

1. **图元多,DOM 卡死**:几千个点 + 动画 + hover,每个都当 `<div>` 做 layout+paint → 崩。
2. **要画 DOM 画不出的东西**:贝塞尔曲线、径向渐变、发光、旋转文字、动画补间——CSS 的矩形盒模型表达不了。
3. **坐标系不自由**:极坐标、地图投影、3D 透视;DOM 只有「从上到下从左到右」的文档流。
4. **图表不是语义化 UI**:一根柱子不需要被选中/读屏/当表单控件,用 DOM 模拟图形纯属浪费。

> ECharts 也有 `renderer:'svg'` 模式(真会生成一堆 SVG 元素进 DOM),但那是小图元/导出场景用的;默认 `canvas` 才是为大数据量准备的。

### 11.3 canvas 为什么性能优:贵的是「呈现」,不是「计算」

有人会问:canvas 不也得每帧算出「图长什么样」吗,凭什么还快?

因为**性能差异几乎全在『呈现』那一步,不在『算图』那一步。**

**DOM 路线——每个元素、每次变更都要跑一整套重型流水线:**

```
Style(样式级联)▶ Layout/Reflow(算盒模型)▶ Paint(光栅化)▶ Composite(GPU 合成)
```

- 样式计算:1000 根柱子 = 1000 次样式求解。
- 布局(最贵):跑树算法给每个盒子算位置尺寸,改一个元素**可能级联**触发祖先/兄弟重排。
- **Retained 对象图**:浏览器为每个元素常驻保留一整套 Node + RenderObject + LayoutObject + 事件监听,每节点几百字节到 KB,成本**随元素数线性膨胀**。
- 下钻时从「省级」切「市级」→ 增删一批 `<div>` → reflow 风暴 + GC 抖动。

**canvas 路线——算几何是廉价算术,呈现只是往一块位图发指令:**

- 算 `x=i*gap`、`h=value/max*height`……纯浮点运算,1000 根柱子的坐标算是**微秒级**。
- 画 = 1000 次 `fillRect`,批量光栅化进**同一块位图**。
- **对浏览器而言 canvas 只是「1 个 DOM 元素」**:没有逐元素样式/布局/合成,它只把这一块位图合成一次。

**胜负手一句话:**

> **canvas 是立即模式——画完就是像素,浏览器不留图元记录,所以浏览器侧成本几乎恒定(就 1 个元素),不随柱子数增长。DOM 是保留模式——浏览器要记住每个元素的完整机器,成本随元素数线性、甚至因重排级联而更差地增长。**

你担心的「每帧算图」算的是**几何数字**(几行算术),从没落到「浏览器流水线」这笔贵账上;DOM 路线恰恰是把「算几何」甩给了浏览器 layout 引擎(贵),canvas 路线自己用最便宜的算术算掉(快)。

### 11.4 canvas 的点击命中检测:成本非常小

命中检测(hover / 点哪根柱子)在 canvas 路线里要自己做,但它**极便宜**——本质就是「一点对有限图元做几个算术判断」:

```
点了 (37,120) ▶ ZRender 倒序遍历图元(带包围盒预筛)
  柱子1: 37∈[10,30]? No
  柱子2: 37∈[40,60]? No
  柱子3: ✅ 命中 ▶ 立即 return,派发
```

| 环节 | 开销 |
| :-- | :-- |
| 矩形命中 | 4 次比较 |
| 圆/扇形命中 | 1 次距离判断(+反三角) |
| 复杂路径命中 | 若干次比较(仅地图/自定义路径) |
| 最坏遍历 | O(N),但命中即早退 |

而且:
- **静止时零成本**——只有 mousemove/click 发生才触发;而 DOM 的元素结构/样式是**每时每刻都在维护**。
- ZRender 还做**脏矩形(只重绘变化区)、包围盒预筛、对象池复用(避免每帧 new/destroy 的 GC)**。
- 图元上万时 ECharts 有 `hoverLayerThreshold`(默认 3000)自动降级关掉 hover,防卡顿。

> 这正好解释了你项目里 `chart.on('click', handler)` 抓下钻点击为什么是**零性能负担**——它背后就是 ZRender 在你点下去那瞬间做几次算术判断而已。

### 11.5 把 11.1~11.4 串回本项目

- **DOM 只在有浏览器内核的地方存在**;canvas 作为 DOM 元素同理。
- ECharts 要「一块真 canvas + 逐帧 `requestAnimationFrame` 重绘 + 自己命中检测」——这要求一个**完整的、能命令式操作画布的运行时**。
- **App 逻辑层(裸 v8)没 DOM、没 canvas、没 rAF** → 这套机制彻底无处落脚 → 必须用 **renderjs 搬进视图层 WebView**(那里有真 DOM/真 canvas)。
- 而逻辑层 ↔ 视图层跨进程**只能传序列化数据**,所以:① `option` 里不能带 `formatter` 函数(函数没法 `JSON.stringify`,见 6.4);② 视图层的点击要回逻辑层,官方 callMethod 在生产包不可靠,于是才有了 `plus.storage` 点击信箱(见 6.3)。

**一句话收尾:ECharts 的性能优势(命令式 canvas)恰恰也是它跨端困难的根源——它需要『亲自执行绘制』的完整浏览器环境,而不是『递数据给框架、框架帮你画』的声明式模型。** 把这条想通,第 6 节的全部折腾就都通了。

### 11.6 虚拟 DOM 到底是什么、有什么用

既然上面反复提到「vDOM 只是仿造的副本」,那它到底值在哪?这一节把虚拟 DOM 说透。

#### 11.6.1 先破一个流传很广的误解

很多教程说「vDOM 让渲染更快」——这**至少不准确**:

> 一个高手**手写针对性的 DOM 操作**(只改变化的那几个节点),几乎总是比 Vue 跑一遍 diff 再更新**更快**——因为 vDOM 本身还多了一层「建虚拟树 + diff」的开销。vDOM 的价值根本不在「绝对速度」。

#### 11.6.2 vDOM 的本质:逻辑层里的一份「标准图纸」

回到 11.1 的定义:Vue 在逻辑层操作的是 `{tag, props, children}` 这样的**纯 JS 对象副本**,不是真 DOM。改它本身不会让任何东西出现在屏幕上——真正发生作用的是挂在它下游的**渲染器(renderer)**。所以 vDOM 的本质是一份「平台无关、谁都能照着建」的**标准图纸**。

#### 11.6.3 vDOM 的四大用处

1. **让你能用声明式写界面(最核心)**。不用手写 `createElement`/`appendChild` 这种「一步步改 DOM」的命令,只描述「什么状态长什么样」,UI = f(状态)。你不再关心「怎么改」,只关心「该长啥样」。
2. **自动批量 + 最小化真 DOM 操作**。你把 `messages` 改十次,Vue 不会真操作十次 DOM:多次变化 → 都落到 vDOM → 一次性 diff → 算出最小补丁 → 合并一批更新。避免频繁 reflow(呼应 11.3「DOM 贵在布局重排」)。它的「快」不是天花板高,而是**地板高**——让普通水平也能拿到接近最优的性能。
3. **跨平台的抽象层(这直接是你项目的根基!)**。因为 vDOM 不绑定任何具体渲染目标,同一棵组件树可以喂给不同 renderer。
4. **可预测、好维护、好做 SSR**。状态是唯一真相,界面永远是它的纯函数映射 → 不会出现「忘了同步某个 DOM」的脏状态。

#### 11.6.4 【分工图】标准图纸 vs 各端施工队

> 一句容易说错的话:「vDOM 在底层做了针对不同终端的兼容」。**严格说,vDOM 自己不做兼容,它只是『被兼容的那份统一描述』。真正干活的是挂在它下游的各端 renderer + 编译链。**

```
        你写的 Vue3 代码(模板 + ref/computed)
                        │  ← 各端共用,完全不知道自己在哪个平台
                        ▼
        ┌───────────────────────────────┐
        │  vDOM:一棵「平台无关」的界面描述  │  ← 它的价值是「统一」,不是「兼容」
        │  纯 JS 对象 {tag,props,children} │
        └───────────────────────────────┘
                        │  同一棵树,喂给不同的「翻译器」
      ┌─────────────────┼─────────────────┐
      ▼                 ▼                 ▼
  H5 renderer      小程序 renderer     App renderer
  (改真 DOM)       (setData)          (跨层桥指令)
      │                 │                 │
  浏览器 DOM       小程序逻辑层         uni App 逻辑层→视图层
```

**「针对不同终端的兼容」是这三条 renderer + uni-app 编译链各自实现的**——对应 `package.json` 里那一堆 `@dcloudio/uni-h5`、`@dcloudio/uni-mp-weixin`、`@dcloudio/uni-app-plus` 包。**它们才是「各端适配层」。**

打个比方:vDOM 像**一份标准图纸(三视图)**,各端 renderer 像**不同工地的施工队**。图纸本身不施工、也不负责各地差异,它只是「足够通用、谁都能照着建」;真正处理「这块地怎么打地基」的是各工地施工队。

#### 11.6.5 这条分工又回头解释了 echarts 为什么折腾

- Vue/vDOM 这套标准图纸,只能画「这里摆一个 canvas 元素」这种**结构级**的东西;
- 至于画布内部每一帧涂哪些像素,**压根不在图纸的表达范围内**(vDOM 粒度是「节点」,不是「像素」)——那必须由能在视图层直接操作画布的 renderjs 自己干。
- 所以不是 uni-app 的 renderer「兼容得不够好」,而是**声明式「图纸」这类抽象天生覆盖不到命令式「逐像素绘制」这个维度**。

#### 11.6.6 一句话总结 vDOM

> 虚拟 DOM 的用处 = 让「声明式写 UI」变得省心 + 自动把更新批量化/最小化 + 提供一个平台无关的中间层(这才让 uni-app 能一套代码跑多端)。它不是为了跑赢手写 DOM,而是用一层很薄的抽象开销,换来开发体验、可维护性和跨端能力——而这份「跨端」,正是你这个 Demo 一大半复杂度的源头。

> ⚠️ 表述要准:不要说「vDOM 做了各端兼容」,要说「**vDOM 提供了统一描述,各端 renderer 在此基础上各自做兼容**」。

---

## 一页纸总结(读完再回头看这段)

- **技术构成**:`uni-app(Vue3) 一套代码 → 编译成 H5 + App`。分层是「页面(大脑)/ 组件(界面积木)/ composables(逻辑积木)/ services(假装后端)/ mock(数据)/ utils(工具)」六层职责。图表用 echarts,Markdown 用 markdown-it + mp-html。
- **数据流转(一条主线)**:用户发送 → 页面 push 用户消息 + 思考态占位 → 服务层 `routeIntent` 按关键词挑剧本、`normalizeBlocks` 归一成 blocks → 页面给 blocks 加运行态字段 → 打字机逐帧吐文本 → 文本打完其余区块淡入 → `MessageItem` 按 `type` 分发给各渲染组件 → 用户点柱子触发下钻(改 `drillStack` 换图)。
- **两个精妙设计**:① 下钻的 **async / inline 两种交付**被服务层+协议层消化,视图层靠「数据有没有 details」自动选型、零分叉;② App 端因**逻辑层/视图层分裂**,把画图搬进 renderjs、把点击回传做成 storage 信箱。
- **一个真踩过的坑**:项目只注册了一个页面,所以页面跳转类 API 在 H5 上根本不可用——顶部「< 首页」靠的是**就地复位会话状态**,不是路由跳转(见第 4 节步骤 12)。

把这几句话加上第 4、5 节吃透,你就已经能向别人完整讲清这个 Demo 了。祝学习顺利。
