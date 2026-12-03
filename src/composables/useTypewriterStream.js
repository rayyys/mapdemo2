/**
 * 本地流式打字机控制器
 * 模拟真实大模型逐字输出:对 Markdown 文本按 2~4 字符分片定时追加,
 * 文本流式完成后通过回调触发同一条消息中 chart/location/actions 区块的平滑渲染。
 */
import { ref } from 'vue'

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
		let index = 0
		typingTimer.value = setInterval(() => {
			// 每帧随机追加 2~4 个字符,模拟真实流式节奏
			index = Math.min(fullText.length, index + 2 + Math.floor(Math.random() * 3))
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
