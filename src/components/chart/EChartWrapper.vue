<!--
  ECharts 适配层(双通道)
  - H5/小程序端:uni-echarts 组件桥接渲染
  - App 端(APP-PLUS):renderjs 视图层直渲染
    根因:App 端逻辑层与视图层分离,uni.createCanvasContext 返回的上下文为
    "指令缓冲"模式,所有绘制指令必须显式调用 ctx.draw() 才会提交到原生层渲染;
    而 echarts 从不调用 draw(),导致旧版 canvas 路径下图表区域永久空白。
    renderjs 运行在视图层 webview 中,直接操作真实 DOM canvas,echarts 可正常绘制,
    触摸/点击事件也由 echarts 原生接管(无需手动桥接 touch)。
  - 层级切换时由父组件替换 option 引用,内部统一以 notMerge 整体重设
  - 点击事件将 echarts click params 关键字段向上抛出,由 DrillChartCard 映射回业务数据
  - 【为何要自建信箱】官方 $ownerInstance.callMethod 在 App 端走不通,原因是两处**串联**断点:
      ① 视图层侧:本版本逻辑层从不下发 ".vOwnerId" 特殊属性,视图层仅凭它写 el.__ownerId,
         而 __ownerId 是 $ownerInstance ownerId 的唯一来源 → ownerId 恒空,调用被丢弃。
         这一处可由本文件的 fixOwnerBridge 绕过(经普通 attr 把组件 uid 带进视图层回写)。
      ② 逻辑层侧:onWxsInvokeCallMethod 靠 node.__vueParentComponent 解析组件实例,
         该标记 Vue 仅在 dev 构建(__DEV__ || __FEATURE_PROD_DEVTOOLS__)写入,且 script setup
         的方法不经 instance.proxy 暴露。这一处在发行包里补不上,只能绕开。
    ①②任一存在 callMethod 就失效,②无法在生产包修复,故主通道定为 plus.storage 信箱
    (详见 utils/clickMailbox.js);修好的①只作 dev 兜底,用于与信箱互相印证。
  - 【双通道必须共用一个派发口】dev 下两条通道可能同时送达,去重只在 dispatchChartClick
    里做,故 defineExpose 暴露的是去重版而非 handleChartClick 本体(见下方注释)。
  - 注意:App 端 option 经逻辑层→视图层序列化传输,不支持函数型配置(如 formatter)
-->
<template>
	<view class="echart-wrapper" :style="{ height: height + 'px' }">
		<!-- #ifndef APP-PLUS -->
		<UniEcharts
			ref="chartRef"
			:option="option"
			:update-options="{ notMerge: true }"
			:support-hover="true"
			custom-style="width: 100%; height: 100%;"
			:autoresize="true"
			@inited="handleInited"
			@click="handleChartClick"
		/>
		<!-- #endif -->

		<!-- #ifdef APP-PLUS -->
		<!-- App 端宿主容器:renderjs 在其中动态创建真实 DOM canvas -->
		<view
			:id="canvasId"
			class="app-echart-host"
			:canvas-id-bridge="canvasId"
			:change:canvas-id-bridge="renderModule.onCanvasIdBridge"
			:option="option"
			:change:option="renderModule.onOptionChange"
			:data-owner-uid="ownerUid"
		/>
		<!-- #endif -->
	</view>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, getCurrentInstance } from 'vue'
// #ifdef APP-PLUS
import { subscribeClickMailbox, unsubscribeClickMailbox } from '../../utils/clickMailbox.js'
// #endif
// #ifndef APP-PLUS
import UniEcharts from 'uni-echarts'
import { provideEcharts } from 'uni-echarts/shared'
import * as echarts from 'echarts'
// #endif

const props = defineProps({
	/** echarts option(层级切换时替换引用即可整体刷新) */
	option: { type: Object, default: null },
	/** 图表高度(px) */
	height: { type: Number, default: 300 }
})

const emit = defineEmits(['item-click'])

// #ifndef APP-PLUS
// uni-echarts 2.x npm 方式必须显式 provide echarts 实例
provideEcharts(echarts)

const chartRef = ref(null)

/** echarts 实例就绪后重新应用一次 option(防止初始化竞态) */
function handleInited() {
	if (props.option && chartRef.value) {
		chartRef.value.setOption(props.option, { notMerge: true })
	}
}
// #endif

/** App 端 canvas 宿主 id:用组件实例 uid 保证同页多图表不冲突 */
const instanceUid = getCurrentInstance().uid || Date.now()
const canvasId = `app-echart-${instanceUid}`
/**
 * App 端 callMethod 桥接修复(仅对应文件头述及的断点①):
 * 当前 uni-app 版本的逻辑层从不向视图层下发 ".vOwnerId" 特殊属性(视图层仅凭该属性
 * 写 el.__ownerId,而它是 $ownerInstance ownerId 的唯一来源),导致 renderjs 侧
 * callMethod 因 ownerId 为空被静默丢弃。将组件 uid 经普通 attr 带入视图层,
 * 由 renderjs 回写描述符(见 fixOwnerBridge)。断点②在生产包依旧存在,
 * 所以这只是一条 dev 兜底通路,主通道仍是信箱。
 */
const ownerUid = String(instanceUid)

/**
 * 点击桥接:echarts click params 原样上抛
 * 日志只能取白名单字段:原始 params 里挂着 zrender 显示树(event.target.parent 链),
 * 对其整体 JSON.stringify 会抛 "Converting circular structure to JSON";
 * 该异常发生在 emit 之前,等于 H5/小程序的点击下钻被静默中断(Vite 默认不删 console,
 * 发行包同样中招)。App 端走信箱拿到的是扁平 payload,不受影响。
 */
function handleChartClick(params) {
	// eslint-disable-next-line no-console
	console.log('[EChartWrapper][logic] handleChartClick', {
		componentType: params && params.componentType,
		seriesType: params && params.seriesType,
		seriesIndex: params && params.seriesIndex,
		dataIndex: params && params.dataIndex,
		name: params && params.name,
		value: params && params.value
	})
	emit('item-click', params)
}

// #ifdef APP-PLUS
/**
 * App 端统一派发入口:点击经 plus.storage 信箱到达(见 utils/clickMailbox.js),
 * dev 构建下官方 callMethod 可能同时送达,因此两条通道必须都汇到这里按
 * ts + dataIndex + name 去重(同一次点击的 payload 只生成一次,ts 自然相同)。
 */
let lastClickKey = ''

function dispatchChartClick(params) {
	if (!params) return
	const key = `${params.ts || 0}_${params.dataIndex}_${params.name}`
	if (key === lastClickKey) return
	lastClickKey = key
	handleChartClick(params)
}

/**
 * callMethod 兜底通道调的就是这里暴露的方法名,所以必须暴露去重版。
 * 早期写法直接暴露 handleChartClick,等于去重只对信箱一条通道生效:
 * dev 下双通道同时送达时,一次点击会被当作两次交给 DrillChartCard。
 * 内联下钻模式没有 loading 防连点锁(它只防不住“一次输入两份事件”),
 * 后果就是面包屑出现重复层级,故这里按平台分支暴露不同入口。
 */
defineExpose({ handleChartClick: dispatchChartClick })

onMounted(() => {
	subscribeClickMailbox(ownerUid, dispatchChartClick)
})
// #endif

// #ifndef APP-PLUS
// H5/小程序只有一条 uni-echarts 的 @click 通路,不存在重复派发,直接暴露本体
defineExpose({ handleChartClick })
// #endif

onBeforeUnmount(() => {
	// #ifdef APP-PLUS
	unsubscribeClickMailbox(ownerUid)
	// #endif
	// 交由各渲染通道内部 dispose,此处仅清空引用
})
</script>

<!-- #ifdef APP-PLUS -->
<script module="renderModule" lang="renderjs">
import * as echarts from 'echarts'

/** 初始化重试参数:App 端视图层布局时序不稳,尺寸未就绪时轮询兜底 */
const MAX_RETRY = 12
const RETRY_INTERVAL = 50

export default {
	created() {
		// echarts 实例与中间态挂实例属性,避免进入响应式系统
		this.chart = null
		this.canvasId = ''
		this.pendingOption = null
		this.retryCount = 0
		this.lastSize = ''
		this._ownerUid = ''
	},
	mounted() {
		this.tryInit()
	},
	beforeUnmount() {
		if (this.chart) {
			this.chart.dispose()
			this.chart = null
		}
	},
	methods: {
		/** 接收逻辑层生成的宿主 id(canvasId 无法跨层直读,经 change 桥接传入) */
		onCanvasIdBridge(id, oldVal, ownerVm, instanceVm) {
			this.fixOwnerBridge(ownerVm, instanceVm)
			this.canvasId = id
			this.tryInit()
		},
		/** option 变化:实例未就绪则缓存,就绪后 notMerge 整体重设 */
		onOptionChange(option, oldVal, ownerVm, instanceVm) {
			this.fixOwnerBridge(ownerVm, instanceVm)
			this.pendingOption = option
			if (this.chart) {
				if (option) {
					this.syncSize()
					this.chart.setOption(option, { notMerge: true })
					this.pendingOption = null
				}
			} else {
				this.tryInit()
			}
		},
		/** 容器尺寸变化时同步 resize,防止位图坐标系与显示区错位拉伸 */
		syncSize() {
			const host = document.getElementById(this.canvasId)
			if (!host) return
			const width = host.clientWidth
			const height = host.clientHeight
			if (width < 2 || height < 2) return
			const size = width + 'x' + height
			if (size !== this.lastSize) {
				this.lastSize = size
				this.chart.resize({ width, height })
			}
		},
		/**
		 * 修复 callMethod 断链(仅对应文件头述及的断点①):本版本逻辑层不下发 .vOwnerId,
		 * 视图层描述符的 ownerId 恒为空,callMethod 会静默丢弃。把逻辑层经 data-owner-uid
		 * 带下来的组件 uid 回写到宿主元素与已缓存的描述符上,恢复官方桥接。
		 * 注意:此方法只能解①,发行包里断点②(__vueParentComponent 为 dev-only)依旧在,
		 * 所以 callMethod 始终只是 dev 兜底通道,不能当成生产可用主链路。
		 * 注意:rc(ac(el)) 描述符与其 $vm(ac 对象)均在首次访问时缓存,
		 * 之后再补 el.__ownerId 不会刷新缓存,必须直接改写缓存对象。
		 */
		fixOwnerBridge(ownerVm, instanceVm) {
			const el = instanceVm && instanceVm.$el
			if (!this._ownerUid && el) {
				const uid = (el.dataset && el.dataset.ownerUid) || el.getAttribute('data-owner-uid')
				if (uid) this._ownerUid = uid
			}
			const uid = this._ownerUid
			if (!uid) return
			if (el && el.__ownerId === undefined) el.__ownerId = uid
			if (ownerVm && ownerVm.$vm && !ownerVm.$vm.ownerId) ownerVm.$vm.ownerId = uid
			if (instanceVm && instanceVm.$vm && !instanceVm.$vm.ownerId) instanceVm.$vm.ownerId = uid
			const own = this.$ownerInstance
			if (own && own.$vm && !own.$vm.ownerId) own.$vm.ownerId = uid
		},
		/** 初始化:宿主 DOM 与尺寸就绪后创建真实 DOM canvas 并 init echarts */
		tryInit() {
			if (this.chart || !this.canvasId || !this.pendingOption) return

			const host = document.getElementById(this.canvasId)
			if (!host) {
				this.retry()
				return
			}

			let canvas = host.querySelector('canvas')
			if (!canvas) {
				canvas = document.createElement('canvas')
				canvas.style.width = '100%'
				canvas.style.height = '100%'
				canvas.style.display = 'block'
				host.appendChild(canvas)
			}

			// 布局未完成时宽高为 0,echarts 以 0 尺寸 init 会得到空白图
			const width = host.clientWidth
			const height = host.clientHeight
			if (width < 2 || height < 2) {
				this.retry()
				return
			}

			// zrender singleCanvas 模式(直接把 canvas 当画布)不接管 CSS 显示尺寸,
			// 未传 width/height 时取 canvas.width 属性默认值 300×150、dpr 默认 1,
			// 内容会被 CSS 拉伸变形;必须显式传实际逻辑尺寸与 dpr
			const dpr = window.devicePixelRatio || 1
			this.chart = echarts.init(canvas, null, {
				renderer: 'canvas',
				devicePixelRatio: dpr,
				width,
				height
			})
			this.lastSize = width + 'x' + height
			this.chart.setOption(this.pendingOption, { notMerge: true })
			this.pendingOption = null
			this.retryCount = 0
			// eslint-disable-next-line no-console
			console.log('[EChartWrapper][renderjs] inited', this.canvasId, width + 'x' + height, 'dpr=' + dpr, 'ownerInstance=', !!this.$ownerInstance, 'ownerUid=', this._ownerUid)

			// 点击事件:echarts 在 DOM canvas 上原生接管触摸,拾取后回传逻辑层
			this.chart.on('click', (params) => {
				// eslint-disable-next-line no-console
				console.log('[EChartWrapper][renderjs] chart click', params.dataIndex, params.name, 'ownerInstance=', !!this.$ownerInstance)
				const payload = {
					componentType: params.componentType,
					seriesType: params.seriesType,
					seriesIndex: params.seriesIndex,
					dataIndex: params.dataIndex,
					name: params.name,
					value: params.value,
					ts: Date.now()
				}
				// 主通道:plus.storage 信箱(renderjs 与逻辑层共享原生存储,生产包可用)
				if (this._ownerUid && typeof plus !== 'undefined' && plus.storage) {
					try {
						plus.storage.setItem('uni-echart-click-' + this._ownerUid, JSON.stringify(payload))
						// 写完载荷再动计数:逻辑层 flush 以计数变化作为 fan-out 条件,
						// 顺序反过来会读到"变了但没有数据";uid + 时间戳保证跨实例不碰撞
						plus.storage.setItem('uni-echart-click-seq', this._ownerUid + ':' + payload.ts)
						// eslint-disable-next-line no-console
						console.log('[EChartWrapper][renderjs] mailbox written', this._ownerUid)
					} catch (e) {
						// eslint-disable-next-line no-console
						console.error('[EChartWrapper][renderjs] mailbox failed', e)
					}
				}
				// 兜底通道:官方 callMethod(仅 dev 构建可达,发行包会被断点②卡住)
				// 与信箱共用同一个 ts,逻辑侧 dispatchChartClick 据此去重
				if (!this.$ownerInstance) return
				this.fixOwnerBridge()
				this.$ownerInstance.callMethod('handleChartClick', payload)
				// eslint-disable-next-line no-console
				console.log('[EChartWrapper][renderjs] callMethod sent')
			})
		},
		/** 延迟重试初始化(上限 MAX_RETRY 次,超出即放弃) */
		retry() {
			if (this.retryCount >= MAX_RETRY || this.chart) return
			this.retryCount += 1
			setTimeout(() => this.tryInit(), RETRY_INTERVAL)
		}
	}
}
</script>
<!-- #endif -->

<style scoped>
.echart-wrapper {
	width: 100%;
	position: relative;
}

/* #ifdef APP-PLUS */
.app-echart-host {
	width: 100%;
	height: 100%;
}
/* #endif */
</style>
