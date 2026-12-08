import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { UniEcharts } from 'uni-echarts/vite'
// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    uni(),
    UniEcharts(),
  ],
  optimizeDeps: {
    exclude: [
      'uni-echarts',
    ],
  },
  css: {
    // 浏览器基线写在 package.json 的 browserslist 字段(iOS >= 14.5 / Chrome >= 88)。
    // 实测:同样的内容放在根目录 .browserslistrc 里,browserslist CLI 能读到,但 uni 构建链
    // 的 autoprefixer 不读它(产物里没有 -webkit-backdrop-filter),换到 package.json 才生效。
    preprocessorOptions: {
      scss: {
        // uni-app 编译链仍以旧版 JS API 调用 Dart Sass, 压掉其弃用告警
        // (真正的 Sass 语法错误仍会正常报错; Dart Sass 2.0 移除旧 API 后可移除此项)
        silenceDeprecations: ['legacy-js-api'],
      },
    },
  },
})
