let csrf;
let sessionRequest;

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET' && csrf) headers['X-CSRF-Token'] = csrf;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch('/api' + path, {
      method, signal, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Не удалось связаться с сервером. Проверьте подключение и повторите.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error?.message || 'Сервер не смог обработать запрос.');
    error.status = response.status;
    throw error;
  }
  if (data.csrf_token) csrf = data.csrf_token;
  return data;
}

export function getSession() {
  if (!sessionRequest) {
    sessionRequest = request('/auth/me').finally(() => { sessionRequest = undefined; });
  }
  return sessionRequest;
}

export async function api(path, options = {}) {
  if (!options.method || options.method === 'GET') return request(path, options);
  if (!csrf) await getSession();
  try {
    return await request(path, options);
  } catch (error) {
    if (error.status !== 403 || !error.message.startsWith('Токен CSRF')) throw error;
    await getSession();
    return request(path, options);
  }
}

export function query(path, parameters) {
  const search = new URLSearchParams(Object.entries(parameters).filter(([, value]) =>
    value !== undefined && value !== null && value !== ''));
  return search.size ? path + '?' + search : path;
}

export async function allPages(path, { signal } = {}) {
  const separator = path.includes('?') ? '&' : '?';
  const load = (page) => api(path + separator + 'per_page=100&page=' + page, { signal });
  const first = await load(1);
  const items = [...first.items];
  for (let page = 2; page <= first.pages; page += 1) {
    items.push(...(await load(page)).items);
  }
  return items;
}
