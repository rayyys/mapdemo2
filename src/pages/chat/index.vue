<!--
  类 Gemini 对话主页面
  - 顶部栏:标题 + 返回首页入口 + 可配置的演示基准时间(anchorTime,全局透传给所有请求)
  - 中部消息流:空对话欢迎态(一键演示卡片)/ 混排消息列表,自动滚动至最新回复
  - 底部输入区:吸底输入框 + 发送按钮(发送期间禁用连点)
  - 本地模拟 Agent:思考态 → Markdown 流式打字机 → 平滑淡入图表/地图/胶囊区块
-->
<template>
	<view class="chat-page">
		<!-- 顶部栏 -->
		<view class="top-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
			<view class="top-bar-inner">
				<view class="top-title-wrap">
					<view class="top-logo">✦</view>
					<text class="top-title">AI 数据助手</text>
				</view>
				<!-- <picker mode="date" :value="anchorDate" :start="dataDateRange.start" :end="dataDateRange.end" @change="onAnchorDateChange">
					<view class="anchor-tag">
						<text class="anchor-clock">⏱</text>
						<text class="anchor-time">{{ anchorTime }}</text>
					</view>
				</picker> -->
				<!-- 返回首页入口:重置对话回到欢迎态 -->
				<view class="home-btn" @click="onBackHome">
					<
					<text class="home-text">首页</text>
				</view>
			</view>
		</view>

		<!-- 消息流 -->
		<scroll-view
			scroll-y
			class="chat-scroll"
			:scroll-into-view="scrollIntoId"
			:scroll-with-animation="scrollAnimated"
		>
			<!-- 欢迎态 -->
			<view v-if="messages.length === 0" class="welcome">
				<view class="welcome-icon">✦</view>
				<view class="welcome-title">你好,我是数据助手</view>
				<view class="welcome-desc">
					可以向我提问订单汇总、趋势分析或站点导航,所有数据基于演示基准时间({{ anchorTime }})生成
				</view>
				<!-- 当前下钻数据交付方式(开关在 services/agentService.js 的 DRILL_MODE) -->
				<view class="mode-tip">
					<text class="mode-tip-label">下钻数据交付</text>
					<text class="mode-tip-value">{{ drillModeLabel }}</text>
				</view>
				<view class="demo-cards">
					<view
						v-for="(card, index) in demoCards"
						:key="index"
						class="demo-card"
						@click="sendMessage(card.prompt)"
					>
						<text class="demo-card-icon">{{ card.icon }}</text>
						<view class="demo-card-texts">
							<text class="demo-card-label">{{ card.label }}</text>
							<text class="demo-card-sub">{{ card.sub }}</text>
						</view>
					</view>
				</view>
			</view>

			<!-- 消息列表 -->
			<view v-else class="message-list">
				<MessageItem
					v-for="msg in messages"
					:key="msg.id"
					:message="msg"
					@chip-select="onChipSelect"
					@chart-ask="onChartAsk"
					@chart-activate="index => onChartActivate(msg, index)"
					@stop="() => onStop(msg)"
				/>
			</view>
			<!-- 滚动锚点哨兵 -->
			<view id="chat-bottom" class="chat-bottom-sentinel"></view>
		</scroll-view>

		<!-- 底部输入区 -->
		<view class="input-bar">
			<input
				v-model="inputText"
				class="chat-input"
				:disabled="sending"
				confirm-type="send"
				placeholder="输入问题,或点击胶囊快速提问"
				placeholder-class="input-placeholder"
				@confirm="onSend"
			/>
			<view class="send-btn" :class="{ disabled: sending || !inputText.trim() }" @click="onSend">
				<text class="send-text">{{ sending ? '...' : '发送' }}</text>
			</view>
		</view>
	</view>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { onUnload } from '@dcloudio/uni-app'
import MessageItem from '../../components/chat/MessageItem.vue'
import { sendChatMessage, DRILL_MODE } from '../../services/agentService.js'
import { dataDateRange } from '../../mock/demoData.js'
import { useTypewriterStream, sleep } from '../../composables/useTypewriterStream.js'

/** 全局历史时间锚点(默认与文档示例一致) */
const DEFAULT_ANCHOR = '2025-12-31 23:59:59'
const anchorTime = ref(DEFAULT_ANCHOR)
const anchorDate = ref('2025-12-31')

/** 状态栏高度(App 端沉浸式) */
const statusBarHeight = ref(0)
try {
	const sys = uni.getSystemInfoSync()
	statusBarHeight.value = sys.statusBarHeight || 0
} catch (e) {
	statusBarHeight.value = 0
}

/** 消息与输入状态 */
const messages = ref([])
const inputText = ref('')
const sending = ref(false)
const scrollIntoId = ref('')

/**
 * 跟随滚动动画开关:流式打字期间关闭。
 * scroll-into-view 触发的是一段动画滚动,而节流窗口(200ms)短于动画时长,
 * 上一段未结束就被下一次插队,表现为跟随过程抖动/掉帧。
 * 收尾与单次跳转仍带动画。用派生值而非手动 flag,避免异常路径忘了复位的静默失效。
 */
const scrollAnimated = computed(() => !messages.value.some(m => m.status === 'streaming'))

/** 欢迎态一键演示卡片 */
const demoCards = [
	{ icon: '📊', label: '查看历史订单大类汇总', sub: '柱状图 + 2 级下钻明细', prompt: '查看历史订单大类汇总' },
	{ icon: '🗺️', label: '各大区订单分布下钻', sub: '大区 → 城市 → 渠道 · 三层', prompt: '查看各大区订单分布' },
	{ icon: '📈', label: '展示近7日各渠道订单变化', sub: '多渠道趋势折线对比', prompt: '展示近7日各渠道订单变化曲线' },
	{ icon: '📍', label: '查看核心运营站点位置', sub: '内嵌静态地图预览', prompt: '查看核心运营站点位置' },
	{ icon: '🧭', label: '导航到核心运营站点', sub: '唤起外部地图应用', prompt: '查看核心运营站点位置并导航' }
]

/** 交付模式文案(仅供欢迎态展示,实际行为由服务层常量决定) */
const drillModeLabel =
	DRILL_MODE === 'inline'
		? '单段 Markdown 一次性内联 · 下钻零请求'
		: '独立明细接口按需查询 · 下钻走异步'

const { typeMarkdown, stopTyping } = useTypewriterStream()

let msgSeq = 0
function genId() {
	msgSeq += 1
	return `m_${Date.now()}_${msgSeq}`
}

/**
 * 会话序号:每次「返回首页」就地复位时 +1。
 * 在途请求完成时据此判断自己是否已属于被丢弃的旧会话,
 * 避免旧响应回来误清新会话的发送锁 / 追加旧消息。
 */
let sessionSeq = 0

/**
 * 锚定时间变更:picker 仅选择日期,时间统一取当日 23:59:59
 * 限定在演示数据覆盖的历史区间内:区间外的锚点无数据支撑,
 * 会出现「文案与追问声称某日、图表纹丝不动」的自相矛盾演示,故直接拒绝切换
 */
function onAnchorDateChange(e) {
	const date = e.detail.value
	if (!date) return
	if (date < dataDateRange.start || date > dataDateRange.end) {
		uni.showToast({ title: `演示数据仅覆盖 ${dataDateRange.start} 至 ${dataDateRange.end}`, icon: 'none' })
		return
	}
	anchorDate.value = date
	anchorTime.value = `${date} 23:59:59`
	uni.showToast({ title: `演示基准时间已切换为 ${anchorTime.value}`, icon: 'none' })
}

/** 强制滚动到底部(先清空锚点再设置,保证重复触发) */
function scrollToBottom() {
	nextTick(() => {
		scrollIntoId.value = ''
		setTimeout(() => {
			scrollIntoId.value = 'chat-bottom'
		}, 30)
	})
}

/**
 * 发送消息完整闭环:
 * 用户消息 → 思考态占位(约 600ms)→ 请求 Mock Agent → Markdown 流式打字机 → 平滑挂载图表/地图/胶囊
 */
async function sendMessage(text) {
	text = (text || '').trim()
	if (!text || sending.value) return
	const session = sessionSeq
	sending.value = true
	inputText.value = ''

	// 1. 插入用户消息与助手思考态占位
	messages.value.push({ id: genId(), role: 'user', text })
	messages.value.push({
		id: genId(),
		role: 'assistant',
		status: 'thinking',
		anchorTime: anchorTime.value,
		blocks: []
	})
	// 关键:push 后必须从响应式数组中取代理引用,
	// 直接变异 push 前的原生对象不会触发视图更新(uni-h5-vue 下尤其明显)
	const assistantMsg = messages.value[messages.value.length - 1]
	scrollToBottom()

	// 2. 思考态 ~600ms,同时并行请求
	const [res] = await Promise.all([
		sendChatMessage({ text, anchorTime: anchorTime.value }),
		sleep(600)
	])

	// 用户在等待期间已手动停止思考:丢弃本次响应,保持"思考已手动停止"展示
	// 期间点过返回首页(会话已复位):同样丢弃,不能让旧响应回头操作新会话的状态
	if (session !== sessionSeq) {
		return
	}
	if (assistantMsg.status === 'stopped') {
		sending.value = false
		return
	}

	// 3. 组装 blocks:markdown 进入流式,其余区块待完成后淡入
	assistantMsg.blocks = res.blocks.map(b => {
		if (b.type === 'markdown') {
			return { ...b, full: b.content, content: '', visible: true }
		}
		return { ...b, visible: false, active: false }
	})
	assistantMsg.status = 'streaming'

	// 4. 打字机逐字输出 Markdown,完成后触发其余区块渲染
	const mdBlock = assistantMsg.blocks.find(b => b.type === 'markdown')
	let lastScrollTs = 0
	if (mdBlock) {
		typeMarkdown(mdBlock.full, {
			interval: 30,
			onChunk: partial => {
				mdBlock.content = partial
				// 流式期间节流跟随滚动
				const now = Date.now()
				if (now - lastScrollTs > 200) {
					lastScrollTs = now
					scrollToBottom()
				}
			},
			onDone: () => finishAssistantMessage(assistantMsg)
		})
	} else {
		finishAssistantMessage(assistantMsg)
	}
}

/** 单条助手消息输出完成:淡入 chart/location/actions 并维护活跃图表窗口 */
function finishAssistantMessage(assistantMsg) {
	assistantMsg.status = 'done'
	assistantMsg.blocks.forEach(b => {
		if (b.type !== 'markdown') {
			b.visible = true
		}
	})
	sending.value = false
	pruneActiveCharts()
	scrollToBottom()
}

/**
 * 活跃图表窗口维护:
 * 对话流中仅最新 3 条含图表的消息默认挂载活跃 ECharts 实例,
 * 更早的历史图表收起为"点击加载交互图表"占位卡片,按需激活防止内存暴涨。
 */
function pruneActiveCharts() {
	const chartMsgs = messages.value.filter(
		m => m.role === 'assistant' && m.blocks && m.blocks.some(b => b.type === 'chart')
	)
	chartMsgs.forEach((m, i) => {
		const isRecent = i >= chartMsgs.length - 3
		m.blocks.forEach(b => {
			if (b.type === 'chart') {
				// 最新 3 条默认挂载活跃实例,更早的收起为占位卡片
				b.active = isRecent
			}
		})
	})
}

/** 快捷胶囊点击 */
function onChipSelect(item) {
	if (item && item.prompt) {
		sendMessage(item.prompt)
	}
}

/** 图表内"让 Agent 解读当前数据"追问 */
function onChartAsk(prompt) {
	sendMessage(prompt)
}

/** 占位图表手动激活(仅当消息位于活跃窗口外时出现) */
function onChartActivate(msg, blockIndex) {
	const block = msg.blocks[blockIndex]
	if (block) {
		block.active = true
	}
}

/**
 * 用户手动停止思考/生成:
 * - thinking 阶段:立即终止,消息展示为"思考已手动停止"
 * - streaming 阶段:停止打字机,保留已流出的文本,后续区块不再渲染
 * 停止后重置发送锁,允许继续提问
 */
function onStop(assistantMsg) {
	if (!assistantMsg || (assistantMsg.status !== 'thinking' && assistantMsg.status !== 'streaming')) {
		return
	}
	// 停止本地流式打字机(若有)
	stopTyping()
	assistantMsg.interrupted = true
	assistantMsg.status = 'stopped'
	sending.value = false
	pruneActiveCharts()
}

function onSend() {
	sendMessage(inputText.value)
}

/**
 * 返回首页:本项目 pages.json 只注册了一个页面(首页即对话页),没有可跳的目标路由。
 * 走 uni.reLaunch 在 H5 端必然失败:单页工程下 uni-h5 不创建 vue-router,
 * navigate() 里 getApp().$router 为 undefined,直接抛错并 reject
 * (dev 下先打一条「当前项目为单页面工程,不能执行页面跳转api」告警),
 * 更糟的是 reLaunch 在报错前已执行过 removeAllPages(),页面没换但 $page 被判卸载。
 * 因此改为「就地复位」:中断在途输出 → 清空消息(卡片随之卸载销毁)→ 回到欢迎态,
 * 各端行为一致,不依赖路由。
 */
function onBackHome() {
	if (messages.value.length === 0) {
		uni.showToast({ title: '已在首页', icon: 'none' })
		return
	}
	// 1. 收口在途流式:停打字机,并把未完成的消息标记为 stopped,
	//    使 sendMessage 里迟到的响应命中丢弃分支(见 session / status 判断)
	stopTyping()
	messages.value.forEach(m => {
		if (m.role === 'assistant' && (m.status === 'thinking' || m.status === 'streaming')) {
			m.interrupted = true
			m.status = 'stopped'
		}
	})
	// 2. 会话复位:旧请求不再允许改写页面状态
	sessionSeq += 1
	// 3. 清空消息 → v-for 卸载全部图表卡片(EChartWrapper 退订点击信箱、
	//    renderjs 侧 dispose 图表),活跃图表窗口随之归零
	messages.value = []
	inputText.value = ''
	scrollIntoId.value = ''
	sending.value = false
}

onUnload(() => {
	stopTyping()
})
</script>

<style lang="scss" scoped>
.chat-page {
	/* iOS Safari 地址栏为动态高度,100vh 取的是「工具栏收起后」的大视口,
	   实际可视区更矮 → 吸底输入栏会被工具栏/键盘压住。
	   dvh 跟随可视区变化(iOS 15.4+/Chrome 108+),不支持的浏览器忽略本行回退到 100vh */
	height: 100vh;
	height: 100dvh;
	display: flex;
	flex-direction: column;
	background: #F5F7FA;
	position: relative;
}

/* 顶部栏 */
.top-bar {
	background: rgba(245, 247, 250, 0.96);
	backdrop-filter: blur(10px);
	z-index: 10;
	flex-shrink: 0;
}

.top-bar-inner {
	height: 100rpx;
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0 28rpx;
}

.top-title-wrap {
	display: flex;
	align-items: center;
	gap: 14rpx;
}

.top-logo {
	width: 56rpx;
	height: 56rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #6E85FF, #4C6FFF);
	color: #ffffff;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 28rpx;
}

.top-title {
	font-size: 34rpx;
	font-weight: 600;
	color: #1D2129;
}

.anchor-tag {
	display: flex;
	align-items: center;
	gap: 8rpx;
	background: #ffffff;
	border: 2rpx solid #E3E6EA;
	border-radius: 32rpx;
	padding: 10rpx 22rpx;
	max-width: 420rpx;
}

.anchor-clock {
	font-size: 22rpx;
}

.anchor-time {
	font-size: 22rpx;
	color: #4E5969;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

/* 返回首页入口(顶部操作栏右侧) */
.home-btn {
	display: flex;
	align-items: center;
	gap: 8rpx;
	background: #ffffff;
	border: 2rpx solid #E3E6EA;
	border-radius: 32rpx;
	padding: 10rpx 22rpx;
	flex-shrink: 0;
}

.home-btn:active {
	background: #F2F3F5;
}

.home-icon {
	font-size: 24rpx;
}

.home-text {
	font-size: 24rpx;
	color: #4E5969;
}

/* 消息流:flex 子项占满剩余高度,height:0 保证 scroll-view 正确收缩 */
.chat-scroll {
	flex: 1;
	height: 0;
	width: 100%;
}

.welcome {
	padding: 120rpx 48rpx 60rpx;
	display: flex;
	flex-direction: column;
	align-items: center;
}

.welcome-icon {
	width: 108rpx;
	height: 108rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #6E85FF, #4C6FFF);
	color: #ffffff;
	font-size: 52rpx;
	display: flex;
	align-items: center;
	justify-content: center;
	box-shadow: 0 12rpx 32rpx rgba(76, 111, 255, 0.35);
	margin-bottom: 32rpx;
}

.welcome-title {
	font-size: 38rpx;
	font-weight: 600;
	color: #1D2129;
	margin-bottom: 14rpx;
}

.welcome-desc {
	font-size: 25rpx;
	color: #86909C;
	text-align: center;
	line-height: 1.6;
	margin-bottom: 24rpx;
}

/* 当前下钻交付模式提示 */
.mode-tip {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin-bottom: 40rpx;
	padding: 10rpx 24rpx;
	background: #F0F5FF;
	border-radius: 32rpx;
}

.mode-tip-label {
	font-size: 22rpx;
	color: #86909C;
}

.mode-tip-value {
	font-size: 22rpx;
	color: #4C6FFF;
	font-weight: 500;
}

.demo-cards {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 20rpx;
}

.demo-card {
	display: flex;
	align-items: center;
	gap: 22rpx;
	background: #ffffff;
	border-radius: 20rpx;
	padding: 28rpx 30rpx;
	box-shadow: 0 4rpx 16rpx rgba(31, 45, 61, 0.05);
	transition: transform 0.12s ease;
}

.demo-card:active {
	transform: scale(0.98);
}

.demo-card-icon {
	font-size: 40rpx;
	flex-shrink: 0;
}

.demo-card-texts {
	display: flex;
	flex-direction: column;
	gap: 6rpx;
	min-width: 0;
}

.demo-card-label {
	font-size: 28rpx;
	font-weight: 500;
	color: #1D2129;
}

.demo-card-sub {
	font-size: 22rpx;
	color: #86909C;
}

.message-list {
	padding: 24rpx 28rpx 24rpx;
}

.chat-bottom-sentinel {
	height: 8rpx;
}

/* 底部输入区 */
.input-bar {
	display: flex;
	align-items: center;
	gap: 18rpx;
	padding: 18rpx 28rpx;
	padding-bottom: calc(18rpx + constant(safe-area-inset-bottom));
	padding-bottom: calc(18rpx + env(safe-area-inset-bottom));
	background: rgba(255, 255, 255, 0.96);
	backdrop-filter: blur(10px);
	border-top: 1rpx solid #EBEEF2;
	flex-shrink: 0;
	z-index: 10;
}

.chat-input {
	flex: 1;
	height: 76rpx;
	background: #F2F3F5;
	border-radius: 40rpx;
	padding: 0 32rpx;
	font-size: 27rpx;
	color: #1D2129;
}

.input-placeholder {
	color: #A8AEB8;
}

.send-btn {
	height: 76rpx;
	padding: 0 36rpx;
	border-radius: 40rpx;
	background: linear-gradient(135deg, #4C6FFF, #3B5BE8);
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	transition: opacity 0.15s ease;
}

.send-btn.disabled {
	opacity: 0.45;
}

.send-text {
	color: #ffffff;
	font-size: 27rpx;
	font-weight: 500;
}
</style>
