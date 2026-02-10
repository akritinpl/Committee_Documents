ARG NODE_VERSION=24.12.0-alpine
FROM node:${NODE_VERSION}

WORKDIR /app

COPY package.json ./

RUN --mount=type=cache,target=/root/.npm npm install

COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev"]
