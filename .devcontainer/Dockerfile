# Node LTS, which is what .github/workflows/ci.yml asks for via `lts/*`.
FROM mcr.microsoft.com/devcontainers/typescript-node:24-bookworm

# pnpm 10, matching the pnpm/action-setup version in CI. The repo carries a
# pnpm-lock.yaml and a pnpm-workspace.yaml (publicHoistPattern for the eslint
# plugins), so npm and yarn will not reproduce the CI install.
RUN su node -c "npm install -g pnpm@10"
