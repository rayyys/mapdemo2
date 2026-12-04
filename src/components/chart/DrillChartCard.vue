<!--
  带下钻能力的图表卡片容器
  - 顶部面包屑 + 返回按钮:点击任意层级秒级回退(命中前端缓存)
  - 柱状图:点击可下钻柱体原地切换明细(hasChildren 视觉区分 + 叶子拦截)
  - 折线图:点击数据点将各系列数值平铺在顶部固定摘要栏,规避移动端 Tooltip 手指遮挡
  - 触摸端不保留按压态:关闭 axisPointer 与 emphasis(zrender touchend 只派发 mouseup/click,
    不派发 mouseout/globalout,ECharts 收不到 leave 信号,指示线与高亮色会一直残留)
  - 下钻交付方式自适应:chart block 带 details 走同步状态机(数据已预置),否则走异步明细接口版
  - 异步下钻请求期间展示局部 Loading 遮罩并锁定点击(防连点);同步版无此窗口
  - 底部"让 Agent 解读当前数据"追问入口
-->
<template>
	<view class="chart-card">
		<!-- 卡片头:标题 + 下钻提示 -->
		<view class="card-head">
			<view class="card-title-row">
				<text class="card-title">{{ stackTop.title }}</text>
				<text class="unit-tag" v-if="stackTop.unit">{{ stackTop.unit }}</text>
			</view>
			<text class="drill-tip" v-if="isBar && currentDrillable && stackTop.level === 0">{{ drillTip }}</text>
		</view>

		<!-- 面包屑路径 -->
		<view class="breadcrumb" v-if="drillStack.length > 1">
			<view class="back-btn" @click="goBack">
				<text class="back-arrow">‹</text>
			</view>
			<scroll-view scroll-x class="crumb-scroll">
				<view class="crumb-list">
					<template v-for="(node, index) in drillStack" :key="index">
						<text
							class="crumb-item"
							:class="{ current: index === drillStack.length - 1 }"
							@click="jumpToLevel(index)"
						>{{ node.title }}</text>
						<text class="crumb-sep" v-if="index < drillStack.length - 1">/</text>
					</template>
				</view>
			</scroll-view>
		</view>

		<!-- 主体:占位卡片 / 活跃图表 -->
		<view class="card-body">
			<view v-if="!active" class="lazy-placeholder" @click="emit('activate')">
				<text class="lazy-icon">⚡</text>
				<text class="lazy-text">点击加载交互图表</text>
			</view>
			<template v-else>
				<!-- #ifndef APP-PLUS -->
				<transition name="drill-fade" mode="out-in">
				<!-- #endif -->
					<view :key="hostKey" class="chart-host">
						<EChartWrapper
							:option="echartsOption"
							:height="chartHeight"
							@item-click="handleItemClick"
						/>
					</view>
				<!-- #ifndef APP-PLUS -->
				</transition>
				<!-- #endif -->
				<!-- 下钻加载遮罩(防连点) -->
				<view class="loading-mask" v-if="loading">
					<view class="spinner"></view>
					<text class="loading-text">正在加载明细...</text>
				</view>
			</template>
		</view>

		<!-- 顶部数值摘要栏:折线图数据点 / 叶子节点选中值 -->
		<view class="summary-bar" v-if="summaryText">
			<text class="summary-text">{{ summaryText }}</text>
		</view>

		<!-- 追问解读入口 -->
		<view class="ask-btn" @click="handleAsk">
			<text class="ask-icon">✦</text>
			<text class="ask-label">让 Agent 解读当前数据</text>
		</view>
	</view>
</template>

<script setup>
import { computed, ref } from 'vue'
import EChartWrapper from './EChartWrapper.vue'
import { useChartDrillDown } from '../../composables/useChartDrillDown.js'
import { useChartDrillDownInline } from '../../composables/useChartDrillDown.inline.js'

const props = defineProps({
	/** 第 0 层汇总 chart block */
	chart: { type: Object, required: true },
	/** 全局历史时间锚点 */
	anchorTime: { type: String, default: '' },
	/** 是否挂载活跃 ECharts 实例(对话流中仅最新 3 条默认活跃) */
	active: { type: Boolean, default: false }
})

const emit = defineEmits(['ask', 'activate'])

/**
 * 状态机选型依据是「数据形态」而非全局开关:
 * chart block 自带 details(后端一次性内联)→ 同步版;否则 → 异步明细接口版。
 * 交付方式由 services/agentService.js 的 DRILL_MODE 决定,视图层不重复持有该决策。
 * 两个版本 API 完全同构,且该判定在组件实例生命周期内恒定
 * (block 对象由页面一次性组装,切换模式需重新提问产生新消息)
 */
const isInlineDrill = Array.isArray(props.chart.details) && props.chart.details.length > 0
const drill = isInlineDrill
	? useChartDrillDownInline(props.chart, () => props.anchorTime)
	: useChartDrillDown(props.chart, () => props.anchorTime)

/** 下钻状态机实例 */
const { drillStack, loading, selectedItem, drillDown, jumpToLevel, goBack } = drill

/** 当前层级数据 */
const stackTop = computed(() => drillStack.value[drillStack.value.length - 1].data)
/** 当前层级是否允许下钻 */
const currentDrillable = computed(() => !!stackTop.value.drillable)
/** 下钻提示:内联模式明确标注零请求,便于两种模式直观对比 */
const drillTip = computed(() =>
	isInlineDrill ? '点击柱体查看明细(三层数据已随回答预置,切换零请求)' : '点击柱体查看明细'
)
/** 是否柱状图 */
const isBar = computed(() => stackTop.value.chartType === 'bar')

/**
 * 图表宿主 key(性能取舍,两端策略不同):
 * - App 端固定为常量以复用同一个 ECharts 实例。原先按「层级_父级id」做 key 会让 Vue
 *   卸载整棵 chart-host 子树 → renderjs beforeUnmount dispose + 新建 canvas +
 *   tryInit 尺寸就绪轮询(50ms × 12),下钻最坏空窗 600ms。而 EChartWrapper 内部
 *   统一 setOption(notMerge),上一级坐标轴本就不会残留,重建属于重复保险。
 * - H5/小程序走 uni-echarts 组件,其 option 原地更新路径未逐端复验,保留按层级重建。
 */
const hostKey = computed(() => {
	// #ifdef APP-PLUS
	return 'chart-host'
	// #endif
	// #ifndef APP-PLUS
	return `chart-host-${stackTop.value.level}-${stackTop.value.parentId || 'root'}`
	// #endif
})

/** 图表高度:折线图略高以容纳图例 */
const chartHeight = computed(() => (isBar.value ? 300 : 320))

/** 折线图系列配色 */
const LINE_COLORS = ['#4C6FFF', '#00B578', '#FF8F1F', '#9B6BFF', '#F53F3F']

/** 根据当前层级数据构建 echarts option(每次生成新引用,触发 notMerge 整体重设) */
const echartsOption = computed(() => {
	const data = stackTop.value

	if (data.chartType === 'line') {
		return {
			color: LINE_COLORS,
			grid: { left: 8, right: 16, top: 44, bottom: 12, containLabel: true },
			legend: { top: 4, left: 'center', itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11 } },
			// 关闭 axisPointer:tooltip.axisPointer 的 show 不在 modelHelper 可合并字段白名单内
			// (仅 type/snap/lineStyle/shadowStyle/label/animation/z),必须用顶层 axisPointer.show=false;
			// 轴不再注册 axisInfo 后 trigger:'axis' 的 tooltip 也一并失效,故显式关闭 tooltip
			axisPointer: { show: false },
			tooltip: { show: false },
			xAxis: {
				type: 'category',
				boundaryGap: false,
				data: data.xAxis,
				axisLabel: { fontSize: 10, color: '#86909C' },
				axisLine: { lineStyle: { color: '#E5E6EB' } }
			},
			yAxis: {
				type: 'value',
				name: data.unit,
				axisLabel: { fontSize: 10, color: '#86909C' },
				splitLine: { lineStyle: { color: '#F2F3F5' } }
			},
			// X 轴类目超过 6 个时启用内置滑动缩放
			dataZoom: data.xAxis.length > 6 ? [{ type: 'inside' }] : undefined,
			series: data.series.map(s => ({
				name: s.name,
				type: 'line',
				data: s.data,
				smooth: true,
				symbol: 'circle',
				symbolSize: 7,
				lineStyle: { width: 2 }
			}))
		}
	}

	// 柱状图:可下钻节点用主色,叶子节点用浅色以示区分
	// 颜色逐数据项静态携带(App 端 renderjs 通道的 option 需经逻辑层→视图层序列化,
	// 回调函数会被丢弃,故不可用 series.itemStyle.color 函数;H5 端同样兼容此写法)
	return {
		grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
		// 关闭 axisPointer:tooltip.axisPointer 的 show 不在 modelHelper 可合并字段白名单内
		// (仅 type/snap/lineStyle/shadowStyle/label/animation/z),必须用顶层 axisPointer.show=false;
		// 轴不再注册 axisInfo 后 trigger:'axis' 的 tooltip 也一并失效,故显式关闭 tooltip
		axisPointer: { show: false },
		tooltip: { show: false },
		xAxis: {
			type: 'category',
			data: data.xAxis,
			axisLabel: { fontSize: 11, color: '#4E5969', interval: 0 },
			axisLine: { lineStyle: { color: '#E5E6EB' } },
			axisTick: { show: false }
		},
		yAxis: {
			type: 'value',
			name: data.unit,
			axisLabel: { fontSize: 10, color: '#86909C' },
			splitLine: { lineStyle: { color: '#F2F3F5' } }
		},
		series: [
			{
				name: data.series[0].name,
				type: 'bar',
				data: data.series[0].data.map(item => ({
					value: item.value,
					itemStyle: { color: item.hasChildren ? '#4C6FFF' : '#A9C4FF' }
				})),
				barMaxWidth: 36,
				itemStyle: {
					borderRadius: [6, 6, 0, 0]
				},
				// 禁用按压高亮:手指离开后收不到 leave,深色会一直残留
				emphasis: { disabled: true }
			}
		]
	}
})

/** 摘要栏文本:折线图点击数据点 / 叶子节点选中提示 */
const summaryText = computed(() => {
	if (lineSummary.value) {
		const parts = lineSummary.value.items.map(it => `${it.name} ${it.value}${stackTop.value.unit || ''}`)
		return `${lineSummary.value.xLabel}:${parts.join(' · ')}`
	}
	if (selectedItem.value) {
		return `已选中「${selectedItem.value.name}」:${selectedItem.value.value}${stackTop.value.unit || ''}(叶子节点,无下级明细)`
	}
	return ''
})

/** 折线图点击数据点摘要 */
const lineSummary = ref(null)

/**
 * 点击事件处理:将 dataIndex 映射回当前层级原始业务对象
 */
function handleItemClick(params) {
	const data = stackTop.value
	if (data.chartType === 'line') {
		// 折线图:顶部摘要栏平铺各系列数值,避免移动端 Tooltip 被手指遮挡
		const idx = params.dataIndex
		if (idx == null || idx < 0) return
		lineSummary.value = {
			xLabel: data.xAxis[idx],
			items: data.series.map(s => ({ name: s.name, value: s.data[idx] }))
		}
		return
	}
	// 柱状图:映射回原始业务对象并交给下钻状态机(内部处理叶子拦截/防连点)
	const item = data.series[0].data[params.dataIndex]
	if (item) {
		drillDown(item)
	}
}

/** 追问解读:拼装自然语言 prompt 触发新一轮对话 */
function handleAsk() {
	const parts = [`请结合锚定时间 ${props.anchorTime} 解读「${stackTop.value.title}」的数据表现`]
	if (selectedItem.value) {
		parts.push(`重点关注「${selectedItem.value.name}」`)
	}
	if (drillStack.value.length > 1) {
		parts.push('当前处于下钻明细层级')
	}
	emit('ask', parts.join(','))
}
</script>

<style lang="scss" scoped>
.chart-card {
	background: #ffffff;
	border-radius: 20rpx;
	padding: 24rpx;
	margin: 16rpx 0;
	box-shadow: 0 4rpx 16rpx rgba(31, 45, 61, 0.06);
}

.card-head {
	margin-bottom: 12rpx;
}

.card-title-row {
	display: flex;
	align-items: center;
	gap: 12rpx;
}

.card-title {
	font-size: 30rpx;
	font-weight: 600;
	color: #1D2129;
}

.unit-tag {
	font-size: 20rpx;
	color: #86909C;
	background: #F2F3F5;
	border-radius: 8rpx;
	padding: 2rpx 12rpx;
}

.drill-tip {
	display: block;
	margin-top: 6rpx;
	font-size: 22rpx;
	color: #4C6FFF;
}

.breadcrumb {
	display: flex;
	align-items: center;
	margin-bottom: 8rpx;
}

.back-btn {
	width: 48rpx;
	height: 48rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 50%;
	background: #F2F3F5;
	margin-right: 12rpx;
	flex-shrink: 0;
}

.back-arrow {
	font-size: 32rpx;
	color: #4E5969;
	line-height: 1;
}

.crumb-scroll {
	flex: 1;
	white-space: nowrap;
}

.crumb-list {
	display: inline-flex;
	align-items: center;
}

.crumb-item {
	font-size: 24rpx;
	color: #86909C;
	flex-shrink: 0;
}

.crumb-item.current {
	color: #1D2129;
	font-weight: 600;
}

.crumb-sep {
	margin: 0 10rpx;
	color: #C9CDD4;
	font-size: 22rpx;
}

.card-body {
	position: relative;
}

.chart-host {
	width: 100%;
}

.lazy-placeholder {
	height: 300px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16rpx;
	background: #F7F8FA;
	border: 2rpx dashed #C9CDD4;
	border-radius: 16rpx;
}

.lazy-icon {
	font-size: 40rpx;
}

.lazy-text {
	font-size: 26rpx;
	color: #86909C;
}

.loading-mask {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16rpx;
	background: rgba(255, 255, 255, 0.75);
	z-index: 2;
}

.spinner {
	width: 48rpx;
	height: 48rpx;
	border: 6rpx solid #E3E7FD;
	border-top-color: #4C6FFF;
	border-radius: 50%;
	animation: drill-spin 0.8s linear infinite;
}

@keyframes drill-spin {
	to {
		transform: rotate(360deg);
	}
}

.loading-text {
	font-size: 24rpx;
	color: #4E5969;
}

.summary-bar {
	margin-top: 12rpx;
	background: #F0F5FF;
	border-radius: 12rpx;
	padding: 14rpx 20rpx;
}

.summary-text {
	font-size: 24rpx;
	color: #4C6FFF;
}

.ask-btn {
	margin-top: 16rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 10rpx;
	height: 72rpx;
	border-radius: 16rpx;
	background: #F0F5FF;
}

.ask-icon {
	color: #4C6FFF;
	font-size: 26rpx;
}

.ask-label {
	font-size: 26rpx;
	color: #4C6FFF;
	font-weight: 500;
}

/* 层级切换淡入淡出 */
.drill-fade-enter-active,
.drill-fade-leave-active {
	transition: opacity 0.22s ease, transform 0.22s ease;
}

.drill-fade-enter-from {
	opacity: 0;
	transform: translateY(16rpx);
}

.drill-fade-leave-to {
	opacity: 0;
	transform: translateY(-16rpx);
}
</style>
