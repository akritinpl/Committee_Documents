ARG NODE_VERSION=24.12.0-alpine
FROM node:${NODE_VERSION}

WORKDIR /app

COPY package.json ./

COPY . .

EXPOSE 5173
CMD ["sh", "-c", "npm install && npm run dev"]