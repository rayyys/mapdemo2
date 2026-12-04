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
    preprocessorOptions: {
      scss: {
        // uni-app 编译链仍以旧版 JS API 调用 Dart Sass, 压掉其弃用告警
        // (真正的 Sass 语法错误仍会正常报错; Dart Sass 2.0 移除旧 API 后可移除此项)
        silenceDeprecations: ['legacy-js-api'],
      },
    },
  },
})
