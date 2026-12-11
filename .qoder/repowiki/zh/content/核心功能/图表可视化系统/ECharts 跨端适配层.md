# ECharts 跨端适配层

<cite>
**本文引用的文件**   
- [EChartWrapper.vue](file://src/components/chart/EChartWrapper.vue)
- [DrillChartCard.vue](file://src/components/chart/DrillChartCard.vue)
- [useChartDrillDown.js](file://src/composables/useChartDrillDown.js)
- [clickMailbox.js](file://src/utils/clickMailbox.js)
- [EmbeddedMapCard.vue](file://src/components/chat/EmbeddedMapCard.vue)
- [mapLauncher.js](file://src/utils/mapLauncher.js)
- [staticMapUrl.js](file://src/utils/staticMapUrl.js)
- [package.json](file://package.json)
- [vite.config.js](file://vite.config.js)
</cite>

## 更新摘要
**变更内容**   
- **App端点击事件重构**：`EChartWrapper`组件的App端点击事件处理已完全改用 `plus.storage` 邮箱机制（`clickMailbox.js`）替代原先不可靠的 `callMethod` 桥接，修复生产构建下的交互失败问题；
- **新增计数信箱机制**：通过序列计数器减少同步存储IPC调用，从~43次/秒降到~14次/秒，显著提升性能；
- **静态地图卡片优化**：`EmbeddedMapCard`组件统一了点击区域逻辑，上半区整块作为单一点击热区，采用新版高德静态地图示例底图（map-preview-sample-v2.png）；
- **API统一派发**：`dispatchChartClick`方法在App端提供统一的去重派发逻辑，确保双通道事件不会重复处理。

## 目录

1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [关键组件详解](#关键组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能与内存优化](#性能与内存优化)
8. [常见问题与排错](#常见问题与排错)
9. [结论](#结论)

## 简介

本仓库实现了一个面向 H5、小程序、App 三端的 ECharts 图表渲染适配层。其核心目标是：

- 在 H5 与小程序端，通过 `uni-echarts` 组件桥接统一渲染；
- 在 App 端，使用 `renderjs` 视图层直连真实 DOM Canvas，规避逻辑层 Canvas 上下文"指令缓冲"导致的空白问题；
- 以"替换 option 引用 + notMerge 整体重设"的方式驱动数据更新；
- 将点击事件从视图层回调到逻辑层，采用基于 plus.storage 的 mailbox 模式，确保生产包环境下事件稳定传递；
- 提供尺寸自适应、实例生命周期管理与内存泄漏防护策略；
- 优化的轮询间隔(70ms)和计数信箱机制，显著减少同步存储IPC调用开销；
- 统一的静态地图卡片点击行为，支持查看位置和导航两种模式。

该适配层位于图表卡片容器之下，向上暴露统一的 `option`、`height` 与 `item-click` 契约，向下屏蔽三端差异。

**章节来源**
- [EChartWrapper.vue:1-24](file://src/components/chart/EChartWrapper.vue#L1-L24)
- [EChartWrapper.vue:25-53](file://src/components/chart/EChartWrapper.vue#L25-L53)
- [package.json:57-60](file://package.json#L57-L60)

## 项目结构

图表相关代码集中在 `src/components/chart`、`src/composables` 与 `src/utils` 中：

- `EChartWrapper.vue`：跨端渲染适配层，负责 H5/小程序与 App 双通道选择、实例初始化、尺寸同步、事件桥接及 owner 实例修复；
- `DrillChartCard.vue`：带下钻能力的图表卡片容器，负责构建 `option`、处理点击、管理摘要栏与面包屑；
- `useChartDrillDown.js`：下钻状态机，维护层级栈、缓存、防连点锁与选中项；
- `clickMailbox.js`：App 端视图层到逻辑层的点击信箱工具函数，基于 plus.storage 实现可靠通信，包含计数信箱机制；
- `EmbeddedMapCard.vue`：静态地图预览卡片，统一点击区域逻辑，支持查看位置和导航功能；
- `mapLauncher.js`：外部地图探测与唤起工具，支持多种地图应用；
- `staticMapUrl.js`：静态地图 URL 构造器，支持高德和腾讯地图服务；
- `vite.config.js`：注册 `UniEcharts` 插件并排除 `uni-echarts` 预构建依赖；
- `package.json`：声明 `echarts` 与 `uni-echarts` 依赖及多端构建脚本。

```mermaid
graph TB
Drill["DrillChartCard.vue<br/>图表卡片容器"] --> Wrapper["EChartWrapper.vue<br/>跨端适配层"]
Wrapper --> UniEcharts["uni-echarts<br/>H5/小程序通道"]
Wrapper --> RenderJS["renderjs<br/>App 视图层通道"]
Wrapper --> Mailbox["clickMailbox.js<br/>Storage 信箱"]
Drill --> State["useChartDrillDown.js<br/>下钻状态机"]
Wrapper --> ECharts["echarts<br/>图表引擎"]
Vite["vite.config.js<br/>UniEcharts 插件"] --> UniEcharts
Wrapper --> OwnerFix["fixOwnerBridge<br/>owner 实例修复"]
RenderJS --> Storage["plus.storage<br/>消息存储"]
Storage --> Mailbox
Mailbox --> SeqCounter["计数信箱<br/>seq key"]
MapCard["EmbeddedMapCard.vue<br/>静态地图卡片"] --> Launcher["mapLauncher.js<br/>地图唤起"]
MapCard --> StaticMap["staticMapUrl.js<br/>静态地图URL"]
```

**图示来源**
- [EChartWrapper.vue:25-53](file://src/components/chart/EChartWrapper.vue#L25-L53)
- [DrillChartCard.vue:53-58](file://src/components/chart/DrillChartCard.vue#L53-L58)
- [useChartDrillDown.js:15-99](file://src/composables/useChartDrillDown.js#L15-L99)
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)
- [EmbeddedMapCard.vue:1-107](file://src/components/chat/EmbeddedMapCard.vue#L1-L107)
- [mapLauncher.js:1-293](file://src/utils/mapLauncher.js#L1-L293)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)

**章节来源**
- [DrillChartCard.vue:1-81](file://src/components/chart/DrillChartCard.vue#L1-L81)
- [EChartWrapper.vue:1-353](file://src/components/chart/EChartWrapper.vue#L1-L353)
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)
- [EmbeddedMapCard.vue:1-281](file://src/components/chat/EmbeddedMapCard.vue#L1-L281)
- [mapLauncher.js:1-293](file://src/utils/mapLauncher.js#L1-L293)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [vite.config.js:1-25](file://vite.config.js#L1-L25)
- [package.json:40-62](file://package.json#L40-62)

## 核心组件

### EChartWrapper：双通道渲染适配

`EChartWrapper` 是跨端适配的核心。它根据是否处于 App 环境，分别渲染：

- H5/小程序：使用 `UniEcharts` 组件，传入 `option`、`update-options`、`support-hover`、`custom-style`、`:autoresize="true"`，并在 `inited` 后重新应用一次 `option`，防止初始化竞态；
- App：渲染一个宿主 `view`，通过 `canvas-id-bridge`、`option` 与 `change:*` 桥接到 `renderModule`，由 `renderjs` 创建真实 DOM Canvas 并直接调用 `echarts.init`。

**性能优化**：新增了基于 storage 的 mailbox 事件传递机制，通过 `data-owner-uid` 属性传递组件 UID，并使用 `fixOwnerBridge` 方法修复 `$ownerInstance` 引用问题作为开发环境兜底。主通道使用 `plus.storage` 信箱进行事件传递，确保生产包环境下事件稳定可靠。**关键改进**：在更新序列计数器前先写入payload数据，确保数据同步性。

组件对外暴露 `option`、`height` 两个属性，以及 `item-click` 事件。App 端通过订阅 clickMailbox 接收点击参数，再由父组件消费。

**重要更新**：组件现在暴露 `dispatchChartClick` 方法（在App端）或 `handleChartClick` 方法（在H5/小程序端），统一了点击事件的派发逻辑，实现了跨平台的点击去重处理。

```mermaid
classDiagram
class EChartWrapper {
+Object option
+Number height
+String ownerUid
+handleInited()
+handleChartClick(params)
+dispatchChartClick(params)
+onCanvasIdBridge(id)
+onOptionChange(option)
+syncSize()
+tryInit()
+retry()
}
class ClickMailbox {
+subscribeClickMailbox(uid, handler)
+unsubscribeClickMailbox(uid)
+consume(key)
+flush()
+POLL_INTERVAL = 70ms
+SEQ_KEY = "uni-echart-click-seq"
}
class DrillChartCard {
+echartsOption
+chartHeight
+handleItemClick(params)
}
class useChartDrillDown {
+drillStack
+loading
+selectedItem
+drillDown(item)
+jumpToLevel(index)
+goBack()
}
class OwnerBridge {
+fixOwnerBridge(ownerVm, instanceVm)
+_ownerUid
+el.__ownerId
+ownerVm.$vm.ownerId
}
DrillChartCard --> EChartWrapper : "传入 option / height"
EChartWrapper --> ClickMailbox : "订阅/取消订阅"
EChartWrapper --> useChartDrillDown : "item-click 触发下钻"
EChartWrapper --> OwnerBridge : "owner 实例修复"
```

**图示来源**
- [EChartWrapper.vue:66-71](file://src/components/chart/EChartWrapper.vue#L66-L71)
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)
- [DrillChartCard.vue:250-267](file://src/components/chart/DrillChartCard.vue#L250-267)
- [useChartDrillDown.js:15-99](file://src/composables/useChartDrillDown.js#L15-L99)
- [clickMailbox.js:86-111](file://src/utils/clickMailbox.js#L86-L111)

**章节来源**
- [EChartWrapper.vue:25-53](file://src/components/chart/EChartWrapper.vue#L25-L53)
- [EChartWrapper.vue:66-71](file://src/components/chart/EChartWrapper.vue#L66-L71)
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)

### DrillChartCard：图表卡片与下钻入口

`DrillChartCard` 负责：

- 根据当前层级数据生成 `echartsOption`；
- 折线图点击时显示顶部摘要栏；
- 柱状图点击时调用下钻状态机；
- 控制图表高度、加载遮罩、面包屑与追问入口。

它不直接操作图表实例，而是通过 `EChartWrapper` 的 `option` 与 `item-click` 完成渲染与交互。

**章节来源**
- [DrillChartCard.vue:1-81](file://src/components/chart/DrillChartCard.vue#L1-L81)
- [DrillChartCard.vue:149-230](file://src/components/chart/DrillChartCard.vue#L149-L230)
- [DrillChartCard.vue:250-267](file://src/components/chart/DrillChartCard.vue#L250-L267)

### useChartDrillDown：下钻状态机

该组合式函数维护：

- `drillStack`：层级栈；
- `cacheMap`：前端明细缓存；
- `loading`：防连点锁；
- `selectedItem`：叶子节点选中项；
- `drillDown`：校验 `hasChildren`、查询缓存或接口、压栈；
- `jumpToLevel` 与 `goBack`：面包屑跳转与返回。

**章节来源**
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)

### ClickMailbox：App端点击信箱工具

`clickMailbox.js` 提供了 App 端视图层到逻辑层的可靠通信机制：

- 基于 `plus.storage` 实现跨层消息传递；
- 提供 `subscribeClickMailbox` 和 `unsubscribeClickMailbox` 方法进行订阅管理；
- **优化轮询间隔**：从150ms降低到70ms，提升点击响应速度；
- **新增计数信箱机制**：通过序列计数器减少同步存储IPC调用，活跃窗口3实例×70ms轮询从~43次/秒降到~14次/秒；
- 自动清理历史残留消息，避免重复派发；
- 支持多图表实例共享同一轮询器，提升性能。

**章节来源**
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)

### EmbeddedMapCard：静态地图卡片

`EmbeddedMapCard` 组件实现了内嵌静态地图预览功能：

- **统一点击区域**：上半区整块作为单一点击热区，点击走「查看位置」模式；
- **智能底图选择**：优先使用协议中的 `staticMapUrl`，为空或加载失败时回退本地高德示例底图（map-preview-sample-v2.png）；
- **动态大头针**：仅当后端声明图里没有 marker 时才叠加 CSS 大头针，避免双钉显示；
- **双模式操作**：下半区提供「查看位置」和「去导航」两个按钮，分别调用不同的地图唤起模式；
- **跨平台兼容**：通过 `mapLauncher.js` 支持多种地图应用的探测和唤起。

**章节来源**
- [EmbeddedMapCard.vue:1-107](file://src/components/chat/EmbeddedMapCard.vue#L1-L107)
- [EmbeddedMapCard.vue:109-281](file://src/components/chat/EmbeddedMapCard.vue#L109-L281)

## 架构总览

下图展示 H5/小程序与 App 两条渲染通道的职责边界与数据流向，包括新增的 storage 信箱模式和 owner 实例修复流程。

```mermaid
sequenceDiagram
participant Parent as "DrillChartCard"
participant Wrapper as "EChartWrapper"
participant Bridge as "uni-echarts"
participant Render as "renderjs"
participant Mailbox as "clickMailbox"
participant Storage as "plus.storage"
participant Engine as "echarts"
Parent->>Wrapper : "传入 option / height"
alt "H5/小程序"
Wrapper->>Bridge : "绑定 option / update-options / autoresize"
Bridge-->>Wrapper : "inited"
Wrapper->>Bridge : "setOption(option, notMerge)"
Bridge->>Engine : "渲染图表"
Engine-->>Bridge : "click params"
Bridge-->>Wrapper : "click params"
Wrapper-->>Parent : "emit item-click (handleChartClick)"
else "App"
Wrapper->>Render : "canvas-id-bridge / option / data-owner-uid"
Render->>Render : "fixOwnerBridge(ownerVm, instanceVm)"
Render->>Engine : "init(canvas, width, height, dpr)"
Render->>Engine : "setOption(option, notMerge)"
Engine-->>Render : "click params"
Render->>Storage : "写入payload (key=ownerUid)"
Render->>Storage : "更新计数信箱 (seq key)"
Storage-->>Mailbox : "轮询读取 (70ms间隔)"
Mailbox->>Mailbox : "检查计数变化"
Mailbox->>Wrapper : "dispatchChartClick(params)"
Wrapper->>Wrapper : "去重检查 (ts_dataIndex_name)"
Wrapper->>Wrapper : "handleChartClick(params)"
Wrapper-->>Parent : "emit item-click"
Note over Render,Wrapper : 备用通道 : callMethod (仅dev环境)
end
```

**图示来源**
- [EChartWrapper.vue:25-53](file://src/components/chart/EChartWrapper.vue#L25-L53)
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)
- [EChartWrapper.vue:166-337](file://src/components/chart/EChartWrapper.vue#L166-L337)
- [clickMailbox.js:70-79](file://src/utils/clickMailbox.js#L70-L79)

## 关键组件详解

### 条件编译与双通道选择

模板中使用 `#ifndef APP-PLUS` 与 `#ifdef APP-PLUS` 进行条件编译：

- H5/小程序：渲染 `UniEcharts`，并通过 `provideEcharts(echarts)` 显式注入 echarts 实例，同时启用 `:autoresize="true"` 自动尺寸适应；
- App：渲染宿主 `view`，通过 `change:*` 桥接 `canvasId`、`option` 到 `renderjs`，同时传递 `data-owner-uid` 用于 owner 实例修复。

这种设计使同一份组件在三端共享相同 API，同时隐藏底层差异。

**章节来源**
- [EChartWrapper.vue:25-53](file://src/components/chart/EChartWrapper.vue#L25-L53)
- [EChartWrapper.vue:75-87](file://src/components/chart/EChartWrapper.vue#L75-L87)

### renderjs 视图层编程

在 App 端，`renderjs` 运行于视图层 webview，可直接操作真实 DOM Canvas。其关键行为包括：

- `created` 初始化实例属性，避免进入响应式系统；
- `mounted` 尝试初始化；
- `beforeUnmount` 调用 `chart.dispose()` 释放实例；
- `onCanvasIdBridge` 接收宿主 id 并尝试初始化，同时调用 `fixOwnerBridge`；
- `onOptionChange` 缓存 `pendingOption`，实例就绪后 `notMerge` 整体重设；
- `syncSize` 监听容器尺寸变化并调用 `resize`；
- `tryInit` 创建 canvas、计算宽高与 dpr、`echarts.init`、`setOption`、绑定 click 事件；
- `retry` 延迟重试，最多重试固定次数。

**性能优化**：点击事件处理采用双通道机制：
- **主通道**：先通过 `plus.storage.setItem('uni-echart-click-' + ownerUid, JSON.stringify(payload))` 写入消息到 storage，**然后**更新计数信箱 `plus.storage.setItem('uni-echart-click-seq', this._ownerUid + ':' + payload.ts)`，确保数据同步性；
- **备用通道**：保留原有的 `$ownerInstance.callMethod` 作为开发环境兜底；
- **增强修复**：`fixOwnerBridge` 方法在每次事件处理时都执行，确保 owner 实例引用正确。

```mermaid
flowchart TD
Start["renderjs mounted"] --> TryInit["tryInit"]
TryInit --> HasChart{"已有 chart?"}
HasChart --> |是| End["结束"]
HasChart --> |否| GetHost["获取宿主 DOM"]
GetHost --> HostOK{"宿主存在?"}
HostOK --> |否| Retry["延迟重试"]
HostOK --> |是| CreateCanvas["创建 canvas"]
CreateCanvas --> SizeCheck{"宽高有效?"}
SizeCheck --> |否| Retry
SizeCheck --> |是| InitChart["echarts.init(width,height,dpr)"]
InitChart --> SetOption["setOption(notMerge)"]
SetOption --> BindClick["绑定 click 事件"]
BindClick --> FixOwner["fixOwnerBridge() (回退处理)"]
FixOwner --> End
subgraph ClickEvent["点击事件处理"]
ChartClick["echarts click"] --> Payload["构造payload对象"]
Payload --> WriteStorage["写入plus.storage (payload)"]
WriteStorage --> UpdateSeq["更新计数信箱 (seq)"]
UpdateSeq --> CallMethod["备用:callMethod"]
CallMethod --> Dispatch["dispatchChartClick"]
end
```

**图示来源**
- [EChartWrapper.vue:166-191](file://src/components/chart/EChartWrapper.vue#L166-L191)
- [EChartWrapper.vue:193-212](file://src/components/chart/EChartWrapper.vue#L193-L212)
- [EChartWrapper.vue:214-225](file://src/components/chart/EChartWrapper.vue#L214-L225)
- [EChartWrapper.vue:249-334](file://src/components/chart/EChartWrapper.vue#L249-L334)

### 图表实例生命周期管理

- H5/小程序：由 `uni-echarts` 内部管理实例，`handleInited` 在实例就绪后重新应用一次 `option`；
- App：`renderjs` 在 `created` 初始化状态，`mounted` 尝试初始化，`beforeUnmount` 调用 `dispose` 释放实例；
- 组件卸载钩子仅清空引用，具体 dispose 交由各渲染通道内部处理。

**章节来源**
- [EChartWrapper.vue:81-87](file://src/components/chart/EChartWrapper.vue#L81-L87)
- [EChartWrapper.vue:157-162](file://src/components/chart/EChartWrapper.vue#L157-L162)
- [EChartWrapper.vue:166-191](file://src/components/chart/EChartWrapper.vue#L166-L191)

### 数据更新机制

数据更新采用"替换 option 引用 + notMerge 整体重设"的策略：

- 父组件每次生成新的 `echartsOption` 引用；
- `EChartWrapper` 在 H5/小程序端通过 `update-options="{ notMerge: true }"` 与 `handleInited` 保证整体重设；
- App 端 `onOptionChange` 缓存 `pendingOption`，实例就绪后调用 `setOption(option, { notMerge: true })`。

这种方式避免增量合并带来的状态污染，适合层级切换场景。

**章节来源**
- [EChartWrapper.vue:28-37](file://src/components/chart/EChartWrapper.vue#L28-L37)
- [EChartWrapper.vue:81-87](file://src/components/chart/EChartWrapper.vue#L81-L87)
- [EChartWrapper.vue:199-212](file://src/components/chart/EChartWrapper.vue#L199-L212)
- [DrillChartCard.vue:149-230](file://src/components/chart/DrillChartCard.vue#L149-L230)

### 事件传递方案

**重要更新**：点击事件在不同通道中的传递路径已完全重构，实现了统一的去重派发机制：

- H5/小程序：`UniEcharts` 触发 `@click`，`handleChartClick` 上抛 `item-click`；
- App：**主通道** `renderjs` 中将点击参数写入 `plus.storage`，**然后更新计数信箱**，通过 `clickMailbox` 模块轮询消费（70ms间隔），再调用 `dispatchChartClick` 进行去重处理后上抛 `item-click`；**备用通道**保留原有的 `$ownerInstance.callMethod` 作为开发环境兜底。

`dispatchChartClick` 方法实现了点击去重机制，通过 `ts + dataIndex + name` 组合作为键值，防止重复派发导致的性能问题。

`DrillChartCard.handleItemClick` 根据图表类型区分处理：

- 折线图：更新顶部摘要栏；
- 柱状图：调用 `drillDown` 进入下钻流程。

```mermaid
sequenceDiagram
participant User as "用户"
participant Chart as "echarts"
participant Render as "renderjs"
participant Storage as "plus.storage"
participant Mailbox as "clickMailbox"
participant Wrapper as "EChartWrapper"
participant Card as "DrillChartCard"
participant State as "useChartDrillDown"
User->>Chart : "点击数据点"
Chart-->>Render : "click params"
Render->>Storage : "写入payload (ownerUid key)"
Render->>Storage : "更新计数信箱 (seq key)"
Storage-->>Mailbox : "轮询读取 (70ms)"
Mailbox->>Mailbox : "检查计数变化"
Mailbox->>Wrapper : "dispatchChartClick(params)"
Wrapper->>Wrapper : "去重检查"
Wrapper->>Wrapper : "handleChartClick(params)"
Wrapper->>Card : "emit item-click"
Card->>Card : "判断图表类型"
alt "折线图"
Card->>Card : "更新摘要栏"
else "柱状图"
Card->>State : "drillDown(item)"
State-->>Card : "压栈 / 缓存 / 提示"
end
```

**图示来源**
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)
- [EChartWrapper.vue:294-327](file://src/components/chart/EChartWrapper.vue#L294-L327)
- [clickMailbox.js:70-79](file://src/utils/clickMailbox.js#L70-L79)
- [DrillChartCard.vue:250-267](file://src/components/chart/DrillChartCard.vue#L250-L267)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)

**章节来源**
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)
- [EChartWrapper.vue:294-327](file://src/components/chart/EChartWrapper.vue#L294-L327)
- [clickMailbox.js:70-79](file://src/utils/clickMailbox.js#L70-L79)
- [DrillChartCard.vue:250-267](file://src/components/chart/DrillChartCard.vue#L250-L267)

### 静态地图卡片点击行为

`EmbeddedMapCard` 组件实现了统一的静态地图卡片点击行为：

- **整块热区**：上半区地图预览区域整体作为单一点击热区，点击走「查看位置」模式；
- **智能底图**：优先使用协议中的 `staticMapUrl`，为空或加载失败时回退到本地高德示例底图（map-preview-sample-v2.png）；
- **动态标记**：通过 `markerInImage` 属性判断是否需要叠加 CSS 大头针，避免双钉显示；
- **双模式操作**：下半区提供「查看位置」和「去导航」两个按钮，分别调用 `openExternalMap` 的不同模式；
- **跨平台支持**：通过 `mapLauncher.js` 支持高德、百度、腾讯、Apple 等多种地图应用的探测和唤起。

**章节来源**
- [EmbeddedMapCard.vue:1-107](file://src/components/chat/EmbeddedMapCard.vue#L1-L107)
- [mapLauncher.js:257-293](file://src/utils/mapLauncher.js#L257-L293)

### 跨端兼容性配置示例

- 依赖安装：`echarts` 与 `uni-echarts` 已在 `package.json` 中声明；
- Vite 插件：`vite.config.js` 引入 `UniEcharts()` 插件，并将 `uni-echarts` 加入 `optimizeDeps.exclude`；
- 条件编译：`EChartWrapper.vue` 使用 `#ifndef APP-PLUS` 与 `#ifdef APP-PLUS` 区分渲染通道；
- 选项限制：App 端 `option` 经序列化传输，不支持函数型配置（如 `formatter`），颜色需以静态值携带；
- **性能优化**：App 端通过 `data-owner-uid` 属性传递组件 UID，结合 `clickMailbox` 模块实现可靠的跨层通信，轮询间隔优化到70ms；
- **新增计数信箱**：`clickMailbox.js` 提供统一的信箱订阅/取消订阅接口，支持多图表实例共享轮询器，通过序列计数器减少IPC调用；
- **静态地图支持**：`staticMapUrl.js` 支持高德和腾讯静态地图服务，`EmbeddedMapCard` 提供统一的卡片展示和交互。

**章节来源**
- [package.json:57-60](file://package.json#L57-L60)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)
- [vite.config.js:10-14](file://vite.config.js#L10-L14)
- [EChartWrapper.vue:1-24](file://src/components/chart/EChartWrapper.vue#L1-L24)
- [DrillChartCard.vue:190-229](file://src/components/chart/DrillChartCard.vue#L190-L229)
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [EmbeddedMapCard.vue:1-107](file://src/components/chat/EmbeddedMapCard.vue#L1-L107)

## 依赖关系分析

```mermaid
graph LR
Pkg["package.json<br/>依赖声明"] --> ECharts["echarts"]
Pkg --> UniEchartsPkg["uni-echarts"]
Vite["vite.config.js"] --> UniEchartsPlugin["UniEcharts 插件"]
Drill["DrillChartCard.vue"] --> Wrapper["EChartWrapper.vue"]
Wrapper --> UniEchartsComp["uni-echarts 组件"]
Wrapper --> RenderJS["renderjs"]
Wrapper --> ECharts
Wrapper --> Mailbox["clickMailbox.js"]
Wrapper --> OwnerFix["fixOwnerBridge<br/>owner 实例修复"]
Drill --> State["useChartDrillDown.js"]
Mailbox --> Storage["plus.storage"]
Mailbox --> SeqCounter["计数信箱<br/>seq key"]
MapCard["EmbeddedMapCard.vue"] --> Launcher["mapLauncher.js"]
MapCard --> StaticMap["staticMapUrl.js"]
StaticMap --> Transform["coordTransform.js"]
```

**图示来源**
- [package.json:57-60](file://package.json#L57-L60)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)
- [DrillChartCard.vue:53-58](file://src/components/chart/DrillChartCard.vue#L53-L58)
- [EChartWrapper.vue:60-64](file://src/components/chart/EChartWrapper.vue#L60-L64)
- [EChartWrapper.vue:166-167](file://src/components/chart/EChartWrapper.vue#L166-L167)
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)
- [EmbeddedMapCard.vue:58-59](file://src/components/chat/EmbeddedMapCard.vue#L58-L59)
- [staticMapUrl.js:22](file://src/utils/staticMapUrl.js#L22)

**章节来源**
- [package.json:40-62](file://package.json#L40-62)
- [vite.config.js:1-25](file://vite.config.js#L1-L25)
- [DrillChartCard.vue:83-110](file://src/components/chart/DrillChartCard.vue#L83-L110)
- [EChartWrapper.vue:55-87](file://src/components/chart/EChartWrapper.vue#L55-L87)
- [clickMailbox.js:1-111](file://src/utils/clickMailbox.js#L1-L111)
- [EmbeddedMapCard.vue:58-59](file://src/components/chat/EmbeddedMapCard.vue#L58-L59)
- [staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)

## 性能与内存优化

### 尺寸自适应

- H5/小程序：通过 `custom-style="width: 100%; height: 100%;"` 与容器高度属性控制，`:autoresize="true"` 自动响应容器尺寸变化；
- App：`syncSize` 读取宿主 `clientWidth/clientHeight`，仅在尺寸变化时调用 `resize`，避免重复渲染；
- 初始化前检查宽高有效性，小于阈值则延迟重试，防止以 0 尺寸 init 导致空白图。

**章节来源**
- [EChartWrapper.vue:33-34](file://src/components/chart/EChartWrapper.vue#L33-L34)
- [EChartWrapper.vue:214-225](file://src/components/chart/EChartWrapper.vue#L214-L225)
- [EChartWrapper.vue:329-334](file://src/components/chart/EChartWrapper.vue#L329-L334)

### 内存泄漏防护

- App 端 `beforeUnmount` 调用 `chart.dispose()` 释放实例；
- 组件卸载钩子仅清空引用，确保各通道自行管理资源；
- `renderjs` 实例属性不进入响应式系统，减少不必要的代理开销；
- 重试上限 `MAX_RETRY` 防止无限轮询；
- **优化**：`clickMailbox` 模块在最后一个订阅者退出时自动停止轮询定时器，避免内存泄漏。

**章节来源**
- [EChartWrapper.vue:157-162](file://src/components/chart/EChartWrapper.vue#L157-L162)
- [EChartWrapper.vue:186-191](file://src/components/chart/EChartWrapper.vue#L186-L191)
- [EChartWrapper.vue:329-334](file://src/components/chart/EChartWrapper.vue#L329-L334)
- [clickMailbox.js:104-111](file://src/utils/clickMailbox.js#L104-L111)

### 渲染性能调优

- 使用 `notMerge` 整体重设 option，避免增量合并带来的复杂 diff；
- App 端显式传入 `devicePixelRatio`、`width`、`height`，避免 CSS 拉伸变形；
- 折线图启用内置 `dataZoom`，当类目较多时提升交互体验；
- 柱状图颜色以静态值携带，兼容 App 端序列化限制；
- **点击事件去重机制**，通过 `ts + dataIndex + name` 组合键防止重复派发；
- **全局轮询定时器共享**，多图表实例共用同一轮询器，减少定时器开销。

**章节来源**
- [EChartWrapper.vue:31-32](file://src/components/chart/EChartWrapper.vue#L31-L32)
- [EChartWrapper.vue:279-285](file://src/components/chart/EChartWrapper.vue#L279-L285)
- [EChartWrapper.vue:130-136](file://src/components/chart/EChartWrapper.vue#L130-L136)
- [DrillChartCard.vue:176-177](file://src/components/chart/DrillChartCard.vue#L176-L177)
- [DrillChartCard.vue:213-229](file://src/components/chart/DrillChartCard.vue#L213-L229)
- [clickMailbox.js:32-35](file://src/utils/clickMailbox.js#L32-L35)

### 计数信箱机制

`clickMailbox.js` 引入了计数信箱机制来大幅减少同步存储IPC调用：

- **轮询间隔优化**：从150ms降低到70ms，显著提升点击响应速度；
- **计数信箱**：通过 `uni-echart-click-seq` key 作为序列计数器，renderjs 写完点击载荷后同步自增此 key；
- **智能轮询**：逻辑层每轮先读计数信箱一次，未变化就不逐个读实例信箱——`getStorageSync/removeStorageSync` 是同步原生 IPC，活跃窗口 3 实例 × 70ms 轮询从 ~43 次/秒降到 ~14 次/秒；
- **数据同步保障**：EChartWrapper 在更新序列计数器前先写入payload数据，确保不会出现"变了但没有数据"的竞态问题；
- **容错机制**：如果计数通道不可用（存储读写异常），自动退回逐个轮询，宁可多几次同步读也不能静默漏掉点击。

**章节来源**
- [clickMailbox.js:20-28](file://src/utils/clickMailbox.js#L20-L28)
- [clickMailbox.js:70-79](file://src/utils/clickMailbox.js#L70-L79)
- [clickMailbox.js:86-98](file://src/utils/clickMailbox.js#L86-L98)
- [EChartWrapper.vue:306-318](file://src/components/chart/EChartWrapper.vue#L306-L318)

## 常见问题与排错

### App 端图表区域空白

根因：App 端逻辑层与视图层分离，旧版 canvas 上下文为"指令缓冲"模式，而 echarts 不调用 `draw()`。  
解决：使用 `renderjs` 在视图层直接操作真实 DOM Canvas，并正确传入宽高与 dpr。

**章节来源**
- [EChartWrapper.vue:4-9](file://src/components/chart/EChartWrapper.vue#L4-L9)
- [EChartWrapper.vue:249-334](file://src/components/chart/EChartWrapper.vue#L249-L334)

### 初始化时机与尺寸未就绪

现象：布局未完成时宽高为 0，echarts 以 0 尺寸 init 得到空白图。  
解决：`tryInit` 检测宽高有效性，无效时延迟重试，最多重试固定次数。

**章节来源**
- [EChartWrapper.vue:329-334](file://src/components/chart/EChartWrapper.vue#L329-L334)
- [EChartWrapper.vue:249-274](file://src/components/chart/EChartWrapper.vue#L249-L274)

### 选项序列化限制

现象：App 端 `option` 经逻辑层→视图层序列化，函数型配置（如 `formatter`）会被丢弃。  
解决：使用静态值配置，例如颜色逐数据项静态携带。

**章节来源**
- [EChartWrapper.vue:23](file://src/components/chart/EChartWrapper.vue#L23)
- [DrillChartCard.vue:190-229](file://src/components/chart/DrillChartCard.vue#L190-L229)

### 点击事件未触发

排查要点：

- H5/小程序：确认 `@click` 已绑定且 `handleChartClick` 已上抛；
- App：**主通道**确认 `clickMailbox` 订阅正常，`plus.storage` 写入成功；**备用通道**确认 `fixOwnerBridge` 已正确修复 owner 实例引用；
- **新增**：检查点击去重机制是否误拦截了有效点击；
- **性能优化**：确认计数信箱机制正常工作，`uni-echart-click-seq` 是否正确更新；
- 父组件：确认 `DrillChartCard.handleItemClick` 已接收并处理。

**重要更新**：新增了基于 storage 的 mailbox 模式排查要点，确保 App 端点击事件在生产包环境下能够正常触发，同时通过计数信箱机制提升性能。

**章节来源**
- [EChartWrapper.vue:109-155](file://src/components/chart/EChartWrapper.vue#L109-L155)
- [EChartWrapper.vue:294-327](file://src/components/chart/EChartWrapper.vue#L294-L327)
- [clickMailbox.js:70-79](file://src/utils/clickMailbox.js#L70-L79)
- [DrillChartCard.vue:250-267](file://src/components/chart/DrillChartCard.vue#L250-L267)

### 下钻请求被锁定

现象：频繁点击无响应。  
原因：`loading` 防连点锁在请求期间阻止重复下钻。  
解决：等待请求完成或检查网络与缓存键是否正确。

**章节来源**
- [useChartDrillDown.js:22-25](file://src/composables/useChartDrillDown.js#L22-L25)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)

### App 端 callMethod 桥接失败

**重要更新**：根因：当前 uni-app 版本的逻辑层不下发 `.vOwnerId` 特殊属性，导致视图层 `$ownerInstance.ownerId` 为空，callMethod 静默丢弃。  
解决：**主通道**改用 `plus.storage` 信箱模式，通过 `data-owner-uid` 属性传递组件 UID，使用 `clickMailbox` 模块进行可靠通信；**备用通道**保留 `fixOwnerBridge` 方法作为开发环境兜底。**性能增强**：通过计数信箱机制减少IPC调用，提升整体性能。

**章节来源**
- [EChartWrapper.vue:92-100](file://src/components/chart/EChartWrapper.vue#L92-L100)
- [EChartWrapper.vue:320-327](file://src/components/chart/EChartWrapper.vue#L320-L327)
- [clickMailbox.js:1-16](file://src/utils/clickMailbox.js#L1-L16)

### 点击日志 JSON 序列化错误

**问题现象**：H5/小程序端点击事件触发时，`handleChartClick` 方法会对完整的 params 对象执行 `JSON.stringify`，但由于 params 中包含 zrender 显示树（event.target.parent 链），会产生循环引用，抛出 "Converting circular structure to JSON" 异常，导致点击下钻被静默中断。

**解决方案**：`handleChartClick` 方法已修改为只提取白名单字段（componentType、seriesType、seriesIndex、dataIndex、name、value）构造扁平对象进行日志输出，避免对完整 params 进行序列化。App 端走信箱拿到的是扁平 payload，不受此影响。

**章节来源**
- [EChartWrapper.vue:109-120](file://src/components/chart/EChartWrapper.vue#L109-L120)

### 静态地图卡片点击异常

**问题现象**：静态地图卡片点击后无法正确唤起地图应用，或出现双钉显示。

**解决方案**：
- 确认 `markerInImage` 属性与后端出图参数同步，避免双钉显示；
- 检查 `staticMapUrl` 是否正确配置，为空时会自动回退到本地示例底图；
- 确认 `mapLauncher.js` 中的地图应用探测逻辑正常工作；
- 验证坐标转换逻辑，确保不同地图服务的坐标系正确转换。

**章节来源**
- [EmbeddedMapCard.vue:89-97](file://src/components/chat/EmbeddedMapCard.vue#L89-L97)
- [mapLauncher.js:155-171](file://src/utils/mapLauncher.js#L155-L171)
- [staticMapUrl.js:71-78](file://src/utils/staticMapUrl.js#L71-L78)

## 结论

该跨端适配层通过条件编译与双通道设计，统一了 H5、小程序与 App 的 ECharts 渲染方式。**重要更新**后的版本在 App 端点击事件处理上采用了更加可靠的 storage 信箱模式，并通过计数信箱机制显著提升了性能。核心优势包括：

- 清晰的职责划分：`EChartWrapper` 专注渲染适配，`DrillChartCard` 专注业务交互，`useChartDrillDown` 专注状态管理，`clickMailbox` 专注跨层通信；
- 稳定的数据更新策略：以新引用 + notMerge 整体重设避免状态污染；
- 健壮的 App 端支持：`renderjs` 直连 DOM Canvas，正确处理尺寸、dpr、事件与生命周期；
- **API重构**：统一的派发接口，`dispatchChartClick` 方法在App端提供去重处理，`handleChartClick` 在H5/小程序端直接派发；
- **显著的性能提升**：轮询间隔从150ms优化到70ms，计数信箱机制将IPC调用从~43次/秒降到~14次/秒；
- **数据同步保障**：在更新序列计数器前先写入payload数据，确保不会出现"变了但没有数据"的竞态问题；
- 可维护的性能策略：尺寸自适应、实例释放与重试上限；
- **新增**：点击去重机制与全局轮询器共享，提升性能和稳定性；
- **新增**：增强的 ownerUid 传播机制和 bridge 修复机制，确保图表点击事件在所有环境下稳定可靠；
- **最新优化**：H5/小程序端启用自动 resize 功能，点击日志 JSON 序列化错误修复，进一步提升用户体验和稳定性；
- **静态地图支持**：`EmbeddedMapCard` 组件提供统一的点击行为和智能底图选择，支持多种地图应用的探测和唤起。

在实际使用中，建议遵循以下最佳实践：

- 始终替换 `option` 引用而非原地修改；
- 在 App 端避免使用函数型配置；
- 关注容器尺寸变化并及时 resize；
- 利用下钻缓存与防连点锁提升用户体验；
- 在组件卸载时确保实例被正确释放；
- **API更新**：确保 App 端使用 `dispatchChartClick` 方法进行点击事件派发，H5/小程序端使用 `handleChartClick`；
- **新增**：监控点击去重机制，确保不会误拦截有效点击；
- **新增**：在多图表实例场景中，确保每个实例都有唯一的 ownerUid；
- **性能监控**：关注计数信箱机制的工作状态，确保 `uni-echart-click-seq` 正确更新以提升性能；
- **最新优化**：H5/小程序端自动 resize 功能已启用，无需手动处理尺寸变化；点击日志输出已优化，避免 JSON 序列化异常；
- **静态地图最佳实践**：确保 `markerInImage` 属性与后端出图参数同步，合理配置 `staticMapUrl`，充分利用本地兜底底图保证用户体验一致性。