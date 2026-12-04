# 策略模式 - Mock/真实后端切换

<cite>
**本文档引用的文件**
- [agentService.js](file://src/services/agentService.js)
- [demoData.js](file://src/mock/demoData.js)
- [useChartDrillDown.js](file://src/composables/useChartDrillDown.js)
- [index.vue](file://src/pages/chat/index.vue)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件聚焦于“策略模式”在 Mock 与真实后端之间的切换实现。通过一个统一的开关常量，对话消息发送与图表下钻两个核心方法对外暴露一致的调用契约，内部根据开关动态选择本地 Mock 策略或真实后端策略。文档将系统说明：
- 策略接口定义：sendChatMessage 与 getChartDrillDownDetail 的统一处理逻辑
- Mock 策略实现：意图路由、本地数据模拟、延迟模拟
- 真实后端策略：uni.request 调用、API 基地址配置、协议兼容性
- 策略切换机制：USE_MOCK 常量如何动态切换
- 扩展新策略的方法：如何添加新的数据处理策略

## 项目结构
本项目采用按功能分层组织的方式，策略相关代码集中在服务层与 Mock 数据源中，页面与组合式函数作为消费者调用统一的服务接口。

```mermaid
graph TB
subgraph "页面层"
ChatPage["chat/index.vue"]
end
subgraph "组合式函数"
DrillDown["composables/useChartDrillDown.js"]
end
subgraph "服务层(策略入口)"
AgentService["services/agentService.js"]
end
subgraph "Mock 数据源"
DemoData["mock/demoData.js"]
end
ChatPage --> AgentService
DrillDown --> AgentService
AgentService --> DemoData
```

**图示来源**
- [index.vue:90-95](file://src/pages/chat/index.vue#L90-L95)
- [useChartDrillDown.js:8-9](file://src/composables/useChartDrillDown.js#L8-L9)
- [agentService.js:1-22](file://src/services/agentService.js#L1-L22)
- [demoData.js:1-7](file://src/mock/demoData.js#L1-L7)

**章节来源**
- [index.vue:90-95](file://src/pages/chat/index.vue#L90-L95)
- [useChartDrillDown.js:8-9](file://src/composables/useChartDrillDown.js#L8-L9)
- [agentService.js:1-22](file://src/services/agentService.js#L1-L22)
- [demoData.js:1-7](file://src/mock/demoData.js#L1-L7)

## 核心组件
- 策略入口：agentService.js 导出 sendChatMessage 与 getChartDrillDownDetail，统一对外提供一致的数据获取契约；内部根据 USE_MOCK 常量在 Mock 与真实后端之间切换。
- Mock 数据源：demoData.js 提供 chart、location、markdown、actions 等块级数据结构，严格遵循前后端 JSON 契约，确保与未来真实后端协议一致。
- 消费者：
  - chat/index.vue 负责用户输入、思考态、流式 Markdown 输出、区块渲染与活跃图表窗口维护，调用 sendChatMessage。
  - useChartDrillDown.js 管理图表下钻状态机（层级栈、缓存、防连点锁），调用 getChartDrillDownDetail。

**章节来源**
- [agentService.js:18-22](file://src/services/agentService.js#L18-L22)
- [agentService.js:143-199](file://src/services/agentService.js#L143-L199)
- [demoData.js:1-7](file://src/mock/demoData.js#L1-L7)
- [index.vue:90-95](file://src/pages/chat/index.vue#L90-L95)
- [useChartDrillDown.js:8-9](file://src/composables/useChartDrillDown.js#L8-L9)

## 架构总览
下图展示从页面到服务层的调用链，以及策略入口内部的分支逻辑。

```mermaid
sequenceDiagram
participant UI as "聊天页面<br/>chat/index.vue"
participant Service as "Agent 服务层<br/>agentService.js"
participant Mock as "Mock 数据源<br/>demoData.js"
participant Backend as "真实后端 API"
UI->>Service : sendChatMessage({text, anchorTime})
alt USE_MOCK = true
Service->>Service : delay(500ms)
Service->>Mock : routeIntent(text)
Mock-->>Service : blocks (markdown/chart/location/actions)
Service-->>UI : {messageId, role, anchorTime, blocks}
else USE_MOCK = false
Service->>Backend : POST /api/agent/chat
Backend-->>Service : {messageId, role, anchorTime, blocks}
Service-->>UI : 响应数据
end
UI->>Service : getChartDrillDownDetail({chartId, parentId, targetLevel, anchorTime})
alt USE_MOCK = true
Service->>Service : delay(250ms)
Service->>Mock : drillDownDetailMap[parentId][targetLevel]
Mock-->>Service : chart block
Service-->>UI : 下一级 chart block
else USE_MOCK = false
Service->>Backend : GET /api/chart/drill-down
Backend-->>Service : chart block
Service-->>UI : 下一级 chart block
end
```

**图示来源**
- [agentService.js:143-199](file://src/services/agentService.js#L143-L199)
- [demoData.js:31-161](file://src/mock/demoData.js#L31-L161)
- [index.vue:156-217](file://src/pages/chat/index.vue#L156-L217)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)

## 详细组件分析

### 策略接口定义：sendChatMessage 与 getChartDrillDownDetail
- 统一契约：
  - sendChatMessage：接收 text 与 anchorTime，返回包含 messageId、role、anchorTime、blocks 的对象。
  - getChartDrillDownDetail：接收 chartId、parentId、targetLevel、anchorTime，返回与 type:"chart" block 结构一致的下一级数据。
- 策略分支：
  - 当 USE_MOCK = true 时，使用本地延迟与 routeIntent 生成 blocks。
  - 当 USE_MOCK = false 时，通过 uni.request 调用真实后端，并透传 anchorTime。

```mermaid
flowchart TD
Start(["进入策略入口"]) --> CheckMock{"USE_MOCK ?"}
CheckMock --> |true| MockPath["Mock 路径"]
CheckMock --> |false| RealPath["真实后端路径"]
subgraph "Mock 路径"
Delay1["delay(500ms)"] --> Route["routeIntent(text)"]
Route --> BuildBlocks["构建 blocks"]
BuildBlocks --> ReturnMock["返回 {messageId, role, anchorTime, blocks}"]
end
subgraph "真实后端路径"
Request["uni.request POST /api/agent/chat"] --> ParseRes["解析 res.data"]
ParseRes --> ReturnReal["返回响应数据"]
end
ReturnMock --> End(["结束"])
ReturnReal --> End
```

**图示来源**
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)

**章节来源**
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

### Mock 策略实现：意图路由、本地数据模拟、延迟模拟
- 意图路由 routeIntent：
  - 基于正则匹配用户输入关键词，命中不同场景（站点 B、地图/位置/站点/导航、趋势、订单汇总）。
  - 返回 markdown、chart、location、actions 等块的组合，未命中则返回兜底引导文案与动作胶囊。
- 本地数据模拟：
  - demoData.js 提供 orderSummaryChart、trendChart、siteList、drillDownDetailMap 等结构化数据，严格遵循 JSON 契约。
- 延迟模拟：
  - sendChatMessage 使用 delay(500ms)，getChartDrillDownDetail 使用 delay(250ms)，以模拟网络延迟，便于前端体验优化。

```mermaid
flowchart TD
Input["用户输入 text"] --> Normalize["标准化为小写"]
Normalize --> MatchB{"匹配 '站点\\s*b' ?"}
MatchB --> |是| SiteB["返回站点 B 的 markdown + location + actions"]
MatchB --> |否| MatchMap{"匹配 '地图|位置|站点|导航|在哪|坐标|路线' ?"}
MatchMap --> |是| MapScene["返回站点 markdown + location + actions"]
MatchMap --> |否| MatchTrend{"匹配 '趋势|折线|曲线|渠道|变化|环比' ?"}
MatchTrend --> |是| TrendScene["返回趋势 markdown + trendChart + actions"]
MatchTrend --> |否| MatchOrder{"匹配 '订单|汇总|柱状|大类|占比|分布|统计' ?"}
MatchOrder --> |是| OrderScene["返回订单 markdown + orderSummaryChart + location + actions"]
MatchOrder --> |否| Fallback["返回 fallbackMarkdown + fallbackActions"]
```

**图示来源**
- [agentService.js:85-134](file://src/services/agentService.js#L85-L134)
- [demoData.js:10-29](file://src/mock/demoData.js#L10-L29)
- [demoData.js:163-178](file://src/mock/demoData.js#L163-L178)
- [demoData.js:180-200](file://src/mock/demoData.js#L180-L200)
- [demoData.js:202-245](file://src/mock/demoData.js#L202-L245)

**章节来源**
- [agentService.js:85-134](file://src/services/agentService.js#L85-L134)
- [agentService.js:153-159](file://src/services/agentService.js#L153-L159)
- [agentService.js:180-198](file://src/services/agentService.js#L180-L198)
- [demoData.js:10-29](file://src/mock/demoData.js#L10-L29)
- [demoData.js:163-178](file://src/mock/demoData.js#L163-L178)
- [demoData.js:180-200](file://src/mock/demoData.js#L180-L200)
- [demoData.js:202-245](file://src/mock/demoData.js#L202-L245)

### 真实后端策略：uni.request 调用、API 基地址配置、协议兼容性
- API 基地址：
  - API_BASE 定义为 '/api'，仅在 USE_MOCK = false 时生效。
- 请求方式：
  - sendChatMessage：POST /api/agent/chat，携带 {text, anchorTime}。
  - getChartDrillDownDetail：GET /api/chart/drill-down，携带 {chartId, parentId, targetLevel, anchorTime}。
- 协议兼容性：
  - 真实后端返回结构与 Mock 保持一致（messageId、role、anchorTime、blocks；chart block 字段一致），确保前端无需区分数据来源。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Service as "agentService.js"
participant Server as "后端 /api/*"
Client->>Service : sendChatMessage({text, anchorTime})
Service->>Server : POST /api/agent/chat {text, anchorTime}
Server-->>Service : {messageId, role, anchorTime, blocks}
Service-->>Client : 响应数据
Client->>Service : getChartDrillDownDetail({chartId, parentId, targetLevel, anchorTime})
Service->>Server : GET /api/chart/drill-down?chartId&parentId&targetLevel&anchorTime
Server-->>Service : chart block
Service-->>Client : 下一级 chart block
```

**图示来源**
- [agentService.js:21-22](file://src/services/agentService.js#L21-L22)
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

**章节来源**
- [agentService.js:21-22](file://src/services/agentService.js#L21-L22)
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

### 策略切换机制：USE_MOCK 常量如何动态切换
- 开关定义：
  - USE_MOCK 在 agentService.js 中导出，默认值为 true。
- 切换行为：
  - sendChatMessage 与 getChartDrillDownDetail 均在函数开头判断 USE_MOCK，决定走 Mock 还是真实后端分支。
- 影响范围：
  - 所有调用这两个函数的页面与组合式函数自动获得一致的切换效果，无需修改调用方。

```mermaid
flowchart TD
Entry(["调用策略入口"]) --> ReadFlag["读取 USE_MOCK"]
ReadFlag --> Decision{"USE_MOCK ?"}
Decision --> |true| UseMock["执行 Mock 分支"]
Decision --> |false| UseReal["执行真实后端分支"]
UseMock --> ReturnA["返回 Mock 结果"]
UseReal --> ReturnB["返回真实后端结果"]
ReturnA --> End(["结束"])
ReturnB --> End
```

**图示来源**
- [agentService.js:18-22](file://src/services/agentService.js#L18-L22)
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

**章节来源**
- [agentService.js:18-22](file://src/services/agentService.js#L18-L22)
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

### 扩展新策略的方法：如何添加新的数据处理策略
- 新增策略步骤：
  - 在 agentService.js 中新增策略分支函数（例如 newStrategy()），保持与现有策略相同的输入输出契约。
  - 在 sendChatMessage 与 getChartDrillDownDetail 中增加条件分支，依据新的开关或上下文参数选择新策略。
  - 若新策略需要独立数据源，可在 mock/demoData.js 或独立模块中定义数据结构，并确保与 JSON 契约一致。
  - 在页面与组合式函数中无需改动调用方式，即可自动支持新策略。
- 注意事项：
  - 保持协议一致性：新策略返回的数据结构必须与 Mock 和真实后端保持一致。
  - 延迟与错误处理：为新策略补充合适的延迟模拟与错误提示，保证用户体验一致。

```mermaid
flowchart TD
Define["定义新策略函数"] --> Integrate["在策略入口集成新分支"]
Integrate --> Data["定义新策略数据源(可选)"]
Data --> Test["测试新策略行为"]
Test --> Deploy["部署并验证"]
```

**图示来源**
- [agentService.js:143-199](file://src/services/agentService.js#L143-L199)
- [demoData.js:1-7](file://src/mock/demoData.js#L1-L7)

**章节来源**
- [agentService.js:143-199](file://src/services/agentService.js#L143-L199)
- [demoData.js:1-7](file://src/mock/demoData.js#L1-L7)

## 依赖关系分析
- 页面层依赖服务层：
  - chat/index.vue 导入并使用 sendChatMessage。
- 组合式函数依赖服务层：
  - useChartDrillDown.js 导入并使用 getChartDrillDownDetail。
- 服务层依赖 Mock 数据源：
  - agentService.js 导入 demoData.js 中的 chart、location、markdown、actions 等数据。

```mermaid
graph LR
ChatPage["chat/index.vue"] --> AgentService["agentService.js"]
DrillDown["useChartDrillDown.js"] --> AgentService
AgentService --> DemoData["demoData.js"]
```

**图示来源**
- [index.vue:90-95](file://src/pages/chat/index.vue#L90-L95)
- [useChartDrillDown.js:8-9](file://src/composables/useChartDrillDown.js#L8-L9)
- [agentService.js:7-16](file://src/services/agentService.js#L7-L16)

**章节来源**
- [index.vue:90-95](file://src/pages/chat/index.vue#L90-L95)
- [useChartDrillDown.js:8-9](file://src/composables/useChartDrillDown.js#L8-L9)
- [agentService.js:7-16](file://src/services/agentService.js#L7-L16)

## 性能考虑
- 延迟模拟：
  - Mock 路径中为对话与下钻分别设置 500ms 与 250ms 延迟，便于前端展示思考态与局部 Loading。
- 缓存与防连点：
  - useChartDrillDown.js 使用 cacheMap 以 `${parentId}_${targetLevel}_${anchorTime}` 为键缓存明细，避免重复请求。
  - loading 标志防止连点导致的并发请求。
- 活跃图表窗口：
  - index.vue 仅对最新 3 条含图表的消息挂载活跃 ECharts 实例，更早的历史图表收起为占位卡片，降低内存占用。

**章节来源**
- [agentService.js:24-27](file://src/services/agentService.js#L24-L27)
- [agentService.js:153-159](file://src/services/agentService.js#L153-L159)
- [agentService.js:180-198](file://src/services/agentService.js#L180-L198)
- [useChartDrillDown.js:20-25](file://src/composables/useChartDrillDown.js#L20-L25)
- [useChartDrillDown.js:49-75](file://src/composables/useChartDrillDown.js#L49-L75)
- [index.vue:232-250](file://src/pages/chat/index.vue#L232-L250)

## 故障排查指南
- 下钻失败：
  - useChartDrillDown.js 在 catch 分支打印错误日志并弹出提示，检查 getChartDrillDownDetail 返回结构与协议是否一致。
- 停止思考：
  - index.vue 的 onStop 处理 thinking 与 streaming 两种状态，确保打字机停止与状态重置。
- 锚定时间：
  - anchorTime 全局透传给所有请求，确保 Mock 与真实后端均能正确解析时间基准。

**章节来源**
- [useChartDrillDown.js:69-75](file://src/composables/useChartDrillDown.js#L69-L75)
- [index.vue:272-288](file://src/pages/chat/index.vue#L272-L288)
- [agentService.js:143-160](file://src/services/agentService.js#L143-L160)
- [agentService.js:171-199](file://src/services/agentService.js#L171-L199)

## 结论
通过 USE_MOCK 常量驱动的简单分支，项目在保持统一调用契约的前提下实现了 Mock 与真实后端的无缝切换。策略入口清晰、协议一致、消费者无感知，便于后续扩展更多策略。建议在新增策略时严格遵循 JSON 契约，并补充适当的延迟与错误处理，以保证用户体验的一致性。

## 附录
- 使用场景示例：
  - 用户在聊天页面输入“查看历史订单大类汇总”，触发 sendChatMessage，Mock 模式下返回订单汇总 markdown 与 chart block，随后支持多级下钻。
  - 点击 chart block 的 hasChildren 节点，触发 getChartDrillDownDetail，Mock 模式下返回下一级 chart block，并在前端压入层级栈。

**章节来源**
- [index.vue:118-123](file://src/pages/chat/index.vue#L118-L123)
- [index.vue:156-217](file://src/pages/chat/index.vue#L156-L217)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)
- [agentService.js:143-199](file://src/services/agentService.js#L143-L199)