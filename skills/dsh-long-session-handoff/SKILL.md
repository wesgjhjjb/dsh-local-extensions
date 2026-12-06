---
name: dsh-long-session-handoff
description: "DSH 会话变长、交接给新 Session、切换 Agent 或需要保留任务状态时使用，生成可复查的交接材料。"
---

# 长会话交接

## 范围

在上下文压力或会话边界前把任务状态写到可重新读取的位置。更广泛的压缩、历史检索和证据保全沿用 dsh-context-stewardship。

如果目标 Host 已安装 @local/session-guard，它会在 conversation.input.dock 读取 @deepseek-ai/dsh-session-stats 提供的 sessionStats.steps 与 @deepseek-ai/dsh-token-meter 提供的 contextPressure 公共投影。提醒条件是 sessionStats 中的全日志已闭合步骤数 sessionStats.steps >= 80，或已知 contextPressure.pressureTokens/contextPressure.contextWindow 比值 >= 0.75。缺少任一必要字段代表未知。tokenUsage 不是此提醒的输入。界面只显示阈值类别名称，不显示原始计数。

提醒操作“Prepare handoff”使用 inputActions.captureInsertion 与 inputActions.insertText，在当前输入选择位置插入本地化 handoff 提示草稿。用户可继续编辑并决定是否提交。session guard 不会自动发送或覆盖草稿。

## 步骤

1. 收到用户交接请求、session-guard 提醒或明确的上下文切换信号时，记录当前 Session id、Host、工作目录、任务目标和最近确认时间。没有提醒时也响应用户明确的交接请求。
2. 创建或更新一个持久交接文件，使用项目已有的 handoff 位置。不要只依赖聊天摘要、自动压缩结果或一个待发送草稿。
3. 按顺序记录目标与验收标准、已完成事项、当前分支和修改文件、关键决定与依据、可复跑命令及真实输出、进行中的 job/terminal/schedule id、阻塞条件、下一步和未验证项。秘密、Token、用户私人信息和不必要的机器路径先脱敏。
4. 每条重要事实附来源路径、URL、Session 引用或工具返回 id。将已观察事实、推断、建议和未知分开。保留失败尝试与恢复状态，避免下一个 Agent 重复有副作用的操作。
5. 保存后重新读取交接文件，确认新 Session 能从目标、当前状态、下一步和验证命令开始工作。若工具提供 Session reference 或 history search，先确认引用指向正确 Host 与 Session，再把引用写入文件。
6. 需要压缩模型可见历史时，先确认交接文件已经可读。当前 Host 若挂载 @deepseek-ai/dsh-command-compact，可单独使用 /compact。压缩结果是对话历史摘要，不替代交接文件和原始证据。
7. 若通过 handoff 草稿提示操作，把插入内容当作草稿，阅读并修订后再提交。记录新 Session 如何取得交接文件以及接手后的第一项核对。

## 完成检查

交接文件已保存且重新读取成功，包含可执行的下一步、文件与任务状态、来源和未验证边界。需要跨 Session 继续的副作用任务带有可查询 id 和去重信息。

## 边界

session-guard 的阈值只提供提醒信号，公开投影缺失时没有可据以判断的值。草稿插入不会自动提交。/compact 会总结较旧历史，不能保证保留每条证据。此 Skill 不能强制 Host 结束旧会话、创建新 Session、转移进程本地 jobs 或保证另一个 Agent 已读取交接文件。
