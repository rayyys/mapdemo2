<!--
  回答框内嵌静态地图预览卡片
  - 禁止使用原生 <map>:完全由 view + image 构建,规避层级穿透、手势冲突与滚动卡顿
  - 上半区:静态地图预览(16:9),优先用协议中的 staticMapUrl;为空或加载失败时回退本地底图
    上半区整块为单一点击热区,点击走「查看位置」(与下方按钮同一条 openExternalMap 链路);
    「怎么走」仍由下半区显式按钮区分,所以两者不矛盾
  - 定位大头针只在本地图里没有钉时叠加:后端出图带 marker 由 markerInImage 告知,
    本地兜底图本身就是官方静态地图的真实出图样例(中心自带红色大头针),所以两条路径都不需要 CSS 针
  - 下半区:站点名称 / 地址 + 两个操作按钮(查看位置 / 去导航)
  - 两个按钮各自唤起外部地图:查看位置走各家标注点页,去导航走各家路线规划页(停在选择路线页)
-->
<template>
	<view class="map-card">
		<!-- 地图预览区:整块为单一点击热区,点击走「查看位置」 -->
		<view
			class="map-preview"
			hover-class="map-preview-active"
			@click="handleOpen('view')"
		>
			<image
				class="map-img"
				:src="mapSrc"
				mode="aspectFill"
				@error="onImgError"
			/>
			<!-- 定位大头针 Marker:仅当后端声明图里没有 marker 时叠加 -->
			<view v-if="showOverlayMarker" class="marker-wrap">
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

/**
 * 本地兜底底图
 * 这张图是高德静态地图 WebServiceAPI 的真实出图样例(600*300 scale=2, 224KB),
 * 中心已带官方红色大头针 —— 换图时若换成没有 marker 的底图,
 * 必须同步把下面的 LOCAL_FALLBACK_HAS_MARKER 改成 false,否则定位点会消失。
 * 文件名带 -v2 是强制缓存失效:静态图响应不带 Cache-Control,浏览器按启发式直接用
 * 本地副本,只换内容不换 URL 会让老客户端拿着「无钉旧图 + 已关闭的 CSS 针」
 * 显示出一个没有任何标记的地图(v1 为腾讯出图)。
 */
const LOCAL_FALLBACK = '/static/images/map-preview-sample-v2.png'
const LOCAL_FALLBACK_HAS_MARKER = true

/** 协议图加载失败标记(staticMapUrl 指向出图接口时,key 权限不足会返回 JSON 而非图片) */
const imgFailed = ref(false)

/** 优先协议中的 staticMapUrl,为空或加载失败时回退本地底图 */
const mapSrc = computed(() => {
	if (!imgFailed.value && props.location.staticMapUrl) {
		return props.location.staticMapUrl
	}
	return LOCAL_FALLBACK
})

/**
 * 是否叠加 CSS 大头针 —— 判据是「当前这张底图里有没有钉」,而不是「有没有 URL」
 * 回退到本地底图时图里已经有官方针,再叠一枚就会出现两枚针;
 * 站点名悬浮标签不受此开关影响:它属于卡片排版,不是地图数据。
 */
const showOverlayMarker = computed(() => {
	if (imgFailed.value || !props.location.staticMapUrl) return !LOCAL_FALLBACK_HAS_MARKER
	return !props.location.markerInImage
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
	cursor: pointer;
}

/* 热区按压反馈:hover-class 在 uni-app 各端均由运行时加类 */
.map-preview-active {
	opacity: 0.82;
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
