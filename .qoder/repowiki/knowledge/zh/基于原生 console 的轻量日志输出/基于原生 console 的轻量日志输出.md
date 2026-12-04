---
kind: logging_system
name: 基于原生 console 的轻量日志输出
category: logging_system
scope:
    - '**'
source_files:
    - src/App.vue
    - src/components/chart/EChartWrapper.vue
    - src/composables/useChartDrillDown.js
    - package.json
---

## 1. 使用的系统/方案

本仓库**没有引入任何第三方日志框架**。`package.json` 的 `dependencies` 与 `devDependencies` 中不存在 `winston`、`pino`、`bunyan`、`log4js`、`debug`、`consola` 等日志库；也没有 `src/log`、`src/logging`、`src/logger` 之类的目录。所有日志输出均直接使用浏览器/运行时的原生 `console` API（`console.log`、`console.error`）。

## 2. 关键文件

- `src/App.vue`：应用生命周期入口，使用 `console.log` 打印 `App Launch` / `App Show` / `App Hide`。
- `src/components/chart/EChartWrapper.vue`：图表渲染组件，在 renderjs 逻辑分支中使用 `console.log` 打印 `[EChartWrapper][logic]`、`[EChartWrapper][renderjs]` 前缀的调试信息（如 `inited`、`chart click`、`mailbox written`、`callMethod sent`），并在 mailbox 写入失败时使用 `console.error('[EChartWrapper][renderjs] mailbox failed', e)`。
- `src/composables/useChartDrillDown.js`：下钻逻辑中捕获异常后调用 `console.error('下钻明细加载失败:', e)`。

## 3. 架构与约定

- **无中心化 logger 模块**：不存在统一的 logger 初始化或配置入口，各业务/组件自行直接调用 `console`。
- **无结构化字段**：日志为纯字符串拼接，未定义统一的 JSON 结构体（无 `level`、`timestamp`、`module`、`traceId` 等字段）。
- **无日志级别管理**：仅使用 `console.log` 与 `console.error` 两个语义级别，没有 `info`/`warn`/`debug` 的分级策略，也没有按环境（dev/build）开关日志的配置。
- **无 sink/输出路由**：日志直接写入宿主环境的控制台，未实现自定义 sink、文件落盘、远程上报或聚合采集。
- **命名约定**：组件内日志以 `[组件名][上下文]` 前缀形式标注来源（如 `[EChartWrapper][renderjs]`），便于在控制台快速定位。

## 4. 约束与规则

- 未发现任何强制性的 lint 规则、ESLint 配置或文档要求统一使用某个日志框架；当前模式属于“裸 console”风格。
- 由于是 uni-app 多端工程，`console` 的输出最终由各平台运行时（H5 浏览器、小程序宿主、App 容器）决定，因此代码中未做平台差异化处理。
- 该仓库定位为 Demo/脚手架示例，日志仅为开发期调试用途，未在生产构建层面做剥离或转译配置（`vite.config.js` 中未见针对日志的插件或替换）。