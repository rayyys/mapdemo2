---
kind: configuration_system
name: uni-app 多端项目配置体系（manifest.json / pages.json / vite.config.js）
category: configuration_system
scope:
    - '**'
source_files:
    - src/manifest.json
    - src/pages.json
    - vite.config.js
    - package.json
    - src/main.js
---

## 1. 使用的系统与框架

本项目是 uni-app + Vue 3 + Vite 工程，**没有引入独立的运行时配置系统**（无 `.env`、无 `process.env`、无 `import.meta.env`、无 YAML/TOML/properties 文件）。所有“配置”以以下三类声明式 JSON/JS 文件为主：

- **应用元数据与平台打包配置**：`src/manifest.json`
- **页面路由与全局样式配置**：`src/pages.json`
- **构建期配置**：`vite.config.js`
- **依赖与脚本入口**：`package.json`

运行时层面没有任何自定义的 config loader；`src/main.js` 仅通过 `createSSRApp(App)` 挂载根组件，不读取任何外部配置文件。

## 2. 关键文件

| 文件 | 作用 |
| --- | --- |
| `src/manifest.json` | uni-app 应用清单：名称、appid、版本、`app-plus`（Android/iOS 权限、queries、URL Scheme 白名单）、各小程序平台段（`mp-weixin`、`mp-alipay`、`mp-baidu`、`mp-toutiao`）、`uniStatistics`、`vueVersion` |
| `src/pages.json` | 页面路由表 + `globalStyle` 全局导航栏/背景色配置 |
| `vite.config.js` | Vite 插件注册（`@dcloudio/vite-plugin-uni`、`UniEcharts`）、依赖预构建排除、SCSS 弃用告警抑制 |
| `package.json` | 按平台拆分的 `dev:*` / `build:*` 脚本（`-p app`、`-p mp-weixin` 等），统一通过 `uni` CLI 切换目标平台 |
| `src/main.js` | 应用入口，仅创建 SSR App 实例，无配置加载逻辑 |

## 3. 架构与约定

### 3.1 平台差异化配置集中在 manifest.json
`src/manifest.json` 使用 uni-app 约定的顶层 key 区分平台：
- `app-plus`：5+ App 专属，含 `android.permissions`、`android.queries`（探测外部地图包名）、`ios.urlschemewhitelist`（唤起外部地图的 URL Scheme 白名单）。
- `mp-*`：各小程序平台独立段，如 `mp-weixin`、`mp-alipay`、`mp-baidu`、`mp-toutiao`，统一设置 `usingComponents: true`。
- 其他通用字段：`name`、`appid`、`description`、`versionName`、`versionCode`、`transformPx`、`uniStatistics.enable`、`vueVersion`。

### 3.2 路由与 UI 风格集中管理
`src/pages.json` 集中声明页面路径与 `style`（如 `navigationStyle: "custom"`、`navigationBarTitleText`、`disableScroll`），并通过 `globalStyle` 统一导航栏文字颜色、标题、背景色。新增页面需在此登记，否则无法被 uni-app 路由解析。

### 3.3 构建期配置集中在 vite.config.js
- 插件数组中注册 `uni()` 和 `UniEcharts()`。
- `optimizeDeps.exclude` 显式排除 `uni-echarts`，避免 Vite 预构建破坏该库。
- `css.preprocessorOptions.scss.silenceDeprecations` 压制 Dart Sass 旧 JS API 弃用告警（注释说明这是 uni-app 编译链仍调用旧版 API 的临时处理）。

### 3.4 平台选择由 package.json scripts 驱动
所有 `dev:*` / `build:*` 脚本均通过 `uni -p <platform>` 或 `uni build -p <platform>` 指定目标平台，包括 `app`、`h5`、`mp-weixin`、`mp-alipay`、`mp-baidu`、`mp-jd`、`mp-kuaishou`、`mp-lark`、`mp-qq`、`mp-toutiao`、`mp-harmony`、`mp-xhs`、`quickapp-webview*` 等。不存在按环境（dev/prod）区分的脚本或环境变量分支。

### 3.5 运行时无配置层
仓库中搜索 `process.env`、`import.meta.env`、`.env` 均无匹配结果，`src/main.js` 也不读取任何配置文件。因此当前项目**没有运行时配置加载、环境变量注入或 feature flag 机制**——所有行为差异通过 uni-app 的平台判断 API（如 `uni.getSystemInfoSync().platform`）在业务代码中实现，而非通过配置中心或环境变量。

## 4. 约定与约束

- **平台相关配置必须放在 `src/manifest.json` 对应平台段内**（`app-plus`、`mp-*`），不要散落在业务代码中。
- **页面路由必须在 `src/pages.json` 的 `pages` 数组中声明**，否则 uni-app 无法解析页面路径。
- **新增平台支持时**，需在 `package.json` 中补充对应的 `dev:<platform>` 与 `build:<platform>` 脚本，保持 `-p <platform>` 命名一致。
- **Vite 插件与 SCSS 选项**应集中在 `vite.config.js`，不要分散到各模块。
- **当前仓库未使用 `.env` 文件或环境变量**，若后续需要接入环境变量，应在 `vite.config.js` 中通过 `defineConfig` 暴露给 `import.meta.env`，并在 `package.json` 中按平台拆分脚本。
- **`manifest.json` 中的敏感信息（如 `appid`）属于项目级常量**，当前示例中 `mp-weixin.appid` 为空字符串，实际使用时需替换为真实值。

## 5. 结论

本项目的“配置系统”本质上是 **uni-app 原生声明式配置 + Vite 构建配置 + npm scripts 平台分发**的组合，没有自研的配置加载器、环境变量系统或 feature flag 机制。配置的组织方式遵循 uni-app 约定：`manifest.json` 管应用元数据与平台打包、`pages.json` 管路由与全局样式、`vite.config.js` 管构建期行为、`package.json` 管平台脚本入口。