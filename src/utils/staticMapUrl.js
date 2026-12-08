/**
 * 静态地图 URL 构造器
 * ---------------------------------------------------------------------------
 * 定位说明:正式环境里这张图由**后端 Agent 调用地图官方 WebServiceAPI 生成**并放进
 * location block 的 staticMapUrl 字段,前端只负责显示,不参与出图、不持有 key。
 * 本文件存在的意义只有两个:
 *   1) Mock 阶段复用同一套 URL 规则,让「协议里有图 / 协议里没图」两条分支在 Demo
 *      里都能真实走通,而不是永远只显示本地兜底位图;
 *   2) 明确记录后端下发这张图时的来源与参数口径,便于联调对表。
 *
 * 坐标系:高德/腾讯吃 GCJ-02(与 Mock 的 coordType 一致,无需转换);百度吃 BD-09,
 * 传入 loc 时统一走 transformCoord 转换,避免坐标直接落到错误坐标系而不报错。
 *
 * 权限提醒:静态地图属于 WebServiceAPI,与 URI Scheme 调起是**两种不同的 key 权限**。
 * 两种常见的非图片响应(都是 JSON,body 里带 status,不会抛异常):
 *   `{"status":199}` 未开启 WebServiceAPI 功能;`{"status":121}` 当日调用量达上限。
 * 此时 <image> 触发 @error,前端自动回退本地兜底底图,不影响可用性。
 * 实测补充:`size=600*300&scale=2` 带 markers 出图约 1.17MB(PNG),已接近卡片
 * 在 3x 屏上的实际像素需求,再往下缩会糊;若要省流量优先降 scale 而不是降 size。
 */
import { transformCoord } from './coordTransform.js'

/**
 * 支持的出图服务商
 * 每项声明 coordType(该家静态图要求的坐标系)与 build(loc, c, opt)
 * 百度静态图另有 ak 与 markerPositions 口径,本次未收录;新增时按同一签名补齐
 */
const PROVIDERS = {
	/**
	 * 腾讯位置服务 静态地图 v2
	 * size 用 `宽*高`(最大 1024*1024),scale=2 取 Retina 清晰度,
	 * markers 形如 `size:mid|color:red|lat,lng`,整段需转义
	 */
	tencent: {
		coordType: 'GCJ-02',
		build(loc, c, opt) {
			const marker = encodeURIComponent(`size:mid|color:red|${c.lat},${c.lng}`)
			return (
				`https://apis.map.qq.com/ws/staticmap/v2/?center=${c.lat},${c.lng}` +
				`&zoom=${opt.zoom}&size=${opt.width}*${opt.height}&scale=${opt.scale}&markers=${marker}&key=${opt.key}`
			)
		}
	},
	/**
	 * 高德 静态地图 v3
	 * location 是 `lng,lat` 顺序(与腾讯的 `lat,lng` 相反,最易写错),
	 * markers 形如 `mid,,A:lng,lat`,size 同样为 `宽*高`
	 */
	amap: {
		coordType: 'GCJ-02',
		build(loc, c, opt) {
			const marker = encodeURIComponent(`mid,,A:${c.lng},${c.lat}`)
			return (
				`https://restapi.amap.com/v3/staticmap?location=${c.lng},${c.lat}` +
				`&zoom=${opt.zoom}&size=${opt.width}*${opt.height}&scale=${opt.scale}&markers=${marker}&key=${opt.key}`
			)
		}
	}
}

/**
 * 构造静态地图 URL
 * @param {Object} loc location block(需含 lng/lat,coordType 缺省按 GCJ-02)
 * @param {Object} opt { provider, key, zoom, width, height, scale }
 * @returns {string} 服务商或 key 缺失时返回空串,交由卡片走本地兜底
 */
export function buildStaticMapUrl(loc, opt = {}) {
	const { key = '', zoom = 14, width = 600, height = 300, scale = 2 } = opt
	const provider = PROVIDERS[opt.provider || 'tencent']
	const build = provider && provider.build
	if (!build || !key || !loc || loc.lng == null || loc.lat == null) return ''
	const c = transformCoord(loc.lng, loc.lat, loc.coordType || 'GCJ-02', provider.coordType)
	return build(loc, c, { key, zoom, width, height, scale })
}
