import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import partyService from '@/services/party.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatCurrency } from '@/utils/money';
import ViewToggle from '@/components/common/ViewToggle';
import CategoryBadge from '@/components/wholesale/CategoryBadge';

const CATEGORY_FILTERS = ['all', 'A', 'B', 'C'];

function PartyTableRow({ party, onClick }) {
  const outstanding = party.outstanding_amount || 0;
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {party.name}
      </span>
      <span className="text-xs text-neutral-muted w-28 shrink-0 truncate">
        {party.phone || '—'}
      </span>
      <span className={`text-xs font-mono w-20 shrink-0 text-right ${outstanding > 0 ? 'text-danger' : 'text-neutral-muted'}`}>
        {outstanding > 0 ? formatCurrency(outstanding) : '—'}
      </span>
    </button>
  );
}

export default function PartyListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [view, setView] = useViewPreference('wholesale-parties');

  const [parties, setParties] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);

  const loadParties = useCallback(async (query, page) => {
    setIsLoading(true);
    try {
      const result = await partyService.searchParties(query, { page });
      let filtered = result.parties;
      if (categoryFilter !== 'all') {
        filtered = filtered.filter((p) => p.category === categoryFilter);
      }
      setParties(filtered);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
    } catch (err) {
      console.error('[PartyListPage] Load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    loadParties(searchQuery, currentPage);
  }, [searchQuery, currentPage, categoryFilter, loadParties]);

  const handleSearch = (q) => {
    setSearchQuery(q);
    setCurrentPage(1);
  };

  const handleDelete = async (party) => {
    if (!window.confirm(t('wholesale.deleteConfirmMsg', { name: party.name }))) return;
    try {
      await partyService.deleteParty(party.id);
      showToast({ message: t('wholesale.partyDeleted'), type: 'success' });
      loadParties(searchQuery, currentPage);
    } catch (err) {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  return (
    <div className="p-4 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.parties')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button
            onClick={() => navigate('/wholesale/parties/new')}
            className="btn-primary text-sm px-3 py-1.5"
          >
            + {t('wholesale.addParty')}
          </button>
        </div>
      </div>

      {/* Search */}
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => handleSearch(e.target.value)}
        placeholder={t('common.search')}
        className="input-field text-sm mb-3"
      />

      {/* Category filter */}
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat}
            onClick={() => { setCategoryFilter(cat); setCurrentPage(1); }}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              categoryFilter === cat
                ? 'bg-primary text-white'
                : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {cat === 'all' ? t('common.filter') + ': All' : `Category ${cat}`}
          </button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : parties.length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">🏪</div>
          <p className="text-sm font-medium">{searchQuery ? t('wholesale.noResults') : t('wholesale.noParties')}</p>
          {!searchQuery && (
            <p className="text-xs mt-1">{t('wholesale.addFirst')}</p>
          )}
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-28">Phone</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Outstanding</span>
          </div>
          {parties.map((party) => (
            <PartyTableRow
              key={party.id}
              party={party}
              onClick={() => navigate(`/wholesale/parties/${party.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {parties.map((party) => (
            <div
              key={party.id}
              className="card p-3 flex items-center justify-between"
            >
              <button
                className="flex-1 text-left"
                onClick={() => navigate(`/wholesale/parties/${party.id}`)}
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-neutral-text">{party.name}</span>
                  <CategoryBadge category={party.category} />
                </div>
                <div className="flex gap-3 text-xs text-neutral-muted mt-0.5">
                  {party.drug_license_no && <span>DL: {party.drug_license_no}</span>}
                  {party.phone && <span>{party.phone}</span>}
                </div>
                {party.outstanding_amount > 0 && (
                  <div className="text-xs text-danger font-mono mt-0.5">
                    Outstanding: {formatCurrency(party.outstanding_amount)}
                  </div>
                )}
              </button>
              <div className="flex gap-2 ml-2">
                <button
                  onClick={() => navigate(`/wholesale/parties/${party.id}/edit`)}
                  className="text-xs text-primary font-medium px-2 py-1"
                >
                  {t('common.edit')}
                </button>
                <button
                  onClick={() => handleDelete(party)}
                  className="text-xs text-danger font-medium px-2 py-1"
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="text-sm text-primary disabled:text-neutral-muted"
          >
            {t('pagination.previous')}
          </button>
          <span className="text-xs text-neutral-muted">
            {t('pagination.page', { current: currentPage, total: totalPages })}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="text-sm text-primary disabled:text-neutral-muted"
          >
            {t('pagination.next')}
          </button>
        </div>
      )}
    </div>
  );
}
