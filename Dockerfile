# syntax=docker/dockerfile:1.7
#
# La imagen final lleva tres cosas: las dependencias de producción, el cliente de Prisma generado
# para Alpine y la app compilada (`build/`). Cada una sale de su propia etapa:
#
#   prod-deps  → `npm ci --omit=dev`. Depende sólo de `package*.json`.
#   deps       → `npm ci` completo + `prisma generate`. Depende de `package*.json` y `prisma/`.
#   build-env  → compila la app dentro de Docker (lo que usa un `docker build .` a secas).
#   prebuilt   → toma `build/` ya compilado del contexto (lo que usa el deploy, 8-dic-2026).
#
# El deploy compila en el runner de GitHub y construye con `--build-arg BUILD_FROM=prebuilt`:
# así Docker no restaura el árbol completo de dependencias (~40 s) ni compila (~55 s) en cada
# commit; mientras `package*.json` y `prisma/` no cambien, sus etapas salen del caché sin
# descargarse y sólo se copian `build/` y `app/content`.
#
# Los `--mount=type=cache` guardan el caché de npm entre builds en una misma máquina.
ARG BUILD_FROM=build-env

# mongodump, que se copia tal cual a la imagen final
FROM mongo:7 AS mongo-tools

# Dependencias de producción (lo único de node_modules que llega a la imagen final)
FROM node:20.11.1-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# Dependencias completas + cliente de Prisma con su motor para Alpine
FROM node:20.11.1-alpine AS deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma/
RUN --mount=type=cache,target=/root/.npm npm ci
RUN npx prisma generate

# Compilación dentro de Docker
FROM deps AS build-env
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN npm run build

# Compilación hecha fuera: `build/` viene en el contexto
FROM scratch AS prebuilt
COPY build /app/build

# De dónde sale `build/`: `build-env` o `prebuilt`
FROM ${BUILD_FROM} AS build-out

# La imagen que corre
FROM node:20.11.1-alpine
RUN apk add --no-cache openssl libc6-compat krb5-libs
COPY --from=mongo-tools /usr/bin/mongodump /usr/local/bin/mongodump
WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
# `prisma` es dependencia de desarrollo y no existe en el árbol de producción: el cliente
# ya generado se trae de la etapa que sí lo tiene.
COPY --from=deps /app/node_modules/.prisma ./node_modules/.prisma
RUN chmod +x /app/node_modules/@ffmpeg-installer/linux-x64/ffmpeg || true
COPY app/content ./app/content
COPY --from=build-out /app/build ./build
ENV HOST=0.0.0.0
ENV PORT=3000
EXPOSE 3000
CMD ["npm", "run", "start"]
