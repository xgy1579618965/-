# 闽建标讯

福建省建筑企业标讯获取与资质匹配平台。

## 功能闭环

```
注册（信用代码）→ 监管平台校验企业 → 同步资质
        ↓
登录 → 抓取福建省公共资源交易平台真实标讯
        ↓
资质匹配引擎 → 标讯列表 / 智能匹配 / 详情对照
        ↓
收藏 + 开标提醒 → 工作台提醒 → 系统设置（数据源/通知）
```

| 模块 | 数据来源 | 说明 |
|------|----------|------|
| 企业注册 | 后端 Mock 监管平台 API | 2 个测试信用代码，可换真实接口 |
| 标讯列表 | **福建省公共资源交易平台真实抓取** | `ggzyfw.fujian.gov.cn` |
| 资质匹配 | 前端实时计算 | 基于企业资质与公告解析结果 |
| 收藏/提醒 | localStorage 按账号隔离 | 设置页配置提前天数 |

## 快速开始

```bash
npm install
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001

**必须同时启动前后端**（`npm run dev` 会一起启动）。

## 注册与登录

1. `/register` 填写统一社会信用代码
2. 后端校验并回填企业信息
3. 同步资质证书
4. 使用手机号 + 密码登录

测试信用代码：
- `91350000MA2XN3AB1C` — 福建建工集团
- `91350200MA8RXXXXXX` — 厦门鹭江建设

## 真实标讯抓取

后端 `server/fujianPortal.ts` 对接福建省公共资源交易电子公共服务平台：

- API：`POST /FwPortalApi/Trade/TradeInfo`
- 签名：`portal-sign`（MD5）
- 响应：AES 解密
- 缓存：1 小时，本地 `server/.bid-cache.json`
- 接口：
  - `GET /api/bids` — 标讯列表
  - `GET /api/bids/:id` — 标讯详情
  - `POST /api/bids/refresh` — 手动刷新

## 项目结构

```
architecture/
├── server/
│   ├── index.ts           # Express API
│   ├── fujianPortal.ts    # 福建省平台签名/解密/请求
│   ├── bidMapper.ts       # 原始数据 → BidNotice
│   ├── bidService.ts      # 缓存与定时刷新
│   └── mockPlatformDb.ts  # 监管平台 Mock 企业库
└── src/
    ├── api/                 # 前端 API 客户端
    ├── lib/matching.ts      # 资质匹配引擎
    ├── store/               # Zustand 全局状态
    └── pages/               # 页面
```

## 已知限制

- 公告详情正文需跳转官方链接查看（详情 API 参数未公开）
- 资质要求从公告标题启发式解析，以招标文件为准
- 监管平台企业库为 Mock，上线需对接全国建筑市场监管公共服务平台
- 邮件/钉钉通知目前为站内提醒，未接真实推送
