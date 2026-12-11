/**
 * EduCore Portal - Unified Data & Persistence Layer (Adapter Pattern)
 * Hỗ trợ:
 * 1. LocalStorage Fallback (Chế độ Demo chạy ngay sau khi đẩy lên GitHub Pages)
 * 2. Google Apps Script Web App API (Kết nối Google Sheets miễn phí, không cần VPS)
 * 3. Supabase REST Adapter (Sẵn sàng mở rộng nếu trường chuyển sang PostgreSQL/Supabase)
 */

import { getAppConfig, STORAGE_KEYS } from './config.js';
import { createInitialMockData } from './mockData.js';

class LocalStorageAdapter {
  constructor() {
    this.name = 'local';
  }

  read() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DB);
      if (!raw) {
        const seed = createInitialMockData();
        this.write(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      // Merge missing top-level collections safely in case schema updated
      const seed = createInitialMockData();
      let changed = false;
      for (const key of Object.keys(seed)) {
        if (parsed[key] === undefined) {
          parsed[key] = seed[key];
          changed = true;
        }
      }
      if (changed) this.write(parsed);
      return parsed;
    } catch (err) {
      console.error('LocalStorage read error, resetting to mock data:', err);
      const seed = createInitialMockData();
      this.write(seed);
      return seed;
    }
  }

  write(db) {
    db.meta = {
      ...(db.meta || {}),
      lastUpdated: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.DB, JSON.stringify(db));
    return db;
  }

  reset() {
    const seed = createInitialMockData();
    this.write(seed);
    return seed;
  }
}

class GoogleAppsScriptAdapter {
  constructor(url) {
    this.name = 'gas';
    this.url = url;
  }

  async ping() {
    const res = await fetch(`${this.url}?action=ping`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  async fetchAll() {
    const res = await fetch(`${this.url}?action=getAll`, { method: 'GET' });
    if (!res.ok) throw new Error(`Google Apps Script HTTP ${res.status}`);
    const payload = await res.json();
    if (!payload.ok) throw new Error(payload.error || 'Lỗi đọc dữ liệu từ Google Sheets');
    return payload.data;
  }

  async saveSheet(collectionName, rows) {
    // Dùng text/plain để tránh CORS Preflight (OPTIONS) trên Google Apps Script Web App
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'saveSheet',
        sheet: collectionName,
        data: rows
      })
    });
    if (!res.ok) throw new Error(`Google Apps Script HTTP ${res.status}`);
    const payload = await res.json();
    if (!payload.ok) throw new Error(payload.error || 'Lỗi lưu dữ liệu lên Google Sheets');
    return payload;
  }

  async syncAll(db) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        data: db
      })
    });
    if (!res.ok) throw new Error(`Google Apps Script HTTP ${res.status}`);
    const payload = await res.json();
    if (!payload.ok) throw new Error(payload.error || 'Lỗi đồng bộ toàn bộ lên Google Sheets');
    return payload;
  }
}

class SupabaseAdapter {
  constructor(url, anonKey) {
    this.name = 'supabase';
    this.url = url.replace(/\/$/, '');
    this.anonKey = anonKey;
  }

  headers() {
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${this.anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates'
    };
  }

  async ping() {
    const res = await fetch(`${this.url}/rest/v1/`, { headers: this.headers() });
    if (!res.ok) throw new Error(`Supabase HTTP ${res.status}`);
    return { ok: true, provider: 'Supabase' };
  }

  async saveSheet(collectionName, rows) {
    // Lưu theo bảng JSON key-value đơn giản `portal_collections (key text primary key, data jsonb)`
    const res = await fetch(`${this.url}/rest/v1/portal_collections`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ key: collectionName, data: rows, updated_at: new Date().toISOString() })
    });
    if (!res.ok) throw new Error(`Supabase save failed (${res.status})`);
    return { ok: true };
  }
}

class ApiService {
  constructor() {
    this.local = new LocalStorageAdapter();
    this.db = this.local.read();
    this.remoteStatus = 'local'; // 'local' | 'connected' | 'offline-fallback'
    this.lastSyncError = null;
  }

  getActiveAdapter() {
    const cfg = getAppConfig();
    if (cfg.DATA_ADAPTER_MODE === 'local') return null;
    if ((cfg.DATA_ADAPTER_MODE === 'gas' || cfg.DATA_ADAPTER_MODE === 'auto') && cfg.GOOGLE_APPS_SCRIPT_URL) {
      return new GoogleAppsScriptAdapter(cfg.GOOGLE_APPS_SCRIPT_URL);
    }
    if (cfg.DATA_ADAPTER_MODE === 'supabase' && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      return new SupabaseAdapter(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    }
    return null;
  }

  getModeInfo() {
    const adapter = this.getActiveAdapter();
    if (!adapter) {
      return {
        mode: 'local',
        label: 'Chế độ Demo (LocalStorage)',
        badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200'
      };
    }
    if (this.remoteStatus === 'offline-fallback') {
      return {
        mode: 'fallback',
        label: 'Google Sheets (Ngoại tuyến - Lưu tạm)',
        badgeClass: 'bg-rose-100 text-rose-700 border border-rose-200'
      };
    }
    return {
      mode: adapter.name,
      label: adapter.name === 'gas' ? 'Google Sheets Cloud' : 'Supabase Cloud',
      badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200'
    };
  }

  async init() {
    this.db = this.local.read();
    const adapter = this.getActiveAdapter();
    if (!adapter) {
      this.remoteStatus = 'local';
      return this.db;
    }
    try {
      if (adapter.fetchAll) {
        const remoteData = await adapter.fetchAll();
        if (remoteData && typeof remoteData === 'object' && Object.keys(remoteData).length > 0) {
          const merged = { ...this.db, ...remoteData };
          this.db = this.local.write(merged);
        }
      }
      this.remoteStatus = 'connected';
      this.lastSyncError = null;
    } catch (err) {
      console.warn('Không thể kết nối Remote API, tự động dùng LocalStorage Fallback:', err.message);
      this.remoteStatus = 'offline-fallback';
      this.lastSyncError = err.message;
    }
    return this.db;
  }

  getDB() {
    if (!this.db) this.db = this.local.read();
    return this.db;
  }

  getCollection(name) {
    return this.getDB()[name] || [];
  }

  async saveCollection(name, value) {
    const db = this.getDB();
    db[name] = value;
    this.db = this.local.write(db);

    const adapter = this.getActiveAdapter();
    if (adapter) {
      try {
        await adapter.saveSheet(name, value);
        this.remoteStatus = 'connected';
        this.lastSyncError = null;
      } catch (err) {
        console.warn(`Lỗi đồng bộ collection "${name}":`, err.message);
        this.remoteStatus = 'offline-fallback';
        this.lastSyncError = err.message;
      }
    }
    return value;
  }

  async upsert(collectionName, item, idField = 'id') {
    const list = [...this.getCollection(collectionName)];
    const idx = list.findIndex(x => x[idField] === item[idField]);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...item };
    } else {
      list.push(item);
    }
    await this.saveCollection(collectionName, list);
    return item;
  }

  async remove(collectionName, id, idField = 'id') {
    const list = this.getCollection(collectionName).filter(x => x[idField] !== id);
    await this.saveCollection(collectionName, list);
    return list;
  }

  async testConnection(url) {
    if (!url) throw new Error('Vui lòng nhập URL Google Apps Script Web App.');
    const adapter = new GoogleAppsScriptAdapter(url.trim());
    return await adapter.ping();
  }

  async pushAllToRemote() {
    const adapter = this.getActiveAdapter();
    if (!adapter || !adapter.syncAll) {
      throw new Error('Chưa cấu hình URL Google Apps Script Web App.');
    }
    const res = await adapter.syncAll(this.getDB());
    this.remoteStatus = 'connected';
    this.lastSyncError = null;
    return res;
  }

  async pullAllFromRemote() {
    const adapter = this.getActiveAdapter();
    if (!adapter || !adapter.fetchAll) {
      throw new Error('Chưa cấu hình URL Google Apps Script Web App.');
    }
    const remoteData = await adapter.fetchAll();
    const merged = { ...createInitialMockData(), ...remoteData };
    this.db = this.local.write(merged);
    this.remoteStatus = 'connected';
    this.lastSyncError = null;
    return this.db;
  }

  resetDemoData() {
    this.db = this.local.reset();
    return this.db;
  }

  exportJSONBackup() {
    return JSON.stringify(this.getDB(), null, 2);
  }

  importJSONBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed.students || !parsed.classes) {
      throw new Error('File sao lưu không đúng cấu trúc hệ thống EduCore.');
    }
    this.db = this.local.write(parsed);
    return this.db;
  }
}

export const apiService = new ApiService();
