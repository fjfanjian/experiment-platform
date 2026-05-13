# Stage 1: Build React app
FROM node:20-alpine AS build
WORKDIR /app
COPY experiment-platform/frontend/package.json experiment-platform/frontend/package-lock.json ./
RUN npm ci
COPY experiment-platform/frontend/ .
RUN npm run build

# Stage 2: Serve with nginx
FROM nginx:1.25-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY experiment-platform/docker/nginx/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
