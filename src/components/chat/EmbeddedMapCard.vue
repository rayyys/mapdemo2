<!--
  回答框内嵌静态地图预览卡片
  - 禁止使用原生 <map>:完全由 view + image 构建,规避层级穿透、手势冲突与滚动卡顿
  - 上半区:静态地图预览(16:9),staticMapUrl 为空或加载失败时回退本地路网底图 + CSS 定位大头针
  - 下半区:站点名称 / 地址 + 两个操作按钮(查看位置 / 去导航)
  - 两个按钮各自唤起外部地图:查看位置走各家标注点页,去导航走各家路线规划页(停在选择路线页)
-->
<template>
	<view class="map-card">
		<!-- 地图预览区 -->
		<view class="map-preview">
			<image
				class="map-img"
				:src="mapSrc"
				mode="aspectFill"
				@error="onImgError"
			/>
			<!-- 定位大头针 Marker -->
			<view class="marker-wrap">
				<view class="marker-pin">
					<view class="marker-dot"></view>
				</view>
				<view class="marker-shadow"></view>
			</view>
			<!-- 站点名称悬浮标签 -->
			<view class="site-tag">
				<text class="site-tag-text">{{ location.name }}</text>
			</view>
		</view>
		<!-- 站点信息与操作栏:两个按钮各自触发不同唤起模式 -->
		<view class="map-info">
			<view class="info-left">
				<view class="site-name">{{ location.name }}</view>
				<view class="site-addr">{{ location.address }}</view>
			</view>
			<view class="info-actions">
				<view class="act-btn act-btn-ghost" @click="handleOpen('view')">
					<text class="act-text">查看位置</text>
				</view>
				<view class="act-btn act-btn-primary" @click="handleOpen('navi')">
					<text class="act-icon">➤</text>
					<text class="act-text">去导航</text>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { openExternalMap } from '../../utils/mapLauncher.js'

const props = defineProps({
	/** location block 数据 */
	location: { type: Object, required: true }
})

/** 本地静态路网底图(离线 Demo 兜底) */
const LOCAL_FALLBACK = '/static/images/map-preview-placeholder.png'

/** 图片加载失败标记 */
const imgFailed = ref(false)

/** 优先协议中的 staticMapUrl,为空或加载失败时回退本地底图 */
const mapSrc = computed(() => {
	if (!imgFailed.value && props.location.staticMapUrl) {
		return props.location.staticMapUrl
	}
	return LOCAL_FALLBACK
})

function onImgError() {
	imgFailed.value = true
}

/** 按钮点击:mode = 'view' 查看位置(各家标注点) / 'navi' 导航(各家路线规划页) */
function handleOpen(mode) {
	openExternalMap(props.location, mode)
}
</script>

<style lang="scss" scoped>
.map-card {
	background: #ffffff;
	border-radius: 20rpx;
	overflow: hidden;
	margin: 16rpx 0;
	box-shadow: 0 4rpx 16rpx rgba(31, 45, 61, 0.08);
}

.map-preview {
	position: relative;
	width: 100%;
	/* 固定宽高比 16:9 */
	height: 0;
	padding-bottom: 56.25%;
	overflow: hidden;
}

.map-img {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
}

/* CSS 定位大头针 */
.marker-wrap {
	position: absolute;
	left: 50%;
	top: 46%;
	transform: translate(-50%, -100%);
	display: flex;
	flex-direction: column;
	align-items: center;
	z-index: 2;
}

.marker-pin {
	width: 44rpx;
	height: 44rpx;
	background: #F53F3F;
	border: 6rpx solid #ffffff;
	border-radius: 50% 50% 50% 0;
	transform: rotate(-45deg);
	box-shadow: 0 4rpx 10rpx rgba(245, 63, 63, 0.35);
	display: flex;
	align-items: center;
	justify-content: center;
}

.marker-dot {
	width: 12rpx;
	height: 12rpx;
	background: #ffffff;
	border-radius: 50%;
}

.marker-shadow {
	width: 28rpx;
	height: 8rpx;
	background: rgba(0, 0, 0, 0.18);
	border-radius: 50%;
	margin-top: 4rpx;
}

.site-tag {
	position: absolute;
	left: 50%;
	top: 46%;
	transform: translate(8rpx, 8rpx);
	background: rgba(29, 33, 41, 0.82);
	border-radius: 10rpx;
	padding: 8rpx 18rpx;
	max-width: 60%;
	z-index: 2;
}

.site-tag-text {
	color: #ffffff;
	font-size: 22rpx;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.map-info {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 22rpx 24rpx;
}

.info-left {
	flex: 1;
	min-width: 0;
	margin-right: 20rpx;
}

.site-name {
	font-size: 28rpx;
	font-weight: 600;
	color: #1D2129;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.site-addr {
	margin-top: 6rpx;
	font-size: 23rpx;
	color: #86909C;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.info-actions {
	display: flex;
	align-items: center;
	gap: 12rpx;
	flex-shrink: 0;
}

.act-btn {
	display: flex;
	align-items: center;
	height: 60rpx;
	padding: 0 22rpx;
	border-radius: 30rpx;
	transition: transform 0.12s ease, opacity 0.12s ease;
}

.act-btn:active {
	transform: scale(0.96);
	opacity: 0.88;
}

.act-btn-ghost {
	background: #F2F3F5;
}

.act-btn-ghost .act-text {
	color: #4E5969;
}

.act-btn-primary {
	background: linear-gradient(135deg, #4C6FFF, #2E4FD8);
}

.act-btn-primary .act-text {
	color: #ffffff;
}

.act-icon {
	color: #ffffff;
	font-size: 22rpx;
	margin-right: 6rpx;
	transform: rotate(90deg);
}

.act-text {
	font-size: 24rpx;
	font-weight: 500;
}
</style>
