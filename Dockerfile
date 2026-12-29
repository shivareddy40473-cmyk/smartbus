# SmartBus full-stack image: Express API serves the built React frontend.
# Runs the local backend demo (in-memory data + demo auth). Do not use
# DEMO_AUTH=true for a public production deployment; use Firebase mode there.

# Stage 1: build the React frontend
FROM node:22-alpine AS frontend-build
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN npm ci --prefix frontend
COPY frontend ./frontend
ARG VITE_API_BASE_URL=/api
ARG VITE_DEMO_AUTH=true
ARG VITE_BASE_PATH=/
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_DEMO_AUTH=$VITE_DEMO_AUTH \
    VITE_BASE_PATH=$VITE_BASE_PATH
RUN npm run build --prefix frontend

# Stage 2: runtime (Express API + static frontend)
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=development \
    PORT=4000 \
    DEMO_AUTH=true \
    DEMO_SIM_INTERVAL_MS=5000 \
    CORS_ORIGIN=http://localhost:4000
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --omit=dev --prefix backend
COPY backend ./backend
COPY --from=frontend-build /build/frontend/dist ./frontend/dist
USER node
EXPOSE 4000
CMD ["node", "backend/server.js"]
