// 3本線のメニュー。たまに使う4つだけを入れ、記録と一覧はここに入れない
import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLayer, useFocusInside, openFromMenu } from '../lib/nav.js';
import { html, ICON, useMemoData } from './ui.js';
import { CloseButton } from './Modal.js';
import { todayDateKey, formatTime } from '../lib/format.js';
import { weekStart, weekRange, addDays } from '../lib/stats.js';

function cloudText(sync) {
  const wait = sync.pending > 0 ? `まだ送れていないメモが${sync.pending}件` : '';
  if (sync.phase === 'nokey') return `${wait ? `${wait}。` : ''}合言葉を入れると保存されます`;
  if (sync.phase === 'syncing') return 'クラウドに保存しています…';
  if (wait) return `${wait}。自動で送り直します`;
  if (sync.lastSyncedAt) return `クラウドに保存済み ${formatTime(new Date(sync.lastSyncedAt).toISOString())}`;
  return 'クラウドの確認中です';
}

export const syncNeedsCare = (sync) => sync.pending > 0 && sync.phase !== 'syncing' || sync.phase === 'nokey';

export function MenuDrawer({ sync, onClose }) {
  const ref = useRef(null);
  const { notes, tags } = useMemoData();
  useLayer(onClose);
  useFocusInside(ref);
  const start = weekStart(todayDateKey());
  const count = notes.filter((n) => n.dateKey >= start && n.dateKey <= addDays(start, 6)).length;
  const items = [
    { type: 'week', start, label: '今週のふりかえり', sub: `${weekRange(start)}・${count}件` },
    { type: 'overview', label: '全体を見る', sub: '月・タグ・日記の続きぐあい' },
    { type: 'tags', label: 'タグの管理', sub: `${tags.length}個` },
    { type: 'settings', label: '設定', sub: '見た目・すぐ書く・書き出し' },
  ];
  return createPortal(html`
    <div class="overlay overlay--side" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="drawer" ref=${ref} tabIndex="-1" role="dialog" aria-modal="true" aria-label="メニュー">
        <div class="drawer__head"><h2>メニュー</h2><${CloseButton} onClick=${onClose} /></div>
        ${items.map(({ label, sub, ...e }) => html`
          <button key=${e.type} type="button" class="drawer__item" onClick=${() => { onClose(); openFromMenu(e); }}>
            <span><b>${label}</b><small>${sub}</small></span>${ICON.right}
          </button>
        `)}
        <button type="button" class=${`drawer__sync${syncNeedsCare(sync) ? ' is-warn' : ''}`} onClick=${() => { onClose(); openFromMenu({ type: 'settings' }); }}>${cloudText(sync)}</button>
      </div>
    </div>
  `, document.body);
}
