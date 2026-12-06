# 术语

- 扫描快照（scan）：一次只读发现与分析的不可变结果。
- 对象（object）：物理来源及其逻辑作用域引用；存在不代表已启用、读入或调用。
- 问题单（issue）：带规则版本、对象指纹、证据、影响与验收建议的发现。
- 覆盖（coverage）：实际读取的根、缺失来源、跳过项与错误。
- 处理状态（disposition）：open / accepted / ignored / expected，仅记录用户对建议的处理，不修改规则事实。
- 处方（prescription）：建议与验证计划，本期不执行动态修复。
- 操作契约（operation contract）：供工具、HTTP、命令与面板共用的操作名称、参数 schema 和校验规则。
- 宿主适配器（host adapter）：把 Cordis 的工具、路由、命令和生命周期连接到插件核心的 `index.js`。
- 运行副本（runtime copy）：由 `build.mjs` 从根目录源码生成到 `runtime/visual/` 的宿主加载文件。
