import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';

interface Choice {
  value: string;
  label: string;
  detail?: string;
  search?: string;
}

export default function SearchSelect({
  id,
  value,
  choices,
  placeholder,
  disabled,
  fallback,
  onChange,
}: {
  id: string;
  value: string;
  choices: Choice[];
  placeholder: string;
  disabled?: boolean;
  fallback?: string;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const selected = choices.find((choice) => choice.value === value);
  const normalized = query.normalize('NFKC').trim().toLocaleLowerCase();
  const matches = choices.filter((choice) =>
    `${choice.label} ${choice.detail || ''} ${choice.search || ''}`
      .normalize('NFKC')
      .toLocaleLowerCase()
      .includes(normalized),
  );
  const visible = matches.slice(0, 80);
  const current = Math.min(active, Math.max(0, visible.length - 1));

  useEffect(() => {
    list.current?.children[current]?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);

  const choose = (choice: Choice) => {
    onChange(choice.value);
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      className="search-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <div className="search-select-wrap">
        <input
          id={id}
          type="text"
          className="search-select-input"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && visible.length ? `${listId}-${current}` : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={open ? query : selected?.label || (value ? fallback || '' : '')}
          onFocus={() => {
            setQuery('');
            setActive(0);
            setOpen(true);
          }}
          onClick={() => {
            if (!open) {
              setQuery('');
              setActive(0);
              setOpen(true);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              setActive(
                open
                  ? Math.max(
                      0,
                      Math.min(visible.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)),
                    )
                  : 0,
              );
            }
            if (event.key === 'Enter' && open) {
              event.preventDefault();
              if (visible[current]) choose(visible[current]);
            }
          }}
        />
        <span className="search-select-chevron" aria-hidden="true">
          <Icon name={open ? 'chevronUp' : 'chevronDown'} />
        </span>
      </div>

      {open && (
        <ul id={listId} ref={list} role="listbox" className="search-select-list">
          {visible.length ? (
            visible.map((choice, index) => (
              <li
                key={choice.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={choice.value === value}
                className={`search-select-option ${index === current ? 'is-active' : ''} ${choice.value === value ? 'is-selected' : ''}`.trim()}
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
                onClick={() => choose(choice)}
                onMouseEnter={() => setActive(index)}
              >
                <span className="search-select-label">{choice.label}</span>
                {choice.detail && <span className="search-select-meta">{choice.detail}</span>}
              </li>
            ))
          ) : (
            <li className="search-select-empty">没有匹配项</li>
          )}
        </ul>
      )}
    </div>
  );
}
