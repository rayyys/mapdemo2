/**
 * 外部地图探测与分级唤起工具
 * 步骤 1:探测全部已安装地图(Android 用包名,iOS 用 URL Scheme 真实探测)
 * 步骤 2:弹 ActionSheet,列表 = 已安装地图(点击直达各家导航) + 平台兜底项
 *        iOS 兜底项为 Apple 地图;Android 兜底项为「其他地图应用」,走 geo: Intent 唤起系统级选择器
 * 步骤 3:唤起失败(或 H5 调试环境)时降级打开网页版地图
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

/** Android 兜底项文案:交给系统级 geo: Intent 选择器 */
const OTHER_MAPS_LABEL = '其他地图应用'

/** 平台判断(系统信息不可用时按 Android 处理) */
function isIOSPlatform() {
	try {
		return uni.getSystemInfoSync().platform === 'ios'
	} catch (e) {
		return false
	}
}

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
	const isIOS = isIOSPlatform()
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

/**
 * Android 系统级地图选择器:用 geo: Intent 让系统列出所有可处理地理意图的应用
 * (覆盖未枚举的地图 app);仅定位到该点,不保证进入导航
 * 坐标统一转 GCJ-02(国内地图应用通常自行纠偏,各家行为需真机实测)
 */
function openSystemChooser(location) {
	const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, 'GCJ-02')
	const label = encodeURIComponent(location.name || '')
	const geoUri = `geo:0,0?q=${lat},${lng}${label ? `(${label})` : ''}`
	try {
		const Intent = plus.android.importClass('android.content.Intent')
		const Uri = plus.android.importClass('android.net.Uri')
		const intent = new Intent(Intent.ACTION_VIEW, Uri.parse(geoUri))
		plus.android.runtimeMainActivity().startActivity(Intent.createChooser(intent, '选择地图应用'))
		return
	} catch (e) {
		console.error('系统地图选择器唤起失败,回退 openURL:', e)
	}
	// 回退:直接交给系统处理 geo: 链接,无应用可处理时降级网页版
	plus.runtime.openURL(geoUri, () => openWebMap(location))
}

/** 用户从 ActionSheet 选中某项:前 N 项为已安装地图,末项为平台兜底 */
function onMapSelected(index, installed, location) {
	const app = installed[index]
	if (app) {
		// #ifdef APP-PLUS
		launchAppOnApp(app, location)
		// #endif
		return
	}
	// 末项兜底:iOS 用 Apple 地图,Android 交给系统级选择器
	// #ifdef APP-PLUS
	if (isIOSPlatform()) {
		launchAppOnApp(APPLE_MAP, location)
	} else {
		openSystemChooser(location)
	}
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
	// 步骤 1:探测全部已安装地图(Android 用包名,iOS 用 scheme 真实探测)
	const isIOS = isIOSPlatform()
	let installed = MAP_APPS.filter(app => plus.runtime.isApplicationExist(
		isIOS ? { action: app.iosScheme } : { pname: app.androidPkg }
	))
	if (isIOS && installed.length === 0) {
		// iOS 探测依赖 manifest 的 urlschemewhitelist;白名单未生效时会全部返回 false,
		// 此时保守列出全部候选,避免丢失可用地图(点击未安装项会有 toast 提示)
		installed = MAP_APPS.slice()
	}

	// 步骤 2:弹列表,末项为平台兜底(iOS:Apple 地图 / Android:系统级选择器)
	const itemList = installed.map(app => app.name)
	itemList.push(isIOS ? APPLE_MAP.name : OTHER_MAPS_LABEL)
	uni.showActionSheet({
		itemList,
		success: res => onMapSelected(res.tapIndex, installed, location)
	})
	// #endif

	// #ifdef H5
	// H5 调试环境:直接网页兜底
	openWebMap(location)
	// #endif

	// #ifndef APP-PLUS || H5
	openWebMap(location)
	// #endif
}
