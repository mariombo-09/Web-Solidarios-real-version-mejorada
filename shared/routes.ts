import { z } from 'zod';
import { 
  insertContactMessageSchema, 
  insertNewsSchema, 
  insertActivitySchema, 
  insertProductSchema,
  insertPromoCodeSchema,
  insertReviewSchema,
  news, 
  activities,
  products,
  promoCodes,
  reviews
} from './schema';

export const api = {
  auth: {
    me: {
      method: 'GET' as const,
      path: '/api/me',
      responses: {
        200: z.object({ id: z.number(), username: z.string(), role: z.string() }).nullable()
      }
    }
  },
  contact: {
    submit: {
      method: 'POST' as const,
      path: '/api/contact',
      input: insertContactMessageSchema,
      responses: {
        200: z.object({ success: z.boolean() }),
        400: z.object({ message: z.string() })
      }
    }
  },
  news: {
    list: {
      method: 'GET' as const,
      path: '/api/news',
      responses: {
        200: z.array(z.custom<typeof news.$inferSelect>())
      }
    },
    get: {
      method: 'GET' as const,
      path: '/api/news/:id',
      responses: {
        200: z.custom<typeof news.$inferSelect>(),
        404: z.object({ message: z.string() })
      }
    },
    create: {
      method: 'POST' as const,
      path: '/api/admin/news',
      input: insertNewsSchema,
      responses: { 201: z.custom<typeof news.$inferSelect>(), 403: z.object({ message: z.string() }) }
    }
  },
  activities: {
    list: {
      method: 'GET' as const,
      path: '/api/activities',
      responses: {
        200: z.array(z.custom<typeof activities.$inferSelect>())
      }
    },
    create: {
      method: 'POST' as const,
      path: '/api/admin/activities',
      input: insertActivitySchema,
      responses: { 201: z.custom<typeof activities.$inferSelect>(), 403: z.object({ message: z.string() }) }
    }
  },
  store: {
    products: {
      method: 'GET' as const,
      path: '/api/products',
      responses: { 200: z.array(z.custom<typeof products.$inferSelect>()) }
    },
    createProduct: {
      method: 'POST' as const,
      path: '/api/admin/products',
      input: insertProductSchema,
      responses: { 201: z.custom<typeof products.$inferSelect>(), 403: z.object({ message: z.string() }) }
    },
    promoCodes: {
      method: 'GET' as const,
      path: '/api/admin/promo-codes',
      responses: { 200: z.array(z.custom<typeof promoCodes.$inferSelect>()) }
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
