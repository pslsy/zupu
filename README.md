# 族谱册管理网站

这是一个可部署的轻量族谱册管理网站，支持多本姓氏族谱、竖向家族树、配偶关系、辈分管理、成员增删改查和图片记录。

## 本地运行

```bash
npm start
```

默认访问：

```text
http://localhost:3000
```

如需修改端口：

```bash
PORT=8080 npm start
```

Windows PowerShell：

```powershell
$env:PORT=8080; npm start
```

## 数据存储

数据保存在：

```text
data/db.json
```

部署到服务器后，家庭成员编辑的数据都会写入这个文件。建议定期备份 `data/db.json`。

## 服务器部署建议

1. 在服务器安装 Node.js 18 或更高版本。
2. 上传整个项目目录到服务器。
3. 运行 `npm start` 测试服务。
4. 用 PM2 或 systemd 常驻运行 Node 服务。
5. 用 Nginx 反向代理到 Node 端口，例如 `http://127.0.0.1:3000`。

PM2 示例：

```bash
npm install -g pm2
pm2 start server.js --name zupu-manager
pm2 save
pm2 startup
```

Nginx 反向代理示例：

```nginx
server {
  listen 80;
  server_name your-domain.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

当前版本没有登录权限控制。如果要开放到公网，建议下一步增加账号登录、编辑权限和操作日志。
