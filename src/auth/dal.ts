//src/auth/dal.ts
import { userSchema } from "@/types/types.auth"
//Credenciales predifinidas para el inicio de sesión como inivitado 
export const guestCredentials = {
    "username": import.meta.env.GUEST_USER,
    "password": import.meta.env.GUEST_PASSWORD
}
//Verifica la validez del token de sesión consultando el endponit /user/me
export const verifySession = async (token: string) => {
    //Si no hay token, no hay sesión que verificar
    if(!token) return {user:null}
    //Consulta el endpoint de usuario actual usando el token como Bearer 
    try {
        const res = await fetch(`${import.meta.env.PUBLIC_API_URL}/users/me?context=edit`, {
            headers: {
                'Authorization' : `Bearer ${token}`
            },
            signal: AbortSignal.timeout(8000),
        });
        //Si la respuesta no es exitosa, no hay usuario
        if(!res.ok) {
            return { user: null };
        }
        //Intenta parsear el body como JSON, si falla se considera inválida
        let json;
        try {
            json = await res.json();
        } catch {
            return { user: null}
        }
        //Valida la forma del objeto recibido contra el esquema esperado del usuario
        const user = userSchema.safeParse(json);
        //Si no cumple el esquema, se descarta como sesión inválida
        if(!user.success) { 
            return { user: null };
        }
        //devuelve el usuario ya validado y tipeado
        return { user: user.data };
    } catch (error) {
        console.error("Error al verificar la sesión:", error);
        return { user: null };
    }
};