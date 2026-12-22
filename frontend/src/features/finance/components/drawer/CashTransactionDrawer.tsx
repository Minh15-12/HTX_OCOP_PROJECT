import React, { useState, useEffect } from 'react';
import { FileText, Printer } from 'lucide-react';
import { CashTransaction } from '@/services/financeApi';
import { CashTransactionDrawerHeader } from './CashTransactionDrawerHeader';
import { CashTransactionTabAccounting } from './tabs/CashTransactionTabAccounting';
import { CashTransactionTabVoucher } from './tabs/CashTransactionTabVoucher';
import { Drawer } from '@/components/ui/Drawer';

export type CashTransactionDrawerTab = 'accounting' | 'voucher';

interface CashTransactionDrawerProps {
  transaction: CashTransaction | null;
  isOpen: boolean;
  onClose: () => void;
  onPrint?: (transaction: CashTransaction) => void;
}

export const CashTransactionDrawer: React.FC<CashTransactionDrawerProps> = ({
  transaction,
  isOpen,
  onClose,
  onPrint,
}) => {
  const [activeTab, setActiveTab] = useState<CashTransactionDrawerTab>('accounting');

  // Reset tab when transaction changes
  useEffect(() => {
    if (transaction) {
      setActiveTab('accounting');
    }
  }, [transaction?.id]);

  if (!isOpen || !transaction) return null;

  const tabs: { id: CashTransactionDrawerTab; label: string; icon: any }[] = [
    { id: 'accounting', label: 'Định khoản & Hạch toán', icon: FileText },
    { id: 'voucher', label: 'Mẫu chứng từ & In ấn', icon: Printer },
  ];

  return (
    <Drawer
      isOpen={isOpen && Boolean(transaction)}
      onClose={onClose}
      ariaLabel="Chi tiết chứng từ thu chi"
      size="xl"
    >
          {/* Header */}
          <CashTransactionDrawerHeader
            transaction={transaction}
            onClose={onClose}
            onPrint={onPrint}
          />

          {/* Tab Navigation */}
          <div className="flex overflow-x-auto whitespace-nowrap border-b border-slate-200 bg-slate-50/70 px-4 pt-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                    isActive
                      ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {activeTab === 'accounting' && (
              <CashTransactionTabAccounting transaction={transaction} />
            )}
            {activeTab === 'voucher' && <CashTransactionTabVoucher transaction={transaction} />}
          </div>
    </Drawer>
  );
};
