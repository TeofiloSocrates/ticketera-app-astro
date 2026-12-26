export function formatDuration(minutes: number): string {
    if (!Number.isFinite(minutes) || minutes <= 0) {
        return "0 min";
    }
    const roundedMinutes = Math.round(minutes);
    const days = Math.floor(roundedMinutes / (60 * 24));
    const hours = Math.floor((roundedMinutes % (60 * 24)) / 60);
    const mins = roundedMinutes % 60;
    const parts: string[] = [];

    if (days > 0) {
        parts.push(`${days} d`);
    }
    if (hours > 0) {
        parts.push(`${hours} h`);
    }
    if (mins > 0 || parts.length === 0) {
        parts.push(`${mins} min`);
    }
    return parts.join(" ");
}
export function truncateLabel(value: string, maxLength: number): string {
    if (value.length <= maxLength) {
        return value;
    }
    return `${value.substring(0, maxLength - 1)}...`;
}

export function escapeXML(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;")
}