FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

COPY . .

ENV NODE_ENV=production

EXPOSE 5432

CMD ["npm", "start"]
