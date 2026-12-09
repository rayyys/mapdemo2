# mapdemo2 嵌入第三方 H5 页面 —— 实施方案

> 本文档描述将 mapdemo2（uni-app AI 对话助手）以弹窗形态接入宿主 H5 页面的两种路径。  
> 编写日期：2026-12-09，基于当前项目单页面（pages/chat/index）结构。

---

## 路径 A：独立部署 + iframe 弹窗

### A.1 架构概览

```
┌──────────────── 宿主 H5 页面 ────────────────────┐
│                                                  │
│   [悬浮球 / 按钮]  ──点击──▶  overlay (fixed)    │
│                              ┌────────────────┐  │
│                              │   <iframe>     │  │
│                              │  src = 本项目  │  │
│                              └────────────────┘  │
│                                                  │
│   ◀──── postMessage 双向通信 ────▶               │
└──────────────────────────────────────────────────┘
                      │
                      │  HTTPS
                      ▼
┌──────────── mapdemo2 静态服务 ────────────────────┐
│  /ai-assistant/index.html                        │
│  /ai-assistant/assets/...                        │
│  (npm run build:h5 产物直接部署)                  │
└──────────────────────────────────────────────────┘
```

### A.2 mapdemo2 侧准备（几乎零改动）

| 步骤 | 说明 |
|------|------|
| 1. 构建 | `npm run build:h5`，产物在 `dist/build/h5/` |
| 2. 部署 | 将产物上传到任意静态托管（CDN / Nginx / Vercel），路径示例：`https://ai.example.com/widget/` |
| 3. CORS（可选） | 若宿主与本项目不同源，iframe 本身不受 CORS 限制，但 postMessage 需双方校验 origin |
| 4. 新增通信层（可选） | 在 `src/pages/chat/index.vue` 的 `onMounted` 中注册 `window.addEventListener('message', handler)` 接收宿主指令 |

#### A.2.1 可选：通信层代码骨架

```js
// src/utils/embedBridge.js（新建）
const HOST_ORIGIN = import.meta.env.VITE_HOST_ORIGIN || '*'

export function initEmbedBridge({ onCommand }) {
  function handler(event) {
    // 生产环境应校验 event.origin
    if (HOST_ORIGIN !== '*' && event.origin !== HOST_ORIGIN) return
    const { type, payload } = event.data || {}
    if (type?.startsWith('ai-chat:')) {
      onCommand(type, payload)
    }
  }
  window.addEventListener('message', handler)

  return {
    // 向宿主发送事件
    emit(type, payload = {}) {
      window.parent.postMessage({ type: `ai-chat:${type}`, payload }, HOST_ORIGIN)
    },
    destroy() {
      window.removeEventListener('message', handler)
    }
  }
}
```

```js
// 在 chat/index.vue onMounted 中
import { initEmbedBridge } from '@/utils/embedBridge'

let bridge
onMounted(() => {
  bridge = initEmbedBridge({
    onCommand(type, payload) {
      if (type === 'ai-chat:send') {
        // 宿主传入文本，模拟用户发送
        inputText.value = payload.text
        sendMessage()
      }
    }
  })
  bridge.emit('ready')
})
onUnmounted(() => bridge?.destroy())
```

### A.3 宿主侧实现

#### A.3.1 HTML 结构

```html
<!-- 触发器 -->
<button id="ai-chat-trigger" class="ai-fab">✦ AI</button>

<!-- 弹窗遮罩 -->
<div id="ai-chat-overlay" class="ai-overlay" hidden>
  <div class="ai-dialog">
    <div class="ai-dialog-header">
      <span>AI 数据助手</span>
      <button id="ai-chat-close">✕</button>
    </div>
    <iframe
      id="ai-chat-frame"
      src="https://ai.example.com/widget/"
      sandbox="allow-scripts allow-same-origin allow-popups allow-top-navigation-by-user-activation"
      allow="geolocation"
    ></iframe>
  </div>
</div>
```

#### A.3.2 CSS（桌面端 + 移动端自适应）

```css
/* 悬浮球 */
.ai-fab {
  position: fixed; right: 24px; bottom: 24px; z-index: 9000;
  width: 56px; height: 56px; border-radius: 50%;
  background: #4F46E5; color: #fff; font-size: 14px;
  border: none; cursor: pointer; box-shadow: 0 4px 12px rgba(79,70,229,.3);
}

/* 遮罩层 */
.ai-overlay {
  position: fixed; inset: 0; z-index: 9500;
  background: rgba(0,0,0,.45);
  display: flex; align-items: center; justify-content: center;
}
.ai-overlay[hidden] { display: none; }

/* 弹窗容器 */
.ai-dialog {
  width: 420px; height: min(80vh, 700px);
  border-radius: 16px; overflow: hidden;
  background: #fff; display: flex; flex-direction: column;
  box-shadow: 0 20px 60px rgba(0,0,0,.2);
}
.ai-dialog-header {
  padding: 12px 16px; font-weight: 600; font-size: 15px;
  display: flex; justify-content: space-between; align-items: center;
  border-bottom: 1px solid #eee;
}
.ai-dialog iframe {
  flex: 1; width: 100%; border: none;
}

/* 移动端全屏 */
@media (max-width: 640px) {
  .ai-dialog { width: 100vw; height: 100vh; border-radius: 0; }
}
```

#### A.3.3 JS 控制逻辑

```js
const overlay = document.getElementById('ai-chat-overlay')
const frame = document.getElementById('ai-chat-frame')
const trigger = document.getElementById('ai-chat-trigger')
const closeBtn = document.getElementById('ai-chat-close')
const WIDGET_ORIGIN = 'https://ai.example.com'

trigger.onclick = () => { overlay.hidden = false }
closeBtn.onclick = () => { overlay.hidden = true }

// 向 iframe 发送消息
function sendToWidget(type, payload) {
  frame.contentWindow.postMessage({ type, payload }, WIDGET_ORIGIN)
}

// 监听 iframe 事件
window.addEventListener('message', (e) => {
  if (e.origin !== WIDGET_ORIGIN) return
  const { type, payload } = e.data || {}
  if (type === 'ai-chat:ready') {
    console.log('AI Chat 已就绪')
  }
  if (type === 'ai-chat:close') {
    overlay.hidden = true
  }
})
```

### A.4 注意事项与坑

| 问题 | 解决 |
|------|------|
| iframe 内调用 `window.location.href = 'iosamap://...'` 被拦截 | sandbox 加 `allow-top-navigation-by-user-activation`，或 mapLauncher 改为 `target="_blank"` |
| 移动端虚拟键盘遮挡输入框 | iframe 高度用 `100dvh` 而非 `100vh`，或在 mapdemo2 中监听 `visualViewport` 动态调整 |
| 第三方 Cookie 被浏览器屏蔽（Safari ITP） | 本项目不使用 Cookie 鉴权；若将来需要，改用 postMessage 传 token |
| iframe 内页面无法获取宿主页面 DOM | 设计如此，所有交互走 postMessage 协议 |
| 加载性能 | iframe 首次加载完整 bundle → 可在宿主空闲时 `prefetch` 子资源，或给 iframe 加 `loading="lazy"` |

### A.5 验收清单

- [ ] `npm run build:h5` 产物能在静态服务器正常访问
- [ ] 宿主页点击悬浮球 → iframe 加载对话页面
- [ ] 点击关闭按钮 → 弹窗消失、iframe 保留（不重复加载）
- [ ] 移动端全屏适配正常
- [ ] 地图唤起按钮不报错（或优雅降级为 toast 提示）
- [ ] postMessage 双向通信可达（宿主发 text → iframe 自动发送）

---

## 路径 B：封装为 Web Component

### B.1 架构概览

```
┌────────────── 宿主 H5 页面 ──────────────────────┐
│                                                  │
│   <ai-chat-dialog                                │
│     api-base="https://backend.example.com"        │
│     theme="dark"                                 │
│   />                                             │
│                                                  │
│   Shadow DOM 内部:                               │
│   ┌──────────────────────────────────────────┐   │
│   │  [trigger slot]  →  点击展开 dialog      │   │
│   │  ┌────────────────────────────────────┐  │   │
│   │  │  Vue 3 实例挂载点                   │  │   │
│   │  │  (mapdemo2 核心组件渲染在此)        │  │   │
│   │  │  echarts / markdown-it 打包在内     │  │   │
│   │  └────────────────────────────────────┘  │   │
│   └──────────────────────────────────────────┘   │
│                                                  │
│   对外 API:                                      │
│   - Attributes: api-base, theme, visible         │
│   - Events:     @ready, @close, @message         │
│   - Methods:    .open(), .close(), .send(text)   │
└──────────────────────────────────────────────────┘
```

产物：单个 JS 文件（~350KB gzip）+ 可选 CSS 提取，通过 `<script>` 或 `import` 引入。

### B.2 整体策略

核心思路：**不改 uni-app 源码逻辑**，而是在构建后做一次「外壳封装」：

1. 使用 `build:h5` 生成标准 uni-app H5 产物
2. 新建一个 **wrapper 入口**（`src/widget-entry.js`），以 Web Component 方式 mount/unmount Vue 实例
3. Vite 二次构建，把 wrapper + 产物打成 IIFE / ESM 单文件

或者更干净的做法：

1. **抽取核心组件**，去掉 uni-app 壳，只保留 Vue 组件树
2. 用 `defineCustomElement`（Vue 3.13+ 原生支持）直接输出 Web Component

推荐后者，改造量可控（单页面项目组件树较浅）。

### B.3 mapdemo2 侧改造步骤

#### B.3.1 新建独立入口 `widget/vite.widget.config.js`

```js
// widget/vite.widget.config.js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue({ customElement: true })],
  build: {
    lib: {
      entry: resolve(__dirname, 'widget/index.js'),
      fileName: 'ai-chat-dialog',
      formats: ['es', 'iife'],
    },
    rollupOptions: {
      // 如需外部化 echarts 可在此配置
    },
    cssCodeSplit: false, // 样式内联到 JS（Shadow DOM 需要）
  },
  resolve: {
    alias: { '@': resolve(__dirname, '../src') },
  },
})
```

#### B.3.2 新建 `widget/index.js`（Web Component 注册入口）

```js
import { defineCustomElement } from 'vue'
import AiChatCe from './AiChat.ce.vue'

const AiChatDialog = defineCustomElement(AiChatCe)
customElements.define('ai-chat-dialog', AiChatDialog)

export { AiChatDialog }
```

#### B.3.3 新建 `widget/AiChat.ce.vue`（Shadow DOM 宿主组件）

```vue
<template>
  <!-- 将 chat/index.vue 的核心逻辑直接搬入或用 iframe 兜底 -->
  <div class="ai-chat-root" :class="theme">
    <!-- 方式一：直接内嵌组件树（需去掉 uni-* 标签） -->
    <!-- 方式二：保留 iframe 但由 Web Component 管理生命周期 -->
    <div class="ai-chat-dialog" :style="{ display: visible ? 'flex' : 'none' }">
      <!-- 对话 UI -->
      <slot name="header">
        <div class="dialog-header">
          <span>AI 数据助手</span>
          <button @click="$emit('close')">✕</button>
        </div>
      </slot>
      <div class="dialog-body" ref="bodyRef">
        <!-- ChatContent 组件（从 pages/chat/index.vue 抽取） -->
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'
// 注意：此处 import 的组件需要把 uni-<view> 换成 <div>
// 把 uni.showToast 换成自定义 toast
const props = defineProps({
  apiBase: String,
  theme: { type: String, default: 'light' },
  visible: { type: Boolean, default: false },
})
const emit = defineEmits(['ready', 'close', 'message'])

onMounted(() => emit('ready'))
</script>

<style>
/* 这里的所有样式会被编译进 Shadow DOM，天然隔离 */
.ai-chat-root { /* ... */ }
</style>
```

#### B.3.4 uni-app 依赖替换清单

| 原始依赖 | 替换方案 | 改动文件 |
|----------|----------|----------|
| `<view>` `<text>` `<image>` | `<div>` `<span>` `<img>` | 全局搜索替换，约 3-4 个 .vue 文件 |
| `uni.showToast()` | 轻量 toast 函数（10 行 DOM 操作） | 新建 `widget/compat/uni.js` |
| `uni.getSystemInfoSync().statusBarHeight` | 固定返回 0（Web 无状态栏） | 同上 |
| `uni-echarts` / renderjs | 直接用 `echarts`（H5 端本来就走 DOM） | `EChartWrapper.vue` 改为 `<div ref>` + `echarts.init` |
| `#ifdef H5` / `#ifdef APP-PLUS` | 只保留 H5 分支，去掉条件编译注释 | 各组件 |
| `markdown-it` | 无需改动，已是标准 npm 包 | — |
| `mapLauncher.js` | `window.open(scheme)` 替代 `uni.openLocation` | 小改 |
| `staticMapUrl.js` | 无需改动（纯 URL 拼接） | — |

#### B.3.5 构建脚本

```json
// package.json 新增
{
  "scripts": {
    "build:widget": "vite build --config widget/vite.widget.config.js",
    "dev:widget": "vite --config widget/vite.widget.config.js"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.0"
  }
}
```

### B.4 宿主侧使用

```html
<!DOCTYPE html>
<html>
<head>
  <script type="module" src="https://cdn.example.com/ai-chat-dialog.es.js"></script>
</head>
<body>
  <!-- 声明式 -->
  <ai-chat-dialog api-base="https://api.example.com" theme="light" />

  <!-- 命令式控制 -->
  <button onclick="document.querySelector('ai-chat-dialog').setAttribute('visible', '')">
    打开 AI 助手
  </button>

  <script>
    const dialog = document.querySelector('ai-chat-dialog')
    dialog.addEventListener('ready', () => console.log('AI Chat ready'))
    dialog.addEventListener('close', () => dialog.removeAttribute('visible'))
  </script>
</body>
</html>
```

### B.5 关键技术细节

#### B.5.1 Shadow DOM 内 echarts 渲染

ECharts 的 `canvas` 元素在 Shadow DOM 内**完全可用**，但注意：
- `echarts.init()` 的容器必须已在 Shadow DOM 中挂载
- 事件监听（tooltip 等）走 Shadow DOM 事件冒泡，`composed: true` 的自定义事件可穿透

#### B.5.2 样式穿透与全局 CSS

```css
/* 宿主可穿透 Shadow DOM 的仅有 ::part 选择器 */
ai-chat-dialog::part(dialog) { border-radius: 8px; }
```

在 Web Component 模板中给需要外部定制的节点加 `part="dialog"`。

#### B.5.3 生命周期管理

```js
// 宿主动态加载/销毁
import { AiChatDialog } from 'ai-chat-dialog.es.js'

// 挂载
const el = new AiChatDialog()
document.body.appendChild(el)

// 销毁（内部会调用 Vue app.unmount() + dispose echarts）
el.remove()
```

### B.6 注意事项与坑

| 问题 | 解决 |
|------|------|
| Shadow DOM 内 `position: fixed` 行为异常（参照物变为 host 元素） | 弹窗层用绝对定位 + host 元素自身 fixed，或使用 `<dialog>` + `popover` API |
| Vue 的 `scoped` 样式不穿透 Shadow DOM | Web Component 入口用 `.ce.vue` 后缀，Vite 会自动注入 Shadow Root |
| uni-app `pages.json` 的 `disableScroll` 对宿主无效 | 改为 JS 手动控制 `body.style.overflow` |
| echarts SSR 不兼容 | 本项目不涉及 SSR，无需处理 |
| 首次加载体积（echarts ~180KB + markdown-it ~30KB + Vue ~40KB） | 按需引入 echarts 模块（`echarts/core` + 只用到的 chart 类型），可压到 ~120KB |
| 宿主 CSP 策略严格 | 产物不含 `eval()`，但需 `script-src 'self'` 包含 CDN 域名 |

### B.7 验收清单

- [ ] `npm run build:widget` 输出单文件 JS + CSS（或内联）
- [ ] 在空白 HTML 中 `<script>` 引入后，`<ai-chat-dialog>` 可正常渲染对话
- [ ] 样式不泄漏到宿主，宿主样式不影响内部
- [ ] `visible` / `api-base` / `theme` attribute 响应式生效
- [ ] 点击关闭触发 `close` 事件
- [ ] 移动端弹窗全屏 / 桌面端右侧面板两种形态
- [ ] echarts 图表在 Shadow DOM 内正常渲染和交互
- [ ] Lighthouse 性能分 > 80（首屏加载 < 2s）

---

## 附录：路径选择决策树

```
需要嵌入第三方 H5？
│
├─ 只需快速上线、不关心调用深度？
│   └─ ▶ 路径 A（iframe）
│       成本：< 1 天
│       改动：零 / 仅加 embedBridge.js
│
├─ 需要框架无关、可 npm install？
│   └─ ▶ 路径 B（Web Component）
│       成本：3-5 天
│       改动：去 uni-app 壳 + 新建 widget 构建链
│
└─ 宿主本身就是 Vue 3 且需深度定制？
    └─ ▶ 路径 C（Vue 组件库，未来演进）
        成本：5-7 天
        改动：同 B 但输出 Vue 插件而非 Custom Element
```

---

## 附录：文件变更预估（路径 B）

```
新增文件：
  widget/
  ├── vite.widget.config.js     # Vite 库模式构建配置
  ├── index.js                  # Custom Element 注册入口
  ├── AiChat.ce.vue             # Shadow DOM 宿主组件
  ├── ChatContent.vue           # 从 pages/chat/index.vue 抽取的核心 UI
  ├── compat/
  │   └── uni.js               # uni.* API 的 Web 兼容实现（~30行）

改动文件（仅去 uni 标签/条件编译）：
  src/components/chat/MarkdownBlock.vue   # <view> → <div>
  src/components/chat/MessageItem.vue     # <view> → <div>, <text> → <span>
  src/components/chat/EmbeddedMapCard.vue # 同上 + mapLauncher 改 window.open
  src/components/chart/EChartWrapper.vue  # 去 renderjs，直接 echarts.init
  src/components/chart/DrillChartCard.vue # 同上

不动的文件（逻辑纯 JS，无 uni 依赖）：
  src/utils/markdownParser.js
  src/utils/staticMapUrl.js
  src/utils/coordTransform.js
  src/composables/useTypewriterStream.js
  src/composables/useChartDrillDown.js
  src/services/agentService.js
  src/mock/demoData.js
```
