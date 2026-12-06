# 运行时Skill诊断

工具 ecosystem_skill_diagnostics 使用安装中同版本 @deepseek-ai/dsh-skill-filesystem 的 FileSystemSkillProvider；没有自行重写YAML/name/boolean规则。roots是显式要核查的目录，不代表全部活动根。活动候选来自当前调用Agent的preset serviceFor(agent, skills)，snapshot/get传入同一scope与cwd。

返回diskComplete与runtimeComplete，完整性未知不判断缺失。状态包括model-visible、user-only、shadowed、not-in-view、absence-unknown、runtime-unknown；probe仅加载正文做可加载性验证，不执行、不返回正文。

Host服务调用不带Agent时会明确标注host视图。目录检查走当前Agent的fs接缝，受实际权限约束；未提供fs服务的独立Node测试使用官方Provider的Node fallback。

来源：DSH 0.2.2-rc.1 dsh-skill-filesystem/lib/index.js FileSystemSkillProvider，dsh-tool-skill/lib/index.js execute(args,exec)，dsh-api-session-controller/lib/index.js SessionSkillCatalog。

DSH执行器createDshExecutor采用固定sessionId与requestId；会话已用后Host自动mint不同ID时拒绝重跑。仅idle且存在实际assistant文本时返回结果。它不是GitLab授权策略；调用方仍须验证项目、操作者、命令和写回权限。取消等待不表示已停止Host模型任务，必须核对原Session。
