/**
 * 图表下钻状态机 —— 同步版(一次性内联交付)
 *
 * 与异步版 useChartDrillDown.js 的唯一差别在「新数据从哪来」:
 * 后端在单段 Markdown 里已把每一层数据全部给到,chart block 自带 details 数组,
 * 因此本版本在 setup 阶段就把明细 reduce 成本地查找表,drillDown 全程同步返回。
 *
 * 相比异步版删掉的东西:
 * - cacheMap:明细已在内存,不存在「同一分支重复请求」这回事
 * - loading 防连点锁:同步压栈没有 await 窗口,连点不会交错
 *   (loading 仍以恒 false 的 ref 导出,纯为与异步版保持同一契约,让 DrillChartCard 模板零分叉)
 * - try/catch/finally:没有可抛出的异步副作用;数据残缺改为「降级为叶子」同步处理
 * - getChartDrillDownDetail 依赖与 anchorTime 拼键(anchorTime 已退化为数据签名,不参与查找)
 *
 * 必须保留的东西(这些是层级栈自身的不变量,与传输方式无关):
 * - drillStack 层级栈 + 面包屑 slice 截断 / goBack 出栈
 * - hasChildren 叶子拦截与返回值语义(调用方据此决定反馈)
 * - 数据残缺兜底:hasChildren 为真但本地查不到明细块 → 降级为只高亮不压栈
 *
 * @see src/utils/markdownParser.js  normalizeBlocks / hoistDrillDetails(details 字段的来源)
 * @see drilldown_inline_md_sample.md 单段 Markdown 的协议样例
 */
import { ref, shallowRef } from 'vue'

/**
 * @param {Object} chartBlock 第 0 层汇总 chart block,需携带 details 数组
 * @param {() => string} [getAnchorTime] 与异步版保持同一签名,本版本不参与查找故不消费
 */
export function useChartDrillDownInline(chartBlock, getAnchorTime) {
	/** 层级栈: [{ level, title, parentId, data }] */
	const drillStack = ref([
		{ level: 0, title: chartBlock.title, parentId: null, data: chartBlock }
	])
	/** 本地明细查找表: `${parentId}_${level}` -> 明细 chart block */
	const detailMap = new Map()
	/** 恒为 false 的占位锁,仅为与异步版 API 对齐(模板 loading-mask 因此永不出现) */
	const loading = ref(false)
	/** 当前层级选中项(叶子点击高亮/数值提示) */
	const selectedItem = shallowRef(null)

	/** 当前层级视图数据 */
	function currentLevel() {
		return drillStack.value[drillStack.value.length - 1]
	}

	/** 建立本地查找表:一次性内联没有"渐进加载"的概念,构造完成即全量就绪 */
	function buildDetailMap() {
		const details = Array.isArray(chartBlock.details) ? chartBlock.details : []
		details.forEach(detail => {
			if (!detail || !detail.parentId) return
			const level = detail.level ?? chartBlock.level + 1
			detailMap.set(`${detail.parentId}_${level}`, detail)
		})
	}
	buildDetailMap()

	/**
	 * 下钻:同步从本地查找表取明细,命中即压栈
	 * @param {Object} clickedItem 被点击的业务数据对象(series[0].data[index])
	 * @returns {boolean} 是否发生了层级压栈
	 */
	function drillDown(clickedItem) {
		// 叶子节点拦截:仅更新选中高亮与数值提示
		if (!clickedItem || !clickedItem.hasChildren) {
			selectedItem.value = clickedItem || null
			return false
		}
		const current = currentLevel()
		const targetLevel = current.level + 1
		const detail = detailMap.get(`${clickedItem.id}_${targetLevel}`)

		// 数据残缺兜底:后端声称有下级却没给明细块 → 降级为叶子,不把 undefined 压进栈
		// (异步版此处是 catch + toast;内联版没有网络失败态,只有协议本身不自洽)
		if (!detail) {
			console.warn('[drillDown] 预置明细缺失,降级为叶子:', clickedItem.id, 'level', targetLevel)
			selectedItem.value = clickedItem
			return false
		}

		drillStack.value.push({
			level: detail.level ?? targetLevel,
			title: detail.title,
			parentId: clickedItem.id,
			data: detail
		})
		selectedItem.value = null
		return true
	}

	/**
	 * 面包屑跳转:截断层级栈至 index + 1,即时恢复对应层级
	 * @param {number} index 目标层级在栈中的下标
	 */
	function jumpToLevel(index) {
		if (index < 0 || index >= drillStack.value.length - 1) return
		drillStack.value = drillStack.value.slice(0, index + 1)
		selectedItem.value = null
	}

	/** 快捷返回上一级 */
	function goBack() {
		if (drillStack.value.length > 1) {
			drillStack.value.pop()
			selectedItem.value = null
		}
	}

	/** 预置明细条数(便于调试核对:内联模式下应等于后端给的明细块数) */
	const preloadedCount = detailMap.size

	return { drillStack, loading, selectedItem, drillDown, jumpToLevel, goBack, preloadedCount }
}
