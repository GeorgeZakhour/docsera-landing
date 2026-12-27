# Stage 1: Builder
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy project files and build (the site, then the bundled profile-page generator)
COPY . .
RUN npm run build

# The generator edits the doctor / centre shells by pattern: stop the build here if a
# change to those pages left it without a place it fills.
RUN node build/entity-pages.mjs --shell-root dist --check

# A snapshot of the public profiles' pages, so a new container serves them from its first
# second even if the API cannot be reached when it starts. Best effort: the container
# writes them again at start and every few minutes (nginx/40-entity-pages.sh).
RUN node build/entity-pages.mjs --shell-root dist --out dist/_gen --verbose || echo "entity-pages: no snapshot in this image"

# Stage 2: Runtime
FROM nginx:alpine

# Custom server config: adds a /.well-known/ location that serves
# apple-app-site-association (no extension) + assetlinks.json as
# application/json. Required for iOS Universal Links and Android
# App Links verification to pass. Also sets cache-control tiers,
# baseline security headers (via the snippet), and a branded 404.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf

# Copy built static files from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# The profile-page generator: one bundled file, run by node at start and on a timer.
# The image's own entrypoint runs every executable *.sh in /docker-entrypoint.d/.
RUN apk add --no-cache nodejs
COPY --from=builder /app/build/entity-pages.mjs /opt/entity-pages.mjs
COPY nginx/40-entity-pages.sh /docker-entrypoint.d/40-entity-pages.sh
RUN chmod +x /docker-entrypoint.d/40-entity-pages.sh

# Expose port 80
EXPOSE 80

# Run nginx in the foreground
CMD ["nginx", "-g", "daemon off;"]
