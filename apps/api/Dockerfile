FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.8.3 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY . .
# media/ (fotos), private/ (rostros) y cache/ (modelos de rembg) son volúmenes: se crean con el dueño correcto
RUN useradd -r app && mkdir -p media private cache && chown -R app /app
ENV U2NET_HOME=/app/cache/rembg
USER app
EXPOSE 8000
# Aplica migraciones y arranca con varios workers. La API no tiene puerto público: solo Caddy le habla,
# así que se confía en su X-Forwarded-For (IP real del cliente para el límite de intentos de login)
CMD ["sh", "-c", "alembic upgrade head && fastapi run app/main.py --port 8000 --root-path /api --workers 2 --proxy-headers --forwarded-allow-ips '*'"]
