import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Camera, Key, Building2, Activity, User as UserIcon,
  Loader2, CheckCircle, Edit2, X,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { authService } from '../../../services/authService';
import { Skeleton } from '../../shared/Skeleton';
import ForgotPasswordModal from '../../pre-login/auth/ForgotPasswordModal';

const ROLE_BADGE = {
  admin:   'bg-purple-100 text-purple-700 border-purple-200',
  guide:   'bg-blue-100 text-blue-700 border-blue-200',
  student: 'bg-green-100 text-green-700 border-green-200',
};

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [loginHistory, setLoginHistory] = useState([]);
  const [orgName, setOrgName] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    Promise.all([
      authService.getMe(),
      user?.role === 'admin' ? authService.getLoginHistory(5) : Promise.resolve(null),
    ])
      .then(([meRes, histRes]) => {
        const u = meRes.data?.data?.user || meRes.data?.user || meRes.data;
        setProfile(u);
        setOrgName(u?.organisation_name || '');
        if (histRes) {
          setLoginHistory(histRes.data?.data?.history || []);
        }
      })
      .catch(() => toast.error('Failed to load profile.'))
      .finally(() => setLoading(false));
  }, [user?.role]);

  const handlePhotoUpload = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('profile_photo', file);
    setSaving(true);
    try {
      const r = await authService.updateProfile(fd);
      const updated = r.data?.data?.user || r.data?.user;
      if (updated) {
        setProfile(updated);
        setUser({ ...user, profile_photo_url: updated.profile_photo_url });
      }
      toast.success('Photo updated!');
    } catch {
      toast.error('Photo upload failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUrlSave = async () => {
    if (!photoUrl.trim()) return;
    setSaving(true);
    try {
      const r = await authService.updateProfileJson({ profile_photo_url: photoUrl.trim() });
      const updated = r.data?.data?.user || r.data?.user;
      if (updated) {
        setProfile(updated);
        setUser({ ...user, profile_photo_url: updated.profile_photo_url });
      }
      setPhotoModalOpen(false);
      setPhotoUrl('');
      toast.success('Photo updated!');
    } catch {
      toast.error('Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleOrgSave = async () => {
    if (!orgName.trim()) return;
    setSaving(true);
    try {
      await authService.updateProfileJson({ organisation_name: orgName.trim() });
      toast.success('Organisation name saved!');
    } catch {
      toast.error('Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-2xl space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const displayName = profile?.full_name || user?.full_name || '—';
  const displayEmail = profile?.email || user?.email || '—';
  const displayRole = profile?.role || user?.role || 'user';
  const displayOrgName = profile?.organisation_name || user?.organisation_name || orgName || '—';
  const photoSrc = profile?.profile_photo_url || user?.profile_photo_url;

  return (
    <div className="p-6 max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-surface-900">My Profile</h2>
        <p className="text-sm text-surface-500 mt-1">Manage your account information and preferences.</p>
      </div>

      {/* Avatar + basic info */}
      <div className="bg-white rounded-2xl border border-surface-100 shadow-sm p-6 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
        <div className="relative group flex-shrink-0">
          <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-primary-100 shadow-md bg-gradient-to-br from-primary-400 to-indigo-600 flex items-center justify-center">
            {photoSrc ? (
              <img src={photoSrc} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl font-bold text-white">{displayName.charAt(0)}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPhotoModalOpen(true)}
            className="absolute bottom-1 right-1 w-8 h-8 bg-primary-600 text-white rounded-full flex items-center justify-center shadow-md hover:bg-primary-700 transition-colors"
            title="Change photo"
          >
            <Camera size={14} />
          </button>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-xl font-bold text-surface-900 truncate">{displayName}</h3>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border capitalize ${ROLE_BADGE[displayRole] || 'bg-surface-100 text-surface-600 border-surface-200'}`}>
              {displayRole}
            </span>
          </div>
          <p className="text-surface-500 text-sm mt-1">{displayEmail}</p>
          <p className="text-surface-400 text-xs mt-0.5 flex items-center gap-1">
            <Building2 size={12} />
            {displayOrgName}
          </p>
        </div>
      </div>

      {/* Admin — Org Settings */}
      {displayRole === 'admin' && (
        <div className="bg-white rounded-2xl border border-surface-100 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Building2 size={18} className="text-primary-500" />
            <h4 className="font-semibold text-surface-900">Organisation Settings</h4>
          </div>
          <div className="flex gap-3 items-center">
            <input
              type="text"
              className="flex-1 border border-surface-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Organisation name"
            />
            <button
              type="button"
              onClick={handleOrgSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
              Save
            </button>
          </div>
        </div>
      )}

      {/* Security */}
      <div className="bg-white rounded-2xl border border-surface-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <Key size={18} className="text-primary-500" />
          <h4 className="font-semibold text-surface-900">Security</h4>
        </div>
        <button
          type="button"
          onClick={() => setForgotOpen(true)}
          className="flex items-center gap-2 text-primary-600 hover:text-primary-700 text-sm font-medium"
        >
          <Edit2 size={14} />
          Change Password
        </button>
      </div>

      {/* Login Activity (Admin only) */}
      {displayRole === 'admin' && loginHistory.length > 0 && (
        <div className="bg-white rounded-2xl border border-surface-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-4">
            <Activity size={18} className="text-primary-500" />
            <h4 className="font-semibold text-surface-900">Recent Login Activity</h4>
          </div>
          <div className="space-y-2">
            {loginHistory.map((h) => (
              <div key={h.id} className="flex items-center justify-between text-sm border-b border-surface-50 pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="text-surface-800 font-medium">{h.browser} · {h.operating_system}</p>
                  <p className="text-surface-400 text-xs">{h.ip_address} · {h.device_type}</p>
                </div>
                <div className="text-right">
                  <p className="text-surface-500 text-xs">{new Date(h.login_at).toLocaleString()}</p>
                  {h.was_suspicious && (
                    <span className="text-xs text-red-600 font-semibold">⚠ Suspicious</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Photo update modal */}
      {photoModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-semibold text-surface-900">Update Profile Photo</h4>
              <button type="button" onClick={() => setPhotoModalOpen(false)}>
                <X size={18} className="text-surface-400" />
              </button>
            </div>

            {/* Upload file */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handlePhotoUpload(file);
                  setPhotoModalOpen(false);
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 border-2 border-dashed border-surface-200 rounded-xl text-sm text-surface-600 hover:border-primary-300 hover:text-primary-600 transition-colors mb-4"
            >
              Upload from device
            </button>

            <p className="text-xs text-surface-400 text-center mb-3">or paste a URL</p>
            <input
              type="url"
              className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm mb-3"
              placeholder="https://example.com/photo.jpg"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setPhotoModalOpen(false)}
                className="px-3 py-1.5 text-sm text-surface-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePhotoUrlSave}
                disabled={saving || !photoUrl.trim()}
                className="px-4 py-1.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin inline mr-1" /> : null}
                Save URL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forgot / Change Password modal */}
      <ForgotPasswordModal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        prefillEmail={displayEmail}
      />
    </div>
  );
}
