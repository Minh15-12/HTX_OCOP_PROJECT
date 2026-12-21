import React from 'react';
import { Layers, ChevronRight, ShieldAlert, Plus, Edit3, Trash2 } from 'lucide-react';
import { CriteriaGroupItem } from '../../data/criteriaCatalogData';

import type { EditableNode, NodeLevel, NodeTarget } from '../../api/criteriaApi';

export interface TreeActions {
  onEdit: (target: NodeTarget) => void;
  onDelete: (target: NodeTarget) => void;
}

interface CriteriaGroupCardProps {
  group: CriteriaGroupItem;
  versionId?: string;
  actions?: TreeActions; // chỉ truyền khi được phép sửa
}

const BTN = 'p-1 rounded hover:bg-slate-200/60 cursor-pointer';

const NodeButtons: React.FC<{
  level: NodeLevel;
  parentId: string;
  node: EditableNode;
  actions: TreeActions;
}> = ({ level, parentId, node, actions }) => (
  <span className="inline-flex gap-1">
    <button type="button" className={BTN} aria-label={`Sửa ${node.code}`} title="Sửa" onClick={() => actions.onEdit({ level, parentId, node })}>
      <Edit3 className="w-3.5 h-3.5" />
    </button>
    <button type="button" className={BTN} aria-label={`Xóa ${node.code}`} title="Xóa" onClick={() => actions.onDelete({ level, parentId, node })}>
      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
    </button>
  </span>
);

const AddButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline cursor-pointer">
    <Plus className="w-3.5 h-3.5" /> {label}
  </button>
);

export const CriteriaGroupCard: React.FC<CriteriaGroupCardProps> = ({ group, versionId = '', actions }) => {
  return (
    <div className="border border-slate-200/80 rounded-xl overflow-hidden shadow-card">
      <div className="bg-cop-900 text-white px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Layers className="w-4 h-4 text-emerald-400" />
          <span>
            {group.code}: {group.name}
          </span>
        </div>
        {actions && <NodeButtons level="group" parentId={versionId} node={group} actions={actions} />}
      </div>

      <div className="p-4 bg-white divide-y divide-slate-100">
        {group.criteria.map((criterion) => (
          <div key={criterion.id} className="py-3 first:pt-0 last:pb-0">
            <h4 className="text-xs font-bold text-slate-800 flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5">
                <ChevronRight className="w-3.5 h-3.5 text-cop-600" />
                {criterion.code} - {criterion.name}
              </span>
              <span className="text-slate-500 font-semibold inline-flex items-center gap-2">
                Tối đa {criterion.max_score} điểm
                {actions && <NodeButtons level="criterion" parentId={group.id} node={criterion} actions={actions} />}
              </span>
            </h4>

            <div className="ml-5 space-y-2">
              {criterion.indicators.map((ind) => (
                <div
                  key={ind.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/60 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-cop-700">{ind.code}</span>
                    <span className="text-slate-700 font-medium">{ind.name}</span>
                    {ind.is_mandatory && (
                      <span
                        className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]"
                        title="Chỉ tiêu bắt buộc khống chế hạ sao khi đạt 0 điểm"
                      >
                        <ShieldAlert className="w-3 h-3 text-rose-600" /> Bắt buộc (*)
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-2">
                    <span className="font-bold text-slate-900 bg-white px-2 py-1 rounded border">
                      {ind.max_score} điểm
                    </span>
                    {actions && (
                      <NodeButtons level="indicator" parentId={criterion.id} node={{ ...ind, mandatory: ind.is_mandatory }} actions={actions} />
                    )}
                  </span>
                </div>
              ))}
              {actions && <AddButton label="Thêm chỉ tiêu" onClick={() => actions.onEdit({ level: 'indicator', parentId: criterion.id })} />}
            </div>
          </div>
        ))}
        {actions && (
          <div className="pt-3">
            <AddButton label="Thêm tiêu chí" onClick={() => actions.onEdit({ level: 'criterion', parentId: group.id })} />
          </div>
        )}
      </div>
    </div>
  );
};
