import React, { useState, useEffect } from 'react';
import { Key, Save, CheckSquare, Square, Shield } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Role, PermissionGroup } from '@/services/systemService';

interface Props {
  role: Role | null;
  permissionGroups: PermissionGroup[];
  onSavePermissions: (roleId: string, permissions: string[]) => void;
  isSaving: boolean;
  canManage?: boolean;
}

export const RolePermissionMatrixCard: React.FC<Props> = ({
  role,
  permissionGroups,
  onSavePermissions,
  isSaving,
  canManage = true,
}) => {
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (role && role.permissions) {
      setSelectedPerms(new Set(role.permissions));
    } else {
      setSelectedPerms(new Set());
    }
  }, [role]);

  if (!role) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-8 text-center flex flex-col items-center justify-center min-h-[300px]">
        <Shield className="w-12 h-12 text-slate-300 mb-3" />
        <h4 className="text-sm font-bold text-slate-700">Chưa chọn vai trò</h4>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          Vui lòng chọn một vai trò ở bảng danh sách bên cạnh để cấu hình ma trận phân quyền chi tiết.
        </p>
      </div>
    );
  }

  const togglePermission = (code: string) => {
    if (!canManage) return;
    const next = new Set(selectedPerms);
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    setSelectedPerms(next);
  };

  const handleSave = () => {
    onSavePermissions(role.id, Array.from(selectedPerms));
  };

  // Matrix categories matching 15_AUTHORIZATION_MATRIX.md
  const matrixItems = [
    {
      group: 'Hợp tác xã & Xã viên',
      items: [
        { label: 'Hồ sơ HTX', view: 'COOP.READ', add: 'COOP.CREATE', edit: 'COOP.UPDATE', delete: null, approve: null },
        { label: 'Xã viên', view: 'MEMBER.READ', add: 'MEMBER.CREATE', edit: 'MEMBER.UPDATE', delete: 'MEMBER.DELETE', approve: 'MEMBER.APPROVE' },
      ],
    },
    {
      group: 'Sản xuất Nông nghiệp',
      items: [
        { label: 'Vùng trồng & Thửa đất', view: 'AGRICULTURE.READ', add: 'AGRICULTURE.CREATE', edit: 'AGRICULTURE.UPDATE', delete: null, approve: null },
        { label: 'Nhật ký canh tác', view: 'FARMING_LOG.READ', add: 'FARMING_LOG.CREATE', edit: 'FARMING_LOG.UPDATE', delete: null, approve: null },
        { label: 'Thu hoạch & Lô hàng', view: 'HARVEST.READ', add: 'HARVEST.CREATE', edit: 'HARVEST.UPDATE', delete: null, approve: null },
      ],
    },
    {
      group: 'Kho & Vật tư',
      items: [
        { label: 'Danh mục vật tư', view: 'INVENTORY.READ', add: 'INVENTORY.CREATE', edit: 'INVENTORY.UPDATE', delete: null, approve: null },
        { label: 'Phiếu nhập/xuất kho', view: 'STOCK.READ', add: 'STOCK.CREATE', edit: 'STOCK.UPDATE', delete: null, approve: 'STOCK.APPROVE' },
      ],
    },
    {
      group: 'Tài chính & Lợi nhuận',
      items: [
        { label: 'Giao dịch vốn góp', view: 'FINANCE.READ', add: 'CAPITAL.CREATE', edit: 'CAPITAL.UPDATE', delete: null, approve: 'CAPITAL.APPROVE' },
        { label: 'Phân chia lợi nhuận', view: 'FINANCE.READ', add: 'FINANCE.TRANSACTION.CREATE', edit: 'FINANCE.TRANSACTION.UPDATE', delete: null, approve: 'FINANCE.TRANSACTION.APPROVE' },
      ],
    },
    {
      group: 'Hồ sơ OCOP',
      items: [
        { label: 'Hồ sơ dự thi OCOP', view: 'OCOP_APPLICATION.READ', add: 'OCOP_APPLICATION.CREATE', edit: 'OCOP_APPLICATION.UPDATE', delete: null, approve: 'OCOP_APPLICATION.SUBMIT' },
        { label: 'Minh chứng', view: 'OCOP_EVIDENCE.READ', add: 'OCOP_EVIDENCE.UPLOAD', edit: 'OCOP_EVIDENCE.REPLACE', delete: null, approve: 'OCOP_EVIDENCE.VERIFY' },
        { label: 'Đánh giá & Chấm điểm', view: 'OCOP_EVALUATION.READ', add: 'OCOP_EVALUATION.SCORE', edit: 'OCOP_EVALUATION.CONSOLIDATE', delete: null, approve: 'OCOP_EVALUATION.LOCK' },
      ],
    },
    {
      group: 'Hệ thống & Báo cáo',
      items: [
        { label: 'Quản trị Người dùng', view: 'USER.READ', add: 'USER.CREATE', edit: 'USER.UPDATE', delete: 'USER.DELETE', approve: null },
        { label: 'Phân quyền Vai trò', view: 'ROLE.READ', add: 'ROLE.MANAGE', edit: null, delete: null, approve: null },
        { label: 'Báo cáo & Thống kê', view: 'REPORT.READ', add: 'REPORT.EXPORT', edit: null, delete: null, approve: null },
      ],
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <Key className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Chi tiết quyền vai trò: <span className="text-emerald-700">{role.name}</span>
            </h3>
            <p className="text-xs text-slate-500">Phân quyền thao tác chi tiết tài chính, vốn góp, lợi nhuận và báo cáo</p>
          </div>
        </div>

        {canManage ? (
          <Button variant="primary" size="sm" leftIcon={<Save className="w-4 h-4" />} onClick={handleSave} isLoading={isSaving}>
            Lưu phân quyền
          </Button>
        ) : (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            Chế độ chỉ xem (chỉ SYSTEM_ADMIN sửa)
          </span>
        )}
      </div>

      <div className="overflow-x-auto flex-1 p-4">
        <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px] uppercase">
            <tr>
              <th className="py-2.5 px-4">Chức năng</th>
              <th className="py-2.5 px-3 text-center w-16">Xem</th>
              <th className="py-2.5 px-3 text-center w-16">Thêm</th>
              <th className="py-2.5 px-3 text-center w-16">Sửa</th>
              <th className="py-2.5 px-3 text-center w-16">Xóa</th>
              <th className="py-2.5 px-3 text-center w-16">Duyệt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {matrixItems.map((cat, idx) => (
              <React.Fragment key={idx}>
                <tr className="bg-emerald-50/60 font-bold text-emerald-900">
                  <td colSpan={6} className="py-2 px-4 text-xs font-bold uppercase tracking-wider">
                    {cat.group}
                  </td>
                </tr>
                {cat.items.map((item, itemIdx) => (
                  <tr key={itemIdx} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-700">{item.label}</td>
                    
                    {/* Xem */}
                    <td className="py-2.5 px-3 text-center">
                      {item.view ? (
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={selectedPerms.has(item.view)}
                          onChange={() => item.view && togglePermission(item.view)}
                        />
                      ) : (
                        <span className="text-slate-300 select-none" title="Không áp dụng">—</span>
                      )}
                    </td>

                    {/* Thêm */}
                    <td className="py-2.5 px-3 text-center">
                      {item.add ? (
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={selectedPerms.has(item.add)}
                          onChange={() => item.add && togglePermission(item.add)}
                        />
                      ) : (
                        <span className="text-slate-300 select-none" title="Không áp dụng">—</span>
                      )}
                    </td>

                    {/* Sửa */}
                    <td className="py-2.5 px-3 text-center">
                      {item.edit ? (
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={selectedPerms.has(item.edit)}
                          onChange={() => item.edit && togglePermission(item.edit)}
                        />
                      ) : (
                        <span className="text-slate-300 select-none" title="Không áp dụng">—</span>
                      )}
                    </td>

                    {/* Xóa */}
                    <td className="py-2.5 px-3 text-center">
                      {item.delete ? (
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={selectedPerms.has(item.delete)}
                          onChange={() => item.delete && togglePermission(item.delete)}
                        />
                      ) : (
                        <span className="text-slate-300 select-none" title="Không áp dụng">—</span>
                      )}
                    </td>

                    {/* Duyệt */}
                    <td className="py-2.5 px-3 text-center">
                      {item.approve ? (
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          checked={selectedPerms.has(item.approve)}
                          onChange={() => item.approve && togglePermission(item.approve)}
                        />
                      ) : (
                        <span className="text-slate-300 select-none" title="Không áp dụng">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
