import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  UserPlus, Upload, Columns, Search, ChevronUp, ChevronDown,
  Pencil, Trash2, Mail, Check, X, RefreshCw, Users, GraduationCap,
  ChevronLeft, ChevronRight, Filter,
} from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

import { membersService } from '../../../services/membersService';
import { useAdminUIStore } from '../../../store/adminUIStore';
import AddMemberModal from './AddMemberModal';
import CSVUploadModal from './CSVUploadModal';
import CustomColumnsModal from './CustomColumnsModal';
import DeleteConfirmModal from './DeleteConfirmModal';

// ── Tiny avatar component ─────────────────────────────────────────────────────
function Avatar({ src, name }) {
  const [imgError, setImgError] = useState(false);
  const initials = name
    ? name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
    : '?';

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className="w-8 h-8 rounded-full object-cover border border-surface-200 shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-indigo-500 flex items-center justify-center shrink-0">
      <span className="text-white text-xs font-black">{initials}</span>
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ complete }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
      complete
        ? 'bg-green-50 text-green-700 border border-green-200'
        : 'bg-yellow-50 text-yellow-700 border border-yellow-200'
    }`}>
      {complete ? 'Complete' : 'Pending'}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function MemberTable({ memberType }) {
  const isGuide = memberType === 'guide';
  const label = isGuide ? 'Guide' : 'Student';
  const triggerStatsRefresh = useAdminUIStore((s) => s.triggerStatsRefresh);

  // Data state
  const [rows, setRows] = useState([]);
  const [columns, setColumns] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null, page: 1 });
  const [loading, setLoading] = useState(false);

  // Filter/sort state
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('date_desc');
  const [filterColumnId, setFilterColumnId] = useState('');
  const [filterColumnValue, setFilterColumnValue] = useState('');

  // Modal state
  const [modal, setModal] = useState(null); // 'add' | 'csv' | 'columns' | null
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});
  const [saveLoading, setSaveLoading] = useState(false);

  // Resend invite state
  const [resendingId, setResendingId] = useState(null);

  // Debounce search
  const searchTimerRef = useRef(null);

  const fetchData = useCallback(async (pageNum = 1) => {
    setLoading(true);
    try {
      const listFn = isGuide ? membersService.listGuides : membersService.listStudents;
      const [dataRes, colsRes] = await Promise.all([
        listFn({ search, sort, page: pageNum }),
        membersService.listColumns(memberType),
      ]);
      const paginatedData = dataRes.data?.data;
      setRows(paginatedData?.results || []);
      setPagination({
        count: paginatedData?.count || 0,
        next: paginatedData?.next,
        previous: paginatedData?.previous,
        page: pageNum,
      });
      setColumns(colsRes.data?.data?.columns || []);
    } catch { /* handled */ }
    finally { setLoading(false); }
  }, [search, sort, memberType, isGuide]);

  useEffect(() => {
    fetchData(1);
  }, [fetchData]);

  // Debounced search
  const handleSearchChange = (val) => {
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => fetchData(1), 300);
  };

  // Sort handler
  const handleSort = (key) => {
    const mapping = {
      full_name: sort === 'name_asc' ? 'name_desc' : 'name_asc',
      date_joined: sort === 'date_asc' ? 'date_desc' : 'date_asc',
    };
    setSort(mapping[key] || 'date_desc');
  };

  const SortIcon = ({ field }) => {
    const active = sort.startsWith(field === 'full_name' ? 'name' : 'date');
    const asc = sort.endsWith('_asc');
    if (!active) return null;
    return asc ? <ChevronUp size={13} className="inline ml-1" /> : <ChevronDown size={13} className="inline ml-1" />;
  };

  // Client-side custom column filter
  const displayedRows = rows.filter((row) => {
    if (!filterColumnId || !filterColumnValue) return true;
    const cv = row.custom_values?.find((v) => String(v.column_id) === filterColumnId);
    return cv?.value?.toLowerCase().includes(filterColumnValue.toLowerCase());
  });

  // ── Inline edit ───────────────────────────────────────────────────────────
  const startEdit = (row) => {
    setEditingId(row.id);
    const cvMap = {};
    (row.custom_values || []).forEach((cv) => {
      cvMap[cv.column_id] = cv.value;
    });
    setEditDraft({ full_name: row.full_name, custom_values: cvMap });
  };

  const cancelEdit = () => { setEditingId(null); setEditDraft({}); };

  const saveEdit = async (row) => {
    setSaveLoading(true);
    try {
      const payload = { full_name: editDraft.full_name };
      const customArr = Object.entries(editDraft.custom_values || {}).map(([column_id, value]) => ({
        column_id,
        value,
      }));
      if (customArr.length) payload.custom_values = customArr;

      const updateFn = isGuide ? membersService.updateGuide : membersService.updateStudent;
      await updateFn(row.id, payload);
      toast.success(`${label} updated.`);
      setEditingId(null);
      setEditDraft({});
      fetchData(pagination.page);
    } catch { /* handled */ }
    finally { setSaveLoading(false); }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const deleteFn = isGuide ? membersService.deleteGuide : membersService.deleteStudent;
      await deleteFn(deleteTarget.id);
      toast.success(`${label} removed.`);
      triggerStatsRefresh();
      setDeleteTarget(null);
      fetchData(pagination.page);
    } catch { /* handled */ }
    finally { setDeleteLoading(false); }
  };

  // ── Resend invite ─────────────────────────────────────────────────────────
  const resendInvite = async (row) => {
    setResendingId(row.id);
    try {
      const fn = isGuide ? membersService.resendGuideInvite : membersService.resendStudentInvite;
      await fn(row.id);
      toast.success(`Invitation resent to ${row.email}.`);
    } catch { /* handled */ }
    finally { setResendingId(null); }
  };

  // ── On modal success ──────────────────────────────────────────────────────
  const onAddSuccess = () => {
    triggerStatsRefresh();
    fetchData(1);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center">
            {isGuide ? <Users size={20} className="text-primary-600" /> : <GraduationCap size={20} className="text-primary-600" />}
          </div>
          <div>
            <h2 className="text-xl font-black text-surface-900">Manage {label}s</h2>
            <p className="text-sm text-surface-500 font-medium">{pagination.count} {label.toLowerCase()}{pagination.count !== 1 ? 's' : ''} in your organisation</p>
          </div>
        </div>
        <div className="flex items-center space-x-2 flex-wrap gap-2">
          <button
            onClick={() => setModal('columns')}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-surface-300 text-sm font-semibold text-surface-700 hover:bg-surface-50 transition-colors"
          >
            <Columns size={15} />
            <span className="hidden sm:inline">Manage Columns</span>
          </button>
          <button
            onClick={() => setModal('csv')}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-surface-300 text-sm font-semibold text-surface-700 hover:bg-surface-50 transition-colors"
          >
            <Upload size={15} />
            <span className="hidden sm:inline">Upload CSV</span>
          </button>
          <button
            onClick={() => setModal('add')}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-bold hover:bg-primary-700 transition-colors"
          >
            <UserPlus size={15} />
            <span>Add {label}</span>
          </button>
        </div>
      </div>

      {/* Search + Sort + Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={`Search ${label.toLowerCase()}s by name or email…`}
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-900 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
        >
          <option value="date_desc">Date Added: Newest</option>
          <option value="date_asc">Date Added: Oldest</option>
          <option value="name_asc">Name: A–Z</option>
          <option value="name_desc">Name: Z–A</option>
        </select>

        {/* Custom column filter */}
        {columns.length > 0 && (
          <div className="flex items-center space-x-2">
            <Filter size={14} className="text-surface-400 shrink-0" />
            <select
              value={filterColumnId}
              onChange={(e) => { setFilterColumnId(e.target.value); setFilterColumnValue(''); }}
              className="px-3 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
            >
              <option value="">Filter by column…</option>
              {columns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {filterColumnId && (
              <input
                type="text"
                value={filterColumnValue}
                onChange={(e) => setFilterColumnValue(e.target.value)}
                placeholder="Value…"
                className="px-3 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-700 focus:outline-none focus:ring-2 focus:ring-primary-500 w-32"
              />
            )}
            {filterColumnId && (
              <button onClick={() => { setFilterColumnId(''); setFilterColumnValue(''); }} className="text-surface-400 hover:text-surface-700">
                <X size={15} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-surface-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center space-y-3">
              <div className="w-10 h-10 border-4 border-primary-100 border-t-primary-600 rounded-full animate-spin" />
              <p className="text-sm font-medium text-surface-400">Loading {label.toLowerCase()}s…</p>
            </div>
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-4">
            <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center">
              {isGuide ? <Users size={28} className="text-surface-400" /> : <GraduationCap size={28} className="text-surface-400" />}
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold text-surface-900">No {label.toLowerCase()}s added yet</h3>
              <p className="text-sm text-surface-500 font-medium mt-1 max-w-xs">
                Click <span className="font-bold text-primary-600">"Add {label}"</span> to get started or upload a CSV to bulk-add.
              </p>
            </div>
            <button
              onClick={() => setModal('add')}
              className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-bold hover:bg-primary-700 transition-colors"
            >
              <UserPlus size={15} />
              <span>Add {label}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-50 border-b border-surface-200">
                  <th className="px-4 py-3 text-left w-10"></th>
                  <th
                    className="px-4 py-3 text-left text-xs font-black text-surface-500 uppercase tracking-wider cursor-pointer hover:text-surface-700 select-none"
                    onClick={() => handleSort('full_name')}
                  >
                    Full Name <SortIcon field="full_name" />
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-black text-surface-500 uppercase tracking-wider">Email</th>
                  <th className="px-4 py-3 text-left text-xs font-black text-surface-500 uppercase tracking-wider">Profile Status</th>
                  <th
                    className="px-4 py-3 text-left text-xs font-black text-surface-500 uppercase tracking-wider cursor-pointer hover:text-surface-700 select-none"
                    onClick={() => handleSort('date_joined')}
                  >
                    Date Added <SortIcon field="date_joined" />
                  </th>
                  {columns.map((col) => (
                    <th key={col.id} className="px-4 py-3 text-left text-xs font-black text-surface-500 uppercase tracking-wider whitespace-nowrap">
                      {col.name}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center text-xs font-black text-surface-500 uppercase tracking-wider w-32">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {displayedRows.map((row) => {
                  const isEditing = editingId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={`group transition-colors ${isEditing ? 'bg-primary-50/40' : 'hover:bg-surface-50'}`}
                    >
                      {/* Avatar */}
                      <td className="px-4 py-3">
                        <Avatar src={row.profile_photo_url} name={row.full_name} />
                      </td>

                      {/* Full Name */}
                      <td className="px-4 py-3 font-semibold text-surface-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDraft.full_name}
                            onChange={(e) => setEditDraft((p) => ({ ...p, full_name: e.target.value }))}
                            className="w-full px-2 py-1.5 rounded-lg border border-primary-300 text-sm font-semibold text-surface-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                            autoFocus
                          />
                        ) : row.full_name}
                      </td>

                      {/* Email */}
                      <td className="px-4 py-3 text-surface-600">{row.email}</td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <StatusBadge complete={row.is_profile_complete} />
                      </td>

                      {/* Date Added */}
                      <td className="px-4 py-3 text-surface-500 whitespace-nowrap">
                        {row.added_at ? format(new Date(row.added_at), 'dd MMM yyyy') : '—'}
                      </td>

                      {/* Custom column cells */}
                      {columns.map((col) => {
                        const cv = row.custom_values?.find((v) => String(v.column_id) === String(col.id));
                        return (
                          <td key={col.id} className="px-4 py-3 text-surface-600">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.custom_values?.[col.id] ?? (cv?.value || '')}
                                onChange={(e) =>
                                  setEditDraft((p) => ({
                                    ...p,
                                    custom_values: { ...p.custom_values, [col.id]: e.target.value },
                                  }))
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-primary-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            ) : (
                              cv?.value || <span className="text-surface-300">—</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center space-x-1">
                          {isEditing ? (
                            <>
                              <button
                                onClick={() => saveEdit(row)}
                                disabled={saveLoading}
                                title="Save"
                                className="p-1.5 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 transition-colors disabled:opacity-50"
                              >
                                {saveLoading ? <span className="w-4 h-4 block border-2 border-green-300 border-t-green-600 rounded-full animate-spin" /> : <Check size={15} />}
                              </button>
                              <button
                                onClick={cancelEdit}
                                title="Cancel"
                                className="p-1.5 rounded-lg bg-surface-100 text-surface-600 hover:bg-surface-200 transition-colors"
                              >
                                <X size={15} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => startEdit(row)}
                                title="Edit"
                                className="p-1.5 rounded-lg text-surface-400 hover:bg-surface-100 hover:text-surface-700 transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Pencil size={14} />
                              </button>
                              {!row.is_profile_complete && (
                                <button
                                  onClick={() => resendInvite(row)}
                                  disabled={resendingId === row.id}
                                  title="Resend Invite"
                                  className="p-1.5 rounded-lg text-surface-400 hover:bg-blue-50 hover:text-blue-600 transition-colors opacity-0 group-hover:opacity-100"
                                >
                                  {resendingId === row.id ? (
                                    <RefreshCw size={14} className="animate-spin" />
                                  ) : (
                                    <Mail size={14} />
                                  )}
                                </button>
                              )}
                              <button
                                onClick={() => setDeleteTarget(row)}
                                title="Remove"
                                className="p-1.5 rounded-lg text-surface-400 hover:bg-red-50 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.count > 0 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-surface-500 font-medium">
            Showing {displayedRows.length} of {pagination.count} {label.toLowerCase()}s
          </p>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => fetchData(pagination.page - 1)}
              disabled={!pagination.previous || loading}
              className="p-2 rounded-xl border border-surface-300 text-surface-600 hover:bg-surface-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold text-surface-700 px-2">Page {pagination.page}</span>
            <button
              onClick={() => fetchData(pagination.page + 1)}
              disabled={!pagination.next || loading}
              className="p-2 rounded-xl border border-surface-300 text-surface-600 hover:bg-surface-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      {modal === 'add' && (
        <AddMemberModal
          memberType={memberType}
          onClose={() => setModal(null)}
          onSuccess={onAddSuccess}
        />
      )}
      {modal === 'csv' && (
        <CSVUploadModal
          memberType={memberType}
          onClose={() => setModal(null)}
          onSuccess={onAddSuccess}
        />
      )}
      {modal === 'columns' && (
        <CustomColumnsModal
          memberType={memberType}
          onClose={() => setModal(null)}
          onColumnsChanged={() => fetchData(pagination.page)}
        />
      )}
      {deleteTarget && (
        <DeleteConfirmModal
          memberType={memberType}
          memberName={deleteTarget.full_name}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          loading={deleteLoading}
        />
      )}
    </div>
  );
}
