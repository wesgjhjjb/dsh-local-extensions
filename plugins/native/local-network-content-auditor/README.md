# local-network-content-auditor

dsh-go 原生面板，用于审计用户粘贴的网络安全视频文案、字幕或转录文本，检查条目数量、OSI 分类和常见技术表述，并生成可复制报告。

## 能力边界

- 审计逻辑在本地运行，仅在用户点按“开始审计”后处理输入。
- URL 只做识别和提示，不抓取网页、不下载视频、不读取音轨，也不启动 MCP 或外部进程。
- 先使用其他转录工具获得文本，再粘贴到此面板；插件不会声称读取过视频。
- 结果按会话保存在内存中，关闭面板或重启引擎后清空。

## 开发检查

```sh
node --check lib/index.js
node --test test/audit.test.js
node /root/.dsh/skills/dsh-go-plugin/kit/bin/check.mjs . --load --app 1.0.19 --lang zh
```

## License

MIT，见 `LICENSE`。
