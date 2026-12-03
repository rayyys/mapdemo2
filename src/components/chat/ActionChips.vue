<!--
  快捷追问 / 演示建议胶囊按钮组
  - actions block 渲染器,点击胶囊即以对应 prompt 发起新一轮对话
-->
<template>
	<view class="chips-wrap">
		<view
			v-for="(item, index) in items"
			:key="index"
			class="chip"
			@click="emit('select', item)"
		>
			<text class="chip-text">{{ item.label }}</text>
		</view>
	</view>
</template>

<script setup>
defineProps({
	/** actions block 的 items 数组:[{ label, prompt }] */
	items: { type: Array, default: () => [] }
})

const emit = defineEmits(['select'])
</script>

<style lang="scss" scoped>
.chips-wrap {
	display: flex;
	flex-wrap: wrap;
	gap: 16rpx;
	margin: 16rpx 0;
}

.chip {
	padding: 14rpx 28rpx;
	background: #F0F5FF;
	border: 2rpx solid #C9D8FF;
	border-radius: 40rpx;
	transition: background 0.15s ease;
}

.chip:active {
	background: #DCE5FF;
}

.chip-text {
	font-size: 25rpx;
	color: #4C6FFF;
}
</style>
