/**
 * 本地流式打字机控制器
 * 模拟真实大模型逐字输出:对 Markdown 文本按自适应步长分片定时追加,
 * 文本流式完成后通过回调触发同一条消息中 chart/location/actions 区块的平滑渲染。
 */
import { ref } from 'vue'

/**
 * 打字机总帧数预算
 * 每帧会触发一次整篇 Markdown 重解析 + mp-html 节点重建,帧数恒定即渲染次数有上界;
 * 固定字数步长下总时长随文本长度线性增长(O(n²)),固定帧数则降为 O(n)。
 * 预算 70 帧对应原先 2~4 字/帧在 200 字左右文本下的实际帧数,短文本观感不变。
 */
const TARGET_FRAMES = 70

/** 延迟工具 */
export function sleep(ms) {
	return new Promise(resolve => setTimeout(resolve, ms))
}

export function useTypewriterStream() {
	/** 打字机定时器句柄 */
	const typingTimer = ref(null)
	/** 是否正在流式输出 */
	const isTyping = ref(false)

	/**
	 * 启动打字机
	 * @param {string} fullText 完整 Markdown 文本
	 * @param {Object} options
	 * @param {number} options.interval 每帧间隔(默认 30ms)
	 * @param {(partial: string) => void} options.onChunk 每帧回调,返回当前已输出文本
	 * @param {() => void} options.onDone 输出完成回调
	 */
	function typeMarkdown(fullText, { interval = 30, onChunk, onDone } = {}) {
		stopTyping()
		if (!fullText) {
			onDone && onDone()
			return
		}
		isTyping.value = true
		// 步长由文本总长反推:≤ 约 210 字时 base=2,每帧追加 2~4 字(与原行为一致);
		// 更长的文本自动加大步长,把总帧数(即重解析次数)钉在 TARGET_FRAMES 附近
		const base = Math.max(2, Math.ceil(fullText.length / TARGET_FRAMES) - 1)
		let index = 0
		typingTimer.value = setInterval(() => {
			// base + 0~2 的随机量保留逐字输出的不均匀感
			index = Math.min(fullText.length, index + base + Math.floor(Math.random() * 3))
			onChunk && onChunk(fullText.slice(0, index))
			if (index >= fullText.length) {
				stopTyping()
				onDone && onDone()
			}
		}, interval)
	}

	/** 停止打字机(页面卸载或用户中断时调用) */
	function stopTyping() {
		if (typingTimer.value) {
			clearInterval(typingTimer.value)
			typingTimer.value = null
		}
		isTyping.value = false
	}

	return { isTyping, typeMarkdown, stopTyping }
}
