# 静态地图URL构建工具

<cite>
**本文引用的文件**
- [src/utils/staticMapUrl.js](file://src/utils/staticMapUrl.js)
- [src/utils/mapKeys.js](file://src/utils/mapKeys.js)
- [src/utils/coordTransform.js](file://src/utils/coordTransform.js)
- [src/components/chat/EmbeddedMapCard.vue](file://src/components/chat/EmbeddedMapCard.vue)
- [src/utils/mapLauncher.js](file://src/utils/mapLauncher.js)
- [src/mock/demoData.js](file://src/mock/demoData.js)
- [tests/ios-webkit-check.mjs](file://tests/ios-webkit-check.mjs)
- [tests/home-btn-check.mjs](file://tests/home-btn-check.mjs)
- [package.json](file://package.json)
</cite>

## 更新摘要

本次更新聚焦于密钥来源与降级路径：`staticMapUrl.js` 不再直接依赖 `mapLauncher.js` 中的高德 Web 服务 key，改为通过 `mapKeys.js` 统一读取构建期环境变量；当 `VITE_AMAP_KEY` 未配置时，`AMAP_KEY` 为空字符串，`buildStaticMapUrl` 因缺少 key 返回空串，内嵌卡片自动回退到本地兜底底图。Mock 数据同步从 `mapKeys.js` 导入 `AMAP_KEY`，使“未配 key → 协议无图 → 本地样本”这条演示链路保持完整。文档相应更新了密钥管理、默认服务商选择、失败路径与 Mock 数据章节，并补充了新的引用文件。

## 目录

1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与可用性考量](#性能与可用性考量)
8. [测试与桩策略](#测试与桩策略)
9. [故障排查指南](#故障排查指南)
10. [结论](#结论)

## 简介

本仓库中的“静态地图 URL 构建工具”负责根据位置坐标、服务商与显示参数，生成高德或腾讯的静态地图图片请求地址。当前默认服务商已切换为高德，Mock 数据与测试套件也同步指向 `restapi.amap.com/v3/staticmap` 端点与高德 Web 服务 key。正式环境中该图由后端 Agent 调用地图官方 WebServiceAPI 生成并放入协议字段；前端仅负责展示，不参与出图，也不持有密钥。工具的存在价值在于：

- 在 Mock 阶段复用同一套 URL 规则，让“协议里有图 / 协议里没图”两条分支都能真实走通；
- 明确记录后端下发这张图时的来源与参数口径，便于前后端联调对表；
- 统一处理坐标系转换，避免经纬度落到错误坐标系而不报错；
- 通过本地兜底图片破坏浏览器缓存，保证回退路径始终拿到带标记点的最新样本。

该工具主要服务于聊天回答框内的内嵌静态地图预览卡片，并在加载失败或密钥缺失时自动回退到本地兜底底图，保证用户体验不中断。

## 项目结构

围绕静态地图 URL 构建的相关代码集中在 `src/utils` 与 `src/components/chat` 两个目录中：

- `src/utils/staticMapUrl.js`：提供统一的静态地图 URL 构造入口，内部按服务商拆分实现，默认 provider 为 `tencent`，但 Mock 层显式传入 `amap`；
- `src/utils/mapKeys.js`：集中暴露高德与腾讯的 Web 服务 key，从构建期环境变量读取，缺失时返回空字符串；
- `src/utils/coordTransform.js`：提供 WGS-84、GCJ-02、BD-09 之间的坐标转换能力；
- `src/components/chat/EmbeddedMapCard.vue`：内嵌静态地图预览卡片，负责优先使用协议中的静态地图 URL，并在失败时回退本地底图；
- `src/utils/mapLauncher.js`：外部地图探测与唤起工具，导出高德 Web 服务 key 供静态地图 Mock 复用；
- `src/mock/demoData.js`：Mock 数据，包含静态地图配置和站点信息，默认 provider 已改为 `amap`，并从 `mapKeys.js` 导入 `AMAP_KEY`；
- `tests/ios-webkit-check.mjs`：iOS WebKit 兼容取证脚本，拦截 `restapi.amap.com/v3/staticmap` 并读取 `map-preview-sample-v2.png`，同时验证协议地图与回退两种分支；
- `tests/home-btn-check.mjs`：「返回首页」按钮取证脚本，覆盖对话态复位、流式回答中途复位、新会话出图与欢迎态重复点击等场景；
- `package.json`：声明 uni-app 多端运行脚本与基础依赖。

```mermaid
graph TB
A["静态地图 URL 构建工具<br/>staticMapUrl.js"] --> B["坐标转换工具<br/>coordTransform.js"]
C["内嵌静态地图卡片<br/>EmbeddedMapCard.vue"] --> D["外部地图唤起工具<br/>mapLauncher.js"]
C --> E["本地兜底图片<br/>static/images/map-preview-sample-v2.png"]
F["密钥统一读取口<br/>mapKeys.js"] --> A
F --> G["Mock 数据<br/>demoData.js"]
G --> A
A --> H["腾讯静态地图 v2"]
A --> I["高德静态地图 v3"]
J["WebKit 兼容测试<br/>ios-webkit-check.mjs"] --> I
J --> E
K["首页按钮取证<br/>home-btn-check.mjs"] --> C
```

**图表来源**
- [src/utils/staticMapUrl.js:22-78](file://src/utils/staticMapUrl.js#L22-L78)
- [src/utils/mapKeys.js:24-31](file://src/utils/mapKeys.js#L24-L31)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/components/chat/EmbeddedMapCard.vue:67-87](file://src/components/chat/EmbeddedMapCard.vue#L67-L87)
- [src/utils/mapLauncher.js:23-30](file://src/utils/mapLauncher.js#L23-L30)
- [src/mock/demoData.js:8-9](file://src/mock/demoData.js#L8-L9)
- [src/mock/demoData.js:455](file://src/mock/demoData.js#L455)
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [tests/home-btn-check.mjs:158-214](file://tests/home-btn-check.mjs#L158-L214)

**章节来源**
- [src/utils/staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [src/utils/mapKeys.js:1-32](file://src/utils/mapKeys.js#L1-L32)
- [src/components/chat/EmbeddedMapCard.vue:1-281](file://src/components/chat/EmbeddedMapCard.vue#L1-L281)
- [src/mock/demoData.js:440-486](file://src/mock/demoData.js#L440-L486)
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [tests/home-btn-check.mjs:1-228](file://tests/home-btn-check.mjs#L1-L228)
- [package.json:1-82](file://package.json#L1-L82)

## 核心组件

### 静态地图 URL 构造器

`buildStaticMapUrl(loc, opt)` 是对外暴露的统一入口，接收一个包含经纬度的位置对象和一组显示选项，返回最终图片 URL。若缺少服务商、key、位置信息或经纬度，则返回空字符串，交由上层组件走本地兜底逻辑。

当前默认行为如下：

- 未指定服务商时使用腾讯静态地图；
- 默认缩放等级为 14；
- 默认尺寸为宽 600、高 300；
- 默认清晰度 scale 为 2；
- 传入坐标会先通过坐标转换工具归一到目标服务商要求的坐标系；
- 所有服务商都要求 key，否则直接返回空串。

```mermaid
flowchart TD
Start(["进入 buildStaticMapUrl"]) --> ParseOpt["解析 opt 默认值<br/>key / zoom / width / height / scale"]
ParseOpt --> PickProvider["选择服务商<br/>默认 tencent"]
PickProvider --> Validate{"是否具备<br/>provider.build / key / loc / lng / lat"}
Validate --> |否| ReturnEmpty["返回空字符串"]
Validate --> |是| Transform["调用 transformCoord 转换坐标"]
Transform --> BuildUrl["调用 provider.build 拼接 URL"]
BuildUrl --> ReturnUrl["返回静态地图 URL"]
ReturnEmpty --> End(["结束"])
ReturnUrl --> End
```

**图表来源**
- [src/utils/staticMapUrl.js:71-78](file://src/utils/staticMapUrl.js#L71-L78)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)

**章节来源**
- [src/utils/staticMapUrl.js:20-79](file://src/utils/staticMapUrl.js#L20-L79)

### 密钥统一读取口

`mapKeys.js` 将高德与腾讯的 Web 服务 key 收敛为单一模块，从构建期环境变量 `VITE_AMAP_KEY` 与 `VITE_TENCENT_KEY` 读取，未配置时分别返回空字符串。这一设计带来三个效果：

- 凭据不再硬编码进源码，也不会随 git 历史推送到公开远程；
- 真值只放在项目根 `.env.local` 中，仓库内仅保留 `.env.example` 占位；
- 空值属于刻意设计的优雅降级：高德 key 为空时 `buildStaticMapUrl` 返回空串，卡片走本地兜底底图，演示链路仍完整；腾讯 key 为空时，唤起前提示需配置，不做无效跳转。

因此 clone 后不配 key 也能跑起来，只是拿不到真实静态图与腾讯那条分支。接真实后端后，静态底图由后端出图并下发 URL，前端不再持有任何 key，本文件应整体删除。

**章节来源**
- [src/utils/mapKeys.js:1-32](file://src/utils/mapKeys.js#L1-L32)

### 坐标转换工具

坐标转换模块提供标准坐标系互转函数，包括 WGS-84、GCJ-02、BD-09 之间的双向转换，并提供统一入口 `transformCoord(lng, lat, fromType, toType)`。其设计要点包括：

- 同系坐标直接返回，避免无谓计算；
- 非 GCJ-02 输入先归一到 GCJ-02，再转到目标坐标系；
- 境外坐标不做 GCJ-02 偏移；
- 输入坐标系名称大小写不敏感，缺省按 GCJ-02。

静态地图 URL 构建器依赖该工具，确保传入服务商前坐标落在正确坐标系上。

**章节来源**
- [src/utils/coordTransform.js:1-116](file://src/utils/coordTransform.js#L1-L116)

### 内嵌静态地图预览卡片

内嵌卡片完全由普通视图和图片组件构建，不使用原生地图组件，从而规避滚动卡顿、手势冲突与层级穿透问题。卡片上半区为 16:9 的地图预览区，下半区为站点信息与操作按钮。

关键行为包括：

- 优先使用协议中的 `staticMapUrl`；
- 图片加载失败时切换为本地兜底底图；
- 仅在协议图未成功加载或未把大头针画进图片时叠加 CSS 定位标记；
- 点击“查看位置”或“去导航”时调用外部地图唤起工具；
- 本地兜底图片路径为 `map-preview-sample-v2.png`，文件名后缀用于破坏浏览器缓存。

```mermaid
sequenceDiagram
participant Card as "内嵌地图卡片"
participant Image as "图片组件"
participant Launcher as "外部地图唤起工具"
participant MapApp as "外部地图应用"
Card->>Image : 设置 src 为 staticMapUrl
Image-->>Card : load 成功
Card->>Card : 标记协议图已就绪
Card->>Card : 决定是否叠加 CSS 大头针
Card->>Launcher : 点击查看位置或去导航
Launcher->>MapApp : 打开 URI Scheme 或网页链接
```

**图表来源**
- [src/components/chat/EmbeddedMapCard.vue:67-106](file://src/components/chat/EmbeddedMapCard.vue#L67-L106)
- [src/utils/mapLauncher.js:267-302](file://src/utils/mapLauncher.js#L267-L302)

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:1-281](file://src/components/chat/EmbeddedMapCard.vue#L1-L281)

### 外部地图唤起工具

外部地图唤起工具负责探测本机已安装的高德、百度、腾讯、Apple 地图等应用，并按“查看位置”或“导航”两种模式构造对应 URI。它同时导出高德 Web 服务 key，供静态地图 Mock 复用，避免凭据分散维护。

该工具与静态地图 URL 构建器的关联点在于：

- 两者都强调坐标系差异，尤其是百度地图使用 BD-09；
- 两者都依赖高德 Web 服务 key；
- 卡片通过该工具完成用户点击后的外部跳转；
- H5 环境默认降级到高德网页版 `uri.amap.com`。

**章节来源**
- [src/utils/mapLauncher.js:1-303](file://src/utils/mapLauncher.js#L1-L303)

## 架构总览

静态地图 URL 构建工具处于“数据准备层”，向上被内嵌地图卡片消费，向下依赖坐标转换工具，并向不同服务商输出标准化 URL。密钥来源已从业务工具抽离到独立模块，形成“密钥 → Mock → 构建器 → 卡片”的单向依赖。整体职责边界清晰：

- 密钥模块只负责从构建期环境变量读取并做空值降级；
- 构建器只负责 URL 拼接与参数校验；
- 坐标转换只负责坐标系换算；
- 卡片负责展示、回退与交互；
- 外部地图工具负责 App 级跳转。

```mermaid
graph TB
subgraph "展示层"
Card["内嵌地图卡片<br/>EmbeddedMapCard.vue"]
end
subgraph "工具层"
Builder["静态地图 URL 构建器<br/>buildStaticMapUrl"]
Coord["坐标转换<br/>transformCoord"]
Launcher["外部地图唤起<br/>openExternalMap"]
Keys["密钥统一读取口<br/>AMAP_KEY / TENCENT_KEY"]
end
subgraph "服务商"
Tencent["腾讯静态地图 v2"]
Amap["高德静态地图 v3"]
end
Card --> Builder
Builder --> Coord
Builder --> Tencent
Builder --> Amap
Keys --> Builder
Keys --> Launcher
```

**图表来源**
- [src/components/chat/EmbeddedMapCard.vue:57-106](file://src/components/chat/EmbeddedMapCard.vue#L57-L106)
- [src/utils/staticMapUrl.js:22-78](file://src/utils/staticMapUrl.js#L22-L78)
- [src/utils/mapKeys.js:24-31](file://src/utils/mapKeys.js#L24-L31)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/utils/mapLauncher.js:267-302](file://src/utils/mapLauncher.js#L267-L302)

## 详细组件分析

### 静态地图 URL 构建器分析

#### 支持的服务商

当前内置两个服务商，默认 provider 为 `tencent`：

| 服务商 | 坐标系 | 中心点顺序 | 标记点格式 | 典型用途 |
| :--- | :--- | :--- | :--- | :--- |
| 腾讯 | GCJ-02 | `lat,lng` | `size:mid|color:red|lat,lng` | 默认服务商 |
| 高德 | GCJ-02 | `lng,lat` | `mid,,:${c.lng},${c.lat}` | Mock 与演示首选 |

需要注意高德的中心点与标记点都是 `lng,lat` 顺序，这是最容易写错的地方。

#### 参数说明

| 参数 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `loc.lng` | 数字 | 必填 | 经度 |
| `loc.lat` | 数字 | 必填 | 纬度 |
| `loc.coordType` | 字符串 | `GCJ-02` | 输入坐标系 |
| `opt.provider` | 字符串 | `tencent` | 服务商 |
| `opt.key` | 字符串 | 必填 | 服务商 key |
| `opt.zoom` | 数字 | `14` | 缩放等级 |
| `opt.width` | 数字 | `600` | 图片宽度 |
| `opt.height` | 数字 | `300` | 图片高度 |
| `opt.scale` | 数字 | `2` | Retina 清晰度 |

#### 失败路径

当以下任一条件成立时，函数返回空字符串：

- 服务商不存在或缺少 `build` 方法；
- 缺少 key；
- 缺少位置对象；
- 缺少经度或纬度。

返回空字符串后，卡片会自动切换到本地兜底底图，不会抛出异常。

```mermaid
flowchart TD
Input["传入 loc 与 opt"] --> CheckKey["检查 key 是否存在"]
CheckKey --> |缺失| Empty["返回空字符串"]
CheckKey --> |存在| CheckLoc["检查 loc 与 lng / lat"]
CheckLoc --> |缺失| Empty
CheckLoc --> |存在| Convert["转换到目标坐标系"]
Convert --> ProviderBuild["调用服务商 build"]
ProviderBuild --> Url["返回静态地图 URL"]
```

**图表来源**
- [src/utils/staticMapUrl.js:71-78](file://src/utils/staticMapUrl.js#L71-L78)

**章节来源**
- [src/utils/staticMapUrl.js:20-79](file://src/utils/staticMapUrl.js#L20-L79)

### 高德标记点冒号陷阱

高德 `PROVIDERS.amap.build()` 的 markers 参数必须写成 `mid,,:${c.lng},${c.lat}`，其中 label 字段后的冒号不能省略。实测 `mid,,121.47,31.23`（无冒号）与 `121.47,31.23` 都会被拒绝为 `{"info":"UNKNOWN_ERROR","infocode":"20003"}`；而 `mid,,:lng,lat`（标签留空但保留冒号）能正常出图且针上不带字母。如果写成 `mid,,A:`，会把字母 A 画进针里，多站点场景会出现穿帮。

**章节来源**
- [src/utils/staticMapUrl.js:45-62](file://src/utils/staticMapUrl.js#L45-L62)

### 高德平台绑定限制

高德 Web 服务 key 必须是“服务平台 = Web服务”的类型。另一个绑给 JS API 的 key 调 `restapi.amap.com/v3/staticmap` 会返回 HTTP 200 + JSON `{"info":"USERKEY_PLAT_NOMATCH","infocode":"10009","status":"0"}`，因为一个 key 只能绑定一个平台，JS API、Android、iOS 的 key 调 restapi 都会报这个错，需要新建 Web 服务 key。

**章节来源**
- [src/utils/staticMapUrl.js:14-20](file://src/utils/staticMapUrl.js#L14-L20)
- [src/utils/mapLauncher.js:23-30](file://src/utils/mapLauncher.js#L23-L30)
- [tests/ios-webkit-check.mjs:136-144](file://tests/ios-webkit-check.mjs#L136-L144)

### 体积对比与尺寸建议

实测 `size=600*300&scale=2` 带 markers 出图时，高德约 224KB，腾讯约 1.17MB，相差 5.2 倍，均已接近 319px 卡片在 3x 屏上的实际像素需求，再往下缩会糊。若要省流量，应优先降 scale 而不是降 size。

**章节来源**
- [src/utils/staticMapUrl.js:19-20](file://src/utils/staticMapUrl.js#L19-L20)
- [src/utils/mapLauncher.js:23-30](file://src/utils/mapLauncher.js#L23-L30)

### 密钥来源与优雅降级

密钥现在由 `mapKeys.js` 统一管理，并通过 `import.meta.env.VITE_AMAP_KEY || ''` 的形式读取。由于 Vite 只对完整字面量做构建期静态替换，这里不能写成运行时拼接键名；HBuilderX 直接运行不走 Vite 环境加载时，常量会是空串。空值不是静默失败，而是有意设计的降级：

- `AMAP_KEY` 为空 → `buildStaticMapUrl` 返回空串 → 地图卡片走本地兜底底图，演示链路仍完整；
- `TENCENT_KEY` 为空 → 唤起腾讯地图前 toast 提示需配置，不做无效跳转。

Mock 数据从 `mapKeys.js` 导入 `AMAP_KEY`，并以 `{ provider: 'amap', key: AMAP_KEY, zoom: 14, width: 600, height: 300, scale: 2 }` 调用 `buildStaticMapUrl`。当 `AMAP_KEY` 为空时，`staticMapUrl` 为空字符串，`markerInImage` 为 `false`，卡片立即回退到 `map-preview-sample-v2.png`。

**章节来源**
- [src/utils/mapKeys.js:1-32](file://src/utils/mapKeys.js#L1-L32)
- [src/mock/demoData.js:8-9](file://src/mock/demoData.js#L8-L9)
- [src/mock/demoData.js:455](file://src/mock/demoData.js#L455)
- [src/mock/demoData.js:483-486](file://src/mock/demoData.js#L483-L486)

### 坐标转换工具分析

坐标转换工具的核心是统一入口 `transformCoord`。它先将输入归一到 GCJ-02，再根据目标坐标系输出结果。这种“先归一、再转换”的设计降低了新增坐标系组合时的复杂度。

| 场景 | 行为 |
| :--- | :--- |
| 输入与目标相同 | 直接返回原始坐标 |
| 输入为 WGS-84 | 先转 GCJ-02 |
| 输入为 BD-09 | 先转 GCJ-02 |
| 目标为 GCJ-02 | 返回中间结果 |
| 目标为 WGS-84 | 从 GCJ-02 反推近似 WGS-84 |
| 目标为 BD-09 | 从 GCJ-02 转 BD-09 |
| 境外坐标 | 不做 GCJ-02 偏移 |

**章节来源**
- [src/utils/coordTransform.js:29-116](file://src/utils/coordTransform.js#L29-L116)

### 内嵌静态地图卡片分析

卡片通过计算属性决定最终图片地址：

- 如果图片尚未失败且协议中存在 `staticMapUrl`，则使用该 URL；
- 否则使用本地兜底图片 `map-preview-sample-v2.png`；
- 是否叠加 CSS 大头针取决于“协议图是否真正加载成功”以及“后端是否已经把 marker 画进图片”。

这种设计避免了“有 URL 但返回 JSON 错误”的情况留下空白底图。文件名中的 `-v2` 用于破坏浏览器缓存，避免老客户端拿着“无钉旧图 + 已关闭的 CSS 针”显示没有标记的地图。

```mermaid
flowchart TD
Load["图片开始加载"] --> Success{"加载成功?"}
Success --> |是| Ready["协议图就绪"]
Success --> |否| Failed["标记加载失败"]
Ready --> MarkerCheck{"后端是否已把大头针画进图片?"}
MarkerCheck --> |是| NoOverlay["不叠加 CSS 大头针"]
MarkerCheck --> |否| Overlay["叠加 CSS 大头针"]
Failed --> Fallback["切换本地兜底底图<br/>map-preview-sample-v2.png"]
Fallback --> Overlay
```

**图表来源**
- [src/components/chat/EmbeddedMapCard.vue:67-97](file://src/components/chat/EmbeddedMapCard.vue#L67-L97)

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:57-107](file://src/components/chat/EmbeddedMapCard.vue#L57-L107)

### 外部地图唤起工具分析

外部地图唤起工具定义了高德、百度、腾讯等地图应用的 Android 包名、iOS Scheme、坐标系与 URI 构造方式。它同时承担以下职责：

- 区分“查看位置”与“导航”两种模式；
- 为每个平台分别提供 Android 与 iOS 的 URI 构造函数；
- 在 H5 或原生地图不可用时降级到网页版地图；
- 导出高德 Web 服务 key，供静态地图 Mock 复用。

**章节来源**
- [src/utils/mapLauncher.js:1-303](file://src/utils/mapLauncher.js#L1-L303)

## 依赖关系分析

静态地图 URL 构建工具的依赖关系较为简单，但耦合点明确：

- 构建器依赖坐标转换工具；
- 构建器不再直接依赖 `mapLauncher.js` 中的 key，改为通过 `mapKeys.js` 获取；
- 卡片依赖构建器生成的 URL 或协议下发的 URL；
- 卡片依赖外部地图唤起工具；
- 外部地图工具与静态地图工具共享高德 Web 服务 key；
- Mock 数据从 `mapKeys.js` 导入 `AMAP_KEY`，再通过 `buildStaticMapUrl` 生成 `staticMapUrl`；
- 所有地图相关功能都运行在 uni-app 多端环境下；
- 测试套件拦截 `restapi.amap.com/v3/staticmap` 并读取 `map-preview-sample-v2.png`。

```mermaid
graph LR
StaticMap["staticMapUrl.js"] --> Coord["coordTransform.js"]
Keys["mapKeys.js"] --> StaticMap
Keys --> DemoData["demoData.js"]
DemoData --> StaticMap
Card["EmbeddedMapCard.vue"] --> StaticMap
Card --> Launcher["mapLauncher.js"]
Launcher --> Coord
Test["ios-webkit-check.mjs"] --> StaticMap
Test --> Card
HomeBtn["home-btn-check.mjs"] --> Card
```

**图表来源**
- [src/utils/staticMapUrl.js:22-22](file://src/utils/staticMapUrl.js#L22-L22)
- [src/utils/mapKeys.js:24-31](file://src/utils/mapKeys.js#L24-L31)
- [src/mock/demoData.js:8-9](file://src/mock/demoData.js#L8-L9)
- [src/components/chat/EmbeddedMapCard.vue:57-59](file://src/components/chat/EmbeddedMapCard.vue#L57-L59)
- [src/utils/mapLauncher.js:23-30](file://src/utils/mapLauncher.js#L23-L30)
- [tests/ios-webkit-check.mjs:120-144](file://tests/ios-webkit-check.mjs#L120-L144)
- [tests/home-btn-check.mjs:158-214](file://tests/home-btn-check.mjs#L158-L214)

**章节来源**
- [src/utils/staticMapUrl.js:1-79](file://src/utils/staticMapUrl.js#L1-L79)
- [src/utils/mapKeys.js:1-32](file://src/utils/mapKeys.js#L1-L32)
- [src/components/chat/EmbeddedMapCard.vue:1-281](file://src/components/chat/EmbeddedMapCard.vue#L1-L281)
- [src/utils/mapLauncher.js:1-303](file://src/utils/mapLauncher.js#L1-L303)
- [src/mock/demoData.js:440-486](file://src/mock/demoData.js#L440-L486)
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [tests/home-btn-check.mjs:1-228](file://tests/home-btn-check.mjs#L1-L228)

## 性能与可用性考量

静态地图 URL 构建工具本身计算量很小，主要开销来自网络请求与图片渲染。可关注以下几点：

- 默认 scale 为 2，适合 Retina 屏幕，但会增加图片体积；
- 宽高比由卡片固定为 16:9，避免布局抖动；
- 图片加载失败时立即切换本地兜底，避免长时间白屏；
- 若后端 key 未开启 WebServiceAPI，会返回 JSON 而非图片，此时前端通过图片 error 事件自动回退；
- 坐标转换在内存中完成，时间复杂度为常数级，不会成为瓶颈；
- 高德默认 provider 使 Mock 链路稳定出图，且体积只有腾讯的约五分之一；
- 密钥缺失时立即返回空串，不发起任何网络请求，避免无意义的超时等待。

[本节为通用指导，不直接分析具体文件]

## 测试与桩策略

静态地图 URL 构建工具的测试覆盖已通过 Playwright 的 `page.route` 得到显著增强。`tests/ios-webkit-check.mjs` 不再直连第三方配额受限的地图接口，而是先读取发行产物中的 `dist/build/h5/static/images/map-preview-sample-v2.png`，再以 `image/png` 形式注入高德 `restapi.amap.com/v3/staticmap` 响应；当 `mode === 'json'` 时，则返回高德 `USERKEY_PLAT_NOMATCH`（infocode 10009）JSON 体，模拟 key 平台绑定错误的失败路径。

桩实现的关键点包括：

- 路由匹配 `**restapi.amap.com/v3/staticmap**`，仅拦截高德静态地图端点；
- PNG 桩以 `application/json` 之外的 `image/png` 内容类型返回，使 `<image>` 视为成功加载；
- JSON 桩以 `application/json` 返回，触发图片 error 回调，驱动卡片回退到本地兜底图；
- 桩数据来自发行产物，因此协议图与回退图风格一致，便于截图比对；
- 桩只在 `pngBody` 可读时执行，否则整段静态地图分支检查降级为 INFO 日志。

桩之后，测试依次断言：

1. 协议 `staticMapUrl` 生效，背景图 URL 中包含 `staticmap`；
2. 后端已把 marker 画进图片时，页面不出现 `.marker-wrap`；
3. 高德返回 infocode 10009 时，背景图回退到 `map-preview-sample`；
4. 回退兜底时同样不叠加 CSS 大头针，避免出现两枚针。

此外，`tests/home-btn-check.mjs` 作为「返回首页」按钮的取证脚本，覆盖对话态复位、流式回答中途复位、新会话出图与欢迎态重复点击等场景，并通过 `window.__jumpLog` 确认全程未调用 `reLaunch`、`redirectTo`、`navigateTo`、`switchTab`、`navigateBack` 等跳转 API。该脚本与静态地图分支相互独立，但共同构成 H5 产物的端到端回归基线。

```mermaid
flowchart TD
Route["page.route 拦截高德静态地图端点"] --> Mode{"mode 是否为 json"}
Mode --> |是| Json["返回 USERKEY_PLAT_NOMATCH JSON"]
Mode --> |否| Png["返回 map-preview-sample-v2.png"]
Json --> Error["触发 image @error"]
Error --> Fallback["卡片回退到本地兜底图"]
Png --> Success["图片加载成功"]
Success --> CheckMarker{"markerInImage 是否为真"}
CheckMarker --> |是| NoOverlay["不叠加 CSS 大头针"]
CheckMarker --> |否| Overlay["叠加 CSS 大头针"]
Fallback --> CheckFallbackMarker{"LOCAL_FALLBACK_HAS_MARKER"}
CheckFallbackMarker --> |true| NoOverlay
CheckFallbackMarker --> |false| Overlay
```

**图表来源**
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [src/components/chat/EmbeddedMapCard.vue:75-97](file://src/components/chat/EmbeddedMapCard.vue#L75-L97)

**章节来源**
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [tests/ios-webkit-check.mjs:386-402](file://tests/ios-webkit-check.mjs#L386-L402)
- [tests/home-btn-check.mjs:158-214](file://tests/home-btn-check.mjs#L158-L214)
- [src/components/chat/EmbeddedMapCard.vue:75-97](file://src/components/chat/EmbeddedMapCard.vue#L75-L97)

## 故障排查指南

### 静态地图返回 JSON 而不是图片

常见原因是 key 只开启了 URI 调起权限，未开启 WebServiceAPI。此时服务端返回状态码 199，前端 `<image>` 触发 error 事件，卡片自动回退到本地兜底底图。排查步骤：

1. 确认 key 是否开启 WebServiceAPI；
2. 确认 `staticMapUrl` 是否为空；
3. 确认图片 error 回调是否被触发；
4. 确认卡片是否切换到本地兜底图片。

现在工具能正确处理两种常见的非图片响应：状态码 199（WebServiceAPI 未启用）和状态码 121（每日调用量达上限），都会触发图片 error 事件并自动回退到本地兜底底图。

**章节来源**
- [src/utils/staticMapUrl.js:14-20](file://src/utils/staticMapUrl.js#L14-L20)
- [src/components/chat/EmbeddedMapCard.vue:78-101](file://src/components/chat/EmbeddedMapCard.vue#L78-L101)

### 密钥缺失导致始终显示本地兜底图

如果 `staticMapUrl` 始终为空，首先检查 `mapKeys.js` 是否能读到 `VITE_AMAP_KEY`。Vite 只对完整字面量做构建期静态替换，因此环境变量名必须严格匹配；HBuilderX 直接运行不走 Vite 环境加载时，常量会是空串。排查步骤：

1. 确认项目根存在 `.env.local`，且包含 `VITE_AMAP_KEY`；
2. 确认 `.gitignore` 已忽略 `*.local`，避免凭据入库；
3. 确认构建命令由 Vite 执行，而非 HBuilderX 直接运行；
4. 确认 `buildStaticMapUrl` 因 `!key` 返回空串；
5. 确认卡片已回退到 `map-preview-sample-v2.png`。

**章节来源**
- [src/utils/mapKeys.js:1-32](file://src/utils/mapKeys.js#L1-L32)
- [src/mock/demoData.js:455](file://src/mock/demoData.js#L455)
- [src/mock/demoData.js:483-486](file://src/mock/demoData.js#L483-L486)

### 高德标记点位置偏移或出图失败

如果标记点出现在错误位置，通常是坐标系不一致导致。请检查：

1. 输入坐标的 `coordType` 是否正确；
2. 目标服务商要求的坐标系是否与构建器一致；
3. 百度地图必须使用 BD-09；
4. 高德与腾讯使用 GCJ-02；
5. 外部地图唤起前是否经过坐标转换。

如果高德返回 `UNKNOWN_ERROR`（infocode 20003），检查 markers 参数是否保留了 label 字段后的冒号，应写成 `mid,,:${c.lng},${c.lat}`。

**章节来源**
- [src/utils/staticMapUrl.js:45-62](file://src/utils/staticMapUrl.js#L45-L62)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/utils/mapLauncher.js:1-303](file://src/utils/mapLauncher.js#L1-L303)

### 高德平台绑定错误

如果高德返回 `USERKEY_PLAT_NOMATCH`（infocode 10009），说明当前 key 绑定的平台不是“Web服务”。一个 key 只能绑定一个平台，JS API、Android、iOS 的 key 调 restapi 都会报这个错，需要新建 Web 服务 key。

**章节来源**
- [src/utils/staticMapUrl.js:14-20](file://src/utils/staticMapUrl.js#L14-L20)
- [src/utils/mapLauncher.js:23-30](file://src/utils/mapLauncher.js#L23-L30)
- [tests/ios-webkit-check.mjs:136-144](file://tests/ios-webkit-check.mjs#L136-L144)

### 卡片没有显示大头针

如果协议图加载成功且后端已经把大头针画进图片，卡片不会叠加 CSS 大头针。若希望看到标记点，应确认：

1. 协议图是否真的加载成功；
2. `markerInImage` 字段是否正确；
3. 是否回退到了本地兜底底图；
4. 图片 error 是否被误判。

本地兜底图片现在是实际的样本图片 `map-preview-sample-v2.png`，包含官方红色标记点，因此不需要额外叠加 CSS 标记。文件名后缀用于破坏浏览器缓存。

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:67-97](file://src/components/chat/EmbeddedMapCard.vue#L67-L97)

### 外部地图无法唤起

外部地图唤起失败时，工具会尝试其他地图或降级到网页版地图。排查重点包括：

1. 本机是否安装对应地图应用；
2. iOS 是否在 manifest 中配置 URL Scheme 白名单；
3. 腾讯地图 referer 是否填写开发者 key；
4. H5 环境是否走网页兜底。

**章节来源**
- [src/utils/mapLauncher.js:1-303](file://src/utils/mapLauncher.js#L1-L303)

### Mock 数据配置问题

Mock 数据中的静态地图配置反映了当前的高德地图 API 状态。AMAP_KEY 连续六次请求全部出图，同参数体积只有腾讯的 1/5.2（224KB vs 1.17MB），且与 H5 降级链路 `uri.amap.com` 同一家。腾讯 TENCENT_KEY 权限已开但静态图日配额只有 1 次，第二次起返回 status 121（JSON 而非图片），`<image>` 会触发 @error 回退本地兜底底图。

Mock 数据已切换为 `provider: 'amap'`，并从 `mapKeys.js` 导入 `AMAP_KEY`，再通过 `buildStaticMapUrl` 生成 `staticMapUrl`。当 `AMAP_KEY` 为空时，`staticMapUrl` 为空字符串，`markerInImage` 为 `false`，卡片立即回退到本地兜底图。本地兜底图就是那次高德真实出图样例，所以出图成功与回退两种情况下看到的地图风格一致。

**章节来源**
- [src/mock/demoData.js:8-9](file://src/mock/demoData.js#L8-L9)
- [src/mock/demoData.js:440-486](file://src/mock/demoData.js#L440-L486)

### 测试套件拦截失效

iOS WebKit 兼容测试脚本会拦截 `restapi.amap.com/v3/staticmap`，并以 `map-preview-sample-v2.png` 作为桩图片。如果静态地图分支检查跳过，通常是因为找不到兜底位图。测试还会模拟 `USERKEY_PLAT_NOMATCH`（infocode 10009）场景，验证出图失败时自动回退本地兜底底图。

桩读取的是 `dist/build/h5/static/images/map-preview-sample-v2.png`，若该文件不存在，`pngBody` 为 null，整段静态地图分支检查会以 INFO 级别记录并跳过，不会导致整个脚本失败。

**章节来源**
- [tests/ios-webkit-check.mjs:120-163](file://tests/ios-webkit-check.mjs#L120-L163)
- [tests/ios-webkit-check.mjs:386-402](file://tests/ios-webkit-check.mjs#L386-L402)

### 首页按钮取证失败

`tests/home-btn-check.mjs` 通过 `window.__jumpLog` 收集跳转类 API 调用，并断言全流程未调用 `reLaunch`、`redirectTo`、`navigateTo`、`switchTab`、`navigateBack`。若该脚本报告 FAIL，应优先检查：

1. 是否已构建 H5 产物，或是否通过 `BASE_URL` 指向 dev 服务；
2. 页面是否停留在欢迎态，`.welcome` 与 `.demo-card` 是否可见；
3. 流式回答中途返回首页后，迟到响应是否仍把内容重新灌入页面；
4. 控制台 error 与 pageerror 是否被记录；
5. 截图是否写入 `dist/logs` 下的 `${TAG}-*.png`。

**章节来源**
- [tests/home-btn-check.mjs:141-214](file://tests/home-btn-check.mjs#L141-L214)

## 结论

静态地图 URL 构建工具以最小职责完成“坐标 + 参数 → 服务商 URL”的转换，并通过坐标转换工具保证跨服务商坐标系一致性。密钥来源已从业务工具抽离到 `mapKeys.js`，通过构建期环境变量读取，缺失时返回空字符串，形成“未配 key → 协议无图 → 本地样本”的优雅降级链路。当前默认服务商为腾讯，但 Mock 层显式传入 `amap`，测试套件同步指向 `restapi.amap.com/v3/staticmap` 端点与高德 Web 服务 key。配合内嵌地图卡片的图片加载回退机制，系统在 Mock、联调、正式三种场景下都能稳定展示地图预览。

工具现已增强错误处理逻辑，能够正确处理状态码 199（WebServiceAPI 未启用）、状态码 121（每日配额超限）以及高德 `UNKNOWN_ERROR`（infocode 20003）和 `USERKEY_PLAT_NOMATCH`（infocode 10009）等非图片响应，自动回退到本地地图图片。本地回退图片已从 `map-preview-sample.png` 改为 `map-preview-sample-v2.png`，文件名后缀用于破坏浏览器缓存，该图片包含官方红色标记点，避免重复叠加 CSS 标记。Mock 数据也相应更新为高德 provider，并从 `mapKeys.js` 导入 `AMAP_KEY`。

测试层面，`tests/ios-webkit-check.mjs` 通过 `page.route` 注入 PNG 图像与 AMAP JSON 失败响应，完整覆盖协议地图分支、高德平台绑定失败回退、markerInImage 控制与 CSS 大头针叠加边界；`tests/home-btn-check.mjs` 则补齐了首页按钮在对话态、流式态与欢迎态下的端到端取证。未来如需新增服务商，只需在服务商表中补充 `coordType` 与 `build` 方法，并保持 key、坐标系与外层卡片行为不变即可。

[本节为总结性内容，不直接分析具体文件]