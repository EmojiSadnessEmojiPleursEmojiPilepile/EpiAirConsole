FROM node:26-alpine

RUN apk add --no-cache openssl

WORKDIR /apps

COPY . .
RUN npm ci
RUN npm run build

ENV NODE_ENV=production

EXPOSE 3000

CMD ["npm", "run", "start", "--workspace=@capslock/server"]