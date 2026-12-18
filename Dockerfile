FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV DATABASE_URL=postgresql://dummy:dummy@localhost:5432/dummy
RUN npx prisma generate && npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache python3 py3-pip \
    && python3 -m venv /opt/ad-psrp \
    && /opt/ad-psrp/bin/pip install --no-cache-dir pypsrp==0.10.0
COPY --from=build /app /app
EXPOSE 84
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
