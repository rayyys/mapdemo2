<!--
  单条消息容器
  - user 消息:右侧气泡
  - assistant 消息:左侧头像 + 内容区
    - thinking:思考态动效("正在思考与查询数据...")
    - blocks 按 type 顺序分发渲染,流式完成前仅展示 markdown,完成后平滑淡入其余区块
    （App 端不包 transition: vue transition 的 CSS 钩子依赖 el.classList/requestAnimationFrame,
     App 逻辑层无 DOM 环境会抛 TypeError/ReferenceError,故仅 H5/小程序启用进场动画）
-->
<template>
	<view class="message-item" :id="'msg-' + message.id">
		<!-- 用户消息:右侧气泡 -->
		<view v-if="message.role === 'user'" class="user-row">
			<view class="user-bubble">
				<text class="user-text">{{ message.text }}</text>
			</view>
		</view>

		<!-- 助手消息 -->
		<view v-else class="assistant-row">
			<view class="avatar">
				<text class="avatar-icon">✦</text>
			</view>
			<view class="assistant-body">
				<!-- 思考态(含停止思考按钮) -->
				<view v-if="message.status === 'thinking'" class="thinking-area">
					<view class="thinking-wrap">
						<view class="dot bounce-1"></view>
						<view class="dot bounce-2"></view>
						<view class="dot bounce-3"></view>
						<text class="thinking-text">正在思考与查询数据...</text>
					</view>
					<view class="stop-btn" @click="emit('stop')">
						<view class="stop-square"></view>
						<text class="stop-btn-text">停止思考</text>
					</view>
				</view>
				
				<!-- 内容区:按 blocks 顺序渲染;手动停止时追加提示 -->
				<view v-else class="assistant-content">
					<view class="blocks-wrap" v-if="message.blocks && message.blocks.length">
						<template v-for="(block, index) in message.blocks" :key="index">
							<!-- #ifndef APP-PLUS -->
							<transition name="block-fade">
							<!-- #endif -->
							<view v-if="block.visible" class="block-host">
								<MarkdownBlock v-if="block.type === 'markdown'" :content="block.content" />

								<DrillChartCard
									v-else-if="block.type === 'chart'"
									:chart="block"
									:anchor-time="message.anchorTime"
									:active="!!block.active"
									@activate="emit('chart-activate', index)"
									@ask="prompt => emit('chart-ask', prompt)"
								/>

								<EmbeddedMapCard v-else-if="block.type === 'location'" :location="block" />

								<ActionChips
									v-else-if="block.type === 'actions'"
									:items="block.items"
									@select="item => emit('chip-select', item)"
								/>
							</view>
							<!-- #ifndef APP-PLUS -->
							</transition>
							<!-- #endif -->
						</template>
					</view>

					<!-- 手动停止提示 -->
					<view v-if="message.status === 'stopped'" class="stopped-tip">
						<view class="stopped-square"></view>
						<text class="stopped-text">思考已手动停止</text>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup>
import MarkdownBlock from './MarkdownBlock.vue'
import DrillChartCard from '../chart/DrillChartCard.vue'
import EmbeddedMapCard from './EmbeddedMapCard.vue'
import ActionChips from './ActionChips.vue'

defineProps({
	/** 消息对象:由页面层组装(status/blocks 等约定见页面逻辑) */
	message: { type: Object, required: true }
})

const emit = defineEmits(['chip-select', 'chart-ask', 'chart-activate', 'stop'])
</script>

<style lang="scss" scoped>
.message-item {
	margin-bottom: 36rpx;
}

/* 用户消息 */
.user-row {
	display: flex;
	justify-content: flex-end;
}

.user-bubble {
	max-width: 78%;
	background: linear-gradient(135deg, #4C6FFF, #3B5BE8);
	border-radius: 24rpx 24rpx 8rpx 24rpx;
	padding: 20rpx 28rpx;
}

.user-text {
	color: #ffffff;
	font-size: 28rpx;
	line-height: 1.6;
	word-break: break-all;
}

/* 助手消息 */
.assistant-row {
	display: flex;
	align-items: flex-start;
	gap: 16rpx;
}

.avatar {
	width: 64rpx;
	height: 64rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #6E85FF, #4C6FFF);
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	box-shadow: 0 4rpx 12rpx rgba(76, 111, 255, 0.3);
}

.avatar-icon {
	color: #ffffff;
	font-size: 32rpx;
}

.assistant-body {
	flex: 1;
	min-width: 0;
}

/* 思考态动效 */
.thinking-wrap {
	display: flex;
	align-items: center;
	gap: 10rpx;
	padding: 24rpx 0;
}

.dot {
	width: 12rpx;
	height: 12rpx;
	border-radius: 50%;
	background: #4C6FFF;
	animation: dot-bounce 1s infinite ease-in-out;
}

.bounce-2 {
	animation-delay: 0.15s;
}

.bounce-3 {
	animation-delay: 0.3s;
}

@keyframes dot-bounce {
	0%,
	100% {
		transform: translateY(0);
		opacity: 0.4;
	}
	50% {
		transform: translateY(-8rpx);
		opacity: 1;
	}
}

.thinking-text {
	margin-left: 8rpx;
	font-size: 25rpx;
	color: #86909C;
}

/* 思考区容器(动效 + 停止按钮) */
.thinking-area {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
}

/* 灰色停止思考按钮 */
.stop-btn {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin-top: 12rpx;
	padding: 14rpx 30rpx;
	border-radius: 36rpx;
	background: #E5E6EB;
	transition: background 0.15s ease, transform 0.12s ease;
}

.stop-btn:active {
	background: #D5D8DE;
	transform: scale(0.96);
}

/* CSS 绘制的方形停止图标(不依赖 emoji 渲染) */
.stop-square {
	width: 18rpx;
	height: 18rpx;
	background: #86909C;
	border-radius: 4rpx;
}

.stop-btn-text {
	font-size: 24rpx;
	color: #4E5969;
}

/* 内容区容器 */
.assistant-content {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
}

/* 手动停止提示条 */
.stopped-tip {
	display: flex;
	align-items: center;
	gap: 12rpx;
	margin-top: 4rpx;
	padding: 14rpx 26rpx;
	background: #F2F3F5;
	border-radius: 16rpx;
}

.stopped-square {
	width: 16rpx;
	height: 16rpx;
	background: #C9CDD4;
	border-radius: 4rpx;
}

.stopped-text {
	font-size: 24rpx;
	color: #86909C;
}

/* 区块淡入动画 */
.block-fade-enter-active {
	transition: opacity 0.4s ease, transform 0.4s ease;
}

.block-fade-enter-from {
	opacity: 0;
	transform: translateY(20rpx);
}
</style>
