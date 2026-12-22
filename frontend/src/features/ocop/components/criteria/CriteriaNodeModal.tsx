import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import type { FormattedError } from '@/services/errorAdapter';
import { LEVEL_LABEL, NodePayload, NodeTarget } from '../../api/criteriaApi';

interface Props {
  target: NodeTarget;
  isSubmitting: boolean;
  error: FormattedError | null;
  onClose: () => void;
  onSubmit: (payload: NodePayload) => void;
}

const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

/** Được mount mới cho mỗi lần mở, nên state luôn khớp với node đang sửa. */
export const CriteriaNodeModal: React.FC<Props> = ({ target, isSubmitting, error, onClose, onSubmit }) => {
  const { level, node } = target;
  const [code, setCode] = useState(node?.code ?? '');
  const [name, setName] = useState(node?.name ?? '');
  const [description, setDescription] = useState(node?.description ?? '');
  const [score, setScore] = useState(node?.max_score !== undefined ? String(node.max_score) : '');
  const [mandatory, setMandatory] = useState(Boolean(node?.mandatory));

  const hasScore = level !== 'group';
  const scoreValid = !hasScore || (score.trim() !== '' && Number(score) >= 0 && Number(score) <= 100);
  const valid = Boolean(name.trim()) && (Boolean(node) || Boolean(code.trim())) && scoreValid;

  const submit = () => {
    if (!valid || isSubmitting) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      ...(node ? {} : { code: code.trim() }),
      ...(hasScore ? { max_score: Number(score), mandatory } : {}),
    });
  };

  const fieldError = (field: string) =>
    error?.fieldErrors?.[field] && (
      <span className="block text-xs text-rose-700">{error.fieldErrors[field].join(' ')}</span>
    );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${node ? 'Sửa' : 'Thêm'} ${LEVEL_LABEL[level]}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Hủy</Button>
          <Button onClick={submit} disabled={!valid} isLoading={isSubmitting}>Lưu</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm font-medium text-slate-700">
        {error && !error.fieldErrors && <p role="alert" className="text-rose-700">{error.message}</p>}
        <label className="block">
          Mã
          <input className={INPUT} value={code} maxLength={100} disabled={Boolean(node)} onChange={(e) => setCode(e.target.value)} />
          {fieldError('code')}
        </label>
        <label className="block">
          Tên
          <input className={INPUT} value={name} maxLength={255} onChange={(e) => setName(e.target.value)} />
          {fieldError('name')}
        </label>
        <label className="block">
          Mô tả
          <textarea className={INPUT} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          {fieldError('description')}
        </label>
        {hasScore && (
          <>
            <label className="block">
              Điểm tối đa (0 - 100)
              <input className={INPUT} type="number" min={0} max={100} step="0.5" value={score} onChange={(e) => setScore(e.target.value)} />
              {fieldError('max_score')}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
              Bắt buộc (*)
            </label>
          </>
        )}
      </div>
    </Modal>
  );
};
