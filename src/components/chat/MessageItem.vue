<!--
  单条消息容器
  - user 消息:右侧气泡
  - assistant 消息:左侧头像 + 内容区
    - thinking:思考态动效("正在思考与查询数据...")
    - blocks 按 type 顺序分发渲染,流式完成前仅展示 markdown,完成后平滑淡入其余区块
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
				<!-- 思考态 -->
				<view v-if="message.status === 'thinking'" class="thinking-wrap">
					<view class="dot bounce-1"></view>
					<view class="dot bounce-2"></view>
					<view class="dot bounce-3"></view>
					<text class="thinking-text">正在思考与查询数据...</text>
				</view>

				<!-- 混排内容区:按 blocks 顺序渲染 -->
				<view v-else class="blocks-wrap">
					<template v-for="(block, index) in message.blocks" :key="index">
						<transition name="block-fade">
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
						</transition>
					</template>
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

const emit = defineEmits(['chip-select', 'chart-ask', 'chart-activate'])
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

/* 区块淡入动画 */
.block-fade-enter-active {
	transition: opacity 0.4s ease, transform 0.4s ease;
}

.block-fade-enter-from {
	opacity: 0;
	transform: translateY(20rpx);
}
</style>
