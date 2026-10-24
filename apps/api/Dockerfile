FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.8.3 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY . .
RUN useradd -r app && chown -R app /app
USER app
EXPOSE 8000
# Aplica migraciones y arranca con varios workers
CMD ["sh", "-c", "alembic upgrade head && fastapi run app/main.py --port 8000 --root-path /api --workers 2 --proxy-headers"]
