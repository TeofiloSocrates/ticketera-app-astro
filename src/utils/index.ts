import type { OrderItem } from "@/types"
//Formatea el numero como moneda
export function formatCurrency(amount: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD'
    }).format(amount)
}
//Convierte a minuscual solo el primer caracter de un string
//usado para generar keys
export function tolowerFirstChar(str: string) {
    return str.charAt(0).toLowerCase()
}
//Calcula el total de items del pedido sumando las camtidades
export const calculateTotal = (order: OrderItem[]) => order.reduce((total, item) => total + (item.quantity) ,0)
//Genera un string HTML resumiendo el contenido del pedido
export function formatOrder(order: OrderItem[]) {
    let contents = ''
    order.map(item => {
        contents +=  `<li><span class="font-bold">${item.quantity} x</span> - ${item.name}</li>`
    })
    return contents
}
//Normaliza null/undefined a cadena vacia
//usado en esquemas zod
export function nullToEmptyString(arg: unknown) {
    return arg ?? ''
}
//Compara si un href coincide con la categoria actual, para resaltar el link de navegacion
export const currentPage = (href: string, category: string) => href === category 