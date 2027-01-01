// クラウドへの保存で、対応が要るときのお知らせ。下の並びのすぐ上に出すので、一覧は動かない
import React, { useRef } from 'react';
import { writeKey } from '../lib/jibun.js';
import { html } from './ui.js';

export function SyncNotice({ sync: now }) {
  // 送っている間は直前の表示のまま(やり直すたびに消えたり出たりさせない)
  const last = useRef(null);
  if (now.phase !== 'syncing') last.current = now;
  const sync = last.current || now;
  const wait = sync.pending > 0 ? `まだ送れていないメモが${sync.pending}件あります。` : '';
  if (sync.phase === 'nokey') {
    const wrong = sync.error === 'bad key';
    // 合言葉は全アプリ共通の入力画面(aikotoba.js)で入れる
    const open = async () => {
      const k = await window.Aikotoba?.ask({ app: '思考メモ', wrong });
      if (k) writeKey(k);
    };
    return html`
      <div class="sync-notice" role="status">
        <p>${wrong ? 'この端末の合言葉が古くなっています。新しい合言葉を入れてください。' : 'どのアプリとも同じ合言葉を、この端末で1回だけ入れると、クラウドに保存されます。それまでのメモは、この端末に残ります。'}${wait}</p>
        <button type="button" onClick=${open}>合言葉を入れる</button>
      </div>
    `;
  }
  if (!wait || (sync.phase !== 'offline' && sync.phase !== 'error')) return null;
  return html`<div class="sync-notice" role="status"><p>${wait}${sync.phase === 'offline' ? '電波が戻ったら自動で送ります。' : '自動でやり直しています。'}</p></div>`;
}
