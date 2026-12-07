# Scout AI Search

Scout 是一个面向 DeepSeek Harness 的可分享 AI 搜索浏览器插件，把多来源检索入口、引用收藏、研究笔记和导出放进一个独立工作区。

## 功能

- 在 Harness 侧栏打开 Scout 研究工作区
- Web / News / Academic / Video 来源入口
- 搜索历史与本地持久化
- 原始链接、来源类型和收藏状态
- 研究笔记与 TXT 导出
- 响应式布局
- 无额外账号、密钥或 Host 权限

## 安装

1. 将本目录放入 DSH 插件目录，或在「设置 → 插件」中添加本地目录。
2. 启用 scout-ai-search bundle。
3. 重启 Harness，侧栏会出现「Scout 搜索」。

## 包结构

- client.js：Web UI 和 Slot 挂载
- host/index.js：标准 Host 入口，当前保持无权限
- cordis.patch.yml：bundle 插入声明
- dsh.plugin.json：插件清单与版本约束

## 设计边界

Scout v0.1 使用浏览器原生打开来源站点，不在插件内代理外部网页，也不保存账号、Cookie 或搜索结果正文。未来接入模型摘要时，应新增显式 Host/MCP 能力并保持来源可回溯。

## License

MIT
