FROM --platform=$BUILDPLATFORM node:24-alpine AS build

WORKDIR /app

RUN npm install -g pnpm@12

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

ARG VITE_BUILD
ARG VITE_BUILD_DATE
RUN pnpm build && rm -f dist/report.html

FROM nginx:alpine

EXPOSE 80

# no RUN in this stage: it's built for every platform, and a RUN would have to be emulated
# on the foreign ones. the nginx image already ships envsubst, all the entrypoint needs
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/env.js.template /env.js.template
COPY --chmod=755 docker/docker-entrypoint.sh /docker-entrypoint.sh
COPY --from=build /app/dist/ /var/www/html/

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
