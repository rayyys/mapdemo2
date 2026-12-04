# 适配器模式 - ECharts跨端适配

<cite>
**本文引用的文件**   
- [EChartWrapper.vue](file://src/components/chart/EChartWrapper.vue)
- [DrillChartCard.vue](file://src/components/chart/DrillChartCard.vue)
- [useChartDrillDown.js](file://src/composables/useChartDrillDown.js)
- [package.json](file://package.json)
- [vite.config.js](file://vite.config.js)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言

本文围绕 ECharts 在 uni-app 多端环境中的跨端适配实现，系统性梳理适配器模式的使用方式。核心目标是说明 `EChartWrapper` 如何作为统一适配器，屏蔽 H5、小程序与 App 端的渲染差异，并通过 renderjs 将视图层编程与业务逻辑解耦，同时给出图表实例生命周期控制、大数据量渲染优化与内存管理建议。文档面向具备基础前端知识的读者，既提供高层概念，也给出可直接定位源码的引用路径。

## 项目结构

本项目采用按功能划分的目录组织方式：图表相关能力集中在 `src/components/chart`，下钻状态机位于 `src/composables`，构建配置位于根目录。ECharts 适配的核心代码位于 `EChartWrapper.vue`，其上层由 `DrillChartCard.vue` 消费，下钻状态机由 `useChartDrillDown.js` 提供。

```mermaid
graph TB
subgraph "图表组件"
Drill["DrillChartCard.vue"]
Wrapper["EChartWrapper.vue"]
end
subgraph "组合式函数"
DrillDown["useChartDrillDown.js"]
end
subgraph "构建与依赖"
Vite["vite.config.js"]
Pkg["package.json"]
end
Drill --> Wrapper
Drill --> DrillDown
Wrapper --> Vite
Wrapper --> Pkg
```

**图示来源**   
- [EChartWrapper.vue:1-44](file://src/components/chart/EChartWrapper.vue#L1-L44)
- [DrillChartCard.vue:1-78](file://src/components/chart/DrillChartCard.vue#L1-L78)
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)
- [package.json:40-62](file://package.json#L40-L62)

**章节来源**   
- [EChartWrapper.vue:1-44](file://src/components/chart/EChartWrapper.vue#L1-L44)
- [DrillChartCard.vue:1-78](file://src/components/chart/DrillChartCard.vue#L1-L78)
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)
- [package.json:40-62](file://package.json#L40-L62)

## 核心组件

`EChartWrapper` 是本次适配的核心适配器，承担以下职责：

- 统一对外接口：接收 `option`、`height`、`loading`，向上抛出 `item-click` 事件。
- 平台分支渲染：H5/小程序使用 `uni-echarts`；App 端通过 renderjs 直接操作 DOM canvas。
- 初始化竞态处理：非 App 端在实例就绪后重新应用 option，避免初始化时序问题。
- 点击事件桥接：App 端由 renderjs 经 `callMethod` 回调逻辑层，再统一上抛。
- 生命周期清理：App 端在卸载时调用 `dispose`，逻辑层仅清空引用。

```mermaid
classDiagram
class EChartWrapper {
+props.option
+props.height
+props.loading
+emit.itemClick(params)
+handleInited()
+handleChartClick(params)
}
class UniEchartsAdapter {
+provideEcharts(echarts)
+setOption(option, notMerge)
+click(params)
}
class RenderjsAdapter {
+onCanvasIdBridge(id)
+onOptionChange(option)
+onLoadingChange(loading)
+syncSize()
+tryInit()
+retry()
+chart.dispose()
}
EChartWrapper --> UniEchartsAdapter : "H5/小程序通道"
EChartWrapper --> RenderjsAdapter : "App 端通道"
```

**图示来源**   
- [EChartWrapper.vue:46-94](file://src/components/chart/EChartWrapper.vue#L46-L94)
- [EChartWrapper.vue:96-233](file://src/components/chart/EChartWrapper.vue#L96-L233)

**章节来源**   
- [EChartWrapper.vue:46-94](file://src/components/chart/EChartWrapper.vue#L46-L94)
- [EChartWrapper.vue:96-233](file://src/components/chart/EChartWrapper.vue#L96-L233)

## 架构总览

整体架构以适配器模式为核心，将不同平台的渲染细节封装在 `EChartWrapper` 内部，上层组件只关心数据与交互语义。

```mermaid
sequenceDiagram
participant Parent as "DrillChartCard"
participant Adapter as "EChartWrapper"
participant Platform as "平台渲染通道"
participant Chart as "ECharts 实例"
Parent->>Adapter : 传入 option / height / loading
alt H5/小程序
Platform-->>Adapter : uni-echarts 初始化完成
Adapter->>Platform : setOption(option, notMerge)
Platform->>Chart : 渲染图表
Chart-->>Platform : click(params)
Platform-->>Adapter : handleChartClick(params)
Adapter-->>Parent : emit item-click
else App 端
Platform-->>Adapter : renderjs 宿主容器挂载
Adapter->>Platform : onCanvasIdBridge(canvasId)
Platform->>Chart : echarts.init(canvas, options)
Platform->>Chart : setOption(pendingOption, notMerge)
Chart-->>Platform : click(params)
Platform-->>Adapter : callMethod(handleChartClick, params)
Adapter-->>Parent : emit item-click
end
```

**图示来源**   
- [EChartWrapper.vue:14-43](file://src/components/chart/EChartWrapper.vue#L14-L43)
- [EChartWrapper.vue:65-94](file://src/components/chart/EChartWrapper.vue#L65-L94)
- [EChartWrapper.vue:122-223](file://src/components/chart/EChartWrapper.vue#L122-L223)
- [DrillChartCard.vue:46-64](file://src/components/chart/DrillChartCard.vue#L46-L64)

## 详细组件分析

### 适配器层设计：EChartWrapper 的职责与接口

`EChartWrapper` 对外暴露统一的 props 与事件，内部根据编译期条件选择渲染通道。非 App 端引入 `uni-echarts` 并显式 provide echarts 实例；App 端通过 `<script module="renderjs">` 在视图层创建真实 DOM canvas 并初始化 echarts。

关键接口约定如下：

| 名称 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `option` | Object | null | ECharts 配置对象，层级切换时替换引用触发整体重设 |
| `height` | Number | 300 | 图表高度(px) |
| `loading` | Boolean | false | 加载态，App 端同步显示/隐藏默认 loading |
| `item-click` | Event | — | 点击事件，携带 componentType、seriesType、seriesIndex、dataIndex、name、value |

**章节来源**   
- [EChartWrapper.vue:54-63](file://src/components/chart/EChartWrapper.vue#L54-L63)
- [EChartWrapper.vue:82-87](file://src/components/chart/EChartWrapper.vue#L82-L87)

### 平台差异处理：H5、小程序与 App

| 维度 | H5/小程序 | App 端 |
|---|---|---|
| 渲染通道 | `uni-echarts` 组件桥接 | renderjs 视图层直渲染 |
| Canvas 上下文 | uni-echarts 内部处理 | 直接操作 DOM canvas |
| 初始化时机 | `inited` 回调后补发 setOption | mounted 轮询 tryInit，尺寸就绪后 init |
| 尺寸同步 | uni-echarts 接管 | syncSize 监听 host.clientWidth/clientHeight |
| 点击事件 | uni-echarts 回调 handleChartClick | renderjs 经 callMethod 回逻辑层 |
| Option 限制 | 支持函数型配置 | 序列化传输，不支持函数型配置 |
| 卸载清理 | 交由 uni-echarts 内部 dispose | beforeUnmount 调用 chart.dispose |

**章节来源**   
- [EChartWrapper.vue:1-13](file://src/components/chart/EChartWrapper.vue#L1-L13)
- [EChartWrapper.vue:16-43](file://src/components/chart/EChartWrapper.vue#L16-L43)
- [EChartWrapper.vue:65-77](file://src/components/chart/EChartWrapper.vue#L65-L77)
- [EChartWrapper.vue:122-223](file://src/components/chart/EChartWrapper.vue#L122-L223)

### renderjs 集成：视图层编程与业务层分离

App 端通过 renderjs 将图表实例、中间态与 DOM 操作隔离在视图层，逻辑层仅负责数据与事件桥接。关键流程包括：

- 宿主 id 通过 `canvas-id-bridge` 与 `change:canvas-id-bridge` 桥接。
- option 变化通过 `change:option` 进入 `onOptionChange`，未就绪则缓存 pendingOption。
- 尺寸变化通过 `syncSize` 调用 `chart.resize`，防止位图坐标系错位。
- 点击事件通过 `$ownerInstance.callMethod` 回逻辑层，再由 `handleChartClick` 上抛。

```mermaid
flowchart TD
Start(["renderjs 模块挂载"]) --> CheckHost["检查宿主 DOM 是否存在"]
CheckHost --> HostExists{"宿主存在?"}
HostExists --> |否| Retry["延迟重试"]
HostExists --> |是| CheckCanvas["查找或创建 canvas"]
CheckCanvas --> CheckSize{"宽高有效?"}
CheckSize --> |否| Retry
CheckSize --> |是| InitChart["echarts.init(canvas, options)"]
InitChart --> SetOption["setOption(pendingOption, notMerge)"]
SetOption --> BindClick["绑定 click 事件"]
BindClick --> BridgeEvent["callMethod 回逻辑层"]
BridgeEvent --> End(["等待下一次 option 或 resize"])
Retry --> CheckHost
```

**图示来源**   
- [EChartWrapper.vue:122-223](file://src/components/chart/EChartWrapper.vue#L122-L223)

**章节来源**   
- [EChartWrapper.vue:96-233](file://src/components/chart/EChartWrapper.vue#L96-L233)

### 生命周期管理：创建、更新与销毁

- 创建：非 App 端在 `inited` 回调中补发 setOption；App 端在 mounted 与收到 canvasId 后尝试初始化。
- 更新：option 变化统一以 `notMerge: true` 整体重设，避免增量合并带来的状态污染。
- 销毁：App 端在 beforeUnmount 中调用 `chart.dispose()`；逻辑层在 onBeforeUnmount 仅清空引用。

```mermaid
stateDiagram-v2
[*] --> 未初始化
未初始化 --> 初始化中 : "mounted / onCanvasIdBridge"
初始化中 --> 已初始化 : "尺寸就绪且实例创建成功"
已初始化 --> 已初始化 : "option 变化(notMerge)"
已初始化 --> 已初始化 : "resize 同步"
已初始化 --> 已销毁 : "beforeUnmount"
初始化中 --> 未初始化 : "重试失败或取消"
已销毁 --> [*]
```

**图示来源**   
- [EChartWrapper.vue:65-94](file://src/components/chart/EChartWrapper.vue#L65-L94)
- [EChartWrapper.vue:113-121](file://src/components/chart/EChartWrapper.vue#L113-L121)
- [EChartWrapper.vue:128-162](file://src/components/chart/EChartWrapper.vue#L128-L162)

**章节来源**   
- [EChartWrapper.vue:65-94](file://src/components/chart/EChartWrapper.vue#L65-L94)
- [EChartWrapper.vue:113-121](file://src/components/chart/EChartWrapper.vue#L113-L121)
- [EChartWrapper.vue:128-162](file://src/components/chart/EChartWrapper.vue#L128-L162)

### 性能优化：大数据量渲染与内存管理

- 整体重设：所有更新使用 `notMerge: true`，减少增量合并开销与状态不一致风险。
- 尺寸防抖：`syncSize` 记录 lastSize，仅在尺寸变化时调用 resize，避免频繁重绘。
- 高 DPI 适配：显式传入 devicePixelRatio，避免 CSS 拉伸导致模糊。
- 初始化重试：布局未就绪时轮询兜底，上限次数避免无限重试。
- 内存释放：App 端卸载时 dispose 实例，逻辑层不持有强引用。
- 数据项颜色静态化：App 端 option 序列化不支持函数，颜色逐数据项静态携带，兼容 H5 与小程序。

**章节来源**   
- [EChartWrapper.vue:128-162](file://src/components/chart/EChartWrapper.vue#L128-L162)
- [EChartWrapper.vue:163-223](file://src/components/chart/EChartWrapper.vue#L163-L223)
- [DrillChartCard.vue:152-186](file://src/components/chart/DrillChartCard.vue#L152-L186)

### 使用示例与最佳实践

- 父组件通过 computed 生成新 option 引用，触发 notMerge 整体刷新。
- 柱状图叶子节点与可下钻节点通过数据项内嵌颜色区分，避免函数型 formatter。
- 折线图点击数据点展示顶部摘要栏，规避移动端 Tooltip 遮挡。
- 下钻状态机提供缓存、防连点锁与面包屑跳转，提升交互体验。

**章节来源**   
- [DrillChartCard.vue:115-187](file://src/components/chart/DrillChartCard.vue#L115-L187)
- [DrillChartCard.vue:189-236](file://src/components/chart/DrillChartCard.vue#L189-L236)
- [useChartDrillDown.js:1-100](file://src/composables/useChartDrillDown.js#L1-L100)

## 依赖关系分析

项目依赖 echarts 与 uni-echarts，并在 vite 配置中注册 UniEcharts 插件，排除 uni-echarts 的依赖优化以避免打包异常。

```mermaid
graph LR
Pkg["package.json"] --> ECharts["echarts"]
Pkg --> UniEcharts["uni-echarts"]
Vite["vite.config.js"] --> UniEchartsPlugin["UniEcharts 插件"]
Wrapper["EChartWrapper.vue"] --> UniEcharts
Wrapper --> ECharts
```

**图示来源**   
- [package.json:40-62](file://package.json#L40-L62)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)
- [EChartWrapper.vue:48-52](file://src/components/chart/EChartWrapper.vue#L48-L52)

**章节来源**   
- [package.json:40-62](file://package.json#L40-L62)
- [vite.config.js:1-24](file://vite.config.js#L1-L24)

## 性能考量

- 优先使用整体重设而非增量合并，降低状态复杂度。
- 在高 DPI 设备上显式设置 devicePixelRatio，保证清晰度。
- 对容器尺寸变化进行去重判断，避免重复 resize。
- 初始化失败时限制重试次数，防止资源浪费。
- 及时释放图表实例，避免内存泄漏。
- 大数据量场景可结合分页、采样或虚拟列表，减少单次渲染压力。

[本节为通用指导，不直接分析具体文件]

## 故障排查指南

- 图表区域空白（App 端）：确认宿主 DOM 与尺寸就绪后再初始化；检查是否传入了有效 width/height 与 dpr。
- 点击无响应：确认 renderjs 中 click 事件已绑定，并通过 `$ownerInstance.callMethod` 回逻辑层。
- 选项不生效：确保 option 为纯对象，避免函数型配置；App 端需序列化安全。
- 初始化竞态：非 App 端在 inited 回调中补发 setOption。
- 内存泄漏：确保 beforeUnmount 中 dispose 实例，逻辑层不持有强引用。

**章节来源**   
- [EChartWrapper.vue:163-223](file://src/components/chart/EChartWrapper.vue#L163-L223)
- [EChartWrapper.vue:113-121](file://src/components/chart/EChartWrapper.vue#L113-L121)
- [EChartWrapper.vue:65-77](file://src/components/chart/EChartWrapper.vue#L65-L77)

## 结论

`EChartWrapper` 通过适配器模式统一了 H5、小程序与 App 端的 ECharts 渲染差异，借助 renderjs 将视图层编程与业务层解耦，实现了清晰的接口契约与稳定的生命周期管理。配合 notMerge 整体重设、尺寸同步、高 DPI 适配与实例释放等策略，项目在跨端一致性与性能之间取得平衡。上层组件只需关注数据与交互语义，即可在多端获得一致的图表体验。

[本节为总结性内容，不直接分析具体文件]

## 附录

### 跨端适配要点清单

- 统一对外 props 与事件，屏蔽平台差异。
- H5/小程序使用 uni-echarts，App 端使用 renderjs。
- option 变更使用 notMerge 整体重设。
- App 端尺寸与 dpr 必须显式传入。
- 点击事件经 callMethod 桥接，统一上抛。
- 卸载时释放实例，避免内存泄漏。
- 数据项颜色静态化，兼容序列化限制。

**章节来源**   
- [EChartWrapper.vue:1-13](file://src/components/chart/EChartWrapper.vue#L1-L13)
- [EChartWrapper.vue:128-223](file://src/components/chart/EChartWrapper.vue#L128-L223)
- [DrillChartCard.vue:152-186](file://src/components/chart/DrillChartCard.vue#L152-L186)