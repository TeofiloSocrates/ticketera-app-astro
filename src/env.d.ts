/// <references types="astro/client">
//Extiende los tipos globalesde astro para registrar `ctx.locals.user`,
//que se setea en middleware vara verificar la sesion
declare namespace App {
    interface Locals {
        user : {
            id: number;
            name: string;
            email?: string;
            role: string;
        }
    }
}