const BASE_URL = 'http://localhost:8000/authentication/v1';

async function handleResponse(response) {
  const data = await response.json();

  if (!response.ok) {
    // mirror the shape used elsewhere in the app
    throw { response: { data, status: response.status } };
  }

  return { data };
}

const api = {
  post: async (endpoint, body) => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // Needed so the browser will store and send the HttpOnly refresh cookie
      credentials: 'include',
    });

    return handleResponse(response);
  },

  get: async (endpoint, token) => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });

    return handleResponse(response);
  },

  // Uses the HttpOnly refresh cookie to obtain a new access token
  refreshAccessToken: async () => {
    const response = await fetch(`${BASE_URL}/api/token/refresh`, {
      method: 'POST',
      credentials: 'include',
    });

    return handleResponse(response);
  },
};

export default api;