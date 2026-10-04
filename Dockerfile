FROM node:22-bookworm-slim

# Avoid interactive prompts during Debian package installation
ENV DEBIAN_FRONTEND=noninteractive

# Install Python 3, pip, venv, bash, procps, curl, and ca-certificates from Bookworm repositories
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    bash \
    procps \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package manifests first for optimal Docker layer caching
COPY package*.json ./
COPY .npmrc* ./

# Install npm dependencies with legacy peer deps protection
RUN npm install --legacy-peer-deps

# Copy Python requirements and install dependencies if present
COPY requirements.txt* ./
RUN if [ -f requirements.txt ]; then \
      pip3 install --no-cache-dir --break-system-packages -r requirements.txt; \
    fi

# Copy all application source files
COPY . .

# Build production frontend assets
RUN npm run build

# Default environment variables (Railway automatically injects PORT at runtime)
ENV NODE_ENV=production
ENV PORT=3000

# Expose default port
EXPOSE 3000

# Start command
CMD ["npm", "start"]
