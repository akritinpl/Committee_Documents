const BASE_URL = 'http://localhost:8000/authentication/v1';
const UPLOAD_URL = 'http://localhost:8000/upload/v1';
const CHAT_URL = 'http://localhost:8000/chat';
const SEARCH_URL = 'http://localhost:8000/search/v1';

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

  // Upload PDFs (multipart/form-data). Requires auth token. Returns { data: { urls, files } }.
  uploadPdfs: async (formData, token) => {
    const response = await fetch(`${UPLOAD_URL}/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
      credentials: 'include',
    });
    return handleResponse(response);
  },

  fetchPdfs: async (formData, token) => {
    const response = await fetch(`${UPLOAD_URL}/fetchdocs`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
      credentials: 'include'
    });
    return handleResponse(response)
  },

  deletePdf: async (formData, token) => {
    const response = await fetch(`${UPLOAD_URL}/deletedoc`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
      credentials: 'include'
    });
    return handleResponse(response)
  },

  searchDocs: async (params) => {
    const response = await fetch(`${SEARCH_URL}/search?${params}`, {
      method: 'GET',
      credentials: 'include',
    });
    return handleResponse(response);
  },

  sendChatQuery: async (body, token, signal) => {
    const response = await fetch(`${CHAT_URL}/query/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(body),
      credentials: 'include',
      signal,
    });
    return handleResponse(response);
  },

  getSessions: async (token) => {
    const response = await fetch(`${CHAT_URL}/sessions/?_=${Date.now()}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
      cache: 'no-store',
    });
    return handleResponse(response);
  },

  deleteSession: async (sessionId, token) => {
    const response = await fetch(`${CHAT_URL}/session/${sessionId}/delete/`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (response.status === 204) return { data: null };
    return handleResponse(response);
  },

  getSessionMessages: async (sessionId, token) => {
    const response = await fetch(`${CHAT_URL}/session/${sessionId}/messages/`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    return handleResponse(response);
  },

  renameSession: async (sessionId, title, token) => {
    const response = await fetch(`${CHAT_URL}/session/${sessionId}/`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ title }),
      credentials: 'include'
    });
    return handleResponse(response);
  },

  getCostOverview: async (token, filters = {}) => {
    const params = new URLSearchParams();
    if (filters.model) params.set("model", filters.model);
    if (filters.size) params.set("size", filters.size);
    if (filters.runId) params.set("run_id", filters.runId);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(`${CHAT_URL}/costs/overview/${suffix}`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
      cache: "no-store",
    });
    return handleResponse(response);
  },

  runCostTests: async (token, model = "", queries = []) => {
    const response = await fetch(`${CHAT_URL}/costs/run-tests/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ model, queries }),
      credentials: "include",
    });
    return handleResponse(response);
  },

  downloadCostCsv: async (token) => {
    const response = await fetch(`${CHAT_URL}/costs/export/csv/`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!response.ok) {
      const data = await response.json();
      throw { response: { data, status: response.status } };
    }
    return response.blob();
  },

  checkOnCampus: async() => {
    const res = await fetch(`${BASE_URL}/checkip/`, {
      method: "GET",
      credentials: 'include'
    });
    if (!res.ok) throw new Error('Request failed');
    const data = await res.json();
    return data.on_campus;
  }

};

export default api;