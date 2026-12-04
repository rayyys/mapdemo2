---
kind: external_dependency
name: uni-app 跨端框架与编译链
slug: uni-app
category: external_dependency
category_hints:
    - vendor_identity
    - framework_behavior
scope:
    - '**'
---


关键行为约束：
- `@dcloudio` 编译器要求 Node ≥22.12，当前 Node 20.19 仅触发警告不影响运行，打包 App 时建议升级 Node。
- `manifest.json` 已配置 iOS `urlschemewhitelist`(iosamap/baidumap/qqmap/maps)与 Android `queries` 应用可见性声明。