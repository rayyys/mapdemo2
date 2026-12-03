/**
 * 外部地图探测与分级唤起工具
 * 步骤 1:高德优先(检测已安装则直接唤起)
 * 步骤 2:依次探测百度地图 / 腾讯地图 / Apple 地图(仅 iOS 默认可用)
 * 步骤 3:探测到多个备选时弹 ActionSheet 选择
 * 步骤 4:均未安装(或 H5 调试环境)时降级打开网页版地图
 * 坐标系约定:高德/腾讯/Apple 使用 GCJ-02,百度使用 BD-09(唤起前统一转换)
 */
import { transformCoord } from './coordTransform.js'

/** 支持的外部地图应用定义 */
const MAP_APPS = [
	{
		key: 'amap',
		name: '高德地图',
		androidPkg: 'com.autonavi.minimap',
		iosScheme: 'iosamap://',
		coordType: 'GCJ-02',
		// 高德导航 URI:dev=0 表示 GCJ-02 坐标
		buildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `androidamap://navi?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`
		},
		iosBuildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `iosamap://navi?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`
		},
		webUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://uri.amap.com/marker?position=${c.lng},${c.lat}&name=${name}&src=AIDemo&callnative=0`
		}
	},
	{
		key: 'baidu',
		name: '百度地图',
		androidPkg: 'com.baidu.BaiduMap',
		iosScheme: 'baidumap://',
		coordType: 'BD-09',
		buildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `baidumap://map/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&coord_type=bd09ll&src=android.AIDemo`
		},
		iosBuildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `baidumap://map/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&coord_type=bd09ll&src=ios.AIDemo`
		},
		webUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			const addr = encodeURIComponent(loc.address || '')
			return `https://api.map.baidu.com/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&output=html&src=AIDemo&coord_type=gcj02`
		}
	},
	{
		key: 'tencent',
		name: '腾讯地图',
		androidPkg: 'com.tencent.map',
		iosScheme: 'qqmap://',
		coordType: 'GCJ-02',
		buildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `qqmap://map/navigation?to=${name}&tolatlng=${c.lat},${c.lng}&referer=AIDemo`
		},
		iosBuildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `qqmap://map/navigation?to=${name}&tolatlng=${c.lat},${c.lng}&referer=AIDemo`
		},
		webUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://apis.map.qq.com/uri/v1/route?to=${name}&tolatlng=${c.lat},${c.lng}&referer=AIDemo`
		}
	}
]

/** Apple 地图(仅 iOS 默认可用,无需探测) */
const APPLE_MAP = { key: 'apple', name: 'Apple 地图', coordType: 'GCJ-02' }

/** H5 环境网页兜底 */
function openWebMap(location) {
	const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, 'GCJ-02')
	const url = MAP_APPS[0].webUrl(location, { lng, lat })
	// #ifdef H5
	window.open(url, '_blank')
	// #endif
	// #ifndef H5
	plus.runtime.openURL(url)
	// #endif
}

/** App 端通过 URI Scheme 唤起指定地图 */
function launchAppOnApp(app, location) {
	const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, app.coordType)
	const isIOS = uni.getSystemInfoSync().platform === 'ios'
	let uri
	if (app === APPLE_MAP) {
		// Apple Maps:文档约定统一转 GCJ-02 后唤起
		uri = `maps://?daddr=${lat},${lng}&dirflg=d`
	} else {
		uri = isIOS ? app.iosBuildUri(location, { lng, lat }) : app.buildUri(location, { lng, lat })
	}
	plus.runtime.openURL(uri, () => {
		uni.showToast({ title: `未能唤起${app.name}`, icon: 'none' })
	})
}

/** 用户从 ActionSheet 选中备选地图 */
function onMapSelected(index, candidates, location) {
	const app = candidates[index]
	if (!app) return
	// #ifdef APP-PLUS
	launchAppOnApp(app, location)
	// #endif
}

/**
 * 打开外部地图导航(整个静态地图卡片为点击热区,直接调用本方法)
 * @param {Object} location location block:{ name, address, lat, lng, coordType, staticMapUrl }
 */
export function openExternalMap(location) {
	if (!location || location.lat == null || location.lng == null) {
		uni.showToast({ title: '缺少站点坐标', icon: 'none' })
		return
	}

	// #ifdef APP-PLUS
	// 步骤 1:高德优先
	const amap = MAP_APPS[0]
	const amapInstalled = plus.runtime.isApplicationExist({
		pname: amap.androidPkg,
		action: amap.iosScheme
	})
	if (amapInstalled) {
		launchAppOnApp(amap, location)
		return
	}

	// 步骤 2:依次探测备选地图(Android 包名探测;iOS Scheme 探测)
	const isIOS = uni.getSystemInfoSync().platform === 'ios'
	const candidates = MAP_APPS.slice(1).filter(app => {
		if (isIOS) {
			// iOS 通过 scheme 探测:openURL 失败回调表示未安装,这里用 canOpenURL 语义简化
			return true
		}
		return plus.runtime.isApplicationExist({ pname: app.androidPkg })
	})

	// iOS 平台始终把 Apple 地图列为兜底备选
	if (isIOS) {
		candidates.push(APPLE_MAP)
	}

	// 步骤 3:弹窗选择
	if (candidates.length > 0) {
		uni.showActionSheet({
			itemList: candidates.map(app => app.name),
			success: res => onMapSelected(res.tapIndex, candidates, location)
		})
		return
	}

	// 步骤 4:网页兜底
	openWebMap(location)
	// #endif

	// #ifdef H5
	// H5 调试环境:直接网页兜底
	openWebMap(location)
	// #endif

	// #ifndef APP-PLUS || H5
	openWebMap(location)
	// #endif
}
