FROM node:20-alpine

# Install Sharp & Python scikit-learn dependencies inside Alpine
RUN apk add --no-cache libc6-compat python3 py3-pip py3-scikit-learn py3-numpy py3-joblib

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

# Build typescript code using local ts version
RUN npm run build

# Remove devDependencies
RUN npm prune --production

EXPOSE 5000

ENV NODE_ENV=production

CMD ["node", "dist/server.js"]
