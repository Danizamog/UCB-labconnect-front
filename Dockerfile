FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && node scripts/render-nginx-config.mjs > /tmp/labconnect-nginx.conf

FROM nginx:1.30.8-alpine

COPY --from=build /tmp/labconnect-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
