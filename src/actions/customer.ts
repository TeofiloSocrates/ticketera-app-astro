//src/actions/customer.ts
import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro:schema';

const apiBase = import.meta.env.PUBLIC_API_URL_BASE;
const internalSecret = import.meta.env.RCU_INTERNAL_API_SECRET;

/**
 * Esquema de validación de un ticket del seguimiento.
 */
const CustomerOrderItemSchema = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  service_id: z.number().int().nonnegative(),
  status: z.string(),
  priority: z.string(),
  quantity: z.number().int().nonnegative(),
  description: z.string(),
  created_at: z.string(),
  resolved_at: z.string(),
  cancelled_at: z.string(),
  solution: z.string(),
  has_images: z.boolean(),
  image_ids: z.array(z.number()).default([]),
});

/**
 * Esquema de validación de una orden.
 */
const CustomerOrderSchema = z.object({
  id: z.number().int().positive(),
  created_at: z.string(),
  status: z.string(),
  description: z.string(),
  total: z.number().int().nonnegative(),
  items_count: z.number().int().nonnegative(),
  items: z.array(CustomerOrderItemSchema),
});

/**
 * Esquema de la respuesta del endpoint de seguimiento.
 */
const CustomerOrdersResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  orders: z.array(CustomerOrderSchema),
});

/**
 * Esquema de los datos institucionales del cliente.
 */
const CustomerProfileSchema = z.object({
  success: z.literal(true),
  customer: z.object({
    first_name: z.string(),
    last_name: z.string(),
    email: z.string(),
    phone: z.string(),
    job_title: z.string(),
    user_function: z.string(),
    school: z.string(),
    office: z.string(),
    dependency: z.string(),
  }),
});

function getSessionCookieName(
  purpose: 'create_order' | 'tracking'
) {
  return purpose === 'create_order'
    ? 'RCU_CUSTOMER_CREATE_SESSION'
    : 'RCU_CUSTOMER_TRACKING_SESSION';
}

function getInternalHeaders() {
  if (!internalSecret) {
    throw new ActionError({
      message: 'La autenticación interna no está configurada.',
      code: 'INTERNAL_SERVER_ERROR',
    });
  }

  return {
    'Content-Type': 'application/json',
    'X-RCU-Internal-Key': internalSecret,
  };
}

export const customer = {
  requestOtp: defineAction({
    accept: 'json',

    input: z.object({
      dni: z.string().regex(
        /^\d{8}$/,
        'El DNI debe tener 8 dígitos.'
      ),
      purpose: z.enum(['create_order', 'tracking']),
    }),

    handler: async ({ dni, purpose }) => {
      if (!apiBase) {
        throw new ActionError({
          message: 'No está configurada la dirección de la API.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      let response: Response;

      try {
        response = await fetch(
          `${apiBase}/ticketera/v2/customer/otp/request`,
          {
            method: 'POST',
            headers: getInternalHeaders(),
            body: JSON.stringify({ dni, purpose }),
            cache: 'no-store',
          }
        );
      } catch (error) {
        if (error instanceof ActionError) throw error;

        throw new ActionError({
          message: 'No se pudo conectar con el servidor. Inténtalo nuevamente.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new ActionError({
          message: data?.message ?? 'No se pudo solicitar el código.',
          code:
            response.status === 429
              ? 'TOO_MANY_REQUESTS'
              : response.status === 403
                ? 'FORBIDDEN'
                : 'BAD_REQUEST',
        });
      }

      return {
        challengeId: Number(data.challenge_id),
        message: String(data.message),
        expiresIn: Number(data.expires_in),
      };
    },
  }),

  verifyOtp: defineAction({
    accept: 'json',

    input: z.object({
      challengeId: z.number().int().positive(),
      code: z.string().regex(
        /^\d{6}$/,
        'El código debe tener 6 dígitos.'
      ),
      purpose: z.enum(['create_order', 'tracking']),
    }),

    handler: async (
      { challengeId, code, purpose },
      context
    ) => {
      if (!apiBase) {
        throw new ActionError({
          message: 'No está configurada la dirección de la API.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      let response: Response;

      try {
        response = await fetch(
          `${apiBase}/ticketera/v2/customer/otp/verify`,
          {
            method: 'POST',
            headers: getInternalHeaders(),
            body: JSON.stringify({
              challenge_id: challengeId,
              code,
            }),
            cache: 'no-store',
          }
        );
      } catch (error) {
        if (error instanceof ActionError) throw error;

        throw new ActionError({
          message: 'No se pudo conectar con el servidor. Inténtalo nuevamente.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.session_token) {
        throw new ActionError({
          message:
            data?.message ??
            'El código no es válido o ha vencido.',
          code:
            response.status === 403
              ? 'FORBIDDEN'
              : 'BAD_REQUEST',
        });
      }

      if (data.scope !== purpose) {
        throw new ActionError({
          message:
            'El código pertenece a otro proceso. Solicita uno nuevo.',
          code: 'BAD_REQUEST',
        });
      }

      const sessionToken = String(data.session_token);

      if (!/^[a-f0-9]{64}$/i.test(sessionToken)) {
        throw new ActionError({
          message: 'El servidor devolvió una sesión no válida.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const expiresIn = Number(data.expires_in);

      if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
        throw new ActionError({
          message: 'La duración de la sesión no es válida.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      // El token se guarda exclusivamente en una cookie httpOnly.
      // Nunca se devuelve al navegador como dato JSON.
      context.cookies.set(
        getSessionCookieName(purpose),
        sessionToken,
        {
          httpOnly: true,
          secure: import.meta.env.PROD,
          sameSite: 'strict',
          path: '/',
          maxAge: Math.min(expiresIn, 1800),
        }
      );

      return {
        success: true,
        purpose,
        customer:
          purpose === 'create_order'
            ? data.customer
            : null,
        message:
          purpose === 'create_order'
            ? 'Tu identidad fue verificada correctamente.'
            : 'Acceso de seguimiento verificado correctamente.',
      };
    },
  }),

  /**
   * Recupera las órdenes del cliente autenticado mediante OTP.
   */
  getOrders: defineAction({
    accept: 'json',

    input: z.object({}),

    handler: async (_input, context) => {
      if (!apiBase) {
        throw new ActionError({
          message: 'No está configurada la dirección de la API.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      // Recuperar la sesión privada de seguimiento.
      const customerToken = context.cookies.get(
        getSessionCookieName('tracking')
      )?.value;

      if (!customerToken) {
        throw new ActionError({
          message: 'Tu sesión de seguimiento ha expirado. Verifica nuevamente tu identidad.',
          code: 'UNAUTHORIZED',
        });
      }

      let response: Response;

      try {
        response = await fetch(
          `${apiBase}/ticketera/v2/customer/orders`,
          {
            method: 'GET',
            headers: {
              ...getInternalHeaders(),
              'X-RCU-Customer-Session': customerToken,
            },
            cache: 'no-store',
          }
        );
      } catch (error) {
        if (error instanceof ActionError) throw error;

        throw new ActionError({
          message: 'No se pudo conectar con el servidor de seguimiento.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof data?.message === 'string'
            ? data.message
            : 'No se pudieron recuperar tus órdenes.';

        throw new ActionError({
          message,
          code:
            response.status === 401
              ? 'UNAUTHORIZED'
              : response.status === 403
                ? 'FORBIDDEN'
                : response.status === 429
                  ? 'TOO_MANY_REQUESTS'
                  : response.status >= 500
                    ? 'INTERNAL_SERVER_ERROR'
                    : 'BAD_REQUEST',
        });
      }

      // Validar la estructura recibida desde WordPress.
      const parsed = CustomerOrdersResponseSchema.safeParse(data);

      if (!parsed.success) {
        console.error(
          'Respuesta de seguimiento no válida:',
          parsed.error
        );

        throw new ActionError({
          message: 'El servidor devolvió información de seguimiento no válida.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      return parsed.data;
    },
  }),

  /**
   * Recupera los datos institucionales del cliente autenticado
   * mediante OTP para el proceso de creación de órdenes.
   */
  getCreateOrderCustomer: defineAction({
    accept: 'json',

    input: z.object({}),

    handler: async (_input, context) => {
      if (!apiBase) {
        throw new ActionError({
          message: 'No está configurada la dirección de la API.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      // Recuperar la sesión privada de creación de órdenes.
      const customerToken = context.cookies.get(
        getSessionCookieName('create_order')
      )?.value;

      if (!customerToken) {
        throw new ActionError({
          message: 'Tu sesión ha expirado. Verifica nuevamente tu identidad.',
          code: 'UNAUTHORIZED',
        });
      }

      let response: Response;

      try {
        response = await fetch(
          `${apiBase}/ticketera/v2/customer/profile`,
          {
            method: 'GET',
            headers: {
              ...getInternalHeaders(),
              'X-RCU-Customer-Session': customerToken,
            },
            cache: 'no-store',
          }
        );
      } catch (error) {
        if (error instanceof ActionError) throw error;

        throw new ActionError({
          message: 'No se pudo conectar con el servidor. Inténtalo nuevamente.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new ActionError({
          message:
            typeof data?.message === 'string'
              ? data.message
              : 'No se pudieron recuperar tus datos institucionales.',
          code:
            response.status === 401
              ? 'UNAUTHORIZED'
              : response.status === 403
                ? 'FORBIDDEN'
                : response.status === 429
                  ? 'TOO_MANY_REQUESTS'
                  : response.status >= 500
                    ? 'INTERNAL_SERVER_ERROR'
                    : 'BAD_REQUEST',
        });
      }

      // Validar la respuesta del endpoint de WordPress.
      const parsed = CustomerProfileSchema.safeParse(data);

      if (!parsed.success) {
        console.error(
          'Respuesta del perfil del cliente no válida:',
          parsed.error
        );

        throw new ActionError({
          message: 'El servidor devolvió datos institucionales no válidos.',
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      return parsed.data.customer;
    },
  }),
};