# local-team-board · 团队看板

dsh-go 原生插件：把本会话的 `agentTeam` 投影画成一张可读的团队看板，并给模型一个一键拆任务的入口。

## 看到的入口

- 输入框上方胶囊「拆任务」：把一段强提示词写进输入框（不会自动发送），让 AI 按 Agent Teams 流程拆任务、组队、收尾。
- 输入框上方状态条：`团队N人 · 任务done/total`，点按打开看板。
- 面板「团队看板」：出现在 对话详情 → 插件 / 全部功能 / 聊天页「插件」胶囊。内容：成员数、任务数、完成/阻塞、进度、成员相位、任务负责人/依赖/写范围，空任务时给 CTA。
- 面板动作：让 AI 拆任务（写提示词）、复制清单（Markdown）、刷新。

## 数据来源与边界

- 只读 `ctx.sessionProjections.snapshot(session, ['agentTeam'])` 的 wire view：`{ members, tasks, failure }`。
- 投影不含 mailbox 消息和实时运行状态，所以本看板不显示消息；成员相位只分 provisioning/active/failed，不是 running/inactive。
- 不直接调用团队工具：插件运行在引擎里，但不能代替会话模型发起工具调用；所有「操作」只写输入框或复制文本。

## 自查

```sh
npm run check:contract -- --budget panel
npm run test:contract
# kit 配置与纯测试边界见 ../README.md
```

## 安装 / 卸载

```sh
dsh plugin --profile web add $DSH_HOME/dsh-go/plugins/local-team-board
dsh plugin --profile web remove local-team-board
```

装上后 App 侧需要重新进入对话（或重启引擎）才会出现插槽；引擎内 `lib/` 改动也按 dsh-go 插件规则需重启引擎。
