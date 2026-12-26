//src/actions/upload.ts
import { UploadedImageSchema } from "@/types";
import { ActionError, defineAction } from "astro:actions";
export const upload = {
    // Sube una imagen mediante el endpoint privado de RCU.
    uploadImage: defineAction({
        accept: "form",

        handler: async (input, ctx) => {

            // 1. Obtener la sesión OTP privada del cliente.
            const customerSession = ctx.cookies.get(
                "RCU_CUSTOMER_CREATE_SESSION"
            )?.value;

            if (!customerSession) {
                throw new ActionError({
                    message: "Tu sesión ha vencido. Verifica nuevamente tu correo.",
                    code: "UNAUTHORIZED"
                });
            }

            // 2. Obtener la configuración privada del servidor Astro.
            const apiBase = import.meta.env.PUBLIC_API_URL_BASE;
            const internalSecret = import.meta.env.RCU_INTERNAL_API_SECRET;

            if (!apiBase || !internalSecret) {
                console.error(
                    "Falta configurar PUBLIC_API_URL_BASE o RCU_INTERNAL_API_SECRET."
                );

                throw new ActionError({
                    message: "El servicio de subida no está configurado.",
                    code: "INTERNAL_SERVER_ERROR"
                });
            }

            // 3. Construir la dirección del endpoint privado.
            const url =
                `${apiBase.replace(/\/+$/, "")}/ticketera/v2/customer/upload-image`;

            // 4. Enviar el archivo con las dos credenciales.
            // No establecer Content-Type: fetch debe generar el boundary
            // correspondiente al multipart/form-data.
            let res: Response;

            try {
                res = await fetch(url, {
                    method: "POST",
                    headers: {
                        "X-RCU-Internal-Key": internalSecret,
                        "X-RCU-Customer-Session": customerSession
                    },
                    body: input
                });
            } catch (error) {
                console.error("Error de conexión al subir imagen:", error);

                throw new ActionError({
                    message: "No se pudo conectar con el servicio de imágenes.",
                    code: "INTERNAL_SERVER_ERROR"
                });
            }

            // 5. Procesar errores de WordPress.
            if (!res.ok) {
                const errorText = await res.text();

                console.error("Error de WordPress al subir imagen:", {
                    status: res.status,
                    response: errorText
                });

                if (res.status === 401 || res.status === 403) {
                    throw new ActionError({
                        message: "Tu sesión no está autorizada. Verifica nuevamente tu correo.",
                        code: "UNAUTHORIZED"
                    });
                }

                if (res.status === 413) {
                    throw new ActionError({
                        message: "La imagen supera el tamaño máximo permitido de 5 MB.",
                        code: "BAD_REQUEST"
                    });
                }

                if (res.status === 415) {
                    throw new ActionError({
                        message: "El archivo no es una imagen JPG o PNG válida.",
                        code: "BAD_REQUEST"
                    });
                }

                throw new ActionError({
                    message: "Hubo un error al subir la imagen.",
                    code: "BAD_REQUEST"
                });
            }

            // 6. Validar la respuesta de WordPress.
            try {
                const json = await res.json();
                return UploadedImageSchema.parse(json);
            } catch (error) {
                console.error(
                    "La respuesta de WordPress no coincide con UploadedImageSchema:",
                    error
                );

                throw new ActionError({
                    message: "El servidor devolvió una respuesta de imagen no válida.",
                    code: "INTERNAL_SERVER_ERROR"
                });
            }
        }
    })
};