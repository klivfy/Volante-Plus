'use client';

import { useId, useRef, useState } from 'react';

export interface ExpandableSearchProps {
  placeholder?: string;
  onQueryChange?: (query: string) => void;
}

export default function ExpandableSearch({
  placeholder = 'Buscar',
  onQueryChange,
}: ExpandableSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputId = useId();

  const expand = () => {
    setOpen(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div className={`tactile-search ${open ? 'is-open' : ''}`}>
      <div className="tactile-search-field">
        <label htmlFor={inputId} className="tactile-sr-only">
          {placeholder}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          value={query}
          placeholder={placeholder}
          tabIndex={open ? 0 : -1}
          onChange={(event) => {
            setQuery(event.target.value);
            onQueryChange?.(event.target.value);
          }}
          onBlur={() => {
            if (query.length === 0) setOpen(false);
          }}
        />
      </div>
      <button
        type="button"
        className="tactile-search-trigger tactile-focusable"
        aria-label={open ? 'Campo de busca aberto' : 'Abrir busca'}
        onClick={expand}
      >
        ⌕
      </button>
      {open && query.length > 0 ? (
        <button
          type="button"
          className="tactile-search-clear tactile-focusable"
          aria-label="Limpar busca"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setQuery('');
            onQueryChange?.('');
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
