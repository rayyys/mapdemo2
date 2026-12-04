<!--
  回答框内嵌静态地图预览卡片
  - 禁止使用原生 <map>:完全由 view + image 构建,规避层级穿透、手势冲突与滚动卡顿
  - 上半区:静态地图预览(16:9),staticMapUrl 为空或加载失败时回退本地路网底图 + CSS 定位大头针
  - 下半区:站点名称 / 地址 + "去导航"引导
  - 整卡为单一点击热区,点击唤起外部地图(mapLauncher 探测已安装应用后弹选择列表)
-->
<template>
	<view class="map-card" :class="{ pressed: pressing }" @click="handleOpen" @touchstart="pressing = true" @touchend="pressing = false">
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
		<!-- 站点信息与引导栏 -->
		<view class="map-info">
			<view class="info-left">
				<view class="site-name">{{ location.name }}</view>
				<view class="site-addr">{{ location.address }}</view>
			</view>
			<view class="info-right">
				<view class="nav-icon-box">
					<text class="nav-icon">➤</text>
				</view>
				<view class="nav-label-wrap">
					<text class="nav-label">去导航</text>
					<text class="nav-arrow">›</text>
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

/** 按压反馈 */
const pressing = ref(false)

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

/** 整卡点击:唤起外部地图(探测已安装地图 → ActionSheet 选择 → 系统选择器/网页兜底) */
function handleOpen() {
	openExternalMap(props.location)
}
</script>

<style lang="scss" scoped>
.map-card {
	background: #ffffff;
	border-radius: 20rpx;
	overflow: hidden;
	margin: 16rpx 0;
	box-shadow: 0 4rpx 16rpx rgba(31, 45, 61, 0.08);
	transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.map-card.pressed {
	transform: scale(0.985);
	box-shadow: 0 2rpx 8rpx rgba(31, 45, 61, 0.12);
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

.info-right {
	display: flex;
	align-items: center;
	gap: 14rpx;
	flex-shrink: 0;
}

.nav-icon-box {
	width: 64rpx;
	height: 64rpx;
	border-radius: 50%;
	background: linear-gradient(135deg, #4C6FFF, #2E4FD8);
	display: flex;
	align-items: center;
	justify-content: center;
}

.nav-icon {
	color: #ffffff;
	font-size: 28rpx;
	transform: rotate(90deg) translateY(-2rpx);
}

.nav-label-wrap {
	display: flex;
	align-items: center;
	gap: 4rpx;
}

.nav-label {
	font-size: 26rpx;
	color: #4C6FFF;
	font-weight: 500;
}

.nav-arrow {
	font-size: 28rpx;
	color: #A9C4FF;
}
</style>
