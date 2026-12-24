# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Angular 22 Production Build (Pinned Node 24 LTS)
# ==============================================================================
FROM node:24-bookworm-slim AS build
ARG BASE_HREF=/

WORKDIR /app

# Copy dependency manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=northstar-storefront-npm,target=/root/.npm \
    npm ci --no-audit --no-fund

# Copy application source and run production build
COPY . .
RUN npm run build -- --configuration=production --base-href "${BASE_HREF}" \
    && if [ -f dist/ecommerce-frontend/browser/index.csr.html ] && [ ! -f dist/ecommerce-frontend/browser/index.html ]; then \
         cp dist/ecommerce-frontend/browser/index.csr.html dist/ecommerce-frontend/browser/index.html; \
       fi \
    && rm -f dist/ecommerce-frontend/browser/index.csr.html \
    && find dist/ecommerce-frontend/browser -type f -name '*.map' -delete \
    && test -s dist/ecommerce-frontend/browser/index.html

# ==============================================================================
# Stage 2: Hardened Non-Root Nginx Runtime (Zero Node.js / Dev Dependencies)
# ==============================================================================
FROM nginx:1.28-alpine AS runtime

ARG OCI_SOURCE="https://github.com/mahmoud-abdalmaksoud/NorthStarStorefront"
ARG OCI_VERSION="0.0.0-dev"
ARG OCI_REVISION="unknown"
ARG OCI_CREATED="unknown"

LABEL org.opencontainers.image.title="NorthStar Storefront (Angular 22)" \
      org.opencontainers.image.description="Production static Nginx container for NorthStar customer storefront SPA" \
      org.opencontainers.image.source="${OCI_SOURCE}" \
      org.opencontainers.image.version="${OCI_VERSION}" \
      org.opencontainers.image.revision="${OCI_REVISION}" \
      org.opencontainers.image.created="${OCI_CREATED}"

# Remove default Nginx configs and static placeholder content
RUN rm -rf /etc/nginx/conf.d/* /usr/share/nginx/html/*

# Copy container Nginx config and production browser artifacts only (read-only for non-root user)
COPY --chown=root:root nginx.conf /etc/nginx/nginx.conf
COPY --from=build --chown=root:root /app/dist/ecommerce-frontend/browser/ /usr/share/nginx/html/

RUN chmod -R a-w /usr/share/nginx/html \
    && chown -R nginx:nginx /var/cache/nginx /var/log/nginx \
    && nginx -t \
    && rm -rf /tmp/nginx.pid /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp

EXPOSE 8080

USER nginx

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz | grep -qx 'healthy' || exit 1

CMD ["nginx", "-g", "daemon off;"]
