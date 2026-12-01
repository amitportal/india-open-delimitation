FROM python:3.12-slim

WORKDIR /app
RUN pip install --no-cache-dir uv

COPY pyproject.toml uv.lock* ./
COPY src ./src
COPY spec ./spec

RUN uv sync --no-dev --frozen || uv pip install --system .

ENTRYPOINT ["open-delimitation", "runner"]
CMD ["--help"]
