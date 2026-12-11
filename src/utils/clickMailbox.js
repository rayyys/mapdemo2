/**
 * App 端视图层 → 逻辑层点击信箱
 *
 * 背景:renderjs 的 $ownerInstance.callMethod 在 App 端不可依赖,原因是两处**串联**断点
 * (与 EChartWrapper.vue 文件头同一口径,改说法请两处同步):
 *   ① 视图层侧:本版本逻辑层从不向视图层下发 ".vOwnerId" 属性,视图层仅凭它写
 *      el.__ownerId,而 __ownerId 是 $ownerInstance ownerId 的唯一来源 → ownerId 恒空,调用被丢弃。
 *   ② 逻辑层侧:onWxsInvokeCallMethod 靠 node.__vueParentComponent 解析组件实例,而该标记
 *      由 Vue 仅在 dev 构建(__DEV__ || __FEATURE_PROD_DEVTOOLS__)写入宿主元素,
 *      且 script setup 的方法不经 instance.proxy 暴露(defineExpose 只写入 instance.exposed)。
 * ①可由 renderjs 侧 fixOwnerBridge 绕过,②在发行包里补不上——所以即便修好①,
 * 生产依旧只能走信箱。本项目因此把 plus.storage 定为唯一主通道,callMethod 降为 dev 兜底:
 * renderjs 写入实例专属 key,逻辑层由本模块统一轮询消费。
 *
 * 注意:KEY_PREFIX 必须与 EChartWrapper.vue 中 renderjs 侧的写入前缀保持一致。
 */

/** 信箱 key 前缀(renderjs 侧按同一前缀 + 组件 uid 写入) */
const KEY_PREFIX = 'uni-echart-click-'
/**
 * 计数信箱 key:renderjs 写完点击载荷后同步自增此 key。
 * 逻辑层每轮先读它一次,未变化就不逐个读实例信箱——
 * getStorageSync/removeStorageSync 是同步原生 IPC,活跃窗口 3 实例 × 70ms 轮询
 * 从 ~43 次/秒降到 ~14 次/秒。
 */
const SEQ_KEY = KEY_PREFIX + 'seq'
/** 轮询间隔(ms),即点击到派发的最大额外延迟 */
const POLL_INTERVAL = 70

/** key -> 点击回调 */
const handlers = new Map()
/** 全局唯一轮询定时器(多图表实例共享) */
let timer = null
/** 上一轮读到的计数信箱值 */
let lastSeq = ''

/** 读取计数信箱;读失败返回空串以触发退回全量轮询 */
function readSeq() {
	try {
		return uni.getStorageSync(SEQ_KEY) || ''
	} catch (e) {
		return ''
	}
}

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

/** 轮询:计数未变则跳过本轮,变了才消费全部已注册信箱 */
function flush() {
	const seq = readSeq()
	// seq 为空串说明计数通道不可用(存储读写异常),退回逐个轮询——
	// 宁可多几次同步读也不能静默漏掉点击
	if (seq === '' || seq !== lastSeq) {
		lastSeq = seq
		handlers.forEach((_, key) => consume(key))
	}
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
