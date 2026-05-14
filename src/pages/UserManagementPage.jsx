import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import useUserManagement from '@/hooks/useUserManagement';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import EmptyState from '@/components/common/EmptyState';
import UserFormModal from '@/components/settings/UserFormModal';
import { formatDateTime } from '@/utils/date';

function RoleBadge({ role }) {
  const colors = {
    owner: 'bg-danger/10 text-danger',
    manager: 'bg-primary/10 text-primary',
    pharmacist: 'bg-success/10 text-success',
    cashier: 'bg-neutral-100 text-neutral-muted',
  };
  const { t } = useTranslation();
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[role] || colors.cashier}`}>
      {t(`settings.roles.${role}`) || role}
    </span>
  );
}

export default function UserManagementPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const currentUser = useAuthStore((s) => s.user);
  const { users, isLoading, refresh } = useUserManagement();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deactivatingUser, setDeactivatingUser] = useState(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  async function handleDeactivate() {
    if (!deactivatingUser) return;
    setIsDeactivating(true);
    try {
      await settingsService.deactivateUser(deactivatingUser.id);
      showToast({ message: t('settings.userDeactivated'), type: 'success' });
      setDeactivatingUser(null);
      refresh();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsDeactivating(false);
    }
  }

  function canModify(user) {
    // Cannot modify the owner or the currently logged-in user
    return user.role !== 'owner' && user.id !== currentUser?.id;
  }

  return (
    <>
      <div className="p-4 pb-safe-bottom">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={() => navigate('/settings')}
            className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
          >
            <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="flex-1">
            <h1 className="text-lg font-semibold text-neutral-text">{t('settings.usersTitle')}</h1>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="btn-primary text-sm py-2 px-3"
          >
            + {t('settings.addStaff')}
          </button>
        </div>

        {/* Content */}
        {isLoading ? (
          <LoadingSpinner />
        ) : users.length === 0 ? (
          <EmptyState
            icon="👥"
            title={t('settings.noUsers')}
            action={{ label: t('settings.addStaff'), onClick: () => setShowAddModal(true) }}
          />
        ) : (
          <div className="space-y-2">
            {users.map((user) => (
              <div key={user.id} className="card p-4">
                <div className="flex items-start gap-3">
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-sm flex-shrink-0">
                    {user.name?.charAt(0).toUpperCase() || '?'}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-neutral-text">{user.name}</p>
                      <RoleBadge role={user.role} />
                      {!user.is_active && (
                        <span className="text-xs text-neutral-muted bg-neutral-100 px-2 py-0.5 rounded-full">
                          {t('settings.inactive')}
                        </span>
                      )}
                      {user.id === currentUser?.id && (
                        <span className="text-xs text-primary font-medium">(You)</span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-muted mt-0.5">{user.phone}</p>
                    {user.last_login_at && (
                      <p className="text-xs text-neutral-muted mt-0.5">
                        {t('settings.lastLogin')}: {formatDateTime(user.last_login_at)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                {canModify(user) && (
                  <div className="flex gap-2 mt-3 pt-3 border-t border-neutral-border">
                    <button
                      onClick={() => setEditingUser(user)}
                      className="btn-outline text-xs py-1.5 px-3 flex-1"
                    >
                      {t('settings.editUser')}
                    </button>
                    {user.is_active ? (
                      <button
                        onClick={() => setDeactivatingUser(user)}
                        className="text-xs py-1.5 px-3 rounded-lg border border-danger text-danger flex-1"
                      >
                        {t('settings.deactivateUser')}
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-muted flex-1 flex items-center justify-center">
                        {t('settings.inactive')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <UserFormModal
          user={null}
          onClose={() => setShowAddModal(false)}
          onSaved={() => {
            setShowAddModal(false);
            refresh();
          }}
        />
      )}

      {/* Edit Modal */}
      {editingUser && (
        <UserFormModal
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSaved={() => {
            setEditingUser(null);
            refresh();
          }}
        />
      )}

      {/* Deactivate Confirm */}
      <ConfirmDialog
        isOpen={!!deactivatingUser}
        title={t('settings.deactivateConfirm')}
        message={t('settings.deactivateConfirmMsg', { name: deactivatingUser?.name || '' })}
        confirmLabel={t('settings.deactivateUser')}
        cancelLabel={t('common.cancel')}
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivatingUser(null)}
        variant="danger"
      />
    </>
  );
}
