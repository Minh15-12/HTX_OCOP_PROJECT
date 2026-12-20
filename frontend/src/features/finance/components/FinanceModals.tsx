import React from 'react';
import {
  CashTransaction,
  ReceivablePayable,
  HarvestSettlementRecord,
  SettleSeasonPayload,
  SettleSeasonResult,
  BatchSettleSeasonPayload,
  BatchSettleSeasonResult,
} from '@/services/financeApi';
import { Member } from '@/types/memberTypes';
import { CropSeason } from '@/services/cropSeasonApi';
import { CashTransactionModal } from './CashTransactionModal';
import { DebtCreationModal, DebtCreationFormData } from './DebtCreationModal';
import { DebtSettlementModal } from './DebtSettlementModal';
import { SeasonSettlementModal } from './SeasonSettlementModal';
import { SettlementVoucherModal } from './SettlementVoucherModal';
import { VoucherPrintModal } from './VoucherPrintModal';
import { CashTransactionDrawer } from './drawer/CashTransactionDrawer';
import { getVietnamDateString } from '@/utils/formatters';

interface FinanceModalsProps {
  members: Member[];
  seasons: CropSeason[];
  debts: ReceivablePayable[];
  cashBreakdown?: { cash_111: number; bank_112: number; total: number } | null;
  isCashModalOpen: boolean;
  onCloseCashModal: () => void;
  onCreateCash: (formData: any) => Promise<any>;
  isCreatingCash: boolean;
  isDebtModalOpen: boolean;
  onCloseDebtModal: () => void;
  onCreateDebt: (formData: DebtCreationFormData) => Promise<any>;
  isCreatingDebt: boolean;
  settleDebtTarget: ReceivablePayable | null;
  onCloseSettleDebt: () => void;
  onSettleDebt: (payload: {
    debtId: string;
    amount: number;
    settlement_date: string;
    payment_method: 'CASH' | 'BANK_TRANSFER';
    note?: string;
  }) => Promise<any>;
  isSettlingDebt: boolean;
  isSeasonSettlementModalOpen: boolean;
  onCloseSeasonSettlement: () => void;
  onSettleSeason: (payload: SettleSeasonPayload) => Promise<SettleSeasonResult>;
  isSettlingSeason: boolean;
  onSettleSeasonBatch?: (payload: BatchSettleSeasonPayload) => Promise<BatchSettleSeasonResult>;
  isSettlingSeasonBatch?: boolean;
  selectedSettlementVoucher: HarvestSettlementRecord | null;
  onCloseSettlementVoucher: () => void;
  onSelectSettlementVoucher: (s: HarvestSettlementRecord) => void;
  printVoucherTarget: CashTransaction | null;
  onClosePrintVoucher: () => void;
  onOpenPrintVoucher: (tx: CashTransaction) => void;
  selectedCashItem: CashTransaction | null;
  onCloseCashDrawer: () => void;
}

export const FinanceModals: React.FC<FinanceModalsProps> = ({
  members,
  seasons,
  debts,
  cashBreakdown,
  isCashModalOpen,
  onCloseCashModal,
  onCreateCash,
  isCreatingCash,
  isDebtModalOpen,
  onCloseDebtModal,
  onCreateDebt,
  isCreatingDebt,
  settleDebtTarget,
  onCloseSettleDebt,
  onSettleDebt,
  isSettlingDebt,
  isSeasonSettlementModalOpen,
  onCloseSeasonSettlement,
  onSettleSeason,
  isSettlingSeason,
  onSettleSeasonBatch,
  isSettlingSeasonBatch,
  selectedSettlementVoucher,
  onCloseSettlementVoucher,
  onSelectSettlementVoucher,
  printVoucherTarget,
  onClosePrintVoucher,
  onOpenPrintVoucher,
  selectedCashItem,
  onCloseCashDrawer,
}) => {
  return (
    <>
      <CashTransactionModal
        isOpen={isCashModalOpen}
        members={members}
        cashBreakdown={cashBreakdown}
        onClose={onCloseCashModal}
        onSubmit={async (formData) => {
          await onCreateCash(formData);
          onCloseCashModal();
        }}
        isSubmitting={isCreatingCash}
      />

      <DebtCreationModal
        isOpen={isDebtModalOpen}
        members={members}
        onClose={onCloseDebtModal}
        onSubmit={async (formData) => {
          await onCreateDebt(formData);
          onCloseDebtModal();
        }}
        isSubmitting={isCreatingDebt}
      />

      <DebtSettlementModal
        debt={settleDebtTarget}
        onClose={onCloseSettleDebt}
        onSubmit={async (payload) => {
          await onSettleDebt(payload);
          onCloseSettleDebt();
        }}
        isSubmitting={isSettlingDebt}
      />

      <SeasonSettlementModal
        isOpen={isSeasonSettlementModalOpen}
        seasons={seasons}
        members={members}
        debts={debts}
        cashBreakdown={cashBreakdown}
        onClose={onCloseSeasonSettlement}
        onSubmitBatch={onSettleSeasonBatch}
        isSubmittingBatch={isSettlingSeasonBatch}
        onSubmit={async (payload) => {
          const result = await onSettleSeason(payload);
          onCloseSeasonSettlement();
          const selectedSeason = seasons.find((s) => s.id === payload.season_id);
          const selectedMember = members.find((m) => m.id === payload.member_id);
          const todayVn = getVietnamDateString();
          onSelectSettlementVoucher({
            id: `${payload.season_id}-${payload.member_id}`,
            settlement_date: todayVn,
            amount: result.net_payout,
            gross_amount: result.gross_produce_value,
            debt_offset: result.total_debt_offset,
            service_fee: result.service_fee,
            service_fee_rate: payload.service_fee_rate,
            net_payout: result.net_payout,
            fund_channel: payload.fund_channel || 'CASH_111',
            payment_method: 'HARVEST_OFFSET',
            note: `Quyết toán mùa vụ ${(selectedSeason as any)?.season_name || selectedSeason?.name || ''} (A:${result.total_grade_a_kg}kg, B:${result.total_grade_b_kg}kg)`,
            debt_code: 'CAN-TRU-TUDONG',
            member_id: payload.member_id,
            member_name: selectedMember?.full_name || 'Xã viên HTX',
            bank_name: (selectedMember as any)?.bank_name || null,
            bank_account: (selectedMember as any)?.bank_account || null,
            voucher_number: `PC-QT-${todayVn.replace(/-/g, '')}`,
            status: 'POSTED',
          });
        }}
        isSubmitting={isSettlingSeason}
      />

      <SettlementVoucherModal
        isOpen={!!selectedSettlementVoucher}
        onClose={onCloseSettlementVoucher}
        settlement={selectedSettlementVoucher}
      />

      <VoucherPrintModal
        voucher={printVoucherTarget}
        onClose={onClosePrintVoucher}
      />

      <CashTransactionDrawer
        transaction={selectedCashItem}
        isOpen={!!selectedCashItem}
        onClose={onCloseCashDrawer}
        onPrint={onOpenPrintVoucher}
      />
    </>
  );
};
