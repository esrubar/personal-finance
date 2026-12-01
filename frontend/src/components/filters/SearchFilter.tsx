import React, { useEffect, useRef, useState } from 'react';
import { Input } from 'antd';

export const SEARCH_DEBOUNCE_MS = 300;

interface SearchFilterProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

/**
 * Búsqueda por texto. Avisa del cambio cuando se deja de escribir durante `SEARCH_DEBOUNCE_MS`
 * (o al pulsar Enter), para no lanzar una petición por cada tecla.
 */
export const SearchFilter: React.FC<SearchFilterProps> = ({
  value,
  onChange,
  placeholder = 'Search description',
}) => {
  const [text, setText] = useState(value);
  // Último valor confirmado, para no avisar de un cambio que no es tal
  const committed = useRef(value);
  // Referencia a la última `onChange` para que un render del padre no reinicie la espera
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Si el valor cambia desde fuera (p. ej. "Clear filters" o atrás en el navegador), se sincroniza.
  // Se compara sin espacios para no comerse un espacio final mientras se escribe.
  useEffect(() => {
    committed.current = value;
    setText((prev) => (prev.trim() === value.trim() ? prev : value));
  }, [value]);

  useEffect(() => {
    if (text.trim() === committed.current.trim()) return;
    const timer = setTimeout(() => {
      committed.current = text;
      onChangeRef.current(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <Input.Search
      aria-label="Search"
      placeholder={placeholder}
      allowClear
      value={text}
      onChange={(e) => setText(e.target.value)}
      onSearch={(next) => {
        if (next.trim() === committed.current.trim()) return;
        committed.current = next;
        onChange(next);
      }}
      style={{ width: 240 }}
    />
  );
};
