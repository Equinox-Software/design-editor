FROM oven/bun:1.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build:server

FROM oven/bun:1.5-slim
WORKDIR /app
COPY --from=build /app/dist/slate-server /app/slate-server
ENV PORT=3000 \\
	HOST=0.0.0.0 \\
	SLATE_NO_OPEN=1
EXPOSE 3000
CMD ["/app/slate-server"]
