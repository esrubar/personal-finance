import { Segmented } from 'antd';

interface SegmentedFilterProps<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

/** Filtro de un valor entre unas pocas opciones (p. ej. Todos / Solo proyectos / Sin proyectos). */
export const SegmentedFilter = <T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedFilterProps<T>) => (
  <Segmented<T> aria-label={ariaLabel} options={options} value={value} onChange={onChange} />
);
