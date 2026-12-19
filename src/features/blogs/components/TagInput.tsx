'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import { LIMITS } from '../model';
import styles from './ArticleEditor.module.css';

/** Tags as removable chips. Enter or comma adds a tag; Backspace in an empty field removes the last one. */
export function TagInput({
  id,
  tags,
  onChange,
  invalid,
  describedBy,
}: {
  id: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [text, setText] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const addMany = (raw: string[]) => {
    const next = [...tags];
    const added: string[] = [];
    for (const r of raw) {
      const value = r.trim().replace(/\s+/g, ' ').slice(0, LIMITS.tag);
      if (!value || next.some((t) => t.toLowerCase() === value.toLowerCase())) continue;
      next.push(value);
      added.push(value);
    }
    if (added.length) {
      onChange(next);
      setAnnouncement(`Added tag ${added.join(', ')}.`);
    } else if (raw.some((r) => r.trim())) {
      setAnnouncement('That tag is already added.');
    }
  };

  const remove = (tag: string) => {
    onChange(tags.filter((t) => t !== tag));
    setAnnouncement(`Removed tag ${tag}.`);
    document.getElementById(id)?.focus();
  };

  return (
    <div className={styles.tagBox} data-invalid={invalid || undefined}>
      {tags.length > 0 && (
        <ul className={styles.tagList} aria-label="Current tags">
          {tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              {tag}
              <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => remove(tag)}>
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={text}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder={tags.length ? 'Add another tag' : 'Type a tag and press Enter'}
        onChange={(e) => {
          const parts = e.target.value.split(',');
          if (parts.length > 1) addMany(parts.slice(0, -1));
          setText(parts[parts.length - 1]);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addMany([text]);
            setText('');
          } else if (e.key === 'Backspace' && !text && tags.length) {
            remove(tags[tags.length - 1]);
          }
        }}
        onBlur={() => {
          if (text.trim()) {
            addMany([text]);
            setText('');
          }
        }}
      />
      <span className="visually-hidden" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
