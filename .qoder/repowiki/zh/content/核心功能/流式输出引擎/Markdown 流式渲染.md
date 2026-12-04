# Markdown 流式渲染

<cite>
**本文档引用的文件**
- [MarkdownBlock.vue](file://src/components/chat/MarkdownBlock.vue)
- [useTypewriterStream.js](file://src/composables/useTypewriterStream.js)
- [markdownParser.js](file://src/utils/markdownParser.js)
- [index.vue](file://src/pages/chat/index.vue)
- [MessageItem.vue](file://src/components/chat/MessageItem.vue)
</cite>

## 目录

1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与优化](#性能与优化)
8. [故障排查](#故障排查)
9. [结论](#结论)
10. [附录：配置与示例](#附录配置与示例)

## 简介

本文件围绕“Markdown 流式渲染”展开，系统性说明以下能力：

- MarkdownBlock 组件的流式渲染机制：文本分片、增量更新、表格横向滚动。
- useTypewriterStream 打字机控制器：按字符片段定时追加、完成回调、中断清理。
- markdownParser 解析工具：单段 Markdown 到 blocks 的兼容解析、chart-json 自定义代码块提取。
- 区块淡入动画：非 App 端 transition 钩子、opacity 与 transform 过渡。
- 页面集成：消息状态同步、事件回调、滚动跟随、活跃图表窗口管理。
- 实际渲染示例与样式定制方法。

该方案在对话场景中实现“先出文字、后出图表/地图/动作胶囊”的分阶段体验，同时保证长文本与表格在窄屏下的可读性。

## 项目结构

与 Markdown 流式渲染直接相关的文件分布如下：

```mermaid
graph TB
A["聊天页面<br/>src/pages/chat/index.vue"] --> B["消息项容器<br/>src/components/chat/MessageItem.vue"]
B --> C["Markdown 渲染块<br/>src/components/chat/MarkdownBlock.vue"]
A --> D["打字机控制器<br/>src/composables/useTypewriterStream.js"]
A --> E["解析工具层<br/>src/utils/markdownParser.js"]
C --> F["mp-html 渲染器"]
C --> G["markdown-it 预解析"]
```

**图示来源**
- [index.vue:90-296](file://src/pages/chat/index.vue#L90-L296)
- [MessageItem.vue:1-95](file://src/components/chat/MessageItem.vue#L1-L95)
- [MarkdownBlock.vue:1-54](file://src/components/chat/MarkdownBlock.vue#L1-L54)
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

**章节来源**
- [index.vue:1-518](file://src/pages/chat/index.vue#L1-L518)
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [MarkdownBlock.vue:1-72](file://src/components/chat/MarkdownBlock.vue#L1-L72)
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

## 核心组件

### MarkdownBlock 组件

MarkdownBlock 负责将 Markdown 文本安全地渲染为 HTML，并处理流式期间的残缺语法展示与表格横向滚动。

关键点：

- 使用 markdown-it 进行前端预解析，禁用内联 HTML，开启 linkify 与换行。
- 通过 computed 计算 renderedHtml，随 content 变化自动重渲。
- 使用 mp-html 作为最终渲染器，并通过 tagStyle 注入表格、列表、引用、代码等样式。
- 外层 scroll-view 启用横向滚动，避免表格撑破气泡。

```mermaid
flowchart TD
Start(["接收 content"]) --> Compute["computed 调用 markdown-it.render()"]
Compute --> Rendered["生成 HTML 字符串"]
Rendered --> Pass["传递给 mp-html 渲染"]
Pass --> Scroll["scroll-view 横向滚动容器"]
Scroll --> Display["显示 Markdown 内容"]
```

**图示来源**
- [MarkdownBlock.vue:14-54](file://src/components/chat/MarkdownBlock.vue#L14-L54)

**章节来源**
- [MarkdownBlock.vue:1-72](file://src/components/chat/MarkdownBlock.vue#L1-L72)

### useTypewriterStream 打字机控制器

打字机控制器模拟大模型逐字输出节奏，对完整 Markdown 文本按 2~4 个字符随机分片，定时触发 onChunk 回调；完成后触发 onDone。

关键点：

- 内部维护 typingTimer 与 isTyping 状态。
- typeMarkdown 支持 interval、onChunk、onDone 选项。
- stopTyping 清除定时器并重置状态，用于用户中断或页面卸载。

```mermaid
sequenceDiagram
participant Page as "聊天页面"
participant Stream as "useTypewriterStream"
participant Block as "MarkdownBlock"
Page->>Stream : typeMarkdown(fullText, options)
Stream->>Stream : 启动定时器
loop 每帧
Stream->>Page : onChunk(partialText)
Page->>Block : 更新 content
Block-->>Page : 增量渲染 HTML
end
Stream->>Page : onDone()
Page->>Page : 完成后续区块淡入
```

**图示来源**
- [useTypewriterStream.js:13-56](file://src/composables/useTypewriterStream.js#L13-L56)
- [index.vue:197-217](file://src/pages/chat/index.vue#L197-L217)

**章节来源**
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)

### markdownParser 解析工具

解析工具提供从单段 Markdown 到 blocks 数组的兼容解析，预留 chart-json 自定义代码块提取能力。

关键点：

- extractBlocksFromMarkdown 使用正则匹配 ```chart-json ... ``` 代码块。
- 成功解析时生成 {type:'chart', ...} 区块；失败时降级为 markdown 原文，避免内容丢失。
- normalizeBlocks 统一入口：数组透传，字符串走兼容解析。

```mermaid
flowchart TD
Input(["输入 payload"]) --> CheckArray{"是否数组?"}
CheckArray --> |是| ReturnArray["返回原数组"]
CheckArray --> |否| CheckString{"是否字符串?"}
CheckString --> |否| ReturnEmpty["返回空数组"]
CheckString --> |是| Extract["extractBlocksFromMarkdown()"]
Extract --> Match{"匹配 chart-json ?"}
Match --> |是| ParseJSON["尝试 JSON.parse()"]
ParseJSON --> Valid{"包含 chartType ?"}
Valid --> |是| PushChart["push chart block"]
Valid --> |否| Fallback["降级为 markdown 原文"]
Match --> |否| Remain["尾部剩余文本"]
Remain --> PushMarkdown["push markdown block"]
PushChart --> Done(["返回 blocks"])
Fallback --> Done
PushMarkdown --> Done
```

**图示来源**
- [markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)

**章节来源**
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

## 架构总览

整体流程由聊天页面驱动，结合打字机控制器、MarkdownBlock 与解析工具，形成“思考态 → 流式文字 → 淡入其他区块”的完整链路。

```mermaid
graph TB
subgraph "页面层"
P["聊天页面 index.vue"]
M["消息项 MessageItem.vue"]
end
subgraph "流式控制"
T["打字机 useTypewriterStream.js"]
end
subgraph "渲染层"
MB["MarkdownBlock.vue"]
MP["mp-html"]
MD["markdown-it"]
end
subgraph "解析层"
PAR["markdownParser.js"]
end
P --> T
P --> M
M --> MB
MB --> MP
MB --> MD
P --> PAR
```

**图示来源**
- [index.vue:90-296](file://src/pages/chat/index.vue#L90-L296)
- [MessageItem.vue:1-95](file://src/components/chat/MessageItem.vue#L1-L95)
- [MarkdownBlock.vue:14-54](file://src/components/chat/MarkdownBlock.vue#L14-L54)
- [useTypewriterStream.js:13-56](file://src/composables/useTypewriterStream.js#L13-L56)
- [markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)

## 详细组件分析

### MarkdownBlock 组件分析

MarkdownBlock 的职责是将 Markdown 文本安全、稳定地渲染为 HTML，并在流式期间保持良好体验。

- 安全性：禁用内联 HTML，防止注入风险。
- 兼容性：linkify 自动识别链接，breaks 保留换行。
- 流式友好：computed 响应式更新，content 变化即重渲。
- 表格优化：table 使用 max-content 与 white-space: nowrap，配合 scroll-x 横向滚动。
- 样式注入：tagStyle 覆盖标题、段落、加粗、斜体、列表、链接、引用、代码、代码块等。

```mermaid
classDiagram
class MarkdownBlock {
+props.content : string
-md : MarkdownIt
-renderedHtml : computed
-tagStyle : object
+render() void
}
class MarkdownIt {
+render(text) string
}
class MpHtml {
+props.content : string
+props.tagStyle : object
+render() void
}
MarkdownBlock --> MarkdownIt : "预解析"
MarkdownBlock --> MpHtml : "最终渲染"
```

**图示来源**
- [MarkdownBlock.vue:14-54](file://src/components/chat/MarkdownBlock.vue#L14-L54)

**章节来源**
- [MarkdownBlock.vue:1-72](file://src/components/chat/MarkdownBlock.vue#L1-L72)

### 打字机控制器与页面集成

聊天页面通过 useTypewriterStream 控制 Markdown 流式输出，并在 onChunk 中节流滚动，在 onDone 中完成其余区块的淡入。

关键流程：

- 发送消息后插入助手占位消息，status 为 thinking。
- 并行请求 Mock Agent 与 sleep(600ms)。
- 组装 blocks：markdown 进入流式（full 保存完整文本，content 初始为空），其余区块 visible=false。
- 启动 typeMarkdown，interval=30ms，onChunk 更新 mdBlock.content 并节流滚动。
- onDone 调用 finishAssistantMessage，设置 status=done，非 markdown 区块 visible=true，修剪活跃图表并滚动到底部。

```mermaid
sequenceDiagram
participant User as "用户"
participant Page as "聊天页面"
participant Stream as "打字机控制器"
participant Msg as "消息对象"
participant Block as "MarkdownBlock"
User->>Page : 发送消息
Page->>Page : 插入 user 与 assistant 占位
Page->>Page : 并行请求与思考态等待
Page->>Msg : 组装 blocks(markdown full/content, others visible=false)
Page->>Stream : typeMarkdown(full, options)
Stream->>Page : onChunk(partial)
Page->>Msg : mdBlock.content = partial
Page->>Page : 节流 scrollToBottom()
Stream->>Page : onDone()
Page->>Msg : status=done, 非 markdown visible=true
Page->>Page : pruneActiveCharts(), scrollToBottom()
```

**图示来源**
- [index.vue:152-230](file://src/pages/chat/index.vue#L152-L230)
- [useTypewriterStream.js:13-56](file://src/composables/useTypewriterStream.js#L13-L56)

**章节来源**
- [index.vue:152-230](file://src/pages/chat/index.vue#L152-L230)
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)

### 区块淡入动画与 CSS 过渡

区块淡入动画在非 App 端通过 Vue transition 钩子实现，进入时 opacity 与 translateY 过渡。

要点：

- 条件编译 #ifndef APP-PLUS 包裹 transition，避免 App 端 DOM API 缺失导致异常。
- .block-fade-enter-active 定义 opacity 与 transform 的 0.4s ease 过渡。
- .block-fade-enter-from 初始状态为透明且下移 20rpx。
- 当 finishAssistantMessage 将非 markdown 区块 visible 设为 true 时，transition 生效。

```mermaid
stateDiagram-v2
[*] --> Hidden : "visible=false"
Hidden --> Entering : "visible=true"
Entering --> Visible : "transition 完成"
Visible --> Hidden : "重新隐藏"
```

**图示来源**
- [MessageItem.vue:43-68](file://src/components/chat/MessageItem.vue#L43-L68)
- [MessageItem.vue:260-268](file://src/components/chat/MessageItem.vue#L260-L268)

**章节来源**
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)

### 解析工具与自定义扩展点

markdownParser 提供标准化 blocks 与兼容解析双入口，便于后端仅返回单段 Markdown 时的平滑接入。

扩展点：

- 自定义代码块约定：```chart-json ... ```。
- 解析失败降级策略：保留原文为 markdown，避免内容丢失。
- normalizeBlocks 统一入口：数组透传，字符串走兼容解析。

```mermaid
flowchart TD
Payload(["payload"]) --> TypeCheck{"类型判断"}
TypeCheck --> |Array| Direct["直接返回"]
TypeCheck --> |String| Compat["extractBlocksFromMarkdown()"]
Compat --> Regex["正则匹配 chart-json"]
Regex --> TryParse["JSON.parse()"]
TryParse --> Success{"成功且含 chartType ?"}
Success --> |是| ChartBlock["chart block"]
Success --> |否| MarkdownFallback["markdown 原文"]
Regex --> |无匹配| Remain["尾部文本"]
Remain --> MarkdownBlock["markdown block"]
```

**图示来源**
- [markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)

**章节来源**
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

## 依赖关系分析

组件与模块之间的依赖关系如下：

```mermaid
graph LR
Index["index.vue"] --> Typewriter["useTypewriterStream.js"]
Index --> MessageItem["MessageItem.vue"]
MessageItem --> MarkdownBlock["MarkdownBlock.vue"]
MarkdownBlock --> MarkdownIt["markdown-it"]
MarkdownBlock --> MpHtml["mp-html"]
Index --> Parser["markdownParser.js"]
```

**图示来源**
- [index.vue:90-296](file://src/pages/chat/index.vue#L90-L296)
- [MessageItem.vue:83-95](file://src/components/chat/MessageItem.vue#L83-L95)
- [MarkdownBlock.vue:14-54](file://src/components/chat/MarkdownBlock.vue#L14-L54)
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

**章节来源**
- [index.vue:1-518](file://src/pages/chat/index.vue#L1-L518)
- [MessageItem.vue:1-270](file://src/components/chat/MessageItem.vue#L1-L270)
- [MarkdownBlock.vue:1-72](file://src/components/chat/MarkdownBlock.vue#L1-L72)
- [useTypewriterStream.js:1-57](file://src/composables/useTypewriterStream.js#L1-L57)
- [markdownParser.js:1-68](file://src/utils/markdownParser.js#L1-L68)

## 性能与优化

针对流式渲染的性能优化建议：

- 分片大小与间隔：当前默认 interval=30ms，每次追加 2~4 字符；可根据设备性能调整 interval 与步长。
- 滚动节流：onChunk 中节流 scrollToBottom，避免频繁滚动导致的布局抖动。
- 活跃图表窗口：仅最新 3 条含图表的消息挂载活跃实例，更早的历史图表收起为占位卡片，防止内存暴涨。
- 表格横向滚动：table 使用 max-content 与 white-space: nowrap，避免窄屏撑破气泡。
- 条件编译动画：非 App 端启用 transition，避免 App 端 DOM API 缺失带来的异常与额外开销。
- 预解析缓存：markdown-it 实例复用，避免重复初始化；computed 仅在 content 变化时重算。

[本节为通用指导，不直接分析具体文件]

## 故障排查

常见问题与定位方法：

- 流式未停止：检查 stopTyping 是否在 onStop 与 onUnload 中被调用，确保定时器被清除。
- 图表未淡入：确认 finishAssistantMessage 已将非 markdown 区块 visible 设为 true，且非 App 端 transition 未被条件编译排除。
- 表格溢出：检查 table 的 max-content 与 white-space: nowrap 是否生效，scroll-view 是否启用 scroll-x。
- 解析失败降级：若 chart-json 无法解析为有效 chart block，会降级为 markdown 原文，检查 JSON 结构与 chartType 字段。
- 滚动卡顿：确认 onChunk 中的节流逻辑是否生效，避免高频 scrollToBottom。

**章节来源**
- [index.vue:272-296](file://src/pages/chat/index.vue#L272-L296)
- [MessageItem.vue:43-68](file://src/components/chat/MessageItem.vue#L43-L68)
- [MarkdownBlock.vue:34-53](file://src/components/chat/MarkdownBlock.vue#L34-L53)
- [markdownParser.js:31-42](file://src/utils/markdownParser.js#L31-L42)

## 结论

该方案通过 MarkdownBlock、useTypewriterStream 与 markdownParser 的协同，实现了“流式文字 + 淡入区块”的对话体验。其优势在于：

- 安全性：禁用内联 HTML，降低注入风险。
- 流畅性：打字机节奏可控，滚动节流减少抖动。
- 可扩展：解析工具预留自定义代码块扩展点。
- 可维护：组件职责清晰，依赖关系明确。

建议在真实后端接入时，优先返回标准 blocks 协议；若仅返回单段 Markdown，则通过 normalizeBlocks 兼容解析，确保渲染层零改动。

[本节为总结，不直接分析具体文件]

## 附录：配置与示例

### 渲染示例路径

- 聊天页面发送消息与流式控制：[index.vue:152-230](file://src/pages/chat/index.vue#L152-L230)
- 打字机控制器接口与回调：[useTypewriterStream.js:13-56](file://src/composables/useTypewriterStream.js#L13-L56)
- MarkdownBlock 渲染与样式注入：[MarkdownBlock.vue:14-54](file://src/components/chat/MarkdownBlock.vue#L14-L54)
- 解析工具兼容解析与降级：[markdownParser.js:16-67](file://src/utils/markdownParser.js#L16-L67)
- 区块淡入动画与条件编译：[MessageItem.vue:43-68](file://src/components/chat/MessageItem.vue#L43-L68), [MessageItem.vue:260-268](file://src/components/chat/MessageItem.vue#L260-L268)

### 自定义样式配置方法

- 修改 MarkdownBlock 的 tagStyle 以覆盖标题、段落、加粗、斜体、列表、链接、引用、代码、代码块等样式。
- 调整表格样式：border-collapse、width、min-width、font-size、margin、thead、th、td 等。
- 调整滚动行为：scroll-view 的 scroll-x 与 show-scrollbar。
- 调整打字机节奏：interval 与每次追加字符数范围。
- 调整淡入动画：.block-fade-enter-active 与 .block-fade-enter-from 的过渡时长与位移。

[本节为配置指导，不直接分析具体文件]