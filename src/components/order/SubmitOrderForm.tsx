//src/components/order/SubmitOrderForm.tsx
import { useOrderStore } from "@/stores/order";
import { actions, isActionError, isInputError } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { toast } from "react-toastify";
import { useState } from "react";

// Formulario final de creación de la orden.
export default function SubmitOrderForm() {
    const { order } = useOrderStore();

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [description, setDescription] = useState("");

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (isSubmitting) return;

        if (order.length === 0) {
            toast.error("Debes agregar al menos un ticket a la orden.");
            return;
        }

        setIsSubmitting(true);

        try {
            const { data, error } = await actions.orders.createOrder({
                description: description.trim(),
                order,
            });

            // Errores de validación de los datos enviados.
            if (isInputError(error)) {
                error.issues.forEach(issue => toast.error(issue.message));
                return;
            }

            // Errores generados por la acción del servidor.
            if (isActionError(error)) {
                toast.error(error.message);
                return;
            }

            if (error || !data) {
                toast.error("No se pudo completar la creación de la orden.");
                return;
            }

            toast.success(data.message);

            // Cierra la sesión de invitado después de crear la orden.
            await actions.auth.signOut();

            // Regresa a la página inicial.
            window.setTimeout(() => {
                navigate(`${import.meta.env.BASE_URL}`);
            }, 4000);

        } catch (error) {
            console.error("[ORDER] Error al crear la orden:", error);
            toast.error("Ocurrió un error inesperado al crear la orden.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form className="mt-5" onSubmit={handleSubmit}>
            {/* Descripción general de la orden */}
            <div className="space-y-3">
                <label
                    htmlFor="description"
                    className="font-bold text-lg"
                >
                    Descripción general (opcional):
                </label>

                <textarea
                    id="description"
                    name="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Agregue información adicional sobre su solicitud..."
                    maxLength={2000}
                    rows={4}
                    disabled={isSubmitting}
                    className="border border-gray-300 p-3 w-full rounded-xl resize-y disabled:bg-gray-100"
                />

                <p className="text-sm text-gray-500 text-right">
                    {description.length}/2000 caracteres
                </p>
            </div>

            {/* Botón de creación */}
            <button
                className={`text-white w-full rounded-xl py-3 mt-5 text-lg font-bold uppercase ${
                    isSubmitting
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-orange-600 hover:bg-orange-700 cursor-pointer"
                }`}
                type="submit"
                disabled={isSubmitting || order.length === 0}
            >
                {isSubmitting
                    ? "Procesando pedido..."
                    : "Realizar pedido"}
            </button>
        </form>
    );
}