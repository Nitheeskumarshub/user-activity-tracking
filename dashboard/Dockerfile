# Build the React/Vite dashboard
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Empty means use same-origin URLs; nginx proxies /api to the backend.
ARG VITE_API_URL=
ARG VITE_TRACKING_KEY=
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_TRACKING_KEY=$VITE_TRACKING_KEY

RUN npm run build

# Serve the production build with nginx
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
