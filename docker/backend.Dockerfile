FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1
ENV PIP_NO_CACHE_DIR=1

# System deps: MySQL client libs for aiomysql + build tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc g++ pkg-config default-libmysqlclient-dev \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Phase 1: Install researchclaw from local source
# NOTE: We install [web,pdf] extras only (not [all] which pulls in torch/matplotlib/scipy
# — those belong in GPU experiment sandbox images, not the platform backend)
COPY AutoResearchClaw/ /src/AutoResearchClaw/
RUN pip install /src/AutoResearchClaw/[web,pdf]

# Install Playwright browsers for web crawling / PDF extraction
RUN playwright install chromium && playwright install-deps chromium

# Phase 2: Install platform backend deps
COPY experiment-platform/backend/requirements.txt ./
RUN pip install -r requirements.txt

# Phase 3: Copy application code
COPY experiment-platform/backend/ .

EXPOSE 18081
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "18081"]
