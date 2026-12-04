---
kind: external_dependency
name: ECharts 图表引擎
slug: echarts
category: external_dependency
category_hints:
    - framework_behavior
    - client_constraint
scope:
    - '**'
---


稳定约束：
- 在 H5 端需开启鼠标支持以兼容 PC 预览。
- 在 renderjs 通道中，option 经逻辑层→视图层序列化，函数会被丢弃，因此 DrillChartCard 的柱状图颜色回调改为逐数据项静态 `itemStyle`。
- 初始化时必须显式传入 `width`/`height`/`devicePixelRatio`，否则 zrender singleCanvas 分支会以 canvas 默认属性 300×150 且 dpr=1 绘制，再被 CSS 拉伸造成纵向放大 2 倍、横向 ~1.17 倍的拉扯变形；下钻切换 option 前需先 `chart.resize` 再 `setOption` 防布局漂移。