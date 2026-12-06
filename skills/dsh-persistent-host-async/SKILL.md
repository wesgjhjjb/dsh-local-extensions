---
name: dsh-persistent-host-async
description: "长时间命令、后台工作、定时投递或需跨 DSH 重启延续的任务开始时使用，选择正确的 Host 生命周期。"
---

# Host 异步任务生命周期

## 范围

先判断任务需要继续到本轮结束、保留终端状态、等待未来时间，还是在 DSH Host 退出后仍运行。常见 DSH 能力包括 @deepseek-ai/dsh-jobs-local 与 @deepseek-ai/dsh-tool-jobs 提供的 job_list、job_output、job_kill，@deepseek-ai/dsh-terminal 与 @deepseek-ai/dsh-tool-terminal 提供的 terminal_open、terminal_send、terminal_read、terminal_list、terminal_close，以及 @deepseek-ai/dsh-schedule 与 @deepseek-ai/dsh-tool-schedule 提供的 schedule_create、schedule_list、schedule_view、schedule_edit。检查当前 Agent preset 的工具目录，工具包已安装不代表本 preset 一定可调用。

DSH dsh-jobs-local 的 live jobs 和输出环在 Harness 进程退出时结束。持久终端跨工具调用保留 shell 状态，但同样是进程本地。Schedule 记录可以跨重启保留，Host 需要运行才能投递，周期任务在停机后只投递最新一次错过的发生时间。

## 步骤

1. 给任务写出完成条件、最长运行时间、是否有外部副作用、是否需用户等待、是否必须跨 Host 重启存活，以及重试是否幂等。
2. 查看当前 Agent 的 job_*、terminal_*、schedule_* 工具是否存在。记录 Host、Session、工作目录、权限模式、返回的 job id 或 task id。按需要选择下面一种生命周期。
3. 对当前会话期间可结束的长命令，使用 DSH 后台 job。保存命令、工作目录、job id 和检查点文件。用 job_output 或 job_list 观察状态，读取完成结果后核验目标状态。重试前先查询作业和外部对象，防止重复副作用。
4. 对需要 REPL、调试器或 shell 状态跨多次工具调用的工作，使用持久终端并记录 session id。重要结果写到文件或版本控制。关闭 Host 前把必要的命令、工作目录和状态交接出去。
5. 对明确授权的未来或周期投递，使用 schedule_* 工具并核对完整提示词、目标 Session、时区、下一次发生时间和返回状态。记录 task id。投递收据只证明指令进入目标 Session，不证明任务已完成，之后读取目标 Session 的执行结果。
6. 对要求在 Harness 进程结束、设备睡眠或 Host 重启后继续执行的工作，确认部署已有的 OS supervisor、CI runner、队列或远程工作服务。将命令、工作目录、环境要求、健康检查、日志位置、重启策略、取消方式和重复执行防护列成部署清单。未获授权时不安装服务、不写系统目录、不配置凭据。
7. 完成前重新读取目标对象的实际状态并记录结果。报告 DSH job、terminal、schedule 或外部 supervisor 的准确状态，并指出仍在运行的 id 和负责人。

## 完成检查

所选执行方式与所需生命周期相符。job id、task id、终端 id、命令、工作目录和状态可复查。所有外部副作用已核对，未完成任务仍明确标为运行中或未知。

## 边界

DSH 本地 jobs 和 terminal sessions 不跨 Harness 进程重启存活。Schedule 保存未来投递，不提供通用长命令的跨重启守护或完整补跑。此 Skill 不能保持设备开机、托管操作系统服务、授予网络权限或保证任务成功。批量调度与失败恢复细节沿用 dsh-tool-orchestration。
