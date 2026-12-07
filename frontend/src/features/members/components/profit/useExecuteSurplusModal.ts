import { useState, useEffect, useMemo } from 'react';
import { SurplusDistributionItem } from '@/types/memberTypes';

const removeVietnameseTones = (str: string): string =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

export function useExecuteSurplusModal(isOpen: boolean, allocations: SurplusDistributionItem[]) {
  const [mode, setMode] = useState<'ALL_CASH' | 'ALL_REINVEST' | 'CUSTOM'>('ALL_CASH');
  const [selectedReinvestIds, setSelectedReinvestIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CASH' | 'REINVEST'>('ALL');
  const [sortBy, setSortBy] = useState<'AMOUNT_DESC' | 'AMOUNT_ASC' | 'NAME_ASC'>('AMOUNT_DESC');
  const [showPreviewInFixedMode, setShowPreviewInFixedMode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedReinvestIds(allocations.filter((a) => a.reinvest_as_capital).map((a) => a.member_id));
      setSearchQuery('');
      setStatusFilter('ALL');
    }
  }, [isOpen, allocations]);

  const totalMembers = allocations.length;
  const totalAmount = allocations.reduce((sum, item) => sum + (item.total_payout_amount || 0), 0);

  let cashCount = 0;
  let cashAmount = 0;
  let reinvestCount = 0;
  let reinvestAmount = 0;

  if (mode === 'ALL_CASH') {
    cashCount = totalMembers;
    cashAmount = totalAmount;
  } else if (mode === 'ALL_REINVEST') {
    reinvestCount = totalMembers;
    reinvestAmount = totalAmount;
  } else {
    allocations.forEach((item) => {
      const amount = item.total_payout_amount || 0;
      if (selectedReinvestIds.includes(item.member_id)) {
        reinvestCount++;
        reinvestAmount += amount;
      } else {
        cashCount++;
        cashAmount += amount;
      }
    });
  }

  const filteredAllocations = useMemo(() => {
    let result = [...allocations];
    if (searchQuery.trim()) {
      const q = removeVietnameseTones(searchQuery.trim());
      result = result.filter(
        (item) =>
          removeVietnameseTones(item.member_name || '').includes(q) ||
          (item.member_code || '').toLowerCase().includes(q)
      );
    }

    if (statusFilter === 'CASH') {
      result = result.filter((item) =>
        mode === 'ALL_CASH' ? true : mode === 'ALL_REINVEST' ? false : !selectedReinvestIds.includes(item.member_id)
      );
    } else if (statusFilter === 'REINVEST') {
      result = result.filter((item) =>
        mode === 'ALL_CASH' ? false : mode === 'ALL_REINVEST' ? true : selectedReinvestIds.includes(item.member_id)
      );
    }

    if (sortBy === 'AMOUNT_DESC') result.sort((a, b) => (b.total_payout_amount || 0) - (a.total_payout_amount || 0));
    else if (sortBy === 'AMOUNT_ASC') result.sort((a, b) => (a.total_payout_amount || 0) - (b.total_payout_amount || 0));
    else if (sortBy === 'NAME_ASC') result.sort((a, b) => (a.member_name || '').localeCompare(b.member_name || '', 'vi'));

    return result;
  }, [allocations, searchQuery, statusFilter, sortBy, mode, selectedReinvestIds]);

  const filteredIds = useMemo(() => filteredAllocations.map((a) => a.member_id), [filteredAllocations]);
  const allFilteredSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedReinvestIds.includes(id));
  const someFilteredSelected = filteredIds.some((id) => selectedReinvestIds.includes(id)) && !allFilteredSelected;

  const handleToggleMember = (memberId: string) =>
    setSelectedReinvestIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );

  const handleMasterCheckboxToggle = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedReinvestIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedReinvestIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  return {
    mode,
    setMode,
    selectedReinvestIds,
    setSelectedReinvestIds,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    sortBy,
    setSortBy,
    showPreviewInFixedMode,
    setShowPreviewInFixedMode,
    totalMembers,
    totalAmount,
    cashCount,
    cashAmount,
    reinvestCount,
    reinvestAmount,
    filteredAllocations,
    filteredIds,
    allFilteredSelected,
    someFilteredSelected,
    handleToggleMember,
    handleMasterCheckboxToggle,
  };
}
