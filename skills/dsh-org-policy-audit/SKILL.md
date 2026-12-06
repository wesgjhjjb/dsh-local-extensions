---
name: dsh-org-policy-audit
description: "需要核实 DSH 的组织策略、权限预设、沙箱边界或管理优先级时使用，交付带证据的控制矩阵。"
---

# DSH 组织策略审计

## 范围

整理当前 DSH Host 与 Profile 可观察的策略事实，并把外部组织、操作系统或部署层策略单独登记。@deepseek-ai/dsh-permission-presets 把文件沙箱模式与审批策略组合展示。实际文件约束由 @deepseek-ai/dsh-sandbox-policy、具体工具和 @deepseek-ai/dsh-user-approval 的审批 answerer 执行。已安装文档说明沙箱模式覆盖受约束的文件效果，网络与进程规则不属于该沙箱模式字段。

## 步骤

1. 定义待审控制，例如可写目录、网络访问、命令执行、插件安装、工具审批、模型选择、日志保留或远程访问。标出组织要求、目标 Host、Profile、Agent preset 和审计时间。
2. 记录 dsh --version、Profile 名称和 Agent preset。用 dsh --profile <name> --dump-config 检查生效组合，并读取该 Profile 的 package.json 与 cordis.patch.yml。对共享报告删去密钥引用、私有端点和个人路径。
3. 逐项确认配置来源与加载状态。将部署默认、Profile 配置、Session 持久化选择、工具级强制规则、组织托管文件、MDM/操作系统策略和外部网络边界分别记为不同层。
4. 对 DSH 文件权限记录实际沙箱模式及工作区根。已知模式包括 read-only、workspace-write 和 danger-full-access。对审批记录实际 ask 或 never 策略以及 answerer 是否可用。ask 通过已配置的 answerer 做一次决策，answerer 缺失时失败关闭。never 会拒绝需要审批的动作。
5. 在专用临时目录或非生产对象上验证一项允许动作和一项应拒绝动作。保留工具结果、执行策略和 Host 配置来源。若无法安全建立测试环境，将验证状态写成“未测试”，不以配置声明代替行为观察。
6. 生成控制矩阵，列出要求、当前配置、执行层、来源证据、测试结果、覆盖范围和未验证事项。对没有证据证明组织策略优先级或强制来源的要求标记未知，并指出需要管理员提供的配置或策略记录。
7. 复核每项结论都限定在已检查的 Host、Profile、preset 和时间。将文件沙箱之外的网络、进程、设备管理和云端控制交给对应的操作系统或服务管理员确认。

## 完成检查

每条组织要求都有对应执行层、来源证据和观察结果。配置事实、运行测试、外部策略和推断彼此区分。缺少来源或无法测试的控制标记为未知。

## 边界

DSH Permission preset 记录并展示沙箱与审批组合，不自动建立组织级托管优先级。此 Skill 不能添加 MDM、锁定管理员策略、限制未受 DSH sandbox 约束的进程或网络、验证外部控制平面，也不出具法律合规认证。
