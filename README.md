# 账号小本

一个本地运行的账号记录小本。零依赖，只使用 Node.js 内置模块，每条记录只有 **名称、账户、密码** 三个字段。密码使用主密码派生出的密钥进行 AES-256-GCM 加密后保存，退出后重新打开需要输入主密码解锁。

## 下载与安装（Releases）

到 GitHub 仓库的 Releases 页面下载对应平台的压缩包，解压即用，**无需安装 Node.js**：

- **macOS**：下载 `AccountBook-macOS.zip`，解压得到 `账号小本.app`，拖进“应用程序”再双击打开。应用未做 Apple 开发者签名和公证，首次打开若提示“无法验证开发者”或“已损坏”，请右键点击应用选择“打开”，或执行 `xattr -dr com.apple.quarantine 账号小本.app` 后再打开。
- **Windows**：下载 `AccountBook-Windows.zip`，解压后双击 `账号小本.vbs`。首次运行若被 SmartScreen 拦截，点“更多信息”→“仍要运行”。

压缩包里不包含任何个人数据，数据保存在本机；首次打开按提示设置主密码。

## 功能

- 记录名称、账户、密码，支持新增、编辑、删除
- 按名称或账户搜索
- 一键复制账户、密码，密码默认隐藏，可点击显示
- 首次使用设置主密码，之后每次打开输入主密码解锁，可随时手动锁定
- 每次保存自动在 `backups/` 保留最近 10 份历史副本
- 导出加密备份、导入备份合并
- 自适应浅色 / 深色主题

## 快速开始

两个桌面版均已内置 Node.js 运行时，**无需安装 Node.js**。

**macOS 应用（推荐）**：双击桌面上的 `账号小本.app`，会直接打开一个独立窗口，不需要终端和浏览器。程序与 Node 运行时都已打包在 app 内，不依赖 `account-book` 文件夹的位置，可以把它拖进“应用程序”文件夹。退出应用时会自动关闭后台服务。

**Windows 免安装版**：解压桌面上的 `AccountBook-Windows.zip`，双击文件夹里的 `账号小本.vbs`，会自动用内置的 `runtime\node.exe` 启动服务，并用 Edge/Chrome 的应用模式打开独立窗口（没有地址栏和标签页）。如果双击后没有反应，可用 `start.bat` 查看报错。注意：关闭窗口后后台服务仍会驻留，再次双击不会重复启动冲突。

**命令行运行（需要本机安装 Node.js 18+）**：

```bash
node server.js
# 或
npm start
```

启动后会自动在浏览器打开 `http://127.0.0.1:3210`。macOS 也可以直接双击 `start.command`（与 app 共用同一份数据）。

可选环境变量：

- `PORT`：监听端口，默认 `3210`
- `NO_OPEN=1`：启动时不自动打开浏览器
- `DATA_DIR`：数据目录，默认是 `server.js` 同级的 `data/`

例如：`PORT=3211 node server.js`

**重新构建 macOS 应用**（构建机器需安装 Node.js）：

```bash
bash desktop/build.sh
```

会重新生成桌面上的 `账号小本.app`，并把 `server.js`、`public/` 以及当前 Node 运行时一起打包进 app 资源。

**生成发布压缩包**（构建机器需安装 Node.js 和 python3）：

```bash
bash scripts/make-release.sh
```

会在 `dist/` 生成 `AccountBook-macOS.zip` 和 `AccountBook-Windows.zip`。Windows 包依赖 `runtime/node.exe`，从源码构建时需自行从 nodejs.org 下载 Windows x64 版 Node 并把 `node.exe` 放到 `runtime/` 目录（该文件体积较大，不提交到 git）。

## 数据存放

- **macOS 应用 / `start.command`**：`~/Library/Application Support/AccountBook/data/`
  - `accounts.json`：账号记录，密码字段为密文（`enc:v1:...`）
  - `security.json`：主密码盐值和校验信息
  - `backups/accounts-*.json`：每次保存前的历史副本，最多保留 10 份
- **Windows / 命令行（未设置 `DATA_DIR`）**：项目目录下的 `data/`，结构相同
- 目录权限为 `700`，文件权限为 `600`，仅当前用户可读

**换电脑或迁移**：整体复制该数据目录（包含 `accounts.json` 和 `security.json`）即可，在新设备用同一个主密码解锁。例如把 macOS 的数据目录内容复制到 Windows 项目的 `data/` 下。

**恢复历史副本**：把 `backups/` 中某个文件复制覆盖 `accounts.json` 后重新打开应用即可。

**关于导入导出**：界面上的“导出备份”导出的是加密后的记录（不含明文密码），只能导入到相同数据目录/同一份 `security.json` 的环境；跨设备迁移请按上文复制数据目录。

## 目录结构

```
account-book/
├── server.js          # 零依赖的 HTTP 服务、加密与备份逻辑
├── public/
│   ├── index.html     # 页面
│   ├── app.js         # 前端交互
│   └── style.css      # 样式
├── start.command      # macOS 双击启动脚本
├── start.bat          # Windows 启动脚本（显示控制台，便于排查问题）
├── 账号小本.vbs        # Windows 双击启动脚本（隐藏后台，应用模式窗口）
├── desktop/
│   ├── main.swift     # macOS 应用（WKWebView 窗口）源码
│   ├── Info.plist     # 应用信息
│   ├── icon.png       # 应用图标原图（透明背景 PNG）
│   └── build.sh       # 构建脚本（打包服务、前端和 Node 运行时到 app 内）
├── runtime/
│   ├── node.exe       # Windows 版 Node 运行时（免安装，不提交到 git）
│   └── LICENSE-node.txt
├── scripts/
│   └── make-release.sh # 生成 macOS / Windows 发布压缩包
├── package.json
├── README.md
└── LICENSE
```

## 接口说明

服务默认只监听 `127.0.0.1`，所有接口返回 JSON。未解锁时除 `/api/state`、`/api/setup`、`/api/unlock`、`/api/lock` 外均返回 401。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/state` | 查询是否已设置主密码、是否已解锁 |
| POST | `/api/setup` | 首次设置主密码并迁移加密已有明文密码，`{ password }` |
| POST | `/api/unlock` | 输入主密码解锁，`{ password }` |
| POST | `/api/lock` | 锁定，清空内存中的密钥 |
| GET | `/api/accounts` | 获取全部记录（密码解密返回），按更新时间倒序 |
| POST | `/api/accounts` | 新增记录，`{ title, account, password }` |
| PUT | `/api/accounts/:id` | 修改记录 |
| DELETE | `/api/accounts/:id` | 删除记录 |
| GET | `/api/export` | 下载加密备份 |
| POST | `/api/import` | 导入备份，兼容记录数组或带 `salt` 的加密备份 |

## 安全说明

- 服务只监听本机 `127.0.0.1`，请勿暴露到公网；写入接口要求 `Content-Type: application/json`，避免其他网页跨站提交数据。
- 主密码通过 scrypt 派生 256 位密钥，密码用 AES-256-GCM 加密，每次加密使用随机 IV；主密码本身不保存，密钥只存在于解锁后的进程内存中。
- **主密码忘记后无法找回**，也无法解密 `accounts.json` 中的密码。
- 解锁状态下，服务接口会把解密后的密码返回给本机页面；请确保电脑已锁屏、不与他人共用账号。
- 备份文件同样是加密的；旧的明文数据在首次设置主密码时会原地加密，不会额外留下明文备份。

## License

[MIT](./LICENSE)
# 账号小本

一个本地运行的账号记录小本。零依赖，只使用 Node.js 内置模块，每条记录只有 **名称、账户、密码** 三个字段。密码使用主密码派生出的密钥进行 AES-256-GCM 加密后保存，退出后重新打开需要输入主密码解锁。

## 下载与安装（Releases）

到 GitHub 仓库的 Releases 页面下载对应平台的压缩包，解压即用，**无需安装 Node.js**：

- **macOS**：下载 `账号小本-macOS.zip`，解压得到 `账号小本.app`，拖进“应用程序”再双击打开。应用未做 Apple 开发者签名和公证，首次打开若提示“无法验证开发者”或“已损坏”，请右键点击应用选择“打开”，或执行 `xattr -dr com.apple.quarantine 账号小本.app` 后再打开。
- **Windows**：下载 `账号小本-Windows.zip`，解压后双击 `账号小本.vbs`。首次运行若被 SmartScreen 拦截，点“更多信息”→“仍要运行”。

压缩包里不包含任何个人数据，数据保存在本机；首次打开按提示设置主密码。

## 功能

- 记录名称、账户、密码，支持新增、编辑、删除
- 按名称或账户搜索
- 一键复制账户、密码，密码默认隐藏，可点击显示
- 首次使用设置主密码，之后每次打开输入主密码解锁，可随时手动锁定
- 每次保存自动在 `backups/` 保留最近 10 份历史副本
- 导出加密备份、导入备份合并
- 自适应浅色 / 深色主题

## 快速开始

两个桌面版均已内置 Node.js 运行时，**无需安装 Node.js**。

**macOS 应用（推荐）**：双击桌面上的 `账号小本.app`，会直接打开一个独立窗口，不需要终端和浏览器。程序与 Node 运行时都已打包在 app 内，不依赖 `account-book` 文件夹的位置，可以把它拖进“应用程序”文件夹。退出应用时会自动关闭后台服务。

**Windows 免安装版**：解压桌面上的 `账号小本-Windows.zip`，双击文件夹里的 `账号小本.vbs`，会自动用内置的 `runtime\node.exe` 启动服务，并用 Edge/Chrome 的应用模式打开独立窗口（没有地址栏和标签页）。如果双击后没有反应，可用 `start.bat` 查看报错。注意：关闭窗口后后台服务仍会驻留，再次双击不会重复启动冲突。

**命令行运行（需要本机安装 Node.js 18+）**：

```bash
node server.js
# 或
npm start
```

启动后会自动在浏览器打开 `http://127.0.0.1:3210`。macOS 也可以直接双击 `start.command`（与 app 共用同一份数据）。

可选环境变量：

- `PORT`：监听端口，默认 `3210`
- `NO_OPEN=1`：启动时不自动打开浏览器
- `DATA_DIR`：数据目录，默认是 `server.js` 同级的 `data/`

例如：`PORT=3211 node server.js`

**重新构建 macOS 应用**（构建机器需安装 Node.js）：

```bash
bash desktop/build.sh
```

会重新生成桌面上的 `账号小本.app`，并把 `server.js`、`public/` 以及当前 Node 运行时一起打包进 app 资源。

**生成发布压缩包**（构建机器需安装 Node.js 和 python3）：

```bash
bash scripts/make-release.sh
```

会在 `dist/` 生成 `账号小本-macOS.zip` 和 `账号小本-Windows.zip`。Windows 包依赖 `runtime/node.exe`，从源码构建时需自行从 nodejs.org 下载 Windows x64 版 Node 并把 `node.exe` 放到 `runtime/` 目录（该文件体积较大，不提交到 git）。

## 数据存放

- **macOS 应用 / `start.command`**：`~/Library/Application Support/AccountBook/data/`
  - `accounts.json`：账号记录，密码字段为密文（`enc:v1:...`）
  - `security.json`：主密码盐值和校验信息
  - `backups/accounts-*.json`：每次保存前的历史副本，最多保留 10 份
- **Windows / 命令行（未设置 `DATA_DIR`）**：项目目录下的 `data/`，结构相同
- 目录权限为 `700`，文件权限为 `600`，仅当前用户可读

**换电脑或迁移**：整体复制该数据目录（包含 `accounts.json` 和 `security.json`）即可，在新设备用同一个主密码解锁。例如把 macOS 的数据目录内容复制到 Windows 项目的 `data/` 下。

**恢复历史副本**：把 `backups/` 中某个文件复制覆盖 `accounts.json` 后重新打开应用即可。

**关于导入导出**：界面上的“导出备份”导出的是加密后的记录（不含明文密码），只能导入到相同数据目录/同一份 `security.json` 的环境；跨设备迁移请按上文复制数据目录。

## 目录结构

```
account-book/
├── server.js          # 零依赖的 HTTP 服务、加密与备份逻辑
├── public/
│   ├── index.html     # 页面
│   ├── app.js         # 前端交互
│   └── style.css      # 样式
├── start.command      # macOS 双击启动脚本
├── start.bat          # Windows 启动脚本（显示控制台，便于排查问题）
├── 账号小本.vbs        # Windows 双击启动脚本（隐藏后台，应用模式窗口）
├── desktop/
│   ├── main.swift     # macOS 应用（WKWebView 窗口）源码
│   ├── Info.plist     # 应用信息
│   ├── icon.png       # 应用图标原图（透明背景 PNG）
│   └── build.sh       # 构建脚本（打包服务、前端和 Node 运行时到 app 内）
├── runtime/
│   ├── node.exe       # Windows 版 Node 运行时（免安装，不提交到 git）
│   └── LICENSE-node.txt
├── scripts/
│   └── make-release.sh # 生成 macOS / Windows 发布压缩包
├── package.json
├── README.md
└── LICENSE
```

## 接口说明

服务默认只监听 `127.0.0.1`，所有接口返回 JSON。未解锁时除 `/api/state`、`/api/setup`、`/api/unlock`、`/api/lock` 外均返回 401。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/state` | 查询是否已设置主密码、是否已解锁 |
| POST | `/api/setup` | 首次设置主密码并迁移加密已有明文密码，`{ password }` |
| POST | `/api/unlock` | 输入主密码解锁，`{ password }` |
| POST | `/api/lock` | 锁定，清空内存中的密钥 |
| GET | `/api/accounts` | 获取全部记录（密码解密返回），按更新时间倒序 |
| POST | `/api/accounts` | 新增记录，`{ title, account, password }` |
| PUT | `/api/accounts/:id` | 修改记录 |
| DELETE | `/api/accounts/:id` | 删除记录 |
| GET | `/api/export` | 下载加密备份 |
| POST | `/api/import` | 导入备份，兼容记录数组或带 `salt` 的加密备份 |

## 安全说明

- 服务只监听本机 `127.0.0.1`，请勿暴露到公网；写入接口要求 `Content-Type: application/json`，避免其他网页跨站提交数据。
- 主密码通过 scrypt 派生 256 位密钥，密码用 AES-256-GCM 加密，每次加密使用随机 IV；主密码本身不保存，密钥只存在于解锁后的进程内存中。
- **主密码忘记后无法找回**，也无法解密 `accounts.json` 中的密码。
- 解锁状态下，服务接口会把解密后的密码返回给本机页面；请确保电脑已锁屏、不与他人共用账号。
- 备份文件同样是加密的；旧的明文数据在首次设置主密码时会原地加密，不会额外留下明文备份。

## License

[MIT](./LICENSE)
