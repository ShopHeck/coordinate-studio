-- PostgreSQL requires an added enum value to commit before later migrations
-- reference it in table constraints.
ALTER TYPE "FulfillmentMethod" ADD VALUE 'PROVIDER_MANAGED';
