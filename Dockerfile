# syntax=docker/dockerfile:1.7
#
# Dos árboles de dependencias, cada uno en su etapa: el completo para construir y el de
# producción para la imagen final. Los dos dependen sólo de `package*.json`, así que mientras
# no cambien salen del caché y el de producción ni se descarga (8-dic-2026).
#
# Antes el de producción se sacaba con `npm prune` DESPUÉS del build: esa capa iba detrás de
# `COPY . .` y se rehacía en cada commit (~20 s por deploy). Cuando sí cambian las
# dependencias, BuildKit corre las dos instalaciones en paralelo.
#
# Los `--mount=type=cache` guardan el caché de npm ENTRE builds: la primera vez
# no cambia nada, de la segunda en adelante se salta la descarga completa.

# Stage 1: mongodump, que se copia tal cual a la imagen final
FROM mongo:7 AS mongo-tools

# Stage 2: dependencias de producción (lo único de node_modules que llega a la imagen final)
FROM node:20.11.1-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# Stage 3: dependencias completas + build
FROM node:20.11.1-alpine AS build-env
WORKDIR /app
RUN apk add --no-cache openssl

# package.json y prisma primero: mientras no cambien, esta capa se reusa y el
# `npm ci` ni se ejecuta. Copiar el código antes tiraba el caché en cada commit.
COPY package.json package-lock.json ./
COPY prisma ./prisma/
RUN --mount=type=cache,target=/root/.npm npm ci
RUN npx prisma generate

COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
# El caché de Vite sobrevive entre builds: no vuelve a transformar los módulos
# que no cambiaron, que en este proyecto son casi todos.
RUN --mount=type=cache,target=/app/node_modules/.vite \
    --mount=type=cache,target=/root/.cache \
    npm run build

# Stage 4: la imagen que corre
FROM node:20.11.1-alpine
RUN apk add --no-cache openssl libc6-compat krb5-libs
COPY --from=mongo-tools /usr/bin/mongodump /usr/local/bin/mongodump
WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
# El cliente de Prisma ya generado (con su motor para Alpine) sale de la etapa de build:
# `prisma` es dependencia de desarrollo y no existe en el árbol de producción.
COPY --from=build-env /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build-env /app/build ./build
COPY --from=build-env /app/app/content ./app/content
RUN chmod +x /app/node_modules/@ffmpeg-installer/linux-x64/ffmpeg || true
ENV HOST=0.0.0.0
ENV PORT=3000
EXPOSE 3000
CMD ["npm", "run", "start"]
