# DSH生态工程插件设计

目标：交付一个可安装bundle，四个独立模块共用Host接缝，所有结果可复查。现有项目不覆盖；本目录新建，无Git基线，Profile安装前单独保存清单。

1. compatibility：对精确版本及本地包生成分阶段验货记录。执行第三方代码必须显式选择，子进程不冒称OS沙箱。不修改用户主Profile。
2. host：官方FileSystemSkillProvider负责磁盘解析；ctx.skills.snapshot/get负责调用Agent视图和加载探测。权限经ctx.fs，取消和scope贯穿。
3. gitlab：鉴权webhook→允许项目→持久去重队列→明确执行器→REST回写。默认不启动监听、不外发，不把伪模型夹具当真实推理。
4. characters：按实际已核格式检查角色包、资源、映射与许可，unknown不转换为兼容。

验证：真实官方解析器、真实本地HTTP服务/子进程、异常输入与取消、重启恢复、包完整性、Host注册清理；目标第三方GitLab及真机UI缺凭据时保持未验证。
