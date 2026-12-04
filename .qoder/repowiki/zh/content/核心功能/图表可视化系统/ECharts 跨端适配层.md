# ECharts 跨端适配层

<cite>
**本文引用的文件**   
- [EChartWrapper.vue](file://src/components/chart/EChartWrapper.vue)
- [DrillChartCard.vue](file://src/components/chart/DrillChartCard.vue)
- [useChartDrillDown.js](file://src/composables/useChartDrillDown.js)
- [package.json](file://package.json)
- [vite.config.js](file://vite.config.js)
</cite>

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
- 在 App 端，使用 `renderjs` 视图层直连真实 DOM Canvas，规避逻辑层 Canvas 上下文“指令缓冲”导致的空白问题；
- 以“替换 option 引用 + notMerge 整体重设”的方式驱动数据更新；
- 将点击事件从视图层回调到逻辑层，由上层业务组件完成下钻、摘要展示等交互；
- 提供尺寸自适应、加载态同步、实例生命周期管理与内存泄漏防护策略。

该适配层位于图表卡片容器之下，向上暴露统一的 `option`、`height`、`loading` 与 `item-click` 契约，向下屏蔽三端差异。

**章节来源**
- [EChartWrapper.vue:1-13](file://src/components/chart/EChartWrapper.vue#L1-L13)
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [package.json:57-60](file://package.json#L57-L60)

## 项目结构

图表相关代码集中在 `src/components/chart` 与 `src/composables` 中：

- `EChartWrapper.vue`：跨端渲染适配层，负责 H5/小程序与 App 双通道选择、实例初始化、尺寸同步、事件桥接；
- `DrillChartCard.vue`：带下钻能力的图表卡片容器，负责构建 `option`、处理点击、管理摘要栏与面包屑；
- `useChartDrillDown.js`：下钻状态机，维护层级栈、缓存、防连点锁与选中项；
- `vite.config.js`：注册 `UniEcharts` 插件并排除 `uni-echarts` 预构建依赖；
- `package.json`：声明 `echarts` 与 `uni-echarts` 依赖及多端构建脚本。

```mermaid
graph TB
Drill["DrillChartCard.vue<br/>图表卡片容器"] --> Wrapper["EChartWrapper.vue<br/>跨端适配层"]
Wrapper --> UniEcharts["uni-echarts<br/>H5/小程序通道"]
Wrapper --> RenderJS["renderjs<br/>App 视图层通道"]
Drill --> State["useChartDrillDown.js<br/>下钻状态机"]
Wrapper --> ECharts["echarts<br/>图表引擎"]
Vite["vite.config.js<br/>UniEcharts 插件"] --> UniEcharts
```

**图示来源**
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [DrillChartCard.vue:46-58](file://src/components/chart/DrillChartCard.vue#L46-L58)
- [useChartDrillDown.js:15-99](file://src/composables/useChartDrillDown.js#L15-L99)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)

**章节来源**
- [DrillChartCard.vue:1-78](file://src/components/chart/DrillChartCard.vue#L1-L78)
- [EChartWrapper.vue:1-43](file://src/components/chart/EChartWrapper.vue#L1-L43)
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)
- [package.json:40-62](file://package.json#L40-L62)

## 核心组件

### EChartWrapper：双通道渲染适配

`EChartWrapper` 是跨端适配的核心。它根据是否处于 App 环境，分别渲染：

- H5/小程序：使用 `UniEcharts` 组件，传入 `option`、`update-options`、`support-hover`、`loading`、`loading-options`、`custom-style`，并在 `inited` 后重新应用一次 `option`，防止初始化竞态；
- App：渲染一个宿主 `view`，通过 `canvas-id-bridge`、`option`、`loading-flag` 与 `change:*` 桥接到 `renderModule`，由 `renderjs` 创建真实 DOM Canvas 并直接调用 `echarts.init`。

组件对外暴露 `option`、`height`、`loading` 三个属性，以及 `item-click` 事件。App 端通过 `$ownerInstance.callMethod` 将点击参数回传到逻辑层的 `handleChartClick`，再由父组件消费。

```mermaid
classDiagram
class EChartWrapper {
+Object option
+Number height
+Boolean loading
+handleInited()
+handleChartClick(params)
+onCanvasIdBridge(id)
+onOptionChange(option)
+syncSize()
+onLoadingChange(loading)
+tryInit()
+retry()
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
DrillChartCard --> EChartWrapper : "传入 option / height / loading"
EChartWrapper --> useChartDrillDown : "item-click 触发下钻"
```

**图示来源**
- [EChartWrapper.vue:54-93](file://src/components/chart/EChartWrapper.vue#L54-L93)
- [EChartWrapper.vue:96-233](file://src/components/chart/EChartWrapper.vue#L96-L233)
- [DrillChartCard.vue:115-187](file://src/components/chart/DrillChartCard.vue#L115-L187)
- [DrillChartCard.vue:207-224](file://src/components/chart/DrillChartCard.vue#L207-L224)
- [useChartDrillDown.js:15-99](file://src/composables/useChartDrillDown.js#L15-L99)

**章节来源**
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [EChartWrapper.vue:46-93](file://src/components/chart/EChartWrapper.vue#L46-L93)
- [EChartWrapper.vue:96-233](file://src/components/chart/EChartWrapper.vue#L96-L233)

### DrillChartCard：图表卡片与下钻入口

`DrillChartCard` 负责：

- 根据当前层级数据生成 `echartsOption`；
- 折线图点击时显示顶部摘要栏；
- 柱状图点击时调用下钻状态机；
- 控制图表高度、加载遮罩、面包屑与追问入口。

它不直接操作图表实例，而是通过 `EChartWrapper` 的 `option` 与 `item-click` 完成渲染与交互。

**章节来源**
- [DrillChartCard.vue:1-78](file://src/components/chart/DrillChartCard.vue#L1-L78)
- [DrillChartCard.vue:80-110](file://src/components/chart/DrillChartCard.vue#L80-L110)
- [DrillChartCard.vue:115-187](file://src/components/chart/DrillChartCard.vue#L115-L187)
- [DrillChartCard.vue:189-236](file://src/components/chart/DrillChartCard.vue#L189-L236)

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

## 架构总览

下图展示 H5/小程序与 App 两条渲染通道的职责边界与数据流向。

```mermaid
sequenceDiagram
participant Parent as "DrillChartCard"
participant Wrapper as "EChartWrapper"
participant Bridge as "uni-echarts"
participant Render as "renderjs"
participant Engine as "echarts"
Parent->>Wrapper : "传入 option / height / loading"
alt "H5/小程序"
Wrapper->>Bridge : "绑定 option / update-options / loading"
Bridge-->>Wrapper : "inited"
Wrapper->>Bridge : "setOption(option, notMerge)"
Bridge->>Engine : "渲染图表"
Engine-->>Bridge : "click params"
Bridge-->>Wrapper : "click params"
Wrapper-->>Parent : "emit item-click"
else "App"
Wrapper->>Render : "canvas-id-bridge / option / loading-flag"
Render->>Engine : "init(canvas, width, height, dpr)"
Render->>Engine : "setOption(option, notMerge)"
Engine-->>Render : "click params"
Render->>Wrapper : "$ownerInstance.callMethod(handleChartClick)"
Wrapper-->>Parent : "emit item-click"
end
```

**图示来源**
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [EChartWrapper.vue:65-77](file://src/components/chart/EChartWrapper.vue#L65-L77)
- [EChartWrapper.vue:123-162](file://src/components/chart/EChartWrapper.vue#L123-L162)
- [EChartWrapper.vue:163-223](file://src/components/chart/EChartWrapper.vue#L163-L223)

## 关键组件详解

### 条件编译与双通道选择

模板中使用 `#ifndef APP-PLUS` 与 `#ifdef APP-PLUS` 进行条件编译：

- H5/小程序：渲染 `UniEcharts`，并通过 `provideEcharts(echarts)` 显式注入 echarts 实例；
- App：渲染宿主 `view`，通过 `change:*` 桥接 `canvasId`、`option`、`loading` 到 `renderjs`。

这种设计使同一份组件在三端共享相同 API，同时隐藏底层差异。

**章节来源**
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [EChartWrapper.vue:46-67](file://src/components/chart/EChartWrapper.vue#L46-L67)

### renderjs 视图层编程

在 App 端，`renderjs` 运行于视图层 webview，可直接操作真实 DOM Canvas。其关键行为包括：

- `created` 初始化实例属性，避免进入响应式系统；
- `mounted` 尝试初始化；
- `beforeUnmount` 调用 `chart.dispose()` 释放实例；
- `onCanvasIdBridge` 接收宿主 id 并尝试初始化；
- `onOptionChange` 缓存 `pendingOption`，实例就绪后 `notMerge` 整体重设；
- `syncSize` 监听容器尺寸变化并调用 `resize`；
- `onLoadingChange` 同步 `showLoading` / `hideLoading`；
- `tryInit` 创建 canvas、计算宽高与 dpr、`echarts.init`、`setOption`、绑定 click 事件；
- `retry` 延迟重试，最多重试固定次数。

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
BindClick --> End
Retry --> TryInit
```

**图示来源**
- [EChartWrapper.vue:104-121](file://src/components/chart/EChartWrapper.vue#L104-L121)
- [EChartWrapper.vue:123-162](file://src/components/chart/EChartWrapper.vue#L123-L162)
- [EChartWrapper.vue:163-223](file://src/components/chart/EChartWrapper.vue#L163-L223)
- [EChartWrapper.vue:224-229](file://src/components/chart/EChartWrapper.vue#L224-L229)

### 图表实例生命周期管理

- H5/小程序：由 `uni-echarts` 内部管理实例，`handleInited` 在实例就绪后重新应用一次 `option`；
- App：`renderjs` 在 `created` 初始化状态，`mounted` 尝试初始化，`beforeUnmount` 调用 `dispose` 释放实例；
- 组件卸载钩子仅清空引用，具体 dispose 交由各渲染通道内部处理。

**章节来源**
- [EChartWrapper.vue:65-77](file://src/components/chart/EChartWrapper.vue#L65-L77)
- [EChartWrapper.vue:91-93](file://src/components/chart/EChartWrapper.vue#L91-L93)
- [EChartWrapper.vue:104-121](file://src/components/chart/EChartWrapper.vue#L104-L121)

### 数据更新机制

数据更新采用“替换 option 引用 + notMerge 整体重设”的策略：

- 父组件每次生成新的 `echartsOption` 引用；
- `EChartWrapper` 在 H5/小程序端通过 `update-options="{ notMerge: true }"` 与 `handleInited` 保证整体重设；
- App 端 `onOptionChange` 缓存 `pendingOption`，实例就绪后调用 `setOption(option, { notMerge: true })`。

这种方式避免增量合并带来的状态污染，适合层级切换场景。

**章节来源**
- [EChartWrapper.vue:17-27](file://src/components/chart/EChartWrapper.vue#L17-L27)
- [EChartWrapper.vue:71-76](file://src/components/chart/EChartWrapper.vue#L71-L76)
- [EChartWrapper.vue:128-140](file://src/components/chart/EChartWrapper.vue#L128-L140)
- [DrillChartCard.vue:115-187](file://src/components/chart/DrillChartCard.vue#L115-L187)

### 事件传递方案

点击事件在不同通道中的传递路径不同：

- H5/小程序：`UniEcharts` 触发 `@click`，`handleChartClick` 上抛 `item-click`；
- App：`renderjs` 中 `chart.on('click')` 通过 `$ownerInstance.callMethod('handleChartClick', ...)` 回调逻辑层方法，再上抛 `item-click`。

`DrillChartCard.handleItemClick` 根据图表类型区分处理：

- 折线图：更新顶部摘要栏；
- 柱状图：调用 `drillDown` 进入下钻流程。

```mermaid
sequenceDiagram
participant User as "用户"
participant Chart as "echarts"
participant Render as "renderjs/H5通道"
participant Wrapper as "EChartWrapper"
participant Card as "DrillChartCard"
participant State as "useChartDrillDown"
User->>Chart : "点击数据点"
Chart-->>Render : "click params"
Render->>Wrapper : "callMethod / @click"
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
- [EChartWrapper.vue:82-87](file://src/components/chart/EChartWrapper.vue#L82-L87)
- [EChartWrapper.vue:207-222](file://src/components/chart/EChartWrapper.vue#L207-L222)
- [DrillChartCard.vue:207-224](file://src/components/chart/DrillChartCard.vue#L207-L224)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)

**章节来源**
- [EChartWrapper.vue:82-87](file://src/components/chart/EChartWrapper.vue#L82-L87)
- [EChartWrapper.vue:207-222](file://src/components/chart/EChartWrapper.vue#L207-L222)
- [DrillChartCard.vue:207-224](file://src/components/chart/DrillChartCard.vue#L207-L224)

### 跨端兼容性配置示例

- 依赖安装：`echarts` 与 `uni-echarts` 已在 `package.json` 中声明；
- Vite 插件：`vite.config.js` 引入 `UniEcharts()` 插件，并将 `uni-echarts` 加入 `optimizeDeps.exclude`；
- 条件编译：`EChartWrapper.vue` 使用 `#ifndef APP-PLUS` 与 `#ifdef APP-PLUS` 区分渲染通道；
- 选项限制：App 端 `option` 经序列化传输，不支持函数型配置（如 `formatter`），颜色需以静态值携带。

**章节来源**
- [package.json:57-60](file://package.json#L57-L60)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)
- [vite.config.js:10-14](file://vite.config.js#L10-L14)
- [EChartWrapper.vue:1-13](file://src/components/chart/EChartWrapper.vue#L1-L13)
- [DrillChartCard.vue:152-155](file://src/components/chart/DrillChartCard.vue#L152-L155)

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
Drill --> State["useChartDrillDown.js"]
```

**图示来源**
- [package.json:57-60](file://package.json#L57-L60)
- [vite.config.js:1-9](file://vite.config.js#L1-L9)
- [DrillChartCard.vue:46-58](file://src/components/chart/DrillChartCard.vue#L46-L58)
- [EChartWrapper.vue:46-52](file://src/components/chart/EChartWrapper.vue#L46-L52)
- [EChartWrapper.vue:96-98](file://src/components/chart/EChartWrapper.vue#L96-L98)

**章节来源**
- [package.json:40-62](file://package.json#L40-L62)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)
- [DrillChartCard.vue:80-110](file://src/components/chart/DrillChartCard.vue#L80-L110)
- [EChartWrapper.vue:46-93](file://src/components/chart/EChartWrapper.vue#L46-L93)

## 性能与内存优化

### 尺寸自适应

- H5/小程序：通过 `custom-style="width: 100%; height: 100%;"` 与容器高度属性控制；
- App：`syncSize` 读取宿主 `clientWidth/clientHeight`，仅在尺寸变化时调用 `resize`，避免重复渲染；
- 初始化前检查宽高有效性，小于阈值则延迟重试，防止以 0 尺寸 init 导致空白图。

**章节来源**
- [EChartWrapper.vue:23-24](file://src/components/chart/EChartWrapper.vue#L23-L24)
- [EChartWrapper.vue:141-153](file://src/components/chart/EChartWrapper.vue#L141-L153)
- [EChartWrapper.vue:182-188](file://src/components/chart/EChartWrapper.vue#L182-L188)

### 内存泄漏防护

- App 端 `beforeUnmount` 调用 `chart.dispose()` 释放实例；
- 组件卸载钩子仅清空引用，确保各通道自行管理资源；
- `renderjs` 实例属性不进入响应式系统，减少不必要的代理开销；
- 重试上限 `MAX_RETRY` 防止无限轮询。

**章节来源**
- [EChartWrapper.vue:91-93](file://src/components/chart/EChartWrapper.vue#L91-L93)
- [EChartWrapper.vue:104-121](file://src/components/chart/EChartWrapper.vue#L104-L121)
- [EChartWrapper.vue:224-229](file://src/components/chart/EChartWrapper.vue#L224-L229)

### 渲染性能调优

- 使用 `notMerge` 整体重设 option，避免增量合并带来的复杂 diff；
- App 端显式传入 `devicePixelRatio`、`width`、`height`，避免 CSS 拉伸变形；
- 折线图启用内置 `dataZoom`，当类目较多时提升交互体验；
- 柱状图颜色以静态值携带，兼容 App 端序列化限制。

**章节来源**
- [EChartWrapper.vue:17-27](file://src/components/chart/EChartWrapper.vue#L17-L27)
- [EChartWrapper.vue:190-199](file://src/components/chart/EChartWrapper.vue#L190-L199)
- [DrillChartCard.vue:138-140](file://src/components/chart/DrillChartCard.vue#L138-L140)
- [DrillChartCard.vue:171-185](file://src/components/chart/DrillChartCard.vue#L171-L185)

## 常见问题与排错

### App 端图表区域空白

根因：App 端逻辑层与视图层分离，旧版 canvas 上下文为“指令缓冲”模式，而 echarts 不调用 `draw()`。  
解决：使用 `renderjs` 在视图层直接操作真实 DOM Canvas，并正确传入宽高与 dpr。

**章节来源**
- [EChartWrapper.vue:4-12](file://src/components/chart/EChartWrapper.vue#L4-L12)
- [EChartWrapper.vue:163-199](file://src/components/chart/EChartWrapper.vue#L163-L199)

### 初始化时机与尺寸未就绪

现象：布局未完成时宽高为 0，echarts 以 0 尺寸 init 得到空白图。  
解决：`tryInit` 检测宽高有效性，无效时延迟重试，最多重试固定次数。

**章节来源**
- [EChartWrapper.vue:182-188](file://src/components/chart/EChartWrapper.vue#L182-L188)
- [EChartWrapper.vue:224-229](file://src/components/chart/EChartWrapper.vue#L224-L229)

### 选项序列化限制

现象：App 端 `option` 经逻辑层→视图层序列化，函数型配置（如 `formatter`）会被丢弃。  
解决：使用静态值配置，例如颜色逐数据项静态携带。

**章节来源**
- [EChartWrapper.vue:12](file://src/components/chart/EChartWrapper.vue#L12)
- [DrillChartCard.vue:152-155](file://src/components/chart/DrillChartCard.vue#L152-L155)

### 点击事件未触发

排查要点：

- H5/小程序：确认 `@click` 已绑定且 `handleChartClick` 已上抛；
- App：确认 `renderjs` 中 `chart.on('click')` 已通过 `$ownerInstance.callMethod` 回调逻辑层；
- 父组件：确认 `DrillChartCard.handleItemClick` 已接收并处理。

**章节来源**
- [EChartWrapper.vue:25-26](file://src/components/chart/EChartWrapper.vue#L25-L26)
- [EChartWrapper.vue:82-87](file://src/components/chart/EChartWrapper.vue#L82-L87)
- [EChartWrapper.vue:207-222](file://src/components/chart/EChartWrapper.vue#L207-L222)
- [DrillChartCard.vue:207-224](file://src/components/chart/DrillChartCard.vue#L207-L224)

### 下钻请求被锁定

现象：频繁点击无响应。  
原因：`loading` 防连点锁在请求期间阻止重复下钻。  
解决：等待请求完成或检查网络与缓存键是否正确。

**章节来源**
- [useChartDrillDown.js:22-25](file://src/composables/useChartDrillDown.js#L22-L25)
- [useChartDrillDown.js:36-76](file://src/composables/useChartDrillDown.js#L36-L76)

## 结论

该跨端适配层通过条件编译与双通道设计，统一了 H5、小程序与 App 的 ECharts 渲染方式。核心优势包括：

- 清晰的职责划分：`EChartWrapper` 专注渲染适配，`DrillChartCard` 专注业务交互，`useChartDrillDown` 专注状态管理；
- 稳定的数据更新策略：以新引用 + notMerge 整体重设避免状态污染；
- 健壮的 App 端支持：`renderjs` 直连 DOM Canvas，正确处理尺寸、dpr、事件与生命周期；
- 可维护的性能策略：尺寸自适应、加载态同步、实例释放与重试上限。

在实际使用中，建议遵循以下最佳实践：

- 始终替换 `option` 引用而非原地修改；
- 在 App 端避免使用函数型配置；
- 关注容器尺寸变化并及时 resize；
- 利用下钻缓存与防连点锁提升用户体验；
- 在组件卸载时确保实例被正确释放。