<!--
  ECharts 适配层
  封装 uni-echarts 组件的初始化、option 更新与点击事件桥接:
  - 层级切换时由父组件替换 option 引用,组件内部自动以 notMerge 整体重设
  - 点击事件将 echarts click params 原样向上抛出,由 DrillChartCard 映射回业务数据
-->
<template>
	<view class="echart-wrapper" :style="{ height: height + 'px' }">
		<UniEcharts
			ref="chartRef"
			:option="option"
			:update-options="{ notMerge: true }"
			:support-hover="true"
			:loading="loading"
			:loading-options="{ text: '加载中...', color: '#4C6FFF', maskColor: 'rgba(255,255,255,0.7)' }"
			custom-style="width: 100%; height: 100%;"
			@inited="handleInited"
			@click="handleChartClick"
		/>
	</view>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import UniEcharts from 'uni-echarts'
import { provideEcharts } from 'uni-echarts/shared'
import * as echarts from 'echarts'

const props = defineProps({
	/** echarts option(层级切换时替换引用即可整体刷新) */
	option: { type: Object, default: null },
	/** 图表高度(px) */
	height: { type: Number, default: 300 },
	/** 加载态 */
	loading: { type: Boolean, default: false }
})

const emit = defineEmits(['item-click'])

// uni-echarts 2.x npm 方式必须显式 provide echarts 实例
provideEcharts(echarts)

const chartRef = ref(null)

/** echarts 实例就绪后重新应用一次 option(防止初始化竞态) */
function handleInited() {
	if (props.option && chartRef.value) {
		chartRef.value.setOption(props.option, { notMerge: true })
	}
}

/** 点击桥接:echarts click params 原样上抛 */
function handleChartClick(params) {
	emit('item-click', params)
}

onBeforeUnmount(() => {
	// 交由组件内部 dispose,此处仅清空引用
})
</script>

<style scoped>
.echart-wrapper {
	width: 100%;
	position: relative;
}
</style>
