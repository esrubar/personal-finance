import dayjs from 'dayjs';
import 'dayjs/locale/es';
import esES from 'antd/locale/es_ES';

// Fechas en español en toda la app ("diciembre 2026" en el DatePicker, nombres de meses...)
dayjs.locale('es');

// Textos propios de antd (calendario, paginación, vacíos...) en español; va en el ConfigProvider
export const antdLocale = esES;
