FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    EUROTWINGO_HOST=0.0.0.0 \
    PORT=8010 \
    EUROTWINGO_DB_PATH=/data/eurotwingo.sqlite

WORKDIR /app
COPY . .

RUN useradd --create-home app \
    && mkdir -p /data \
    && chown app /data
USER app

VOLUME ["/data"]
EXPOSE 8010
CMD ["python", "app.py"]