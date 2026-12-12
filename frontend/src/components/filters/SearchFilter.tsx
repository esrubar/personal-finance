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
  placeholder = 'Buscar por descripción',
}) => {
  const [text, setText] = useState(value);
  // Último valor confirmado, para no avisar de un cambio que no es tal
  const committed = useRef(value);
  // Referencia a la última `onChange` para que un render del padre no reinicie la espera
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Si el valor cambia desde fuera (p. ej. "Limpiar filtros" o atrás en el navegador), se sincroniza
  // en el mismo render. Se compara sin espacios para no comerse un espacio final mientras se escribe.
  const [prevValue, setPrevValue] = useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    if (text.trim() !== value.trim()) setText(value);
  }

  // Este efecto va antes que el de la espera: así, cuando el texto se acaba de sincronizar con
  // `value`, la espera ya lo ve confirmado y no avisa de un cambio que no es tal.
  useEffect(() => {
    committed.current = value;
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
      aria-label="Buscar"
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
