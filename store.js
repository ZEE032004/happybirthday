import { supabase, isSupabaseConfigured } from './supabase-client.js';

(() => {
  'use strict';
  const cfg = window.CONFIG.supabase || {};
  const table = cfg.table || 'birthday_state';
  const LSKEY = 'bday:db';

  const ldb = () => { try { return JSON.parse(localStorage.getItem(LSKEY) || '{}'); } catch (e) { return {}; } };
  const parts = p => p.split('/').filter(Boolean);
  function lget(path) {
    let n = ldb();
    for (const k of parts(path)) { if (n == null || typeof n !== 'object') return null; n = n[k]; }
    return n === undefined ? null : n;
  }
  function lset(path, val) {
    const db = ldb(); const ks = parts(path); let n = db;
    for (const k of ks.slice(0, -1)) { if (n[k] == null || typeof n[k] !== 'object') n[k] = {}; n = n[k]; }
    const last = ks[ks.length - 1];
    if (val === null || val === undefined) delete n[last]; else n[last] = val;
    localStorage.setItem(LSKEY, JSON.stringify(db));
  }

  function normalize(path) {
    const key = parts(path).join('/');
    if (!key || /[%_*]/.test(key)) throw new Error('Invalid shared-data path.');
    return key;
  }
  async function rowsFor(path) {
    const key = normalize(path);
    const [exact, children] = await Promise.all([
      supabase.from(table).select('path,value').eq('path', key),
      supabase.from(table).select('path,value').like('path', key + '/%')
    ]);
    if (exact.error) throw exact.error;
    if (children.error) throw children.error;
    return { key, rows: [...exact.data, ...children.data] };
  }
  function asTree(key, rows) {
    if (!rows.length) return null;
    let root;
    for (const row of rows) {
      const remainder = row.path === key ? '' : row.path.slice(key.length + 1);
      if (!remainder) { root = row.value; continue; }
      const segments = remainder.split('/');
      if (root == null || typeof root !== 'object' || Array.isArray(root)) root = {};
      let node = root;
      for (const segment of segments.slice(0, -1)) {
        if (node[segment] == null || typeof node[segment] !== 'object') node[segment] = {};
        node = node[segment];
      }
      node[segments[segments.length - 1]] = row.value;
    }
    return root === undefined ? null : root;
  }

  const Store = {
    mode: isSupabaseConfigured ? 'remote' : 'local',
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
    async get(path) {
      if (!isSupabaseConfigured) return lget(path);
      const result = await rowsFor(path);
      return asTree(result.key, result.rows);
    },
    async set(path, val) {
      if (val === null || val === undefined) return Store.remove(path);
      if (!isSupabaseConfigured) { lset(path, val); return; }
      const key = normalize(path);
      const { error } = await supabase.from(table).upsert(
        { path: key, value: val, updated_at: new Date().toISOString() },
        { onConflict: 'path' }
      );
      if (error) throw error;
    },
    async remove(path) {
      if (!isSupabaseConfigured) { lset(path, null); return; }
      const key = normalize(path);
      const [exact, children] = await Promise.all([
        supabase.from(table).delete().eq('path', key),
        supabase.from(table).delete().like('path', key + '/%')
      ]);
      if (exact.error) throw exact.error;
      if (children.error) throw children.error;
    },
    watch(path, cb, ms = 3000) {
      let last, stopped = false, busy = false;
      const tick = async () => {
        if (stopped || busy) return;
        busy = true;
        try {
          const value = await Store.get(path);
          const snapshot = JSON.stringify(value);
          if (!stopped && snapshot !== last) { last = snapshot; cb(value); }
        } catch (e) { /* retry transient connection failures on the next tick */ }
        busy = false;
      };
      tick();
      const id = setInterval(tick, ms);
      return () => { stopped = true; clearInterval(id); };
    }
  };
  window.Store = Store;
})();
