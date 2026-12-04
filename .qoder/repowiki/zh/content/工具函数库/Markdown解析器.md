# Markdown解析器

<cite>
**本文引用的文件**   
- [markdownParser.js](file://src/utils/markdownParser.js)
- [MessageItem.vue](file://src/components/chat/MessageItem.vue)
- [DrillChartCard.vue](file://src/components/chart/DrillChartCard.vue)
- [useChartDrillDown.inline.js](file://src/composables/useChartDrillDown.inline.js)
- [drilldown_inline_md_sample.md](file://drilldown_inline_md_sample.md)
- [package.json](file://package.json)
</cite>

## 更新摘要
**所做更改**   
- 新增内联协议支持，支持`drill-detail`角色和下钻明细数据
- 新增`isValidChartBlock()`函数进行图表块验证
- 新增`hoistDrillDetails()`函数处理下钻明细归并
- 新增`buildMarkdownPayload()`函数用于序列化payload
- 增强图表块验证机制，确保xAxis和series字段完整性
- 完善内联协议的完整实现和使用示例

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录：API与扩展](#附录api与扩展)

## 简介
本仓库实现了一个面向聊天场景的 Markdown 渲染与混合内容解析能力。其核心目标是将后端返回的 Markdown 文本或结构化 blocks，安全、稳定地转换为可在小程序/H5/App 多端展示的富文本内容，并支持图表、地图、动作胶囊等扩展区块的平滑接入。

该方案采用"前端预解析 + 轻量渲染"的组合：
- 使用 markdown-it 将 Markdown 预解析为 HTML；
- 通过 mp-html 在 uni-app 环境下进行跨端渲染；
- 提供兼容层，从单段 Markdown 中提取自定义代码块（如 chart-json），将其转为结构化 block，便于上层统一处理；
- **新增**：支持内联协议，一次性交付多层级下钻数据，无需异步请求。

## 项目结构
与 Markdown 解析和渲染相关的核心文件如下：
- src/utils/markdownParser.js：兼容层解析工具，负责从字符串或标准协议中抽取 blocks，支持内联协议和下钻明细处理。
- src/components/chat/MarkdownBlock.vue：Markdown 渲染组件，基于 markdown-it 预解析后交由 mp-html 展示。
- src/components/chat/MessageItem.vue：消息容器，按 blocks 类型分发渲染，包含 Markdown、图表、地图、动作胶囊等。
- src/components/chart/DrillChartCard.vue：带下钻能力的图表卡片容器，支持同步和异步两种下钻模式。
- src/composables/useChartDrillDown.inline.js：图表下钻状态机 - 同步版(一次性内联交付)。
- drilldown_inline_md_sample.md：内联协议的完整示例文档。
- package.json：声明了 markdown-it 与 mp-html 等运行时依赖。

```mermaid
graph TB
A["页面层<br/>发送/组装消息"] --> B["MessageItem.vue<br/>消息容器"]
B --> C["MarkdownBlock.vue<br/>Markdown 渲染"]
C --> D["markdown-it<br/>预解析为HTML"]
C --> E["mp-html<br/>跨端渲染"]
A --> F["markdownParser.js<br/>兼容层解析"]
F --> G["DrillChartCard.vue<br/>图表卡片"]
G --> H["useChartDrillDown.inline.js<br/>同步下钻"]
F --> I["内联协议<br/>drill-detail支持"]
```

**图示来源** 
- [MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- [MarkdownBlock.vue:14-32](file://src/components/chat/MarkdownBlock.vue#L14-L32)
- [markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)
- [DrillChartCard.vue:83-113](file://src/components/chart/DrillChartCard.vue#L83-L113)
- [useChartDrillDown.inline.js:29-55](file://src/composables/useChartDrillDown.inline.js#L29-L55)

**章节来源**
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [markdownParser.js:1-169](file://src/utils/markdownParser.js#L1-L169)
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)
- [useChartDrillDown.inline.js:1-113](file://src/composables/useChartDrillDown.inline.js#L1-L113)
- [drilldown_inline_md_sample.md:1-387](file://drilldown_inline_md_sample.md#L1-L387)
- [package.json:40-63](file://package.json#L40-L63)

## 核心组件
- MarkdownBlock.vue
  - 职责：接收 Markdown 文本，使用 markdown-it 预解析为 HTML，再通过 mp-html 渲染到视图。
  - 关键点：禁用内联 HTML 防注入；开启 linkify 自动识别链接；开启 breaks 换行；表格横向滚动避免撑破气泡。
- markdownParser.js
  - 职责：兼容层解析。当后端仅返回单段 Markdown 字符串时，提取约定好的自定义代码块（如 ```chart-json ... ```）并尝试解析为 chart block；失败则降级为普通 markdown 展示原文，确保不丢内容。
  - **新增功能**：支持`drill-detail`角色，新增`isValidChartBlock()`验证函数，`hoistDrillDetails()`下钻明细处理，`buildMarkdownPayload()`序列化函数。
  - 关键 API：extractBlocksFromMarkdown、normalizeBlocks、isValidChartBlock、hoistDrillDetails、buildMarkdownPayload。
- MessageItem.vue
  - 职责：消息容器，根据 blocks 的 type 分发渲染 Markdown、图表、地图、动作胶囊等；管理流式输出、淡入动画、活跃图表窗口等。
- DrillChartCard.vue
  - 职责：带下钻能力的图表卡片容器，支持同步和异步两种下钻模式，提供面包屑导航、加载遮罩、数值摘要等功能。
- useChartDrillDown.inline.js
  - 职责：图表下钻状态机 - 同步版，从本地查找表获取明细数据，无网络请求。

**章节来源**
- [MarkdownBlock.vue:14-53](file://src/components/chat/MarkdownBlock.vue#L14-L53)
- [markdownParser.js:16-169](file://src/utils/markdownParser.js#L16-L169)
- [MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- [DrillChartCard.vue:83-280](file://src/components/chart/DrillChartCard.vue#L83-L280)
- [useChartDrillDown.inline.js:29-113](file://src/composables/useChartDrillDown.inline.js#L29-L113)

## 架构总览
整体数据流：
- 页面层调用发送逻辑，构造用户消息与助手占位消息；
- 并行请求 Mock Agent，获取响应 blocks；
- 对 blocks 进行标准化处理（数组透传，字符串走兼容解析）；
- **新增**：支持内联协议，一次性交付多层级下钻数据；
- 流式阶段仅渲染 Markdown 部分，完成后淡入其他区块；
- 图表等交互区块按需激活，限制活跃实例数量以控制内存；
- **新增**：下钻明细数据通过`hoistDrillDetails()`归并到主图块的details字段。

```mermaid
sequenceDiagram
participant Page as "页面层"
participant Msg as "MessageItem.vue"
participant MD as "MarkdownBlock.vue"
participant Parser as "markdownParser.js"
participant Chart as "DrillChartCard.vue"
participant Inline as "useChartDrillDown.inline.js"
Page->>Msg : 组装消息(blocks/状态)
Page->>Page : 请求Agent(并行等待)
Page-->>Msg : 返回blocks(可能含内联协议)
Msg->>Parser : normalizeBlocks(payload)
Parser->>Parser : extractBlocksFromMarkdown()
Parser->>Parser : isValidChartBlock()验证
Parser->>Parser : hoistDrillDetails()归并明细
Parser-->>Msg : 标准化blocks
Msg->>MD : 流式传入content
MD->>MD : markdown-it 预解析为HTML
Msg->>Chart : 渲染图表卡片
Chart->>Inline : 初始化同步下钻状态机
Inline-->>Chart : 本地查找表构建完成
Msg->>Msg : 完成时淡入非markdown区块
```

**图示来源** 
- [MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- [markdownParser.js:150-169](file://src/utils/markdownParser.js#L150-L169)
- [DrillChartCard.vue:107-113](file://src/components/chart/DrillChartCard.vue#L107-L113)
- [useChartDrillDown.inline.js:46-55](file://src/composables/useChartDrillDown.inline.js#L46-L55)

## 详细组件分析

### MarkdownBlock.vue 组件分析
- 输入：content（Markdown 字符串）
- 处理：
  - 创建 markdown-it 实例，配置 html:false、linkify:true、breaks:true；
  - computed 计算 renderedHtml，实时渲染当前 content；
  - 通过 mp-html 的 tag-style 定制标题、段落、列表、表格、引用、代码等样式；
  - 外层 scroll-view 横向滚动，避免表格在窄屏下撑破聊天气泡。
- 输出：渲染后的富文本视图。

```mermaid
flowchart TD
Start(["进入组件"]) --> Init["初始化 markdown-it 实例"]
Init --> Watch["监听 content 变化"]
Watch --> Render["markdown-it 预解析为HTML"]
Render --> Style["应用 tag-style 样式"]
Style --> Display["mp-html 渲染到视图"]
Display --> End(["结束"])
```

**图示来源** 
- [MarkdownBlock.vue:14-53](file://src/components/chat/MarkdownBlock.vue#L14-L53)

**章节来源**
- [MarkdownBlock.vue:1-72](file://src/components/chat/MarkdownBlock.vue#L1-L72)

### markdownParser.js 兼容层解析分析
- 输入：payload（Array 或 String）
- 处理：
  - 若 payload 是数组，直接透传；
  - 若 payload 是字符串，使用正则提取 ```chart-json ... ``` 代码块；
  - **新增**：使用`isValidChartBlock()`验证图表块完整性（检查chartType、xAxis、series等）；
  - **新增**：支持`drill-detail`角色，将明细块标记为`type: 'drill-detail'`；
  - **新增**：`hoistDrillDetails()`将明细块归并到前面最近的主图块的details字段；
  - 解析失败时降级为 markdown 展示原文，避免内容丢失；
  - 尾部剩余文本作为 markdown block 追加。
- 输出：标准化的 blocks 数组。

```mermaid
flowchart TD
Entry(["normalizeBlocks入口"]) --> CheckType{"payload类型?"}
CheckType --> |Array| ProcessArray["处理数组"]
CheckType --> |String| Extract["extractBlocksFromMarkdown"]
CheckType --> |Other| ReturnEmpty["返回空数组"]
ProcessArray --> HasFence{"包含chart-json围栏?"}
HasFence --> |是| Expand["展开内嵌围栏"]
HasFence --> |否| KeepBlock["保持原块"]
Expand --> Hoist["hoistDrillDetails归并明细"]
KeepBlock --> Hoist
Extract --> Regex["匹配
```chart-json ... ```"]
Regex --> Validate{"isValidChartBlock验证"}
Validate --> |通过| CheckRole{"role类型?"}
Validate --> |失败| Fallback["降级为 markdown 展示原文"]
CheckRole --> |drill-detail| PushDetail["push drill-detail block"]
CheckRole --> |chart| PushChart["push chart block"]
PushDetail --> AppendRest["追加尾部剩余文本"]
PushChart --> AppendRest
AppendRest --> Hoist
Hoist --> ReturnBlocks["返回blocks数组"]
```

**图示来源** 
- [markdownParser.js:16-169](file://src/utils/markdownParser.js#L16-L169)

**章节来源**
- [markdownParser.js:1-169](file://src/utils/markdownParser.js#L1-L169)

### MessageItem.vue 消息容器分析
- 职责：
  - 根据 message.status 显示思考态、停止提示；
  - 遍历 message.blocks，按 type 分发渲染 Markdown、图表、地图、动作胶囊；
  - 流式阶段仅渲染 markdown 区块，完成后淡入其余区块；
  - 维护活跃图表窗口，限制最新 N 条消息默认挂载实例，更早的收起为占位卡片。
- 事件：chip-select、chart-ask、chart-activate、stop。

```mermaid
classDiagram
class MessageItem {
+message Object
+emit(chip-select, chart-ask, chart-activate, stop)
+renderBlocks()
}
class MarkdownBlock {
+content String
+renderedHtml String
}
class DrillChartCard {
+chart Object
+anchorTime Number
+active Boolean
+isInlineDrill Boolean
}
class EmbeddedMapCard {
+location Object
}
class ActionChips {
+items Array
}
MessageItem --> MarkdownBlock : "type=markdown"
MessageItem --> DrillChartCard : "type=chart"
MessageItem --> EmbeddedMapCard : "type=location"
MessageItem --> ActionChips : "type=actions"
```

**图示来源** 
- [MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)

**章节来源**
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)

### DrillChartCard.vue 图表卡片分析
- 职责：带下钻能力的图表卡片容器，支持同步和异步两种下钻模式。
- **新增功能**：
  - 支持内联协议，通过`isInlineDrill`判断使用同步还是异步下钻；
  - 内联模式下使用`useChartDrillDownInline`，从本地查找表获取明细数据；
  - 提供面包屑导航、加载遮罩、数值摘要、追问解读等功能。
- 下钻模式选择：
  - 如果chart block自带details数组且长度大于0，使用同步版本；
  - 否则使用异步版本，需要调用明细接口。

```mermaid
flowchart TD
Start(["图表卡片初始化"]) --> CheckDetails{"chart.details存在?"}
CheckDetails --> |是| UseInline["使用useChartDrillDownInline"]
CheckDetails --> |否| UseAsync["使用useChartDrillDown"]
UseInline --> BuildMap["构建本地查找表"]
BuildMap --> Ready["同步下钻就绪"]
UseAsync --> AsyncReady["异步下钻就绪"]
Ready --> Render["渲染图表"]
AsyncReady --> Render
Render --> Click{"用户点击?"}
Click --> |柱状图| DrillDown["执行下钻"]
Click --> |折线图| ShowSummary["显示数值摘要"]
DrillDown --> LoadData["加载明细数据"]
LoadData --> UpdateStack["更新层级栈"]
UpdateStack --> Render
ShowSummary --> Render
```

**图示来源** 
- [DrillChartCard.vue:107-113](file://src/components/chart/DrillChartCard.vue#L107-L113)

**章节来源**
- [DrillChartCard.vue:1-487](file://src/components/chart/DrillChartCard.vue#L1-L487)

### useChartDrillDown.inline.js 同步下钻分析
- 职责：图表下钻状态机 - 同步版，从本地查找表获取明细数据。
- **核心特性**：
  - 一次性内联交付，无网络请求；
  - 在setup阶段构建本地查找表；
  - drillDown全程同步返回；
  - 删除cacheMap、loading锁、try/catch等异步相关逻辑；
  - 保留层级栈、叶子拦截、数据残缺兜底等不变量。
- 本地查找表：`${parentId}_${level}` -> 明细 chart block。

```mermaid
flowchart TD
Setup["组件初始化"] --> BuildMap["buildDetailMap()"]
BuildMap --> Iterate["遍历chartBlock.details"]
Iterate --> AddToMap["添加到detailMap"]
AddToMap --> Ready["查找表构建完成"]
Ready --> DrillDown{"用户点击下钻"}
DrillDown --> CheckLeaf{"hasChildren?"}
CheckLeaf --> |否| Highlight["高亮选中项"]
CheckLeaf --> |是| FindDetail["查找对应明细"]
FindDetail --> Found{"找到明细?"}
Found --> |是| PushStack["压入层级栈"]
Found --> |否| Fallback["降级为叶子节点"]
PushStack --> Success["返回true"]
Highlight --> Fail["返回false"]
Fallback --> Fail
```

**图示来源** 
- [useChartDrillDown.inline.js:46-88](file://src/composables/useChartDrillDown.inline.js#L46-L88)

**章节来源**
- [useChartDrillDown.inline.js:1-113](file://src/composables/useChartDrillDown.inline.js#L1-L113)

## 依赖关系分析
- markdown-it：用于前端预解析 Markdown 为 HTML，关闭内联 HTML 提升安全性。
- mp-html：uni-app 环境下的富文本渲染组件，承载最终展示。
- echarts、uni-echarts：图表渲染与交互（由图表区块组件使用）。
- vue、vue-i18n：框架与国际化基础。

```mermaid
graph LR
Pkg["package.json 依赖"] --> MDIT["markdown-it"]
Pkg --> MPHTML["mp-html"]
Pkg --> ECharts["echarts"]
Pkg --> UniECharts["uni-echarts"]
Pkg --> Vue["vue"]
Pkg --> I18N["vue-i18n"]
```

**图示来源** 
- [package.json:40-63](file://package.json#L40-L63)

**章节来源**
- [package.json:40-63](file://package.json#L40-L63)

## 性能考量
- 流式渲染节流：打字机输出期间，滚动跟随节流，降低频繁重排开销。
- 活跃图表窗口限制：仅最新若干条含图表的消息默认挂载活跃实例，更早的历史图表收起为占位卡片，按需激活，防止内存暴涨。
- 表格横向滚动：通过外层 scroll-view 与 table 样式控制，避免窄屏下撑破气泡。
- 预解析缓存：markdown-it 实例在组件内复用，避免重复初始化；computed 缓存渲染结果，减少重复计算。
- 大文本处理：流式阶段仅渲染 Markdown 片段，非 Markdown 区块延迟淡入，降低首屏压力。
- **新增**：内联协议优化，一次性交付所有层级数据，避免多次网络请求；本地查找表O(1)复杂度查询。
- **新增**：图表块验证提前过滤无效数据，避免渲染失败。

[本节为通用指导，不直接分析具体文件]

## 故障排查指南
- 非法 Markdown 语法
  - 现象：流式期间残缺语法会临时按纯文本展示，完成后自动重渲。
  - 处理：MarkdownBlock 使用 markdown-it 预解析，linkify 与 breaks 提升容错；mp-html 承担最终渲染。
- 自定义代码块解析失败
  - 现象：```chart-json ... ``` 无法解析为 chart block。
  - 处理：兼容层降级为 markdown 展示原文，确保内容不丢失。
- **新增**：图表块验证失败
  - 现象：chart block缺少必要字段（chartType、xAxis、series等）。
  - 处理：isValidChartBlock()验证失败时抛出错误，降级为markdown展示原文。
- **新增**：下钻明细缺失
  - 现象：hasChildren为true但找不到对应的明细块。
  - 处理：降级为叶子节点，只高亮不压栈，控制台输出警告信息。
- **新增**：无宿主明细块
  - 现象：drill-detail块出现在任何主图之前。
  - 处理：丢弃该明细块，不影响其余内容，控制台输出警告。
- 手动停止生成
  - 现象：thinking 阶段立即终止；streaming 阶段停止打字机，保留已流出文本，后续区块不再渲染。
  - 处理：MessageItem 管理 status 与 blocks 可见性，配合页面层停止逻辑。

**章节来源**
- [MarkdownBlock.vue:24-32](file://src/components/chat/MarkdownBlock.vue#L24-L32)
- [markdownParser.js:24-33](file://src/utils/markdownParser.js#L24-L33)
- [markdownParser.js:87-112](file://src/utils/markdownParser.js#L87-L112)
- [useChartDrillDown.inline.js:72-78](file://src/composables/useChartDrillDown.inline.js#L72-L78)
- [MessageItem.vue:26-77](file://src/components/chat/MessageItem.vue#L26-L77)

## 结论
本项目以"前端预解析 + 轻量渲染"的方式实现了跨端 Markdown 富文本展示，并通过兼容层将自定义代码块转化为结构化 blocks，使上层能够统一处理多种内容类型。**新增的内联协议支持**使得多层级下钻数据可以一次性交付，避免了多次网络请求，提升了用户体验。结合流式打字机、活跃图表窗口限制、表格横向滚动等策略，在保证用户体验的同时兼顾性能与稳定性。

[本节为总结，不直接分析具体文件]

## 附录：API与扩展

### API 文档
- extractBlocksFromMarkdown(markdownText)
  - 功能：从单段 Markdown 字符串中提取 blocks，优先识别 ```chart-json ... ``` 代码块并尝试解析为 chart block；失败降级为 markdown 展示原文。
  - 参数：markdownText（string）
  - 返回：Array<{type: string, ...}>
- normalizeBlocks(payload)
  - 功能：统一预处理入口。若 payload 为数组则透传；若为字符串则走兼容解析；否则返回空数组。
  - 参数：payload（Array | String）
  - 返回：Array
- **新增**：isValidChartBlock(block)
  - 功能：验证 chart block 的最小可用性，检查 chartType、xAxis、series 等必需字段。
  - 参数：block（Object）
  - 返回：boolean
- **新增**：hoistDrillDetails(blocks)
  - 功能：将 drill-detail 块从渲染序列中摘出，并入前面最近的一个 chart block 的 details 字段。
  - 参数：blocks（Array）
  - 返回：Array（仅含 markdown/chart 的渲染序列）
- **新增**：buildMarkdownPayload(blocks, prose)
  - 功能：序列化方向，把主图块与明细块拼成一段带围栏的 Markdown 文本。
  - 参数：blocks（Array），prose（string）
  - 返回：string

**章节来源**
- [markdownParser.js:16-169](file://src/utils/markdownParser.js#L16-L169)

### 支持的 Markdown 语法特性
- 标题、段落、加粗、斜体、链接、列表（有序/无序）、引用、代码（行内/代码块）、表格等。
- **新增**：支持内联协议，在 Markdown 中嵌入 ```chart-json ... ``` 代码块，支持多层级下钻数据。
- 说明：MarkdownBlock 使用 markdown-it 预解析，linkify 自动识别链接，breaks 启用换行；mp-html 负责跨端渲染。

**章节来源**
- [MarkdownBlock.vue:24-53](file://src/components/chat/MarkdownBlock.vue#L24-L53)
- [drilldown_inline_md_sample.md:14-257](file://drilldown_inline_md_sample.md#L14-L257)

### 配置选项
- markdown-it 实例配置
  - html: false（禁用内联 HTML，防注入）
  - linkify: true（自动识别链接）
  - breaks: true（启用换行）
- mp-html tag-style
  - 针对 h3、p、strong、em、table、thead、th、td、ul、ol、li、a、blockquote、code、pre 等标签设置样式，优化可读性与布局。
- **新增**：图表块验证配置
  - 通过 isValidChartBlock() 确保 chartType、xAxis、series 等必需字段存在。

**章节来源**
- [MarkdownBlock.vue:24-53](file://src/components/chat/MarkdownBlock.vue#L24-L53)
- [markdownParser.js:24-33](file://src/utils/markdownParser.js#L24-L33)

### 扩展插件接口与自定义开发
- 添加新的语法支持
  - 在 MarkdownBlock 中扩展 markdown-it 实例（例如注册插件或自定义规则），并在 mp-html 的 tag-style 中补充对应标签样式。
- 修改默认行为
  - 调整 markdown-it 配置（如 linkify、breaks）或 mp-html 的 tag-style，以适配不同平台或主题需求。
- 新增自定义区块类型
  - 在 MessageItem 中按 block.type 分发渲染新组件；
  - 在 markdownParser 的兼容层中增加对新代码块的识别与解析逻辑，必要时降级为 markdown 展示原文。
- **新增**：支持下钻明细协议
  - 使用 `role: "drill-detail"` 标识明细块；
  - 通过 parentId 和 level 建立父子关系；
  - 利用 hoistDrillDetails() 自动归并到主图块的 details 字段。

**章节来源**
- [MarkdownBlock.vue:14-53](file://src/components/chat/MarkdownBlock.vue#L14-L53)
- [MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- [markdownParser.js:16-169](file://src/utils/markdownParser.js#L16-L169)

### 实际使用示例（路径指引）
- 基础用法：在消息容器中传入 Markdown 文本，MarkdownBlock 自动预解析并渲染。
  - 参考：[MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- 高级配置：调整 markdown-it 配置与 mp-html tag-style，以满足特定排版需求。
  - 参考：[MarkdownBlock.vue:24-53](file://src/components/chat/MarkdownBlock.vue#L24-L53)
- 自定义扩展：在兼容层中添加新代码块识别与解析逻辑，并在消息容器中分发渲染。
  - 参考：[markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)
  - 参考：[MessageItem.vue:40-69](file://src/components/chat/MessageItem.vue#L40-L69)
- **新增**：内联协议使用
  - 参考：[drilldown_inline_md_sample.md:14-257](file://drilldown_inline_md_sample.md#L14-L257)
  - 参考：[useChartDrillDown.inline.js:29-113](file://src/composables/useChartDrillDown.inline.js#L29-L113)
  - 参考：[DrillChartCard.vue:107-113](file://src/components/chart/DrillChartCard.vue#L107-L113)

### 内联协议规范
- **角色标识**：
  - `role: "chart"` → 可见图表（默认值）
  - `role: "drill-detail"` → 下钻明细数据，不直接渲染
- **关联字段**：
  - `parentId` → 指向父级数据的 id
  - `level` → 层级深度（从0开始）
  - `chartId` → 图表唯一标识符
- **数据结构**：
  - 主图块：包含完整的 xAxis 和 series 数据
  - 明细块：同样包含 xAxis 和 series，但 role 为 drill-detail
- **处理流程**：
  1. extractBlocksFromMarkdown() 解析所有 chart-json 代码块
  2. isValidChartBlock() 验证数据完整性
  3. 根据 role 区分 chart 和 drill-detail 类型
  4. hoistDrillDetails() 将明细块归并到主图块的 details 字段
  5. DrillChartCard 根据是否有 details 决定使用同步或异步下钻

**章节来源**
- [markdownParser.js:14-137](file://src/utils/markdownParser.js#L14-L137)
- [drilldown_inline_md_sample.md:261-305](file://drilldown_inline_md_sample.md#L261-L305)