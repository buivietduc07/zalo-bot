FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    ffmpeg \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/venv

ENV PATH="/opt/venv/bin:$PATH"

RUN pip install --no-cache-dir -U yt-dlp gallery-dl

COPY package*.json ./

RUN npm install --omit=dev

COPY . .

ENV TZ=Asia/Ho_Chi_Minh

CMD ["npm", "start"]
