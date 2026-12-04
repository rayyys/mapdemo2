/**
 * 本地 Mock 数据源
 * 严格遵循规格文档第 4 节的前后端消息流 JSON 契约:
 * - chart block: 大类汇总/多级明细/多折线趋势
 * - location block: 站点坐标(GCJ-02)
 * 所有 Mock 数据与未来真实后端共用同一套协议结构。
 */

/** 历史订单大类汇总(第 0 层),类目 A/B 支持下钻 */
export const orderSummaryChart = {
	type: 'chart',
	chartId: 'chart_order_summary_01',
	chartType: 'bar',
	title: '各业务大类订单量分布',
	unit: '单',
	level: 0,
	drillable: true,
	xAxis: ['类别A', '类别B', '类别C'],
	series: [
		{
			name: '订单量',
			data: [
				{ id: 'cat_a', name: '类别A', value: 1280, hasChildren: true },
				{ id: 'cat_b', name: '类别B', value: 960, hasChildren: true },
				{ id: 'cat_c', name: '类别C', value: 590, hasChildren: false }
			]
		}
	]
}

/** 图表下钻明细树:parentId -> targetLevel -> 明细 chart block */
export const drillDownDetailMap = {
	cat_a: {
		1: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '类别A · 子类订单量明细',
			unit: '单',
			level: 1,
			drillable: true,
			xAxis: ['家电数码', '服饰鞋包', '食品生鲜'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_a_1', name: '家电数码', value: 520, hasChildren: true },
						{ id: 'cat_a_2', name: '服饰鞋包', value: 430, hasChildren: true },
						{ id: 'cat_a_3', name: '食品生鲜', value: 330, hasChildren: false }
					]
				}
			]
		},
		2: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '类别A · 细分品类订单明细',
			unit: '单',
			level: 2,
			drillable: false,
			xAxis: ['手机', '电脑', '平板'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_a_1_1', name: '手机', value: 300, hasChildren: false },
						{ id: 'cat_a_1_2', name: '电脑', value: 140, hasChildren: false },
						{ id: 'cat_a_1_3', name: '平板', value: 80, hasChildren: false }
					]
				}
			]
		}
	},
	cat_a_1: {
		2: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '家电数码 · 品牌订单明细',
			unit: '单',
			level: 2,
			drillable: false,
			xAxis: ['手机', '电脑', '平板'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_a_1_1', name: '手机', value: 300, hasChildren: false },
						{ id: 'cat_a_1_2', name: '电脑', value: 140, hasChildren: false },
						{ id: 'cat_a_1_3', name: '平板', value: 80, hasChildren: false }
					]
				}
			]
		}
	},
	cat_a_2: {
		2: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '服饰鞋包 · 品类订单明细',
			unit: '单',
			level: 2,
			drillable: false,
			xAxis: ['男装', '女装'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_a_2_1', name: '男装', value: 210, hasChildren: false },
						{ id: 'cat_a_2_2', name: '女装', value: 220, hasChildren: false }
					]
				}
			]
		}
	},
	cat_b: {
		1: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '类别B · 子类订单量明细',
			unit: '单',
			level: 1,
			drillable: true,
			xAxis: ['家居日用', '个护美妆', '图书文娱'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_b_1', name: '家居日用', value: 400, hasChildren: true },
						{ id: 'cat_b_2', name: '个护美妆', value: 320, hasChildren: false },
						{ id: 'cat_b_3', name: '图书文娱', value: 240, hasChildren: false }
					]
				}
			]
		}
	},
	cat_b_1: {
		2: {
			type: 'chart',
			chartId: 'chart_order_summary_01',
			chartType: 'bar',
			title: '家居日用 · 品类订单明细',
			unit: '单',
			level: 2,
			drillable: false,
			xAxis: ['收纳整理', '清洁用品'],
			series: [
				{
					name: '订单量',
					data: [
						{ id: 'cat_b_1_1', name: '收纳整理', value: 180, hasChildren: false },
						{ id: 'cat_b_1_2', name: '清洁用品', value: 220, hasChildren: false }
					]
				}
			]
		}
	}
}

/** 多渠道订单趋势(3 条折线,7 天) */
export const trendChart = {
	type: 'chart',
	chartId: 'chart_trend_01',
	chartType: 'line',
	title: '多渠道订单趋势对比',
	unit: '单',
	level: 0,
	drillable: false,
	xAxis: ['12-25', '12-26', '12-27', '12-28', '12-29', '12-30', '12-31'],
	series: [
		{ name: '渠道一', data: [120, 135, 128, 160, 175, 190, 210] },
		{ name: '渠道二', data: [95, 102, 110, 108, 130, 142, 155] },
		{ name: '渠道三', data: [60, 68, 72, 85, 80, 92, 105] }
	]
}

/**
 * 演示数据覆盖的历史时间区间(起止直接取自趋势图 X 轴,改动 mock 日期无需另行同步)
 * 用途:约束对话页的锚定时间只能落在该区间内,对应「时间锚定策略」中
 * 「使其落在历史数据的最新时间段内」这条前提;区间外的锚点没有数据支撑。
 * 年份与 pages/chat/index.vue 的 DEFAULT_ANCHOR 保持一致。
 */
const DATA_YEAR = '2025'
export const dataDateRange = {
	start: `${DATA_YEAR}-${trendChart.xAxis[0]}`,
	end: `${DATA_YEAR}-${trendChart.xAxis[trendChart.xAxis.length - 1]}`
}

/** 站点信息(静态地图卡片数据,coordType: GCJ-02) */
export const siteList = [
	{
		siteId: 'site_001',
		name: '核心运营站点 A',
		address: '示例市示例区示例路 100 号',
		lat: 31.230416,
		lng: 121.473701,
		coordType: 'GCJ-02',
		staticMapUrl: ''
	},
	{
		siteId: 'site_002',
		name: '核心运营站点 B',
		address: '示例市示例区滨江大道 88 号',
		lat: 31.239706,
		lng: 121.499809,
		coordType: 'GCJ-02',
		staticMapUrl: ''
	}
]

/** 订单汇总场景的 Markdown 摘要文本 */
export const summaryMarkdown = [
	'### 历史订单大类汇总',
	'以下为截至锚定时间的各业务大类订单统计,共 **2,830** 单:',
	'',
	'| 大类名称 | 订单量 | 占比 |',
	'| --- | --- | --- |',
	'| 类别A | 1280 | 45.2% |',
	'| 类别B | 960 | 33.9% |',
	'| 类别C | 590 | 20.9% |',
	'',
	'类别A、类别B 支持点击柱体**逐级下钻**查看子类与细分明细;类别C 为叶子节点,不再细分。'
].join('\n')

/** 多渠道趋势场景的 Markdown 分析文本 */
export const trendMarkdown = [
	'### 多渠道订单趋势分析',
	'近 7 日三大渠道订单整体呈**稳步上行**态势:',
	'',
	'- **渠道一**由 120 单增至 210 单,累计增长 75%,增长动能最强;',
	'- **渠道二**由 95 单增至 155 单,增长 63%,走势平稳;',
	'- **渠道三**由 60 单增至 105 单,增长 75%,但体量仍偏小。',
	'',
	'12-28 起三线同步抬升,推测与月末促销活动有关。'
].join('\n')

/** 站点场景的 Markdown 说明文本 */
export const siteMarkdown = [
	'### 核心运营站点',
	'已为你定位到 **核心运营站点 A**,该站点为当前区域内订单密度最高的运营节点,近 7 日日均履约 320 单。',
	'点击下方地图卡片可唤起外部地图应用进行导航。'
].join('\n')

/** 兜底引导文案 */
export const fallbackMarkdown = [
	'### 我可以帮你做什么',
	'我是演示用的数据助手,当前支持以下能力:',
	'',
	'- **订单汇总分析**:查询历史订单大类分布,支持图表下钻;',
	'- **趋势对比**:查看近 7 日各渠道订单变化曲线;',
	'- **站点导航**:查看运营站点位置并唤起外部地图导航。',
	'',
	'你可以点击下方胶囊按钮,或直接输入相关问题体验完整流程。'
].join('\n')
