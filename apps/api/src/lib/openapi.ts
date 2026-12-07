import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import {
  apiErrorSchema,
  healthResponseSchema,
  pingResponseSchema,
  readinessResponseSchema,
} from '@skillswap/shared';
import { z } from 'zod';

extendZodWithOpenApi(z);

export function buildOpenApiSpec() {
  const registry = new OpenAPIRegistry();

  registry.registerPath({
    method: 'get',
    path: '/health',
    summary: 'Liveness probe',
    responses: {
      200: {
        description: 'API is alive',
        content: { 'application/json': { schema: healthResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/health/ready',
    summary: 'Readiness probe including PostgreSQL latency and migration version',
    responses: {
      200: {
        description: 'Database is reachable and ready',
        content: { 'application/json': { schema: readinessResponseSchema } },
      },
      503: {
        description: 'Database unavailable',
        content: { 'application/json': { schema: apiErrorSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/ping',
    summary: 'Versioned API connectivity check',
    responses: {
      200: {
        description: 'Ping response',
        content: { 'application/json': { schema: pingResponseSchema } },
      },
    },
  });

  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'SkillSwap – Peer Learning Redefined API',
      version: '0.1.0',
      description: 'Peer-to-peer skill exchange platform API',
      contact: {
        name: 'Tushar Bhardwaj',
        email: 'bhardwajtusharbworks@gmail.com',
        url: 'https://www.linkedin.com/in/tushar-bhardwaj-55a240318',
      },
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
  });
}
