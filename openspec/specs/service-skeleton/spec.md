# service-skeleton Specification

## Purpose

让后端服务能在不依赖任何外部系统的情况下独立启动、按环境调整监听参数，并提供一个可被外部探测的健康检查端点。

## Requirements

### Requirement: 后端服务可独立启动

系统 SHALL 在不依赖数据库、缓存或消息队列的情况下启动并监听配置的 HTTP 端口。

#### Scenario: 使用默认配置启动

- **WHEN** 在未设置任何额外环境变量的情况下启动后端服务
- **THEN** 服务监听 `8081` 端口，启动日志中不出现外部系统连接失败

#### Scenario: 端口通过环境变量覆盖

- **WHEN** 设置端口对应的环境变量后启动后端服务
- **THEN** 服务监听该环境变量指定的端口，`8081` 不再被占用

### Requirement: 健康检查端点

系统 SHALL 在 `GET /api/health` 返回服务当前状态，且响应遵循统一响应结构。

#### Scenario: 服务正常时返回 UP

- **WHEN** 服务启动完成后请求 `GET /api/health`
- **THEN** 返回 HTTP 200，响应体中 `data.status` 为 `UP`，并包含应用名与版本字段

#### Scenario: 服务未启动时端口不可达

- **WHEN** 后端服务未启动时访问该端口
- **THEN** 连接被拒绝，从而可以区分「服务未运行」与「接口返回错误」

### Requirement: 应用标识可配置

系统 SHALL 从配置中读取应用名与版本，并允许通过环境变量覆盖，健康检查响应应反映最终生效值。

#### Scenario: 覆盖应用名

- **WHEN** 以自定义应用名启动服务后请求 `GET /api/health`
- **THEN** 响应体中的应用名字段等于该自定义值，而不是默认值
