import type { APIRoute } from 'astro';

const apiBase = import.meta.env.PUBLIC_API_URL_BASE;
const internalSecret = import.meta.env.RCU_INTERNAL_API_SECRET;

export const GET: APIRoute = async ({ params, cookies }) => {
  // 1. Validar los identificadores recibidos.
  const orderId = params.orderId;
  const itemId = params.itemId;
  const imageId = params.imageId;

  if (
    !orderId || !/^[1-9]\d*$/.test(orderId) ||
    !itemId || !/^[1-9]\d*$/.test(itemId) ||
    !imageId || !/^[1-9]\d*$/.test(imageId)
  ) {
    return new Response('Referencia de imagen no válida.', {
      status: 400,
    });
  }

  // 2. Comprobar la configuración del servidor.
  if (!apiBase || !internalSecret) {
    return new Response('El servicio de imágenes no está configurado.', {
      status: 500,
    });
  }

  // 3. Recuperar la sesión OTP privada.
  const customerToken = cookies.get(
    'RCU_CUSTOMER_TRACKING_SESSION'
  )?.value;

  if (!customerToken) {
    return new Response('Tu sesión de seguimiento ha expirado.', {
      status: 401,
    });
  }

  // 4. Construir la dirección del endpoint privado de WordPress.
  const base = apiBase.replace(/\/+$/, '');

  const imageUrl =
    `${base}/ticketera/v2/customer/orders/${orderId}` +
    `/items/${itemId}/images/${imageId}`;

  let upstream: Response;

  try {
    upstream = await fetch(imageUrl, {
      method: 'GET',
      headers: {
        'X-RCU-Internal-Key': internalSecret,
        'X-RCU-Customer-Session': customerToken,
      },
      cache: 'no-store',
    });
  } catch {
    return new Response('No se pudo conectar con el servidor de imágenes.', {
      status: 502,
    });
  }

  // 5. Si WordPress rechaza la solicitud, conservar su estado
  // y devolver su mensaje de error cuando esté disponible.
  if (!upstream.ok) {
    const errorBody = await upstream.text();

    return new Response(errorBody || 'No se pudo recuperar la imagen.', {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
      },
    });
  }

  // 6. Comprobar que WordPress realmente entregó una imagen.
  const contentType = upstream.headers.get('Content-Type') || '';

  if (!['image/png', 'image/jpeg'].includes(contentType.split(';')[0].trim().toLowerCase())) {
    return new Response('El servidor no devolvió una imagen válida.', {
      status: 502,
    });
  }

  // 7. Entregar el contenido binario al navegador.
  const headers = new Headers({
    'Content-Type': contentType,
    'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });

  const contentLength = upstream.headers.get('Content-Length');

  if (contentLength && /^\d+$/.test(contentLength)) {
    headers.set('Content-Length', contentLength);
  }

  return new Response(upstream.body, {
    status: 200,
    headers,
  });
};