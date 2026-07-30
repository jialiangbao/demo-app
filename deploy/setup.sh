#!/usr/bin/env bash
# ============================================================
# First-time setup script for the test machine.
#
# Run this ONCE on the test machine to:
# 1. Install Docker + Docker Compose (if not present)
# 2. Create deploy directory
# 3. Download docker-compose.yml
# 4. Create .env template (fill in secrets manually)
# 5. Login to ghcr.io for image pulls
# ============================================================
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# ---- Config (edit these) ----
GITHUB_USER="YOUR_GITHUB_USERNAME"       # e.g. "octocat"
GITHUB_REPO="demo-app"                   # repo name
BRANCH="main"
GHCR_USER="YOUR_GITHUB_USERNAME"
GHCR_TOKEN=""                             # GitHub personal access token (read:packages)
# -----------------------------

DEPLOY_DIR="${DEPLOY_DIR:-/opt/demo-app}"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Demo App — Test Machine Setup${NC}"
echo -e "${GREEN}========================================${NC}"

# 1. Check / install Docker
if ! command -v docker &>/dev/null; then
    echo -e "${YELLOW}Installing Docker...${NC}"
    curl -fsSL https://get.docker.com | sh
    sudo systemctl enable docker
    sudo systemctl start docker
    sudo usermod -aG docker "$USER"
    echo -e "${GREEN}Docker installed. You may need to re-login for group changes.${NC}"
else
    echo -e "${GREEN}[OK] Docker is installed.${NC}"
fi

# 2. Create deploy directory
echo "Creating deploy directory: ${DEPLOY_DIR}"
sudo mkdir -p "${DEPLOY_DIR}"
sudo chown "$(whoami):$(whoami)" "${DEPLOY_DIR}"
cd "${DEPLOY_DIR}"

# 3. Download docker-compose.yml from GitHub
echo "Downloading docker-compose.yml..."
RAW_URL="https://raw.githubusercontent.com/${GITHUB_USER}/${GITHUB_REPO}/${BRANCH}/docker-compose.yml"
curl -fsSL "${RAW_URL}" -o docker-compose.yml
echo -e "${GREEN}[OK] docker-compose.yml downloaded.${NC}"

# 4. Create .env
if [ ! -f .env ]; then
    echo "Creating .env..."
    cat > .env << 'ENVEOF'
# Demo App Environment — test machine
SECRET_KEY=change-me-to-a-random-string-64-chars
DJANGO_DEBUG=false

DB_ENGINE=postgresql
POSTGRES_USER=demo
POSTGRES_PASSWORD=demo
POSTGRES_DB=demo
POSTGRES_HOST=postgresql
POSTGRES_PORT=5432

BACKEND_PORT=8000
FRONTEND_PORT=80
ENVEOF
    echo -e "${YELLOW}[!] .env created with defaults — update SECRET_KEY and passwords!${NC}"
else
    echo -e "${GREEN}[OK] .env already exists.${NC}"
fi

# 5. ghcr.io login
if [ -n "${GHCR_TOKEN}" ]; then
    echo "Logging into ghcr.io..."
    echo "${GHCR_TOKEN}" | docker login ghcr.io -u "${GHCR_USER}" --password-stdin
    echo -e "${GREEN}[OK] ghcr.io login done.${NC}"
else
    echo -e "${YELLOW}[!] GHCR_TOKEN not set — skip ghcr.io login.${NC}"
    echo "    Set GHCR_TOKEN at top of this script and re-run."
    echo "    Or run manually: docker login ghcr.io"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN} Setup complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Next steps:"
echo "  1. Edit ${DEPLOY_DIR}/.env — set SECRET_KEY and passwords"
echo "  2. Start services:"
echo "       cd ${DEPLOY_DIR}"
echo "       GH_REPO_OWNER=${GITHUB_USER} IMAGE_TAG=latest docker compose up -d"
echo ""
echo "  The CI pipeline will auto-deploy on every push to ${BRANCH}."
