import { useState } from 'react';
import { Modal, Input, Button, DatePicker } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ResponsiveTable } from './ResponsiveTable';
import type { Expense } from '../models/expense.ts';
import { useExpensesByDescription } from '../hooks/useExpenses.ts';
import { formatAmount } from '../utils/numberUtils';
import { fromApiDay } from '../utils/calendarDay.ts';

interface UserFormProps {
  isModalOpen: boolean;
  handleCloseModal: () => void;
  onSelectExpense: (expenseId: string, description?: string | undefined) => void; // callback al padre
}

export const ListModal = ({ onSelectExpense, isModalOpen, handleCloseModal }: UserFormProps) => {
  const [searchText, setSearchText] = useState('');
  /*const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
  });*/

  const { expenses, loading } = useExpensesByDescription(searchText);

  const handleSearch = () => {
    //setPagination((p) => ({ ...p, page: 1 }));
  };

  const columns: ColumnsType<Expense> = [
    {
      title: 'Descripción',
      dataIndex: 'description',
    },
    {
      title: 'Importe',
      dataIndex: 'amount',
      render: (v: number) => formatAmount(v),
    },
    {
      title: 'Fecha',
      dataIndex: 'transactionDate',
      render: (date: string) => (
        <DatePicker
          value={date ? fromApiDay(date) : undefined}
          format="DD/MM/YYYY"
          variant="borderless"
        />
      ),
    },
  ];

  return (
    <Modal open={isModalOpen} onCancel={handleCloseModal} footer={null} title="Selecciona un gasto">
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <Input
          placeholder="Buscar por descripción..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onPressEnter={handleSearch}
        />
        <Button type="primary" onClick={handleSearch}>
          Buscar
        </Button>
      </div>
      {expenses === null ? (
        <></>
      ) : (
        <ResponsiveTable
          rowKey="_id"
          columns={columns}
          mobile={{ title: 'description', value: 'amount', meta: ['transactionDate'] }}
          dataSource={expenses}
          loading={loading}
          onRow={(record) => ({
            onClick: () => {
              if (!record._id) return;
              onSelectExpense(record._id, record.description);
              handleCloseModal();
            },
          })}
        />
      )}
    </Modal>
  );
};
