/**
 * 图表下钻状态机
 * - 层级栈 drillStack:第 0 层为汇总数据,点击 hasChildren 节点逐级压栈
 * - 前端缓存 cacheMap:以 `${parentId}_${targetLevel}_${anchorTime}` 为键,重复下钻秒回
 * - 防连点锁 loading:请求期间锁定点击并展示局部 Loading 遮罩
 * - 叶子节点拦截:hasChildren=false 时仅更新选中高亮,不发起请求
 */
import { ref, shallowRef } from 'vue'
import { getChartDrillDownDetail } from '../services/agentService.js'

/**
 * @param {Object} chartBlock 第 0 层汇总 chart block
 * @param {() => string} getAnchorTime 获取全局时间锚点
 */
export function useChartDrillDown(chartBlock, getAnchorTime) {
	/** 层级栈: [{ level, title, parentId, data }] */
	const drillStack = ref([
		{ level: 0, title: chartBlock.title, parentId: null, data: chartBlock }
	])
	/** 明细缓存 */
	const cacheMap = new Map()
	/** 防连点锁 */
	const loading = ref(false)
	/** 当前层级选中项(叶子点击高亮/数值提示) */
	const selectedItem = shallowRef(null)

	/** 当前层级视图数据 */
	function currentLevel() {
		return drillStack.value[drillStack.value.length - 1]
	}

	/**
	 * 下钻:校验 hasChildren,查询缓存或明细接口,成功后压栈
	 * @param {Object} clickedItem 被点击的业务数据对象(series[0].data[index])
	 */
	async function drillDown(clickedItem) {
		// 防连点:请求期间锁定
		if (loading.value) return false
		// 叶子节点拦截:仅更新选中高亮与数值提示,不发起下钻
		if (!clickedItem || !clickedItem.hasChildren) {
			selectedItem.value = clickedItem || null
			return false
		}
		const current = currentLevel()
		const targetLevel = current.level + 1
		const anchorTime = getAnchorTime()
		const cacheKey = `${clickedItem.id}_${targetLevel}_${anchorTime}`

		loading.value = true
		try {
			let detail = cacheMap.get(cacheKey)
			if (!detail) {
				detail = await getChartDrillDownDetail({
					chartId: chartBlock.chartId,
					parentId: clickedItem.id,
					targetLevel,
					anchorTime
				})
				cacheMap.set(cacheKey, detail)
			}
			drillStack.value.push({
				level: detail.level ?? targetLevel,
				title: detail.title,
				parentId: clickedItem.id,
				data: detail
			})
			selectedItem.value = null
			return true
		} catch (e) {
			console.error('下钻明细加载失败:', e)
			uni.showToast({ title: '明细加载失败,请重试', icon: 'none' })
			return false
		} finally {
			loading.value = false
		}
	}

	/**
	 * 面包屑跳转:截断层级栈至 index + 1,即时恢复对应层级(命中缓存)
	 * @param {number} index 目标层级在栈中的下标
	 */
	function jumpToLevel(index) {
		if (loading.value) return
		if (index < 0 || index >= drillStack.value.length - 1) return
		drillStack.value = drillStack.value.slice(0, index + 1)
		selectedItem.value = null
	}

	/** 快捷返回上一级 */
	function goBack() {
		if (loading.value) return
		if (drillStack.value.length > 1) {
			drillStack.value.pop()
			selectedItem.value = null
		}
	}

	return { drillStack, loading, selectedItem, drillDown, jumpToLevel, goBack }
}
