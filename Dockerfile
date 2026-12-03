# 阶段 1：构建 Vue 3 网页管理后台
FROM node:20-alpine AS web-builder
WORKDIR /app/admin-web
COPY admin-web/package*.json ./
RUN npm install --registry=https://registry.npmmirror.com
COPY admin-web/ ./
RUN npm run build

# 阶段 2：运行 Node.js + Express 统一后端并挂载管理后台静态资源
FROM node:20-alpine
WORKDIR /app/server
ENV NODE_ENV=production
ENV PORT=80

COPY server/package*.json ./
RUN npm install --omit=dev --registry=https://registry.npmmirror.com

COPY server/ ./
COPY --from=web-builder /app/admin-web/dist /app/admin-web/dist

EXPOSE 80
CMD ["node", "src/app.js"]
