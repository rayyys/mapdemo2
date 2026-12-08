# 静态地图URL构建工具

<cite>
**本文引用的文件**
- [src/utils/staticMapUrl.js](file://src/utils/staticMapUrl.js)
- [src/utils/coordTransform.js](file://src/utils/coordTransform.js)
- [src/components/chat/EmbeddedMapCard.vue](file://src/components/chat/EmbeddedMapCard.vue)
- [src/utils/mapLauncher.js](file://src/utils/mapLauncher.js)
- [src/mock/demoData.js](file://src/mock/demoData.js)
- [package.json](file://package.json)
</cite>

## 目录

1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与可用性考量](#性能与可用性考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)

## 简介

本仓库中的"静态地图 URL 构建工具"负责根据位置坐标、服务商与显示参数，生成高德或腾讯的静态地图图片请求地址。该工具在正式环境中由后端 Agent 调用地图官方 WebServiceAPI 生成图片并放入协议字段；前端仅负责展示，不参与出图，也不持有密钥。工具的存在价值在于：

- 在 Mock 阶段复用同一套 URL 规则，让"协议里有图 / 协议里没图"两条分支都能真实走通；
- 明确记录后端下发这张图时的来源与参数口径，便于前后端联调对表；
- 统一处理坐标系转换，避免经纬度落到错误坐标系而不报错。

该工具主要服务于聊天回答框内的内嵌静态地图预览卡片，并在加载失败时自动回退到本地兜底底图，保证用户体验不中断。

## 项目结构

围绕静态地图 URL 构建的相关代码集中在 `src/utils` 与 `src/components/chat` 两个目录中：

- `src/utils/staticMapUrl.js`：提供统一的静态地图 URL 构造入口，内部按服务商拆分实现；
- `src/utils/coordTransform.js`：提供 WGS-84、GCJ-02、BD-09 之间的坐标转换能力；
- `src/components/chat/EmbeddedMapCard.vue`：内嵌静态地图预览卡片，负责优先使用协议中的静态地图 URL，并在失败时回退本地底图；
- `src/utils/mapLauncher.js`：外部地图探测与唤起工具，虽然不直接参与静态图 URL 拼接，但共享腾讯开发者 key 与坐标系约定；
- `src/mock/demoData.js`：Mock 数据，包含静态地图配置和站点信息；
- `package.json`：声明 uni-app 多端运行脚本与基础依赖。

```mermaid
graph TB
A["静态地图 URL 构建工具<br/>staticMapUrl.js"] --> B["坐标转换工具<br/>coordTransform.js"]
C["内嵌静态地图卡片<br/>EmbeddedMapCard.vue"] --> D["外部地图唤起工具<br/>mapLauncher.js"]
C --> E["本地兜底图片<br/>static/images/map-preview-sample.png"]
A --> F["腾讯静态地图 v2"]
A --> G["高德静态地图 v3"]
H["Mock 数据<br/>demoData.js"] --> A
```

**图表来源**
- [src/utils/staticMapUrl.js:25-56](file://src/utils/staticMapUrl.js#L25-L56)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/components/chat/EmbeddedMapCard.vue:60-88](file://src/components/chat/EmbeddedMapCard.vue#L60-L88)
- [src/utils/mapLauncher.js:14-20](file://src/utils/mapLauncher.js#L14-L20)
- [src/mock/demoData.js:440-451](file://src/mock/demoData.js#L440-L451)

**章节来源**
- [src/utils/staticMapUrl.js:1-75](file://src/utils/staticMapUrl.js#L1-L75)
- [src/components/chat/EmbeddedMapCard.vue:1-269](file://src/components/chat/EmbeddedMapCard.vue#L1-L269)
- [src/mock/demoData.js:440-528](file://src/mock/demoData.js#L440-L528)
- [package.json:1-82](file://package.json#L1-L82)

## 核心组件

### 静态地图 URL 构造器

`buildStaticMapUrl(loc, opt)` 是对外暴露的统一入口，接收一个包含经纬度的位置对象和一组显示选项，返回最终图片 URL。若缺少服务商、key、位置信息或经纬度，则返回空字符串，交由上层组件走本地兜底逻辑。

默认行为如下：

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
- [src/utils/staticMapUrl.js:64-71](file://src/utils/staticMapUrl.js#L64-L71)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)

**章节来源**
- [src/utils/staticMapUrl.js:20-75](file://src/utils/staticMapUrl.js#L20-L75)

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
- 点击"查看位置"或"去导航"时调用外部地图唤起工具。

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
- [src/components/chat/EmbeddedMapCard.vue:60-102](file://src/components/chat/EmbeddedMapCard.vue#L60-L102)
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:1-269](file://src/components/chat/EmbeddedMapCard.vue#L1-L269)

### 外部地图唤起工具

外部地图唤起工具负责探测本机已安装的高德、百度、腾讯、Apple 地图等应用，并按"查看位置"或"导航"两种模式构造对应 URI。它同时导出腾讯开发者 key，供静态地图 Mock 复用，避免凭据分散维护。

该工具与静态地图 URL 构建器的关联点在于：

- 两者都强调坐标系差异，尤其是百度地图使用 BD-09；
- 两者都依赖腾讯开发者 key；
- 卡片通过该工具完成用户点击后的外部跳转。

**章节来源**
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

## 架构总览

静态地图 URL 构建工具处于"数据准备层"，向上被内嵌地图卡片消费，向下依赖坐标转换工具，并向不同服务商输出标准化 URL。整体职责边界清晰：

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
end
subgraph "服务商"
Tencent["腾讯静态地图 v2"]
Amap["高德静态地图 v3"]
end
Card --> Builder
Builder --> Coord
Builder --> Tencent
Builder --> Amap
Card --> Launcher
```

**图表来源**
- [src/components/chat/EmbeddedMapCard.vue:51-102](file://src/components/chat/EmbeddedMapCard.vue#L51-L102)
- [src/utils/staticMapUrl.js:25-75](file://src/utils/staticMapUrl.js#L25-L75)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

## 详细组件分析

### 静态地图 URL 构建器分析

#### 支持的服务商

当前内置两个服务商：

| 服务商 | 坐标系 | 中心点顺序 | 标记点格式 | 典型用途 |
| :--- | :--- | :--- | :--- | :--- |
| 腾讯 | GCJ-02 | `lat,lng` | `size:mid|color:red|lat,lng` | 函数默认服务商 |
| 高德 | GCJ-02 | `lng,lat` | `mid,,:lng,lat` | Demo 实际使用（`STATIC_MAP_OPT.provider = 'amap'`）|

需要注意高德的中心点与标记点都是 `lng,lat` 顺序，这是最容易写错的地方。实测补充：`markers` 里的冒号是必需分隔符，写成 `mid,,lng,lat`（省冒号）或裸 `lng,lat` 都会被拒 `infocode 20003`；要得到不带字母的素针就写 `mid,,:lng,lat`（标签位留空但保留冒号），填 `A` 会把字母画进针里。高德所有错误均返回 HTTP 200 + JSON body，判断是否出图要看 content-type 而不是状态码。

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
- [src/utils/staticMapUrl.js:64-71](file://src/utils/staticMapUrl.js#L64-L71)

**章节来源**
- [src/utils/staticMapUrl.js:20-75](file://src/utils/staticMapUrl.js#L20-L75)

### 坐标转换工具分析

坐标转换工具的核心是统一入口 `transformCoord`。它先将输入归一到 GCJ-02，再根据目标坐标系输出结果。这种"先归一、再转换"的设计降低了新增坐标系组合时的复杂度。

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
- 否则使用本地兜底图片；
- 是否叠加 CSS 大头针取决于"协议图是否真正加载成功"以及"后端是否已经把 marker 画进图片"。

这种设计避免了"有 URL 但返回 JSON 错误"的情况留下空白底图。

```mermaid
flowchart TD
Load["图片开始加载"] --> Success{"加载成功?"}
Success --> |是| Ready["协议图就绪"]
Success --> |否| Failed["标记加载失败"]
Ready --> MarkerCheck{"后端是否已把大头针画进图片?"}
MarkerCheck --> |是| NoOverlay["不叠加 CSS 大头针"]
MarkerCheck --> |否| Overlay["叠加 CSS 大头针"]
Failed --> Fallback["切换本地兜底底图"]
Fallback --> Overlay
```

**图表来源**
- [src/components/chat/EmbeddedMapCard.vue:60-97](file://src/components/chat/EmbeddedMapCard.vue#L60-L97)

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:51-269](file://src/components/chat/EmbeddedMapCard.vue#L51-L269)

### 外部地图唤起工具分析

外部地图唤起工具定义了高德、百度、腾讯等地图应用的 Android 包名、iOS Scheme、坐标系与 URI 构造方式。它同时承担以下职责：

- 区分"查看位置"与"导航"两种模式；
- 为每个平台分别提供 Android 与 iOS 的 URI 构造函数；
- 在 H5 或原生地图不可用时降级到网页版地图；
- 导出腾讯开发者 key，供静态地图 Mock 复用。

**章节来源**
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

## 依赖关系分析

静态地图 URL 构建工具的依赖关系较为简单，但耦合点明确：

- 构建器依赖坐标转换工具；
- 卡片依赖构建器生成的 URL 或协议下发的 URL；
- 卡片依赖外部地图唤起工具；
- 外部地图工具与静态地图工具共享腾讯开发者 key；
- 所有地图相关功能都运行在 uni-app 多端环境下。

```mermaid
graph LR
StaticMap["staticMapUrl.js"] --> Coord["coordTransform.js"]
Card["EmbeddedMapCard.vue"] --> StaticMap
Card --> Launcher["mapLauncher.js"]
Launcher --> Coord
```

**图表来源**
- [src/utils/staticMapUrl.js:18-18](file://src/utils/staticMapUrl.js#L18-L18)
- [src/components/chat/EmbeddedMapCard.vue:51-53](file://src/components/chat/EmbeddedMapCard.vue#L51-L53)
- [src/utils/mapLauncher.js:12-12](file://src/utils/mapLauncher.js#L12-L12)

**章节来源**
- [src/utils/staticMapUrl.js:1-75](file://src/utils/staticMapUrl.js#L1-L75)
- [src/components/chat/EmbeddedMapCard.vue:1-269](file://src/components/chat/EmbeddedMapCard.vue#L1-L269)
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

## 性能与可用性考量

静态地图 URL 构建工具本身计算量很小，主要开销来自网络请求与图片渲染。可关注以下几点：

- 默认 scale 为 2，适合 Retina 屏幕，但会增加图片体积；
- 宽高比由卡片固定为 16:9，避免布局抖动；
- 图片加载失败时立即切换本地兜底，避免长时间白屏；
- 若后端 key 未开启 WebServiceAPI，会返回 JSON 而非图片，此时前端通过图片 error 事件自动回退；
- 坐标转换在内存中完成，时间复杂度为常数级，不会成为瓶颈。

[本节为通用指导，不直接分析具体文件]

## 故障排查指南

### 静态地图返回 JSON 而不是图片

常见原因是 key 只开启了 URI 调起权限，未开启 WebServiceAPI。此时服务端返回状态码 199，前端 `<image>` 触发 error 事件，卡片自动回退到本地兜底底图。排查步骤：

1. 确认 key 是否开启 WebServiceAPI；
2. 确认 `staticMapUrl` 是否为空；
3. 确认图片 error 回调是否被触发；
4. 确认卡片是否切换到本地兜底图片。

**更新** 现在工具能正确处理两种常见的非图片响应：状态码 199（WebServiceAPI 未启用）和状态码 121（每日调用量达上限），都会触发图片 error 事件并自动回退到本地兜底底图。

**章节来源**
- [src/utils/staticMapUrl.js:14-20](file://src/utils/staticMapUrl.js#L14-L20)
- [src/components/chat/EmbeddedMapCard.vue:67-97](file://src/components/chat/EmbeddedMapCard.vue#L67-L97)

### 地图标记点位置偏移

如果标记点出现在错误位置，通常是坐标系不一致导致。请检查：

1. 输入坐标的 `coordType` 是否正确；
2. 目标服务商要求的坐标系是否与构建器一致；
3. 百度地图必须使用 BD-09；
4. 高德与腾讯使用 GCJ-02；
5. 外部地图唤起前是否经过坐标转换。

**章节来源**
- [src/utils/staticMapUrl.js:11-12](file://src/utils/staticMapUrl.js#L11-L12)
- [src/utils/coordTransform.js:96-115](file://src/utils/coordTransform.js#L96-L115)
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

### 卡片没有显示大头针

如果协议图加载成功且后端已经把大头针画进图片，卡片不会叠加 CSS 大头针。若希望看到标记点，应确认：

1. 协议图是否真的加载成功；
2. `markerInImage` 字段是否正确；
3. 是否回退到了本地兜底底图；
4. 图片 error 是否被误判。

**更新** 本地兜底图片现在是实际的样本图片 `map-preview-sample.png`，包含官方红色标记点，因此不需要额外叠加 CSS 标记。

**章节来源**
- [src/components/chat/EmbeddedMapCard.vue:81-97](file://src/components/chat/EmbeddedMapCard.vue#L81-L97)

### 外部地图无法唤起

外部地图唤起失败时，工具会尝试其他地图或降级到网页版地图。排查重点包括：

1. 本机是否安装对应地图应用；
2. iOS 是否在 manifest 中配置 URL Scheme 白名单；
3. 腾讯地图 referer 是否填写开发者 key；
4. H5 环境是否走网页兜底。

**章节来源**
- [src/utils/mapLauncher.js:1-114](file://src/utils/mapLauncher.js#L1-L114)

### Mock 数据配置问题

Mock 数据中的静态地图配置反映当前的出图服务商状态。腾讯 key 实测只开通了 URI 调起权限时返回 `status 199`，开通 WebServiceAPI 后能真出图但日配额极低（第二次起 `status 121`），且 `600*300&scale=2` 一张约 1.17MB。

**更新** Mock 已改用高德 Web 服务 key（`STATIC_MAP_OPT.provider = 'amap'`）：同一参数下连续六次出图全部成功，体积降到约 224KB（腾讯的 1/5.2）。本地兜底图就是高德的一次真实出图（站点 A 人民广场，`600*300 scale=2`，中心自带红色大头针），所以配额耗尽与配额重置两种情况下看到的地图内容一致。注意一个高德 key 只能绑定一个平台类型：实测另一把绑给 JS API 的 key 调 `restapi` 返回 `10009 USERKEY_PLAT_NOMATCH`。

**章节来源**
- [src/mock/demoData.js:440-451](file://src/mock/demoData.js#L440-L451)

## 结论

静态地图 URL 构建工具以最小职责完成"坐标 + 参数 → 服务商 URL"的转换，并通过坐标转换工具保证跨服务商坐标系一致性。配合内嵌地图卡片的图片加载回退机制，系统在 Mock、联调、正式三种场景下都能稳定展示地图预览。

**更新** 工具现已能正确处理非图片响应：腾讯 `status 199`（WebServiceAPI 未启用）与 `status 121`（每日配额超限）、高德 `infocode 10009`（key 平台类型不符），都会触发图片 error 事件并自动回退本地底图。本地回退图已从占位符 `map-preview-placeholder.png` 换成官方真实出图样例 `map-preview-sample-v2.png`（含图内红色标记点，因此不再叠加 CSS 标记）。Mock 数据也相应更新以反映当前高德出图配置。

未来如需新增服务商，只需在服务商表中补充 `coordType` 与 `build` 方法，并保持 key、坐标系与外层卡片行为不变即可。

[本节为总结性内容，不直接分析具体文件]