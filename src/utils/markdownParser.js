/**
 * Markdown 混合解析工具(兼容层)
 * 预留能力:当真实后端仅返回单段 Markdown 字符串时,
 * 优先提取约定好的自定义代码块 ```chart-json ... ``` 转为 chart block,
 * 其余文本保留为 markdown block,确保渲染层零改动。
 */

/** 提取 ```chart-json 代码块的正则 */
const CHART_JSON_RE = /```chart-json\s*([\s\S]*?)```/g

/**
 * 将单段 Markdown 解析为有序 blocks 数组
 * @param {string} markdownText 后端返回的单段 Markdown
 * @returns {Array<{type: string}>} blocks 数组
 */
export function extractBlocksFromMarkdown(markdownText) {
	if (!markdownText || typeof markdownText !== 'string') {
		return []
	}
	const blocks = []
	let lastIndex = 0
	let match

	CHART_JSON_RE.lastIndex = 0
	while ((match = CHART_JSON_RE.exec(markdownText)) !== null) {
		// 代码块之前的普通文本
		const textBefore = markdownText.slice(lastIndex, match.index).trim()
		if (textBefore) {
			blocks.push({ type: 'markdown', content: textBefore })
		}
		// 尝试解析 chart-json 为 chart block
		try {
			const chartBlock = JSON.parse(match[1].trim())
			if (chartBlock && chartBlock.chartType) {
				blocks.push({ type: 'chart', ...chartBlock })
			} else {
				throw new Error('invalid chart block')
			}
		} catch (e) {
			// 解析失败时降级为 markdown 展示原文,避免内容丢失
			blocks.push({ type: 'markdown', content: '```chart-json\n' + match[1].trim() + '\n```' })
		}
		lastIndex = match.index + match[0].length
	}

	// 尾部剩余文本
	const restText = markdownText.slice(lastIndex).trim()
	if (restText) {
		blocks.push({ type: 'markdown', content: restText })
	}

	return blocks
}

/**
 * 统一预处理入口:标准协议 blocks 直接透传;单段字符串走兼容解析
 * @param {Array|string} payload Agent 响应的 blocks 字段
 */
export function normalizeBlocks(payload) {
	if (Array.isArray(payload)) {
		return payload
	}
	if (typeof payload === 'string') {
		return extractBlocksFromMarkdown(payload)
	}
	return []
}
