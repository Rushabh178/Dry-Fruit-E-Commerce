export function createApiResponse({ message, data = null, meta = null }) {
  return {
    success: true,
    message,
    data,
    meta
  };
}

export function createApiError({ message, details = null }) {
  return {
    success: false,
    message,
    details
  };
}
