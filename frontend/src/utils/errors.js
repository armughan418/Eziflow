import axios from 'axios';
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
    if (axios.isAxiosError(error)) {
        return error.response?.data?.message || fallback;
    }
    return error instanceof Error ? error.message : fallback;
}
export function passwordSchemaError(value) {
    if (value.length < 12)
        return 'Use at least 12 characters.';
    if (new TextEncoder().encode(value).length > 72)
        return 'Password must be no more than 72 UTF-8 bytes.';
    return undefined;
}
