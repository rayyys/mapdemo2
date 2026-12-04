---
kind: frontend_style
name: uni-app SCSS 主题变量 + scoped 组件样式体系
category: frontend_style
scope:
    - '**'
source_files:
    - src/uni.scss
    - vite.config.js
    - package.json
    - src/App.vue
    - src/pages/chat/index.vue
    - src/components/chat/MessageItem.vue
    - src/components/chat/ActionChips.vue
    - src/components/chat/MarkdownBlock.vue
    - src/components/chat/EmbeddedMapCard.vue
    - src/components/chart/DrillChartCard.vue
    - src/components/chart/EChartWrapper.vue
---

## 1. 使用的系统/方法

本项目基于 **uni-app 3.x + Vue 3 + Vite**，前端样式体系由以下要素构成：

- **SCSS 预处理**：通过 `vite.config.js` 中 `css.preprocessorOptions.scss.silenceDeprecations: ['legacy-js-api']` 启用 Sass，并压制 uni-app 编译链对旧版 Dart Sass JS API 的弃用告警。
- **全局设计令牌**：`src/uni.scss` 集中声明 uni-app 官方扩展变量（颜色、字号、间距、圆角等），项目可直接引用 `$uni-*` 变量而不需 import。
- **组件级 scoped 样式**：所有 `.vue` 组件均使用 `<style lang="scss" scoped>`（仅 `EChartWrapper.vue` 使用 `<style scoped>` 原生 CSS）。
- **rpx 响应式单位**：页面与组件样式统一使用 `rpx`（如 `56rpx`、`28rpx`、`40rpx`、`76rpx`），适配多端屏幕尺寸。
- **无第三方 UI 库**：未引入 Element Plus / Ant Design Mobile / TDesign 等组件库，所有交互控件（按钮、输入框、卡片、胶囊）均为手写样式。
- **无 Tailwind**：仓库中不存在 `tailwind.config.*` 或 `postcss.config.*`。

## 2. 关键文件

| 文件 | 作用 |
| --- | --- |
| `src/uni.scss` | 全局 SCSS 设计令牌（颜色/字号/间距/圆角/透明度） |
| `vite.config.js` | Vite 配置，注册 `@dcloudio/vite-plugin-uni` 与 `UniEcharts()`，开启 SCSS 预处理器 |
| `package.json` | 依赖 `sass ^1.108.2`、`@dcloudio/uni-components`、`echarts`、`uni-echarts`、`markdown-it`、`mp-html` |
| `src/App.vue` | 应用入口，含空 `<style>` 公共 CSS 占位 |
| `src/pages/chat/index.vue` | 主聊天页，最大样式示例（顶部栏、欢迎态、消息流、底部输入区） |
| `src/components/chat/*.vue` | 对话子组件（ActionChips、EmbeddedMapCard、MarkdownBlock、MessageItem） |
| `src/components/chart/*.vue` | 图表子组件（DrillChartCard、EChartWrapper） |

## 3. 架构与约定

### 3.1 设计令牌分层

`src/uni.scss` 按语义分组声明 `$uni-*` 变量：

- 行为色：`$uni-color-primary` (`#007aff`)、`$uni-color-success`、`$uni-color-warning`、`$uni-color-error`
- 文字色：`$uni-text-color` (`#333`)、`$uni-text-color-inverse`、`$uni-text-color-grey`、`$uni-text-color-placeholder`、`$uni-text-color-disable`
- 背景色：`$uni-bg-color` (`#fff`)、`$uni-bg-color-grey`、`$uni-bg-color-hover`、`$uni-bg-color-mask`
- 边框色：`$uni-border-color` (`#c8c7cc`)
- 字号：`$uni-font-size-sm/base/lg`（12/14/16）
- 图片尺寸：`$uni-img-size-sm/base/lg`（20/26/40）
- 圆角：`$uni-border-radius-sm/base/lg/circle`（2/3/6/50%）
- 水平/垂直间距：`$uni-spacing-row-*`、`$uni-spacing-col-*`
- 透明度：`$uni-opacity-disabled` (0.3)
- 文章场景：`$uni-color-title`、`$uni-font-size-title`、`$uni-color-subtitle`、`$uni-font-size-subtitle`、`$uni-color-paragraph`、`$uni-font-size-paragraph`

### 3.2 组件样式组织

- 每个 `.vue` 组件在 `<script setup>` 之后紧跟 `<style lang="scss" scoped>`，类名采用 BEM 风格前缀（如 `.chat-page`、`.top-bar`、`.input-bar`、`.demo-card`、`.message-list`）。
- 页面级布局使用 Flexbox（`display: flex; flex-direction: column`），配合 `flex: 1; height: 0` 保证 `scroll-view` 正确收缩。
- 渐变主色调为蓝紫系：`linear-gradient(135deg, #6E85FF, #4C6FFF)` 与 `linear-gradient(135deg, #4C6FFF, #3B5BE8)`，用于 Logo、欢迎图标、发送按钮。
- 毛玻璃效果：`backdrop-filter: blur(10px)` 配合半透明背景（`rgba(245, 247, 250, 0.96)`）用于顶部栏与底部输入区。
- 安全区域适配：`padding-bottom: calc(18rpx + env(safe-area-inset-bottom))` 兼容刘海屏。

### 3.3 构建链路中的样式处理

`vite.config.js` 中仅注册 `uni()` 与 `UniEcharts()` 两个插件，未自定义 SCSS 全局注入路径；`optimizeDeps.exclude` 排除 `uni-echarts`。Sass 以 uni-app 内置方式加载 `src/uni.scss`。

## 4. 约定与约束

- **样式语言**：组件样式统一使用 `<style lang="scss" scoped>`（除 `EChartWrapper.vue` 外），Vite 通过 `preprocessorOptions.scss` 启用 Sass。
- **单位**：视觉尺寸统一使用 `rpx`，避免硬编码 `px`（仅阴影等少数场景例外）。
- **命名空间**：类名以页面/区块语义命名（`.chat-page`、`.top-bar-inner`、`.welcome-icon`、`.demo-card`、`.input-bar`、`.send-btn`），未见 CSS Modules 或 CSS-in-JS。
- **主题定制点**：通过覆盖 `src/uni.scss` 中的 `$uni-*` 变量实现主题替换，这是 uni-app 官方推荐的插件/用户定制方式（见文件头部注释）。
- **无全局样式污染**：`src/App.vue` 的 `<style>` 仅保留注释 `/*每个页面公共css */`，实际公共样式集中在各组件 scoped 块内。
- **无响应式断点**：未发现 `@media` 查询，响应式完全依赖 `rpx` 与 Flexbox 自适应。
- **无 CSS 工具库**：未使用 Tailwind、PostCSS 插件、CSS-in-JS 方案。
- **图表样式隔离**：`EChartWrapper.vue` 使用原生 `<style scoped>`，其余组件使用 SCSS，二者在项目中并存。