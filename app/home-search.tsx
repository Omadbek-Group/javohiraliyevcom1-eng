'use client';

import {useEffect, useRef, useState} from 'react';
import {ArrowUpRight, Search} from 'lucide-react';
import {api, type Entry, type RecordRow} from './shared';
import {
  furnitureCatalog,
  validCatalogProduct,
  type FurnitureProduct,
} from './furniture-core.mjs';
import styles from './home-header.module.css';

type SearchTool = {index: number; name: string; desc?: string};
type SearchResult = {id: string; title: string; category: string; open: () => void};

type Props = {
  tools: SearchTool[];
  records: RecordRow[];
  onTool: (index: number) => void;
  onRecord: (entry: Entry) => void;
  onFurniture: (name: string) => void;
  onFocusSearch: () => void;
};

function normalize(value: string) {
  return value.toLocaleLowerCase('uz').replace(/[‘’'ʻʼ`]/g, '').trim();
}

export function HomeSearch({tools, records, onTool, onRecord, onFurniture, onFocusSearch}: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const [catalog, setCatalog] = useState(furnitureCatalog.products);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const firstResult = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    try {
      const cache = JSON.parse(localStorage.getItem('usta-furniture-catalog') ?? 'null');
      if (Array.isArray(cache?.products)) {
        setCatalog(cache.products.filter(validCatalogProduct));
      }
    } catch {}
    api<{products: FurnitureProduct[]}>('furniture', {signal: controller.signal})
      .then(({products}) => {
        if (!controller.signal.aborted && Array.isArray(products)) {
          setCatalog(products.filter(validCatalogProduct));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!active) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setActive(false);
      }
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [active]);

  const words = normalize(query).split(/\s+/).filter(Boolean);
  function matches(value: string) {
    const text = normalize(value);
    return words.length > 0 && words.every(word => text.includes(word));
  }
  const results: SearchResult[] = [
    ...tools.filter(tool => matches(`${tool.name} ${tool.desc ?? ''}`)).slice(0, 5).map(tool => ({
      id: `tool-${tool.index}`,
      title: tool.name,
      category: 'Funksiya',
      open: () => onTool(tool.index),
    })),
    ...records.filter(({data}) => matches(data.title)).slice(0, 4).map(({data}) => ({
      id: `record-${data.id}`,
      title: data.title,
      category: 'Saqlangan ish',
      open: () => onRecord(data),
    })),
    ...catalog.filter(product => {
      if (!product.available) return false;
      const category = furnitureCatalog.categories.find(item => item.id === product.category)?.name ?? '';
      return matches(`${product.name} ${product.description} ${category} ${product.material}`);
    }).slice(0, 6).map(product => ({
      id: `product-${product.id}`,
      title: product.name,
      category: 'Mebel',
      open: () => onFurniture(product.name),
    })),
  ];
  const showResults = active && words.length > 0;

  function select(result: SearchResult) {
    setQuery('');
    setActive(false);
    result.open();
  }

  return (
    <div
      className={styles.searchRoot}
      ref={root}
      onFocus={onFocusSearch}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setActive(false);
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setActive(false);
          if (showResults) input.current?.focus();
        }
      }}
    >
      <form
        role="search"
        className={styles.searchForm}
        onSubmit={event => {
          event.preventDefault();
          if (results[0]) select(results[0]);
        }}
      >
        <div className={styles.searchField}>
          <Search size={19} aria-hidden/>
          <input
            ref={input}
            type="search"
            aria-label="Bosh sahifada qidirish"
            placeholder="Qurilish, dizayn, material yoki mebelni qidiring..."
            value={query}
            onFocus={() => setActive(true)}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' && firstResult.current) {
                event.preventDefault();
                firstResult.current.focus();
              }
            }}
            onChange={event => {
              setQuery(event.target.value);
              setActive(true);
            }}
          />
        </div>
        {showResults && (
          <div className={styles.searchResults}>
            {results.length > 0 ? (
              <ul aria-label="Qidiruv natijalari">
                {results.map((result, index) => (
                  <li key={result.id}>
                    <button ref={index === 0 ? firstResult : undefined} type="button" onClick={() => select(result)}>
                      <span><strong>{result.title}</strong><small>{result.category}</small></span>
                      <ArrowUpRight size={17} aria-hidden/>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p role="status">Mos natija topilmadi.</p>}
          </div>
        )}
      </form>
    </div>
  );
}
