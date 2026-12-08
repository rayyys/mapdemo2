/**
 * 外部地图探测与唤起工具
 * 步骤 1:探测全部已安装地图(Android 用包名,iOS 用 URL Scheme 真实探测)
 * 步骤 2:弹 ActionSheet,列表 = 已安装地图 + 平台兜底项
 *        iOS 兜底项为 Apple 地图;Android 兜底项为「用系统地图打开」(geo: URI,仅定位)
 * 步骤 3:唤起失败(或 H5 调试环境)时降级打开网页版地图
 * 两种唤起模式:
 *   - view 查看位置:各家标注点页面,仅在地图上定位该点
 *   - navi 导航:各家路线规划页面(停在选择路线页,由用户确认后再开始导航)
 * 坐标系约定:高德/腾讯/Apple 使用 GCJ-02,百度使用 BD-09(唤起前统一转换)
 */
import { transformCoord } from './coordTransform.js'

/**
 * 腾讯地图开发者 key(使用腾讯地图前必须填写)
 * 腾讯 URI 调起的 referer 要求是 lbs.qq.com 申请的开发者 key,填应用名会唤起但不定位
 * 导出原因:静态地图 Mock 也复用同一个 key,避免同一凭据在多个文件里各写一份
 * 实测现状:该 key 已开通 WebServiceAPI 能真出图,但静态图日配额只有 1 次,
 * 第二次起返回 status 121,因此 Demo 实际大多走本地兜底底图
 */
export const TENCENT_KEY = 'B4SBZ-3B463-T5Z3L-R4A4H-MAD6T-RIFYB'

/**
 * 高德 Web服务 key(仅用于静态地图出图;唤起高德 App 的 URI 不需要 key)
 * 必须是「服务平台 = Web服务」的 key:实测另一个绑给 JS API 的 key 调 restapi
 * 会返回 infocode 10009 USERKEY_PLAT_NOMATCH,而本 key 连续六次出图全部成功
 * 与腾讯同一参数(`600*300&scale=2`)相比体积降 5.2 倍(224KB vs 1.17MB)
 * 正式接入后端后该 key 与 TENCENT_KEY 都应从前端包中删除(web 服务凭据不该下发到客户端)
 */
export const AMAP_KEY = '88d2f0c048fe181c6227529318a6cd40'

/** 唤起模式:查看位置 / 导航(路线规划) */
const MODE_VIEW = 'view'
const MODE_NAVI = 'navi'

/** 支持的外部地图应用定义 */
const MAP_APPS = [
	{
		key: 'amap',
		name: '高德地图',
		androidPkg: 'com.autonavi.minimap',
		iosScheme: 'iosamap://',
		coordType: 'GCJ-02',
		// 查看位置:高德地图标注点(viewMap);dev=0 表示坐标已是 GCJ-02
		buildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `androidamap://viewMap?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`
		},
		iosBuildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `iosamap://viewMap?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`
		},
		// 导航:路线规划页面(停在选择路线页,不直接开始导航);t=0 驾车,起点留空取当前位置
		// Android 官方文档示例为 amapuri://route/plan/,老协议 androidamap://route 作为回退
		buildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `amapuri://route/plan/?sourceApplication=AIDemo&sid=&slat=&slon=&sname=&did=&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`
		},
		buildFallbackUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `androidamap://route?sourceApplication=AIDemo&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`
		},
		iosBuildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `iosamap://path?sourceApplication=AIDemo&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`
		},
		webUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://uri.amap.com/marker?position=${c.lng},${c.lat}&name=${name}&src=AIDemo&callnative=0`
		},
		webNaviUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://uri.amap.com/navigation?to=${c.lng},${c.lat},${name}&mode=car&policy=0&src=AIDemo&callnative=0`
		}
	},
	{
		key: 'baidu',
		name: '百度地图',
		androidPkg: 'com.baidu.BaiduMap',
		iosScheme: 'baidumap://',
		coordType: 'BD-09',
		// 查看位置:自定义打点(marker),title 必填,content 选填
		buildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			const addr = encodeURIComponent(loc.address || '')
			return `baidumap://map/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&coord_type=bd09ll&src=android.AIDemo`
		},
		iosBuildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			const addr = encodeURIComponent(loc.address || '')
			return `baidumap://map/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&coord_type=bd09ll&src=ios.AIDemo`
		},
		// 导航:路线规划页面(direction),mode=driving 驾车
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
		},
		webNaviUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://api.map.baidu.com/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&output=html&src=AIDemo&coord_type=gcj02`
		}
	},
	{
		key: 'tencent',
		name: '腾讯地图',
		androidPkg: 'com.tencent.map',
		iosScheme: 'qqmap://',
		coordType: 'GCJ-02',
		// 查看位置:地点标注(marker);marker 内 key:value 用分号分隔,值内分号冒号已编码
		buildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			const addr = encodeURIComponent(loc.address || '')
			return `qqmap://map/marker?marker=coord:${c.lat},${c.lng};title:${name};addr:${addr}&referer=${TENCENT_KEY}`
		},
		iosBuildViewUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			const addr = encodeURIComponent(loc.address || '')
			return `qqmap://map/marker?marker=coord:${c.lat},${c.lng};title:${name};addr:${addr}&referer=${TENCENT_KEY}`
		},
		// 导航:路线规划页面(routeplan);终点坐标参数名必须是 tocoord(旧代码的 tol atlng 不被识别)
		buildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `qqmap://map/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`
		},
		iosBuildUri(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `qqmap://map/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`
		},
		webUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://apis.map.qq.com/uri/v1/marker?marker=coord:${c.lat},${c.lng};title:${name}&referer=${TENCENT_KEY}`
		},
		webNaviUrl(loc, c) {
			const name = encodeURIComponent(loc.name || '')
			return `https://apis.map.qq.com/uri/v1/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`
		}
	}
]

/** Apple 地图(仅 iOS 默认可用,无需探测) */
const APPLE_MAP = { key: 'apple', name: 'Apple 地图', coordType: 'GCJ-02' }

/** Android 兜底项文案:用 geo: URI 交给系统地图打开该点(geo: 只能定位,不支持导航) */
const OTHER_MAPS_LABEL = '用系统地图打开'

/** 平台判断(系统信息不可用时按 Android 处理) */
function isIOSPlatform() {
	try {
		return uni.getSystemInfoSync().platform === 'ios'
	} catch (e) {
		return false
	}
}

/** 网页版兜底(按模式选标注点或路线规划页) */
function openWebMap(location, mode) {
	const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, 'GCJ-02')
	const amap = MAP_APPS[0]
	const url = mode === MODE_VIEW
		? amap.webUrl(location, { lng, lat })
		: amap.webNaviUrl(location, { lng, lat })
	// #ifdef H5
	window.open(url, '_blank')
	// #endif
	// #ifdef APP-PLUS
	plus.runtime.openURL(url)
	// #endif
	// #ifndef H5 || APP-PLUS
	// 小程序既无 window.open 也无 plus,旧写法 #ifndef H5 会把 plus 带进小程序包并在运行期报错
	uni.showToast({ title: '当前端不支持跳转外部地图', icon: 'none' })
	// #endif
}

/** App 端通过 URI Scheme 唤起指定地图 */
function launchAppOnApp(app, location, mode) {
	// 腾讯 URI 调起的 referer 必须是开发者 key,未配置时唤起后不会定位,直接提示避免无效跳转
	if (app.key === 'tencent' && !TENCENT_KEY) {
		uni.showToast({ title: '腾讯地图需配置开发者 key', icon: 'none' })
		return
	}
	const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, app.coordType)
	const isIOS = isIOSPlatform()
	const isView = mode === MODE_VIEW
	let uri
	let fallbackUri = ''
	if (app === APPLE_MAP) {
		// Apple 地图:查看位置用 ll + q 标注,导航用 daddr 进入路线
		uri = isView
			? `maps://?ll=${lat},${lng}&q=${encodeURIComponent(location.name || '')}`
			: `maps://?daddr=${lat},${lng}&dirflg=d`
	} else if (isView) {
		uri = isIOS ? app.iosBuildViewUri(location, { lng, lat }) : app.buildViewUri(location, { lng, lat })
	} else {
		uri = isIOS ? app.iosBuildUri(location, { lng, lat }) : app.buildUri(location, { lng, lat })
		// 新协议唤起失败时回退老协议(仅 Android 高德路线规划需要)
		if (!isIOS && app.buildFallbackUri) {
			fallbackUri = app.buildFallbackUri(location, { lng, lat })
		}
	}
	plus.runtime.openURL(uri, () => {
		if (fallbackUri) {
			plus.runtime.openURL(fallbackUri, () => {
				uni.showToast({ title: `未能唤起${app.name}`, icon: 'none' })
			})
			return
		}
		uni.showToast({ title: `未能唤起${app.name}`, icon: 'none' })
	})
}

/**
 * Android 兜底:用 geo: URI 交给系统地图打开该点
 * 先尝试原生 Intent 让系统列出候选(部分 ROM 只有单一候选时会直接打开,故文案不承诺选择器),
 * 桥接不可用时回退 openURL;geo: 只能定位,不保证进入导航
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
	plus.runtime.openURL(geoUri, () => openWebMap(location, MODE_VIEW))
}

/** 用户从 ActionSheet 选中某项:前 N 项为已安装地图,末项为平台兜底 */
function onMapSelected(index, installed, location, mode) {
	const app = installed[index]
	if (app) {
		// #ifdef APP-PLUS
		launchAppOnApp(app, location, mode)
		// #endif
		return
	}
	// 末项兜底:iOS 用 Apple 地图,Android 交给系统地图
	// #ifdef APP-PLUS
	if (isIOSPlatform()) {
		launchAppOnApp(APPLE_MAP, location, mode)
	} else {
		openSystemChooser(location)
	}
	// #endif
}

/**
 * 打开外部地图
 * @param {Object} location location block:{ name, address, lat, lng, coordType, staticMapUrl }
 * @param {String} mode 'view' 查看位置(标注点) | 'navi' 导航(路线规划页),默认 navi
 */
export function openExternalMap(location, mode = MODE_NAVI) {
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

	// 步骤 2:弹列表,末项为平台兜底(iOS:Apple 地图 / Android:用系统地图打开)
	const itemList = installed.map(app => app.name)
	itemList.push(isIOS ? APPLE_MAP.name : OTHER_MAPS_LABEL)
	uni.showActionSheet({
		itemList,
		success: res => onMapSelected(res.tapIndex, installed, location, mode)
	})
	// #endif

	// #ifdef H5
	// H5 调试环境:直接网页兜底
	openWebMap(location, mode)
	// #endif

	// #ifndef APP-PLUS || H5
	openWebMap(location, mode)
	// #endif
}
