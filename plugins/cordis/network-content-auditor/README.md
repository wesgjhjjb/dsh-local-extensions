# 网络内容核验

首版 Cordis bundle 将本地 MCP stdio 工具注册为对话工具 `audit_network_content`。支持提供粘贴文案/字幕/转录，选择 `quick` 或 `traceable` 以及 `viewer`、`learner`、`creator` 输出。

## 能力边界

- 文案解析、条目计数和规则核验在本地运行。
- 传入视频 URL 仅作为来源元数据，不会自动下载或转录。视频文件需先经 DSH 媒体转录工具产生文本，再送入该工具；本 MCP 工具不伪称读过视频。
- `traceable` 返回权威参考链接入口，不代表本次执行了联网检索或打开验证来源。
- Host 当前 Profile 的插件安装工具未在本次会话中暴露；bundle 文件已备好，安装尚未执行。

## 使用

通过 DSH Plugin Manager 安装此目录 bundle 后，对话中调用 `audit_network_content`，参数：`text`（必填）、`mode`（quick/traceable）、`audience`（viewer/learner/creator）、`source`（可选）。

## 开发检查

```sh
node --test tests/audit.test.js
node server.js
```
