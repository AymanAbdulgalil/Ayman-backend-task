.PHONY: up up-prod down down-v build logs logs-app ps \
        shell-app shell-db \
        migrate migrate-add reset \
        sqlx-prepare gen-secrets \
        lint fmt test help

.DEFAULT_GOAL := help

sqlx-prepare: ## Regenerate .sqlx/ query cache — run after any query change
	export $(grep -v '^#' .env | xargs) && docker compose up --build -d postgres
	@echo "Waiting for Postgres..."
	@until docker compose exec postgres pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB} >/dev/null 2>&1; do \
	  sleep 1; \
	done
	cd app && DATABASE_URL=postgres://$${POSTGRES_USER}:$${POSTGRES_PASSWORD}@localhost:5432/$${POSTGRES_DB} \
	  cargo sqlx prepare
	@echo "Done — commit the .sqlx/ directory."


up:           ## Start all services in dev mode (with override)
	docker compose up --build

up-prod:      ## Start all services in prod mode (no override, detached)
	docker compose -f docker-compose.yml up --build -d

down:         ## Stop and remove containers
	docker compose down

down-v:       ## Stop and remove containers + volumes (wipes DB!)
	docker compose down -v

build:        ## Build images without starting
	docker compose build

logs:         ## Follow logs for all services
	docker compose logs -f

logs-app:     ## Follow app logs only
	docker compose logs -f app

ps:           ## Show running containers
	docker compose ps


shell-app:    ## Open a shell in the app container
	docker compose exec app /bin/sh

shell-db:     ## Open psql in the postgres container
	docker compose exec postgres psql -U $${POSTGRES_USER} -d $${POSTGRES_DB}


migrate:      ## Run sqlx migrations (inside running app container)
	docker compose exec app sqlx migrate run

migrate-add:  ## Create a new migration — usage: make migrate-add NAME=add_index
	docker compose exec app sqlx migrate add $(NAME)

reset:        ## Wipe DB and re-init (waits for postgres to be healthy)
	docker compose down -v
	docker compose up -d postgres
	@echo "Waiting for Postgres to be healthy..."
	@until docker compose exec postgres pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB} >/dev/null 2>&1; do \
	  sleep 1; \
	done
	@echo "Postgres is ready."
	docker compose up -d


gen-secrets:  ## Print freshly generated JWT secrets (copy into .env)
	@echo "JWT_ACCESS_SECRET=$$(openssl rand -hex 64)"
	@echo "JWT_REFRESH_SECRET=$$(openssl rand -hex 64)"


lint:         ## Run clippy
	cd app && cargo clippy -- -D warnings

fmt:          ## Format code
	cd app && cargo fmt

test:         ## Run tests
	cd app && cargo test


help:         ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*##' $(MAKEFILE_LIST) | \
	  awk 'BEGIN{FS=":.*##"}{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'