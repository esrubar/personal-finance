import React from 'react';
import { DatePicker } from 'antd';
import dayjs from 'dayjs';

const MONTH_FORMAT = 'YYYY-MM';

interface MonthFilterProps {
  /** Mes `AAAA-MM`; `undefined` = mes actual (el valor por defecto de la API). */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

/** Selector de mes. Sin valor muestra el mes actual; borrar vuelve al mes actual. */
export const MonthFilter: React.FC<MonthFilterProps> = ({ value, onChange }) => (
  <DatePicker
    picker="month"
    aria-label="Month"
    value={value ? dayjs(`${value}-01`) : dayjs()}
    format="MMMM YYYY"
    allowClear={value !== undefined}
    onChange={(date) => {
      const month = date ? date.format(MONTH_FORMAT) : undefined;
      // El mes actual es el valor por defecto: no se guarda en la URL
      onChange(month === dayjs().format(MONTH_FORMAT) ? undefined : month);
    }}
    style={{ width: 170 }}
  />
);
