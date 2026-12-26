//Formatea la fecha/hora recibida desde WordPress
export const formatDateTime = (dateTime: string | null | undefined): string => {
        if (!dateTime) {
            return ''
        }
        const [date, time] = dateTime.split(' ')
        if (!date || !time) {
            return dateTime
        }
        const [year] = date.split('-')
        return `${year} - ${time}`
    }