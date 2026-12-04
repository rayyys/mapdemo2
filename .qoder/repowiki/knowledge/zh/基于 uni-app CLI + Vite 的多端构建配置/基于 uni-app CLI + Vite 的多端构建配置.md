---
kind: build_system
name: 基于 uni-app CLI + Vite 的多端构建配置
category: build_system
scope:
    - '**'
source_files:
    - package.json
    - vite.config.js
    - src/manifest.json
    - src/pages.json
    - package-lock.json
---

## 1. 使用的构建系统

本项目采用 **uni-app（@dcloudio/uni-app 3.0）** 作为多端统一构建框架，底层使用 **Vite 5** 作为开发服务器与打包工具，并通过 `@dcloudio/vite-plugin-uni` 插件接入 uni-app 的编译管线。所有构建入口集中在 `package.json` 的 `scripts` 字段中，通过 `uni` CLI 命令按目标平台分别执行。

## 2. 关键文件

- `package.json`：定义全部 `dev:*` / `build:*` 脚本，以及 uni-app 各平台依赖（App、H5、微信小程序、支付宝小程序、百度小程序、QQ 小程序、头条小程序、快手小程序、飞书小程序、京东小程序、鸿蒙、QuickApp Webview 等）。
- `vite.config.js`：注册 `@dcloudio/vite-plugin-uni` 与 `uni-echarts` 的 Vite 插件，排除 `uni-echarts` 预优化，并针对 Dart Sass 旧版 JS API 关闭弃用告警。
- `src/manifest.json`、`src/pages.json`：uni-app 运行时配置（应用清单、页面路由），由 uni-app CLI 在构建时消费。
- `package-lock.json`：锁定依赖版本，确保构建可复现。

## 3. 架构与约定

### 3.1 脚本命名约定

- 开发脚本统一为 `dev:<platform>`，例如 `dev:h5`、`dev:mp-weixin`、`dev:app`；SSR 模式额外提供 `dev:h5:ssr`。
- 构建脚本统一为 `build:<platform>`，对应 `uni build -p <platform>`；H5 默认无 `-p` 参数（`build:h5`），SSR 使用 `--ssr` 标志。
- 自定义平台通过 `dev:custom` / `build:custom` 暴露，内部调用 `uni -p` / `uni build -p`。

### 3.2 多端产物

每个 `build:<platform>` 都会调用 uni-app CLI 针对指定平台生成独立产物目录（由 uni-app 约定输出到 `dist/<platform>/...`）。项目同时声明了 App、H5 及十余个小程序平台的依赖包，因此同一份源码可被编译到这些平台。

### 3.3 样式预处理

SCSS 通过 Vite 的 `css.preprocessorOptions.scss` 注入，并使用 `silenceDeprecations: ['legacy-js-api']` 抑制 Dart Sass 旧 API 警告——注释说明这是 uni-app 编译链仍调用旧版 JS API 的临时兼容措施，待 Dart Sass 2.0 移除该 API 后可移除该项。

### 3.4 ECharts 集成

通过 `UniEcharts()` 插件与 `optimizeDeps.exclude` 排除 `uni-echarts`，避免 Vite 预构建破坏其运行时适配逻辑。

## 4. 约束与规则

- **构建入口唯一性**：所有开发与构建操作均通过 `npm run dev:*` / `npm run build:*` 触发，不直接调用 `uni` 或 `vite` 二进制（CLI 封装保证平台参数一致）。
- **平台扩展方式**：新增平台需在 `package.json` 的 `dependencies` 中添加对应的 `@dcloudio/uni-mp-*` 包，并在 `scripts` 中补充 `dev:<name>` 与 `build:<name>` 两条脚本。
- **依赖版本锁定**：所有 `@dcloudio/*` 包版本固定为 `3.0.0-5030420261029002`，Vite 固定为 `5.2.8`，Rollup 固定为 `4.14.3`，以保证跨环境构建一致性。
- **无 CI / Docker / Makefile**：仓库根目录不存在 `Makefile`、`Dockerfile`、`.github/`、`.circleci/`、`.gitlab-ci.yml`、`Jenkinsfile` 或 `build.sh` 等 CI/容器化/发布流水线文件，也未发现版本自动递增或发布脚本。构建与发布目前仅依赖本地 npm scripts。
- **版本号策略**：`package.json` 中 `version` 硬编码为 `"0.0.0"`，未使用动态版本号或 git tag 注入机制。