import { InputNumber, type InputNumberProps } from 'antd';
import { parseAmountText } from '../utils/numberUtils';

type AmountInputProps = Omit<
  InputNumberProps<number>,
  'decimalSeparator' | 'precision' | 'parser' | 'formatter' | 'suffix'
>;

/**
 * Campo para escribir un importe en euros, con coma decimal. No pone el punto de los miles: al
 * borrar cifras de "1.093" quedaría "1.09", que se confunde con un decimal.
 */
export const AmountInput: React.FC<AmountInputProps> = (props) => (
  <InputNumber<number>
    {...props}
    decimalSeparator=","
    precision={2}
    // rc-input-number convierte el texto a número; devolverlo ya convertido perdería "12," al escribir
    parser={(text) => parseAmountText(text ?? '') as unknown as number}
    suffix="€"
  />
);
