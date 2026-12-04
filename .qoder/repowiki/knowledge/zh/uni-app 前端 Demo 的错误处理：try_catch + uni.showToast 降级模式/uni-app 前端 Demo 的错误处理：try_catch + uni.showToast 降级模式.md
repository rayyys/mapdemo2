---
kind: error_handling
name: uni-app 前端 Demo 的错误处理：try/catch + uni.showToast 降级模式
category: error_handling
scope:
    - '**'
source_files:
    - src/composables/useChartDrillDown.js
    - src/utils/markdownParser.js
    - src/pages/chat/index.vue
    - src/services/agentService.js
    - src/components/chat/EmbeddedMapCard.vue
---

## 1. 整体方式

本仓库是一个基于 uni-app + Vue 3 + Vite 的前端 Demo，**没有统一的错误类型定义、错误码枚举、全局错误边界或中间件**。错误处理以「局部 try/catch + `console.error` + `uni.showToast`」为主，属于轻量级、按场景分散处理的风格。

- 未使用 `throw new Error(...)` 作为跨层传播机制（仅在解析失败时抛出一次，被同函数 catch 消化）。
- 未使用 `Error` 子类、错误码对象、`reject(new Error(...))` 等结构化错误模型。
- 未使用 `try { ... } finally { ... }` 之外的统一清理逻辑（仅 `useChartDrillDown.js` 用 `finally` 重置 loading 锁）。
- 无 `onError` / `errorCaptured` 等 Vue 全局错误钩子；无 `uni.onError` 注册。

## 2. 关键文件与位置

| 文件 | 错误处理方式 |
| --- | --- |
| `src/composables/useChartDrillDown.js` | `try/catch` 包裹下钻请求，`catch` 中 `console.error` 并 `uni.showToast('明细加载失败,请重试')`，`finally` 重置 `loading` 锁 |
| `src/utils/markdownParser.js` | `JSON.parse` 的 `try/catch`，失败时把原始内容回退为 markdown 文本块（降级而非抛错） |
| `src/pages/chat/index.vue` | `uni.getSystemInfoSync()` 的 `try/catch`，失败时 `statusBarHeight = 0` |
| `src/components/chat/EmbeddedMapCard.vue` | `<img @error="onImgError">` 图片加载失败回调 |
| `src/services/agentService.js` | 无 try/catch；Mock 分支在找不到明细时返回空结构 `{ drillable: false, xAxis: [], series: [{ data: [] }] }` 作为兜底 |

## 3. 架构与约定

### 3.1 网络请求层不抛错，由调用方捕获
`sendChatMessage` 和 `getChartDrillDownDetail` 直接 `return res.data`，不做 `try/catch`。因此 `uni.request` 的异常会向上传播到调用方（`pages/chat/index.vue` 通过 `await sendChatMessage(...)` 配合 `Promise.all` 暴露给上层）。当前页面未对 `sendMessage` 加外层 try/catch，意味着真实后端报错会以未捕获 Promise rejection 形式出现。

### 3.2 业务副作用层的 catch 模式
`useChartDrillDown.drillDown` 是仓库中最完整的错误处理片段：
```js
try {
  // 缓存查询或 getChartDrillDownDetail
} catch (e) {
  console.error('下钻明细加载失败:', e)
  uni.showToast({ title: '明细加载失败,请重试', icon: 'none' })
  return false
} finally {
  loading.value = false
}
```
约定：
- 所有异步副作用都维护一个 `loading` ref 作为防连点锁；
- `catch` 同时做日志（`console.error`）和用户提示（`uni.showToast`）；
- 返回值语义化：成功 `true`，失败 `false`，调用方据此决定是否压栈。

### 3.3 解析类函数的降级模式
`extractBlocksFromMarkdown` 对 `JSON.parse` 失败采用「降级展示原文」策略：
```js
try {
  const chartBlock = JSON.parse(match[1].trim())
  if (chartBlock && chartBlock.chartType) blocks.push({ type: 'chart', ...chartBlock })
  else throw new Error('invalid chart block')
} catch (e) {
  blocks.push({ type: 'markdown', content: '```chart-json\n' + match[1].trim() + '\n```' })
}
```
即：解析失败不会中断整个解析流程，而是把原始代码块以 markdown 形式保留，保证内容不丢失。

### 3.4 平台 API 调用的防御式 try/catch
`pages/chat/index.vue` 在模块顶层执行 `uni.getSystemInfoSync()` 时包裹 try/catch，失败时回退为 `0`，避免 App 端启动期因系统信息不可用而崩溃。

### 3.5 Mock 分支的静默兜底
`getChartDrillDownDetail` 在 `levelMap[targetLevel]` 不存在时返回一个 `drillable: false` 的空图表结构，而不是抛错。注释说明这是「叶子节点本应被前端拦截，此处兜底」。

## 4. 观察到的约定与约束

- **约定：异步副作用统一用 `loading` ref 做防连点锁，并在 `finally` 中重置。** 来源：`useChartDrillDown.js` 的 `drillDown` 与 `jumpToLevel`/`goBack` 均先检查 `if (loading.value) return`。
- **约定：用户可见的错误通过 `uni.showToast({ icon: 'none' })` 提示，并通过 `console.error` 记录堆栈。** 来源：`useChartDrillDown.js` 的 catch 分支。
- **约定：数据解析失败走降级（降级为 markdown 原文），不向上抛出。** 来源：`markdownParser.js` 的 `extractBlocksFromMarkdown`。
- **约定：平台 API 调用（如 `uni.getSystemInfoSync`）用 try/catch 包裹，失败回退默认值。** 来源：`pages/chat/index.vue` 模块顶层。
- **约束：服务层 `agentService.js` 不捕获 `uni.request` 异常，异常由调用方决定如何处理。** 该文件内无任何 try/catch，且注释明确「真实后端:与 Mock 共用同一套 JSON 协议」。
- **约束：图片资源加载失败通过组件级 `@error` 事件处理，而非全局错误边界。** 来源：`EmbeddedMapCard.vue` 的 `onImgError`。
- **约束：无 `panic`/`recover` 概念（JS 环境），也未见 `process.on('unhandledRejection')` 或 `window.onerror` 全局监听。**

## 5. 结论

该仓库的错误处理是**分散式、无框架依赖**的：每个出错点各自 try/catch，选择 `console.error` + `uni.showToast` 或降级为可用数据。没有统一的错误类型体系、错误码、全局错误处理器或中间件。这种模式适合 Demo 规模，但跨层错误传播能力有限——服务层不捕获异常，调用方需自行负责。