const API_BASE = import.meta.env.VITE_API_URL || '';

const getToken = () => localStorage.getItem('auth_token');

async function apiFetch(url, options = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (networkErr) {
    const error = new Error('Network error — check your connection');
    error.status = 0;
    throw error;
  }

  // 401 → session expired, force re-login
  if (res.status === 401) {
    localStorage.removeItem('auth_token');
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    const error = new Error('Session expired — please log in again');
    error.status = 401;
    throw error;
  }

  // 403 → authenticated but not allowed
  if (res.status === 403) {
    const error = new Error('You do not have permission to perform this action');
    error.status = 403;
    throw error;
  }

  // 404 → resource not found, return null rather than crashing callers
  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: `Server error (${res.status})` }));
    const error = new Error(err.message || err.error || `Request failed (${res.status})`);
    error.status = res.status;
    error.data = err;
    throw error;
  }

  if (res.status === 204 || res.headers.get('content-length') === '0') return null;
  return res.json().catch(() => null);
}

function createEntityClient(entityName) {
  return {
    list: (filterStr = '', limit = 1000) =>
      apiFetch(`/api/entities/${entityName}?limit=${limit}`),

    filter: (fields) =>
      apiFetch(`/api/entities/${entityName}/filter`, {
        method: 'POST',
        body: JSON.stringify(fields),
      }),

    get: (id) => apiFetch(`/api/entities/${entityName}/${id}`),

    create: (data) =>
      apiFetch(`/api/entities/${entityName}`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id, data) =>
      apiFetch(`/api/entities/${entityName}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id) =>
      apiFetch(`/api/entities/${entityName}/${id}`, {
        method: 'DELETE',
      }),
  };
}

const entities = new Proxy({}, {
  get(_, entityName) {
    return createEntityClient(entityName);
  },
});

const functions = {
  invoke: async (name, params = {}) => {
    const result = await apiFetch(`/api/functions/${name}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return { data: result };
  },
};

const auth = {
  me: () => apiFetch('/api/auth/me'),

  logout: () => {
    localStorage.removeItem('auth_token');
    window.location.href = '/login';
  },

  redirectToLogin: () => {
    window.location.href = '/login';
  },
};

export const api = { entities, functions, auth };

export const callFunction = (name, params, method = 'POST') =>
  apiFetch(`/api/functions/${name}`, method === 'GET' ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(params || {}) });
