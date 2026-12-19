/* =====================================================
   TIME ECHO PLATFORMER — supabase-client.js
   Thin REST wrapper around Supabase.
   ===================================================== */
window.TEP = window.TEP || {};
const SUPABASE_URL = 'https://bjxexkbfzvqjdizxchhk.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJqeGV4a2JmenZxamRpenhjaGhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcwMTQ4MjQsImV4cCI6MjA5MjU5MDgyNH0.CdCcu7e14CHMtG4bOzql8XCwuGDcQtTiSQE0IDBd5UU';

TEP.DB = (() => {
  let accessToken = SUPABASE_ANON;
  let lastError = null;

  function headers(extra = {}) {
    return {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON,
      'Authorization': `Bearer ${accessToken}`,
      ...extra,
    };
  }

  async function restFetch(path, opts = {}) {
    try {
      const url = `${SUPABASE_URL}/rest/v1/${path}`;
      const mergedOpts = {
        ...opts,
        headers: { ...headers(), ...(opts.headers || {}) },
      };
      const res = await fetch(url, mergedOpts);
      if (!res.ok) {
        const errText = await res.text();
        lastError = { status: res.status, message: errText };
        console.warn('[DB]', res.status, errText);
        return null;
      }
      lastError = null;
      const body = await res.text();
      if (!body) return [];
      try { return JSON.parse(body); }
      catch (_) { return body; }
    } catch (e) {
      console.warn('[DB] fetch error:', e);
      return null;
    }
  }

  async function authFetch(endpoint, body) {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Auth failed', msg: data.error_description || data.msg || '' };
      }
      return data;
    } catch (e) {
      console.warn('[Auth] error:', e);
      return { error: e.message };
    }
  }

  return {
    setToken(tok) {
      accessToken = tok || SUPABASE_ANON;
    },
    getLastError() { return lastError; },
    async healthCheck() {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id&limit=1`, {
          method: 'GET', headers: headers()
        });
        lastError = res.ok ? null : { status: res.status, message: await res.text() };
        return { ok: res.ok, status: res.status, configured: true };
      } catch (e) {
        lastError = { status: 0, message: e.message };
        return { ok: false, status: 0, configured: true, message: e.message };
      }
    },

    // ── Auth ────────────────────────────────────────────
    async signUp(email, password) {
      return authFetch('signup', { email, password });
    },

    async signIn(email, password) {
      return authFetch('token?grant_type=password', { email, password });
    },

    async signOut(token) {
      try {
        await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            'apikey': SUPABASE_ANON,
            'Authorization': `Bearer ${token}`,
          },
        });
      } catch (e) {}
    },

    // ── Username lookup ─────────────────────────────────
    async getUserByUsername(username) {
      const rows = await this.select(
        'profiles',
        `select=email&username=eq.${encodeURIComponent(username)}`
      );
      console.log('[DB] getUserByUsername lookup:', username, rows);
      return rows?.[0] || null;
    },

    // ── REST helpers ────────────────────────────────────
    async select(table, query = '') {
      return restFetch(`${table}${query ? '?' + query : ''}`);
    },

    async insert(table, row) {
      return restFetch(table, {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify(row),
      });
    },

    async update(table, query, patch) {
      return restFetch(`${table}?${query}`, {
        method: 'PATCH',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify(patch),
      });
    },

    async upsert(table, row) {
      return restFetch(table, {
        method: 'POST',
        headers: { 'Prefer': 'return=representation,resolution=merge-duplicates' },
        body: JSON.stringify(row),
      });
    },

    async rpc(fn, params = {}) {
      return restFetch(`rpc/${fn}`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },
  };
})();
