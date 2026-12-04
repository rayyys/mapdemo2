/**
 * App 端视图层 → 逻辑层点击信箱
 *
 * 背景:renderjs 的 $ownerInstance.callMethod 在生产包中会被逻辑层静默丢弃——
 * 逻辑层 onWxsInvokeCallMethod 依赖 node.__vueParentComponent 解析组件实例,
 * 而该标记由 Vue 仅在 dev 构建(__DEV__ || __FEATURE_PROD_DEVTOOLS__)写入宿主元素,
 * 且 script setup 的方法不经 instance.proxy 暴露(defineExpose 只写入 instance.exposed)。
 * 故改用两侧共享的原生存储 plus.storage 传信:
 * renderjs 写入实例专属 key,逻辑层由本模块统一轮询消费。
 *
 * 注意:KEY_PREFIX 必须与 EChartWrapper.vue 中 renderjs 侧的写入前缀保持一致。
 */

/** 信箱 key 前缀(renderjs 侧按同一前缀 + 组件 uid 写入) */
const KEY_PREFIX = 'uni-echart-click-'
/** 轮询间隔(ms),即点击到派发的最大额外延迟 */
const POLL_INTERVAL = 150

/** key -> 点击回调 */
const handlers = new Map()
/** 全局唯一轮询定时器(多图表实例共享) */
let timer = null

/** 读取并消费单个信箱:先清空再回调,避免回调异常导致重复派发 */
function consume(key) {
	let raw = ''
	try {
		raw = uni.getStorageSync(key) || ''
	} catch (e) {
		return
	}
	if (!raw) return
	try {
		uni.removeStorageSync(key)
	} catch (e) {
		// 忽略:残留会在下次轮询被消费
	}
	let payload = null
	try {
		payload = JSON.parse(raw)
	} catch (e) {
		return
	}
	const handler = handlers.get(key)
	if (handler) handler(payload)
}

/** 轮询全部已注册信箱 */
function flush() {
	handlers.forEach((_, key) => consume(key))
}

/**
 * 订阅实例点击信箱
 * @param {string} uid 组件实例 uid(与 renderjs 侧 data-owner-uid 一致)
 * @param {(payload: Object) => void} handler 点击回调
 */
export function subscribeClickMailbox(uid, handler) {
	const key = KEY_PREFIX + uid
	// 清理上次运行残留,避免消费到历史点击
	try {
		uni.removeStorageSync(key)
	} catch (e) {
		// 忽略
	}
	handlers.set(key, handler)
	if (!timer) {
		timer = setInterval(flush, POLL_INTERVAL)
	}
}

/**
 * 取消订阅(最后一个订阅者退出时停止轮询)
 * @param {string} uid 组件实例 uid
 */
export function unsubscribeClickMailbox(uid) {
	handlers.delete(KEY_PREFIX + uid)
	if (handlers.size === 0 && timer) {
		clearInterval(timer)
		timer = null
	}
}
