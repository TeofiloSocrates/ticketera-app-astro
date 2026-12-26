//src/types/types.auth.ts
import { z } from 'astro:content'
// Esquema del usuario devuelto por WordPress REST API
export const userSchema = z.object({
    id: z.number(),
    name: z.string(),
    email: z.string().optional(),
    role: z.string(),
})