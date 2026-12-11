/**
 * 地图开发者凭据统一读取口
 * ---------------------------------------------------------------------------
 * 为什么单独一个文件:AMAP_KEY / TENCENT_KEY 属于「Web服务」凭据,不该下发到客户端,
 * 更不该硬编码进源码。此前它们直接写在 mapLauncher.js 里并随 git 历史推到了公开远程,
 * 现已迁出:真值只放在项目根的 .env.local(被 .gitignore 的 `*.local` 覆盖),
 * 仓库内仅保留 .env.example 空占位。历史里的旧 key 必须去控制台作废/轮换,
 * 仅删除文件内容不等于撤销泄露。
 *
 * 读取方式说明:
 * - Vite 只对 `import.meta.env.VITE_XXX` 这种完整字面量做构建期静态替换,
 *   因此这里不能写成 `import.meta.env['VITE_' + name]`,也不能运行时再拼。
 * - envDir 在 vite.config.js 里显式指向项目根,避免 uni 插件把 root 改成 src 后读不到。
 * - HBuilderX 直接运行(非 CLI)不走 Vite 的 env 加载,那种方式下这两个常量会是空串。
 *
 * 空值时的行为是刻意设计的降级,不是静默失败:
 * - AMAP_KEY 为空 → buildStaticMapUrl 返回空串 → 地图卡片走本地兜底底图,演示链路仍完整;
 * - TENCENT_KEY 为空 → 唤起腾讯地图前 toast 提示需配置(见 mapLauncher.js),不做无效跳转。
 * 所以 clone 后不配 key 也能跑起来,只是拿不到真实静态图与腾讯那条分支。
 *
 * 接真实后端后,静态底图由后端出图并下发 URL,前端不再持有任何 key,本文件应整体删除。
 */

/** 高德 Web服务 key:仅用于静态地图出图(唤起高德 App 的 URI Scheme 不需要 key) */
export const AMAP_KEY = import.meta.env.VITE_AMAP_KEY || ''

/**
 * 腾讯位置服务 key:静态地图出图 + 腾讯 URI 调起的 referer 参数
 * (实测填应用名会「跳转成功但不定位」,必须是 lbs.qq.com 申请的开发者 key)
 */
export const TENCENT_KEY = import.meta.env.VITE_TENCENT_KEY || ''
