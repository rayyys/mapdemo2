# 下钻数据「一次性内联」交付 —— 模拟后端单段 Markdown

> 这份文件模拟的场景：后端**不再提供** `GET /chart/drill-down` 明细接口，而是在一次回答的 Markdown 里，
> 把第 0 层汇总图 + 后续所有层级的明细图**一次性全给**前端。
> 前端因此可以做减法：删掉 `cacheMap`、`loading`、`try/catch`，`drillDown` 改为同步从本地树取数据。
>
> 约定规模：**每层最多 5 根柱子，共三层**（level 0 / 1 / 2）。
> 字段结构与 `src/mock/demoData.js` 现有 chart block 完全一致，只额外增加了 `role`、`parentId` 两个字段。

---

## 1. payload 原文（后端返回的那一段 Markdown，可直接复制）

`````markdown
### 各大区订单量分布

截至 **2025-12-31 23:59:59**,全国五大区累计下单 **3,600** 单,其中 **华东(1,280 单)** 占比 35.6% 居首。

| 大区 | 订单量 | 占比 | 可下钻 |
| --- | --- | --- | --- |
| 华东 | 1280 | 35.6% | 是 |
| 华南 | 960 | 26.7% | 是 |
| 华北 | 720 | 20.0% | 是 |
| 西南 | 430 | 11.9% | 否 |
| 东北 | 210 | 5.8% | 否 |

华东、华南、华北 支持点击柱体**逐级下钻**(大区 → 城市 → 渠道);西南、东北 为叶子节点,仅展示数值。

```chart-json
{
  "type": "chart",
  "role": "chart",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "各大区订单量分布",
  "unit": "单",
  "level": 0,
  "parentId": null,
  "drillable": true,
  "anchorTime": "2025-12-31 23:59:59",
  "xAxis": ["华东", "华南", "华北", "西南", "东北"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_east", "name": "华东", "value": 1280, "hasChildren": true },
        { "id": "r_south", "name": "华南", "value": 960, "hasChildren": true },
        { "id": "r_north", "name": "华北", "value": 720, "hasChildren": true },
        { "id": "r_sw", "name": "西南", "value": 430, "hasChildren": false },
        { "id": "r_ne", "name": "东北", "value": 210, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "华东 · 重点城市订单明细",
  "unit": "单",
  "level": 1,
  "parentId": "r_east",
  "drillable": true,
  "xAxis": ["上海", "杭州", "南京", "苏州"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_east_sh", "name": "上海", "value": 520, "hasChildren": true },
        { "id": "r_east_hz", "name": "杭州", "value": 380, "hasChildren": true },
        { "id": "r_east_nj", "name": "南京", "value": 240, "hasChildren": false },
        { "id": "r_east_sz", "name": "苏州", "value": 140, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "华南 · 重点城市订单明细",
  "unit": "单",
  "level": 1,
  "parentId": "r_south",
  "drillable": true,
  "xAxis": ["深圳", "广州", "东莞"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_south_sz", "name": "深圳", "value": 420, "hasChildren": true },
        { "id": "r_south_gz", "name": "广州", "value": 350, "hasChildren": true },
        { "id": "r_south_dg", "name": "东莞", "value": 190, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "华北 · 重点城市订单明细",
  "unit": "单",
  "level": 1,
  "parentId": "r_north",
  "drillable": true,
  "xAxis": ["北京", "天津", "石家庄"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_north_bj", "name": "北京", "value": 400, "hasChildren": true },
        { "id": "r_north_tj", "name": "天津", "value": 190, "hasChildren": false },
        { "id": "r_north_sjz", "name": "石家庄", "value": 130, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "上海 · 渠道订单明细",
  "unit": "单",
  "level": 2,
  "parentId": "r_east_sh",
  "drillable": false,
  "xAxis": ["直营门店", "经销商", "线上商城"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_east_sh_1", "name": "直营门店", "value": 230, "hasChildren": false },
        { "id": "r_east_sh_2", "name": "经销商", "value": 180, "hasChildren": false },
        { "id": "r_east_sh_3", "name": "线上商城", "value": 110, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "杭州 · 渠道订单明细",
  "unit": "单",
  "level": 2,
  "parentId": "r_east_hz",
  "drillable": false,
  "xAxis": ["直营门店", "线上商城", "合伙人"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_east_hz_1", "name": "直营门店", "value": 160, "hasChildren": false },
        { "id": "r_east_hz_2", "name": "线上商城", "value": 140, "hasChildren": false },
        { "id": "r_east_hz_3", "name": "合伙人", "value": 80, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "深圳 · 渠道订单明细",
  "unit": "单",
  "level": 2,
  "parentId": "r_south_sz",
  "drillable": false,
  "xAxis": ["直营门店", "线上商城", "经销商"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_south_sz_1", "name": "直营门店", "value": 200, "hasChildren": false },
        { "id": "r_south_sz_2", "name": "线上商城", "value": 150, "hasChildren": false },
        { "id": "r_south_sz_3", "name": "经销商", "value": 70, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "广州 · 渠道订单明细",
  "unit": "单",
  "level": 2,
  "parentId": "r_south_gz",
  "drillable": false,
  "xAxis": ["直营门店", "经销商", "线上商城"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_south_gz_1", "name": "直营门店", "value": 150, "hasChildren": false },
        { "id": "r_south_gz_2", "name": "经销商", "value": 120, "hasChildren": false },
        { "id": "r_south_gz_3", "name": "线上商城", "value": 80, "hasChildren": false }
      ]
    }
  ]
}
```

```chart-json
{
  "type": "chart",
  "role": "drill-detail",
  "chartId": "chart_region_order_01",
  "chartType": "bar",
  "title": "北京 · 渠道订单明细",
  "unit": "单",
  "level": 2,
  "parentId": "r_north_bj",
  "drillable": false,
  "xAxis": ["直营门店", "经销商", "线上商城"],
  "series": [
    {
      "name": "订单量",
      "data": [
        { "id": "r_north_bj_1", "name": "直营门店", "value": 210, "hasChildren": false },
        { "id": "r_north_bj_2", "name": "经销商", "value": 120, "hasChildren": false },
        { "id": "r_north_bj_3", "name": "线上商城", "value": 70, "hasChildren": false }
      ]
    }
  ]
}
```
`````

---

## 2. 为什么长这样 —— 六条硬约定

### 2.1 明细必须复用 ` ```chart-json ` 围栏，只靠 `role` 区分
`src/utils/markdownParser.js` 里 `CHART_JSON_RE` 会把**每一个** `chart-json` 围栏都 `blocks.push({ type: 'chart', ... })`。
所以本例的 8 个明细块如果不做区分，会在气泡里被渲染成 9 张图表卡片。

- **不新增围栏名**（比如 ` ```drill-json `）：`extractBlocksFromMarkdown` 是单正则、按位置顺序扫描的，多围栏需要维护多条 lastIndex 再排序合并，反而更复杂。
- 改为块内加 **`"role": "drill-detail"`**，解析时把这类块推成 `type: 'drill-detail'`（而非 `'chart'`），渲染层只认 `type === 'chart'`，天然不显示。

### 2.2 明细块必须紧挨着排，中间不能留正文
解析器会把两个围栏**之间的文本**也 `push` 成 `markdown` block，变成一个多余的可见文字气泡。
所以 `### 正文` 只写在最前面一次，从第 2 个围栏起到文档结尾，围栏之间只允许空白行。
（同理：这一段里不能写 `<!-- 注释 -->`，它也会被当正文渲染出去。）

### 2.3 `parentId` + `level` 就是原来的缓存键，只是换了地方传
现在 `agentService.getChartDrillDownDetail({ parentId, targetLevel })` 的两个查询参数，在 md 里变成明细块自带的两个字段——
扁平列表 + 外键引用，等价于把 `drillDownDetailMap` 这张表序列化进了正文。

- **为什么不选嵌套式**（把子图塞进父柱的 `children` 字段）：深三层 × 五柱的嵌套 JSON 一旦有半个括号写错，整棵树的 `JSON.parse` 全废，降级成一大坨原始文本；扁平式是**每块独立 try/catch**，坏一块只少一条分支。

### 2.4 `anchorTime` 从「缓存键维度」降级为「只出现一次的数据签名」
异步方案里 anchorTime 进缓存键，是为了防止同一 `parentId` 在不同时间口径下脏复用。
一次性给全时不存在跨请求复用，所以它**只需在主图块出现一次**，标记这批数字截止于何时；明细块不必重复带。

### 2.5 `hasChildren` 变成冗余字段，但仍建议后端显式给
本地有全树，前端完全可以自己算（`details.some(d => d.parentId === item.id)`）。
保留它有两个好处：视图层 `DrillChartCard` 的柱子配色（`#4C6FFF` / `#A9C4FF`）与叶子拦截逻辑一行都不用改；
而且能做一次交叉校验——`hasChildren: true` 但明细里查不到对应块，就是后端数据残缺，应当降级为叶子。

### 2.6 数字必须自洽（这是这份 demo 唯一的卖点）
下钻演示一旦「子柱之和 ≠ 父柱」就全盘崩塌，内联方案尤其危险——所有数字是同一段文本里手写/生成出来的。
本样例已逐层核对：

| 父柱 | 父值 | 子项 | 子项之和 |
| --- | --- | --- | --- |
| 华东 | 1280 | 上海 520 + 杭州 380 + 南京 240 + 苏州 140 | **1280** ✅ |
| 华南 | 960 | 深圳 420 + 广州 350 + 东莞 190 | **960** ✅ |
| 华北 | 720 | 北京 400 + 天津 190 + 石家庄 130 | **720** ✅ |
| 上海 | 520 | 直营 230 + 经销 180 + 线上 110 | **520** ✅ |
| 杭州 | 380 | 直营 160 + 线上 140 + 合伙人 80 | **380** ✅ |
| 深圳 | 420 | 直营 200 + 线上 150 + 经销 70 | **420** ✅ |
| 广州 | 350 | 直营 150 + 经销 120 + 线上 80 | **350** ✅ |
| 北京 | 400 | 直营 210 + 经销 120 + 线上 70 | **400** ✅ |
| 五大区合计 | | 1280 + 960 + 720 + 430 + 210 | **3600** ✅（与正文表格呼应） |

---

## 3. 体积账：这是内联方案唯一真正的代价

本样例（做了叶子剪枝）：**9 个块 ≈ 4.2 KB**。
按「每层满 5 柱、三层全展开」的最坏情况算：

```
主图 1 + 第二层 5 + 第三层 5×5 = 31 个块 ≈ 15 KB
```

而且这 15 KB 是**在流式输出阶段就要全部吐完**的——用户点第一根柱子之前，后端就得把 30 条它多半根本不会去看的明细算出来。
异步接口方案则是「点哪条查哪条」，首屏 payload 恒定约 0.5 KB。

所以这不是「哪个协议更优雅」的选择，而是**数据总量能不能压进一段回答里**的选择：
三层五柱且有剪枝 → 内联完全 OK；层数或柱数一涨 → 指数爆炸，内联直接不可行。

---

## 4. 前端要怎么改（对应你说的减法）

### 4.1 `markdownParser.js` 需要动一点点
否则 `role: 'drill-detail'` 的块仍会当图表渲染：

```js
// 现状
if (chartBlock && chartBlock.chartType) blocks.push({ type: 'chart', ...chartBlock })

// 改为:明细块换 type,并在解析结束后并入主图
if (chartBlock.role === 'drill-detail') blocks.push({ type: 'drill-detail', ...chartBlock })
else if (chartBlock.chartType) blocks.push({ type: 'chart', ...chartBlock })
```

再加一步归并（挂在 `normalizeBlocks` 出口，不要放进页面）：把 `type === 'drill-detail'` 的块从数组里摘掉，
按「前面最近的一个 chart block」配对，塞进它的 `chartBlock.details` 数组。这样 blocks 契约不变、渲染层零改动。

### 4.2 `useChartDrillDown.js` 的同步版
`details` 在 setup 时就 reduce 成本地表，键沿用 `${parentId}_${level}`（去掉 anchorTime 维度）：

```js
const detailMap = new Map(
  (chartBlock.details || []).map(d => [`${d.parentId}_${d.level ?? chartBlock.level + 1}`, d])
)

function drillDown(clickedItem) {
  if (!clickedItem || !clickedItem.hasChildren) {        // 叶子拦截:保留
    selectedItem.value = clickedItem || null
    return false
  }
  const detail = detailMap.get(`${clickedItem.id}_${currentLevel().level + 1}`)
  if (!detail) {                                          // 数据残缺降级,替代原来的 catch
    selectedItem.value = clickedItem
    return false
  }
  drillStack.value.push({ level: detail.level, title: detail.title, parentId: clickedItem.id, data: detail })
  selectedItem.value = null
  return true
}
```

**能删的**：`cacheMap`、`loading` ref、`try/catch/finally`、`getChartDrillDownDetail` 的 import 与整条 service 分支、
`DrillChartCard` 的 `loading-mask` 遮罩与 spinner 样式、`getAnchorTime` 参数（改完不再需要）。

**不能删的**（这几条跟异步无关，是栈本身的不变量）：
- 叶子拦截的 `return false` 与返回值语义——调用方靠它决定要不要给反馈；
- `jumpToLevel` 的 `slice(0, index + 1)` 整体替换 ref 引用，以及 `goBack` 的栈长 > 1 判断；
- `DrillChartCard` 内层图表 `:key = level + '_' + parentId` + `notMerge`——同步切换同样需要重建子树，否则上一级坐标轴会残留；
- `v-if="active"` 只包图表主体、不上提到卡片根节点（否则内联数据也救不了层级栈丢失）。

顺带一个真实收益：**内联之后，`drillStack` 每一层的数字天然来自同一次交付**，
异步方案里「第 0 层取请求时实时值、下钻层取消息快照」导致父子口径可能分裂的隐患自动消失。

---

## 5. 这份样例怎么用

1. 把第 1 节 ````` markdown ````` 围栏内的内容整段复制，作为 `sendChatMessage` Mock 分支返回的 `blocks` 字符串
   （即返回 `{ blocks: '<上面那段 md>' }`），并在页面侧确保走了 `normalizeBlocks`；
2. 按 4.1、4.2 改完，即可验证：点击「华东」→ 秒出城市明细，**Network 面板零请求**；
3. 反向验证降级路径：手动删掉 `上海 · 渠道订单明细` 那块，但保留主图里 `r_east_sh` 的 `hasChildren: true`，
   看点击是否按预期降级为「只高亮、不压栈」。
