import React from 'react';
import { FarmingLog } from '@/types/agriculture';
import { QuickMobileLogModal } from './QuickMobileLogModal';
import { FarmingLogDetailModal } from './FarmingLogDetailModal';
import { EditFarmingLogModal } from './EditFarmingLogModal';
import { DeleteFarmingLogModal } from './DeleteFarmingLogModal';
import { FieldPhotoLightbox } from './field/FieldPhotoLightbox';

interface FarmingLogModalsProps {
  isLogModalOpen: boolean;
  onCloseLogModal: () => void;
  onLogCreated: () => void;
  selectedSeasonId?: string;

  selectedLogForDetailModal: FarmingLog | null;
  onCloseDetailModal: () => void;
  onOpenEditFromDetail: (log: FarmingLog) => void;
  onOpenDeleteFromDetail: (log: FarmingLog) => void;
  onVerifyLog?: (log: FarmingLog, customNotes?: string) => Promise<void> | void;
  onRejectLog?: (log: FarmingLog) => void;
  onOpenCorrectFromDetail?: (log: FarmingLog) => void;
  onOpenAmendFromDetail?: (log: FarmingLog) => void;

  selectedLogForEdit: FarmingLog | null;
  onCloseEditModal: () => void;
  onLogUpdated: () => void;

  logToDelete: FarmingLog | null;
  onCloseDeleteModal: () => void;
  onConfirmDelete: () => Promise<void>;
  isDeleting: boolean;

  selectedPhoto: string | null;
  onClosePhoto: () => void;
}

export const FarmingLogModals: React.FC<FarmingLogModalsProps> = ({
  isLogModalOpen,
  onCloseLogModal,
  onLogCreated,
  selectedSeasonId,
  selectedLogForDetailModal,
  onCloseDetailModal,
  onOpenEditFromDetail,
  onOpenDeleteFromDetail,
  onVerifyLog,
  onRejectLog,
  onOpenCorrectFromDetail,
  onOpenAmendFromDetail,
  selectedLogForEdit,
  onCloseEditModal,
  onLogUpdated,
  logToDelete,
  onCloseDeleteModal,
  onConfirmDelete,
  isDeleting,
  selectedPhoto,
  onClosePhoto,
}) => {
  return (
    <>
      <QuickMobileLogModal
        isOpen={isLogModalOpen}
        onClose={onCloseLogModal}
        onSuccess={onLogCreated}
        preselectedSeasonId={selectedSeasonId}
      />

      <FarmingLogDetailModal
        log={selectedLogForDetailModal}
        isOpen={!!selectedLogForDetailModal}
        onClose={onCloseDetailModal}
        onEdit={onOpenEditFromDetail}
        onDelete={onOpenDeleteFromDetail}
        onVerify={onVerifyLog}
        onReject={onRejectLog}
        onCorrectOrVoid={onOpenCorrectFromDetail}
        onAmend={onOpenAmendFromDetail}
      />

      <EditFarmingLogModal
        log={selectedLogForEdit}
        isOpen={!!selectedLogForEdit}
        onClose={onCloseEditModal}
        onSuccess={onLogUpdated}
      />

      <DeleteFarmingLogModal
        log={logToDelete}
        onClose={onCloseDeleteModal}
        onConfirm={onConfirmDelete}
        isDeleting={isDeleting}
      />

      <FieldPhotoLightbox
        photos={selectedPhoto ? [selectedPhoto] : []}
        activeIndex={selectedPhoto ? 0 : null}
        onClose={onClosePhoto}
        onChangeIndex={() => {}}
        title="Minh chứng chi tiết"
        imageAlt="Minh chứng chi tiết"
      />
    </>
  );
};
