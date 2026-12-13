import React, { useMemo, useState } from 'react';
import { Button, DatePicker, Divider, Select, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { ResponsiveTable } from './ResponsiveTable';
import type { BankTransaction, DuplicateMatch } from '../models/bankTransaction';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { Category } from '../models/category';
import { categoryTypeLabels } from '../utils/categoryType';
import { ListModal } from './ListModal.tsx';
import type { SavingProject } from '../models/savingProject.ts';
import type { Tag as MovementTag } from '../models/tag';
import { AmountInput } from './AmountInput';
import { TagSelect } from './TagSelect';
import { formatApiDay } from '../utils/calendarDay';

const { Paragraph, Text } = Typography;

type SelectOption = { label: string; value: string };

const DUPLICATE_LABELS = {
  probable: { text: 'Duplicado probable', color: 'red' },
  possible: { text: 'Posible duplicado', color: 'gold' },
};

/** Aviso de que la fila parece ya guardada, con el movimiento con el que coincide. */
const DuplicateNotice: React.FC<{ duplicate: DuplicateMatch }> = ({ duplicate }) => {
  const { text, color } = DUPLICATE_LABELS[duplicate.level];
  const { description, transactionDate } = duplicate.movement;
  return (
    <div style={styles.duplicateNotice}>
      <Tag color={color} style={styles.flatTag}>
        {text}
      </Tag>
      <Text type="secondary" style={styles.hintText}>
        Guardado: {description || 'sin descripción'}
        {transactionDate && ` · ${formatApiDay(transactionDate)}`}
      </Text>
    </div>
  );
};

interface Props {
  transactions: BankTransaction[];
  /** Gastos del extracto ya guardados: no salen en la tabla, pero se pueden vincular. */
  savedExpenses: BankTransaction[];
  categories: Category[];
  savingProjects: SavingProject[];
  tags: MovementTag[];
  onCreateTag: (name: string) => Promise<MovementTag | null>;
  /** Aparte de `onChange`: al crear un tag, la fila puede haber cambiado cuando llega. */
  onTagsChange: (tempId: string, tagIds: string[]) => void;
  onChange: <K extends keyof BankTransaction>(
    value: BankTransaction[K],
    record: BankTransaction,
    field: K
  ) => void;
  onDelete: (index: number) => void;
  /** `tempId` de las filas marcadas, que son las que se guardan. */
  onSelectionChange: (selectedIds: string[]) => void;
}

export const TransactionTable: React.FC<Props> = ({
  transactions,
  savedExpenses,
  categories,
  savingProjects,
  tags,
  onCreateTag,
  onTagsChange,
  onChange,
  onDelete,
  onSelectionChange,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Gastos ya guardados elegidos en el modal: no están en `transactions` ni en `savedExpenses`
  const [pickedOptions, setPickedOptions] = useState<SelectOption[]>([]);
  const [activeRecord, setActiveRecord] = useState<BankTransaction | null>(null);

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const onSelectExpense = (expenseId: string, description?: string | undefined) => {
    if (!description || !activeRecord) return;

    setPickedOptions((prev) => {
      const isAlreadyPicked = prev.some((option) => option.value === expenseId);
      if (isAlreadyPicked) return prev;
      return [...prev, { label: description, value: expenseId }];
    });

    onChange(expenseId, activeRecord, 'linkedExpenseId');
    setActiveRecord(null);
    setIsModalOpen(false);
  };

  const selectOptions = useMemo(() => {
    const options: SelectOption[] = [...savedExpenses, ...transactions]
      .filter((t) => t.type === 'expense')
      .map((item) => ({
        label: item.description,
        value: item.tempId,
      }));
    const values = new Set(options.map((option) => option.value));
    return [...options, ...pickedOptions.filter((option) => !values.has(option.value))];
  }, [transactions, savedExpenses, pickedOptions]);

  const columns: ColumnsType<BankTransaction> = [
    {
      title: 'Importe / Tipo',
      dataIndex: 'amount',
      key: 'amount',
      width: 160,
      render: (value, record) => (
        <Space orientation="vertical" size={4} style={styles.controlWrapper}>
          <AmountInput
            style={styles.amountInput}
            // En antd 6 el estilo del texto va en `styles.input`; `style` solo llega al contenedor
            styles={{
              input: record.type === 'expense' ? styles.amountExpense : styles.amountIncome,
            }}
            value={value ?? undefined}
            // Vacío es `null`: al guardar, la API avisa de que falta el importe
            onChange={(val) => onChange(val as number, record, 'amount')}
          />
          <Select
            showSearch={{ optionFilterProp: 'searchText' }}
            value={record.type ?? undefined}
            variant="borderless"
            onChange={(val) => onChange(val, record, 'type')}
            style={styles.typeSelect}
            allowClear
            placeholder="Tipo"
            options={[
              {
                value: 'expense',
                searchText: categoryTypeLabels.expense, // La etiqueta no es texto: se busca por este campo
                label: (
                  <Tag color="volcano" style={styles.flatTag}>
                    GASTO
                  </Tag>
                ),
              },
              {
                value: 'income',
                searchText: categoryTypeLabels.income,
                label: (
                  <Tag color="green" style={styles.flatTag}>
                    INGRESO
                  </Tag>
                ),
              },
            ]}
          />
        </Space>
      ),
    },
    {
      title: 'Descripción / Fecha',
      dataIndex: 'description',
      key: 'description',
      render: (value, record) => (
        <Space orientation="vertical" size={2} style={styles.controlWrapper}>
          <Paragraph
            editable={{ onChange: (e) => onChange(e, record, 'description') }}
            style={styles.editableParagraph}
          >
            {value}
          </Paragraph>
          <DatePicker
            value={record.date ? dayjs(record.date, 'DD/MM/YYYY') : undefined}
            format="DD/MM/YYYY"
            onChange={(date) => onChange(date ? date.format('DD/MM/YYYY') : null, record, 'date')}
            style={styles.datePicker}
            variant="borderless"
            allowClear={false}
          />
          {record.duplicate && <DuplicateNotice duplicate={record.duplicate} />}
        </Space>
      ),
    },
    {
      title: 'Categoría / Tags',
      dataIndex: 'categoryId',
      key: 'categoryId',
      width: 200,
      render: (value, record) => (
        <Space orientation="vertical" size={4} style={styles.controlWrapper}>
          <Select
            showSearch={{ optionFilterProp: 'label' }}
            value={value ?? undefined}
            onChange={(val) => onChange(val, record, 'categoryId')}
            style={styles.selectField}
            allowClear
            placeholder="Elige categoría"
            options={categories.map((cat) => ({ value: cat._id, label: cat.name }))}
          />
          {value && value === record.suggestedCategoryId && (
            <Text type="secondary" style={styles.hintText}>
              Sugerida
            </Text>
          )}
          <TagSelect
            tags={tags}
            onCreate={onCreateTag}
            value={record.tagIds}
            onChange={(tagIds) => onTagsChange(record.tempId, tagIds)}
            placeholder="Añade tags"
            aria-label={`Tags de ${record.description}`}
          />
        </Space>
      ),
    },
    {
      title: 'Proyecto de ahorro',
      dataIndex: 'projectId',
      key: 'projectId',
      width: 180,
      render: (value, record) => {
        if (record.type === 'income')
          return (
            <Text type="secondary" style={styles.disabledText}>
              -
            </Text>
          );

        return (
          <Select
            showSearch={{ optionFilterProp: 'label' }}
            value={value ?? undefined}
            onChange={(val) => onChange(val, record, 'projectId')}
            style={styles.selectField}
            allowClear
            placeholder="Elige proyecto"
            options={savingProjects.map((project) => ({ value: project._id, label: project.name }))}
          />
        );
      },
    },
    {
      title: 'Gasto vinculado',
      dataIndex: 'linkedExpenseId',
      key: 'linkedExpenseId',
      width: 190,
      render: (_, record) => {
        if (record.type === 'expense')
          return (
            <Text type="secondary" style={styles.disabledText}>
              -
            </Text>
          );

        return (
          <Select
            showSearch={{ optionFilterProp: 'label' }}
            placeholder="Elige gasto"
            value={record.linkedExpenseId ?? undefined}
            onChange={(val) => onChange(val, record, 'linkedExpenseId')}
            allowClear
            style={styles.selectField}
            popupRender={(menu) => (
              <>
                {menu}
                <Divider style={styles.dropdownDivider} />
                <Space style={styles.dropdownActionSpace}>
                  <Button
                    type="text"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      setActiveRecord(record);
                      setIsModalOpen(true);
                    }}
                    style={styles.dropdownButton}
                  >
                    Buscar otro gasto
                  </Button>
                </Space>
              </>
            )}
            options={selectOptions}
          />
        );
      },
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'center' as const,
      width: 80,
      render: (_, record) => (
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          onClick={() => onDelete(transactions.indexOf(record))}
          style={styles.deleteButton}
        />
      ),
    },
  ];

  return (
    <>
      <ResponsiveTable
        rowKey="tempId"
        mobile={{
          title: 'description',
          value: 'actions',
          fields: [
            { key: 'amount', hideLabel: true },
            { key: 'categoryId', hideLabel: true },
            { key: 'projectId', hideLabel: true, when: ({ type }) => type !== 'income' },
            { key: 'linkedExpenseId', hideLabel: true, when: ({ type }) => type !== 'expense' },
          ],
          selectionTitle: 'Marcar todos',
        }}
        rowSelection={{
          selectedRowKeys: transactions.filter((t) => !t.skipped).map((t) => t.tempId),
          onChange: (keys) => onSelectionChange(keys.map(String)),
          getCheckboxProps: (r) => ({ 'aria-label': `Guardar ${r.description}` }),
        }}
        onRow={(r) => ({ style: r.skipped ? styles.skippedRow : undefined })}
        dataSource={transactions}
        columns={columns}
        pagination={false}
        bordered={false}
      />
      <ListModal
        isModalOpen={isModalOpen}
        handleCloseModal={handleCloseModal}
        onSelectExpense={onSelectExpense}
      />
    </>
  );
};

// --- Co-located Architectural Styles ---
const styles = {
  controlWrapper: {
    width: '100%',
    minWidth: '112px',
  },
  amountInput: {
    width: '100%',
  },
  amountExpense: {
    color: '#ff4d4f',
    fontWeight: 600,
  },
  amountIncome: {
    color: '#52c41a',
    fontWeight: 600,
  },
  typeSelect: {
    width: '100%',
    height: '22px',
    paddingLeft: '4px',
  },
  flatTag: {
    margin: 0,
    fontWeight: 600,
    fontSize: '11px',
    borderRadius: '4px',
  },
  duplicateNotice: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap' as const,
    gap: '6px',
    paddingLeft: '4px',
  },
  hintText: {
    fontSize: '12px',
  },
  skippedRow: {
    opacity: 0.55,
  },
  editableParagraph: {
    margin: 0,
    color: '#262626',
    fontWeight: 500,
    paddingLeft: '4px',
  },
  datePicker: {
    fontSize: '13px',
    padding: '0 4px',
    height: 'auto',
    color: '#8c8c8c',
  },
  selectField: {
    width: '100%',
  },
  disabledText: {
    paddingLeft: '12px',
    display: 'block',
  },
  dropdownDivider: {
    margin: '4px 0',
  },
  dropdownActionSpace: {
    padding: '4px 8px',
  },
  dropdownButton: {
    padding: 0,
    fontSize: '13px',
  },
  deleteButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
};
