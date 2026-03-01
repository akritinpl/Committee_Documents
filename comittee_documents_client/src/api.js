const BASE_URL = 'http://localhost:8000/authentication/v1';

const api = {
  post: async (endpoint, body) => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) throw { response: { data } };
    return { data };
  },

  get: async (endpoint, token) => {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await response.json();
    if (!response.ok) throw { response: { data } };
    return { data };
  }
};

export default api;